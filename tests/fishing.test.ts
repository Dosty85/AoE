import { describe, expect, it } from 'vitest'
import { FISH } from '@shared/data/maps'
import { MAPS, MapSize, MapType } from '@shared/match'
import { generateMap } from '@shared/sim/mapgen'
import { groundOf, labelRegions } from '@shared/sim/pathfinding'
import { startFog } from '@shared/sim/sight'
import { GameState, spawn } from '@shared/sim/state'
import { applyCommand, canPlace } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { GameMap, tileAt } from '@shared/types'
import { emptyGame, flood, run } from './helpers'

/** Vlevo souš, od sloupce 10 moře. */
function bay(): GameState {
  const s = emptyGame(30)
  flood(s.map, 10, 0, 29, 29)
  spawn(s, 0, 'townCenter', 3, 3)
  spawn(s, 1, 'townCenter', 3, 26)
  return s
}
const fish = (map: GameMap, x: number, y: number, amount = 200): void => void Object.assign(tileAt(map, x, y)!, { resource: 'food', amount })

describe('rybolov', () => {
  it('rybářská loď loví a vozí úlovek do přístavu, pak pokračuje na další hejno', () => {
    const s = bay()
    spawn(s, 0, 'dock', 10, 15)
    fish(s.map, 16, 15, 12)
    fish(s.map, 19, 15)
    const ship = spawn(s, 0, 'fishingShip', 13, 15)
    const before = s.players[0].food
    applyCommand(s, { type: 'gather', ids: [ship.id], gx: 16, gy: 15 })
    run(s, 40)
    expect(s.players[0].food).toBeGreaterThan(before + 20)
    expect(tileAt(s.map, 16, 15)).toMatchObject({ resource: null, blocked: true, terrain: 'water' })
    expect(ship.gather).toMatchObject({ gx: 19 })
  })

  it('loď neveze ryby do mlýna a na bobule ani dřevo nejde', () => {
    const s = bay()
    spawn(s, 0, 'mill', 8, 15)
    Object.assign(tileAt(s.map, 9, 20)!, { resource: 'food', amount: 100, blocked: true })
    fish(s.map, 11, 15)
    const ship = spawn(s, 0, 'fishingShip', 12, 15)
    const { food } = s.players[0]
    applyCommand(s, { type: 'gather', ids: [ship.id], gx: 9, gy: 20 })
    expect(ship.task).toBe('idle')
    applyCommand(s, { type: 'gather', ids: [ship.id], gx: 11, gy: 15 })
    run(s, 20)
    expect(s.players[0].food).toBe(food)
    expect(ship.carry).toBeGreaterThan(9)
  })

  it('vesničan loví ze břehu, na hloubku nedosáhne', () => {
    const s = bay()
    spawn(s, 0, 'mill', 6, 15)
    fish(s.map, 10, 15)
    fish(s.map, 20, 15, 225)
    const v = spawn(s, 0, 'villager', 9, 12)
    const { food } = s.players[0]
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 15 })
    run(s, 15)
    expect(s.players[0].food).toBeGreaterThanOrEqual(food + 10)
    expect(tileAt(s.map, Math.round(v.x), Math.round(v.y))!.terrain).toBe('grass')
    flood(s.map, 10, 15, 10, 15)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 20, gy: 15 })
    expect(v.task).toBe('idle')
  })

  it('kdo dotěžil keře, nejde sám rybařit, a loď nestaví', () => {
    const s = bay()
    Object.assign(tileAt(s.map, 7, 15)!, { resource: 'food', amount: 1, blocked: true })
    fish(s.map, 10, 15)
    spawn(s, 0, 'mill', 5, 12)
    const v = spawn(s, 0, 'villager', 8, 16)
    const ship = spawn(s, 0, 'fishingShip', 12, 20)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 7, gy: 15 })
    run(s, 10)
    expect(v.task).toBe('idle')
    applyCommand(s, { type: 'build', player: 0, ids: [ship.id], kind: 'house', gx: 8, gy: 20 })
    expect(ship.task).toBe('idle')
  })

  it('vylovené hejno zůstane i na klientovi vodou', () => {
    const [s, view] = [bay(), bay()]
    for (const g of [s, view]) fish(g.map, 16, 15)
    startFog(s, 'revealed')
    Object.assign(tileAt(s.map, 16, 15)!, { resource: null, amount: 0 })
    run(s, 0.3)
    const msg = new SnapshotEncoder(0).encode(s)
    new SnapshotDecoder(0).apply(view, JSON.parse(JSON.stringify(msg)))
    expect(tileAt(view.map, 16, 15)).toEqual(tileAt(s.map, 16, 15))
  })
})

const isFish = (t: GameMap['tiles'][number]): boolean => t.resource === 'food' && t.terrain === 'water'
const TYPES = Object.keys(MAPS) as MapType[]
const SIZES: MapSize[] = [60, 90, 120, 150, 180, 210]

describe.each(TYPES)('ryby na mapě %s', (type) => {
  it.each(SIZES)('velikost %i: tolik, kolik má, a každý hráč stejně daleko', (size) => {
    const i = SIZES.indexOf(size)
    for (const players of [2, 4])
      for (const seed of [3, 7922, 15841]) {
        const map = generateMap(seed, size, type, players)
        const all = map.tiles.flatMap((t, k) => (isFish(t) ? [{ x: k % size, y: Math.floor(k / size), amount: t.amount }] : []))
        const want = (FISH[type]?.shore[i] ?? 0) + (FISH[type]?.deep[i] ?? 0)
        // na malém Yucatánu pro čtyři se laguny nemusí vejít
        if (want && players === 2) expect(all.length / want, `${players} ${seed}`).toBeGreaterThan(0.6)
        expect(all.length).toBeLessThanOrEqual(want + 4)
        if (type === 'coast' && players === 4) continue // druhá dvojice začíná ve vnitrozemí
        const far = map.starts.map((s) => all.map((f) => `${(f.x - s.x) ** 2 + (f.y - s.y) ** 2} ${f.amount}`).sort())
        for (const other of far) expect(other).toEqual(far[0])
      }
  })
})

/** Číslo největší oblasti. */
function largest(label: Uint16Array): number {
  const n = new Map<number, number>()
  for (const l of label) if (l) n.set(l, (n.get(l) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0][0]
}

describe('mapy s vodou', () => {
  it.each(['islands', 'coast'] as const)('%s: u každé přímořské základny jde postavit přístav na společné moře', (type) => {
    for (const size of SIZES)
      for (const players of [2, 3, 4])
        for (const seed of [3, 7922, 15841, 23760, 31]) {
          const map = generateMap(seed, size, type, players)
          const land = labelRegions(map)
          const sea = labelRegions(groundOf(map, -1, true))
          const main = largest(sea)
          const ports = map.starts.slice(0, type === 'coast' ? 2 : players).map((s) => {
            let n = 0
            for (let y = 1; y < size - 1; y++)
              for (let x = 1; x < size - 1; x++) {
                if ((x - s.x) ** 2 + (y - s.y) ** 2 > (size * 0.4) ** 2 || !canPlace(map, x, y, 1, true)) continue
                let [shore, water] = [false, false]
                for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
                  const k = (y + b) * size + x + a
                  shore ||= !!tileAt(map, x + a, y + b) && land[k] === land[s.y * size + s.x]
                  water ||= !!tileAt(map, x + a, y + b) && sea[k] === main
                }
                if (shore && water) n++
              }
            return n
          })
          expect(Math.min(...ports), `${size} ${players} ${seed}`).toBeGreaterThan(5)
        }
  })
})
