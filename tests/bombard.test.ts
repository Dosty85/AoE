import { describe, expect, it } from 'vitest'
import { UNIT_KINDS } from '@shared/data/units'
import { canBombard } from '@shared/sim/bombard'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { parseCommand } from '../server/src/validate'
import { befriend, emptyGame, flood, freeGame, run } from './helpers'

const fire = (s: GameState, e: Entity, tx: number, ty: number, queue?: true): void =>
  applyCommand(s, { type: 'attackGround', ids: [e.id], tx, ty, ...(queue && { queue }) })
const dummy = (s: GameState, x: number, y: number, owner = 1): Entity => {
  const e = spawn(s, owner, 'monk', x, y)
  e.hp = e.maxHp = 1000
  return e
}

describe('útok na zem', () => {
  it('umí ho jen střelci s plošným zásahem', () => {
    expect(UNIT_KINDS.filter(canBombard)).toEqual(['mangonel', 'onager', 'siegeOnager', 'bombardCannon', 'houfnice', 'cannonGalleon'])
  })

  it('dojede na dostřel a střílí na prázdné místo pořád dokola, dokud nedostane stop', () => {
    const s = emptyGame(40)
    const m = spawn(s, 0, 'mangonel', 5, 10)
    fire(s, m, 20, 10)
    run(s, 40)
    expect(m.x).toBeGreaterThan(12)
    expect(m.x).toBeLessThan(17)
    expect([m.task, m.act]).toEqual(['bombard', 'fight'])
    const before = s.nextId
    run(s, 20)
    expect(s.nextId - before).toBeGreaterThanOrEqual(3)
    applyCommand(s, { type: 'stop', ids: [m.id] })
    run(s, 3)
    const after = s.nextId
    run(s, 10)
    expect(s.nextId).toBe(after)
  })

  it('zraní, kdo na místě je, i vlastní, ale palbu nepřeruší nepřítel vedle ani zásah', () => {
    const s = emptyGame(40)
    const m = spawn(s, 0, 'mangonel', 10, 10)
    m.hp = m.maxHp = 500
    const [foe, own, other] = [dummy(s, 16, 10), dummy(s, 16, 10.6, 0), dummy(s, 10, 16)]
    const archer = spawn(s, 1, 'archer', 10, 7)
    archer.hp = archer.maxHp = 1000
    fire(s, m, 16, 10)
    run(s, 14)
    expect([foe.hp < 1000, own.hp < 1000, other.hp]).toEqual([true, true, 1000])
    expect(m.hp).toBeLessThan(500)
    expect([m.task, m.target]).toEqual(['bombard', null])
  })

  it('kanon vlastní ani spojence nezraní', () => {
    const s = freeGame(3)
    befriend(s, 0, 2)
    const c = spawn(s, 0, 'bombardCannon', 10, 20)
    const [foe, friend] = [dummy(s, 20, 20), dummy(s, 20, 20.3, 2)]
    fire(s, c, 20, 20)
    run(s, 6)
    expect([foe.hp < 1000, friend.hp]).toEqual([true, 1000])
  })

  it('na místo moc blízko, mimo mapu nebo s jinou jednotkou se nic nestane', () => {
    const s = emptyGame(40)
    const [m, t] = [spawn(s, 0, 'mangonel', 10, 10), spawn(s, 0, 'trebuchet', 20, 20)]
    fire(s, m, 11, 10)
    expect(m.task).toBe('idle')
    fire(s, m, -5, 10)
    expect(m.task).toBe('idle')
    fire(s, t, 30, 20)
    expect(t.task).toBe('idle')
  })

  it('když čeká další rozkaz, vystřelí jednou a jde dál', () => {
    const s = emptyGame(40)
    const m = spawn(s, 0, 'mangonel', 10, 10)
    fire(s, m, 16, 10)
    fire(s, m, 10, 16, true)
    applyCommand(s, { type: 'move', ids: [m.id], tx: 5, ty: 10, queue: true })
    const shots = new Set<number>()
    for (let i = 0; i < 300; i++) {
      run(s, 0.1)
      for (const shot of s.shots) shots.add(shot.id)
    }
    expect(shots.size).toBe(2)
    expect([Math.round(m.x), Math.round(m.y)]).toEqual([5, 10])
  })

  it('galeona střílí z vody na břeh a kdo se na dostřel nedostane, rozkaz vzdá', () => {
    const s = emptyGame(60)
    flood(s.map, 0, 0, 20, 59)
    const g = spawn(s, 0, 'cannonGalleon', 5, 30)
    const m = spawn(s, 0, 'mangonel', 40, 30)
    const foe = dummy(s, 26, 30)
    fire(s, g, 26, 30)
    fire(s, m, 2, 30)
    run(s, 25)
    expect(foe.hp).toBeLessThan(1000)
    expect(m.task).toBe('idle')
  })

  it('server rozkaz přijme i do fronty a neúplný odmítne', () => {
    const c = { type: 'attackGround', ids: [1], tx: 3, ty: 4 }
    expect(parseCommand(c)).toEqual(c)
    expect(parseCommand({ ...c, queue: true })).toEqual({ ...c, queue: true })
    expect(parseCommand({ ...c, tx: 0.5 })).toBe(null)
  })
})
