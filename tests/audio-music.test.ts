import { describe, expect, it } from 'vitest'
import { CIV_DEFS } from '@shared/data/civs'
import { spawn } from '@shared/sim/state'
import { Composer, Mood, Note, ROOT, styleOf } from '../client/src/audio/compose'
import { MoodMeter } from '../client/src/audio/mood'
import { ceiling } from '../client/src/audio/mixer'
import { played } from '../client/src/audio/music'
import { emptyGame } from './helpers'

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const STYLES = [...new Set(Object.values(CIV_DEFS).map((c) => c.architecture))]
const MOODS: Mood[] = ['calm', 'tension', 'battle']
const play = (arch: string, mood: Mood, bars: number, seed = 7): Note[][] => {
  const c = new Composer(styleOf(arch), seeded(seed))
  return Array.from({ length: bars }, () => c.next(mood))
}

describe('hudba', () => {
  it('drží se stupnice národa a vejde se do taktu', () => {
    for (const arch of STYLES) {
      const { scale, beat } = styleOf(arch)
      for (const mood of MOODS) {
        for (const n of play(arch, mood, 64).flat()) {
          if (n.midi !== null) expect(scale, `${arch} ${n.midi}`).toContain((n.midi - ROOT + 48) % 12)
          expect(n.at).toBeGreaterThanOrEqual(0)
          expect(n.at).toBeLessThan(beat * 6)
        }
      }
    }
  })

  it('základ a kvinta pod melodií ladí čistě', () => {
    for (const arch of STYLES) {
      for (const bar of play(arch, 'tension', 64)) {
        const [root, fifth] = bar.filter((n) => n.part === 'pad').map((n) => n.midi!)
        if (root !== undefined) expect(fifth - root, arch).toBe(7)
      }
    }
  })

  it('melodie nedělá velké skoky a tóny se nepřetahují do ultrazvuku', () => {
    for (const arch of STYLES) {
      const lead = play(arch, 'battle', 128).flat().filter((n) => n.part === 'lead')
      expect(lead.length).toBeGreaterThan(50)
      const jumps = lead.slice(1).map((n, i) => Math.abs(n.midi! - lead[i].midi!))
      expect(jumps.filter((j) => j > 9).length / jumps.length, arch).toBeLessThan(0.05)
      for (const mood of MOODS) for (const n of play(arch, mood, 64).flat()) {
        expect(played(n).rate, `${arch} ${n.name} ${n.midi}`).toBeGreaterThan(0.5)
        expect(played(n).rate, `${arch} ${n.name} ${n.midi}`).toBeLessThan(1.7)
      }
    }
  })

  it('s nebezpečím přibývají vrstvy: klid bez bubnů, bitva se žestěmi', () => {
    const parts = (m: Mood) => new Set(play('centralEuropean', m, 32).flat().map((n) => n.name))
    expect(parts('calm').has('tabor')).toBe(false)
    expect(parts('tension').has('tabor')).toBe(true)
    expect(parts('tension').has('war_drum')).toBe(false)
    expect(parts('battle').has('war_drum') && parts('battle').has('brass')).toBe(true)
  })

  it('v klidu si hudba dává pauzy, v bitvě hraje pořád', () => {
    const silent = (m: Mood) => play('westernEuropean', m, 400).filter((b) => !b.length).length
    expect(silent('calm')).toBeGreaterThan(40)
    expect(silent('battle')).toBe(0)
  })

  it('stejný začátek hraje dvakrát jinak', () => {
    expect(play('westernEuropean', 'battle', 16, 1)).not.toEqual(play('westernEuropean', 'battle', 16, 2))
  })
})

describe('nálada hudby', () => {
  it('bitva začne hned a odezní postupně přes napětí do klidu', () => {
    const s = emptyGame()
    const men = Array.from({ length: 5 }, (_, i) => spawn(s, 0, 'soldier', 5 + i, 5))
    const m = new MoodMeter()
    expect(m.update(s, 0, 1)).toBe('calm')
    for (const e of men) e.act = 'fight'
    expect(m.update(s, 0, 1)).toBe('battle')
    for (const e of men) e.act = 'idle'
    expect(m.update(s, 0, 5)).toBe('battle')
    expect(m.update(s, 0, 6)).toBe('tension')
    expect(m.update(s, 0, 20)).toBe('calm')
  })

  it('cizí boj daleko od domova neznepokojí, blízko ano', () => {
    const s = emptyGame(80)
    spawn(s, 0, 'townCenter', 5, 5)
    const foe = Object.assign(spawn(s, 1, 'soldier', 60, 60), { act: 'fight' })
    const m = new MoodMeter()
    expect(m.update(s, 0, 1)).toBe('calm')
    Object.assign(foe, { x: 10, y: 5 })
    expect(m.update(s, 0, 1)).toBe('tension')
  })
})

describe('strop hlasitosti', () => {
  it('tiché nechá být a nikdy nepustí víc než jedničku', () => {
    const c = ceiling()
    const at = (x: number) => c[Math.round(((x + 2) / 4) * (c.length - 1))]
    expect(at(0.5)).toBeCloseTo(0.5, 3)
    expect(at(-0.5)).toBeCloseTo(-0.5, 3)
    expect(Math.max(...c.map(Math.abs))).toBeLessThan(1)
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeGreaterThanOrEqual(c[i - 1])
  })
})
