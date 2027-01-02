import { AmountsEncoder, applyAmounts } from './amounts'
import { BUILDING_KINDS } from './data/buildings'
import { ANIMAL_KINDS } from './data/animals'
import { OFFERINGS } from './data/nature'
import { ShotKind } from './data/defs'
import { AGES } from './data/ages'
import { TechId } from './data/techs'
import { UNIT_KINDS } from './data/units'
import { WILD_KINDS } from './data/wild'
import { CivId, FogMode } from './match'
import { shotFor } from './shotView'
import { allied, openGates } from './sim/diplomacy'
import { bellRings } from './sim/bell'
import { NEWS_KEPT } from './sim/customs'
import { SeenSite, sitesFor } from './sim/legends/sites'
import { SeenEvent, eventsFor } from './sim/nature'
import { unspoiled } from './sim/nature/harm'
import { bubblesFor } from './sim/nature/kraken'
import { knownRelics } from './sim/relics'
import { PlanStep, goalOf } from './sim/plan'
import { Summary, noScore } from './sim/score'
import { FORMATIONS, isLoose } from './sim/formation'
import { STANCES } from './sim/stance'
import { blankFog, canSee, knownCleared, knownGrown, knownTo, seesTile } from './sim/sight'
import { Entity, EntityKind, GOODS, GameState, Item, MODES, News, Offer, Pact, Player, Shot, TrainItem, UnitTask, Vec, buildProgress, createEntity, defOf, entityById, isAnimal, isUnit, setBuildingBlocked } from './sim/state'
import type { ResourceKind } from './types'

// Server drží pro každého klienta, co mu naposledy poslal, a posílá jen rozdíly. Spojení zachovává pořadí,
// takže potvrzování není potřeba.

const KINDS: readonly EntityKind[] = [...UNIT_KINDS, ...BUILDING_KINDS, ...ANIMAL_KINDS, ...WILD_KINDS]

type Value = number | string | null | readonly (number | string | null)[]

/** Jedno posílané pole entity. Pořadí v FIELDS je zároveň číslo bitu v masce. */
interface Field {
  get(e: Entity, mine: boolean, ally: boolean): Value
  set(e: Entity, v: never): void
}

const round = (v: number, k: number): number => Math.round(v * k) / k

const field = <V extends Value>(get: (e: Entity, mine: boolean, ally: boolean) => V, set: (e: Entity, v: V) => void): Field => ({ get, set })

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
  // na jaké surovině praporek stojí, klient nepotřebuje, a mohlo by to prozradit, co je v mlze
  field<number[] | null>(
    (e, mine) => (mine && e.rally ? [e.rally.x, e.rally.y] : null),
    (e, v) => (e.rally = v && { x: v[0] as number, y: v[1] as number, resource: null }),
  ),
  field<number>((e) => (e.chant > 0 ? 1 : 0), (e, v) => (e.chant = v)), // jen jestli mnich zpívá, kvůli zvuku
  // rozkazy ve frontě a ten, který se právě plní, opět jen pro majitele
  field<number[]>((e, mine) => (mine ? e.plan.flatMap(packStep) : []), (e, v) => (e.plan = unpackSteps(v))),
  field<number>((e, mine) => (mine || isUnit(e.kind) ? e.relics : 0), (e, v) => (e.relics = v)), // u mnicha je vidět, v cizím klášteře ne
  field<number[]>((e, mine) => packGoal(mine ? goalOf(e) : null), (e, v) => (e.goal = unpackSteps(v)[0] ?? null)),
  field<number>((e, mine) => (mine ? STANCES.indexOf(e.stance) : 0), (e, v) => (e.stance = STANCES[v])),
  field<number>((e, mine) => (mine ? FORMATIONS.indexOf(e.formation) : 0), (e, v) => (e.formation = FORMATIONS[v])),
  field<number>((e, mine) => (mine && isLoose(e) ? 1 : 0), (e, v) => (e.loose = v === 1)),
  // bez majitele: pocestný, nebo nájezdník
  field<number>(
    (e) => (e.neutral ? 1 : e.raider ? 2 : 0),
    (e, v) => {
      e.neutral = v === 1
      if (v === 2) e.raider = true
      else delete e.raider
    },
  ),
  // co mu vzala příroda, jen pro majitele, a do kdy hoří, to je vidět; bez přírody se neposílá
  field<number[] | null>(
    (e, mine) => ((mine && e.spoiled) || e.burnUntil ? [mine ? unspoiled(e) - Math.ceil(e.hp) : 0, e.burnUntil] : null),
    (e, v) => ([e.spoiled, e.burnUntil] = v ?? [0, 0]),
  ),
  // hrdinu s Excaliburem pozná každý podle jména, kdo už to zkusil, ví jen jeho hráč; bez legend se neposílá
  field<string | number>(
    (e, mine) => (e.hero ? e.heroName! : mine && e.tried ? 1 : 0),
    (e, v) => Object.assign(e, { hero: typeof v === 'string', heroName: typeof v === 'string' ? v : undefined, tried: v ? true : undefined }),
  ),
  field<Entity['axis']>((e) => e.axis, (e, v) => (e.axis = v)),
  field<number>((e, _, ally) => (ally && e.locked ? 1 : 0), (e, v) => (e.locked = v === 1)),
  // loď v chapadlech: čí jsou a kdy ji stáhnou
  field<[number, number] | null>((e) => (e.heldBy === null ? null : [e.heldBy, e.heldUntil]), (e, v) => ([e.heldBy, e.heldUntil] = v ?? [null, 0])),
]

