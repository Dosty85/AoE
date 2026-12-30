import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { NATURE, PIPER, calmOf } from '@shared/data/nature'
import { MatchSettings, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { eventsFor, natureSystem, startEvent, startNature } from '@shared/sim/nature'
import { convertible } from '@shared/sim/monk'
import { createMatch } from '@shared/sim/setup'
import { dist } from '@shared/sim/shots'
import { sightSystem, startFog } from '@shared/sim/sight'
import { Entity, GameState, UnitKind, clearOrders, entityById, isAnimal, popUsed, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { createState } from '@shared/sim/state'
import { authorize } from '../server/src/authorize'
import { orderSound } from '../client/src/audio/orders'
import { newsSound } from '../client/src/audio/news'
import { Wildlife } from '../client/src/audio/wildlife'
import { Commander } from '../client/src/game/commander'
import type { SimDriver } from '../client/src/game/driver'
import { Hover, markOf, resolveAttackMove, resolveOrder, strangerOr } from '../client/src/input/orders'
import { cursorCss } from '../client/src/ui/cursor'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { befriend, flood, freeGame, putResource, run } from './helpers'

const MINUTE = 60 * SIM_HZ
const WHO = 1 // oběť, má Town Center vpravo nahoře

/** Dva hráči se šesti vesničany, 10. minuta. Krysaře si pouští test sám. */
function game(over: Partial<MatchSettings> = {}, crew: [number, number] = [6, 6], secret = 1): GameState {
  const s = freeGame(2, 60)
  const [player] = defaultSettings().players
  startNature(s, defaultSettings({ nature: 'off', legends: true, players: [player, player], ...over }), secret)
  s.tick = 10 * MINUTE
  crew.forEach((n, owner) => {
    // pracují, ať se za ním nikdo nepustí
    for (let i = 0; i < n; i++) worker(s, owner, owner ? 57 : 3, 8 + i)
  })
  return s
}

/** Vesničan, který kácí strom vedle sebe. */
function worker(s: GameState, owner: number, x: number, y: number): Entity {
  putResource(s.map, x + 1, y, 'wood', 9000)
  const e = spawn(s, owner, 'villager', x, y)
  applyCommand(s, { type: 'gather', ids: [e.id], gx: x + 1, gy: y })
  return e
}

const piperOf = (s: GameState): Entity | undefined => s.entities.find((e) => e.kind === 'piper')
const lured = (s: GameState): Entity[] => s.entities.filter((e) => e.task === 'lured')

/** Oběma hráčům dá ovci, kterou krysař cestou osloví. */
function graze(s: GameState): GameState {
  spawn(s, 0, 'sheep', 13, 9)
  spawn(s, WHO, 'sheep', 46, 9)
  return s
}

/** Odehraje jen přírodu od minuty do minuty a vrátí kroky, kdy krysař přišel. */
function visits(s: GameState, from = 0, to = 20): number[] {
  const out: number[] = []
  for (s.tick = from * MINUTE; s.tick < to * MINUTE; s.tick++) {
    natureSystem(s, SIM_DT)
    if (s.nature!.events.some((e) => e.kind === 'piper' && e.start === s.tick)) out.push(s.tick)
  }
  return out
}

/** Pustí krysaře na oběť. Ovce, kvůli které přijde, hned zase zmizí. */
function comes(s: GameState): Entity {
  const bait = spawn(s, WHO, 'sheep', 46, 9)
  startEvent(s, 'piper', WHO)
  s.entities = s.entities.filter((e) => e !== bait)
  return piperOf(s)!
}

/** Postaví krysaře kus od základny oběti, kolem které pak jde. */
function pipes(s: GameState, x = 44, y = 12): Entity {
  comes(s)
  return Object.assign(piperOf(s)!, { x, y, path: [] })
}

/** Běží, dokud neplatí podmínka, nejdéle `seconds`. Vrátí, jestli platí. */
function until(s: GameState, seconds: number, done: () => boolean): boolean {
  for (let i = 0; i < seconds * SIM_HZ && !done(); i++) step(s, SIM_DT)
  return done()
}

describe('kdy krysař přijde', () => {
  it('přijde jednou mezi 6. a 15. minutou, v good a show ne', () => {
    const times = [1, 2, 3, 4, 5, 6].map((secret) => visits(graze(game({}, [6, 6], secret))))
    for (const t of times) {
      expect(t).toHaveLength(1)
      expect(t[0]).toBeGreaterThanOrEqual(PIPER.from * SIM_HZ)
      expect(t[0]).toBeLessThanOrEqual(PIPER.to * SIM_HZ)
    }
    expect(new Set(times.flat()).size).toBeGreaterThan(3)
    expect(visits(graze(game({ mood: 'harsh' })))).toHaveLength(1)
    expect(visits(graze(game({ mood: 'good' })))).toEqual([])
    expect(visits(graze(game({ mood: 'show' })))).toEqual([])
    expect(visits(graze(game({ legends: false, nature: 'low' })))).toEqual([])
  })

  it('nejde na toho, kdo má pět vesničanů nebo míň, a zkouší to po 30 s do 15. minuty', () => {
    expect(visits(graze(game({}, [5, 5])))).toEqual([])
    const s = graze(game({}, [5, 5]))
    expect(visits(s, 0, 14)).toEqual([])
    spawn(s, 0, 'villager', 8, 3)
    const [came] = visits(s, 14)
    expect(came).toBeLessThanOrEqual(14 * MINUTE + PIPER.retry * SIM_HZ)
    expect(s.nature!.hits.map((h) => h.count)).toEqual([1, 0])
  })

  it('počítá se do střídání a po něm má oběť klid', () => {
    const s = graze(game({}, [5, 6]))
    startEvent(s, 'piper')
    expect(s.nature!.events[0].targets).toEqual([WHO])
    expect(s.nature!.hits[WHO].count).toBe(1)
    run(s, 1)
    s.players[WHO].out = true
    run(s, 0.1)
    expect(s.nature!.events).toEqual([])
    expect(s.nature!.hits[WHO].calmUntil).toBeCloseTo(s.tick + calmOf('off') * SIM_HZ, -2)
  })

  it('místo zná jen cíl a jeho spojenci, ostatní jen že někde píská', () => {
    const s = freeGame(3, 60)
    const [p] = defaultSettings().players
    befriend(s, 1, 2)
    startNature(s, defaultSettings({ nature: 'off', legends: true, players: [p, p, p] }), 2)
    s.tick = 10 * MINUTE
    spawn(s, WHO, 'sheep', 46, 9)
    startFog(s, 'hidden')
    sightSystem(s)
    startEvent(s, 'piper', WHO)
    expect([0, 1, 2].map((me) => !!eventsFor(s, me)[0].at)).toEqual([false, true, true])
    expect(s.news.filter((n) => n.nature === 'piper').map((n) => n.kind)).toContain('omen')
  })
})

describe('kudy krysař jde', () => {
  it('přijde od kraje mapy, nikomu pod nohama, a obchází základnu v bezpečné dálce', () => {
    for (let secret = 1; secret <= 5; secret++) {
      const s = game({}, [6, 6], secret)
      const hall = s.entities.find((e) => e.kind === 'townCenter' && e.owner === WHO)!
      const man = comes(s)
      expect(Math.min(man.x, man.y, 59 - man.x, 59 - man.y)).toBeLessThan(PIPER.band)
      expect(Math.min(...s.entities.filter((e) => e.owner >= 0).map((e) => dist(e, man)))).toBeGreaterThan(PIPER.unseen)
      let near = Infinity
      const seen: number[] = []
      until(s, 100, () => {
        if (!piperOf(s)) return true
        near = Math.min(near, dist(man, hall))
        if (dist(man, hall) < PIPER.ring[0] + 4) seen.push(Math.atan2(man.y - hall.y, man.x - hall.x))
        return false
      })
      expect(near).toBeGreaterThan(PIPER.ring[0] - 1)
      expect(near).toBeLessThan(PIPER.ring[0] + 3)
      expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.7) // jde kolem, ne jen k ní
    }
  })

  it('když za ním nikdo nejde, obejde základnu a sám zmizí u kraje', () => {
    const s = game()
    comes(s)
    let last = { x: 0, y: 0 }
    expect(until(s, 200, () => {
      const man = piperOf(s)
      if (man) last = { x: man.x, y: man.y }
      return !man
    })).toBe(true)
    expect(Math.min(last.x, last.y, 59 - last.x, 59 - last.y)).toBeLessThan(PIPER.band)
    expect(s.nature!.events).toEqual([])
  })

  it('koho by cestou nikdo neslyšel, k tomu nepřijde a zkusí to později', () => {
    const s = game()
    expect(startEvent(s, 'piper', WHO)).toBeNull() // všichni pracují
    const penned = spawn(s, WHO, 'sheep', 48, 10)
    const fence = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]
    for (const [x, y] of fence) putResource(s.map, 48 + x, 10 + y, 'wood')
    s.tick++ // přehled mapy platí jeden krok
    expect(startEvent(s, 'piper', WHO)).toBeNull() // k téhle se nedojde
    spawn(s, WHO, 'villager', 2, 57)
    expect(startEvent(s, 'piper', WHO)).toBeNull() // tenhle je moc daleko
    expect([penned.task, s.nature!.hits[WHO].count]).toEqual(['idle', 0])

    const t = game({}, [5, 6])
    expect(visits(t, 0, 13)).toEqual([])
    spawn(t, WHO, 'sheep', 46, 9)
    expect(visits(t, 13)[0]).toBeLessThanOrEqual(13 * MINUTE + PIPER.retry * SIM_HZ)
  })

  it('přijde i kvůli tomu, kdo ho uslyší jen cestou k základně', () => {
    const came = [1, 2, 3, 4, 5, 6, 7, 8].filter((secret) => {
      const s = game({}, [6, 6], secret)
      const { x, y } = s.entities.find((e) => e.kind === 'townCenter' && e.owner === WHO)!
      const far = spawn(s, WHO, 'villager', 20, 10)
      expect(dist(far, { x, y })).toBeGreaterThan(Math.max(...PIPER.ring) + 2 + PIPER.reach)
      return startEvent(s, 'piper', WHO)
    })
    expect(came.length).toBeGreaterThan(3)
  })

  it('v Aréně projde kolem hradeb tak blízko, že někoho odvede', () => {
    for (const seed of [1, 6, 7]) {
      const s = createMatch(defaultSettings({ mapType: 'arena', size: 48, seed, legends: true, nature: 'off' }), seed)
      s.tick = 10 * MINUTE
      s.entities = s.entities.filter((e) => !isAnimal(e.kind) && e.kind !== 'scoutCavalry')
      expect(startEvent(s, 'piper', WHO), `${seed}`).not.toBeNull()
      expect(until(s, 120, () => lured(s).length > 0), `${seed}`).toBe(true)
    }
  })

  it('na ostrově přijde od břehu, a když k základně nevede cesta, nepřijde', () => {
    const s = game({ mapType: 'islands' })
    flood(s.map, 0, 0, 59, 59)
    flood(s.map, 26, 0, 58, 30, 'grass')
    const man = comes(s)
    expect(Math.min(man.x - 26, 30 - man.y, 58 - man.x)).toBe(0)
    const shut = graze(game())
    flood(shut.map, 36, 0, 38, 24)
    flood(shut.map, 36, 22, 59, 24)
    // kolem základny teď není k žádnému kraji nic než voda a její vlastní okolí
    for (const t of shut.map.tiles) t.blocked = true
    expect(startEvent(shut, 'piper', WHO)).toBeNull()
  })
})

