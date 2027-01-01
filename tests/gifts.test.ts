import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { defaultSettings, MapSize, MapType, MatchSettings } from '@shared/match'
import { eventsFor, startEvent, startNature } from '@shared/sim/nature'
import { createMatch } from '@shared/sim/setup'
import { isCarcass } from '@shared/sim/wildlife'
import { dropGold } from '@shared/sim/nature/places'
import { dist } from '@shared/sim/shots'
import { regionsFor } from '@shared/sim/spots'
import { Entity, GameState, Vec, spawn } from '@shared/sim/state'
import { growResource, knownTo, startFog } from '@shared/sim/sight'
import { applyCommand } from '@shared/sim/step'
import { knownGround } from '@shared/sim/ai/recall'
import { FALL } from '../client/src/render/gifts'
import { befriend, flood, freeGame, run } from './helpers'

const MINUTE = 60 * SIM_HZ

/** Dva hráči s Town Center v horních rozích, 10. minuta. Příroda sama nic neplánuje, události spouští test. */
function game(over: Partial<MatchSettings> = {}, size = 60, secret = 1): GameState {
  const state = freeGame(2, size)
  const [player] = defaultSettings().players
  startNature(state, defaultSettings({ nature: 'medium', players: [player, player], ...over }), secret)
  Object.assign(state.nature!, { nextAt: Infinity })
  state.tick = 10 * MINUTE
  return state
}

const halls = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'townCenter')
const goldTiles = (s: GameState): Vec[] => s.map.tiles.flatMap((t, i) => (t.resource === 'gold' ? [{ x: i % s.map.size, y: Math.floor(i / s.map.size) }] : []))
const tile = (s: GameState, { x, y }: Vec) => s.map.tiles[y * s.map.size + x]

