import { describe, expect, it } from 'vitest'
import type { WebSocket } from 'ws'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Room } from '../server/src/room'
import { parseCommand, parseMessage } from '../server/src/validate'
import { createStaticHandler } from '../server/src/static'
import { ServerMsg } from '@shared/protocol'
import { SnapshotDecoder } from '@shared/snapshot'
import { Entity, GameState, createState } from '@shared/sim/state'
import { matchMap } from '@shared/sim/setup'
import { defaultSettings } from '@shared/match'

class FakeSocket {
  readyState = 1
  closed = false
  close(): void {
    this.closed = true
  }
  sent: ServerMsg[] = []
  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  /** Stav, který si klient složil ze všech zpráv. */
  get last(): { ents: Entity[]; over: boolean } {
    const state = createState(matchMap(defaultSettings({ seed: 1 })))
    const decoder = new SnapshotDecoder()
    for (const m of this.sent) if (m.t === 'snap') decoder.apply(state, m)
    return { ents: state.entities, over: state.over }
  }
}

const join = (room: Room): { ws: WebSocket; sock: FakeSocket; player: number | null } => {
  const sock = new FakeSocket()
  const ws = sock as unknown as WebSocket
  return { ws, sock, player: room.addClient(ws) }
}
const stateOf = (room: Room): GameState => (room as unknown as { state: GameState }).state
const tick = (room: Room): void => (room as unknown as { tick(): void }).tick()

describe('místnost', () => {
  it('dva hráči dostanou různé sloty a společný seed', () => {
    const room = new Room(1)
    const a = join(room)
    const b = join(room)
    expect([a.player, b.player]).toEqual([0, 1])
    expect(a.sock.sent[0]).toMatchObject({ t: 'init', settings: { seed: 1 }, you: 0 })
  })

  it('hráč pohne svou jednotkou, cizí ne', () => {
    const room = new Room(1)
    const a = join(room)
    tick(room)
    const start = a.sock.last.ents
    const mine = start.find((e) => e.owner === 0 && e.kind === 'villager')!
    const foreign = start.find((e) => e.owner === 1 && e.kind === 'villager')!
    room.receive(a.ws, { type: 'move', ids: [mine.id, foreign.id], tx: 24, ty: 24 })
    for (let i = 0; i < 20; i++) tick(room)
    const now = (id: number) => a.sock.last.ents.find((e) => e.id === id)!
    expect(now(mine.id).x).not.toBe(mine.x)
    expect([now(foreign.id).x, now(foreign.id).y]).toEqual([foreign.x, foreign.y])
  })
})

describe('vadné zprávy', () => {
  it.each([
    null,
    'move',
    {},
    { type: 'nuke' },
    { type: 'move', ids: null, tx: 1, ty: 1 },
    { type: 'move', ids: ['1'], tx: 1, ty: 1 },
    { type: 'move', ids: [1], tx: null, ty: 1 },
    { type: 'move', ids: [1], tx: 1e9, ty: 1 },
    { type: 'move', ids: Array(1000).fill(1), tx: 1, ty: 1 },
    { type: 'build', kind: 'xxx', gx: 5, gy: 5 },
    { type: 'build', kind: 'constructor', gx: 5, gy: 5 },
    { type: 'build', kind: 'house', gx: 5.5, gy: 5 },
    { type: 'train', buildingId: 1, unit: 'dragon' },
    { type: 'attack', ids: [1] },
  ])('příkaz %j zahodí', (raw) => {
    expect(parseCommand(raw)).toBe(null)
  })

  it('platný příkaz propustí', () => {
    const cmd = { type: 'gather', ids: [4, 5], gx: 3, gy: 7 }
    expect(parseCommand(cmd)).toEqual(cmd)
  })

  it.each(['null', '{', '5', '{"t":"cmd"}'])('text %s nevyhodí výjimku', (text) => {
    expect(parseMessage(text)).toBe(null)
  })

  it('místnost vadný příkaz přežije', () => {
    const room = new Room(1)
    const a = join(room)
    room.receive(a.ws, { type: 'move', ids: null })
    room.receive(a.ws, { type: 'build', kind: 'xxx', gx: 5, gy: 5 })
    expect(() => tick(room)).not.toThrow()
  })

  it('nejde útočit na vlastní jednotky', () => {
    const room = new Room(1)
    const a = join(room)
    tick(room)
    const [v, w] = a.sock.last.ents.filter((e) => e.owner === 0 && e.kind === 'villager')
    room.receive(a.ws, { type: 'attack', ids: [v.id], targetId: w.id })
    for (let i = 0; i < 100; i++) tick(room)
    expect(a.sock.last.ents.find((e) => e.id === w.id)!.hp).toBe(w.maxHp)
  })

  it('nesmyslná adresa vrátí 400', () => {
    let status = 0
    const res = { writeHead: (c: number) => ((status = c), res), end: () => res }
    createStaticHandler('/tmp')({ url: '/%' } as IncomingMessage, res as unknown as ServerResponse)
    expect(status).toBe(400)
  })
})

describe('hráči přicházejí a odcházejí', () => {
  it('nový hráč dostane uvolněný slot', () => {
    const room = new Room(1)
    const a = join(room)
    join(room)
    room.removeClient(a.ws)
    expect(join(room).player).toBe(0)
  })

  it('třetí hráč se nedostane do cizí hry', () => {
    const room = new Room(1)
    join(room)
    join(room)
    const c = join(room)
    expect(c.player).toBe(null)
    expect(c.sock.sent).toEqual([{ t: 'full' }])
    expect(c.sock.closed).toBe(true)
  })

  it('kdo se připojí později, dozví se o vytěžených zdrojích', () => {
    const room = new Room(1)
    join(room)
    const tiles = stateOf(room).map.tiles
    const idx = tiles.findIndex((t) => t.resource === 'wood')
    Object.assign(tiles[idx], { resource: null, amount: 0 })
    tick(room)
    expect(join(room).sock.sent[0]).toMatchObject({ t: 'init', depleted: [idx] })
  })

  it('po konci zápasu začne příchozí novou hru', () => {
    const room = new Room(1)
    const a = join(room)
    stateOf(room).entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!.hp = 0
    tick(room)
    expect(a.sock.last.over).toBe(true)
    const b = join(room)
    tick(room)
    expect(b.player).toBe(0)
    expect(b.sock.last.over).toBe(false)
    expect(a.sock.closed).toBe(true)
  })

  it('opuštěná hra počká na návrat, pak se vynuluje', () => {
    const room = new Room(1)
    const a = join(room)
    tick(room)
    stateOf(room).players[0].wood = 777
    room.removeClient(a.ws)
    for (let i = 0; i < 20 * 10; i++) tick(room)
    const b = join(room)
    expect(stateOf(room).players[0].wood).toBe(777)
    room.removeClient(b.ws)
    for (let i = 0; i < 20 * 61; i++) tick(room)
    expect(stateOf(room).players[0].wood).toBe(200)
  })
})
