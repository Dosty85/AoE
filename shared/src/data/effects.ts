import type { Age } from './ages'
import type { BuildingKind } from './buildings'
import type { ClassTag } from './defs'
import type { UnitKind } from './units'
import { BUILDINGS, BUILDING_KINDS } from './buildings'
import { UNITS, UNIT_KINDS } from './units'

export type Stat =
  | 'hp'
  | 'attack'
  | 'attackSpeed'
  | 'bonusDamage'
  | 'damageVsClass'
  | 'classArmor'
  | 'meleeArmor'
  | 'pierceArmor'
  | 'range'
  | 'speed'
  | 'leadTarget'
  | 'cost'
  | 'cost.wood'
  | 'age'
  | 'popProvided'
  | 'trainSpeed'
  | 'carryCapacity'
  | 'farmCarryCapacity'
  | 'farmFood'
  | 'gatherRate'
  | 'income'
  | 'resourceAmount'
  | 'startVillagers'
  | 'startFood'
  | 'garrison'
/** Z čeho vesničan těží, `shipFish` je rybářská loď. */
export type Source = 'wood' | 'gold' | 'stone' | 'berries' | 'farm' | 'sheep' | 'hunt' | 'shoreFish' | 'shipFish'

/** Účinek technologie nebo národa. Cíle se sčítají, u linie platí pro všechny stupně. */
export interface Effect {
  stat: Stat
  op: 'mul' | 'add' | 'set'
  value?: number | Age
  byAge?: Partial<Record<Age, number>> // celková hodnota od daného věku, ne přírůstek
  fromAge?: Age
  units?: readonly string[]
  groups?: readonly string[]
  buildings?: readonly string[] // '*' = všechny
  techs?: readonly string[]
  resource?: Source
  targetClass?: ClassTag
}

export type Kind = UnitKind | BuildingKind

const next = new Map<Kind, Kind>()
for (const k of UNIT_KINDS) if (UNITS[k].upgradeFrom) next.set(UNITS[k].upgradeFrom as Kind, k)
for (const k of BUILDING_KINDS) if (BUILDINGS[k].upgradeFrom) next.set(BUILDINGS[k].upgradeFrom as Kind, k)

const upgradeFrom = (k: Kind): Kind | undefined =>
  (k in UNITS ? UNITS[k as UnitKind].upgradeFrom : BUILDINGS[k as BuildingKind]?.upgradeFrom) as Kind | undefined

/** První stupeň linie: šampion → soldier. */
export function baseOf<K extends Kind>(kind: K): K {
  let k: Kind = kind
  for (let below = upgradeFrom(k); below; below = upgradeFrom(k)) k = below
  return k as K
}

/** Stupně od daného nahoru. */
export function lineFrom<K extends Kind>(kind: K): K[] {
  const line: Kind[] = [kind]
  for (let up = next.get(kind); up; up = next.get(up)) line.push(up)
  return line as K[]
}

/** Skupiny jmenují první stupně, vyšší se doplní samy. */
export const GROUPS: Record<string, readonly Kind[]> = {
  archerLine: ['archer'],
  spearmanLine: ['spearman'],
  skirmisherLine: ['skirmisher'],
  scoutLine: ['scoutCavalry'],
  camelLine: ['camelRider'],
  mamelukeLine: ['mameluke'],
  eagleLine: ['eagleScout'],
  mangonelLine: ['mangonel'],
  infantry: ['soldier', 'spearman', 'eagleScout', 'throwingAxeman', 'berserk', 'defenestrator'],
  cavalry: ['scoutCavalry', 'knight', 'camelRider', 'cataphract', 'mameluke', 'salina'],
  footArcher: ['archer', 'longbowman', 'plumedArcher'],
  mountedArcher: ['cavalryArcher', 'mangudai'],
  ranged: ['archer', 'longbowman', 'plumedArcher', 'skirmisher', 'cavalryArcher', 'mangudai'],
  rangedArmor: ['archer', 'longbowman', 'plumedArcher', 'skirmisher', 'cavalryArcher', 'mangudai', 'handCannoneer'],
  mounted: ['scoutCavalry', 'knight', 'camelRider', 'cataphract', 'mameluke', 'cavalryArcher', 'mangudai', 'salina'],
  siege: ['batteringRam', 'mangonel', 'scorpion', 'bombardCannon', 'trebuchet'],
  rangedSiege: ['mangonel', 'scorpion', 'bombardCannon', 'trebuchet', 'cannonGalleon'],
  siegeWorkshopUnits: ['batteringRam', 'mangonel', 'scorpion', 'bombardCannon'],
  gunpowder: ['handCannoneer', 'bombardCannon', 'hussiteWagon', 'cannonGalleon'],
  galleyLine: ['galley'],
  fireLine: ['fireGalley'],
  demolitionLine: ['demolitionRaft'],
  warship: ['galley', 'fireGalley', 'demolitionRaft', 'cannonGalleon'],
  tower: ['watchTower'],
  defense: ['watchTower', 'castle'],
}

const targets = new Map<Effect, ReadonlySet<Kind>>()

/** Jednotky a budovy, na které účinek míří. */
export function targetsOf(e: Effect): ReadonlySet<Kind> {
  const known = targets.get(e)
  if (known) return known
  const named = [...(e.units ?? []), ...(e.groups ?? []).flatMap((g) => GROUPS[g])] as Kind[]
  for (const b of e.buildings ?? []) named.push(...(b === '*' ? BUILDING_KINDS : [b as Kind]))
  const all = new Set(named.flatMap(lineFrom))
  targets.set(e, all)
  return all
}
