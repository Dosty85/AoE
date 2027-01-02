import { ResourceKind } from '../types'
import type { Age } from './ages'
import { Attack, ByClass, ClassTag, Cost, EntityDef, ShotKind } from './defs'
import { TEMPO, hundredths, seconds } from './tempo'

export interface BuildingDef extends EntityDef {
  radius: number // půdorys: poloměr v dlaždicích kolem středu, 0 = 1×1, 1 = 3×3, u brány 3×1
  drops: readonly ResourceKind[] // co sem vesničan odnese
  pop: number // o kolik zvedne strop populace
  arrows: number // kolik střel vyletí najednou bez posádky
  maxArrows: number // s posádkou nejvýš tolik
  trainSpeed: number // násobek rychlosti výcviku
  farm: boolean // pole: průchozí, dává jídlo
  gate: boolean // projde majitel a spojenci, zamčenou nikdo
  marble?: Marble
  apostles?: Apostles
  bounty?: number // zlato pro odvěkého soupeře, který ji zboří
}

/** Jednou za čas vypadne na zem kulička se zlatem. */
interface Marble {
  every: number
  lasts: number
  gold: number
}

/** Jednou za čas se nepřátelé kolem zastaví podívat. */
interface Apostles {
  every: number
  lasts: number
  radius: number
  factor: number
}

/** Řádek s původními čísly, na naše je převádí `convert`. */
interface Row {
  name: string
  age: Age
  cost: Cost
  time: number
  hp: number
  armour: [number, number]
  damage?: number
  range?: number
  reload?: number
  classes: ClassTag[]
  bonus?: ByClass
  classArmor?: ByClass
  garrison?: number
  upgradeFrom?: string
  requiresTech?: string
  civ?: string
  maxCount?: number
  radius?: number
  sight?: number
  drops?: readonly ResourceKind[]
  pop?: number
  arrows?: number
  maxArrows?: number
  shot?: ShotKind
  farm?: boolean
  gate?: boolean
  shore?: boolean // stojí na břehu
  marble?: Marble
  apostles?: Apostles
  bounty?: number
}

const ALL: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']

