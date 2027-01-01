import type { Age } from './ages'
import type { BuildingKind } from './buildings'
import type { UnitKind } from './units'
import type { MapSize, MapType, Mood, NatureLevel } from '../match'

// Příroda: které události jsou, kdy a jak často chodí a kolik smí napáchat. Časy jsou v sekundách.

export type NatureKind = 'storm' | 'fire' | 'fog' | 'pack' | 'raid' | 'tornado' | 'rainbow' | 'herd' | 'pilgrims' | 'merchant' | 'mercenary' | 'meteor' | 'wreck' | 'whale' | 'piper' | 'giant'

/** O čem jsou zprávy přírody: události a chobotnice, ta událost není, hlídá pořád. */
export type NatureTopic = NatureKind | 'kraken'

const LAND = ['arabia', 'blackForest', 'goldRush', 'yucatan', 'coast', 'rivers', 'arena'] as const // všude, kde se dá mezi základnami dojít

/** `from` = od které úrovně chodí, null = neplánuje se, spouští ho něco jiného. `warn` = varování předem, `lasts` = jak dlouho pak trvá. */
export const NATURE: Record<NatureKind, { harm: boolean; from: NatureLevel | null; maps: readonly MapType[] | 'all'; warn: number; lasts: number }> = {
  storm: { harm: true, from: 'low', maps: 'all', warn: 15, lasts: 45 },
  fire: { harm: true, from: null, maps: 'all', warn: 0, lasts: 40 }, // od blesku
  fog: { harm: true, from: 'low', maps: 'all', warn: 10, lasts: 60 },
  pack: { harm: true, from: 'low', maps: LAND, warn: 15, lasts: 90 },
  raid: { harm: true, from: 'medium', maps: LAND, warn: 25, lasts: 90 },
  tornado: { harm: true, from: 'high', maps: 'all', warn: 12, lasts: 40 },
  rainbow: { harm: false, from: null, maps: 'all', warn: 0, lasts: 90 }, // po bouřce
  herd: { harm: false, from: 'low', maps: LAND, warn: 0, lasts: 180 },
  pilgrims: { harm: false, from: 'low', maps: 'all', warn: 0, lasts: 180 },
  merchant: { harm: false, from: 'medium', maps: LAND, warn: 0, lasts: 180 },
  mercenary: { harm: false, from: 'medium', maps: LAND, warn: 0, lasts: 180 },
  meteor: { harm: false, from: 'medium', maps: LAND, warn: 12, lasts: 60 },
  wreck: { harm: false, from: 'low', maps: ['coast', 'rivers', 'islands'], warn: 0, lasts: 60 },
  whale: { harm: false, from: 'low', maps: ['coast', 'islands'], warn: 0, lasts: 60 },
  piper: { harm: true, from: null, maps: 'all', warn: 0, lasts: 60 }, // z Legend
  giant: { harm: true, from: null, maps: 'all', warn: 30, lasts: 90 }, // z obětiště
}

/** Škodlivé, které míří na jednoho hráče. Ostatní platí pro všechny, nebo je na někoho pošle ten, kdo je spouští. */
export const AIMED: ReadonlySet<NatureKind> = new Set<NatureKind>(['storm', 'pack', 'raid', 'tornado', 'piper'])

/** Místo znají všichni: dobré události a mlha. U ostatních jen cíl, jeho spojenci a kdo tam vidí. */
export const OPEN: ReadonlySet<NatureKind> = new Set<NatureKind>(['fog', 'rainbow', 'meteor', 'herd', 'pilgrims', 'merchant', 'mercenary', 'wreck', 'whale'])
/** Dráha neprozradí, kde má oběť základnu: škodí po celé délce a jen jde kolem. Z cesty ostatních mířených událostí cizí pozná jen kus, který vidí. */
export const ACROSS: ReadonlySet<NatureKind> = new Set<NatureKind>(['tornado'])
/** Po celé mapě, na místě nezáleží. */
export const EVERYWHERE: ReadonlySet<NatureKind> = new Set<NatureKind>(['fog', 'rainbow'])
export const MARK_AHEAD = 3 // tak dlouho předem klient pozná, kam udeří blesk

/** Co chodí v Rázu Jen na efekt. */
export const SHOWS: readonly NatureKind[] = ['storm', 'fog', 'rainbow']
/** Škodlivé, které v Rázu Pozitivní přijdou jen na pohled. */
export const TAMED: readonly NatureKind[] = ['storm', 'fog']

