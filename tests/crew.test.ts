import { describe, expect, it } from 'vitest'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { applyCommand } from '@shared/sim/step'
import { createEntity, spawn } from '@shared/sim/state'
import { crewOf } from '../client/src/input/selection'
import { emptyGame, putResource } from './helpers'

describe('kolik lidí co těží', () => {
  it('počítá moje vesničany podle suroviny, pole i zvíře je jídlo', () => {
    const s = emptyGame(40)
    spawn(s, 0, 'townCenter', 8, 8)
    putResource(s.map, 14, 8, 'wood')
    putResource(s.map, 8, 14, 'gold')
    const farm = spawn(s, 0, 'farm', 20, 20)
    farm.food = 100
    const men = [0, 1, 2, 3, 4].map((i) => spawn(s, 0, 'villager', 12 + i, 12))
    const foe = spawn(s, 1, 'villager', 13, 9)
    const go = (id: number, gx: number, gy: number): void => applyCommand(s, { type: 'gather', ids: [id], gx, gy })
    go(men[0].id, 14, 8)
    go(men[1].id, 14, 8)
    go(men[2].id, 8, 14)
    go(men[3].id, 20, 20)
    go(foe.id, 14, 8)
    // stejně jako ve hře: klient zná jen to, co mu přijde ve zprávě
    const client = structuredClone(s)
    client.entities = []
    new SnapshotDecoder(0).apply(client, JSON.parse(JSON.stringify(new SnapshotEncoder(0).encode(s))))
    expect(crewOf(client, 0)).toEqual({ wood: 2, food: 1, gold: 1, stone: 0 })
  })

  it('kdo nese poslední náklad z vytěženého místa, počítá se k tomu, co nese', () => {
    const s = emptyGame(40)
    const v = createEntity(1, 0, 'villager', 5, 5)
    Object.assign(v, { task: 'gather', goal: { type: 'gather', gx: 9, gy: 9 }, carry: 5, carryKind: 'stone' })
    s.entities = [v]
    expect(crewOf(s, 0).stone).toBe(1)
  })
})
