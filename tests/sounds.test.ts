import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TAPES } from '../client/src/audio/bank'
import { MIX } from '../client/src/audio/mix'
import { apart, measure, print } from '../tools/sound/analyze'
import { renderClips } from '../tools/sound/bank'

const clips = renderClips().map((c) => ({ ...c, m: measure(c.wave) })) // měření je pomalé, stačí jednou
const one = (name: string) => clips.find((c) => c.name === name)!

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
      if (name === 'shaker') continue // kratší než okno, ve kterém se hlasitost měří
      expect(Math.abs(m.loud - (loop ? -25 : -19.5)), `${name} ${m.loud}`).toBeLessThan(2.5)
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
    const c = (name: string) => one(name).m.centroid
    expect(c('mine_gold')).toBeGreaterThan(c('hammer'))
    expect(c('hammer')).toBeGreaterThan(c('chop'))
    expect(c('chop')).toBeGreaterThan(c('place'))
  })

  it('zbraně, dopady a oznámení se od sebe zřetelně liší', () => {
    const groups = [
      ['sword', 'sword_flesh', 'punch', 'hit_wood', 'hit_stone', 'ram_gate', 'tram_hit', 'dragon_bite', 'golem_hit'],
      ['arrow_shot', 'crossbow', 'javelin', 'axe_throw', 'bolt_shot', 'mangonel', 'trebuchet', 'gun', 'cannon'],
      ['arrow_flesh', 'arrow_hit', 'arrow_stone', 'arrow_ground', 'axe_hit', 'cannon_hit', 'splash'],
      ['horn', 'ally_offer', 'ally', 'ally_declined', 'war', 'bells_brno', 'orloj', 'research', 'wonder'],
    ]
    for (const g of groups) {
      const prints = g.map((n) => print(one(n).wave))
      prints.forEach((p, i) => prints.slice(i + 1).forEach((q, j) => expect(apart(p, q), `${g[i]} × ${g[i + 1 + j]}`).toBeGreaterThan(4)))
    }
  })

  it('soubory odpovídají seznamu, který hra používá, a dohromady mají pod 3 MB', () => {
    const dir = resolve(__dirname, '../client/public/sounds')
    const files = Object.values(TAPES).map((t) => t.file)
    expect(readdirSync(dir).sort()).toEqual([...files].sort())
    expect(files.reduce((s, f) => s + readFileSync(resolve(dir, f)).length, 0)).toBeLessThan(3e6)
    const listed = Object.entries(TAPES).flatMap(([tape, t]) => Object.entries(t.clips).flatMap(([n, v]) => (v as readonly (readonly number[])[]).map(([at]) => `${tape}/${n}@${at}`)))
    expect(listed).toEqual(clips.map((c) => `${c.tape}/${c.name}@${c.at}`))
    expect(Object.keys(MIX).sort()).toEqual([...new Set(clips.map((c) => c.name))].sort())
  })
})
