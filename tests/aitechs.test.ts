import { describe, expect, it } from 'vitest'
import { choice, rate } from '@shared/sim/ai/choice'
import { mainTarget } from '@shared/sim/ai/army'
import { runBots } from '@shared/sim/ai'
import { wishes } from '@shared/sim/ai/plan'
import { benefit, improve } from '@shared/sim/ai/progress'
import { look } from '@shared/sim/ai/view'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { defaultSettings } from '@shared/match'
import { Command } from '@shared/sim/step'
import { step } from '@shared/sim/step'
import { GameState, spawn } from '@shared/sim/state'
import { memoryOf } from '@shared/sim/ai/memory'
import { emptyGame, putResource } from './helpers'

/** Imperiální základna s vojskem, soupeř má samou pěchotu. */
function base(civ: string, stock = 6000): GameState {
  const s = emptyGame(60)
  spawn(s, 0, 'townCenter', 10, 10)
  spawn(s, 1, 'townCenter', 55, 55)
  Object.assign(s.players[0], { civ, age: 'imperial', stone: stock, food: stock, wood: stock, gold: stock })
  for (let x = 4; x < 16; x++) putResource(s.map, x, 2, 'gold', 5000)
  for (let i = 0; i < 16; i++) spawn(s, 0, 'villager', 6 + (i % 8), 6 + (i >> 3))
  for (const [i, k] of (['barracks', 'archeryRange', 'siegeWorkshop', 'castle'] as const).entries()) spawn(s, 0, k, 10 + i * 8, 24)
  for (let i = 0; i < 16; i++) spawn(s, 0, 'soldier', 14 + (i % 8), 14 + (i >> 3))
  for (let i = 0; i < 16; i++) spawn(s, 1, 'champion', 40 + (i % 8), 50 + (i >> 3))
  return s
}

const view = (s: GameState, send: (c: Command) => void = () => {}) => look(s, 0, 'hard', send)

describe('výzkum, který zpřístupní jednotky', () => {
  it('chemie má cenu i kvůli ručnicím a kanonům, kdo je nemá, tomu ne tolik', () => {
    const value = (civ: string): number => benefit(view(base(civ)), 'chemistry')
    expect(value('byzantines')).toBeGreaterThan(value('britons') + 200)
  })

  it('kvůli chemii postaví univerzitu, a když suroviny leží, vyzkoumá ji', () => {
    const s = base('byzantines')
    s.players[0].techs.push('up:manAtArms' as never)
    const university = (): boolean => wishes(view(s)).some((w) => w.cost.wood === 200 && !w.cost.gold && !w.cost.stone && !w.cost.food)
    expect(university()).toBe(true)
    spawn(s, 0, 'university', 24, 10)
    expect(university()).toBe(false)
  })

  it('bez přebytku kvůli chemii univerzitu nestaví', () => {
    const s = base('britons', 100)
    expect(wishes(view(s)).some((w) => w.cost.wood === 200 && !w.cost.gold && !w.cost.stone && !w.cost.food)).toBe(false)
  })

  it.each([['brnane', 'dragonInTownHall'], ['prazaci', 'shem']] as const)('%s s přebytkem surovin vyzkoumají, co odemkne jejich netvora', (civ, tech) => {
    const s = base(civ)
    s.entities = s.entities.filter((e) => e.owner !== 0 || (e.kind !== 'barracks' && e.kind !== 'archeryRange' && e.kind !== 'siegeWorkshop' && e.kind !== 'townCenter'))
    s.players[0].techs.push('conscription', 'hoardings')
    const done: string[] = s.players[0].techs
    for (let i = 0; i < 12; i++) improve(view(s, (c) => c.type === 'research' && done.push(c.tech)))?.run()
    expect(done).toContain(tech)
  })
})

describe('kanony', () => {
  it('s chemií je střídá s beranidly a ve vlně buší do Town Center', () => {
    const s = base('byzantines')
    s.players[0].techs.push('chemistry')
    const settings = defaultSettings({ players: ['hard', null].map((bot, i) => ({ name: `${i}`, civ: 'byzantines', color: i, bot: bot as 'hard' | null })) })
    const seen = new Set<string>()
    for (let i = 0; i < 90 * SIM_HZ; i++) {
      runBots(s, settings)
      step(s, SIM_DT)
      for (const e of s.entities) if (e.owner === 0) for (const q of e.queue) seen.add(q.kind)
    }
    expect([...seen]).toContain('bombardCannon')

    const t = base('byzantines')
    t.entities = t.entities.filter((e) => e.kind !== 'champion')
    const gun = spawn(t, 0, 'bombardCannon', 40, 40)
    memoryOf(t, 0).waves.push({ ids: [gun.id], foe: 1, phase: 'assault', stage: { x: 40, y: 40 }, since: 0 })
    spawn(t, 1, 'soldier', 44, 40)
    runBots(t, settings)
    expect(gun.target).toBe(mainTarget(view(t), 1)!.id)
  })
})

describe('volba jízdních střelců', () => {
  it('ví, že pomalejší pěšák jízdního střelce nedožene', () => {
    const s = base('mongols')
    const v = view(s)
    // za stejnou cenu vychází z bitev zhruba nastejno, dřív byl odhad poloviční
    expect(rate(v, 'mangudai') / rate(v, 'soldier')).toBeGreaterThan(0.8)
    expect(choice(v)).not.toBeNull()
  })
})
