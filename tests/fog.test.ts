import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { createMatch, matchMap } from '@shared/sim/setup'
import { canSee, isExplored, knownTo, seesTile, startFog } from '@shared/sim/sight'
import { Entity, GameState, Shot, createState, spawn } from '@shared/sim/state'
import { applyCommand, siteFree, step } from '@shared/sim/step'
import { tell } from '@shared/sim/customs'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { capture, soundEvents } from '../client/src/audio/events'
import { LocalDriver } from '../client/src/game/driver'
import { foggyGame, putResource, run } from './helpers'

/** Klient hráče: stejná krajina bez budov, dál zná jen zprávy, které prošly textem. */
function client(server: GameState, me: number) {
  const map = structuredClone(server.map)
  for (const t of map.tiles) if (!t.resource && t.terrain !== 'water') t.blocked = false
  const state = createState(map)
  const encoder = new SnapshotEncoder(me)
  const decoder = new SnapshotDecoder(me)
  return {
    state,
    sync(): { msg: SnapMsg; text: string } {
      const text = JSON.stringify(encoder.encode(server))
      const msg = JSON.parse(text)
      decoder.apply(state, msg)
      return { msg, text }
    },
  }
}

const put = (e: Entity, x: number, y: number): void => void Object.assign(e, { x, y, path: [], target: null, home: null })
const LOOK = 0.3

describe('filtr: klient dostane jen to, co hráč vidí', () => {
  it('ve zprávě není nic z toho, co je v mlze', () => {
    const s = foggyGame()
    s.nextId = 770001
    const [unit, house] = [spawn(s, 1, 'knight', 31.37, 17.59), spawn(s, 1, 'house', 27, 23)]
    s.items.push({ id: 770010, kind: 'marble', x: 29, y: 31, gold: 11177, until: 99177 })
    putResource(s.map, 33, 29, 'gold')
    startFog(s, 'hidden')
    s.nextId = 770020
    tell(s, 'marble', 1, { x: 29.123, y: 31.123 })
    const c = client(s, 0)
    c.sync()
    s.shots.push(shot({ id: 770030, by: unit.id, from: { x: 31.37, y: 17.59 }, to: { x: 33.71, y: 19.63 }, target: 770031 }))
    unit.x += 1
    house.hp = 0
    s.map.tiles[29 * 40 + 33].resource = null
    s.tick = 4
    step(s, 0.05)
    const { text, msg } = c.sync()
    const first = JSON.stringify(new SnapshotEncoder(0).encode(s))
    for (const t of [text, first]) {
      for (const secret of [`${unit.id}`, `${house.id}`, '3137', '3237', '1759', '770010', '11177', '29.123', '31.123', '770030', '31.37', '33.71', `${29 * 40 + 33}`]) {
        expect(t.includes(secret), secret).toBe(false)
      }
    }
    expect([msg.add, msg.set, msg.del, msg.hid, msg.shots, msg.depleted]).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
    // zpráva, že se něco stalo, je veřejná, místo ne
    expect(c.state.news.map((n) => [n.kind, n.x])).toEqual([['marble', undefined]])
  })

  it('celý zápas se známým i neznámým terénem: každá entita ve zprávě je vidět nebo v paměti', () => {
    for (const fog of ['hidden', 'explored'] as const) {
      const s = createMatch(defaultSettings({ fog }))
      const c = client(s, 0)
      const at = (p: number) => s.map.starts[p]
      for (const p of [0, 1]) {
        for (let i = 0; i < 12; i++) spawn(s, p, i % 2 ? 'archer' : 'scoutCavalry', at(p).x + 4, at(p).y - 5 + i)
        const ids = s.entities.filter((e) => e.owner === p && e.kind !== 'villager').map((e) => e.id)
        applyCommand(s, { type: 'attackMove', ids, tx: at(1 - p).x, ty: at(1 - p).y })
      }
      let met = 0
      for (let i = 0; i < 1600 && !s.over; i++) {
        step(s, 0.05)
        const { msg } = c.sync()
        const known = new Map(knownTo(s, 0).map((e) => [e.id, e]))
        for (const [id] of [...(msg.add ?? []), ...(msg.set ?? [])]) {
          expect(known.has(id as number)).toBe(true)
          if (known.get(id as number)!.owner === 1) met++
        }
        for (const [, , fx, fy, tx, ty, target, , , , by] of msg.shots ?? []) {
          if (s.over) break
          for (const [x, y] of [[fx, fy], [tx, ty]]) expect(seesTile(s, 0, Math.round(x), Math.round(y))).toBe(true)
          for (const id of [by, target]) expect(!id || known.has(id)).toBe(true)
        }
        expect(c.state.entities.map((e) => e.id)).toEqual([...known.keys()])
      }
      expect(met).toBeGreaterThan(20)
    }
  })

  it('klient má stejnou mapu výhledu jako server', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'scoutCavalry', 10, 10)
    const c = client(s, 0)
    applyCommand(s, { type: 'move', ids: [v.id], tx: 30, ty: 25 })
    for (let i = 0; i < 200; i++) {
      step(s, 0.05)
      c.sync()
    }
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 40; x++) {
        expect([seesTile(c.state, 0, x, y), isExplored(c.state, 0, x, y)]).toEqual([seesTile(s, 0, x, y), isExplored(s, 0, x, y)])
      }
    }
    expect([siteFree(c.state, 0, 'house', 20, 17), siteFree(c.state, 0, 'house', 5, 5)]).toEqual([siteFree(s, 0, 'house', 20, 17), false])
  })

  it('zápas s odkrytou mapou posílá všechno', () => {
    const s = createMatch(defaultSettings({ fog: 'revealed' }))
    const c = client(s, 0)
    c.sync()
    expect(c.state.entities).toHaveLength(s.entities.length)
    expect(c.state.fog).toBe(null)
  })

  it('s koncem zápasu přijde všechno', () => {
    const s = foggyGame()
    spawn(s, 1, 'villager', 30, 20)
    const c = client(s, 0)
    c.sync()
    applyCommand(s, { type: 'resign', player: 0 })
    step(s, 0.05)
    c.sync()
    expect([c.state.over, c.state.entities.length]).toEqual([true, s.entities.length])
    expect(seesTile(c.state, 0, 39, 39)).toBe(true)
  })

  it('střela z mlhy je vidět až od kraje výhledu a střelce neprozradí', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 20, 20)
    const c = client(s, 0)
    run(s, LOOK)
    c.sync()
    const tick = s.tick
    s.shots.push(shot({ id: s.nextId++, by: 999, from: { x: 30, y: 20 }, to: { x: 20, y: 20 }, target: v.id, start: tick, land: tick + 20 }))
    c.sync()
    const [seen] = c.state.shots
    expect(seen).toMatchObject({ by: 0, owner: -1, target: v.id, to: { x: 20, y: 20 }, land: tick + 20 })
    expect(seen.from.x).toBeLessThan(25)
    // letí stejně rychle, jen se objeví později
    expect((seen.from.x - 20) / (seen.land - seen.start)).toBeCloseTo(0.5, 0)
  })
})

