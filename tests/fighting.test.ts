import { describe, expect, it } from 'vitest'
import { UNITS, UnitKind } from '@shared/data/units'
import { BUILDINGS } from '@shared/data/buildings'
import { damageTo } from '@shared/sim/combat'
import { roll } from '@shared/sim/rng'
import { Entity, GameState, addPlayer, createState, entityById, footprintDist, spawn } from '@shared/sim/state'
import { unitDef } from '@shared/sim/stats'
import { applyCommand, step } from '@shared/sim/step'
import { emptyGame, run } from './helpers'

const hit = (by: UnitKind, on: Parameters<typeof spawn>[2]): number => damageTo(spawn(emptyGame(), 1, on, 9, 9), UNITS[by].attack!)
const attack = (s: GameState, by: Entity[], on: Entity): void =>
  applyCommand(s, { type: 'attack', ids: by.map((e) => e.id), targetId: on.id })
/** Terč: mnich se nebrání. */
const dummy = (s: GameState, owner: number, x: number, y: number): Entity => {
  const e = spawn(s, owner, 'monk', x, y)
  e.hp = e.maxHp = 1000
  return e
}

describe('V-01: poškození podle tříd', () => {
  it('bonus se přičte za každou třídu a brnění třídy ho sníží', () => {
    expect(hit('spearman', 'knight')).toBe(1 + 15)
    expect(hit('skirmisher', 'archer')).toBe(2 + 3)
    expect(hit('archer', 'knight')).toBe(2)
    expect(hit('batteringRam', 'townCenter')).toBe(150)
    expect(hit('spearman', 'cataphract')).toBe(1 + 15 - UNITS.cataphract.classArmor!.cavalry!)
  })

  it('aspoň jedno zdraví ubere vždy', () => {
    expect(hit('archer', 'castle')).toBe(1)
  })

  it('kopiníci porazí stejně drahé rytíře, rytíři lučištníky', () => {
    const duel = (a: UnitKind, n: number, b: UnitKind, m: number): number => {
      const s = emptyGame(40)
      for (const p of s.players) p.age = 'castle'
      const one = Array.from({ length: n }, (_, i) => spawn(s, 0, a, 12, 10 + i))
      const two = Array.from({ length: m }, (_, i) => spawn(s, 1, b, 17, 10 + i))
      applyCommand(s, { type: 'attackMove', ids: one.map((e) => e.id), tx: 17, ty: 14 })
      applyCommand(s, { type: 'attackMove', ids: two.map((e) => e.id), tx: 12, ty: 14 })
      run(s, 60)
      return s.entities.filter((e) => e.owner === 0).length - s.entities.filter((e) => e.owner === 1).length
    }
    expect(duel('spearman', 10, 'knight', 4)).toBeGreaterThan(0)
    expect(duel('knight', 5, 'archer', 9)).toBeGreaterThan(0)
  })
})

