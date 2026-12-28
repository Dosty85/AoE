import { BUILDING_KINDS } from './data/buildings'
import { ANIMAL_KINDS } from './data/animals'
import { ShotKind } from './data/defs'
import { AGES } from './data/ages'
import { TechId } from './data/techs'
import { UNIT_KINDS } from './data/units'
import { CivId } from './match'
import { allied, openGates } from './sim/diplomacy'
import { NEWS_KEPT } from './sim/customs'
import { Summary, noScore } from './sim/score'
import { Entity, EntityKind, GOODS, GameState, Item, MODES, News, Offer, Pact, Player, Rally, Shot, TrainItem, UnitTask, buildProgress, createEntity, defOf, isAnimal, setBuildingBlocked } from './sim/state'

// Server drží pro každého klienta, co mu naposledy poslal, a posílá jen rozdíly. Spojení zachovává pořadí,
// takže potvrzování není potřeba.

const KINDS: readonly EntityKind[] = [...UNIT_KINDS, ...BUILDING_KINDS, ...ANIMAL_KINDS]

type Value = number | string | null | readonly (number | string | null)[]

/** Jedno posílané pole entity. Pořadí v FIELDS je zároveň číslo bitu v masce. */
interface Field {
  get(e: Entity, mine: boolean): Value
  set(e: Entity, v: never): void
}

const round = (v: number, k: number): number => Math.round(v * k) / k

const field = <V extends Value>(get: (e: Entity, mine: boolean) => V, set: (e: Entity, v: V) => void): Field => ({ get, set })

const FIELDS: readonly Field[] = [
  // poloha v setinách dlaždice, ať je v textu krátká
  field<number>((e) => Math.round(e.x * 100), (e, v) => (e.x = v / 100)),
  field<number>((e) => Math.round(e.y * 100), (e, v) => (e.y = v / 100)),
  field<number>((e) => e.face, (e, v) => (e.face = v)),
  field<Entity['act']>((e) => e.act, (e, v) => (e.act = v)),
  field<number>((e) => Math.ceil(e.hp), (e, v) => (e.hp = v)),
  field<number>((e) => e.maxHp, (e, v) => (e.maxHp = v)),
  // hotová část stavby
  field<number>((e) => Math.floor(buildProgress(e) * 100) / 100, (e, v) => (e.buildLeft = (1 - v) * defOf(e.kind).time)),
  field<Entity['carryKind']>((e) => (e.carry >= 1 ? e.carryKind : null), (e, v) => (e.carryKind = v)),
  field<number>((e) => Math.floor(e.carry), (e, v) => (e.carry = v)),
  // mění se jen vylepšením a přetažením, jinak platí hodnoty z `add`
  field<number>((e) => KINDS.indexOf(e.kind), (e, v) => (e.kind = KINDS[v])),
  field<number>((e) => e.owner, (e, v) => (e.owner = v)),
  field<number>((e) => MODES.indexOf(e.mode), (e, v) => (e.mode = MODES[v])),
  field<number>((e) => Math.ceil(e.stun), (e, v) => (e.stun = v)),
  // jen pro majitele
  field<UnitTask>((e, mine) => (mine ? e.task : 'idle'), (e, v) => (e.task = v)),
  field<(string | number)[]>(
    (e, mine) => (mine ? e.queue.flatMap((q) => [q.kind, round(q.left, 10), q.total]) : []),
    (e, v) => (e.queue = unpackQueue(v)),
  ),
  field<number>((e, mine) => (mine || isAnimal(e.kind) ? Math.ceil(e.food / 10) * 10 : 0), (e, v) => (e.food = v)), // po desítkách, ať se neposílá pořád
  field<number[]>(
    (e, mine) => (mine ? e.garrison.flatMap((g) => [g.id, KINDS.indexOf(g.kind)]) : []),
    (e, v) => (e.garrison = v.flatMap((id, i) => (i % 2 ? [] : [createEntity(id, e.owner, KINDS[v[i + 1]], e.x, e.y)]))),
  ),
  field<(string | number | null)[] | null>(
    (e, mine) => (mine && e.rally ? [e.rally.x, e.rally.y, e.rally.resource] : null),
    (e, v) => (e.rally = v && { x: v[0] as number, y: v[1] as number, resource: v[2] as Rally['resource'] }),
  ),
  field<number>((e) => (e.chant > 0 ? 1 : 0), (e, v) => (e.chant = v)), // jen jestli mnich zpívá, kvůli zvuku
]

