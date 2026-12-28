import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, MapType, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { createMatch } from '@shared/sim/setup'
import { GameState } from '@shared/sim/state'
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

  it('na souši nestaví přístav ani lodě', () => {
    const settings = setup(['hard', 'medium'], 1000, 'yucatan')
    const s = createMatch(settings)
    play(s, settings, 8)
    expect(s.entities.filter((e) => e.kind === 'dock' || afloat(e.kind))).toEqual([])
  })
})