// Odchylky od dokumentu: Town Center má brnění proti úderu 2 místo 3, jinak ho domobrana nezboří, a věk se
// týká až dalších, první dostane každý na začátku. Dům a kasárna mají naše ceny. Věže střílí i těsně pod sebe.
const rows = {
  townCenter: { name: 'Town Center', age: 'castle', cost: { wood: 275, stone: 100 }, time: 100, hp: 2400, armour: [2, 5], damage: 5, range: 6, reload: 2, classes: ['building', 'standardBuilding'], garrison: 15, radius: 1, sight: 9, drops: ALL, arrows: 1, maxArrows: 10 },
  house: { name: 'Dům', age: 'dark', cost: { wood: 30 }, time: 25, hp: 550, armour: [-2, 7], classes: ['building', 'standardBuilding'], pop: 5 },
  mill: { name: 'Mlýn', age: 'dark', cost: { wood: 100 }, time: 35, hp: 600, armour: [0, 7], classes: ['building', 'standardBuilding'], drops: ['food'], radius: 1 },
  lumberCamp: { name: 'Sklad dřeva', age: 'dark', cost: { wood: 100 }, time: 35, hp: 600, armour: [0, 7], classes: ['building', 'standardBuilding'], drops: ['wood'] },
  miningCamp: { name: 'Důl', age: 'dark', cost: { wood: 100 }, time: 35, hp: 600, armour: [0, 7], classes: ['building', 'standardBuilding'], drops: ['gold', 'stone'] },
  dock: { name: 'Přístav', age: 'dark', cost: { wood: 150 }, time: 35, hp: 1800, armour: [0, 7], damage: 3, range: 6, reload: 3, classes: ['building', 'standardBuilding'], bonus: { camel: 1 }, garrison: 5, radius: 1, drops: ['food'], maxArrows: 5, shore: true },
  farm: { name: 'Farma', age: 'dark', cost: { wood: 60 }, time: 15, hp: 480, armour: [0, 0], classes: ['building', 'standardBuilding'], radius: 1, farm: true },
  barracks: { name: 'Kasárna', age: 'dark', cost: { wood: 150 }, time: 50, hp: 1200, armour: [0, 7], classes: ['building', 'standardBuilding'], garrison: 10, radius: 1 },
  palisadeWall: { name: 'Palisáda', age: 'dark', cost: { wood: 3 }, time: 7, hp: 150, armour: [2, 5], classes: ['building', 'standardBuilding', 'wall'] },
  palisadeGate: { name: 'Brána v palisádě', age: 'dark', cost: { wood: 30 }, time: 30, hp: 240, armour: [2, 5], classes: ['building', 'standardBuilding', 'wall'], radius: 1, gate: true },
  archeryRange: { name: 'Střelnice', age: 'feudal', cost: { wood: 175 }, time: 50, hp: 1500, armour: [1, 8], classes: ['building', 'standardBuilding'], garrison: 10, radius: 1 },
  stable: { name: 'Stáje', age: 'feudal', cost: { wood: 175 }, time: 50, hp: 1500, armour: [1, 8], classes: ['building', 'standardBuilding'], garrison: 10, radius: 1 },
  blacksmith: { name: 'Kovárna', age: 'feudal', cost: { wood: 150 }, time: 40, hp: 1800, armour: [0, 7], classes: ['building', 'standardBuilding'], radius: 1 },
  market: { name: 'Tržiště', age: 'feudal', cost: { wood: 175 }, time: 60, hp: 1800, armour: [1, 8], classes: ['building', 'standardBuilding'], garrison: 10, radius: 1 },
  watchTower: { name: 'Strážní věž', age: 'feudal', cost: { wood: 35, stone: 125 }, time: 80, hp: 850, armour: [1, 7], damage: 5, range: 8, reload: 2, classes: ['building', 'standardBuilding', 'stoneDefense'], bonus: { spearman: 2, camel: 1, ship: 5 }, garrison: 5, sight: 10, arrows: 1, maxArrows: 5 },
  stoneWall: { name: 'Kamenná hradba', age: 'feudal', cost: { stone: 5 }, time: 10, hp: 1080, armour: [8, 10], classes: ['building', 'standardBuilding', 'stoneDefense', 'wall'], classArmor: { building: 16 } },
  gate: { name: 'Kamenná brána', age: 'feudal', cost: { stone: 30 }, time: 70, hp: 1650, armour: [8, 10], classes: ['building', 'standardBuilding', 'stoneDefense', 'wall'], classArmor: { building: 20 }, radius: 1, gate: true },
  siegeWorkshop: { name: 'Obléhací dílna', age: 'castle', cost: { wood: 200 }, time: 40, hp: 1500, armour: [1, 8], classes: ['building', 'standardBuilding'], garrison: 10, radius: 1 },
  monastery: { name: 'Klášter', age: 'castle', cost: { wood: 175 }, time: 40, hp: 2100, armour: [0, 7], classes: ['building', 'standardBuilding'], garrison: 10, radius: 1 },
  castle: { name: 'Hrad', age: 'castle', cost: { stone: 650 }, time: 200, hp: 4800, armour: [8, 11], damage: 11, range: 8, reload: 2, classes: ['building', 'castle', 'standardBuilding'], bonus: { spearman: 2 }, classArmor: { building: 8 }, garrison: 20, radius: 2, sight: 11, arrows: 5, maxArrows: 20 },
  university: { name: 'Univerzita', age: 'castle', cost: { wood: 200 }, time: 60, hp: 2100, armour: [2, 9], classes: ['building', 'standardBuilding'], radius: 1 },
  fortifiedWall: { name: 'Opevněná hradba', age: 'castle', cost: { stone: 5 }, time: 10, hp: 3000, armour: [12, 12], classes: ['building', 'standardBuilding', 'stoneDefense', 'wall'], classArmor: { building: 24 }, upgradeFrom: 'stoneWall' },
  guardTower: { name: 'Hlídková věž', age: 'castle', cost: { wood: 35, stone: 125 }, time: 80, hp: 1500, armour: [2, 8], damage: 7, range: 8, reload: 2, classes: ['building', 'standardBuilding', 'stoneDefense'], bonus: { spearman: 2, camel: 1, ship: 7 }, garrison: 5, upgradeFrom: 'watchTower', sight: 10, arrows: 1, maxArrows: 5 },
  keep: { name: 'Tvrz', age: 'imperial', cost: { wood: 35, stone: 125 }, time: 80, hp: 2250, armour: [3, 9], damage: 8, range: 8, reload: 2, classes: ['building', 'standardBuilding', 'stoneDefense'], bonus: { spearman: 2, camel: 1, ship: 8 }, garrison: 5, upgradeFrom: 'guardTower', sight: 10, arrows: 1, maxArrows: 5 },
  bombardTower: { name: 'Dělová věž', age: 'imperial', cost: { gold: 100, stone: 125 }, time: 80, hp: 2220, armour: [3, 9], damage: 120, range: 8, reload: 6, classes: ['building', 'gunpowder', 'standardBuilding', 'stoneDefense'], bonus: { camel: 1, ship: 40 }, garrison: 5, requiresTech: 'bombardTowerTech', sight: 10, arrows: 1, maxArrows: 1, shot: 'ball' },
  wonder: { name: 'Div světa', age: 'imperial', cost: { wood: 1000, gold: 1000, stone: 1000 }, time: 3500, hp: 4800, armour: [3, 10], classes: ['building'], radius: 2 },
  orloj: { name: 'Orloj', age: 'castle', cost: { stone: 200, gold: 111 }, time: 60, hp: 600, armour: [2, 9], classes: ['building'], civ: 'brnane', maxCount: 1, marble: { every: 660, lasts: 30, gold: 111 }, bounty: 111 },
  orlojPraha: { name: 'Ten pravý orloj', age: 'castle', cost: { stone: 200, gold: 100 }, time: 60, hp: 600, armour: [2, 9], classes: ['building'], civ: 'prazaci', maxCount: 1, apostles: { every: 600, lasts: 6, radius: 6, factor: 0.5 }, bounty: 111 },
} satisfies Record<string, Row>