describe('meteorit', () => {
  it('dopadne aspoň 14 dlaždic od každého Town Center, po 12 s varování, a zůstanou 3 dlaždice po 400 zlata', () => {
    for (let secret = 1; secret <= 30; secret++) {
      const s = game({}, 60, secret)
      const ev = startEvent(s, 'meteor')!
      expect((ev.on - ev.start) / SIM_HZ).toBe(12)
      expect(ev.targets).toEqual([])
      run(s, 11.9)
      expect(goldTiles(s)).toEqual([])
      run(s, 0.2)
      const gold = goldTiles(s)
      expect(gold).toHaveLength(3)
      for (const t of gold) {
        expect(tile(s, t)).toMatchObject({ amount: 400, blocked: true })
        for (const h of halls(s)) expect(dist(t, h)).toBeGreaterThanOrEqual(14)
        expect(dist(t, ev.at)).toBeLessThan(1)
      }
    }
  })

  it('padá zhruba stejně daleko od všech', () => {
    for (let secret = 1; secret <= 30; secret++) {
      const s = game({}, 60, secret)
      const { at } = startEvent(s, 'meteor')!
      const far = halls(s).map((h) => dist(h, at))
      expect(Math.max(...far) / Math.min(...far)).toBeLessThanOrEqual(1.3)
    }
  })

  it('dopad nic nezabije a nikdo v ložisku nezůstane', () => {
    const s = game()
    const ev = startEvent(s, 'meteor')!
    const [x, y] = [Math.floor(ev.at.x), Math.floor(ev.at.y)]
    const crowd = [0, 1, 2, 3].map((i) => spawn(s, i % 2, 'villager', x + (i % 2), y + (i >> 1)))
    const sheep = spawn(s, -1, 'deer', x, y)
    run(s, 12.1)
    for (const e of [...crowd, sheep]) {
      expect(s.entities).toContain(e)
      expect(e.hp).toBe(e.maxHp)
      expect(tile(s, { x: Math.round(e.x), y: Math.round(e.y) }).blocked).toBe(false)
    }
    expect(ev.toll).toEqual({})
  })

  it('nezavře průchod ani nespadne na stavbu, vodu, relikvii a legendární místo', () => {
    for (let secret = 1; secret <= 30; secret++) {
      const s = game({}, 60, secret)
      // vodou vede jediný průchod široký tři dlaždice
      flood(s.map, 0, 30, 28, 34)
      flood(s.map, 32, 30, 59, 34)
      s.relics.push({ x: 30, y: 24 })
      s.nature!.sites.push({ id: 9999, kind: 'altar', x: 26, y: 24, radius: 1, readyAt: 0, tries: {} })
      const before = new Set(regionsFor(s, -1, false)).size
      startEvent(s, 'meteor')
      run(s, 12.1)
      const gold = goldTiles(s)
      expect(gold).toHaveLength(3)
      expect(new Set(regionsFor(s, -1, false)).size).toBe(before)
      for (const t of gold) {
        expect(tile(s, t).terrain).toBe('grass')
        expect(t).not.toEqual({ x: 30, y: 24 })
        expect(dist(t, { x: 26, y: 24 })).toBeGreaterThan(1)
      }
    }
  })

  it('relikvie nezůstane ani ve volném rohu ložiska', () => {
    for (let secret = 1; secret <= 30; secret++) {
      const s = game({}, 60, secret)
      for (let y = 1; y < 60; y += 3) for (let x = 1; x < 60; x += 3) s.relics.push({ x, y })
      const { at } = startEvent(s, 'meteor')!
      for (const r of s.relics) expect(Math.max(Math.abs(r.x - at.x), Math.abs(r.y - at.y)), `${secret}`).toBeGreaterThan(1)
    }
  })

  it('co se na místě mezitím postavilo, nechá stát a dopadne vedle', () => {
    const s = game()
    const ev = startEvent(s, 'meteor')!
    const house = spawn(s, 0, 'house', Math.floor(ev.at.x), Math.floor(ev.at.y))
    run(s, 12.1)
    expect(house.hp).toBe(house.maxHp)
    const gold = goldTiles(s)
    expect(gold).toHaveLength(3)
    for (const t of gold) {
      expect(Math.max(Math.abs(t.x - house.x), Math.abs(t.y - house.y))).toBeGreaterThan(house.radius)
      expect(dist(t, ev.at)).toBeLessThan(1) // klient kreslí kráter tam, kam opravdu spadl
      for (const h of halls(s)) expect(dist(t, h)).toBeGreaterThanOrEqual(14)
    }
  })

  it('palisáda na ohlášeném místě ho nezruší ani na plné mapě a dopadne aspoň 14 od Town Center tam, kam se dá dojít', () => {
    for (const [mapType, size, players] of [['arabia', 60, 2], ['yucatan', 60, 2], ['rivers', 90, 4], ['arabia', 120, 8]] as const)
      for (let seed = 1; seed <= 12; seed++) {
        const s = real(mapType, size, players, seed)
        const ev = startEvent(s, 'meteor')
        if (!ev) continue // na malém Yucatánu se místo občas nenajde
        const had = new Set(goldTiles(s).map((t) => t.y * size + t.x))
        const reach = (at: Vec): number => s.map.starts.filter((_, p) => regionsFor(s, p, false)[Math.floor(at.y) * size + Math.floor(at.x)] === regionsFor(s, p, false)[halls(s)[p].y * size + halls(s)[p].x + 3]).length
        const before = reach(ev.at)
        spawn(s, 0, 'palisadeWall', Math.floor(ev.at.x), Math.floor(ev.at.y), 5)
        s.tick = ev.on - 3 * SIM_HZ
        run(s, 3.1)
        const gold = goldTiles(s).filter((t) => !had.has(t.y * size + t.x))
        const name = `${mapType} ${size} ${seed}`
        expect(gold, name).toHaveLength(3)
        for (const t of gold) for (const h of halls(s)) expect(dist(t, h), name).toBeGreaterThanOrEqual(14)
        // roh čtverce, který zůstal volný, je dosažitelný stejně jako okolí
        expect(reach({ x: ev.at.x + 0.5, y: ev.at.y + 0.5 }), name).toBeGreaterThanOrEqual(before)
      }
  }, 30_000)

  it('Town Center postavené nebo jen založené během varování si drží odstup taky', () => {
    for (const left of [0, 100]) {
      const s = game({}, 60)
      const ev = startEvent(s, 'meteor')!
      const hall = spawn(s, 0, 'townCenter', Math.floor(ev.at.x) + 6, Math.floor(ev.at.y), left)
      run(s, 12.1)
      expect(goldTiles(s)).toHaveLength(3)
      for (const t of goldTiles(s)) expect(dist(t, hall)).toBeGreaterThanOrEqual(14)
    }
  })

  it('když opravdu není kam, zmizí dřív, než by ho klient kreslil padat', () => {
    const s = game()
    const ev = startEvent(s, 'meteor')!
    flood(s.map, 0, 14, 59, 59)
    flood(s.map, 14, 0, 45, 13)
    run(s, 12 - FALL)
    expect(eventsFor(s, 0)).toEqual([])
    run(s, FALL + 0.1)
    expect(goldTiles(s)).toEqual([])
    expect(s.tick).toBeGreaterThan(ev.on)
  })

  it('na mapě bez místa se nekoná', () => {
    const s = game()
    flood(s.map, 0, 14, 59, 59)
    flood(s.map, 14, 0, 45, 13)
    expect(startEvent(s, 'meteor')).toBeNull()
  })
})