const STEPS: readonly PlanStep['type'][] = ['move', 'attackMove', 'patrol', 'unload', 'gather', 'attack', 'garrison', 'assist', 'guard', 'relic', 'attackGround', 'visit']

/** Rozkaz jako trojice: druh a dlaždice, nebo druh, id cíle a nula, u návštěvy pořadí daru od jedničky. */
function packStep(s: PlanStep): number[] {
  if (s.type === 'visit') return [STEPS.indexOf(s.type), s.targetId, s.gift ? OFFERINGS.indexOf(s.gift) + 1 : 0]
  const [a, b] = 'tx' in s ? [s.tx, s.ty] : 'gx' in s ? [s.gx, s.gy] : ['targetId' in s ? s.targetId : s.buildingId, 0]
  return [STEPS.indexOf(s.type), round(a, 10), round(b, 10)]
}

function packGoal(goal: PlanStep | null): number[] {
  return goal ? packStep(goal) : []
}

function unpackSteps(v: readonly number[]): PlanStep[] {
  const out: PlanStep[] = []
  for (let i = 0; i < v.length; i += 3) {
    const [type, a, b] = [STEPS[v[i]], v[i + 1], v[i + 2]]
    if (type === 'gather' || type === 'relic') out.push({ type, gx: a, gy: b })
    else if (type === 'assist') out.push({ type, buildingId: a })
    else if (type === 'visit') out.push({ type, targetId: a, ...(b && { gift: OFFERINGS[b - 1] }) })
    else if (type === 'attack' || type === 'garrison' || type === 'guard') out.push({ type, targetId: a })
    else out.push({ type, tx: a, ty: b })
  }
  return out
}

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
  rules?: Pick<GameState, 'teams' | 'diplomacy' | 'victory' | 'maxPop'> // jen v první zprávě
  common?: true // hraje se bez rozdílů mezi národy, jen v první zprávě
  pacts?: PactRow[]
  offers?: OfferRow[]
  scores?: ScoreRow[]
  techs?: TechId[] // moje technologie, všechny
  prices?: number[] // tržiště: dřevo, jídlo, kámen
  add?: [number, number, number][] // nové entity: id, majitel, druh
  set?: Value[][] // změny: id, maska polí, hodnoty podle pořadí v masce
  del?: number[] // kdo padl
  hid?: number[] // kdo jen zmizel: odešel do mlhy, schoval se, nebo byla vzpomínka na budovu stará
  fog?: Exclude<FogMode, 'revealed'> // jen v první zprávě, chybí = bez mlhy
  explored?: number[] // prozkoumané dlaždice, jen v první zprávě, viz flips()
  sight?: number[] // dlaždice, u kterých se změnilo, jestli na ně vidím
  shots?: ShotRow[] // nově vystřelené
  wonder?: GameState['wonder'] // odpočet divu, když se změní
  bell?: boolean // můj zvon začal nebo přestal zvonit
  relics?: number[] // relikvie na zemi, o kterých vím, dvojice x a y, všechny, když se něco změní
  items?: Item[] // všechny věci na zemi, když se něco změní
  news?: News[] // nové zprávy
  events?: SeenEvent[] // běžící události přírody, všechny, když se něco změní
  sites?: SeenSite[] // legendární místa, o kterých vím, všechna, když se něco změní
  bubbles?: number[] // místa s chobotnicí, o kterých vím, dvojice x a y, všechna, když se něco změní
  grown?: [number, ResourceKind, number][] // nová ložiska, o kterých vím: dlaždice, druh a kolik jsem v ní viděl
  depleted?: number[] // nově vytěžené dlaždice
  amounts?: number[] // kolik zbývá na viditelných dlaždicích, dvojice dlaždice a množství, viz amounts.ts
  over?: { winners: number[]; truce: boolean; summary: Summary }
}

