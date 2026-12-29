import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { NATURE, NatureKind, PACE } from '@shared/data/nature'
import { defaultSettings, MAPS, MapType, MatchSettings } from '@shared/match'
import { mayHarm, victim } from '@shared/sim/nature/fair'
import { BY_NATURE, harm, toss } from '@shared/sim/nature/harm'
import { chance } from '@shared/sim/nature/luck'
import { findSpot } from '@shared/sim/nature/places'
import { candidates, NatureEvent, natureSystem, Rule, RULES, startEvent, startNature } from '@shared/sim/nature'
import { createMatch } from '@shared/sim/setup'
import { regionsFor } from '@shared/sim/spots'
import { defOf, entityById, GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { SnapshotEncoder } from '@shared/snapshot'
import { LocalDriver } from '../client/src/game/driver'
import { Match } from '../server/src/match'
import { Room } from '../server/src/room'
import { emptyGame, flood, freeGame, putResource, run } from './helpers'

const KINDS = Object.keys(NATURE) as NatureKind[]
const MINUTE = 60 * SIM_HZ
const HERE: Rule = { place: () => ({ at: { x: 5, y: 5 }, radius: 3 }) }

/** Podstrčená pravidla, skutečná se po testu vrátí. */
const real = { ...RULES }
function rules(kinds: readonly NatureKind[], rule: Rule = HERE): void {
  for (const k of kinds) RULES[k] = rule
}
beforeEach(() => KINDS.forEach((k) => delete RULES[k]))
afterEach(() => {
  KINDS.forEach((k) => delete RULES[k])
  Object.assign(RULES, real)
})

/** Zapne přírodu v hotové hře, výchozí je Hodně. */
function wake(state: GameState, over: Partial<MatchSettings> = {}, secret = 1): GameState {
  const [player] = defaultSettings().players
  startNature(state, defaultSettings({ nature: 'high', players: state.players.map(() => player), ...over }), secret)
  return state
}

/** Prázdná mapa v 10. minutě, každý má šest vesničanů. */
function game(over: Partial<MatchSettings> = {}, players = 2): GameState {
  const state = wake(emptyGame(20, players), over)
  state.tick = 10 * MINUTE
  for (let p = 0; p < players; p++) for (let i = 0; i < 6; i++) spawn(state, p, 'villager', 2 + i, 2 + p)
  return state
}

/** Nechá plánovač `times`krát losovat hned teď. Klid po minulých událostech se nepočítá. */
function draws(state: GameState, times: number): NatureEvent[] {
  const n = state.nature!
  const out: NatureEvent[] = []
  for (let i = 0; i < times; i++) {
    n.nextAt = state.tick
    natureSystem(state, SIM_DT)
    out.push(...n.events)
    n.events = []
    n.hits.forEach((h) => (h.calmUntil = 0))
  }
  return out
}

/** Jen příroda, bez zbytku hry. */
function pass(state: GameState, ticks: number): void {
  for (let i = 0; i < ticks; i++) {
    state.tick++
    natureSystem(state, SIM_DT)
  }
}

const kindsOf = (events: NatureEvent[]): NatureKind[] => [...new Set(events.map((e) => e.kind))].sort()

describe('zapnutí', () => {
  it('vypnuto obojí: stav přírody není a systém nic nedělá', () => {
    rules(KINDS)
    const s = createMatch(defaultSettings())
    expect(s.nature).toBeNull()
    s.tick = 10 * MINUTE
    const before = JSON.stringify(s)
    natureSystem(s, SIM_DT)
    expect(JSON.stringify(s)).toBe(before)
    expect(startEvent(s, 'storm')).toBeNull()
  })

  it('jen Legendy: stav je, ale z Přírody se nic neplánuje', () => {
    rules(KINDS)
    const s = createMatch(defaultSettings({ legends: true }))
    expect(s.nature).toMatchObject({ level: 'off', legends: true, mood: 'both', mapType: 'arabia', events: [] })
    pass(s, 20 * MINUTE)
    expect(s.nature!.events).toEqual([])
    expect(s.nature!.hits.map((h) => h.count)).toEqual([0, 0])
  })

  it('příroda nesahá na náhodu hry', () => {
    const [off, on] = [createMatch(defaultSettings()), createMatch(defaultSettings({ nature: 'high' }), 7)]
    pass(on, 10 * MINUTE)
    expect(on.rng).toBe(off.rng)
  })
})

describe('plánovač', () => {
  it('rozestup je na Málo 600, Středně 300, Hodně 150 s ± 30 %', () => {
    expect(PACE).toEqual({ low: 600, medium: 300, high: 150 })
    for (const nature of ['low', 'medium', 'high'] as const) {
      const s = game({ nature })
      const gaps = Array.from({ length: 200 }, () => {
        s.nature!.nextAt = s.tick
        natureSystem(s, SIM_DT)
        return (s.nature!.nextAt - s.tick) / SIM_HZ
      })
      const mean = gaps.reduce((a, b) => a + b) / gaps.length
      expect(Math.abs(mean / PACE[nature] - 1)).toBeLessThan(0.05)
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(PACE[nature] * 0.7 - 0.05)
      expect(Math.max(...gaps)).toBeLessThanOrEqual(PACE[nature] * 1.3 + 0.05)
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(PACE[nature] * 0.4)
    }
  })

  it('do 5:00 žádná škodlivá, do 3:00 žádná vůbec', () => {
    rules(KINDS)
    const s = game()
    const at = (tick: number): NatureEvent[] => {
      s.tick = tick
      return draws(s, 60)
    }
    const harmful = (events: NatureEvent[]): boolean => events.some((e) => NATURE[e.kind].harm)
    expect(at(3 * MINUTE - 1)).toEqual([])
    expect(at(3 * MINUTE)).toHaveLength(60)
    expect(harmful(at(5 * MINUTE - 1))).toBe(false)
    expect(harmful(at(5 * MINUTE))).toBe(true)
  })

  it('stejně to platí, když zápas běží od začátku', () => {
    rules(KINDS)
    const starts = { good: Infinity, harmful: Infinity }
    for (let secret = 0; secret < 20; secret++) {
      const s = game()
      s.tick = 0
      wake(s, {}, secret)
      for (let i = 0; i < 8 * MINUTE; i++) {
        pass(s, 1)
        for (const e of s.nature!.events) {
          const side = NATURE[e.kind].harm ? 'harmful' : 'good'
          starts[side] = Math.min(starts[side], e.start)
        }
      }
    }
    expect(starts.good).toBeGreaterThanOrEqual(3 * MINUTE)
    expect(starts.good).toBeLessThan(5 * MINUTE)
    expect(starts.harmful).toBeGreaterThanOrEqual(5 * MINUTE)
    expect(starts.harmful).toBeLessThan(8 * MINUTE)
  })

  it('v good jsou dobré a k nim bouřka a mlha jen na pohled', () => {
    rules(KINDS)
    const events = draws(game({ mood: 'good', mapType: 'coast' }), 400)
    expect(kindsOf(events)).toEqual(['fog', 'herd', 'mercenary', 'merchant', 'meteor', 'pilgrims', 'storm', 'whale', 'wreck'])
    for (const e of events) expect(e.show).toBe(NATURE[e.kind].harm)
    expect(events.every((e) => !e.targets.length)).toBe(true)
  })

  it('v harsh jen škodlivé', () => {
    rules(KINDS)
    const s = game({ mood: 'harsh' })
    const events = draws(s, 200)
    expect(kindsOf(events)).toEqual(['fog', 'pack', 'raid', 'storm', 'tornado'])
    expect(events.some((e) => e.show)).toBe(false)
    s.tick = 4 * MINUTE
    expect(draws(s, 20)).toEqual([])
  })

  it('v both půl na půl', () => {
    rules(KINDS)
    const events = draws(game(), 500)
    expect(events).toHaveLength(500)
    const harmful = events.filter((e) => NATURE[e.kind].harm).length
    expect(harmful).toBeGreaterThanOrEqual(200)
    expect(harmful).toBeLessThanOrEqual(300)
  })

  it('v show jen bouřka, mlha a duha, všechno na pohled a nikomu se nepočítá', () => {
    rules(KINDS)
    const s = game({ mood: 'show' })
    const events = draws(s, 100)
    expect(kindsOf(events)).toEqual(['fog', 'rainbow', 'storm'])
    expect(events.every((e) => e.show && !e.targets.length)).toBe(true)
    expect(s.nature!.hits.map((h) => h.count)).toEqual([0, 0])
  })

  it('události vybírá podle úrovně a mapy', () => {
    const low: NatureKind[] = ['storm', 'fog', 'pack', 'herd', 'pilgrims']
    const medium: NatureKind[] = [...low, 'raid', 'merchant', 'mercenary', 'meteor']
    const of = (...args: Parameters<typeof candidates>): NatureKind[] => candidates(...args).sort()
    expect(of('off', 'both', 'arabia')).toEqual([])
    expect(of('off', 'show', 'arabia')).toEqual([])
    expect(of('low', 'both', 'arabia')).toEqual([...low].sort())
    expect(of('medium', 'both', 'arabia')).toEqual([...medium].sort())
    expect(of('high', 'both', 'arabia')).toEqual([...medium, 'tornado'].sort())
    expect(of('high', 'both', 'islands')).toEqual(['fog', 'pilgrims', 'storm', 'tornado', 'whale', 'wreck'])
    const having = (k: NatureKind): MapType[] => (Object.keys(MAPS) as MapType[]).filter((m) => candidates('low', 'both', m).includes(k)).sort()
    expect(having('wreck')).toEqual(['coast', 'islands', 'rivers'])
    expect(having('whale')).toEqual(['coast', 'islands'])
  })

  it('druh bez pravidla se nelosuje', () => {
    rules(['herd'])
    expect(kindsOf(draws(game(), 30))).toEqual(['herd'])
  })

  it('událost bez volného místa se přeskočí a plánuje se další', () => {
    let tries = 0
    rules(KINDS, { place: () => (tries++, null) })
    const s = game()
    s.nature!.nextAt = s.tick
    natureSystem(s, SIM_DT)
    expect(tries).toBeGreaterThan(0)
    expect(tries).toBeLessThanOrEqual(3)
    expect(s.nature!.events).toEqual([])
    expect(s.nature!.hits).toEqual([{ count: 0, calmUntil: 0 }, { count: 0, calmUntil: 0 }])
    expect(s.nature!.nextAt).toBeGreaterThan(s.tick)
    rules(KINDS)
    pass(s, s.nature!.nextAt - s.tick)
    expect(s.nature!.events).toHaveLength(1)
  })

  it('když se jeden druh nevejde, zkusí se hned jiný', () => {
    rules(['pack'], { place: () => null })
    rules(['fog'])
    expect(kindsOf(draws(game({ mood: 'harsh' }), 20))).toEqual(['fog'])
    expect(draws(game({ mood: 'harsh' }), 20)).toHaveLength(20)
  })

  it('stejné semínko a jiné tajné číslo dají jiné události', () => {
    rules(KINDS)
    const story = (secret: number): unknown[] => {
      const s = game()
      wake(s, {}, secret)
      return [s.nature!.nextAt, ...draws(s, 30).map((e) => e.kind)]
    }
    expect(story(1)).toEqual(story(1))
    expect(story(1)).not.toEqual(story(2))
  })
})

describe('průběh události', () => {
  it('varování, začátek, trvání a konec jdou po krocích', () => {
    const log: string[] = []
    const note = (what: string) => (s: GameState): void => void log.push(`${what} ${s.tick - 10 * MINUTE}`)
    let ticks = 0
    rules(['storm'], { ...HERE, begin: note('begin'), tick: () => void ticks++, end: note('end') })
    const s = game({ nature: 'off', legends: true })
    const ev = startEvent(s, 'storm', 1)!
    expect(ev).toMatchObject({ kind: 'storm', at: { x: 5, y: 5 }, radius: 3, targets: [1], show: false, toll: {} })
    expect([ev.start, ev.on, ev.until].map((t) => (t - s.tick) / SIM_HZ)).toEqual([0, 15, 60])
    pass(s, 61 * SIM_HZ)
    expect(log).toEqual(['begin 300', 'end 1200'])
    expect(ticks).toBe(900)
    expect(s.nature!.events).toEqual([])
  })

  it('událost bez varování začne hned a jen jednou, i když ji spustí konec jiné', () => {
    let begun = 0
    rules(['rainbow'], { ...HERE, begin: () => void begun++ })
    rules(['storm'], { ...HERE, end: (s) => void startEvent(s, 'rainbow') })
    const s = game({ nature: 'off', legends: true })
    startEvent(s, 'storm', null)
    pass(s, 60 * SIM_HZ)
    expect(s.nature!.events.map((e) => e.kind)).toEqual(['rainbow'])
    expect(begun).toBe(1)
    pass(s, 91 * SIM_HZ)
    expect(begun).toBe(1)
    expect(s.nature!.events).toEqual([])
  })

  it('cíl, který mezitím prohrál, událost nezastaví ani neshodí', () => {
    let ended = 0
    const hit = (s: GameState, ev: NatureEvent): void => {
      for (const e of [...s.entities]) if (ev.targets.includes(e.owner)) harm(s, ev, e, 1)
    }
    rules(['storm'], { ...HERE, begin: hit, tick: hit, end: () => void ended++ })
    const s = wake(freeGame(3), { nature: 'off', legends: true })
    for (let i = 0; i < 6; i++) spawn(s, 1, 'villager', 20 + i, 20)
    startEvent(s, 'storm', 1)
    run(s, 16)
    applyCommand(s, { type: 'resign', player: 1 })
    run(s, 45)
    expect(s.over).toBe(false)
    expect(s.players[1].out).toBe(true)
    expect(ended).toBe(1)
    expect(s.nature!.events).toEqual([])
  })
})

describe('výběr oběti', () => {
  it('je to ten s nejmíň zásahy a pak má 4 minuty klid, na Hodně 3', () => {
    rules(['pack'])
    for (const [nature, minutes] of [['medium', 4], ['high', 3]] as const) {
      const s = game({ nature }, 3)
      s.nature!.hits.forEach((h, i) => (h.count = [2, 0, 1][i]))
      expect(victim(s)).toBe(1)
      const ev = startEvent(s, 'pack')!
      expect(ev.targets).toEqual([1])
      expect(s.nature!.hits[1].count).toBe(1)
      s.nature!.hits[1].count = 0
      s.tick = ev.until + minutes * MINUTE - 1
      expect(victim(s)).toBe(2)
      s.tick++
      expect(victim(s)).toBe(1)
    }
  })

  it('při shodě rozhodne náhoda', () => {
    const s = game({}, 3)
    expect(new Set(Array.from({ length: 60 }, () => victim(s))).size).toBe(3)
  })

  it('kdo má 5 a méně vesničanů nebo už nehraje, vybraný není; schovaní se počítají', () => {
    const s = game()
    const hidden = s.entities.filter((e) => e.owner === 0)[0]
    s.nature!.hits[1].count = 5
    expect(victim(s)).toBe(0)
    s.entities = s.entities.filter((e) => e !== hidden)
    expect(victim(s)).toBe(1)
    spawn(s, 0, 'townCenter', 14, 14).garrison = [hidden]
    expect(victim(s)).toBe(0)
    s.players[0].out = true
    expect(victim(s)).toBe(1)
    s.players[1].out = true
    expect(victim(s)).toBeNull()
  })

  it('když vybrat nejde nikdo, cílená událost se nestane', () => {
    rules(['pack', 'raid', 'storm', 'tornado'])
    const s = game({ mood: 'harsh' })
    s.entities = []
    expect(draws(s, 10)).toEqual([])
  })

  it('když vybrat nejde nikdo, přijde místo cílených vždycky mlha', () => {
    rules(['pack', 'raid', 'storm', 'tornado', 'fog'])
    const s = game({ mood: 'harsh' })
    s.entities = []
    const events = draws(s, 40)
    expect(events).toHaveLength(40)
    expect(kindsOf(events)).toEqual(['fog'])
  })

  it('do střídání se počítá jen oběť, kterou vybrala příroda sama', () => {
    rules(['fire', 'pack', 'giant'])
    const s = game()
    const before = structuredClone(s.nature!.hits)
    for (const kind of ['fire', 'pack', 'giant'] as const) expect(startEvent(s, kind, 1)!.targets).toEqual([1])
    expect(s.nature!.hits).toEqual(before)
    const [who] = startEvent(s, 'pack')!.targets
    expect(s.nature!.hits[who].count).toBe(1)
  })

  it('klid se další událostí nikdy nezkrátí', () => {
    const s = game()
    const long = s.tick + 60 * MINUTE
    rules(['pack'], { place: (_, target) => ((s.nature!.hits[target!].calmUntil = long), { at: { x: 5, y: 5 }, radius: 3 }) })
    const [who] = startEvent(s, 'pack')!.targets
    expect(s.nature!.hits[who]).toEqual({ count: 1, calmUntil: long })
  })

  it('pro pět a víc hráčů míří škodlivá událost na dva', () => {
    rules(['pack', 'fog'])
    const strike = (players: number): NatureEvent[][] => {
      const s = game({ mood: 'harsh' }, players)
      return Array.from({ length: 20 }, () => draws(s, 1))
    }
    for (const events of strike(5)) {
      if (events[0].kind === 'fog') expect(events.map((e) => e.targets)).toEqual([[]])
      else {
        expect(events.map((e) => [e.kind, e.targets.length])).toEqual([['pack', 1], ['pack', 1]])
        expect(events[0].targets).not.toEqual(events[1].targets)
      }
    }
    expect(strike(4).every((events) => events.length === 1)).toBe(true)
  })

  it('v posledních dvou minutách odpočtu divu nic škodlivého nezačne', () => {
    const s = game()
    expect(mayHarm(s)).toBe(true)
    s.wonder = { id: 1, player: 0, until: s.tick + 2 * MINUTE }
    expect(mayHarm(s)).toBe(true)
    s.wonder.until--
    expect(mayHarm(s)).toBe(false)
    s.wonder = null
    s.tick = 5 * MINUTE - 1
    expect(mayHarm(s)).toBe(false)
  })
})

describe('zásahy', () => {
  function struck(kind: NatureKind = 'storm'): { s: GameState; ev: NatureEvent } {
    rules([kind])
    const s = wake(freeGame(2))
    return { s, ev: startEvent(s, kind, 1)! }
  }

  it('Town Center ani div neztratí nic, ani rozestavěné', () => {
    const { s, ev } = struck()
    const hall = s.entities.find((e) => e.kind === 'townCenter')!
    for (const e of [hall, spawn(s, 1, 'wonder', 20, 20), spawn(s, 1, 'townCenter', 28, 20, 60)]) {
      const { hp } = e
      harm(s, ev, e, 1e6)
      expect(e.hp).toBe(hp)
    }
  })

  it('čtvrtá jednotka a druhá budova téhož hráče zůstane na 1 HP', () => {
    const { s, ev } = struck()
    const men = Array.from({ length: 5 }, (_, i) => spawn(s, 1, 'villager', 10 + i, 20))
    const houses = [12, 16, 20].map((x) => spawn(s, 1, 'house', x, 25))
    const foreign = spawn(s, 0, 'villager', 10, 30)
    for (const e of [...men, ...houses, foreign]) harm(s, ev, e, 1e6)
    expect(men.map((e) => e.hp > 0)).toEqual([false, false, false, true, true])
    expect([men[3].hp, houses[1].hp, houses[2].hp]).toEqual([1, 1, 1])
    expect([houses[0].hp, foreign.hp].every((hp) => hp <= 0)).toBe(true)
    expect(ev.toll).toEqual({ 0: { units: 1, buildings: 0 }, 1: { units: 3, buildings: 1 } })
    harm(s, ev, men[0], 10)
    expect(ev.toll[1].units).toBe(3)
  })

  it('obr smí 8 jednotek a 2 budovy', () => {
    const { s, ev } = struck('giant')
    const men = Array.from({ length: 9 }, (_, i) => spawn(s, 1, 'villager', 10 + i, 20))
    const houses = [12, 16, 20].map((x) => spawn(s, 1, 'house', x, 25))
    for (const e of [...men, ...houses]) harm(s, ev, e, 1e6)
    expect([men, houses].map((list) => list.filter((e) => e.hp <= 0).length)).toEqual([8, 2])
  })

  it('zvířata se do stropu nepočítají, náklad potopené lodi ano', () => {
    const { s, ev } = struck()
    const sheep = Array.from({ length: 4 }, (_, i) => spawn(s, 1, 'sheep', 10 + i, 20))
    const ship = spawn(s, 1, 'transportShip', 20, 20)
    ship.garrison = Array.from({ length: 3 }, (_, i) => spawn(s, 1, 'villager', 10 + i, 22))
    for (const e of [...sheep, ship]) harm(s, ev, e, 1e6)
    expect(sheep.every((e) => e.hp <= 0)).toBe(true)
    expect(ship.hp).toBe(1)
    ship.garrison.pop()
    harm(s, ev, ship, 1e6)
    expect(ship.hp).toBeLessThanOrEqual(0)
    expect(ev.toll[1].units).toBe(3)
  })

  it('pod daný podíl zdraví neklesne a nikoho neuzdraví; jen na pohled nebere nic', () => {
    const { s, ev } = struck()
    const house = spawn(s, 1, 'house', 20, 25)
    harm(s, ev, house, house.maxHp * 0.5, 0.1)
    expect(house.hp).toBeCloseTo(house.maxHp * 0.5)
    harm(s, ev, house, 1e6, 0.1)
    expect(house.hp).toBeCloseTo(house.maxHp * 0.1)
    house.hp = 2
    harm(s, ev, house, 1e6, 0.1)
    expect(house.hp).toBe(2)
    harm(s, { ...ev, show: true }, house, 1e6)
    expect(house.hp).toBe(2)
  })

  it('co zničila příroda, nezmění skóre nikomu', () => {
    const { s, ev } = struck()
    const [man, house] = [spawn(s, 1, 'knight', 20, 20), spawn(s, 1, 'house', 20, 25)]
    s.tallies[1].builtValue = 500
    man.hurtBy = house.hurtBy = 0 // předtím je škrábl soupeř
    run(s, SIM_DT)
    const before = structuredClone(s.tallies)
    for (const e of [man, house]) harm(s, ev, e, 1e6)
    expect([man.hurtBy, house.hurtBy]).toEqual([BY_NATURE, BY_NATURE])
    run(s, SIM_DT)
    expect(entityById(s, man.id) ?? entityById(s, house.id)).toBeUndefined()
    for (const key of ['killValue', 'lostValue', 'kills', 'losses', 'razed', 'buildingsLost', 'builtValue'] as const) {
      expect(s.tallies.map((t) => t[key])).toEqual(before.map((t) => t[key]))
    }
  })

  it('kdo dorazí, co příroda jen poškodila, má body jako jindy', () => {
    const { s, ev } = struck()
    const man = spawn(s, 1, 'knight', 20, 20)
    harm(s, ev, man, man.hp - 1)
    Object.assign(man, { hp: 0, hurtBy: 0 })
    run(s, SIM_DT)
    expect(s.tallies[0].kills).toBe(1)
  })

  /** Vlci u Town Center, domu a divu. Dům spadne do dvou sekund, ostatní koušou dál. */
  function bitten(s: GameState) {
    const hall = s.entities.find((e) => e.owner === 0)!
    const [house, wonder] = [spawn(s, 0, 'house', 20, 20), spawn(s, 0, 'wonder', 28, 20)]
    s.tallies[0].builtValue = 500
    house.hp = 5
    const full = [hall.hp, wonder.hp]
    for (const b of [hall, house, wonder]) spawn(s, -1, 'wolf', b.x + b.radius + 1, b.y).target = b.id
    run(s, 1.5)
    const { hurtBy } = house
    run(s, 5)
    expect(entityById(s, house.id)).toBeUndefined()
    return { hurtBy, lost: [hall, wonder].map((e, i) => full[i] - e.hp), builtValue: s.tallies[0].builtValue }
  }

  it('s přírodou útočník bez majitele Town Center ani divu nic neubere, domu ano a skóre se nehne', () => {
    expect(bitten(wake(freeGame(2)))).toEqual({ hurtBy: BY_NATURE, lost: [0, 0], builtValue: 500 })
  })

  it('bez přírody zvířata škodí jako dřív', () => {
    const { hurtBy, lost, builtValue } = bitten(freeGame(2))
    expect(hurtBy).toBe(-1)
    expect(lost.every((hp) => hp > 0)).toBe(true)
    expect(builtValue).toBe(500 - Object.values(defOf('house').cost).reduce((a, b) => a + b, 0))
  })
})

describe('odhození', () => {
  it('odletí od středu a kdo někam šel, jde tam dál', () => {
    const s = game()
    const e = spawn(s, 0, 'soldier', 10, 10)
    applyCommand(s, { type: 'move', ids: [e.id], tx: 5, ty: 10 })
    toss(s, e, { x: 9, y: 10 }, 3)
    expect([e.x, e.y]).toEqual([13, 10])
    expect(e.path.at(-1)).toEqual({ x: 5, y: 10 })
    toss(s, e, { x: 13, y: 10 }, 1) // přímo ze středu padá náhodným směrem
    expect(Math.max(Math.abs(e.x - 13), Math.abs(e.y - 10))).toBe(1)
  })

  it('dopadne na dlaždici ze stejné oblasti, jinak zůstane', () => {
    const s = game()
    flood(s.map, 12, 0, 13, 19) // za vodou je jiný břeh
    const e = spawn(s, 0, 'soldier', 10, 10)
    toss(s, e, { x: 9, y: 10 }, 5)
    expect([e.x, e.y]).toEqual([11, 10])
    toss(s, e, { x: 10, y: 10 }, 5)
    expect([e.x, e.y]).toEqual([11, 10])
    const ship = spawn(s, 0, 'galley', 12, 5)
    toss(s, ship, { x: 12, y: 4 }, 4)
    expect([ship.x, ship.y]).toEqual([12, 9])
    toss(s, ship, { x: 14, y: 9 }, 4)
    expect([ship.x, ship.y]).toEqual([12, 9])
  })

  it('do stromu ani za okraj mapy nespadne, budova se nehne', () => {
    const s = game()
    const e = spawn(s, 0, 'soldier', 17, 10)
    toss(s, e, { x: 16, y: 10 }, 5)
    expect([e.x, e.y]).toEqual([19, 10])
    const f = spawn(s, 0, 'soldier', 5, 15)
    putResource(s.map, 8, 15, 'wood')
    toss(s, f, { x: 4, y: 15 }, 3)
    expect([f.x, f.y]).toEqual([7, 15])
    const house = spawn(s, 0, 'house', 10, 5)
    toss(s, house, { x: 9, y: 5 }, 3)
    expect([house.x, house.y]).toEqual([10, 5])
  })
})

describe('oblasti mapy', () => {
  it('v jednom kroku se počítají jednou a nová stavba je hned změní', () => {
    const s = game()
    const e = spawn(s, 0, 'soldier', 10, 10)
    const label = regionsFor(s, 0, false)
    toss(s, e, { x: 9, y: 10 }, 1)
    expect(regionsFor(s, 0, false)).toBe(label)
    s.players[0].wood = 1000
    applyCommand(s, { type: 'buildLine', player: 0, ids: [], kind: 'palisadeWall', gx: 13, gy: 0, tx: 13, ty: 19 })
    expect(regionsFor(s, 0, false)).not.toBe(label)
    toss(s, e, { x: 10, y: 10 }, 5)
    expect([e.x, e.y]).toEqual([12, 10])
  })

  it('strom, který v kroku teprve zmizel, neotevře cestu do zavřených dlaždic', () => {
    const s = game()
    for (const x of [10, 11, 13]) putResource(s.map, x, 10, 'wood')
    const e = spawn(s, 0, 'soldier', 10, 10)
    regionsFor(s, 0, false)
    Object.assign(s.map.tiles[10 * s.map.size + 10], { resource: null, amount: 0, blocked: false }) // právě shořel
    toss(s, e, { x: 9, y: 10 }, 3)
    expect(s.map.tiles[e.y * s.map.size + e.x].blocked).toBe(false)
  })
})

describe('náhoda a místa', () => {
  it('místo se hledá omezeně krát a jen tam, kde sedí', () => {
    const s = game()
    expect(findSpot(s, (at) => at.x > 10)!.x).toBeGreaterThan(10)
    let tries = 0
    expect(findSpot(s, () => (tries++, false))).toBeNull()
    expect(tries).toBeLessThanOrEqual(1000)
  })

  it('tajné číslo se ke klientovi nedostane', () => {
    const secret = 1987654321
    const settings = defaultSettings({ nature: 'high', legends: true })
    const match = new Match(settings, secret)
    match.tick()
    const sent = JSON.stringify([match.init(0), new SnapshotEncoder(0).encode(match.state)])
    for (const hidden of [String(secret), String(match.state.nature!.luck.rng), 'nextAt', 'luck', 'secret']) expect(sent).not.toContain(hidden)
    expect(match.settings).toEqual(defaultSettings({ nature: 'high', legends: true }))
    expect(match.state.nature!.nextAt).not.toBe(new Match(settings).state.nature!.nextAt)
  })

  it('místnost dá každému zápasu jiné', () => {
    const lucks = [1, 2].map(() => {
      const room = new Room('ABCDE', 1)
      const ws = { send: () => {}, close: () => {}, bufferedAmount: 0, readyState: 1 }
      room.join(ws, { name: 'Eva' })
      room.act(ws, { t: 'slot', index: 1, type: 'bot' })
      room.act(ws, { t: 'map', nature: 'high' })
      room.start(ws)
      return (room as unknown as { match: Match }).match.state.nature!.luck.rng
    })
    expect(lucks[0]).not.toBe(lucks[1])
  })

  it('hra proti počítači má pokaždé jiné a rozhraní ho nezná', () => {
    const settings = defaultSettings({ nature: 'high' })
    const [a, b] = [new LocalDriver(settings), new LocalDriver(settings)]
    expect(chance(a.world)).not.toBe(chance(b.world))
    expect(a.state.nature).toBeNull()
  })
})