describe('ložisko, o kterém hráč neví', () => {
  const at = { x: 30, y: 30 }
  /** Mapa je odkrytá, ale na střed nikdo nevidí. */
  function secret(): GameState {
    const s = game()
    startFog(s, 'explored')
    growResource(s, at.y * 60 + at.x, 'gold', 400)
    return s
  }

  it('rozkaz těžit na něj nic neudělá a praporek ho neprozradí', () => {
    const s = secret()
    const man = spawn(s, 0, 'villager', 8, 8)
    applyCommand(s, { type: 'gather', ids: [man.id], gx: at.x, gy: at.y })
    expect(man.task).toBe('idle')
    applyCommand(s, { type: 'rally', buildingId: halls(s)[0].id, gx: at.x, gy: at.y })
    expect(halls(s)[0].rally).toMatchObject({ resource: null })
    spawn(s, 0, 'scoutCavalry', at.x + 2, at.y)
    run(s, 0.5)
    applyCommand(s, { type: 'gather', ids: [man.id], gx: at.x, gy: at.y })
    expect(man.gather).toMatchObject({ gx: at.x, gy: at.y, kind: 'gold' })
  })

  it('vesničan si ho sám nevybere jako náhradu', () => {
    const s = secret()
    // nejbližší známé zlato je dál než to tajné
    growResource(s, 18 * 60 + 30, 'gold', 400)
    s.fog!.grown.at(-1)!.knows = 1
    const man = spawn(s, 0, 'villager', 30, 14)
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [-1, -1], [0, -1], [1, -1]]) Object.assign(s.map.tiles[(18 + dy) * 60 + 30 + dx], { blocked: true })
    applyCommand(s, { type: 'gather', ids: [man.id], gx: 30, gy: 18 })
    expect(man.gather).toBeNull()
  })

  it('stavba na něm nejde založit, stavitelé se tam jdou podívat', () => {
    const s = secret()
    Object.assign(s.players[0], { wood: 1000 })
    const man = spawn(s, 0, 'villager', 20, 30)
    applyCommand(s, { type: 'build', ids: [man.id], player: 0, kind: 'house', gx: at.x, gy: at.y })
    expect(s.entities.some((e) => e.kind === 'house')).toBe(false)
    expect(man.path.length).toBeGreaterThan(0)
  })

  it('tažená zeď na něm nechá mezeru a stavitelé se tam jdou podívat', () => {
    const wall = (known: boolean): { s: GameState; man: Entity } => {
      const s = secret()
      if (known) s.fog!.grown[0].knows = 1
      Object.assign(s.players[0], { wood: 1000 })
      const man = spawn(s, 0, 'villager', 20, 30)
      applyCommand(s, { type: 'buildLine', player: 0, ids: [man.id], kind: 'palisadeWall', gx: at.x - 1, gy: at.y, tx: at.x + 1, ty: at.y })
      return { s, man }
    }
    const { s, man } = wall(false)
    expect(s.entities.filter((e) => e.kind === 'palisadeWall').map((e) => e.x)).toEqual([at.x - 1, at.x + 1])
    expect(man.task).toBe('idle') // napřed se dívá, staví až potom
    expect(man.path.length).toBeGreaterThan(0)
    expect(man.plan).toMatchObject([{ type: 'assist' }])
    expect(wall(true).man.task).toBe('build') // o známém ví předem, tam se dívat nemusí
  })

  it('nový důl k němu vesničana nepošle ani ho kvůli němu nenechá stát', () => {
    const mine = (known: boolean): Entity => {
      const s = secret()
      if (known) s.fog!.grown[0].knows = 1
      Object.assign(tile(s, { x: 15, y: 30 }), { resource: 'stone', amount: 250, blocked: true })
      Object.assign(s.players[0], { wood: 1000 })
      const man = spawn(s, 0, 'villager', 21, 30)
      applyCommand(s, { type: 'build', ids: [man.id], player: 0, kind: 'miningCamp', gx: 23, gy: 30 })
      expect(man.task).toBe('build')
      for (let i = 0; i < 200 && man.task === 'build'; i++) run(s, 0.5)
      return man
    }
    expect(mine(false).gather).toMatchObject({ gx: 15, gy: 30, kind: 'stone' })
    expect(mine(true).gather).toMatchObject({ gx: at.x, gy: at.y, kind: 'gold' })
  })

  it('počítač ho v mapě nemá, dokud ho neuvidí, a vytěžené taky ne', () => {
    const s = secret()
    const seen = () => knownGround(s, 0, knownTo(s, 0)).tiles[at.y * 60 + at.x]
    expect(seen()).toMatchObject({ resource: null, blocked: false })
    Object.assign(tile(s, at), { resource: null, amount: 0, blocked: false })
    run(s, 0.5)
    expect(seen()).toMatchObject({ resource: null, blocked: false })
    const t = secret()
    spawn(t, 0, 'villager', at.x + 2, at.y)
    run(t, 0.5)
    expect(knownGround(t, 0, knownTo(t, 0)).tiles[at.y * 60 + at.x]).toMatchObject({ resource: 'gold', blocked: true })
  })

  it('vytěžené zlato z něj se počítá do skóre, sebraná hromádka ne', () => {
    const s = game()
    startFog(s, 'explored')
    startEvent(s, 'meteor')
    run(s, 12.1)
    const [gold] = goldTiles(s)
    const camp = spawn(s, 0, 'miningCamp', gold.x - 4, gold.y)
    const man = spawn(s, 0, 'villager', gold.x - 1, gold.y)
    run(s, 0.3)
    applyCommand(s, { type: 'gather', ids: [man.id], gx: gold.x, gy: gold.y })
    run(s, 90)
    expect(camp.hp).toBe(camp.maxHp)
    const mined = s.tallies[0].gathered.gold
    expect(mined).toBeGreaterThan(0)
    const before = s.players[0].gold
    dropGold(s, { x: man.x, y: man.y }, 1, 60)
    s.entities = s.entities.filter((e) => e !== camp) // ať mezitím nic neodnese
    run(s, 0.1)
    expect(s.players[0].gold).toBe(before + 60)
    expect(s.tallies[0].gathered.gold).toBe(mined)
  })
})

