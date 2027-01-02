import { describe, expect, it } from 'vitest'
import { AGES } from '@shared/data/ages'
import { BUILDING_KINDS } from '@shared/data/buildings'
import { TECH_IDS } from '@shared/data/techs'
import { UNIT_KINDS } from '@shared/data/units'
import type { MapType } from '@shared/match'
import { PROTOCOL, ServerMsg } from '@shared/protocol'
import { groundFor } from '@shared/sim/water'
import { MAX_PLAN } from '@shared/sim/plan'
import { nearestWalkable } from '@shared/sim/pathfinding'
import { startEvent } from '@shared/sim/nature'
import { relicsAll } from '@shared/sim/relics'
import { RNG } from '@shared/sim/rng'
import { FORMATIONS, canForm } from '@shared/sim/formation'
import { STANCES, hasStance } from '@shared/sim/stance'
import { Entity, GameState, entityById, isAnimal, isGate, isUnit, popCap, spawn } from '@shared/sim/state'
import { SnapshotEncoder } from '@shared/snapshot'
import { Gateway } from '../server/src/gateway'
import { Match } from '../server/src/match'
import { parseMessage } from '../server/src/messages'

// Náhodné příkazy a zprávy stejnou cestou jako od prohlížeče. Seed je pevný, takže chyba jde zopakovat.

type Pick = <T>(list: readonly T[]) => T

const TYPES = ['move', 'attackMove', 'patrol', 'gather', 'attack', 'guard', 'attackGround', 'formation', 'stance', 'stop', 'assist', 'train', 'train', 'research', 'cancelTrain', 'build', 'build', 'buildLine', 'garrison', 'garrison', 'ungarrison', 'ungarrison', 'bell', 'bell', 'relic', 'relic', 'visit', 'visit', 'unload', 'trade', 'rally', 'demolish', 'diplomacy', 'gift'] as const
const BROKEN: readonly unknown[] = [null, true, '1', '', '__proto__', 'constructor', 'toString', [], {}, [[1]], -1, 0.5, 1e9, -1e9, 1e308, 2 ** 53, -0, 'x'.repeat(300)]

const inside = (list: Entity[]): Entity[] => list.flatMap((e) => [e, ...inside(e.garrison)])

/** Náhodný příkaz, který většinou vypadá jako skutečný. */
function randomCommand(state: GameState, me: number, rand: () => number, pick: Pick, seen: number[]): Record<string, unknown> {
  const mine = state.entities.filter((e) => e.owner === me)
  const some = (list: Entity[]): number => (list.length && rand() < 0.9 ? pick(list).id : pick(seen))
  const units = mine.filter((e) => isUnit(e.kind))
  const houses = mine.filter((e) => !isUnit(e.kind))
  const near = rand() < 0.7 && mine.length ? pick(mine) : null
  const at = (v: 'x' | 'y'): number => (near ? Math.round(near[v]) + Math.floor(rand() * 13) - 6 : Math.floor(rand() * (state.map.size + 6)) - 3)
  const type = pick(TYPES)
  const cmd: Record<string, unknown> = {
    type,
    ids: Array.from({ length: Math.floor(rand() * 12) }, () => some(units)),
    player: Math.floor(rand() * 5) - 1,
    tx: at('x'), ty: at('y'), gx: at('x'), gy: at('y'),
    kind: pick(BUILDING_KINDS),
    unit: pick(UNIT_KINDS),
    tech: pick(TECH_IDS),
    buildingId: some(type === 'assist' ? mine : houses),
    targetId: some(type === 'garrison' || type === 'guard' ? mine : state.entities),
    id: some(mine),
    stance: pick(STANCES),
    formation: pick(FORMATIONS),
    index: Math.floor(rand() * 4) - 1,
    goods: pick(['wood', 'food', 'stone', 'gold']),
    buy: rand() < 0.5,
    on: rand() < 0.6,
    ...(rand() < 0.5 && { who: mine.flatMap((e) => e.garrison.map((g) => g.id)).filter(() => rand() < 0.5) }),
    to: Math.floor(rand() * 6) - 1,
    gift: pick([undefined, undefined, 'food', 'wood', 'gold', 'stone']),
    act: pick(['offer', 'accept', 'accept', 'decline', 'cancel']),
    amount: pick([100, 500, -100, 0.1, 1e9]),
  }
  if (type === 'relic' && state.relics.length && rand() < 0.9) {
    const { x, y } = pick(state.relics)
    Object.assign(cmd, { ids: units.filter((e) => e.kind === 'monk').map((e) => e.id), gx: x, gy: y })
  }
  const strangers = state.entities.filter((e) => e.neutral)
  if (type === 'visit' && strangers.length && rand() < 0.9) cmd.targetId = pick(strangers).id
  if (rand() < 0.4) cmd.queue = true
  if (rand() < 0.1) cmd[pick(Object.keys(cmd))] = pick(BROKEN)
  return cmd
}

