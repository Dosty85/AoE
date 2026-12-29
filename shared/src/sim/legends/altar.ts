import { SIM_HZ } from '../../constants'
import { ALTAR, GODS, Gift, God } from '../../data/nature'
import { UNITS } from '../../data/units'
import type { MapType } from '../../match'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import { chance } from '../nature/luck'
import { payCost } from '../purse'
import { Entity, GameState, isUnit, isWorker } from '../state'
import { SeenSite, Site, sees } from './sites'

// Obětiště: kdo bohovi něco přinese, tomu bůh na chvíli požehná. Čím častěji, tím spíš se rozzlobí a pošle obra.

/** Komu je na téhle mapě obětiště zasvěcené. */
export const godOf = (map: MapType): God => GODS[map]

const altarOf = (state: GameState): Site | undefined => state.nature?.sites.find((s) => s.kind === 'altar')
const seenAltar = (state: GameState): SeenSite | undefined => state.seenSites.find((s) => s.kind === 'altar')

/** S jakou šancí hráč příští obětí boha urazí. Po prvním hněvu už nikdy. Klientovi ji řekne server. */
export function wrathOf(state: GameState, player: number): number {
  const { nature } = state
  if (!nature) return seenAltar(state)?.wrath ?? 0
  const site = altarOf(state)
  if (!site || nature.wrath || nature.mood !== 'both') return 0
  const { first, more, most } = ALTAR.wrath
  return Math.min(most, Math.round((first + more * (site.tries[player] ?? 0)) * 100) / 100)
}

/** Čím bůh hráči právě žehná. Klient ví jen o svém. */
export function blessing(state: GameState, player: number): Gift | null {
  if (!state.nature) {
    const seen = seenAltar(state)
    return seen?.gift && seen.bless! > state.tick ? seen.gift : null
  }
  const now = altarOf(state)?.blest
  return now && now.player === player && now.until > state.tick ? now.gift : null
}

/** Kolikrát rychleji pracuje vesničan, kterému bůh žehná. Lodí se to netýká. */
export const diligence = (state: GameState, e: Entity): number => (state.nature?.sites.length && isWorker(e) && blessing(state, e.owner) === 'food' ? ALTAR.work : 1)

/** Oběť: teď se platí, bůh hned žehná a možná se i rozzlobí. */
export function sacrifice(state: GameState, e: Entity, site: Site, gift: Gift): void {
  const nature = state.nature!
  if (!payCost(state.players[e.owner], { [gift]: ALTAR.price[gift] })) return
  const angers = wrathOf(state, e.owner)
  site.tries[e.owner] = (site.tries[e.owner] ?? 0) + 1
  site.readyAt = state.tick + ALTAR.every * SIM_HZ
  site.blest = { player: e.owner, gift, since: state.tick, until: state.tick + ALTAR.lasts * SIM_HZ }
  tell(state, 'prize', e.owner, site, { legend: 'altar', goods: gift, to: [e.owner] })
  const others = state.players.map((p) => p.id).filter((id) => id !== e.owner && sees(state, id, site))
  if (others.length) tell(state, 'harmless', -1, site, { legend: 'altar', to: others })
  if (!angers || chance(state) >= angers) return
  nature.wrath = { player: e.owner, at: Math.max(state.tick, ALTAR.wrath.from * SIM_HZ) }
  tell(state, 'omen', e.owner, site, { legend: 'altar', to: state.players.map((p) => p.id).filter((id) => allied(state, id, e.owner)) })
}

/** Nosič došel, ale nic z toho: chybějí suroviny, nebo boha mezitím uctil někdo jiný. */
export function refuse(state: GameState, e: Entity, site: Site, gift: Gift, why: 'poor' | 'waiting'): void {
  const more = why === 'poor' ? { goods: gift } : { amount: Math.ceil((site.readyAt - state.tick) / SIM_HZ) }
  tell(state, 'harmless', e.owner, site, { legend: 'altar', to: [e.owner], ...more })
}

const rise = (e: Entity, hp: number): void => {
  if (e.hp > 0 && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + hp)
}

/** Vyléčí jednotku i všechny, kdo se v ní nebo v budově schovali. */
function heal(e: Entity): void {
  if (isUnit(e.kind) && UNITS[e.kind].healable) rise(e, ALTAR.heal.hp)
  for (const inside of e.garrison) heal(inside)
}

/** Požehnání zlata a dřeva: každou chvíli kousek zdraví. Hořící budova musí nejdřív zhasnout. */
export function altarSystem(state: GameState): void {
  const now = altarOf(state)?.blest
  if (!now || now.gift === 'food' || state.tick > now.until) return
  const { every } = now.gift === 'gold' ? ALTAR.heal : ALTAR.repair
  const age = state.tick - now.since
  if (!age || age % (every * SIM_HZ)) return
  for (const e of state.entities) {
    if (e.owner !== now.player) continue
    if (now.gift === 'gold') heal(e)
    else if (!isUnit(e.kind) && e.buildLeft <= 0 && e.burnUntil <= state.tick) rise(e, e.maxHp * ALTAR.repair.part)
  }
}
