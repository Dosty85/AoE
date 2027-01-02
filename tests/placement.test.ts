import { describe, expect, it } from 'vitest'
import { BUILDING_COST } from '@shared/constants'
import { spawn } from '@shared/sim/state'
import { Placement } from '../client/src/input/placement'
import { emptyGame } from './helpers'

describe('umisťování', () => {
  it('druhý výběr nahradí první', () => {
    const p = new Placement()
    p.start('house')
    p.start('barracks')
    expect(p.kind).toBe('barracks')
    p.cancel()
    expect(p.kind).toBe(null)
  })

  it('klik pošle vybrané vesničany stavět a skončí', () => {
    const p = new Placement()
    p.start('house')
    expect(p.confirm(emptyGame(), 0, 4, 5, false, [7])).toEqual({ type: 'build', ids: [7], player: 0, kind: 'house', gx: 4, gy: 5 })
    expect(p.kind).toBe(null)
  })

  it('se Shiftem pokračuje, dokud je z čeho stavět', () => {
    const s = emptyGame()
    const p = new Placement()
    p.start('house')
    s.players[0].wood = BUILDING_COST.house.wood! * 2
    expect(p.confirm(s, 0, 4, 5, true, [7])).not.toBe(null)
    expect(p.kind).toBe('house')
    s.players[0].wood = BUILDING_COST.house.wood!
    expect(p.confirm(s, 0, 6, 5, true, [7])).not.toBe(null)
    expect(p.kind).toBe(null)
  })

  it('na obsazeném místě nic nevydá a umisťuje se dál', () => {
    const s = emptyGame()
    spawn(s, 0, 'house', 4, 5)
    const p = new Placement()
    p.start('house')
    expect(p.confirm(s, 0, 4, 5, false, [7])).toBe(null)
    expect(p.kind).toBe('house')
  })

  it('cizí jednotka na místě překáží, vlastní uhne', () => {
    const s = emptyGame()
    const p = new Placement()
    p.start('house')
    const unit = spawn(s, 1, 'soldier', 4, 5)
    expect(p.confirm(s, 0, 4, 5, false, [7])).toBe(null)
    unit.owner = 0
    expect(p.confirm(s, 0, 4, 5, false, [7])).not.toBe(null)
  })
})

describe('zeď, brána a pole', () => {
  it('zeď se táhne odkud kam a náhled řekne počet i cenu', () => {
    const s = emptyGame()
    s.players[0].stone = 1000
    const p = new Placement()
    p.start('stoneWall')
    p.from = { gx: 3, gy: 4 }
    const plan = p.plan(s, 0, { gx: 8, gy: 4 })
    expect(plan).toMatchObject({ count: 6, short: 0, cost: { stone: 30 } })
    expect(plan.tiles[0]).toEqual({ gx: 3, gy: 4, ok: true })
    expect(p.confirm(s, 0, 8, 4, false, [7])).toEqual({ type: 'buildLine', ids: [7], player: 0, kind: 'stoneWall', gx: 3, gy: 4, tx: 8, ty: 4 })
    expect(p.kind).toBe(null)
  })

  it('na co nejsou suroviny, to je červené a do ceny se nepočítá', () => {
    const s = emptyGame()
    s.players[0].stone = 12
    spawn(s, 1, 'house', 4, 4)
    const p = new Placement()
    p.start('stoneWall')
    p.from = { gx: 3, gy: 4 }
    const plan = p.plan(s, 0, { gx: 8, gy: 4 })
    expect(plan.tiles.map((t) => t.ok)).toEqual([true, false, true, false, false, false])
    expect(plan).toMatchObject({ count: 2, short: 3, cost: { stone: 10 } })
  })

  it('přes vlastní zeď se jen pokračuje', () => {
    const s = emptyGame()
    s.players[0].stone = 1000
    spawn(s, 0, 'stoneWall', 4, 4)
    const p = new Placement()
    p.start('stoneWall')
    p.from = { gx: 3, gy: 4 }
    expect(p.plan(s, 0, { gx: 5, gy: 4 }).tiles.map((t) => t.gx)).toEqual([3, 5])
  })

  it('jeden klik postaví jeden dílek a se Shiftem se táhne další', () => {
    const s = emptyGame()
    s.players[0].wood = 100
    const p = new Placement()
    p.start('palisadeWall')
    expect(p.confirm(s, 0, 5, 5, true, [])).toMatchObject({ type: 'buildLine', gx: 5, gy: 5, tx: 5, ty: 5 })
    expect(p.kind).toBe('palisadeWall')
    expect(p.from).toBe(null)
  })

  it('brána jde do vlastní zdi, do cizí ne', () => {
    const s = emptyGame()
    spawn(s, 0, 'palisadeWall', 4, 4)
    spawn(s, 1, 'palisadeWall', 8, 4)
    const p = new Placement()
    p.start('palisadeGate')
    expect(p.confirm(s, 0, 8, 4, false, [7])).toBe(null)
    expect(p.confirm(s, 0, 4, 4, false, [7])).toMatchObject({ type: 'build', kind: 'palisadeGate', gx: 4, gy: 4 })
  })

  it('náhled brány ukáže natočení podle zdi a překážku na jejím kraji', () => {
    const s = emptyGame()
    for (const y of [3, 4, 5]) spawn(s, 0, 'palisadeWall', 4, y)
    const p = new Placement()
    p.start('palisadeGate')
    expect(p.plan(s, 0, { gx: 4, gy: 7 })).toMatchObject({ count: 1, tiles: [{ gx: 4, gy: 7, axis: 'y', ok: true }] })
    expect(p.plan(s, 0, { gx: 12, gy: 12 }).tiles[0]).toMatchObject({ axis: 'x', ok: true })
    spawn(s, 0, 'house', 4, 8)
    expect(p.plan(s, 0, { gx: 4, gy: 7 })).toMatchObject({ count: 0, tiles: [{ axis: 'y', ok: false }] })
  })

  it('zeď tažená přes vlastní bránu ji vynechá', () => {
    const s = emptyGame()
    s.players[0].stone = 1000
    spawn(s, 0, 'gate', 6, 4, 0, 'x')
    const p = new Placement()
    p.start('stoneWall')
    p.from = { gx: 3, gy: 4 }
    expect(p.plan(s, 0, { gx: 9, gy: 4 })).toMatchObject({ count: 4, tiles: [3, 4, 8, 9].map((gx) => ({ gx, gy: 4, ok: true })) })
  })

  it('pole se přisune těsně k mlýnu, dům ne', () => {
    const s = emptyGame()
    s.players[0].wood = 500
    spawn(s, 0, 'mill', 6, 6)
    const p = new Placement()
    p.start('farm')
    expect(p.confirm(s, 0, 8, 6, false, [7])).toMatchObject({ kind: 'farm', gx: 9, gy: 6 })
    p.start('house')
    expect(p.confirm(s, 0, 6, 6, false, [7])).toBe(null)
  })
})
