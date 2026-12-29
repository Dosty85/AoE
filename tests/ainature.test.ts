import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { MARK_AHEAD, STORM } from '@shared/data/nature'
import { Difficulty, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { defend, launch, leadWaves, threats } from '@shared/sim/ai/army'
import { dodge, mend } from '@shared/sim/ai/nature'
import { PROFILES } from '@shared/sim/ai/profile'
import { scout } from '@shared/sim/ai/scout'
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
function threaten(s: GameState, { x, y }: Vec): NatureEvent {
  const ev = startEvent(s, 'storm', 0)!
  // vlastní blesky by jinak přišly v násobcích čtvrtiny bouřky
  Object.assign(ev, { on: s.tick - 1, until: s.tick - 1 + 45 * SIM_HZ, marks: [{ x, y, at: s.tick + MARK_AHEAD * SIM_HZ }] })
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

  // počítač se rozhoduje po částech, blesk může uhodit před kteroukoli z nich
  const PHASES = [['medium', PROFILES.medium.think], ['hard', PROFILES.hard.think]] as const

  it.each(PHASES)('%s: po ráně se každý vrátí k tomu, co dělal, ať uhodí kdykoli', (bot, think) => {
    const strayed: string[] = []
    for (let phase = 0; phase < think; phase++) {
      const { s, men, troops } = camp()
      s.tick += phase
      applyCommand(s, { type: 'attackMove', ids: [troops[0].id], tx: 50, ty: 50 })
      Object.assign(troops[0], { x: 11, y: 9 })
      threaten(s, AT)
      const from = s.tick
      // dokud neuhodí, nikdo se do kruhu nevrátí
      play(s, bot, MARK_AHEAD - 0.1, () => {
        for (const m of men) if (s.tick - from > 2.4 * SIM_HZ && Math.hypot(m.x - AT.x, m.y - AT.y) <= STORM.reach) strayed.push(`${phase}: v kruhu`)
      })
      play(s, bot, 2)
      men.forEach((m, i) => {
        if (m.task !== 'gather' || m.gather?.gx !== 12 || m.gather.gy !== 9 - i) strayed.push(`${phase}: ${m.task} ${m.gather?.gx},${m.gather?.gy}`)
      })
      if (troops[0].task !== 'attackMove' || troops[0].dest?.x !== 50) strayed.push(`${phase}: voják ${troops[0].task}`)
    }
    expect(strayed).toEqual([])
  })

  it.each(PHASES)('%s: kdo uhnul od domu, který pak hoří, ten ho uhasí a vrátí se ke své práci', (bot, think) => {
    const strayed: string[] = []
    for (let phase = 0; phase < think; phase++) {
      const { s, men } = camp()
      s.tick += phase
      for (let y = 15; y <= 20; y++) {
        putResource(s.map, 4, y, 'gold', 900)
        applyCommand(s, { type: 'gather', ids: [spawn(s, 0, 'villager', 5, y).id], gx: 4, gy: y })
      }
      const house = spawn(s, 0, 'house', 10, 10)
      threaten(s, house)
      play(s, bot, MARK_AHEAD)
      if (!house.burnUntil) strayed.push(`${phase}: nehoří`)
      play(s, bot, 5)
      if (house.burnUntil) strayed.push(`${phase}: neuhašeno`)
      men.forEach((m, i) => {
        if (m.task !== 'gather' || m.gather?.gx !== 12 || m.gather.gy !== 9 - i) strayed.push(`${phase}: ${m.task} ${m.gather?.gx},${m.gather?.gy}`)
      })
    }
    expect(strayed).toEqual([])
  })

  it('zvěd ani vlna, kteří čekají u kruhu, svůj cíl nezavrhnou', () => {
    const { s, troops } = camp()
    s.map.starts = [{ x: 3, y: 3, turn: 0 }, { x: 56, y: 3, turn: 0 }]
    startFog(s, 'hidden')
    const goal = { x: 56, y: 3 }
    const { mem } = look(s, 0, 'hard', () => {})
    mem.scout = { id: troops[0].id, goal, since: s.tick - 10 * SIM_HZ }
    mem.dodging.set(troops[0].id, { until: s.tick + SIM_HZ, back: [] })
    scout(look(s, 0, 'hard', () => {}))
    expect(mem.scout).toMatchObject({ id: troops[0].id, goal })
    // vlna o soupeři ví jen z domu, hlavní budovu teprve hledá
    const house = spawn(s, 1, 'house', 40, 3)
    s.fog!.seen[3 * s.map.size + 40] |= 1
    mem.scout = null
    mem.waves = [{ ids: [troops[0].id], foe: 1, phase: 'assault', stage: { x: 11, y: 9 }, since: s.tick, search: goal }]
    const v = look(s, 0, 'hard', () => {})
    expect(v.foes).toEqual([house])
    leadWaves(v)
    expect(mem.tried).toEqual([])
    expect(mem.waves[0].search).toEqual(goal)
    mem.dodging.clear()
    leadWaves(look(s, 0, 'hard', () => {}))
    expect(mem.tried).toMatchObject([goal]) // kdo neuhýbá a stojí, ten už dál nedojde
  })

  it('nikdo neuhýbá blesku, který je jen na pohled, ani tomu, který už uhodil', () => {
    for (const kind of ['pravý', 'na pohled', 'uhozený']) {
      const { s, men } = camp()
      const ev = threaten(s, AT)
      if (kind === 'uhozený') ev.marks![0].at = s.tick
      if (kind === 'na pohled') ev.show = true
      const sent = play(s, 'hard', 2)
      const ran = sent.some((c) => c.type === 'move' && c.ids.some((id) => men.some((m) => m.id === id)))
      expect([kind, ran]).toEqual([kind, kind === 'pravý'])
    }
  })

  it('ví jen to, co by viděl člověk: cizí bouřka v mlze a blesk před varováním ho nezajímají', () => {
    const { s } = camp()
    const ev = threaten(s, AT)
    ev.marks![0].at = s.tick + (MARK_AHEAD + 5) * SIM_HZ
    const moves = (): number => play(s, 'hard', 2).filter((c) => c.type === 'move').length
    expect(moves()).toBe(0) // klient o něm ještě neví
    startFog(s, 'hidden')
    Object.assign(ev, { targets: [1], at: { x: 50, y: 30 }, radius: 3 })
    ev.marks![0].at = s.tick + MARK_AHEAD * SIM_HZ
    expect(eventsFor(s, 0)[0].marks).toBeUndefined()
    expect(moves()).toBe(0) // kde bouřka je, mu nikdo neřekl
    ev.targets = [0]
    ev.marks![0].at = s.tick + MARK_AHEAD * SIM_HZ
    expect(moves()).toBeGreaterThan(0) // stejný blesk, o kterém ví
  })
})

