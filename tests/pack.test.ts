import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { NATURE, NatureKind, OPEN } from '@shared/data/nature'
import { defaultSettings, MatchSettings, NatureLevel } from '@shared/match'
import { candidates, eventsFor, startEvent, startNature } from '@shared/sim/nature'
import { createMatch } from '@shared/sim/setup'
import { seesTile, startFog } from '@shared/sim/sight'
import { applyCommand } from '@shared/sim/step'
import { rerouteAround } from '@shared/sim/movement'
import { dist } from '@shared/sim/shots'
import { forgetSurvey } from '@shared/sim/spots'
import { Entity, GameState, spawn } from '@shared/sim/state'
import { befriend, flood, freeGame, run } from './helpers'

const MINUTE = 60 * SIM_HZ

/** Dva hráči s Town Center v horních rozích, 10. minuta. Příroda sama nic neplánuje, události spouští test. */
function game(over: Partial<MatchSettings> = {}, size = 60, secret = 1): GameState {
  const state = freeGame(2, size)
  const [player] = defaultSettings().players
  startNature(state, defaultSettings({ nature: 'low', players: [player, player], ...over }), secret)
  Object.assign(state.nature!, { nextAt: Infinity })
  state.tick = 10 * MINUTE
  return state
}

const wolves = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'wolf')
const halls = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'townCenter')
const nearestHall = (s: GameState, e: Entity): number => Math.min(...halls(s).map((h) => dist(h, e)))

/** Běží po sekundách a vrátí, jak nejblíž se vlci dostali k Town Center. */
function closest(s: GameState, seconds: number, owner: number): number {
  const hall = halls(s).find((h) => h.owner === owner)!
  let best = Infinity
  for (let i = 0; i < seconds * 4; i++) {
    run(s, 0.25)
    for (const w of wolves(s)) best = Math.min(best, dist(w, hall))
  }
  return best
}

describe('smečka', () => {
  it.each<[NatureLevel, number]>([['low', 4], ['medium', 4], ['high', 6]])('na %s přijde %i vlků po 15 s varování', (level, count) => {
    const s = game({ nature: level })
    const ev = startEvent(s, 'pack', 1)!
    expect((ev.on - ev.start) / SIM_HZ).toBe(15)
    expect((ev.until - ev.on) / SIM_HZ).toBe(90)
    run(s, 14)
    expect(wolves(s)).toHaveLength(0)
    run(s, 1.5)
    expect(wolves(s)).toHaveLength(count)
    for (const w of wolves(s)) expect(w.owner).toBe(-1)
  })

  it('projde do 20 dlaždic od základny a po 90 s se usadí aspoň 14 dlaždic od každého Town Center', () => {
    const s = game()
    const ev = startEvent(s, 'pack', 1)!
    const hall = halls(s)[1]
    // směr na minimapě: z divočiny ke kraji základny
    expect(ev.path).toHaveLength(2)
    expect(ev.path![1]).toEqual(ev.at)
    expect(dist(ev.at, hall)).toBeGreaterThanOrEqual(20)
    expect(dist(ev.at, hall)).toBeLessThanOrEqual(21.5)
    expect(dist(ev.path![0], hall)).toBeGreaterThan(20)
    const best = closest(s, 105, 1)
    expect(best).toBeGreaterThanOrEqual(19) // 20 bez jednoho kroku cesty
    expect(best).toBeLessThan(22)
    for (const w of wolves(s)) {
      expect(nearestHall(s, w)).toBeGreaterThanOrEqual(14)
      expect(w.route).toBeUndefined()
    }
  })

  it('napadne vesničana v cestě, strop škod jí neplatí a pak jde dál', () => {
    const s = game()
    const ev = startEvent(s, 'pack', 1)!
    const men = [0, 1, 2, 3, 4].map((i) => spawn(s, 1, 'villager', ev.at.x, ev.at.y + i * 0.3))
    run(s, 70)
    expect(men.filter((m) => s.entities.includes(m))).toHaveLength(0)
    expect(ev.toll).toEqual({})
    run(s, 40)
    for (const w of wolves(s)) expect(nearestHall(s, w)).toBeGreaterThanOrEqual(14)
  })

  it('vyrazí aspoň 20 dlaždic od základny a usadí se aspoň 14 od každého Town Center, ať vyjde kamkoli', () => {
    for (let secret = 1; secret <= 40; secret++) {
      const s = game({}, 80, secret)
      startEvent(s, 'pack', 1)
      run(s, 15)
      expect(wolves(s)).toHaveLength(4)
      for (const w of wolves(s)) expect(dist(w, halls(s)[1])).toBeGreaterThanOrEqual(20)
      run(s, 91)
      for (const w of wolves(s)) expect(nearestHall(s, w)).toBeGreaterThanOrEqual(14)
    }
  }, 30_000)

  it('ani stavba postavená do cesty ji nepustí k základně', () => {
    for (let secret = 1; secret <= 20; secret++) {
      const s = game({}, 80, secret)
      startEvent(s, 'pack', 1)
      run(s, 17)
      const way = wolves(s)[0].path
      const at = way[Math.floor(way.length / 2)]
      rerouteAround(s, [spawn(s, 1, 'house', at.x, at.y)])
      expect(closest(s, 40, 1)).toBeGreaterThanOrEqual(19)
    }
  }, 30_000)

  it('dojde na místo, i když cíl mezitím prohraje', () => {
    const s = game()
    startEvent(s, 'pack', 1)
    run(s, 20)
    s.players[1].out = true
    s.entities = s.entities.filter((e) => e.owner !== 1)
    run(s, 90)
    expect(wolves(s)).toHaveLength(4)
    for (const w of wolves(s)) {
      expect(w.route).toBeUndefined()
      expect(nearestHall(s, w)).toBeGreaterThanOrEqual(14)
    }
  })
})