/** Po kolika sekundách průměrně něco přijde. */
export const PACE: Record<Exclude<NatureLevel, 'off'>, number> = { low: 600, medium: 300, high: 150 }
export const SWAY = 0.3 // o jaký díl rozestup kolísá
export const DRAWS = 3 // kolik druhů se nejvýš zkusí, než se událost přeskočí

export const GIFTS_FROM = 3 * 60 // dřív nepřijde nic
export const HARM_FROM = 5 * 60
export const WONDER_PEACE = 2 * 60 // tolik před vítězstvím divem už nic škodlivého nezačne
export const calmOf = (level: NatureLevel): number => (level === 'high' ? 3 : 4) * 60 // klid po každé škodlivé události
export const FEW_WORKERS = 5 // kdo má tolik vesničanů nebo míň, toho si škodlivá událost nevybere
export const CROWD = 5 // od tolika hráčů míří škodlivá událost na dva

/** Kolik jednotek a budov smí událost jednomu hráči zničit, se `shared` všem dohromady. Kdo tu není, strop nemá. */
export const CAPS: Partial<Record<NatureKind, { units: number; buildings: number; shared?: true }>> = {
  storm: { units: 3, buildings: 1 },
  fire: { units: 3, buildings: 1 },
  tornado: { units: 3, buildings: 1 },
  giant: { units: 8, buildings: 2, shared: true },
}

/** Tak daleko od každého Town Center zvířata z událostí chodí a usazují se. */
export const CLEAR = 14
export const ARRIVE = 2 // takhle blízko bodu na cestě stačí dojít
/** Smečka: kolik vlků, v jaké vzdálenosti od základny oběti projde a jak daleko od toho místa začíná a končí. */
export const PACK = { wolves: 4, high: 6, edge: 20, legs: [10, 35], apart: 14, unseen: 8, radius: 4 } as const

/**
 * Nájezdníci: odměna za každého a za celou bandu, jak daleko od základny oběti vyrazí a kolik dlaždic od všech (na zastavěné
 * mapě stačí míň, ale vždy víc, než kam kdo z nich dostřelí), z jaké blízkosti
 * se pustí i do cizího, kdo jim stojí v cestě, a jak široký je pruh u kraje mapy, kde mizí. Kdo se do `stuck` sekund po odchodu
 * na kraj nedostal, zmizí, jakmile ho nikdo nevidí, nejpozději za `gone`.
 */
export const RAID = { gold: 15, all: 60, from: [22, 36], unseen: [10, 8, 6], near: 3, band: 3, radius: 4, stuck: 60, gone: 90 } as const
/** Co cestou plení: krajní budovy. Věže jen rozestavěné. */
export const PLUNDER: ReadonlySet<string> = new Set<BuildingKind>(['house', 'mill', 'lumberCamp', 'miningCamp', 'farm'])
export const UNFINISHED: ReadonlySet<string> = new Set<BuildingKind>(['watchTower', 'guardTower', 'keep', 'bombardTower'])

type Look = 'desert' | 'bandits' | 'nomads' | 'jungle'
/** Jak vypadají podle krajiny. Na Ostrovech nejsou. */
export const RAIDERS: Record<Exclude<MapType, 'islands'>, Look> = {
  arabia: 'desert', coast: 'desert', blackForest: 'bandits', rivers: 'bandits', goldRush: 'nomads', arena: 'nomads', yucatan: 'jungle',
}
/** Kdo přijde podle nejvyššího věku na mapě: 3, 4, 6 a 8. */
export const RAID_TROOP: Record<Look, Record<Age, readonly UnitKind[]>> = {
  desert: {
    dark: ['scoutCavalry', 'soldier', 'soldier'],
    feudal: ['scoutCavalry', 'scoutCavalry', 'manAtArms', 'archer'],
    castle: ['camelRider', 'camelRider', 'camelRider', 'longSwordsman', 'longSwordsman', 'cavalryArcher'],
    imperial: ['heavyCamelRider', 'heavyCamelRider', 'heavyCamelRider', 'mameluke', 'mameluke', 'longSwordsman', 'longSwordsman', 'longSwordsman'],
  },
  bandits: {
    dark: ['soldier', 'soldier', 'soldier'],
    feudal: ['manAtArms', 'manAtArms', 'archer', 'archer'],
    castle: ['longSwordsman', 'longSwordsman', 'longSwordsman', 'crossbowman', 'crossbowman', 'lightCavalry'],
    imperial: ['twoHandedSwordsman', 'twoHandedSwordsman', 'twoHandedSwordsman', 'arbalester', 'arbalester', 'hussar', 'hussar', 'hussar'],
  },
  nomads: {
    dark: ['scoutCavalry', 'scoutCavalry', 'soldier'],
    feudal: ['scoutCavalry', 'scoutCavalry', 'scoutCavalry', 'archer'],
    castle: ['lightCavalry', 'lightCavalry', 'lightCavalry', 'mangudai', 'mangudai', 'longSwordsman'],
    imperial: ['hussar', 'hussar', 'hussar', 'hussar', 'mangudai', 'mangudai', 'mangudai', 'longSwordsman'],
  },
  jungle: {
    dark: ['eagleScout', 'eagleScout', 'soldier'],
    feudal: ['eagleScout', 'eagleScout', 'eagleScout', 'archer'],
    castle: ['eagleWarrior', 'eagleWarrior', 'eagleWarrior', 'eagleWarrior', 'plumedArcher', 'plumedArcher'],
    imperial: ['eliteEagleWarrior', 'eliteEagleWarrior', 'eliteEagleWarrior', 'eliteEagleWarrior', 'eliteEagleWarrior', 'plumedArcher', 'plumedArcher', 'plumedArcher'],
  },
}

