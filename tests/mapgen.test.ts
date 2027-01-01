import { describe, expect, it } from 'vitest'
import { MAPS, MapSize, MapType, defaultSettings, minSize } from '@shared/match'
import { BASE_CLEAR, generateMap } from '@shared/sim/mapgen'
import { explore, labelRegions } from '@shared/sim/pathfinding'
import { createMatch } from '@shared/sim/setup'
import { isUnit } from '@shared/sim/state'
import { GameMap, ResourceKind, StartSpot, tileAt } from '@shared/types'

const TYPES = Object.keys(MAPS) as MapType[]
const SIZES: MapSize[] = [60, 90, 120, 150, 180, 210]
/** S kolika hráči se na téhle velikosti hraje. */
const crowds = (size: MapSize): number[] => (size < 120 ? [2, 3, 4] : [2, 3, 4, 5, 6, 8])
const cases = TYPES.flatMap((type) => SIZES.map((size) => [type, size] as const))
const SEEDS = [3, 7922, 15841, 23760]

/** Suroviny u základny: druh, množství a vzdálenost, bez ohledu na natočení. */
function around(map: GameMap, s: StartSpot): string[] {
  const out: string[] = []
  map.tiles.forEach((t, i) => {
    const d2 = ((i % map.size) - s.x) ** 2 + (Math.floor(i / map.size) - s.y) ** 2
    if (t.resource && d2 <= BASE_CLEAR ** 2) out.push(`${t.resource} ${t.amount} ${d2}`)
  })
  return out.sort()
}

describe.each(cases)('mapa %s o velikosti %i', (type, size) => {
  const maps = crowds(size).flatMap((players) => SEEDS.map((seed) => ({ players, map: generateMap(seed, size, type, players) })))
  const each = (fn: (map: GameMap, players: number) => void): void => maps.forEach(({ map, players }) => fn(map, players))

  it('dá každé základně stejné suroviny ve stejné vzdálenosti', () => {
    each((map, players) => {
      expect(map.starts.length).toBe(players)
      const [first, ...rest] = map.starts.map((s) => around(map, s))
      for (const other of rest) expect(other).toEqual(first)
      for (const kind of ['wood', 'food', 'gold', 'stone'] as ResourceKind[]) {
        expect(first.filter((r) => r.startsWith(kind)).length).toBeGreaterThanOrEqual(3)
      }
    })
  })

  it('od základny se dá dojít ke každé surovině poblíž', () => {
    each((map) => {
      for (const s of map.starts) {
        const reach = explore(map, s.x, s.y)
        const kinds = new Set<string>()
        map.tiles.forEach((t, i) => {
          const [x, y] = [i % size, Math.floor(i / size)]
          if (!t.resource || (x - s.x) ** 2 + (y - s.y) ** 2 > BASE_CLEAR ** 2) return
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (tileAt(map, x + a, y + b) && reach.cost[(y + b) * size + x + a] < 40) kinds.add(t.resource)
        })
        expect([...kinds].sort()).toEqual(['food', 'gold', 'stone', 'wood'])
      }
    })
  })

  if (type !== 'islands') {
    it('ke každému zlatu, kameni i keřům vede cesta po souši', () => {
      each((map) => {
        const label = labelRegions(map)
        const home = label[map.starts[0].y * size + map.starts[0].x]
        const near = (i: number, ok: (k: number) => boolean): boolean => {
          const [x, y] = [i % size, Math.floor(i / size)]
          for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (tileAt(map, x + a, y + b) && ok((y + b) * size + x + a)) return true
          return false
        }
        // vnitřek ložiska se odkryje těžbou okraje
        const open = new Set<number>()
        const ore = map.tiles.flatMap((t, i) => (t.resource && t.resource !== 'wood' && t.terrain !== 'water' ? [i] : []))
        for (let grew = true; grew; ) {
          grew = false
          for (const i of ore) {
            if (open.has(i) || !near(i, (k) => label[k] === home || open.has(k))) continue
            open.add(i)
            grew = true
          }
        }
        expect(ore.length - open.size).toBe(0)
      })
    })
  }

  it(type === 'islands' ? 'základny jsou oddělené vodou' : 'základny jsou spojené po souši', () => {
    each((map, players) => {
      const label = labelRegions(map)
      const regions = new Set(map.starts.map((s) => label[s.y * size + s.x]))
      expect(regions.size).toBe(type === 'islands' ? players : 1)
      expect(regions.has(0)).toBe(false)
    })
  })

  it('mimo základny leží zlato, o které se bojuje', () => {
    each((map) => {
      const far = map.tiles.filter((t, i) => t.resource === 'gold' && map.starts.every((s) => (i % size - s.x) ** 2 + (Math.floor(i / size) - s.y) ** 2 > 12 ** 2))
      expect(far.length).toBeGreaterThanOrEqual(6)
    })
  })
})