/** Od všeho kousek, ať je s čím zkoušet: jednotky, lodě, budovy, věk i peníze. */
function enrich(state: GameState, pick: Pick): void {
  for (const p of state.players) {
    Object.assign(p, { wood: 5000, food: 5000, gold: 5000, stone: 5000, age: AGES[3] })
    const { x, y } = state.map.starts[p.id]
    for (const kind of ['monk', 'monk', 'batteringRam', 'trebuchet', 'soldier', 'knight', 'transportShip', 'galley', 'mangonel', 'cannonGalleon', 'fishingShip', ...Array.from({ length: 6 }, () => pick(UNIT_KINDS))] as const) {
      const spot = nearestWalkable(groundFor(state.map, { owner: p.id, kind }), x + pick([-3, 0, 3]), y + pick([-3, 0, 3]))
      if (spot) spawn(state, p.id, kind, spot.x, spot.y)
    }
  }
  // ke každé relikvii někdo blízko, sám by k ní nedošel
  state.relics.forEach((r, i) => {
    const spot = nearestWalkable(groundFor(state.map, { owner: i % 3, kind: 'monk' }), r.x + 2, r.y)
    if (spot) spawn(state, i % 3, 'monk', spot.x, spot.y)
  })
}

const tileOk = (state: GameState, v: number): boolean => v >= -0.5 && v <= state.map.size - 0.5

