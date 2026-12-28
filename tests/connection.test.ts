import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PROTOCOL, ServerMsg } from '@shared/protocol'
import { Connection, Status } from '../client/src/net/connection'

/** Prohlížečový WebSocket, který řídí test. */
class FakeSocket {
  static all: FakeSocket[] = []
  readyState = 0
  sent: unknown[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  constructor() {
    FakeSocket.all.push(this)
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data))
  }
  close(): void {
    this.readyState = 3
  }
  open(): void {
    this.readyState = 1
    this.onopen?.()
    this.get({ t: 'hello' })
  }
  fail(): void {
    this.readyState = 3
    this.onclose?.()
  }
  get(msg: ServerMsg): void {
    this.onmessage?.({ data: JSON.stringify(msg) })
  }
}
const last = (): FakeSocket => FakeSocket.all.at(-1)!

let seen: (Status | string)[]
let conn: Connection
beforeEach(() => {
  vi.useFakeTimers()
  FakeSocket.all = []
  seen = []
  conn = new Connection('ws://x', (m) => seen.push(m.t), (s) => seen.push(s), () => new FakeSocket() as unknown as WebSocket)
})
afterEach(() => vi.useRealTimers())

describe('spojení se serverem', () => {
  it('představí se verzí a tajným klíčem', () => {
    conn.token = 'tajné'
    conn.open()
    last().open()
    expect(last().sent).toEqual([{ t: 'hello', v: PROTOCOL, token: 'tajné' }])
    expect(seen).toEqual(['online', 'hello'])
  })

  it('po výpadku se připojuje znovu, s delšími přestávkami', () => {
    conn.open()
    last().open()
    last().fail()
    expect(seen.at(-1)).toBe('lost')
    vi.advanceTimersByTime(600)
    expect(FakeSocket.all).toHaveLength(2)
    last().fail()
    vi.advanceTimersByTime(600)
    expect(FakeSocket.all).toHaveLength(2)
    vi.advanceTimersByTime(600)
    expect(FakeSocket.all).toHaveLength(3)
    last().open()
    expect(seen.slice(-2)).toEqual(['online', 'hello'])
  })

  it('když server v zápase zmlkne, bere to jako výpadek', () => {
    conn.open()
    last().open()
    vi.advanceTimersByTime(20_000)
    expect(FakeSocket.all).toHaveLength(1) // v místnosti je ticho v pořádku
    conn.expectTraffic(true)
    vi.advanceTimersByTime(4000)
    last().get({ t: 'gone' })
    vi.advanceTimersByTime(4000)
    expect(FakeSocket.all).toHaveLength(1)
    vi.advanceTimersByTime(3000)
    expect(FakeSocket.all).toHaveLength(2)
  })

  it('zaseknuté připojování vzdá a zkusí znovu', () => {
    conn.open()
    vi.advanceTimersByTime(10_000)
    expect(FakeSocket.all).toHaveLength(2)
  })

  it.each(['version', 'replaced'] as const)('po zprávě %s už to nezkouší', (t) => {
    conn.open()
    last().open()
    last().get({ t })
    last().fail()
    vi.advanceTimersByTime(60_000)
    expect(FakeSocket.all).toHaveLength(1)
  })
})
