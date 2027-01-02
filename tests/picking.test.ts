import { describe, expect, it } from 'vitest'
import { HitMask, PickTarget, maskFromAlpha, pickInRect, pickTarget } from '../client/src/input/picking'

/** Plný obdélník w×h stojící na kotvě (kotva dole uprostřed). */
const solid = (w: number, h: number): HitMask => maskFromAlpha(() => 255, w, h, 0.5, 1, 1)

const unit = (id: number, x: number, y: number, order: number): PickTarget => ({
  id, x, y, order, unit: true, radius: 0, mask: solid(40, 80),
})
const building = (id: number, x: number, y: number, order: number): PickTarget => ({
  id, x, y, order, unit: false, radius: 1, mask: solid(240, 390),
})

describe('maska spritu', () => {
  it('průhledná místa nejsou zásah, neprůhledná ano', () => {
    // neprůhledná jen pravá polovina
    const m = maskFromAlpha((x) => (x >= 32 ? 255 : 0), 64, 64, 0.5, 0.5, 1)
    const t = (dx: number, dy: number) => pickTarget([{ id: 1, x: 100, y: 100, order: 0, unit: false, radius: -1, mask: m }], 100 + dx, 100 + dy, 0)
    expect(t(20, 0)).toBe(1)
    expect(t(-20, 0)).toBe(null)
    expect(t(40, 0)).toBe(null)
  })

  it('počítá s měřítkem spritu', () => {
    const m = maskFromAlpha(() => 255, 100, 100, 0.5, 0.5, 0.5)
    const at = (dx: number) => pickTarget([{ id: 1, x: 0, y: 0, order: 0, unit: false, radius: -1, mask: m }], dx, 0, 0)
    expect(at(24)).toBe(1)
    expect(at(30)).toBe(null)
  })
})

describe('klik', () => {
  it('střecha vybere budovu', () => {
    expect(pickTarget([building(1, 0, 0, 5)], 0, -370, 10)).toBe(1)
  })

  it('jednotka před budovou má přednost, za budovou ne', () => {
    const b = building(1, 0, 0, 500)
    expect(pickTarget([b, unit(2, 0, 20, 600)], 0, -20, 10)).toBe(2)
    expect(pickTarget([b, unit(2, 0, -20, 400)], 0, -60, 10)).toBe(1)
  })

  it('kousek vedle jednotky ji ještě vybere, dál už ne', () => {
    expect(pickTarget([unit(1, 0, 0, 1)], 28, -40, 10)).toBe(1)
    expect(pickTarget([unit(1, 0, 0, 1)], 40, -40, 10)).toBe(null)
  })

  it('půdorys budovy ji vybere i tam, kde sprite není', () => {
    const b: PickTarget = { ...building(1, 0, 0, 5), mask: solid(20, 20) }
    expect(pickTarget([b], 128, 0, 0)).toBe(1) // dlaždice (1,-1)
    expect(pickTarget([b], 256, 0, 0)).toBe(null) // dlaždice (2,-2)
  })
})

it('bránu vybere klik na kteroukoli její dlaždici, vedle ne', () => {
  const gate: PickTarget = { ...building(1, 0, 0, 5), axis: 'x', mask: solid(20, 20) }
  const at = (gx: number, gy: number, axis: 'x' | 'y') => pickTarget([{ ...gate, axis }], (gx - gy) * 64, (gx + gy) * 32 + 1, 0)
  expect([at(-1, 0, 'x'), at(1, 0, 'x'), at(0, 1, 'x'), at(1, 1, 'x')]).toEqual([1, 1, null, null])
  expect([at(0, -1, 'y'), at(0, 1, 'y'), at(1, 0, 'y')]).toEqual([1, 1, null])
})

describe('rámeček', () => {
  it('vezme jednotky, jejichž tělo protíná', () => {
    const ts = [unit(1, 0, 0, 1), unit(2, 300, 0, 1), building(3, 0, 0, 1)]
    expect(pickInRect(ts, { x: 30, y: -30 }, { x: -30, y: -60 })).toEqual([1])
  })

  it('budovu vezme, jen když je v něm střed jejího půdorysu', () => {
    const b = building(3, 0, 0, 1)
    expect(pickInRect([b], { x: -10, y: -10 }, { x: 10, y: 10 })).toEqual([3])
    expect(pickInRect([b], { x: 30, y: -30 }, { x: -30, y: -60 })).toEqual([])
  })

  it('jen lehký dotyk kraje nestačí', () => {
    expect(pickInRect([unit(1, 0, 0, 1)], { x: 18, y: -80 }, { x: 60, y: 0 })).toEqual([])
  })
})
