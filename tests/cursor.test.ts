import { describe, expect, it } from 'vitest'
import { CursorState, cursorCss, cursorFor } from '../client/src/ui/cursor'

const state = (s: Partial<CursorState>): CursorState => ({ placing: null, canOrder: true, order: 'move', overOwn: false, ...s })

describe('kurzor', () => {
  it('ukazuje, co udělá pravý klik', () => {
    expect(cursorFor(state({ order: 'attack' }))).toBe('attack')
    expect(cursorFor(state({ order: 'gather' }))).toBe('gather')
    expect(cursorFor(state({ order: 'move' }))).toBe('move')
    expect(cursorFor(state({ order: 'attackMove' }))).toBe('attackMove')
    expect(cursorFor(state({ order: 'assist' }))).toBe('assist')
    expect(cursorFor(state({ order: 'rally' }))).toBe('rally')
    for (const order of ['garrison', 'heal', 'convert'] as const) expect(cursorFor(state({ order }))).toBe(order)
    expect(cursorFor(state({ order: 'none' }))).toBe('forbidden')
  })

  it('nad pocestným ukazuje jednání, okradení, nebo že to nejde', () => {
    for (const order of ['visit', 'rob', 'guard'] as const) expect(cursorFor(state({ order }))).toBe(order)
    const looks = (['visit', 'rob', 'guard', 'attack', 'move'] as const).map(cursorCss)
    expect(new Set(looks).size).toBe(looks.length)
  })

  it('bez vybraných jednotek nabízí výběr', () => {
    expect(cursorFor(state({ canOrder: false, order: 'none', overOwn: true }))).toBe('select')
    expect(cursorFor(state({ canOrder: false, order: 'none' }))).toBe('default')
  })

  it('při umisťování ukazuje, jestli tu jde stavět', () => {
    expect(cursorFor(state({ placing: 'ok', order: 'attack' }))).toBe('build')
    expect(cursorFor(state({ placing: 'blocked' }))).toBe('forbidden')
  })
})
