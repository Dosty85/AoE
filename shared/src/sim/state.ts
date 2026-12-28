import { GameMap, ResourceKind, tileAt } from '../types'
import { BASE_POP, MAX_POP, START } from '../constants'
import type { Age } from '../data/ages'
import { BUILDINGS, BuildingKind } from '../data/buildings'
import { Cost, EntityDef, ShotKind } from '../data/defs'
import type { TechId } from '../data/techs'
import { ANIMALS, AnimalKind } from '../data/animals'
import { UNITS, UnitKind } from '../data/units'
import type { CivId } from '../match'
import type { Activity } from './activity'
import { buildingDef, defFor, economyOf } from './stats'

export type { BuildingKind } from '../data/buildings'
export type { UnitKind } from '../data/units'
export type EntityKind = UnitKind | BuildingKind

export const isUnit = (k: EntityKind | TechId): k is UnitKind => k in UNITS
export const defOf = (k: EntityKind): EntityDef => (isUnit(k) ? UNITS[k] : BUILDINGS[k])
export const isGate = (e: Entity): boolean => !isUnit(e.kind) && BUILDINGS[e.kind].gate
export const isAnimal = (k: EntityKind | TechId): k is AnimalKind => k in ANIMALS
/** Umí těžit: vesničan, nebo rybářská loď. */
export const isGatherer = (e: Entity): boolean => isUnit(e.kind) && (UNITS[e.kind].worker || !!UNITS[e.kind].fisher)
export const isWorker = (e: Entity): boolean => isUnit(e.kind) && UNITS[e.kind].worker

export interface Vec {
  x: number
  y: number
}

/**
 * Trvalý úkol jednotky. Boj na obranu ho jen přeruší (viz `target`), pak se k němu jednotka vrátí.
 * Obyčejný přesun je 'idle' s cestou.
 */
export type UnitTask = 'idle' | 'gather' | 'build' | 'attackMove' | 'garrison' | 'unload' | 'follow'

/** Trebuchet jezdí jen složený a střílí jen rozložený. */
export const MODES = ['packed', 'unpacking', 'unpacked', 'packing'] as const
export type Mode = (typeof MODES)[number]

export interface GatherTarget {
  gx: number
  gy: number
  kind: ResourceKind
  farm?: number // id pole, gx a gy jsou jeho střed
  animal?: number // id zvířete, gx a gy jsou tam, kde naposled bylo
  beast?: AnimalKind // jeho druh, ať lovec pokračuje stejným
}

/** Položka fronty v budově: jednotka, nebo výzkum. */
export interface TrainItem {
  kind: UnitKind | TechId
  left: number // zbývající sekundy
  total: number
  paid?: Cost // co se vrátí při zrušení, klient nezná
}

/** Shromaždiště. Na surovině se nový vesničan rovnou pustí do těžby. */
export interface Rally extends Vec {
  resource: ResourceKind | null
}

export interface Entity {
  id: number
  owner: number // index hráče, -1 = neutrál/příroda
  kind: EntityKind
  x: number // pozice ve world-tile souřadnicích (float), střed dlaždice = celé číslo
  y: number
  hp: number
  maxHp: number
  path: Vec[] // zbývající waypointy (středy dlaždic, poslední může být kdekoli v dlaždici)
  // --- jednotky ---
  task: UnitTask
  gather: GatherTarget | null
  carry: number
  carryKind: ResourceKind | null
  site: number | null // id budovy, kterou staví nebo opravuje, kam se jde schovat, nebo za kým jde ovce
  dest: Vec | null // kam jde útok za pochodu, nebo kde má loď vyložit
  // --- boj ---
  target: number | null // id zaměřeného nepřítele
  home: Vec | null // odkud se samo pustilo do boje, null = cíl určil hráč
  aim: Vec | null // kde byl cíl, když se k němu plánovala cesta
  atkCd: number // zbývající cooldown útoku
  pathCd: number // za jak dlouho smí znovu hledat cestu k cíli
  mode: Mode // jen trebuchet, ostatní jsou pořád 'packed'
  modeCd: number // zbývající sekundy skládání nebo rozkládání
  hurtAt: number // tick posledního zásahu
  hurtBy: number // hráč, který zasáhl naposled
  // --- vzhled ---
  act: Activity
  face: number // směr pohledu 0–7, viz facing()
  // --- budovy ---
  queue: TrainItem[]
  rally: Rally | null
  buildLeft: number // zbývající sekundy stavby jedním vesničanem, 0 = hotovo
  radius: number // půdorys (poloměr v dlaždicích)
  food: number // zbývající jídlo na poli nebo maso zvířete
  chant: number // jak dlouho mnich přetahuje, sekundy
  stun: number // zbývající sekundy ochromení
  ejectAt: number // tick, od kdy smí znovu někoho vyhodit z budovy
  garrison: Entity[] // schovaní uvnitř, v `entities` nejsou
}

