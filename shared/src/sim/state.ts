import { GameMap, ResourceKind, tileAt } from '../types'
import { BASE_POP } from '../constants'
import type { Age } from '../data/ages'
import { BUILDINGS, BuildingKind } from '../data/buildings'
import { Cost, EntityDef, ShotKind } from '../data/defs'
import type { TechId } from '../data/techs'
import { ANIMALS, AnimalKind } from '../data/animals'
import { UNITS, UnitKind } from '../data/units'
import { STOCKS } from '../match'
import type { CivId, MatchSettings } from '../match'
import type { Activity } from './activity'
import type { Duty } from './bell'
import type { Led } from './legends/led'
import type { Gift, NatureTopic, SiteKind } from '../data/nature'
import type { SeenSite } from './legends/sites'
import type { NatureState, SeenEvent } from './nature'
import type { PlanStep } from './plan'
import type { Fog } from './sight'
import type { Formation } from './formation'
import type { Stance } from './stance'
import { Mark, Sample, Score, Summary, Tally, freshTally, noScore } from './score'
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

export type Axis = 'x' | 'y'

export interface Footprint extends Vec {
  radius: number
  axis?: Axis | null
}

/**
 * Trvalý úkol jednotky. Boj na obranu ho jen přeruší (viz `target`), pak se k němu jednotka vrátí.
 * Obyčejný přesun je 'idle' s cestou.
 */
export type UnitTask = 'idle' | 'gather' | 'build' | 'attackMove' | 'patrol' | 'garrison' | 'unload' | 'follow' | 'guard' | 'relic' | 'bombard' | 'visit'
  | 'lured' // jde za krysařem a neposlouchá, viz legends/piper.ts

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

/** Shromaždiště. Na surovině se nový vesničan rovnou pustí do těžby, u zvířat do lovu. */
export interface Rally extends Vec {
  resource: ResourceKind | null
  beast?: AnimalKind // jaké zvíře u něj bylo, klient nezná
}

