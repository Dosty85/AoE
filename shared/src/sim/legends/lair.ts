import { SIM_HZ } from '../../constants'
import { LAIR } from '../../data/nature'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import { dropGold } from '../nature/places'
import { dist } from '../shots'
import { canSee } from '../sight'
import { goBack, takes } from '../stance'
import { Entity, GameState, clearOrders, entityById, isAnimal, isUnit, spawn } from '../state'
import { isNumb } from '../wild'
import type { Site } from './sites'

// Saň v jeskyni: spí na zlatě a sama si nikoho nevšímá.

/** Jak spí na svém místě. */
const asleep = ({ x, y }: Site): Partial<Entity> => ({ neutral: true, face: LAIR.face, post: { x, y } })

/** Uloží saň do její jeskyně. */
export function placeLair(state: GameState): void {
  const site = state.nature?.sites.find((s) => s.kind === 'lair')
  if (!site) return
  const san = spawn(state, -1, 'san', site.x, site.y)
  Object.assign(san, asleep(site), { stance: 'defensive', leash: LAIR.leash })
  site.unit = san.id
}

/** Lidé hráčů, kteří stojí tak blízko, že saň vzbudí. */
const nearby = (state: GameState, san: Entity): Entity[] =>
  state.entities.filter((e) => e.owner >= 0 && Math.abs(e.x - san.x) <= LAIR.near && isUnit(e.kind) && !isAnimal(e.kind) && dist(e, san) <= LAIR.near)

/** Spící saň vzbudí zásah od hráče, nebo když je u ní někdo moc dlouho. Dokud chodí obr, nic. */
function doze(state: GameState, site: Site, san: Entity): void {
  if (isNumb(state, san)) return void delete site.nearSince
  const near = nearby(state, san)
  if (!near.length) delete site.nearSince
  else site.nearSince ??= state.tick
  const stirred = near.length > 0 && state.tick - site.nearSince! >= LAIR.patience * SIM_HZ
  if (!stirred && san.hurtBy < 0) return
  delete site.nearSince
  san.neutral = false
  const by = stirred ? near.map((e) => e.owner) : [san.hurtBy]
  const to = state.players.map((p) => p.id).filter((id) => by.includes(id) || canSee(state, id, san))
  tell(state, 'omen', -1, site, { legend: 'lair', to })
}

/** Vzbuzená se po honu vrátí domů, a když je tam dost dlouho klid, vyléčí se a usne. */
function settle(state: GameState, site: Site, san: Entity): void {
  if (san.target !== null || dist(san, site) > site.radius) delete site.calmSince
  else site.calmSince ??= state.tick
  // cestou ji mohlo něco odhodit
  if (san.target === null && !san.path.length && state.tick % SIM_HZ === 0) goBack(state, san, { x: site.x, y: site.y })
  if (site.calmSince === undefined || state.tick - Math.max(site.calmSince, san.hurtAt) < LAIR.rest * SIM_HZ) return
  delete site.calmSince
  clearOrders(san)
  Object.assign(san, asleep(site), { hp: san.maxHp, spoiled: 0, hurtBy: -1 })
}

/** Komu saň nesmí ránu oplatit, ten jí taky neublíží, ať je kdekoli. */
export const shrugsOff = (state: GameState, e: Entity, by: Entity): boolean => e.kind === 'san' && !takes(state, e, by, true)

export function lairSystem(state: GameState): void {
  const site = state.nature!.sites.find((s) => s.kind === 'lair')
  const san = site?.unit === undefined ? undefined : entityById(state, site.unit)
  if (!site || !san) return
  if (san.neutral) doze(state, site, san)
  else settle(state, site, san)
}

/** Po mrtvé sani zůstane v jeskyni zlato, jiná už nepřijde. */
export function leaveHoard(state: GameState, san: Entity): void {
  const site = state.nature?.sites.find((s) => s.unit === san.id)
  if (!site) return
  delete site.unit
  site.taken = true
  dropGold(state, site, LAIR.piles, LAIR.gold)
  const slayer = state.players[san.hurtBy]
  if (!slayer) return
  const to = state.players.map((p) => p.id).filter((id) => allied(state, id, slayer.id))
  tell(state, 'prize', slayer.id, site, { legend: 'lair', to })
}
