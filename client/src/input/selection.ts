import { UNITS } from '@shared/data/units'
import { Entity, EntityKind, GameState, defOf, entityById, isAnimal, isUnit } from '@shared/sim/state'
import { ResourceKind, tileAt } from '@shared/types'
import { KIND_TEXT } from '../ui/names'

const DOUBLE_CLICK = 400 // ms

export const isMilitary = (k: EntityKind): boolean => isUnit(k) && k !== 'villager' && !isAnimal(k) && !UNITS[k].fisher

/** Voják, který umí zaútočit. Mnich ne. */
export const isFighter = (k: EntityKind): boolean => isMilitary(k) && defOf(k).attack !== null

export interface Click {
  id: number
  time: number // ms
}

export const isDoubleClick = (prev: Click | null, now: Click): boolean =>
  prev !== null && prev.id === now.id && now.time - prev.time <= DOUBLE_CLICK

/** Přidá nebo odebere. Jednotky a budovy se nemíchají, každé mají jiné příkazy. */
function toggle(state: GameState, current: ReadonlySet<number>, hits: Entity[]): number[] {
  const now = [...current]
  const first = now.length ? entityById(state, now[0]) : undefined
  const fit = first ? hits.filter((e) => isUnit(e.kind) === isUnit(first.kind)) : hits
  if (fit.length && fit.every((e) => current.has(e.id))) return now.filter((id) => !fit.some((e) => e.id === id))
  return [...new Set([...now, ...fit.map((e) => e.id)])]
}

/** Výběr po kliknutí na `hit` (null = vedle). */
export function clickSelection(state: GameState, current: ReadonlySet<number>, hit: Entity | null, shift: boolean): number[] {
  if (shift) return toggle(state, current, hit ? [hit] : [])
  return hit ? [hit.id] : []
}

/** Výběr rámečkem: vojsko, když tam žádné není, tak vesničané, a budovy až nakonec. */
export function boxSelection(state: GameState, current: ReadonlySet<number>, inBox: Entity[], shift: boolean): number[] {
  const tiers = [
    inBox.filter((e) => isMilitary(e.kind)),
    inBox.filter((e) => isUnit(e.kind) && !isAnimal(e.kind)),
    inBox.filter((e) => isUnit(e.kind)),
    inBox,
  ]
  const hits = tiers.find((t) => t.length) ?? []
  return shift ? toggle(state, current, hits) : hits.map((e) => e.id)
}

export interface KindGroup {
  kind: EntityKind
  ids: number[]
  health: number // průměrná část zdraví 0–1
}

/** Výběr po druzích v pořadí, v jakém v něm jsou. */
export function groupKinds(selection: Entity[]): KindGroup[] {
  const groups = new Map<EntityKind, Entity[]>()
  for (const e of selection) groups.set(e.kind, [...(groups.get(e.kind) ?? []), e])
  return [...groups].map(([kind, all]) => ({
    kind,
    ids: all.map((e) => e.id),
    health: all.reduce((sum, e) => sum + e.hp / e.maxHp, 0) / all.length,
  }))
}

/** Všichni stejného druhu z těch, kdo jsou vidět na obrazovce. */
export const sameKind = (like: Entity, visible: Entity[]): number[] =>
  visible.filter((e) => e.kind === like.kind).map((e) => e.id)

export type IdleWho = 'villager' | 'military'

export function idleIds(state: GameState, me: number, who: IdleWho): number[] {
  return state.entities
    .filter((e) => e.owner === me && e.task === 'idle' && e.act === 'idle' && !e.plan.length && (who === 'villager' ? e.kind === 'villager' : isMilitary(e.kind)))
    .map((e) => e.id)
}

/** Co jednotka těží, null když netěží nic. */
export function workOf({ map }: GameState, { task, goal, carryKind }: Entity): ResourceKind | null {
  if (task !== 'gather' || goal?.type !== 'gather') return null
  // pole a zvíře na dlaždici surovinu nemají, vytěžené místo už taky ne
  return tileAt(map, goal.gx, goal.gy)?.resource ?? carryKind ?? 'food'
}

/** Kolik mých jednotek těží kterou surovinu. */
export function crewOf(state: GameState, me: number): Record<ResourceKind, number> {
  const crew = { wood: 0, food: 0, gold: 0, stone: 0 }
  for (const e of state.entities) {
    const kind = e.owner === me && workOf(state, e)
    if (kind) crew[kind]++
  }
  return crew
}

/** Další v pořadí po `after`, po posledním zase první. `ids` jsou vzestupně. */
export function nextIdle(ids: number[], after: number | null): number | null {
  return ids.find((id) => after !== null && id > after) ?? ids[0] ?? null
}

/** Co se smaže a na co se předtím zeptat. Jedna jednotka jde hned, zbytek by po překlepu mrzel. */
export function demolishPlan(selection: Entity[]): { ids: number[]; ask: string | null } | null {
  if (!selection.length) return null
  const ids = selection.map((e) => e.id)
  const [first] = selection
  if (isUnit(first.kind)) return { ids, ask: ids.length > 1 ? `Rozpustit vybrané jednotky (${ids.length})?` : null }
  return { ids, ask: ids.length > 1 ? `Zbořit vybrané budovy (${ids.length})?` : `Zbořit budovu ${KIND_TEXT[first.kind].name}?` }
}
