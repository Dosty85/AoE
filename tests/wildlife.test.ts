import { describe, expect, it } from 'vitest'
import { MAPS, MapSize, MapType, defaultSettings } from '@shared/match'
import { ANIMAL_KINDS } from '@shared/data/animals'
import { WOLVES } from '@shared/data/maps'
import { Entity, GameState, isAnimal, popUsed, spawn } from '@shared/sim/state'
import { createMatch } from '@shared/sim/setup'
import { applyCommand, siteFree, step } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { economyOf } from '@shared/sim/stats'
import { labelRegions } from '@shared/sim/pathfinding'
import { authorize } from '../server/src/authorize'
import { emptyGame, run } from './helpers'

function meadow(): GameState {
  const s = emptyGame(40)
  spawn(s, 0, 'townCenter', 4, 4)
  spawn(s, 1, 'townCenter', 36, 36)
  return s
}
const has = (s: GameState, e: Entity): boolean => s.entities.includes(e)
const hunt = (s: GameState, men: Entity[], prey: Entity): void => applyCommand(s, { type: 'attack', ids: men.map((e) => e.id), targetId: prey.id })

describe('ovce', () => {
  it('připadne prvnímu, kdo ji najde, chodí za ním a u Town Center zůstane', () => {
    const s = meadow()
    const sheep = spawn(s, -1, 'sheep', 20, 20)
    run(s, 1)
    expect(sheep.owner).toBe(-1)
    const scout = spawn(s, 0, 'scoutCavalry', 17, 20)
    run(s, 1)
    expect(sheep.owner).toBe(0)
    applyCommand(s, { type: 'move', ids: [scout.id], tx: 7, ty: 7 })
    run(s, 14)
    expect(Math.hypot(sheep.x - 4, sheep.y - 4)).toBeLessThan(7)
    expect(sheep.task).toBe('idle')
    applyCommand(s, { type: 'move', ids: [sheep.id], tx: 4, ty: 9 })
    run(s, 5)
    expect(Math.hypot(sheep.x - 4, sheep.y - 9)).toBeLessThan(1)
  })

  it('cizí ji odvede, jen když u ní majitel není', () => {
    const s = meadow()
    const sheep = spawn(s, 0, 'sheep', 20, 20)
    const guard = spawn(s, 0, 'villager', 21, 20)
    spawn(s, 1, 'villager', 18, 20)
    run(s, 2)
    expect(sheep.owner).toBe(0)
    applyCommand(s, { type: 'move', ids: [guard.id], tx: 32, ty: 20 })
    run(s, 5)
    expect(sheep.owner).toBe(1)
  })

  it('nepočítá se do populace, vojáci ani věže na ni neútočí a neschová se', () => {
    const s = meadow()
    const sheep = spawn(s, 0, 'sheep', 20, 20)
    spawn(s, 0, 'villager', 20, 22)
    spawn(s, 1, 'watchTower', 17, 20)
    const tc = s.entities[0]
    expect(popUsed(s, 0)).toBe(1)
    applyCommand(s, { type: 'garrison', ids: [sheep.id], targetId: tc.id })
    expect(sheep.task).toBe('idle')
    run(s, 1)
    expect(sheep.hp).toBe(sheep.maxHp)
  })

  it('vesničan vlastní ovci zabije a sní, i přes server', () => {
    const s = meadow()
    const sheep = spawn(s, 0, 'sheep', 9, 4)
    const v = spawn(s, 0, 'villager', 8, 5)
    const cmd = authorize(s, { type: 'attack', ids: [v.id], targetId: sheep.id }, 0)!
    expect(cmd).not.toBe(null)
    applyCommand(s, cmd)
    const { food } = s.players[0]
    run(s, 40)
    expect(s.players[0].food).toBeGreaterThanOrEqual(food + 20)
    run(s, 110)
    expect(has(s, sheep)).toBe(false)
    const got = s.players[0].food - food
    expect(got).toBeGreaterThan(50)
    expect(got).toBeLessThanOrEqual(100)
    expect(v.task).toBe('idle')
  })

  it('po dojedené ovci si vezme další vlastní, cizí a divočinu ne', () => {
    const s = meadow()
    const [a, b] = [spawn(s, 0, 'sheep', 9, 4), spawn(s, 0, 'sheep', 9, 6)]
    const deer = spawn(s, -1, 'deer', 12, 6)
    const men = [0, 1, 2, 3].map((i) => spawn(s, 0, 'villager', 8, 3 + i))
    hunt(s, men, a)
    run(s, 150)
    expect([has(s, a), has(s, b), has(s, deer)]).toEqual([false, false, true])
  })
})

