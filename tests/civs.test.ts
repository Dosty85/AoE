import { describe, expect, it } from 'vitest'
import { UNITS } from '@shared/data/units'
import { Entity, EntityKind, GameState, addPlayer, createState, spawn } from '@shared/sim/state'
import { unitDef } from '@shared/sim/stats'
import { buildBlock, trainBlock } from '@shared/sim/availability'
import { createMatch } from '@shared/sim/setup'
import { applyCommand, step } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { emptyGame, run } from './helpers'

/** Zápas dvou národů, kde mají oba Town Center, ať neskončí. */
function game(one: string, two: string, size = 40): GameState {
  const s = createState(emptyGame(size).map)
  for (const civ of [one, two]) {
    const p = addPlayer(s, civ)
    Object.assign(p, { wood: 9999, food: 9999, gold: 9999, stone: 9999, age: 'imperial' })
  }
  spawn(s, 0, 'townCenter', 3, 3)
  spawn(s, 1, 'townCenter', size - 4, size - 4)
  return s
}
/** Přeskočí čas těsně před danou sekundu zápasu. */
const skipTo = (s: GameState, second: number): void => void (s.tick = second * 20 - 1)
const put = (s: GameState, owner: number, kind: EntityKind, x: number, y: number): Entity => spawn(s, owner, kind, x, y)

describe('Brňané', () => {
  it('zvony každých jedenáct minut zrychlí na půl minuty práci, jen Brňanům', () => {
    const mined = (civ: string, at: number): number => {
      const s = game(civ, 'franks')
      const v = put(s, 0, 'villager', 9, 10)
      Object.assign(s.map.tiles[10 * 40 + 10], { resource: 'gold', amount: 500, blocked: true })
      applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 10 })
      run(s, 1)
      v.carry = 0
      skipTo(s, at)
      run(s, 2)
      return v.carry
    }
    const usual = mined('franks', 660)
    expect(mined('brnane', 660) / usual).toBeCloseTo(1.25, 1)
    expect(mined('brnane', 692)).toBeCloseTo(usual, 5)
    expect(mined('brnane', 1)).toBeCloseTo(usual, 5)
    const s = game('franks', 'brnane')
    skipTo(s, 660)
    run(s, 0.1)
    expect(s.news.map((n) => [n.kind, n.player])).toEqual([['bells', 1]])
  })

  it('kulička z orloje: sebere ji první vesničan, i cizí, jinak po půl minutě zmizí', () => {
    const s = game('brnane', 'franks')
    const clock = put(s, 0, 'orloj', 20, 20)
    skipTo(s, 660)
    step(s, 0.05)
    expect(s.items).toHaveLength(1)
    const [ball] = s.items
    expect(Math.abs(ball.x - clock.x)).toBeLessThanOrEqual(8)
    const v = put(s, 1, 'villager', 30, 10)
    applyCommand(s, { type: 'move', ids: [v.id], tx: ball.x, ty: ball.y })
    run(s, 12)
    expect([s.items, s.players[1].gold]).toEqual([[], 9999 + 111])
    skipTo(s, 1320)
    step(s, 0.05)
    expect(s.items).toHaveLength(1)
    v.hp = 0
    run(s, 31)
    expect(s.items).toEqual([])
  })

  it('orloj smí stát jen jeden a draci tři, i s frontou', () => {
    const s = game('brnane', 'franks')
    expect(buildBlock(s, 0, 'orloj')).toBe(null)
    expect(buildBlock(s, 1, 'orloj')).toEqual({ why: 'civ' })
    put(s, 0, 'orloj', 20, 20)
    expect(buildBlock(s, 0, 'orloj')).toEqual({ why: 'limit', max: 1 })
    const castle = put(s, 0, 'castle', 10, 20)
    expect(trainBlock(s, castle, 'brnoDragon')).toEqual({ why: 'tech', tech: 'dragonInTownHall' })
    s.players[0].techs.push('dragonInTownHall')
    put(s, 0, 'brnoDragon', 15, 15)
    for (let i = 0; i < 4; i++) applyCommand(s, { type: 'train', buildingId: castle.id, unit: 'brnoDragon' })
    expect(castle.queue).toHaveLength(2)
    expect(trainBlock(s, castle, 'brnoDragon')).toEqual({ why: 'limit', max: 3 })
  })

  it('drak se mimo boj léčí, šalina odveze šest pěších', () => {
    const s = game('brnane', 'franks')
    const dragon = put(s, 0, 'brnoDragon', 15, 15)
    dragon.hp = 100
    run(s, 10)
    expect(dragon.hp).toBeCloseTo(110, 0)
    const tram = put(s, 0, 'salina', 20, 10)
    const men = Array.from({ length: 8 }, (_, i) => put(s, 0, 'soldier', 16 + i, 12))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: tram.id })
    run(s, 4)
    expect(tram.garrison).toHaveLength(6)
  })

  it('rozkopaný štatl zpomalí nepřátele kolem Town Center a hradu', () => {
    const walked = (tech: boolean, owner: number): number => {
      const s = game('brnane', 'franks')
      if (tech) s.players[0].techs.push('dugUpTown')
      const v = put(s, owner, 'monk', 6, 5)
      applyCommand(s, { type: 'move', ids: [v.id], tx: 6, ty: 30 })
      run(s, 1)
      return v.y - 5
    }
    expect(walked(true, 1) / walked(false, 1)).toBeCloseTo(0.85, 1)
    expect(walked(true, 0)).toBeCloseTo(walked(false, 0), 5)
  })
})

