import { describe, expect, it } from 'vitest'
import type { Attack } from '@shared/data/defs'
import { UNITS } from '@shared/data/units'
import { defaultSettings, MatchSettings, Mood } from '@shared/match'
import { placeLair } from '@shared/sim/legends/lair'
import { Site, allowed, sitesFor } from '@shared/sim/legends/sites'
import { startNature } from '@shared/sim/nature'
import { createMatch } from '@shared/sim/setup'
import { smash } from '@shared/sim/shots'
import { Entity, GameState, News, entityById, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { befriend, emptyGame, flood, foggyGame, freeGame, run } from './helpers'

const settings = (over: Partial<MatchSettings> = {}): MatchSettings => defaultSettings({ legends: true, ...over })

/** Zapne legendy a do jeskyně položí saň. */
function withSan(s: GameState, at = { x: 20, y: 20 }): { site: Site; san: Entity } {
  startNature(s, settings(), 1)
  const site: Site = { id: s.nextId++, kind: 'lair', ...at, radius: 2, readyAt: 0, tries: {} }
  s.nature!.sites = [site]
  placeLair(s)
  return { site, san: entityById(s, site.unit!)! }
}

describe('spí', () => {
  it('spí a nikdo do ní sám neútočí', () => {
    const s = emptyGame(40)
    const { san } = withSan(s)
    const men = [spawn(s, 0, 'soldier', 23, 20), spawn(s, 0, 'archer', 20, 24), spawn(s, 0, 'mangonel', 14, 20), spawn(s, 0, 'watchTower', 25, 25)]
    const marcher = spawn(s, 0, 'soldier', 23, 26)
    applyCommand(s, { type: 'attackMove', ids: [marcher.id], tx: 23, ty: 14 })
    run(s, 20)
    expect(san).toMatchObject({ kind: 'san', neutral: true, owner: -1, hp: 1200, x: 20, y: 20, target: null })
    expect(men.map((e) => e.target)).toEqual([null, null, null, null])
    expect(marcher.y).toBeCloseTo(14, 0)
  })
})

const told = (s: GameState, kind: News['kind']): News[] => s.news.filter((n) => n.kind === kind)

/** Kdy se saň vzbudí, v sekundách. */
function wakes(s: GameState, san: Entity, seconds: number): number | null {
  for (let t = 1; t <= seconds * 20; t++) {
    run(s, 0.05)
    if (!san.neutral) return t / 20
  }
  return null
}

describe('co ji vzbudí', () => {
  it('vzbudí ji zásah, nebo kdo je 3 s do 2 dlaždic', () => {
    const hit = emptyGame(40)
    const { san } = withSan(hit)
    const archer = spawn(hit, 0, 'archer', 20, 25)
    run(hit, 10)
    expect(san.neutral).toBe(true)
    applyCommand(hit, { type: 'attack', ids: [archer.id], targetId: san.id })
    expect(wakes(hit, san, 5)).not.toBeNull()

    const near = emptyGame(40)
    const { san: lying } = withSan(near)
    spawn(near, 0, 'villager', 20, 22)
    expect(wakes(near, lying, 10)).toBeCloseTo(3, 0)
  })

  it('kdo jen projde kolem nebo stojí o kus dál, nevzbudí ji', () => {
    const s = emptyGame(40)
    const { san } = withSan(s)
    const men = [spawn(s, 0, 'scoutCavalry', 21, 12), spawn(s, 1, 'villager', 20, 23)]
    applyCommand(s, { type: 'move', ids: [men[0].id], tx: 21, ty: 30 })
    expect(wakes(s, san, 20)).toBeNull()
  })

  it('počítadlo je jedno pro všechny a přerušením začíná znovu', () => {
    const s = emptyGame(40)
    const { san } = withSan(s)
    const [a, b] = [spawn(s, 0, 'villager', 20, 22), spawn(s, 1, 'villager', 30, 30)]
    run(s, 2)
    Object.assign(a, { x: 30, y: 20 })
    Object.assign(b, { x: 22, y: 20 })
    expect(wakes(s, san, 5)).toBeCloseTo(1, 0)

    const t = emptyGame(40)
    const { san: other } = withSan(t)
    const c = spawn(t, 0, 'villager', 20, 22)
    run(t, 2)
    c.x = 30
    run(t, 0.1)
    c.x = 20
    expect(wakes(t, other, 5)).toBeCloseTo(3, 0)
  })

  it('zvířata, postavy bez hráče ani příroda ji nevzbudí', () => {
    const s = emptyGame(40)
    const { san } = withSan(s)
    spawn(s, 0, 'sheep', 21, 21)
    spawn(s, -1, 'deer', 19, 21)
    spawn(s, -1, 'villager', 20, 22).neutral = true
    Object.assign(san, { hp: 1100, hurtAt: s.tick, hurtBy: -2 })
    expect(wakes(s, san, 10)).toBeNull()
  })
})

/** Saň vzbuzená hráčem 0, který hned zase zmizí. */
function withAwake(s: GameState, at?: { x: number; y: number }): { site: Site; san: Entity } {
  const lair = withSan(s, at)
  lair.san.hurtBy = 0
  run(s, 0.05)
  expect(lair.san.neutral).toBe(false)
  return lair
}
const fromLair = (e: Entity): number => Math.hypot(e.x - 20, e.y - 20)
/** Vesničan, který nic nedělá a hned tak neumře. */
const dummy = (s: GameState, x: number, y: number, owner = 0): Entity => Object.assign(spawn(s, owner, 'villager', x, y), { hp: 5000, maxHp: 5000, stun: 1e6 })
/** O kolik zdraví přišli, než saň podruhé vydechla. */
function breath(s: GameState, all: Entity[]): number[] {
  for (let i = 0; i < 200 && !s.shots.length; i++) run(s, 0.05)
  expect(s.shots).toMatchObject([{ kind: 'fire', unit: 'san' }])
  while (s.shots.length) run(s, 0.05)
  return all.map((e) => e.maxHp - e.hp)
}

describe('oheň', () => {
  it('1200 HP, 30 cíli a 15 okolí 1 dlaždice na 4 dlaždice', () => {
    const s = emptyGame(40)
    const { san } = withAwake(s)
    expect(san.maxHp).toBe(1200)
    const all = [dummy(s, 20, 24), dummy(s, 20.5, 24.3), dummy(s, 20.9, 24.3), dummy(s, 21.2, 24.5)]
    expect(breath(s, all)).toEqual([30, 15, 15, 0])
    expect(san).toMatchObject({ x: 20, y: 20 }) // na 4 dlaždice dosáhne, aniž se hne
  })

  it('zasáhne i toho, kdo před ní utíká', () => {
    const s = emptyGame(40)
    const { san } = withAwake(s)
    const man = Object.assign(spawn(s, 0, 'villager', 20, 23), { hp: 5000, maxHp: 5000 })
    applyCommand(s, { type: 'move', ids: [man.id], tx: 30, ty: 23 })
    expect(breath(s, [man])).toEqual([30])
    expect(san.target).toBe(man.id)
  })

  it('stavbám skoro nic, Town Center vůbec nic a sama na stavby neútočí', () => {
    const s = emptyGame(40)
    const { san } = withAwake(s)
    const [house, hall] = [spawn(s, 0, 'house', 22, 24), spawn(s, 0, 'townCenter', 17, 24)]
    run(s, 10)
    expect([san.target, house.hp, hall.hp]).toEqual([null, house.maxHp, hall.maxHp])
    dummy(s, 21, 24)
    dummy(s, 19, 24)
    run(s, 10)
    expect(hall.hp).toBe(hall.maxHp)
    expect(house.hp).toBeGreaterThan(house.maxHp - 40)
  })

  it('pevné poškození okolí má i úder zblízka, uprostřed je cíl', () => {
    const s = emptyGame(40)
    const giant = spawn(s, -1, 'giant', 20, 20)
    const all = [dummy(s, 21.5, 20), dummy(s, 22.4, 20), dummy(s, 20, 20.9)]
    const attack: Attack = { damage: 25, splash: 10, type: 'melee', range: 1.5, reload: 2, blast: 1 }
    smash(s, giant, all[0], attack, (_, e, damage) => (e.hp -= damage))
    expect(all.map((e) => e.maxHp - e.hp)).toEqual([25, 10, 0])
  })
})

/** Šíp, který dopadne hned v příštím kroku. */
const arrow = (s: GameState, by: Entity, at: Entity): unknown =>
  s.shots.push({ id: s.nextId++, kind: 'arrow', from: { x: by.x, y: by.y }, to: { x: at.x, y: at.y }, target: at.id, start: s.tick, land: s.tick, damage: 5, by: by.id, owner: by.owner, unit: 'archer' })

describe('honí', () => {
  it('honí 12 dlaždic, vrátí se, za minutu má plné zdraví a spí', () => {
    const s = emptyGame(60)
    const { san } = withAwake(s)
    const man = Object.assign(spawn(s, 0, 'villager', 24, 20), { hp: 5000, maxHp: 5000 })
    applyCommand(s, { type: 'move', ids: [man.id], tx: 35, ty: 20 })
    let far = 0
    for (let i = 0; i < 400; i++) {
      if (i === 200) {
        san.hp = 500 // vesničan se zatím bránil
        applyCommand(s, { type: 'move', ids: [man.id], tx: 58, ty: 20 }) // a teď jí uteče
      }
      run(s, 0.05)
      far = Math.max(far, fromLair(san))
    }
    expect(far).toBeGreaterThan(11)
    expect(far).toBeLessThan(12.3)
    expect(fromLair(san)).toBeLessThan(1)
    expect(san).toMatchObject({ neutral: false, hp: 500, target: null })
    run(s, 35)
    expect(san).toMatchObject({ neutral: false, hp: 500 })
    run(s, 30)
    expect(san).toMatchObject({ neutral: true, hp: 1200 })
    run(s, 10)
    expect(san.neutral).toBe(true) // starý zásah ji znovu nevzbudí
  })

  it('minuta se počítá až od posledního boje', () => {
    const s = emptyGame(40)
    const { san } = withAwake(s)
    run(s, 40)
    const man = spawn(s, 0, 'villager', 20, 24)
    run(s, 6)
    expect(entityById(s, man.id)).toBeUndefined()
    run(s, 50)
    expect(san.neutral).toBe(false)
    run(s, 15)
    expect(san.neutral).toBe(true)
  })

  it('za střelcem z dálky jde, když stojí do 12 dlaždic od jeskyně', () => {
    const s = emptyGame(60)
    const { san } = withAwake(s)
    const archer = dummy(s, 31, 20)
    arrow(s, archer, san)
    run(s, 8)
    expect(archer.hp).toBeLessThan(archer.maxHp)
  })

  it('kdo na ni střílí zdálky, neublíží jí doma ani venku, nevytáhne ji a spát ji nechá', () => {
    const s = emptyGame(60)
    const { san } = withAwake(s)
    const archer = dummy(s, 37, 20)
    for (let i = 0; i < 70; i++) {
      arrow(s, archer, san)
      run(s, 1)
    }
    expect(san).toMatchObject({ hp: 1200, x: 20, y: 20, neutral: true }) // rány naprázdno neruší minutu klidu a ani ji znovu nevzbudí
    Object.assign(san, { neutral: false, x: 30 }) // venku z jeskyně taky ne
    arrow(s, archer, san)
    run(s, 0.05)
    expect(san).toMatchObject({ hp: 1200, target: null })
  })

  it('rány naprázdno neruší ani počítadlo toho, kdo stojí u ní', () => {
    const s = emptyGame(60)
    const { san } = withSan(s)
    const archer = dummy(s, 37, 20)
    const hail = (seconds: number): void => {
      for (let i = 0; i < seconds * 2; i++) {
        arrow(s, archer, san)
        run(s, 0.5)
      }
    }
    hail(5)
    expect(san).toMatchObject({ neutral: true, hp: 1200 })
    spawn(s, 0, 'villager', 20, 22)
    hail(2.5)
    expect(san.neutral).toBe(true)
    hail(1)
    expect(san.neutral).toBe(false)
  })

  it('Town Center jí neublíží, protože ona jemu taky nesmí', () => {
    const s = emptyGame(60)
    const { san } = withAwake(s)
    arrow(s, spawn(s, 0, 'townCenter', 28, 20), san)
    run(s, 0.05)
    expect(san.hp).toBe(1200)
  })

  it('na koho dosáhne z kraje vodítka, toho zasáhne, ať stojí kterýmkoli směrem', () => {
    for (let i = 0; i < 16; i++) {
      const s = emptyGame(60)
      const site = { x: 30, y: 30 }
      const { san } = withAwake(s, site)
      const [a, far] = [(i * Math.PI) / 8, 15.4]
      const man = dummy(s, 30 + far * Math.cos(a), 30 + far * Math.sin(a))
      let out = 0
      for (let t = 0; t < 300; t++) {
        if (t % 20 === 0) arrow(s, man, san)
        run(s, 0.05)
        out = Math.max(out, Math.hypot(san.x - 30, san.y - 30))
      }
      expect(san.hp, `${i}`).toBeLessThan(1200)
      expect(man.hp, `${i}`).toBeLessThan(man.maxHp)
      expect(out, `${i}`).toBeLessThan(12.3)
    }
  })

  /** `hits` střel od nich po jedné za čtvrt sekundy. */
  function shoot(s: GameState, by: Entity, san: Entity, hits = 40): void {
    for (let i = 0; i < hits; i++) {
      arrow(s, by, san)
      run(s, 0.25)
    }
  }

  it('loď, ke které nemůže, jí neublíží, a u samého břehu ano', () => {
    for (const [x, safe] of [[34, true], [28, false]] as const) {
      const s = emptyGame(60)
      flood(s.map, 27, 0, 59, 59)
      const { san } = withAwake(s)
      const ship = Object.assign(spawn(s, 0, 'galley', x, 20), { hp: 5000, maxHp: 5000, stance: 'passive' })
      shoot(s, ship, san)
      expect([san.hp === san.maxHp, ship.hp === ship.maxHp], `${x}`).toEqual([safe, safe])
    }
  })

  it('střelec za hradbou jí neublíží, jen když na něj přes ni nedosáhne', () => {
    for (const [x, safe] of [[33, true], [29, false]] as const) {
      const s = emptyGame(60)
      const { san } = withAwake(s)
      for (let y = 0; y < 60; y++) spawn(s, 0, 'stoneWall', 27, y)
      const archer = dummy(s, x, 20)
      shoot(s, archer, san)
      expect([san.hp === san.maxHp, archer.hp === archer.maxHp], `${x}`).toEqual([safe, safe])
    }
  })

  it('kdo na ni střílí odkud nesmí, ten ji ani nevzbudí a od jiného neodláká', () => {
    const s = emptyGame(60)
    flood(s.map, 27, 0, 59, 59)
    const { san } = withSan(s)
    const ship = Object.assign(spawn(s, 0, 'galley', 34, 20), { hp: 5000, maxHp: 5000, stance: 'passive' })
    shoot(s, ship, san)
    expect(san).toMatchObject({ neutral: true, hp: 1200 })
    const man = dummy(s, 20, 24)
    san.hurtBy = 0
    run(s, 0.5)
    for (let i = 0; i < 20; i++) {
      arrow(s, ship, san)
      run(s, 0.25)
      expect(san.target).toBe(man.id)
    }
  })

  /** Jezdec ji 5 minut tahá z jeskyně ke střelcům, kteří stojí `far` dlaždic od ní. */
  function lured(kind: 'archer' | 'eliteLongbowman', far: number): { san: Entity; hp: number; men: Entity[]; out: number } {
    const s = emptyGame(80)
    const { san } = withAwake(s)
    const men = Array.from({ length: 10 }, (_, i) => Object.assign(spawn(s, 0, kind, 20 + far + (i % 3) * 0.5, 17 + Math.floor(i / 3)), { stance: 'stand' }))
    const bait = Object.assign(spawn(s, 0, 'lightCavalry', 26, 20), { stance: 'passive', hp: 1e6, maxHp: 1e6 })
    const go = (tx: number): unknown => applyCommand(s, { type: 'move', ids: [bait.id], tx, ty: 20 })
    let [out, hp, away] = [0, san.hp, false]
    for (let t = 0; t < 3000 && san.hp > 0; t++) {
      if (san.target === bait.id && !away) go((away = true) && 35)
      else if (san.target === null && fromLair(san) < 3 && away) go((away = false) || 26)
      else if (!away && !bait.path.length) go(Math.round(san.x) + 5)
      run(s, 0.1)
      out = Math.max(out, fromLair(san))
      hp = Math.min(hp, san.hp)
    }
    return { san, hp, men, out }
  }

  it('střelce, ke kterým ji někdo vyláká, zasáhne taky', () => {
    const { men, hp, out } = lured('archer', 14.5)
    expect(hp).toBeLessThan(1200) // a oni ji
    expect(men.filter((m) => m.hp < m.maxHp).length).toBeGreaterThan(0)
    expect(out).toBeLessThan(12.3)
  })

  it('kdo stojí tak daleko, že na něj nedosáhne, jí neublíží, ani když ji někdo vyláká', () => {
    const { men, hp, out } = lured('eliteLongbowman', 17)
    expect(out).toBeGreaterThan(9) // opravdu vyšla ven
    expect(hp).toBe(1200)
    expect(men.every((m) => m.hp === m.maxHp)).toBe(true)
  })

  /** Dvanáct lučištníků dostane rozkaz zabít ji, `lure` jí mezitím vodí před nosem jezdce. Vrátí, kolik jich padlo. */
  function fallen(lure?: (s: GameState, san: Entity, bait: Entity) => void): number {
    const s = emptyGame(80)
    const { san } = withAwake(s, { x: 30, y: 30 })
    const bait = lure && Object.assign(spawn(s, 0, 'lightCavalry', 36, 30), { stance: 'passive' })
    if (bait) {
      for (let t = 0; t < 100 && san.target !== bait.id; t++) run(s, 0.05)
      expect(san.target).toBe(bait.id)
      for (let t = 0; t < 120; t++) {
        lure(s, san, bait)
        run(s, 0.1)
      }
    }
    const men = Array.from({ length: 12 }, (_, i) => spawn(s, 0, 'archer', 18 - (i % 2), 27 + Math.floor(i / 2)))
    applyCommand(s, { type: 'attack', ids: men.map((e) => e.id), targetId: san.id })
    for (let t = 0; t < 1200 && entityById(s, san.id) && men.some((e) => entityById(s, e.id)); t++) {
      if (bait && entityById(s, bait.id)) lure!(s, san, bait)
      run(s, 0.1)
    }
    return men.filter((e) => !entityById(s, e.id)).length
  }
  const ride = (s: GameState, e: Entity, tx: number, ty: number): unknown => applyCommand(s, { type: 'move', ids: [e.id], tx, ty })

  it.each([16, 17, 18])('návnada, která stojí %i dlaždic od jeskyně, ji nezaměstná', (far) => {
    const lost = fallen((s, _, bait) => {
      if (Math.abs(bait.x - 30 - far) > 0.5 && !bait.path.length) ride(s, bait, 30 + far, 30)
    })
    expect(lost).toBe(fallen())
    expect(lost).toBeGreaterThan(5)
  })

  it('návnada, která jí pořád o kousek uniká, ji nezaměstná', () => {
    const lost = fallen((s, san, bait) => {
      if (Math.hypot(bait.x - san.x, bait.y - san.y) > 7 || bait.path.length > 1) return
      const a = Math.atan2(bait.y - 30, bait.x - 30) + 0.8 // objíždí jeskyni pořád dokola
      ride(s, bait, 30 + Math.round(14 * Math.cos(a)), 30 + Math.round(14 * Math.sin(a)))
    })
    expect(lost).toBeGreaterThan(5)
  })

  it('dva střelci z opačných stran ji nerozkmitají', () => {
    const s = emptyGame(60)
    const { san } = withAwake(s, { x: 30, y: 30 })
    const men = [dummy(s, 44, 30), dummy(s, 16, 30)]
    for (let t = 0; t < 60; t++) {
      arrow(s, men[t % 2], san)
      run(s, 0.25)
    }
    expect(men.filter((e) => e.hp < e.maxHp)).toHaveLength(1)
  })

  it('koho má na dosah, toho kvůli jinému nenechá', () => {
    const s = emptyGame(60)
    const { san } = withAwake(s, { x: 30, y: 30 })
    const near = dummy(s, 33, 30)
    run(s, 0.5)
    const other = dummy(s, 30, 40)
    const seen = new Set<number | null>()
    for (let t = 0; t < 40; t++) {
      arrow(s, t % 2 ? near : other, san)
      run(s, 0.25)
      seen.add(san.target)
    }
    expect([...seen]).toEqual([near.id])
  })
})

describe('co po ní zůstane', () => {
  it('po smrti 4 hromádky po 200, sebere je kterýkoli vesničan, nevrátí se', () => {
    const s = freeGame(4)
    befriend(s, 0, 2)
    const { site, san } = withAwake(s)
    Object.assign(san, { x: 28, y: 20, hp: 3 }) // umře venku, zlato leží v jeskyni
    arrow(s, dummy(s, 33, 20), san)
    run(s, 0.05)
    expect(entityById(s, san.id)).toBeUndefined()
    expect(s.items.map((i) => [i.kind, i.gold])).toEqual(Array(4).fill(['gold', 200]))
    for (const i of s.items) expect(Math.hypot(i.x - 20, i.y - 20)).toBeLessThan(2)
    expect(told(s, 'prize')).toMatchObject([{ player: 0, to: [0, 2], legend: 'lair', x: 20, y: 20 }])
    expect(site.taken).toBe(true)
    const before = s.players[1].gold
    for (const i of [...s.items]) spawn(s, 1, 'villager', i.x, i.y)
    run(s, 0.1)
    expect(s.players[1].gold).toBe(before + 800)
    run(s, 300)
    expect(s.entities.some((e) => e.kind === 'san')).toBe(false)
    expect(s.items).toEqual([])
    expect(s.nature!.sites).toEqual([site])
  })

  it('když ji zabije příroda, zlato zůstane a odměnu nikdo nehlásí', () => {
    const s = emptyGame(40)
    const { san } = withAwake(s)
    Object.assign(san, { hp: 0, hurtBy: -2 })
    run(s, 0.05)
    expect(s.items).toHaveLength(4)
    expect(told(s, 'prize')).toEqual([])
  })
})

describe('kdo se dozví, že se vzbudila', () => {
  it('ten, kdo ji vidí, a ten, kdo ji vzbudil', () => {
    const s = foggyGame()
    const { san } = withSan(s)
    spawn(s, 0, 'villager', 20, 22)
    run(s, 4)
    expect(told(s, 'omen')).toMatchObject([{ legend: 'lair', to: [0], x: 20, y: 20 }])
    expect(san.neutral).toBe(false)

    const t = foggyGame()
    const { san: far } = withSan(t)
    spawn(t, 0, 'watchTower', 20, 25) // jen se dívá
    run(t, 0.5)
    far.hurtBy = 1 // vzbudil ji výstřel z místa, odkud ji nevidí
    run(t, 0.05)
    expect(told(t, 'omen')).toMatchObject([{ to: [0, 1] }])
  })
})

describe('kde je', () => {
  it('v good a na Ostrovech není', () => {
    const has = (over: Partial<MatchSettings>): boolean[] =>
      Array.from({ length: 10 }, (_, secret) => {
        const s = createMatch(settings({ size: 180, ...over }), secret)
        const [san, site] = [s.entities.filter((e) => e.kind === 'san'), s.nature!.sites.find((o) => o.kind === 'lair')]
        expect(san.map((e) => e.id)).toEqual(site ? [site.unit] : [])
        return !!site
      })
    expect(has({ mood: 'good' })).not.toContain(true)
    expect(has({ mood: 'harsh', mapType: 'islands' })).not.toContain(true)
    expect(has({ mood: 'harsh' })).toContain(true)
    const moods: Mood[] = ['both', 'good', 'harsh']
    expect(moods.filter((m) => allowed(m, 'arabia').includes('lair'))).toEqual(['both', 'harsh'])
  })

  it('snapshot neprozradí, že u ní někdo stojí', () => {
    const s = emptyGame(40)
    const { site } = withSan(s)
    spawn(s, 0, 'villager', 20, 22)
    run(s, 1)
    expect(site.nearSince).toBeDefined()
    expect(Object.keys(sitesFor(s, 1)[0]).sort()).toEqual(['id', 'kind', 'radius', 'readyAt', 'x', 'y'])
  })

  it('s brněnským drakem ve hře mají různá jména', () => {
    expect(UNITS.san.name).toBe('Saň')
    expect(UNITS.brnoDragon.name).toBe('Brněnský drak')
  })
})
