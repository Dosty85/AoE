import { describe, expect, it } from 'vitest'
import { SIM_DT, SIM_HZ } from '@shared/constants'
import { MERCENARY, METEOR, NATURE, WRECK } from '@shared/data/nature'
import { guards, threats } from '@shared/sim/ai/army'
import { crater, fetchGifts } from '@shared/sim/ai/gifts'
import { memoryOf } from '@shared/sim/ai/memory'
import { look } from '@shared/sim/ai/view'
import { protectWorkers } from '@shared/sim/ai/villagers'
import { Difficulty, defaultSettings } from '@shared/match'
import { runBots } from '@shared/sim/ai'
import { NatureEvent, startEvent, startNature } from '@shared/sim/nature'
import { startFog } from '@shared/sim/sight'
import { Entity, GameState, Vec, entityById, spawn } from '@shared/sim/state'
import { Command, applyCommand, step } from '@shared/sim/step'
import { freeGame, putResource } from './helpers'

const settingsOf = (bot: Difficulty) => {
  const set = defaultSettings()
  return { ...set, nature: 'high' as const, players: [{ ...set.players[0], bot }, { ...set.players[0], bot: null }] }
}
const LEVELS: readonly Difficulty[] = ['beginner', 'easy', 'medium', 'hard']

/** Počítač má Town Center vlevo nahoře, tři dřevorubce a tři vojáky, soupeř je vpravo nahoře. Události spouští test. */
function game(gold = 0): { s: GameState; men: Entity[]; troops: Entity[] } {
  const s = freeGame(2, 60)
  startNature(s, settingsOf('hard'), 1)
  s.nature!.nextAt = Infinity
  Object.assign(s.players[0], { food: 0, wood: 0, gold, stone: 0 })
  spawn(s, 0, 'lumberCamp', 8, 13)
  for (let y = 11; y <= 13; y++) putResource(s.map, 11, y, 'wood', 900)
  const men = [11, 12, 13].map((y) => spawn(s, 0, 'villager', 12, y))
  men.forEach((m, i) => applyCommand(s, { type: 'gather', ids: [m.id], gx: 11, gy: 11 + i }))
  return { s, men, troops: [0, 1, 2].map((i) => spawn(s, 0, 'soldier', 13 + i, 9)) }
}

function play(s: GameState, bot: Difficulty, seconds: number, each?: () => void): Command[] {
  const sent: Command[] = []
  for (let i = 0; i < seconds * SIM_HZ; i++) {
    runBots(s, settingsOf(bot), (c) => {
      sent.push(c)
      applyCommand(s, c)
    })
    step(s, SIM_DT)
    each?.()
  }
  return sent
}
const gift = (s: GameState, kind: 'pilgrims' | 'mercenary' | 'wreck' | 'whale' | 'meteor', at: Vec): NatureEvent => startEvent(s, kind, undefined, { at, radius: 2 })!
const METEOR_FALLS = NATURE.meteor.warn + 1 // s
const NEAR = { x: 17, y: 12 }
const FAR = { x: 30, y: 28 }
it('zapomenutého čísla mezi posly si počítač nevšímá', () => {
  const { s, men } = game()
  gift(s, 'pilgrims', NEAR)
  const sent = () => [...memoryOf(s, 0).gifts.values()].find((o) => o.ids.length)
  for (let i = 0; i < 100 && !sent(); i++) play(s, 'hard', 0.05)
  const g = sent()!
  g.ids = [999_999, men[0].id]
  const v = look(s, 0, 'hard', () => {})
  expect(() => protectWorkers(v, [])).not.toThrow()
  expect(() => fetchGifts(v, [])).not.toThrow()
  expect(g.ids).not.toContain(999_999)
})

/** Kolikrát se pro dar někdo vydal. */
function countTrips(s: GameState): { each: () => void; trips: () => number } {
  let [n, before] = [0, 0]
  const each = (): void => {
    const out = [...memoryOf(s, 0).gifts.values()].reduce((sum, g) => sum + g.ids.length, 0)
    if (out && !before) n++
    before = out
  }
  return { each, trips: () => n }
}
const count = (s: GameState, kind: string): number => s.entities.filter((e) => e.owner === 0 && e.kind === kind).length