describe('lov', () => {
  it('srna utíká před vojákem, před vesničanem až po zásahu', () => {
    const s = meadow()
    const deer = spawn(s, -1, 'deer', 20, 20)
    spawn(s, 0, 'villager', 18, 20)
    run(s, 2)
    expect([deer.x, deer.y]).toEqual([20, 20])
    spawn(s, 0, 'soldier', 22, 20)
    run(s, 2)
    expect(Math.hypot(deer.x - 22, deer.y - 20)).toBeGreaterThan(3.5)
  })

  it('vesničan srnu složí lukem a odnese maso', () => {
    const s = meadow()
    const deer = spawn(s, -1, 'deer', 12, 5)
    const v = spawn(s, 0, 'villager', 8, 5)
    const { food } = s.players[0]
    hunt(s, [v], deer)
    run(s, 50)
    expect(deer.hp).toBe(0)
    expect(s.players[0].food).toBeGreaterThan(food)
  })

  it('kanec sám nezaútočí, osamělého vesničana ale zabije a na pět nestačí', () => {
    const s = meadow()
    const boar = spawn(s, -1, 'boar', 14, 6)
    const v = spawn(s, 0, 'villager', 12, 6)
    run(s, 3)
    expect(v.hp).toBe(v.maxHp)
    hunt(s, [v], boar)
    run(s, 15)
    expect([has(s, v), boar.hp > 0]).toEqual([false, true])
    const men = [0, 1, 2, 3, 4, 5].map((i) => spawn(s, 0, 'villager', 9, 3 + i))
    hunt(s, men, boar)
    run(s, 15)
    expect(boar.hp).toBe(0)
    expect(men.filter((e) => has(s, e)).length).toBeGreaterThanOrEqual(5)
  })

  it('zdechlina se kazí a nakonec zmizí, stavbě nepřekáží', () => {
    const s = meadow()
    const deer = spawn(s, -1, 'deer', 20, 20)
    deer.hp = 0
    run(s, 0.1)
    expect(siteFree(s, 0, 'house', 20, 20)).toBe(true)
    run(s, 40)
    expect(deer.food).toBeCloseTo(130, 0)
    run(s, 540)
    expect(has(s, deer)).toBe(false)
  })
})

describe('vlci', () => {
  it('zaútočí jen zblízka a celá smečka, zahnaní se vrátí', () => {
    const s = meadow()
    const pack = [spawn(s, -1, 'wolf', 20, 20), spawn(s, -1, 'wolf', 21, 20)]
    const v = spawn(s, 0, 'villager', 13, 20)
    run(s, 3)
    expect(pack.map((w) => w.target)).toEqual([null, null])
    applyCommand(s, { type: 'move', ids: [v.id], tx: 16, ty: 20 })
    run(s, 2.5)
    expect(pack.map((w) => w.target)).toEqual([v.id, v.id])
    applyCommand(s, { type: 'garrison', ids: [v.id], targetId: s.entities[0].id })
    v.hp = 500
    run(s, 30)
    for (const w of pack) expect(Math.hypot(w.x - 20, w.y - 20)).toBeLessThan(5)
  })

  it('voják vlky přemůže a nic po nich nezbude', () => {
    const s = meadow()
    const wolf = spawn(s, -1, 'wolf', 20, 20)
    const man = spawn(s, 0, 'soldier', 18, 20)
    run(s, 15)
    expect([has(s, wolf), has(s, man)]).toEqual([false, true])
  })
})

it('kámen katapultu zraní i zvířata a nic se nerozbije', () => {
  const s = meadow()
  const deer = spawn(s, -1, 'deer', 20, 20)
  const foe = spawn(s, 1, 'house', 20, 22)
  const m = spawn(s, 0, 'mangonel', 14, 22)
  applyCommand(s, { type: 'attack', ids: [m.id], targetId: foe.id })
  run(s, 40)
  expect(has(s, foe)).toBe(false)
  expect(Number.isFinite(deer.x)).toBe(true)
})

