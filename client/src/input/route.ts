import { Entity, GameState, Vec, entityById, isUnit } from '@shared/sim/state'
import { PlanStep } from '@shared/sim/plan'

/** Kam mají vybrané jednotky namířeno, v dlaždicích. */
export interface Routes {
  flags: Vec[]
  lines: [Vec, Vec][]
}

/** Kde rozkaz končí. Null = cíl, o kterém hráč už neví. */
function placeOf(state: GameState, step: PlanStep): Vec | null {
  if ('tx' in step) return { x: step.tx, y: step.ty }
  if ('gx' in step) return { x: step.gx, y: step.gy }
  const id = 'targetId' in step ? step.targetId : step.buildingId
  const e = entityById(state, id) ?? (step.type === 'visit' ? state.seenSites.find((s) => s.id === id) : undefined)
  return e ? { x: e.x, y: e.y } : null
}

const mean = (all: Vec[]): Vec => ({ x: all.reduce((n, p) => n + p.x, 0) / all.length, y: all.reduce((n, p) => n + p.y, 0) / all.length })

/** Místa, na která jednotky jdou, a ta, která mají ve frontě. Každé jen jednou, ať je jednotek kolik chce. */
export function routes(state: GameState, selection: Entity[]): Routes {
  const flags = new Map<string, Vec>()
  const lines = new Map<string, [Vec, Vec]>()
  const at = (p: Vec): string => `${p.x},${p.y}`
  const flag = (p: Vec): void => void flags.set(at(p), p)
  const link = (a: Vec, b: Vec): void => void lines.set(`${at(a)} ${at(b)}`, [a, b])

  // na společném místě má každý svou dlaždici, praporek stojí uprostřed
  const spread = 1.5 + Math.sqrt(selection.length)
  const groups: { key: string; units: Entity[]; goals: Vec[] }[] = []
  for (const e of selection) {
    if (!isUnit(e.kind)) continue
    const goal = e.goal && placeOf(state, e.goal)
    const key = `${e.goal?.type} ${JSON.stringify(e.plan)}`
    const same = goal && groups.find((g) => g.key === key && Math.hypot(g.goals[0].x - goal.x, g.goals[0].y - goal.y) <= spread)
    if (same) {
      same.units.push(e)
      same.goals.push(goal)
    } else groups.push({ key, units: [e], goals: goal ? [goal] : [] })
  }
  for (const { units, goals } of groups) {
    const stops = [...(goals.length ? [mean(goals)] : []), ...units[0].plan.flatMap((s) => placeOf(state, s) ?? [])]
    if (!stops.length) continue
    for (const e of units) link({ x: e.x, y: e.y }, stops[0])
    stops.forEach((p, i) => {
      flag(p)
      if (i) link(stops[i - 1], p)
    })
  }
  return { flags: [...flags.values()], lines: [...lines.values()] }
}
