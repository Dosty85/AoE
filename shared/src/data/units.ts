import type { Age } from './ages'
import { ANIMAL_UNITS, AnimalKind } from './animals'
import type { BuildingKind } from './buildings'
import { Armour, Attack, ByClass, ClassTag, Cost, EntityDef, ShotKind } from './defs'
import { TEMPO, hundredths, seconds } from './tempo'
import { WILD_UNITS, WildKind } from './wild'

export interface UnitDef extends EntityDef {
  speed: number // dlaždice za sekundu
  body: number // poloměr těla v dlaždicích, podle něj drží jednotky rozestup
  trainedAt: BuildingKind
  worker: boolean // těží, staví a opravuje
  fisher?: boolean // loď, která loví ryby
  aggressive: boolean // sama napadá nepřátele v dohledu
  siege?: boolean // sama si vybírá jen budovy
  upgrade?: { cost: Cost; time: number } // výzkum, který sem povýší nižší stupeň
  upgradeTech?: string // nebo společný výzkum pro víc linií
  regen?: number // zdraví za sekundu mimo boj
  ejects?: { every: number; damage: number } // vyhazuje posádku z budov
  repair?: Cost // opravují ji vesničané, cena z nuly
  healable: boolean
  reach?: number // na jakou dálku mnich přetahuje
  stunSeconds?: number // mnich ji nepřevede, jen na tuhle dobu ochromí
  unpacked?: { armour: Armour; classes: readonly ClassTag[]; time: number } // střílí jen rozložená
}

/** Řádek s původními čísly, na naše je převádí `convert`. */
interface Row {
  name: string
  building: BuildingKind
  age: Age
  cost: Cost
  hp: number
  attack?: number
  type?: string
  armour: [number, number]
  range?: number
  minRange?: number
  reload?: number
  speed: number
  time: number
  sight: number
  classes: ClassTag[]
  bonus?: ByClass
  classArmor?: ByClass
  accuracy?: number
  blast?: number
  through?: boolean
  friendlyFire?: boolean
  shot?: ShotKind
  garrison?: number
  upgradeFrom?: string
  upgradeCost?: Cost
  upgradeTime?: number
  requiresTech?: string
  civ?: string
  maxCount?: number
  regen?: number
  ejects?: { every: number; damage: number }
  repair?: Cost
  healable?: boolean
  stunSeconds?: number
  fisher?: boolean
  selfDestruct?: boolean
  upgradeTech?: string
  unpacked?: { armour: [number, number]; classes: ClassTag[]; time: number }
}

