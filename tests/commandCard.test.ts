import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { CardItem, commandCard, layoutCard, pickTrainer, trainPlan } from '../client/src/input/commandCard'
import { emptyGame } from './helpers'

const ids = (card: (CardItem | null)[]) => card.map((c) => c?.id ?? null)

describe('panel příkazů', () => {
  it('bez výběru je prázdný, pořád má 15 polí', () => {
    const card = commandCard(emptyGame(), 0, [], 0)
    expect(card).toHaveLength(15)
    expect(card.every((c) => c === null)).toBe(true)
  })

  it('vesničan staví, zastaví se a jde rozpustit', () => {
    const s = emptyGame()
    const card = commandCard(s, 0, [spawn(s, 0, 'villager', 2, 2)], 0)
    expect(ids(card).slice(0, 2)).toEqual(['build:house', 'build:barracks'])
    expect(card[0]).toMatchObject({ icon: 'house', cost: { wood: 30 }, blocked: null, action: { type: 'build', kind: 'house' } })
    expect(ids(card)).toContain('stop')
    expect(ids(card)).not.toContain('attackMove')
    expect(card[14]?.id).toBe('demolish')
  })

  it('voják umí útok za pochodu a nestaví', () => {
    const s = emptyGame()
    const card = commandCard(s, 0, [spawn(s, 0, 'soldier', 2, 2)], 0)
    expect(ids(card)).toContain('attackMove')
    expect(ids(card).some((i) => i?.startsWith('build'))).toBe(false)
  })

  it('budova nabízí jen to, co cvičí, a říká, proč to nejde', () => {
    const s = emptyGame()
    s.players[0].food = 10
    const tc = spawn(s, 0, 'townCenter', 8, 8)
    const [first, second] = commandCard(s, 0, [tc], 0)
    expect(first).toMatchObject({ id: 'train:villager', blocked: 'Chybí 40 jídla', action: { type: 'train', unit: 'villager' } })
    expect(second).toBe(null)
  })

  it('příkazy mají svá místa, ať je vybraný kdokoli', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    const m = spawn(s, 0, 'soldier', 3, 2)
    expect(ids(commandCard(s, 0, [v], 0)).indexOf('stop')).toBe(ids(commandCard(s, 0, [m], 0)).indexOf('stop'))
  })

  it('nabídka delší než dvě řady se stránkuje dokola', () => {
    const items = Array.from({ length: 13 }, (_, i) => ({ id: `x${i}` }) as CardItem)
    const page = (n: number) => layoutCard(items, [], n)
    expect(ids(page(0)).slice(0, 10)).toEqual(items.slice(0, 10).map((i) => i.id))
    expect(page(0)[13]).toMatchObject({ id: 'page', action: { type: 'page', page: 1 } })
    expect(ids(page(1)).slice(0, 4)).toEqual(['x10', 'x11', 'x12', null])
    expect(page(1)[13]).toMatchObject({ action: { type: 'page', page: 0 } })
    expect(layoutCard(items.slice(0, 10), [], 0)[13]).toBe(null)
  })

  it('výcvik dostane hotová vybraná budova s nejkratší frontou', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'barracks', 3, 3)
    const b = spawn(s, 0, 'barracks', 8, 3)
    const c = spawn(s, 0, 'barracks', 13, 3, 10)
    a.queue.push({ kind: 'soldier', left: 1, total: 8 })
    expect(pickTrainer([a, b, c], 'soldier')).toBe(b)
    expect(pickTrainer([c], 'soldier')).toBe(c)
    expect(pickTrainer([a], 'villager')).toBe(null)
  })

  it('pět kusů najednou se rozdělí, aby fronty byly vyrovnané', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'barracks', 3, 3)
    const b = spawn(s, 0, 'barracks', 8, 3)
    a.queue.push({ kind: 'soldier', left: 1, total: 8 })
    const plan = trainPlan([a, b], 'soldier', 5)
    expect(plan.filter((id) => id === a.id)).toHaveLength(2)
    expect(plan.filter((id) => id === b.id)).toHaveLength(3)
    expect(trainPlan([a], 'villager', 5)).toEqual([])
  })
})
