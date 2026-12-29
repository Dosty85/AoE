import { defaultSettings } from '@shared/match'
import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { applyCommand, Command } from '@shared/sim/step'
import { Commander } from '../client/src/game/commander'
import { emptyGame, putResource } from './helpers'

function field() {
  const s = emptyGame(40)
  spawn(s, 0, 'townCenter', 8, 8)
  const farm = spawn(s, 0, 'farm', 16, 16)
  farm.food = 100
  for (const t of [15, 16, 17]) for (const u of [15, 16, 17]) s.map.tiles[u * 40 + t].farm = true
  const men = [0, 1, 2].map((i) => spawn(s, 0, 'villager', 12 + i, 12))
  return { s, farm, men, ids: men.map((m) => m.id) }
}

describe('víc lidí než polí', () => {
  it('kdo se nevejde, jde na jiné jídlo poblíž', () => {
    const { s, farm, men, ids } = field()
    putResource(s.map, 22, 16, 'food')
    applyCommand(s, { type: 'gather', ids, gx: 16, gy: 16 })
    expect(men.map((m) => m.gather?.farm ?? null)).toEqual([farm.id, null, null])
    expect(men.map((m) => m.task)).toEqual(['gather', 'gather', 'gather'])
  })

  it('když není kam, řekne to hra nahlas', () => {
    const { s, farm, ids } = field()
    const said: string[] = []
    const sent: Command[] = []
    const c = new Commander({ settings: defaultSettings(), state: s, me: 0, command: (x) => void sent.push(x), tick: () => undefined, paused: null, pause: () => undefined }, { refuse: (t) => void said.push(t), confirm: () => undefined, centerOn: () => undefined })
    c.select(ids)
    c.issue({ enemy: null, own: farm, resource: null, ground: { gx: 16, gy: 16 } })
    expect(sent).toMatchObject([{ type: 'gather' }])
    expect(said).toEqual(['Na každém poli pracuje jen jeden, pro další postav nové'])
    c.select([ids[0]])
    c.issue({ enemy: null, own: farm, resource: null, ground: { gx: 16, gy: 16 } })
    expect(said).toHaveLength(1)
  })
})
