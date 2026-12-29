import { describe, expect, it } from 'vitest'
import { TRAINS } from '@shared/constants'
import { TECH_IDS } from '@shared/data/techs'
import { UNITS, UNIT_KINDS, UnitKind } from '@shared/data/units'
import { WILD_KINDS } from '@shared/data/wild'
import { defaultSettings } from '@shared/match'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { look } from '@shared/sim/ai/view'
import { convertible, monkTarget } from '@shared/sim/monk'
import { canSee } from '@shared/sim/sight'
import { createMatch } from '@shared/sim/setup'
import { toss } from '@shared/sim/nature/harm'
import { hurtsOwnMore } from '@shared/sim/shots'
import { Entity, EntityKind, GameState, createState, entityById, spawn } from '@shared/sim/state'
import { Command, applyCommand } from '@shared/sim/step'
import { isWild, leaveAlone, mayStrike } from '@shared/sim/wild'
import { authorize } from '../server/src/authorize'
import { emptyGame, flood, foggyGame, run } from './helpers'

const neutral = (s: GameState, kind: EntityKind, x: number, y: number): Entity => Object.assign(spawn(s, -1, kind, x, y), { neutral: true })
const attack = (s: GameState, by: Entity, on: Entity): void => applyCommand(s, { type: 'attack', ids: [by.id], targetId: on.id })
const whole = (e: Entity): boolean => e.hp === e.maxHp

describe('tabulka', () => {
  it('čísla ze zadání', () => {
    expect([UNITS.kraken.hp, UNITS.giant.hp, UNITS.san.hp, UNITS.trojanHorse.hp]).toEqual([300, 900, 1200, 300])
    expect(UNITS.giant.attack).toMatchObject({ damage: 25, blast: 1 })
    expect(UNITS.giant.speed).toBeLessThan(UNITS.villager.speed)
    expect(UNITS.san.attack).toMatchObject({ damage: 30, blast: 1, range: 4 })
    expect(UNITS.kraken.domain).toBe('water')
  })

  it('kdo je zvíře, neutrál a nepřítel bez hráče', () => {
    const s = emptyGame()
    expect(WILD_KINDS.every(isWild)).toBe(true)
    expect([isWild('wolf'), isWild('soldier'), isWild('house')]).toEqual([false, false, false])
    expect([spawn(s, -1, 'wolf', 1, 1), neutral(s, 'soldier', 2, 1), spawn(s, -1, 'soldier', 3, 1)].map(leaveAlone)).toEqual([true, true, false])
    expect(WILD_KINDS.filter((k, i) => mayStrike(neutral(s, k, i, 3)))).toEqual(['san', 'trojanHorse'])
    expect(mayStrike(spawn(s, -1, 'san', 9, 9))).toBe(false) // vzbuzená je obyčejný nepřítel
  })

  it('nejdou cvičit, zkoumat ani vybrat ze seznamu jednotek', () => {
    const s = emptyGame()
    const hall = spawn(s, 0, 'townCenter', 10, 10)
    for (const k of WILD_KINDS) {
      expect(UNIT_KINDS as readonly string[]).not.toContain(k)
      expect(Object.values(TRAINS).flat()).not.toContain(k)
      expect(TECH_IDS.some((t) => t.endsWith(`:${k}`))).toBe(false)
      applyCommand(s, { type: 'train', buildingId: hall.id, unit: k })
    }
    expect(hall.queue).toEqual([])
  })
})

