import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { GIANT, NATURE } from '@shared/data/nature'
import { UNITS } from '@shared/data/units'
import { MatchSettings, defaultSettings } from '@shared/match'
import { placeLair } from '@shared/sim/legends/lair'
import { Site, sitesFor } from '@shared/sim/legends/sites'
import { NatureEvent, eventsFor, startEvent, startNature } from '@shared/sim/nature'
import { payShares } from '@shared/sim/nature/giant'
import { BY_NATURE, toss } from '@shared/sim/nature/harm'
import { summarize } from '@shared/sim/score'
import { startFog } from '@shared/sim/sight'
import { Entity, EntityKind, GameState, entityById, footprintDist, spawn } from '@shared/sim/state'
import { applyCommand, siteFree } from '@shared/sim/step'
import { befriend, flood, freeGame, putResource, run } from './helpers'

const MINUTE = 60 * SIM_HZ
const WARN = NATURE.giant.warn

/** Obětiště na mapě a každý hráč s devíti vesničany u Town Center. Ostatní příroda spí. */
function game(over: Partial<MatchSettings> = {}, { players = 2, size = 80 } = {}): GameState {
  const s = freeGame(players, size)
  const [player] = defaultSettings().players
  startNature(s, defaultSettings({ legends: true, nature: 'off', players: Array(players).fill(player), ...over }), 1)
  s.nature!.sites = [{ id: s.nextId++, kind: 'altar', x: size / 2, y: size / 2, radius: 1, readyAt: 0, tries: {} } as Site]
  Object.assign(s.nature!, { nextAt: Infinity })
  for (const hall of s.entities.filter((e) => e.kind === 'townCenter')) for (let i = 0; i < 9; i++) spawn(s, hall.owner, 'villager', hall.x - 1 + (i % 3), hall.y + (hall.y < size / 2 ? 2 : -2))
  return s
}
const coming = (s: GameState): NatureEvent | undefined => s.nature!.events.find((e) => e.kind === 'giant')
const giantOf = (s: GameState): Entity | undefined => s.entities.find((e) => e.kind === 'giant')
const hall = (s: GameState, owner: number): Entity => s.entities.find((e) => e.owner === owner && e.kind === 'townCenter')!
const anger = (s: GameState, player: number): void => void (s.nature!.wrath = { player, at: Math.max(s.tick, 8 * MINUTE) })
const tough = (e: Entity): Entity => Object.assign(e, { hp: 1e5, maxHp: 1e5 })
/** Obr jde na hráče `of` a už je na mapě. */
function loose(s: GameState, of = 0): { giant: Entity; ev: NatureEvent } {
  if (s.tick < 10 * MINUTE) s.tick = 10 * MINUTE
  const ev = startEvent(s, 'giant', of)!
  run(s, WARN + 0.05)
  return { giant: giantOf(s)!, ev }
}
/** Postaví obra rovnou k někomu a nechá ho bušit. */
const put = (e: Entity, x: number, y: number): void => void Object.assign(e, { x, y, path: [], target: null })

