import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { NATURE, NatureKind } from '@shared/data/nature'
import type { SeenEvent } from '@shared/sim/nature'
import type { FogLook } from '@shared/sim/nature/fog'
import { DROPS, Flash, POUR, boltLight, boltLines, burningTrees, clear, justFell, raindrops, scorch, skyEvents, warnLeft, weatherOf } from '../client/src/render/weather'
import { emptyGame, putResource } from './helpers'

const START = 1000
const AT = { x: 20, y: 20 }

/** Událost, jak ji dostane klient, s délkami z dat. */
function event(kind: NatureKind, over: Partial<SeenEvent> = {}): SeenEvent {
  const on = START + NATURE[kind].warn * SIM_HZ
  return { id: 1, kind, start: START, on, until: on + NATURE[kind].lasts * SIM_HZ, show: false, at: AT, radius: 10, ...over }
}
const after = (sec: number): number => START + sec * SIM_HZ

describe('počasí z událostí', () => {
  it('bez událostí je jasno', () => {
    expect(weatherOf([], after(3))).toEqual({ dark: 0, rain: 0, fog: 0, sand: 0, rainbow: 0, pour: 0 })
  })

  it('bouřka nabíhá celé varování a posledních 5 s doznívá', () => {
    const storm = event('storm')
    const dark = (sec: number): number => weatherOf([storm], after(sec)).dark
    expect([0, 7.5, 15, 40, 55].map(dark)).toEqual([0, 0.5, 1, 1, 1])
    expect(dark(57.5)).toBeCloseTo(0.5)
    expect(dark(60)).toBe(0)
    expect(weatherOf([storm], after(30))).toEqual({ dark: 1, rain: 1, fog: 0, sand: 0, rainbow: 0, pour: 0 })
  })

  it('mlha je podle mapy mlha, písek, nebo liják, houstne celé varování a je všude stejná', () => {
    const fog = event('fog')
    const at = (sec: number, look: FogLook) => weatherOf([fog], after(sec), { x: 90, y: 90 }, undefined, look)
    expect([0, 5, 10, 65, 67.5, 70].map((sec) => at(sec, 'mist').fog)).toEqual([0, 0.5, 1, 1, 0.5, 0])
    expect(at(30, 'mist')).toEqual({ ...clear(), fog: 1 })
    expect(at(30, 'sand')).toEqual({ ...clear(), sand: 1 })
    expect(at(30, 'rain')).toEqual({ ...clear(), dark: 1, rain: 1, pour: 1 })
  })

  it('po konci zápasu stav zamrzne, tak se počasí rozplyne', () => {
    const seenEvents = [event('storm')]
    expect(skyEvents({ over: false, tick: 0, seenEvents })).toBe(seenEvents)
    expect(weatherOf(skyEvents({ over: true, tick: 0, seenEvents }), after(30))).toEqual(clear())
  })

  it('víc bouřek naráz není víc než jedna, platí ta silnější', () => {
    const [weak, strong] = [event('storm', { start: START + 200, on: START + 500 }), event('storm')]
    expect(weatherOf([strong, weak, strong], after(15)).dark).toBe(1)
    expect(weatherOf([strong, weak], after(12)).dark).toBeCloseTo(0.8)
  })

  it('duha nemá varování, rozsvítí se za 5 s a může být vidět i s bouřkou', () => {
    const bow = event('rainbow')
    expect([0, 2.5, 5, 60].map((sec) => weatherOf([bow], after(sec)).rainbow)).toEqual([0, 0.5, 1, 1])
    expect(weatherOf([bow, event('storm')], after(20))).toMatchObject({ rainbow: 1, dark: 1 })
  })

  it('smečka, tah zvěře ani požár počasí nejsou', () => {
    expect(weatherOf([event('pack'), event('herd'), event('fire')], after(20))).toEqual(weatherOf([], 0))
  })

  it('bouřka slábne s tím, jak daleko od kruhu se hráč dívá', () => {
    const storm = event('storm')
    const at = (gx: number): number => weatherOf([storm], after(20), { x: gx, y: 20 }).rain
    expect([20, 30].map(at)).toEqual([1, 1]) // střed i kraj kruhu
    expect(at(36)).toBeCloseTo(0.5)
    expect([42, 90].map(at)).toEqual([0, 0])
  })

  it('cizí bouřka bez místa tady není, mlha a duha jsou všude', () => {
    const eye = { x: 0, y: 0 }
    expect(weatherOf([event('storm', { at: undefined, radius: undefined })], after(20), eye).dark).toBe(0)
    expect(weatherOf([event('fog'), event('rainbow')], after(20), eye)).toMatchObject({ fog: 1, rainbow: 1 })
  })
})

