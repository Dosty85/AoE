import { describe, expect, it } from 'vitest'
import { freshTally, scoreOf, Tally } from '@shared/sim/score'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { befriend, freeGame, putResource, run } from './helpers'

const total = (s: GameState, p: number): number => {
  run(s, 1)
  return s.scores[p].total
}
const kill = (s: GameState, e: Entity, by: number): void => {
  Object.assign(e, { hp: 0, hurtBy: by })
  run(s, 0.05)
}

describe('vzorec', () => {
  const of = (killValue: number, wood: number, map: number, techValue: number, builtValue: number, minutes: number) =>
    scoreOf({ ...freshTally(), killValue, gathered: { wood, food: 0, gold: 0, stone: 0 }, techValue, builtValue, worked: minutes * 60 } as Tally, map)

  it('dá přesně čísla z příkladů v zadání', () => {
    expect(of(9000, 14000, 55, 1200, 3000, 260)).toEqual({ combat: 1800, economy: 1400, activity: 1350, total: 4550 })
    expect(of(3000, 24000, 35, 5000, 6500, 480)).toEqual({ combat: 600, economy: 2400, activity: 2480, total: 5480 })
    expect(of(0, 14000, 20, 500, 3000, 260).total).toBe(2260)
    expect(of(0, 300, 6, 0, 0, 4).total).toBe(94)
  })
})

describe('boj', () => {
  it('zabitý rytíř je za 27, zbořené Town Center za 75, rozestavěná budova podle hotové části', () => {
    const s = freeGame(3)
    kill(s, spawn(s, 1, 'knight', 20, 20), 0)
    expect(total(s, 0)).toBe(27)
    kill(s, spawn(s, 1, 'house', 20, 25, 12.5), 0)
    expect(s.tallies[0].killValue).toBeLessThan(135 + 30)
    expect(s.tallies[1]).toMatchObject({ kills: 0, losses: 1, buildingsLost: 1 })
    const before = s.tallies[0].killValue
    kill(s, s.entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!, 0)
    expect((s.tallies[0].killValue - before) * 0.2).toBeCloseTo(75)
  })

  it('za vlastní, spojenecké a rozpuštěné jednotky poraženého nic není', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    kill(s, spawn(s, 0, 'knight', 20, 20), 0)
    kill(s, spawn(s, 1, 'knight', 20, 22), 0)
    const army = [0, 1, 2].map((i) => spawn(s, 2, 'knight', 20 + i, 25))
    army[0].hurtBy = 0 // kdysi ho někdo škrábl
    applyCommand(s, { type: 'resign', player: 2 })
    run(s, 0.2)
    expect(s.tallies.map((t) => t.killValue)).toEqual([0, 0, 0])
  })

  it('přetažení mnichem je jako zničení', () => {
    const s = freeGame()
    const [monk, victim] = [spawn(s, 0, 'monk', 15, 20), spawn(s, 1, 'villager', 20, 20)]
    applyCommand(s, { type: 'attack', ids: [monk.id], targetId: victim.id })
    run(s, 11)
    expect(victim.owner).toBe(0)
    expect([s.tallies[0].killValue, s.tallies[1].lostValue]).toEqual([50, 50])
  })
})

describe('ekonomika a aktivita', () => {
  it('sto donesených surovin je za 10, směna na tržišti a nesená surovina za nic', () => {
    const s = freeGame()
    putResource(s.map, 8, 3, 'gold', 1000)
    const v = spawn(s, 0, 'villager', 7, 3)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 8, gy: 3 })
    run(s, 60)
    const { gold } = s.tallies[0].gathered
    expect(gold).toBeGreaterThan(20)
    expect(s.players[0].gold).toBe(100 + gold)
    spawn(s, 0, 'market', 20, 20)
    applyCommand(s, { type: 'trade', player: 0, goods: 'wood', buy: false })
    expect(s.tallies[0].gathered).toEqual({ wood: 0, food: 0, gold, stone: 0 })
    run(s, 1)
    expect(s.scores[0].economy).toBe(Math.round(gold / 10))
  })

  it('tisíc rozkazů k přesunu nepřidá nečinnému nic, přebíhání za prací nejvýš pár vteřin', () => {
    const s = freeGame()
    const [lazy, runner] = [spawn(s, 0, 'villager', 20, 20), spawn(s, 1, 'villager', 20, 10)]
    putResource(s.map, 5, 35, 'wood')
    putResource(s.map, 35, 35, 'wood')
    for (let i = 0; i < 1000; i++) {
      applyCommand(s, { type: 'move', ids: [lazy.id], tx: 15 + (i % 2) * 10, ty: 20 })
      if (i % 20 === 0) applyCommand(s, { type: 'gather', ids: [runner.id], gx: i % 40 ? 5 : 35, gy: 35 })
      run(s, 0.05)
    }
    expect(s.tallies[0].worked).toBe(0)
    expect(s.tallies[1].worked).toBeLessThanOrEqual(15.1)
    expect(total(s, 0)).toBe(0)
  })

  it('postavit a zbořit dům desetkrát nevydělá', () => {
    const s = freeGame()
    const v = spawn(s, 0, 'villager', 20, 18)
    s.players[0].wood = 1000
    for (let i = 0; i < 10; i++) {
      applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 20, gy: 20 })
      const house = s.entities.at(-1)!
      expect(house.kind).toBe('house')
      while (house.buildLeft > 0) run(s, 0.5)
      applyCommand(s, { type: 'demolish', id: house.id })
      run(s, 0.1)
    }
    expect(s.tallies[0].built).toBe(10)
    expect(s.tallies[0].builtValue).toBe(0)
  })

  it('nový věk je za 100 a zapíše se, kdy přišel; zrušený výzkum za nic', () => {
    const s = freeGame()
    const hall = s.entities[0]
    for (const [i, k] of (['house', 'mill', 'barracks', 'lumberCamp'] as const).entries()) spawn(s, 0, k, 12 + i * 4, 12)
    s.players[0].food = 1000
    applyCommand(s, { type: 'research', buildingId: hall.id, tech: 'feudalAge' })
    applyCommand(s, { type: 'cancelTrain', buildingId: hall.id, index: 0 })
    expect(s.tallies[0].techValue).toBe(0)
    applyCommand(s, { type: 'research', buildingId: hall.id, tech: 'feudalAge' })
    const left = hall.queue[0].left
    run(s, left + 0.1)
    expect(s.tallies[0].techValue).toBe(500)
    expect(s.tallies[0].ages.feudal).toBeGreaterThan(0)
    expect(s.marks).toContainEqual({ tick: s.tallies[0].ages.feudal, kind: 'age', player: 0 })
    expect(total(s, 0)).toBe(100)
  })
})

describe('souhrn', () => {
  it('osa má vzorek po deseti sekundách a za 25 minut se vejde do 50 kB', () => {
    const s = freeGame(4)
    run(s, 25 * 60)
    s.timeline.forEach((t) => expect(t).toHaveLength(150))
    // skutečný zápas má větší čísla
    s.timeline = s.timeline.map((t) => t.map(() => [120, 85, 24310, 5480]))
    s.entities = s.entities.filter((e) => e.owner === 0)
    run(s, 0.1)
    expect(s.winners).toEqual([0])
    expect(s.summary).toMatchObject({ every: 10, players: [{ score: s.scores[0] }, {}, {}, {}] })
    expect(JSON.stringify(s.summary).length).toBeLessThan(50_000)
  })
})