export interface Entity {
  id: number
  owner: number // index hráče, -1 = nikdo: zvíře, neutrál nebo nepřítel všech
  neutral: boolean // jen bez majitele: sám nebojuje a nikdo se do něj sám nepustí, viz wild.ts
  kind: EntityKind
  x: number // pozice ve world-tile souřadnicích (float), střed dlaždice = celé číslo
  y: number
  hp: number
  maxHp: number
  path: Vec[] // zbývající waypointy (středy dlaždic, poslední může být kdekoli v dlaždici)
  pace: number // tempo skupiny, se kterou jde, 0 = jde sama; v boji neplatí
  route?: Vec[] // zvíře z události nebo kupec: kudy ještě jde, viz wildlife.ts a merchant.ts
  shun?: Vec // od tohohle místa se cestou drží dál, viz wayTo
  led?: Led // odkud ho vzal krysař, dokud se tam nevrátí, viz legends/led.ts
  // --- jednotky ---
  task: UnitTask
  gather: GatherTarget | null
  carry: number // u kupce zlato, o které ho jde okrást, u krysaře 1, dokud píská
  carryKind: ResourceKind | null
  site: number | null // id budovy, kterou staví nebo opravuje, kam se jde schovat, za kým jde ovce, koho doprovází, nebo koho jde navštívit
  gift?: Gift // co nese na obětiště, viz visit.ts
  relics: number // relikvie, které nese mnich nebo má klášter, viz relics.ts
  dest: Vec | null // kam jde útok za pochodu nebo hlídka, na které místo střílí stroj, kde leží relikvie, kde byl naposledy navštívený, nebo kde má loď vyložit
  post: Vec | null // druhý konec trasy hlídky, nebo místo, na které se obranný voják vrací
  plan: PlanStep[] // další rozkazy, viz plan.ts
  duty: Duty | null // k čemu se vrátí, až dozvoní poplach, viz bell.ts
  goal: PlanStep | null // co právě plní; zná jen klient ze snapshotu, viz goalOf
  formation: Formation // v jakém tvaru se skupina v cíli srovná, viz formation.ts
  spot: Vec | null // jeho místo ve formaci, null = zatím žádné
  regroup: boolean // až dobojuje, půjde na svoje místo ve formaci
  loose: boolean // odešel ze svého místa; zná jen klient ze snapshotu, viz isLoose
  front: number | null // kam se srovnaný voják dívá, směr 0–7
  // --- boj ---
  stance: Stance // do čeho se pustí sama, viz stance.ts
  ambush?: { of: number; within: number } // přepadení: na lidi hráče `of` a jeho spojenců jde až sem od svého místa, pak je po něm
  raider?: true // nájezdník, viz nature/band.ts
  prey?: number // na koho nebo na co nájezdník jde
  leash?: number // saň: dál než tolik dlaždic od jeskyně za nikým nejde
  grudge?: { foe: number; until: number } // saň: po kom jde, protože ji zasáhl, a do kterého kroku ji od něj další zásah neodvede
  target: number | null // id zaměřeného nepřítele
  home: Vec | null // odkud se samo pustilo do boje, null = cíl určil hráč
  aim: Vec | null // kde byl cíl, když se k němu plánovala cesta
  atkCd: number // zbývající cooldown útoku
  pathCd: number // za jak dlouho smí znovu hledat cestu k cíli
  mode: Mode // jen trebuchet, ostatní jsou pořád 'packed'
  modeCd: number // zbývající sekundy skládání nebo rozkládání
  hurtAt: number // tick posledního zásahu
  hurtBy: number // hráč, který zasáhl naposled, -1 = nikdo, BY_NATURE = příroda
  // --- vzhled ---
  act: Activity
  face: number // směr pohledu 0–7, viz facing()
  // --- budovy ---
  queue: TrainItem[]
  rally: Rally | null
  buildLeft: number // zbývající sekundy stavby jedním vesničanem, 0 = hotovo
  radius: number // půdorys (poloměr v dlaždicích)
  axis: Axis | null
  locked: boolean
  food: number // zbývající jídlo na poli nebo maso zvířete
  seenAt: number // tick, kdy byl cíl naposledy vidět
  chant: number // jak dlouho mnich přetahuje, sekundy
  stun: number // zbývající sekundy ochromení
  trip: number // jak dlouho jde vesničan za prací, sekundy
  ejectAt: number // tick, od kdy smí znovu někoho vyhodit z budovy
  garrison: Entity[] // schovaní uvnitř, v `entities` nejsou
  burnUntil: number // tick, do kdy hoří po zásahu bleskem, 0 = nehoří
  hero: boolean // vytáhl Excalibur, viz legends/sword.ts
  heroName?: string
  tried?: true // o Excalibur už se pokusil; u cizího to klient neví
  heldBy: number | null // chobotnice, která loď drží, viz nature/kraken.ts
  heldUntil: number // tick, kdy ji stáhne pod hladinu, 0 = nikdo ji nedrží
  spoiled: number // kolik HP zatím vzaly události přírody, vlci ne; podle toho majitel pozná škodu od útoku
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
  common?: true // hraje se bez rozdílů mezi národy: celý strom, žádné bonusy
}

/** S čím se obchoduje. */
export const GOODS = ['wood', 'food', 'stone'] as const
export type Goods = (typeof GOODS)[number]

/** Zprávy pro hráče. Text si k nim dá rozhraní. */
export type NewsKind = 'bells' | 'apostles' | 'marble' | 'marbleTaken' | 'bounty' | 'migrants' | 'derby' | 'age' | 'wonder' | 'wonderLost'
  | 'relic' | 'relicLost'
  | 'alarm' | 'calm' // zvon v Town Center
  | 'offer' | 'declined' | 'expired' | 'ally' | 'ending' | 'dissolved' | 'war' | 'out' | 'resigned' | 'gift'
  | 'omen' | 'harmless' | 'prize' | 'lost' // příroda: varování, jen na pohled, odměna, ztráta
  | 'knock' // ťukání z trojského koně