describe('kdo za krysařem jde', () => {
  it('odvádí ovce a krocany, bez nich až 3 nečinné vesničany, pracující nechá', () => {
    const s = game()
    const herd = (['sheep', 'turkey'] as UnitKind[]).flatMap((k, j) => Array.from({ length: 5 }, (_, i) => spawn(s, WHO, k, 46 + i, 8 + j)))
    const lazy = spawn(s, WHO, 'villager', 48, 11)
    const foreign = spawn(s, 0, 'sheep', 38, 16)
    pipes(s)
    run(s, 2)
    expect(lured(s)).toHaveLength(PIPER.animals)
    expect(lured(s).every((e) => herd.includes(e))).toBe(true)
    expect([lazy.task, foreign.task]).toEqual(['idle', 'idle'])

    const t = game()
    const [walker, builder] = [0, 1].map((i) => spawn(t, WHO, 'villager', 45 + i, 9))
    applyCommand(t, { type: 'move', ids: [walker.id], tx: 57, ty: 20 })
    applyCommand(t, { type: 'assist', ids: [builder.id], buildingId: spawn(t, WHO, 'house', 48, 12, 500).id })
    const cutter = worker(t, WHO, 45, 15)
    const far = spawn(t, WHO, 'villager', 58, 1)
    for (let i = 0; i < 4; i++) spawn(t, WHO, 'villager', 50, 7 + i)
    const troop = spawn(t, WHO, 'soldier', 51, 14)
    pipes(t)
    run(t, 1)
    expect(lured(t)).toHaveLength(PIPER.villagers)
    expect([walker.task, builder.task, cutter.task, far.task, troop.task]).toEqual(['idle', 'build', 'gather', 'idle', 'idle'])
  })

  it('jdou za ním v řadě jeden za druhým', () => {
    const s = game()
    const herd = Array.from({ length: 6 }, (_, i) => spawn(s, WHO, 'sheep', 46 + (i % 3), 9 + Math.floor(i / 3)))
    const man = pipes(s)
    run(s, 25)
    const line = [man, ...s.nature!.events[0].piper!.flock.map((id) => entityById(s, id)!)]
    expect(line).toHaveLength(herd.length + 1)
    for (let i = 1; i < line.length; i++) {
      expect(dist(line[i], line[i - 1])).toBeGreaterThan(0.4)
      expect(dist(line[i], line[i - 1])).toBeLessThan(1.6)
    }
    expect(line.every((e) => e.act === 'walk')).toBe(true)
  })

  it('ke komu nevede cesta, ten zůstane', () => {
    const s = game()
    for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) putResource(s.map, 48 + x, 10 + y, 'wood')
    const penned = spawn(s, WHO, 'sheep', 48, 10)
    pipes(s)
    run(s, 2)
    expect(penned.task).toBe('idle')
  })

  it('cestou neposlouchají, nikdo je neukradne a počítají se do populace', () => {
    const s = game()
    const men = [0, 1].map((i) => spawn(s, WHO, 'villager', 46, 9 + i))
    const pop = popUsed(s, WHO)
    pipes(s)
    run(s, 1)
    const ids = men.map((m) => m.id)
    const orders: Command[] = [
      { type: 'move', ids, tx: 57, ty: 10 },
      { type: 'move', ids, tx: 57, ty: 10, queue: true },
      { type: 'stop', ids },
      { type: 'bell', player: WHO, on: true },
      { type: 'build', player: WHO, ids, kind: 'house', gx: 50, gy: 20 },
      { type: 'demolish', id: ids[0] },
    ]
    for (const cmd of orders) {
      const allowed = authorize(s, cmd, WHO)
      if (allowed) applyCommand(s, allowed)
      expect(men.map((m) => [m.task, m.plan.length, m.duty, m.hp > 0]), cmd.type).toEqual([0, 1].map(() => ['lured', 0, null, true]))
    }
    expect(popUsed(s, WHO)).toBe(pop)
    expect(men.map(convertible)).toEqual([false, false])

    const t = game()
    const sheep = spawn(t, WHO, 'sheep', 46, 9)
    pipes(t)
    run(t, 1)
    spawn(t, 0, 'villager', sheep.x + 1, sheep.y)
    run(t, 2)
    expect([sheep.owner, sheep.task]).toEqual([WHO, 'lured'])
  })

  it('koho někdo zasáhne, ten se probere: brání se, poslouchá a znovu už za ním nejde', () => {
    const s = game()
    const men = [0, 1, 2].map((i) => spawn(s, WHO, 'villager', 46, 9 + i))
    pipes(s)
    run(s, 1)
    const foe = spawn(s, 0, 'villager', men[0].x + 1, men[0].y)
    applyCommand(s, { type: 'attack', ids: [foe.id], targetId: men[0].id })
    expect(until(s, 5, () => men[0].hp < men[0].maxHp)).toBe(true)
    expect([men[0].task, men[0].target]).toEqual(['idle', foe.id])
    expect(lured(s)).toEqual([men[1], men[2]])
    foe.hp = 0
    run(s, 3)
    expect(lured(s)).toEqual([men[1], men[2]])
    applyCommand(s, { type: 'move', ids: [men[0].id], tx: 50, ty: 12 })
    run(s, 8)
    expect(dist(men[0], { x: 50, y: 12 })).toBeLessThan(1)

    // na věž se s motykou nechodí a ovce se nebrání, jdou domů
    for (const kind of ['villager', 'sheep'] as const) {
      const t = game()
      const e = spawn(t, WHO, kind, 46, 9)
      const man = pipes(t)
      run(t, 8)
      const foes = kind === 'sheep' ? spawn(t, 0, 'archer', man.x - 6, man.y) : spawn(t, 0, 'watchTower', Math.round(e.x) - 4, Math.round(e.y))
      if (kind === 'sheep') applyCommand(t, { type: 'attack', ids: [foes.id], targetId: e.id })
      expect(until(t, 8, () => e.hp < e.maxHp), kind).toBe(true)
      expect([e.owner, e.task, e.path.length > 0], kind).toEqual([WHO, 'idle', true])
      foes.hp = 0
      run(t, 20)
      expect(dist(e, { x: 46, y: 9 }), kind).toBeLessThan(1)
    }
  })

  it('vlci odvedené nechají být, i cestou zpátky, a pustí i toho, koho už kousali', () => {
    const s = game()
    const men = [0, 1, 2].map((i) => spawn(s, WHO, 'villager', 46 + i, 9))
    const wolves = [0, 1, 2].map((i) => spawn(s, -1, 'wolf', 49, 11 + i))
    expect(until(s, 5, () => men.some((e) => e.hp < e.maxHp))).toBe(true)
    wolves.forEach((e) => (e.target = men[0].id))
    for (const e of men) clearOrders(e)
    const man = pipes(s)
    natureSystem(s, SIM_DT)
    expect(until(s, 1, () => lured(s).length === 3)).toBe(true)
    const hp = men.map((e) => e.hp)
    const beside = (e: Entity): void => wolves.forEach((w, i) => Object.assign(w, { x: e.x + 1, y: e.y + i - 1, target: null, path: [], pathCd: 0 }))
    for (let i = 0; i < 5; i++) {
      run(s, 2)
      beside(men[i % 3])
    }
    expect(lured(s)).toHaveLength(3)
    spawn(s, WHO, 'archer', man.x + 1, man.y).stance = 'passive'
    run(s, 0.1)
    expect(lured(s)).toEqual([])
    for (let i = 0; i < 4 && men.every((e) => e.led); i++) {
      beside(men[i % 3])
      run(s, 0.5)
    }
    expect(men.map((e) => e.hp)).toEqual(hp)
    // na rozkaz ochrana končí
    applyCommand(s, { type: 'stop', ids: men.map((e) => e.id) })
    beside(men[0])
    expect(until(s, 5, () => men.some((e, i) => e.hp < hp[i]))).toBe(true)
  })
})

