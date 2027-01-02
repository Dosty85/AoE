import type { Age } from '@shared/data/ages'
import { ANIMAL_KINDS, AnimalKind } from '@shared/data/animals'
import { BUILDING_KINDS, BuildingKind } from '@shared/data/buildings'
import { baseOf } from '@shared/data/effects'
import type { ClassTag } from '@shared/data/defs'
import { God, HENGE, MERCENARY, MERCHANT, SWORD, SiteKind } from '@shared/data/nature'
import { TECHS, TECH_IDS, TechId } from '@shared/data/techs'
import { UNITS, UNIT_KINDS, UnitKind } from '@shared/data/units'
import { WILD_KINDS, WildKind } from '@shared/data/wild'
import { Entity, EntityKind, defOf, isAnimal, isUnit } from '@shared/sim/state'
import type { VisitBlock, VisitKind } from '@shared/sim/visit'
import { isWild } from '@shared/sim/wild'
import { ResourceKind } from '@shared/types'

// Jména jsou v tabulkách v shared/src/data, tady jsou krátká vysvětlení ke všemu, co hráč ve hře potká.

type Text = { name: string; hint: string }

/** Vyšší stupně mají vysvětlení po prvním, pokud tu nemají vlastní. */
const UNIT_HINT: Partial<Record<UnitKind, string>> = {
  villager: 'Těží suroviny, staví a opravuje.',
  soldier: 'Levná pěchota s mečem. Vylepšuje se až na šampiona.',
  spearman: 'Dlouhé kopí zastaví jízdu. Proti ostatní pěchotě je slabý.',
  archer: 'Střílí z dálky a před pěšáky couvá. Jízda ho dožene.',
  skirmisher: 'Levný lovec lučištníků. Střely na něj skoro neplatí.',
  cavalryArcher: 'Lučištník v sedle: vystřelí a ujede.',
  handCannoneer: 'Silná rána proti pěchotě, ale míří hůř a nabíjí dlouho.',
  scoutCavalry: 'Rychlý jezdec na průzkum a na mnichy. Zlato nestojí.',
  knight: 'Těžká jízda, která prorazí skoro cokoli kromě kopiníků.',
  camelRider: 'Velbloudi plaší koně, proti jízdě nemají konkurenci.',
  batteringRam: 'Bourá budovy, šípy mu nevadí. Schová se do něj šest pěších.',
  mangonel: 'Vrhá kameny na celou skupinu. Pozor, zraní i vlastní.',
  scorpion: 'Jeho šíp projde celou řadou nepřátel.',
  bombardCannon: 'Boří zdi a věže z velké dálky, zblízka je bezbranný.',
  houfnice: 'Česká odpověď na každou hradbu: větší rána na větší ploše.',
  monk: 'Léčí vlastní a přemlouvá cizí jednotky, ať přejdou k tobě.',
  trebuchet: 'Bourá hrady přes celé pole. Jezdí složený a střílí, až se sám rozloží.',
  eagleScout: 'Rychlý pěšák místo koní, dobrý na mnichy a stroje.',
  longbowman: 'Lučištník, který dostřelí dál než kdokoli jiný.',
  throwingAxeman: 'Pěšák, který hází sekerou na dálku.',
  berserk: 'Tvrdý bojovník severu s velkou silou úderu.',
  cataphract: 'Obrněný jezdec, který rozdupe pěchotu a kopí se nebojí.',
  mameluke: 'Hází šavle z velblouda. Postrach jízdy.',
  mangudai: 'Rychlý jízdní lučištník, který umí i na obléhací stroje.',
  plumedArcher: 'Rychlý a odolný lučištník do džungle.',
  hussiteWagon: 'Vůz plný střelců. Jeho střely projdou celou řadou, jízdě ale neujede.',
  salina: 'Najede do řady pěšáků a cinkne. Uveze šest lidí, kopiníkům se radši vyhne.',
  eliteSalina: 'Jednička. Vydrží víc, jezdí rychleji a uveze šest lidí.',
  brnoDragon: 'Krokodýl, ale neříkej mu tak. Pomalý, tlustý, mimo boj se sám hojí.',
  defenestrator: 'Bourá budovy a lidi z nich vyhazuje oknem. Zatím to vždycky přežili.',
  fishingShip: 'Loví ryby a vozí je do přístavu.',
  transportShip: 'Uveze dvacet jednotek. Klikni s nimi na loď, vyloží je pravý klik na břeh.',
  galley: 'Hlavní válečná loď. Střílí šípy na lodě i na pobřeží.',
  fireGalley: 'Zblízka zapaluje lodě, na galéry je nejlepší.',
  demolitionRaft: 'Dopluje k nepříteli a vybuchne. Zraní všechny kolem.',
  cannonGalleon: 'Loď s dělem. Z velké dálky boří budovy u pobřeží.',
  golem: 'Hliněný obr se šémem na čele. Opraví ho vesničané kamenem, mnich ho umí jen na chvíli zastavit.',
}