describe('Pražáci', () => {
  it('turisté platí zlato nejvýš z pěti památek, trdelník přidá polovinu', () => {
    const s = game('prazaci', 'franks')
    const p = s.players[0]
    for (let i = 0; i < 6; i++) put(s, 0, 'monastery', 5 + 5 * i, 20)
    p.gold = 0
    run(s, 60)
    expect(p.gold).toBe(75)
    p.techs.push('trdelnik')
    p.gold = 0
    run(s, 60)
    expect(p.gold).toBeCloseTo(112.5)
  })

  it('s novým věkem přijdou dva vesničané', () => {
    const s = game('prazaci', 'franks')
    s.players[0].age = 'dark'
    put(s, 0, 'mill', 12, 5)
    put(s, 0, 'barracks', 12, 12)
    applyCommand(s, { type: 'research', buildingId: s.entities[0].id, tech: 'feudalAge' })
    run(s, 40)
    expect(s.entities.filter((e) => e.kind === 'villager' && e.owner === 0)).toHaveLength(2)
  })

  it('apoštolové na šest sekund zpomalí nepřátele, kteří nebojují', () => {
    const s = game('prazaci', 'franks')
    put(s, 0, 'orlojPraha', 20, 20)
    const v = put(s, 1, 'monk', 20, 22)
    const pace = (seconds: number): number => {
      const from = v.x
      run(s, seconds)
      return Math.abs(v.x - from)
    }
    applyCommand(s, { type: 'move', ids: [v.id], tx: 26, ty: 22 })
    skipTo(s, 600)
    const slow = pace(1)
    v.x = 20
    applyCommand(s, { type: 'move', ids: [v.id], tx: 26, ty: 22 })
    skipTo(s, 607)
    expect(slow / pace(1)).toBeCloseTo(0.5, 1)
    expect(s.news.map((n) => n.kind)).toContain('apostles')
  })

  it('defenestrátor vyhazuje schované z budovy, ale nikoho tím nezabije', () => {
    const s = game('prazaci', 'franks')
    const tower = put(s, 1, 'barracks', 20, 20)
    const men = [40, 5].map((hp) => Object.assign(put(s, 1, 'villager', 20, 22), { hp }))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: tower.id })
    run(s, 1)
    expect(tower.garrison).toHaveLength(2)
    const d = put(s, 0, 'defenestrator', 18, 20)
    applyCommand(s, { type: 'attack', ids: [d.id], targetId: tower.id })
    run(s, 2)
    expect([tower.garrison.length, men[0].hp]).toEqual([1, 30])
    run(s, 4)
    expect([tower.garrison.length, men[1].hp]).toEqual([0, 1])
  })

  it('Golema opraví vesničané za kámen', () => {
    const s = game('prazaci', 'franks')
    const golem = put(s, 0, 'golem', 15, 15)
    golem.hp = 170
    const v = put(s, 0, 'villager', 18, 15)
    applyCommand(s, { type: 'assist', ids: [v.id], buildingId: golem.id })
    run(s, 40)
    expect(golem.hp).toBe(golem.maxHp)
    expect(9999 - s.players[0].stone).toBeCloseTo(50, 0)
  })
})

describe('derby', () => {
  it('zápas ohlásí a za zbořený orloj soupeře je 111 zlata', () => {
    const s = game('brnane', 'prazaci')
    step(s, 0.05)
    expect(s.news.map((n) => n.kind)).toEqual(['derby'])
    const clock = put(s, 1, 'orlojPraha', 20, 20)
    clock.hp = 1
    const e = put(s, 0, 'soldier', 21, 20)
    applyCommand(s, { type: 'attack', ids: [e.id], targetId: clock.id })
    run(s, 0.2)
    expect(s.players[0].gold).toBe(9999 + 111)
    const own = put(s, 1, 'orlojPraha', 25, 25)
    applyCommand(s, { type: 'demolish', id: own.id })
    run(s, 0.2)
    expect(s.players[0].gold).toBe(9999 + 111)
  })

  it('drak proti Golemovi je vyrovnaný', () => {
    const s = game('brnane', 'prazaci')
    const [a, b] = [put(s, 0, 'brnoDragon', 20, 20), put(s, 1, 'golem', 21, 20)]
    applyCommand(s, { type: 'attack', ids: [a.id], targetId: b.id })
    run(s, 60)
    const left = Math.max(a.hp, 0) / UNITS.brnoDragon.hp + Math.max(b.hp, 0) / UNITS.golem.hp
    expect(left).toBeLessThan(0.3)
  })

  it('věci na zemi a zprávy dostane i klient', () => {
    const s = game('brnane', 'franks')
    put(s, 0, 'orloj', 20, 20)
    const [enc, dec, view] = [new SnapshotEncoder(1), new SnapshotDecoder(1), createState(emptyGame(40).map)]
    const sync = (): void => dec.apply(view, JSON.parse(JSON.stringify(enc.encode(s))))
    sync()
    skipTo(s, 660)
    step(s, 0.05)
    sync()
    expect(view.items).toEqual(s.items)
    expect(view.news.map((n) => n.kind)).toEqual(['bells', 'marble'])
    expect(enc.encode(s)).toEqual({ t: 'snap', tick: s.tick })
  })
})

describe('založení zápasu', () => {
  it('hráči mají své národy, Mayové začnou s vesničanem navíc a méně jídlem', () => {
    const s = createMatch({
      mapType: 'arabia',
      size: 48,
      seed: 3,
      players: ['mayans', 'franks'].map((civ, i) => ({ name: `H${i}`, color: i, civ })) as never,
    } as never)
    const men = [0, 1].map((o) => s.entities.filter((e) => e.owner === o && e.kind === 'villager').length)
    expect(men[0]).toBe(men[1] + 1)
    expect(s.players[1].food - s.players[0].food).toBe(50)
    expect(unitDef(s.players[1], 'villager').hp).toBe(25)
  })
})