describe('jak krysař skončí', () => {
  it('voják do 2 dlaždic ho zažene a všichni se vrátí k předchozímu, jinak sami po 60 s', () => {
    const s = game()
    const sheep = [0, 1, 2].map((i) => spawn(s, WHO, 'sheep', 46 + i, 9))
    const from = sheep.map((e) => ({ x: e.x, y: e.y }))
    const man = pipes(s)
    run(s, 12)
    expect(lured(s)).toHaveLength(3)
    spawn(s, WHO, 'scoutCavalry', man.x + 1, man.y + 1)
    run(s, 0.1)
    expect(lured(s)).toEqual([])
    expect(man.path.length).toBeGreaterThan(0)
    expect(until(s, 60, () => !piperOf(s))).toBe(true)
    run(s, 15)
    sheep.forEach((e, i) => expect(dist(e, from[i])).toBeLessThan(0.8))
    expect(sheep.map((e) => [e.owner, e.task, e.hp])).toEqual(sheep.map((e) => [WHO, 'idle', e.maxHp]))

    const t = game()
    const men = [0, 1].map((i) => spawn(t, WHO, 'villager', 46, 9 + i))
    pipes(t)
    expect(until(t, 5, () => lured(t).length > 0)).toBe(true)
    const since = t.tick
    expect(until(t, 70, () => !lured(t).length)).toBe(true)
    expect((t.tick - since) / SIM_HZ).toBeCloseTo(NATURE.piper.lasts, 0)
    run(t, 40)
    men.forEach((e, i) => expect(dist(e, { x: 46, y: 9 + i })).toBeLessThan(0.8))
    expect(piperOf(t)).toBeUndefined()
    expect(t.nature!.events).toEqual([])
  })

  it('zažene ho i spojencův voják nebo střelec, vesničan ani loď ne', () => {
    const scares = (kind: UnitKind, owner: number): boolean => {
      const s = game()
      if (kind === 'galley') flood(s.map, 47, 12, 50, 14)
      spawn(s, WHO, 'sheep', 41, 9)
      const man = pipes(s)
      run(s, 1)
      spawn(s, owner, kind, man.x + 1, man.y).stance = 'passive'
      run(s, 0.1)
      return !lured(s).length
    }
    expect([scares('archer', 0), scares('archer', WHO), scares('villager', WHO), scares('galley', WHO)]).toEqual([true, true, false, false])
  })

  it('stádo cestou zpátky nikdo neukradne: ani kdo krysaře zahnal, ani kdo čeká, kde ho pustí', () => {
    const s = game()
    const herd = [0, 1, 2, 3].map((i) => spawn(s, WHO, 'sheep', 46 + i, 9))
    const man = pipes(s)
    run(s, 15)
    expect(lured(s)).toHaveLength(4)
    const scout = spawn(s, 0, 'scoutCavalry', man.x + 5, man.y)
    scout.stance = 'passive'
    applyCommand(s, { type: 'visit', ids: [scout.id], targetId: man.id })
    expect(until(s, 5, () => !lured(s).length)).toBe(true)
    run(s, 25)
    expect(herd.map((e) => e.owner)).toEqual(herd.map(() => WHO))
    herd.forEach((e, i) => expect(dist(e, { x: 46 + i, y: 9 })).toBeLessThan(1))
    // zpátky na místě je zase jako každá jiná
    Object.assign(scout, { x: herd[0].x + 1, y: herd[0].y, path: [] })
    run(s, 2)
    expect(herd[0].owner).toBe(0)

    const t = game()
    const flock = [0, 1, 2].map((i) => spawn(t, WHO, 'sheep', 42 + i, 20))
    pipes(t)
    expect(until(t, 5, () => lured(t).length > 0)).toBe(true)
    run(t, NATURE.piper.lasts - 1)
    const ends = flock[2]
    Object.assign(spawn(t, 0, 'scoutCavalry', ends.x + 3, ends.y), { stance: 'passive' })
    expect(until(t, 3, () => !lured(t).length)).toBe(true)
    run(t, 3)
    expect(flock.map((e) => e.owner)).toEqual(flock.map(() => WHO))
  })

  it('ochrana cestou zpátky netrvá věčně a rozkazem končí hned', () => {
    const s = game()
    const [a, b] = [0, 1].map((i) => spawn(s, WHO, 'sheep', 46 + i, 9))
    const man = pipes(s)
    run(s, 10)
    // domů se mezitím nedá dojít
    for (let y = 0; y < 60; y++) for (const x of [44, 45]) if (s.map.tiles[y * 60 + x]) Object.assign(s.map.tiles[y * 60 + x], { terrain: 'water', blocked: true })
    for (const e of [a, b, man]) Object.assign(e, { x: 40, y: 14 + e.id % 2, path: [] })
    spawn(s, WHO, 'archer', man.x + 1, man.y).stance = 'passive'
    run(s, 0.1)
    expect(lured(s)).toEqual([])
    s.entities = s.entities.filter((e) => e.kind !== 'archer')
    spawn(s, 0, 'villager', 39, 14)
    applyCommand(s, { type: 'stop', ids: [b.id] })
    run(s, 5)
    expect([a.owner, b.owner]).toEqual([WHO, 0])
    run(s, PIPER.back)
    spawn(s, 0, 'villager', a.x - 1, a.y)
    run(s, 1)
    expect(a.owner).toBe(0)
  })

  it('ovce, která za někým chodila, za ním po návratu chodí dál, když ještě je', () => {
    for (const alive of [true, false]) {
      const s = game()
      const shepherd = spawn(s, WHO, 'villager', 46, 20)
      const sheep = spawn(s, WHO, 'sheep', 46, 19)
      Object.assign(sheep, { task: 'follow', site: shepherd.id })
      const man = pipes(s)
      run(s, 8)
      expect(sheep.task).toBe('lured')
      spawn(s, WHO, 'archer', man.x + 1, man.y).stance = 'passive'
      if (!alive) shepherd.hp = 0
      run(s, 20)
      expect([sheep.task, sheep.site], `${alive}`).toEqual(alive ? ['follow', shepherd.id] : ['idle', null])
      expect(dist(sheep, { x: 46, y: 20 })).toBeLessThan(4)
    }
  })

  it('cestou zpátky už poslouchají', () => {
    const s = game()
    const m = spawn(s, WHO, 'villager', 46, 9)
    const man = pipes(s)
    run(s, 15)
    spawn(s, WHO, 'soldier', man.x + 1, man.y)
    run(s, 0.1)
    expect([m.task, m.path.length > 0]).toEqual(['idle', true])
    applyCommand(s, { type: 'move', ids: [m.id], tx: 40, ty: 30 })
    run(s, 30)
    expect(dist(m, { x: 40, y: 30 })).toBeLessThan(1)
  })

  it('nikdo neztratí HP ani majitele', () => {
    const s = game()
    const herd = Array.from({ length: 8 }, (_, i) => spawn(s, WHO, i % 2 ? 'sheep' : 'turkey', 46 + (i % 4), 9 + (i >> 2)))
    startEvent(s, 'piper', WHO)
    run(s, 200)
    expect(piperOf(s)).toBeUndefined()
    expect(herd.every((e) => s.entities.includes(e) && e.hp === e.maxHp && e.owner === WHO && e.task === 'idle')).toBe(true)
  })

  it('když zmizí jinak, nikdo nezůstane svázaný', () => {
    for (const stop of [
      (s: GameState) => void (s.players[WHO].out = true),
      (s: GameState) => void (s.over = true),
      (s: GameState) => void (piperOf(s)!.hp = 0),
    ]) {
      const s = game()
      s.players[0].out = false
      const sheep = spawn(s, WHO, 'sheep', 46, 9)
      pipes(s)
      run(s, 2)
      expect(sheep.task).toBe('lured')
      stop(s)
      natureSystem(s, SIM_DT)
      s.entities = s.entities.filter((e) => e.kind !== 'piper' || e.hp > 0)
      natureSystem(s, SIM_DT)
      expect(sheep.task).toBe('idle')
      expect(s.nature!.events).toEqual([])
    }
  })

  it('koho mezitím někdo zabil nebo vzal jinam, toho nechá být', () => {
    const s = game()
    const [a, b] = [0, 1].map((i) => spawn(s, WHO, 'villager', 46, 9 + i))
    const man = pipes(s)
    run(s, 2)
    a.hp = 0
    clearOrders(b)
    b.owner = 0
    run(s, 0.1)
    expect(s.nature!.events[0].piper!.flock).toEqual([])
    spawn(s, WHO, 'soldier', man.x + 1, man.y)
    run(s, 0.1)
    expect(b.path).toEqual([])
  })
})