function check(state: GameState): void {
  const all = inside(state.entities)
  expect(new Set(all.map((e) => e.id)).size, 'dvakrát stejné id').toBe(all.length)
  for (const p of state.players) for (const k of ['wood', 'food', 'gold', 'stone'] as const) if (!(p[k] >= 0 && p[k] < 1e7)) throw new Error(`hráč ${p.id} má ${k} ${p[k]}`)
  for (const e of all) {
    const what = `${e.kind} ${e.id}`
    if (!(e.owner >= -1 && e.owner < state.players.length) || (e.owner < 0 && !isAnimal(e.kind) && e.kind !== 'san' && !e.neutral) || (e.neutral && e.owner >= 0)) throw new Error(`${what} patří ${e.owner}`)
    if (!Number.isFinite(e.hp) || e.hp > e.maxHp + 1e-6 || !tileOk(state, e.x) || !tileOk(state, e.y)) throw new Error(`${what}: zdraví ${e.hp}/${e.maxHp}, místo ${e.x} ${e.y}`)
    if (!(e.buildLeft >= 0) || !(e.carry >= 0)) throw new Error(`${what}: stavba ${e.buildLeft}, náklad ${e.carry}`)
    if (e.plan.length > MAX_PLAN || e.goal) throw new Error(`${what}: ve frontě ${e.plan.length} rozkazů`)
    if (!STANCES.includes(e.stance) || (e.stance !== 'aggressive' && !hasStance(e.kind))) throw new Error(`${what} má postoj ${e.stance}`)
    if (!FORMATIONS.includes(e.formation) || (e.formation !== 'none' && !canForm(e.kind))) throw new Error(`${what} má formaci ${e.formation}`)
    if (e.regroup && (!e.spot || e.formation === 'none')) throw new Error(`${what} se má srovnat, ale nemá kam`)
    for (const g of e.garrison) if (g.owner !== e.owner) throw new Error(`${g.kind} hráče ${g.owner} sedí v ${what} hráče ${e.owner}`)
  }
  for (let i = 1; i < state.entities.length; i++) if (state.entities[i - 1].id >= state.entities[i].id) throw new Error('entity nejsou seřazené')
  // co neumí JSON (NaN, nekonečno), by klient dostal jako null
  JSON.stringify([state.players, state.entities, state.shots, state.pacts, state.offers, state.prices, state.news, state.relics], (k, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${k} je ${v}`)
    return v
  })
}

/** Kdo má kolik lidí, i těch schovaných v lodi v přístavu. */
const people = (state: GameState, player: number): number =>
  inside(state.entities).filter((e) => e.owner === player).reduce((n, e) => n + (isUnit(e.kind) ? +!isAnimal(e.kind) : e.queue.filter((q) => isUnit(q.kind)).length), 0)

describe('náhodné příkazy', () => {
  let everCarried = 0
  let everVisited = 0
  const MAPS: MapType[] = ['arabia', 'islands', 'coast', 'arena']
  it.each(MAPS.map((mapType, i) => [mapType, 100 + i] as const))('mapa %s: pravidla vydrží cokoli', (mapType, seed) => {
    const wild = mapType !== 'arena' // jedna mapa zůstává bez přírody
    const rng = new RNG(seed)
    const rand = (): number => rng.next()
    const pick: Pick = (list) => list[Math.floor(rand() * list.length)]
    const players = ['britons', 'saracens', 'brnane', 'vikings'].map((civ, i) => ({ name: `h${i}`, civ, color: i, bot: i === 3 ? ('hard' as const) : null }))
    const match = new Match({ seed, mapType, size: 60, players, wonders: false, diplomacy: 'free', victory: 'shared', ...(wild && { nature: 'medium' as const, legends: true }) })
    const { state } = match
    if (state.nature) state.nature.nextAt = Infinity // pocestné volá test, ať jich je dost a u lidí
    enrich(state, pick)
    const seen = state.entities.map((e) => e.id) // i ti, kdo už padli nebo se schovali
    const encoders = players.map((_, i) => new SnapshotEncoder(i))
    const before = players.map((_, i) => ({ people: people(state, i), cap: popCap(state, i) }))
    const relics = relicsAll(state)
    let passed = 0
    let carried = 0
    let queued = 0
    for (let tick = 0; tick < 700 && !state.over; tick++) {
      if (wild && tick % 100 === 20) {
        const { x, y } = pick(state.entities.filter((e) => e.owner >= 0 && isUnit(e.kind)))
        const spot = nearestWalkable(groundFor(state.map, { owner: -1, kind: 'villager' }), Math.round(x) + 5, Math.round(y))
        for (const kind of ['mercenary', 'merchant', 'pilgrims'] as const) if (spot) startEvent(state, kind, undefined, { at: spot, radius: 2, ...(kind === 'merchant' && { path: [spot, state.map.starts[0], state.map.starts[1]] }) })
      }
      const owners = new Map(inside(state.entities).map((e) => [e.id, e.owner]))
      for (let n = Math.floor(rand() * 6); n > 0; n--) {
        const me = Math.floor(rand() * 3)
        const cmd = randomCommand(state, me, rand, pick, seen)
        // vlastní město si hráč nezboří, jinak by zápas hned skončil
        if (cmd.type === 'demolish' && entityById(state, cmd.id as number)?.kind === 'townCenter') continue
        const msg = parseMessage(JSON.stringify({ t: 'cmd', cmd }))
        if (msg?.t === 'cmd' && match.command(me, msg.cmd)) {
          passed++
          if (msg.cmd.type === 'visit') everVisited++
          if ('queue' in msg.cmd && msg.cmd.queue) queued++
        }
      }
      if (tick % 15 === 0) for (const { id, owner, locked } of state.entities.filter(isGate)) match.command(owner, { type: 'lock', id, on: !locked })
      match.tick()
      check(state)
      expect(relicsAll(state), `relikvií v kroku ${tick}`).toBe(relics)
      if (state.entities.some((e) => e.relics)) carried++
      const now = inside(state.entities)
      for (const e of now) if (!owners.has(e.id)) seen.push(e.id)
      players.forEach((_, i) => {
        const cap = popCap(state, i)
        const converted = now.filter((e) => e.owner === i && isUnit(e.kind) && !isAnimal(e.kind) && owners.has(e.id) && owners.get(e.id) !== i).length
        const count = people(state, i)
        expect(count, `lidí hráče ${i} v kroku ${tick}`).toBeLessThanOrEqual(Math.max(before[i].people, before[i].cap, cap) + converted)
        before[i] = { people: count, cap }
        if (tick % 3 === i % 3) JSON.stringify(encoders[i].encode(state))
      })
    }
    expect(passed).toBeGreaterThan(300)
    expect(queued).toBeGreaterThan(50)
    everCarried += carried
  }, 30_000)

  // na jedné mapě to závisí na náhodě, na všech dohromady ne
  it('při tom všem se relikvie i nosily', () => expect(everCarried).toBeGreaterThan(0))
  it('a někdo šel i za pocestnými', () => expect(everVisited).toBeGreaterThan(10))
})

/** Spojení, které posílá nesmysly. */
class Noise {
  readyState = 1
  bufferedAmount = 0
  token = ''
  constructor(private gate: Gateway, readonly ip: string) {
    if (!gate.connect(this, ip)) this.readyState = 3
  }
  send(data: string): void {
    const msg = JSON.parse(data) as ServerMsg
    if (msg.t === 'joined') this.token = msg.token
  }
  close(): void {
    if (this.readyState !== 1) return
    this.readyState = 3
    this.gate.disconnect(this)
  }
}

describe('náhodné zprávy', () => {
  it('místnosti vydrží příchody, výpadky a návraty v jakémkoli pořadí', () => {
    const rng = new RNG(7)
    const rand = (): number => rng.next()
    const pick: Pick = (list) => list[Math.floor(rand() * list.length)]
    let time = 0
    const gate = new Gateway(() => time)
    const rooms = (gate as unknown as { rooms: Map<string, { room: { lobby: { host: number; slots: { type: string; online: boolean }[] } } }> }).rooms
    const people: Noise[] = []
    const tokens: string[] = []
    let matches = 0
    for (let i = 0; i < 12_000; i++) {
      if (people.length < 8) {
        const p = new Noise(gate, `10.0.0.${i % 200}`)
        gate.receive(p, JSON.stringify({ t: 'hello', v: PROTOCOL, ...(rand() < 0.7 && tokens.length && { token: pick(tokens.slice(-8)) }) }))
        people.push(p)
      }
      const p = pick(people)
      const msg: Record<string, unknown> = {
        t: pick(['create', 'create', 'join', 'join', 'join', 'leave', 'start', 'start', 'start', 'chat', 'pause', 'pause', 'rooms', 'me', 'me', 'me', 'map', 'slot', 'slot', 'cmd']),
        name: 'Eva', code: pick([...rooms.keys(), 'XXXXX']), text: 'ahoj', channel: pick([undefined, 'all', 'allies', 'foes']),
        ready: rand() < 0.8, color: pick([undefined, 0, 7]), team: pick([undefined, null, 1, 2]), mode: pick([undefined, undefined, 'ffa', 'two', 'bots', 'teams']),
        size: pick([undefined, 48]), on: rand() < 0.6, lock: pick([undefined, true, false]), era: pick([undefined, 'dark', 'castle']), index: Math.floor(rand() * 4), type: pick(['open', 'closed', 'bot']), level: 'easy', cmd: { type: pick(['resign', 'stop']), ids: [1] },
      }
      if (rand() < 0.1) msg[pick(Object.keys(msg))] = pick(BROKEN)
      gate.receive(p, JSON.stringify(msg))
      if (msg.t === 'start') matches++
      if (rand() < 0.02) p.close()
      if (p.token) tokens.push(p.token)
      people.splice(0, people.length, ...people.filter((x) => x.readyState === 1))
      time += 50
      if (i % 3) continue
      gate.tick()
      for (const [code, { room }] of rooms) {
        const { host, slots } = room.lobby
        if (slots.some((s) => s.type === 'human' && s.online) && slots[host].type !== 'human') throw new Error(`krok ${i}: místnost ${code} nemá zakladatele`)
      }
    }
    expect(matches).toBeGreaterThan(50)
  }, 30_000)
})
