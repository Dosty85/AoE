import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { OPENING, TRACKS, rotation } from '../client/src/audio/playlist'

const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

describe('skladby', () => {
  it('seznam odpovídá souborům', () => {
    expect(readdirSync(resolve(__dirname, '../client/public/music')).sort()).toEqual(TRACKS.map((t) => `${t}.mp3`).sort())
  })

  it('první je vždy pochod stráže, další pořadí je pokaždé jiné', () => {
    const start = (seed: number) => Array.from({ length: 6 }, rotation(seeded(seed)))
    expect(start(1)[0]).toBe(OPENING)
    expect(start(2)[0]).toBe(OPENING)
    expect(start(1)).not.toEqual(start(2))
  })

  it('dostane se na všechny, žádná se brzy neopakuje a dvě verze nejdou po sobě', () => {
    const played = Array.from({ length: 500 }, rotation(seeded(5)))
    expect(new Set(played).size).toBe(TRACKS.length)
    played.forEach((t, i) => {
      expect(played.slice(i + 1, i + 9)).not.toContain(t)
      expect(played[i + 1]?.slice(0, -2)).not.toBe(t.slice(0, -2))
    })
  })
})