describe('kdy přijde', () => {
  it('nejvýš jednou za zápas, nikdy před 8:00, uražený bůh do té doby počká', () => {
    const s = game()
    s.tick = 6 * MINUTE
    anger(s, 1)
    run(s, 119)
    expect(coming(s)).toBeUndefined()
    run(s, 2)
    expect(coming(s)).toMatchObject({ targets: [1] })
    run(s, WARN + 1)
    const giant = giantOf(s)!
    giant.hp = 0
    run(s, 1)
    expect([coming(s), giantOf(s)]).toEqual([undefined, undefined])
    s.tick = 20 * MINUTE
    run(s, 60)
    expect(coming(s)).toBeUndefined()
  })

  it('bez oběti ve 14:00 přijde sám podle střídání, bez obětiště vůbec, v harsh vždy, v good a show nikdy', () => {
    const arrives = (over: Partial<MatchSettings>, change: (s: GameState) => void = () => {}): readonly number[] | null => {
      const s = game(over)
      s.tick = 14 * MINUTE - SIM_HZ * 2
      change(s)
      run(s, 1)
      expect(coming(s)).toBeUndefined()
      run(s, 3)
      return coming(s)?.targets ?? null
    }
    expect(arrives({}, (s) => (s.nature!.hits[0].count = 1))).toEqual([1])
    expect(arrives({}, (s) => (s.nature!.hits[1].count = 1))).toEqual([0])
    expect(arrives({ mood: 'harsh' }, (s) => (s.nature!.hits[0].count = 1))).toEqual([1])
    expect(arrives({}, (s) => (s.nature!.sites = []))).toBeNull()
    expect(arrives({}, (s) => (s.nature!.sites[0].tries = { 0: 1 }))).toBeNull()
    expect(arrives({ mood: 'good' })).toBeNull()
    expect(arrives({ mood: 'show' })).toBeNull()
  })

  it('kdo přišel sám, bere obětišti hněv a počítá se do střídání i klidu', () => {
    const s = game()
    s.tick = 14 * MINUTE
    run(s, 1)
    const [of] = coming(s)!.targets
    expect(s.nature!.wrath).toMatchObject({ player: null })
    expect(s.nature!.hits[of]).toEqual({ count: 1, calmUntil: coming(s)!.until + 4 * MINUTE })
  })

  it('30 s varování', () => {
    const s = game()
    s.tick = 9 * MINUTE
    anger(s, 0)
    run(s, 1)
    const ev = coming(s)!
    expect(ev.on - ev.start).toBe(30 * SIM_HZ)
    expect(s.news.filter((n) => n.nature === 'giant')).toMatchObject([{ kind: 'omen', player: -1, to: [1] }, { kind: 'omen', player: 0, to: [0] }])
    s.tick = ev.on - 2
    run(s, 0.05)
    expect(giantOf(s)).toBeUndefined()
    run(s, 0.1)
    expect(giantOf(s)).toBeDefined()
  })

  it('nenarazí na vzbuzenou saň, počká', () => {
    const s = game()
    const san = Object.assign(spawn(s, -1, 'san', 60, 20), { neutral: true })
    s.nature!.sites.push({ id: s.nextId++, kind: 'lair', x: 60, y: 20, radius: 2, unit: san.id } as Site)
    s.tick = 9 * MINUTE
    anger(s, 0)
    san.neutral = false
    run(s, 5)
    expect(coming(s)).toBeUndefined()
    san.neutral = true
    run(s, 2)
    expect(coming(s)).toBeDefined()
  })

  it('v posledních dvou minutách odpočtu divu nepřijde', () => {
    const s = game()
    s.tick = 9 * MINUTE
    s.wonder = { id: spawn(s, 1, 'wonder', 40, 60).id, player: 1, until: s.tick + MINUTE }
    anger(s, 0)
    run(s, 5)
    expect(coming(s)).toBeUndefined()
    s.wonder = null
    s.entities = s.entities.filter((e) => e.kind !== 'wonder')
    run(s, 2)
    expect(coming(s)).toBeDefined()
  })

  it('na toho, kdo boha urazil, jde i v klidu, s pěti vesničany počká tři minuty a jde na jiného', () => {
    const s = game()
    s.nature!.hits[0].calmUntil = Infinity
    s.tick = 9 * MINUTE
    anger(s, 0)
    run(s, 1)
    expect(coming(s)!.targets).toEqual([0])

    const few = game()
    few.tick = 9 * MINUTE
    anger(few, 0)
    few.entities.filter((e) => e.owner === 0 && e.kind === 'villager').slice(5).forEach((e) => (e.hp = 0))
    run(few, 3 * 60 - 1)
    expect(coming(few)).toBeUndefined()
    run(few, 2)
    expect(coming(few)!.targets).toEqual([1])
  })

  it('kdo mezitím vypadl, na toho nejde, jde rovnou na jiného', () => {
    const s = game({}, { players: 3 })
    s.tick = 9 * MINUTE
    anger(s, 0)
    s.players[0].out = true
    run(s, 1)
    expect([1, 2]).toContain(coming(s)!.targets[0])
  })
})

