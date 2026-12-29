import { describe, expect, it } from 'vitest'
import { buildBlock, offeredBuildings } from '@shared/sim/availability'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { emptyGame, run } from './helpers'

function game(): GameState {
  const s = emptyGame(40)
  spawn(s, 0, 'townCenter', 3, 3)
  spawn(s, 1, 'townCenter', 36, 36)
  return s
}
const attack = (s: GameState, by: Entity, on: Entity): void => applyCommand(s, { type: 'attack', ids: [by.id], targetId: on.id })

describe('I-10: mnich', () => {
  it('přetáhne jednotku mezi čtvrtou a desátou sekundou a pak minutu nabírá síly', () => {
    const s = game()
    const monk = spawn(s, 0, 'monk', 15, 15)
    const [a, b] = [spawn(s, 1, 'villager', 20, 15), spawn(s, 1, 'villager', 20, 17)]
    a.hp = 10
    attack(s, monk, a)
    run(s, 3.9)
    expect(a.owner).toBe(1)
    run(s, 6.2)
    expect([a.owner, a.hp >= 10, a.task]).toEqual([0, true, 'idle'])
    attack(s, monk, b)
    run(s, 45)
    expect(b.owner).toBe(1)
    run(s, 26)
    expect(b.owner).toBe(0)
  })

  it('na budovy, stroje a jiné mnichy nemá, Golema na čtvrt minuty zastaví', () => {
    const s = game()
    const monk = spawn(s, 0, 'monk', 15, 15)
    for (const k of ['house', 'mangonel', 'monk'] as const) {
      const e = spawn(s, 1, k, 20, 12)
      attack(s, monk, e)
      expect(monk.target, k).toBe(null)
      e.hp = 0
      run(s, 0.1)
    }
    const golem = spawn(s, 1, 'golem', 23, 15)
    attack(s, monk, golem)
    monk.hp = monk.maxHp = 1e6 // Golem by ho umlátil dřív
    run(s, 1)
    for (let i = 0; i < 300 && !golem.stun; i++) run(s, 0.05)
    expect(golem.stun).toBe(15)
    const { x, y } = golem
    applyCommand(s, { type: 'move', ids: [golem.id], tx: 35, ty: 15 })
    run(s, 14)
    expect([golem.owner, golem.x, golem.y]).toEqual([1, x, y])
    run(s, 3)
    expect(golem.x).toBeGreaterThan(x)
  })

  it('léčí zraněné kolem sebe i na rozkaz, stroje a Golema ne', () => {
    const s = game()
    const monk = spawn(s, 0, 'monk', 15, 15)
    const [near, far, golem] = [spawn(s, 0, 'knight', 17, 15), spawn(s, 0, 'knight', 28, 15), spawn(s, 0, 'golem', 15, 17)]
    for (const e of [near, far, golem]) e.hp = 50
    run(s, 20)
    expect([near.hp, far.hp, golem.hp]).toEqual([near.maxHp, 50, 50])
    applyCommand(s, { type: 'assist', ids: [monk.id], buildingId: far.id })
    run(s, 30)
    expect(far.hp).toBe(far.maxHp)
  })
})

describe('I-11: div světa', () => {
  it('kdo ho ubrání pět minut, vyhraje, zboření odpočet zruší', () => {
    const s = game()
    s.players[0].age = 'imperial'
    expect(buildBlock(s, 0, 'wonder')).toEqual({ why: 'civ' })
    expect(offeredBuildings(s, 0)).not.toContain('wonder')
    s.wonders = true
    expect(offeredBuildings(s, 0)).toContain('wonder')
    const first = spawn(s, 0, 'wonder', 15, 15)
    run(s, 100)
    expect(s.wonder).toMatchObject({ player: 0 })
    first.hp = 0
    run(s, 0.1)
    expect(s.wonder).toBe(null)
    spawn(s, 1, 'wonder', 15, 25)
    run(s, 299)
    expect(s.over).toBe(false)
    run(s, 2)
    expect([s.over, s.winners]).toEqual([true, [1]])
  })
})
