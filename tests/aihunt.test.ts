import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { Difficulty, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { wishes } from '@shared/sim/ai/plan'
import { look } from '@shared/sim/ai/view'
import { startFog } from '@shared/sim/sight'
import { GameState, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { emptyGame } from './helpers'

function base(): GameState {
  const s = emptyGame(48)
  spawn(s, 0, 'townCenter', 8, 8)
  spawn(s, 1, 'townCenter', 42, 42)
  for (let i = 0; i < 6; i++) spawn(s, 0, 'villager', 11, 5 + i)
  Object.assign(s.players[0], { food: 0, wood: 0, gold: 0, stone: 0 })
  return s
}

function play(s: GameState, bot: Difficulty, seconds: number): Command[] {
  const set = defaultSettings()
  const settings = { ...set, players: [{ ...set.players[0], bot }, { ...set.players[0], bot: null }] }
  const sent: Command[] = []
  for (let i = 0; i < seconds * SIM_HZ; i++) {
    runBots(s, settings, (c) => {
      sent.push(c)
      applyCommand(s, c)
    })
    step(s, SIM_DT)
  }
  return sent
}

const herd = (s: GameState, x: number, y: number) => [0, 1, 2, 3].map((i) => spawn(s, -1, 'deer', x + (i % 2), y + (i >> 1)))
/** Kolik mlýnů by teď postavil u stáda. */
function mills(s: GameState, bot: Difficulty): number {
  let n = 0
  for (const w of wishes(look(s, 0, bot, (c) => (n += +(c.type === 'build' && c.kind === 'mill' && c.gx > 16))))) w.run()
  return n
}

describe('počítač na lovu', () => {
  it.each([['hard', true], ['medium', true], ['easy', false], ['beginner', false]] as const)('srny u skladu loví jen střední a těžký (%s)', (bot, hunts) => {
    const s = base()
    const deer = herd(s, 14, 8)
    play(s, bot, 40)
    expect(deer.some((d) => d.hp <= 0)).toBe(hunts)
    expect(s.tallies[0].gathered.food > 0).toBe(hunts)
  })

  it('ke stádu dál od základny postaví mlýn a pamatuje si, kde ho viděl', () => {
    const s = base()
    for (let i = 0; i < 8; i++) spawn(s, 0, 'villager', 12, 3 + i)
    s.players[0].wood = 400
    herd(s, 22, 8)
    const eye = spawn(s, 0, 'scoutCavalry', 17, 8)
    startFog(s, 'hidden')
    play(s, 'hard', 2)
    s.entities = s.entities.filter((e) => e !== eye)
    play(s, 'hard', 25)
    expect(s.entities.some((e) => e.kind === 'mill' && Math.hypot(e.x - 22, e.y - 8) < 7)).toBe(true)
  })

  it('kance zabijí vojáci, ne vesničan, a vesničané ho pak snědí', () => {
    const s = base()
    const boar = spawn(s, -1, 'boar', 15, 8)
    play(s, 'hard', 15)
    expect(boar.hp).toBe(75)
    for (let i = 0; i < 6; i++) spawn(s, 0, 'archer', 12, 11 + (i % 3))
    play(s, 'hard', 45)
    expect(boar.hp).toBeLessThanOrEqual(0)
    expect(s.tallies[0].gathered.food).toBeGreaterThan(0)
    expect(s.entities.filter((e) => e.owner === 0 && e.kind === 'villager').length).toBeGreaterThanOrEqual(6)
  })

  it('o zvěři, kterou neviděl, neví', () => {
    const s = base()
    s.players[0].wood = 400
    for (let i = 0; i < 8; i++) spawn(s, 0, 'villager', 12, 3 + i)
    herd(s, 22, 8)
    startFog(s, 'hidden')
    expect(mills(s, 'hard')).toBe(0)
    spawn(s, 0, 'scoutCavalry', 17, 8)
    startFog(s, 'hidden')
    s.tick++
    expect(mills(s, 'hard')).toBe(1)
    expect(mills(s, 'easy')).toBe(0)
  })
})