describe('počítač uhýbá tornádu', () => {
  /** Dva dřevorubci a dva vojáci stojí v dráze, trychtýř k nim dojde za `seconds`. */
  function camp(seconds: number): { s: GameState; men: Entity[]; troops: Entity[]; ev: NatureEvent } {
    const s = game()
    spawn(s, 0, 'lumberCamp', 8, 14)
    for (let y = 6; y <= 12; y++) putResource(s.map, 12, y, 'wood', 900)
    const men = [spawn(s, 0, 'villager', 11, 9), spawn(s, 0, 'villager', 11, 8)]
    men.forEach((m, i) => applyCommand(s, { type: 'gather', ids: [m.id], gx: 12, gy: 9 - i }))
    const troops = [spawn(s, 0, 'soldier', 11, 10), spawn(s, 0, 'soldier', 11, 7)]
    // shora dolů po sloupci 11
    const ev = startEvent(s, 'tornado', 0, { at: { x: 11, y: 9 }, radius: 1.5, path: [{ x: 11, y: 0 }, { x: 11, y: 59 }] })!
    ev.on = Math.round(s.tick + (seconds - 7 / 2.6) * SIM_HZ)
    ev.until = ev.on + 22 * SIM_HZ
    return { s, men, troops, ev }
  }

  it.each([
    ['beginner', false, false],
    ['easy', false, false],
    ['medium', true, false],
    ['hard', true, true],
  ] as const)('%s: vesničané uhnou %s, vojáci %s', (bot, workers, soldiers) => {
    const { s, men, troops } = camp(10)
    const hit = new Set<Entity>()
    play(s, bot, 14, () => [...men, ...troops].forEach((e) => e.stun > 0 && hit.add(e)))
    expect(men.map((e) => !hit.has(e))).toEqual([workers, workers])
    expect(troops.map((e) => !hit.has(e))).toEqual([soldiers, soldiers])
  })

  it.each([['medium', PROFILES.medium.think], ['hard', PROFILES.hard.think]] as const)('%s: uhne až těsně předem a hned po přechodu se vrátí ke své práci', (bot, think) => {
    const strayed: string[] = []
    for (let phase = 0; phase < think; phase++) {
      const { s, men } = camp(16)
      s.tick += phase
      const works = (when: string): void =>
        men.forEach((m) => {
          if (m.task !== 'gather' || m.gather?.gx !== 12) strayed.push(`${phase} ${when}: ${m.task} ${m.gather?.gx},${m.gather?.gy}`)
        })
      play(s, bot, 7)
      works('předem')
      play(s, bot, 14)
      works('potom')
      if (men.some((m) => m.hp < m.maxHp)) strayed.push(`${phase}: zasažen`)
    }
    expect(strayed).toEqual([])
  })

  it('kdo stojí v dráze za tornádem nebo mimo ni, ten nikam nejde', () => {
    const { s, men, ev } = camp(10)
    Object.assign(ev, { on: s.tick - 6 * SIM_HZ, until: s.tick + 16 * SIM_HZ }) // už je o 8 dlaždic dál
    const aside = spawn(s, 0, 'villager', 20, 40)
    const sent = play(s, 'hard', 3)
    expect(sent.filter((c) => c.type === 'move' && c.ids.some((id) => id === aside.id || men.some((m) => m.id === id)))).toEqual([])
  })

  it('o dráze, kterou nezná, neví', () => {
    const { s, ev } = camp(5)
    startFog(s, 'hidden')
    ev.targets = [1]
    ev.path!.forEach((p) => (p.x = 40))
    ev.at = { x: 40, y: 9 }
    spawn(s, 0, 'soldier', 40, 30)
    s.fog!.seen.fill(0)
    expect(eventsFor(s, 0)[0].path).toBeUndefined()
    dodge(look(s, 0, 'hard', () => {}))
    expect(look(s, 0, 'hard', () => {}).mem.dodging.size).toBe(0)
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

  it('k ohni nejde, kdo zrovna uhýbá nebo se běží schovat', () => {
    const { s, men, houses } = blaze(0)
    const { mem } = look(s, 0, 'hard', () => {})
    const near = [...men].sort((a, b) => Math.hypot(a.x - 8, a.y - 7) - Math.hypot(b.x - 8, b.y - 7))
    mem.dodging.set(near[0].id, { until: s.tick + SIM_HZ, back: [] })
    applyCommand(s, { type: 'garrison', ids: [near[1].id], targetId: s.entities.find((e) => e.kind === 'townCenter')!.id })
    mend(look(s, 0, 'hard', (c) => applyCommand(s, c)))
    expect(near[1].task).toBe('garrison')
    expect(near.slice(0, 2).some((m) => houses.some((h) => h.id === m.site))).toBe(false)
    for (const h of houses) expect(men.some((m) => m.site === h.id)).toBe(true) // jdou jiní
  })

  it('hasič, který uhýbá další ráně, se počítá, třetí za něj nejde', () => {
    const { s, men, houses } = blaze(0)
    const { mem } = look(s, 0, 'hard', () => {})
    for (const m of men.slice(0, 2)) mem.dodging.set(m.id, { until: s.tick + SIM_HZ, back: [{ type: 'assist', buildingId: houses[0].id }] })
    mend(look(s, 0, 'hard', (c) => applyCommand(s, c)))
    expect(men.filter((m) => m.site === houses[0].id)).toEqual([])
    expect(men.filter((m) => m.site === houses[1].id)).toHaveLength(2)
  })

  it('k domu, ke kterému se nedostane, nejde nikdo podruhé', () => {
    const { s, men, houses } = blaze(0)
    for (const h of houses) for (let y = h.y - 2; y <= h.y + 2; y++) for (let x = h.x - 2; x <= h.x + 2; x++) {
      if (Math.max(Math.abs(x - h.x), Math.abs(y - h.y)) > 1) s.map.tiles[y * s.map.size + x].blocked = true
    }
    const tries = play(s, 'hard', 20).flatMap((c) => (c.type === 'assist' && houses.some((h) => h.id === c.buildingId) ? c.ids.map((id) => `${id} ${c.buildingId}`) : []))
    expect(tries.length).toBeGreaterThan(0)
    expect(new Set(tries).size).toBe(tries.length)
    expect(men.filter((m) => m.task === 'idle')).toEqual([])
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