describe('počítač bere dary', () => {
  it.each(LEVELS)('%s: poutníky u základny vezme každý, ty uprostřed mapy jen střední a těžký', (bot) => {
    for (const [at, takes] of [[NEAR, true], [FAR, bot === 'medium' || bot === 'hard']] as const) {
      const { s } = game()
      gift(s, 'pilgrims', at)
      play(s, bot, 40)
      expect(count(s, 'villager')).toBe(takes ? 5 : 3)
    }
  })

  it.each(LEVELS)('%s: zlato z vraku sebere vesničan a vrátí se ke své práci', (bot) => {
    for (const [at, takes] of [[NEAR, true], [FAR, bot === 'medium' || bot === 'hard']] as const) {
      const { s, men } = game()
      gift(s, 'wreck', at)
      const sent = play(s, bot, 60)
      expect(s.players[0].gold).toBe(takes ? WRECK.piles * WRECK.each : 0)
      // kdo šel, dostal po sebrání zpátky přesně ten strom, u kterého kácel
      const went = men.filter((m) => sent.some((c) => c.type === 'move' && c.ids.includes(m.id)))
      expect(went).toHaveLength(takes ? 1 : 0)
      for (const m of went) expect(sent).toContainEqual({ type: 'gather', ids: [m.id], gx: 11, gy: 11 + men.indexOf(m) })
      expect(men.map((m) => m.task)).toEqual(men.map(() => 'gather'))
    }
  })

  it('pro zlato, které leží v mlze jinde, nejde: ví jen o tom, co vidí', () => {
    const { s } = game()
    s.items.push({ id: s.nextId++, kind: 'gold', x: 40, y: 12, gold: 60 })
    startFog(s, 'explored')
    gift(s, 'wreck', NEAR)
    play(s, 'hard', 50)
    expect(s.players[0].gold).toBe(WRECK.piles * WRECK.each)
  })

  it.each(['explored', 'hidden'] as const)('k vybranému vraku se nevrací, ani když ho zakryje mlha (%s)', (fog) => {
    const { s } = game()
    startFog(s, fog)
    gift(s, 'wreck', FAR)
    const { each, trips } = countTrips(s)
    play(s, 'hard', 200, each)
    expect(s.players[0].gold).toBe(WRECK.piles * WRECK.each)
    expect(trips()).toBe(1)
  })

  it('když zlato sebral jiný, zjistí to jednou a dost', () => {
    const { s } = game()
    startFog(s, 'explored')
    gift(s, 'wreck', FAR)
    s.items = []
    const { each, trips } = countTrips(s)
    play(s, 'hard', 200, each)
    expect(trips()).toBe(1)
  })

  it('vesničan napadený cestou pro dar uteče domů a znovu nejde', () => {
    const { s, men } = game()
    gift(s, 'wreck', FAR)
    play(s, 'hard', 5)
    const man = men.find((m) => [...memoryOf(s, 0).gifts.values()][0].ids.includes(m.id))!
    spawn(s, 1, 'knight', man.x + 4, man.y + 2)
    spawn(s, 1, 'knight', man.x + 2, man.y + 4)
    const sent = play(s, 'hard', 2)
    expect(sent.some((c) => c.type === 'gather' && c.ids.includes(man.id))).toBe(true)
    const { each, trips } = countTrips(s)
    play(s, 'hard', 40, each)
    expect(trips()).toBe(0)
  })

  it.each([['rytíři', 1, 'knight'], ['vlci', -1, 'wolf']] as const)('vesničan, který jde daleko, se před nepřáteli otočí hned: %s', (_, owner, foe) => {
    const { s, men } = game()
    gift(s, 'wreck', { x: 12, y: 50 })
    play(s, 'hard', 2)
    const man = men.find((m) => [...memoryOf(s, 0).gifts.values()][0].ids.includes(m.id))!
    const met = man.y
    for (const [x, y] of [[3, 1], [1, 3]]) spawn(s, owner, foe, Math.round(man.x) + x, Math.round(man.y) + y)
    const { each, trips } = countTrips(s)
    const sent = play(s, 'hard', 3)
    expect(sent.some((c) => 'ids' in c && c.ids.includes(man.id))).toBe(true)
    play(s, 'hard', 20, () => {
      each()
      expect(man.y).toBeLessThan(met + 4)
    })
    expect(trips()).toBe(0)
  })

  it('kdo cestou uhýbá blesku, ten pak pro dar dojde', () => {
    const { s } = game()
    gift(s, 'pilgrims', NEAR)
    play(s, 'hard', 1)
    const man = s.entities.find((e) => e.owner === 0 && e.path.length && e.path[e.path.length - 1].x === NEAR.x)!
    const ev = startEvent(s, 'storm', 0)!
    const at = { x: man.x, y: man.y }
    Object.assign(ev, { on: s.tick - 1, until: s.tick + 45 * SIM_HZ, marks: [{ ...at, at: s.tick + 3 * SIM_HZ }] })
    play(s, 'hard', 20)
    expect(man.hp).toBe(man.maxHp)
    expect(count(s, 'villager')).toBe(5)
  })

  it('k cizí základně pro dar nejde a kam se dojít nedá, tam nikoho nepošle', () => {
    const { s } = game()
    gift(s, 'pilgrims', { x: 50, y: 40 })
    const wall = game()
    for (let y = 0; y < 60; y++) spawn(wall.s, 1, 'stoneWall', 25, y)
    gift(wall.s, 'pilgrims', FAR)
    for (const g of [s, wall.s]) {
      play(g, 'hard', 40, () => expect(g.entities.some((e) => e.owner === 0 && e.x > 26)).toBe(false))
      expect(count(g, 'villager')).toBe(3)
    }
  })
})