/** Dvojice x a y zpátky na místa. */
const pairs = (v: readonly number[]): Vec[] => v.flatMap((x, i) => (i % 2 ? [] : [{ x, y: v[i + 1] }]))

/** Čím se dvě mapy liší: střídavě kolik dlaždic přeskočit a kolik převrátit. */
function flips(old: Uint8Array, now: Uint8Array): number[] {
  const out: number[] = []
  let from = 0
  for (let i = 0; i < now.length; i++) {
    if (now[i] === old[i]) continue
    out.push(i - from)
    from = i
    while (i < now.length && now[i] !== old[i]) i++
    out.push(i - from)
    from = i
  }
  return out
}

function flip(map: Uint8Array, bit: number, runs: readonly number[]): void {
  let i = 0
  runs.forEach((n, k) => {
    if (k % 2) for (let j = i; j < i + n; j++) map[j] ^= bit
    i += n
  })
}

/**
 * Jeden na klienta. První zpráva nese všechno, další jen změny. Posílá jen to, o čem hráč ví (sim/sight.ts),
 * takže co je v mlze, k němu vůbec nedorazí.
 */
export class SnapshotEncoder {
  private sent = new Map<number, { e: Entity; values: Value[] }>()
  private cleared = new Set<number>()
  private grown = new Set<number>()
  private sight = new Uint8Array()
  private rev = -1
  private players = ''
  private techs = 0
  private prices = ''
  private lastShot = 0
  private lastNews = 0
  private items = ''
  private relics = ''
  private events = '[]'
  private sites = '[]'
  private bubbles = ''
  private wonder: GameState['wonder'] = null
  private bell = false
  private seen: Partial<Record<'pacts' | 'offers' | 'scores', string>> = {}
  private started = false

  private stock: AmountsEncoder

  /** `amounts` = co hráč viděl v ložiskách, než vypadl. */
  constructor(private readonly me: number, amounts?: Map<number, number>) {
    this.stock = new AmountsEncoder(me, amounts)
  }

  get amounts(): Map<number, number> {
    return this.stock.seen
  }

