import { describe, expect, it } from 'vitest'
import { barter } from '@shared/sim/ai/production'
import { look } from '@shared/sim/ai/view'
import { GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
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