export interface News {
  id: number
  tick: number
  kind: NewsKind
  player: number // koho se týká
  x?: number
  y?: number
  other?: number // druhý z dvojice
  to?: number[] // kdo ji smí vidět, chybí = všichni
  goods?: ResourceKind // co přišlo darem
  amount?: number // u relikvie kolik jich má
  total?: number // a kolik jich v zápase je
  nature?: NatureTopic // která událost, nebo chobotnice
  legend?: SiteKind // které legendární místo
}

/** Vztah dvojice, a < b. Výpověď (`ending`) končí válkou. */
export interface Pact {
  a: number
  b: number
  state: 'war' | 'ending' | 'ally'
  until: number // krok, kdy výpověď skončí, nebo do kdy po začátku války nejde nová dohoda
  broke: number // kdo spojenectví naposled zrušil, -1 = nikdo
}

/** Nabídka spojenectví. Odmítnutá zůstává, dokud nejde nabídnout znovu. */
export interface Offer {
  from: number
  to: number
  until: number
  refused: boolean
}

/** Věc na zemi, kterou sebere první vesničan. */
export interface Item {
  id: number
  kind: 'marble' | 'gold' // kulička z orloje, nebo hromádka zlata
  x: number
  y: number
  gold: number
  until?: number // tick, kdy zmizí, chybí = leží, dokud ji někdo nesebere
}

export interface GameState {
  map: GameMap
  entities: Entity[] // vždy seřazené podle id
  players: Player[]
  shots: Shot[]
  nextId: number
  tick: number
  items: Item[]
  relics: Vec[] // na zemi, uprostřed dlaždic; klient zná jen ty, o kterých hráč ví
  news: News[] // posledních pár sekund
  wonders: boolean // dá se vyhrát divem
  maxPop: number // strop populace, nad který domy nepomůžou
  wonder: { id: number; player: number; until: number } | null // stojící div a tick, kdy vyhraje
  ringing: boolean // zvoní mi zvon; zná jen klient ze snapshotu, viz bell.ts
  prices: Record<Goods, number> // zlato za stovku na tržišti
  rng: number // stav generátoru náhody, viz roll()
  nature: NatureState | null // null = vypnutá i s Legendami; klient ji nezná, viz nature.ts
  seenEvents: SeenEvent[] // běžící události; zná jen klient ze snapshotu
  seenSites: SeenSite[] // legendární místa, o kterých hráč ví; zná jen klient ze snapshotu
  bubbles: Vec[] // místa, o kterých hráč ví, že je hlídá chobotnice; zná jen klient ze snapshotu
  // --- vztahy ---
  teams: (number | null)[] // týmy ze začátku zápasu
  diplomacy: NonNullable<MatchSettings['diplomacy']>
  victory: NonNullable<MatchSettings['victory']>
  pacts: Pact[] // každá dvojice jednou, hledá se přes pactOf
  offers: Offer[]
  fog: Fog | null // null = všichni vidí všechno, viz sight.ts
  // --- skóre ---
  tallies: Tally[]
  scores: Score[] // přepočítává se jednou za sekundu; klient zná jen svoje a spojenců
  timeline: Sample[][] // vzorky po deseti sekundách, podle hráčů
  marks: Mark[]
  // --- konec ---
  over: boolean
  winners: number[] // prázdné = remíza nebo smír
  truce: boolean
  summary: Summary | null // čísla všech hráčů, až po konci
}

export function createState(map: GameMap, seed = 1): GameState {
  const prices = { wood: 100, food: 100, stone: 130 }
  return {
    map, entities: [], players: [], shots: [], items: [], relics: [], news: [], wonders: false, maxPop: 200, wonder: null, ringing: false, nextId: 1, tick: 0, prices, rng: seed, nature: null, seenEvents: [], seenSites: [], bubbles: [],
    teams: [], diplomacy: 'locked', victory: 'shared', pacts: [], offers: [], fog: null,
    tallies: [], scores: [], timeline: [], marks: [],
    over: false, winners: [], truce: false, summary: null,
  }
}

