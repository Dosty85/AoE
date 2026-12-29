import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { barter } from '@shared/sim/ai/production'
import { look } from '@shared/sim/ai/view'
import { GameState, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { emptyGame, putResource } from './helpers'

function broke(goods: Partial<Record<'food' | 'wood' | 'gold' | 'stone', number>>): GameState {
  const s = emptyGame()
  spawn(s, 0, 'townCenter', 5, 5)
  spawn(s, 0, 'villager', 9, 9)
  spawn(s, 0, 'market', 14, 5)
  Object.assign(s.players[0], { age: 'feudal', food: 0, wood: 0, gold: 0, stone: 0, ...goods })
  return s
}
const trade = (s: GameState, times: number): void => {
  for (let i = 0; i < times; i++, s.tick++) barter(look(s, 0, 'hard', (c) => applyCommand(s, c)))
}

describe('počítač na tržišti', () => {
  it('když na mapě došlo dřevo, koupí ho aspoň na loď i za poslední zlato', () => {
    const s = broke({ food: 4600, stone: 2200, wood: 16, gold: 160 })
    trade(s, 60)
    expect(s.players[0].wood).toBeGreaterThanOrEqual(125)
  })

  it('dokud je co kácet, nechá si zlato na vojsko', () => {
    const s = broke({ wood: 16, gold: 300 })
    putResource(s.map, 9, 12, 'wood', 5000)
    trade(s, 10)
    expect(s.players[0]).toMatchObject({ wood: 16, gold: 300 })
  })
})

describe('počítač bez zásob', () => {
  it('když nikdo netěží a nic se necvičí, vyrazí na poslední útok i s vesničany', () => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 5, 5)
    spawn(s, 0, 'market', 14, 5)
    spawn(s, 0, 'barracks', 5, 14)
    const men = [0, 1, 2, 3, 4, 5].map((i) => spawn(s, 0, 'villager', 9 + i, 9))
    const foe = spawn(s, 1, 'townCenter', 34, 34)
    foe.hp = 100
    Object.assign(s.players[0], { age: 'feudal', food: 150, wood: 0, gold: 60, stone: 0 })
    const base = defaultSettings()
    const settings = { ...base, players: [{ ...base.players[0], bot: 'hard' as const }, { ...base.players[0], bot: null }] }
    s.tick = 15 * 60 * SIM_HZ
    for (let i = 0; i < 240 * SIM_HZ && !s.over; i++) {
      runBots(s, settings)
      step(s, SIM_DT)
    }
    expect(men.some((m) => Math.hypot(m.x - foe.x, m.y - foe.y) < 15) || s.over).toBe(true)
  })
})