const BUILDING_HINT: Record<BuildingKind, string> = {
  townCenter: 'Cvičí vesničany, přijímá suroviny a posouvá tě do dalšího věku. Kdo přijde o poslední, prohrál.',
  house: 'Zvyšuje strop populace.',
  mill: 'Přijímá jídlo. Postav ho u keřů a pole dej kolem něj.',
  lumberCamp: 'Přijímá dřevo. Postav ho u lesa.',
  miningCamp: 'Přijímá zlato a kámen. Postav ho u ložiska.',
  farm: 'Jídlo, které nedojde. Pracuje na ní jeden vesničan a sama se za dřevo oseje.',
  barracks: 'Cvičí pěchotu.',
  palisadeWall: 'Levný dřevěný plot. Zdrží, ale neubrání.',
  palisadeGate: 'Pustí jen tebe a spojence. Je dlouhá tři dílky a jde postavit i do hotového plotu. Zamčenou neprojde nikdo.',
  archeryRange: 'Cvičí lučištníky a další střelce.',
  stable: 'Cvičí jízdu.',
  blacksmith: 'Zlepšuje zbraně a zbroj celé armádě.',
  dock: 'Staví se na břehu. Cvičí lodě a přijímá ryby.',
  market: 'Vymění suroviny za zlato a naopak.',
  watchTower: 'Střílí na nepřátele v okolí. Se schovanými lidmi střílí víc.',
  stoneWall: 'Pevná hradba. Bez obléhacích strojů se bourá dlouho.',
  gate: 'Pustí jen tebe a spojence. Je dlouhá tři dílky a jde postavit i do hotové hradby. Zamčenou neprojde nikdo.',
  siegeWorkshop: 'Staví beranidla, katapulty a další obléhací stroje.',
  monastery: 'Cvičí mnichy, kteří léčí a přetahují cizí jednotky. Za každou relikvii, kterou do něj donesou, přidává zlato.',
  castle: 'Nejsilnější obrana. Cvičí zvláštní jednotky národa a staví trebuchety.',
  university: 'Zkoumá lepší budovy, věže a střelbu.',
  fortifiedWall: 'Silnější hradba, která vydrží skoro třikrát tolik.',
  guardTower: 'Silnější věž s větší ránou.',
  keep: 'Nejsilnější věž na šípy.',
  bombardTower: 'Věž s kanonem. Střílí pomalu, ale každá rána bolí.',
  wonder: 'Když vydrží stát pět minut, vyhrál jsi.',
  orloj: 'Jednou za 11 minut vydá kuličku se 111 zlaťáky. Sebere ji první vesničan, klidně cizí. Čas na něm nehledej.',
  orlojPraha: 'Každých 10 minut vyjdou apoštolové a nepřátelé kolem zpomalí, protože koukají. Vydělává na turistech.',
}

type NamedTech = Exclude<TechId, `up:${UnitKind}`>

