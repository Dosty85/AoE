import { describe, expect, it } from 'vitest'
import { applyAction, matchSettings, newLobby, seat } from '@shared/lobby'
import { SPEEDS, Speed, defaultSettings, rateOf } from '@shared/match'
import { SIM_HZ } from '@shared/constants'
import { LocalDriver } from '../client/src/game/driver'
import { parseMessage } from '../server/src/messages'
import { Room } from '../server/src/room'

const played = (speed: Speed): number => {
  const d = new LocalDriver(defaultSettings({ speed }))
  for (let i = 0; i < 60 * 4; i++) d.tick(1 / 60)
  return d.world.tick / (4 * SIM_HZ)
}

describe('rychlost hry', () => {
  it('místní hra běží podle zvolené rychlosti', () => {
    for (const speed of Object.keys(SPEEDS) as Speed[]) expect(played(speed), speed).toBeCloseTo(SPEEDS[speed].rate, 1)
  })

  it('stejný příběh, jen jindy: na počtu kroků rychlost nic nemění', () => {
    const run = (speed: Speed): string => {
      const d = new LocalDriver(defaultSettings({ speed }))
      while (d.world.tick < 100) d.tick(1 / 60 / rateOf(d.settings))
      return JSON.stringify(d.world.entities)
    }
    expect(run('turbo')).toBe(run('calm'))
  })

  it('vybírá ji zakladatel a do zápasu jde jen, když není běžná', () => {
    const l = newLobby('ABCDE', 7)
    seat(l, { name: 'Eva' })
    const petr = seat(l, { name: 'Petr' })!
    applyAction(l, petr, { t: 'me', ready: true })
    expect(matchSettings(l).speed).toBeUndefined()
    expect(applyAction(l, petr, { t: 'map', speed: 'turbo' })).toBe(false)
    expect(applyAction(l, 0, { t: 'map', speed: 'fast' })).toBe(true)
    expect(matchSettings(l).speed).toBe('fast')
    expect(l.slots[petr].ready).toBe(false) // souhlasil s jinou hrou
  })

  it('server přijme jen známou rychlost', () => {
    const ask = (speed: unknown): unknown => parseMessage(JSON.stringify({ t: 'map', speed }))
    expect(ask('slow')).toMatchObject({ speed: 'slow' })
    for (const bad of ['warp', 3, null, 'toString', '__proto__']) expect(ask(bad)).toBeNull()
  })

  it('na serveru se krok počítá jen při tiku vlastní rychlosti, místo hráče hlídá pořád stejně', () => {
    const sent: { t: string }[] = []
    const ws = { send: (d: string) => sent.push(JSON.parse(d)), close: () => {}, bufferedAmount: 0, readyState: 1, OPEN: 1 }
    const room = new Room('ABCDE', 1)
    room.join(ws as never, { name: 'Eva' })
    room.act(ws as never, { t: 'slot', index: 1, type: 'bot' })
    room.act(ws as never, { t: 'map', speed: 'fast' })
    room.start(ws as never)
    const snaps = (): number => sent.filter((m) => m.t === 'snap').length
    room.tick('normal')
    expect(snaps()).toBe(0)
    room.tick('fast')
    expect(snaps()).toBe(1)
  })
})