/** Tah zvěře: kolik srn, jak rychle táhnou (vesničan jde 2,6), jak vyplašená nedbá na cestu a jak široký je pruh u kraje mapy. */
export const HERD = { deer: 8, pace: 1.5, startle: 2, band: 5, radius: 4 }

/** Pocestní: jak daleko od každého musí na začátku být, ať se nikomu neobjeví pod nohama, a z jaké dálky je jednotka navštíví. */
export const VISITOR = { apart: 8, reach: 1.5 }
/** Poutníci: kolik jich je, na kolik dlaždic se k někomu přidají a jak daleko od základny čekají na Ostrovech, kde má každý svoje. */
export const PILGRIMS = { count: 2, joins: 2, radius: 2, isle: [8, 14] } as const
/** Kupec: kolik zlata u sebe má, na kolik dlaždic ho voják hlídá, kolik za sekundu za to platí a jak široký je pruh u kraje mapy, kde přichází a odchází. */
export const MERCHANT = { gold: 150, guard: 6, pays: 1, band: 5, radius: 4 }
/** Žoldák: kolik stojí, jak vypadá, než ho někdo najme, a kým pak je podle věku toho, kdo zaplatil. Pozdější vylepšení ho nesmí zhoršit, proto nejvýš druhý stupeň řady. */
export const MERCENARY = {
  price: 80,
  radius: 2,
  looks: 'manAtArms', // POZOR: podle něj se žoldák pozná (visit.ts), jiný neutrál tohohle druhu by šel najmout
  troop: { dark: 'manAtArms', feudal: 'berserk', castle: 'eliteBerserk', imperial: 'eliteBerserk' },
} as const satisfies { troop: Record<Age, UnitKind>; looks: UnitKind } & Record<string, unknown>

/** Bouřka: blesky jsou rozložené rovnoměrně po celé její době. Zdraví v HP, vzdálenosti v dlaždicích. */
export const STORM = {
  radius: 10,
  strikes: 4,
  aimed: 0.5, // jaký díl blesků míří na něco, co cíl v kruhu má
  core: 0.5, // kdo je takhle blízko, toho blesk zasáhl přímo; budova chytne jen tak
  hit: 40,
  reach: 1.5,
  near: 10,
  toss: 1,
}
/** Budova zasažená bleskem. Všechno jsou díly plného zdraví, `lasts` sekundy. */
export const BLAZE = { hit: 0.2, burn: 0.15, lasts: 30, floor: 0.1 }
/** Požár lesa: kolik stromů, kolik HP za sekundu bere vedle nich a jak daleko od Town Center nejmíň hoří. */
export const WILDFIRE = { least: 3, most: 6, hurts: 2, reach: 1.5, hall: 12 }
/**
 * Tornádo: rychlost v dlaždicích za sekundu (vesničan jde 2,6), kam dosáhne, kolik HP vezme jednotce a jaký díl zdraví budově a lodi,
 * jak daleko odhazuje a kolik sekund pak jednotka leží. Pak dráha: jak blízko projde kolem Town Center oběti, jak daleko se drží od každého,
 * po kolika dlaždicích má bod a o kolik radiánů se nejvýš stočí na dlaždici.
 */