describe('vojáci a krysař', () => {
  it('sám se do něj nikdo nepustí, na rozkaz k němu voják dojde a zažene ho', () => {
    const s = game()
    spawn(s, WHO, 'sheep', 46, 9)
    const man = pipes(s)
    run(s, 1)
    const soldier = spawn(s, WHO, 'soldier', man.x + 7, man.y)
    const cmd: Command = { type: 'visit', ids: [soldier.id], targetId: man.id }
    run(s, 1)
    expect(soldier.target).toBeNull()
    expect(authorize(s, cmd, WHO)).toEqual(cmd)
    applyCommand(s, cmd)
    expect(soldier.task).toBe('visit')
    expect(until(s, 30, () => !lured(s).length)).toBe(true)
    run(s, 1)
    expect([soldier.task, man.hp]).toEqual(['idle', man.maxHp]) // za utíkajícím už nejde
    expect(authorize(s, cmd, WHO)).toBeNull()
  })

  it.each([['easy', false], ['medium', true], ['hard', true]] as const)('počítač %s pošle vojáka: %s', (bot, sends) => {
    const set = defaultSettings()
    const settings: MatchSettings = { ...set, nature: 'off', legends: true, players: [{ ...set.players[0], bot: null }, { ...set.players[0], bot }] }
    const s = game(settings)
    Object.assign(s.players[WHO], { food: 0, wood: 0, gold: 0, stone: 0 })
    spawn(s, WHO, 'sheep', 46, 9)
    const men = [0, 1, 2].map((i) => spawn(s, WHO, 'soldier', 51 + i, 7))
    const man = pipes(s, 42, 14)
    const went = new Set<number>()
    let scared = false
    for (let i = 0; i < 20 * SIM_HZ && !scared; i++) {
      runBots(s, settings, (c) => {
        if (c.type === 'visit' && c.targetId === man.id) c.ids.forEach((id) => went.add(id))
        applyCommand(s, c)
      })
      step(s, SIM_DT)
      scared = i > SIM_HZ && !lured(s).length
    }
    expect([scared, went.size]).toEqual([sends, sends ? 1 : 0])
    expect(men.map((e) => e.hp)).toEqual(men.map((e) => e.maxHp))
  })

  it('počítač jde i jen podle zprávy, když krysaře nevidí, k cizí základně ne', () => {
    const sent = (home: number): Command[] => {
      const set = defaultSettings()
      const settings: MatchSettings = { ...set, nature: 'off', legends: true, players: [0, 1].map((i) => ({ ...set.players[0], bot: i === home ? 'hard' : null })) }
      const s = game(settings)
      Object.assign(s.players[home], { food: 0, wood: 0, gold: 0, stone: 0 })
      for (let i = 0; i < 3; i++) spawn(s, home, 'soldier', home ? 57 : 5, 5 + i) // jeden jde na zvědy
      startFog(s, 'hidden')
      sightSystem(s)
      pipes(s, 42, 14)
      if (!home) spawn(s, 0, 'house', 40, 20) // vidí ho, ale nejde na něj
      const out: Command[] = []
      for (let i = 0; i < 3 * SIM_HZ; i++) {
        step(s, SIM_DT)
        runBots(s, settings, (c) => out.push(c))
      }
      const { at } = s.nature!.events[0]
      return out.filter((c) => c.type === 'visit' || (c.type === 'move' && dist({ x: c.tx, y: c.ty }, at) < 5))
    }
    expect(sent(1)).not.toEqual([])
    expect(sent(1)[0].type).toBe('move')
    expect(sent(0)).toEqual([])
  })
})

