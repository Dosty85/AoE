import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { BUILDINGS } from '@shared/data/buildings'
import { ALTAR, LAIR, MARK_AHEAD, STORM, SiteKind } from '@shared/data/nature'
import { Difficulty, Mood, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { defend, launch, leadWaves, threats } from '@shared/sim/ai/army'
import { findSite, unsafe } from '@shared/sim/ai/ground'
import { forecast } from '@shared/sim/ai/forecast'
import { fendOff, toll } from '@shared/sim/ai/giant'
import { tiptoe } from '@shared/sim/ai/legends'
import { dodge, mend } from '@shared/sim/ai/nature'
import { PROFILES } from '@shared/sim/ai/profile'
import { scout } from '@shared/sim/ai/scout'
import { protectWorkers } from '@shared/sim/ai/villagers'
import { memoryOf } from '@shared/sim/ai/memory'
import { View, look } from '@shared/sim/ai/view'
import { placeHorse } from '@shared/sim/legends/horse'
import { placeLair } from '@shared/sim/legends/lair'
import { Site } from '@shared/sim/legends/sites'
import { NatureEvent, eventsFor, startEvent, startNature } from '@shared/sim/nature'
import { startFog } from '@shared/sim/sight'
import { Entity, GameState, UnitKind, Vec, entityById, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { freeGame, putResource } from './helpers'

const settingsOf = (bot: Difficulty, nature: 'off' | 'high' = 'high') => {
  const set = defaultSettings()
  return { ...set, nature, legends: nature !== 'off', players: [{ ...set.players[0], bot }, { ...set.players[0], bot: null }] }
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

  it.each(['beginner', 'easy', 'medium', 'hard'] as const)('%s: tábor daleko od Town Center před nájezdníky i vlky ubrání', (bot) => {
    for (const kind of ['soldier', 'wolf'] as const) {
      const s = game()
      spawn(s, 0, 'lumberCamp', 3, 28)
      const raiders = [0, 1, 2].map((i) => spawn(s, -1, kind, 5 + i, 30))
      const at = { x: 6, y: 30 }
      if (kind === 'wolf') startEvent(s, 'pack', 0, { at, radius: 4, path: [at, at], to: at })!.on = s.tick
      troop(s, 12)
      play(s, bot, 45)
      expect([kind, raiders.filter((e) => e.hp > 0).length]).toEqual([kind, 0])
    }
  })

  it('koho nájezdníci napadnou při pomoci spojenci, toho z boje nikdo neodvolá', () => {
    const s = game()
    const raider = spawn(s, -1, 'soldier', 30, 30)
    const man = spawn(s, 0, 'soldier', 29, 30)
    man.target = raider.id
    const sent: Command[] = []
    const v = look(s, 0, 'hard', (c) => sent.push(c), 'balanced', 'arabia', true)
    defend(v, threats(v))
    expect(sent).toEqual([])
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

describe('počítač a legendy', () => {
  const LEVELS = ['beginner', 'easy', 'medium', 'hard'] as const
  const AT = { x: 20, y: 18 }
  const gapTo = (e: Vec, at: Vec): number => Math.hypot(e.x - at.x, e.y - at.y)

  function legend(s: GameState, kind: SiteKind, at: Vec = AT): Site {
    const site: Site = { id: s.nextId++, kind, ...at, radius: kind === 'lair' ? 2 : 1, readyAt: 0, tries: {} }
    s.nature!.sites.push(site)
    if (kind === 'lair') placeLair(s)
    if (kind === 'horse') placeHorse(s)
    return site
  }
  const troop = (s: GameState, n: number, kind: UnitKind = 'knight'): Entity[] => Array.from({ length: n }, (_, i) => spawn(s, 0, kind, 7 + (i % 6), 6 + Math.floor(i / 6)))

  describe('obětiště', () => {
    /** Vesnice s dost lidmi u dřeva. */
    function village(mood: Mood = 'both'): { s: GameState; site: Site; men: Entity[] } {
      const s = game()
      s.nature!.mood = mood
      spawn(s, 0, 'lumberCamp', 8, 14)
      const men = Array.from({ length: 30 }, (_, i) => {
        const y = 10 + (i % 15)
        putResource(s.map, 12, y, 'wood', 1e6)
        const m = spawn(s, 0, 'villager', i < 15 ? 11 : 13, y)
        applyCommand(s, { type: 'gather', ids: [m.id], gx: 12, gy: y })
        return m
      })
      return { s, site: legend(s, 'altar', { x: 22, y: 14 }), men }
    }
    /** Hraje a zásoby drží pořád stejné. */
    const live = (s: GameState, bot: Difficulty, seconds: number, stock: Partial<Record<'food' | 'wood' | 'gold', number>>, each?: () => void): Command[] =>
      play(s, bot, seconds, () => {
        Object.assign(s.players[0], { food: 0, wood: 0, gold: 0, ...stock })
        each?.()
      }).filter((c) => c.type === 'visit')
    const { food, wood, gold } = ALTAR.price

    it('těžký obětuje nejvýš dvakrát, jen když je klid a má na to dvojnásobek surovin', () => {
      const poor = village()
      expect(live(poor.s, 'hard', 30, { food: food * 2 - 1 })).toEqual([])

      const { s, site, men } = village()
      live(s, 'hard', 400, { food: food * 2 })
      expect(site.tries[0]).toBe(2)
      expect(men.filter((m) => m.hp > 0 && m.task === 'idle')).toEqual([]) // nosič je zase v práci

      const raided = village()
      for (let i = 0; i < 2; i++) spawn(raided.s, 1, 'soldier', 30, 3 + i)
      play(raided.s, 'hard', 1)
      raided.s.entities.filter((e) => e.owner === 1 && e.kind === 'soldier').forEach((e) => Object.assign(e, { x: 9, y: 3, hp: 1e6, maxHp: 1e6 }))
      expect(live(raided.s, 'hard', 20, { food: 1000 })).toEqual([])

      const warring = village()
      const { mem } = look(warring.s, 0, 'hard', () => {})
      const man = spawn(warring.s, 0, 'soldier', 30, 30)
      mem.waves = [{ ids: [man.id], foe: 1, phase: 'march', stage: { x: 50, y: 50 }, since: 0 }]
      expect(live(warring.s, 'hard', 3, { food: 1000 })).toEqual([])
    })

    it.each(LEVELS)('%s: ostatní nikdy, a v Drsné ani těžký', (bot) => {
      const { s, site } = village()
      live(s, bot, 40, { food: 1000 })
      expect(site.tries[0]).toBe(bot === 'hard' ? 1 : undefined)
      const harsh = village('harsh')
      expect(live(harsh.s, bot, 20, { food: 1000 })).toEqual([])
    })

    it('nosiče, který už jde, hrozba odvolá zpátky do práce', () => {
      const { s, site, men } = village()
      live(s, 'hard', 3, { food: 1000 })
      const man = men.find((m) => m.task === 'visit')!
      expect(man).toBeDefined()
      Object.assign(spawn(s, 1, 'soldier', 9, 3), { hp: 1e6, maxHp: 1e6, stance: 'passive' })
      live(s, 'hard', 1.5, { food: 1000 })
      expect(man.task).toBe('gather')
      expect(site.tries).toEqual({})
    })

    it('vybere, co zrovna pomůže', () => {
      const stock = { food: 1000, wood: 1000, gold: 1000 }
      const all: [string, (s: GameState) => void][] = [
        ['food', () => {}],
        ['wood', (s) => void [0, 1, 2].forEach((i) => (spawn(s, 0, 'barracks', 5 + 5 * i, 28).hp = 1))],
        ['gold', (s) => troop(s, 12, 'soldier').forEach((e) => (e.hp = 5))],
      ]
      for (const [gift, prepare] of all) {
        const { s } = village()
        prepare(s)
        const [first] = live(s, 'hard', 1.1, stock)
        expect(first).toMatchObject({ gift })
      }
    })

    it('jídlo za rychlejší práci dá, až když se to s tolika vesničany vrátí', () => {
      const { s, men } = village()
      s.entities = s.entities.filter((e) => !men.slice(0, 10).includes(e))
      expect(live(s, 'hard', 3, { food: 1000 })).toEqual([])
    })

    it('na co nemá dvojnásobek, to neobětuje a nic jiného místo toho', () => {
      const { s } = village()
      for (let i = 0; i < 3; i++) spawn(s, 0, 'barracks', 5 + 5 * i, 28).hp = 1
      expect(live(s, 'hard', 3, { food: 1000, wood: wood * 2 - 1, gold: gold * 2 })).toEqual([])
    })
  })

  describe('saň', () => {
    it('na saň jde těžký s 25 a víc vojáky a bez hrozby, ostatní nikdy', () => {
      for (const bot of LEVELS) {
        for (const n of [PROFILES.hard.dragon - 1, PROFILES.hard.dragon]) {
          const s = game()
          const site = legend(s, 'lair')
          troop(s, n)
          play(s, bot, 60)
          expect([bot, n, !!site.taken]).toEqual([bot, n, bot === 'hard' && n === 25])
        }
      }
    })

    it('s hrozbou doma nevyrazí, a když přijde cestou, otočí se a jde bránit', () => {
      const s = game()
      const site = legend(s, 'lair', { x: 34, y: 30 })
      const men = troop(s, 30)
      const { mem } = look(s, 0, 'hard', () => {})
      mem.nextWave = Infinity
      const raid = Array.from({ length: 6 }, (_, i) => spawn(s, 1, 'soldier', 3 + i, 12))
      s.entities = s.entities.filter((e) => !raid.includes(e))
      const hold = (): void => raid.forEach((e, i) => Object.assign(e, { hp: 1e5, maxHp: 1e5, x: 3 + i, y: 12, stance: 'passive', target: null, path: [] }))
      hold()
      s.entities.push(...raid)
      play(s, 'hard', 3, hold)
      expect(mem.waves).toEqual([])
      s.entities = s.entities.filter((e) => !raid.includes(e))
      play(s, 'hard', 6)
      expect(mem.waves).toMatchObject([{ lair: site.id, phase: 'march' }])
      const team = men.filter((e) => mem.waves[0].ids.includes(e.id))
      expect(Math.min(...team.map((e) => gapTo(e, { x: 3, y: 3 })))).toBeGreaterThan(9)
      // nájezd je daleko od vojska, takže ho neotočí nikdo jiný
      s.entities.push(...raid)
      play(s, 'hard', 12, hold)
      expect(mem.waves).toEqual([])
      expect(entityById(s, site.unit!)!.neutral).toBe(true)
      expect(Math.max(...team.map((e) => gapTo(e, { x: 5, y: 12 })))).toBeLessThan(8)
    })

    it('napřed se sejdou, pak útočí naráz, doma někdo zůstane a zlato pak sebere vesničan', () => {
      const s = game()
      const site = legend(s, 'lair', { x: 30, y: 26 })
      const san = entityById(s, site.unit!)!
      const men = troop(s, 30)
      const slow = spawn(s, 0, 'longSwordsman', 7, 12)
      spawn(s, 0, 'villager', 3, 7)
      let near = 0
      let home = Infinity
      play(s, 'hard', 45, () => {
        if (san.neutral) return
        near ||= [...men, slow].filter((e) => gapTo(e, site) < 14).length
        home = Math.min(home, [...men, slow].filter((e) => gapTo(e, { x: 3, y: 3 }) < 14).length)
      })
      expect(site.taken).toBe(true)
      expect(near).toBeGreaterThanOrEqual(20)
      expect(home).toBeGreaterThan(0)
      play(s, 'hard', 60)
      expect(s.items.filter((i) => i.kind === 'gold')).toEqual([])
    })

    it('když prohrává, stáhne se a pět minut na ni nejde', () => {
      const s = game()
      const site = legend(s, 'lair')
      const men = troop(s, 30)
      const { mem } = look(s, 0, 'hard', () => {})
      mem.nextWave = Infinity
      let tick = 0
      play(s, 'hard', 60, () => {
        if (!tick && mem.waves[0]?.phase === 'assault') for (const e of men) e.hp = 6
        if (!tick && mem.waves[0]?.phase === 'retreat') tick = s.tick
      })
      expect(tick).toBeGreaterThan(0)
      expect(site.taken).toBeUndefined()
      for (const e of men) if (e.hp > 0) e.hp = e.maxHp
      troop(s, 30)
      const before = s.tick
      play(s, 'hard', 270 - (before - tick) / SIM_HZ, () => expect(mem.waves.filter((w) => w.phase !== 'retreat')).toEqual([]))
      play(s, 'hard', 60)
      expect(site.taken).toBe(true)
    })

    it('kam nedojde po zemi, tam nejde', () => {
      const s = game()
      const site = legend(s, 'lair', { x: 30, y: 30 })
      for (let y = 0; y < 60; y++) spawn(s, 1, 'stoneWall', 24, y)
      troop(s, 30)
      play(s, 'hard', 20)
      expect(look(s, 0, 'hard', () => {}).mem.waves.filter((w) => w.lair === site.id)).toEqual([])
    })

    it('k jeskyni nestaví ani tam netěží, dokud v ní saň je', () => {
      const s = game()
      const site = legend(s, 'lair')
      const eyes = (): View => look(s, 0, 'hard', () => {})
      const beside = { x: AT.x + 3, y: AT.y }
      expect(unsafe(eyes(), beside)).toBe(true)
      expect(unsafe(eyes(), { x: AT.x + 7, y: AT.y })).toBe(false)
      for (const kind of ['house', 'castle'] as const) {
        const spot = findSite(eyes(), kind, AT, 14)!
        // i kdo staví z rohu, stojí dál, než kde by ji vzbudil
        expect(gapTo(spot, AT) - (BUILDINGS[kind].radius + 1) * Math.SQRT2).toBeGreaterThan(LAIR.near)
      }
      site.taken = true
      expect(unsafe(eyes(), beside)).toBe(false)
    })

    /** Mlýn a lidé u něj, jeskyně kousek vedle. */
    function pasture(): { s: GameState; site: Site; men: Entity[] } {
      const s = game()
      spawn(s, 0, 'mill', 12, 18)
      return { s, site: legend(s, 'lair'), men: [0, 1, 2, 3].map((i) => spawn(s, 0, 'villager', 10, 16 + i)) }
    }

    it('srnu, která by mohla utéct k ní, neloví, zabitou opodál sebere', () => {
      const hunts = (x: number, alive: boolean): boolean => {
        const { s } = pasture()
        const deer = spawn(s, -1, 'deer', x, 18)
        Object.assign(deer, { food: 140 }, !alive && { hp: 0 })
        return play(s, 'hard', 2).some((c) => c.type === 'attack' && c.targetId === deer.id)
      }
      expect([hunts(14, true), hunts(14, false), hunts(10, true)]).toEqual([false, true, true])
    })

    it.each(LEVELS)('%s: koho práce zavede až k ní, toho odvolá', (bot) => {
      const { s, site, men } = pasture()
      const deer = Object.assign(spawn(s, -1, 'deer', AT.x - 2, AT.y), { food: 140, hp: 0 })
      putResource(s.map, AT.x, AT.y - 2, 'wood', 900)
      const san = entityById(s, site.unit!)!
      applyCommand(s, { type: 'attack', ids: [men[0].id, men[1].id], targetId: deer.id })
      applyCommand(s, { type: 'gather', ids: [men[2].id], gx: AT.x, gy: AT.y - 2 })
      play(s, bot, 25, () => expect(san.neutral).toBe(true))
      for (const m of men) expect(gapTo(m, site)).toBeGreaterThan(LAIR.near + 1)
    })

    it.each(LEVELS)('%s: vzbuzené se vesničané nebrání, ani když jim pomáhá vojsko, a utečou', (bot) => {
      const { s, site, men } = pasture()
      const san = entityById(s, site.unit!)!
      const more = Array.from({ length: 12 }, (_, i) => spawn(s, 0, 'villager', 14 + (i % 3), 16 + Math.floor(i / 3)))
      for (let i = 0; i < 20; i++) spawn(s, 0, 'knight', 16 + (i % 5), 21 + Math.floor(i / 5))
      Object.assign(san, { neutral: false, hp: 300, stance: 'passive' })
      const all = [...men, ...more]
      const sent = play(s, bot, 6, () => (san.hp = 300))
      expect(sent.filter((c) => c.type === 'attack' && c.targetId === san.id && c.ids.some((id) => all.some((m) => m.id === id)))).toEqual([])
      expect(Math.min(...all.map((m) => gapTo(m, san)))).toBeGreaterThan(6)
    })

    it('před útokem na ni vesničany z okolí odvede', () => {
      const { s, site, men } = pasture()
      for (let y = 10; y < 14; y++) putResource(s.map, 17, y, 'wood', 900)
      men.forEach((m, i) => {
        Object.assign(m, { x: 16, y: 10 + i })
        applyCommand(s, { type: 'gather', ids: [m.id], gx: 17, gy: 10 + i })
      })
      troop(s, 30)
      let least = 0
      play(s, 'hard', 60, () => {
        const [w] = look(s, 0, 'hard', () => {}).mem.waves
        if (!least && w?.phase === 'assault') least = Math.min(...men.map((m) => gapTo(m, site)))
      })
      expect(least).toBeGreaterThan(9)
    })

    it('když chodí obr nebo se blíží, na ni nejde, a kdo už šel, ten se vrátí', () => {
      for (const seen of [true, false]) {
        const s = game()
        const site = legend(s, 'lair', { x: 30, y: 26 })
        const men = troop(s, 30)
        const { mem } = look(s, 0, 'hard', () => {})
        mem.nextWave = Infinity
        const about = (): void => void startEvent(s, 'giant', 1)
        if (seen) about()
        let set = 0
        play(s, 'hard', 3, () => (set = Math.max(set, mem.waves.length)))
        expect(set).toBe(seen ? 0 : 1)
        if (!seen) about()
        play(s, 'hard', 25)
        expect(mem.waves).toEqual([])
        expect(entityById(s, site.unit!)!.neutral).toBe(true)
        expect(Math.max(...men.map((e) => gapTo(e, { x: 3, y: 3 })))).toBeLessThan(18)
      }
    })

    it.each(LEVELS)('%s: nepřítele těsně vedle ní bije tak, aby ji nevzbudil', (bot) => {
      const s = game()
      const site = legend(s, 'lair', { x: 14, y: 14 })
      const san = entityById(s, site.unit!)!
      spawn(s, 0, 'house', 20, 18)
      const foe = Object.assign(spawn(s, 1, 'soldier', 14, 16.3), { stance: 'passive' })
      let hits = 0
      const men = Array.from({ length: 8 }, (_, i) => spawn(s, 0, i % 2 ? 'soldier' : 'archer', 12 + (i % 4), 6 + (i >> 2)))
      play(s, bot, 40, () => {
        if (foe.hp < foe.maxHp) hits++
        Object.assign(foe, { x: 14, y: 16.3, hp: foe.maxHp })
        expect(san.neutral).toBe(true)
      })
      expect(hits).toBeGreaterThan(5)
      expect(men.filter((e) => e.hp <= 0)).toEqual([])
    })

    it.each(LEVELS)('%s: vesničané se za útočníkem k ní nerozběhnou', (bot) => {
      const s = game()
      const san = entityById(s, legend(s, 'lair', { x: 14, y: 14 }).unit!)!
      spawn(s, 0, 'house', 20, 18)
      const foe = Object.assign(spawn(s, 1, 'soldier', 14, 16.2), { stance: 'passive' })
      const folk = Array.from({ length: 12 }, (_, i) => spawn(s, 0, 'villager', 13 + (i % 4), 9 + (i >> 2)))
      applyCommand(s, { type: 'attack', ids: folk.map((e) => e.id), targetId: foe.id })
      play(s, bot, 40, () => {
        Object.assign(foe, { x: 14, y: 16.2, hp: foe.maxHp })
        expect(san.neutral).toBe(true)
      })
    })

    it('na nepřítele u ní vesničany nepošle', () => {
      for (const near of [false, true]) {
        const s = game()
        if (near) legend(s, 'lair', { x: 14, y: 14 })
        const foe = spawn(s, 1, 'soldier', 14, 17)
        spawn(s, 0, 'house', 20, 18)
        for (let i = 0; i < 12; i++) spawn(s, 0, 'villager', 13 + (i % 4), 19 + (i >> 2))
        const sent: Command[] = []
        const v = look(s, 0, 'hard', (c) => sent.push(c), 'balanced', 'arabia', true)
        protectWorkers(v, threats(v))
        expect(sent.some((c) => c.type === 'attack' && c.targetId === foe.id)).toBe(!near)
        expect(sent.length).toBeGreaterThan(0)
      }
    })

    it('vojsko neposílá přímo k ní', () => {
      const s = game()
      const site = legend(s, 'lair', { x: 14, y: 14 })
      const sent: Command[] = []
      const men = troop(s, 6)
      const go = (tx: number, ty: number): void => tiptoe(look(s, 0, 'hard', (c) => sent.push(c)))({ type: 'attackMove', ids: men.map((e) => e.id), tx, ty })
      go(14, 12)
      go(14, 14)
      for (const c of sent) expect(gapTo({ x: (c as { tx: number }).tx, y: (c as { ty: number }).ty }, site)).toBeGreaterThan(LAIR.near + 1)
      expect(sent.length).toBe(2)
    })

    it('k cizí základně, pod cizí věž a za vzhůru saní nejde', () => {
      const sets = (change: (s: GameState, site: Site) => void): boolean => {
        const s = game()
        const site = legend(s, 'lair', { x: 30, y: 26 })
        change(s, site)
        troop(s, 30)
        look(s, 0, 'hard', () => {}).mem.nextWave = Infinity
        play(s, 'hard', 3)
        return look(s, 0, 'hard', () => {}).mem.waves.length > 0
      }
      expect(sets(() => {})).toBe(true)
      expect(sets((s) => void spawn(s, 1, 'townCenter', 40, 20))).toBe(false)
      expect(sets((s) => void spawn(s, 1, 'watchTower', 34, 26))).toBe(false)
      expect(sets((s, site) => void (entityById(s, site.unit!)!.neutral = false))).toBe(false)
    })

    it('beranidla a kanony nechá doma a dokud je na lovu, nevyšle vlnu', () => {
      const s = game()
      legend(s, 'lair', { x: 34, y: 30 })
      const heavy = [spawn(s, 0, 'batteringRam', 7, 13), spawn(s, 0, 'bombardCannon', 9, 13)]
      troop(s, 30)
      const { mem } = look(s, 0, 'hard', () => {})
      mem.nextWave = Infinity
      play(s, 'hard', 3)
      expect(mem.waves).toHaveLength(1)
      expect(heavy.filter((e) => mem.waves[0].ids.includes(e.id))).toEqual([])
      troop(s, 40)
      s.tick += 20 * 60 * SIM_HZ // na vlnu už je dávno čas
      mem.waves[0].since = s.tick
      mem.nextWave = 0
      play(s, 'hard', 2)
      expect(mem.waves.map((w) => w.foe)).toEqual([-1])
    })

    it('když se nesejdou nebo saň není doma, po dvou minutách to vzdají', () => {
      for (const phase of ['march', 'assault'] as const) {
        const s = game()
        const site = legend(s, 'lair', { x: 34, y: 30 })
        startFog(s, 'explored')
        const { mem } = look(s, 0, 'hard', () => {})
        mem.nextWave = Infinity
        s.nature!.known[0] = [{ id: site.id, kind: 'lair', x: site.x, y: site.y, radius: 2, readyAt: 0 }]
        s.entities = s.entities.filter((e) => e.kind !== 'san')
        const men = troop(s, 10)
        const wave = { ids: men.map((e) => e.id), foe: -1, phase, stage: { x: 27, y: 25 }, since: s.tick, lair: site.id }
        mem.waves = [wave]
        // nohama nepohnou
        const at = men.map(({ x, y }) => ({ x, y }))
        const hold = (): void => men.forEach((e, i) => Object.assign(e, at[i]))
        play(s, 'hard', 110, hold)
        expect([phase, mem.waves.length]).toEqual([phase, 1])
        play(s, 'hard', 12, hold)
        expect([phase, mem.waves.length]).toEqual([phase, 0])
      }
    })

    it('vlna projde kolem ní tak, aby ji nevzbudila', () => {
      for (const known of [true, false]) {
        const s = game()
        s.entities.find((e) => e.owner === 1)!.y = 55
        const site = legend(s, 'lair', { x: 29, y: 28 })
        const san = entityById(s, site.unit!)!
        if (!known) site.kind = 'henge' // o jeskyni neví, tak jde rovně
        const men = troop(s, 24, 'soldier')
        const { mem } = look(s, 0, 'hard', () => {})
        s.tick = 20 * 60 * SIM_HZ
        mem.scoutAt = Infinity
        mem.lairAt = Infinity
        let least = Infinity
        play(s, 'hard', 45, () => {
          for (const e of men) least = Math.min(least, gapTo(e, san))
        })
        expect(Math.max(...men.map((e) => e.x))).toBeGreaterThan(40)
        expect(least > LAIR.near).toBe(known)
      }
    })
  })

  describe('obchvat jeskyně', () => {
    /** Kudy pošle 24 vojáků. */
    function route(s: GameState, men: Entity[], to: Vec): Command[] {
      const sent: Command[] = []
      const v = look(s, 0, 'hard', (c) => sent.push(c))
      tiptoe(v)({ type: 'attackMove', ids: men.map((e) => e.id), tx: to.x, ty: to.y })
      return sent
    }
    const LEGS = [{ type: 'attackMove' }, { type: 'attackMove', queue: true }]

    it('vede i daleko od ní, když jinudy cesta není', () => {
      const s = game()
      legend(s, 'lair', { x: 32, y: 28 })
      for (let y = 0; y < 60; y++) if (Math.abs(y - 28) > 1 && Math.abs(y - 50) > 1) spawn(s, 1, 'stoneWall', 24, y)
      expect(route(s, troop(s, 24, 'soldier'), { x: 50, y: 28 })).toMatchObject(LEGS)
    })

    it('počítá i s tím, že uprostřed skupiny stojí budova nebo že je kdo stranou', () => {
      const s = game()
      legend(s, 'lair', { x: 29, y: 28 })
      const men = [[4, 8], [12, 8], [4, 16], [12, 16]].map(([x, y]) => spawn(s, 0, 'soldier', x, y))
      spawn(s, 0, 'castle', 8, 12)
      expect(route(s, men, { x: 50, y: 48 })).toMatchObject(LEGS)
      const t = game()
      legend(t, 'lair', { x: 29, y: 28 })
      const wide = [...troop(t, 23, 'soldier'), spawn(t, 0, 'soldier', 18, 28)]
      expect(route(t, wide, { x: 50, y: 10 })).toMatchObject(LEGS.slice(0, 1))
      expect(route(t, wide, { x: 50, y: 26 })).toMatchObject(LEGS)
    })
  })

  it('odhad boje se saní počítá s ohněm do okolí a s tím, že se k ní všichni nevejdou', () => {
    const s = game()
    const san = spawn(s, -1, 'san', 40, 40)
    const chance = (n: number, kind: UnitKind): number => forecast(s, troop(s, n, kind), [san])
    // změřeno v opravdových bojích: 25 rytířů ji porazí skoro beze ztrát, 25 vojáků, pikenýrů nebo lučištníků padne
    expect(chance(25, 'knight')).toBeGreaterThan(0.6)
    for (const kind of ['soldier', 'pikeman', 'archer'] as const) expect(chance(25, kind)).toBeLessThan(0)
  })

  it('koně a meč nechají všichni být', () => {
    for (const bot of LEVELS) {
      const s = game()
      const horse = entityById(s, legend(s, 'horse', { x: 14, y: 8 }).unit!)!
      const sword = legend(s, 'sword', { x: 18, y: 8 })
      spawn(s, 0, 'watchTower', 14, 11)
      const men = [...troop(s, 28), spawn(s, 0, 'mangonel', 12, 14), spawn(s, 0, 'archer', 13, 14)]
      applyCommand(s, { type: 'attackMove', ids: men.map((e) => e.id), tx: 24, ty: 8 })
      Object.assign(s.players[0], { food: 2000, wood: 2000, gold: 2000 })
      const sent = play(s, bot, 60)
      expect([bot, horse.hp]).toEqual([bot, horse.maxHp])
      expect(sent.filter((c) => ('targetId' in c && c.targetId === horse.id) || c.type === 'visit' || c.type === 'attackGround')).toEqual([])
      expect(sword.tries).toEqual({})
    }
  })

  it('jde jen k místům, která prozkoumal', () => {
    for (const kind of ['altar', 'lair'] as const) {
      const s = game()
      startFog(s, 'hidden')
      legend(s, kind, { x: 32, y: 30 })
      troop(s, 30)
      for (let i = 0; i < 28; i++) spawn(s, 0, 'villager', 3 + (i % 7), 14 + Math.floor(i / 7))
      look(s, 0, 'hard', () => {}).mem.scoutAt = Infinity
      const goes = (): boolean => play(s, 'hard', 5, () => (s.players[0].food = 1000)).some((c) => c.type === 'visit') || look(s, 0, 'hard', () => {}).mem.waves.some((w) => w.lair !== undefined)
      expect([kind, goes()]).toEqual([kind, false])
      const spy = spawn(s, 0, 'villager', 32, 27)
      play(s, 'hard', 0.5)
      s.entities = s.entities.filter((e) => e !== spy)
      expect([kind, goes()]).toEqual([kind, true])
    }
  })

  it('za nepřítelem bez hráče nejde vojsko od Town Center dál než 20 dlaždic', () => {
    const s = game()
    spawn(s, 0, 'miningCamp', 3, 21)
    const men = troop(s, 20)
    const beast = spawn(s, -1, 'san', 8, 11)
    beast.stance = 'passive'
    const hall = { x: 3, y: 3 }
    let least = Infinity
    let most = 0
    play(s, 'hard', 40, () => {
      beast.hp = beast.maxHp
      if (s.tick % 4 === 0 && beast.y < 34) beast.y += 0.25 // odchází
      for (const e of men) if (e.hp > 0) most = Math.max(most, gapTo(e, hall))
      least = Math.min(least, ...men.filter((e) => e.hp > 0).map((e) => gapTo(e, beast)))
    })
    expect(least).toBeLessThan(3) // bránili se
    expect(most).toBeLessThanOrEqual(20)
  })
})

describe('počítač a obr', () => {
  const LEVELS = ['beginner', 'easy', 'medium', 'hard'] as const
  const HALL = { x: 3, y: 3 }
  const gapTo = (e: Vec, at: Vec): number => Math.hypot(e.x - at.x, e.y - at.y)

  /** Obr jde na počítač a stojí na `at`. */
  function strides(s: GameState, at: Vec): { giant: Entity; ev: NatureEvent } {
    s.nature!.sites.push({ id: s.nextId++, kind: 'altar', x: 50, y: 50, radius: 1, readyAt: 0, tries: { 0: 1 } })
    const ev = startEvent(s, 'giant', 0)!
    ev.on = s.tick + 1
    step(s, SIM_DT)
    const giant = s.entities.find((e) => e.kind === 'giant')!
    Object.assign(giant, at, { path: [], target: null })
    return { giant, ev }
  }
  const men = (s: GameState, n: number, kind: UnitKind, x = 7, y = 6): Entity[] => Array.from({ length: n }, (_, i) => spawn(s, 0, kind, x + (i % 5), y + Math.floor(i / 5)))
  const dead = (es: Entity[]): number => es.filter((e) => e.hp <= 0).length

  it('obrovi se brání jako útoku a vojsko od Town Center neodejde dál než 20 dlaždic', () => {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    const { giant } = strides(s, { x: 16, y: 6 })
    expect(threats(look(s, 0, 'hard', () => {}, 'balanced', 'arabia', true))).toEqual([giant])
    const army = men(s, 16, 'knight')
    play(s, 'hard', 25)
    expect(giant.hp).toBeLessThanOrEqual(0)
    expect(dead(army)).toBeLessThan(8)

    const t = game()
    spawn(t, 0, 'miningCamp', 3, 21)
    const far = strides(t, { x: 6, y: 14 }).giant
    const chase = men(t, 16, 'knight')
    let least = Infinity
    let most = 0
    play(t, 'hard', 40, () => {
      far.hp = far.maxHp
      far.x = 6
      far.y = Math.min(40, 14 + (t.tick % 4000) * 0.03)
      for (const e of chase) {
        e.hp = e.maxHp // ať je zastaví vzdálenost, a ne ztráty
        ;[least, most] = [Math.min(least, gapTo(e, far)), Math.max(most, gapTo(e, HALL))]
      }
    })
    expect(least).toBeLessThan(3)
    expect(most).toBeLessThanOrEqual(20)
  })

  it.each(LEVELS)('%s: když na něj vojsko nestačí, vyhne se mu, a pak se zase smí bít', (bot) => {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    const { giant, ev } = strides(s, { x: 17, y: 6 })
    const army = men(s, 10, 'soldier')
    const sent = play(s, bot, 40)
    expect(sent.filter((c) => c.type === 'attack' && c.targetId === giant.id)).toEqual([])
    expect(dead(army)).toBe(0)
    ev.until = s.tick
    s.entities = s.entities.filter((e) => e !== giant)
    play(s, bot, 4)
    expect(army.every((e) => e.stance === 'aggressive')).toBe(true)
  })

  it.each(LEVELS)('%s: jde na něj pohromadě, ne po jednom', (bot) => {
    const s = game()
    spawn(s, 0, 'house', 12, 14)
    const { giant } = strides(s, { x: 14, y: 17 })
    const army = [...men(s, 3, 'knight', 9, 9), ...men(s, 15, 'knight', 26, 3)]
    let first = 0
    play(s, bot, 40, () => {
      if (first || giant.hp === giant.maxHp) return
      first = army.filter((e) => gapTo(e, giant) < 9).length
    })
    expect(first).toBeGreaterThanOrEqual(8)
    expect(giant.hp).toBeLessThanOrEqual(0)
  })

  it('síla věží i střelců se počítá a rána do okolí taky', () => {
    const s = game()
    const { giant } = strides(s, { x: 14, y: 8 })
    const v = look(s, 0, 'hard', () => {}, 'balanced', 'arabia', true)
    const losses = (n: number, kind: UnitKind, towers = 0): number => toll(v, men(s, n, kind), Array.from({ length: towers }, (_, i) => spawn(s, 0, 'castle', 40, 5 + 6 * i)), giant)
    // změřeno v opravdových bojích: 15 rytířů neztratí nikoho, 30 kušníků tři, 20 vojáků a 20 mužů ve zbroji ho nezastaví
    expect(losses(15, 'knight')).toBeLessThan(8)
    expect(losses(20, 'soldier')).toBeGreaterThan(8)
    expect(losses(20, 'manAtArms')).toBeGreaterThan(8)
    expect(losses(30, 'crossbowman')).toBeLessThan(losses(20, 'crossbowman'))
    expect(losses(20, 'crossbowman', 3)).toBeLessThan(losses(20, 'crossbowman'))
  })

  it.each(LEVELS)('%s: vesničané před ním utíkají, i když vidí jen ohlášené místo, a nebrání se', (bot) => {
    const s = game()
    startFog(s, 'explored')
    spawn(s, 0, 'lumberCamp', 12, 16)
    for (let y = 14; y < 20; y++) putResource(s.map, 16, y, 'wood', 900)
    const folk = Array.from({ length: 5 }, (_, i) => spawn(s, 0, 'villager', 15, 14 + i))
    for (const m of folk) applyCommand(s, { type: 'gather', ids: [m.id], gx: 16, gy: m.y })
    const { giant } = strides(s, { x: 22, y: 16 })
    let least = Infinity
    const sent = play(s, bot, 20, () => (least = Math.min(least, ...folk.map((m) => gapTo(m, giant)))))
    expect(sent.filter((c) => c.type === 'attack' && c.targetId === giant.id)).toEqual([])
    expect(dead(folk)).toBe(0)
    if (bot === 'medium' || bot === 'hard') expect(least).toBeGreaterThan(4.5) // dál, než sami dohlédnou; ostatní reagují pomaleji
  })

  it('jeden cizí zvěd u základny vojsko na obra nepustí', () => {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    strides(s, { x: 17, y: 6 })
    const army = men(s, 10, 'soldier')
    const spy = spawn(s, 1, 'scoutCavalry', 3, 11)
    const sent = play(s, 'hard', 40, () => void Object.assign(spy, { hp: spy.maxHp, x: 3, y: 11, stance: 'passive' }))
    expect(dead(army)).toBe(0)
    expect(sent.filter((c) => c.type === 'attack')).toEqual([])
  })

  it.each(LEVELS)('%s: nájezdu se brání i vojsko, které se před obrem schovává, ale k obrovi nejde', (bot) => {
    const [alone, both] = [false, true].map((comes) => {
      const s = game()
      spawn(s, 0, 'house', 14, 4)
      const giant = comes ? strides(s, { x: 17, y: 6 }).giant : null
      const stay = (): void => void (giant && Object.assign(giant, { x: 17, y: 6 }))
      const army = men(s, 16, 'manAtArms')
      play(s, bot, 8, stay)
      expect(army.every((e) => e.stance === (comes ? 'passive' : 'aggressive'))).toBe(true)
      const hp = giant?.hp
      const folk = Array.from({ length: 6 }, (_, i) => spawn(s, 0, 'villager', 2 + i, 8))
      const foes = Array.from({ length: 4 }, (_, i) => spawn(s, 1, 'knight', 2 + i, 13))
      applyCommand(s, { type: 'attackMove', ids: foes.map((e) => e.id), tx: 3, ty: 7 })
      const sent = play(s, bot, 40, stay)
      expect(dead(foes)).toBe(4)
      expect(giant?.hp).toBe(hp)
      expect(sent.filter((c) => c.type === 'attack' && c.targetId === giant?.id)).toEqual([])
      // po nájezdu se zase schová
      if (giant) expect(army.filter((e) => e.hp > 0).every((e) => e.stance === 'passive' && gapTo(e, giant) > 10)).toBe(true)
      return { army: dead(army), folk: dead(folk) }
    })
    expect(both.army).toBeLessThan(8)
    expect(both.folk).toBeLessThanOrEqual(alone.folk + 1)
  })

  it.each(LEVELS)('%s: za nájezdníkem, který stojí u obra, nejde', (bot) => {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    const { giant } = strides(s, { x: 17, y: 6 })
    const army = men(s, 10, 'soldier')
    const foe = spawn(s, 1, 'knight', 15, 6)
    const house = s.entities.find((e) => e.kind === 'house')!
    play(s, bot, 20, () => {
      Object.assign(giant, { x: 17, y: 6 })
      Object.assign(foe, { x: 15, y: 6, hp: foe.maxHp, target: house.id, act: 'fight' })
    })
    expect(dead(army)).toBe(0)
    expect(army.every((e) => gapTo(e, giant) > 9)).toBe(true)
  })

  it('útočí i ten, kdo teď jen jde, ale před chvílí někoho zranil; kdo je dál od obra, ten se brání sám', () => {
    for (const ago of [2, 10]) {
      const s = game()
      strides(s, { x: 17, y: 6 })
      s.tick += 60 * SIM_HZ
      s.nature!.events.find((e) => e.kind === 'giant')!.until = s.tick + 30 * SIM_HZ
      const [safe, close] = [spawn(s, 0, 'soldier', 4, 7), spawn(s, 0, 'soldier', 12, 6)]
      men(s, 6, 'soldier', 3, 6)
      const foe = spawn(s, 1, 'knight', 3, 11)
      Object.assign(spawn(s, 0, 'villager', 4, 10), { hurtBy: 1, hurtAt: s.tick - ago * SIM_HZ })
      const sent: Command[] = []
      const v = look(s, 0, 'easy', (c) => sent.push(c), 'balanced', 'arabia', true)
      fendOff(v, threats(v))
      const stance = (e: Entity): string | undefined => sent.flatMap((c) => (c.type === 'stance' && c.ids.includes(e.id) ? [c.stance] : []))[0]
      expect(sent.some((c) => c.type === 'attack' && c.targetId === foe.id)).toBe(ago === 2)
      expect([stance(safe), stance(close)]).toEqual([ago === 2 ? 'defensive' : 'passive', 'passive'])
    }
  })

  /** Rytíři boří dům, obr stojí na místě. Kolik vojáků padlo celkem a kolik obrovi. */
  function siege(bot: Difficulty, comes: boolean, n: number, house: Vec, at: Vec, foe: Vec): { dead: number; crushed: number; foes: number; least: number } {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    const target = spawn(s, 0, 'house', house.x, house.y)
    const giant = comes ? strides(s, at).giant : null
    const stay = (): void => void (giant && Object.assign(giant, at))
    const army = men(s, 16, 'manAtArms', 4, 6)
    play(s, bot, 8, stay)
    const foes = Array.from({ length: n }, (_, i) => spawn(s, 1, 'knight', foe.x, foe.y + i))
    applyCommand(s, { type: 'attack', ids: foes.map((e) => e.id), targetId: target.id })
    const crushed = new Set<Entity>()
    let least = Infinity
    play(s, bot, 40, () => {
      stay()
      for (const e of army) {
        if (e.hp <= 0 && e.hurtBy !== 1) crushed.add(e)
        else if (giant && e.hp > 0) least = Math.min(least, gapTo(e, giant))
      }
    })
    return { dead: dead(army), crushed: crushed.size, foes: dead(foes), least }
  }

  it.each(LEVELS)('%s: nájezd dál od Town Center odrazí, i když obr stojí stranou', (bot) => {
    for (const n of [1, 4]) {
      const got = siege(bot, true, n, { x: 4, y: 17 }, { x: 14, y: 12 }, { x: 4, y: 19 })
      expect(got.foes).toBe(n)
      expect(got.crushed).toBe(0)
      expect(got.dead).toBeLessThan(8)
    }
  })

  it.each(LEVELS)('%s: na nájezdníka za obrem nejde skrz něj', (bot) => {
    for (const [n, off] of [[1, 6.5], [4, 6.5], [1, 9], [4, 9]]) {
      const got = siege(bot, true, n, { x: 17 + off, y: 6 }, { x: 14, y: 6 }, { x: 14 + off, y: 5 })
      expect(got.crushed).toBe(0)
      expect(got.least).toBeGreaterThan(5)
    }
  })

  it.each(LEVELS)('%s: ani když obr stojí daleko od základny, vojsko k němu nevychází a nevrací se', (bot) => {
    const s = game()
    spawn(s, 0, 'house', 26, 22)
    const { giant } = strides(s, { x: 19, y: 16 })
    const stay = (): void => void Object.assign(giant, { x: 19, y: 16 })
    const army = men(s, 8, 'manAtArms', 4, 6)
    const foe = Object.assign(spawn(s, 1, 'knight', 25, 24), { act: 'fight' as const })
    const sent = play(s, bot, 30, () => {
      stay()
      Object.assign(foe, { x: 25, y: 24, hp: foe.maxHp, act: 'fight' })
    })
    expect(dead(army)).toBe(0)
    // první rozhodnutí patří ještě obraně, pak už se nechodí
    expect(sent.filter((c) => c.type === 'attackMove' || c.type === 'attack').length).toBeLessThanOrEqual(2)
    expect(sent.filter((c) => c.type === 'stance').length).toBe(1)
  })

  it.each(LEVELS)('%s: bez obra na stejného nájezdníka jde', (bot) => {
    expect(siege(bot, false, 1, { x: 20.5, y: 6 }, { x: 14, y: 6 }, { x: 20.5, y: 5 }).foes).toBe(1)
  })

  it.each(LEVELS)('%s: vyrazí, jen když ti, kdo mohou, na nájezd stačí', (bot) => {
    for (const [n, goes] of [[2, false], [14, true]] as const) {
      const s = game()
      spawn(s, 0, 'house', 4, 17)
      strides(s, { x: 15, y: 8 })
      const able = men(s, n, 'manAtArms', 2, 6)
      const barred = men(s, 12, 'manAtArms', 15, 3)
      const foes = Array.from({ length: 5 }, (_, i) => Object.assign(spawn(s, 1, 'knight', 2 + i, 19), { act: 'fight' as const }))
      const sent: Command[] = []
      const v = look(s, 0, bot, (c) => sent.push(c), 'balanced', 'arabia', true)
      fendOff(v, threats(v))
      const sentOut = sent.flatMap((c) => (c.type === 'attack' && foes.some((f) => f.id === c.targetId) ? c.ids : []))
      expect(sentOut.sort((a, b) => a - b)).toEqual(goes ? able.map((e) => e.id) : [])
      const back = sent.flatMap((c) => (c.type === 'move' ? c.ids : []))
      expect(barred.every((e) => back.includes(e.id))).toBe(true)
    }
  })

  it.each(LEVELS)('%s: koho někdo bije, ten se brání, i když má rozkaz se schovat', (bot) => {
    for (const [x, hits] of [[4, true], [12, false]] as const) {
      const s = game()
      strides(s, { x: 14, y: 6 })
      const e = Object.assign(spawn(s, 0, 'soldier', x, 7), { hurtBy: 1, hurtAt: s.tick })
      applyCommand(s, { type: 'move', ids: [e.id], tx: 1, ty: 1 })
      const foes = Array.from({ length: 6 }, (_, i) => spawn(s, 1, 'knight', x - 1 + (i % 3), 10 + (i > 2 ? 1 : 0)))
      const sent: Command[] = []
      const v = look(s, 0, bot, (c) => sent.push(c), 'balanced', 'arabia', true)
      fendOff(v, threats(v))
      expect(sent.some((c) => c.type === 'attack' && c.ids.includes(e.id) && foes.some((f) => f.id === c.targetId))).toBe(hits)
    }
  })

  it('kdo byl při jeho odchodu v budově, ten se pak taky zase smí bít', () => {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    const { giant, ev } = strides(s, { x: 17, y: 6 })
    const army = men(s, 6, 'soldier')
    play(s, 'hard', 8)
    const hid = army[0]
    const base = s.entities.find((e) => e.kind === 'house')!
    s.entities = s.entities.filter((e) => e !== hid && e !== giant)
    base.garrison.push(hid)
    ev.until = s.tick
    play(s, 'hard', 3)
    expect(hid.stance).toBe('passive')
    base.garrison = base.garrison.filter((e) => e !== hid)
    s.entities = [...s.entities, hid].sort((a, b) => a.id - b.id)
    play(s, 'hard', 3)
    expect(hid.stance).toBe('aggressive')
    expect(memoryOf(s, 0).quiet.size).toBe(0)
  })

  it('kdo při jeho odchodu uhýbal blesku, ten se pak taky zase smí bít', () => {
    const s = game()
    spawn(s, 0, 'house', 14, 4)
    const { giant, ev } = strides(s, { x: 17, y: 6 })
    const army = men(s, 10, 'soldier')
    play(s, 'hard', 8)
    threaten(s, { x: Math.round(army[0].x), y: Math.round(army[0].y) })
    let dodgers = 0
    play(s, 'hard', 1.5, () => (dodgers = Math.max(dodgers, memoryOf(s, 0).dodging.size)))
    expect(dodgers).toBeGreaterThan(0)
    ev.until = s.tick
    s.entities = s.entities.filter((e) => e !== giant)
    play(s, 'hard', 20)
    expect(army.filter((e) => e.hp > 0).every((e) => e.stance === 'aggressive')).toBe(true)
    expect(memoryOf(s, 0).quiet.size).toBe(0)
  })

  it.each(LEVELS)('%s: dokud stojí na jednom místě, vesničané se k němu nevracejí', (bot) => {
    const s = game()
    spawn(s, 0, 'lumberCamp', 12, 16)
    for (let y = 12; y < 22; y++) putResource(s.map, 16, y, 'wood', 900)
    const folk = Array.from({ length: 6 }, (_, i) => spawn(s, 0, 'villager', 15, 14 + i))
    for (const m of folk) applyCommand(s, { type: 'gather', ids: [m.id], gx: 16, gy: m.y })
    const { giant } = strides(s, { x: 19, y: 16 })
    const stay = (): void => void Object.assign(giant, { x: 19, y: 16, atkCd: 9 })
    play(s, bot, 12, stay)
    let least = Infinity
    play(s, bot, 60, () => {
      stay()
      least = Math.min(least, ...folk.map((m) => gapTo(m, giant)))
    })
    expect(least).toBeGreaterThan(8)
  })

  it('kdo se mu vyhýbá, ten u Town Center stojí a nepřechází', () => {
    const s = game()
    const { giant } = strides(s, { x: 14, y: 12 })
    const stay = (): void => void Object.assign(giant, { x: 14, y: 12 })
    const army = men(s, 6, 'soldier')
    play(s, 'hard', 8, stay)
    const sent = play(s, 'hard', 12, stay)
    expect(army.every((e) => gapTo(e, giant) > 10)).toBe(true)
    expect(sent.filter((c) => c.type === 'move' || c.type === 'attackMove')).toEqual([])
  })

  it('odcházejícího už se nikdo nebojí', () => {
    const s = game()
    const { giant, ev } = strides(s, { x: 12, y: 8 })
    ev.until = s.tick
    step(s, SIM_DT)
    const v = (): View => look(s, 0, 'hard', (c) => sent.push(c), 'balanced', 'arabia', true)
    const sent: Command[] = []
    spawn(s, 0, 'villager', 12, 10)
    const army = men(s, 4, 'soldier')
    protectWorkers(v(), threats(v()))
    expect(sent).toEqual([])
    fendOff(v(), threats(v()))
    expect(sent).toMatchObject([{ type: 'attack', ids: army.map((e) => e.id), targetId: giant.id }])
  })

  it('dokud řádí doma, vlna nevyrazí', () => {
    for (const comes of [false, true]) {
      const s = game()
      s.tick = 20 * 60 * SIM_HZ
      spawn(s, 0, 'house', 14, 4)
      if (comes) strides(s, { x: 16, y: 6 })
      men(s, 28, 'soldier')
      play(s, 'hard', 3)
      expect(look(s, 0, 'hard', () => {}).mem.waves.length).toBe(comes ? 0 : 1)
    }
  })
})