export const TORNADO = { speed: 2.6, reach: 1.5, hit: 15, building: 0.3, ship: 0.25, toss: [3, 5], stun: 2, pass: [8, 14], hall: 6, leg: 13, bend: 0.008 } as const
/** Duha: jak často přijde po bouřce a kolikrát rychleji pak nesou pole. */
export const RAINBOW = { after: 0.5, boost: 1.25 }
/** Dary, které patří prvnímu: hledá se místo, kam to má nejvzdálenější hráč nejvýš `fair`krát dál než nejbližší. */
export const GIFT = { fair: 1.25 }
/** Meteorit: kolik zlata je v každé ze tří dlaždic, jak daleko od místa smí dopadnout, když na něm mezitím někdo postavil, a kolik sekund před dopadem se to rozhodne. Klient ho kreslí padat až potom. */
export const METEOR = { gold: 400, aside: 70, aim: 2 }
/** Vrak: kolik hromádek je na břehu a kolik zlata je v každé. */
export const WRECK = { piles: 3, each: 60 }

/** Velryba leží na břehu vždycky bokem, z jiné strany vyfocená není. */
export const WHALE = { face: 2 }
/** Mlha: jaký díl výhledu zbude a kolik dlaždic nejmíň. */
export const FOG = { sight: 0.6, least: 3 }

/**
 * Chobotnice: od které mapy jsou dvě, na kolik dlaždic dosáhne, jak dlouho musí loď v dosahu být, než ji chytí, jak dlouho ji drží,
 * kolik HP jí kdo musí ubrat, aby pustila, jak dlouho pak nic nechytá a za jak dlouho po posledním zásahu je zase zdravá.
 * Pak zlato za zabití, za kolik sekund přijde nová, kolikrát dál to k ní smí mít nejvzdálenější hráč než nejbližší a nejmíň dlaždic od Town Center a mezi dvěma.
 * Další číslo ve `fair` platí, jen když se podle předchozího nevejde. Když nestačí žádné, bere se nejspravedlivější místo.
 */
export const KRAKEN = {
  from: 'medium',
  maps: ['coast', 'islands'],
  moods: ['both', 'harsh'],
  big: 120,
  reach: 4,
  waits: 8,
  holds: 20,
  frees: 100,
  rests: 20,
  heals: 60,
  gold: 200,
  back: 4 * 60,
  fair: [1.25, 1.6, 2.2],
  hall: 14,
  apart: 10,
  face: 0, // kouká k divákovi, jinak vyfocená není
} as const satisfies { from: NatureLevel; maps: readonly MapType[]; moods: readonly Mood[] } & Record<string, unknown>

/** Co se dá přinést na obětiště. */
export const OFFERINGS = ['food', 'wood', 'gold'] as const
export type Gift = (typeof OFFERINGS)[number]

// Legendární místa: stojí na mapě od začátku, co dělají, je v sim/legends/.
export type SiteKind = 'altar' | 'horse' | 'sword' | 'henge' | 'lair'

/** `radius` = kruh, na kterém se nestaví. `moods` = ve kterých Rázech je. `isle` = vejde se na prostřední ostrov na Ostrovech. */
export const SITES: Record<SiteKind, { radius: number; moods: readonly Mood[]; isle: boolean }> = {
  altar: { radius: 1, moods: ['both', 'good', 'harsh'], isle: true },
  horse: { radius: 1, moods: ['both', 'good', 'harsh'], isle: true },
  sword: { radius: 1, moods: ['both', 'good'], isle: true },
  henge: { radius: 1, moods: ['both', 'good'], isle: true },
  lair: { radius: 2, moods: ['both', 'harsh'], isle: false },
}
/** Kolik jich na mapě je. */
export const DRAWN: Record<MapSize, number> = { 60: 2, 90: 3, 120: 4, 150: 5, 180: 5, 210: 5 }
export const DRAWN_ISLES = 1 // na Ostrovech
/**
 * Kam smí: nejmíň dlaždic od Town Center, kolikrát dál to smí mít nejvzdálenější hráč než nejbližší a nejmíň dlaždic mezi dvěma.
 * Další číslo ve `fair` platí, jen když se podle předchozího nevejde. S osmi hráči stačí většinou až to poslední, rohy mapy jsou od středu dál než strany.
 */
export const SITE = { hall: 14, fair: [1.25, 1.5, 2.2], apart: 6 } as const

/** Obětiště: co stojí oběť a co za ni bůh dá. */
export const ALTAR = {
  price: { food: 200, wood: 200, gold: 100 },
  lasts: 90, // s, jak dlouho bůh žehná
  every: 120, // s, než si vezme další oběť, od kohokoli
  work: 1.15, // za jídlo: kolikrát rychleji vesničané těží a staví
  repair: { every: 2, part: 0.01 }, // za dřevo: jaký díl zdraví se budovám vrátí a po kolika s
  heal: { every: 1, hp: 1 }, // za zlato: kolik HP se vrátí jednotkám a po kolika s
  wrath: { first: 0.1, more: 0.2, from: 8 * 60 }, // šance hněvu, o kolik každou další obětí téhož hráče roste a od kdy obr smí přijít
} as const satisfies { price: Record<Gift, number> } & Record<string, unknown>

