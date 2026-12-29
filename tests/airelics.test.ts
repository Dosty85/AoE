import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { fetchRelics } from '@shared/sim/ai/relics'
import { look } from '@shared/sim/ai/view'
import { RELIC_GOLD, relicsHeld } from '@shared/sim/relics'
import { startFog } from '@shared/sim/sight'
import { GameState, spawn } from '@shared/sim/state'
import { Command, step } from '@shared/sim/step'
import { emptyGame } from './helpers'

function base(): GameState {
  const s = emptyGame(48)
  spawn(s, 0, 'townCenter', 8, 8)
  spawn(s, 0, 'monastery', 14, 8)
  spawn(s, 1, 'townCenter', 42, 42)
  return s
}

const orders = (s: GameState, bot: Difficulty = 'hard'): Command[] => {
  const sent: Command[] = []
  fetchRelics(look(s, 0, bot, (c) => sent.push(c)))
  return sent
}

describe('počítač a relikvie', () => {
  it('pošle mnicha pro relikvii a nechá ji v klášteře vydělávat', () => {
    for (const bot of ['medium', 'hard'] as const) {
      const s = base()
      s.relics = [{ x: 24, y: 10 }]
      spawn(s, 0, 'monk', 12, 12)
      const settings = defaultSettings({ players: [bot, null].map((b, i) => ({ name: `${i}`, civ: 'britons', color: i, bot: b })) })
      for (let i = 0; i < 60 * SIM_HZ; i++) {
        runBots(s, settings)
        step(s, SIM_DT)
      }
      expect(relicsHeld(s, 0), bot).toBe(1)
      expect(s.tallies[0].relicGold).toBeGreaterThan(RELIC_GOLD)
    }
  })

  it('každý mnich jde pro svou, nejdřív pro tu nejbližší', () => {
    const s = base()
    s.relics = [{ x: 30, y: 8 }, { x: 20, y: 8 }]
    const [a, b] = [spawn(s, 0, 'monk', 12, 12), spawn(s, 0, 'monk', 13, 12)]
    const sent = orders(s)
    expect(sent.map((c) => c.type === 'relic' && c.gx).sort()).toEqual([20, 30])
    expect(sent.map((c) => 'ids' in c && c.ids[0]).sort()).toEqual([a.id, b.id])
  })

  it('bez kláštera nebo k nepříteli pod šípy nejde', () => {
    const s = base()
    s.relics = [{ x: 38, y: 40 }]
    spawn(s, 0, 'monk', 12, 12)
    expect(orders(s)).toEqual([])
    s.relics = [{ x: 20, y: 8 }]
    expect(orders(s)).toHaveLength(1)
    spawn(s, 1, 'knight', 22, 9)
    expect(orders(s)).toEqual([])
    const none = base()
    none.entities = none.entities.filter((e) => e.kind !== 'monastery')
    none.relics = [{ x: 20, y: 8 }]
    spawn(none, 0, 'monk', 12, 12)
    expect(orders(none)).toEqual([])
  })

  it('o relikvii, kterou neviděl, neví', () => {
    const s = base()
    s.relics = [{ x: 24, y: 20 }]
    spawn(s, 0, 'monk', 12, 12)
    startFog(s, 'explored')
    expect(orders(s)).toEqual([])
    s.fog!.relics = [[{ x: 24, y: 20 }], []]
    expect(orders(s)).toHaveLength(1)
  })
})