describe('počítač a žoldák', () => {
  it.each(LEVELS)('%s: najme ho, kdo na něj má, od střední obtížnosti', (bot) => {
    const { s } = game(MERCENARY.price)
    const merc = entityById(s, gift(s, 'mercenary', FAR).ids![0])!
    const sent = play(s, bot, 45)
    const hires = bot === 'medium' || bot === 'hard'
    expect(merc.owner).toBe(hires ? 0 : -1)
    expect(sent.some((c) => c.type === 'visit')).toBe(hires)
  })

  it('když mu cestou dojde zlato, jde dál a počká', () => {
    const { s } = game(MERCENARY.price)
    const merc = entityById(s, gift(s, 'mercenary', FAR).ids![0])!
    const { each, trips } = countTrips(s)
    play(s, 'hard', 2, each)
    for (let i = 0; i < 4; i++) {
      s.players[0].gold = i % 2 ? MERCENARY.price : 0
      play(s, 'hard', 1, each)
    }
    s.players[0].gold = 0
    play(s, 'hard', 40, each)
    expect(merc.owner).toBe(-1)
    s.players[0].gold = MERCENARY.price
    play(s, 'hard', 5, each)
    expect(merc.owner).toBe(0)
    expect(trips()).toBe(1)
  })

  it('bez zlata k němu ani nejde', () => {
    const { s } = game(MERCENARY.price - 1)
    gift(s, 'mercenary', FAR)
    play(s, 'hard', 30, () => expect(s.entities.some((e) => e.owner === 0 && e.x > 24)).toBe(false))
  })
})

