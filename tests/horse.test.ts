import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { AGES } from '@shared/data/ages'
import { defaultSettings, MatchSettings, Mood } from '@shared/match'
import { Site } from '@shared/sim/legends/sites'
import { placeHorse } from '@shared/sim/legends/horse'
import { startNature } from '@shared/sim/nature'
import { dropGold } from '@shared/sim/nature/places'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState, News, entityById, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { SnapshotEncoder } from '@shared/snapshot'
import { KIND_TEXT } from '../client/src/ui/names'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { befriend, emptyGame, freeGame, run } from './helpers'

const settings = (over: Partial<MatchSettings> = {}): MatchSettings => defaultSettings({ legends: true, ...over })

/** Zapne legendy a uprostřed mapy postaví koně. */
function withHorse(s: GameState, over: Partial<MatchSettings> = {}, at = 20): { site: Site; horse: Entity } {
  startNature(s, settings(over), 1)
  const site: Site = { id: s.nextId++, kind: 'horse', x: at, y: at, radius: 1, readyAt: 0, tries: {} }
  s.nature!.sites = [site]
  placeHorse(s)
  return { site, horse: entityById(s, site.unit!)! }
}

describe('stojí opuštěný', () => {
  it('sám nic nedělá a nikdo do něj sám neútočí', () => {
    const s = emptyGame(40)
    const { horse } = withHorse(s)
    const men = [spawn(s, 0, 'soldier', 22, 20), spawn(s, 0, 'archer', 20, 24), spawn(s, 1, 'batteringRam', 17, 17), spawn(s, 0, 'watchTower', 25, 25)]
    applyCommand(s, { type: 'attackMove', ids: [men[0].id], tx: 17, ty: 20 })
    men[2].owner = 0 // ať se nebijí mezi sebou
    run(s, 20)
    expect(horse).toMatchObject({ kind: 'trojanHorse', neutral: true, owner: -1, hp: 300, x: 20, y: 20 })
    expect(men.every((e) => e.hp === e.maxHp && e.target === null)).toBe(true)
  })

  it('v zápase stojí na svém místě, bez legend nikde', () => {
    const horses = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'trojanHorse')
    let seen = 0
    for (let secret = 0; secret < 12; secret++) {
      const s = createMatch(settings({ size: 96 }), secret)
      const sites = s.nature!.sites.filter((o) => o.kind === 'horse')
      expect(horses(s).map(({ id, x, y }) => ({ id, x, y }))).toEqual(sites.map(({ unit, x, y }) => ({ id: unit, x, y })))
      seen += sites.length
    }
    expect(seen).toBeGreaterThan(0)
    expect(horses(createMatch(settings({ legends: false })))).toEqual([])
  })
})

/** Hráč koně rozbije, poslední rána je jeho vojáka. */
function smash(s: GameState, horse: Entity): Entity {
  const man = spawn(s, 0, 'soldier', horse.x + 1, horse.y)
  Object.assign(man, { hp: 5000, maxHp: 5000 })
  horse.hp = 3
  applyCommand(s, { type: 'attack', ids: [man.id], targetId: horse.id })
  for (let i = 0; i < 100 && entityById(s, horse.id); i++) run(s, 0.05)
  expect(entityById(s, horse.id)).toBeUndefined()
  return man
}
const gang = (s: GameState): Entity[] => s.entities.filter((e) => e.owner === -1)