/** `common` = hraje se bez rozdílů mezi národy. */
export function addPlayer(state: GameState, civ: CivId = '', stock: Record<ResourceKind, number> = STOCKS.standard.goods, common = false): Player {
  const p: Player = { id: state.players.length, ...stock, out: false, civ, age: 'dark', techs: [], ...(common && { common: true as const }) }
  p.food += economyOf(p).food
  for (let a = 0; a < p.id; a++) state.pacts.push({ a, b: p.id, state: 'war', until: 0, broke: -1 })
  state.players.push(p)
  state.tallies.push(freshTally())
  state.scores.push(noScore())
  state.timeline.push([])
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
  return Math.min(cap, state.maxPop)
}

/** Hotová část stavby 0–1. */
export function buildProgress(e: Entity): number {
  return e.buildLeft > 0 ? 1 - e.buildLeft / defOf(e.kind).time : 1
}

/** Vzdálenost bodu od nejbližší dlaždice půdorysu (u jednotky od jejího středu). */
export function footprintDist(e: Footprint, x: number, y: number): number {
  const dx = Math.max(0, Math.abs(x - e.x) - (e.axis === 'y' ? 0 : e.radius))
  const dy = Math.max(0, Math.abs(y - e.y) - (e.axis === 'x' ? 0 : e.radius))
  return Math.sqrt(dx * dx + dy * dy)
}

export const reachOf = (e: Omit<Footprint, 'x' | 'y'>): [number, number] => [e.axis === 'y' ? 0 : e.radius, e.axis === 'x' ? 0 : e.radius]

export function footprintTiles(e: Footprint): Vec[] {
  const [rx, ry] = reachOf(e)
  const out: Vec[] = []
  for (let y = e.y - ry; y <= e.y + ry; y++) for (let x = e.x - rx; x <= e.x + rx; x++) out.push({ x, y })
  return out
}

/** Obsadí nebo uvolní půdorys budovy. Pole zůstane průchozí, odemčená brána pro majitele a spojence, voda je pro pěší zavřená dál. */
export function setBuildingBlocked({ map }: GameState, e: Entity, blocked: boolean): void {
  const { farm, gate } = BUILDINGS[e.kind as BuildingKind]
  for (const { x, y } of footprintTiles(e)) {
    const t = tileAt(map, x, y)
    if (!t) continue
    if (farm) t.farm = blocked
    else {
      t.blocked = blocked || t.terrain === 'water'
      t.built = blocked
    }
    if (gate) Object.assign(t, { gate: blocked ? e.owner : undefined, locked: blocked && e.locked })
  }
}

/** Nová entita v klidu, zatím nikam nezařazená. Skládá ji i klient ze snapshotu. */
export function createEntity(id: number, owner: number, kind: EntityKind, x: number, y: number): Entity {
  const { hp } = defOf(kind)
  return {
    id,
    owner,
    neutral: false,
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
    relics: 0,
    dest: null,
    post: null,
    plan: [],
    duty: null,
    goal: null,
    formation: 'none',
    spot: null,
    regroup: false,
    loose: false,
    front: null,
    stance: 'aggressive',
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
    axis: !isUnit(kind) && BUILDINGS[kind].gate ? 'x' : null,
    locked: false,
    food: 0,
    seenAt: 0,
    chant: 0,
    pace: 0,
    stun: 0,
    trip: 0,
    ejectAt: 0,
    garrison: [],
    burnUntil: 0,
    heldBy: null,
    heldUntil: 0,
    spoiled: 0,
    hero: false,
  }
}

const SITE_HP = 0.1 // zdraví staveniště bez práce

export function spawn(state: GameState, owner: number, kind: EntityKind, x: number, y: number, buildLeft = 0, axis?: Axis): Entity {
  const e = createEntity(state.nextId++, owner, kind, x, y)
  if (axis) e.axis = axis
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

/** Zruší, co jednotka dělá. Náklad v ruce a další rozkazy ve frontě zůstanou. */
export function clearOrders(e: Entity): void {
  if (e.led) delete e.led
  Object.assign(e, { task: 'idle', gather: null, site: null, dest: null, post: null, target: null, home: null, aim: null, path: [], pathCd: 0, pace: 0, front: null, spot: null, regroup: false })
}
