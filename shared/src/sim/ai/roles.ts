import { TRAINS } from '../../constants'
import { BUILDINGS, BUILDING_KINDS, BuildingKind } from '../../data/buildings'
import { Cost } from '../../data/defs'
import { UNITS, UNIT_KINDS, UnitKind } from '../../data/units'
import { ResourceKind } from '../../types'
import { EntityKind, isAnimal, isUnit } from '../state'

// Kdo je na co, podle vlastností v tabulkách. Nová jednotka nebo budova se zapojí sama.
// Seznamy jmenují jen první stupně linií, vyšší za ně dosadí příkaz k výcviku.

export const RESOURCES: readonly ResourceKind[] = ['food', 'wood', 'gold', 'stone']

export const total = (c: Cost): number => RESOURCES.reduce((n, k) => n + (c[k] ?? 0), 0)

/** Bojová jednotka, která dojde po souši, i s beranidly. */
export const isFighter = (k: EntityKind): boolean => isUnit(k) && !isAnimal(k) && !UNITS[k].worker && !!UNITS[k].attack && UNITS[k].domain === 'land'
/** Saň a obr: na ty se nechodí po jednom a vesničané před nimi utíkají. */
export const isBrute = (k: EntityKind): boolean => k === 'san' || k === 'giant'
/** Bije jen do budov. */
export const isRam = (k: EntityKind): boolean => isUnit(k) && !!UNITS[k].siege
const SMASH = 100 // bonus proti budovám, od kterého je jednotka hlavně na bourání
/** Je hlavně na bourání: beranidlo, trebuchet i kanon. */
export const isBreaker = (k: EntityKind): boolean => isRam(k) || (isFighter(k) && (UNITS[k as UnitKind].attack!.bonus?.building ?? 0) >= SMASH)

const FIRST: readonly UnitKind[] = UNIT_KINDS.filter((k) => !UNITS[k].upgradeFrom)
export const WORKERS: readonly UnitKind[] = FIRST.filter((k) => UNITS[k].worker)
export const FIGHTERS: readonly UnitKind[] = FIRST.filter((k) => isFighter(k) && !isBreaker(k))
export const BREAKERS: readonly UnitKind[] = FIRST.filter(isBreaker)

/** Hlavní budova: cvičí vesničany. */
export const isCenter = (k: EntityKind): boolean => !isUnit(k) && TRAINS[k].some((u) => UNITS[u].worker)
export const CENTERS: readonly BuildingKind[] = BUILDING_KINDS.filter(isCenter)
export const isWall = (k: EntityKind): boolean => !isUnit(k) && BUILDINGS[k].classes.includes('wall')

const cheapest = (kinds: BuildingKind[], price: (k: BuildingKind) => number): BuildingKind[] => kinds.sort((a, b) => price(a) - price(b))

/** Domy od nejvýhodnějšího. */
export const HOUSES: readonly BuildingKind[] = cheapest(
  BUILDING_KINDS.filter((k) => BUILDINGS[k].pop > 0),
  (k) => total(BUILDINGS[k].cost) / BUILDINGS[k].pop,
)

/** Sklady dané suroviny od nejlevnějšího. */
export const campsFor = (r: ResourceKind): BuildingKind[] =>
  cheapest(
    BUILDING_KINDS.filter((k) => BUILDINGS[k].drops.includes(r)),
    (k) => total(BUILDINGS[k].cost),
  )
