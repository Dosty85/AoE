import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { defaultSettings, MatchSettings, MapSize } from '@shared/match'
import { candidates, eventsFor, NatureEvent, natureSystem, startEvent, startNature } from '@shared/sim/nature'
import { closest, funnelAt } from '@shared/sim/nature/tornado'
import { createMatch } from '@shared/sim/setup'
import { dist } from '@shared/sim/shots'
import { startFog } from '@shared/sim/sight'
import { regionsFor } from '@shared/sim/spots'
import { Entity, GameState, Vec, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { befriend, flood, freeGame, putResource, run } from './helpers'

const MINUTE = 60 * SIM_HZ

/** Dva hráči s Town Center v horních rozích, 10. minuta. Příroda sama nic neplánuje, události spouští test. */
function game(over: Partial<MatchSettings> = {}, size = 60, secret = 1): GameState {
  const state = freeGame(2, size)
  const [player] = defaultSettings().players
  startNature(state, defaultSettings({ nature: 'high', players: [player, player], ...over }), secret)
  Object.assign(state.nature!, { nextAt: Infinity })
  state.tick = 10 * MINUTE
  return state
}

/** Jen příroda, bez zbytku hry. */
function pass(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    state.tick++
    natureSystem(state, SIM_DT)
  }
}

/** Tornádo, které se právě rozjíždí po řádku 30 zleva doprava. */
function twister(s: GameState, target = 1): NatureEvent {
  const ev = startEvent(s, 'tornado', target, { at: { x: 30, y: 30 }, radius: 1.5, path: [{ x: 10, y: 30 }, { x: 55, y: 30 }] })!
  return Object.assign(ev, { on: s.tick + 1, until: s.tick + 1 + 17 * SIM_HZ })
}

const lost = (e: Entity): number => e.maxHp - e.hp
/** Až do kroku, ve kterém jednotku zasáhne. */
function untilHit(s: GameState, e: Entity, go: (s: GameState, ticks: number) => void): void {
  for (let i = 0; i < 18 * SIM_HZ && !lost(e); i++) go(s, 1)
}

const halls = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'townCenter')
const lengthOf = (path: Vec[]): number => path.slice(1).reduce((sum, p, i) => sum + dist(p, path[i]), 0)
const edge = ({ x, y }: Vec, size: number): number => Math.min(x, y, size - 1 - x, size - 1 - y)

