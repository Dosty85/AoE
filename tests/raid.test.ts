import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { Age } from '@shared/data/ages'
import { MERCHANT, NATURE, RAID, RAID_TROOP } from '@shared/data/nature'
import { UNIT_KINDS, UNITS } from '@shared/data/units'
import { defaultSettings, MapType, MatchSettings } from '@shared/match'
import { hostile } from '@shared/sim/diplomacy'
import { eventsFor, NatureEvent, startEvent, startNature } from '@shared/sim/nature'
import { leaveBand } from '@shared/sim/nature/band'
import { rob } from '@shared/sim/nature/merchant'
import { summarize } from '@shared/sim/score'
import { dist } from '@shared/sim/shots'
import { canSee, startFog } from '@shared/sim/sight'
import { speedOf } from '@shared/sim/movement'
import { Entity, EntityKind, GameState, createState, isWorker, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { unitFrame, WILD } from '../client/src/render/frames'
import { entityColor } from '../client/src/ui/players'
import { befriend, flood, freeGame, run } from './helpers'

const MINUTE = 60 * SIM_HZ

/** Hráči s Town Center v rozích, 10. minuta. Příroda sama nic neplánuje, události spouští test. */
function game(over: Partial<MatchSettings> = {}, { size = 80, players = 2, secret = 1 } = {}): GameState {
  const state = freeGame(players, size)
  const [player] = defaultSettings().players
  startNature(state, defaultSettings({ nature: 'medium', players: Array(players).fill(player), ...over }), secret)
  Object.assign(state.nature!, { nextAt: Infinity })
  state.tick = 10 * MINUTE
  return state
}

const raiders = (s: GameState): Entity[] => s.entities.filter((e) => e.raider)
const hall = (s: GameState, owner: number): Entity => s.entities.find((e) => e.owner === owner && e.kind === 'townCenter')!
const edge = (s: GameState, { x, y }: { x: number; y: number }): number => Math.min(x, y, s.map.size - 1 - x, s.map.size - 1 - y)
const alive = (s: GameState, e: Entity): boolean => s.entities.includes(e)
/** Vydrží všechno, ať je vidět, na koho se jde. */
const tough = (e: Entity): Entity => Object.assign(e, { hp: 1e5, maxHp: 1e5 })
const hurt = (e: Entity): boolean => e.hp < e.maxHp

/** Vesničané hráče 0 u tábora kus od základny: dva blíž, jeden nejdál. */
function camp(s: GameState): { near: Entity[]; far: Entity } {
  const near = [0, 1].map((i) => spawn(s, 0, 'villager', 12 + i, 8))
  return { near, far: spawn(s, 0, 'villager', 24, 22) }
}

/** Vesničan hráče na ostrůvku uprostřed vody, dál od základny než kdokoli jiný. */
function islet(s: GameState, owner = 0): Entity {
  flood(s.map, 30, 0, 40, 10)
  for (let y = 3; y <= 7; y++) for (let x = 33; x <= 37; x++) Object.assign(s.map.tiles[y * s.map.size + x], { terrain: 'grass', blocked: false })
  return spawn(s, owner, 'villager', 35, 5)
}

/** Palisáda kolem základny hráče 0. */
function wallOff(s: GameState): void {
  for (let i = 0; i <= 16; i++) for (const [x, y] of [[16, i], [i, 16]]) if (!s.map.tiles[y * s.map.size + x].blocked) spawn(s, 0, 'palisadeWall', x, y)
}

/** Nájezd na hráče 0, který právě vyrazil z daného místa. */
function raid(s: GameState, from = { x: 34, y: 30 }, at = { x: 24, y: 22 }): { ev: NatureEvent; men: Entity[] } {
  const ev = startEvent(s, 'raid', 0, { at, radius: 4, path: [from, at] })!
  run(s, NATURE.raid.warn)
  return { ev, men: raiders(s) }
}

describe('kdo přijde', () => {
  it.each<[Age, number]>([['dark', 3], ['feudal', 4], ['castle', 6], ['imperial', 8]])('%s jako nejvyšší věk na mapě: %i jednotek z obyčejných druhů, podle krajiny', (age, count) => {
    const seen = new Map<MapType, string>()
    for (const mapType of ['arabia', 'coast', 'blackForest', 'rivers', 'goldRush', 'arena', 'yucatan'] as const) {
      const s = game({ mapType })
      camp(s)
      s.players[1].age = age // soupeř cíle
      const { men } = raid(s)
      expect(men).toHaveLength(count)
      for (const e of men) {
        expect(UNIT_KINDS).toContain(e.kind)
        expect(e).toMatchObject({ owner: -1, neutral: false })
      }
      seen.set(mapType, men.map((e) => e.kind).sort().join())
    }
    expect(seen.get('arabia')).toBe(seen.get('coast'))
    expect(seen.get('blackForest')).toBe(seen.get('rivers'))
    expect(seen.get('goldRush')).toBe(seen.get('arena'))
    expect(new Set(seen.values()).size).toBe(4)
  })

  it('věk poraženého se nepočítá', () => {
    const s = game({}, { players: 3 })
    camp(s)
    Object.assign(s.players[2], { age: 'imperial', out: true })
    expect(raid(s).men).toHaveLength(3)
  })

  it('na Ostrovech nejsou', () => {
    const s = game({ mapType: 'islands' })
    camp(s)
    expect(startEvent(s, 'raid', 0)).toBeNull()
  })
})

describe('varování', () => {
  it('25 s předem ví oběť, odkud a kam jdou, pak vyrazí 22 až 36 dlaždic od její základny a nikomu pod nohama', () => {
    for (let secret = 1; secret <= 30; secret++) {
      const s = game({}, { secret })
      const { far } = camp(s)
      const ev = startEvent(s, 'raid', 0)!
      expect((ev.on - ev.start) / SIM_HZ).toBe(25)
      expect((ev.until - ev.on) / SIM_HZ).toBe(90)
      expect(ev.at).toEqual({ x: far.x, y: far.y })
      expect(ev.path![1]).toEqual(ev.at)
      const away = dist(ev.path![0], hall(s, 0))
      expect(away).toBeGreaterThanOrEqual(RAID.from[0])
      expect(away).toBeLessThanOrEqual(RAID.from[1])
      for (const e of s.entities) if (e.owner >= 0) expect(dist(e, ev.path![0])).toBeGreaterThanOrEqual(RAID.unseen[0])
      expect(s.news.filter((n) => n.kind === 'omen')).toMatchObject([{ nature: 'raid', to: [1] }, { nature: 'raid', to: [0], player: 0, x: far.x, y: far.y }])
      run(s, 24)
      expect(raiders(s)).toHaveLength(0)
      run(s, 1)
      expect(raiders(s)).toHaveLength(3)
    }
  })

  it('když nejvzdálenější vesničan stojí na ostrůvku, jdou na dalšího, ke kterému se dojde', () => {
    const s = game()
    const { far } = camp(s)
    const castaway = islet(s)
    for (let i = 0; i < 20; i++) expect(startEvent(s, 'raid', 0)?.at).toEqual({ x: far.x, y: far.y })
    run(s, 45)
    expect([alive(s, far), hurt(castaway)]).toEqual([false, false])
  })

  it('zazděný vesničan se dobývá, i když nejvzdálenější je na ostrůvku', () => {
    const s = game()
    tough(spawn(s, 0, 'villager', 6, 8))
    islet(s)
    wallOff(s)
    raid(s, { x: 34, y: 30 }, { x: 6, y: 8 }).men.forEach(tough)
    run(s, 30)
    expect(s.entities.some((e) => e.kind === 'palisadeWall' && hurt(e))).toBe(true)
  })

  it('na zastavěné mapě vyrazí i z menší dálky, ale nikdy tak blízko, aby na někoho hned dosáhli', () => {
    const s = game()
    const { far } = camp(s)
    // domky v rozestupech, volných 10 dlaždic kolem sebe nemá nic
    for (let x = 4; x < 80; x += 14) for (let y = 4; y < 80; y += 14) if (dist({ x, y }, hall(s, 0)) > 4 && dist({ x, y }, hall(s, 1)) > 4) spawn(s, 1, 'house', x, y)
    for (let i = 0; i < 20; i++) {
      const [start] = startEvent(s, 'raid', 0)!.path!
      const near = Math.min(...s.entities.filter((e) => e.owner >= 0).map((e) => dist(e, start)))
      expect(near).toBeLessThan(RAID.unseen[0])
      expect(near).toBeGreaterThanOrEqual(RAID.unseen.at(-1)!)
    }
    expect(alive(s, far)).toBe(true)
    const reach = Object.values(RAID_TROOP).flatMap((ages) => Object.values(ages).flat()).map((kind) => UNITS[kind].attack!.range)
    expect(RAID.unseen.at(-1)).toBeGreaterThan(Math.max(...reach))
  })

  it('ani z nejmenší dálky nepadne první rána dřív než 25 s po ohlášení', () => {
    for (const age of Object.keys(RAID_TROOP.desert) as Age[]) {
      const s = game()
      for (const p of s.players) p.age = age
      const { far } = camp(s)
      tough(far)
      const from = { x: far.x, y: far.y + RAID.unseen.at(-1)! }
      startEvent(s, 'raid', 0, { at: { x: far.x, y: far.y }, radius: RAID.radius, path: [from, { x: far.x, y: far.y }] })
      run(s, 25)
      expect([age, hurt(far)]).toEqual([age, false])
      run(s, 15)
      expect([age, hurt(far)]).toEqual([age, true])
    }
  })

  it('kdo nemá venku nikoho ani nic, na toho nepřijdou', () => {
    const s = game()
    expect(startEvent(s, 'raid', 0)).toBeNull()
  })
})

describe('co dělají', () => {
  it('jdou na vesničana nejdál od Town Center, pak na další', () => {
    const s = game()
    const { near, far } = camp(s)
    raid(s)
    run(s, 12)
    expect(alive(s, far)).toBe(false)
    expect(near.every((e) => alive(s, e) && !hurt(e))).toBe(true)
    run(s, 40)
    expect(near.some((e) => hurt(e) || !alive(s, e))).toBe(true)
  })

  it('bez vesničanů pustoší krajní domy, tábory, pole a rozestavěné věže, ostatní nechají být', () => {
    const plunder: EntityKind[] = ['house', 'mill', 'lumberCamp', 'miningCamp', 'farm']
    for (const kind of plunder) {
      const s = game()
      const b = spawn(s, 0, kind, 24, 22)
      raid(s)
      run(s, 25)
      expect([kind, hurt(b) || !alive(s, b)]).toEqual([kind, true])
    }
    const s = game()
    const site = spawn(s, 0, 'watchTower', 24, 22, 50)
    const start = site.hp
    const others = (['barracks', 'market', 'wonder'] as const).map((k, i) => spawn(s, 0, k, 25 + 5 * i, 28))
    raid(s)
    run(s, 25)
    expect(!alive(s, site) || site.hp < start).toBe(true)
    run(s, 60)
    expect(others.filter(hurt)).toEqual([])
  })

  it('Town Center ani divu se nedotknou, i když zůstanou celých 90 s hned vedle a Town Center po nich střílí', () => {
    const s = game()
    const house = tough(spawn(s, 0, 'house', hall(s, 0).x + 4, hall(s, 0).y))
    const wonder = spawn(s, 0, 'wonder', house.x + 4, house.y + 4)
    const { men } = raid(s)
    men.forEach(tough)
    for (let t = 0; t < 88; t++) {
      run(s, 1)
      for (const e of men) expect([hall(s, 0).id, wonder.id]).not.toContain(e.target)
    }
    expect(raiders(s)).toHaveLength(3)
    expect(s.nature!.bands[0].flee).toBeNull()
    expect([hurt(house), men.some(hurt)]).toEqual([true, true])
    expect([hurt(hall(s, 0)), hurt(wonder)]).toEqual([false, false])
  })

  it('pod palbou věže jdou dál po vesničanech, věže si nevšímají', () => {
    const s = game()
    const { far } = camp(s)
    tough(far)
    const tower = spawn(s, 0, 'watchTower', 26, 24)
    const { men } = raid(s)
    men.forEach(tough)
    for (let t = 0; t < 40; t++) {
      run(s, 1)
      for (const e of men) expect(e.target).not.toBe(tower.id)
    }
    expect(men.some((e) => hurt(e) && e.hurtBy === 0)).toBe(true)
    expect([hurt(far), hurt(tower)]).toEqual([true, false])
  })

  it('cizích lidí a budov si nevšímají, dokud jim nestojí v cestě nebo do nich nebuší', () => {
    const s = game({}, { players: 3 })
    const { far } = camp(s)
    tough(far)
    const aside = spawn(s, 1, 'villager', 24, 27) // v dohledu, ale stranou
    const house = spawn(s, 1, 'house', 26, 24)
    const { men } = raid(s)
    men.forEach(tough)
    run(s, 20)
    expect([hurt(far), hurt(aside), hurt(house)]).toEqual([true, false, false])
    const archer = tough(spawn(s, 1, 'archer', men[0].x, men[0].y + 5))
    archer.stance = 'stand'
    applyCommand(s, { type: 'attack', ids: [archer.id], targetId: men[0].id })
    far.hp = 0 // ať mají volné ruce
    run(s, 8)
    expect(hurt(archer)).toBe(true)
  })

  it('kdo jim stojí do 3 dlaždic v cestě, do toho se pustí, i když není oběť', () => {
    const s = game()
    camp(s)
    const guard = tough(spawn(s, 1, 'villager', 29, 26))
    raid(s)
    run(s, 6)
    expect(hurt(guard)).toBe(true)
  })

  it('brání se tomu, kdo je napadne cestou', () => {
    const s = game()
    camp(s)
    const knight = tough(spawn(s, 0, 'knight', 30, 27))
    const { men } = raid(s)
    run(s, 6)
    expect(men.some((e) => hurt(e) || !alive(s, e))).toBe(true)
    expect(hurt(knight)).toBe(true)
  })

  it('za hradbou se prosekají zdí, která jim stojí v cestě, a nestojí před ní', () => {
    for (const wall of ['palisadeWall', 'house'] as const) {
      const s = game()
      const men = [0, 1, 2].map((i) => tough(spawn(s, 0, 'villager', 5 + i, 8)))
      for (let i = 0; i <= 16; i++) for (const [x, y] of [[16, i], [i, 16]]) if (!s.map.tiles[y * s.map.size + x].blocked) spawn(s, 0, wall, x, y).hp = 60
      const far = spawn(s, 1, wall, 40, 30) // cizí zeď v dohledu jim nevadí
      const { men: band } = raid(s, { x: 34, y: 30 }, { x: 8, y: 8 })
      band.forEach(tough)
      run(s, 60)
      expect([wall, s.entities.filter((e) => e.kind === wall && e.owner === 0).length < 33]).toEqual([wall, true])
      expect([wall, men.some(hurt)]).toEqual([wall, true])
      expect(hurt(far)).toBe(false)
    }
  })

  it('kdo je za hradbou, toho neřeší, dokud mají co dělat venku', () => {
    const s = game()
    for (let i = 0; i <= 16; i++) for (const [x, y] of [[16, i], [i, 16]]) if (!s.map.tiles[y * s.map.size + x].blocked) spawn(s, 0, 'palisadeWall', x, y)
    const inside = spawn(s, 0, 'villager', 14, 14)
    const house = spawn(s, 0, 'house', 20, 18)
    raid(s)
    run(s, 30)
    expect([hurt(house), hurt(inside)]).toEqual([true, false])
    expect(s.entities.filter((e) => e.kind === 'palisadeWall' && hurt(e))).toEqual([])
  })

  it('co zničí a zabijí, není v ničím skóre', () => {
    const s = game()
    const { far } = camp(s)
    const house = spawn(s, 0, 'house', 22, 20)
    house.hp = 5
    const before = summarize(s).players.map(({ score, explored: _, ...t }) => ({ ...t, combat: score.combat }))
    raid(s)
    run(s, 60)
    expect([alive(s, far), alive(s, house)]).toEqual([false, false])
    const pick = (p: (typeof before)[number]) => [p.killValue, p.lostValue, p.kills, p.losses, p.villagersKilled, p.razed, p.buildingsLost, p.builtValue]
    expect(summarize(s).players.map((p) => pick({ ...p, combat: 0 } as never))).toEqual(before.map(pick))
  })
})

describe('odchod', () => {
  it('po 90 s přestanou bojovat, naplno utečou ke kraji mapy a tam zmizí', () => {
    const s = game()
    tough(camp(s).far)
    const { ev, men } = raid(s)
    men.forEach(tough)
    run(s, 89)
    expect(raiders(s)).toHaveLength(3)
    expect(men.some((e) => e.target !== null)).toBe(true)
    run(s, 3)
    expect(s.nature!.events).not.toContain(ev)
    for (const e of raiders(s)) {
      expect(e.target).toBeNull()
      expect(speedOf(s, e)).toBeGreaterThan(2)
      expect(e.path.length).toBeGreaterThan(0)
    }
    const last = new Map<Entity, number>()
    for (let i = 0; i < 30 * SIM_HZ && raiders(s).length; i++) {
      for (const e of raiders(s)) last.set(e, edge(s, e))
      run(s, 0.05)
    }
    expect(raiders(s)).toEqual([])
    for (const d of last.values()) expect(d).toBeLessThan(RAID.band + 0.6)
    expect(s.nature!.bands).toEqual([])
  })

  it('na útěku si nikoho nevšímají, ani když je někdo bije', () => {
    const s = game()
    tough(camp(s).far)
    const { men } = raid(s)
    men.forEach(tough)
    run(s, 91)
    const knight = tough(spawn(s, 0, 'knight', men[0].x + 1, men[0].y))
    applyCommand(s, { type: 'attack', ids: [knight.id], targetId: men[0].id })
    for (let i = 0; i < 20; i++) {
      run(s, 0.25)
      for (const e of raiders(s)) expect(e.target).toBeNull()
    }
    expect(hurt(knight)).toBe(false)
  })

  /** Zavře bandu na odchodu za vodu. */
  function trapped(): { s: GameState; men: Entity[] } {
    const s = game()
    tough(camp(s).far)
    const { men } = raid(s)
    men.forEach(tough)
    run(s, 85)
    for (const e of men) Object.assign(e, { x: 40, y: 40, path: [] })
    flood(s.map, 34, 34, 46, 35)
    flood(s.map, 34, 45, 46, 46)
    flood(s.map, 34, 34, 35, 46)
    flood(s.map, 45, 34, 46, 46)
    s.entities = s.entities.filter((e) => e.raider || e.kind === 'townCenter')
    run(s, 2) // není co plenit, takže odcházejí hned
    return { s, men }
  }

  it('kdo se ven nedostane, zmizí po minutě, jakmile ho nikdo nevidí', () => {
    const { s } = trapped()
    startFog(s, 'explored')
    run(s, 58)
    expect(raiders(s)).toHaveLength(3)
    run(s, 3)
    expect(raiders(s)).toEqual([])
  })

  it('na očích zůstane ještě 30 s, pak zmizí taky', () => {
    const { s, men } = trapped()
    startFog(s, 'explored')
    const eye = tough(spawn(s, 1, 'villager', 40, 38))
    eye.stance = 'passive'
    run(s, 70)
    expect(raiders(s)).toHaveLength(3)
    expect(canSee(s, 1, men[0])).toBe(true)
    run(s, 21)
    expect(raiders(s)).toEqual([])
  })

  it('když oběť skončí, odejdou hned', () => {
    const s = game({}, { players: 3 })
    camp(s)
    const { ev } = raid(s)
    s.players[0].out = true
    s.entities = s.entities.filter((e) => e.owner !== 0)
    run(s, 2)
    expect(s.nature!.events).not.toContain(ev)
    run(s, 40)
    expect(raiders(s)).toEqual([])
  })
})

describe('odměna', () => {
  /** Hráč `by` dá nájezdníkovi poslední ránu. */
  function kill(s: GameState, e: Entity, by: number): void {
    Object.assign(e, { hp: 0, hurtBy: by })
    run(s, 0.05)
  }

  it('15 zlata za každého tomu, kdo ho zabil, 60 navíc za posledního z celé bandy, skóre se nehne', () => {
    const s = game()
    befriend(s, 0, 1)
    camp(s)
    const { ev, men } = raid(s)
    const gold = s.players.map((p) => p.gold)
    const got = (): number[] => s.players.map((p, i) => p.gold - gold[i])
    kill(s, men[0], 0)
    expect(got()).toEqual([15, 0])
    kill(s, men[1], 1)
    expect(got()).toEqual([15, 15])
    expect(s.news.filter((n) => n.kind === 'prize')).toEqual([])
    kill(s, men[2], 1)
    expect(got()).toEqual([15, 90])
    expect(s.news.filter((n) => n.kind === 'prize')).toMatchObject([{ nature: 'raid', player: 1, to: [0, 1] }])
    run(s, 1)
    expect(s.scores.map((o) => o.combat + o.economy)).toEqual([0, 0])
    expect(s.tallies.map((t) => [t.kills, t.killValue])).toEqual([[0, 0], [0, 0]])
    expect(s.nature!.events).not.toContain(ev)
    expect(s.nature!.bands).toEqual([])
  })

  it('voják ho opravdu zabije a dostane zaplaceno', () => {
    const s = game()
    camp(s)
    for (let i = 0; i < 4; i++) tough(spawn(s, 0, 'knight', 26 + i, 24))
    const { gold } = s.players[0]
    raid(s)
    run(s, 30)
    expect(raiders(s)).toEqual([])
    expect(s.players[0].gold).toBe(gold + 3 * RAID.gold + RAID.all)
  })

  it('když jeden utekl nebo ho přetáhl mnich, 60 není', () => {
    for (const how of ['utekl', 'přetažený']) {
      const s = game()
      tough(camp(s).far)
      const { men } = raid(s)
      men.forEach(tough)
      const { gold } = s.players[0]
      if (how === 'přetažený') {
        const monk = spawn(s, 0, 'monk', men[0].x + 1, men[0].y)
        men.forEach((e) => (e.stun = 100))
        applyCommand(s, { type: 'attack', ids: [monk.id], targetId: men[0].id })
        for (let i = 0; i < 60 && men[0].owner < 0; i++) run(s, 1)
        expect(men[0].owner).toBe(0)
        expect(men[0].raider).toBeUndefined()
        expect(hostile(s, 0, men[0].owner)).toBe(false)
      } else {
        run(s, 91)
        Object.assign(men[0], { x: 1, y: 40 })
        run(s, 0.1)
        expect(alive(s, men[0])).toBe(false)
      }
      kill(s, men[1], 0)
      kill(s, men[2], 0)
      expect([how, s.players[0].gold - gold]).toEqual([how, 2 * RAID.gold])
    }
  })

  it('koho zabije blesk, za toho není nic', () => {
    const s = game()
    camp(s)
    const { men } = raid(s)
    const gold = s.players.map((p) => p.gold)
    kill(s, men[0], -2)
    expect(s.players.map((p) => p.gold)).toEqual(gold)
  })
})

describe('kdo okradl kupce', () => {
  /** Tři hráči po sedmi vesničanech, kupce okradl hráč 1 a škod už zažil nejvíc. */
  function theft(count = 7): GameState {
    const s = game({}, { players: 3 })
    for (const p of [0, 1, 2]) for (let i = 0; i < (p === 1 ? count : 7); i++) spawn(s, p, 'villager', Math.abs(hall(s, p).x - 10 - i), Math.abs(hall(s, p).y - 9))
    const man = Object.assign(spawn(s, -1, 'merchant', 40, 40), { neutral: true, carry: MERCHANT.gold, route: [{ x: 1, y: 40 }] })
    rob(s, spawn(s, 1, 'knight', 41, 40), man)
    s.nature!.hits[1].count = 5
    return s
  }

  it('na toho jdou příští nájezdníci, i když by byl na řadě někdo jiný, a jen jednou', () => {
    const s = theft()
    expect(startEvent(s, 'pack')?.targets).not.toEqual([1]) // jiná škoda ho hledat nejde
    expect(s.nature!.wanted).toBe(1)
    expect(startEvent(s, 'raid')!.targets).toEqual([1])
    expect(s.nature!.wanted).toBeNull()
    expect(s.nature!.hits[1].count).toBe(6)
    expect(startEvent(s, 'raid')?.targets).not.toEqual([1])
  })

  it('v klidu po jiné škodě má pokoj, jdou na jiného a na něj až příště', () => {
    const s = theft()
    s.nature!.hits[1].calmUntil = s.tick + MINUTE
    expect(startEvent(s, 'raid')!.targets).not.toEqual([1])
    expect(s.nature!.wanted).toBe(1)
    s.tick += MINUTE
    expect(startEvent(s, 'raid')!.targets).toEqual([1])
    expect(s.nature!.wanted).toBeNull()
  })

  it('s pěti vesničany má pokoj taky, dokud mu nepřibude šestý', () => {
    const s = theft(5)
    expect(startEvent(s, 'raid')!.targets).not.toEqual([1])
    expect(s.nature!.wanted).toBe(1)
    spawn(s, 1, 'villager', 60, 12)
    expect(startEvent(s, 'raid')!.targets).toEqual([1])
  })

  it('když se k němu nedá dojít, jdou na jiného a on zůstane hledaný', () => {
    const s = theft(0)
    s.nature!.hits[1].count = 0 // i podle střídání by byl na řadě
    islet(s, 1)
    for (let i = 0; i < 6; i++) spawn(s, 1, 'villager', 33 + (i % 3), 4 + Math.floor(i / 3))
    expect(startEvent(s, 'raid')!.targets).not.toEqual([1])
    expect(s.nature!.wanted).toBe(1)
  })

  it('kdo už prohrál, toho nehledají', () => {
    const s = game({}, { players: 3 })
    for (const p of [0, 1]) for (let i = 0; i < 7; i++) spawn(s, p, 'villager', Math.abs(hall(s, p).x - 10 - i), 12)
    s.nature!.wanted = 2
    s.players[2].out = true
    expect(startEvent(s, 'raid')!.targets).not.toEqual([2])
    expect(s.nature!.wanted).toBeNull()
  })
})

it('cizí hráč v mlze neví, kde jsou', () => {
  const s = game()
  camp(s)
  startFog(s, 'explored')
  startEvent(s, 'raid', 0)
  expect(eventsFor(s, 0)[0].at).toBeDefined()
  expect(eventsFor(s, 1)[0].at).toBeUndefined()
  expect(s.entities.some(isWorker)).toBe(true)
})

describe('co vidí hráč', () => {
  it('klient pozná nájezdníka, vojáka z trojského koně za něj nemá', () => {
    const s = game()
    camp(s)
    const { men } = raid(s)
    const other = spawn(s, -1, 'soldier', 30, 30)
    const seen = createState(s.map)
    const [encoder, decoder] = [new SnapshotEncoder(0), new SnapshotDecoder(0)]
    decoder.apply(seen, encoder.encode(s))
    const flag = (e: Entity): unknown => seen.entities.find((o) => o.id === e.id)!.raider
    expect([flag(men[0]), flag(other)]).toEqual([true, undefined])
    leaveBand(s, men[0])
    decoder.apply(seen, encoder.encode(s))
    expect([flag(men[0]), flag(men[1])]).toEqual([undefined, true])
  })

  it('kdo nikomu nepatří, je hnědý, zvíře má dál svoje číslo', () => {
    expect(unitFrame('soldier', -1, 'idle', 0, 0)).toBe(`soldier_${WILD}_idle_0_0`)
    expect(unitFrame('soldier', 2, 'idle', 0, 0)).toBe('soldier_2_idle_0_0')
    expect(unitFrame('wolf', -1, 'idle', 0, 0)).toBe('wolf_99_idle_0_0')
    const colors = (['soldier', 'wolf'] as const).map((kind) => entityColor(null, { owner: -1, kind }))
    expect(colors).toEqual(['#5a3510', '#aaaaaa'])
    expect(entityColor(null, { owner: 1, kind: 'soldier' })).toBe('#c4261d')
  })
})
