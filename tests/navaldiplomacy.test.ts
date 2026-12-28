import { describe, expect, it } from 'vitest'
import { authorize } from '../server/src/authorize'
import { Entity, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/commands'
import { befriend, flood, freeGame, run } from './helpers'

/** Spojenci 0 a 1, nepřítel 2, uprostřed moře. */
function scene() {
  const s = freeGame(3)
  flood(s.map, 8, 8, 30, 30)
  befriend(s, 0, 1)
  return s
}

describe('lodě, zvířata a spojenci', () => {
  it('galéra nestřílí na spojence, na nepřítele ano', () => {
    const s = scene()
    spawn(s, 0, 'galley', 15, 15)
    const friend = spawn(s, 1, 'fishingShip', 17, 15)
    const foe = spawn(s, 2, 'fishingShip', 15, 18)
    run(s, 8)
    expect(friend.hp).toBe(friend.maxHp)
    expect(foe.hp).toBeLessThan(foe.maxHp)
  })

  it('spojencovu ovci nejde zabít, vlastní a divokou zvěř ano', () => {
    const s = scene()
    const v = spawn(s, 0, 'villager', 5, 6)
    const may = (e: Entity) => authorize(s, { type: 'attack', ids: [v.id], targetId: e.id }, 0) !== null
    const theirs = spawn(s, 1, 'sheep', 6, 6)
    expect([may(theirs), may(spawn(s, 0, 'sheep', 6, 5)), may(spawn(s, -1, 'deer', 5, 7))]).toEqual([false, true, true])
    applyCommand(s, { type: 'attack', ids: [v.id], targetId: theirs.id })
    expect(v.task).toBe('idle')
  })

  it('ovce není vojsko a rybářská loď pracuje', () => {
    const s = scene()
    spawn(s, 0, 'sheep', 6, 6)
    const boat = spawn(s, 0, 'fishingShip', 12, 12)
    Object.assign(s.map.tiles[12 * s.map.size + 13], { resource: 'food', amount: 200 })
    applyCommand(s, { type: 'gather', ids: [boat.id], gx: 13, gy: 12 })
    run(s, 5)
    expect(s.tallies[0].army).toBe(0)
    expect(s.tallies[0].worked).toBeGreaterThan(1)
  })

  it('kdo se utopí s lodí, počítá se jako ztráta', () => {
    const s = scene()
    const ship = spawn(s, 2, 'transportShip', 20, 20)
    ship.garrison = [spawn(s, 2, 'soldier', 4, 4), spawn(s, 2, 'villager', 4, 5)]
    s.entities = s.entities.filter((e) => !ship.garrison.includes(e))
    Object.assign(ship, { hp: 0, hurtBy: 0 })
    run(s, 0.1)
    expect(s.tallies[2].losses).toBe(3)
    expect(s.tallies[0]).toMatchObject({ kills: 3, villagersKilled: 1 })
  })
})