describe('nepřítel bez hráče', () => {
  it('voják bez majitele napadne vesničana a hráčovi vojáci se mu brání', () => {
    const s = emptyGame(30)
    const victim = spawn(s, 0, 'villager', 10, 10)
    const guard = spawn(s, 0, 'knight', 10, 18) // dál, než sám dohlédne
    const raider = spawn(s, -1, 'soldier', 14, 10)
    run(s, 3)
    expect(whole(victim)).toBe(false)
    expect(guard.target).toBe(raider.id)
    run(s, 15)
    expect(entityById(s, raider.id)).toBeUndefined()
  })

  it('dva bez hráče si nic neudělají', () => {
    const s = emptyGame()
    const all = [spawn(s, -1, 'soldier', 10, 10), spawn(s, -1, 'giant', 11, 10), spawn(s, -1, 'wolf', 10, 11), neutral(s, 'merchant', 11, 11)]
    run(s, 5)
    expect(all.every(whole)).toBe(true)
  })

  it('střelec, loď i stroj bez majitele se pohnou a střílí bez výjimky', () => {
    const cases: [UnitKind, EntityKind, number][] = [['archer', 'villager', 6], ['mangonel', 'villager', 8], ['scorpion', 'villager', 8], ['trebuchet', 'house', 18], ['galley', 'fishingShip', 6], ['san', 'villager', 6]]
    for (const [kind, prey, gap] of cases) {
      const s = emptyGame(40)
      if (kind === 'galley') flood(s.map, 0, 0, 39, 39)
      const shooter = spawn(s, -1, kind, 8, 10)
      const target = spawn(s, 0, prey, 8 + gap, 10)
      Object.assign(target, { hp: 5000, maxHp: 5000 })
      applyCommand(s, { type: 'attackMove', ids: [shooter.id], tx: 30, ty: 10 })
      run(s, 30)
      expect(shooter.x, kind).toBeGreaterThan(8)
      expect(target.hp, kind).toBeLessThan(5000)
    }
  })

  it('rozloženému trebuchetu bez majitele jde ublížit', () => {
    const s = emptyGame()
    const machine = Object.assign(spawn(s, -1, 'trebuchet', 10, 10), { mode: 'unpacked' as const })
    const man = spawn(s, 0, 'soldier', 11, 10)
    attack(s, man, machine)
    run(s, 3)
    expect(whole(machine)).toBe(false)
  })
})

