import type { AnimalKind } from '@shared/data/animals'
import { BUILDINGS, BuildingDef } from '@shared/data/buildings'
import type { Age } from '@shared/data/ages'
import type { ClassTag, ShotKind } from '@shared/data/defs'
import { UNITS, UnitDef } from '@shared/data/units'
import { EntityKind, defOf, isAnimal, isUnit } from '@shared/sim/state'
import type { SoundName } from './bank'

// Z tabulek jednotek a budov odvodí, jak druh zní. Nová jednotka se ozve sama podle svých tříd,
// jmenovitě je tu jen to, co z tříd nepoznáš.

export type Voice = 'villager' | 'soldier' | 'archer' | 'horse' | 'camel' | 'siege' | 'gun' | 'monk' | 'ship' | 'tram' | 'dragon' | 'golem' | 'beast'
/** Do čeho rána dopadla. */
export type Matter = 'flesh' | 'armour' | 'wood' | 'stone'

/** První stupeň řady, vyšší stupně znějí stejně. */
const ODD: Record<string, Voice> = { salina: 'tram', brnoDragon: 'dragon', san: 'dragon', golem: 'golem', giant: 'golem', trojanHorse: 'siege', kraken: 'dragon' }
const CROSSBOWS = new Set<string>(['crossbowman', 'arbalester'])

const BY_CLASS: [ClassTag, Voice][] = [
  ['villager', 'villager'],
  ['monk', 'monk'],
  ['ship', 'ship'],
  ['siege', 'siege'],
  ['heavySiege', 'siege'],
  ['gunpowder', 'gun'],
  ['camel', 'camel'],
  ['cavalry', 'horse'],
  ['mountedArcher', 'horse'],
  ['archer', 'archer'],
]

const has = (kind: EntityKind, c: ClassTag): boolean => defOf(kind).classes.includes(c)

function baseOf(kind: string): string {
  const { upgradeFrom } = (UNITS as Record<string, UnitDef>)[kind]
  return upgradeFrom ? baseOf(upgradeFrom) : kind
}

const voices = new Map<EntityKind, Voice>()
export function voiceOf(kind: EntityKind): Voice {
  let v = voices.get(kind)
  if (!v) voices.set(kind, (v = isAnimal(kind) ? 'beast' : ODD[baseOf(kind)] ?? BY_CLASS.find(([c]) => has(kind, c))?.[1] ?? 'soldier'))
  return v
}

export function matterOf(kind: EntityKind): Matter {
  const { cost, armour } = defOf(kind)
  if (!isUnit(kind)) return cost.stone && cost.stone >= (cost.wood ?? 0) ? 'stone' : 'wood'
  const v = voiceOf(kind)
  if (v === 'golem') return 'stone'
  if (v === 'siege' || v === 'ship' || v === 'tram') return 'wood'
  return armour.melee > 0 || v === 'soldier' || v === 'horse' ? 'armour' : 'flesh'
}

// ---------- jednotky ----------

export const SELECT: Record<Voice, SoundName> = {
  villager: 'select_villager',
  soldier: 'select_soldier',
  archer: 'select_archer',
  horse: 'select_horse',
  camel: 'select_camel',
  siege: 'select_siege',
  gun: 'select_gun',
  monk: 'select_monk',
  ship: 'select_ship',
  tram: 'tram_bell',
  dragon: 'dragon_growl',
  golem: 'golem_step',
  beast: 'click',
}

/** Čím se potvrdí přesun. Útok zní u všech stejně, jen mnich zpívá. */
export const MOVE: Record<Voice, SoundName> = {
  villager: 'order_move',
  soldier: 'order_move',
  archer: 'order_move',
  horse: 'order_ride',
  camel: 'order_ride',
  siege: 'order_roll',
  gun: 'order_move',
  monk: 'order_monk',
  ship: 'order_sail',
  tram: 'order_roll',
  dragon: 'order_move',
  golem: 'order_move',
  beast: 'order_move',
}