describe('dráha tornáda', () => {
  it('chodí jen na Hodně, v Rázu Obojí a Drsné, na všech mapách', () => {
    for (const map of ['arabia', 'islands'] as const) {
      expect((['low', 'medium', 'high'] as const).map((l) => candidates(l, 'both', map).includes('tornado'))).toEqual([false, false, true])
      expect((['good', 'harsh', 'show'] as const).map((m) => candidates('high', m, map).includes('tornado'))).toEqual([false, true, false])
    }
  })

  it('celou dráhu zná cíl 12 s předem, ostatní jen že se někde zvedá', () => {
    const s = game()
    s.map.starts = halls(s).map(({ x, y }) => ({ x, y, turn: 0 }))
    startFog(s, 'hidden')
    const ev = startEvent(s, 'tornado', 1)!
    expect((ev.on - ev.start) / SIM_HZ).toBe(12)
    const [mine] = eventsFor(s, 1)
    expect(mine.path).toEqual(ev.path)
    expect(mine.path!.length).toBeGreaterThan(3)
    const [theirs] = eventsFor(s, 0)
    expect([theirs.kind, theirs.path, theirs.at]).toEqual(['tornado', undefined, undefined])
  })

  it('kdo na kus dráhy vidí, zná ji taky, ale kde má cíl základnu, nepozná ze zprávy ani z události', () => {
    const s = game()
    s.map.starts = halls(s).map(({ x, y }) => ({ x, y, turn: 0 }))
    startFog(s, 'revealed') // cizí vidí všechno, i místo u základny
    const ev = startEvent(s, 'tornado', 1)!
    const [mine, theirs] = [1, 0].map((p) => ({ event: eventsFor(s, p)[0], news: s.news.find((n) => n.nature === 'tornado' && n.to!.includes(p))! }))
    expect(theirs.event).toMatchObject({ path: ev.path, at: ev.path![0], radius: 1.5 })
    expect(theirs.news).toMatchObject({ kind: 'omen', ...ev.path![0], player: -1 })
    // cíl skočí k sobě domů
    expect(dist(ev.at, halls(s)[1])).toBeLessThanOrEqual(14)
    expect(mine.event.at).toEqual(ev.at)
    expect(mine.news).toMatchObject(ev.at)
  })

  it('spojenec cíle ví, kde se k němu tornádo přiblíží', () => {
    const s = game()
    befriend(s, 0, 1)
    s.map.starts = halls(s).map(({ x, y }) => ({ x, y, turn: 0 }))
    startFog(s, 'hidden')
    const ev = startEvent(s, 'tornado', 1)!
    expect(eventsFor(s, 0)[0].at).toEqual(ev.at)
    expect(s.news.find((n) => n.nature === 'tornado' && n.to!.includes(0))).toMatchObject(ev.at)
  })

  it.each([60, 90, 120, 180, 210] as const)('mapa %i: od kraje, 8 až 14 dlaždic od Town Center cíle a od žádného ne blíž než 6', (size: MapSize) => {
    const lengths: number[] = []
    for (let seed = 1; seed <= 12; seed++) {
      const [player] = defaultSettings().players
      const players = Array.from({ length: size === 60 ? 2 : size === 90 ? 4 : 8 }, () => player)
      const s = createMatch(defaultSettings({ nature: 'high', size, seed, players }), seed * 7919 + 1)
      const target = seed % players.length
      const ev = startEvent(s, 'tornado', target)
      if (!ev) continue
      const path = ev.path!
      const gaps = halls(s).map((h) => closest(path, h).gap)
      const hall = halls(s).findIndex((h) => h.owner === target)
      expect(gaps[hall]).toBeGreaterThanOrEqual(8)
      expect(gaps[hall]).toBeLessThanOrEqual(14)
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(6)
      expect(dist(ev.at, halls(s)[hall])).toBeCloseTo(gaps[hall])
      expect(edge(path[0], size)).toBeLessThanOrEqual(1)
      for (const p of path) expect(edge(p, size)).toBeGreaterThanOrEqual(0)
      // mírný oblouk: nikde ostrá zatáčka
      for (let i = 2; i < path.length; i++) {
        const turn = (a: Vec, b: Vec): number => Math.atan2(b.y - a.y, b.x - a.x)
        expect(Math.cos(turn(path[i - 2], path[i - 1]) - turn(path[i - 1], path[i]))).toBeGreaterThan(0.95)
      }
      // dojde na konec: na velké mapě po 40 s, z malé vyjde dřív
      const length = lengthOf(path)
      expect(ev.until - ev.on).toBeLessThanOrEqual(40 * SIM_HZ)
      if (length < 104) expect(edge(path[path.length - 1], size)).toBeLessThanOrEqual(1)
      if (length < 104) expect(ev.until - ev.on).toBe(Math.ceil((length / 2.6) * SIM_HZ))
      else expect(ev.until - ev.on).toBe(40 * SIM_HZ)
      lengths.push(length)
    }
    expect(lengths.length).toBeGreaterThanOrEqual(11)
    expect(Math.min(...lengths)).toBeGreaterThan(size >= 96 ? 103.9 : size * 0.9)
  })

  it('kde se nevejde nebo nemíří na nikoho, tam není', () => {
    const s = game()
    expect(startEvent(s, 'tornado', null)).toBeNull()
    for (let y = 2; y < 60; y += 7) for (let x = 2; x < 60; x += 7) spawn(s, 0, 'townCenter', x, y)
    expect(startEvent(s, 'tornado', 1)).toBeNull()
  })

  it('jde 40 s rychlostí vesničana 2,6 dlaždice za sekundu', () => {
    const s = game({}, 144)
    const ev = startEvent(s, 'tornado', 1)!
    expect((ev.until - ev.on) / SIM_HZ).toBe(40)
    expect(funnelAt(ev, ev.start)).toEqual(ev.path![0])
    expect(funnelAt(ev, ev.on)).toEqual(ev.path![0])
    let far = 0
    for (let t = ev.on; t < ev.until; t++) far += dist(funnelAt(ev, t), funnelAt(ev, t + 1))
    expect(far).toBeCloseTo(104, 0)
    pass(s, ev.until - s.tick - 1)
    expect(s.nature!.events).toContain(ev)
    pass(s, 1)
    expect(s.nature!.events).toEqual([])
  })
})

