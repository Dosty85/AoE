import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PROJECTILES, SIGHTS, UNITS, UnitModel } from '../tools/art/units/index.js'

interface Data { speed: number; attackType: string }
const data: Record<string, Data> = {}
for (const doc of ['09-NARODY-A-JEDNOTKY', '11-BRNANE', '12-PRAZACI']) {
  const text = readFileSync(resolve(__dirname, `../docs/plan/${doc}.md`), 'utf8')
  for (const [, json] of text.matchAll(/```json\n([\s\S]*?)```/g)) Object.assign(data, JSON.parse(json).units)
}
const KEY = 0xaa00aa // klíčová barva hráče ze studio.js
const PX = 64 * Math.SQRT2
const all: [string, UnitModel][] = [...Object.entries(UNITS), ...Object.entries(SIGHTS), ...Object.entries(PROJECTILES)]

/** Snímky, které stojí za kontrolu: kraje, půlka a okamžik úderu. */
const moments = ({ frames, once, hit = 0.5 }: UnitModel['anims'][string]) =>
  [...new Set([0, Math.round(hit * frames), frames >> 1, frames - 1])].filter((i) => i < frames).map((i) => i / (once ? Math.max(1, frames - 1) : frames))

const vertices = (u: UnitModel, anim: string, t: number) =>
  u.build(KEY, anim, t, 0).children.map(({ geometry: { attributes: a } }) => ({ pos: a.position.array, col: a.color.array }))

type Parts = ReturnType<typeof vertices>
const TURNS = Array.from({ length: 8 }, (_, d) => [Math.cos((d * Math.PI) / 4), Math.sin((d * Math.PI) / 4)])

/** Obrys modelu a jeho stínu na obrazovce přes všech osm směrů: vlevo, vpravo, nahoře, dole. */
function extent(parts: Parts, shadow: boolean): number[] {
  let [x0, x1, y0, y1] = [0, 0, 0, 0]
  for (const { pos } of parts)
    for (let i = 0; i < pos.length; i += 3) {
      const h = pos[i + 1]
      for (const [c, s] of TURNS) {
        const x = pos[i] * c - pos[i + 2] * s
        const z = pos[i] * s + pos[i + 2] * c
        const px = (x - z) * 64
        const py = (x + z) * 32
        const sx = shadow ? px + h * 68.7 : px // slunce ze studio.js: (−0,3; 0,95; 0,72)
        const sy = shadow ? py - h * 14.1 : py
        x0 = Math.min(x0, px, sx)
        x1 = Math.max(x1, px, sx)
        y0 = Math.min(y0, py - h * PX * 0.866, sy)
        y1 = Math.max(y1, py - h * PX * 0.866, sy)
      }
    }
  return [x0, x1, y0, y1]
}
/** Stejné pravidlo jako v render/teamBatcher.ts, barva hráče samotná má zelenou nulovou. */
function isPurple(col: Float32Array): boolean {
  for (let i = 0; i < col.length; i += 9) {
    if (col[i + 1] < 0.001 || Math.min(col[i], col[i + 2]) <= col[i + 1]) continue
    const [r, g, b] = [col[i], col[i + 1], col[i + 2]].map((v) => Math.pow(v, 1 / 2.2))
    if (Math.min(r, b) - g > 0.02 * Math.max(r, b)) return true
  }
  return false
}

describe('modely jednotek', () => {
  it('jsou pro každou jednotku z dat', () => {
    expect(Object.keys(data).length).toBeGreaterThan(70)
    expect(Object.keys(data).filter((id) => !(id in UNITS))).toEqual([])
  })

  it('mají základní animace a kdo útočí, umí útok', () => {
    for (const [id, { attackType }] of Object.entries(data)) {
      const need = ['idle', 'walk', 'die', ...(attackType === 'none' ? [] : ['fight'])]
      expect(Object.keys(UNITS[id].anims), id).toEqual(expect.arrayContaining(need))
    }
    for (const id of ['villager', 'villagerWoman'])
      expect(Object.keys(UNITS[id].anims)).toEqual(expect.arrayContaining(['chop', 'mine', 'forage', 'build', 'farm', 'carryWood', 'carryGold', 'carryStone', 'carryFood']))
    expect(Object.keys(UNITS.monk.anims)).toEqual(expect.arrayContaining(['heal', 'convert', 'relic']))
    for (const [id, u] of all)
      for (const [anim, a] of Object.entries(u.anims)) {
        expect(a.frames, `${id} ${anim}`).toBeGreaterThan(0)
        expect(a.time, `${id} ${anim}`).toBeGreaterThan(0)
      }
  })

  it('vejdou se i se stínem do výřezu ve všech směrech a mimo hráče nejsou fialové', () => {
    const out: string[] = []
    for (const [id, u] of all)
      for (const [anim, spec] of Object.entries(u.anims))
        for (const t of moments(spec)) {
          const parts = vertices(u, anim, t)
          expect(parts.length, `${id} ${anim}`).toBeGreaterThan(0)
          const b = extent(parts, u.ground !== false)
          if (b[0] < u.box.x0 || b[1] > u.box.x1 || b[2] < u.box.y0 || b[3] > u.box.y1) out.push(`${id} ${anim} ${t.toFixed(2)}: ${b.map(Math.round)} mimo ${Object.values(u.box)}`)
          if (parts.some(({ col }) => isPurple(col))) out.push(`${id} ${anim}: fialová`)
        }
    expect(out).toEqual([])
  }, 60_000)

  it('ukazují barvu hráče aspoň na dvacetině povrchu', () => {
    const share = (id: string) => {
      let [team, sum] = [0, 0]
      for (const { pos: p, col } of vertices(UNITS[id], 'idle', 0))
        for (let i = 0; i < p.length; i += 9) {
          const [a, b, c] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]]
          const [d, e, f] = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]
          const area = Math.hypot(b * f - c * e, c * d - a * f, a * e - b * d)
          sum += area
          if (col[i + 1] < 0.001 && col[i] > 0.05) team += area
        }
      return team / sum
    }
    expect(Object.keys(data).filter((id) => share(id) < 0.05).map((id) => [id, share(id)])).toEqual([])
  })
})
