import { describe, expect, it } from 'vitest'
import { Difficulty, MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { answerOffers } from '@shared/sim/botDiplomacy'
import { allied } from '@shared/sim/diplomacy'
import { GameState, spawn } from '@shared/sim/state'
import { Command, applyCommand } from '@shared/sim/step'
import { befriend, freeGame } from './helpers'

const rules = (bots: (Difficulty | null)[]): MatchSettings =>
  defaultSettings({ players: bots.map((bot, i) => ({ name: `${i}`, civ: '', color: i, bot })) })

/** Po čtyřech minutách má hráč 2 velké vojsko, které počítač 0 vidí. */
function threatened(players = 3): GameState {
  const s = freeGame(players)
  s.tick = 4 * 60 * 20
  for (let i = 0; i < 24; i++) spawn(s, 2, 'knight', 20 + (i % 6), 20 + Math.floor(i / 6))
  return s
}

/** Přemýšlení bez kroků simulace, vrátí všechny nabídky. */
function offers(s: GameState, settings: MatchSettings, seconds: number): Extract<Command, { type: 'diplomacy' }>[] {
  const out: Extract<Command, { type: 'diplomacy' }>[] = []
  for (let i = 0; i < seconds * 20; i++, s.tick++) {
    runBots(s, settings, (c) => {
      if (c.type !== 'diplomacy') return
      out.push(c)
      applyCommand(s, c)
    })
    s.offers = s.offers.filter((o) => o.until > s.tick)
  }
  return out
}

describe('počítač nabízí spojenectví', () => {
  it('slabšímu sousedovi proti společnému silnějšímu nepříteli', () => {
    const list = offers(threatened(), rules(['hard', null, null]), 60)
    expect(list).toEqual([{ type: 'diplomacy', player: 0, to: 1, act: 'offer' }])
  })

  it('člověka nabídkami nezahltí', () => {
    const list = offers(threatened(), rules(['hard', null, null]), 30 * 60)
    expect(list.length).toBeGreaterThan(1)
    expect(list.length).toBeLessThanOrEqual(3)
  })

  it('bez silnějšího nepřítele, na začátku, v pevných týmech a jako lehký nic nenabízí', () => {
    const calm = freeGame(3)
    calm.tick = 4 * 60 * 20
    for (let i = 0; i < 24; i++) spawn(calm, 0, 'knight', 20 + (i % 6), 20 + Math.floor(i / 6))
    expect(offers(calm, rules(['hard', null, null]), 60)).toEqual([])
    const early = threatened()
    early.tick = 0
    expect(offers(early, rules(['hard', null, null]), 60)).toEqual([])
    const locked = threatened()
    locked.diplomacy = 'locked'
    expect(offers(locked, rules(['hard', null, null]), 60)).toEqual([])
    expect(offers(threatened(), rules(['easy', null, null]), 60)).toEqual([])
  })

  it('dva počítače se proti jedinému člověku nedomluví, proti počítači ano', () => {
    expect(offers(threatened(), rules(['hard', 'hard', null]), 60)).toEqual([])
    const s = threatened()
    const settings = rules(['hard', 'hard', 'hard'])
    for (let i = 0; i < 60 * 20 && !allied(s, 0, 1); i++, s.tick++) {
      runBots(s, settings, (c) => c.type === 'diplomacy' && applyCommand(s, c))
      answerOffers(s, settings)
    }
    expect(allied(s, 0, 1)).toBe(true)
  })

  it('kdo už proti silnějšímu spojence má, dalšího nehledá', () => {
    const s = threatened(4)
    befriend(s, 0, 1)
    expect(offers(s, rules(['hard', null, null, null]), 60)).toEqual([])
  })
})
