import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { MARK_AHEAD, STORM } from '@shared/data/nature'
import { Difficulty, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { defend, launch, threats } from '@shared/sim/ai/army'
import { View, look } from '@shared/sim/ai/view'
import { NatureEvent, eventsFor, startEvent, startNature } from '@shared/sim/nature'
import { startFog } from '@shared/sim/sight'
import { Entity, GameState, Vec, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { freeGame, putResource } from './helpers'

const settingsOf = (bot: Difficulty, nature: 'off' | 'high' = 'high') => {
  const set = defaultSettings()
  return { ...set, nature, players: [{ ...set.players[0], bot }, { ...set.players[0], bot: null }] }
}

/** Počítač má Town Center vlevo nahoře, soupeř vpravo. Příroda sama nic neplánuje, události spouští test. */
function game(): GameState {
  const s = freeGame(2, 60)
  startNature(s, settingsOf('hard'), 1)
  s.nature!.nextAt = Infinity
  Object.assign(s.players[0], { food: 0, wood: 0, gold: 0, stone: 0 })
  return s
}

function play(s: GameState, bot: Difficulty, seconds: number, each?: () => void): Command[] {
  const settings = settingsOf(bot)
  const sent: Command[] = []
  for (let i = 0; i < seconds * SIM_HZ; i++) {
    runBots(s, settings, (c) => {
      sent.push(c)
      applyCommand(s, c)
    })
    step(s, SIM_DT)
    each?.()
  }
  return sent
}

/** Bouřka nad základnou počítače, blesk uhodí na `at` přesně za 3 s. */
function threaten(s: GameState, at: Vec): NatureEvent {
  const ev = startEvent(s, 'storm', 0)!
  // vlastní blesky by jinak přišly v násobcích čtvrtiny bouřky
  Object.assign(ev, { on: s.tick - 1, until: s.tick - 1 + 45 * SIM_HZ, marks: [{ ...at, at: s.tick + MARK_AHEAD * SIM_HZ }] })
  return ev
}

describe('počítač uhýbá blesku', () => {
  const AT = { x: 11, y: 9 }

  /** Dva dřevorubci a dva vojáci stojí tam, kam za chvíli uhodí. Vojáci už jsou tam, kde se vojsko schází. */
  function camp(): { s: GameState; men: Entity[]; troops: Entity[] } {
    const s = game()
    spawn(s, 0, 'lumberCamp', 8, 12)
    for (let y = 6; y <= 12; y++) putResource(s.map, 12, y, 'wood', 900)
    const men = [spawn(s, 0, 'villager', 11, 9), spawn(s, 0, 'villager', 11, 8)]
    men.forEach((m, i) => applyCommand(s, { type: 'gather', ids: [m.id], gx: 12, gy: 9 - i }))
    const troops = [spawn(s, 0, 'soldier', 10, 9), spawn(s, 0, 'soldier', 11, 10)]
    return { s, men, troops }
  }

  it.each([
    ['beginner', false, false],
    ['easy', false, false],
    ['medium', true, false],
    ['hard', true, true],
  ] as const)('%s: vesničané uhnou %s, vojáci %s', (bot, workers, soldiers) => {
    const { s, men, troops } = camp()
    threaten(s, AT)
    play(s, bot, MARK_AHEAD)
    expect(men.map((e) => e.hp === e.maxHp)).toEqual([workers, workers])
    expect(troops.map((e) => e.hp === e.maxHp)).toEqual([soldiers, soldiers])
  })

  it.each(['medium', 'hard'] as const)('%s: po ráně se každý vrátí k tomu, co dělal', (bot) => {
    const { s, men, troops } = camp()
    applyCommand(s, { type: 'attackMove', ids: [troops[0].id], tx: 50, ty: 50 })
    Object.assign(troops[0], { x: 11, y: 9 })
    threaten(s, AT)
    // dokud neuhodí, nikdo se do kruhu nevrátí
    const back: number[] = []
    play(s, bot, MARK_AHEAD - 0.1, () => {
      for (const m of men) if (s.tick > 2 * SIM_HZ && Math.hypot(m.x - AT.x, m.y - AT.y) <= STORM.reach) back.push(s.tick)
    })
    expect(back).toEqual([])
    play(s, bot, 2)
    expect(men.map((m) => [m.task, m.gather && [m.gather.gx, m.gather.gy]])).toEqual([['gather', [12, 9]], ['gather', [12, 8]]])
    expect(troops[0]).toMatchObject({ task: 'attackMove', dest: { x: 50, y: 50 } })
  })

  it('nikdo neuhýbá blesku, který je jen na pohled, ani tomu, který už uhodil', () => {
    for (const past of [false, true]) {
      const { s, men } = camp()
      const ev = threaten(s, AT)
      if (past) ev.marks![0].at = s.tick
      else ev.show = true
      const sent = play(s, 'hard', 2)
      expect(sent.filter((c) => c.type === 'move' && c.ids.some((id) => men.some((m) => m.id === id)))).toEqual([])
    }
  })

  it('ví jen to, co by viděl člověk: cizí bouřka v mlze a blesk před varováním ho nezajímají', () => {
    const { s } = camp()
    const ev = threaten(s, AT)
    ev.marks![0].at = s.tick + (MARK_AHEAD + 5) * SIM_HZ
    const moves = (): Command[] => play(s, 'hard', 2).filter((c) => c.type === 'move')
    expect(moves()).toEqual([]) // klient o něm ještě neví
    startFog(s, 'hidden')
    Object.assign(ev, { targets: [1], at: { x: 50, y: 30 }, radius: 3 })
    ev.marks![0].at = s.tick + MARK_AHEAD * SIM_HZ
    expect(eventsFor(s, 0)[0].marks).toBeUndefined()
    expect(moves()).toEqual([]) // kde bouřka je, mu nikdo neřekl
  })
})

describe('počítač hasí', () => {
  /** Devět dřevorubců a kus od nich dva domy, do kterých právě uhodilo. */
  function blaze(wood: number): { s: GameState; men: Entity[]; houses: Entity[] } {
    const s = game()
    s.players[0].wood = wood
    spawn(s, 0, 'lumberCamp', 8, 14)
    const men = Array.from({ length: 9 }, (_, i) => {
      putResource(s.map, 12, 6 + i, 'wood', 900)
      const m = spawn(s, 0, 'villager', 11, 6 + i)
      applyCommand(s, { type: 'gather', ids: [m.id], gx: 12, gy: 6 + i })
      return m
    })
    const houses = [spawn(s, 0, 'house', 8, 7), spawn(s, 0, 'house', 8, 10)]
    const ev = startEvent(s, 'storm', 0)!
    Object.assign(ev, { on: s.tick - 1, until: s.tick + 2, marks: houses.map(({ x, y }) => ({ x, y, at: s.tick + 1 })) })
    step(s, SIM_DT)
    return { s, men, houses }
  }

  it.each(['beginner', 'easy', 'medium', 'hard'] as const)('%s: každý hořící dům začnou do 5 s opravovat dva a pak jdou zpátky do práce', (bot) => {
    const { s, men, houses } = blaze(200)
    for (const h of houses) expect(h.burnUntil).toBeGreaterThan(s.tick)
    const most = houses.map(() => 0)
    const at = (h: Entity): number => men.filter((m) => m.site === h.id).length
    play(s, bot, 5, () => houses.forEach((h, i) => (most[i] = Math.max(most[i], at(h)))))
    expect(houses.map((h) => h.burnUntil)).toEqual([0, 0])
    expect(most).toEqual([2, 2])
    const menders = men.filter((m) => houses.some((h) => h.id === m.site))
    const jobs = new Map<Entity, unknown>() // co kdo dělal hned po opravě
    play(s, bot, 40, () => {
      for (const m of menders) if (!jobs.has(m) && !houses.some((h) => h.id === m.site)) jobs.set(m, m.gather && [m.gather.gx, m.gather.gy])
    })
    expect(houses.map((h) => h.hp)).toEqual(houses.map((h) => h.maxHp))
    expect(menders.map((m) => jobs.get(m))).toEqual(menders.map((m) => [12, 6 + men.indexOf(m)]))
    expect(men.filter((m) => m.task === 'idle')).toEqual([])
  })

  it('oheň uhasí, i když na opravu nemá, a nikdo nezůstane stát', () => {
    const { s, men, houses } = blaze(0)
    s.entities.find((e) => e.kind === 'lumberCamp')!.hp = 0 // dřevo není kam odnést
    play(s, 'easy', 5)
    expect(houses.map((h) => h.burnUntil)).toEqual([0, 0])
    play(s, 'easy', 1)
    expect(men.map((m) => m.task)).toEqual(men.map(() => 'gather'))
  })
})

describe('počítač a nepřátelé bez hráče', () => {
  const eyes = (s: GameState, nature = true): View => look(s, 0, 'hard', () => {}, 'balanced', 'arabia', nature)
  /** Vojsko, které stojí doma. */
  const troop = (s: GameState, n: number): Entity[] => Array.from({ length: n }, (_, i) => spawn(s, 0, 'soldier', 7 + (i % 4), 6 + (i >> 2)))

  it('nájezdníci u základny jsou hrozba a vojsko je pobije, neutrál není ve foes ani wild', () => {
    const s = game()
    const raiders = [spawn(s, -1, 'soldier', 10, 3), spawn(s, -1, 'soldier', 10, 4)]
    const horse = spawn(s, -1, 'trojanHorse', 9, 9)
    const pilgrim = spawn(s, -1, 'villager', 9, 8)
    horse.neutral = pilgrim.neutral = true
    troop(s, 8)
    const v = eyes(s)
    expect(v.wild).toEqual(raiders)
    expect(threats(v)).toEqual(raiders)
    expect(v.foes.map((f) => f.owner)).toEqual([1])
    play(s, 'hard', 20)
    expect(s.entities.filter((e) => raiders.includes(e))).toEqual([])
    expect(s.entities).toContain(horse)
    expect(horse.hp).toBe(horse.maxHp)
  })

  it('útočná vlna na ně nemíří a přes mapu na ně nikdo nejde', () => {
    const s = game()
    s.tick = 20 * 60 * SIM_HZ
    const camp = [0, 1, 2].map((i) => spawn(s, -1, 'soldier', 30, 28 + i))
    spawn(s, 0, 'villager', 28, 28) // sám daleko od všech budov
    troop(s, 24)
    const v = eyes(s)
    expect(v.wild).toEqual(camp)
    const sent: Command[] = []
    defend({ ...v, send: (c) => sent.push(c) }, threats(v))
    expect(sent).toEqual([])
    launch({ ...v, send: (c) => sent.push(c) })
    expect(v.mem.waves.map((w) => w.foe)).toEqual([1])
  })

  it('při velkém nájezdu se vesničané schovají stejně jako před cizím vojskem', () => {
    for (const owner of [-1, 1]) {
      const s = game()
      for (let i = 0; i < 16; i++) spawn(s, owner, 'soldier', 12 + (i >> 3), 2 + (i % 8))
      for (let i = 0; i < 6; i++) spawn(s, 0, 'villager', 3 + i, 7)
      const sent = play(s, 'hard', 1.1)
      expect([owner, sent.some((c) => c.type === 'garrison')]).toEqual([owner, true])
    }
  })

  it('z vlků je hrozba jen smečka z události a ten, kdo zrovna kouše', () => {
    const s = game()
    const wolf = spawn(s, -1, 'wolf', 9, 9)
    const other = spawn(s, -1, 'wolf', 40, 40)
    expect(eyes(s).wild).toEqual([])
    wolf.act = 'fight'
    expect(eyes(s).wild).toEqual([wolf])
    expect(eyes(s, false).wild).toEqual([]) // bez přírody jsou vlci zvěř jako dřív
    wolf.act = 'idle'
    const ev = startEvent(s, 'pack', 0, { at: { x: 12, y: 9 }, radius: 4, path: [{ x: 30, y: 9 }, { x: 12, y: 9 }], to: { x: 30, y: 30 } })!
    ev.on = s.tick
    expect(eyes(s).wild).toEqual([wolf])
    expect(threats(eyes(s))).toEqual([wolf])
    expect(eyes(s).wild).not.toContain(other)
  })
})
