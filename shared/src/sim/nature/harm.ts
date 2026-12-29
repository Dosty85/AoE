import { CAPS } from '../../data/nature'
import type { NatureEvent } from '../nature'
import { findPath } from '../pathfinding'
import { Entity, GameState, Vec, isAnimal, isUnit } from '../state'
import { afloat, groundFor } from '../water'
import { staysPut } from '../wild'
import { landing } from './places'

/** V `hurtBy` místo hráče: zničila to příroda, skóre se nikomu nezmění. */
export const BY_NATURE = -2

/** Na Town Center a div příroda ani příšery nesmí, nikdo kvůli nim neprohraje. */
export const isSacred = (e: Entity): boolean => e.kind === 'townCenter' || e.kind === 'wonder'

/** Započítá ztrátu do stropu události. False = strop je plný, přežije. */
function takeToll(ev: NatureEvent, e: Entity): boolean {
  const cap = CAPS[ev.kind]
  if (!cap || e.owner < 0 || isAnimal(e.kind)) return true
  const toll = (ev.toll[cap.shared ? ev.targets[0] : e.owner] ??= { units: 0, buildings: 0 })
  const what = isUnit(e.kind) ? 'units' : 'buildings'
  const lost = afloat(e.kind) ? 1 + e.garrison.length : 1 // s lodí se utopí i náklad
  if (toll[what] + lost > cap[what]) return false
  toll[what] += lost
  return true
}

/** Napáchala už událost aspoň v něčem všechno, co smí? */
export const isFull = ({ kind, toll }: NatureEvent): boolean =>
  Object.values(toll).some((t) => t.units >= CAPS[kind]!.units || t.buildings >= CAPS[kind]!.buildings)

/** Příroda nechá postavě `left` HP. Není to útok a do skóre se nepočítá. */
export function spoil(state: GameState, e: Entity, left: number): void {
  e.spoiled += e.hp - left
  Object.assign(e, { hp: left, hurtAt: state.tick, hurtBy: BY_NATURE })
}

/** Kolik HP po ráně zbude a případná ztráta se započítá. Komu by strop událost zabít nedovolil, tomu 1 HP. */
export function remains(ev: NatureEvent, e: Entity, hp: number, floor = 0): number {
  const left = Math.max(e.hp - hp, Math.min(e.hp, floor * e.maxHp))
  return left <= 0 && !takeToll(ev, e) ? Math.min(e.hp, 1) : left
}

/** Příroda ubere zdraví. Pod `floor`, podíl z plného, neklesne. */
export function harm(state: GameState, ev: NatureEvent, e: Entity, hp: number, floor = 0): void {
  if (ev.show || e.hp <= 0 || isSacred(e)) return
  spoil(state, e, remains(ev, e, hp, floor))
}

/** Kolik HP by měl, kdyby mu události přírody nic nevzaly. Klesne, jen když ho někdo zranil. Zaokrouhlené jako HP pro klienta. */
export const unspoiled = ({ hp, spoiled }: Pick<Entity, 'hp' | 'spoiled'>): number => Math.ceil(hp + spoiled - 1e-6)

/** Odhodí jednotku od `from` až o `tiles` dlaždic, dopadne na dlaždici ze stejné oblasti. Kam šla, tam půjde dál. Kdo drží místo, zůstane. */
export function toss(state: GameState, e: Entity, from: Vec, tiles: number): void {
  if (!isUnit(e.kind) || e.hp <= 0 || staysPut(e)) return
  const spot = landing(state, e, from, tiles)
  if (!spot) return
  const end = e.target === null ? e.path[e.path.length - 1] : undefined // za nepřítelem si cestu najde sama
  Object.assign(e, { ...spot, aim: null, path: end ? findPath(groundFor(state.map, e), spot.x, spot.y, end.x, end.y) : [] })
}