const TECH_HINT: Record<NamedTech, string> = {
  loom: 'Vesničané vydrží víc ran.',
  wheelbarrow: 'Vesničané unesou víc a chodí rychleji.',
  handCart: 'Vesničané unesou ještě víc a chodí ještě rychleji.',
  doubleBitAxe: 'Rychlejší kácení.',
  bowSaw: 'Ještě rychlejší kácení.',
  twoManSaw: 'Nejrychlejší kácení.',
  horseCollar: 'Pole vydrží déle, než se musí znovu osít.',
  heavyPlow: 'Pole vydrží ještě déle a sedlák unese víc.',
  cropRotation: 'Pole vydrží nejdéle.',
  goldMining: 'Rychlejší těžba zlata.',
  goldShaftMining: 'Ještě rychlejší těžba zlata.',
  stoneMining: 'Rychlejší těžba kamene.',
  stoneShaftMining: 'Ještě rychlejší těžba kamene.',
  forging: 'Pěchota a jízda mají útok +1.',
  ironCasting: 'Pěchota a jízda mají další útok +1.',
  blastFurnace: 'Pěchota a jízda mají další útok +2.',
  scaleMailArmor: 'Pěchota má brnění +1 proti úderu i střelám.',
  chainMailArmor: 'Pěchota má další brnění +1 proti úderu i střelám.',
  plateMailArmor: 'Pěchota má další brnění +1 proti úderu a +2 proti střelám.',
  scaleBardingArmor: 'Jízda má brnění +1 proti úderu i střelám.',
  chainBardingArmor: 'Jízda má další brnění +1 proti úderu i střelám.',
  plateBardingArmor: 'Jízda má další brnění +1 proti úderu a +2 proti střelám.',
  paddedArcherArmor: 'Střelci mají brnění +1 proti úderu i střelám.',
  leatherArcherArmor: 'Střelci mají další brnění +1 proti úderu i střelám.',
  ringArcherArmor: 'Střelci mají další brnění +1 proti úderu a +2 proti střelám.',
  fletching: 'Střelci, věže, hrady a Town Center mají útok +1, střelci, věže a hrady i dosah +1.',
  bodkinArrow: 'Střelci, věže, hrady a Town Center mají další útok +1, střelci, věže a hrady i dosah +1.',
  bracer: 'Střelci, věže, hrady a Town Center mají další útok +1, střelci, věže a hrady i dosah +1.',
  bloodlines: 'Všichni jezdci mají o 20 zdraví víc.',
  husbandry: 'Jízda je o desetinu rychlejší.',
  ballistics: 'Střelci, věže a hrady míří před běžící cíl, takže se jim hůř uhýbá.',
  masonry: 'Budovy mají víc zdraví a lepší brnění.',
  architecture: 'Budovy mají ještě víc zdraví a lepší brnění.',
  guardTowerTech: 'Všechny strážní věže se změní na silnější hlídkové.',
  keepTech: 'Všechny hlídkové věže se změní na tvrze.',
  fortifiedWallTech: 'Všechny kamenné hradby zesílí, i ty, které už stojí.',
  chemistry: 'Střelci, věže a hrady mají útok +1. Otevře cestu ke střelnému prachu.',
  bombardTowerTech: 'Dovolí stavět věže s kanonem.',
  siegeEngineers: 'Obléhací stroje dostřelí dál a budovy bourají o pětinu rychleji.',
  conscription: 'Kasárna, střelnice, stáje a hrad cvičí o třetinu rychleji.',
  hoardings: 'Hrady mají o 1000 zdraví víc.',
  mediumWarships: 'Galéry a ohnivé galéry se změní na silnější lodě, i ty, co už plují.',
  heavyWarships: 'Válečné galéry a ohnivé lodě dostanou nejvyšší stupeň.',
  greekFire: 'Ohnivé lodě dosáhnou o dílek dál.',
  yeomen: 'Pěší střelci mají dosah +1 a věže útok +2.',
  chivalry: 'Stáje cvičí o 40 % rychleji.',
  bogsveigar: 'Lučištníci mají útok +1.',
  counterweights: 'Mangonely a trebuchety mají o 15 % silnější ránu.',
  drill: 'Stroje z obléhací dílny jezdí o polovinu rychleji.',
  holcans: 'Orlí válečníci mají o 40 zdraví víc.',
  wagenburgTactics: 'Ručničkáři, kanony a husitské vozy jsou o desetinu rychlejší.',
  dragonInTownHall: 'Sundá draka ze stropu radnice. Hrad pak cvičí Brněnského draka, nejvýš tři naráz.',
  dugUpTown: 'Samá výluka. Nepřátelé jsou kolem Town Center a hradů o 15 % pomalejší.',
  trdelnik: 'Staročeská tradice, aspoň pro turisty. Vydělávají o polovinu víc.',
  shem: 'Oživí hliněného obra. Hrad pak cvičí Golema, nejvýš tři naráz.',
  feudalAge: 'Otevře střelnici, stáje, kovárnu, tržiště, věže a kamenné hradby.',
  castleAge: 'Otevře hrad, rytíře, mnichy, obléhací stroje, univerzitu a další Town Center.',
  imperialAge: 'Otevře nejvyšší vylepšení, trebuchety a střelný prach.',
}

const ANIMAL_HINT: Record<AnimalKind, string> = {
  sheep: 'Patří tomu, kdo ji najde první. Vesničan z ní má jídlo.',
  turkey: 'Patří tomu, kdo ho najde první. Vesničan z něj má jídlo.',
  deer: 'Před lovcem utíká. Vesničan z ní má jídlo.',
  boar: 'Hodně jídla, ale brání se. Osamělého vesničana zabije.',
  wolf: 'Napadne každého, kdo se přiblíží.',
  whale: 'Vyplavilo ji moře. Hodně jídla pro vesničany, ale časem se zkazí.',
}

