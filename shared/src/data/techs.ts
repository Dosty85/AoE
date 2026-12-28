import { AGES, AGE_NAME, Age } from './ages'
import type { BuildingKind } from './buildings'
import { Cost } from './defs'
import type { Effect } from './effects'
import { TEMPO, seconds } from './tempo'
import { UNITS, UNIT_KINDS, UnitKind } from './units'

export interface TechDef {
  name: string
  building: BuildingKind
  age: Age
  cost: Cost
  time: number // sekundy výzkumu
  requires?: string // předchozí technologie
  civ?: string
  effects?: readonly Effect[]
  replaces?: readonly [string, string] // změní všechny stojící kusy na vyšší stupeň
  raises?: readonly (readonly [string, string])[] // totéž pro víc linií najednou, co národ nemá, zůstane
  advances?: Age // přechod do dalšího věku
  slows?: { factor: number; radius: number; around: readonly BuildingKind[] } // zpomalí nepřátele u budov
}

// Časy jsou původní, převádí je `TEMPO`.
const rows = {
  loom: { name: 'Tkalcovský stav', building: 'townCenter', age: 'dark', cost: { gold: 50 }, time: 25, effects: [{ stat: 'hp', op: 'add', value: 15, units: ['villager'] }, { stat: 'meleeArmor', op: 'add', value: 1, units: ['villager'] }, { stat: 'pierceArmor', op: 'add', value: 2, units: ['villager'] }] },
  wheelbarrow: { name: 'Trakař', building: 'townCenter', age: 'feudal', cost: { food: 175, wood: 50 }, time: 75, effects: [{ stat: 'carryCapacity', op: 'mul', value: 1.25, units: ['villager'] }, { stat: 'speed', op: 'mul', value: 1.1, units: ['villager'] }] },
  doubleBitAxe: { name: 'Dvojbřitá sekera', building: 'lumberCamp', age: 'feudal', cost: { food: 100, wood: 50 }, time: 25, effects: [{ stat: 'gatherRate', op: 'mul', value: 1.2, resource: 'wood' }] },
  bowSaw: { name: 'Oblouková pila', building: 'lumberCamp', age: 'castle', cost: { food: 150, wood: 100 }, time: 50, requires: 'doubleBitAxe', effects: [{ stat: 'gatherRate', op: 'mul', value: 1.2, resource: 'wood' }] },
  horseCollar: { name: 'Chomout', building: 'mill', age: 'feudal', cost: { food: 75, wood: 75 }, time: 20, effects: [{ stat: 'farmFood', op: 'add', value: 75 }] },
  goldMining: { name: 'Těžba zlata', building: 'miningCamp', age: 'feudal', cost: { food: 100, wood: 75 }, time: 30, effects: [{ stat: 'gatherRate', op: 'mul', value: 1.15, resource: 'gold' }] },
  stoneMining: { name: 'Těžba kamene', building: 'miningCamp', age: 'feudal', cost: { food: 100, wood: 75 }, time: 30, effects: [{ stat: 'gatherRate', op: 'mul', value: 1.15, resource: 'stone' }] },
  forging: { name: 'Kování', building: 'blacksmith', age: 'feudal', cost: { food: 150 }, time: 50, effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['infantry', 'cavalry'] }] },
  ironCasting: { name: 'Lití železa', building: 'blacksmith', age: 'castle', cost: { food: 220, gold: 120 }, time: 75, requires: 'forging', effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['infantry', 'cavalry'] }] },
  scaleMailArmor: { name: 'Šupinová zbroj', building: 'blacksmith', age: 'feudal', cost: { food: 100 }, time: 40, effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['infantry'] }, { stat: 'pierceArmor', op: 'add', value: 1, groups: ['infantry'] }] },
  scaleBardingArmor: { name: 'Šupinová zbroj koní', building: 'blacksmith', age: 'feudal', cost: { food: 150 }, time: 45, effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['cavalry'] }, { stat: 'pierceArmor', op: 'add', value: 1, groups: ['cavalry'] }] },
  paddedArcherArmor: { name: 'Vycpávaná zbroj', building: 'blacksmith', age: 'feudal', cost: { food: 100 }, time: 40, effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['rangedArmor'] }, { stat: 'pierceArmor', op: 'add', value: 1, groups: ['rangedArmor'] }] },
  fletching: { name: 'Opeření šípů', building: 'blacksmith', age: 'feudal', cost: { food: 100, gold: 50 }, time: 30, effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }, { stat: 'attack', op: 'add', value: 1, buildings: ['townCenter'] }, { stat: 'range', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }] },
  bodkinArrow: { name: 'Průbojný hrot', building: 'blacksmith', age: 'castle', cost: { food: 200, gold: 100 }, time: 35, requires: 'fletching', effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }, { stat: 'attack', op: 'add', value: 1, buildings: ['townCenter'] }, { stat: 'range', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }] },
  bloodlines: { name: 'Pokrevní linie', building: 'stable', age: 'feudal', cost: { food: 150, gold: 100 }, time: 50, effects: [{ stat: 'hp', op: 'add', value: 20, groups: ['mounted'] }] },
  handCart: { name: 'Vozík', building: 'townCenter', age: 'castle', cost: { food: 300, wood: 200 }, time: 55, requires: 'wheelbarrow', effects: [{ stat: 'carryCapacity', op: 'mul', value: 1.5, units: ['villager'] }, { stat: 'speed', op: 'mul', value: 1.1, units: ['villager'] }] },
  heavyPlow: { name: 'Těžký pluh', building: 'mill', age: 'castle', cost: { food: 125, wood: 125 }, time: 40, requires: 'horseCollar', effects: [{ stat: 'farmFood', op: 'add', value: 125 }, { stat: 'farmCarryCapacity', op: 'add', value: 1 }] },
  cropRotation: { name: 'Střídání plodin', building: 'mill', age: 'imperial', cost: { food: 250, wood: 250 }, time: 70, requires: 'heavyPlow', effects: [{ stat: 'farmFood', op: 'add', value: 175 }] },
  twoManSaw: { name: 'Pila pro dva', building: 'lumberCamp', age: 'imperial', cost: { food: 300, wood: 200 }, time: 100, requires: 'bowSaw', effects: [{ stat: 'gatherRate', op: 'mul', value: 1.1, resource: 'wood' }] },
  goldShaftMining: { name: 'Zlaté šachty', building: 'miningCamp', age: 'castle', cost: { food: 175, wood: 75 }, time: 75, requires: 'goldMining', effects: [{ stat: 'gatherRate', op: 'mul', value: 1.15, resource: 'gold' }] },
  stoneShaftMining: { name: 'Kamenné šachty', building: 'miningCamp', age: 'castle', cost: { food: 175, wood: 75 }, time: 75, requires: 'stoneMining', effects: [{ stat: 'gatherRate', op: 'mul', value: 1.15, resource: 'stone' }] },
  chainMailArmor: { name: 'Kroužková zbroj', building: 'blacksmith', age: 'castle', cost: { food: 200, gold: 100 }, time: 55, requires: 'scaleMailArmor', effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['infantry'] }, { stat: 'pierceArmor', op: 'add', value: 1, groups: ['infantry'] }] },
  chainBardingArmor: { name: 'Kroužková zbroj koní', building: 'blacksmith', age: 'castle', cost: { food: 250, gold: 150 }, time: 60, requires: 'scaleBardingArmor', effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['cavalry'] }, { stat: 'pierceArmor', op: 'add', value: 1, groups: ['cavalry'] }] },
  leatherArcherArmor: { name: 'Kožená zbroj střelců', building: 'blacksmith', age: 'castle', cost: { food: 150, gold: 150 }, time: 55, requires: 'paddedArcherArmor', effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['rangedArmor'] }, { stat: 'pierceArmor', op: 'add', value: 1, groups: ['rangedArmor'] }] },
  blastFurnace: { name: 'Vysoká pec', building: 'blacksmith', age: 'imperial', cost: { food: 275, gold: 225 }, time: 100, requires: 'ironCasting', effects: [{ stat: 'attack', op: 'add', value: 2, groups: ['infantry', 'cavalry'] }] },
  plateMailArmor: { name: 'Plátová zbroj', building: 'blacksmith', age: 'imperial', cost: { food: 300, gold: 150 }, time: 70, requires: 'chainMailArmor', effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['infantry'] }, { stat: 'pierceArmor', op: 'add', value: 2, groups: ['infantry'] }] },
  plateBardingArmor: { name: 'Plátová zbroj koní', building: 'blacksmith', age: 'imperial', cost: { food: 350, gold: 200 }, time: 75, requires: 'chainBardingArmor', effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['cavalry'] }, { stat: 'pierceArmor', op: 'add', value: 2, groups: ['cavalry'] }] },
  ringArcherArmor: { name: 'Kroužková zbroj střelců', building: 'blacksmith', age: 'imperial', cost: { food: 250, gold: 250 }, time: 70, requires: 'leatherArcherArmor', effects: [{ stat: 'meleeArmor', op: 'add', value: 1, groups: ['rangedArmor'] }, { stat: 'pierceArmor', op: 'add', value: 2, groups: ['rangedArmor'] }] },
  bracer: { name: 'Nátepník', building: 'blacksmith', age: 'imperial', cost: { food: 300, gold: 200 }, time: 40, requires: 'bodkinArrow', effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }, { stat: 'attack', op: 'add', value: 1, buildings: ['townCenter'] }, { stat: 'range', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }] },
  husbandry: { name: 'Chov koní', building: 'stable', age: 'castle', cost: { food: 150 }, time: 40, effects: [{ stat: 'speed', op: 'mul', value: 1.1, groups: ['mounted'] }] },
  ballistics: { name: 'Balistika', building: 'university', age: 'castle', cost: { wood: 300, gold: 175 }, time: 60, effects: [{ stat: 'leadTarget', op: 'set', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }] },
  masonry: { name: 'Zednictví', building: 'university', age: 'castle', cost: { food: 150, wood: 175 }, time: 50, effects: [{ stat: 'hp', op: 'mul', value: 1.1, buildings: ['*'] }, { stat: 'meleeArmor', op: 'add', value: 1, buildings: ['*'] }, { stat: 'pierceArmor', op: 'add', value: 1, buildings: ['*'] }, { stat: 'classArmor', op: 'add', value: 3, targetClass: 'building', buildings: ['*'] }] },
  guardTowerTech: { name: 'Hlídková věž', building: 'university', age: 'castle', cost: { food: 100, wood: 250 }, time: 30, replaces: ['watchTower', 'guardTower'] },
  fortifiedWallTech: { name: 'Opevněná hradba', building: 'university', age: 'castle', cost: { food: 200, wood: 100 }, time: 50, replaces: ['stoneWall', 'fortifiedWall'] },
  architecture: { name: 'Architektura', building: 'university', age: 'imperial', cost: { food: 300, wood: 200 }, time: 70, requires: 'masonry', effects: [{ stat: 'hp', op: 'mul', value: 1.1, buildings: ['*'] }, { stat: 'meleeArmor', op: 'add', value: 1, buildings: ['*'] }, { stat: 'pierceArmor', op: 'add', value: 1, buildings: ['*'] }, { stat: 'classArmor', op: 'add', value: 3, targetClass: 'building', buildings: ['*'] }] },
  chemistry: { name: 'Chemie', building: 'university', age: 'imperial', cost: { food: 300, gold: 200 }, time: 100, effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['ranged', 'galleyLine', 'defense'] }] },
  siegeEngineers: { name: 'Obléhací inženýři', building: 'university', age: 'imperial', cost: { food: 500, wood: 600 }, time: 45, effects: [{ stat: 'range', op: 'add', value: 1, groups: ['rangedSiege'] }, { stat: 'damageVsClass', op: 'mul', value: 1.2, targetClass: 'building', groups: ['siege'] }, { stat: 'damageVsClass', op: 'mul', value: 1.4, targetClass: 'building', groups: ['demolitionLine'] }] },
  keepTech: { name: 'Tvrz', building: 'university', age: 'imperial', cost: { food: 500, wood: 350 }, time: 75, requires: 'guardTowerTech', replaces: ['guardTower', 'keep'] },
  bombardTowerTech: { name: 'Dělová věž', building: 'university', age: 'imperial', cost: { food: 800, wood: 400 }, time: 60, requires: 'chemistry' },
  conscription: { name: 'Odvody', building: 'castle', age: 'imperial', cost: { food: 150, gold: 150 }, time: 60, effects: [{ stat: 'trainSpeed', op: 'mul', value: 1.33, buildings: ['barracks', 'archeryRange', 'stable', 'castle'] }] },
  hoardings: { name: 'Podsebití', building: 'castle', age: 'imperial', cost: { food: 400, wood: 400 }, time: 75, effects: [{ stat: 'hp', op: 'add', value: 1000, buildings: ['castle'] }] },
  yeomen: { name: 'Yeomani', building: 'castle', age: 'castle', cost: { wood: 750, gold: 450 }, time: 60, civ: 'britons', effects: [{ stat: 'range', op: 'add', value: 1, groups: ['footArcher', 'skirmisherLine'] }, { stat: 'attack', op: 'add', value: 2, groups: ['tower'] }] },
  chivalry: { name: 'Rytířství', building: 'castle', age: 'imperial', cost: { wood: 600, gold: 500 }, time: 40, civ: 'franks', effects: [{ stat: 'trainSpeed', op: 'mul', value: 1.4, buildings: ['stable'] }] },
  bogsveigar: { name: 'Bogsveigar', building: 'castle', age: 'imperial', cost: { food: 650, gold: 500 }, time: 40, civ: 'vikings', effects: [{ stat: 'attack', op: 'add', value: 1, groups: ['archerLine'] }] },
  greekFire: { name: 'Řecký oheň', building: 'castle', age: 'castle', cost: { food: 250, gold: 300 }, time: 40, civ: 'byzantines', effects: [{ stat: 'range', op: 'add', value: 1, groups: ['fireLine'] }] },
  counterweights: { name: 'Protizávaží', building: 'castle', age: 'imperial', cost: { food: 650, gold: 500 }, time: 50, civ: 'saracens', effects: [{ stat: 'attack', op: 'mul', value: 1.15, groups: ['mangonelLine'] }, { stat: 'attack', op: 'mul', value: 1.15, units: ['trebuchet'] }] },
  drill: { name: 'Dril', building: 'castle', age: 'imperial', cost: { wood: 500, gold: 450 }, time: 60, civ: 'mongols', effects: [{ stat: 'speed', op: 'mul', value: 1.5, groups: ['siegeWorkshopUnits'] }] },
  holcans: { name: 'Holkanové', building: 'castle', age: 'imperial', cost: { food: 750, gold: 450 }, time: 70, civ: 'mayans', effects: [{ stat: 'hp', op: 'add', value: 40, groups: ['eagleLine'] }] },
  wagenburgTactics: { name: 'Vozová hradba', building: 'castle', age: 'castle', cost: { food: 300, gold: 300 }, time: 45, civ: 'bohemians', effects: [{ stat: 'speed', op: 'mul', value: 1.1, groups: ['gunpowder'] }] },
  dragonInTownHall: { name: 'Drak na radnici', building: 'castle', age: 'imperial', cost: { food: 700, gold: 500 }, time: 60, civ: 'brnane' },
  dugUpTown: { name: 'Rozkopaný štatl', building: 'castle', age: 'castle', cost: { wood: 300, stone: 200 }, time: 40, civ: 'brnane', slows: { factor: 0.85, radius: 6, around: ['townCenter', 'castle'] } },
  trdelnik: { name: 'Trdelník', building: 'monastery', age: 'castle', cost: { food: 300, wood: 100 }, time: 40, civ: 'prazaci', effects: [{ stat: 'income', op: 'mul', value: 1.5 }] },
  shem: { name: 'Šém', building: 'castle', age: 'imperial', cost: { food: 700, gold: 500 }, time: 60, civ: 'prazaci' },
  mediumWarships: { name: 'Válečné lodě', building: 'dock', age: 'castle', cost: { wood: 150, gold: 100 }, time: 50, raises: [['galley', 'warGalley'], ['fireGalley', 'fireShip']] },
  heavyWarships: { name: 'Těžké válečné lodě', building: 'dock', age: 'imperial', cost: { wood: 400, gold: 315 }, time: 65, requires: 'mediumWarships', raises: [['warGalley', 'galleon'], ['fireShip', 'fastFireShip']] },
} satisfies Record<string, TechDef>

