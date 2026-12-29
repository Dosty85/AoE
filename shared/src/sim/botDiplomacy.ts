import { SIM_HZ } from '../constants'
import { MatchSettings } from '../match'
import { UNITS } from '../data/units'
import { memoryOf } from './ai/memory'
import { remembered, usualArmy } from './ai/recall'
import { FIGHTERS, isCenter, total } from './ai/roles'
import { OFFER_LASTS, allied, hostile, negotiate, offerBlock, pactOf, wouldEnd } from './diplomacy'
import { knownTo } from './sight'
import type { Command } from './step'
import { Entity, GameState, defOf } from './state'

// Jak počítač odpovídá na nabídky spojenectví a kdy ho nabídne sám. Je to schválně krátké a průhledné, ať hráč pozná proč.

const STRANGER = 180 // s od začátku, kdy ještě nikoho nezná
const WAIT = [2, 5] as const // s, než odpoví

interface Force {
  army: number // co stálo vojsko
  men: number
  rest: number // vesničané a budovy za čtvrtinu
  center: boolean
}

function weigh(all: readonly Entity[], player: number): Force {
  const out: Force = { army: 0, men: 0, rest: 0, center: false }
  for (const e of all.flatMap((o) => (o.garrison.length ? [o, ...o.garrison] : [o]))) {
    if (e.owner !== player || e.buildLeft > 0 || e.hp <= 0) continue
    const { cost, classes } = defOf(e.kind)
    const price = total(cost)
    if (classes.includes('villager') || classes.includes('building')) out.rest += price / 4
    else {
      out.army += price
      out.men++
    }
    out.center ||= isCenter(e.kind)
  }
  return out
}

/**
 * Síla hráče očima počítače `me`: kolik stálo jeho vojsko, ostatní lidé a budovy za čtvrtinu. Svoji zná celou. U cizího
 * počítá, co vidí a pamatuje si, a zbytek odhadne: vojsko obvyklé pro tu dobu a zázemí, které ještě neviděl, jako svoje.
 */
export function strengthOf(state: GameState, me: number, player: number): number {
  const own = weigh(state.entities, me)
  if (player === me) return own.army + own.rest
  const seen = knownTo(state, me)
  // schované v budovách zvenku vidět nejsou
  const known = weigh([...seen, ...remembered(state, me, seen)].map((e) => (e.garrison.length ? { ...e, garrison: [] } : e)), player)
  const missing = Math.max(0, usualArmy(state) - known.men)
  const hidden = usualArmy(state) > 0 && !known.center
  return known.army + missing * total(UNITS[FIGHTERS[0]].cost) + (hidden ? Math.max(known.rest, own.rest) : known.rest)
}

/**
 * Přijme počítač `me` nabídku od `from`?
 * 1. První tři minuty nikoho nezná. 2. Kdo s ním spojenectví zrušil, má smůlu do konce zápasu.
 * 3. Smír jen když má pod polovinu soupeřovy síly. 4. Koho dvojnásobně převyšuje, s tím se nespojí.
 * 5. Dva počítače se nespojí proti jedinému člověku. 6. Jinak chce společného nepřítele, který je silnější než on sám.
 */
export function wantsTreaty(state: GameState, settings: MatchSettings, me: number, from: number): boolean {
  if (state.tick < STRANGER * SIM_HZ || pactOf(state, me, from)?.broke === from) return false
  const [mine, theirs] = [strengthOf(state, me, me), strengthOf(state, me, from)]
  if (wouldEnd(state, me, from)) return mine < theirs / 2
  if (mine > theirs * 2) return false
  const bot = (id: number): boolean => !!settings.players[id]?.bot
  const others = state.players.filter((p) => !p.out && p.id !== me && p.id !== from)
  if (bot(from) && others.filter((p) => !bot(p.id)).length === 1) return false
  return others.some((p) => hostile(state, me, p.id) && hostile(state, from, p.id) && strengthOf(state, me, p.id) >= mine)
}

const LOOK = 15 // s, jak často o spojenci uvažuje
const PAUSE = 360 // s mezi nabídkami témuž hráči
const TRIES = 3 // víckrát za zápas to nikomu nenabídne
const STRONGER = 1.3 // o tolik silnější musí být společný nepřítel, aby spojence sám hledal

/**
 * Sám nabídne spojenectví, když někdo přerostl jeho i souseda. Platí stejná pravidla jako pro přijetí a smír ani dalšího
 * spojence nehledá. Lidem to nabízí zřídka, ať je neruší.
 */
export function proposeTreaty(state: GameState, settings: MatchSettings, me: number, send: (cmd: Command) => void): void {
  if (state.diplomacy !== 'free' || state.players.length < 3) return
  const { courted } = memoryOf(state, me)
  if (state.tick < courted.next) return
  courted.next = state.tick + LOOK * SIM_HZ
  const living = state.players.filter((p) => !p.out && p.id !== me).map((p) => p.id)
  if (living.some((id) => allied(state, me, id))) return
  const mine = strengthOf(state, me, me)
  const bully = living.map((id) => ({ id, force: strengthOf(state, me, id) })).sort((a, b) => b.force - a.force)[0]
  if (!bully || bully.force < mine * STRONGER) return
  const to = living.find((id) => {
    const past = courted.asked.get(id)
    if (id === bully.id || (past && (past.times >= TRIES || state.tick - past.at < PAUSE * SIM_HZ))) return false
    return !offerBlock(state, me, id) && !wouldEnd(state, me, id) && hostile(state, id, bully.id) && strengthOf(state, me, id) < bully.force && wantsTreaty(state, settings, me, id)
  })
  if (to === undefined) return
  courted.asked.set(to, { at: state.tick, times: (courted.asked.get(to)?.times ?? 0) + 1 })
  send({ type: 'diplomacy', player: me, to, act: 'offer' })
}

/** Vyřídí nabídky, které čekají na počítače. Volá se před každým krokem vedle `runBots`. */
export function answerOffers(state: GameState, settings: MatchSettings): void {
  for (const { from, to, until, refused } of [...state.offers]) {
    if (refused || !settings.players[to]?.bot) continue
    const made = until - OFFER_LASTS * SIM_HZ
    const wait = WAIT[0] * SIM_HZ + ((made * 7 + from * 13 + to * 29) % ((WAIT[1] - WAIT[0]) * SIM_HZ))
    if (state.tick !== made + wait) continue
    negotiate(state, { type: 'diplomacy', player: to, to: from, act: wantsTreaty(state, settings, to, from) ? 'accept' : 'decline' })
  }
}