/** Co kupec platí za doprovod. */
const GUARD_PAY = `${MERCHANT.pays} ${MERCHANT.pays === 1 ? 'zlato' : 'zlata'} za sekundu`

const WILD_HINT: Record<WildKind, string> = {
  kraken: 'Číhá v hloubce a stahuje lodě pod hladinu.',
  giant: 'Pomalý obr, jehož rána zasáhne všechny kolem. Na jednoho je moc silný.',
  san: 'Dračice, která plive oheň. Dokud spí, nech ji být. Bojuj s ní u její jeskyně. Zdálky, z moře ani zpoza zdi jí nic neuděláš.',
  trojanHorse: 'Dřevěný kůň, kterého tu někdo nechal. Kdo ví, co je uvnitř. Útokem ho rozbiješ.',
  merchant: `Kdo má do ${MERCHANT.guard} dlaždic od něj vojáka, dostává ${GUARD_PAY}. S Altem ho vojáci okradou o ${MERCHANT.gold} zlata.`,
  piper: 'Na jeho píšťalu jdou ovce i vesničané. Stačí k němu poslat vojáka a uteče.',
}

/** Pocestní, kteří vypadají jako obyčejná jednotka. */
const STRANGER_TEXT: Partial<Record<EntityKind, Text>> = {
  villager: { name: 'Poutník', hint: 'Čeká na cestu. Přidá se k tomu, kdo k němu dojde první, i když máš plnou populaci.' },
  [MERCENARY.looks]: { name: 'Žoldák', hint: `Silný bojovník, kterému došla práce. Za ${MERCENARY.price} zlata je tvůj, pošli k němu kohokoli.` },
}

/** Co se s kým dá na místě vyřídit a proč to někdy nejde. */
export const VISIT_NOTE: Partial<Record<VisitKind, { does: string; no: Partial<Record<VisitBlock, string>> }>> = {
  mercenary: {
    does: `Najmout za ${MERCENARY.price} zlata`,
    no: { poor: `Nemáš ${MERCENARY.price} zlata.`, wrongUnit: 'Najmout ho může jen jednotka na souši.' },
  },
  merchant: {
    does: `Okrást o ${MERCHANT.gold} zlata`,
    no: { gone: 'Už ho někdo okradl.', wrongUnit: 'Okrást ho může jen voják.' },
  },
}
/** Čím okradení hrozí tam, kde nájezdníci chodí. */
export const ROB_RISK = 'Příští nájezdníci pak půjdou na tebe.'
export const ESCORT_NOTE = {
  does: `Doprovodit za ${GUARD_PAY}, s Altem okrást`,
  no: { gone: 'Už ho někdo okradl.', wrongUnit: 'Doprovodit ho může jen voják.' },
}

/** Jméno a krátké vysvětlení každého legendárního místa. */
export const SITE_TEXT: Record<SiteKind, Text> = {
  altar: { name: 'Obětiště', hint: 'Vyber oběť. Donese ji vesničan nebo mnich a platí se, až když dojde. Bůh pak na chvíli žehná jen tobě.' },
  horse: { name: 'Trojský kůň', hint: WILD_HINT.trojanHorse },
  sword: { name: 'Excalibur', hint: `Meč zaražený v kameni. Pěší voják ho zkusí vytáhnout pravým klikem: ${SWORD.takes} s, šance ${Math.round(SWORD.chance * 100)} %, každý jen jednou a ty jednou za ${SWORD.every} s. Komu se to povede, je hrdina.` },
  henge: { name: 'Stonehenge', hint: `Kruh prastarých kamenů. Komu u nich stojí jednotka a žádná nepřátelská, ten vidí na ${HENGE.sight} dlaždic kolem.` },
  lair: { name: 'Dračí jeskyně', hint: 'Z hloubky se ozývá chrápání. Radši potichu.' },
}
/** Komu obětiště patří. */
export const GOD_TEXT: Record<God, { name: string; of: string }> = {
  perun: { name: 'Perun', of: 'Peruna' },
  poseidon: { name: 'Poseidon', of: 'Poseidona' },
  zeus: { name: 'Zeus', of: 'Dia' },
  kukulkan: { name: 'Kukulkan', of: 'Kukulkana' },
}
/** A co se o něm řekne, když je tam zrovna živo, a když už je po všem. */
const AWAKE_HINT: Partial<Record<SiteKind, string>> = { lair: 'Saň je vzhůru a plive oheň. Až bude mít klid, zase usne.' }
/** Proč teď na saň nejde zaútočit a nikdo ji nevzbudí. */
export const NUMB_SAN = 'Saň teď spí jako zabitá, chodí tu obr'
const TAKEN_HINT: Partial<Record<SiteKind, string>> = {
  lair: 'Saň je mrtvá a jiná už nepřijde.',
  sword: 'Kámen je prázdný, Excalibur má hrdina. Až padne, meč se sem vrátí.',
}
export const siteHint = (kind: SiteKind, { taken, awake, numb }: { taken?: boolean; awake?: boolean; numb?: boolean } = {}): string =>
  (taken && TAKEN_HINT[kind]) || (awake && AWAKE_HINT[kind]) || (numb && `${NUMB_SAN}.`) || SITE_TEXT[kind].hint