describe('neutrál', () => {
  it('věž ani voják si nevybere neutrála, plošný kámen ho nezraní', () => {
    const s = emptyGame(30)
    const shy = [neutral(s, 'merchant', 12, 10), neutral(s, 'villager', 12, 11), neutral(s, 'soldier', 12, 12), neutral(s, 'san', 12, 13), neutral(s, 'trojanHorse', 12, 9)]
    const men = [spawn(s, 0, 'watchTower', 10, 10), spawn(s, 0, 'soldier', 11, 13), spawn(s, 0, 'archer', 9, 12), spawn(s, 0, 'batteringRam', 11, 8)]
    applyCommand(s, { type: 'attackMove', ids: [men[1].id], tx: 14, ty: 11 })
    run(s, 6)
    expect(men.map((e) => e.target)).toEqual([null, null, null, null])
    const thrower = spawn(s, 0, 'mangonel', 12, 17)
    applyCommand(s, { type: 'attackGround', ids: [thrower.id], tx: 12, ty: 11 })
    run(s, 8)
    expect(shy.every(whole)).toBe(true)
  })

  it('bitva vedle něj ho nezraní: kámen, šíp na zem i střela skrz řadu', () => {
    for (const kind of ['mangonel', 'scorpion', 'demolitionRaft'] as const) {
      const s = emptyGame(30)
      if (kind === 'demolitionRaft') flood(s.map, 0, 0, 29, 29)
      const foe = spawn(s, 1, kind === 'demolitionRaft' ? 'galley' : 'villager', 15, 10)
      const by = spawn(s, 0, kind, 10, 10)
      const near = [neutral(s, 'merchant', 14.5, 10), neutral(s, 'trojanHorse', 15.5, 10)]
      attack(s, by, foe)
      run(s, 4)
      expect(foe.hp, kind).toBeLessThan(foe.maxHp)
      expect(near.every(whole), kind).toBe(true)
    }
  })

  it('sám nikoho nenapadne, ani když do něj někdo buší', () => {
    const s = emptyGame()
    const san = neutral(s, 'san', 10, 10)
    const merc = neutral(s, 'champion', 11, 11)
    const man = spawn(s, 0, 'knight', 9, 10)
    attack(s, man, san)
    run(s, 5)
    expect(whole(san)).toBe(false)
    expect([san.target, merc.target, whole(man)]).toEqual([null, null, true])
  })

  it('zraněnému nájezdníkovi nepomůže a nájezdník nebrání koně', () => {
    const s = emptyGame()
    const merc = neutral(s, 'champion', 12, 12)
    const horse = neutral(s, 'trojanHorse', 10, 10)
    const raider = Object.assign(spawn(s, -1, 'soldier', 10, 13), { stance: 'stand' as const })
    const man = spawn(s, 0, 'knight', 9, 10)
    attack(s, man, horse)
    run(s, 3)
    expect(whole(horse)).toBe(false)
    expect(raider.target).toBe(null)
    attack(s, man, raider)
    run(s, 3)
    expect([whole(raider), merc.target]).toEqual([false, null])
  })

  it('střelec před ním necouvá', () => {
    const s = emptyGame(30)
    const archer = spawn(s, 0, 'archer', 10, 10)
    neutral(s, 'soldier', 9, 10)
    const foe = Object.assign(spawn(s, 1, 'house', 13, 10), { hp: 5000, maxHp: 5000 })
    run(s, 6)
    expect(whole(foe)).toBe(false)
    expect(archer.x).toBeCloseTo(10, 0)
  })

  it('rozkaz útok jde na koně a saň, na kupce a poutníky ne (i přes authorize)', () => {
    const s = emptyGame()
    const order = (on: Entity, kind: UnitKind = 'soldier') => {
      const man = spawn(s, 0, kind, 5, 5)
      const cmd: Command = { type: 'attack', ids: [man.id], targetId: on.id }
      const allowed = authorize(s, cmd, 0) !== null
      applyCommand(s, cmd)
      const target = man.target
      s.entities = s.entities.filter((e) => e !== man)
      return [allowed, target === on.id]
    }
    for (const kind of ['trojanHorse', 'san'] as const) expect(order(neutral(s, kind, 10, 10)), kind).toEqual([true, true])
    for (const kind of ['merchant', 'piper', 'villager', 'champion'] as const) {
      const e = neutral(s, kind, 12, 12)
      expect(order(e), kind).toEqual([false, false])
      expect(order(e, 'villager'), kind).toEqual([false, false])
    }
    for (const kind of ['soldier', 'giant', 'kraken', 'san'] as const) expect(order(spawn(s, -1, kind, 14, 14)), kind).toEqual([true, true])
  })

  it('stroj na rozkaz trefí koně, ale ne kupce vedle něj', () => {
    for (const kind of ['mangonel', 'scorpion', 'archer', 'batteringRam'] as const) {
      const s = emptyGame(30)
      const horse = neutral(s, 'trojanHorse', 15, 10)
      const merchant = neutral(s, 'merchant', 15.4, 10)
      attack(s, spawn(s, 0, kind, 10, 10), horse)
      run(s, 8)
      expect([whole(horse), whole(merchant)], kind).toEqual([false, true])
    }
  })

  it('usnulou saň nechá být, kdo si ji vybral sám, na rozkaz se bije dál', () => {
    const s = emptyGame(30)
    const san = Object.assign(spawn(s, -1, 'san', 15, 10), { hp: 5000, maxHp: 5000 })
    const [own, told] = [spawn(s, 0, 'knight', 13, 10), spawn(s, 0, 'knight', 13, 12)]
    const tower = spawn(s, 0, 'watchTower', 15, 14)
    attack(s, told, san)
    run(s, 0.5)
    expect([own.target, told.target, tower.target]).toEqual([san.id, san.id, san.id])
    Object.assign(san, { neutral: true, target: null })
    run(s, 3)
    expect([own.target, told.target, tower.target]).toEqual([null, san.id, null])
  })

  it('koho rozkaz honí a stane se z něj poutník, toho nechá být', () => {
    const s = emptyGame()
    const raider = Object.assign(spawn(s, -1, 'soldier', 12, 10), { hp: 5000, maxHp: 5000 })
    const man = spawn(s, 0, 'knight', 10, 10)
    attack(s, man, raider)
    run(s, 0.5)
    expect(man.target).toBe(raider.id)
    raider.neutral = true
    run(s, 0.5)
    expect(man.target).toBe(null)
  })

  it('stroj ho nepočítá mezi zasažené nepřátele, když váží, jestli nezraní víc vlastních', () => {
    const s = emptyGame()
    const thrower = spawn(s, 0, 'mangonel', 5, 10)
    const foe = spawn(s, 1, 'soldier', 10, 10)
    for (const y of [9.8, 10.2]) spawn(s, 0, 'soldier', 10, y)
    for (const x of [9.8, 10.2]) neutral(s, 'merchant', x, 10)
    expect(hurtsOwnMore(s, thrower, foe, UNITS.mangonel.attack!)).toBe(true)
  })

  it('mnich nepřetáhne neutrála ani příšeru, nájezdníka ano', () => {
    const s = emptyGame()
    const monk = spawn(s, 0, 'monk', 5, 5)
    for (const k of WILD_KINDS) expect(convertible(spawn(s, -1, k, 9, 9)), k).toBe(false)
    expect(monkTarget(s, monk, neutral(s, 'soldier', 8, 8))).toBe(false)
    expect(monkTarget(s, monk, spawn(s, -1, 'soldier', 8, 8))).toBe(true)
  })

  it('poutník kuličku z orloje nesebere', () => {
    const s = emptyGame()
    neutral(s, 'villager', 10, 10)
    s.items.push({ id: s.nextId++, kind: 'marble', x: 10, y: 10, gold: 50, until: 1e6 })
    run(s, 1)
    expect(s.items).toHaveLength(1)
    spawn(s, 0, 'villager', 10, 10)
    const { gold } = s.players[0]
    run(s, 0.1)
    expect(s.players[0].gold).toBe(gold + 50)
  })

  it('neutrál projde snapshotem jako neutrál', () => {
    const s = emptyGame()
    const horse = neutral(s, 'trojanHorse', 5, 5)
    const raider = spawn(s, -1, 'soldier', 8, 8)
    const all = WILD_KINDS.map((k, i) => spawn(s, -1, k, i + 1, 15))
    const view = createState(s.map)
    const [enc, dec] = [new SnapshotEncoder(0), new SnapshotDecoder(0)]
    const send = (): void => dec.apply(view, JSON.parse(JSON.stringify(enc.encode(s))) as SnapMsg)
    send()
    expect(all.map((e) => entityById(view, e.id)!.kind)).toEqual([...WILD_KINDS])
    expect([horse, raider].map((e) => entityById(view, e.id)!.neutral)).toEqual([true, false])
    horse.neutral = false
    raider.neutral = true
    send()
    expect([horse, raider].map((e) => entityById(view, e.id)!.neutral)).toEqual([false, true])
  })

  it('počítač nemá neutrála ani nikoho bez hráče mezi nepřáteli hráči', () => {
    const s = createMatch(defaultSettings())
    const { x, y } = s.map.starts[1]
    neutral(s, 'merchant', x + 4, y)
    neutral(s, 'soldier', x + 4, y + 1)
    spawn(s, -1, 'soldier', x + 5, y)
    run(s, 0.5)
    expect(look(s, 1, 'hard', () => {}).foes.filter((e) => e.owner < 0)).toEqual([])
  })
})

