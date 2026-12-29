import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { routes } from '../client/src/input/route'
import { emptyGame } from './helpers'

describe('trasa vybraných jednotek', () => {
  it('praporky stojí na tom, co se plní, i na všem ve frontě, čáry vedou popořadě', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    const foe = spawn(s, 1, 'house', 12, 12)
    m.goal = { type: 'move', tx: 8, ty: 2 }
    m.plan = [{ type: 'attack', targetId: foe.id }, { type: 'move', tx: 2, ty: 12 }]
    expect(routes(s, [m])).toEqual({
      flags: [{ x: 8, y: 2 }, { x: 12, y: 12 }, { x: 2, y: 12 }],
      lines: [[{ x: 2, y: 2 }, { x: 8, y: 2 }], [{ x: 8, y: 2 }, { x: 12, y: 12 }], [{ x: 12, y: 12 }, { x: 2, y: 12 }]],
    })
  })

  it('skupina má na každém místě jeden praporek, i když jde každý na svou dlaždici', () => {
    const s = emptyGame()
    const men = [0, 1, 2, 3].map((i) => spawn(s, 0, 'soldier', 2 + i, 2))
    men.forEach((m, i) => {
      m.goal = { type: 'move', tx: 10 + (i % 2), ty: 10 + (i >> 1) }
      m.plan = [{ type: 'move', tx: 3, ty: 15 }]
    })
    const { flags, lines } = routes(s, men)
    expect(flags).toEqual([{ x: 10.5, y: 10.5 }, { x: 3, y: 15 }])
    expect(lines).toHaveLength(5)
  })

  it('kdo jde jinam, má praporek svůj, a cíl, o kterém hráč už neví, se nekreslí', () => {
    const s = emptyGame()
    const [a, b] = [spawn(s, 0, 'soldier', 2, 2), spawn(s, 0, 'soldier', 3, 2)]
    a.goal = { type: 'move', tx: 18, ty: 2 }
    b.goal = { type: 'move', tx: 2, ty: 18 }
    b.plan = [{ type: 'attack', targetId: 999 }]
    expect(routes(s, [a, b]).flags).toEqual([{ x: 18, y: 2 }, { x: 2, y: 18 }])
    expect(routes(s, [spawn(s, 0, 'house', 9, 9)])).toEqual({ flags: [], lines: [] })
  })
})
