import { describe, expect, it } from 'vitest'
import { RELICS } from '@shared/data/maps'
import { MAPS, MapSize, MapType, defaultSettings, minSize } from '@shared/match'
import { SIM_DT } from '@shared/constants'
import { rotate } from '@shared/sim/mapgen'
import { explore, groundOf, walkable } from '@shared/sim/pathfinding'
import { RELIC_GOLD, knownRelics, relicsAll, rememberRelics } from '@shared/sim/relics'
import { scoreOf } from '@shared/sim/score'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState, Vec, createState, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { authorize } from '../server/src/authorize'
import { parseCommand } from '../server/src/validate'
import { emptyGame, flood, foggyGame, run } from './helpers'

/** Klášter, mnich a relikvie na zemi, oba hráči mají Town Center. */
function parish(): { s: GameState; monk: Entity; abbey: Entity } {
  const s = emptyGame(40)
  spawn(s, 0, 'townCenter', 3, 36)
  spawn(s, 1, 'townCenter', 36, 3)
  const abbey = spawn(s, 0, 'monastery', 10, 20)
  const monk = spawn(s, 0, 'monk', 16, 20)
  s.relics = [{ x: 22, y: 20 }]
  return { s, monk, abbey }
}
const fetch = (s: GameState, e: Entity, queue?: true): void => applyCommand(s, { type: 'relic', ids: [e.id], gx: 22, gy: 20, ...(queue && { queue }) })