  encode(state: GameState): SnapMsg {
    const msg: SnapMsg = { t: 'snap', tick: state.tick }
    if (!this.started) {
      msg.full = true
      if (state.wonders) msg.wonders = true
      msg.civs = state.players.map((p) => p.civ)
      msg.rules = { teams: state.teams, diplomacy: state.diplomacy, victory: state.victory, maxPop: state.maxPop }
      if (state.players.some((p) => p.common)) msg.common = true
      this.startFog(state, msg)
    }
    this.started = true
    this.encodeSight(state, msg)

    const players = state.players.map((p) => this.row(p))
    const text = JSON.stringify(players)
    if (text !== this.players) msg.players = players
    this.players = text
    this.changed(msg, 'pacts', state.pacts.map((p): PactRow => [RELATIONS.indexOf(p.state), p.until]))
    this.changed(msg, 'offers', state.offers.filter((o) => this.concerns(o)).map((o): OfferRow => [o.from, o.to, o.until, o.refused ? 1 : 0]))
    this.changed(msg, 'scores', state.scores.map((s, id): ScoreRow => (allied(state, this.me, id) ? [id, s.combat, s.economy, s.activity, s.total] : [id, 0, 0, 0, s.total])))
    const techs = state.players[this.me]?.techs ?? []
    if (techs.length !== this.techs) msg.techs = [...techs]
    this.techs = techs.length

    const prices = GOODS.map((g) => state.prices[g])
    if (prices.join() !== this.prices) msg.prices = prices
    this.prices = prices.join()

    const add: SnapMsg['add'] = []
    const set: Value[][] = []
    const alive = new Set<number>()
    for (const e of knownTo(state, this.me)) {
      alive.add(e.id)
      const known = this.sent.get(e.id)
      if (known) known.e = e
      let old = known?.values
      if (!old) {
        add.push([e.id, e.owner, KINDS.indexOf(e.kind)])
        // příjemce začíná ze stejné prázdné entity, stačí poslat, v čem se liší
        const blank = createEntity(e.id, e.owner, e.kind, 0, 0)
        old = FIELDS.map((f) => f.get(blank, true, true))
        this.sent.set(e.id, { e, values: old })
      }
      let mask = 0
      const values: Value[] = []
      for (let i = 0; i < FIELDS.length; i++) {
        const v = FIELDS[i].get(e, e.owner === this.me, allied(state, this.me, e.owner))
        if (same(v, old[i])) continue
        old[i] = v
        mask |= 1 << i
        values.push(v)
      }
      if (mask) set.push([e.id, mask, ...values])
    }
    const del: number[] = []
    const hid: number[] = []
    for (const [id, { e }] of this.sent) {
      if (alive.has(id)) continue
      // nulové zdraví má i zabité zvíře, které dál leží v mlze
      const fell = e.hp <= 0 && !entityById(state, id) && canSee(state, this.me, e)
      ;(fell ? del : hid).push(id)
      this.sent.delete(id)
    }
    const shots = state.shots.filter((s) => s.id > this.lastShot)
    if (shots.length) this.lastShot = shots[shots.length - 1].id
    const flying = shots.flatMap((s) => shotFor(state, this.me, s) ?? [])

    if (state.wonder !== this.wonder) msg.wonder = state.wonder && { ...state.wonder, id: alive.has(state.wonder.id) ? state.wonder.id : 0 }
    this.wonder = state.wonder
    const bell = bellRings(state, this.me)
    if (bell !== this.bell) msg.bell = bell
    this.bell = bell
    const onSight = state.items.filter((i) => seesTile(state, this.me, Math.round(i.x), Math.round(i.y)))
    const items = JSON.stringify(onSight)
    if (items !== (this.items || '[]')) msg.items = onSight
    this.items = items
    const relics = knownRelics(state, this.me).flatMap((r) => [r.x, r.y])
    if (relics.join() !== this.relics) msg.relics = relics
    this.relics = relics.join()
    const events = eventsFor(state, this.me)
    const running = JSON.stringify(events)
    if (running !== this.events) msg.events = events
    this.events = running
    const sites = sitesFor(state, this.me)
    const places = JSON.stringify(sites)
    if (places !== this.sites) msg.sites = sites
    this.sites = places
    const bubbles = bubblesFor(state, this.me).flatMap((b) => [b.x, b.y])
    if (bubbles.join() !== this.bubbles) msg.bubbles = bubbles
    this.bubbles = bubbles.join()
    const news = state.news.filter((n) => n.id > this.lastNews && (!n.to || n.to.includes(this.me))).map((n) => this.place(state, n))
    if (news.length) this.lastNews = news[news.length - 1].id
    const grown = knownGrown(state, this.me).filter((g) => !this.grown.has(g.tile))
    for (const g of grown) this.grown.add(g.tile)
    const depleted = knownCleared(state, this.me).filter((i) => !this.cleared.has(i))
    for (const i of depleted) this.cleared.add(i)

    if (news.length) msg.news = news
    if (add.length) msg.add = add
    if (set.length) msg.set = set
    if (del.length) msg.del = del
    if (hid.length) msg.hid = hid
    if (flying.length) msg.shots = flying.map(packShot)
    if (grown.length) msg.grown = grown.map((g) => [g.tile, g.kind, this.stock.watch(g.tile, g.kind)])
    if (depleted.length) msg.depleted = depleted
    const amounts = this.stock.encode(state)
    if (amounts) msg.amounts = amounts
    if (state.over && state.summary) msg.over = { winners: state.winners, truce: state.truce, summary: state.summary }
    return msg
  }

  private startFog({ fog, map: { size } }: GameState, msg: SnapMsg): void {
    if (!fog || fog.mode === 'revealed') return
    this.sight = new Uint8Array(size * size)
    msg.fog = fog.mode
    msg.explored = flips(this.sight, fog.explored.map((bits) => (bits >> this.me) & 1))
  }

  private encodeSight(state: GameState, msg: SnapMsg): void {
    const { fog, map } = state
    if (!fog || !this.sight.length || fog.rev === this.rev) return
    this.rev = fog.rev
    const now = this.sight.map((_, i) => (seesTile(state, this.me, i % map.size, Math.floor(i / map.size)) ? 1 : 0))
    const runs = flips(this.sight, now)
    if (runs.length) msg.sight = runs
    this.sight = now
  }

