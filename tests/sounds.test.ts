import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TAPES } from '../client/src/audio/bank'
import { MIX } from '../client/src/audio/mix'
import { apart, chroma, line, measure, print, strikes } from '../tools/sound/analyze'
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
      ['splash', 'fish_cast', 'fish_haul', 'berries', 'select_dock'],
      ['sheep', 'turkey', 'deer', 'boar', 'wolf', 'select_horse', 'select_camel', 'dragon_growl'],
      ['sheep_hurt', 'turkey_hurt', 'deer_hurt', 'boar_hurt', 'wolf_hurt', 'death', 'death_horse'],
      ['sheep_die', 'turkey_die', 'deer_die', 'boar_die', 'wolf_die', 'death', 'death_horse'],
      ['boar_attack', 'wolf_attack', 'boar', 'wolf', 'boar_hurt', 'wolf_hurt', 'dragon_growl', 'horn'],
      ['town_bell', 'town_bell_clear', 'bells_brno', 'player_out', 'select_hall', 'select_church', 'tram_bell', 'horn', 'relic_pickup', 'relic_placed', 'trained_monk'],
      ['order_stance', 'click', 'denied', 'order_move', 'order_attack', 'select_soldier', 'select_wall'],
      ['omen', 'howl', 'pipe', 'horn', 'age_foe', 'war', 'ally_ending', 'wonder_lost', 'town_bell'],
      ['thunder', 'rumble', 'cannon', 'cannon_hit', 'boulder_hit', 'collapse', 'collapse_big'],
      ['howl', 'wolf'],
      ['victory', 'defeat', 'wonder', 'wonder_lost', 'player_out', 'converted', 'converted_lost', 'age_castle'],
      ['victory', 'defeat', 'age_feudal'],
      ['victory', 'defeat', 'age_imperial'],
      ['horn', 'ally_offer', 'ally', 'ally_declined', 'war', 'bells_brno', 'orloj', 'research', 'wonder'],
    ]
    for (const g of groups) {
      const prints = g.map((n) => print(one(n).wave))
      prints.forEach((p, i) => prints.slice(i + 1).forEach((q, j) => expect(apart(p, q), `${g[i]} × ${g[i + 1 + j]}`).toBeGreaterThan(4)))
    }
  })

  it('hrom z dálky je hlubší a měkčí než blesk nad hlavou', () => {
    expect(one('rumble').m.centroid).toBeLessThan(one('thunder').m.centroid / 2)
    expect(strikes(one('thunder').wave)[0]).toBeLessThan(0.05)
  })

  it('vítězství a porážka jsou opak: dur a moll, rychle a pomalu, nahoru a dolů', () => {
    const [won, lost] = [one('victory').wave, one('defeat').wave]
    const third = (w: typeof won, root: number) => {
      const c = chroma(w)
      return c[(root + 4) % 12] / c[(root + 3) % 12] // velká tercie proti malé
    }
    const share = (w: typeof won, chord: number[]) => {
      const c = chroma(w)
      return chord.reduce((sum, n) => sum + c[n], 0) / c.reduce((sum, v) => sum + v, 0)
    }
    expect(share(won, [0, 4, 7])).toBeGreaterThan(0.75) // C dur
    expect(share(lost, [2, 5, 9])).toBeGreaterThan(0.75) // d moll
    expect(third(won, 0)).toBeGreaterThan(4)
    expect(third(lost, 2)).toBeLessThan(1 / 4)
    const step = (w: typeof won) => {
      const at = strikes(w)
      const gaps = at.slice(1).map((t, i) => t - at[i]).sort((a, b) => a - b)
      return gaps[gaps.length >> 1] // obvyklá mezera mezi údery
    }
    expect(2 * step(won)).toBeLessThan(step(lost))
    const climb = (w: typeof won) => {
      const l = line(w)
      return l[l.length - 1] - l[0]
    }
    expect(climb(won)).toBeGreaterThan(4)
    expect(climb(lost)).toBeLessThan(-4)
    expect(one('victory').m.centroid).toBeGreaterThan(1.5 * one('defeat').m.centroid)
  })

  it('poplach bije rychle, odvolání pomalu', () => {
    const pace = (name: string) => strikes(one(name).wave).length / one(name).len
    expect(pace('town_bell')).toBeGreaterThan(2.5)
    expect(pace('town_bell_clear')).toBeLessThan(1.5)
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
