import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState, isUnit, spawn } from '@shared/sim/state'
import { applyCommand, siteFree } from '@shared/sim/step'
import { generateMap } from '@shared/sim/mapgen'
import { groundOf, labelRegions } from '@shared/sim/pathfinding'
import { afloat } from '@shared/sim/water'
import { tileAt } from '@shared/types'
import { run } from './helpers'

const start = (size: 60 | 90 | 120, players: number, seed = 5): GameState => {
  const base = defaultSettings()
  return createMatch({ ...base, fog: 'revealed', mapType: 'islands', size, seed, players: Array.from({ length: players }, () => base.players[0]) })
}

describe('Ostrovy', () => {
  it('každý ostrov má dost na celý zápas a k ničemu není cesta zarostlá', () => {
    const enough = { wood: { 60: 9500, 90: 17000, 120: 25000 }, food: { 60: 1900, 90: 3000, 120: 3000 }, gold: { 60: 3600, 90: 6000, 120: 6000 }, stone: { 60: 1700, 90: 2900, 120: 2900 } }
    for (const size of [60, 90, 120] as const)
      for (const players of [2, 4])
        for (const seed of [2, 5, 99]) {
          const map = generateMap(seed, size, 'islands', players) // ještě bez budov, pod Town Center by nebylo kam dojít
          const label = labelRegions(map)
          for (const kind of ['wood', 'food', 'gold', 'stone'] as const) {
            const all = map.tiles.flatMap((t, i) => (t.resource === kind && t.terrain !== 'water' ? [{ x: i % size, y: Math.floor(i / size), amount: t.amount }] : []))
            expect(all.reduce((n, t) => n + t.amount, 0) / players).toBeGreaterThanOrEqual(enough[kind][size])
            for (const { x, y } of map.starts) {
              const mine = all.filter((t) => map.starts.every((s) => (s.x - t.x) ** 2 + (s.y - t.y) ** 2 >= (x - t.x) ** 2 + (y - t.y) ** 2))
              const near = mine.filter((t) => {
                for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (tileAt(map, t.x + a, t.y + b) && label[(t.y + b) * size + t.x + a] === label[y * size + x]) return true
                return false
              })
              expect(near.length / mine.length).toBeGreaterThan(0.4) // střed hlubokého lesa se odkryje, až se k němu prokácí
            }
          }
        }
  })

  it('voda je jedno moře, z rohové louže by loď nevyplula', () => {
    for (const size of [60, 90, 120, 150, 180])
      for (const players of size < 120 ? [2, 3, 4] : [2, 3, 4, 5, 8])
        for (let seed = 1; seed <= (size < 150 ? 25 : 8); seed++) expect(new Set(labelRegions(groundOf(generateMap(seed, size, 'islands', players), -1, true)).filter(Boolean)).size).toBe(1)
  })

  it('zápas jde dohrát: přístav, transport, výsadek a zbořené Town Center', () => {
    const s = start(60, 2)
    const [p] = s.players
    Object.assign(p, { wood: 9999, food: 9999, gold: 9999, stone: 9999 })
    const home = s.entities.find((e) => e.owner === 0 && e.kind === 'townCenter')!
    const foe = s.entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!
    const spots: { x: number; y: number }[] = []
    for (let y = 1; y < 47; y++) for (let x = 1; x < 47; x++) if (siteFree(s, 0, 'dock', x, y)) spots.push({ x, y })
    const away = (q: { x: number; y: number }): number => (q.x - home.x) ** 2 + (q.y - home.y) ** 2 + ((q.x - foe.x) ** 2 + (q.y - foe.y) ** 2) * 0.5
    const [at] = spots.sort((a, b) => away(a) - away(b))
    const crew = s.entities.filter((e) => e.owner === 0 && e.kind === 'villager').map((e) => e.id)
    applyCommand(s, { type: 'build', player: 0, ids: crew, kind: 'dock', gx: at.x, gy: at.y })
    run(s, 25)
    const dock = s.entities.find((e) => e.kind === 'dock')!
    expect(dock.buildLeft).toBe(0)
    applyCommand(s, { type: 'train', buildingId: dock.id, unit: 'transportShip' })
    run(s, 14)
    const ship = s.entities.find((e) => e.kind === 'transportShip')!
    const army: Entity[] = Array.from({ length: 14 }, (_, i) => spawn(s, 0, 'champion', home.x - 2 + (i % 5), home.y + 2 + Math.floor(i / 5)))
    army.push(spawn(s, 0, 'siegeRam', home.x + 2, home.y + 2))
    applyCommand(s, { type: 'garrison', ids: army.map((e) => e.id), targetId: ship.id })
    run(s, 30)
    expect(ship.garrison).toHaveLength(15)
    applyCommand(s, { type: 'unload', ids: [ship.id], tx: foe.x, ty: foe.y })
    run(s, 25)
    expect(ship.garrison).toHaveLength(0)
    for (const e of s.entities) if (isUnit(e.kind)) expect(tileAt(s.map, Math.round(e.x), Math.round(e.y))!.terrain === 'water').toBe(afloat(e.kind))
    applyCommand(s, { type: 'attack', ids: army.map((e) => e.id), targetId: foe.id })
    run(s, 60)
    expect([s.over, s.winners]).toEqual([true, [0]])
  })
})