describe('zásah tornáda', () => {
  it('nic nezasáhne, dokud se varuje', () => {
    const s = game()
    const ev = twister(s)
    ev.on = s.tick + 12 * SIM_HZ
    const man = spawn(s, 1, 'knight', 10, 30)
    pass(s, 12 * SIM_HZ - 1)
    expect(lost(man)).toBe(0)
    pass(s, 1)
    expect(lost(man)).toBe(15)
  })

  it('každá jednotka do 1,5 dlaždice ztratí 15 HP jednou, ať je čí chce', () => {
    const s = game()
    const hit = [spawn(s, 1, 'knight', 25, 30), spawn(s, 0, 'knight', 30, 31), spawn(s, 1, 'knight', 35, 28.6)]
    const safe = [spawn(s, 1, 'knight', 25, 31.6), spawn(s, 0, 'knight', 30, 28)]
    twister(s)
    pass(s, 18 * SIM_HZ)
    expect(hit.map(lost)).toEqual([15, 15, 15])
    expect(safe.map(lost)).toEqual([0, 0])
    expect(safe.map((e) => [e.x, e.y])).toEqual([[25, 31.6], [30, 28]])
  })

  it('budova i staveniště ztratí 30 % jednou a nehoří, loď 25 %', () => {
    const s = game()
    flood(s.map, 40, 20, 59, 40)
    const house = spawn(s, 1, 'house', 20, 31)
    const site = Object.assign(spawn(s, 1, 'barracks', 28, 30), { buildLeft: 10 })
    const far = spawn(s, 1, 'house', 34, 33)
    const ship = spawn(s, 1, 'galley', 48, 30)
    twister(s)
    pass(s, 18 * SIM_HZ)
    expect([house, site, far, ship].map((e) => lost(e) / e.maxHp)).toEqual([0.3, 0.3, 0, 0.25].map((v) => expect.closeTo(v)))
    expect([house, site].map((e) => e.burnUntil)).toEqual([0, 0])
    expect(s.nature!.burning).toEqual([])
  })

  it('Town Center, div, zvěř, stojící neutrál a les zůstanou', () => {
    const s = game()
    putResource(s.map, 22, 30, 'wood')
    const calm = [spawn(s, 1, 'townCenter', 15, 32), spawn(s, 1, 'wonder', 30, 33), spawn(s, 1, 'sheep', 24, 30), spawn(s, -1, 'deer', 25, 30), spawn(s, -1, 'trojanHorse', 40, 30)]
    calm[4].neutral = true
    const at = calm.map(({ x, y }) => [x, y])
    twister(s)
    pass(s, 18 * SIM_HZ)
    expect(calm.map(lost)).toEqual([0, 0, 0, 0, 0])
    expect(calm.map(({ x, y }) => [x, y])).toEqual(at)
    expect(s.map.tiles[30 * 60 + 22]).toMatchObject({ resource: 'wood', amount: 100 })
  })

  it('schovaný v budově nic neztratí', () => {
    const s = game()
    const tower = spawn(s, 1, 'watchTower', 30, 30)
    const man = spawn(s, 1, 'villager', 10, 10)
    s.entities = s.entities.filter((e) => e !== man)
    tower.garrison = [man]
    twister(s)
    pass(s, 18 * SIM_HZ)
    expect(lost(tower)).toBeGreaterThan(0)
    expect([lost(man), man.stun]).toEqual([0, 0])
  })

  it('jednomu hráči zabije nejvýš tři jednotky a zboří jednu budovu, zbylým nechá 1 HP', () => {
    const s = game()
    const weak = (kind: 'villager' | 'house', p: number, y: number): Entity[] =>
      [20, 25, 30, 35, 40].map((x) => Object.assign(spawn(s, p, kind, x, y), { hp: 10 }))
    const men = [weak('villager', 0, 30), weak('villager', 1, 30)]
    const homes = weak('house', 1, 31)
    twister(s)
    pass(s, 18 * SIM_HZ)
    for (const crowd of men) expect(crowd.map((e) => e.hp).sort()).toEqual([0, 0, 0, 1, 1].map((v) => (v ? 1 : expect.any(Number))))
    for (const crowd of men) expect(crowd.filter((e) => e.hp <= 0)).toHaveLength(3)
    expect(homes.filter((e) => e.hp <= 0)).toHaveLength(1)
    expect(homes.filter((e) => e.hp === 1)).toHaveLength(4)
  })

  it('co je jen na pohled, nikomu nic neudělá', () => {
    const s = game({ mood: 'good' })
    const man = spawn(s, 1, 'knight', 25, 30)
    twister(s)
    pass(s, 18 * SIM_HZ)
    expect([lost(man), man.x, man.y, man.stun]).toEqual([0, 25, 30, 0])
  })
})

