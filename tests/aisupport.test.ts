import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { wishes } from '@shared/sim/ai/plan'
import { look } from '@shared/sim/ai/view'
import { GameState, spawn } from '@shared/sim/state'
import { step } from '@shared/sim/step'
import { emptyGame, putResource } from './helpers'

const settings = (bot: Difficulty): MatchSettings =>
  defaultSettings({ players: [bot, null].map((b, i) => ({ name: `${i}`, civ: 'britons', color: i, bot: b })) })

/** Základna počítače vlevo nahoře a cizí Town Center v protějším rohu. */
function base(): GameState {
  const s = emptyGame(48)
  spawn(s, 0, 'townCenter', 8, 8)
  spawn(s, 1, 'townCenter', 42, 42)
  for (let y = 4; y < 12; y++) putResource(s.map, 3, y, 'wood', 1000)
  for (let x = 4; x < 12; x++) putResource(s.map, x, 13, 'food', 1000)
  return s
}

function think(s: GameState, bot: Difficulty, seconds: number): void {
  for (let i = 0; i < seconds * SIM_HZ; i++) {
    runBots(s, settings(bot))
    step(s, SIM_DT)
  }
}

describe('mniši a věže počítače', () => {
  it('mnich přetáhne rytíře, který útočí na základnu', () => {
    const s = base()
    spawn(s, 0, 'monk', 9, 11)
    for (let i = 0; i < 4; i++) spawn(s, 0, 'soldier', 12 + i, 12)
    const knight = spawn(s, 1, 'knight', 15, 15)
    Object.assign(knight, { hp: 3000, maxHp: 3000 })
    think(s, 'hard', 14)
    expect(knight.owner).toBe(0)
  })

  it('mezi boji vyléčí zraněné', () => {
    const s = base()
    spawn(s, 0, 'monk', 9, 11)
    const man = spawn(s, 0, 'soldier', 16, 13)
    man.hp = 5
    think(s, 'hard', 20)
    expect(man.hp).toBeGreaterThan(man.maxHp * 0.75)
  })

  /** Jaké stavby chce, poznané podle ceny. */
  const wants = (s: GameState, bot: Difficulty, stone: number, wood: number): boolean =>
    wishes(look(s, 0, bot, () => {})).some((w) => w.cost.stone === stone && w.cost.wood === wood)

  it('těžký postaví věž tam, kde ho někdo napadl, ostatní ne', () => {
    for (const bot of ['hard', 'medium'] as const) {
      const s = base()
      Object.assign(s.players[0], { age: 'feudal', wood: 1000, stone: 1000, food: 1000 })
      for (let i = 0; i < 20; i++) spawn(s, 0, 'villager', 5 + (i % 5), 15 + (i >> 2))
      expect(wants(s, bot, 125, 35)).toBe(false)
      const raid = [0, 1, 2].map((i) => spawn(s, 1, 'soldier', 13, 8 + i))
      think(s, bot, 2)
      for (const r of raid) r.hp = 0
      think(s, bot, 0.1)
      expect(wants(s, bot, 125, 35)).toBe(bot === 'hard')
    }
  })

  it('klášter chce s vojskem a zlatem, lehký nikdy', () => {
    for (const bot of ['hard', 'easy'] as const) {
      const s = base()
      Object.assign(s.players[0], { age: 'castle', wood: 1000, gold: 1000 })
      for (let i = 0; i < 12; i++) spawn(s, 0, 'soldier', 14 + (i % 6), 14 + (i >> 2))
      expect(wants(s, bot, undefined as never, 175)).toBe(bot === 'hard')
    }
  })
})
