import { UNITS } from '../data/units'
import { allied } from './diplomacy'
import { raids } from './nature/band'
import { isSacred } from './nature/harm'
import { findPath } from './pathfinding'
import { Entity, EntityKind, GameState, Vec, footprintDist, isUnit } from './state'
import { canClose } from './spots'
import { defFor } from './stats'
import { weaponFor } from './hunt'
import { groundFor } from './water'

// Postoj říká, do čeho se voják pustí sám od sebe. Rozkazu hráče nikdy nebrání.

export const STANCES = ['aggressive', 'defensive', 'stand', 'passive'] as const
export type Stance = (typeof STANCES)[number]

export const REACH_SLACK = 0.1 // o kolik smí soused jednotku odstrčit, než musí znovu dojít
const ZONE = 5 // koho si obranný všimne, měří se od jeho místa
const CHASE = 6 // kam nejdál od něj za ním jde
const SPOT = 0.5 // místa k stání jsou po půl dlaždici, na samý kraj dosahu se proto nespoléhá
const SETTLED = 0.7 // blíž ke svému místu se už nevrací

/** Kdo postoj má: všechno, co se samo pouští do boje. Vesničané, mniši, zvířata a budovy ne. */
export const hasStance = (k: EntityKind): boolean => isUnit(k) && UNITS[k].aggressive

/** Dosáhne jednotka na cíl z místa, kde stojí? */
export const inReach = (state: GameState, e: Entity, target: Entity): boolean =>
  footprintDist(target, e.x, e.y) <= (weaponFor(e, target, defFor(state, e).attack)?.range ?? 0) + REACH_SLACK

/** Místo, které jednotka drží: odkud do boje vyběhla, nebo kde stojí. Na hlídce znamená `post` něco jiného. */
export const placeOf = (e: Entity): Vec => e.home ?? (e.task === 'idle' ? e.post : null) ?? e

/** Smí se do nepřítele pustit sám? `hit` = nepřítel právě bije jeho nebo někoho vedle. */
export function takes(state: GameState, e: Entity, foe: Entity, hit = false): boolean {
  if (e.raider) return raids(state, e, foe, hit)
  if (e.stance === 'aggressive') return true
  if (e.stance === 'passive') return false
  const range = weaponFor(e, foe, defFor(state, e).attack)?.range ?? 0
  if (e.stance === 'stand') return inReach(state, e, foe) && footprintDist(foe, e.x, e.y) >= (UNITS[e.kind as keyof typeof UNITS].attack?.minRange ?? 0)
  const { x, y } = placeOf(e)
  // stavby nechá saň být, dokud na ni nestřílejí, a na koho ze svého kruhu nedosáhne, třeba za hradbou nebo na moři, na toho nejde
  if (e.leash) {
    if (!isUnit(foe.kind) && (!hit || isSacred(foe))) return false
    return footprintDist(foe, x, y) <= e.leash + range - SPOT && (inReach(state, e, foe) || canClose(state, e, foe, range, { x, y, within: e.leash }))
  }
  const prey = e.ambush && isUnit(foe.kind) && allied(state, foe.owner, e.ambush.of) ? e.ambush.within : 0
  return footprintDist(foe, x, y) <= Math.max(prey, hit ? CHASE + range : Math.max(ZONE, range))
}

/** Jak daleko od svého místa smí, `usual` platí pro útočné a pro ty, kdo postoj nemají. */
export const leashOf = (e: Entity, usual: number): number => e.leash ?? (e.stance === 'defensive' ? Math.max(Math.min(CHASE, usual), e.ambush?.within ?? 0) : usual)

/** Obranný jde po boji zpátky na své místo a pamatuje si ho, ať ho nikdo neodláká po kouskách. */
export function goBack(state: GameState, e: Entity, home: Vec | null): void {
  if (e.stance !== 'defensive' || !home || e.task !== 'idle' || e.plan.length) return
  e.post = home
  if (Math.hypot(e.x - home.x, e.y - home.y) > SETTLED) e.path = findPath(groundFor(state.map, e), e.x, e.y, home.x, home.y)
}

/** Vrací se na své místo. Není to rozkaz, takže se cestou brání. */
export const returning = (e: Entity): boolean => e.task === 'idle' && e.post !== null && e.path.length > 0 && !e.plan.length

export function setStance(e: Entity, stance: Stance): void {
  if (!hasStance(e.kind) || e.stance === stance) return
  // boj podle starého postoje končí, rozkaz hráče a fronta zůstanou
  if (e.home) Object.assign(e, { target: null, home: null, aim: null, path: [] })
  if (e.task === 'idle' && e.post) Object.assign(e, { post: null, path: [] })
  e.stance = stance
}
