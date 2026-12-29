import { describe, expect, it } from 'vitest'
import { goalOf } from '@shared/sim/plan'
import { Entity, GameState, entityById, footprintDist, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { authorize } from '../server/src/authorize'
import { parseCommand } from '../server/src/validate'
import { befriend, emptyGame, freeGame, run } from './helpers'

const guard = (s: GameState, by: Entity, on: Entity, queue?: true): void => applyCommand(s, { type: 'guard', ids: [by.id], targetId: on.id, ...(queue && { queue }) })
const near = (a: Entity, b: Entity): number => footprintDist(b, a.x, a.y)

describe('doprovod', () => {
  it('drží se u jednotky, i když odejde, a pak u ní stojí', () => {
    const s = emptyGame(40)
    const [m, ward] = [spawn(s, 0, 'soldier', 5, 5), spawn(s, 0, 'villager', 12, 5)]
    guard(s, m, ward)
    run(s, 5)
    expect(near(m, ward)).toBeLessThan(3)
    applyCommand(s, { type: 'move', ids: [ward.id], tx: 30, ty: 25 })
    run(s, 20)
    expect([near(ward, { ...ward, x: 30, y: 25 }) < 1, near(m, ward) < 3, m.task]).toEqual([true, true, 'guard'])
    expect(m.path).toEqual([])
  })

  it('pustí se do toho, kdo na chráněného sáhne, a vrátí se', () => {
    const s = emptyGame(40)
    const [m, ward] = [spawn(s, 0, 'champion', 8, 10), spawn(s, 0, 'monk', 10, 10)]
    ward.hp = ward.maxHp = 500
    guard(s, m, ward)
    const foe = spawn(s, 1, 'archer', 14, 10)
    run(s, 15)
    expect(entityById(s, foe.id)).toBe(undefined)
    run(s, 4)
    expect([m.task, near(m, ward) < 3]).toEqual(['guard', true])
  })

  it('hlídá i budovu a spojence, nepřítele a zvíře ne', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    const m = spawn(s, 0, 'soldier', 20, 20)
    const [house, ally, foe, sheep] = [spawn(s, 0, 'house', 28, 20), spawn(s, 1, 'soldier', 20, 28), spawn(s, 2, 'house', 12, 20), spawn(s, 0, 'sheep', 20, 12)]
    const may = (o: Entity) => authorize(s, { type: 'guard', ids: [m.id], targetId: o.id }, 0) !== null
    expect([house, ally, foe, sheep].map(may)).toEqual([true, true, false, false])
    guard(s, m, house)
    run(s, 6)
    expect([m.task, near(m, house) < 3]).toEqual(['guard', true])
    expect(goalOf(m)).toEqual({ type: 'guard', targetId: house.id })
  })

  it('když chráněný padne nebo se schová, zůstane stát', () => {
    const s = emptyGame(40)
    const tc = spawn(s, 0, 'townCenter', 20, 20)
    const [m, ward] = [spawn(s, 0, 'soldier', 5, 5), spawn(s, 0, 'villager', 16, 20)]
    guard(s, m, m)
    expect(m.task).toBe('idle')
    guard(s, m, ward)
    applyCommand(s, { type: 'garrison', ids: [ward.id], targetId: tc.id })
    run(s, 5)
    expect([tc.garrison.length, m.task, m.site]).toEqual([1, 'idle', null])
  })

  it('postoj platí i tady: kdo neútočí, jen chodí s ním', () => {
    const s = emptyGame(40)
    const [m, ward] = [spawn(s, 0, 'champion', 8, 10), spawn(s, 0, 'monk', 10, 10)]
    ward.hp = ward.maxHp = 500
    applyCommand(s, { type: 'stance', ids: [m.id], stance: 'passive' })
    guard(s, m, ward)
    const foe = spawn(s, 1, 'archer', 14, 10)
    run(s, 8)
    expect([foe.hp, near(m, ward) < 3]).toEqual([foe.maxHp, true])
  })

  it('s dalším rozkazem ve frontě dojde k chráněnému a pokračuje', () => {
    const s = emptyGame(40)
    const [m, ward] = [spawn(s, 0, 'soldier', 5, 5), spawn(s, 0, 'villager', 12, 5)]
    guard(s, m, ward)
    applyCommand(s, { type: 'move', ids: [m.id], tx: 12, ty: 20, queue: true })
    run(s, 15)
    expect([Math.round(m.x), Math.round(m.y), m.task]).toEqual([12, 20, 'idle'])
  })

  it('server ověří tvar', () => {
    const cmd = { type: 'guard', ids: [1], targetId: 2 }
    expect(parseCommand({ ...cmd, queue: true })).toEqual({ ...cmd, queue: true })
    expect(parseCommand({ ...cmd, targetId: '2' })).toBe(null)
  })
})