describe('záblesk přes obrazovku', () => {
  it('blikne a do půl sekundy zhasne', () => {
    const f = new Flash()
    expect(f.level(0)).toBe(0)
    f.strike(10, 1, true)
    expect(f.level(10)).toBe(1)
    expect(f.level(10.1)).toBeLessThan(1)
    expect(f.level(10.5)).toBe(0)
  })

  it('víc blesků za sebou: nejvýš jeden záblesk za 2 s', () => {
    const f = new Flash()
    const lit: number[] = []
    for (let i = 0; i < 60; i++) {
      const now = 5 + i * 0.1
      const before = f.level(now)
      f.strike(now, 1, true)
      if (f.level(now) > before) lit.push(now)
    }
    expect(lit.length).toBe(3)
    lit.slice(1).forEach((t, i) => expect(t - lit[i]).toBeGreaterThanOrEqual(2 - 1e-9))
  })

  it('s vypnutými záblesky neblikne nikdy', () => {
    const f = new Flash()
    for (let now = 0; now < 10; now += 0.5) {
      f.strike(now, 1, false)
      expect(f.level(now)).toBe(0)
    }
  })

  it('daleký blesk blikne slaběji a ten, který vidět není, další nezdrží', () => {
    const f = new Flash()
    f.strike(1, 0, true)
    f.strike(1.5, 0.6, true)
    expect(f.level(1.5)).toBeCloseTo(0.6)
  })
})

describe('blesk na zemi', () => {
  const mark = { x: 5, y: 6, at: 500 }

  it('kruh se objeví 3 s předem, ukazuje, kolik zbývá, a s úderem zmizí', () => {
    expect([440, 470, 499].map((t) => warnLeft(mark, t))).toEqual([1, 0.5, 1 / 60])
    expect([500, 700].map((t) => warnLeft(mark, t))).toEqual([0, 0])
  })

  it('blesk svítí jen chvíli po úderu', () => {
    expect(boltLight(mark, 499)).toBe(0)
    expect(boltLight(mark, 500)).toBe(1)
    expect(boltLight(mark, 504)).toBeGreaterThan(0)
    expect(boltLight(mark, 520)).toBe(0)
  })

  it('spálená zem po úderu bledne a s koncem bouřky je pryč', () => {
    expect(scorch(mark, 499, 2000)).toBe(0)
    expect(scorch(mark, 500, 2000)).toBe(1)
    expect(scorch(mark, 700, 2000)).toBeLessThan(scorch(mark, 600, 2000))
    expect(scorch(mark, 599, 600)).toBeLessThan(0.05)
  })

  it('čára blesku je lomená, pokaždé jiná, končí přesně v místě úderu a pro stejný blesk je stejná', () => {
    const [main] = boltLines(1)
    expect(main.at(-1)).toEqual({ x: 0, y: 0 })
    expect(main[0].y).toBeLessThan(-500)
    main.slice(1).forEach((p, i) => expect(p.y).toBeGreaterThan(main[i].y))
    expect(boltLines(1)).toEqual(boltLines(1))
    expect(boltLines(2)).not.toEqual(boltLines(1))
  })
})

describe('déšť', () => {
  it('kapek přibývá se silou, je jich omezeně a při omezených animacích žádná', () => {
    expect([0, 0.5, 1].map((r) => raindrops(r, false))).toEqual([0, DROPS / 2, DROPS])
    expect(raindrops(1, true)).toBe(0)
    // liják je hustší než bouřka
    expect(raindrops(1, false, 1)).toBe(DROPS + POUR)
    expect(raindrops(1, true, 1)).toBe(0)
  })
})

describe('hořící stromy', () => {
  it('hoří stromy z požáru, dokud na dlaždici strom je', () => {
    const { map } = emptyGame()
    for (const x of [5, 6]) putResource(map, x, 7, 'wood')
    const marks = [{ x: 5, y: 7, at: START }, { x: 6, y: 7, at: START }]
    const fire = event('fire', { marks })
    expect(burningTrees([event('storm', { marks }), event('fire', { at: undefined }), fire], map)).toEqual(marks)
    Object.assign(map.tiles[7 * map.size + 5], { resource: null, amount: 0 })
    expect(burningTrees([fire], map)).toEqual([marks[1]])
    expect(burningTrees([], map)).toEqual([])
  })
})

describe('záblesk po návratu do hry', () => {
  const mark = { x: 5, y: 5, at: 1000 }
  it('blýskne jen blesk, který uhodil od minula a ještě svítí', () => {
    expect(justFell(mark, 999, 1000)).toBe(true)
    expect(justFell(mark, 998, 1003)).toBe(true)
    expect(justFell(mark, 1000, 1001)).toBe(false) // už blýskl
    expect(justFell(mark, 990, 999)).toBe(false)
    expect(justFell(mark, 900, 1000 + 5 * SIM_HZ)).toBe(false) // karta byla na pozadí
    expect(justFell(mark, -1, 1000)).toBe(false) // první snímek po připojení
  })
})