const ages = {
  feudalAge: { cost: { food: 500 }, time: 130 },
  castleAge: { cost: { food: 800, gold: 200 }, time: 160 },
  imperialAge: { cost: { food: 1000, gold: 800 }, time: 190 },
}

/** `up:cavalier` = výzkum, který rytíře povýší na těžkého rytíře. */
export type TechId = keyof typeof rows | keyof typeof ages | `up:${UnitKind}`

const table: Record<string, TechDef> = { ...rows }
Object.entries(ages).forEach(([id, a], i) => {
  const to = AGES[i + 1]
  const requires = i ? Object.keys(ages)[i - 1] : undefined
  table[id] = { name: AGE_NAME[to], building: 'townCenter', age: AGES[i], ...a, requires, advances: to }
})
for (const kind of UNIT_KINDS) {
  const { name, trainedAt, age, civ, upgrade, upgradeFrom, requiresTech } = UNITS[kind]
  if (!upgrade || !upgradeFrom) continue
  const requires = UNITS[upgradeFrom as UnitKind].upgradeFrom ? `up:${upgradeFrom}` : requiresTech
  table[`up:${kind}`] = { name, building: trainedAt, age, cost: upgrade.cost, time: upgrade.time / TEMPO.research, requires, civ, replaces: [upgradeFrom, kind] }
}
for (const t of Object.values(table)) t.time = seconds(t.time, TEMPO.research)

export const TECHS = table as Record<TechId, TechDef>
/** Které stupně výzkum vymění za které. */
export const raisesOf = ({ replaces, raises }: TechDef): readonly (readonly [string, string])[] => raises ?? (replaces ? [replaces] : [])

export const TECH_IDS = Object.keys(table) as TechId[]
