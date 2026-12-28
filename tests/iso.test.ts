import { describe, expect, it } from 'vitest'
import { MAP_SIZE } from '@shared/constants'
import { tileToWorld, worldToTile } from '../client/src/render/iso'

describe('klik do dlaždice', () => {
  it.each([[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45], [-0.3, -0.3], [0.3, 0.3]])(
    'posun %f, %f od středu zůstává v dlaždici',
    (dx, dy) => {
      for (const [gx, gy] of [[1, 1], [10, 25], [MAP_SIZE - 1, 1]]) {
        const w = tileToWorld(gx + dx, gy + dy)
        expect(worldToTile(w.x, w.y)).toEqual({ gx, gy })
      }
    },
  )
})