function unpackQueue(v: readonly (string | number)[]): TrainItem[] {
  const out: TrainItem[] = []
  for (let i = 0; i < v.length; i += 3) out.push({ kind: v[i] as TrainItem['kind'], left: v[i + 1] as number, total: v[i + 2] as number })
  return out
}

const same = (a: Value, b: Value): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

/** Hráč v pořadí: dřevo, jídlo, zlato, kámen, prohrál, věk. Zásoby soupeřů se neposílají. */
type PlayerRow = [number, number, number, number, 0 | 1, number]

const RELATIONS: readonly Pact['state'][] = ['war', 'ending', 'ally']
/** Vztah dvojice v pořadí `pacts`: stav a krok, do kdy platí. Vztahy jsou veřejné. */
type PactRow = [number, number]
/** Nabídka: od koho, komu, do kdy, odmítnutá. Vidí ji jen ti dva. */
type OfferRow = [number, number, number, 0 | 1]
/** Skóre moje a spojenců: kdo, boj, ekonomika, aktivita, celkem. O soupeřích server do konce mlčí. */
type ScoreRow = [number, number, number, number, number]

/** Střela: id, druh, odkud x a y, kam x a y, cíl, výstřel, dopad, poškození, kdo, majitel, druh střelce. */
type ShotRow = [number, ShotKind, number, number, number, number, number, number, number, number, number, number, number]

const packShot = (s: Shot): ShotRow => [
  s.id,
  s.kind,
  ...([s.from.x, s.from.y, s.to.x, s.to.y].map((v) => round(v, 100)) as [number, number, number, number]),
  s.target,
  s.start,
  s.land,
  round(s.damage, 10),
  s.by,
  s.owner,
  KINDS.indexOf(s.unit),
]

const unpackShot = ([id, kind, fx, fy, tx, ty, target, start, land, damage, by, owner, unit]: ShotRow): Shot => ({
  id,
  kind,
  from: { x: fx, y: fy },
  to: { x: tx, y: ty },
  target,
  start,
  land,
  damage,
  by,
  owner,
  unit: KINDS[unit],
})

export interface SnapMsg {
  t: 'snap'
  tick: number
  full?: true // zahoď všechno staré
  players?: PlayerRow[]
  civs?: CivId[] // jen v první zprávě
  wonders?: true // hraje se i na div, jen v první zprávě
  rules?: Pick<GameState, 'teams' | 'diplomacy' | 'victory'> // jen v první zprávě
  pacts?: PactRow[]
  offers?: OfferRow[]
  scores?: ScoreRow[]
  techs?: TechId[] // moje technologie, všechny
  prices?: number[] // tržiště: dřevo, jídlo, kámen
  add?: [number, number, number][] // nové entity: id, majitel, druh
  set?: Value[][] // změny: id, maska polí, hodnoty podle pořadí v masce
  del?: number[]
  shots?: ShotRow[] // nově vystřelené
  wonder?: GameState['wonder'] // odpočet divu, když se změní
  items?: Item[] // všechny věci na zemi, když se něco změní
  news?: News[] // nové zprávy
  depleted?: number[] // nově vytěžené dlaždice
  over?: { winners: number[]; truce: boolean; summary: Summary }
}

/** Jeden na klienta. První zpráva nese všechno, další jen změny. */
export class SnapshotEncoder {
  private sent = new Map<number, Value[]>()
  private players = ''
  private techs = 0
  private prices = ''
  private lastShot = 0
  private lastNews = 0
  private items = ''
  private wonder: GameState['wonder'] = null
  private seen: Partial<Record<'pacts' | 'offers' | 'scores', string>> = {}
  private started = false

  constructor(private readonly me: number) {}