it('národy: Britoni berou rychleji ovce, Mongolové úlovek a bobule nikdo z nich', () => {
  const s = meadow()
  const rate = (civ: string) => economyOf({ ...s.players[0], civ, techs: [] }).gather
  const plain = rate('')
  expect(rate('britons').sheep / plain.sheep).toBeCloseTo(1.15)
  expect(rate('mongols').hunt / plain.hunt).toBeCloseTo(1.4)
  expect(rate('franks').berries / plain.berries).toBeCloseTo(1.05)
  expect([rate('britons').berries, rate('mongols').berries]).toEqual([plain.berries, plain.berries])
})

it('klient vidí totéž co server: majitele, zabití i zbývající maso', () => {
  const [s, view] = [meadow(), emptyGame(40)]
  const [enc, dec] = [new SnapshotEncoder(1), new SnapshotDecoder(1)]
  const sheep = spawn(s, 0, 'sheep', 9, 4)
  spawn(s, -1, 'boar', 20, 20)
  spawn(s, -1, 'turkey', 25, 20)
  hunt(s, [spawn(s, 0, 'villager', 8, 5)], sheep)
  for (let i = 0; i < 400; i++) {
    step(s, 0.05)
    dec.apply(view, JSON.parse(JSON.stringify(enc.encode(s))))
  }
  const look = (g: GameState) => g.entities.map((e) => [e.id, e.kind, e.owner, Math.ceil(e.hp), isAnimal(e.kind) ? Math.ceil(e.food / 10) : 0])
  expect(look(view)).toEqual(look(s))
  expect(view.entities.find((e) => e.id === sheep.id)).toMatchObject({ hp: 0, owner: -1 })
})

describe.each(Object.keys(MAPS) as MapType[])('zvířata na mapě %s', (mapType) => {
  it.each([60, 90, 120, 150, 180, 210] as MapSize[])('velikost %i: každý má totéž a dosažitelné, vlci jsou daleko', (size) => {
    for (const count of size < 120 ? [2, 3, 4] : [2, 3, 4, 6, 8])
      for (const seed of [5, 7922]) {
        if (mapType === 'blackForest' && size === 60 && count > 2) continue
        const base = defaultSettings()
        const s = createMatch({ ...base, mapType, size, seed, players: Array.from({ length: count }, () => base.players[0]) })
        const beasts = s.entities.filter((e) => isAnimal(e.kind))
        const { starts } = s.map
        const label = labelRegions(s.map)
        const near = (e: Entity): number => starts.map((p, i) => [Math.hypot(p.x - e.x, p.y - e.y), i]).sort((a, b) => a[0] - b[0])[0][1]
        const wolves = beasts.filter((e) => e.kind === 'wolf')
        const food = beasts.filter((e) => e.kind !== 'wolf')
        const lists = starts.map((p, i) => food.filter((e) => near(e) === i).map((e) => `${e.kind} ${Math.hypot(p.x - e.x, p.y - e.y).toFixed(3)}`).sort())
        for (const l of lists) expect(l, `${count} ${seed}`).toEqual(lists[0])
        expect(lists[0].filter((k) => /sheep|turkey/.test(k)).length, `${count} ${seed}`).toBeGreaterThanOrEqual(4)
        expect(lists[0].filter((k) => k.startsWith('boar')).length, `${count} ${seed}`).toBeGreaterThanOrEqual(1)
        expect(wolves.length).toBeLessThanOrEqual(WOLVES[mapType][size / 30 - 2] + 2)
        for (const w of wolves) for (const p of starts) expect(Math.hypot(p.x - w.x, p.y - w.y)).toBeGreaterThan(size * (count > 4 ? 0.2 : 0.3))
        for (const e of food) expect(label[e.y * size + e.x]).toBeGreaterThan(0)
      }
  })
})

it('zvířata se nedají cvičit a mají vlastní seznam', () => {
  const s = meadow()
  for (const kind of ANIMAL_KINDS) {
    applyCommand(s, { type: 'train', buildingId: s.entities[0].id, unit: kind })
    expect(s.entities[0].queue).toEqual([])
  }
})

describe('ovce u základny', () => {
  it('patří hráči hned od začátku, na každé mapě a oběma stejně', () => {
    for (const mapType of Object.keys(MAPS) as MapType[])
      for (const seed of [1, 2, 5]) {
        const s = createMatch({ ...defaultSettings(), mapType, seed })
        run(s, 1)
        const flock = [0, 1].map((o) => s.entities.filter((e) => e.owner === o && isAnimal(e.kind)).length)
        expect(flock[0], `${mapType} ${seed}`).toBeGreaterThanOrEqual(4)
        expect(flock[1]).toBe(flock[0])
      }
  })
})