describe('počítač a kupec', () => {
  /** Kupec jde středem mapy shora dolů. */
  function trade(s: GameState): Entity {
    const at = { x: 28, y: 28 }
    const ev = startEvent(s, 'merchant', undefined, { at, radius: 4, path: [{ x: 28, y: 3 }, at, { x: 28, y: 56 }] })!
    return entityById(s, ev.ids![0])!
  }
  const guarding = (s: GameState, man: Entity): number => s.entities.filter((e) => e.owner === 0 && e.task === 'guard' && e.site === man.id).length

  it.each(LEVELS)('%s: hlídá ho jen těžký, dvěma vojáky, a nikdy ho neokrade', (bot) => {
    const { s } = game()
    const man = trade(s)
    const sent = play(s, bot, 90)
    expect(guarding(s, man)).toBe(bot === 'hard' ? 2 : 0)
    expect(s.players[0].gold > 30).toBe(bot === 'hard')
    expect(sent.filter((c) => c.type === 'visit' || (c.type === 'attack' && c.targetId === man.id))).toEqual([])
    expect(man.carry).toBe(150)
  })

  it('když základně hrozí nebezpečí, doprovod se vrátí', () => {
    const { s } = game()
    const man = trade(s)
    play(s, 'hard', 40)
    expect(guarding(s, man)).toBe(2)
    for (let i = 0; i < 3; i++) spawn(s, 1, 'knight', 14 + i, 16)
    play(s, 'hard', 3)
    expect(guarding(s, man)).toBe(0)
  })

  it('k okradenému se nevrací, ani když jim zmizí v mlze', () => {
    const { s } = game()
    startFog(s, 'explored')
    const man = trade(s)
    s.nature!.events[0].until += 120 * SIM_HZ // ať je do půlky cesty ještě daleko
    const { each, trips } = countTrips(s)
    play(s, 'hard', 130, each)
    expect(guarding(s, man)).toBe(2)
    man.carry = 0
    play(s, 'hard', 3, each)
    Object.assign(man, { x: 50, y: 55, path: [], route: [{ x: 3, y: 56 }] })
    play(s, 'hard', 40, each)
    expect(trips()).toBe(1)
  })

  it('okradený kupec nezavře cestu k druhému, který jde zároveň', () => {
    const { s } = game()
    const at = { x: 20, y: 28 }
    const other = startEvent(s, 'merchant', undefined, { at, radius: 4, path: [{ x: 20, y: 3 }, at, { x: 20, y: 56 }] })!
    entityById(s, other.ids![0])!.carry = 0
    const man = trade(s)
    play(s, 'hard', 40)
    expect(guarding(s, man)).toBe(2)
  })

  it('když jeden ze strážců bojuje, druhý nedostává pořád stejný rozkaz', () => {
    const { s } = game()
    const man = trade(s)
    startFog(s, 'explored')
    play(s, 'hard', 1.1)
    const ids = [...memoryOf(s, 0).gifts.values()].flatMap((g) => g.ids)
    expect(ids).toHaveLength(2)
    const [a, b] = ids.map((id) => entityById(s, id)!)
    const foe = spawn(s, 1, 'house', Math.round(a.x) + 3, Math.round(a.y) + 3)
    const moves: Command[] = []
    for (let i = 0; i < 5; i++) {
      a.target = foe.id
      moves.push(...play(s, 'hard', 1).filter((c) => c.type === 'move' && c.ids.includes(b.id)))
    }
    expect(man.carry).toBe(150)
    expect(moves).toEqual([])
  })

  it('kdo jde ke kupci, ten nepatří mezi obránce', () => {
    const { s } = game()
    trade(s)
    play(s, 'hard', 3)
    const ids = [...memoryOf(s, 0).gifts.values()].flatMap((g) => g.ids)
    expect(ids).toHaveLength(2)
    expect(guards(look(s, 0, 'hard', () => {})).filter((e) => ids.includes(e.id))).toEqual([])
  })

  it('po něm se vojáci vrátí domů', () => {
    const { s, troops } = game()
    const man = trade(s)
    play(s, 'hard', 40)
    man.carry = 0
    play(s, 'hard', 40)
    for (const e of troops) expect(e.x).toBeLessThan(20)
  })
})

