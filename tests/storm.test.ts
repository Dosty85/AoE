import { readdirSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { arenaRing } from '@shared/data/maps'
import { defaultSettings, MatchSettings } from '@shared/match'
import { eventsFor, NatureEvent, natureSystem, RULES, startEvent, startNature } from '@shared/sim/nature'
import { fieldBoost } from '@shared/sim/nature/rainbow'
import { createMatch } from '@shared/sim/setup'
import { knownCleared, startFog } from '@shared/sim/sight'
import { regionsFor } from '@shared/sim/spots'
import { defOf, Entity, GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { freeGame, putResource, run } from './helpers'

const MINUTE = 60 * SIM_HZ
const real = { ...RULES }
afterEach(() => void Object.assign(RULES, real))

/** Dva hráči s Town Center v horních rozích, 10. minuta. Příroda sama nic neplánuje, události spouští test. */
function game(over: Partial<MatchSettings> = {}, secret = 1): GameState {
  const state = freeGame(2, 60)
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

/** Bouřka v plném proudu, do které jde podstrčit blesk. */
function storm(s: GameState, target: number | null = null): NatureEvent {
  const ev = startEvent(s, 'storm', target)!
  Object.assign(ev, { at: { x: 30, y: 30 }, on: s.tick - 1, until: s.tick - 1 + 45 * SIM_HZ })
  return ev
}

/** Uhodí na dlaždici v příštím kroku. */
function bolt(s: GameState, x: number, y: number, ev = storm(s)): NatureEvent {
  ;(ev.marks ??= []).push({ x, y, at: s.tick + 1 })
  pass(s, 1)
  return ev
}

const lost = (e: Entity): number => e.maxHp - e.hp
const fires = (s: GameState): NatureEvent[] => s.nature!.events.filter((e) => e.kind === 'fire')
const woods = (s: GameState): number => s.map.tiles.filter((t) => t.resource === 'wood').length

/** Les 9 × 9 kolem středu. */
function forest(s: GameState, cx: number, cy: number, r = 4): void {
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) putResource(s.map, x, y, 'wood')
}

describe('bouřka', () => {
  it('čtyři blesky za 45 s, každý ohlášený 3 s předem', () => {
    const s = game()
    const ev = startEvent(s, 'storm', 1)!
    expect(ev.radius).toBe(10)
    expect([ev.on, ev.until].map((t) => (t - ev.start) / SIM_HZ)).toEqual([15, 60])
    const known = new Map<number, number>() // krok dopadu a kdy se o něm cíl dozvěděl
    while (s.tick < ev.until - 1) {
      pass(s, 1)
      expect((ev.marks ?? []).filter((m) => m.at > s.tick).length).toBeLessThanOrEqual(1)
      for (const m of eventsFor(s, 1)[0].marks ?? []) if (!known.has(m.at)) known.set(m.at, s.tick)
    }
    expect(known.size).toBe(4)
    for (const [falls, told] of known) {
      expect(falls - told).toBe(3 * SIM_HZ)
      expect(told).toBeGreaterThanOrEqual(ev.on)
      expect(falls).toBeLessThan(ev.until)
    }
    for (const m of ev.marks!) expect(Math.hypot(m.x - ev.at.x, m.y - ev.at.y)).toBeLessThanOrEqual(10)
  })

  it('stahuje se nad základnou cíle; na pohled nad něčí základnou', () => {
    const s = game()
    const hall = s.entities.find((e) => e.owner === 1)!
    expect(startEvent(s, 'storm', 1)!.at).toEqual({ x: hall.x, y: hall.y })
    const seen = game({ mood: 'show' })
    const ev = startEvent(seen, 'storm')!
    expect(ev).toMatchObject({ show: true, targets: [] })
    expect(seen.entities.some((e) => e.x === ev.at.x && e.y === ev.at.y)).toBe(true)
    s.entities = []
    expect(startEvent(s, 'storm', null)!.at).toEqual({ x: 30, y: 30 })
  })

  /** Kam míří mnoho blesků bouřky, ve které má cíl jen `things`. */
  function aims(s: GameState, target: number | null, times = 200): { x: number; y: number }[] {
    const out: { x: number; y: number }[] = []
    for (let i = 0; i < times; i++) {
      const ev = storm(s, target)
      Object.assign(ev, { on: s.tick + 1, until: s.tick + 900 })
      pass(s, 1)
      out.push(ev.marks![0])
      s.nature!.events = []
    }
    return out
  }

  it('polovina blesků míří na něco, co cíl v kruhu má, ale ne na Town Center ani div', () => {
    const s = game()
    const man = spawn(s, 1, 'soldier', 33, 30)
    const house = spawn(s, 1, 'house', 26, 30)
    const others = [spawn(s, 1, 'townCenter', 30, 36), spawn(s, 1, 'wonder', 30, 24), spawn(s, 1, 'soldier', 45, 30), spawn(s, 0, 'soldier', 30, 30)]
    const at = aims(s, 1)
    const on = (e: Entity): number => at.filter((m) => m.x === e.x && m.y === e.y).length
    expect(on(man)).toBeGreaterThan(25)
    expect(on(house)).toBeGreaterThan(25)
    expect(on(man) + on(house)).toBeGreaterThan(75)
    expect(on(man) + on(house)).toBeLessThan(125)
    for (const e of others) expect(on(e)).toBeLessThan(8)
  })

  it('kdo v kruhu nic nemá, tomu blesky padají náhodně po celém kruhu', () => {
    for (const target of [1, null]) {
      const at = aims(game(), target, 100)
      expect(new Set(at.map((m) => `${m.x} ${m.y}`)).size).toBeGreaterThan(60)
      expect(at.every((m) => Math.hypot(m.x - 30, m.y - 30) <= 10)).toBe(true)
    }
  })

  it('zásah 40, do 1,5 dlaždice 10 a odhození, ať je čí chce', () => {
    const s = game()
    const [hit, near, foe, far] = [spawn(s, 1, 'knight', 30, 30), spawn(s, 1, 'knight', 31, 30), spawn(s, 0, 'knight', 30, 31), spawn(s, 1, 'knight', 32, 30)]
    bolt(s, 30, 30)
    expect([hit, near, foe, far].map(lost)).toEqual([40, 10, 10, 0])
    expect([near.x, near.y, foe.x, foe.y]).toEqual([32, 30, 30, 32])
    expect([hit.x, hit.y, far.x, far.y]).toEqual([30, 30, 32, 30])
  })

  it('kdo z kruhu odejde, nic neztratí', () => {
    const s = game()
    const man = spawn(s, 1, 'villager', 30, 30)
    const ev = storm(s)
    ev.marks = [{ x: 30, y: 30, at: s.tick + 3 * SIM_HZ }]
    applyCommand(s, { type: 'move', ids: [man.id], tx: 34, ty: 30 })
    run(s, 4)
    expect(lost(man)).toBe(0)
  })

  it('schovaný v budově nic neztratí', () => {
    const s = game()
    const tower = spawn(s, 1, 'watchTower', 30, 30)
    const man = spawn(s, 1, 'villager', 10, 10)
    s.entities = s.entities.filter((e) => e !== man)
    tower.garrison = [man]
    bolt(s, 30, 30)
    expect(lost(tower)).toBeGreaterThan(0)
    expect(lost(man)).toBe(0)
  })

  it('zvířatům a stojícím neutrálům se nic nestane', () => {
    const s = game()
    const calm = [spawn(s, 1, 'sheep', 30, 30), spawn(s, -1, 'deer', 31, 30), spawn(s, -1, 'soldier', 30, 31)]
    calm[2].neutral = true
    bolt(s, 30, 30)
    expect(calm.map(lost)).toEqual([0, 0, 0])
    expect(calm.map((e) => [e.x, e.y])).toEqual([[30, 30], [31, 30], [30, 31]])
  })

  it('bouřka zabije jednomu hráči nejvýš tři, strop má každý svůj', () => {
    const s = game()
    const crowd = [0, 1].map((p) => Array.from({ length: 5 }, () => spawn(s, p, 'villager', 30, 30)))
    bolt(s, 30, 30)
    for (const men of crowd) {
      expect(men.filter((e) => e.hp <= 0)).toHaveLength(3)
      expect(men.filter((e) => e.hp === 1)).toHaveLength(2)
    }
  })
})

describe('hořící budova', () => {
  it('ztratí 20 % a pak 15 % za 30 s, pak zhasne', () => {
    const s = game()
    const house = spawn(s, 1, 'house', 30, 30)
    bolt(s, 30, 30)
    expect(house.hp / house.maxHp).toBeCloseTo(0.8)
    pass(s, 15 * SIM_HZ)
    expect(house.hp / house.maxHp).toBeCloseTo(0.725)
    pass(s, 15 * SIM_HZ)
    expect(house.hp / house.maxHp).toBeCloseTo(0.65)
    pass(s, 10 * SIM_HZ)
    expect(house.hp / house.maxHp).toBeCloseTo(0.65)
  })

  it('blesk zapálí jen budovu, do které uhodil: sousední díly hradby nic neztratí', () => {
    const s = game()
    const wall = [28, 29, 30, 31, 32].map((x) => spawn(s, 1, 'palisadeWall', x, 30))
    const house = spawn(s, 0, 'house', 30, 32)
    bolt(s, 30, 30)
    pass(s, SIM_HZ)
    expect(wall.map((e) => lost(e) > 0)).toEqual([false, false, true, false, false])
    expect(wall.map((e) => e.burnUntil > 0)).toEqual([false, false, true, false, false])
    expect([lost(house), house.burnUntil]).toEqual([0, 0])
  })

  it('hoří dál, i když bouřka mezitím skončí', () => {
    const s = game()
    const house = spawn(s, 1, 'house', 30, 30)
    const ev = bolt(s, 30, 30)
    ev.until = s.tick + 1
    pass(s, 31 * SIM_HZ)
    expect(s.nature!.events).not.toContain(ev)
    expect(house.hp / house.maxHp).toBeCloseTo(0.65)
  })

  it('pod 10 % neklesne a druhý blesk oheň jen prodlouží', () => {
    const s = game()
    const house = spawn(s, 1, 'house', 30, 30)
    const ev = bolt(s, 30, 30)
    pass(s, 10 * SIM_HZ)
    bolt(s, 30, 30, ev)
    expect(house.hp / house.maxHp).toBeCloseTo(0.55, 2)
    pass(s, 31 * SIM_HZ)
    expect(house.hp / house.maxHp).toBeCloseTo(0.4, 2)
    house.hp = house.maxHp * 0.15
    bolt(s, 30, 30, ev)
    pass(s, 31 * SIM_HZ)
    expect(house.hp / house.maxHp).toBeCloseTo(0.1)
  })

  it('první úder opravy zhasne oheň', () => {
    const s = game()
    s.players[1].wood = 1000
    const house = spawn(s, 1, 'house', 30, 30)
    const man = spawn(s, 1, 'villager', 20, 30)
    bolt(s, 30, 30)
    applyCommand(s, { type: 'assist', ids: [man.id], buildingId: house.id })
    let low = house.hp
    while (house.hp <= low && s.tick < 12 * MINUTE) {
      low = house.hp
      run(s, SIM_DT)
    }
    expect(low).toBeLessThan(house.maxHp * 0.8)
    applyCommand(s, { type: 'stop', ids: [man.id] })
    const { hp } = house
    run(s, 5)
    expect(house.hp).toBe(hp)
  })

  it('první úder zhasne oheň, i když na opravu není z čeho, a zadarmo nic neopraví', () => {
    const s = game()
    const house = spawn(s, 1, 'house', 30, 30)
    const man = spawn(s, 1, 'villager', 28, 30)
    bolt(s, 30, 30)
    Object.assign(s.players[1], { wood: 0, food: 0, gold: 0, stone: 0 })
    applyCommand(s, { type: 'assist', ids: [man.id], buildingId: house.id })
    run(s, 3)
    expect(house.burnUntil).toBe(0)
    const { hp } = house
    run(s, 5)
    expect(house.hp).toBe(hp)
    expect(hp).toBeLessThanOrEqual(house.maxHp * 0.8)
  })

  it('Town Center ani div nic neztratí', () => {
    const s = game()
    const sacred = [spawn(s, 1, 'townCenter', 30, 30), spawn(s, 1, 'wonder', 40, 30)]
    bolt(s, 30, 30)
    bolt(s, 40, 30)
    pass(s, 5 * SIM_HZ)
    expect(sacred.map(lost)).toEqual([0, 0])
  })
})

describe('požár lesa', () => {
  it('zasažený strom: 3–6 stromů shoří za 40 s, dlaždice jsou průchozí a vytěžené', () => {
    const counts = new Set<number>()
    for (let secret = 0; secret < 30; secret++) {
      const s = game({}, secret)
      forest(s, 30, 30)
      const before = woods(s)
      bolt(s, 30, 30)
      const [fire] = fires(s)
      const trees = fire.marks!.map(({ x, y }) => s.map.tiles[y * 60 + x])
      s.nature!.events = [fire] // další blesky by zapálily zbytek lesa
      expect(fire.marks![0]).toMatchObject({ x: 30, y: 30 })
      pass(s, 40 * SIM_HZ - 1)
      expect(woods(s)).toBe(before)
      pass(s, 1)
      expect(woods(s)).toBe(before - trees.length)
      for (const t of trees) expect(t).toMatchObject({ resource: null, amount: 0, blocked: false })
      expect(fires(s)).toEqual([])
      counts.add(trees.length)
    }
    expect([...counts].sort()).toEqual([3, 4, 5, 6])
  })

  it('hoří stromy, které spolu sousedí, a jen dřevo', () => {
    const s = game()
    for (const [x, y] of [[30, 30], [31, 30], [32, 31], [35, 30]]) putResource(s.map, x, y, 'wood')
    putResource(s.map, 29, 30, 'gold')
    bolt(s, 30, 30)
    expect(fires(s)[0].marks!.map((m) => `${m.x} ${m.y}`)).toEqual(['30 30', '31 30', '32 31'])
    bolt(s, 29, 30)
    expect(fires(s)).toHaveLength(1)
  })

  it('hořící strom se podruhé nezapálí', () => {
    const s = game()
    forest(s, 30, 30)
    bolt(s, 30, 30)
    bolt(s, 30, 30)
    expect(fires(s)).toHaveLength(1)
  })

  it('kdo stojí vedle, ztrácí 2 HP za sekundu, zvíře a budova ne', () => {
    const s = game()
    putResource(s.map, 30, 30, 'wood')
    putResource(s.map, 31, 30, 'wood')
    bolt(s, 30, 30)
    const near = spawn(s, 1, 'knight', 30, 31)
    const rest = [spawn(s, 1, 'knight', 30, 33), spawn(s, -1, 'deer', 31, 31), spawn(s, 1, 'palisadeWall', 29, 30)]
    pass(s, 10 * SIM_HZ)
    expect(lost(near)).toBeCloseTo(20)
    expect(rest.map(lost)).toEqual([0, 0, 0])
  })

  it('strop škod má společný s bouřkou, která ho zapálila', () => {
    const s = game()
    putResource(s.map, 30, 30, 'wood')
    const ev = bolt(s, 30, 30)
    const men = Array.from({ length: 3 }, () => spawn(s, 1, 'villager', 30, 31))
    pass(s, 20 * SIM_HZ)
    expect(men.every((e) => e.hp <= 0)).toBe(true)
    expect(ev.toll[1].units).toBe(3)
    const late = [spawn(s, 1, 'villager', 40, 40), spawn(s, 1, 'villager', 31, 31)]
    bolt(s, 40, 40, ev)
    pass(s, 15 * SIM_HZ)
    expect(late.map((e) => e.hp)).toEqual([1, 1])
  })

  it('nezačne do 12 dlaždic od Town Center ani v posledních dvou minutách odpočtu divu a k nim se ani nerozšíří', () => {
    const s = game()
    spawn(s, 0, 'townCenter', 30, 17)
    forest(s, 30, 30)
    bolt(s, 30, 29)
    expect(fires(s)).toEqual([])
    for (let i = 0; i < 20; i++) {
      s.nature!.events = []
      bolt(s, 30, 30)
      for (const m of fires(s)[0].marks!) expect(Math.hypot(m.x - 30, m.y - 17)).toBeGreaterThan(12)
    }
    s.nature!.events = []
    s.wonder = { id: 1, player: 0, until: s.tick + MINUTE }
    bolt(s, 30, 30)
    expect(fires(s)).toEqual([])
  })

  it('prstenec lesa v Aréně nehoří, ani když Town Center padlo', () => {
    const [player] = defaultSettings().players
    const s = createMatch(defaultSettings({ mapType: 'arena', nature: 'high', size: 90, players: [player, player] }))
    s.entities = s.entities.filter((e) => e.kind !== 'townCenter')
    s.tick = 10 * MINUTE
    s.nature!.nextAt = Infinity
    const home = ({ x, y }: { x: number; y: number }): number => Math.min(...s.map.starts.map((h) => Math.hypot(h.x - x, h.y - y)))
    const { size } = s.map
    const { from, to } = arenaRing(s.map)
    let ring = 0
    s.map.tiles.forEach((t, i) => {
      const at = { x: i % size, y: Math.floor(i / size) }
      if (t.resource !== 'wood' || home(at) < from || home(at) > to) return
      ring++
      s.nature!.events = []
      bolt(s, at.x, at.y)
      expect(fires(s)).toEqual([])
    })
    expect(ring).toBeGreaterThan(20)
  })

  it('dřevorubec od shořelého stromu odnese, co má, a jde na další', () => {
    const s = game()
    for (const x of [30, 31, 32]) putResource(s.map, x, 30, 'wood', 1000)
    putResource(s.map, 30, 36, 'wood', 1000)
    spawn(s, 1, 'lumberCamp', 25, 33)
    bolt(s, 30, 30)
    pass(s, 39 * SIM_HZ)
    const man = spawn(s, 1, 'villager', 30, 32)
    applyCommand(s, { type: 'gather', ids: [man.id], gx: 30, gy: 30 })
    s.players[1].wood = 0
    run(s, 40)
    expect(s.map.tiles[30 * 60 + 30].resource).toBeNull()
    expect(man.gather).toMatchObject({ gx: 30, gy: 36, kind: 'wood' })
    expect(s.players[1].wood).toBeGreaterThan(0)
  })

  it('průchod po stromech platí hned v kroku, kdy shořely', () => {
    const s = game()
    putResource(s.map, 30, 30, 'wood')
    bolt(s, 30, 30)
    s.tick = fires(s)[0].until
    expect(regionsFor(s, 1, false)[30 * 60 + 30]).toBe(0)
    natureSystem(s, SIM_DT)
    expect(regionsFor(s, 1, false)[30 * 60 + 30]).toBeGreaterThan(0)
  })

  it('že strom shořel, se hráč dozví, až když na místo vidí', () => {
    const s = game()
    for (const x of [30, 31, 32]) putResource(s.map, x, 30, 'wood')
    spawn(s, 1, 'soldier', 30, 38)
    startFog(s, 'explored')
    bolt(s, 30, 30)
    run(s, 41)
    expect(woods(s)).toBe(0)
    expect(knownCleared(s, 0)).toEqual([])
    expect(knownCleared(s, 1)).toEqual([]) // voják vidí jen kousek kolem sebe
    spawn(s, 0, 'soldier', 30, 32)
    run(s, 1)
    expect(knownCleared(s, 0).sort()).toEqual([30, 31, 32].map((x) => 30 * 60 + x))
  })
})

describe('duha', () => {
  /** Kolik z `times` bouřek skončí duhou. */
  function rainbows(over: Partial<MatchSettings>, times = 200): NatureEvent[] {
    const s = game(over)
    const out: NatureEvent[] = []
    for (let i = 0; i < times; i++) {
      s.nature!.events = []
      storm(s).until = s.tick + 1
      pass(s, 1)
      out.push(...s.nature!.events)
    }
    return out
  }

  it('přijde po bouřce v polovině případů, v show bez účinku a v harsh nikdy', () => {
    for (const [mood, show] of [['both', false], ['good', false], ['show', true]] as const) {
      const got = rainbows({ mood })
      expect(got.length, mood).toBeGreaterThan(70)
      expect(got.length, mood).toBeLessThan(130)
      expect(got.every((e) => e.kind === 'rainbow' && e.show === show && !e.targets.length), mood).toBe(true)
    }
    expect(rainbows({ mood: 'harsh' })).toEqual([])
  })

  it('dvě bouřky naráz udělají jen jednu', () => {
    for (let secret = 0; secret < 20; secret++) {
      const s = game({}, secret)
      for (let i = 0; i < 6; i++) storm(s).until = s.tick + 1
      pass(s, 1)
      expect(s.nature!.events.length).toBeLessThanOrEqual(1)
    }
  })

  /** Kolik jídla sedlák sklidí za `seconds` sekund. */
  function harvest(owner: number, seconds: number, over?: Partial<MatchSettings>): number {
    const s = game(over)
    if (over) startEvent(s, 'rainbow')
    const farm = spawn(s, owner, 'farm', 30, 30)
    spawn(s, owner, 'mill', 34, 30)
    const man = spawn(s, owner, 'villager', 30, 30)
    applyCommand(s, { type: 'gather', ids: [man.id], gx: 30, gy: 30 })
    const before = farm.food
    run(s, seconds)
    return before - farm.food
  }

  it('pole nesou o 25 % rychleji všem, jen na pohled stejně', () => {
    for (const owner of [0, 1]) expect(harvest(owner, 5, { mood: 'both' }) / harvest(owner, 5)).toBeCloseTo(1.25)
    expect(harvest(0, 5, { mood: 'show' })).toBeCloseTo(harvest(0, 5))
  })

  it('trvá 90 s, platí jen pro pole a bez přírody není', () => {
    const s = game()
    expect(fieldBoost(s)).toBe(1)
    startEvent(s, 'rainbow')
    expect(fieldBoost(s)).toBe(1.25)
    pass(s, 90 * SIM_HZ - 1)
    expect(fieldBoost(s)).toBe(1.25)
    pass(s, 1)
    expect(fieldBoost(s)).toBe(1)
    expect(fieldBoost(freeGame(2))).toBe(1)
    const chop = (rain: boolean): number => {
      const g = game()
      if (rain) startEvent(g, 'rainbow')
      putResource(g.map, 30, 30, 'wood')
      const man = spawn(g, 0, 'villager', 30, 31)
      applyCommand(g, { type: 'gather', ids: [man.id], gx: 30, gy: 30 })
      run(g, 5)
      return man.carry
    }
    expect(chop(true)).toBe(chop(false))
    expect(chop(true)).toBeGreaterThan(0)
  })
})

describe('jen na pohled', () => {
  it('show a good: blesky padají, ale nic se nestane nikomu', () => {
    for (const mood of ['show', 'good'] as const) {
      const s = game({ mood })
      forest(s, 40, 30)
      const things = [spawn(s, 1, 'villager', 30, 30), spawn(s, 1, 'villager', 31, 30), spawn(s, 1, 'house', 34, 30)]
      const before = woods(s)
      const ev = bolt(s, 30, 30)
      bolt(s, 34, 30, ev)
      bolt(s, 40, 30, ev)
      pass(s, 10 * SIM_HZ)
      expect(ev.show).toBe(true)
      expect(ev.marks!.length).toBeGreaterThanOrEqual(3)
      expect(things.map((e) => [e.hp, e.x, e.y])).toEqual([[things[0].maxHp, 30, 30], [things[1].maxHp, 31, 30], [defOf('house').hp, 34, 30]])
      expect(things[2].burnUntil).toBe(0)
      expect([woods(s), fires(s).length]).toEqual([before, 0])
    }
  })
})

describe('načtení pravidel', () => {
  const DIR = new URL('../shared/src/sim/nature/', import.meta.url).pathname

  it('každý soubor přírody jde načíst jako první', { timeout: 30_000 }, async () => {
    const files = readdirSync(DIR)
    expect(files).toContain('storm.ts')
    for (const file of files) {
      vi.resetModules()
      await import(/* @vite-ignore */ `${DIR}${file}`)
      const { RULES: loaded } = await import('@shared/sim/nature')
      // v kruhu importů by pravidlo zůstalo prázdné, mimo testy by načtení rovnou spadlo
      for (const kind of ['storm', 'fire', 'rainbow'] as const) expect(loaded[kind], `${file}: ${kind}`).toBeDefined()
    }
  })

  it('na všechny události stačí načíst createMatch nebo step', { timeout: 30_000 }, async () => {
    for (const load of [() => import('@shared/sim/setup'), () => import('@shared/sim/step')]) {
      vi.resetModules()
      await load()
      const { RULES: loaded } = await import('@shared/sim/nature/registry')
      expect(Object.keys(loaded)).toEqual(expect.arrayContaining(['storm', 'fire', 'rainbow']))
    }
  })
})