const kindText = (k: EntityKind): Text => {
  const { name } = defOf(k)
  if (isAnimal(k)) return { name, hint: ANIMAL_HINT[k as AnimalKind] }
  if (isWild(k)) return { name, hint: WILD_HINT[k] }
  return { name, hint: isUnit(k) ? (UNIT_HINT[k] ?? UNIT_HINT[baseOf(k)] ?? '') : BUILDING_HINT[k] }
}

/** Jméno a krátké vysvětlení každé jednotky a budovy. */
export const KIND_TEXT = Object.fromEntries([...UNIT_KINDS, ...BUILDING_KINDS, ...ANIMAL_KINDS, ...WILD_KINDS].map((k) => [k, kindText(k)])) as Record<EntityKind, Text>

/** Totéž pro postavu na mapě, pocestné pozná. */
export const textOf = (e: Pick<Entity, 'kind' | 'neutral'>): Text => (e.neutral && STRANGER_TEXT[e.kind]) || KIND_TEXT[e.kind]

const techText = (id: TechId): Text => {
  const { name, replaces } = TECHS[id]
  if (!id.startsWith('up:')) return { name, hint: TECH_HINT[id as NamedTech] }
  const [from, to] = replaces as [UnitKind, UnitKind]
  return { name, hint: `${UNITS[from].name} se změní na silnější stupeň: ${UNITS[to].name}. Platí i pro ty, kdo už stojí v poli.` }
}

/** Jméno a krátké vysvětlení každého výzkumu. */
export const TECH_TEXT = Object.fromEntries(TECH_IDS.map((id) => [id, techText(id)])) as Record<TechId, Text>

/** Jméno položky ve frontě budovy. */
export const itemName = (kind: EntityKind | TechId): string => (kind in KIND_TEXT ? KIND_TEXT[kind as EntityKind] : TECH_TEXT[kind as TechId]).name

export const RESOURCE_TEXT: Record<ResourceKind, string> = { wood: 'Dřevo', food: 'Jídlo', gold: 'Zlato', stone: 'Kámen' }
export const RESOURCE_OF: Record<ResourceKind, string> = { wood: 'dřeva', food: 'jídla', gold: 'zlata', stone: 'kamene' }

export { AGE_NAME as AGE_TEXT } from '@shared/data/ages'
/** „do feudálního věku“ */
export const AGE_INTO: Record<Age, string> = {
  dark: 'temného věku',
  feudal: 'feudálního věku',
  castle: 'hradního věku',
  imperial: 'imperiálního věku',
}


/** Proti komu má jednotka bonus. */
export const CLASS_TEXT: Record<ClassTag, string> = {
  villager: 'vesničanům',
  infantry: 'pěchotě',
  shockInfantry: 'orlím válečníkům',
  spearman: 'kopiníkům',
  archer: 'střelcům',
  skirmisher: 'harcovníkům',
  mountedArcher: 'jízdním lučištníkům',
  cavalry: 'jízdě',
  camel: 'velbloudům',
  mameluke: 'mamlúkům',
  monk: 'mnichům',
  gunpowder: 'střelnému prachu',
  siege: 'obléhacím strojům',
  heavySiege: 'beranidlům',
  heavySiege2: 'válečným vozům',
  uniqueUnit: 'zvláštním jednotkám',
  ship: 'lodím',
  longRangeShip: 'galérám',
  fireShip: 'ohnivým lodím',
  building: 'budovám',
  standardBuilding: 'budovám',
  stoneDefense: 'věžím a hradbám',
  wall: 'hradbám',
  castle: 'hradům',
}
