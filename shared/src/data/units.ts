import type { BuildingKind } from './buildings'
import { EntityDef } from './defs'

export interface UnitDef extends EntityDef {
  speed: number // dlaždice za sekundu
  body: number // poloměr těla v dlaždicích, podle něj drží jednotky rozestup
  trainedAt: BuildingKind
  worker: boolean // těží, staví a opravuje
  aggressive: boolean // sama napadá nepřátele v dohledu
}

const table = {
  villager: {
    name: 'Vesničan',
    cost: { food: 50 },
    time: 6,
    hp: 40,
    armour: { melee: 0, pierce: 0 },
    attack: { damage: 3, type: 'melee', range: 1.2, reload: 1.3 },
    sight: 4,
    classes: ['villager'],
    domain: 'land',
    speed: 2.6,
    body: 0.22,
    trainedAt: 'townCenter',
    worker: true,
    aggressive: false,
  },
  soldier: {
    name: 'Voják',
    cost: { food: 60, gold: 20 },
    time: 8,
    hp: 70,
    armour: { melee: 0, pierce: 1 },
    attack: { damage: 11, type: 'melee', range: 1.3, reload: 1 },
    sight: 7,
    classes: ['infantry'],
    domain: 'land',
    speed: 2.2,
    body: 0.22,
    trainedAt: 'barracks',
    worker: false,
    aggressive: true,
  },
} satisfies Record<string, UnitDef>

export type UnitKind = keyof typeof table
export const UNITS: Record<UnitKind, UnitDef> = table
export const UNIT_KINDS = Object.keys(table) as UnitKind[]