describe('jak jde', () => {
  it('přijde od nejbližšího kraje, aspoň 20 dlaždic od každého Town Center, na malé mapě co nejdál', () => {
    const s = game({}, { players: 4 })
    const { x, y } = startEvent(s, 'giant', 0)!.at
    expect(Math.min(x, y, 79 - x, 79 - y)).toBe(0)
    for (let p = 0; p < 4; p++) expect(Math.hypot(hall(s, p).x - x, hall(s, p).y - y)).toBeGreaterThanOrEqual(GIANT.edge)
    expect(Math.hypot(hall(s, 0).x - x, hall(s, 0).y - y)).toBeLessThan(GIANT.edge + 2)
    const tiny = game({}, { size: 24 })
    const at = startEvent(tiny, 'giant', 0)!.at
    expect(Math.min(at.x, at.y, 23 - at.x, 23 - at.y)).toBe(0)
    expect(at.y).toBe(23)
  })

  it('jde rovně přes zdi, les i moře a od Town Center drží 5 dlaždic', () => {
    const s = game()
    const lone = tough(spawn(s, 0, 'house', 60, 40))
    const { giant } = loose(s)
    put(giant, 5, 40)
    flood(s.map, 10, 30, 18, 50)
    for (let y = 30; y <= 50; y++) putResource(s.map, 22, y, 'wood')
    const walls = Array.from({ length: 21 }, (_, i) => spawn(s, 1, 'stoneWall', 30, 30 + i))
    const men = [spawn(s, 1, 'soldier', 40, 40), spawn(s, 1, 'soldier', 40, 40.3)].map((e) => Object.assign(e, { stance: 'passive' as const }))
    s.entities = s.entities.filter((e) => e.kind !== 'villager' || e.owner !== 0)
    const from = s.tick
    while (giant.x < 57 && s.tick - from < 40 * SIM_HZ) {
      run(s, 0.05)
      expect(giant.y).toBeCloseTo(40)
    }
    expect((s.tick - from) / SIM_HZ).toBeLessThan(52 / UNITS.giant.speed + 1.5)
    expect(walls.every((w) => w.hp === w.maxHp) && s.map.tiles[40 * 80 + 22].amount === 100).toBe(true)
    expect(men.map((e) => e.hp)).toEqual(men.map((e) => e.maxHp))
    run(s, 3)
    expect(lone.hp).toBeLessThan(1e5)
  })

  it('Town Center v cestě obejde z té strany, kde se vejde', () => {
    const s = game({}, { players: 4 })
    const center = tough(spawn(s, 1, 'townCenter', 40, 74)) // k dolnímu kraji se vedle něj nevejde
    const goal = tough(spawn(s, 0, 'house', 58, 72))
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const { giant } = loose(s)
    put(giant, 22, 74)
    let near = Infinity
    for (let i = 0; i < 30 * SIM_HZ; i++) {
      run(s, 0.05)
      near = Math.min(near, footprintDist(center, giant.x, giant.y))
    }
    expect(near).toBeGreaterThanOrEqual(GIANT.hall)
    expect(goal.hp).toBeLessThan(1e5)
  })

  it('jednotky ho neodstrčí a on je taky ne', () => {
    const s = game()
    const { giant } = loose(s)
    put(giant, 40, 20)
    Object.assign(s.nature!.giant!, { leaves: true })
    const man = Object.assign(spawn(s, 0, 'villager', 40, 20), { stance: 'passive' as const })
    giant.path = [{ x: 40, y: 20 }]
    run(s, 0.05)
    expect([man.x, man.y]).toEqual([40, 20])
  })

  it('nová stavba v cestě ho nezastaví', () => {
    const s = game()
    tough(spawn(s, 0, 'house', 60, 40))
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const { giant } = loose(s)
    put(giant, 30, 40)
    run(s, 1.1)
    const { path } = giant
    s.players[1].wood = 1000
    const man = spawn(s, 1, 'villager', 36, 45)
    applyCommand(s, { type: 'build', player: 1, ids: [man.id], kind: 'house', gx: 36, gy: 40 })
    expect(s.entities.some((e) => e.x === 36 && e.kind === 'house')).toBe(true)
    expect(giant.path).toEqual(path)
  })
})

