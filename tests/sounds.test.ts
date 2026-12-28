import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BANK, FILE } from '../client/src/audio/bank'
import { MIX } from '../client/src/audio/mix'
import { measure } from '../tools/sound/analyze'
import { renderClips } from '../tools/sound/bank'

const clips = renderClips().map((c) => ({ ...c, m: measure(c.wave) })) // měření je pomalé, stačí jednou

describe('vyrobené zvuky', () => {
  it('nejsou přebuzené, nelupou na krajích a nemají stejnosměrnou složku', () => {
    for (const { name, loop, m } of clips) {
      expect(m.peak, name).toBeLessThan(-3)
      expect(m.dc, name).toBeLessThan(0.002)
      if (!loop) expect(m.edge, name).toBeLessThan(0.02)
    }
  })

  it('jsou stejně hlasité, poměry mezi nimi určuje až hra', () => {
    for (const { name, loop, m } of clips) {
      expect(Math.abs(m.loud - (loop ? -25 : -19.5)), `${name} ${m.loud}`).toBeLessThan(1.5)
    }
  })

  it('smyčky navazují beze švu', () => {
    for (const { name, wave: w } of clips.filter((c) => c.loop)) {
      let step = 0
      for (let i = 1; i < w.length; i++) step = Math.max(step, Math.abs(w[i] - w[i - 1]))
      expect(Math.abs(w[0] - w[w.length - 1]), name).toBeLessThanOrEqual(step)
    }
  })

  it('kov zní výš než dřevo a dřevo výš než dopad', () => {
    const c = (name: string) => clips.find((x) => x.name === name)!.m.centroid
    expect(c('mine_gold')).toBeGreaterThan(c('hammer'))
    expect(c('hammer')).toBeGreaterThan(c('chop'))
    expect(c('chop')).toBeGreaterThan(c('place'))
  })

  it('soubor odpovídá seznamu, který hra používá, a stáhne se rychle', () => {
    const dir = resolve(__dirname, '../client/public/sounds')
    expect(readdirSync(dir)).toEqual([FILE])
    expect(readFileSync(resolve(dir, FILE)).length).toBeLessThan(1.5e6)
    const listed = Object.entries(BANK).flatMap(([n, v]) => v.map(([at]) => `${n}@${at}`))
    expect(listed).toEqual(clips.map((c) => `${c.name}@${c.at}`))
    expect(Object.keys(MIX).sort()).toEqual(Object.keys(BANK).sort())
  })
})