describe('relikvie a mnich', () => {
  it('mnich ji zvedne, odnese do kláštera a tam vydělává', () => {
    const { s, monk, abbey } = parish()
    fetch(s, monk)
    run(s, 6)
    expect([monk.relics, monk.task, s.relics]).toEqual([1, 'idle', []])
    applyCommand(s, { type: 'garrison', ids: [monk.id], targetId: abbey.id })
    run(s, 15)
    expect([monk.relics, abbey.relics, abbey.garrison]).toEqual([0, 1, []])
    expect(s.entities).toContain(monk)
    expect(s.news.at(-1)).toMatchObject({ kind: 'relic', player: 0, amount: 1, total: 1 })
    const { gold } = s.players[0]
    run(s, 20)
    expect(s.players[0].gold - gold).toBeCloseTo(20 * RELIC_GOLD, 5)
    expect(s.tallies[0]).toMatchObject({ relics: 1 })
    expect(scoreOf(s.tallies[0]).total).toBeGreaterThan(25)
  })

  it('jde to i rozkazy ve frontě', () => {
    const { s, monk, abbey } = parish()
    fetch(s, monk)
    applyCommand(s, { type: 'garrison', ids: [monk.id], targetId: abbey.id, queue: true })
    run(s, 20)
    expect(abbey.relics).toBe(1)
  })

  it('nikdo jiný než mnich ji nesebere a dva mniši se o ni nepodělí', () => {
    const { s, monk } = parish()
    const [v, k, other] = [spawn(s, 0, 'villager', 22, 21), spawn(s, 0, 'knight', 23, 20), spawn(s, 0, 'monk', 28, 20)]
    applyCommand(s, { type: 'relic', ids: [v.id, k.id], gx: 22, gy: 20 })
    run(s, 2)
    expect([v.task, k.task, s.relics.length]).toEqual(['idle', 'idle', 1])
    applyCommand(s, { type: 'relic', ids: [monk.id, other.id], gx: 22, gy: 20 })
    run(s, 8)
    expect(monk.relics + other.relics).toBe(1)
    expect([monk.task, other.task]).toEqual(['idle', 'idle'])
  })

  it('s relikvií jde pomaleji, nepřetahuje, neléčí a schovat se nemůže', () => {
    const { s, monk } = parish()
    const free = spawn(s, 0, 'monk', 16, 25)
    const foe = spawn(s, 1, 'soldier', 16, 30)
    const hurt = spawn(s, 0, 'knight', 17, 18)
    const inn = spawn(s, 0, 'castle', 25, 32)
    hurt.hp = 20
    monk.relics = 1
    s.relics = []
    applyCommand(s, { type: 'attack', ids: [monk.id], targetId: foe.id })
    applyCommand(s, { type: 'assist', ids: [monk.id], buildingId: hurt.id })
    run(s, 2)
    expect([monk.target, hurt.hp]).toEqual([null, 20])
    applyCommand(s, { type: 'garrison', ids: [monk.id], targetId: inn.id })
    expect(monk.task).toBe('idle')
    const from = [monk.x, free.x]
    applyCommand(s, { type: 'move', ids: [monk.id], tx: 30, ty: 20 })
    applyCommand(s, { type: 'move', ids: [free.id], tx: 30, ty: 25 })
    run(s, 2)
    expect((monk.x - from[0]) / (free.x - from[1])).toBeCloseTo(0.75, 1)
  })

  it('padlý mnich ji upustí a zbořený klášter je vydá všechny', () => {
    const { s, monk, abbey } = parish()
    monk.relics = 1
    abbey.relics = 2
    s.relics = []
    monk.hp = 0
    abbey.hp = 0
    step(s, SIM_DT)
    expect(s.relics).toHaveLength(3)
    expect(new Set(s.relics.map((r) => `${r.x},${r.y}`)).size).toBe(3)
    for (const r of s.relics) expect(walkable(groundOf(s.map, -1), r.x, r.y)).toBe(true)
    expect(s.news.filter((n) => n.kind === 'relicLost')).toHaveLength(1)
  })

  it('kdo se vzdá, nechá své relikvie ležet', () => {
    const s = emptyGame(40, 3)
    ;[[3, 3], [36, 3], [36, 36]].forEach(([x, y], i) => spawn(s, i, 'townCenter', x, y))
    spawn(s, 0, 'monastery', 10, 20).relics = 1
    applyCommand(s, { type: 'resign', player: 0 })
    run(s, 0.1)
    expect(s.relics).toHaveLength(1)
  })

  it('z potopené lodi ji vyplaví na břeh', () => {
    const { s, monk } = parish()
    flood(s.map, 25, 25, 39, 39)
    const ship = spawn(s, 0, 'transportShip', 30, 30)
    monk.relics = 1
    s.relics = []
    s.entities = s.entities.filter((e) => e !== monk)
    ship.garrison.push(monk)
    expect(relicsAll(s)).toBe(1)
    ship.hp = 0
    step(s, SIM_DT)
    expect(s.relics).toHaveLength(1)
    expect(walkable(groundOf(s.map, -1), s.relics[0].x, s.relics[0].y)).toBe(true)
  })

  it('stavba ji odsune, nezůstane pod ní', () => {
    const { s } = parish()
    const v = spawn(s, 0, 'villager', 25, 25)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 22, gy: 20 })
    expect(s.entities.some((e) => e.kind === 'house')).toBe(true)
    expect(s.relics).toHaveLength(1)
    expect(walkable(groundOf(s.map, -1), s.relics[0].x, s.relics[0].y)).toBe(true)
  })

  it('cizí a rozestavěný klášter ji nevezme', () => {
    const { s, monk, abbey } = parish()
    monk.relics = 1
    abbey.buildLeft = 5
    applyCommand(s, { type: 'garrison', ids: [monk.id], targetId: abbey.id })
    expect(monk.task).toBe('idle')
    const theirs = spawn(s, 1, 'monastery', 20, 25)
    applyCommand(s, { type: 'garrison', ids: [monk.id], targetId: theirs.id })
    expect(monk.task).toBe('idle')
  })

  it('server příkaz ověří', () => {
    const { s, monk } = parish()
    const cmd = parseCommand({ type: 'relic', ids: [monk.id], gx: 22, gy: 20, queue: true }) as Command
    expect(cmd).toEqual({ type: 'relic', ids: [monk.id], gx: 22, gy: 20, queue: true })
    expect(parseCommand({ type: 'relic', ids: [monk.id], gx: 1.5, gy: 20 })).toBe(null)
    expect(authorize(s, cmd, 0)).toEqual(cmd)
    expect(authorize(s, cmd, 1)).toBe(null)
  })
})