export const TRAINED: Record<Exclude<Voice, 'beast'>, SoundName> = {
  villager: 'trained_villager',
  soldier: 'trained_soldier',
  archer: 'trained_archer',
  horse: 'trained_horse',
  camel: 'select_camel',
  siege: 'trained_siege',
  gun: 'trained_soldier',
  monk: 'trained_monk',
  ship: 'select_ship',
  tram: 'tram_bell',
  dragon: 'dragon_roar',
  golem: 'golem_wake',
}

/** Zvířata mají vlastní hlasy v CRIES. */
export const FALLEN: Record<Exclude<Voice, 'beast'>, SoundName> = {
  villager: 'death',
  soldier: 'death',
  archer: 'death',
  horse: 'death_horse',
  camel: 'death_horse',
  siege: 'death_siege',
  gun: 'death',
  monk: 'death',
  ship: 'ship_sink',
  tram: 'death_tram',
  dragon: 'dragon_roar',
  golem: 'collapse_stone',
}

/** Jak se zvíře ozve: samo od sebe, zasažené, zabité, při výběru a než zaútočí. */
interface Cries {
  idle: SoundName
  hurt: SoundName
  die: SoundName
  select?: SoundName // jen kdo může někomu patřit
  attack?: SoundName // jen kdo útočí na lidi
}
/** Kdo z nich má hlas. Velrybu vyplaví moře už mrtvou. */
export type Crier = Exclude<AnimalKind, 'whale'>
export const CRIES: Record<Crier, Cries> = {
  sheep: { idle: 'sheep', hurt: 'sheep_hurt', die: 'sheep_die', select: 'select_sheep' },
  turkey: { idle: 'turkey', hurt: 'turkey_hurt', die: 'turkey_die', select: 'select_turkey' },
  deer: { idle: 'deer', hurt: 'deer_hurt', die: 'deer_die' },
  boar: { idle: 'boar', hurt: 'boar_hurt', die: 'boar_die', attack: 'boar_attack' },
  wolf: { idle: 'wolf', hurt: 'wolf_hurt', die: 'wolf_die', attack: 'wolf_attack' },
}

/** Zvuk chůze a po kolika sekundách se opakuje. Pěší jdou potichu. */
export const STEPS: Partial<Record<Voice, { name: SoundName; every: number }>> = {
  horse: { name: 'hooves', every: 0.55 },
  camel: { name: 'hooves', every: 0.6 },
  siege: { name: 'wheels', every: 1.3 },
  tram: { name: 'tram_roll', every: 1 },
  golem: { name: 'golem_step', every: 0.67 },
}

/** Zvuk kroků jednotky. Obr má delší krok než golem, na jeden cyklus chůze dva. */
export const stepsOf = (kind: EntityKind): { name: SoundName; every: number } | undefined =>
  kind === 'giant' ? { name: 'golem_step', every: 0.81 } : STEPS[voiceOf(kind)]

/** Čím se kdo ohlásí, když se pustí do boje zblízka. */
export const CHARGE: Partial<Record<Voice, SoundName>> = { tram: 'tram_bell', dragon: 'dragon_growl' }

// ---------- boj ----------

const BLADE: Record<Matter, SoundName> = { flesh: 'sword_flesh', armour: 'sword', wood: 'hit_wood', stone: 'hit_stone' }
const SPEAR: Record<Matter, SoundName> = { ...BLADE, flesh: 'spear', armour: 'spear' }
const TOOL: Record<Matter, SoundName> = { ...BLADE, flesh: 'punch', armour: 'punch' }
const SHIELD_EVERY = 3 // každá třetí rána do zbroje skončí na štítu