/** Skutečná mapa v 10. minutě, události spouští test. */
function real(mapType: MapType, size: MapSize, players: number, seed: number, over: Partial<MatchSettings> = {}): GameState {
  const [p] = defaultSettings().players
  const s = createMatch(defaultSettings({ seed, size, mapType, nature: 'high', players: Array(players).fill(p), ...over }), seed)
  s.nature!.nextAt = Infinity
  s.tick = 10 * MINUTE
  return s
}
const byWater = (s: GameState, { x, y }: Vec): boolean =>
  [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => s.map.tiles[(y + dy) * s.map.size + x + dx]?.terrain === 'water'))
/** Kterých ostrovů se dlaždice týkají: číslo hráče, od jehož základny se na ně dá dojít. */
const isleOf = (s: GameState, at: Vec): number => {
  const label = regionsFor(s, -1, false)
  const near = (p: Vec): number[] => [0, 1, 2, 3].flatMap((d) => [label[(p.y + d) * s.map.size + p.x], label[p.y * s.map.size + p.x + d]]).filter(Boolean)
  return s.map.starts.findIndex((p) => near(p).includes(label[at.y * s.map.size + at.x]))
}

describe('vrak', () => {
  it('3 hromádky po 60 na břehu, zhruba stejně daleko od všech', () => {
    for (const mapType of ['coast', 'rivers'] as const)
      for (let seed = 1; seed <= 8; seed++) {
        const s = real(mapType, 120, 2, seed)
        const ev = startEvent(s, 'wreck')!
        expect(ev, `${mapType} ${seed}`).not.toBeNull()
        expect(byWater(s, ev.at)).toBe(true)
        expect(s.items).toMatchObject(Array(3).fill({ kind: 'gold', gold: 60 }))
        for (const i of s.items) {
          expect(dist(i, ev.at)).toBeLessThanOrEqual(3)
          expect(tile(s, i)).toMatchObject({ blocked: false })
          expect(tile(s, i).terrain).not.toBe('shallow')
          for (const h of halls(s)) expect(dist(h, i)).toBeGreaterThanOrEqual(11)
        }
        const far = halls(s).map((h) => dist(h, ev.at))
        expect(Math.max(...far) / Math.min(...far), `${mapType} ${seed}`).toBeLessThan(1.6)
      }
  })

  it('na Ostrovech leží u každého ostrova a každý ví jen o svém', () => {
    for (const [size, players] of [[60, 2], [120, 4], [180, 8]] as const)
      for (let seed = 1; seed <= 4; seed++) {
        const s = real('islands', size, players, seed)
        const ev = startEvent(s, 'wreck')!
        expect(ev, `${size} ${seed}`).not.toBeNull()
        expect(s.items).toHaveLength(3 * players)
        const isles = s.items.map((i) => isleOf(s, i))
        for (let p = 0; p < players; p++) {
          expect(isles.filter((i) => i === p)).toHaveLength(3)
          expect(eventsFor(s, p)).toHaveLength(1)
          const { at } = eventsFor(s, p)[0]
          expect(isleOf(s, at!)).toBe(p)
          const news = s.news.filter((n) => n.nature === 'wreck' && n.to!.includes(p))
          expect(news).toHaveLength(1)
          expect(news[0]).toMatchObject(at!)
        }
      }
  })

  it('na Ostrovech vidí spojenec i vrak toho druhého a cizí, jen kdo k němu dojede', () => {
    const s = real('islands', 120, 4, 1, { diplomacy: 'free' })
    befriend(s, 0, 1)
    startEvent(s, 'wreck')
    const isles = (p: number): number[] => eventsFor(s, p).map((e) => isleOf(s, e.at!)).sort()
    expect(isles(0)).toEqual([0, 1])
    expect(isles(2)).toEqual([2])
    const foreign = s.nature!.events.find((e) => isleOf(s, e.at) === 3)!
    spawn(s, 2, 'scoutCavalry', foreign.at.x, foreign.at.y)
    run(s, 0.2)
    expect(isles(2)).toEqual([2, 3])
  })

  it('kdo už prohrál, na něj se nečeká', () => {
    const s = real('islands', 120, 4, 1)
    s.players[2].out = true
    startEvent(s, 'wreck')
    expect(s.items).toHaveLength(9)
    expect(s.items.some((i) => isleOf(s, i) === 2)).toBe(false)
  })
})