describe('rány', () => {
  it('900 HP, 25 na okruh 1', () => {
    const s = game()
    const { giant } = loose(s)
    expect(giant.hp).toBe(900)
    put(giant, 38.8, 40)
    const at = (owner: number, kind: EntityKind, x: number, y: number): Entity => Object.assign(tough(spawn(s, owner, kind, x, y)), { stance: 'passive' })
    const [prey, near, foreign, far] = [at(0, 'knight', 40, 40), at(0, 'house', 41, 40), at(1, 'villager', 40, 39.1), at(1, 'villager', 40, 41.6)]
    giant.atkCd = 0
    run(s, 1) // rozhlédne se a udeří
    expect([prey, near, foreign, far].map((e) => 1e5 - e.hp)).toEqual([25, 25, 25, 0]) // brnění nepomůže
    expect(prey.hurtBy).toBe(BY_NATURE)
    run(s, 2)
    expect(1e5 - prey.hp).toBe(50)
  })

  it('když někam dojde, nejdřív se vteřinu rozmachuje, ať je rána vidět a jde před ní uhnout', () => {
    const s = game()
    const { giant } = loose(s)
    put(giant, 40, 40)
    const house = spawn(s, 0, 'house', 44, 40)
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const until = (done: () => boolean): number => {
      const from = s.tick
      while (!done() && s.tick - from < 20 * SIM_HZ) run(s, 1 / SIM_HZ)
      return (s.tick - from) / SIM_HZ
    }
    until(() => giant.act === 'fight')
    const full = house.hp
    expect(until(() => house.hp < full)).toBeCloseTo(1, 0)
    const once = house.hp
    expect(until(() => house.hp < once)).toBeCloseTo(2, 0)
  })

  it('jde po lidech oběti a po tom, kdo na něj útočí, cizích si nevšímá', () => {
    const s = game()
    const { giant } = loose(s)
    put(giant, 40, 40)
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const bystander = Object.assign(tough(spawn(s, 1, 'knight', 42, 40)), { stance: 'passive' as const })
    const mine = tough(spawn(s, 0, 'house', 30, 40))
    run(s, 7)
    expect([bystander.hp, mine.hp < 1e5]).toEqual([1e5, true])
    applyCommand(s, { type: 'attack', ids: [bystander.id], targetId: giant.id })
    run(s, 10)
    expect(bystander.hp).toBeLessThan(1e5)
  })

  it('Town Center ani div nezraní', () => {
    const s = game()
    const { giant } = loose(s)
    const wonder = spawn(s, 0, 'wonder', 40, 40)
    const guard = Object.assign(tough(spawn(s, 0, 'knight', 42.5, 40)), { stance: 'passive' as const })
    put(giant, 44, 40)
    run(s, 5)
    expect(guard.hp).toBeLessThan(1e5)
    expect(wonder.hp).toBe(wonder.maxHp)
    expect(hall(s, 0).hp).toBe(hall(s, 0).maxHp)
  })

  it('po 8 jednotkách, 2 budovách nebo 90 s odejde', () => {
    const busy = (fill: (s: GameState) => void): { s: GameState; giant: Entity; since: number } => {
      const s = game()
      const { giant } = loose(s)
      s.entities = s.entities.filter((e) => e.kind !== 'villager')
      put(giant, 38.8, 40)
      fill(s)
      const since = s.tick
      while (coming(s) && s.tick - since < 95 * SIM_HZ) run(s, 0.05)
      return { s, giant, since }
    }
    const count = (s: GameState, kind: EntityKind): number => s.entities.filter((e) => e.kind === kind).length
    // strop platí pro všechny hráče dohromady
    const crowd = busy((s) => { for (let i = 0; i < 10; i++) Object.assign(spawn(s, i % 2, 'villager', 40, 40), { hp: 20, stance: 'passive' }) })
    expect(count(crowd.s, 'villager')).toBe(2)
    expect(crowd.s.entities.filter((e) => e.kind === 'villager').map((e) => e.hp)).toEqual([1, 1])
    const town = busy((s) => { for (const y of [40, 42, 44]) Object.assign(spawn(s, 0, 'house', 40, y), { hp: 30 }) })
    expect(count(town.s, 'house')).toBe(1)
    const calm = busy((s) => tough(spawn(s, 0, 'house', 40, 40)))
    expect((calm.s.tick - calm.since) / SIM_HZ).toBeCloseTo(90, 0)

    // odchází nejkratší cestou ke kraji, nikomu už neublíží, ale jde skolit
    const { s, giant } = calm
    const men = [0, 1].map((i) => tough(spawn(s, 1, 'knight', 38, 38 + i)))
    run(s, 10)
    expect(men.map((e) => e.hp)).toEqual([1e5, 1e5])
    expect(giant.hp).toBeLessThan(900)
    const { x } = giant
    expect(x).toBeLessThan(38)
    giant.hp = giant.maxHp = 1e6
    run(s, x / UNITS.giant.speed + 2)
    expect(giantOf(s)).toBeUndefined()
    expect(s.players.map((p) => p.gold)).toEqual(game().players.map((p) => p.gold))
  })

  it('napadení se brání a vojáci poblíž pomůžou', () => {
    const s = game()
    const { giant } = loose(s)
    put(giant, 38.8, 40)
    const victim = tough(spawn(s, 0, 'villager', 40, 40))
    const guard = spawn(s, 0, 'knight', 40, 48) // dál, než sám dohlédne
    run(s, 2)
    expect([victim.target, guard.target]).toEqual([giant.id, giant.id])
  })
})