  encode(state: GameState, depleted: number[] = []): SnapMsg {
    const msg: SnapMsg = { t: 'snap', tick: state.tick }
    if (!this.started) {
      msg.full = true
      if (state.wonders) msg.wonders = true
      msg.civs = state.players.map((p) => p.civ)
      msg.rules = { teams: state.teams, diplomacy: state.diplomacy, victory: state.victory }
    }
    this.started = true

    const players = state.players.map((p) => this.row(p))
    const text = JSON.stringify(players)
    if (text !== this.players) msg.players = players
    this.players = text
    this.changed(msg, 'pacts', state.pacts.map((p): PactRow => [RELATIONS.indexOf(p.state), p.until]))
    this.changed(msg, 'offers', state.offers.filter((o) => this.concerns(o)).map((o): OfferRow => [o.from, o.to, o.until, o.refused ? 1 : 0]))
    this.changed(msg, 'scores', state.scores.flatMap((s, id): ScoreRow[] => (allied(state, this.me, id) ? [[id, s.combat, s.economy, s.activity, s.total]] : [])))
    const techs = state.players[this.me]?.techs ?? []
    if (techs.length !== this.techs) msg.techs = [...techs]
    this.techs = techs.length

    const prices = GOODS.map((g) => state.prices[g])
    if (prices.join() !== this.prices) msg.prices = prices
    this.prices = prices.join()

    const add: SnapMsg['add'] = []
    const set: Value[][] = []
    const alive = new Set<number>()
    for (const e of state.entities) {
      alive.add(e.id)
      let old = this.sent.get(e.id)
      if (!old) {
        add.push([e.id, e.owner, KINDS.indexOf(e.kind)])
        // příjemce začíná ze stejné prázdné entity, stačí poslat, v čem se liší
        const blank = createEntity(e.id, e.owner, e.kind, 0, 0)
        old = FIELDS.map((f) => f.get(blank, true))
        this.sent.set(e.id, old)
      }
      let mask = 0
      const values: Value[] = []
      for (let i = 0; i < FIELDS.length; i++) {
        const v = FIELDS[i].get(e, e.owner === this.me)
        if (same(v, old[i])) continue
        old[i] = v
        mask |= 1 << i
        values.push(v)
      }
      if (mask) set.push([e.id, mask, ...values])
    }
    const del = [...this.sent.keys()].filter((id) => !alive.has(id))
    for (const id of del) this.sent.delete(id)
    const shots = state.shots.filter((s) => s.id > this.lastShot)
    if (shots.length) this.lastShot = shots[shots.length - 1].id

    if (state.wonder !== this.wonder) msg.wonder = this.wonder = state.wonder
    const items = JSON.stringify(state.items)
    if (items !== (this.items || '[]')) msg.items = state.items
    this.items = items
    const news = state.news.filter((n) => n.id > this.lastNews && (!n.to || n.to.includes(this.me)))
    if (news.length) this.lastNews = news[news.length - 1].id

    if (news.length) msg.news = news
    if (add.length) msg.add = add
    if (set.length) msg.set = set
    if (del.length) msg.del = del
    if (shots.length) msg.shots = shots.map(packShot)
    if (depleted.length) msg.depleted = depleted
    if (state.over && state.summary) msg.over = { winners: state.winners, truce: state.truce, summary: state.summary }
    return msg
  }

  /** Přidá do zprávy pole, jen když je jiné než minule. */
  private changed<K extends 'pacts' | 'offers' | 'scores'>(msg: SnapMsg, key: K, rows: NonNullable<SnapMsg[K]>): void {
    const text = JSON.stringify(rows)
    if (text !== (this.seen[key] ?? '[]')) msg[key] = rows as SnapMsg[K]
    this.seen[key] = text
  }

  /** Nabídka mně, nebo ode mě. Odmítnutou zná jen ten, kdo ji poslal. */
  private concerns(o: Offer): boolean {
    return o.from === this.me || (o.to === this.me && !o.refused)
  }

  private row(p: Player): PlayerRow {
    const out = p.out ? 1 : 0
    const age = AGES.indexOf(p.age)
    if (p.id !== this.me) return [0, 0, 0, 0, out, age]
    return [Math.floor(p.wood), Math.floor(p.food), Math.floor(p.gold), Math.floor(p.stone), out, age]
  }
}

