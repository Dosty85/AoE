import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, MapType, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { landingSite } from '@shared/sim/ai/sea'
import { look } from '@shared/sim/ai/view'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState } from '@shared/sim/state'
import { step } from '@shared/sim/step'
import { afloat } from '@shared/sim/water'

type Who = Difficulty | null

function setup(bots: Who[], seed: number, mapType: MapType = 'islands'): MatchSettings {
  const players = bots.map((bot, i) => ({ name: `Hráč ${i + 1}`, civ: 'britons', color: i, bot }))
  return defaultSettings({ seed, mapType, players })
}

function play(s: GameState, settings: MatchSettings, minutes: number): void {
  const end = s.tick + minutes * 60 * SIM_HZ
  while (!s.over && s.tick < end) {
    runBots(s, settings)
    step(s, SIM_DT)
  }
}

describe('počítač na moři', () => {
  it.each<Difficulty>(['easy', 'medium', 'hard'])('%s se na ostrovech vylodí a porazí nečinného hráče', (bot) => {
    const settings = setup([null, bot], 1000)
    const s = createMatch(settings)
    play(s, settings, 25)
    expect(s.winners).toEqual([1])
  })

  it('těžký proti střednímu na ostrovech dohraje', () => {
    const settings = setup(['hard', 'medium'], 8919)
    const s = createMatch(settings)
    play(s, settings, 45)
    expect(s.over).toBe(true)
    expect(s.winners).toHaveLength(1)
  })

  it('vylodí se u cizího ostrova, ne pod Town Center', () => {
    const settings = setup([null, 'hard'], 1000)
    const s = createMatch(settings)
    const home = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
    const men = (): Entity[] => s.entities.filter((e) => e.owner === 1 && e.kind !== 'villager' && !afloat(e.kind) && Math.hypot(e.x - home.x, e.y - home.y) < s.map.size * 0.3)
    while (!men().length && s.tick < 15 * 60 * SIM_HZ) play(s, settings, 1 / 60 / SIM_HZ)
    const landed = men()
    expect(landed.length).toBeGreaterThan(0)
    for (const m of landed) expect(Math.hypot(m.x - home.x, m.y - home.y)).toBeGreaterThan(6) // dostřel Town Center
  })

  it('o cizím ostrově ví jen to, co viděl', () => {
    const settings = setup([null, 'hard'], 1000)
    const s = createMatch(settings)
    const v = look(s, 1, 'hard', () => {}, 'balanced', 'islands')
    const home = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
    expect(landingSite(v, home)).toBe(null) // neprozkoumaný břeh nezná
    expect(v.foes).toEqual([])
  })

  it.each([true, false])('na pobřeží staví přístav jen kvůli rybám (ryby: %s)', (fish) => {
    const settings: MatchSettings = { ...setup([null, 'hard'], 4000, 'coast'), size: 96 }
    const s = createMatch(settings)
    if (!fish) for (const t of s.map.tiles) if (t.terrain === 'water') Object.assign(t, { resource: null, amount: 0 })
    play(s, settings, 6)
    const has = (kind: string): boolean => s.entities.some((e) => e.owner === 1 && e.kind === kind)
    expect([has('dock'), has('fishingShip')]).toEqual([fish, fish])
    expect(has('transportShip')).toBe(false) // vojsko dojde po souši
  })

  it('na souši nestaví přístav ani lodě', () => {
    const settings = setup(['hard', 'medium'], 1000, 'yucatan')
    const s = createMatch(settings)
    play(s, settings, 8)
    expect(s.entities.filter((e) => e.kind === 'dock' || afloat(e.kind))).toEqual([])
  })
})
