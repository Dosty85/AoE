import { describe, expect, it } from 'vitest'
import { BUILDING_KINDS } from '@shared/data/buildings'
import { TECH_IDS } from '@shared/data/techs'
import { UNIT_KINDS } from '@shared/data/units'
import { WILD_KINDS } from '@shared/data/wild'
import { spawn } from '@shared/sim/state'
import { KIND_TEXT, SITE_TEXT, TECH_TEXT, itemName, siteHint, textOf } from '../client/src/ui/names'
import { emptyGame } from './helpers'

describe('texty ke všemu, co hráč ve hře potká', () => {
  const all = [...[...UNIT_KINDS, ...BUILDING_KINDS, ...WILD_KINDS].map((k) => [k, KIND_TEXT[k]] as const), ...TECH_IDS.map((t) => [t, TECH_TEXT[t]] as const)]

  it('každá jednotka, budova i výzkum má jméno a krátké vysvětlení', () => {
    for (const [id, { name, hint }] of all) {
      expect(name, id).toBeTruthy()
      expect(hint?.length ?? 0, id).toBeGreaterThan(10)
      expect(hint.length, id).toBeLessThan(150)
      expect(hint, id).toMatch(/\.$/)
      expect(name + hint, id).not.toMatch(/[—–]/)
    }
  })

  it('jeskyně mluví o chrápání, jen když saň opravdu spí', () => {
    expect(siteHint('lair')).toBe(SITE_TEXT.lair.hint)
    expect(siteHint('lair', { awake: true })).toContain('vzhůru')
    expect(siteHint('lair', { numb: true })).toBe('Saň teď spí jako zabitá, chodí tu obr.')
    expect(siteHint('lair', { numb: true, awake: true })).toContain('vzhůru')
    expect(siteHint('lair', { taken: true })).toContain('mrtvá')
    expect(siteHint('henge', { taken: true })).toBe(SITE_TEXT.henge.hint)
  })

  it('u saně se hráč dočte, že zdálky jí nic neudělá', () => {
    expect(KIND_TEXT.san.hint).toContain('u její jeskyně')
  })

  it('výzkum linie jmenuje oba stupně', () => {
    expect(TECH_TEXT['up:manAtArms'].hint).toContain('Domobrana')
    expect(itemName('up:manAtArms')).toBe('Zbrojnoš')
    expect(itemName('villager')).toBe('Vesničan')
  })

  it('vyšší stupeň má vysvětlení, i když nemá vlastní', () => {
    expect(KIND_TEXT.champion.hint).toBe(KIND_TEXT.soldier.hint)
    expect(KIND_TEXT.eliteSalina.hint).not.toBe(KIND_TEXT.salina.hint)
  })

  it('pocestní mají jméno, i když vypadají jako obyčejná jednotka', () => {
    const s = emptyGame()
    const on = (kind: 'villager' | 'manAtArms' | 'merchant') => Object.assign(spawn(s, -1, kind, 5, 5), { neutral: true })
    expect(textOf(on('villager')).name).toBe('Poutník')
    expect(textOf(on('manAtArms')).name).toBe('Žoldák')
    expect(textOf(on('manAtArms')).hint).toContain('80 zlata')
    expect(textOf(on('merchant')).hint).toMatch(/1 zlato.*150/)
    expect(textOf(spawn(s, 0, 'villager', 6, 6))).toBe(KIND_TEXT.villager)
  })
})