  /** Zpráva o tom, co se stalo v mlze, je bez místa. U přírody o místě rozhodla už simulace. */
  private place(state: GameState, n: News): News {
    // seznam příjemců by prozradil, na koho událost míří nebo kdo stojí u trojského koně
    if (n.nature || n.legend) {
      const { to: _to, ...open } = n
      n = open
    }
    if (n.kind === 'omen' || n.kind === 'harmless') return n
    if (n.x === undefined || n.y === undefined || seesTile(state, this.me, Math.round(n.x), Math.round(n.y))) return n
    const { x: _x, y: _y, ...rest } = n
    return rest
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
    // napřed nová ložiska, mohlo se z nich mezitím všechno vytěžit
    for (const [i, resource, amount] of msg.grown ?? []) {
      Object.assign(state.map.tiles[i], { resource, amount, blocked: true })
      state.map.grown = [...new Set([...(state.map.grown ?? []), i])]
    }
    // pak vytěžené dlaždice, na uvolněném místě už může stát nová budova
    for (const i of msg.depleted ?? []) {
      const t = state.map.tiles[i]
      if (t) Object.assign(t, { resource: null, amount: 0, blocked: t.terrain === 'water' })
    }
    if (msg.amounts) applyAmounts(state, msg.amounts)
    if (msg.full) {
      state.wonders = !!msg.wonders
      for (const id of this.byId.keys()) this.block(state, id, false)
      this.byId.clear()
      state.entities = []
      state.shots = []
      state.news = []
      state.offers = []
      state.fog = null
      state.ringing = false
      state.relics = []
      state.seenEvents = []
      state.seenSites = []
      state.bubbles = []
      Object.assign(state, msg.rules)
    }
    state.tick = msg.tick
    state.over = !!msg.over
    state.winners = msg.over?.winners ?? []
    state.truce = !!msg.over?.truce
    state.summary = msg.over?.summary ?? null
    if (msg.civs) {
      state.players = msg.civs.map((civ, id) => ({ id, wood: 0, food: 0, gold: 0, stone: 0, out: false, civ, age: 'dark', techs: [], ...(msg.common && { common: true }) }))
      state.pacts = msg.civs.flatMap((_, b) => Array.from({ length: b }, (_, a): Pact => ({ a, b, state: 'war', until: 0, broke: -1 })))
    }
    if (msg.fog) state.fog = blankFog(state, msg.fog)
    const { fog } = state
    if (fog && msg.explored) flip(fog.explored, 1 << this.me, msg.explored)
    if (fog && msg.sight) {
      flip(fog.seen, 1 << this.me, msg.sight)
      fog.seen.forEach((bits, i) => (fog.explored[i] |= bits))
      fog.rev++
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
    if (msg.bell !== undefined) state.ringing = msg.bell
    if (msg.relics) state.relics = pairs(msg.relics)
    if (msg.items) state.items = msg.items
    if (msg.events) state.seenEvents = msg.events
    if (msg.sites) state.seenSites = msg.sites
    if (msg.bubbles) state.bubbles = pairs(msg.bubbles)
    // rozhraní čte zprávy, až když kreslí, mezitím jich mohlo přijít víc
    if (msg.news) state.news = [...state.news, ...msg.news].filter((n) => state.tick - n.tick < NEWS_KEPT)
    msg.prices?.forEach((v, i) => (state.prices[GOODS[i]] = v))

    // napřed zbořené, na jejich místě už může něco stát
    if (msg.del || msg.hid) {
      // kdo padl, má na posledním objektu nulové zdraví, podle toho rozhraní pozná smrt od zmizení
      for (const id of msg.del ?? []) this.byId.get(id)!.hp = 0
      for (const id of [...(msg.del ?? []), ...(msg.hid ?? [])]) {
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
      const { locked } = e
      let k = 0
      FIELDS.forEach((f, i) => {
        if ((mask as number) & (1 << i)) f.set(e, values[k++] as never)
      })
      if (e.locked !== locked) this.block(state, e.id, true)
    }
    // vzpomínka i vytěžený zdroj se můžou krýt s tím, co na místě stojí teď
    const freed = msg.del || msg.hid || msg.depleted
    for (const id of freed ? this.byId.keys() : (msg.add ?? []).map(([id]) => id)) this.block(state, id, true)
    if (msg.shots) state.shots.push(...msg.shots.map(unpackShot))
    if (state.shots.length) state.shots = state.shots.filter((s) => s.land > state.tick)
  }

  private block(state: GameState, id: number, on: boolean): void {
    const e = this.byId.get(id)
    if (e && defOf(e.kind).classes.includes('building')) setBuildingBlocked(state, e, on)
  }
}
