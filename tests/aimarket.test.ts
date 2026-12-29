import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { barter, spend } from '@shared/sim/ai/production'
import { memoryOf } from '@shared/sim/ai/memory'
import { isFighter } from '@shared/sim/ai/roles'
import { stalled } from '@shared/sim/ai/sources'
import { look } from '@shared/sim/ai/view'
import { GameState, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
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

describe('počítač a vzdálený les', () => {
  it('za posledním stromem na druhém konci mapy nečeká a dřevo koupí', () => {
    const s = emptyGame(60)
    spawn(s, 0, 'townCenter', 5, 5)
    spawn(s, 0, 'market', 14, 5)
    putResource(s.map, 55, 55, 'wood', 100)
    Object.assign(s.players[0], { age: 'feudal', food: 4600, wood: 16, gold: 160 })
    trade(s, 60)
    expect(s.players[0].wood).toBeGreaterThanOrEqual(125)
  })
})

describe('počítač s hromadou, která leží', () => {
  it('když zlato došlo, prodává přebytek jídla, i když mu ještě pár zlatých zbylo', () => {
    const s = broke({ food: 9000, wood: 600, gold: 110 })
    trade(s, 20)
    expect(s.players[0].gold).toBeGreaterThan(300)
  })

  it('dokud je kde zlato těžit, neprodává', () => {
    const s = broke({ food: 9000, wood: 600, gold: 110 })
    putResource(s.map, 9, 12, 'gold', 5000)
    trade(s, 20)
    expect(s.players[0].gold).toBe(110)
  })

  it.each([['hard', true], ['easy', false]] as const)('když na vybraného vojáka chybí zlato, cvičí z přebytku jiného, lehký zůstává u jednoho druhu (%s)', (bot, other) => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 5, 5)
    for (const x of [14, 20, 26]) spawn(s, 0, 'house', x, 20)
    spawn(s, 0, 'barracks', 5, 14)
    for (let i = 0; i < 16; i++) spawn(s, 0, 'villager', 10 + i, 10)
    Object.assign(s.players[0], { age: 'feudal', food: 5000, wood: 5000, gold: 110, stone: 0 })
    const sent: Command[] = []
    const v = look(s, 0, bot, (c) => sent.push(c))
    v.mem.choice = { main: 'soldier', second: null, at: s.tick }
    spend(v, [{ cost: { gold: 500 }, run: () => true }], false) // na výzkum si šetří všechno zlato
    expect(sent.some((c) => c.type === 'train' && c.unit === 'spearman')).toBe(other)
  })
})

describe('počítač bez zásob', () => {
  /** Sedláci stojí na vyčerpaných polích, dřevo na osetí není a nikde neroste. */
  function barren(farmFood: number, goods: Partial<Record<'food' | 'wood' | 'gold' | 'stone', number>>): GameState {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 5, 5)
    spawn(s, 0, 'barracks', 5, 14)
    for (const i of [0, 1, 2, 3]) {
      const farm = spawn(s, 0, 'farm', 10 + i * 3, 5)
      farm.food = farmFood
      const w = spawn(s, 0, 'villager', farm.x, farm.y)
      applyCommand(s, { type: 'gather', ids: [w.id], gx: farm.x, gy: farm.y })
    }
    spawn(s, 1, 'townCenter', 34, 34)
    Object.assign(s.players[0], { food: 0, wood: 0, gold: 0, stone: 0, ...goods })
    s.tick = 15 * 60 * SIM_HZ
    return s
  }
  function run(s: GameState, seconds: number, each?: () => void): void {
    const base = defaultSettings()
    const settings = { ...base, players: [{ ...base.players[0], bot: 'hard' as const }, { ...base.players[0], bot: null }] }
    for (let i = 0; i < seconds * SIM_HZ && !s.over; i++) {
      runBots(s, settings)
      step(s, SIM_DT)
      each?.()
    }
  }

  it('sedláci na prázdných polích nejsou práce: po chvíli jde na poslední útok', () => {
    const s = barren(0, { food: 100, gold: 40 })
    spawn(s, 0, 'villager', 8, 9) // plno, na vojáka má, ale není pro něj místo
    run(s, 300)
    expect(memoryOf(s, 0).sent).toBeGreaterThan(0)
  })

  it.each([[0, true], [3000, false]])('pozná, že se nic netěží (jídlo na poli: %s)', (food, still) => {
    const s = barren(food, {})
    run(s, 90)
    expect(stalled(look(s, 0, 'hard', () => {}))).toBe(still)
  })

  it('pár sedláků třicet lidí neuživí: i tak jde na poslední útok', () => {
    const s = barren(3000, { food: 3000, gold: 3000 })
    for (let i = 0; i < 26; i++) spawn(s, 0, 'villager', 8 + (i % 13), 9 + Math.floor(i / 13))
    run(s, 90)
    expect(memoryOf(s, 0).sent).toBe(1) // s vesničany na poslední útok
  })

  it('co zbylo ve skladu, dá do vojáků, i když by radši jiné', () => {
    const s = barren(0, {})
    spawn(s, 0, 'house', 20, 14)
    run(s, 70)
    Object.assign(s.players[0], { food: 130, gold: 45 })
    let men = 0
    run(s, 60, () => (men = Math.max(men, s.entities.filter((e) => e.owner === 0 && isFighter(e.kind)).length)))
    expect(men).toBeGreaterThanOrEqual(2)
  })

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