/** Letící střela. Poškození dopadne až s ní. */
export interface Shot {
  id: number
  kind: ShotKind
  from: Vec
  to: Vec // kde byl cíl při výstřelu
  target: number
  start: number // tick výstřelu
  land: number // tick dopadu
  damage: number // pro zamýšlený cíl
  by: number // kdo střílel
  owner: number
  unit: EntityKind
}

export interface Player {
  id: number
  wood: number
  food: number
  gold: number
  stone: number
  out: boolean // prohrál nebo se vzdal
  civ: CivId // prázdný = bez bonusů
  age: Age
  techs: TechId[] // jen přibývají; o soupeři je klient nezná
}

/** S čím se obchoduje. */
export const GOODS = ['wood', 'food', 'stone'] as const
export type Goods = (typeof GOODS)[number]

/** Zprávy pro hráče. Text si k nim dá rozhraní. */
export type NewsKind = 'bells' | 'apostles' | 'marble' | 'marbleTaken' | 'bounty' | 'migrants' | 'derby' | 'age' | 'wonder' | 'wonderLost'

export interface News {
  id: number
  tick: number
  kind: NewsKind
  player: number // koho se týká
  x?: number
  y?: number
}

/** Věc na zemi, kterou sebere první vesničan. */
export interface Item {
  id: number
  kind: 'marble'
  x: number
  y: number
  gold: number
  until: number // tick, kdy zmizí
}

export interface GameState {
  map: GameMap
  entities: Entity[] // vždy seřazené podle id
  players: Player[]
  shots: Shot[]
  nextId: number
  tick: number
  items: Item[]
  news: News[] // posledních pár sekund
  wonders: boolean // dá se vyhrát divem
  wonder: { id: number; player: number; until: number } | null // stojící div a tick, kdy vyhraje
  prices: Record<Goods, number> // zlato za stovku na tržišti
  rng: number // stav generátoru náhody, viz roll()
  over: boolean
  winner: number | null
}

export function createState(map: GameMap, seed = 1): GameState {
  const prices = { wood: 100, food: 100, stone: 130 }
  return { map, entities: [], players: [], shots: [], items: [], news: [], wonders: false, wonder: null, nextId: 1, tick: 0, prices, rng: seed, over: false, winner: null }
}

const holdsTownCenter = (state: GameState, p: number): boolean =>
  state.entities.some((e) => e.owner === p && e.kind === 'townCenter' && e.buildLeft <= 0)

/** Kdo přijde o poslední hotové Town Center, prohrál. Ostatní hrají dál, poslední vyhrává. */
export function checkVictory(state: GameState): void {
  if (state.over || state.players.length < 2) return
  for (const p of state.players) p.out ||= !holdsTownCenter(state, p.id)
  const alive = state.players.filter((p) => !p.out)
  if (alive.length <= 1) {
    state.over = true
    state.winner = alive[0]?.id ?? null
  } else if (alive.length < state.players.length) {
    for (const e of state.entities) if (state.players[e.owner]?.out) e.hp = 0
  }
}

export function addPlayer(state: GameState, civ: CivId = ''): Player {
  const p: Player = { id: state.players.length, ...START, out: false, civ, age: 'dark', techs: [] }
  p.food += economyOf(p).food
  state.players.push(p)
  return p
}

/** Odnese se sem tahle surovina? */
export const isDropoff = (k: EntityKind, r: ResourceKind): boolean => !isUnit(k) && BUILDINGS[k].drops.includes(r)

/** Využitá populace hráče = jednotky, i schované, a zařazené ve frontách. */
export function popUsed(state: GameState, owner: number): number {
  let n = 0
  for (const e of state.entities) {
    if (e.owner !== owner || isAnimal(e.kind)) continue
    n += e.garrison.length
    if (isUnit(e.kind)) n++
    else for (const q of e.queue) if (isUnit(q.kind)) n++
  }
  return n
}