// `soldier` je domobrana, první stupeň pěchoty s mečem. Id zůstalo kvůli grafice, zvukům a příkazům.
const rows = {
  villager: { name: 'Vesničan', building: 'townCenter', age: 'dark', cost: { food: 50 }, hp: 25, attack: 3, type: 'melee', armour: [0, 0], reload: 2, speed: 0.8, time: 25, sight: 4, classes: ['villager'], bonus: { building: 3, stoneDefense: 6, heavySiege2: 6 } },
  soldier: { name: 'Domobrana', building: 'barracks', age: 'dark', cost: { food: 60, gold: 20 }, hp: 40, attack: 4, type: 'melee', armour: [0, 0], reload: 2, speed: 0.9, time: 21, sight: 4, classes: ['infantry'] },
  manAtArms: { name: 'Zbrojnoš', building: 'barracks', age: 'feudal', cost: { food: 60, gold: 20 }, hp: 45, attack: 6, type: 'melee', armour: [0, 0], reload: 2, speed: 0.9, time: 21, sight: 4, classes: ['infantry'], bonus: { shockInfantry: 3, standardBuilding: 2 }, upgradeFrom: 'soldier', upgradeCost: { food: 100, gold: 40 }, upgradeTime: 40 },
  longSwordsman: { name: 'Mečíř', building: 'barracks', age: 'castle', cost: { food: 60, gold: 20 }, hp: 55, attack: 9, type: 'melee', armour: [1, 0], reload: 2, speed: 0.9, time: 21, sight: 4, classes: ['infantry'], bonus: { shockInfantry: 8, standardBuilding: 3 }, upgradeFrom: 'manAtArms', upgradeCost: { food: 150, gold: 65 }, upgradeTime: 40 },
  twoHandedSwordsman: { name: 'Obouručník', building: 'barracks', age: 'imperial', cost: { food: 60, gold: 20 }, hp: 60, attack: 11, type: 'melee', armour: [1, 0], reload: 2, speed: 0.9, time: 21, sight: 5, classes: ['infantry'], bonus: { shockInfantry: 9, standardBuilding: 4 }, upgradeFrom: 'longSwordsman', upgradeCost: { food: 200, gold: 100 }, upgradeTime: 45 },
  champion: { name: 'Šampion', building: 'barracks', age: 'imperial', cost: { food: 60, gold: 20 }, hp: 70, attack: 13, type: 'melee', armour: [1, 0], reload: 2, speed: 0.9, time: 21, sight: 5, classes: ['infantry'], bonus: { shockInfantry: 9, standardBuilding: 4 }, upgradeFrom: 'twoHandedSwordsman', upgradeCost: { food: 650, gold: 350 }, upgradeTime: 70 },
  spearman: { name: 'Kopiník', building: 'barracks', age: 'feudal', cost: { food: 35, wood: 25 }, hp: 45, attack: 3, type: 'melee', armour: [0, 0], reload: 3, speed: 1, time: 22, sight: 4, classes: ['infantry', 'spearman'], bonus: { shockInfantry: 1, standardBuilding: 1, cavalry: 15, camel: 12, ship: 9 } },
  pikeman: { name: 'Pikenýr', building: 'barracks', age: 'castle', cost: { food: 35, wood: 25 }, hp: 55, attack: 4, type: 'melee', armour: [0, 0], reload: 3, speed: 1, time: 22, sight: 4, classes: ['infantry', 'spearman'], bonus: { shockInfantry: 1, standardBuilding: 1, cavalry: 22, camel: 18, mameluke: 7, ship: 16 }, upgradeFrom: 'spearman', upgradeCost: { food: 160, gold: 90 }, upgradeTime: 35 },
  halberdier: { name: 'Halapartník', building: 'barracks', age: 'imperial', cost: { food: 35, wood: 25 }, hp: 60, attack: 6, type: 'melee', armour: [0, 0], reload: 3, speed: 1, time: 22, sight: 4, classes: ['infantry', 'spearman'], bonus: { shockInfantry: 1, standardBuilding: 1, cavalry: 32, camel: 26, mameluke: 7, ship: 17 }, upgradeFrom: 'pikeman', upgradeCost: { food: 300, gold: 600 }, upgradeTime: 50 },
  archer: { name: 'Lučištník', building: 'archeryRange', age: 'feudal', cost: { wood: 25, gold: 45 }, hp: 30, attack: 4, type: 'pierce', armour: [0, 0], range: 4, reload: 2, speed: 0.96, time: 35, sight: 6, classes: ['archer'], bonus: { spearman: 3 }, accuracy: 0.8, shot: 'arrow' },
  crossbowman: { name: 'Kušník', building: 'archeryRange', age: 'castle', cost: { wood: 25, gold: 45 }, hp: 35, attack: 5, type: 'pierce', armour: [0, 0], range: 5, reload: 2, speed: 0.96, time: 27, sight: 7, classes: ['archer'], bonus: { spearman: 3 }, accuracy: 0.85, shot: 'arrow', upgradeFrom: 'archer', upgradeCost: { food: 175, gold: 100 }, upgradeTime: 35 },
  arbalester: { name: 'Arbalestník', building: 'archeryRange', age: 'imperial', cost: { wood: 25, gold: 45 }, hp: 40, attack: 6, type: 'pierce', armour: [0, 0], range: 5, reload: 2, speed: 0.96, time: 27, sight: 7, classes: ['archer'], bonus: { spearman: 3 }, accuracy: 0.9, shot: 'arrow', upgradeFrom: 'crossbowman', upgradeCost: { food: 450, gold: 350 }, upgradeTime: 50 },
  skirmisher: { name: 'Harcovník', building: 'archeryRange', age: 'feudal', cost: { food: 25, wood: 35 }, hp: 30, attack: 2, type: 'pierce', armour: [0, 3], range: 4, minRange: 1, reload: 3, speed: 0.96, time: 26, sight: 6, classes: ['archer', 'skirmisher'], bonus: { spearman: 3, archer: 3, mameluke: 2 }, accuracy: 0.9, shot: 'arrow' },
  eliteSkirmisher: { name: 'Elitní harcovník', building: 'archeryRange', age: 'castle', cost: { food: 25, wood: 35 }, hp: 35, attack: 3, type: 'pierce', armour: [0, 4], range: 5, minRange: 1, reload: 3, speed: 0.96, time: 22, sight: 7, classes: ['archer', 'skirmisher'], bonus: { mountedArcher: 2, spearman: 4, archer: 4, mameluke: 2 }, accuracy: 0.9, shot: 'arrow', upgradeFrom: 'skirmisher', upgradeCost: { wood: 230, gold: 130 }, upgradeTime: 50 },
  cavalryArcher: { name: 'Jízdní lučištník', building: 'archeryRange', age: 'castle', cost: { wood: 40, gold: 60 }, hp: 50, attack: 6, type: 'pierce', armour: [0, 0], range: 4, reload: 2, speed: 1.4, time: 37, sight: 5, classes: ['archer', 'cavalry', 'mountedArcher'], bonus: { spearman: 2 }, accuracy: 0.5, shot: 'arrow' },
  heavyCavalryArcher: { name: 'Těžký jízdní lučištník', building: 'archeryRange', age: 'imperial', cost: { wood: 40, gold: 60 }, hp: 60, attack: 7, type: 'pierce', armour: [1, 0], range: 4, reload: 2, speed: 1.4, time: 30, sight: 6, classes: ['archer', 'cavalry', 'mountedArcher'], bonus: { spearman: 4 }, accuracy: 0.8, shot: 'arrow', upgradeFrom: 'cavalryArcher', upgradeCost: { food: 900, gold: 500 }, upgradeTime: 50 },
  handCannoneer: { name: 'Ručničkář', building: 'archeryRange', age: 'imperial', cost: { food: 45, gold: 50 }, hp: 40, attack: 17, type: 'pierce', armour: [1, 0], range: 7, reload: 3.45, speed: 0.96, time: 34, sight: 9, classes: ['archer', 'gunpowder'], bonus: { spearman: 1, infantry: 10, heavySiege: 2 }, accuracy: 0.75, shot: 'ball', requiresTech: 'chemistry' },
  scoutCavalry: { name: 'Průzkumník', building: 'stable', age: 'feudal', cost: { food: 80 }, hp: 45, attack: 3, type: 'melee', armour: [0, 2], reload: 2, speed: 1.2, time: 30, sight: 4, classes: ['cavalry'], bonus: { monk: 6 } },
  lightCavalry: { name: 'Lehká jízda', building: 'stable', age: 'castle', cost: { food: 80 }, hp: 60, attack: 7, type: 'melee', armour: [0, 2], reload: 2, speed: 1.5, time: 30, sight: 4, classes: ['cavalry'], bonus: { monk: 10 }, upgradeFrom: 'scoutCavalry', upgradeCost: { food: 150, gold: 50 }, upgradeTime: 45 },
  hussar: { name: 'Husar', building: 'stable', age: 'imperial', cost: { food: 80 }, hp: 75, attack: 7, type: 'melee', armour: [0, 2], reload: 1.9, speed: 1.5, time: 30, sight: 4, classes: ['cavalry'], bonus: { monk: 12 }, upgradeFrom: 'lightCavalry', upgradeCost: { food: 500, gold: 600 }, upgradeTime: 50 },
  knight: { name: 'Rytíř', building: 'stable', age: 'castle', cost: { food: 60, gold: 75 }, hp: 100, attack: 10, type: 'melee', armour: [2, 2], reload: 1.8, speed: 1.35, time: 30, sight: 4, classes: ['cavalry'] },
  cavalier: { name: 'Těžký rytíř', building: 'stable', age: 'imperial', cost: { food: 60, gold: 75 }, hp: 120, attack: 12, type: 'melee', armour: [2, 2], reload: 1.8, speed: 1.35, time: 30, sight: 4, classes: ['cavalry'], upgradeFrom: 'knight', upgradeCost: { food: 300, gold: 300 }, upgradeTime: 80 },
  paladin: { name: 'Paladin', building: 'stable', age: 'imperial', cost: { food: 60, gold: 75 }, hp: 160, attack: 14, type: 'melee', armour: [2, 3], reload: 1.9, speed: 1.35, time: 30, sight: 5, classes: ['cavalry'], upgradeFrom: 'cavalier', upgradeCost: { food: 1300, gold: 750 }, upgradeTime: 170 },
  camelRider: { name: 'Velbloudí jezdec', building: 'stable', age: 'castle', cost: { food: 55, gold: 60 }, hp: 100, attack: 6, type: 'melee', armour: [0, 0], reload: 2, speed: 1.45, time: 22, sight: 5, classes: ['camel'], bonus: { cavalry: 9, camel: 5, ship: 5 } },
  heavyCamelRider: { name: 'Těžký velbloudí jezdec', building: 'stable', age: 'imperial', cost: { food: 55, gold: 60 }, hp: 120, attack: 7, type: 'melee', armour: [0, 0], reload: 2, speed: 1.45, time: 22, sight: 5, classes: ['camel'], bonus: { cavalry: 18, camel: 9, mameluke: 7, ship: 9 }, upgradeFrom: 'camelRider', upgradeCost: { food: 325, gold: 360 }, upgradeTime: 105 },
  batteringRam: { name: 'Beranidlo', building: 'siegeWorkshop', age: 'castle', cost: { wood: 160, gold: 75 }, hp: 175, attack: 2, type: 'melee', armour: [-3, 180], reload: 5, speed: 0.6, time: 36, sight: 5, classes: ['heavySiege', 'siege'], bonus: { building: 150, siege: 40 }, garrison: 6 },
  cappedRam: { name: 'Kryté beranidlo', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 160, gold: 75 }, hp: 200, attack: 3, type: 'melee', armour: [-2, 190], reload: 5, speed: 0.6, time: 36, sight: 5, classes: ['heavySiege', 'siege'], bonus: { building: 160, siege: 50 }, classArmor: { heavySiege: 1 }, blast: 1.5, garrison: 6, upgradeFrom: 'batteringRam', upgradeCost: { food: 300 }, upgradeTime: 50 },
  siegeRam: { name: 'Obléhací beranidlo', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 160, gold: 75 }, hp: 270, attack: 4, type: 'melee', armour: [-1, 195], reload: 5, speed: 0.6, time: 36, sight: 5, classes: ['heavySiege', 'siege'], bonus: { building: 200, siege: 65 }, classArmor: { heavySiege: 2 }, blast: 2, garrison: 6, upgradeFrom: 'cappedRam', upgradeCost: { food: 1000 }, upgradeTime: 75 },
  mangonel: { name: 'Mangonel', building: 'siegeWorkshop', age: 'castle', cost: { wood: 160, gold: 135 }, hp: 50, attack: 40, type: 'melee', armour: [0, 6], range: 7, minRange: 3, reload: 6, speed: 0.6, time: 46, sight: 9, classes: ['siege'], bonus: { building: 35, siege: 12, heavySiege2: 40 }, blast: 1, shot: 'stone', friendlyFire: true },
  onager: { name: 'Onager', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 160, gold: 135 }, hp: 60, attack: 55, type: 'melee', armour: [0, 8], range: 8, minRange: 3, reload: 6, speed: 0.6, time: 46, sight: 10, classes: ['siege'], bonus: { building: 45, siege: 12, heavySiege2: 50 }, blast: 1.25, shot: 'stone', friendlyFire: true, upgradeFrom: 'mangonel', upgradeCost: { food: 800, gold: 500 }, upgradeTime: 75 },
  siegeOnager: { name: 'Obléhací onager', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 160, gold: 135 }, hp: 70, attack: 75, type: 'melee', armour: [0, 8], range: 8, minRange: 3, reload: 6, speed: 0.6, time: 46, sight: 10, classes: ['siege'], bonus: { building: 60, siege: 12, heavySiege2: 50 }, blast: 1.5, shot: 'stone', friendlyFire: true, upgradeFrom: 'onager', upgradeCost: { food: 1450, gold: 1000 }, upgradeTime: 150 },
  scorpion: { name: 'Škorpion', building: 'siegeWorkshop', age: 'castle', cost: { wood: 75, gold: 75 }, hp: 40, attack: 11, type: 'pierce', armour: [0, 7], range: 7, minRange: 2, reload: 3.6, speed: 0.65, time: 30, sight: 9, classes: ['siege'], bonus: { building: 3, heavySiege: 1, infantry: 1 }, shot: 'bolt', through: true },
  heavyScorpion: { name: 'Těžký škorpion', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 75, gold: 75 }, hp: 60, attack: 14, type: 'pierce', armour: [1, 8], range: 7, minRange: 2, reload: 3.6, speed: 0.65, time: 30, sight: 9, classes: ['siege'], bonus: { building: 6, heavySiege: 2, infantry: 2 }, shot: 'bolt', through: true, upgradeFrom: 'scorpion', upgradeCost: { food: 800, wood: 750 }, upgradeTime: 50 },
  bombardCannon: { name: 'Kanon', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 225, gold: 225 }, hp: 80, attack: 40, type: 'melee', armour: [2, 5], range: 12, minRange: 5, reload: 6.5, speed: 0.7, time: 56, sight: 14, classes: ['gunpowder', 'siege'], bonus: { building: 200, siege: 20, stoneDefense: 40, heavySiege2: 40, ship: 40 }, blast: 0.5, shot: 'ball', requiresTech: 'chemistry' },
  monk: { name: 'Mnich', building: 'monastery', age: 'castle', cost: { gold: 100 }, hp: 30, armour: [0, 0], range: 9, speed: 0.7, time: 51, sight: 11, classes: ['monk'] },
  trebuchet: { name: 'Trebuchet', building: 'castle', age: 'imperial', cost: { wood: 200, gold: 200 }, hp: 150, attack: 200, type: 'pierce', armour: [2, 8], range: 16, minRange: 4, reload: 10, speed: 0.8, time: 50, sight: 19, classes: ['siege'], bonus: { building: 250 }, accuracy: 0.15, shot: 'stone', unpacked: { armour: [1, 150], classes: ['heavySiege', 'siege'], time: 7.5 } },
  eagleScout: { name: 'Orlí průzkumník', building: 'barracks', age: 'feudal', cost: { food: 20, gold: 50 }, hp: 50, attack: 4, type: 'melee', armour: [0, 2], reload: 2, speed: 1.1, time: 46, sight: 5, classes: ['infantry', 'shockInfantry'], bonus: { monk: 8, siege: 3 }, civ: 'mayans' },
  eagleWarrior: { name: 'Orlí válečník', building: 'barracks', age: 'castle', cost: { food: 20, gold: 50 }, hp: 55, attack: 7, type: 'melee', armour: [0, 3], reload: 2, speed: 1.15, time: 35, sight: 6, classes: ['infantry', 'shockInfantry'], bonus: { monk: 8, cavalry: 3, siege: 3, camel: 2, ship: 1 }, upgradeFrom: 'eagleScout', upgradeCost: { food: 200, gold: 200 }, upgradeTime: 50, civ: 'mayans' },
  eliteEagleWarrior: { name: 'Elitní orlí válečník', building: 'barracks', age: 'imperial', cost: { food: 20, gold: 50 }, hp: 60, attack: 9, type: 'melee', armour: [0, 4], reload: 2, speed: 1.3, time: 20, sight: 6, classes: ['infantry', 'shockInfantry'], bonus: { monk: 10, cavalry: 4, siege: 5, camel: 3, ship: 2 }, upgradeFrom: 'eagleWarrior', upgradeCost: { food: 800, gold: 500 }, upgradeTime: 50, civ: 'mayans' },
  houfnice: { name: 'Houfnice', building: 'siegeWorkshop', age: 'imperial', cost: { wood: 225, gold: 225 }, hp: 90, attack: 50, type: 'melee', armour: [2, 6], range: 12, minRange: 5, reload: 6.5, speed: 0.7, time: 56, sight: 14, classes: ['gunpowder', 'siege'], bonus: { building: 250, siege: 20, stoneDefense: 50, heavySiege2: 50, ship: 50 }, blast: 0.7, shot: 'ball', upgradeFrom: 'bombardCannon', upgradeCost: { food: 1100, gold: 800 }, upgradeTime: 140, requiresTech: 'chemistry', civ: 'bohemians' },
  longbowman: { name: 'Dlouholučištník', building: 'castle', age: 'castle', cost: { wood: 35, gold: 40 }, hp: 35, attack: 6, type: 'pierce', armour: [0, 0], range: 5, reload: 2, speed: 0.96, time: 18, sight: 7, classes: ['archer', 'uniqueUnit'], bonus: { spearman: 2 }, accuracy: 0.7, shot: 'arrow', civ: 'britons' },
  eliteLongbowman: { name: 'Dlouholučištník (elitní)', building: 'castle', age: 'imperial', cost: { wood: 35, gold: 40 }, hp: 40, attack: 7, type: 'pierce', armour: [0, 1], range: 6, reload: 2, speed: 0.96, time: 18, sight: 8, classes: ['archer', 'uniqueUnit'], bonus: { spearman: 2 }, accuracy: 0.8, shot: 'arrow', upgradeFrom: 'longbowman', upgradeCost: { food: 850, gold: 850 }, upgradeTime: 60, civ: 'britons' },
  throwingAxeman: { name: 'Vrhač seker', building: 'castle', age: 'castle', cost: { food: 55, gold: 25 }, hp: 60, attack: 7, type: 'melee', armour: [0, 0], range: 4, reload: 2, speed: 1, time: 13, sight: 7, classes: ['infantry', 'uniqueUnit'], bonus: { shockInfantry: 1, standardBuilding: 1 }, shot: 'axe', civ: 'franks' },
  eliteThrowingAxeman: { name: 'Vrhač seker (elitní)', building: 'castle', age: 'imperial', cost: { food: 55, gold: 25 }, hp: 70, attack: 8, type: 'melee', armour: [1, 0], range: 5, reload: 2, speed: 1, time: 13, sight: 9, classes: ['infantry', 'uniqueUnit'], bonus: { shockInfantry: 2, standardBuilding: 2 }, shot: 'axe', upgradeFrom: 'throwingAxeman', upgradeCost: { food: 850, gold: 550 }, upgradeTime: 45, civ: 'franks' },
  berserk: { name: 'Berserk', building: 'castle', age: 'castle', cost: { food: 65, gold: 30 }, hp: 54, attack: 11, type: 'melee', armour: [1, 0], reload: 2, speed: 1.05, time: 14, sight: 3, classes: ['infantry', 'uniqueUnit'], bonus: { shockInfantry: 2, standardBuilding: 2 }, civ: 'vikings' },
  eliteBerserk: { name: 'Berserk (elitní)', building: 'castle', age: 'imperial', cost: { food: 65, gold: 30 }, hp: 62, attack: 13, type: 'melee', armour: [2, 0], reload: 2, speed: 1.05, time: 12, sight: 5, classes: ['infantry', 'uniqueUnit'], bonus: { shockInfantry: 3, standardBuilding: 3 }, upgradeFrom: 'berserk', upgradeCost: { food: 1075, gold: 475 }, upgradeTime: 45, civ: 'vikings' },
  cataphract: { name: 'Katafrakt', building: 'castle', age: 'castle', cost: { food: 70, gold: 75 }, hp: 110, attack: 9, type: 'melee', armour: [2, 1], reload: 1.8, speed: 1.35, time: 20, sight: 4, classes: ['cavalry', 'uniqueUnit'], bonus: { infantry: 13 }, classArmor: { cavalry: 12 }, civ: 'byzantines' },
  eliteCataphract: { name: 'Katafrakt (elitní)', building: 'castle', age: 'imperial', cost: { food: 70, gold: 75 }, hp: 150, attack: 12, type: 'melee', armour: [2, 1], reload: 1.7, speed: 1.35, time: 20, sight: 5, classes: ['cavalry', 'uniqueUnit'], bonus: { infantry: 18 }, classArmor: { cavalry: 16 }, upgradeFrom: 'cataphract', upgradeCost: { food: 1200, gold: 800 }, upgradeTime: 50, civ: 'byzantines' },
  mameluke: { name: 'Mamlúk', building: 'castle', age: 'castle', cost: { food: 55, gold: 85 }, hp: 80, attack: 8, type: 'melee', armour: [0, 0], range: 3, reload: 2, speed: 1.4, time: 23, sight: 5, classes: ['camel', 'mameluke', 'uniqueUnit'], bonus: { cavalry: 9 }, shot: 'axe', civ: 'saracens' },
  eliteMameluke: { name: 'Mamlúk (elitní)', building: 'castle', age: 'imperial', cost: { food: 55, gold: 85 }, hp: 80, attack: 10, type: 'melee', armour: [1, 0], range: 3, reload: 2, speed: 1.4, time: 23, sight: 5, classes: ['camel', 'mameluke', 'uniqueUnit'], bonus: { cavalry: 12 }, shot: 'axe', upgradeFrom: 'mameluke', upgradeCost: { food: 600, gold: 500 }, upgradeTime: 50, civ: 'saracens' },
  mangudai: { name: 'Mangudaj', building: 'castle', age: 'castle', cost: { wood: 55, gold: 65 }, hp: 60, attack: 6, type: 'pierce', armour: [0, 0], range: 4, reload: 2.1, speed: 1.4, time: 26, sight: 6, classes: ['archer', 'cavalry', 'mountedArcher', 'uniqueUnit'], bonus: { spearman: 1, siege: 3 }, accuracy: 0.95, shot: 'arrow', civ: 'mongols' },
  eliteMangudai: { name: 'Mangudaj (elitní)', building: 'castle', age: 'imperial', cost: { wood: 55, gold: 65 }, hp: 60, attack: 8, type: 'pierce', armour: [1, 0], range: 4, reload: 2.1, speed: 1.4, time: 26, sight: 6, classes: ['archer', 'cavalry', 'mountedArcher', 'uniqueUnit'], bonus: { spearman: 1, siege: 5 }, accuracy: 0.95, shot: 'arrow', upgradeFrom: 'mangudai', upgradeCost: { food: 1100, gold: 675 }, upgradeTime: 50, civ: 'mongols' },
  plumedArcher: { name: 'Opeřený lučištník', building: 'castle', age: 'castle', cost: { wood: 55, gold: 55 }, hp: 50, attack: 5, type: 'pierce', armour: [0, 1], range: 4, reload: 1.9, speed: 1.2, time: 16, sight: 6, classes: ['archer', 'uniqueUnit'], bonus: { spearman: 2, infantry: 1 }, accuracy: 0.8, shot: 'arrow', civ: 'mayans' },
  elitePlumedArcher: { name: 'Opeřený lučištník (elitní)', building: 'castle', age: 'imperial', cost: { wood: 55, gold: 55 }, hp: 65, attack: 5, type: 'pierce', armour: [0, 2], range: 5, reload: 1.9, speed: 1.2, time: 16, sight: 6, classes: ['archer', 'uniqueUnit'], bonus: { spearman: 2, infantry: 2 }, accuracy: 0.9, shot: 'arrow', upgradeFrom: 'plumedArcher', upgradeCost: { food: 700, wood: 1000 }, upgradeTime: 45, civ: 'mayans' },
  hussiteWagon: { name: 'Husitský vůz', building: 'castle', age: 'castle', cost: { wood: 90, gold: 60 }, hp: 160, attack: 10, type: 'pierce', armour: [0, 7], range: 6, reload: 3.45, speed: 0.8, time: 30, sight: 8, classes: ['gunpowder', 'heavySiege2', 'siege', 'uniqueUnit'], bonus: { building: 1, heavySiege: 3 }, accuracy: 0.85, shot: 'ball', through: true, civ: 'bohemians' },
  eliteHussiteWagon: { name: 'Husitský vůz (elitní)', building: 'castle', age: 'imperial', cost: { wood: 90, gold: 60 }, hp: 230, attack: 13, type: 'pierce', armour: [1, 10], range: 6, reload: 3.45, speed: 0.8, time: 26, sight: 8, classes: ['gunpowder', 'heavySiege2', 'siege', 'uniqueUnit'], bonus: { building: 2, heavySiege: 3 }, accuracy: 0.9, shot: 'ball', through: true, upgradeFrom: 'hussiteWagon', upgradeCost: { wood: 800, gold: 600 }, upgradeTime: 45, civ: 'bohemians' },
  salina: { name: 'Šalina', building: 'castle', age: 'castle', cost: { wood: 120, gold: 60 }, hp: 170, attack: 9, type: 'melee', armour: [1, 5], reload: 2, speed: 1.2, time: 24, sight: 5, classes: ['cavalry'], bonus: { infantry: 5 }, garrison: 6, civ: 'brnane' },
  eliteSalina: { name: 'Elitní šalina', building: 'castle', age: 'imperial', cost: { wood: 120, gold: 60 }, hp: 220, attack: 12, type: 'melee', armour: [2, 7], reload: 2, speed: 1.25, time: 22, sight: 6, classes: ['cavalry'], bonus: { infantry: 8 }, garrison: 6, upgradeFrom: 'salina', upgradeCost: { food: 900, gold: 650 }, upgradeTime: 50, civ: 'brnane' },
  brnoDragon: { name: 'Brněnský drak', building: 'castle', age: 'imperial', cost: { food: 150, gold: 120 }, hp: 260, attack: 18, type: 'melee', armour: [4, 6], reload: 2, speed: 0.8, time: 40, sight: 5, classes: [], bonus: { cavalry: 10 }, requiresTech: 'dragonInTownHall', civ: 'brnane', maxCount: 3, regen: 1 },
  defenestrator: { name: 'Defenestrátor', building: 'castle', age: 'castle', cost: { food: 65, gold: 35 }, hp: 75, attack: 10, type: 'melee', armour: [1, 2], reload: 2, speed: 1, time: 16, sight: 4, classes: ['infantry'], bonus: { building: 8 }, civ: 'prazaci', ejects: { every: 4, damage: 10 } },
  eliteDefenestrator: { name: 'Elitní defenestrátor', building: 'castle', age: 'imperial', cost: { food: 65, gold: 35 }, hp: 95, attack: 13, type: 'melee', armour: [2, 3], reload: 2, speed: 1, time: 14, sight: 5, classes: ['infantry'], bonus: { building: 14 }, upgradeFrom: 'defenestrator', upgradeCost: { food: 850, gold: 600 }, upgradeTime: 45, civ: 'prazaci', ejects: { every: 4, damage: 10 } },
  golem: { name: 'Golem', building: 'castle', age: 'imperial', cost: { stone: 100, gold: 150 }, hp: 340, attack: 16, type: 'melee', armour: [6, 8], reload: 2, speed: 0.75, time: 40, sight: 4, classes: [], bonus: { building: 10 }, requiresTech: 'shem', civ: 'prazaci', maxCount: 3, repair: { stone: 100 }, healable: false, stunSeconds: 15 },
  fishingShip: { name: 'Rybářská loď', building: 'dock', age: 'dark', cost: { wood: 75 }, hp: 50, armour: [1, 1], speed: 1.26, time: 40, sight: 5, classes: ['ship'], fisher: true },
  transportShip: { name: 'Transportní loď', building: 'dock', age: 'dark', cost: { wood: 125 }, hp: 70, armour: [0, 2], speed: 1.45, time: 46, sight: 5, classes: ['ship'], garrison: 20 },
  galley: { name: 'Galéra', building: 'dock', age: 'feudal', cost: { wood: 90, gold: 30 }, hp: 110, attack: 6, type: 'pierce', armour: [0, 3], range: 5, reload: 3, speed: 1.36, time: 45, sight: 7, classes: ['longRangeShip', 'ship'], bonus: { building: 6, heavySiege: 3, longRangeShip: 5 }, shot: 'arrow' },
  warGalley: { name: 'Válečná galéra', building: 'dock', age: 'castle', cost: { wood: 90, gold: 30 }, hp: 125, attack: 7, type: 'pierce', armour: [0, 4], range: 6, reload: 3, speed: 1.36, time: 27, sight: 8, classes: ['longRangeShip', 'ship'], bonus: { building: 6, heavySiege: 3, longRangeShip: 5 }, shot: 'arrow', upgradeFrom: 'galley', upgradeTech: 'mediumWarships' },
  galleon: { name: 'Galeona', building: 'dock', age: 'imperial', cost: { wood: 90, gold: 30 }, hp: 155, attack: 9, type: 'pierce', armour: [0, 6], range: 7, reload: 3, speed: 1.36, time: 27, sight: 9, classes: ['longRangeShip', 'ship'], bonus: { building: 6, heavySiege: 3, longRangeShip: 9 }, shot: 'arrow', upgradeFrom: 'warGalley', upgradeTech: 'heavyWarships' },
  fireGalley: { name: 'Ohnivá galéra', building: 'dock', age: 'feudal', cost: { wood: 75, gold: 45 }, hp: 110, attack: 2, type: 'melee', armour: [1, 4], range: 2.5, reload: 0.25, speed: 1.36, time: 49, sight: 5, classes: ['fireShip', 'ship'], bonus: { longRangeShip: 1 } },
  fireShip: { name: 'Ohnivá loď', building: 'dock', age: 'castle', cost: { wood: 75, gold: 45 }, hp: 120, attack: 3, type: 'melee', armour: [2, 4], range: 2.5, reload: 0.25, speed: 1.47, time: 27, sight: 5, classes: ['fireShip', 'ship'], bonus: { building: 2, longRangeShip: 1 }, upgradeFrom: 'fireGalley', upgradeTech: 'mediumWarships' },
  fastFireShip: { name: 'Rychlá ohnivá loď', building: 'dock', age: 'imperial', cost: { wood: 75, gold: 45 }, hp: 140, attack: 4, type: 'melee', armour: [3, 7], range: 2.5, reload: 0.25, speed: 1.56, time: 27, sight: 6, classes: ['fireShip', 'ship'], bonus: { building: 3, longRangeShip: 1 }, upgradeFrom: 'fireShip', upgradeTech: 'heavyWarships' },
  demolitionRaft: { name: 'Zápalný vor', building: 'dock', age: 'feudal', cost: { wood: 45, gold: 80 }, hp: 40, attack: 75, type: 'melee', armour: [0, 0], reload: 1, speed: 1.42, time: 45, sight: 6, classes: ['ship'], bonus: { building: 180 }, blast: 2.5, friendlyFire: true, selfDestruct: true },
  demolitionShip: { name: 'Zápalná loď', building: 'dock', age: 'castle', cost: { wood: 45, gold: 80 }, hp: 50, attack: 95, type: 'melee', armour: [1, 0], reload: 1, speed: 1.52, time: 31, sight: 6, classes: ['ship'], bonus: { building: 220 }, blast: 3, friendlyFire: true, selfDestruct: true, upgradeFrom: 'demolitionRaft', upgradeCost: { wood: 25, gold: 75 }, upgradeTime: 20 },
  heavyDemolitionShip: { name: 'Těžká zápalná loď', building: 'dock', age: 'imperial', cost: { wood: 45, gold: 80 }, hp: 70, attack: 120, type: 'melee', armour: [2, 0], reload: 1, speed: 1.52, time: 31, sight: 6, classes: ['ship'], bonus: { building: 280 }, blast: 3.25, friendlyFire: true, selfDestruct: true, upgradeFrom: 'demolitionShip', upgradeCost: { wood: 250, gold: 300 }, upgradeTime: 50 },
  cannonGalleon: { name: 'Dělová galeona', building: 'dock', age: 'imperial', cost: { wood: 200, gold: 150 }, hp: 120, attack: 50, type: 'melee', armour: [0, 5], range: 13, minRange: 3, reload: 10, speed: 1.05, time: 46, sight: 15, classes: ['gunpowder', 'longRangeShip', 'ship'], bonus: { building: 200, siege: 25 }, blast: 0.25, shot: 'ball', requiresTech: 'chemistry' },
} satisfies Record<string, Row>

