import { describe, expect, it } from 'vitest'
import { BUILDINGS, DIRS, STYLES, bounds, buildingsOf, frameName, framesOf, spots, wallPieces, type Group } from '../tools/art/buildings/index.js'
import { teamFrame } from '../client/src/render/frames'

const CIVS = ['britons', 'franks', 'vikings', 'byzantines', 'saracens', 'mongols', 'mayans', 'bohemians', 'brnane', 'prazaci']
const ALL = [
  'townCenter', 'house', 'lumberCamp', 'miningCamp', 'mill', 'farm', 'dock', 'market', 'monastery', 'university',
  'barracks', 'archeryRange', 'stable', 'siegeWorkshop', 'blacksmith', 'castle', 'watchTower', 'guardTower', 'keep', 'bombardTower',
  'palisadeWall', 'stoneWall', 'fortifiedWall', 'palisadeGate', 'stoneGate', 'wonder', 'orloj', 'orlojPraha',
]
const KEY = 0xaa00aa
const VILLAGER = 0.76 // výška vesničana v dlaždicích

const half = (id: string): [number, number] => {
  const { radius } = BUILDINGS[id]
  return typeof radius === 'number' ? [radius + 0.5, radius + 0.5] : [radius[0] / 2, radius[1] / 2]
}
const srgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)

/** Barvy všech dílů modelu jako [r, g, b] od 0 do 1. */
function colors(g: Group): [number, number, number][] {
  return g.children.flatMap(({ count, instanceColor: { array } }) =>
    Array.from({ length: count }, (_, i): [number, number, number] => [srgb(array[i * 3]), srgb(array[i * 3 + 1]), srgb(array[i * 3 + 2])]),
  )
}
/** Stejný vzorec jako v teamBatcher.ts: nad 0.02 shader barvu mění. */
const teamness = ([r, g, b]: [number, number, number]) => (Math.min(r, b) - g) / Math.max(r, b, 0.001)

describe('seznam budov', () => {
  it('má všechny budovy, staveniště i trosky a styl pro každý národ', () => {
    expect(Object.keys(STYLES).sort()).toEqual([...CIVS].sort())
    for (const id of [...ALL, 'site_0', 'site_1', 'site_2', 'rubble_0', 'rubble_1', 'rubble_2']) expect(BUILDINGS).toHaveProperty(id)
  })

  it('každý národ najde každou budovu ve svém nebo společném atlasu, orloje mají jen Brňané a Pražáci', () => {
    for (const civ of CIVS) {
      const has = new Set([...buildingsOf(civ), ...buildingsOf()])
      const missing = ALL.filter((id) => !has.has(id))
      expect(missing).toEqual(civ === 'brnane' ? ['orlojPraha'] : civ === 'prazaci' ? ['orloj'] : ['orloj', 'orlojPraha'])
    }
  })

  it('má všechny podoby: zdi do osmi směrů, brány, pole, molo, lopatky a stavbu', () => {
    const names = (id: string) => framesOf(id).map(([n]) => n)
    for (const wall of ['palisadeWall', 'stoneWall', 'fortifiedWall']) expect(names(wall).sort()).toEqual(['post', ...Object.keys(DIRS)].map((d) => `${wall}_${d}`).sort())
    for (const gate of ['palisadeGate', 'stoneGate']) expect(names(gate)).toEqual(['x_closed', 'x_open', 'y_closed', 'y_open'].map((f) => `${gate}_${f}`))
    expect(names('house')).toEqual(['house', 'house_turned'])
    expect(names('farm')).toHaveLength(5)
    expect(names('dock')).toEqual(['dock_s', 'dock_e', 'dock_n', 'dock_w'])
    expect(names('mill_sails')).toHaveLength(8)
    for (const r of [0, 1, 2]) expect(names(`site_${r}`)).toEqual([0, 1, 2].map((s) => `site_${r}_${s}`))
  })

  it('jméno snímku jde složit s číslem hráče', () => {
    expect(teamFrame('stoneWall_2_ne_franks')).toEqual({ frame: frameName('stoneWall_ne', 'franks'), player: 2 })
    expect(teamFrame('house_0_mayans')).toEqual({ frame: frameName('house', 'mayans'), player: 0 })
  })
})

