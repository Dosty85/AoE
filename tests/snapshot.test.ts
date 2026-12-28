import { describe, expect, it } from 'vitest'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { GameState, addPlayer, createState, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { emptyGame, newMatch, putResource, run } from './helpers'

/** Klient: stejná mapa bez budov a stav jen ze zpráv, které prošly textem. */
function client(server: GameState, me: number) {
  const map = structuredClone(server.map)
  for (const t of map.tiles) if (!t.resource && t.terrain !== 'water') t.blocked = false
  const state = createState(map)
  const encoder = new SnapshotEncoder(me)
  const decoder = new SnapshotDecoder(me)
  return {
    state,
    sync(depleted: number[] = []): number {
      const text = JSON.stringify(encoder.encode(server, depleted))
      decoder.apply(state, JSON.parse(text))
      return text.length
    },
  }
}

describe('N-12: změnový snapshot', () => {
  it('klient má po každé zprávě stejný stav jako server', () => {
    const s = newMatch()
    const c = client(s, 0)
    c.sync()
    const mine = s.entities.filter((e) => e.owner === 0 && e.kind === 'villager').map((e) => e.id)
    applyCommand(s, { type: 'move', ids: mine, tx: 20, ty: 20 })
    applyCommand(s, { type: 'build', ids: [mine[0]], player: 0, kind: 'house', gx: 16, gy: 16 })
    for (let i = 0; i < 200; i++) {
      step(s, 0.05)
      if (i === 100) s.entities.find((e) => e.owner === 1 && e.kind === 'house')!.hp = 0
      c.sync()
    }
    expect(c.state.tick).toBe(s.tick)
    const look = (g: GameState) =>
      g.entities.map((e) => [e.id, e.owner, e.kind, Math.round(e.x * 100), Math.round(e.y * 100), Math.ceil(e.hp), e.maxHp, e.act, e.face, e.radius])
    expect(look(c.state)).toEqual(look(s))
    expect(c.state.map.tiles.map((t) => t.blocked)).toEqual(s.map.tiles.map((t) => t.blocked))
  })

  it('majitel vidí frontu, shromaždiště, úkol a zásoby, soupeř ne', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    putResource(s.map, 10, 5, 'gold')
    const v = spawn(s, 0, 'villager', 9, 6)
    const [own, foe] = [client(s, 0), client(s, 1)]
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 10, gy: 5 })
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 5 })
    run(s, 3)
    own.sync()
    foe.sync()
    const [b, w] = own.state.entities
    expect(b.queue).toEqual([{ kind: 'villager', left: 3, total: 6 }])
    expect(b.rally).toEqual({ x: 10, y: 5, resource: 'gold' })
    expect([w.task, w.carryKind, w.carry]).toEqual(['gather', 'gold', Math.floor(v.carry)])
    expect(own.state.players[0].food).toBe(150)
    const [fb, fw] = foe.state.entities
    expect([fb.queue, fb.rally, fw.task, fw.carryKind]).toEqual([[], null, 'idle', 'gold'])
    expect(foe.state.players[0].food).toBe(0)
  })

  it('vylepšení změní druh i u klienta, technologie soupeře zůstanou tajné', () => {
    const s = createState(emptyGame().map)
    addPlayer(s, 'franks')
    addPlayer(s, 'mayans')
    s.players[0].age = 'castle'
    const b = spawn(s, 0, 'stable', 5, 5)
    spawn(s, 0, 'townCenter', 14, 14)
    const k = spawn(s, 0, 'knight', 9, 9)
    const [own, foe] = [client(s, 0), client(s, 1)]
    own.sync()
    foe.sync()
    expect(foe.state.entities[2].maxHp).toBe(120)
    s.players[0].age = 'imperial'
    Object.assign(s.players[0], { food: 999, gold: 999 })
    applyCommand(s, { type: 'research', buildingId: b.id, tech: 'up:cavalier' })
    own.sync()
    expect(own.state.entities[0].queue).toEqual([{ kind: 'up:cavalier', left: 24, total: 24 }])
    run(s, 25)
    own.sync()
    foe.sync()
    for (const c of [own, foe]) {
      expect(c.state.players.map((p) => [p.civ, p.age])).toEqual([['franks', 'imperial'], ['mayans', 'dark']])
      expect([c.state.entities[2].kind, c.state.entities[2].maxHp]).toEqual(['cavalier', k.maxHp])
    }
    expect([own.state.players[0].techs, foe.state.players[0].techs]).toEqual([['up:cavalier'], []])
  })

  it('schovaná jednotka zmizí a vrátí se, posádku a zásobu pole vidí jen majitel', () => {
    const s = emptyGame()
    const tower = spawn(s, 0, 'watchTower', 10, 10)
    const man = spawn(s, 0, 'archer', 10, 12)
    spawn(s, 0, 'farm', 4, 4)
    spawn(s, 0, 'stoneWall', 15, 15)
    const [own, foe] = [client(s, 0), client(s, 1)]
    own.sync()
    foe.sync()
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: tower.id })
    run(s, 1)
    own.sync()
    foe.sync()
    expect(own.state.entities[0].garrison.map((e) => [e.id, e.kind])).toEqual([[man.id, 'archer']])
    expect(foe.state.entities[0].garrison).toEqual([])
    expect([own.state.entities[1].food, foe.state.entities[1].food]).toEqual([180, 0])
    applyCommand(s, { type: 'ungarrison', id: tower.id })
    Object.assign(s.players[0], { wood: 99, age: 'feudal', stone: 99, out: false })
    applyCommand(s, { type: 'build', player: 0, ids: [man.id], kind: 'gate', gx: 15, gy: 15 })
    own.sync()
    expect(own.state.map.tiles[15 * 20 + 15]).toMatchObject({ blocked: true, gate: 0 })
    expect(own.state.entities.map((e) => e.id)).toEqual(s.entities.map((e) => e.id))
    expect(own.state.map.tiles.map((t) => [t.gate, !!t.farm])).toEqual(s.map.tiles.map((t) => [t.gate, !!t.farm]))
  })

  it('stavba posílá průběh, dostavěná je hotová', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 4, 6)
    const c = client(s, 1)
    applyCommand(s, { type: 'build', ids: [v.id], player: 0, kind: 'house', gx: 5, gy: 5 })
    run(s, 4)
    c.sync()
    const b = c.state.entities[1]
    expect(b.buildLeft).toBeCloseTo(s.entities[1].buildLeft, 0)
    run(s, 6)
    c.sync()
    expect(c.state.entities[1].buildLeft).toBe(0)
  })

  it('výstřel dorazí jednou a po dopadu zmizí', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 5, 5)
    const foe = spawn(s, 1, 'villager', 11, 5)
    foe.hp = foe.maxHp = 1000
    const c = client(s, 1)
    step(s, 0.05)
    c.sync()
    expect(c.state.shots).toEqual(s.shots)
    for (let i = 0; i < 15; i++) {
      step(s, 0.05)
      c.sync()
    }
    expect(c.state.shots).toEqual(s.shots)
    expect(c.state.shots.length).toBeLessThanOrEqual(1)
  })

  it('kdo se připojí později, dostane všechno', () => {
    const s = newMatch()
    run(s, 2)
    const c = client(s, 1)
    c.sync()
    expect(c.state.entities.length).toBe(s.entities.length)
  })

  it('zápas o 200 jednotkách, z nichž 50 jde, se vejde pod 0,5 Mb/s', () => {
    const s = emptyGame(96)
    for (let i = 0; i < 200; i++) spawn(s, i % 2, 'villager', 2 + (i % 40) * 2, 2 + Math.floor(i / 40) * 4)
    const c = client(s, 0)
    c.sync()
    applyCommand(s, { type: 'move', ids: s.entities.slice(0, 50).map((e) => e.id), tx: 60, ty: 85 })
    let bytes = 0
    let walking = 0
    for (let i = 0; i < 200; i++) {
      step(s, 0.05)
      bytes += c.sync()
      walking += s.entities.filter((e) => e.path.length).length
    }
    expect(walking / 200).toBeGreaterThan(49)
    const mbit = (bytes * 8) / 10 / 1e6
    expect(mbit).toBeLessThan(0.5)
  })
})
