import { describe, expect, it } from 'vitest'
import { ControlGroups } from '../client/src/input/groups'

const all = () => true

describe('skupiny', () => {
  it('uloží, přidá bez opakování a vyvolá', () => {
    const g = new ControlGroups()
    g.set(1, [4, 5])
    g.add(1, [5, 6])
    expect(g.recall(1, 0, all).ids).toEqual([4, 5, 6])
    expect(g.recall(2, 0, all).ids).toEqual([])
  })

  it('mrtví ze skupiny zmizí', () => {
    const g = new ControlGroups()
    g.set(3, [1, 2, 3])
    expect(g.recall(3, 0, (id) => id !== 2).ids).toEqual([1, 3])
  })

  it('dvojí stisk stejné skupiny přesune kameru, pomalý nebo jiný ne', () => {
    const g = new ControlGroups()
    g.set(1, [1])
    g.set(2, [2])
    expect(g.recall(1, 1000, all).center).toBe(false)
    expect(g.recall(1, 1300, all).center).toBe(true)
    expect(g.recall(1, 2500, all).center).toBe(false)
    expect(g.recall(2, 2600, all).center).toBe(false)
  })
})
