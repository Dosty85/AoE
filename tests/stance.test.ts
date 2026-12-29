import { describe, expect, it } from 'vitest'
import { SIM_DT } from '@shared/constants'
import { UnitKind } from '@shared/data/units'
import { STANCES, Stance } from '@shared/sim/stance'
import { Entity, GameState, createState, entityById, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { authorize } from '../server/src/authorize'
import { parseCommand } from '../server/src/validate'
import { befriend, emptyGame, flood, freeGame, run } from './helpers'

const far = (e: Entity, x: number, y: number): number => Math.hypot(e.x - x, e.y - y)
const set = (s: GameState, stance: Stance, ...all: Entity[]): void => applyCommand(s, { type: 'stance', ids: all.map((e) => e.id), stance })
const man = (s: GameState, stance: Stance, kind: UnitKind, x: number, y: number): Entity => {
  const e = spawn(s, 0, kind, x, y)
  set(s, stance, e)
  return e
}
/** Terč, který nic nedělá a hned nepadne. */
const dummy = (s: GameState, x: number, y: number, owner = 1): Entity => {
  const e = spawn(s, owner, 'monk', x, y)
  e.hp = e.maxHp = 1000
  return e
}
/** Nejdál od místa, kam se jednotka za tu dobu dostala. */
function strays(s: GameState, e: Entity, seconds: number, each: () => void = () => undefined): number {
  const { x, y } = e
  let most = 0
  for (let t = 0; t < seconds; t += SIM_DT) {
    each()
    step(s, SIM_DT)
    most = Math.max(most, far(e, x, y))
  }
  return most
}

describe('postoje', () => {
  it('nová jednotka je útočná a za nepřítelem vyběhne', () => {
    const s = emptyGame(40)
    const m = spawn(s, 0, 'soldier', 10, 10)
    const foe = dummy(s, 16, 10)
    expect(m.stance).toBe('aggressive')
    run(s, 5)
    expect(foe.hp).toBeLessThan(1000)
  })

  describe('stát na místě', () => {
    it('za nikým nejde, bije jen toho, na koho dosáhne', () => {
      const s = emptyGame(40)
      const m = man(s, 'stand', 'soldier', 10, 10)
      const away = dummy(s, 14, 10)
      expect(strays(s, m, 5)).toBeLessThan(0.1)
      expect(away.hp).toBe(1000)
      const near = dummy(s, 10.9, 10)
      expect(strays(s, m, 5)).toBeLessThan(0.1)
      expect([near.hp < 1000, away.hp]).toEqual([true, 1000])
    })

    it('střelec střílí na dostřel, neustupuje a za odcházejícím nejde', () => {
      const s = emptyGame(40)
      const a = man(s, 'stand', 'archer', 10, 10)
      const foe = dummy(s, 13, 10)
      run(s, 3)
      expect(foe.hp).toBeLessThan(1000)
      const brute = spawn(s, 1, 'champion', 14, 10)
      a.hp = a.maxHp = 1000
      expect(strays(s, a, 4)).toBeLessThan(0.5)
      brute.hp = 0
      foe.x = 18
      expect(strays(s, a, 4)).toBeLessThan(0.5)
      expect(a.target).toBe(null)
    })

    it('na zásah z dálky nevyběhne a kamarádovi na pomoc taky ne', () => {
      const s = emptyGame(40)
      const m = man(s, 'stand', 'champion', 10, 10)
      const other = man(s, 'stand', 'champion', 10, 13)
      const foe = spawn(s, 1, 'archer', 14, 10)
      expect(strays(s, m, 6)).toBeLessThan(0.1)
      expect([m.hp < m.maxHp, foe.hp, far(other, 10, 13) < 0.1]).toEqual([true, foe.maxHp, true])
    })

    it('katapult od bližšího necouvá a vezme si toho dál', () => {
      const s = emptyGame(40)
      const m = man(s, 'stand', 'mangonel', 10, 10)
      dummy(s, 11.5, 10)
      const right = dummy(s, 16, 10)
      expect(strays(s, m, 8)).toBeLessThan(0.1)
      expect(right.hp).toBeLessThan(1000)
    })

    it('útok za pochodu střílí na dostřel a pak dojde do cíle', () => {
      const s = emptyGame(40)
      const a = man(s, 'stand', 'archer', 5, 10)
      const foe = spawn(s, 1, 'monk', 14, 13)
      const beyond = spawn(s, 1, 'villager', 14, 16.5)
      applyCommand(s, { type: 'attackMove', ids: [a.id], tx: 22, ty: 10 })
      run(s, 35)
      expect(entityById(s, foe.id)).toBe(undefined)
      expect([beyond.hp === beyond.maxHp, far(a, 22, 10) < 1, a.task]).toEqual([true, true, 'idle'])
    })
  })

  describe('obranný', () => {
    it('kdo přijde blízko, toho napadne a pak se vrátí na své místo', () => {
      const s = emptyGame(40)
      const m = man(s, 'defensive', 'champion', 10, 10)
      const foe = spawn(s, 1, 'monk', 14, 10)
      run(s, 12)
      expect(entityById(s, foe.id)).toBe(undefined)
      expect(far(m, 10, 10)).toBeLessThan(1)
    })

    it('kdo je dál, toho si nevšímá, a utíkajícího brzy nechá být', () => {
      const s = emptyGame(40)
      const m = man(s, 'defensive', 'champion', 10, 10)
      const foe = dummy(s, 16.5, 10)
      expect(strays(s, m, 4)).toBeLessThan(0.1)
      foe.x = 14
      const most = strays(s, m, 12, () => (foe.x = Math.min(30, foe.x + 0.12)))
      expect(most).toBeGreaterThan(2)
      expect(most).toBeLessThan(8)
      expect(far(m, 10, 10)).toBeLessThan(1)
    })

    it('nedá se odlákat po kouskách', () => {
      const s = emptyGame(60)
      const m = man(s, 'defensive', 'champion', 10, 10)
      let bait: Entity | undefined
      const most = strays(s, m, 40, () => {
        if (bait && entityById(s, bait.id)) return
        bait = spawn(s, 1, 'monk', Math.min(50, m.x + 4), 10)
      })
      expect(most).toBeLessThan(8)
    })

    it('cestou zpátky se ubrání', () => {
      const s = emptyGame(40)
      const m = man(s, 'defensive', 'champion', 10, 10)
      const foe = dummy(s, 14, 10)
      run(s, 3)
      foe.hp = 0
      run(s, 0.3)
      const next = spawn(s, 1, 'soldier', m.x + 1, 10.5)
      run(s, 6)
      expect(next.hp).toBeLessThanOrEqual(0)
      run(s, 4)
      expect(far(m, 10, 10)).toBeLessThan(1)
    })

    it('hlídka se po boji vrátí na trasu', () => {
      const s = emptyGame(40)
      const m = man(s, 'defensive', 'champion', 5, 10)
      const foe = spawn(s, 1, 'monk', 12, 13)
      applyCommand(s, { type: 'patrol', ids: [m.id], tx: 20, ty: 10 })
      run(s, 12)
      expect([entityById(s, foe.id), m.task]).toEqual([undefined, 'patrol'])
    })
  })

  describe('neútočit', () => {
    it('sám nic nenapadne, ani když ho bijí, ani za pochodu', () => {
      const s = emptyGame(40)
      const m = man(s, 'passive', 'champion', 10, 10)
      const foe = spawn(s, 1, 'soldier', 11, 10)
      run(s, 4)
      expect([m.hp < m.maxHp, foe.hp]).toEqual([true, foe.maxHp])
      applyCommand(s, { type: 'attackMove', ids: [m.id], tx: 14, ty: 10 })
      run(s, 5)
      expect(foe.hp).toBe(foe.maxHp)
    })
  })

  it.each(STANCES)('na rozkaz k útoku pronásleduje i v postoji %s', (stance) => {
    const s = emptyGame(60)
    const m = man(s, stance, 'champion', 10, 10)
    const foe = spawn(s, 1, 'monk', 40, 10)
    applyCommand(s, { type: 'attack', ids: [m.id], targetId: foe.id })
    run(s, 25)
    expect(entityById(s, foe.id)).toBe(undefined)
    run(s, 5)
    expect(m.x).toBeGreaterThan(35)
  })

  it('platí i pro lodě a po výstupu z budovy zůstane', () => {
    const s = emptyGame(40)
    flood(s.map, 0, 0, 39, 19)
    const ship = man(s, 'stand', 'galley', 10, 10)
    spawn(s, 1, 'fishingShip', 17, 10)
    expect(strays(s, ship, 5)).toBeLessThan(0.1)
    const tc = spawn(s, 0, 'townCenter', 10, 30)
    const m = man(s, 'defensive', 'soldier', 13, 30)
    applyCommand(s, { type: 'garrison', ids: [m.id], targetId: tc.id })
    run(s, 3)
    expect(tc.garrison).toEqual([m])
    applyCommand(s, { type: 'ungarrison', id: tc.id })
    expect(m.stance).toBe('defensive')
  })

  it('změna přeruší boj, který si jednotka vybrala sama, ale ne rozkaz ani frontu', () => {
    const s = emptyGame(40)
    const m = spawn(s, 0, 'soldier', 10, 10)
    const foe = dummy(s, 15, 10)
    run(s, 0.5)
    expect(m.target).toBe(foe.id)
    set(s, 'passive', m)
    expect([m.target, m.path]).toEqual([null, []])
    applyCommand(s, { type: 'attack', ids: [m.id], targetId: foe.id })
    applyCommand(s, { type: 'move', ids: [m.id], tx: 5, ty: 5, queue: true })
    set(s, 'stand', m)
    expect([m.target, m.plan.length]).toEqual([foe.id, 1])
  })

  it('vesničanů, mnichů, zvířat a budov se netýká, přetažený začíná znovu', () => {
    const s = emptyGame(40)
    const others = (['villager', 'monk', 'sheep', 'watchTower'] as const).map((k, i) => spawn(s, 0, k, 5, 5 + i * 5))
    set(s, 'passive', ...others)
    expect(others.map((e) => e.stance)).toEqual(others.map(() => 'aggressive'))
    const m = man(s, 'passive', 'soldier', 20, 20)
    applyCommand(s, { type: 'attack', ids: [spawn(s, 1, 'monk', 24, 20).id], targetId: m.id })
    run(s, 11)
    expect([m.owner, m.stance]).toEqual([1, 'aggressive'])
  })
})

describe('postoje po síti', () => {
  it('server pustí jen známý postoj a vlastní jednotky, do fronty nepatří', () => {
    const cmd = { type: 'stance', ids: [1, 2], stance: 'stand' }
    expect(parseCommand(cmd)).toEqual(cmd)
    for (const stance of ['', 'toString', 1, null, undefined, ['stand']]) expect(parseCommand({ ...cmd, stance })).toBe(null)
    expect(parseCommand({ ...cmd, ids: 'x' })).toBe(null)
    expect(parseCommand({ ...cmd, queue: true })).toBe(null)
    const s = emptyGame()
    const [mine, foe] = [spawn(s, 0, 'soldier', 2, 2), spawn(s, 1, 'soldier', 5, 5)]
    expect(authorize(s, { type: 'stance', ids: [mine.id, foe.id], stance: 'stand' }, 0)).toEqual({ type: 'stance', ids: [mine.id], stance: 'stand' })
    expect(authorize(s, { type: 'stance', ids: [foe.id], stance: 'stand' }, 0)).toBe(null)
  })

  it('postoj zná jen majitel', () => {
    const s = freeGame(3)
    befriend(s, 0, 2)
    const m = man(s, 'stand', 'soldier', 20, 20)
    const seenBy = (me: number): Stance => {
      const copy = createState(emptyGame(40).map)
      new SnapshotDecoder(me).apply(copy, JSON.parse(JSON.stringify(new SnapshotEncoder(me).encode(s))))
      return entityById(copy, m.id)!.stance
    }
    expect([seenBy(0), seenBy(1), seenBy(2)]).toEqual(['stand', 'aggressive', 'aggressive'])
  })
})
