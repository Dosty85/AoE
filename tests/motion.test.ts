import { describe, expect, it } from 'vitest'
import { Motion } from '../client/src/render/motion'

describe('plynulý pohyb mezi kroky simulace', () => {
  it('jede rovnoměrně z místa, kde je jednotka nakreslená', () => {
    const m = new Motion(0, 0)
    m.to(10, 20)
    expect(m.advance(0.025)).toEqual({ x: 5, y: 10 })
    expect(m.advance(0.025)).toEqual({ x: 10, y: 20 })
    expect(m.advance(1)).toEqual({ x: 10, y: 20 })
  })

  it('stejný cíl pohyb nerestartuje', () => {
    const m = new Motion(0, 0)
    m.to(10, 0)
    m.advance(0.025)
    m.to(10, 0)
    expect(m.advance(0.025).x).toBe(10)
  })
})
