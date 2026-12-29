import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { UNITS, UnitKind } from '@shared/data/units'
import { applyCommand } from '@shared/sim/step'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { series } from './battle'
import { PAIRS } from './counters'
import { emptyGame, run } from './helpers'

describe('protijednotky za stejnou cenu', () => {
  it.each(PAIRS)('%s: %s porazí %s', (age, a, b) => {
    const small = series(a, b, { age, budget: 700 }, 5)
    const big = series(a, b, { age, budget: 2100 }, 1, 6)
    expect((small.wins * 5 + big.wins) / 6).toBeGreaterThan(0.6)
  })

  it('nikdo z běžných jednotek neporáží všechny ostatní', () => {
    const lines: UnitKind[] = ['longSwordsman', 'pikeman', 'crossbowman', 'eliteSkirmisher', 'knight', 'lightCavalry', 'camelRider', 'mangonel']
    for (const a of lines) {
      const beaten = lines.filter((b) => b !== a && series(a, b, { age: 'castle', budget: 700 }, 2, 50).wins > 0.5)
      expect(beaten.length, `${a} poráží ${beaten.join(', ')}`).toBeLessThan(lines.length - 1)
    }
  })
})

describe('obléhací stroje', () => {
  /** Za kolik sekund skupina za 960 surovin zbourá Town Center. */
  function siege(kind: UnitKind, n: number): number {
    const s = emptyGame(40)
    const target = spawn(s, 1, 'townCenter', 20, 20)
    const men = Array.from({ length: n }, (_, i) => spawn(s, 0, kind, 10 + (i % 4), 14 + (i >> 2) * 2))
    applyCommand(s, { type: 'attack', ids: men.map((e) => e.id), targetId: target.id })
    while (target.hp > 0 && s.tick < 180 * SIM_HZ) run(s, 1)
    return target.hp > 0 ? Infinity : s.tick / SIM_HZ
  }

  it('beranidla zbourají Town Center rychleji než stejně drazí pěšáci', () => {
    const cost = (k: UnitKind): number => Object.values(UNITS[k].cost).reduce((a, b) => a + b, 0)
    const time = (k: UnitKind): number => siege(k, Math.round(960 / cost(k)))
    expect(time('batteringRam')).toBeLessThan(time('longSwordsman') * 0.8)
    expect(time('batteringRam')).toBeLessThan(time('crossbowman') / 3)
  })
})

describe('střelec couvá', () => {
  function duel(foe: UnitKind, order: (s: GameState, archer: Entity, foe: Entity) => void): { s: GameState; archer: Entity } {
    const s = emptyGame(40)
    const [archer, man] = [spawn(s, 0, 'archer', 20, 20), spawn(s, 1, foe, 26, 20)]
    archer.hp = archer.maxHp = man.hp = man.maxHp = 1000
    order(s, archer, man)
    return { s, archer }
  }
  const charge = (s: GameState, archer: Entity, man: Entity): void => applyCommand(s, { type: 'attack', ids: [man.id], targetId: archer.id })

  it('před mečem ustupuje mezi ranami, ale jen kousek od místa, kde boj začal', () => {
    const { s, archer } = duel('manAtArms', charge)
    run(s, 4)
    expect(archer.x).toBeLessThan(19)
    run(s, 30)
    expect(Math.hypot(archer.x - 20, archer.y - 20)).toBeLessThan(11)
    expect(archer.hp).toBeLessThan(1000)
  })

  it('na rozkaz hráče stojí a střílí', () => {
    const { s, archer } = duel('manAtArms', (s, archer, man) => {
      charge(s, archer, man)
      applyCommand(s, { type: 'attack', ids: [archer.id], targetId: man.id })
    })
    run(s, 6)
    expect(archer.x).toBeGreaterThan(19)
  })

  it('před střelcem neustupuje', () => {
    const { s, archer } = duel('archer', charge)
    run(s, 6)
    expect(archer.x).toBeGreaterThan(19)
  })
})
