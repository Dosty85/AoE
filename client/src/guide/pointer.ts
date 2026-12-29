import { hostile } from '@shared/sim/diplomacy'
import { isExplored } from '@shared/sim/sight'
import { BuildingKind, Entity, EntityKind, UnitKind, isAnimal, isUnit } from '@shared/sim/state'
import { currentKind } from '@shared/sim/stats'
import { ResourceKind } from '@shared/types'
import { natureOf } from '@shared/sim/wildlife'
import { workOf } from '../input/selection'
import type { Look } from './goals'

// Kam ukázat: napřed na toho, koho vybrat, pak na tlačítko v panelu a nakonec na místo na mapě.

export type Mark = { id: number } | { x: number; y: number }

export interface Hint {
  mark: Mark | null
  button: string | null // id položky v panelu příkazů
}

export const NOTHING: Hint = { mark: null, button: null }
const at = (mark: Mark | null): Hint => ({ mark, button: null })

const own = (l: Look, fits: (e: Entity) => boolean): Entity[] => l.state.entities.filter((e) => e.owner === l.me && fits(e))

/** Prostředek vesnice, od něj se měří, co je nejblíž. */
function center(l: Look): { x: number; y: number } {
  return own(l, (e) => e.kind === 'townCenter')[0] ?? own(l, () => true)[0] ?? { x: 0, y: 0 }
}

function nearest(l: Look, all: Entity[]): Entity | undefined {
  const c = center(l)
  const away = (e: Entity): number => (e.x - c.x) ** 2 + (e.y - c.y) ** 2
  return all.reduce<Entity | undefined>((best, e) => (best && away(best) <= away(e) ? best : e), undefined)
}

const markOf = (e: Entity | undefined): Mark | null => (e ? { id: e.id } : null)

export const sheepNear = (l: Look): Mark | null => markOf(nearest(l, own(l, (e) => isAnimal(e.kind) && natureOf(e) === 'tame' && e.food > 0)))
export const townOf = (l: Look, kind: BuildingKind): Mark | null => markOf(nearest(l, own(l, (e) => e.kind === kind)))

/** Nejbližší ložisko, které hráč zná. */
export function nearResource(l: Look, kind: ResourceKind): Mark | null {
  const { map } = l.state
  const c = center(l)
  let best: Mark | null = null
  let bd = Infinity
  map.tiles.forEach((t, i) => {
    if (t.resource !== kind || t.terrain === 'water') return
    const [x, y] = [i % map.size, Math.floor(i / map.size)]
    const d = (x - c.x) ** 2 + (y - c.y) ** 2
    if (d >= bd || !isExplored(l.state, l.me, x, y)) return
    bd = d
    best = { x, y }
  })
  return best
}

/** Soupeřova známá budova, nejradši Town Center. */
export function nearFoe(l: Look): Mark | null {
  const all = l.state.entities.filter((e) => e.owner >= 0 && !isUnit(e.kind) && hostile(l.state, l.me, e.owner))
  return markOf(nearest(l, all.filter((e) => e.kind === 'townCenter')) ?? nearest(l, all))
}

/** Koho vybrat: nejradši toho, kdo nic nedělá, a nikdy toho, kdo už cíl plní. */
function whom(l: Look, fits: (e: Entity) => boolean, busyWith?: ResourceKind): Entity | undefined {
  const all = own(l, (e) => fits(e) && e.buildLeft <= 0)
  const free = all.filter((e) => !busyWith || workOf(l.state, e) !== busyWith)
  return nearest(l, free.filter((e) => e.task === 'idle')) ?? nearest(l, free) ?? nearest(l, all)
}

/** Vyber někoho, stiskni tlačítko (když je potřeba) a klikni na místo. */
export function lead(l: Look, who: EntityKind | ((k: EntityKind) => boolean), place: Mark | null, busyWith?: ResourceKind, button?: string): Hint {
  const fits = (e: Entity): boolean => (typeof who === 'string' ? e.kind === who : who(e.kind))
  if (!l.selection.some(fits)) return at(markOf(whom(l, fits, busyWith)))
  if (!button || l.active === button) return at(place)
  const item = l.card.find((i) => i?.id === button)
  if (item) return { mark: null, button: item.blocked ? null : button }
  return { mark: null, button: l.card.some((i) => i?.id === 'page') ? 'page' : null }
}

export function build(l: Look, kind: BuildingKind, place: Mark | null): Hint {
  const begun = own(l, (e) => e.kind === kind && e.buildLeft > 0)[0]
  if (!begun) return lead(l, 'villager', place, undefined, `build:${kind}`)
  const working = own(l, (e) => e.goal?.type === 'assist' && e.goal.buildingId === begun.id).length
  return working ? NOTHING : lead(l, 'villager', markOf(begun))
}

/** Výcvik. Když budova nestojí, ukáže, jak ji postavit. */
export function train(l: Look, trainer: BuildingKind, unit: UnitKind): Hint {
  if (!own(l, (e) => e.kind === trainer && e.buildLeft <= 0).length) return build(l, trainer, null)
  return lead(l, trainer, null, undefined, `train:${currentKind(l.state.players[l.me], unit)}`)
}