describe('střely a zvuk', () => {
  it('výstřel z mlhy ani dopad do ní není slyšet', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'archer', 20, 20)
    const c = client(s, 0)
    run(s, LOOK)
    c.sync()
    const fire = (from: number, to: number) => {
      const before = capture(c.state)
      s.shots = [shot({ id: s.nextId++, from: { x: from, y: 20 }, to: { x: to, y: 20 }, start: s.tick, land: s.tick + 20 })]
      c.sync()
      expect(c.state.shots).toHaveLength(1)
      const flying = capture(c.state)
      c.state.shots = []
      return [soundEvents(before, flying, 0).length, soundEvents(flying, capture(c.state), 0).length]
    }
    expect(fire(33, 20)).toEqual([0, 1])
    s.shots = []
    c.sync()
    s.shots = [shot({ id: s.nextId++, by: v.id, owner: 0, unit: 'archer', from: { x: 20, y: 20 }, to: { x: 33, y: 20 }, start: s.tick, land: s.tick + 20 })]
    const before = capture(c.state)
    c.sync()
    const flying = capture(c.state)
    c.state.shots = []
    expect([soundEvents(before, flying, 0).length, soundEvents(flying, capture(c.state), 0).length]).toEqual([1, 0])
  })
})

describe('vzpomínky u klienta', () => {
  const scouted = () => {
    const s = foggyGame()
    putResource(s.map, 17, 18, 'wood')
    startFog(s, 'hidden')
    const scout = spawn(s, 0, 'scoutCavalry', 15, 20)
    const house = spawn(s, 1, 'house', 18, 20)
    run(s, LOOK)
    const c = client(s, 0)
    c.sync()
    put(scout, 2, 10)
    run(s, LOOK)
    c.sync()
    return { s, c, scout, house }
  }

  it('budova zůstane jako vzpomínka, i když ji mezitím někdo zboří, a po návratu zmizí bez trosek', () => {
    const { s, c, scout, house } = scouted()
    house.hp = 0
    s.map.tiles[18 * 40 + 17].resource = null
    run(s, 1)
    expect(c.sync().msg.del).toBeUndefined()
    const ghost = c.state.entities.find((e) => e.id === house.id)!
    expect([canSee(c.state, 0, ghost), c.state.map.tiles[18 * 40 + 17].resource]).toEqual([false, 'wood'])
    const before = capture(c.state)
    put(scout, 15, 20)
    run(s, LOOK)
    const { msg } = c.sync()
    expect([msg.del, msg.hid, msg.depleted]).toEqual([undefined, [house.id], [18 * 40 + 17]])
    expect(ghost.hp).toBeGreaterThan(0)
    // dávno zbořený dům ani pokácený strom už nejsou slyšet
    expect(soundEvents(before, capture(c.state), 0)).toEqual([])
    expect(c.state.map.tiles[20 * 40 + 18].blocked).toBe(false)
  })

  it('po návratu hráče přijde výhled, prozkoumaná mapa, vzpomínky i vytěžená místa', () => {
    const { s, c, scout, house } = scouted()
    put(scout, 15, 20)
    s.map.tiles[18 * 40 + 17].resource = null
    run(s, LOOK)
    put(scout, 2, 10)
    run(s, LOOK)
    c.sync()
    const back = client(s, 0)
    back.sync()
    expect(back.state.entities.map((e) => [e.id, e.kind, e.hp])).toEqual(c.state.entities.map((e) => [e.id, e.kind, e.hp]))
    expect(back.state.entities.map((e) => e.id)).toContain(house.id)
    expect([isExplored(back.state, 0, 15, 20), seesTile(back.state, 0, 15, 20)]).toEqual([true, false])
    expect(back.state.map.tiles[18 * 40 + 17].resource).toBe(null)
    expect(back.state.fog).toMatchObject({ seen: c.state.fog!.seen, explored: c.state.fog!.explored })
  })
})