describe('odhození', () => {
  it('3 až 5 dlaždic náhodným směrem na volnou dlaždici', () => {
    const ways = new Set<string>()
    for (let secret = 1; secret <= 40; secret++) {
      const s = game({}, 60, secret)
      const man = spawn(s, 1, 'knight', 25.3, 30.2)
      const other = spawn(s, 1, 'knight', 25, 34)
      twister(s)
      untilHit(s, man, pass)
      const far = dist(man, { x: 25.3, y: 30.2 })
      expect(far).toBeGreaterThanOrEqual(3)
      expect(far).toBeLessThanOrEqual(5)
      expect(dist(man, other)).toBeGreaterThanOrEqual(1)
      ways.add(`${Math.sign(Math.round(man.x - 25.3))} ${Math.sign(Math.round(man.y - 30.2))}`)
    }
    expect(ways.size).toBeGreaterThanOrEqual(7)
  })

  it('jen tam, odkud se dostane zpátky, loď zase do stejné vody', () => {
    for (let secret = 1; secret <= 30; secret++) {
      const s = game({}, 60, secret)
      for (let x = 0; x < 60; x++) s.map.tiles[32 * 60 + x].blocked = true // za zeď ne
      flood(s.map, 40, 25, 47, 31)
      flood(s.map, 49, 25, 59, 31) // sousední jezero
      const man = spawn(s, 1, 'knight', 25, 31)
      const ship = spawn(s, 1, 'galley', 46, 30)
      const land = regionsFor(s, 1, false)[31 * 60 + 25]
      const sea = regionsFor(s, 1, true)[30 * 60 + 46]
      twister(s)
      pass(s, 18 * SIM_HZ)
      expect(regionsFor(s, 1, false)[man.y * 60 + man.x]).toBe(land)
      expect(regionsFor(s, 1, true)[ship.y * 60 + ship.x]).toBe(sea)
      expect(dist(ship, { x: 46, y: 30 })).toBeGreaterThanOrEqual(3)
    }
  })

  it('když není kam, zůstane na místě, ale i tak 2 s leží', () => {
    const s = game()
    for (const t of s.map.tiles) t.blocked = true
    for (const [x, y] of [[25, 30], [26, 30]]) s.map.tiles[y * 60 + x].blocked = false
    const man = spawn(s, 1, 'knight', 25, 30)
    twister(s)
    untilHit(s, man, pass)
    expect([man.x, man.y, man.stun]).toEqual([25, 30, 2])
  })

  it('loď v chapadlech tornádo poškodí, ale nepřesune', () => {
    const s = game()
    flood(s.map, 0, 20, 59, 40)
    const ship = Object.assign(spawn(s, 1, 'galley', 30, 30), { heldBy: 1 })
    twister(s)
    pass(s, 18 * SIM_HZ)
    expect(lost(ship) / ship.maxHp).toBeCloseTo(0.25)
    expect([ship.x, ship.y]).toEqual([30, 30])
  })

  /** Hra až těsně po zásahu jednotky. */
  function thrown(s: GameState, e: Entity): Vec {
    twister(s)
    untilHit(s, e, (st) => run(st, SIM_DT))
    return { x: e.x, y: e.y }
  }

  it('2 s leží a pak jde dál, kam měl', () => {
    const s = game()
    const man = spawn(s, 1, 'knight', 15, 30)
    applyCommand(s, { type: 'move', ids: [man.id], tx: 15, ty: 50 })
    man.path = [{ x: 15, y: 50 }]
    const at = thrown(s, man)
    run(s, 1.9)
    expect([man.x, man.y, man.act]).toEqual([at.x, at.y, 'idle'])
    run(s, 20)
    expect(dist(man, { x: 15, y: 50 })).toBeLessThan(1)
  })

  it('kdo leží, ten netěží, nestaví, neléčí ani se neschová; pak v tom pokračuje', () => {
    const s = game()
    s.players[1].wood = 1000
    for (const t of s.map.tiles) t.blocked = true // nikam neodletí, práci má pořád na dosah
    for (const x of [19, 20, 24, 28, 29, 34]) s.map.tiles[30 * 60 + x].blocked = false
    putResource(s.map, 20, 31, 'wood', 500)
    const tower = spawn(s, 1, 'watchTower', 34, 31)
    const site = Object.assign(spawn(s, 1, 'palisadeWall', 24, 31), { buildLeft: 100 })
    const hurt = Object.assign(spawn(s, 1, 'knight', 28, 30), { hp: 40 })
    const [cutter, mason, monk, hider] = [spawn(s, 1, 'villager', 20, 30), spawn(s, 1, 'villager', 24, 30), spawn(s, 1, 'monk', 29, 30), spawn(s, 1, 'villager', 34, 30)]
    applyCommand(s, { type: 'gather', ids: [cutter.id], gx: 20, gy: 31 })
    applyCommand(s, { type: 'assist', ids: [mason.id], buildingId: site.id })
    applyCommand(s, { type: 'assist', ids: [monk.id], buildingId: hurt.id })
    for (const e of [cutter, mason, monk, hider]) e.stun = 2
    applyCommand(s, { type: 'garrison', ids: [hider.id], targetId: tower.id })
    run(s, 1.9)
    expect([cutter.carry, site.buildLeft, hurt.hp, tower.garrison.length]).toEqual([0, 100, 40, 0])
    run(s, 2)
    expect(cutter.carry).toBeGreaterThan(0)
    expect(site.buildLeft).toBeLessThan(100)
    expect(hurt.hp).toBeGreaterThan(40)
    expect(tower.garrison).toEqual([hider])
  })

  it('odhozený dřevorubec, stavitel, sedlák i hlídka se vrátí ke své práci', () => {
    const s = game()
    s.players[1].wood = 1000
    putResource(s.map, 15, 31, 'wood', 500)
    const farm = spawn(s, 1, 'farm', 26, 30)
    const site = Object.assign(spawn(s, 1, 'house', 34, 32), { buildLeft: 100 })
    const [cutter, farmer, mason, guard] = [spawn(s, 1, 'villager', 15, 30), spawn(s, 1, 'villager', 26, 30), spawn(s, 1, 'villager', 34, 30), spawn(s, 1, 'knight', 42, 30)]
    applyCommand(s, { type: 'gather', ids: [cutter.id], gx: 15, gy: 31 })
    applyCommand(s, { type: 'gather', ids: [farmer.id], gx: 26, gy: 30 })
    applyCommand(s, { type: 'assist', ids: [mason.id], buildingId: site.id })
    applyCommand(s, { type: 'patrol', ids: [guard.id], tx: 42, ty: 35 })
    twister(s)
    const men = [cutter, farmer, mason]
    const back = new Map<Entity, string>() // co kdo po pádu začal zase dělat
    for (let i = 0; i < 24 * SIM_HZ; i++) {
      run(s, SIM_DT)
      for (const e of men) if (lost(e) && e.stun <= 0 && e.act !== 'walk' && e.act !== 'idle' && !back.has(e)) back.set(e, e.act)
    }
    expect(men.map(lost)).toEqual([15, 15, 15])
    expect(men.map((e) => back.get(e))).toEqual(['chop', 'forage', 'chop'])
    expect([lost(guard), guard.task, guard.path.length > 0]).toEqual([15, 'patrol', true])
    expect(farm.hp).toBeCloseTo(farm.maxHp * 0.7)
  })

  it('kdo drží místo nebo jen čeká, se po odhození vrátí, útočný voják zůstane, kde dopadl', () => {
    const s = game()
    const kinds = [['knight', 'stand'], ['knight', 'defensive'], ['villager', 'aggressive'], ['monk', 'aggressive'], ['knight', 'aggressive']] as const
    const men = kinds.map(([kind, stance], i) => Object.assign(spawn(s, 1, kind, 14 + 8 * i, 30), { stance }))
    twister(s)
    const far = men.map(() => 0)
    for (let i = 0; i < 25 * SIM_HZ; i++) {
      run(s, SIM_DT)
      men.forEach((e, k) => (far[k] = Math.max(far[k], dist(e, { x: 14 + 8 * k, y: 30 }))))
    }
    expect(men.map(lost)).toEqual(expect.arrayContaining([15]))
    expect(Math.min(...far)).toBeGreaterThan(2.9)
    const away = men.map((e, k) => dist(e, { x: 14 + 8 * k, y: 30 }))
    expect(Math.max(...away.slice(0, 4))).toBeLessThan(0.76)
    expect(away[4]).toBeGreaterThan(2.9)
    expect(men.every((e) => !e.path.length && !e.regroup)).toBe(true)
  })

  it('formace se po tornádu zase srovná', () => {
    const s = game()
    const men = Array.from({ length: 8 }, (_, i) => spawn(s, 1, 'spearman', 20 + (i % 4), 40 + (i >> 2)))
    const ids = men.map((e) => e.id)
    applyCommand(s, { type: 'formation', ids, formation: 'line' })
    applyCommand(s, { type: 'move', ids, tx: 24, ty: 30 })
    run(s, 15)
    const before = men.map(({ x, y }) => ({ x, y }))
    twister(s)
    run(s, 30)
    expect(men.some((e) => lost(e) > 0)).toBe(true)
    men.forEach((e, i) => expect(dist(e, before[i])).toBeLessThan(1.5))
  })

  it('kdo má rozkaz jít jinam, jde tam, ne zpátky', () => {
    const s = game()
    const man = Object.assign(spawn(s, 1, 'knight', 12, 30), { stance: 'stand' })
    applyCommand(s, { type: 'move', ids: [man.id], tx: 12, ty: 40 })
    man.x = 12
    man.stun = 0.3
    twister(s)
    run(s, 25)
    expect(lost(man)).toBe(15)
    expect(dist(man, { x: 12, y: 40 })).toBeLessThan(1)
  })
})