describe.each(CIVS)('modely, %s', (civ) => {
  const models = [...buildingsOf(civ), ...(civ === 'britons' ? buildingsOf() : [])].flatMap((id) =>
    framesOf(id).map(([name, opts]) => ({ id, name, opts, model: BUILDINGS[id].build(KEY, civ, opts) })),
  )

  it('nepřesahují svůj půdorys o víc než kus střechy', () => {
    for (const { id, name, opts, model } of models) {
      if (BUILDINGS[id].overlay) continue
      const { min, max } = bounds(model)
      const [w, d] = 'axis' in opts && opts.axis === 'y' ? half(id).reverse() : half(id)
      const over = Math.max(-min.x - w, max.x - w, -min.z - d, max.z - d)
      expect(over, name).toBeLessThan(0.27)
      expect(max.y, name).toBeGreaterThan(0.1)
    }
  })

  it('purpurové a růžové jsou jen díly v barvě hráče', () => {
    for (const { name, model } of models) {
      const wrong = colors(model).filter((c) => teamness(c) > 0.02 && !(c[1] < 0.05 && Math.abs(c[0] - c[2]) < 0.05))
      expect(wrong.slice(0, 3), name).toEqual([])
    }
  })

  it('každá budova nese barvu hráče', () => {
    for (const { id, name, model } of models)
      if (!/Wall|site|rubble/.test(id)) expect(colors(model).some((c) => teamness(c) > 0.9), name).toBe(true)
  })

  it('hoří a kouří na budově, ne vedle ní', () => {
    for (const { id, name, opts, model } of models) {
      const { fires, smoke } = BUILDINGS[id]
      if (!/Wall|site|rubble|sails/.test(id)) expect(fires.length, name).toBeGreaterThan(0)
      const { max } = bounds(model)
      const [w, d] = half(id)
      for (const [x, z] of [...fires, ...smoke]) expect(Math.abs(x) <= w && Math.abs(z) <= d, name).toBe(true)
      for (const [, y] of spots(model, [...fires, ...smoke], opts)) expect(-y, name).toBeLessThan((max.y * 1.1 + w + d) * 80)
    }
  })

  it('dům je vyšší než vesničan a zároveň nižší než radnice, hrad vyšší než dům', () => {
    const top = (id: string) => bounds(models.find((m) => m.id === id)!.model).max.y
    expect(top('house')).toBeGreaterThan(VILLAGER * 1.4)
    expect(top('townCenter')).toBeGreaterThan(top('house'))
    expect(top('castle')).toBeGreaterThan(top('house') * 1.3)
  })
})

describe('skládání zdí', () => {
  const pieces = (...at: [number, number][]) => wallPieces((dx, dy) => at.some(([x, y]) => x === dx && y === dy))

  it('rovný úsek je bez sloupu, konec a roh ho mají', () => {
    expect(pieces([-1, 0], [1, 0])).toEqual(['w', 'e'])
    expect(pieces([1, -1], [-1, 1])).toEqual(['sw', 'ne'])
    expect(pieces([1, 0])).toEqual(['post', 'e'])
    expect(pieces([0, -1], [1, 0])).toEqual(['n', 'post', 'e'])
    expect(pieces()).toEqual(['post'])
  })

  it('šikmo se nenapojí, když zeď vede rohem', () => {
    expect(pieces([1, 0], [1, 1])).toEqual(['post', 'e'])
    expect(pieces([1, 1])).toEqual(['post', 'se'])
  })

  it('sousední dlaždice se na spojení shodnou', () => {
    const walls = new Set(['0,0', '1,0', '2,1', '2,2', '1,3', '0,3'])
    for (const at of walls) {
      const [x, y] = at.split(',').map(Number)
      for (const p of wallPieces((dx, dy) => walls.has(`${x + dx},${y + dy}`))) {
        if (p === 'post') continue
        const [dx, dy] = DIRS[p]
        const back = wallPieces((ax, ay) => walls.has(`${x + dx + ax},${y + dy + ay}`)).filter((q) => q !== 'post' && DIRS[q][0] === -dx && DIRS[q][1] === -dy)
        expect(back).toHaveLength(1)
      }
    }
  })
})
