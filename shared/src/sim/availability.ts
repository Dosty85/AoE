import { Cost, TRAINS } from '../constants'
import { AGE_NEEDS, Age, reached } from '../data/ages'
import { BUILDINGS, BUILDING_KINDS } from '../data/buildings'
import { baseOf } from '../data/effects'
import { TECHS, TECH_IDS, TechId } from '../data/techs'
import { ResourceKind } from '../types'
import { BuildingKind, Entity, EntityKind, GameState, Player, UnitKind, isUnit, popCap, popUsed } from './state'
import { buildingDef, currentKind, hasBuilding, hasTech, hasUnit, techDef, unitDef } from './stats'

/** Proč akce teď nejde. Stejné pravidlo používá simulace i rozhraní, aby se nerozešly. */
export type Block =
  | { why: 'resources'; missing: Cost }
  | { why: 'population' }
  | { why: 'unfinished' }
  | { why: 'wrongBuilding' }
  | { why: 'civ' } // národ to nemá, nenabízet
  | { why: 'age'; age: Age }
  | { why: 'tech'; tech: TechId } // napřed tahle technologie
  | { why: 'limit'; max: number } // víc jich mít nejde
  | { why: 'buildings'; left: number } // k novému věku chybí budovy
  | { why: 'queued' } // už se zkoumá
  | { why: 'done' }
  | { why: 'noMarket' }
  | { why: 'notAlly' }

const KINDS: ResourceKind[] = ['wood', 'food', 'gold', 'stone']

export function costBlock(p: Player, cost: Cost): Block | null {
  const missing: Cost = {}
  for (const k of KINDS) {
    const need = cost[k] ?? 0
    // hráč vidí zásobu zaokrouhlenou dolů, chybějící kus proto počítáme ze stejného čísla
    if (p[k] < need) missing[k] = need - Math.floor(p[k])
  }
  return Object.keys(missing).length ? { why: 'resources', missing } : null
}

/** Kolik kusů hráč má, i ve frontách, schovaných a rozestavěných. */
function countOf(state: GameState, owner: number, kind: EntityKind): number {
  let n = 0
  for (const e of state.entities) {
    if (e.owner === owner) n += +(e.kind === kind) + e.garrison.filter((g) => g.kind === kind).length + e.queue.filter((q) => q.kind === kind).length
  }
  return n
}

function limitBlock(state: GameState, owner: number, kind: EntityKind, max: number | undefined): Block | null {
  return max !== undefined && countOf(state, owner, kind) >= max ? { why: 'limit', max } : null
}

const needsTech = (p: Player, tech: string | undefined): Block | null =>
  tech && !p.techs.includes(tech as TechId) ? { why: 'tech', tech: tech as TechId } : null

const needsAge = (p: Player, age: Age): Block | null => (reached(p.age, age) ? null : { why: 'age', age })

export function trainBlock(state: GameState, building: Entity, unit: UnitKind): Block | null {
  const first = baseOf(unit)
  if (isUnit(building.kind) || !TRAINS[building.kind].includes(first)) return { why: 'wrongBuilding' }
  const p = state.players[building.owner]
  if (!hasUnit(p, first)) return { why: 'civ' }
  if (building.buildLeft > 0) return { why: 'unfinished' }
  const now = currentKind(p, unit)
  const { cost, maxCount } = unitDef(p, now)
  const { age, requiresTech } = unitDef(p, first)
  return (
    needsAge(p, age) ??
    needsTech(p, requiresTech) ??
    limitBlock(state, p.id, now, maxCount) ??
    costBlock(p, cost) ??
    (popUsed(state, p.id) >= popCap(state, p.id) ? { why: 'population' } : null)
  )
}

export function buildBlock(state: GameState, player: number, kind: BuildingKind): Block | null {
  const p = state.players[player]
  const first = baseOf(kind)
  if (!hasBuilding(p, first) || (first === 'wonder' && !state.wonders)) return { why: 'civ' }
  const { cost, maxCount } = buildingDef(p, currentKind(p, kind))
  const { age, requiresTech } = buildingDef(p, first)
  return needsAge(p, age) ?? needsTech(p, requiresTech) ?? limitBlock(state, player, first, maxCount) ?? costBlock(p, cost)
}

/** Kolik budov ještě chybí do dalšího věku. */
export function ageBuildingsLeft(state: GameState, player: number, to: Exclude<Age, 'dark'>): number {
  const { count, of, instead } = AGE_NEEDS[to]
  const has = (k: BuildingKind): boolean => state.entities.some((e) => e.owner === player && e.kind === k && e.buildLeft <= 0)
  return instead && has(instead) ? 0 : Math.max(0, count - of.filter(has).length)
}

export function researchBlock(state: GameState, building: Entity, tech: TechId): Block | null {
  if (TECHS[tech].building !== building.kind) return { why: 'wrongBuilding' }
  const p = state.players[building.owner]
  if (!hasTech(p, tech)) return { why: 'civ' }
  if (p.techs.includes(tech)) return { why: 'done' }
  if (building.buildLeft > 0) return { why: 'unfinished' }
  if (state.entities.some((e) => e.owner === p.id && e.queue.some((q) => q.kind === tech))) return { why: 'queued' }
  const { age, cost, requires, advances } = techDef(p, tech)
  const left = advances && advances !== 'dark' && reached(p.age, age) ? ageBuildingsLeft(state, p.id, advances) : 0
  return needsTech(p, requires) ?? needsAge(p, age) ?? (left ? { why: 'buildings', left } : costBlock(p, cost))
}

// ---- nabídka pro rozhraní, co národ nemá, v ní není ----
/** Co budova cvičí, každá linie v dnešním stupni. */
export function offeredUnits(state: GameState, building: Entity): UnitKind[] {
  if (isUnit(building.kind)) return []
  const p = state.players[building.owner]
  return TRAINS[building.kind].filter((u) => hasUnit(p, u)).map((u) => currentKind(p, u))
}

/** Co jde v budově zkoumat. Z každé řady jen další stupeň. */
export function offeredTechs(state: GameState, building: Entity): TechId[] {
  const p = state.players[building.owner]
  return TECH_IDS.filter((id) => {
    const t = TECHS[id]
    if (t.building !== building.kind || p.techs.includes(id) || !hasTech(p, id)) return false
    return !t.requires || TECHS[t.requires as TechId].building !== t.building || p.techs.includes(t.requires as TechId)
  })
}

/** Co národ umí stavět, každá linie v dnešním stupni. */
export function offeredBuildings(state: GameState, player: number): BuildingKind[] {
  const p = state.players[player]
  const has = (k: BuildingKind): boolean => hasBuilding(p, k) && (k !== 'wonder' || state.wonders)
  return BUILDING_KINDS.filter((k) => !BUILDINGS[k].upgradeFrom && has(k)).map((k) => currentKind(p, k))
}
