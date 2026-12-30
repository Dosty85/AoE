import { ResourceKind } from '../types'
import type { Age } from './ages'

export type Cost = Partial<Record<ResourceKind, number>>
export type Domain = 'land' | 'water'
/** Štítky, podle kterých se počítají bonusy (kopiník proti jízdě a podobně). */
export type ClassTag =
  | 'villager'
  | 'infantry'
  | 'shockInfantry'
  | 'spearman'
  | 'archer'
  | 'skirmisher'
  | 'mountedArcher'
  | 'cavalry'
  | 'camel'
  | 'mameluke'
  | 'monk'
  | 'gunpowder'
  | 'siege'
  | 'heavySiege'
  | 'heavySiege2'
  | 'uniqueUnit'
  | 'ship'
  | 'longRangeShip'
  | 'fireShip'
  | 'building'
  | 'standardBuilding'
  | 'stoneDefense'
  | 'wall'
  | 'castle'
export type ByClass = Partial<Record<ClassTag, number>>
/** Čím útok letí. Podle toho klient kreslí střelu. */
export type ShotKind = 'arrow' | 'bolt' | 'axe' | 'stone' | 'ball' | 'fire'

export interface Armour {
  melee: number
  pierce: number
}

export interface Attack {
  damage: number
  type: 'melee' | 'pierce'
  range: number // dosah v dlaždicích od půdorysu cíle
  reload: number // sekundy mezi údery
  bonus?: ByClass
  shot?: ShotKind // bez střely dopadne úder hned
  minRange?: number // blíž nestřílí
  accuracy?: number // pravděpodobnost zásahu jednotky, chybí = 1
  blast?: number // poloměr plošného poškození
  splash?: number // kolik dostane okolí cíle, všude stejně; chybí = ke kraji slábne na polovinu
  through?: boolean // střela projde řadou
  friendlyFire?: boolean // plocha zraní i vlastní jednotky
  lead?: boolean // míří před pohybující se cíl
  versus?: ByClass // násobek celého poškození proti třídě
  selfDestruct?: boolean // úderem se sama zničí
}

/** Co mají jednotky a budovy společného. */
export interface EntityDef {
  name: string
  cost: Cost
  time: number // sekundy výcviku nebo stavby jedním vesničanem
  hp: number
  armour: Armour
  classArmor?: ByClass // o kolik sníží bonus proti dané třídě
  attack: Attack | null
  sight: number
  classes: readonly ClassTag[]
  domain: Domain // kde se pohybuje, budova na vodě stojí na břehu
  age: Age
  garrison: number // kolik jednotek se schová uvnitř
  upgradeFrom?: string // vyšší stupeň: nejde vyrobit zvlášť, nahradí nižší po výzkumu
  requiresTech?: string
  civ?: string // má ji jen tenhle národ
  maxCount?: number
}