describe('typy map', () => {
  const share = (map: GameMap, pick: (t: GameMap['tiles'][number]) => boolean): number => map.tiles.filter(pick).length / map.tiles.length

  it('temný les je hustý, ostrovy a pobřeží mají vodu, řeky brody', () => {
    for (const seed of SEEDS) {
      expect(share(generateMap(seed, 120, 'blackForest', 2), (t) => t.resource === 'wood')).toBeGreaterThan(0.5)
      expect(share(generateMap(seed, 90, 'islands', 2), (t) => t.terrain === 'water')).toBeGreaterThan(0.4)
      expect(share(generateMap(seed, 90, 'coast', 2), (t) => t.terrain === 'water')).toBeGreaterThan(0.08)
      expect(share(generateMap(seed, 60, 'rivers', 2), (t) => t.terrain === 'shallow')).toBeGreaterThan(0.005)
      const rush = generateMap(seed, 60, 'goldRush', 2)
      const middle = rush.tiles.filter((t, i) => t.resource === 'gold' && Math.hypot((i % 60) - 29.5, Math.floor(i / 60) - 29.5) < 8)
      expect(middle.length).toBeGreaterThan(25)
    }
  })

  it('z řeky vedou aspoň tři brody', () => {
    const map = generateMap(5, 60, 'rivers', 2)
    const fords = { ...map, tiles: map.tiles.map((t) => ({ ...t, blocked: t.terrain !== 'shallow' })) }
    expect(Math.max(...labelRegions(fords))).toBeGreaterThanOrEqual(3)
  })
})

it('na řekách vede od každého brodu cesta po břehu k základně i k ostatním brodům', () => {
  for (const size of SIZES) {
    for (const players of crowds(size)) {
      for (const seed of [1, 71272]) {
        const map = generateMap(seed, size, 'rivers', players)
        const wet = (i: number): boolean => ['water', 'shallow'].includes(map.tiles[i].terrain)
        const bank = labelRegions(map, wet)
        const walk = labelRegions(map, (i) => wet(i) || map.tiles[i].blocked)
        const landings = map.tiles.flatMap((t, i) => (!wet(i) && !t.blocked && [i - 1, i + 1, i - size, i + size].some((k) => map.tiles[k]?.terrain === 'shallow') ? [i] : []))
        const parts = new Map<number, Set<number>>()
        for (const i of [...map.starts.map((s) => s.y * size + s.x), ...landings]) parts.set(bank[i], (parts.get(bank[i]) ?? new Set()).add(walk[i]))
        expect([size, players, seed, ...[...parts.values()].map((p) => p.size)]).toEqual([size, players, seed, ...[...parts].map(() => 1)])
      }
    }
  }
})

it('uvolněná cesta od brodu suroviny jen přesune, žádné neubere', () => {
  for (const [size, players, seed, totals] of [[60, 2, 1, [43100, 17700, 29600, 10000]], [90, 4, 71272, [93300, 38900, 59200, 25000]], [120, 8, 1, [171500, 70000, 108800, 40000]]] as const) {
    const { tiles } = generateMap(seed, size, 'rivers', players)
    expect((['wood', 'food', 'gold', 'stone'] as const).map((kind) => tiles.reduce((n, t) => n + (t.resource === kind ? t.amount : 0), 0))).toEqual(totals)
  }
})

it('začátek zápasu nic nepoloží přes sebe na žádné mapě', () => {
  for (const [mapType, size] of cases) {
    for (const count of crowds(size)) {
      const base = defaultSettings()
      const players = Array.from({ length: count }, () => base.players[0])
      const s = createMatch({ ...base, mapType, size, players, seed: 99 })
      expect(s.players.length).toBe(count)
      const used = new Set<string>()
      for (const e of s.entities) {
        for (let y = e.y - e.radius; y <= e.y + e.radius; y++) {
          for (let x = e.x - e.radius; x <= e.x + e.radius; x++) {
            const t = tileAt(s.map, x, y)!
            expect([t.resource, t.terrain === 'water', t.blocked]).toEqual([null, false, !isUnit(e.kind)])
            expect(used.has(`${x},${y}`)).toBe(false)
            used.add(`${x},${y}`)
          }
        }
      }
    }
  }
})

it('temný les pro víc než dva chce aspoň střední mapu', () => {
  expect([minSize('blackForest', 2), minSize('blackForest', 3), minSize('arabia', 4)]).toEqual([60, 90, 60])
  for (const type of TYPES) expect([minSize(type, 5), minSize(type, 8)]).toEqual(type === 'blackForest' ? [150, 150] : [120, 120])
})

// semínka, na kterých členitý břeh spojil sousední ostrovy a vnitřní moře se vysušilo
it.each([[150, 182140], [180, 87112], [210, 7922]] as const)('ostrovy o velikosti %i se nespojí ani při členitém břehu', (size, seed) => {
  for (const players of [3, 4]) {
    const map = generateMap(seed, size, 'islands', players)
    const label = labelRegions(map)
    expect(new Set(map.starts.map((s) => label[s.y * size + s.x])).size).toBe(players)
  }
})