/** Obr: kdy přijde sám, když nikdo neobětoval, jak dlouho počká na toho, kdo boha urazil a má málo vesničanů, a kolik zlata si rozdělí, kdo ho skolí. */
export const GIANT = {
  alone: 14 * 60,
  waits: 3 * 60,
  gold: 500,
  edge: 20, // od kraje mapy přijde nejmíň tolik dlaždic od každého Town Center
  hall: 5, // blíž k žádnému nedojde
  radius: 3, // kruh, kde je o něm vědět
} as const

/** Který bůh sídlí na které mapě. */
export type God = 'perun' | 'poseidon' | 'zeus' | 'kukulkan'
export const GODS: Record<MapType, God> = {
  arabia: 'zeus',
  blackForest: 'perun',
  goldRush: 'perun',
  rivers: 'perun',
  arena: 'perun',
  coast: 'poseidon',
  islands: 'poseidon',
  yucatan: 'kukulkan',
}

/**
 * Krysař: od které a do které sekundy přijde, po kolika to zkusí znovu a kolik nejdéle stráví cestou. Vzdálenosti jsou v dlaždicích.
 * Jak dlouho drží ty, co odvedl, říká `lasts` v NATURE.
 */
export const PIPER = {
  from: 6 * 60,
  to: 15 * 60,
  retry: 30,
  stays: 180,
  leaves: 60, // nejdéle trvá, než zmizí z mapy
  back: 60, // s, nejdéle tak dlouho je chráněný, kdo se od něj vrací
  ring: [10, 12, CLEAR], // tak daleko od Town Center ho obchází, dál jen když se blíž nedostane nebo ho tam nikdo neuslyší
  legs: [8, 40], // a jak daleko od té cesty přichází
  unseen: 8,
  band: 5, // pruh u kraje mapy
  radius: 2,
  reach: 12, // odkud ho je slyšet
  animals: 8,
  villagers: 3,
  scared: 2, // tak blízko ho voják zažene
  pace: 1.2, // ovce jde 1,75, ať ho dožene
  gap: 0.9, // rozestup v řadě za ním
} as const

/** Výjevy jen na pohled: v kolikáté sekundě zápasu nejdřív a kolik sekund je mezi dvěma. */
export const SIGHTS = { first: 3 * 60, gap: 4 * 60 } as const

/** Trojský kůň: uvnitř je zlato, nebo vojáci a pod nimi `under` zlata. */
export const HORSE = {
  gold: 250,
  soldiers: 5,
  chase: 15, // na kolik dlaždic od koně jdou po lidech toho, kdo ho rozbil
  face: 7, // kam se kouká, aby byl vidět z boku
  under: 100,
  knock: { every: 12, sway: 0.5, near: 4 }, // po kolika sekundách ťukají, o jaký díl rozestup kolísá a na kolik dlaždic je slyšet
  troop: { dark: 'soldier', feudal: 'manAtArms', castle: 'longSwordsman', imperial: 'twoHandedSwordsman' }, // podle věku toho, kdo ho rozbil
} as const satisfies { troop: Record<Age, UnitKind> } & Record<string, unknown>

/** Excalibur: kdo ho vytáhne z kamene, je hrdina. */
export const SWORD = {
  chance: 0.08, // že se pokus povede
  takes: 5, // s, jak dlouho se táhne
  every: 60, // s mezi pokusy jednoho hráče, od konce posledního
  reach: 1.2, // odkud se na meč dosáhne
  boost: 1.5, // kolikrát víc zdraví a útoku má hrdina
  names: ['Artuš', 'Lancelot', 'Galahad', 'Parsifal', 'Gawain', 'Tristan', 'Bivoj', 'Bruncvík', 'Horymír', 'Čestmír', 'Dalibor', 'Jaromír'],
} as const

/** Stonehenge: kdo je u kamenů sám nebo jen se spojenci, vidí ze středu na `sight` dlaždic. */
export const HENGE = { sight: 15 } as const

/** Saň v jeskyni. */
export const LAIR = {
  face: 2, // jak leží, když spí, aby byla vidět z boku
  near: 2, // kdo je do tolika dlaždic
  patience: 3, // a takhle dlouho v sekundách, ten ji vzbudí
  leash: 12, // nejdál od jeskyně, kam za někým jde
  rest: 60, // s klidu doma, než se vyléčí a zase usne
  piles: 4, // hromádek zlata, které po ní zůstanou
  gold: 200, // v každé
} as const