describe('co na něj neplatí', () => {
  it('nejde odhodit, zapálit bleskem ani přemluvit', () => {
    const s = game({ nature: 'high' })
    const { giant } = loose(s)
    const { x, y } = giant
    toss(s, giant, { x: x + 1, y }, 3)
    expect([giant.x, giant.y]).toEqual([x, y])
    const monk = spawn(s, 0, 'monk', x + 2, y + 2)
    applyCommand(s, { type: 'attack', ids: [monk.id], targetId: giant.id })
    expect(monk.target).toBeNull()
  })

  it('věž na něj střílí sama', () => {
    const s = game()
    const { giant } = loose(s)
    put(giant, 40, 40)
    spawn(s, 1, 'watchTower', 43, 40)
    run(s, 4)
    expect(giant.hp).toBeLessThan(900)
    expect(s.nature!.damage[giant.id][1]).toBeCloseTo(900 - giant.hp)
  })
})

describe('obr a saň', () => {
  /** Saň spí daleko od základen. */
  const withSan = (s: GameState): Entity => {
    const site = { id: s.nextId++, kind: 'lair', x: 60, y: 30, radius: 2, readyAt: 0, tries: {} } as Site
    s.nature!.sites.push(site)
    placeLair(s)
    return entityById(s, site.unit!)!
  }
  const lair = (s: GameState, me = 1) => sitesFor(s, me).find((x) => x.kind === 'lair')

  it('od varování, dokud neodejde, ji nic nevzbudí ani nezraní, potom zase ano', () => {
    const s = game()
    const san = withSan(s)
    s.tick = 10 * MINUTE
    startEvent(s, 'giant', 0)
    const near = tough(spawn(s, 1, 'villager', 60, 32))
    const archer = tough(spawn(s, 1, 'archer', 60, 35))
    const shoot = (): void => applyCommand(s, { type: 'attack', ids: [archer.id], targetId: san.id })
    shoot()
    run(s, 10)
    expect(archer.target).toBeNull()
    expect(san).toMatchObject({ neutral: true, hp: 1200 })
    run(s, 25)
    const giant = giantOf(s)!
    expect(lair(s)).toMatchObject({ numb: true })
    put(giant, 40, 40)
    coming(s)!.until = s.tick
    run(s, 1)
    expect(s.nature!.giant!.leaves).toBe(true)
    shoot()
    run(s, 5)
    expect(san).toMatchObject({ neutral: true, hp: 1200 })
    giant.hp = 0
    run(s, 1)
    expect(san.neutral).toBe(true) // čeká se od začátku
    expect(lair(s)).not.toHaveProperty('numb')
    run(s, 3)
    expect(san.neutral).toBe(false)
    expect(near.hp).toBeGreaterThan(0)
  })

  it('střela ani rozkaz z doby před varováním jí neublíží', () => {
    const s = game()
    const san = withSan(s)
    s.tick = 10 * MINUTE
    const archer = spawn(s, 1, 'archer', 60, 34)
    applyCommand(s, { type: 'attack', ids: [archer.id], targetId: san.id })
    while (!s.shots.length) run(s, 0.05)
    expect(san.neutral).toBe(true)
    startEvent(s, 'giant', 0)
    run(s, 5)
    expect(san).toMatchObject({ neutral: true, hp: 1200 })
    expect(archer.target).toBeNull()
  })

  it('kdo se na jeskyni nedívá, nic si o obrovi z paměti nevyvodí', () => {
    const s = game()
    withSan(s)
    startFog(s, 'hidden')
    const scout = spawn(s, 1, 'villager', 60, 33)
    s.tick = 10 * MINUTE
    startEvent(s, 'giant', 0)
    run(s, 1)
    expect(lair(s)).toMatchObject({ numb: true })
    scout.x = 40
    run(s, 1)
    expect(lair(s)).toBeDefined()
    expect(lair(s)).not.toHaveProperty('numb')
  })

  it('kdyby byla přece jen vzhůru, obr počká, až usne', () => {
    const s = game()
    const san = withSan(s)
    s.tick = 10 * MINUTE
    san.neutral = false
    const ev = startEvent(s, 'giant', 0)!
    run(s, WARN + 5)
    expect(giantOf(s)).toBeUndefined()
    expect(coming(s)).toBe(ev)
    for (let i = 0; i < 120 && !san.neutral; i++) run(s, 1)
    expect(san.neutral).toBe(true)
    run(s, 1)
    expect(giantOf(s)).toBeDefined()
    expect(ev.until - ev.on).toBe(NATURE.giant.lasts * SIM_HZ)
  })
})

