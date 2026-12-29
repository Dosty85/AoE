import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import type { SeenEvent } from '@shared/sim/nature'
import { spawn } from '@shared/sim/state'
import { capture, soundEvents } from '../client/src/audio/events'
import { Motion } from '../client/src/render/motion'
import { Twister, galeAt, scars } from '../client/src/render/tornado'
import { clear, skyEvents, weatherOf } from '../client/src/render/weather'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { emptyGame } from './helpers'

const ON = 12 * SIM_HZ
/** Tornádo po řádku 20 zleva doprava. */
const TWISTER: Twister = { id: 1, kind: 'tornado', start: 0, on: ON, until: ON + 40 * SIM_HZ, show: false, at: { x: 50, y: 20 }, radius: 1.5, path: [{ x: 0, y: 20 }, { x: 104, y: 20 }] }
const PACK: SeenEvent = { ...TWISTER, id: 2, kind: 'pack' }
const running = (tick: number, seenEvents: SeenEvent[] = [TWISTER]): readonly SeenEvent[] => skyEvents({ over: false, tick, seenEvents })

describe('tornádo očima hráče', () => {
  it('značka jde s trychtýřem, během varování čeká na začátku dráhy', () => {
    expect(running(0)[0].at).toEqual({ x: 0, y: 20 })
    expect(running(ON + 10 * SIM_HZ)[0].at).toEqual({ x: expect.closeTo(26), y: 20 })
    expect(TWISTER.at).toEqual({ x: 50, y: 20 }) // stav hry se nemění
    expect(running(0, [PACK])).toEqual([PACK])
    const far = { ...TWISTER, at: undefined, path: undefined }
    expect(running(ON + 10, [far])).toEqual([far]) // kde je, neví
  })

  it('šero je jen kolem něj', () => {
    const tick = ON + 10 * SIM_HZ
    expect(weatherOf(running(tick), tick, { x: 26, y: 20 }).dark).toBeGreaterThan(0.5)
    expect(weatherOf(running(tick), tick, { x: 60, y: 20 })).toEqual(clear())
  })

  it('vichr je tím silnější, čím je blíž; bez místa není slyšet', () => {
    const tick = ON + 10 * SIM_HZ
    const loud = [0, 6, 12, 40].map((d) => galeAt(running(tick), tick, { x: 26 + d, y: 20 }))
    expect(loud[0]).toBe(1)
    expect(loud[1]).toBeLessThan(loud[0])
    expect(loud[2]).toBeLessThan(loud[1])
    expect(loud[3]).toBe(0)
    expect(galeAt(running(0), 0, { x: 0, y: 20 })).toBe(0)
    expect(galeAt([{ ...TWISTER, at: undefined, path: undefined }, PACK], tick, { x: 26, y: 20 })).toBe(0)
  })

  it('hřmí z dálky během varování a pak u trychtýře', () => {
    const s = emptyGame()
    s.seenEvents = [TWISTER]
    const heard: { t: number; x?: number }[] = []
    while (s.tick < TWISTER.until + 100) {
      const prev = capture(s)
      s.tick++
      for (const e of soundEvents(prev, capture(s), 0)) if (e.name === 'rumble') heard.push({ t: s.tick / SIM_HZ, x: e.x })
    }
    expect(heard.slice(0, 2)).toEqual([{ t: 4, x: undefined }, { t: 9, x: undefined }])
    expect(heard[2]).toEqual({ t: 12, x: 0 })
    expect(heard.length).toBeGreaterThan(12)
    expect(heard.at(-1)!.t).toBeLessThan(52)
    s.seenEvents = [{ ...TWISTER, at: undefined, path: undefined }]
    s.tick = 4 * SIM_HZ - 1
    const prev = capture(s)
    s.tick++
    expect(soundEvents(prev, capture(s), 0)).toEqual([])
  })

  it('stopa vzniká jen za trychtýřem a po 12 s zmizí', () => {
    expect(scars(TWISTER, ON)).toEqual([])
    const now = scars(TWISTER, ON + 20 * SIM_HZ) // je na 52. dlaždici
    expect(Math.max(...now.map((s) => s.at.x))).toBeLessThanOrEqual(52)
    expect(Math.min(...now.map((s) => s.at.x))).toBeGreaterThan(52 - 12 * 2.6 - 1)
    const [oldest, newest] = [now[0], now[now.length - 1]]
    expect(oldest.left).toBeLessThan(0.1)
    expect(newest.left).toBeGreaterThan(0.9)
    expect(scars(TWISTER, TWISTER.until + 5 * SIM_HZ).length).toBeGreaterThan(0) // doznívá i po něm
    expect(scars(TWISTER, TWISTER.until + 13 * SIM_HZ)).toEqual([])
  })
})

describe('odhozená jednotka', () => {
  it('letí obloukem a dopadne přesně na místo, i když se cíl cestou pohne', () => {
    const m = new Motion(0, 0)
    m.fly(200, 100)
    expect(m.flying).toBeGreaterThan(0)
    m.to(202, 100) // ostatní ji po dopadu trochu odtlačili
    const half = m.advance(m.flying / 2)
    expect(half.x).toBeCloseTo(101)
    expect(half.y).toBeLessThan(0) // nad spojnicí
    expect(m.advance(10)).toEqual({ x: 202, y: 100 })
    expect(m.flying).toBe(0)
    m.to(210, 100)
    expect(m.advance(SIM_DT)).toEqual({ x: 210, y: 100 }) // zase chodí normálně
  })

  it('panel řekne, že leží, golem zůstane sochou', () => {
    const s = emptyGame()
    const [man, golem] = [spawn(s, 0, 'knight', 5, 5), spawn(s, 0, 'golem', 8, 8)]
    man.stun = golem.stun = 1.5
    expect(unitInfo(s, man).notes[0]).toBe('Leží, vstane za 2 s')
    expect(unitInfo(s, golem).notes[0]).toBe('Stojí jako socha: 2 s')
  })
})
