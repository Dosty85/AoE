import { describe, expect, it } from 'vitest'
import { GameState, isUnit, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { emptyGame, putResource, run } from './helpers'

const closest = (s: GameState): number => {
  const u = s.entities.filter((e) => isUnit(e.kind))
  let min = Infinity
  u.forEach((a, i) => u.slice(i + 1).forEach((b) => (min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y)))))
  return min
}

describe('H-07: rozestupy', () => {
  it('sto vojáků obsadí kolem Town Center aspoň čtyřicet míst', () => {
    const s = emptyGame(48)
    const tc = spawn(s, 1, 'townCenter', 30, 24)
    tc.hp = tc.maxHp = 1e6
    const men = Array.from({ length: 100 }, (_, i) => spawn(s, 0, 'soldier', 5 + (i % 10), 19 + Math.floor(i / 10)))
    for (const e of men) e.hp = 1e6
    applyCommand(s, { type: 'attack', ids: men.map((e) => e.id), targetId: tc.id })
    run(s, 30)
    const places = new Set(men.filter((e) => e.act === 'fight').map((e) => `${Math.round(e.x * 2)},${Math.round(e.y * 2)}`))
    expect(places.size).toBeGreaterThanOrEqual(40)
    expect(closest(s)).toBeGreaterThan(0.4)
  })

  it('jednotky na jedné hromadě se rozestoupí a zůstanou stát', () => {
    const s = emptyGame()
    for (let i = 0; i < 30; i++) spawn(s, 0, 'villager', 10, 10)
    run(s, 20)
    expect(closest(s)).toBeGreaterThan(0.4)
    const before = s.entities.map((e) => [e.x, e.y])
    run(s, 2)
    expect(s.entities.map((e) => [e.x, e.y])).toEqual(before)
  })

  it('pochodující skupina nejde v jednom bodě', () => {
    const s = emptyGame(48)
    const men = Array.from({ length: 30 }, (_, i) => spawn(s, 0, 'soldier', 4 + (i % 6), 4 + Math.floor(i / 6)))
    applyCommand(s, { type: 'move', ids: men.map((e) => e.id), tx: 40, ty: 40 })
    run(s, 10)
    const spots = new Set(men.map((e) => `${Math.round(e.x * 3)},${Math.round(e.y * 3)}`))
    expect(spots.size).toBeGreaterThan(22)
    run(s, 25)
    expect(closest(s)).toBeGreaterThan(0.9)
  })

  it('vesničané u jednoho stromu stojí každý jinde', () => {
    const s = emptyGame()
    putResource(s.map, 10, 10, 'wood', 10000)
    const ids = Array.from({ length: 10 }, (_, i) => spawn(s, 0, 'villager', 2 + i, 4).id)
    applyCommand(s, { type: 'gather', ids, gx: 10, gy: 10 })
    run(s, 6)
    expect(s.entities.every((e) => e.act === 'chop')).toBe(true)
    expect(closest(s)).toBeGreaterThan(0.4)
  })

  it('stejný začátek dá stejný průběh', () => {
    const play = () => {
      const s = emptyGame(40)
      for (const p of [0, 1]) for (let i = 0; i < 25; i++) spawn(s, p, 'soldier', 8 + p * 20, 15)
      applyCommand(s, { type: 'attackMove', ids: s.entities.filter((e) => e.owner === 0).map((e) => e.id), tx: 28, ty: 15 })
      for (let i = 0; i < 400; i++) step(s, 0.05)
      return s.entities.map((e) => [e.id, e.x, e.y, e.hp])
    }
    expect(play()).toEqual(play())
  })
})