/** Úder zblízka. `turn` = pořadí rány. */
export function blowSound(by: EntityKind, into: EntityKind | null, turn: number): SoundName {
  const matter = into ? matterOf(into) : 'armour'
  switch (voiceOf(by)) {
    case 'tram':
      return 'tram_hit'
    case 'dragon':
      return 'dragon_bite'
    case 'golem':
      return 'golem_hit'
    case 'ship':
      return has(by, 'fireShip') ? 'fire' : 'hit_wood'
    case 'beast':
      return 'punch'
    case 'siege':
      if (into && !isUnit(into) && BUILDINGS[into].gate) return 'ram_gate'
      return matter === 'stone' ? 'ram_stone' : 'ram_wood'
    case 'villager':
      return TOOL[matter]
  }
  if (has(by, 'spearman')) return SPEAR[matter]
  return matter === 'armour' && turn % SHIELD_EVERY === 2 ? 'sword_shield' : BLADE[matter]
}

/** Dělo má proti ručnici plošný zásah, nebo stojí na věži či na lodi. */
const isCannon = (by: EntityKind): boolean => !isUnit(by) || has(by, 'ship') || !!UNITS[by].attack?.blast
const isTrebuchet = (by: EntityKind): boolean => isUnit(by) && !!UNITS[by].unpacked

export function launchSound(shot: ShotKind, by: EntityKind): SoundName {
  switch (shot) {
    case 'axe':
      return 'axe_throw'
    case 'bolt':
      return 'bolt_shot'
    case 'stone':
      return isTrebuchet(by) ? 'trebuchet' : 'mangonel'
    case 'ball':
      return isCannon(by) ? 'cannon' : 'gun'
    case 'fire':
      return 'fire'
    default:
      if (has(by, 'skirmisher')) return 'javelin'
      return CROSSBOWS.has(by) ? 'crossbow' : 'arrow_shot'
  }
}

const ARROW: Record<Matter, SoundName> = { flesh: 'arrow_flesh', armour: 'arrow_flesh', wood: 'arrow_hit', stone: 'arrow_stone' }

/** Dopad střely. Bez cíle skončila v zemi, nebo ve vodě. */
export function impactSound(shot: ShotKind, by: EntityKind, into: EntityKind | null, water = false): SoundName {
  if (shot === 'fire') return 'fire'
  const heavy = shot === 'stone' || (shot === 'ball' && isCannon(by))
  if (!into && water && heavy) return 'splash'
  if (shot === 'stone') return isTrebuchet(by) ? 'boulder_hit' : 'stone_hit'
  if (heavy) return 'cannon_hit'
  if (!into) return 'arrow_ground'
  return shot === 'axe' ? 'axe_hit' : ARROW[matterOf(into)]
}

// ---------- budovy ----------

const HOUSES: Partial<Record<string, SoundName>> = {
  townCenter: 'select_hall',
  house: 'door',
  mill: 'select_mill',
  lumberCamp: 'select_wood',
  miningCamp: 'select_mine',
  farm: 'select_farm',
  barracks: 'select_barracks',
  archeryRange: 'select_range',
  stable: 'select_stable',
  blacksmith: 'select_smith',
  market: 'select_market',
  siegeWorkshop: 'select_workshop',
  monastery: 'select_church',
  castle: 'select_castle',
  university: 'select_school',
  wonder: 'select_wonder',
  orloj: 'select_clock',
  orlojPraha: 'select_clock',
  dock: 'select_dock',
}

/** Budova se ozve řemeslem, které se v ní dělá. Zdi a věže podle materiálu. */
export function buildingSound(kind: EntityKind): SoundName {
  const own = HOUSES[kind]
  if (own) return own
  const def = defOf(kind) as BuildingDef
  if (def.attack) return 'select_tower'
  return matterOf(kind) === 'stone' ? 'select_wall' : def.classes.includes('wall') ? 'select_palisade' : 'door'
}

export function collapseSound(kind: EntityKind): SoundName {
  const { radius } = defOf(kind) as BuildingDef
  if (radius > 1) return 'collapse_big'
  if (matterOf(kind) === 'stone') return 'collapse_stone'
  return radius ? 'collapse' : 'collapse_small'
}

export const AGE_SOUND: Record<Age, SoundName> = { dark: 'age_feudal', feudal: 'age_feudal', castle: 'age_castle', imperial: 'age_imperial' }