describe('stavby kolem něj', () => {
  it('z kruhu nového Town Center napřed odejde a do té doby nikoho nezraní', () => {
    const s = game()
    const { giant } = loose(s)
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const house = tough(spawn(s, 0, 'house', 40, 40))
    put(giant, 38, 40)
    run(s, 4)
    expect(house.hp).toBeLessThan(1e5)
    const center = spawn(s, 1, 'townCenter', 36, 43)
    const { hp } = house
    const gap = (): number => footprintDist(center, giant.x, giant.y)
    while (gap() < GIANT.hall) {
      run(s, 0.05)
      if (gap() < GIANT.hall) expect(house.hp).toBe(hp)
      expect(s.tick).toBeLessThan(20 * MINUTE)
    }
    run(s, 10)
    expect(gap()).toBeGreaterThanOrEqual(GIANT.hall - 0.01)
  })

  it('zdí, bran a stavenišť si nevšímá a do dvou budov se nepočítají', () => {
    const s = game()
    const { giant, ev } = loose(s)
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const wall = spawn(s, 0, 'palisadeWall', 41, 39)
    const gate = spawn(s, 0, 'palisadeGate', 41, 41)
    const site = spawn(s, 0, 'house', 42, 42, 20)
    const all = [wall, gate, site]
    const before = all.map((e) => e.hp)
    const man = tough(Object.assign(spawn(s, 0, 'villager', 41, 40), { stance: 'passive' as const, stun: 1e6 }))
    put(giant, 39.8, 40)
    run(s, 8)
    expect(man.hp).toBeLessThan(1e5)
    expect(all.map((e) => e.hp)).toEqual(before)
    expect(ev.toll).toEqual({})
    man.hp = 0
    run(s, 2)
    expect(all.map((e) => e.id)).not.toContain(giant.target)
  })

  it('stavbě nepřekáží, ať ho hráč vidí, nebo ne, a jde dál', () => {
    for (const fog of [false, true]) {
      const s = game()
      if (fog) startFog(s, 'explored')
      s.players[1].wood = 1000
      const { giant } = loose(s)
      put(giant, 30, 40)
      const man = spawn(s, 1, 'villager', 30, 60)
      expect(siteFree(s, 1, 'house', 30, 40)).toBe(true)
      applyCommand(s, { type: 'build', player: 1, ids: [man.id], kind: 'house', gx: 30, gy: 40 })
      const site = s.entities.find((e) => e.owner === 1 && e.kind === 'house')!
      expect(site).toMatchObject({ x: 30, y: 40 })
      run(s, 5)
      expect(Math.hypot(giant.x - 30, giant.y - 40)).toBeGreaterThan(8)
      run(s, 60)
      expect(site.buildLeft).toBe(0)
    }
  })
})

