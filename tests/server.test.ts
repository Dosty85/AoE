import { describe, expect, it } from 'vitest'
import type { WebSocket } from 'ws'
import { Room } from '../server/src/room'
import { ServerMsg } from '@shared/protocol'

type Snap = Extract<ServerMsg, { t: 'snap' }>

class FakeSocket {
  readyState = 1
  sent: ServerMsg[] = []
  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  get last(): Snap {
    return this.sent.filter((m): m is Snap => m.t === 'snap').at(-1)!
  }
}

const join = (room: Room): { ws: WebSocket; sock: FakeSocket; player: number } => {
  const sock = new FakeSocket()
  const ws = sock as unknown as WebSocket
  return { ws, sock, player: room.addClient(ws) }
}
const tick = (room: Room): void => (room as unknown as { tick(): void }).tick()

describe('místnost', () => {
  it('dva hráči dostanou různé sloty a společný seed', () => {
    const room = new Room(1)
    const a = join(room)
    const b = join(room)
    expect([a.player, b.player]).toEqual([0, 1])
    expect(a.sock.sent[0]).toMatchObject({ t: 'init', seed: 1, you: 0 })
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