describe('co o smečce ví cizí', () => {
  /** Smečka jde na hráče 1 po řádku 30 k jeho základně, hráč 0 vidí jen `tiles`. */
  function sighted(tiles: [number, number][], friends = false) {
    const s = game()
    if (friends) befriend(s, 0, 1)
    startFog(s, 'hidden')
    s.fog!.seen.fill(0)
    for (const [x, y] of tiles) s.fog!.seen[y * s.map.size + x] |= 1
    startEvent(s, 'pack', 1, { at: { x: 45, y: 30 }, radius: 4, path: [{ x: 10, y: 30 }, { x: 45, y: 30 }], to: { x: 20, y: 50 } })
    const of = (p: number) => ({ event: eventsFor(s, p)[0], news: s.news.find((n) => n.nature === 'pack' && n.to!.includes(p))! })
    return { cizi: of(0), cil: of(1) }
  }

  it('z jedné dlaždice u cesty pozná jen to místo, ne kam vede', () => {
    const { cizi, cil } = sighted([[20, 32]])
    expect(cizi.event).toMatchObject({ at: { x: 20, y: 30 }, path: [{ x: 20, y: 30 }, { x: 20, y: 30 }] })
    expect(cizi.news).toMatchObject({ x: 20, y: 30, player: -1 })
    expect(cil.event).toMatchObject({ at: { x: 45, y: 30 }, path: [{ x: 10, y: 30 }, { x: 45, y: 30 }] })
    expect(cil.news).toMatchObject({ x: 45, y: 30, player: 1 })
  })

  it('kdo vidí kus cesty, dostane ten kus a tím i směr', () => {
    const { cizi } = sighted([[15, 30], [22, 33]])
    expect(cizi.event).toMatchObject({ at: { x: 22, y: 30 }, path: [{ x: 15, y: 30 }, { x: 22, y: 30 }] })
  })

  it('kdo nevidí nic, místo nezná, spojenec cíle zná celou cestu', () => {
    const { cizi } = sighted([[20, 36]])
    expect([cizi.event.at, cizi.event.path, cizi.news.x]).toEqual([undefined, undefined, undefined])
    expect(sighted([], true).cizi.event).toMatchObject({ at: { x: 45, y: 30 }, path: [{ x: 10, y: 30 }, { x: 45, y: 30 }] })
  })
})

const deer = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'deer')

describe('tah zvěře', () => {
  it('8 srn přejde mapu přes střed a na protějším kraji zmizí', () => {
    const s = game()
    const ev = startEvent(s, 'herd')!
    expect(ev.targets).toEqual([])
    expect(ev.path).toHaveLength(3)
    const [start, middle, end] = ev.path!
    expect(dist(middle, { x: 30, y: 30 })).toBeLessThanOrEqual(8)
    const side = (at: { x: number; y: number }): number[] => [at.x, 59 - at.x, at.y, 59 - at.y]
    expect(side(start).some((d, i) => d < 5 && side(end)[i ^ 1] < 5)).toBe(true)
    run(s, 0.1)
    expect(deer(s)).toHaveLength(8)
    const passed = new Set<number>()
    for (let i = 0; i < 180; i++) {
      run(s, 1)
      for (const d of deer(s)) if (dist(d, middle) < 6) passed.add(d.id)
    }
    expect(passed.size).toBe(8)
    expect(deer(s)).toHaveLength(0)
  })

  it('jde rychlostí 1,5 a přejde i velkou mapu, než událost skončí', () => {
    const s = game({}, 96)
    const ev = startEvent(s, 'herd')!
    run(s, 2)
    const { x, y } = deer(s)[0]
    run(s, 4)
    const walked = Math.hypot(deer(s)[0].x - x, deer(s)[0].y - y) / 4
    expect(walked).toBeGreaterThan(1.3)
    expect(walked).toBeLessThan(1.6)
    run(s, (ev.until - s.tick) / SIM_HZ)
    expect(deer(s)).toHaveLength(0)
  })

  it('vesničan táhnoucí srnu dožene a uloví jako každou jinou', () => {
    const s = game({}, 96)
    const ev = startEvent(s, 'herd')!
    run(s, 10)
    const prey = deer(s)[0]
    const [start] = ev.path!
    // vyráží zezadu, 8 dlaždic za stádem
    const back = 8 / dist(prey, start)
    const man = spawn(s, 0, 'villager', Math.round(prey.x + (start.x - prey.x) * back), Math.round(prey.y + (start.y - prey.y) * back))
    applyCommand(s, { type: 'attack', ids: [man.id], targetId: prey.id })
    run(s, 40)
    expect(prey.hp).toBe(0)
    expect(s.players[0].food).toBeGreaterThan(0)
    expect(ev.toll).toEqual({})
  })

  it('zastaví-li někdo cíl stavbou, dojdou o kus vedle a zmizí', () => {
    const s = game()
    const ev = startEvent(s, 'herd')!
    run(s, 1)
    const end = ev.path![2]
    spawn(s, 0, 'house', end.x, end.y)
    forgetSurvey(s)
    run(s, 180)
    expect(deer(s)).toHaveLength(0)
  })

  it('od dosaženého bodu jde hned dál', () => {
    const s = game()
    const lone = spawn(s, -1, 'deer', 20, 30)
    lone.route = [{ x: 20, y: 30 }, { x: 40, y: 30 }]
    run(s, 0.5) // jedno rozhlédnutí
    expect(lone.path.at(-1)).toEqual({ x: 40, y: 30 })
  })

  it('vyplašená uteče a pak pokračuje', () => {
    const s = game()
    const ev = startEvent(s, 'herd')!
    run(s, 10)
    const prey = deer(s)[0]
    const { x, y } = prey
    const scout = spawn(s, 0, 'scoutCavalry', Math.round(x), Math.round(y))
    run(s, 1)
    expect(Math.hypot(prey.x - x, prey.y - y)).toBeGreaterThan(2) // vyplašená běží naplno
    s.entities = s.entities.filter((e) => e !== scout)
    run(s, 8)
    expect(dist(prey, ev.path![2])).toBeLessThan(dist({ x, y }, ev.path![2]))
    run(s, 180)
    expect(deer(s)).toHaveLength(0)
  })
})

