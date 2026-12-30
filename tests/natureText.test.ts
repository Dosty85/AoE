import { describe, expect, it } from 'vitest'
import { MAPS, MAP_SIZES, MOODS, MapSize, MapType, Mood, NATURES, NatureLevel } from '@shared/match'
import { HELP, PICTURES } from '../client/src/ui/helpText'
import { NatureChoice, describeNature, moodLabel } from '../client/src/ui/natureText'

const choice = (over: Partial<NatureChoice> = {}): NatureChoice => ({ nature: 'off', mood: 'both', legends: false, mapType: 'arabia', size: 48, ...over })

describe('věta o přírodě v místnosti', () => {
  it('řekne, že je vypnutá', () => expect(describeNature(choice())).toBe('Příroda ani legendy do hry nezasáhnou.'))

  it('jen na pohled znamená, že nikomu neublíží', () => {
    expect(describeNature(choice({ nature: 'high', mood: 'show' }))).toBe('Průměrně jednou za 2,5 minuty se změní počasí: bouřka, písečná bouře a duha. Je to jen na pohled, nikomu neublíží ani nepomůže.')
  })

  it('jmenuje jen to, co na mapě a při téhle četnosti chodí', () => {
    expect(describeNature(choice({ nature: 'low', mapType: 'blackForest' }))).toBe('Průměrně jednou za 10 minut přijde něco z tohohle: bouřka, mlha, vlčí smečka, tah zvěře a poutníci.')
    const isles = describeNature(choice({ nature: 'medium', mapType: 'islands' }))
    expect(isles).toContain('chobotnice')
    expect(isles).not.toMatch(/nájezdníci|kupec|smečka/)
  })

  it('u dobrých událostí přizná počasí na okrasu a nic škodlivého neslibuje', () => {
    const text = describeNature(choice({ nature: 'high', mood: 'good', mapType: 'rivers' }))
    expect(text).toContain('Přijde i bouřka a mlha, ale jen na pohled.')
    expect(text).not.toMatch(/tornádo|nájezdníci|smečka|chobotnice/)
  })

  it('legendy vyjmenuje podle toho, jaké mají být', () => {
    expect(describeNature(choice({ legends: true, mood: 'good' }))).toBe('Z legend můžeš potkat: obětiště, trojský kůň, Excalibur a Stonehenge.')
    expect(describeNature(choice({ legends: true, mood: 'harsh' }))).toBe('Z legend můžeš potkat: obětiště, trojský kůň, dračí jeskyně a krysař.')
    expect(describeNature(choice({ legends: true, mood: 'show' }))).toMatch(/jen výjevy/)
  })

  it('je celá v každé kombinaci', () => {
    for (const nature of Object.keys(NATURES) as NatureLevel[])
      for (const mood of Object.keys(MOODS) as Mood[])
        for (const mapType of Object.keys(MAPS) as MapType[])
          for (const size of Object.keys(MAP_SIZES).map(Number) as MapSize[])
            for (const legends of [false, true]) {
              const text = describeNature({ nature, mood, legends, mapType, size })
              expect(text).toMatch(/^[A-ZŘŽ].*\.$/)
              expect(text).not.toMatch(/undefined|NaN|: \.|[—–]/)
            }
  })

  it('popisek druhé volby říká, čeho se týká', () => {
    expect(moodLabel(choice({ nature: 'low' }))).toBe('Události budou')
    expect(moodLabel(choice({ legends: true }))).toBe('Legendy budou')
    expect(moodLabel(choice({ nature: 'low', legends: true }))).toBe('Události a legendy budou')
  })
})

describe('nápověda', () => {
  const rows = HELP.flatMap((t) => t.groups.flatMap((g) => g.rows))

  it('ukáže každý obrázek právě jednou', () => {
    expect(rows.flatMap((r) => r.picture ?? []).sort()).toEqual([...PICTURES].sort())
  })

  it('nemá prázdná místa ani dlouhé pomlčky', () => {
    expect(JSON.stringify(HELP)).not.toMatch(/undefined|NaN|[—–]/)
    for (const r of rows) expect(r.text.length, r.name).toBeLessThan(170)
  })
})