describe('kdo zmizel: padl, odešel, nebo se schoval', () => {
  const meeting = () => {
    const s = foggyGame()
    spawn(s, 0, 'watchTower', 20, 20).atkCd = 1e9
    const foe = spawn(s, 1, 'soldier', 24, 20)
    foe.hp -= 5 // zraněný, zdraví tedy nic nenapoví
    run(s, LOOK)
    const c = client(s, 0)
    c.sync()
    return { s, c, foe, seen: c.state.entities.find((e) => e.id === foe.id)!, before: capture(c.state) }
  }

  it('kdo odešel do mlhy, nemá mrtvolu ani zvuk', () => {
    const { s, c, foe, seen, before } = meeting()
    put(foe, 38, 38)
    step(s, 0.05)
    expect(c.sync().msg).toMatchObject({ hid: [foe.id] })
    expect(seen.hp).toBeGreaterThan(0)
    expect(soundEvents(before, capture(c.state), 0)).toEqual([])
  })

  it('kdo padl na očích, padl, i když byl zdravý a stál u vlastní budovy', () => {
    const { s, c, foe, seen, before } = meeting()
    spawn(s, 1, 'watchTower', 26, 20)
    foe.hp = 0
    step(s, 0.05)
    expect(c.sync().msg.del).toEqual([foe.id])
    expect(seen.hp).toBe(0)
    expect(soundEvents(before, capture(c.state), 0).map((e) => e.name)).toHaveLength(1)
  })

  it('kdo se schoval, neumřel, ať je můj nebo cizí', () => {
    const { s, c, foe, seen, before } = meeting()
    const tower = spawn(s, 1, 'watchTower', 25, 20)
    applyCommand(s, { type: 'garrison', ids: [foe.id], targetId: tower.id })
    run(s, 0.1)
    expect(tower.garrison).toEqual([foe])
    const { msg } = c.sync()
    expect([msg.hid, msg.del, seen.hp > 0]).toEqual([[foe.id], undefined, true])
    expect(soundEvents(before, capture(c.state), 0)).toEqual([])
  })
})

