import type { BuildingKind } from './buildings'
import type { Effect } from './effects'
import type { TechId } from './techs'
import type { UnitKind } from './units'

/** Čím se národ liší. Jména a popisky do místnosti jsou v shared/src/civs.ts. */
export interface CivDef {
  architecture: string
  disabledUnits: readonly UnitKind[]
  disabledTechs: readonly TechId[]
  disabledBuildings: readonly BuildingKind[]
  effects: readonly Effect[]
  bells?: { every: number; lasts: number; work: number } // zvony Petrova: sekundy a násobek práce
  income?: { gold: number; every: number; from: readonly BuildingKind[]; max: number } // turisté
  migrants?: number // vesničané zdarma v každém novém věku
  rival?: { civ: string; attack: number }
}

export const CIV_DEFS: Record<string, CivDef> = {
  britons: {
    architecture: 'westernEuropean',
    disabledUnits: ['cavalryArcher', 'heavyCavalryArcher', 'handCannoneer', 'hussar', 'paladin', 'camelRider', 'heavyCamelRider', 'siegeRam', 'siegeOnager', 'bombardCannon'],
    disabledTechs: ['bloodlines', 'cropRotation', 'stoneShaftMining', 'bombardTowerTech'],
    disabledBuildings: ['bombardTower'],
    effects: [
      { stat: 'gatherRate', op: 'mul', value: 1.15, resource: 'sheep' },
      { stat: 'cost.wood', op: 'mul', value: 0.5, buildings: ['townCenter'], fromAge: 'castle' },
      { stat: 'range', op: 'add', groups: ['footArcher'], byAge: { castle: 1, imperial: 2 } },
    ],
  },
  franks: {
    architecture: 'westernEuropean',
    disabledUnits: ['arbalester', 'cavalryArcher', 'heavyCavalryArcher', 'hussar', 'camelRider', 'heavyCamelRider', 'siegeRam', 'siegeOnager'],
    disabledTechs: ['bloodlines', 'twoManSaw', 'stoneShaftMining', 'ringArcherArmor', 'bracer', 'keepTech', 'bombardTowerTech'],
    disabledBuildings: ['keep', 'bombardTower'],
    effects: [
      { stat: 'gatherRate', op: 'mul', value: 1.05, resource: 'berries' },
      { stat: 'hp', op: 'mul', groups: ['mounted'], byAge: { feudal: 1.1, castle: 1.15, imperial: 1.2 } },
      { stat: 'cost', op: 'mul', buildings: ['castle'], byAge: { castle: 0.85, imperial: 0.75 } },
    ],
  },
  vikings: {
    architecture: 'northernEuropean',
    disabledUnits: ['halberdier', 'cavalryArcher', 'heavyCavalryArcher', 'handCannoneer', 'hussar', 'paladin', 'camelRider', 'heavyCamelRider', 'siegeOnager', 'bombardCannon', 'fastFireShip', 'demolitionRaft', 'demolitionShip', 'heavyDemolitionShip', 'cannonGalleon'],
    disabledTechs: ['bloodlines', 'stoneShaftMining', 'plateBardingArmor', 'husbandry', 'keepTech', 'bombardTowerTech'],
    disabledBuildings: ['keep', 'bombardTower'],
    effects: [
      { stat: 'cost', op: 'mul', groups: ['warship'], byAge: { feudal: 0.9, castle: 0.85, imperial: 0.8 } },
      { stat: 'hp', op: 'mul', groups: ['infantry'], byAge: { feudal: 1.1, castle: 1.15, imperial: 1.2 } },
      { stat: 'cost', op: 'mul', value: 0.5, techs: ['wheelbarrow', 'handCart'] },
    ],
  },
  byzantines: {
    architecture: 'mediterranean',
    disabledUnits: ['siegeOnager', 'heavyScorpion', 'cannonGalleon'],
    disabledTechs: ['bloodlines', 'blastFurnace', 'masonry', 'architecture', 'siegeEngineers'],
    disabledBuildings: [],
    effects: [
      { stat: 'attackSpeed', op: 'mul', value: 1.25, groups: ['fireLine'] },
      { stat: 'hp', op: 'mul', buildings: ['*'], byAge: { dark: 1.1, feudal: 1.2, castle: 1.3, imperial: 1.4 } },
      { stat: 'cost', op: 'mul', value: 0.75, groups: ['spearmanLine', 'skirmisherLine', 'camelLine'] },
      { stat: 'cost', op: 'mul', value: 0.67, techs: ['imperialAge'] },
    ],
  },
  saracens: {
    architecture: 'middleEastern',
    disabledUnits: ['halberdier', 'cavalier', 'paladin', 'heavyScorpion', 'fastFireShip'],
    disabledTechs: ['cropRotation', 'stoneShaftMining', 'architecture', 'bombardTowerTech'],
    disabledBuildings: ['bombardTower'],
    effects: [
      { stat: 'gatherRate', op: 'mul', value: 1.2, resource: 'gold' },
      { stat: 'cost.wood', op: 'add', value: -100, buildings: ['market'] },
      { stat: 'attackSpeed', op: 'mul', value: 1.25, groups: ['galleyLine'] },
      { stat: 'hp', op: 'mul', value: 2, units: ['transportShip'] },
      { stat: 'garrison', op: 'add', value: 20, units: ['transportShip'] },
      { stat: 'hp', op: 'mul', value: 1.25, groups: ['camelLine', 'mamelukeLine'] },
    ],
  },
  mongols: {
    architecture: 'eastAsian',
    disabledUnits: ['halberdier', 'handCannoneer', 'paladin', 'bombardCannon'],
    disabledTechs: ['cropRotation', 'twoManSaw', 'plateBardingArmor', 'ringArcherArmor', 'architecture', 'keepTech', 'bombardTowerTech'],
    disabledBuildings: ['keep', 'bombardTower'],
    effects: [
      { stat: 'gatherRate', op: 'mul', value: 1.4, resource: 'hunt' },
      { stat: 'attackSpeed', op: 'mul', value: 1.25, groups: ['mountedArcher'] },
      { stat: 'hp', op: 'mul', groups: ['scoutLine'], byAge: { castle: 1.2, imperial: 1.3 } },
    ],
  },
  mayans: {
    architecture: 'mesoamerican',
    disabledUnits: ['champion', 'cavalryArcher', 'heavyCavalryArcher', 'handCannoneer', 'scoutCavalry', 'lightCavalry', 'hussar', 'knight', 'cavalier', 'paladin', 'camelRider', 'heavyCamelRider', 'siegeOnager', 'bombardCannon', 'cannonGalleon'],
    disabledTechs: ['scaleBardingArmor', 'bloodlines', 'goldShaftMining', 'chainBardingArmor', 'plateBardingArmor', 'husbandry', 'siegeEngineers', 'bombardTowerTech'],
    disabledBuildings: ['stable', 'bombardTower'],
    effects: [
      { stat: 'startVillagers', op: 'add', value: 1 },
      { stat: 'startFood', op: 'add', value: -50 },
      { stat: 'cost', op: 'mul', groups: ['footArcher'], byAge: { feudal: 0.9, castle: 0.85, imperial: 0.75 } },
      { stat: 'resourceAmount', op: 'mul', value: 1.15 },
    ],
  },
  bohemians: {
    architecture: 'easternEuropean',
    disabledUnits: ['cavalryArcher', 'heavyCavalryArcher', 'hussar', 'paladin', 'camelRider', 'heavyCamelRider', 'siegeRam', 'siegeOnager', 'fastFireShip', 'heavyDemolitionShip'],
    disabledTechs: ['bloodlines', 'cropRotation', 'plateBardingArmor', 'hoardings'],
    disabledBuildings: [],
    effects: [
      { stat: 'cost', op: 'mul', value: 0, techs: ['goldMining', 'stoneMining', 'goldShaftMining', 'stoneShaftMining'] },
      { stat: 'bonusDamage', op: 'mul', value: 1.25, groups: ['spearmanLine'] },
      { stat: 'cost.wood', op: 'add', value: -100, buildings: ['blacksmith', 'university'] },
      { stat: 'age', op: 'set', value: 'castle', techs: ['chemistry'], units: ['handCannoneer'] },
    ],
  },
  brnane: {
    architecture: 'centralEuropean',
    disabledUnits: ['cavalryArcher', 'camelRider', 'galleon'],
    disabledTechs: [],
    disabledBuildings: [],
    effects: [
      { stat: 'cost', op: 'mul', value: 1.2, groups: ['warship'] },
      { stat: 'hp', op: 'mul', value: 1.15, buildings: ['townCenter', 'watchTower', 'castle'] },
      { stat: 'popProvided', op: 'add', value: 1, buildings: ['house'] },
    ],
    bells: { every: 660, lasts: 30, work: 1.25 },
    rival: { civ: 'prazaci', attack: 1 },
  },
  prazaci: {
    architecture: 'centralEuropean',
    disabledUnits: ['cavalryArcher', 'camelRider'],
    disabledTechs: [],
    disabledBuildings: [],
    effects: [
      { stat: 'cost', op: 'mul', value: 0.8, buildings: ['watchTower'] },
      { stat: 'cost', op: 'mul', value: 1.1, buildings: ['house'] },
    ],
    income: { gold: 1, every: 4, from: ['castle', 'monastery', 'orlojPraha'], max: 5 },
    migrants: 2,
    rival: { civ: 'brnane', attack: 1 },
  },
}

/** Bez národa: nic navíc a nic nechybí. */
export const NO_CIV: CivDef = { architecture: 'none', disabledUnits: [], disabledTechs: [], disabledBuildings: [], effects: [] }
/** Hra s celým stromem pro všechny. Trdelník násobí jen příjem z turistů, a ten je bonus národa, takže by nedělal nic. */
export const COMMON_CIV: CivDef = { ...NO_CIV, disabledTechs: ['trdelnik'] }
