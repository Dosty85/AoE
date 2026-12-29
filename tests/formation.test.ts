import { describe, expect, it } from 'vitest'
import { UnitKind } from '@shared/data/units'
import { FORMATIONS, Formation, canForm, formUp } from '@shared/sim/formation'
import { Entity, GameState, Vec, createEntity, createState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { parseCommand } from '../server/src/validate'
import { emptyGame, flood, run } from './helpers'

const SHAPES = FORMATIONS.filter((f) => f !== 'none')
const army = (s: GameState, kinds: [UnitKind, number][], x = 8, y = 20): Entity[] => {
  const all: Entity[] = []
  for (const [kind, n] of kinds) for (let i = 0; i < n; i++, all.length) all.push(spawn(s, 0, kind, x + (all.length % 4), y + Math.floor(all.length / 4)))
  return all
}
const ids = (all: Entity[]): number[] => all.map((e) => e.id)
const form = (s: GameState, all: Entity[], formation: Formation): void => applyCommand(s, { type: 'formation', ids: ids(all), formation })
const go = (s: GameState, all: Entity[], tx: number, ty: number, queue?: true): void => applyCommand(s, { type: 'move', ids: ids(all), tx, ty, ...(queue && { queue }) })
const tile = (e: Vec): string => `${Math.round(e.x)},${Math.round(e.y)}`
const mean = (all: Entity[], k: 'x' | 'y'): number => all.reduce((sum, e) => sum + e[k], 0) / all.length
/** Kolik vojáků nejvýš zasáhne jeden kámen o poloměru 1. */
const mostHit = (all: Entity[]): number => Math.max(...all.map((a) => all.filter((b) => Math.hypot(a.x - b.x, a.y - b.y) <= 1.05).length))

describe('formace', () => {
  it('tvar dá každému jeho vlastní dlaždici ve všech směrech a počtech', () => {
    for (const f of SHAPES)
      for (let face = 0; face < 8; face++)
        for (const n of [2, 3, 5, 12, 40, 200]) {
          const all = Array.from({ length: n }, (_, i) => createEntity(i + 1, 0, i % 3 ? 'soldier' : 'archer', i % 9, Math.floor(i / 9)))
          const spots = [...formUp(all, f, face, { x: 60, y: 60 }).values()]
          expect(new Set(spots.map(tile)).size, `${f} ${face} ${n}`).toBe(n)
          expect(spots.every((p) => Number.isInteger(p.x) && Number.isInteger(p.y))).toBe(true)
          const c = { x: spots.reduce((a, p) => a + p.x, 0) / n, y: spots.reduce((a, p) => a + p.y, 0) / n }
          expect(Math.hypot(c.x - 60, c.y - 60), `střed ${f} ${face} ${n}`).toBeLessThan(2)
        }
  })

  it('v řadě jsou odolní vpředu, střelci za nimi a stroje vzadu, rovně i šikmo', () => {
    for (const [tx, ty] of [[30, 21], [28, 40]]) {
      const s = emptyGame(50)
      const all = army(s, [['mangonel', 2], ['archer', 8], ['soldier', 8]])
      const from = { x: mean(all, 'x'), y: mean(all, 'y') }
      form(s, all, 'line')
      run(s, 5)
      go(s, all, tx, ty)
      run(s, 90)
      const len = Math.hypot(tx - from.x, ty - from.y)
      const ahead = (k: UnitKind): number => {
        const g = all.filter((e) => e.kind === k)
        return (mean(g, 'x') * (tx - from.x) + mean(g, 'y') * (ty - from.y)) / len
      }
      expect(all.every((e) => !e.path.length)).toBe(true)
      expect(ahead('soldier')).toBeGreaterThan(ahead('archer') + 0.6)
      expect(ahead('archer')).toBeGreaterThan(ahead('mangonel') + 0.4)
      expect(new Set(all.map((e) => e.face)).size).toBe(1)
    }
  })

  it('čtverec má slabší uvnitř', () => {
    const s = emptyGame(50)
    const all = army(s, [['archer', 4], ['soldier', 12]])
    form(s, all, 'box')
    go(s, all, 30, 21)
    run(s, 60)
    const far = (k: UnitKind): number => Math.min(...all.filter((e) => e.kind === k).map((e) => Math.max(Math.abs(e.x - mean(all, 'x')), Math.abs(e.y - mean(all, 'y')))))
    expect(far('soldier')).toBeGreaterThan(1.3)
    expect(Math.max(...all.filter((e) => e.kind === 'archer').map((e) => Math.max(Math.abs(e.x - mean(all, 'x')), Math.abs(e.y - mean(all, 'y')))))).toBeLessThan(0.7)
  })

  it('v rozestupu zasáhne jeden kámen méně vojáků, křídla mají mezeru uprostřed', () => {
    const arrive = (f: Formation): Entity[] => {
      const s = emptyGame(60)
      const all = army(s, [['soldier', 20]])
      form(s, all, f)
      go(s, all, 40, 22)
      run(s, 60)
      return all
    }
    expect(mostHit(arrive('staggered'))).toBe(1)
    expect(mostHit(arrive('line'))).toBeGreaterThan(3)
    const ys = arrive('flank').map((e) => e.y).sort((a, b) => a - b)
    expect(ys[10] - ys[9]).toBeGreaterThan(3)
  })

  it('klik na formaci srovná stojící hned, druhý ji jen zruší', () => {
    const s = emptyGame(40)
    const all = army(s, [['soldier', 9]])
    const before = { x: mean(all, 'x'), y: mean(all, 'y') }
    form(s, all, 'staggered')
    run(s, 10)
    expect(mostHit(all)).toBe(1)
    expect(Math.hypot(mean(all, 'x') - before.x, mean(all, 'y') - before.y)).toBeLessThan(1.5)
    const at = all.map(tile)
    form(s, all, 'none')
    run(s, 3)
    expect(all.map(tile)).toEqual(at)
    expect(all.every((e) => e.formation === 'none')).toBe(true)
  })

  it('kdo má místo ve vodě, postaví se vedle a každý má svou dlaždici', () => {
    const s = emptyGame(40)
    flood(s.map, 24, 0, 39, 39)
    const all = army(s, [['soldier', 16]])
    form(s, all, 'line')
    go(s, all, 23, 20)
    run(s, 60)
    expect(new Set(all.map(tile)).size).toBe(16)
    expect(all.every((e) => !e.path.length && Math.round(e.x) < 24)).toBe(true)
  })

  it('platí i pro útok za pochodu a pro rozkazy zařazené se Shiftem', () => {
    const s = emptyGame(60)
    const all = army(s, [['soldier', 12]])
    form(s, all, 'staggered')
    applyCommand(s, { type: 'attackMove', ids: ids(all), tx: 25, ty: 20 })
    run(s, 40)
    expect(mostHit(all)).toBe(1)
    go(s, all, 35, 20)
    go(s, all, 35, 40, true)
    run(s, 80)
    expect(all.every((e) => !e.plan.length && !e.path.length)).toBe(true)
    expect(mostHit(all)).toBe(1)
    expect(Math.hypot(mean(all, 'x') - 35, mean(all, 'y') - 40)).toBeLessThan(2)
  })

  it('lodě a vesničané formaci nemají, smíšené skupině velí většina', () => {
    expect((['soldier', 'monk', 'mangonel', 'villager', 'galley', 'sheep'] as const).map(canForm)).toEqual([true, true, true, false, false, false])
    const s = emptyGame(40)
    const all = army(s, [['soldier', 8], ['villager', 1]])
    form(s, all, 'staggered')
    expect(all[8].formation).toBe('none')
    all[0].formation = 'none'
    go(s, all, 25, 20)
    run(s, 40)
    expect(mostHit(all)).toBe(1)
  })

  it('bez formace jdou jako dřív a nikam se neotáčejí', () => {
    const s = emptyGame(40)
    const all = army(s, [['soldier', 9]])
    go(s, all, 25, 20)
    expect(all.every((e) => e.front === null)).toBe(true)
    run(s, 40)
    expect(mostHit(all)).toBeGreaterThan(3)
  })

  it('server ji přijme jen známou a bez fronty, soupeř ji nevidí', () => {
    expect(parseCommand({ type: 'formation', ids: [1], formation: 'box' })).toEqual({ type: 'formation', ids: [1], formation: 'box' })
    expect(parseCommand({ type: 'formation', ids: [1], formation: 'kruh' })).toBe(null)
    expect(parseCommand({ type: 'formation', ids: [1], formation: 'box', queue: true })).toBe(null)
    const s = emptyGame()
    const [m] = army(s, [['soldier', 2]], 5, 5)
    form(s, [m], 'flank')
    const seenBy = (p: number): Formation => {
      const view = createState(structuredClone(s.map))
      new SnapshotDecoder(p).apply(view, JSON.parse(JSON.stringify(new SnapshotEncoder(p).encode(s))))
      return view.entities.find((e) => e.id === m.id)!.formation
    }
    expect([seenBy(0), seenBy(1)]).toEqual(['flank', 'none'])
  })
})