type RowKind = keyof typeof rows
export type UnitKind = RowKind | AnimalKind | WildKind

const REACH = 1 // dosah boje zblízka na jednotku, na budovu je delší (viz weaponFor)
const SHIP_REACH = 1.3 // lodě jsou větší
const MIN_SIGHT = 7 // v původních datech je dohled jen pro mlhu, u nás podle něj vojáci sami útočí

function attackOf(r: Row): Attack | null {
  if (!r.attack) return null
  const { bonus, shot, minRange, accuracy, blast, through, friendlyFire, selfDestruct } = r
  return {
    damage: r.attack,
    type: r.type as Attack['type'],
    range: r.range ?? (r.classes.includes('ship') ? SHIP_REACH : REACH),
    reload: hundredths(r.reload! * TEMPO.reload),
    ...(bonus && { bonus }),
    ...(shot && { shot }),
    ...(minRange && { minRange }),
    ...(accuracy && { accuracy }),
    ...(blast && { blast }),
    ...(through && { through }),
    ...(friendlyFire && { friendlyFire }),
    ...(selfDestruct && { selfDestruct }),
  }
}

function bodyOf(classes: readonly ClassTag[]): number {
  if (classes.includes('ship')) return 0.7
  if (classes.includes('siege')) return 0.38
  return classes.includes('cavalry') || classes.includes('camel') ? 0.3 : 0.22
}