describe('co je uvnitř', () => {
  it('300 HP, pak 250 zlata na zemi, leží, dokud ho někdo nesebere', () => {
    const s = emptyGame(40)
    const { horse } = withHorse(s, { mood: 'good' })
    expect(horse.hp).toBe(300)
    smash(s, horse)
    expect(gang(s)).toEqual([])
    expect(s.items).toMatchObject([{ kind: 'gold', x: 20, y: 20, gold: 250 }])
    run(s, 300)
    expect(s.items).toHaveLength(1)
    const before = s.players[1].gold
    spawn(s, 1, 'villager', 20, 20)
    run(s, 0.1)
    expect(s.items).toEqual([])
    expect(s.players[1].gold).toBe(before + 250)
    expect(s.news.some((n) => n.kind === 'marbleTaken')).toBe(false)
  })
  it('nebo 5 vojáků podle věku toho, kdo koně rozbil, a 100 zlata', () => {
    const TROOP = { dark: 'soldier', feudal: 'manAtArms', castle: 'longSwordsman', imperial: 'twoHandedSwordsman' } as const
    for (const age of AGES) {
      const s = emptyGame(40)
      s.players[1].age = 'imperial'
      s.players[0].age = age
      const { horse } = withHorse(s, { mood: 'harsh' })
      smash(s, horse)
      expect(gang(s).map((e) => e.kind)).toEqual(Array(5).fill(TROOP[age]))
      expect(gang(s).every((e) => !e.neutral)).toBe(true)
      expect(s.items).toMatchObject([{ kind: 'gold', x: 20, y: 20, gold: 100 }])
    }
  })

  it('vojáci se pustí do nejbližších lidí, ale mapu neprochodí', () => {
    const s = emptyGame(60)
    const { horse } = withHorse(s, { mood: 'harsh' })
    const far = spawn(s, 1, 'villager', 34, 20)
    const man = smash(s, horse)
    run(s, 4)
    expect(man.hp).toBeLessThan(5000)
    applyCommand(s, { type: 'move', ids: [man.id], tx: 55, ty: 55 })
    run(s, 40)
    expect(gang(s)).toHaveLength(5)
    for (const e of gang(s)) expect(Math.hypot(e.x - 20, e.y - 20)).toBeLessThan(5)
    expect(far.hp).toBe(far.maxHp)
  })
  it('půl na půl (45–55 % z 1000), good vždy zlato, harsh vždy vojáci', () => {
    const share = (mood: Mood): number => {
      const s = emptyGame(20)
      const { site } = withHorse(s, { mood })
      let soldiers = 0
      for (let i = 0; i < 1000; i++) {
        placeHorse(s) // jen losuje dál, další kůň tu nikomu nevadí
        if (site.inside === 'soldiers') soldiers++
      }
      return soldiers / 1000
    }
    expect(share('both')).toBeGreaterThanOrEqual(0.45)
    expect(share('both')).toBeLessThanOrEqual(0.55)
    expect(share('good')).toBe(0)
    expect(share('harsh')).toBe(1)
  })

  it('je dané už od začátku zápasu', () => {
    const insides = Array.from({ length: 12 }, (_, secret) => createMatch(settings({ size: 144 }), secret).nature!.sites.find((o) => o.kind === 'horse')?.inside)
    expect(new Set(insides.filter(Boolean))).toEqual(new Set(['gold', 'soldiers']))
  })
})

describe('kdo se co dozví', () => {
  const told = (s: GameState): News[] => s.news.filter((n) => n.kind === 'prize' || n.kind === 'lost')

  it('o zlatu i o přepadení ví ten, kdo koně rozbil, a jeho spojenci', () => {
    for (const [mood, kind] of [['good', 'prize'], ['harsh', 'lost']] as const) {
      const s = freeGame(4)
      befriend(s, 0, 2)
      const { horse } = withHorse(s, { mood })
      smash(s, horse)
      expect(told(s)).toMatchObject([{ kind, player: 0, to: [0, 2], legend: 'horse', x: 20, y: 20 }])
    }
  })

  it('snapshot obsah neprozradí', () => {
    /** Co po síti dostane hráč, který koně celou dobu vidí ze šesti dlaždic. */
    const wire = (inside: Site['inside']): string[] => {
      const s = emptyGame(40)
      const { site, horse } = withHorse(s, { mood: 'harsh' })
      site.inside = inside
      if (inside === 'gold') delete site.knockAt
      spawn(s, 0, 'watchTower', 20, 26)
      horse.hp = 120
      const enc = new SnapshotEncoder(0)
      return Array.from({ length: 60 }, () => (run(s, 1), JSON.stringify(enc.encode(s))))
    }
    const [gold, soldiers] = [wire('gold'), wire('soldiers')]
    expect(gold.join()).toContain('"horse"')
    expect(soldiers).toEqual(gold)
  })

  it('kdo ťukání slyší, nepozná z něj, kdo další u koně stojí', () => {
    const s = emptyGame(40, 3)
    withHorse(s, { mood: 'harsh' })
    spawn(s, 0, 'villager', 22, 20)
    spawn(s, 1, 'villager', 18, 20)
    const seen = [0, 1, 2].map((me) => {
      const enc = new SnapshotEncoder(me)
      return { enc, news: [] as News[] }
    })
    for (let i = 0; i < 20; i++) {
      run(s, 1)
      for (const { enc, news } of seen) news.push(...(enc.encode(s).news ?? []).filter((n) => n.kind === 'knock'))
    }
    expect(seen[0].news[0]).toMatchObject({ kind: 'knock', legend: 'horse', x: 20, y: 20 })
    expect(seen[0].news[0]).not.toHaveProperty('to')
    expect(seen[1].news).toEqual(seen[0].news)
    expect(seen[2].news).toEqual([])
  })
})

