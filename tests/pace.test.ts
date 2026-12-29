import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { emptyGame, run } from './helpers'

function troop() {
  const s = emptyGame(60)
  const ram = spawn(s, 0, 'batteringRam', 5, 10)
  const knight = spawn(s, 0, 'knight', 5, 12)
  return { s, ram, knight, ids: [ram.id, knight.id] }
}
const HILL = { tx: 50, ty: 11 }

describe('skupina jde pohromadě', () => {
  for (const type of ['move', 'attackMove', 'patrol'] as const) {
    it(`${type}: rychlejší počká na nejpomalejšího`, () => {
      const { s, ram, knight, ids } = troop()
      applyCommand(s, { type, ids, ...HILL })
      run(s, 5)
      expect(ram.x).toBeGreaterThan(6)
      expect(Math.abs(knight.x - ram.x)).toBeLessThan(2)
    })
  }

  it('sám jde každý svou rychlostí, i když předtím šel ve skupině', () => {
    const { s, ram, knight, ids } = troop()
    applyCommand(s, { type: 'move', ids, ...HILL })
    applyCommand(s, { type: 'move', ids: [knight.id], ...HILL })
    run(s, 5)
    expect(knight.x - ram.x).toBeGreaterThan(4)
  })

  it('drží spolu i na další cestě z fronty', () => {
    const { s, ram, knight, ids } = troop()
    applyCommand(s, { type: 'move', ids, tx: 8, ty: 11 })
    applyCommand(s, { type: 'move', ids, ...HILL, queue: true })
    run(s, 8)
    expect(ram.x).toBeGreaterThan(10)
    expect(Math.abs(knight.x - ram.x)).toBeLessThan(3)
  })

  it('do boje vyrazí každý naplno', () => {
    const { s, knight, ids } = troop()
    applyCommand(s, { type: 'move', ids, ...HILL })
    const foe = spawn(s, 1, 'villager', 30, 12)
    applyCommand(s, { type: 'attack', ids, targetId: foe.id })
    run(s, 3)
    expect(knight.x).toBeGreaterThan(13)
  })
})