describe('kdo o dobré události ví', () => {
  it('místo a dráhu stáda dostane i ten, kdo z nich nic nevidí', () => {
    const s = game({}, 96)
    s.entities = s.entities.filter((e) => e.owner !== 1)
    startFog(s, 'hidden')
    const ev = startEvent(s, 'herd')!
    const [seen] = eventsFor(s, 1)
    for (const p of ev.path!) expect(seesTile(s, 1, p.x, p.y)).toBe(false)
    expect(seen.at).toEqual(ev.at)
    expect(seen.radius).toBe(ev.radius)
    expect(seen.path).toEqual(ev.path)
    expect(s.news.find((n) => n.nature === 'herd' && n.to!.includes(1))).toMatchObject(ev.at)
  })

  it('všem jsou otevřené dobré události a mlha, škodlivé zůstávají skryté', () => {
    for (const [kind, { harm }] of Object.entries(NATURE)) expect([kind, OPEN.has(kind as NatureKind)]).toEqual([kind, !harm || kind === 'fog'])
  })
})

describe('tah zvěře v Temném lese', () => {
  // ke krajům se odsud dá jen přes mýtiny základen
  it('projde i kolem základny, když jinudy cesta nevede', () => {
    for (const size of [120, 180]) {
      const [p] = defaultSettings().players
      const s = createMatch(defaultSettings({ seed: 1, size: size as 120, mapType: 'blackForest', nature: 'high', players: [p, p, p, p] }), 1)
      s.nature!.nextAt = Infinity
      s.tick = 10 * MINUTE
      expect(startEvent(s, 'herd')).not.toBeNull()
    }
  })
})

describe('kam se nedá dojít', () => {
  const wall = (s: GameState, x0: number, y0: number, x1: number, y1: number): void => flood(s.map, x0, y0, x1, y1)

  it('k základně za vodou smečka nepřijde', () => {
    const s = game()
    wall(s, 40, 14, 59, 17)
    wall(s, 40, 0, 43, 17)
    // oběť je na ostrůvku v rohu, do 20 dlaždic od ní nic průchozího
    wall(s, 26, 0, 39, 28)
    wall(s, 40, 18, 59, 28)
    expect(startEvent(s, 'pack', 1)).toBeNull()
    expect(startEvent(s, 'pack', 0)).not.toBeNull()
  })

  it('bez cesty přes střed stádo nepřijde', () => {
    const s = game()
    wall(s, 18, 18, 41, 41)
    expect(startEvent(s, 'herd')).toBeNull()
  })

  it('na Ostrovech se ani jedna nespustí', () => {
    for (const mood of ['both', 'harsh', 'good'] as const) {
      expect(candidates('high', mood, 'islands')).not.toContain('pack')
      expect(candidates('high', mood, 'islands')).not.toContain('herd')
    }
    for (const seed of [1, 2, 3]) {
      const s = createMatch(defaultSettings({ seed, size: 120, mapType: 'islands', nature: 'high' }), 1)
      s.tick = 10 * MINUTE
      expect(startEvent(s, 'pack', 0)).toBeNull()
      expect(startEvent(s, 'herd')).toBeNull()
    }
  })
})
