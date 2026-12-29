import { describe, expect, it } from 'vitest'
import { groundWeights, tread } from '../client/src/render/groundMap'
import { emptyGame, putResource } from './helpers'

const at = (w: Uint8Array, size: number, x: number, y: number) => [...w.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)]

describe('podklad terénu', () => {
  it('převádí dlaždice na váhy les, hlína, písek, voda', () => {
    const { map } = emptyGame(8)
    putResource(map, 1, 1, 'wood')
    map.tiles[2 * 8 + 2].terrain = 'sand'
    map.tiles[3 * 8 + 3].terrain = 'water'
    const w = groundWeights(map)
    expect(at(w, 8, 0, 0)).toEqual([0, 0, 0, 0])
    expect(at(w, 8, 1, 1)).toEqual([255, 0, 0, 0])
    expect(at(w, 8, 2, 2)).toEqual([0, 0, 255, 0])
    expect(at(w, 8, 3, 3)[3]).toBeGreaterThan(180)
  })

  it('voda je od břehu dál hlubší a brod nejmělčí', () => {
    const { map } = emptyGame(12)
    for (let y = 2; y < 10; y++) for (let x = 2; x < 10; x++) map.tiles[y * 12 + x].terrain = 'water'
    map.tiles[5 * 12 + 2].terrain = 'shallow'
    const w = groundWeights(map)
    const depth = (x: number, y: number) => at(w, 12, x, y)[3]
    expect(depth(2, 5)).toBeGreaterThan(110)
    expect(depth(2, 5)).toBeLessThan(depth(2, 7))
    expect(depth(2, 7)).toBeLessThan(depth(3, 7))
    expect(depth(3, 7)).toBeLessThan(depth(5, 6))
  })

  it('kolem budovy se vyšlape hlína, ale ne do vody', () => {
    const { map } = emptyGame(12)
    map.tiles[6 * 12 + 8].terrain = 'water'
    const w = groundWeights(map)
    tread(w, 12, 6, 6, 1)
    expect(at(w, 12, 6, 6)[1]).toBeGreaterThan(200)
    expect(at(w, 12, 4, 6)[1]).toBeGreaterThan(0)
    expect(at(w, 12, 11, 6)[1]).toBe(0)
    expect(at(w, 12, 8, 6)[1]).toBe(0)
  })
})
