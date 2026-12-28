import { describe, expect, it } from 'vitest'
import { Entity, GameState, createState, isUnit, setBuildingBlocked, spawn } from '@shared/sim/state'
import { applyCommand, canPlace, siteFree } from '@shared/sim/step'
import { groundOf, walkable } from '@shared/sim/pathfinding'
import { afloat } from '@shared/sim/water'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { tileAt } from '@shared/types'
import { emptyGame, flood, run } from './helpers'

/** Vlevo souš, od sloupce 10 moře. */
function shore(size = 30): GameState {
  const s = emptyGame(size)
  flood(s.map, 10, 0, size - 1, size - 1)
  for (const p of s.players) Object.assign(p, { wood: 9999, food: 9999, gold: 9999, stone: 9999, age: 'imperial' })
  spawn(s, 0, 'townCenter', 3, 3)
  spawn(s, 1, 'townCenter', 3, size - 4)
  return s
}
const terrain = (s: GameState, e: Entity): string => tileAt(s.map, Math.round(e.x), Math.round(e.y))!.terrain
/** Každý stojí jen tam, kam patří. */
function allAtHome(s: GameState): void {
  for (const e of s.entities) if (isUnit(e.kind)) expect([e.kind, afloat(e.kind) ? walkable(groundOf(s.map, e.owner, true), Math.round(e.x), Math.round(e.y)) : terrain(s, e) !== 'water']).toEqual([e.kind, true])
}

describe('pohyb po vodě', () => {
  it('loď pluje jen po vodě a přes brod, pěší jen po souši a přes brod', () => {
    const s = shore()
    flood(s.map, 15, 0, 15, 29, 'grass')
    flood(s.map, 15, 20, 15, 20, 'shallow')
    const ship = spawn(s, 0, 'galley', 12, 5)
    const man = spawn(s, 0, 'soldier', 15, 2)
    applyCommand(s, { type: 'move', ids: [ship.id], tx: 20, ty: 5 })
    applyCommand(s, { type: 'move', ids: [man.id], tx: 15, ty: 25 })
    for (let i = 0; i < 40; i++) {
      run(s, 0.5)
      allAtHome(s)
    }
    expect([Math.round(ship.x), Math.round(ship.y)]).toEqual([20, 5])
    expect([Math.round(man.x), Math.round(man.y)]).toEqual([15, 25])
  })

  it('rozkaz na druhou stranu dovede každého aspoň na jeho břeh', () => {
    const s = shore()
    const ships = [0, 1, 2].map((i) => spawn(s, 0, 'galley', 20, 10 + 2 * i))
    const men = [0, 1, 2].map((i) => spawn(s, 0, 'soldier', 5, 10 + i))
    const ids = [...men, ...ships].map((e) => e.id)
    applyCommand(s, { type: 'move', ids, tx: 25, ty: 15 })
    run(s, 12)
    allAtHome(s)
    for (const m of men) expect(m.x).toBeGreaterThanOrEqual(8)
    for (const e of ships) expect(e.x).toBeGreaterThan(22)
    applyCommand(s, { type: 'attackMove', ids, tx: 2, ty: 15 })
    run(s, 15)
    allAtHome(s)
    for (const e of ships) expect(e.x).toBeLessThan(13)
  })

  it('lodě se rozestoupí a nikdo nevyjede na břeh ani v tlačenici', () => {
    const s = shore()
    const ships = Array.from({ length: 12 }, (_, i) => spawn(s, 0, 'galley', 10, 10 + (i % 3)))
    run(s, 10)
    allAtHome(s)
    for (const a of ships) for (const b of ships) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.1)
  })
})

describe('přístav', () => {
  it('stojí na břehu: část na souši, střed ve vodě a z obou stran volno', () => {
    const { map } = shore()
    expect(canPlace(map, 10, 15, 1, true)).toBe(true)
    expect(canPlace(map, 9, 15, 1, true)).toBe(false) // střed na souši
    expect(canPlace(map, 12, 15, 1, true)).toBe(false) // celý ve vodě
    expect(canPlace(map, 10, 15, 1)).toBe(false) // obyčejná budova do vody nesmí
    const inland = emptyGame()
    flood(inland.map, 8, 8, 8, 8)
    expect(canPlace(inland.map, 8, 8, 1, true)).toBe(false) // z louže se nevypluje
  })

  it('vesničan ho postaví ze břehu a loď z něj vyjede na vodu', () => {
    const s = shore()
    const v = spawn(s, 0, 'villager', 7, 15)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'dock', gx: 10, gy: 15 })
    run(s, 20)
    const dock = s.entities.find((e) => e.kind === 'dock')!
    expect(dock.buildLeft).toBe(0)
    applyCommand(s, { type: 'train', buildingId: dock.id, unit: 'fishingShip' })
    applyCommand(s, { type: 'train', buildingId: dock.id, unit: 'galley' })
    run(s, 25)
    const ships = s.entities.filter((e) => afloat(e.kind))
    expect(ships.map((e) => e.kind).sort()).toEqual(['fishingShip', 'galley'])
    allAtHome(s)
  })

  it('je překážkou pro lodě, po zboření je pod ním zase voda, i u klienta', () => {
    const s = shore()
    const dock = spawn(s, 0, 'dock', 10, 15)
    const open = (g: GameState): boolean[] => [walkable(groundOf(g.map, 0, true), 11, 15), walkable(groundOf(g.map, 0), 11, 15), walkable(groundOf(g.map, 0), 9, 15)]
    expect(open(s)).toEqual([false, false, false])
    const [enc, dec, view] = [new SnapshotEncoder(0), new SnapshotDecoder(0), createState(shore().map)]
    view.map.tiles.forEach((t) => delete t.built)
    const sync = (): void => dec.apply(view, JSON.parse(JSON.stringify(enc.encode(s))))
    sync()
    expect(open(view)).toEqual([false, false, false])
    setBuildingBlocked(s, dock, false)
    s.entities = s.entities.filter((e) => e !== dock)
    sync()
    for (const g of [s, view]) expect(open(g)).toEqual([true, false, true])
  })

  it('nestaví se přes cizí loď', () => {
    const s = shore()
    expect(siteFree(s, 0, 'dock', 10, 15)).toBe(true)
    spawn(s, 1, 'galley', 11, 15)
    expect(siteFree(s, 0, 'dock', 10, 15)).toBe(false)
  })

  it('schovaní z přístavu vyjdou na souš, i když ho zboří', () => {
    const s = shore()
    const dock = spawn(s, 0, 'dock', 10, 15)
    const men = [0, 1].map((i) => spawn(s, 0, 'villager', 8, 14 + i))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: dock.id })
    run(s, 2)
    expect(dock.garrison).toHaveLength(2)
    dock.hp = 0
    run(s, 0.5)
    expect(s.entities.filter((e) => e.kind === 'villager')).toHaveLength(2)
    allAtHome(s)
  })
})