describe('zvířata a ryby v mlze', () => {
  /** Vesničan na kraji pustiny a zvíře kousek od něj. */
  const wild = (kind: 'deer' | 'sheep', x = 20) => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 16, 20)
    const beast = spawn(s, -1, kind, x, 20)
    run(s, LOOK)
    const c = client(s, 0)
    c.sync()
    return { s, v, beast, c, seen: () => c.state.entities.find((e) => e.id === beast.id) }
  }

  it('srna, která odejde z dohledu, nezanechá vzpomínku', () => {
    const { s, beast, c, seen } = wild('deer')
    expect(seen()).toBeTruthy()
    put(beast, 38, 38)
    step(s, 0.05)
    expect([c.sync().msg.hid, seen()]).toEqual([[beast.id], undefined])
    expect(knownTo(s, 0)).not.toContain(beast)
  })

  it('zabité zvíře, na které už nevidím, nezmizelo smrtí a jeho další osud neznám', () => {
    const { s, v, beast, c, seen } = wild('deer')
    beast.hp = 0
    run(s, LOOK)
    c.sync()
    expect([seen()!.hp, seen()!.owner]).toEqual([0, -1])
    const before = capture(c.state)
    put(v, 3, 5)
    run(s, LOOK)
    const { msg } = c.sync()
    expect([msg.hid, msg.del]).toEqual([[beast.id], undefined])
    expect(soundEvents(before, capture(c.state), 0)).toEqual([])
    beast.food = 0
    run(s, LOOK)
    expect(c.sync().text).not.toContain(`[${beast.id}`)
  })

  it('snědené zvíře na očích zmizí beze zvuku', () => {
    const { s, beast, c, seen } = wild('deer')
    beast.hp = 0
    run(s, LOOK)
    c.sync()
    const before = capture(c.state)
    beast.food = 0
    run(s, 0.1)
    expect([c.sync().msg.del, seen()]).toEqual([[beast.id], undefined])
    expect(soundEvents(before, capture(c.state), 0)).toEqual([])
  })

  it('ovce se přidá k tomu, kdo ji vidí, a pozná to i klient; odvedená v mlze zmizí', () => {
    const { s, v, beast, c, seen } = wild('sheep')
    run(s, 1)
    c.sync()
    expect([beast.owner, seen()!.owner]).toEqual([0, 0])
    put(v, 3, 5)
    put(beast, 25, 25)
    spawn(s, 1, 'scoutCavalry', 26, 25)
    run(s, 1)
    c.sync()
    expect([beast.owner, seen()]).toEqual([1, undefined])
  })

  it('lovec si sám nevybere srnu, na kterou nikdo nevidí', () => {
    const { s, v, beast } = wild('deer')
    const far = spawn(s, -1, 'deer', 27, 20)
    applyCommand(s, { type: 'attack', ids: [v.id], targetId: beast.id })
    s.entities = s.entities.filter((e) => e !== beast)
    run(s, 0.1)
    expect(canSee(s, 0, far)).toBe(false)
    expect(v.target).not.toBe(far.id)
  })

  it('rozkaz k lovu neviděného zvířete se neprovede', () => {
    const { s, v } = wild('deer')
    const far = spawn(s, -1, 'deer', 33, 33)
    applyCommand(s, { type: 'attack', ids: [v.id], targetId: far.id })
    expect([v.target, v.gather, v.task]).toEqual([null, null, 'idle'])
  })

  it('vylovené hejno v mlze se neprozradí', () => {
    const s = foggyGame()
    const i = 30 * 40 + 20
    Object.assign(s.map.tiles[i], { terrain: 'water', resource: 'food', amount: 100, blocked: true })
    startFog(s, 'explored')
    const c = client(s, 0)
    c.sync()
    Object.assign(s.map.tiles[i], { resource: null, amount: 0 })
    run(s, LOOK)
    expect([c.sync().msg.depleted, c.state.map.tiles[i].resource]).toEqual([undefined, 'food'])
    spawn(s, 0, 'villager', 20, 28)
    run(s, LOOK)
    expect(c.sync().msg.depleted).toEqual([i])
    expect(c.state.map.tiles[i]).toMatchObject({ resource: null, blocked: true })
  })
})

describe('hra na tomto počítači', () => {
  it('rozhraní vidí jen filtrovaný stav, simulace běží nad celým', () => {
    const d = new LocalDriver(defaultSettings())
    expect(d.state.entities.length).toBeGreaterThan(0)
    expect(d.state.entities.every((e) => e.owner === 0 || canSee(d.world, 0, e))).toBe(true)
    expect(d.state.entities.some((e) => e.owner === 1)).toBe(false)
    expect(d.world.entities.some((e) => e.owner === 1)).toBe(true)
    const tc = d.state.entities.find((e) => e.kind === 'townCenter')!
    d.command({ type: 'train', buildingId: tc.id, unit: 'villager' })
    expect(tc.queue).toHaveLength(1) // i při pauze je příkaz hned vidět
    d.tick(1)
    expect(d.state.tick).toBe(d.world.tick)
    expect(d.state.map).not.toBe(d.world.map)
    expect(d.state.map.starts).toEqual(matchMap(d.settings).starts)
  })
})

function shot(over: Partial<Shot>): Shot {
  return { id: 1, kind: 'arrow', from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, target: 0, start: 5, land: 500, damage: 5, by: 0, owner: 1, unit: 'knight', ...over }
}
