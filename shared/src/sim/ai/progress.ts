import { AGES, AGE_NEEDS, Age } from '../../data/ages'
import { BuildingKind } from '../../data/buildings'
import { Effect, Stat, baseOf, targetsOf } from '../../data/effects'
import { TECHS, TECH_IDS, TechId } from '../../data/techs'
import { UnitKind } from '../../data/units'
import { ageBuildingsLeft, offeredTechs } from '../availability'
import { Vec, isUnit } from '../state'
import { currentKind, economyOf, techDef, unitDef } from '../stats'
import { choice, countLine } from './choice'
import { RAMS, isCenter, total } from './roles'
import { View, once, seconds, workerCount } from './view'
import { Wish, allowed, labFor, raise, study } from './wish'

const HORIZON = 240 // s, za jak dlouho se má výzkum vrátit
const HAUL = 0.35 // jaký díl času vesničan nosí
const COMING = { main: 10, second: 4 } // s kolika budoucími vojáky výzkum počítá
const TIED = 1.6 // výzkum v hlavní budově zdrží vesničany, musí se vyplatit víc

/** O kolik je vojsko cennější za každý přidaný bod nebo násobek. */
const GAIN: Partial<Record<Stat, (value: number, e: Effect) => number>> = {
  attack: (x, e) => (e.op === 'mul' ? x - 1 : x * 0.1),
  attackSpeed: (x) => (x - 1) / 2,
  hp: (x, e) => (e.op === 'mul' ? x - 1 : x * 0.006),
  meleeArmor: (x) => x * 0.06,
  pierceArmor: (x) => x * 0.05,
  range: (x) => x * 0.08,
  speed: (x) => (x - 1) / 2,
  leadTarget: () => 0.06,
}
const RUNG = 0.3 // povýšení celé linie

const nextAge = (v: View): Exclude<Age, 'dark'> | undefined => AGES[AGES.indexOf(v.player.age) + 1] as Exclude<Age, 'dark'> | undefined

/** Přechod do dalšího věku: napřed chybějící budovy, pak výzkum. */
export function advance(v: View, goal: number, site: (k: BuildingKind) => Vec | null): Wish[] {
  const to = nextAge(v)
  const when = to && v.profile.ages[to]
  if (!to || !when || seconds(v.state) < when.from || workerCount(v) < Math.min(when.workers, goal)) return []
  const left = ageBuildingsLeft(v.state, v.me, to)
  const { of } = AGE_NEEDS[to]
  if (left) {
    const coming = v.sites.filter((s) => of.includes(s.kind as BuildingKind)).length
    const missing = of.filter((k) => allowed(v, k) && ![...v.built, ...v.sites].some((b) => b.kind === k))
    missing.sort((a, b) => use(v, b) - use(v, a))
    return missing.slice(0, Math.max(0, left - coming)).map((k) => raise(v, k, 3, () => site(k), { calm: true }))
  }
  const tech = TECH_IDS.find((t) => TECHS[t].advances === to)!
  const lab = labFor(v, tech)
  return lab ? [study(v, lab, tech, { calm: true })] : []
}

/** K čemu všemu budova bude, když ji stejně musí postavit. */
function use(v: View, kind: BuildingKind): number {
  const plan = choice(v)
  const trains = (k: UnitKind | null | undefined): boolean => !!k && unitDef(v.player, k).trainedAt === kind
  const rams = v.profile.rams > 0 && RAMS.some((k) => trains(k))
  return +trains(plan?.main) * 50 + +trains(plan?.second) * 30 + +rams * 30 + TECH_IDS.filter((t) => TECHS[t].building === kind).length
}

/** Hodnota vojáků jedné linie, i těch, kteří teprve přijdou. */
function worthOf(v: View, line: UnitKind): number {
  const plan = choice(v)
  const more = plan?.main === line ? COMING.main : plan?.second === line ? COMING.second : 0
  return (countLine(v, line) + more) * total(unitDef(v.player, currentKind(v.player, line)).cost)
}

/** Linie, které má ve vojsku nebo je chce cvičit. */
const lines = (v: View): UnitKind[] =>
  once(v, 'lines', () => {
    const plan = choice(v)
    const all = new Set(v.army.map((e) => baseOf(e.kind as UnitKind)))
    if (plan) all.add(plan.main)
    if (plan?.second) all.add(plan.second)
    return [...all]
  })

/** Kolik surovin výzkum odhadem přinese nebo ušetří. */
export function benefit(v: View, tech: TechId): number {
  const { effects = [], replaces } = TECHS[tech]
  if (replaces) {
    const line = baseOf(replaces[0] as UnitKind)
    return isUnit(line) && lines(v).includes(line) ? worthOf(v, line) * RUNG : 0
  }
  return effects.reduce((n, e) => n + effectOf(v, e), 0)
}

function effectOf(v: View, e: Effect): number {
  const value = typeof e.value === 'number' ? e.value : 0
  const { gather, farmFood } = economyOf(v.player)
  const at = (r: Effect['resource']): number =>
    v.workers.filter((w) => w.gather && (r === 'farm' ? w.gather.farm !== undefined : w.gather.kind === r)).length
  if (e.stat === 'gatherRate' && e.resource) return at(e.resource) * gather[e.resource] * (value - 1) * HORIZON * (1 - HAUL)
  if (e.stat === 'carryCapacity') return v.workers.length * gather.wood * HAUL * (1 - 1 / value) * HORIZON
  if (e.stat === 'farmFood') return ((at('farm') * gather.farm * HORIZON) / farmFood) * 60 * (value / (farmFood + value))
  const gain = GAIN[e.stat]
  if (!gain) return 0
  const hits = targetsOf(e)
  return lines(v).reduce((n, k) => n + (hits.has(k) ? worthOf(v, k) * gain(value, e) : 0), 0)
}

/** Nejvýhodnější výzkum, který se vyplatí. Obtížnost určuje, jak ochotně. */
export function improve(v: View): Wish | null {
  if (!v.profile.upgrades) return null
  let top: { wish: Wish; ratio: number } | null = null
  for (const b of v.built) {
    if (b.queue.some((q) => !isUnit(q.kind))) continue
    for (const id of offeredTechs(v.state, b)) {
      if (TECHS[id].advances) continue
      const ratio = (benefit(v, id) * v.profile.upgrades) / total(techDef(v.player, id).cost)
      if (ratio <= (isCenter(b.kind) ? TIED : 1) || (top && ratio <= top.ratio)) continue
      const lab = labFor(v, id)
      if (lab) top = { wish: study(v, lab, id, { calm: true }), ratio }
    }
  }
  return top?.wish ?? null
}
