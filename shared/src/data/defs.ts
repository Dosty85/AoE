import { ResourceKind } from '../types'

export type Cost = Partial<Record<ResourceKind, number>>
export type Domain = 'land' | 'water'
/** Štítky, podle kterých se počítají bonusy (kopiník proti jízdě a podobně). */
export type ClassTag = 'villager' | 'infantry' | 'archer' | 'cavalry' | 'siege' | 'ship' | 'building'
/** Čím útok letí. Podle toho klient kreslí střelu. */
export type ShotKind = 'arrow'

export interface Attack {
  damage: number
  type: 'melee' | 'pierce'
  range: number // dosah v dlaždicích od půdorysu cíle
  reload: number // sekundy mezi údery
  bonus?: Partial<Record<ClassTag, number>>
  shot?: ShotKind // bez střely dopadne úder hned
}

/** Co mají jednotky a budovy společného. */
export interface EntityDef {
  name: string
  cost: Cost
  time: number // sekundy výcviku nebo stavby jedním vesničanem
  hp: number
  armour: { melee: number; pierce: number }
  attack: Attack | null
  sight: number
  classes: readonly ClassTag[]
  domain: Domain
}
