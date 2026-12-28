import { TRAINS } from '../../constants'
import { BUILDINGS, BUILDING_KINDS, BuildingKind } from '../../data/buildings'
import { Cost } from '../../data/defs'
import { UNITS, UNIT_KINDS, UnitKind } from '../../data/units'
import { ResourceKind } from '../../types'
import { EntityKind, isUnit } from '../state'

// Kdo je na co, podle vlastností v tabulkách. Nová jednotka nebo budova se zapojí sama.

export const RESOURCES: readonly ResourceKind[] = ['food', 'wood', 'gold', 'stone']

export const total = (c: Cost): number => RESOURCES.reduce((n, k) => n + (c[k] ?? 0), 0)

/** Bojová jednotka, která dojde po souši. */
export const isFighter = (k: EntityKind): boolean => isUnit(k) && !UNITS[k].worker && !!UNITS[k].attack && UNITS[k].domain === 'land'

export const WORKERS: readonly UnitKind[] = UNIT_KINDS.filter((k) => UNITS[k].worker)
export const FIGHTERS: readonly UnitKind[] = UNIT_KINDS.filter(isFighter)

/** Hlavní budova: cvičí vesničany. */
export const isCenter = (k: EntityKind): boolean => !isUnit(k) && TRAINS[k].some((u) => UNITS[u].worker)
export const CENTERS: readonly BuildingKind[] = BUILDING_KINDS.filter(isCenter)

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
