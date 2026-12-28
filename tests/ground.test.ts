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
    expect(at(w, 8, 3, 3)).toEqual([0, 0, 0, 255])
  })

  it('kolem budovy se vyšlape hlína, ale ne do vody', () => {
    const { map } = emptyGame(12)
    map.tiles[6 * 12 + 8].terrain = 'water'
    const w = groundWeights(map)
    tread(w, 12, 6, 6, 1)
    expect(at(w, 12, 6, 6)[1]).toBeGreaterThan(200)
    expect(at(w, 12, 4, 6)[1]).toBeGreaterThan(0)
    expect(at(w, 12, 11, 6)[1]).toBe(0)
    expect(at(w, 12, 8, 6)).toEqual([0, 0, 0, 255])
  })
})
