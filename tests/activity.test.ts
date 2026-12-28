import { describe, expect, it } from 'vitest'
import { snapEntity } from '@shared/protocol'
import { facing } from '@shared/sim/activity'
import { spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { emptyGame, putResource, run } from './helpers'

describe('směr pohledu', () => {
  it('jde po směru hodin od pohledu dolů po obrazovce', () => {
    const dirs: [number, number][] = [[1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0]]
    expect(dirs.map(([x, y]) => facing(x, y))).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
  })
})

describe('co jednotka dělá', () => {
  it('jde a kouká dopředu, po příchodu stojí stejným směrem', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    applyCommand(s, { type: 'move', ids: [v.id], tx: 9, ty: 5 })
    run(s, 0.5)
    expect([v.act, v.face]).toEqual(['walk', 7])
    run(s, 5)
    expect([v.act, v.face]).toEqual(['idle', 7])
  })

  it.each([['wood', 'chop'], ['gold', 'mine'], ['food', 'forage']] as const)('u zdroje %s dělá %s čelem k němu', (kind, act) => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 5, 5)
    putResource(s.map, 5, 6, kind)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 5, gy: 6 })
    run(s, 1)
    expect([v.act, v.face]).toEqual([act, 1])
  })

  it('bojuje čelem k nepříteli a klient se to dozví', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'soldier', 5, 5)
    const b = spawn(s, 1, 'villager', 4, 5)
    applyCommand(s, { type: 'attack', ids: [a.id], targetId: b.id })
    run(s, 0.2)
    expect(snapEntity(a)).toMatchObject({ act: 'fight', face: 3 })
  })
})