export type BuildingKind = keyof typeof rows

/** Časy staveb, které už jsou vyladěné hraním. */
const TUNED_TIME: Partial<Record<string, number>> = { townCenter: 60, barracks: 20, lumberCamp: 12, miningCamp: 12, mill: 12, dock: 12 }

function attackOf(r: Row): Attack | null {
  if (!r.damage) return null
  return {
    damage: r.damage,
    type: 'pierce',
    range: r.range!,
    reload: hundredths(r.reload! * TEMPO.reload),
    shot: r.shot ?? 'arrow',
    ...(r.bonus && { bonus: r.bonus }),
  }
}

function convert(kind: BuildingKind): BuildingDef {
  const r: Row = rows[kind]
  const { classArmor, upgradeFrom, requiresTech, civ, maxCount, marble, apostles, bounty } = r
  return {
    name: r.name,
    cost: r.cost,
    time: TUNED_TIME[kind] ?? seconds(r.time, TEMPO.build),
    hp: r.hp,
    armour: { melee: r.armour[0], pierce: r.armour[1] },
    attack: attackOf(r),
    sight: r.sight ?? 5,
    classes: r.classes,
    domain: r.shore ? 'water' : 'land',
    age: r.age,
    garrison: r.garrison ?? 0,
    radius: r.radius ?? 0,
    drops: r.drops ?? [],
    pop: r.pop ?? 0,
    arrows: r.arrows ?? 0,
    maxArrows: r.maxArrows ?? 0,
    trainSpeed: 1,
    farm: r.farm ?? false,
    gate: r.gate ?? false,
    ...(classArmor && { classArmor }),
    ...(upgradeFrom && { upgradeFrom }),
    ...(requiresTech && { requiresTech }),
    ...(civ && { civ }),
    ...(maxCount && { maxCount }),
    ...(marble && { marble }),
    ...(apostles && { apostles }),
    ...(bounty && { bounty }),
  }
}

export const BUILDING_KINDS = Object.keys(rows) as BuildingKind[]
export const BUILDINGS = Object.fromEntries(BUILDING_KINDS.map((k) => [k, convert(k)])) as Record<BuildingKind, BuildingDef>