describe('odměna', () => {
  const rich = (s: GameState, damage: Record<number, number>, gold = 500): number[] => {
    const before = s.players.map((p) => p.gold)
    s.nature!.damage[77] = damage
    payShares(s, 77, gold)
    return s.players.map((p, i) => p.gold - before[i])
  }

  it('500 zlata podle podílu na zranění, zaokrouhlené dohromady přesně 500', () => {
    const s = game({}, { players: 3 })
    expect(rich(s, { 0: 450, 1: 450 })).toEqual([250, 250, 0])
    expect(rich(s, { 0: 300, 1: 300, 2: 300 })).toEqual([167, 167, 166])
    expect(rich(s, { 0: 1, 1: 1, 2: 898 })).toEqual([1, 0, 499])
    expect(s.news.filter((n) => n.kind === 'prize').slice(-2)).toMatchObject([{ nature: 'giant', player: 0, amount: 1, to: [0] }, { nature: 'giant', player: 2, amount: 499, to: [2] }])
    s.players[2].out = true
    expect(rich(s, { 0: 100, 2: 800 })).toEqual([500, 0, 0])
    expect(rich(s, { 2: 900 })).toEqual([0, 0, 0])
    expect(rich(s, {})).toEqual([0, 0, 0])
  })

  it('skolený zaplatí jen za to, co mu kdo opravdu ubral, a skóre se nezmění', () => {
    const s = game()
    const { giant } = loose(s)
    put(giant, 40, 40)
    s.entities = s.entities.filter((e) => e.kind !== 'villager')
    const gold = s.players.map((p) => p.gold)
    giant.hp = 100
    for (const [o, x] of [[0, 39], [1, 41]] as const) for (let i = 0; i < 4; i++) tough(spawn(s, o, 'champion', x, 39 + i * 0.6))
    const before = summarize(s).players.map((p) => p.score.combat)
    run(s, 15)
    expect(giantOf(s)).toBeUndefined()
    const got = s.players.map((p, i) => p.gold - gold[i])
    expect(got[0] + got[1]).toBe(500)
    expect(Math.min(...got)).toBeGreaterThan(0)
    expect(summarize(s).players.map((p) => p.score.combat)).toEqual(before)
    expect(coming(s)).toBeUndefined()
  })
})

describe('kdo co ví', () => {
  it('místo zná oběť a její spojenci, a kdo ho vidí. Kam jde, z něj cizí nevyčte', () => {
    const s = game({}, { players: 4 })
    befriend(s, 0, 2)
    startFog(s, 'hidden')
    const { giant, ev } = loose(s)
    const at = (me: number) => eventsFor(s, me).find((e) => e.kind === 'giant')
    run(s, 3)
    for (const me of [0, 2]) expect(at(me)!.at).toEqual({ x: giant.x, y: giant.y })
    for (const me of [1, 3]) expect(at(me)).not.toHaveProperty('at')
    spawn(s, 1, 'scoutCavalry', giant.x + 2, giant.y)
    run(s, 0.5)
    expect(at(1)!.at).toEqual({ x: giant.x, y: giant.y })
    expect(at(1)).not.toHaveProperty('path')
    expect(ev).not.toHaveProperty('path')
    expect(entityById(s, giant.id)).toBe(giant)
  })
})