describe('V-02: střely', () => {
  it('náhoda je součást stavu, stejný začátek dá stejný boj', () => {
    const fight = (seed: number) => {
      const s = createState(emptyGame(30).map, seed)
      addPlayer(s)
      addPlayer(s)
      for (let i = 0; i < 6; i++) {
        spawn(s, 0, 'archer', 8, 8 + i)
        spawn(s, 1, 'handCannoneer', 13, 8 + i)
      }
      run(s, 8)
      return JSON.stringify(s.entities.map((e) => [e.id, e.hp, e.x]))
    }
    expect(fight(5)).toBe(fight(5))
    expect(fight(5)).not.toBe(fight(6))
    const a = { rng: 3 }
    expect([roll(a), roll(a)]).not.toEqual([roll({ rng: 3 }), roll({ rng: 3 })])
  })

  it('přesnost: kušník trefí vždy, ruční dělo asi v 65 %', () => {
    const hits = (kind: UnitKind): number => {
      const s = emptyGame()
      const a = spawn(s, 0, kind, 5, 5)
      const v = dummy(s, 1, 9, 5)
      v.hp = v.maxHp = 1e6
      attack(s, [a], v)
      run(s, 300)
      const one = damageTo(v, UNITS[kind].attack!)
      return (1e6 - v.hp) / one / (300 / UNITS[kind].attack!.reload)
    }
    expect(hits('crossbowman')).toBeGreaterThan(UNITS.crossbowman.attack!.accuracy === undefined ? 0.95 : UNITS.crossbowman.attack!.accuracy - 0.1)
    expect(Math.abs(hits('handCannoneer') - UNITS.handCannoneer.attack!.accuracy!)).toBeLessThan(0.1)
  })

  it('pohyblivému cíli šíp mine, s balistikou míří před něj', () => {
    const hurt = (ballistics: boolean): number => {
      const s = emptyGame(60)
      if (ballistics) s.players[0].techs.push('ballistics')
      const a = spawn(s, 0, 'crossbowman', 10, 10)
      const v = spawn(s, 1, 'knight', 13, 5)
      v.hp = v.maxHp = 1000
      applyCommand(s, { type: 'move', ids: [v.id], tx: 13, ty: 50 })
      attack(s, [a], v)
      run(s, 3)
      return 1000 - v.hp
    }
    expect(hurt(false)).toBe(0)
    expect(hurt(true)).toBeGreaterThan(0)
  })

  it('kámen katapultu zasáhne okolí a na kraji slábne, i vlastní', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'mangonel', 4, 10)
    const [mid, near, own, far] = [dummy(s, 1, 11, 10), dummy(s, 1, 11, 10.7), dummy(s, 0, 11.5, 10), dummy(s, 1, 14, 10)]
    attack(s, [m], mid)
    while (mid.hp === 1000) step(s, 0.05)
    const lost = [mid, near, own, far].map((e) => 1000 - e.hp)
    expect(lost[0]).toBeGreaterThan(lost[1])
    expect(lost[1]).toBeGreaterThan(0)
    expect(lost[2]).toBeGreaterThan(0)
    expect(lost[3]).toBe(0)
  })

  it('sám od sebe katapult do vlastních nestřílí, na rozkaz ano', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'mangonel', 4, 10)
    const foe = dummy(s, 1, 10, 10)
    for (const y of [9.6, 10.4]) dummy(s, 0, 10, y)
    run(s, 6)
    expect(foe.hp).toBe(1000)
    attack(s, [m], foe)
    run(s, 6)
    expect(foe.hp).toBeLessThan(1000)
  })

  it('šíp škorpionu projde řadou, další dostanou polovinu', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'scorpion', 4, 10)
    const row = [dummy(s, 1, 8, 10), dummy(s, 1, 9.5, 10), dummy(s, 1, 9, 13)]
    attack(s, [m], row[0])
    while (row[0].hp === 1000) step(s, 0.05)
    const [a, b, c] = row.map((e) => 1000 - e.hp)
    expect([b, c]).toEqual([a / 2, 0])
  })
})

describe('V-03: minimální dosah a stroje', () => {
  it('katapult ustoupí od nepřítele, který je moc blízko, a pak střílí', () => {
    const s = emptyGame()
    const a = spawn(s, 0, 'mangonel', 10, 10)
    const v = dummy(s, 1, 11, 10)
    attack(s, [a], v)
    run(s, 10)
    expect(footprintDist(v, a.x, a.y)).toBeGreaterThanOrEqual(UNITS.mangonel.attack!.minRange!)
    expect(v.hp).toBeLessThan(1000)
  })

  it('beranidlo jde samo jen po budovách', () => {
    const s = emptyGame()
    const ram = spawn(s, 0, 'batteringRam', 10, 10)
    const v = dummy(s, 1, 11.2, 10)
    const house = spawn(s, 1, 'house', 13, 10)
    run(s, 4)
    expect(ram.target).toBe(house.id)
    run(s, 8)
    expect(house.hp).toBeLessThan(BUILDINGS.house.hp)
    expect(v.hp).toBe(1000)
  })

  it('trebuchet střílí jen rozložený a před cestou se složí', () => {
    const s = emptyGame(40)
    const t = spawn(s, 0, 'trebuchet', 5, 10)
    const house = spawn(s, 1, 'house', 15, 10)
    attack(s, [t], house)
    run(s, 0.5)
    expect([t.mode, s.shots.length]).toEqual(['unpacking', 0])
    run(s, UNITS.trebuchet.unpacked!.time)
    expect(t.mode).toBe('unpacked')
    applyCommand(s, { type: 'move', ids: [t.id], tx: 5, ty: 38 })
    run(s, 1)
    expect([t.mode, t.y]).toEqual(['packing', 10])
    run(s, UNITS.trebuchet.unpacked!.time + 20)
    expect([t.mode, Math.round(t.y)]).toEqual(['packed', 38])
  })

  it('soupeření Brna a Prahy přidá jednotkám útok na obou stranách', () => {
    const s = createState(emptyGame().map)
    for (const c of ['brnane', 'prazaci', 'franks']) addPlayer(s, c)
    const lost = (on: number, by: number): number => {
      const v = dummy(s, on, 10, 10)
      const e = spawn(s, by, 'soldier', 11, 10)
      attack(s, [e], v)
      step(s, 0.05)
      const n = 1000 - v.hp
      for (const id of [v.id, e.id]) entityById(s, id)!.hp = 0
      step(s, 0.05)
      s.over = false
      for (const p of s.players) p.out = false
      return n
    }
    const base = unitDef(s.players[2], 'soldier').attack!.damage
    expect([lost(0, 1), lost(1, 0), lost(2, 0)]).toEqual([base + 1, base + 1, base])
  })
})
