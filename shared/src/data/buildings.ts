import { ResourceKind } from '../types'
import { EntityDef } from './defs'

export interface BuildingDef extends EntityDef {
  radius: number // půdorys: poloměr v dlaždicích kolem středu, 0 = 1×1, 1 = 3×3
  drops: readonly ResourceKind[] // co sem vesničan odnese
  pop: number // o kolik zvedne strop populace
}

const ALL: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']

const table = {
  townCenter: {
    name: 'Town Center',
    cost: { wood: 275, stone: 100 },
    time: 60,
    hp: 2400,
    armour: { melee: 8, pierce: 10 },
    attack: { damage: 12, type: 'pierce', range: 6, reload: 1, shot: 'arrow' },
    sight: 9,
    classes: ['building'],
    domain: 'land',
    radius: 1,
    drops: ALL,
    pop: 0,
  },
  house: {
    name: 'Dům',
    cost: { wood: 30 },
    time: 8,
    hp: 400,
    armour: { melee: 5, pierce: 8 },
    attack: null,
    sight: 3,
    classes: ['building'],
    domain: 'land',
    radius: 0,
    drops: [],
    pop: 5,
  },
  barracks: {
    name: 'Kasárna',
    cost: { wood: 150 },
    time: 20,
    hp: 1000,
    armour: { melee: 6, pierce: 9 },
    attack: null,
    sight: 5,
    classes: ['building'],
    domain: 'land',
    radius: 1,
    drops: [],
    pop: 0,
  },
  lumberCamp: {
    name: 'Sklad dřeva',
    cost: { wood: 100 },
    time: 12,
    hp: 500,
    armour: { melee: 5, pierce: 8 },
    attack: null,
    sight: 4,
    classes: ['building'],
    domain: 'land',
    radius: 0,
    drops: ['wood'],
    pop: 0,
  },
  miningCamp: {
    name: 'Důl',
    cost: { wood: 100 },
    time: 12,
    hp: 500,
    armour: { melee: 5, pierce: 8 },
    attack: null,
    sight: 4,
    classes: ['building'],
    domain: 'land',
    radius: 0,
    drops: ['gold', 'stone'],
    pop: 0,
  },
  mill: {
    name: 'Mlýn',
    cost: { wood: 100 },
    time: 12,
    hp: 500,
    armour: { melee: 5, pierce: 8 },
    attack: null,
    sight: 4,
    classes: ['building'],
    domain: 'land',
    radius: 0,
    drops: ['food'],
    pop: 0,
  },
} satisfies Record<string, BuildingDef>

export type BuildingKind = keyof typeof table
export const BUILDINGS: Record<BuildingKind, BuildingDef> = table
export const BUILDING_KINDS = Object.keys(table) as BuildingKind[]