describe('ťukání', () => {
  /** Kdy se kůň za `seconds` ozval, v sekundách. */
  function knocks(s: GameState, seconds: number): number[] {
    const at = new Set<number>()
    for (let i = 0; i < seconds; i++) {
      run(s, 1)
      for (const n of s.news) if (n.kind === 'knock') at.add(n.tick / SIM_HZ)
    }
    return [...at]
  }

  it('ťuká jen s vojáky, v průměru po 12 s a nikdy nemlčí minutu', () => {
    const s = emptyGame(40)
    withHorse(s, { mood: 'harsh' })
    spawn(s, 0, 'villager', 23, 20)
    const at = knocks(s, 1200)
    const gaps = at.slice(1).map((t, i) => t - at[i])
    expect(at[0]).toBeLessThan(30)
    expect(1200 / at.length).toBeGreaterThan(11)
    expect(1200 / at.length).toBeLessThan(13)
    expect(Math.max(...gaps)).toBeLessThan(30)
    expect(new Set(gaps).size).toBeGreaterThan(10)

    const quiet = emptyGame(40)
    withHorse(quiet, { mood: 'good' })
    spawn(quiet, 0, 'villager', 23, 20)
    expect(knocks(quiet, 300)).toEqual([])
  })

  it('zpráva jde jen hráči s jednotkou do 4 dlaždic', () => {
    const s = emptyGame(40, 4)
    const { horse } = withHorse(s, { mood: 'harsh' })
    spawn(s, 0, 'villager', 24, 20)
    spawn(s, 1, 'villager', 20, 25)
    spawn(s, 3, 'house', 18, 18)
    const near = spawn(s, 2, 'villager', 17, 20)
    run(s, 30)
    const heard = s.news.filter((n) => n.kind === 'knock')
    expect(heard.length).toBeGreaterThan(0)
    for (const n of heard) expect(n).toMatchObject({ to: [0, 2], player: -1, legend: 'horse', x: 20, y: 20 })
    // když u něj nikdo není, neozve se nikomu
    s.entities = [horse]
    s.news = []
    expect(knocks(s, 60)).toEqual([])
    expect(near.hp).toBe(near.maxHp)
  })
})

it('víc hromádek leží každá jinde a u místa, i když není přesně na dlaždici', () => {
  const s = emptyGame(20)
  dropGold(s, { x: 9.7, y: 10.2 }, 4, 200)
  expect(s.items.map((i) => i.gold)).toEqual([200, 200, 200, 200])
  expect(new Set(s.items.map((i) => `${i.x},${i.y}`)).size).toBe(4)
  for (const { x, y } of s.items) expect(Math.hypot(x - 9.7, y - 10.2)).toBeLessThan(2)
})

it('panel u koně řekne, co je zač, ne že stojí', () => {
  const s = emptyGame(40)
  const { horse } = withHorse(s)
  expect(unitInfo(s, horse, 0).notes).toEqual([KIND_TEXT.trojanHorse.hint])
})