const half = (c: Cost): Cost => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v / 2]))

function convert(r: Row): UnitDef {
  const worker = r.classes.includes('villager')
  const { classArmor, upgradeFrom, requiresTech, civ, maxCount, regen, ejects, stunSeconds, unpacked, fisher, upgradeTech } = r
  const ship = r.classes.includes('ship')
  // loď opraví vesničané ze břehu za polovinu ceny jako budovu
  const repair = r.repair ?? (ship ? half(r.cost) : undefined)
  return {
    name: r.name,
    cost: r.cost,
    time: seconds(r.time, TEMPO.train),
    hp: r.hp,
    armour: { melee: r.armour[0], pierce: r.armour[1] },
    attack: attackOf(r),
    sight: worker ? r.sight : Math.max(r.sight, MIN_SIGHT),
    classes: r.classes,
    domain: ship ? 'water' : 'land',
    age: r.age,
    garrison: r.garrison ?? 0,
    speed: worker ? 2.6 : hundredths(r.speed * TEMPO.speed), // pomalejší vesničan by zdržel začátek hry
    body: bodyOf(r.classes),
    trainedAt: r.building,
    worker,
    aggressive: !worker && !!r.attack,
    healable: (r.healable ?? true) && !ship && !r.classes.includes('siege'),
    ...(classArmor && { classArmor }),
    ...(fisher && { fisher }),
    ...(upgradeTech && { upgradeFrom, upgradeTech }),
    ...(upgradeFrom && !upgradeTech && { upgradeFrom, upgrade: { cost: r.upgradeCost!, time: seconds(r.upgradeTime!, TEMPO.research) } }),
    ...(requiresTech && { requiresTech }),
    ...(civ && { civ }),
    ...(maxCount && { maxCount }),
    ...(regen && { regen }),
    ...(r.classes.includes('monk') && { reach: r.range }),
    ...(ejects && { ejects }),
    ...(repair && { repair }),
    ...(stunSeconds && { stunSeconds }),
    ...((unpacked || (r.classes.includes('heavySiege') && !r.range)) && { siege: true }),
    ...(unpacked && {
      unpacked: {
        armour: { melee: unpacked.armour[0], pierce: unpacked.armour[1] },
        classes: unpacked.classes,
        time: hundredths(unpacked.time * TEMPO.reload),
      },
    }),
  }
}

/** Co se dá cvičit. Zvířata a postavy bez hráče v seznamu nejsou, ale v UNITS ano. */
export const UNIT_KINDS = Object.keys(rows) as RowKind[]
export const UNITS = { ...Object.fromEntries(UNIT_KINDS.map((k) => [k, convert(rows[k])])), ...ANIMAL_UNITS, ...WILD_UNITS } as Record<UnitKind, UnitDef>
