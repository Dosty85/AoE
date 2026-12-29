import { describe, expect, it } from 'vitest'
import { runBots } from '@shared/sim/ai'
import { findSite } from '@shared/sim/ai/ground'
import { look } from '@shared/sim/ai/view'
import { defaultSettings } from '@shared/match'
import { GameState, spawn } from '@shared/sim/state'
import { emptyGame, putResource } from './helpers'

const settings = defaultSettings({ players: ['hard', null].map((bot, i) => ({ name: `${i}`, civ: 'britons', color: i, bot: bot as 'hard' | null })) })

/** Základna v hradním věku, která má na hrad. */
function base(): GameState {
  const s = emptyGame(60)
  spawn(s, 0, 'townCenter', 10, 10)
  spawn(s, 1, 'townCenter', 55, 55)
  Object.assign(s.players[0], { age: 'castle', stone: 700, food: 0, wood: 0, gold: 0 })
  for (let i = 0; i < 16; i++) spawn(s, 0, 'villager', 6 + (i % 8), 6 + (i >> 3))
  return s
}

const castles = (s: GameState): number => s.entities.filter((e) => e.owner === 0 && e.kind === 'castle').length

/** Jedno kolo rozhodování bez kroků simulace. */
function decide(s: GameState): void {
  for (let i = 0; i < 20; i++, s.tick++) runBots(s, settings)
}

describe('hrad počítače', () => {
  it('když u základny místo není, postaví ho o kus dál', () => {
    const s = base()
    for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if (x % 4 === 0 && y % 4 === 0 && Math.hypot(x - 10, y - 10) < 17) putResource(s.map, x, y, 'wood')
    for (let i = 0; i < 10; i++) spawn(s, 0, 'soldier', 14 + (i % 5), 14 + Math.floor(i / 5))
    decide(s)
    expect(castles(s)).toBe(1)
  })

  it('pár stromů kolem nevadí, dokud se dají obejít', () => {
    const s = base()
    for (let y = 1; y < 60; y += 6) for (let x = 1; x < 60; x += 6) putResource(s.map, x, y, 'wood')
    const v = look(s, 0, 'hard', () => {})
    expect(findSite(v, 'castle', v.home, 14)).not.toBeNull()
  })

  it('jediný průchod hradem nezahradí', () => {
    const s = base()
    // dvě mýtiny, mezi nimi hrdlo široké pět dlaždic
    for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) if ((x > 20 && x < 32 && Math.abs(y - 10) > 2) || (y > 20 && x < 32)) putResource(s.map, x, y, 'wood')
    const at = findSite(look(s, 0, 'hard', () => {}), 'castle', { x: 26, y: 10 }, 4)
    expect(at).toBeNull()
  })

  it('kámen na hrad neleží, ani když vojsko padlo', () => {
    const s = base()
    decide(s)
    expect(castles(s)).toBe(1)
  })
})
