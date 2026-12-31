import { UNITS, UnitKind } from '@shared/data/units'
import { Entity, GameState, entityById, isAnimal, isUnit } from '@shared/sim/state'
import { natureOf } from '@shared/sim/wildlife'
import { tileAt } from '@shared/types'
import { idleIds, isMilitary } from '../input/selection'
import type { StatsMode } from '../settings'

export type CensusLine = [label: string, count: number]

const ARMY = ['Pěchota', 'Lučištníci', 'Jízda', 'Obléhací stroje', 'Mniši', 'Lodě', 'Ostatní'] as const
const JOBS = ['Dřevorubci', 'Sedláci', 'Sběrači', 'Lovci', 'Pastevci', 'Rybáři', 'Zlatokopové', 'Kameníci', 'Stavitelé', 'Opraváři'] as const

export type Job = (typeof JOBS)[number]

const FOOD_JOBS: readonly Job[] = ['Sedláci', 'Sběrači', 'Lovci', 'Pastevci']

function armyOf(kind: UnitKind): (typeof ARMY)[number] {
  const { classes } = UNITS[kind]
  if (classes.includes('ship')) return 'Lodě'
  if (classes.includes('siege')) return 'Obléhací stroje'
  if (classes.includes('monk')) return 'Mniši'
  if (classes.includes('archer') || classes.includes('mountedArcher')) return 'Lučištníci'
  if (classes.includes('cavalry') || classes.includes('camel')) return 'Jízda'
  return classes.includes('infantry') ? 'Pěchota' : 'Ostatní'
}

const meatOf = (animal: Entity): Job => (natureOf(animal) === 'tame' ? 'Pastevci' : 'Lovci')

function gathering(state: GameState, me: number, e: Entity, before: Job | undefined): Job | undefined {
  const { goal, carryKind } = e
  if (goal?.type === 'attack') {
    const prey = entityById(state, goal.targetId)
    return prey && isAnimal(prey.kind) ? meatOf(prey) : before
  }
  if (goal?.type !== 'gather') return before
  const tile = tileAt(state.map, goal.gx, goal.gy)
  const kind = tile?.resource ?? carryKind ?? 'food'
  if (kind === 'wood') return 'Dřevorubci'
  if (kind === 'gold') return 'Zlatokopové'
  if (kind === 'stone') return 'Kameníci'
  if (tile?.terrain === 'water') return 'Rybáři'
  if (tile?.resource) return 'Sběrači'
  if (state.entities.some((f) => f.owner === me && f.kind === 'farm' && f.x === goal.gx && f.y === goal.gy)) return 'Sedláci'
  const carcass = state.entities.find((a) => isAnimal(a.kind) && a.hp <= 0 && Math.hypot(a.x - goal.gx, a.y - goal.gy) < 0.5)
  if (carcass) return meatOf(carcass)
  return before && FOOD_JOBS.includes(before) ? before : 'Sběrači'
}

function jobOf(state: GameState, me: number, e: Entity, jobs: Map<number, Job>): Job | undefined {
  if (e.task === 'build' && e.goal?.type === 'assist') {
    const site = entityById(state, e.goal.buildingId)
    return site && (site.buildLeft > 0 ? 'Stavitelé' : 'Opraváři')
  }
  if (e.task !== 'gather') return
  const job = gathering(state, me, e, jobs.get(e.id))
  if (job) jobs.set(e.id, job)
  return job
}

const lines = (labels: readonly string[], found: (string | undefined)[]): CensusLine[] =>
  labels.map((label): CensusLine => [label, found.filter((f) => f === label).length]).filter(([, n]) => n > 0)

export function census(state: GameState, me: number, mode: StatsMode, jobs: Map<number, Job>): CensusLine[] {
  if (mode === 'normal') return []
  const own = state.entities.filter((e) => e.owner === me && e.hp > 0)
  const units = [...own, ...own.flatMap((e) => e.garrison)].filter((e) => isUnit(e.kind))
  if (mode === 'military') return lines(ARMY, units.filter((e) => isMilitary(e.kind)).map((e) => armyOf(e.kind as UnitKind)))
  const found = own.filter((e) => e.kind === 'villager').map((e) => jobOf(state, me, e, jobs))
  const idle: CensusLine = ['Nečinní vesničané', idleIds(state, me, 'villager').length]
  const ships: CensusLine = ['Rybářské lodě', units.filter((e) => e.kind === 'fishingShip').length]
  const [lumber, ...others] = JOBS
  return [...lines([lumber], found), idle, ...lines(others, found), ships].filter(([, n]) => n > 0)
}