/** Populační strop hráče = základ + domy. */
export function popCap(state: GameState, owner: number): number {
  let cap = BASE_POP
  for (const e of state.entities) {
    if (e.owner === owner && !isUnit(e.kind) && e.buildLeft <= 0) cap += buildingDef(state.players[owner], e.kind).pop
  }
  return Math.min(cap, MAX_POP)
}

/** Hotová část stavby 0–1. */
export function buildProgress(e: Entity): number {
  return e.buildLeft > 0 ? 1 - e.buildLeft / defOf(e.kind).time : 1
}

/** Vzdálenost bodu od nejbližší dlaždice půdorysu (u jednotky od jejího středu). */
export function footprintDist(e: { x: number; y: number; radius: number }, x: number, y: number): number {
  const dx = Math.max(0, Math.abs(x - e.x) - e.radius)
  const dy = Math.max(0, Math.abs(y - e.y) - e.radius)
  return Math.sqrt(dx * dx + dy * dy)
}

/** Obsadí nebo uvolní půdorys budovy. Pole zůstane průchozí, brána jen pro majitele, voda je pro pěší zavřená dál. */
export function setBuildingBlocked({ map }: GameState, e: Entity, blocked: boolean): void {
  const { farm, gate } = BUILDINGS[e.kind as BuildingKind]
  for (let dy = -e.radius; dy <= e.radius; dy++) {
    for (let dx = -e.radius; dx <= e.radius; dx++) {
      const t = tileAt(map, e.x + dx, e.y + dy)
      if (!t) continue
      if (farm) t.farm = blocked
      else {
        t.blocked = blocked || t.terrain === 'water'
        t.built = blocked
      }
      if (gate) t.gate = blocked ? e.owner : undefined
    }
  }
}

/** Nová entita v klidu, zatím nikam nezařazená. Skládá ji i klient ze snapshotu. */
export function createEntity(id: number, owner: number, kind: EntityKind, x: number, y: number): Entity {
  const { hp } = defOf(kind)
  return {
    id,
    owner,
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    path: [],
    task: 'idle',
    gather: null,
    carry: 0,
    carryKind: null,
    site: null,
    dest: null,
    target: null,
    home: null,
    aim: null,
    atkCd: 0,
    pathCd: 0,
    mode: 'packed',
    modeCd: 0,
    hurtAt: -1e9,
    hurtBy: -1,
    act: 'idle',
    face: (id * 3) % 8, // ať skupina nestojí v pozoru
    queue: [],
    rally: null,
    buildLeft: 0,
    radius: isUnit(kind) ? 0 : BUILDINGS[kind].radius,
    food: 0,
    chant: 0,
    stun: 0,
    ejectAt: 0,
    garrison: [],
  }
}

const SITE_HP = 0.1 // zdraví staveniště bez práce

export function spawn(state: GameState, owner: number, kind: EntityKind, x: number, y: number, buildLeft = 0): Entity {
  const e = createEntity(state.nextId++, owner, kind, x, y)
  e.hp = e.maxHp = defFor(state, e).hp
  if (isAnimal(kind)) e.food = ANIMALS[kind].meat
  if (!isUnit(kind)) {
    e.buildLeft = buildLeft
    if (buildLeft > 0) e.hp = Math.ceil(e.maxHp * SITE_HP)
    if (kind === 'farm') e.food = economyOf(state.players[owner]).farmFood
    setBuildingBlocked(state, e, true)
  }
  state.entities.push(e)
  return e
}

/** Kolik zdraví přibude za sekundu práce jednoho stavitele. */
export const buildHpRate = (e: Entity): number => (e.maxHp * (1 - SITE_HP)) / defOf(e.kind).time

/** Entity jsou seřazené podle id, stačí půlit interval. */
export function entityById(state: GameState, id: number): Entity | undefined {
  const { entities } = state
  let lo = 0
  let hi = entities.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const e = entities[mid]
    if (e.id === id) return e
    if (e.id < id) lo = mid + 1
    else hi = mid - 1
  }
  return undefined
}

/** Zruší úkoly jednotky. Náklad v ruce zůstane. */
export function clearOrders(e: Entity): void {
  Object.assign(e, { task: 'idle', gather: null, site: null, dest: null, target: null, home: null, aim: null, path: [], pathCd: 0 })
}