const whales = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'whale')

describe('velryba', () => {
  it('600 jídla, zpracuje ji vesničan a kazí se jako zvíře', () => {
    const s = real('coast', 90, 2, 1, { fog: 'explored' })
    const ev = startEvent(s, 'whale')!
    const [whale] = whales(s)
    expect(whales(s)).toHaveLength(1)
    expect(whale).toMatchObject({ owner: -1, hp: 0, food: 600, x: ev.at.x, y: ev.at.y })
    expect(isCarcass(whale)).toBe(true)
    expect(byWater(s, whale)).toBe(true)
    run(s, 10)
    expect(whale.food).toBeCloseTo(596, 0)
    expect(whales(s)).toEqual([whale])
    expect(whale.x).toBe(ev.at.x)

    const mill = spawn(s, 0, 'mill', whale.x + 4, whale.y)
    const man = spawn(s, 0, 'villager', whale.x + 1, whale.y)
    run(s, 0.3)
    const before = s.tallies[0].gathered.food
    applyCommand(s, { type: 'attack', ids: [man.id], targetId: whale.id })
    run(s, 60)
    expect(mill.hp).toBe(mill.maxHp)
    expect(s.tallies[0].gathered.food).toBeGreaterThan(before)
    expect(whale.food).toBeLessThan(570)
    whale.food = 0.1
    run(s, 1)
    expect(whales(s)).toEqual([])
  })

  it('nelehne si na zlato z vraku ani vrak na ni', () => {
    for (const [mapType, size, players] of [['coast', 60, 2], ['islands', 60, 2]] as const)
      for (const [first, second] of [['wreck', 'whale'], ['whale', 'wreck']] as const)
        for (let seed = 1; seed <= 20; seed++) {
          const s = real(mapType, size, players, seed)
          startEvent(s, first)
          startEvent(s, second)
          for (const w of whales(s)) for (const i of s.items) expect(dist(w, i), `${mapType} ${first} ${seed}`).toBeGreaterThanOrEqual(2)
        }
  })

  it('na Ostrovech má každý svou', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const s = real('islands', 120, 4, seed)
      startEvent(s, 'whale')
      expect(whales(s).map((w) => isleOf(s, w)).sort()).toEqual([0, 1, 2, 3])
    }
  })
})