describe('počítač, meteorit a velryba', () => {
  function rich() {
    const g = game()
    for (let i = 0; i < 11; i++) applyCommand(g.s, { type: 'gather', ids: [spawn(g.s, 0, 'villager', 12, 10 + (i % 5)).id], gx: 11, gy: 12 })
    g.s.players[0].wood = 400
    return g
  }

  /** Levní hráči mají malou vesnici, těm stačí osm lidí. */
  function village(bot: Difficulty) {
    const g = rich()
    if (bot === 'beginner') g.s.entities = g.s.entities.filter((e, _, all) => e.owner !== 0 || e.kind !== 'villager' || all.filter((o) => o.owner === 0 && o.kind === 'villager').indexOf(e) < 9)
    return g.s
  }
  const mined = (s: GameState): boolean => s.map.tiles.filter((t) => t.resource === 'gold').reduce((n, t) => n + t.amount, 0) < 3 * METEOR.gold
  const BY_HOME = { x: 18, y: 14 }
  const UNSEEN = { x: 20, y: 5 } // u základny, ale nikdo tam nedohlédne

  it.each(LEVELS)('%s: u meteoritu postaví důl a těží, lehčí jen u základny', (bot) => {
    for (const [at, takes] of [[UNSEEN, true], [FAR, bot === 'medium' || bot === 'hard']] as const) {
      const s = village(bot)
      startFog(s, 'hidden')
      gift(s, 'meteor', at)
      play(s, bot, 120)
      expect(mined(s)).toBe(takes)
    }
  })

  it.each(['medium', 'hard'] as const)('%s: na neznámé místo se dojde jeden podívat, voják dřív než vesničan, a pak se tam těží', (bot) => {
    const { s, troops } = rich()
    startFog(s, 'hidden')
    gift(s, 'meteor', FAR)
    const { each, trips } = countTrips(s)
    const went = new Set<number>()
    play(s, bot, 160, () => {
      each()
      for (const g of memoryOf(s, 0).gifts.values()) for (const id of g.ids) went.add(id)
    })
    expect(trips()).toBe(1)
    expect([...went]).toHaveLength(1)
    expect(troops.map((e) => e.id)).toContain([...went][0])
    expect(mined(s)).toBe(true)
  })

  /** Vesničan se jde podívat k neznámému meteoritu, vojáci žádní nejsou. */
  function lookout() {
    const { s } = rich()
    s.entities = s.entities.filter((e) => e.kind !== 'soldier')
    startFog(s, 'hidden')
    gift(s, 'meteor', FAR)
    const goer = (): Entity | undefined => [...memoryOf(s, 0).gifts.values()].flatMap((g) => g.ids).map((id) => entityById(s, id)!)[0]
    const until = (seconds: number, done: () => boolean): boolean => {
      for (let i = 0; i < seconds && !done(); i++) play(s, 'hard', 1)
      return done()
    }
    const ambush = (n: number): Entity[] => {
      const { x, y } = goer()!
      return Array.from({ length: n }, (_, i) => spawn(s, -1, 'wolf', Math.round(x) + 2, Math.round(y) + i))
    }
    return { s, goer, until, ambush }
  }

  it('po napadení se k meteoritu chvíli nechodí, podruhé už vůbec', () => {
    const { s, goer, until, ambush } = lookout()
    const clear = (wolves: Entity[]): void => void (s.entities = s.entities.filter((e) => !wolves.includes(e)))
    expect(until(40, () => !!goer())).toBe(true)
    play(s, 'hard', 3)
    const first = ambush(3)
    expect(until(3, () => !goer())).toBe(true)
    clear(first)
    expect(until(50, () => !!goer())).toBe(false)
    expect(until(30, () => !!goer())).toBe(true)
    play(s, 'hard', 7) // ať je dost daleko od základny
    const second = ambush(3)
    expect(until(3, () => !goer())).toBe(true)
    clear(second)
    expect(until(150, () => !!goer())).toBe(false)
  })

  it('když vesničan cestou padne, hned za ním nikdo nejde', () => {
    const { s, goer, until } = lookout()
    expect(until(40, () => !!goer())).toBe(true)
    goer()!.hp = 0
    play(s, 'hard', 1)
    expect(until(50, () => !!goer())).toBe(false)
    expect(until(30, () => !!goer())).toBe(true)
  })

  it('voják, který padne v mlze, se nenahrazuje bez konce', () => {
    const { s, until } = lookout()
    for (let i = 0; i < 6; i++) spawn(s, 0, 'soldier', 13 + i, 9)
    const goer = (): Entity | undefined => [...memoryOf(s, 0).gifts.values()].flatMap((g) => g.ids).map((id) => entityById(s, id)!)[0]
    let fallen = 0
    while (fallen < 6 && until(80, () => !!goer())) {
      goer()!.hp = 0
      fallen++
      play(s, 'hard', 1)
    }
    expect(fallen).toBe(2)
  })

  it.each(['blesk', 'tornádo'] as const)('koho cestou zabije %s, toho hned vystřídá další', (what) => {
    const { s, goer, until } = lookout()
    expect(until(40, () => !!goer())).toBe(true)
    play(s, 'hard', 2)
    const { id, x, y } = goer()!
    if (what === 'blesk') {
      const ev = startEvent(s, 'storm', 0)!
      Object.assign(ev, { on: s.tick - 1, until: s.tick + 45 * SIM_HZ, marks: [{ x, y, at: s.tick }] })
    } else {
      const ev = startEvent(s, 'tornado', 0, { at: { x, y }, radius: 1.5, path: [{ x, y }, { x: 58, y }] })!
      Object.assign(ev, { on: s.tick - 1, until: s.tick + 20 * SIM_HZ })
    }
    goer()!.hp = 0
    play(s, 'hard', 1)
    expect(goer()?.id).not.toBe(id)
    expect(until(15, () => !!goer())).toBe(true)
  })

  it('po napadení se u meteoritu chvíli ani nestaví', () => {
    const { s } = rich()
    s.players[0].wood = 0 // ať zatím nestaví
    gift(s, 'meteor', FAR)
    play(s, 'hard', METEOR_FALLS)
    const [g] = memoryOf(s, 0).gifts.values()
    for (const [rest, builds] of [[s.tick + 60 * SIM_HZ, false], [s.tick, true]] as const) {
      g.rest = rest
      expect(!!crater(look(s, 0, 'hard', () => {}))).toBe(builds)
    }
  })

  it('koho z cesty odvolá, toho hned zase hlídá před vlky', () => {
    const { s, goer, until, ambush } = lookout()
    expect(until(40, () => !!goer())).toBe(true)
    play(s, 'hard', 7)
    const { id } = goer()!
    for (const g of memoryOf(s, 0).gifts.values()) g.over = true
    for (const w of ambush(3)) w.act = 'fight'
    const sent: Command[] = []
    const v = look(s, 0, 'hard', (c) => sent.push(c), 'balanced', 'arabia', true)
    const foes = threats(v)
    fetchGifts(v, foes)
    expect(goer()).toBeUndefined()
    const before = sent.length
    protectWorkers(v, foes)
    expect(sent.slice(before).some((c) => 'ids' in c && c.ids.includes(id))).toBe(true)
  })

  it('kdo se cestou ubrání, ten jde dál', () => {
    const { s, goer, until, ambush } = lookout()
    expect(until(40, () => !!goer())).toBe(true)
    play(s, 'hard', 3)
    const man = goer()!
    const [wolf] = ambush(1)
    wolf.hp = 5
    expect(until(15, () => wolf.hp <= 0)).toBe(true)
    expect(goer()).toBe(man)
    expect(until(20, () => Math.hypot(man.x - FAR.x, man.y - FAR.y) < 6)).toBe(true)
  })

  it.each(LEVELS)('%s: k velrybě dál od skladu postaví mlýn, lehčí jen u základny', (bot) => {
    for (const [at, takes] of [[BY_HOME, true], [{ x: 24, y: 18 }, bot === 'medium' || bot === 'hard']] as const) {
      const s = village(bot)
      startFog(s, 'explored')
      gift(s, 'whale', at)
      play(s, bot, 60)
      const mill = s.entities.find((e) => e.owner === 0 && e.kind === 'mill')
      expect(!!mill && Math.hypot(mill.x - at.x, mill.y - at.y) < 7).toBe(takes)
    }
  })

  it.each(['beginner', 'easy'] as const)('%s: kvůli srnám mlýn dál nestaví', (bot) => {
    const s = village(bot)
    for (let i = 0; i < 6; i++) spawn(s, -1, 'deer', 17 + (i % 3), 14 + (i % 2))
    play(s, bot, 60)
    expect(s.entities.some((e) => e.owner === 0 && e.kind === 'mill')).toBe(false)
  })
})