describe('stojící postavu nic neposune', () => {
  const gap = (a: Entity, b: Entity): number => Math.hypot(a.x - b.x, a.y - b.y)

  it('kdo se tlačí na koně, saň nebo chobotnici, ustoupí sám', () => {
    for (const [kind, by] of [['trojanHorse', 'soldier'], ['san', 'soldier'], ['merchant', 'soldier'], ['kraken', 'galley']] as const) {
      const s = emptyGame(30)
      if (kind === 'kraken') flood(s.map, 0, 0, 29, 29)
      const figure = kind === 'kraken' ? spawn(s, -1, kind, 15, 15) : neutral(s, kind, 15, 15)
      // neškodný vetřelec, ať se do chobotnice nepustí
      const men = Array.from({ length: 6 }, (_, i) => Object.assign(spawn(s, 0, by, 5 + i, 6), { stance: 'passive' as const }))
      for (let round = 0; round < 3; round++) {
        for (const e of men) {
          applyCommand(s, { type: 'move', ids: [e.id], tx: 15, ty: 15 })
          run(s, 8)
          expect([figure.x, figure.y], kind).toEqual([15, 15])
        }
      }
      run(s, 10)
      const room = UNITS[kind].body + UNITS[by].body - 0.05
      for (const e of men) expect(gap(e, figure), kind).toBeGreaterThan(room)
    }
  })

  it('dvě na sobě zůstanou, kde jsou, a jdoucí kupec dojde', () => {
    const s = emptyGame(30)
    const pair = [neutral(s, 'trojanHorse', 15, 15), neutral(s, 'san', 15, 15)]
    const merchant = Object.assign(neutral(s, 'merchant', 10, 15), { path: [{ x: 20, y: 15 }] })
    run(s, 10)
    expect(pair.map((e) => [e.x, e.y])).toEqual([[15, 15], [15, 15]])
    expect(merchant.x).toBe(20)
  })

  it('vzbuzená saň se s ostatními rozestoupí jako každý', () => {
    const s = emptyGame(30)
    const all = [spawn(s, -1, 'san', 15, 15), spawn(s, -1, 'soldier', 15, 15)]
    run(s, 5)
    expect(all.every((e) => e.x !== 15 || e.y !== 15)).toBe(true)
  })

  it('stavět se na ní nedá, ani když o ní hráč neví, stavitelé se jdou podívat', () => {
    const s = foggyGame('explored')
    const figure = neutral(s, 'san', 20, 20)
    const man = spawn(s, 0, 'villager', 5, 30)
    run(s, 0.1)
    expect(canSee(s, 0, figure)).toBe(false)
    s.players[0].wood = 1000
    applyCommand(s, { type: 'build', player: 0, ids: [man.id], kind: 'house', gx: 20, gy: 20 })
    expect(s.entities.some((e) => e.kind === 'house')).toBe(false)
    expect(man.path.length).toBeGreaterThan(0)
    applyCommand(s, { type: 'buildLine', player: 0, ids: [man.id], kind: 'palisadeWall', gx: 18, gy: 20, tx: 22, ty: 20 })
    run(s, 5)
    expect(s.entities.filter((e) => e.kind === 'palisadeWall').map((e) => e.x)).toEqual([18, 19, 21, 22])
    expect([figure.x, figure.y]).toEqual([20, 20])
  })

  it('tornádo neodhodí ji ani obra, vojáka ano', () => {
    const s = emptyGame(30)
    for (const [e, moved] of [[neutral(s, 'san', 10, 10), false], [neutral(s, 'trojanHorse', 14, 10), false], [spawn(s, -1, 'giant', 18, 10), false], [spawn(s, -1, 'soldier', 22, 10), true]] as const) {
      const { x } = e
      toss(s, e, { x: x - 1, y: 10 }, 3)
      expect(e.x !== x, e.kind).toBe(moved)
    }
  })
})

describe('zvířata jako dřív', () => {
  it('kámen i zbloudilá střela zvíře zraní', () => {
    const s = emptyGame(30)
    const beasts = [spawn(s, -1, 'sheep', 15, 10), spawn(s, -1, 'deer', 15.3, 10)]
    applyCommand(s, { type: 'attackGround', ids: [spawn(s, 0, 'mangonel', 10, 10).id], tx: 15, ty: 10 })
    run(s, 4)
    expect(beasts.every((e) => e.hp <= 0)).toBe(true)
  })
})
