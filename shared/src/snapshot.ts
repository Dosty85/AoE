import { BUILDING_KINDS } from './data/buildings'
import { UNIT_KINDS } from './data/units'
import { Entity, EntityKind, GameState, Player, Rally, Shot, TrainItem, UnitTask, buildProgress, createEntity, defOf, setBuildingBlocked } from './sim/state'

// Server drží pro každého klienta, co mu naposledy poslal, a posílá jen rozdíly. Spojení zachovává pořadí,
// takže potvrzování není potřeba.

const KINDS: readonly EntityKind[] = [...UNIT_KINDS, ...BUILDING_KINDS]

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
  // jen pro majitele
  field<UnitTask>((e, mine) => (mine ? e.task : 'idle'), (e, v) => (e.task = v)),
  field<(string | number)[]>(
    (e, mine) => (mine ? e.queue.flatMap((q) => [q.kind, round(q.left, 10), q.total]) : []),
    (e, v) => (e.queue = unpackQueue(v)),
  ),
  field<(string | number | null)[] | null>(
    (e, mine) => (mine && e.rally ? [e.rally.x, e.rally.y, e.rally.resource] : null),
    (e, v) => (e.rally = v && { x: v[0] as number, y: v[1] as number, resource: v[2] as Rally['resource'] }),
  ),
]

function unpackQueue(v: readonly (string | number)[]): TrainItem[] {
  const out: TrainItem[] = []
  for (let i = 0; i < v.length; i += 3) out.push({ kind: v[i] as TrainItem['kind'], left: v[i + 1] as number, total: v[i + 2] as number })
  return out
}

const same = (a: Value, b: Value): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

/** Hráč v pořadí: dřevo, jídlo, zlato, kámen, prohrál. Zásoby soupeřů se neposílají. */
type PlayerRow = [number, number, number, number, 0 | 1]

export interface SnapMsg {
  t: 'snap'
  tick: number
  full?: true // zahoď všechno staré
  players?: PlayerRow[]
  add?: [number, number, number][] // nové entity: id, majitel, druh
  set?: Value[][] // změny: id, maska polí, hodnoty podle pořadí v masce
  del?: number[]
  shots?: Shot[] // nově vystřelené
  depleted?: number[] // nově vytěžené dlaždice
  over?: { winner: number | null }
}

/** Jeden na klienta. První zpráva nese všechno, další jen změny. */
export class SnapshotEncoder {
  private sent = new Map<number, Value[]>()
  private players = ''
  private lastShot = 0
  private started = false

  constructor(private readonly me: number) {}

  encode(state: GameState, depleted: number[] = []): SnapMsg {
    const msg: SnapMsg = { t: 'snap', tick: state.tick }
    if (!this.started) msg.full = true
    this.started = true

    const players = state.players.map((p) => this.row(p))
    const text = JSON.stringify(players)
    if (text !== this.players) msg.players = players
    this.players = text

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

    if (add.length) msg.add = add
    if (set.length) msg.set = set
    if (del.length) msg.del = del
    if (shots.length) msg.shots = shots
    if (depleted.length) msg.depleted = depleted
    if (state.over) msg.over = { winner: state.winner }
    return msg
  }

  private row(p: Player): PlayerRow {
    const out = p.out ? 1 : 0
    if (p.id !== this.me) return [0, 0, 0, 0, out]
    return [Math.floor(p.wood), Math.floor(p.food), Math.floor(p.gold), Math.floor(p.stone), out]
  }
}

/** Skládá stav klienta ze zpráv. Entity zůstávají stejnými objekty, jen se mění. */
export class SnapshotDecoder {
  private byId = new Map<number, Entity>()

  apply(state: GameState, msg: SnapMsg): void {
    // napřed vytěžené dlaždice, na uvolněném místě už může stát nová budova
    for (const i of msg.depleted ?? []) {
      const t = state.map.tiles[i]
      if (t) Object.assign(t, { resource: null, amount: 0, blocked: false })
    }
    if (msg.full) {
      for (const id of this.byId.keys()) this.block(state, id, false)
      this.byId.clear()
      state.entities = []
      state.shots = []
    }
    state.tick = msg.tick
    state.over = !!msg.over
    state.winner = msg.over?.winner ?? null
    if (msg.players) state.players = msg.players.map(([wood, food, gold, stone, out], id) => ({ id, wood, food, gold, stone, out: out === 1, civ: '', age: 'dark', techs: [] }))

    for (const [id, owner, kind] of msg.add ?? []) {
      const e = createEntity(id, owner, KINDS[kind], 0, 0)
      this.byId.set(id, e)
      state.entities.push(e)
    }
    for (const [id, mask, ...values] of msg.set ?? []) {
      const e = this.byId.get(id as number)!
      let k = 0
      FIELDS.forEach((f, i) => {
        if ((mask as number) & (1 << i)) f.set(e, values[k++] as never)
      })
    }
    for (const [id] of msg.add ?? []) this.block(state, id, true)
    if (msg.del) {
      for (const id of msg.del) {
        this.block(state, id, false)
        this.byId.delete(id)
      }
      state.entities = state.entities.filter((e) => this.byId.has(e.id))
    }
    if (msg.shots) state.shots.push(...msg.shots)
    if (state.shots.length) state.shots = state.shots.filter((s) => s.land > state.tick)
  }

  private block(state: GameState, id: number, on: boolean): void {
    const e = this.byId.get(id)
    if (e && defOf(e.kind).classes.includes('building')) setBuildingBlocked(state, e, on)
  }
}