describe('relikvie a mlha', () => {
  function watch(s: GameState, me: number): { view: GameState; sync(): SnapMsg } {
    const [enc, dec, view] = [new SnapshotEncoder(me), new SnapshotDecoder(me), createState(structuredClone(s.map))]
    return {
      view,
      sync() {
        const msg = JSON.parse(JSON.stringify(enc.encode(s))) as SnapMsg
        dec.apply(view, msg)
        return msg
      },
    }
  }

  it('kdo ji neviděl, neví o ní, a poslat pro ni mnicha nejde', () => {
    const s = foggyGame()
    s.relics = [{ x: 20, y: 20 }]
    const monk = spawn(s, 0, 'monk', 4, 30)
    const [me, foe] = [watch(s, 0), watch(s, 1)]
    run(s, 1)
    expect(me.sync().relics).toBeUndefined()
    applyCommand(s, { type: 'relic', ids: [monk.id], gx: 20, gy: 20 })
    expect(monk.task).toBe('idle')
    spawn(s, 0, 'scoutCavalry', 18, 20)
    run(s, 0.5)
    me.sync()
    foe.sync()
    expect([me.view.relics, foe.view.relics]).toEqual([[{ x: 20, y: 20 }], []])
  })

  it('v mlze zůstane, kde ji viděl naposledy, a zmizí, až se tam podívá', () => {
    const s = foggyGame()
    s.relics = [{ x: 20, y: 20 }]
    const eyes = spawn(s, 0, 'scoutCavalry', 18, 20)
    const me = watch(s, 0)
    run(s, 0.5)
    me.sync()
    eyes.x = 5
    eyes.y = 30
    run(s, 0.5)
    me.sync()
    s.relics = [{ x: 30, y: 22 }] // někdo ji odnesl jinam
    run(s, 0.5)
    expect(me.sync().relics).toBeUndefined()
    expect(me.view.relics).toEqual([{ x: 20, y: 20 }])
    expect(knownRelics(s, 0)).toEqual([{ x: 20, y: 20 }])
    eyes.x = 18
    eyes.y = 20
    run(s, 0.5)
    expect(me.sync().relics).toEqual([])
    expect(me.view.relics).toEqual([])
  })

  it('mnich s relikvií je vidět i soupeři, počet v cizím klášteře ne', () => {
    const { s, monk, abbey } = parish()
    monk.relics = 1
    abbey.relics = 2
    const [me, foe] = [watch(s, 0), watch(s, 1)]
    me.sync()
    foe.sync()
    const held = (v: GameState): number[] => [monk, abbey].map((e) => v.entities.find((o) => o.id === e.id)!.relics)
    expect(held(me.view)).toEqual([1, 2])
    expect(held(foe.view)).toEqual([1, 0])
  })

  it('nový klient dostane relikvie v první zprávě', () => {
    const { s } = parish()
    rememberRelics(s)
    const me = watch(s, 1)
    expect(me.sync().relics).toEqual([22, 20])
    expect(me.view.relics).toEqual([{ x: 22, y: 20 }])
  })
})

describe('relikvie na začátku', () => {
  const start = (mapType: MapType, size: MapSize, players: number, seed: number): GameState => {
    const base = defaultSettings()
    return createMatch({ ...base, mapType, size, seed, players: Array.from({ length: players }, () => base.players[0]) })
  }
  const cases = (Object.keys(MAPS) as MapType[]).flatMap((type) => ([60, 90, 120, 150, 180] as const).map((size) => [type, size] as const))

  it.each(cases)('%s %i: jsou daleko od měst, dojde se k nim a každý to má stejně daleko', (type, size) => {
    for (const players of [2, 3, 4, 5, 6, 8]) {
      if (size < minSize(type, players)) continue
      for (const seed of [3, 7922, 15841]) {
        const s = start(type, size, players, seed)
        const { starts } = s.map
        const where = `${players} hráči, semínko ${seed}, ${s.relics.map((r) => `${r.x},${r.y}`).join(' ')}`
        const far = starts.map((b, k) => {
          const [ox, oy] = rotate([2, 0], b.turn) // všichni od stejných dveří
          const { cost } = explore(groundOf(s.map, k), b.x + ox, b.y + oy)
          return s.relics.map((r) => cost[r.y * size + r.x])
        })
        if (type === 'islands') {
          const own = far.map((row) => row.filter((d) => d < Infinity).length)
          expect(Math.min(...own), where).toBeGreaterThanOrEqual(1)
          expect(new Set(own).size, where).toBe(1)
          continue
        }
        expect(s.relics.length, where).toBeGreaterThanOrEqual(players === 2 ? RELICS[size] - 1 : 1)
        expect(s.relics.length, where).toBeLessThanOrEqual(Math.max(RELICS[size], players > 4 ? players + 1 : 4))
        if (players > 4) expect(s.relics.length, where).toBeGreaterThanOrEqual(players)
        // v malé Aréně pro čtyři může k cizí překážet ložisko uprostřed
        if (size > 60 || players === 2) expect(far.flat().every((d) => d < Infinity), where).toBe(true)
        const near = far.map((row) => Math.min(...row))
        expect(Math.max(...near) / Math.min(...near), where).toBeLessThan(1.51)
        const away = (r: Vec): number => Math.min(...starts.map((b) => Math.hypot(b.x - r.x, b.y - r.y)))
        for (const r of s.relics) expect(away(r), where).toBeGreaterThanOrEqual(12)
      }
    }
  })

  it('stejné semínko dá stejné relikvie', () => {
    expect(start('arabia', 90, 2, 5).relics).toEqual(start('arabia', 90, 2, 5).relics)
    expect(start('arabia', 90, 2, 5).relics).not.toEqual(start('arabia', 90, 2, 6).relics)
  })
})