/** Jak stav vidí hráč po síti. */
function seenBy(s: GameState, me: number): GameState {
  const view = createState(s.map)
  new SnapshotDecoder(me).apply(view, JSON.parse(JSON.stringify(new SnapshotEncoder(me).encode(s))) as SnapMsg)
  return view
}

describe('krysař v klientu', () => {
  const over = (e: Entity): Hover => ({ ...strangerOr(e), own: null, resource: null, ground: { gx: Math.round(e.x), gy: Math.round(e.y) } })

  it('pravý klik na něj pošle jen vojáky, vlastním kurzorem, útok za pochodu taky', () => {
    const s = game()
    const man = pipes(s)
    const [soldier, villager] = [spawn(s, WHO, 'soldier', 56, 9), spawn(s, WHO, 'villager', 56, 10)]
    run(s, 0.1)
    const view = seenBy(s, WHO)
    const [m, a, b] = [man, soldier, villager].map((e) => entityById(view, e.id)!)
    const order = resolveOrder(view, [a, b], over(m))
    expect(order).toEqual({ kind: 'shoo', commands: [{ type: 'visit', ids: [a.id], targetId: m.id }] })
    expect(resolveAttackMove(view, [a, b], over(m))).toEqual(order)
    expect(resolveOrder(view, [b], over(m)).kind).toBe('none')
    expect(markOf('shoo')).toBe('move')
    expect(cursorCss('shoo')).toContain('svg')
    expect(orderSound(order.commands[0], view.entities)).toBe('order_move')
    // za utíkajícím už se nechodí
    s.players[WHO].out = false
    Object.assign(spawn(s, WHO, 'soldier', man.x + 1, man.y), {})
    run(s, 0.1)
    const later = seenBy(s, WHO)
    expect(resolveOrder(later, [entityById(later, a.id)!], over(entityById(later, m.id)!)).kind).toBe('move')
  })

  it('u odvedených hra řekne, proč neposlouchají, ostatní z výběru rozkaz dostanou', () => {
    const s = game()
    const [lost, free] = [spawn(s, WHO, 'villager', 46, 9), spawn(s, WHO, 'villager', 57, 25)]
    pipes(s)
    run(s, 1)
    const view = seenBy(s, WHO)
    const [sent, refused]: [Command[], string[]] = [[], []]
    const driver = { settings: defaultSettings(), state: view, me: WHO, command: (c: Command) => void sent.push(c) } as unknown as SimDriver
    const commander = new Commander(driver, { refuse: (t) => void refused.push(t), confirm: () => {}, centerOn: () => {} })
    const ground: Hover = { enemy: null, own: null, resource: null, ground: { gx: 50, gy: 25 } }
    commander.select([lost.id])
    expect(commander.issue(ground).kind).toBe('none')
    commander.runSlot(0, false)
    commander.runKey({ type: 'demolish' })
    expect([sent, refused.length]).toEqual([[], 3])
    expect(new Set(refused)).toEqual(new Set(['Jde za krysařem a neposlouchá. Pošli ke krysaři vojáka.']))
    commander.select([lost.id, free.id])
    commander.issue(ground)
    expect(sent).toEqual([{ type: 'move', ids: [free.id], tx: 50, ty: 25 }])
    expect(unitInfo(view, entityById(view, lost.id)!).notes[0]).toBe('Jde za krysařem a neposlouchá')
    // soupeř vidí jen, že někam jde
    expect(entityById(seenBy(s, 0), lost.id)!.task).toBe('idle')
  })

  it('píská, dokud neutíká, a ohlásí se vlastní melodií', () => {
    const s = game()
    const man = pipes(s)
    const heard = (): string[] => {
      const ears = new Wildlife(() => 0.5)
      const out: string[] = []
      for (let t = 0; t < 14; t += 0.1) out.push(...(ears.advance(s, 0.1, (e) => e === man) ? ['pipe'] : []))
      return out
    }
    expect(heard().length).toBeGreaterThanOrEqual(2)
    man.carry = 0
    expect(heard()).toEqual([])
    expect(newsSound({ id: 1, kind: 'omen', player: WHO, nature: 'piper' }, WHO)).toBe('pipe')
  })
})
