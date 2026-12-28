import { describe, expect, it } from 'vitest'
import { isUnit } from '@shared/sim/state'
import { tileAt } from '@shared/types'
import { LocalDriver } from '../client/src/game/driver'
import { newMatch } from './helpers'

describe.each([
  ['multiplayer', () => newMatch()],
  ['hra na tomto PC', () => new LocalDriver().state],
])('začátek hry: %s', (_, make) => {
  it('budovy se nepřekrývají a nestojí ve vodě ani na zdroji', () => {
    const s = make()
    const used = new Set<string>()
    for (const b of s.entities.filter((e) => !isUnit(e.kind))) {
      for (let y = b.y - b.radius; y <= b.y + b.radius; y++) {
        for (let x = b.x - b.radius; x <= b.x + b.radius; x++) {
          const t = tileAt(s.map, x, y)
          expect(t).toMatchObject({ terrain: expect.not.stringMatching('water'), resource: null, blocked: true })
          expect(used.has(`${x},${y}`)).toBe(false)
          used.add(`${x},${y}`)
        }
      }
    }
  })

  it('jednotky stojí na volném místě', () => {
    const s = make()
    for (const u of s.entities.filter((e) => isUnit(e.kind))) expect(tileAt(s.map, u.x, u.y)!.blocked).toBe(false)
  })

  it('kasárna zabírají 3×3 dlaždice', () => {
    expect(make().entities.find((e) => e.kind === 'barracks')!.radius).toBe(1)
  })
})