/** Skládá stav klienta ze zpráv. Entity zůstávají stejnými objekty, jen se mění. */
export class SnapshotDecoder {
  private byId = new Map<number, Entity>()

  constructor(private readonly me: number) {}

  apply(state: GameState, msg: SnapMsg): void {
    // napřed vytěžené dlaždice, na uvolněném místě už může stát nová budova
    for (const i of msg.depleted ?? []) {
      const t = state.map.tiles[i]
      if (t) Object.assign(t, { resource: null, amount: 0, blocked: t.terrain === 'water' })
    }
    if (msg.full) {
      state.wonders = !!msg.wonders
      for (const id of this.byId.keys()) this.block(state, id, false)
      this.byId.clear()
      state.entities = []
      state.shots = []
      state.news = []
      state.offers = []
      Object.assign(state, msg.rules)
    }
    state.tick = msg.tick
    state.over = !!msg.over
    state.winners = msg.over?.winners ?? []
    state.truce = !!msg.over?.truce
    state.summary = msg.over?.summary ?? null
    if (msg.civs) {
      state.players = msg.civs.map((civ, id) => ({ id, wood: 0, food: 0, gold: 0, stone: 0, out: false, civ, age: 'dark', techs: [] }))
      state.pacts = msg.civs.flatMap((_, b) => Array.from({ length: b }, (_, a): Pact => ({ a, b, state: 'war', until: 0, broke: -1 })))
    }
    msg.players?.forEach(([wood, food, gold, stone, out, age], id) => {
      Object.assign(state.players[id], { wood, food, gold, stone, out: out === 1, age: AGES[age] })
    })
    msg.pacts?.forEach(([rel, until], i) => Object.assign(state.pacts[i], { state: RELATIONS[rel], until }))
    if (msg.pacts) openGates(state)
    if (msg.offers) state.offers = msg.offers.map(([from, to, until, refused]) => ({ from, to, until, refused: refused === 1 }))
    if (msg.scores) {
      state.scores = state.players.map(noScore)
      for (const [id, combat, economy, activity, total] of msg.scores) state.scores[id] = { combat, economy, activity, total }
    }
    if (msg.techs) state.players[this.me].techs = msg.techs
    if (msg.wonder !== undefined) state.wonder = msg.wonder
    if (msg.items) state.items = msg.items
    // rozhraní čte zprávy, až když kreslí, mezitím jich mohlo přijít víc
    if (msg.news) state.news = [...state.news, ...msg.news].filter((n) => state.tick - n.tick < NEWS_KEPT)
    msg.prices?.forEach((v, i) => (state.prices[GOODS[i]] = v))

    // napřed zbořené, na jejich místě už může něco stát
    if (msg.del) {
      for (const id of msg.del) {
        this.block(state, id, false)
        this.byId.delete(id)
      }
      state.entities = state.entities.filter((e) => this.byId.has(e.id))
    }
    for (const [id, owner, kind] of msg.add ?? []) {
      const e = createEntity(id, owner, KINDS[kind], 0, 0)
      this.byId.set(id, e)
      state.entities.push(e)
    }
    // kdo vyšel z úkrytu, má staré id
    if (msg.add) state.entities.sort((a, b) => a.id - b.id)
    for (const [id, mask, ...values] of msg.set ?? []) {
      const e = this.byId.get(id as number)!
      let k = 0
      FIELDS.forEach((f, i) => {
        if ((mask as number) & (1 << i)) f.set(e, values[k++] as never)
      })
    }
    for (const [id] of msg.add ?? []) this.block(state, id, true)
    if (msg.shots) state.shots.push(...msg.shots.map(unpackShot))
    if (state.shots.length) state.shots = state.shots.filter((s) => s.land > state.tick)
  }

  private block(state: GameState, id: number, on: boolean): void {
    const e = this.byId.get(id)
    if (e && defOf(e.kind).classes.includes('building')) setBuildingBlocked(state, e, on)
  }
}
