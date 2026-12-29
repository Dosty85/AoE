import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { boxSelection, clickSelection, demolishPlan, isDoubleClick, nextIdle, idleIds, sameKind } from '../client/src/input/selection'
import { emptyGame } from './helpers'

function setup() {
  const s = emptyGame()
  const v1 = spawn(s, 0, 'villager', 2, 2)
  const v2 = spawn(s, 0, 'villager', 3, 2)
  const s1 = spawn(s, 0, 'soldier', 4, 2)
  const house = spawn(s, 0, 'house', 8, 8)
  return { s, v1, v2, s1, house }
}
const set = (...es: { id: number }[]) => new Set(es.map((e) => e.id))

describe('výběr klikem', () => {
  it('klik vybere jen to, na co ukazuje, vedle nevybere nic', () => {
    const { s, v1, s1 } = setup()
    expect(clickSelection(s, set(v1), s1, false)).toEqual([s1.id])
    expect(clickSelection(s, set(v1), null, false)).toEqual([])
  })

  it('se Shiftem přidá, vybraného odebere a vedle nic nezmění', () => {
    const { s, v1, s1 } = setup()
    expect(clickSelection(s, set(v1), s1, true)).toEqual([v1.id, s1.id])
    expect(clickSelection(s, set(v1, s1), s1, true)).toEqual([v1.id])
    expect(clickSelection(s, set(v1), null, true)).toEqual([v1.id])
  })

  it('jednotky a budovy se ve výběru nemíchají', () => {
    const { s, v1, house } = setup()
    expect(clickSelection(s, set(v1), house, true)).toEqual([v1.id])
  })

  it('dvojklik je druhý klik na totéž brzy po prvním', () => {
    const first = { id: 5, time: 1000 }
    expect(isDoubleClick(first, { id: 5, time: 1300 })).toBe(true)
    expect(isDoubleClick(first, { id: 5, time: 1500 })).toBe(false)
    expect(isDoubleClick(first, { id: 6, time: 1100 })).toBe(false)
    expect(isDoubleClick(null, { id: 5, time: 1000 })).toBe(false)
  })

  it('stejný typ bere jen to, co je vidět', () => {
    const { v1, v2, s1 } = setup()
    expect(sameKind(v1, [v1, v2, s1])).toEqual([v1.id, v2.id])
    expect(sameKind(v1, [v1, s1])).toEqual([v1.id])
  })
})

describe('výběr rámečkem', () => {
  it('vojsko má přednost před vesničany a ti před budovami', () => {
    const { s, v1, v2, s1, house } = setup()
    expect(boxSelection(s, set(), [v1, v2, s1, house], false)).toEqual([s1.id])
    expect(boxSelection(s, set(), [v1, v2, house], false)).toEqual([v1.id, v2.id])
    expect(boxSelection(s, set(v1), [house], false)).toEqual([house.id])
  })

  it('se Shiftem přidá, a když už jsou vybraní všichni, odebere je', () => {
    const { s, v1, v2, s1 } = setup()
    expect(boxSelection(s, set(s1), [v1, v2], true)).toEqual([s1.id, v1.id, v2.id])
    expect(boxSelection(s, set(s1, v1, v2), [v1, v2], true)).toEqual([s1.id])
  })

  it('prázdný rámeček výběr zruší, se Shiftem nechá', () => {
    const { s, v1 } = setup()
    expect(boxSelection(s, set(v1), [], false)).toEqual([])
    expect(boxSelection(s, set(v1), [], true)).toEqual([v1.id])
  })
})

describe('nečinní', () => {
  it('počítá jen vlastní vesničany, kteří nic nedělají', () => {
    const { s, v1, v2 } = setup()
    spawn(s, 1, 'villager', 9, 9)
    v2.act = 'chop'
    const waiting = spawn(s, 0, 'villager', 5, 5) // stojí, ale má práci
    waiting.task = 'gather'
    expect(idleIds(s, 0, 'villager')).toEqual([v1.id])
  })

  it('další stisk jde na dalšího a po posledním zase na prvního', () => {
    expect(nextIdle([3, 7, 9], null)).toBe(3)
    expect(nextIdle([3, 7, 9], 3)).toBe(7)
    expect(nextIdle([3, 7, 9], 8)).toBe(9)
    expect(nextIdle([3, 7, 9], 9)).toBe(3)
    expect(nextIdle([], 3)).toBe(null)
  })
})

describe('mazání', () => {
  it('jedna jednotka hned, víc jednotek nebo budova až po potvrzení', () => {
    const { v1, v2, house } = setup()
    expect(demolishPlan([v1])).toEqual({ ids: [v1.id], ask: null })
    expect(demolishPlan([v1, v2])).toMatchObject({ ids: [v1.id, v2.id], ask: expect.stringContaining('2') })
    expect(demolishPlan([house])).toMatchObject({ ids: [house.id], ask: expect.stringContaining('Dům') })
    expect(demolishPlan([])).toBe(null)
  })
})
