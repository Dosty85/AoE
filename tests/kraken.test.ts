import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { FISH_AMOUNT } from '@shared/data/maps'
import { KRAKEN } from '@shared/data/nature'
import { defaultSettings, MAP_SIZES, MapSize, MatchSettings, minSize, NatureLevel } from '@shared/match'
import { startNature } from '@shared/sim/nature'
import { BY_NATURE } from '@shared/sim/nature/harm'
import { krakenSystem } from '@shared/sim/nature/kraken'
import { applyCommand } from '@shared/sim/step'
import { createMatch } from '@shared/sim/setup'
import { Entity, GameState, News, Vec, entityById, spawn } from '@shared/sim/state'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { UNITS as MODELS } from '../tools/art/units/index.js'
import { capture, soundEvents } from '../client/src/audio/events'
import { baseFace } from '../client/src/render/frames'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { emptyGame, flood, foggyGame, putResource, run } from './helpers'

const START = 5 * 60 * SIM_HZ
const gap = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y)
const players = (n: number): MatchSettings['players'] => Array.from({ length: n }, () => defaultSettings().players[0])
const settings = (over: Partial<MatchSettings> = {}): MatchSettings => defaultSettings({ mapType: 'islands', nature: 'medium', ...over })
const krakens = (s: GameState): Entity[] => s.entities.filter((e) => e.kind === 'kraken')

/** Skutečná mapa těsně před pátou minutou. Hraje se jen chobotnice, ostatní by jen zdržovalo. */
function match(over: Partial<MatchSettings> = {}, tick = START): GameState {
  const s = createMatch(settings(over), 7)
  s.tick = tick
  return s
}
/** Zavolá jen chobotnici, `seconds` sekund času. */
function wait(s: GameState, seconds: number): void {
  for (let i = 0; i < seconds * SIM_HZ; i++) {
    s.tick++
    krakenSystem(s)
  }
}

describe('kde a kdy hlídá', () => {
  it('přijde na páté minutě, dřív ne', () => {
    const s = match({}, START - 2)
    wait(s, 1 / SIM_HZ)
    expect(krakens(s)).toEqual([])
    wait(s, 1 / SIM_HZ)
    expect(krakens(s)).toHaveLength(1)
    expect(krakens(s)[0]).toMatchObject({ owner: -1, neutral: false, hp: 300, maxHp: 300 })
  })

  it('jedna, od mapy 120 dvě, a dost daleko od sebe', () => {
    for (const [size, count] of [[60, 1], [90, 1], [120, 2], [180, 2]] as const) {
      const s = match({ size: size as MapSize, seed: 3 })
      wait(s, 1)
      expect(krakens(s), `${size}`).toHaveLength(count)
      const [a, b] = krakens(s)
      if (b) expect(gap(a, b)).toBeGreaterThanOrEqual(KRAKEN.apart)
    }
  })

  /** Hluboká hejna mapy dost daleko od startů a kolikrát dál to k nim má nejvzdálenější hráč. */
  const deep = ({ map }: GameState): { at: Vec; ratio: number }[] =>
    map.tiles.flatMap((t, i) => {
      const at = { x: i % map.size, y: Math.floor(i / map.size) }
      const far = map.starts.map((p) => gap(p, at))
      const good = t.terrain === 'water' && t.resource === 'food' && t.amount === FISH_AMOUNT.deep && Math.min(...far) >= 14
      return good ? [{ at, ratio: Math.max(...far) / Math.min(...far) }] : []
    })

  it('je na každé velikosti a s každým počtem hráčů, kde je hluboké hejno dost daleko, a vybírá co nejspravedlivější', () => {
    let seen = 0
    for (const mapType of ['coast', 'islands'] as const) {
      for (const size of Object.keys(MAP_SIZES).map(Number) as MapSize[]) {
        for (let n = 2; n <= 8; n++) {
          if (size < minSize(mapType, n)) continue
          for (const seed of [1, 2]) {
            const s = match({ mapType, seed, size, players: players(n) })
            const open = deep(s)
            wait(s, 0.1)
            const name = `${mapType} ${size}, ${n} hráčů, semínko ${seed}`
            expect(krakens(s).length > 0, name).toBe(open.length > 0)
            const [first] = krakens(s)
            if (!first) continue
            seen++
            const least = Math.min(...open.map((o) => o.ratio))
            const most = [1.25, 1.6, 2.2].find((m) => least <= m) ?? least
            const mine = open.find(({ at }) => at.x === first.x && at.y === first.y)
            expect(mine?.ratio, name).toBeLessThanOrEqual(most)
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(80)
  }, 60000)

  it('k Town Center, které mezitím vyrostlo, nepřijde', () => {
    const { s, k } = sea()
    putResource(s.map, 37, 37, 'food', 200)
    spawn(s, 0, 'townCenter', 20, 8)
    Object.assign(k, { hp: 0, hurtBy: 0, hurtAt: s.tick })
    run(s, 242)
    expect(krakens(s)).toMatchObject([{ x: 37, y: 37 }])
  })

  it('v Pozitivní, Jen na efekt, na Nízké a na jiných mapách není', () => {
    const none: Partial<MatchSettings>[] = [{ mood: 'good' }, { mood: 'show' }, { nature: 'low' }, { nature: 'off', legends: true }, { mapType: 'rivers' }]
    for (const over of none) {
      const s = match(over)
      wait(s, 2)
      expect(krakens(s), JSON.stringify(over)).toEqual([])
    }
    for (const over of [{ mood: 'harsh' }, { nature: 'high' as NatureLevel }] as Partial<MatchSettings>[]) {
      const s = match(over)
      wait(s, 2)
      expect(krakens(s), JSON.stringify(over)).toHaveLength(1)
    }
  })

  it('těsně před vítězstvím divem nepřijde, po něm ano', () => {
    const s = match()
    s.wonder = { id: 1, player: 0, until: START + 60 * SIM_HZ }
    wait(s, 2)
    expect(krakens(s)).toEqual([])
    s.wonder = null
    wait(s, 1)
    expect(krakens(s)).toHaveLength(1)
  })
})

/** Starty v rozích, ať je od nich do prostřed moře dost daleko. */
const CORNERS = [{ x: 39, y: 0, turn: 0 }, { x: 0, y: 39, turn: 0 }]

/** Moře 40 × 40 s jediným hejnem uprostřed a chobotnicí, která u něj právě začala hlídat. */
function sea(n = 2): { s: GameState; k: Entity } {
  const s = emptyGame(40, n)
  flood(s.map, 0, 0, 39, 39)
  putResource(s.map, 20, 20, 'food', FISH_AMOUNT.deep)
  s.map.starts = CORNERS
  s.tick = START
  startNature(s, settings({ players: players(n) }), 1)
  s.nature!.nextAt = Infinity // ať do toho nepřijde nic jiného
  run(s, 1 / SIM_HZ)
  return { s, k: krakens(s)[0] }
}
/** Loď, která sama nestřílí a neuhne. */
const ship = (s: GameState, owner: number, kind: Entity['kind'], x: number, y: number): Entity => Object.assign(spawn(s, owner, kind, x, y), { stance: 'passive' as const })
const alive = (s: GameState, e: Entity): boolean => entityById(s, e.id) !== undefined

describe('chytá lodě', () => {
  it('loď do čtyř dlaždic přes osm sekund chytí, dál ne', () => {
    const { s, k } = sea()
    const near = ship(s, 0, 'galley', 24, 20)
    const far = ship(s, 0, 'galley', 20, 24.5)
    run(s, 8)
    expect(near.heldBy).toBe(null)
    run(s, 0.2)
    expect(near.heldBy).toBe(k.id)
    expect(near.heldUntil - s.tick).toBeGreaterThan(19 * SIM_HZ)
    expect(k).toMatchObject({ target: near.id, act: 'fight', x: 20, y: 20 })
    expect(far.heldBy).toBe(null)
  })

  it('kdo si odskočí, tomu se čas počítá znovu', () => {
    const { s } = sea()
    const e = ship(s, 0, 'galley', 23, 20)
    run(s, 6)
    e.x = 26
    run(s, 0.2)
    e.x = 23
    run(s, 7)
    expect(e.heldBy).toBe(null)
    run(s, 1.5)
    expect(e.heldBy).not.toBe(null)
  })

  it('chycená se nehne, rozkaz jí zůstane a po uvolnění ho splní', () => {
    const { s, k } = sea()
    const e = ship(s, 0, 'galley', 23, 20)
    const other = ship(s, 0, 'galley', 25, 20)
    run(s, 8.5)
    applyCommand(s, { type: 'move', ids: [e.id], tx: 35, ty: 20 })
    other.x = e.x + 0.1 // ani odstrčit nejde
    run(s, 5)
    expect([e.x, e.y]).toEqual([23, 20])
    expect(e.act).toBe('idle')
    k.hp -= 100
    run(s, 3)
    expect(e.heldBy).toBe(null)
    expect(e.x).toBeGreaterThan(25)
  })

  it('chycená rybářská loď neloví a do přístavu se neschová', () => {
    const { s } = sea()
    const e = ship(s, 0, 'fishingShip', 21, 20)
    run(s, 8.5)
    expect(e.heldBy).not.toBe(null)
    applyCommand(s, { type: 'gather', ids: [e.id], gx: 20, gy: 20 })
    const carry = e.carry
    run(s, 5)
    expect(e).toMatchObject({ carry, act: 'idle' })
    const dock = spawn(s, 0, 'dock', 23, 20)
    applyCommand(s, { type: 'garrison', ids: [e.id], targetId: dock.id })
    run(s, 2)
    expect(dock.garrison).toEqual([])
    expect(alive(s, e)).toBe(true)
  })

  it('chycená smí střílet', () => {
    const { s, k } = sea()
    const e = ship(s, 0, 'galley', 23, 20)
    run(s, 8.5)
    applyCommand(s, { type: 'attack', ids: [e.id], targetId: k.id })
    run(s, 7)
    expect(e.act).toBe('fight')
    expect(k.hp).toBeLessThan(300)
    expect([e.x, e.y]).toEqual([23, 20])
  })

  it('naložený transport nechá být, prázdný ne, a na chycený se nenastoupí', () => {
    const { s } = sea()
    const full = ship(s, 0, 'transportShip', 22, 20)
    full.garrison = [spawn(s, 0, 'soldier', 0, 0)]
    s.entities = s.entities.filter((e) => e !== full.garrison[0])
    run(s, 9)
    expect(full.heldBy).toBe(null)
    const empty = ship(s, 0, 'transportShip', 18, 20)
    flood(s.map, 17, 21, 17, 21, 'grass')
    run(s, 8.5)
    expect(empty.heldBy).not.toBe(null)
    const man = spawn(s, 0, 'soldier', 17, 21)
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: empty.id })
    run(s, 1)
    expect(empty.garrison).toEqual([])
    expect(alive(s, man)).toBe(true)
  })

  it('dvě chobotnice drží každá svou', () => {
    const { s, k } = sea()
    const [one] = s.nature!.dens
    const twin = Object.assign(spawn(s, -1, 'kraken', 33, 33), { face: k.face })
    s.nature!.dens.push({ ...one, at: { x: 33, y: 33 }, unit: twin.id, since: new Map() })
    const [a, b] = [ship(s, 0, 'galley', 23, 20), ship(s, 1, 'galley', 33, 30)]
    run(s, 8.2)
    expect([a.heldBy, b.heldBy]).toEqual([k.id, twin.id])
    k.hp -= 100
    run(s, 0.2)
    expect([a.heldBy, b.heldBy]).toEqual([null, twin.id])
    run(s, 20)
    expect([alive(s, a), alive(s, b)]).toEqual([true, false])
  })

  it('dvě minuty před vítězstvím divem už žádnou novou nechytí, rozjeté držení doběhne', () => {
    const { s, k } = sea()
    const e = ship(s, 0, 'galley', 23, 20)
    s.wonder = { id: 1, player: 0, until: s.tick + 125 * SIM_HZ }
    run(s, 12)
    expect(e.heldBy).toBe(null)
    s.wonder = null
    run(s, 0.2)
    expect(e.heldBy).toBe(k.id)
    s.wonder = { id: 1, player: 0, until: s.tick + 60 * SIM_HZ }
    run(s, 20.2)
    expect(alive(s, e)).toBe(false)
  })

  it('kdo jde na loď, kterou zrovna chytila, počká a po uvolnění nastoupí', () => {
    const { s, k } = sea()
    flood(s.map, 10, 21, 17, 24, 'grass')
    const boat = ship(s, 0, 'transportShip', 18, 21)
    run(s, 7.5)
    const man = spawn(s, 0, 'soldier', 11, 22)
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: boat.id })
    run(s, 10)
    expect(boat.heldBy).toBe(k.id)
    expect(man.task).toBe('garrison')
    expect(boat.garrison).toEqual([])
    k.hp -= 100
    run(s, 6)
    expect(boat.garrison.map((e) => e.id)).toEqual([man.id])
  })

  it('kdo jde na loď, kterou stáhne, toho nechá', () => {
    const { s } = sea()
    flood(s.map, 10, 21, 17, 24, 'grass')
    const boat = ship(s, 0, 'transportShip', 18, 21)
    run(s, 7.5)
    const man = spawn(s, 0, 'soldier', 11, 22)
    applyCommand(s, { type: 'garrison', ids: [man.id], targetId: boat.id })
    run(s, 22)
    expect(alive(s, boat)).toBe(false)
    expect(man.task).toBe('idle')
  })

  it('do chycené lodi s rozkazem se trefí i balistika', () => {
    const lost = (tech: boolean): number => {
      const { s } = sea()
      const e = Object.assign(ship(s, 0, 'galley', 23, 20), { hp: 5000, maxHp: 5000 })
      run(s, 8.3)
      if (tech) s.players[1].techs.push('ballistics')
      applyCommand(s, { type: 'move', ids: [e.id], tx: 23, ty: 2 })
      const foe = Object.assign(spawn(s, 1, 'galley', 27.5, 20), { stance: 'stand' as const })
      applyCommand(s, { type: 'attack', ids: [foe.id], targetId: e.id })
      run(s, 10)
      return 5000 - e.hp
    }
    expect(lost(false)).toBeGreaterThan(0)
    expect(lost(true)).toBe(lost(false))
  })

  it('naráz drží jednu: napřed tu, která tam je nejdéle, při shodě s nižším číslem', () => {
    const { s, k } = sea()
    const second = ship(s, 0, 'galley', 23, 20)
    const third = ship(s, 1, 'galley', 17, 20)
    Object.assign(s.pacts[0], { state: 'ally' })
    second.x = 30
    run(s, 1)
    second.x = 23
    run(s, 12)
    expect([second.heldBy, third.heldBy]).toEqual([null, k.id])
    const t = sea()
    const twins = [ship(t.s, 0, 'galley', 23, 20), ship(t.s, 0, 'galley', 17, 20)]
    run(t.s, 9)
    expect(twins.map((e) => e.heldBy !== null)).toEqual([true, false])
  })
})

/** Chytí galéru hráče 0. */
function caught(n = 2): { s: GameState; k: Entity; e: Entity } {
  const { s, k } = sea(n)
  const e = ship(s, 0, 'galley', 23, 20)
  run(s, 8.2)
  return { s, k, e }
}
const told = (s: GameState, kind: string): News[] => s.news.filter((n) => n.kind === kind)

describe('pustí, nebo stáhne pod hladinu', () => {
  it('za sto HP od chycení loď pustí, dřívější rány se nepočítají', () => {
    const { s, k } = sea()
    k.hp = 250
    k.hurtAt = s.tick
    const e = ship(s, 0, 'galley', 23, 20)
    run(s, 8.2)
    expect(e.heldBy).toBe(k.id)
    k.hp = 151
    run(s, 1)
    expect(e.heldBy).toBe(k.id)
    k.hp = 150
    run(s, 0.1)
    expect(e).toMatchObject({ heldBy: null, heldUntil: 0 })
    expect(k).toMatchObject({ target: null, act: 'idle', hp: 150 })
  })

  it('ubrání sta HP v posledním kroku ještě platí', () => {
    const { s, k, e } = caught()
    while (s.tick < e.heldUntil - 1) run(s, 1 / SIM_HZ)
    k.hp -= 100
    run(s, 1)
    expect(e.heldBy).toBe(null)
    expect(alive(s, e)).toBe(true)
  })

  it('jinak se po dvaceti sekundách potopí a ztrátu skóre nepočítá', () => {
    const { s, e } = caught()
    e.hurtBy = 1 // předtím do ní střílel soupeř
    const before = structuredClone(s.tallies)
    run(s, 19)
    expect(alive(s, e)).toBe(true)
    run(s, 1.2)
    expect(alive(s, e)).toBe(false)
    const lost = (t: typeof before): number[][] => t.map((p) => [p.lostValue, p.losses, p.killValue, p.kills])
    expect(lost(s.tallies)).toEqual(lost(before))
  })

  it('po každém konci dvacet sekund nic nechytí, ostatním se čas počítá dál', () => {
    const freed = caught()
    freed.k.hp -= 100
    run(freed.s, 19.5)
    expect(freed.e.heldBy).toBe(null)
    run(freed.s, 1)
    expect(freed.e.heldBy).toBe(freed.k.id)
    const shot = caught() // loď potopil někdo jiný
    const next = ship(shot.s, 1, 'fishingShip', 17, 20)
    shot.e.hp = 0
    run(shot.s, 19.5)
    expect(next.heldBy).toBe(null)
    run(shot.s, 1)
    expect(next.heldBy).toBe(shot.k.id)
  })

  it('zdravá je zase minutu po posledním zásahu, ale ne dokud drží loď', () => {
    const { s, k, e } = caught()
    k.hp = 250
    k.hurtAt = s.tick
    e.x = 35
    run(s, 59)
    expect(k.hp).toBe(250)
    run(s, 2)
    expect(k.hp).toBe(300)
    const held = caught()
    held.k.hp = 250
    held.k.hurtAt = held.s.tick - 55 * SIM_HZ
    run(held.s, 10)
    expect(held.k.hp).toBe(250)
  })
})

describe('když se s chycenou lodí něco stane', () => {
  it('smazaná ji uvolní a dvacet sekund má pokoj každý', () => {
    const { s, k, e } = caught()
    applyCommand(s, { type: 'demolish', id: e.id })
    run(s, 0.1)
    expect(alive(s, e)).toBe(false)
    expect(k.target).toBe(null)
    const next = ship(s, 1, 'galley', 17, 20)
    run(s, 19)
    expect(next.heldBy).toBe(null)
    run(s, 1.2)
    expect(next.heldBy).toBe(k.id)
    expect(told(s, 'lost')).toEqual([])
  })

  it('přetažená zůstane v chapadlech a ztrátu se dozví nový majitel', () => {
    const { s, k, e } = caught(3)
    e.hp = e.maxHp = 1000
    const monk = spawn(s, 1, 'monk', 27, 20)
    flood(s.map, 27, 20, 27, 20, 'grass')
    applyCommand(s, { type: 'attack', ids: [monk.id], targetId: e.id })
    run(s, 15)
    expect(e.owner).toBe(1)
    expect(e.heldBy).toBe(k.id)
    run(s, 6)
    expect(alive(s, e)).toBe(false)
    expect(told(s, 'lost')).toMatchObject([{ player: 1, to: [1] }])
  })

  it('když se její majitel vzdá, chobotnice zase číhá', () => {
    const { s, k, e } = caught(3)
    for (const p of s.players) spawn(s, p.id, 'townCenter', 3 + p.id * 15, 36)
    for (const p of s.players) p.out = false // bez měst zápas skončil hned
    s.over = false
    applyCommand(s, { type: 'resign', player: 0 })
    run(s, 0.2)
    expect(alive(s, e)).toBe(false)
    expect(k).toMatchObject({ target: null, act: 'idle' })
    expect(told(s, 'lost')).toEqual([])
  })

  it('naplánované rozkazy a hlídku po uvolnění dokončí', () => {
    const { s, k, e } = caught()
    applyCommand(s, { type: 'move', ids: [e.id], tx: 28, ty: 20 })
    applyCommand(s, { type: 'move', ids: [e.id], tx: 28, ty: 28, queue: true })
    run(s, 5)
    expect([e.x, e.y]).toEqual([23, 20])
    k.hp -= 100
    run(s, 20)
    expect(gap(e, { x: 28, y: 28 })).toBeLessThan(1)
    const p = caught()
    applyCommand(p.s, { type: 'patrol', ids: [p.e.id], tx: 32, ty: 20 })
    run(p.s, 5)
    expect(p.e).toMatchObject({ x: 23, y: 20, task: 'patrol' })
    p.k.hp -= 100
    let far = 0
    for (let i = 0; i < 15; i++) {
      run(p.s, 1)
      far = Math.max(far, p.e.x)
    }
    expect(far).toBeGreaterThan(31)
    expect(p.e.task).toBe('patrol')
  })
})

describe('zabitá', () => {
  /** Hráč `by` jí dá poslední ránu. */
  function kill(s: GameState, k: Entity, by: number): void {
    Object.assign(k, { hp: 0, hurtBy: by, hurtAt: s.tick })
    run(s, 1 / SIM_HZ)
  }

  it('dá dvě stě zlata majiteli poslední rány, mimo skóre, a loď pustí', () => {
    const { s, k, e } = caught()
    const gold = s.players.map((p) => p.gold)
    const before = structuredClone(s.tallies)
    kill(s, k, 1)
    expect(s.players.map((p) => p.gold)).toEqual([gold[0], gold[1] + 200])
    expect(s.tallies.map((t) => [t.kills, t.killValue])).toEqual(before.map((t) => [t.kills, t.killValue]))
    expect(e).toMatchObject({ heldBy: null, heldUntil: 0 })
  })

  it('když ji zabije příroda, zlato nedostane nikdo', () => {
    const { s, k } = caught()
    const gold = s.players.map((p) => p.gold)
    kill(s, k, BY_NATURE)
    expect(s.players.map((p) => p.gold)).toEqual(gold)
  })

  it('nová přijde za čtyři minuty na stejné místo, a kde už ryby nejsou, na jiné', () => {
    const { s, k } = sea()
    kill(s, k, 0)
    run(s, 239)
    expect(krakens(s)).toEqual([])
    run(s, 2)
    const [next] = krakens(s)
    expect(next).toMatchObject({ x: 20, y: 20, hp: 300 })
    putResource(s.map, 8, 8, 'food', 200)
    Object.assign(s.map.tiles[20 * 40 + 20], { resource: null, amount: 0 })
    kill(s, next, 0)
    run(s, 241)
    expect(krakens(s)).toMatchObject([{ x: 8, y: 8 }])
  })

  it('kde už žádné hejno není, nová nepřijde', () => {
    const { s, k } = sea()
    Object.assign(s.map.tiles[20 * 40 + 20], { resource: null, amount: 0 })
    run(s, 5)
    expect(alive(s, k)).toBe(true) // živá místo neopustí
    kill(s, k, 0)
    run(s, 241)
    expect(krakens(s)).toEqual([])
  })
})

describe('zprávy', () => {
  it('chycení, ztrátu i odměnu se dozví jen ten, koho se týká, a jeho spojenci', () => {
    const { s, k } = sea(3)
    Object.assign(s.pacts[1], { state: 'ally' }) // 0 a 2
    const mine = ship(s, 0, 'galley', 23, 20)
    run(s, 8.2)
    expect(told(s, 'omen')).toMatchObject([{ player: 0, to: [0, 2], nature: 'kraken', x: 23, y: 20 }])
    run(s, 20)
    expect(alive(s, mine)).toBe(false)
    expect(told(s, 'lost')).toMatchObject([{ player: 0, to: [0, 2], nature: 'kraken', x: 23, y: 20 }])
    Object.assign(k, { hp: 0, hurtBy: 2, hurtAt: s.tick })
    run(s, 1 / SIM_HZ)
    expect(told(s, 'prize')).toMatchObject([{ player: 2, to: [0, 2], nature: 'kraken', x: 20, y: 20 }])
  })
})

describe('kdo se do ní pustí', () => {
  /** Útočné galéry všech hráčů na dostřel, mimo dosah chapadel. */
  const guns = (s: GameState): Entity[] => s.players.map((p) => spawn(s, p.id, 'galley', 20 + (p.id - 1) * 2, 25))

  it('sám od sebe nikdo, ani věž na břehu', () => {
    const { s, k } = sea(1)
    flood(s.map, 24, 18, 27, 22, 'grass')
    spawn(s, 0, 'watchTower', 26, 20)
    spawn(s, 0, 'archer', 24, 20)
    spawn(s, 0, 'galley', 20, 25)
    const on = spawn(s, 0, 'galley', 20, 30)
    applyCommand(s, { type: 'attackMove', ids: [on.id], tx: 26, ty: 28 })
    run(s, 15)
    expect(k.hp).toBe(300)
    expect(s.entities.filter((e) => e.target !== null)).toEqual([])
  })

  it('když drží loď, pomůžou lodě její strany, ostatní a břeh ne', () => {
    const { s, k } = sea(3)
    for (const p of s.pacts) p.state = 'war'
    Object.assign(s.pacts[1], { state: 'ally' }) // 0 a 2
    flood(s.map, 24, 18, 27, 22, 'grass')
    const tower = spawn(s, 0, 'watchTower', 26, 20)
    const archer = spawn(s, 0, 'archer', 24, 20)
    const [mine, foe, friend] = guns(s)
    foe.y = mine.y = friend.y = 24.6
    Object.assign(foe, { x: 20, y: 15.4 })
    for (const e of [mine, friend]) e.hp = e.maxHp = 1e4
    foe.stance = mine.stance = friend.stance = 'stand'
    ship(s, 0, 'fishingShip', 18, 20)
    run(s, 9.5)
    expect(k.target).not.toBe(null)
    expect([mine.target, friend.target]).toEqual([k.id, k.id])
    for (const e of [foe, tower, archer]) expect(e.target).not.toBe(k.id)
  })

  it('jakmile loď pustí, pomocníci toho nechají', () => {
    const { s, k } = sea(1)
    const helper = Object.assign(spawn(s, 0, 'galley', 20, 24.6), { stance: 'stand' as const })
    ship(s, 0, 'fishingShip', 18, 20)
    run(s, 9)
    expect(helper.target).toBe(k.id)
    k.hp -= 100
    run(s, 0.5)
    const { hp } = k
    run(s, 10)
    expect(helper.target).toBe(null)
    expect(k.hp).toBeGreaterThanOrEqual(hp - 6) // jedna střela už letěla
  })

  it('na výslovný rozkaz ji napadne kdokoli a střílí, i když zrovna nic nedrží', () => {
    const { s, k } = sea(1)
    const e = spawn(s, 0, 'galley', 20, 25)
    applyCommand(s, { type: 'attack', ids: [e.id], targetId: k.id })
    run(s, 10)
    expect(e.target).toBe(k.id)
    expect(k.hp).toBeLessThan(300)
  })

  it('zásah do ní nesvolá nájezdníky bez hráče', () => {
    const { s, k } = sea(1)
    const pirate = spawn(s, -1, 'galley', 25, 23)
    const e = Object.assign(spawn(s, 0, 'galley', 15.5, 20), { stance: 'passive' as const })
    applyCommand(s, { type: 'attack', ids: [e.id], targetId: k.id })
    run(s, 4)
    expect(k.hp).toBeLessThan(300)
    expect(pirate.target).toBe(null)
  })
})

describe('co o ní ví hráč', () => {
  /** Moře v mlze, hráč 0 vidí z břehu vlevo dole, hráč 1 vpravo nahoře. */
  function foggy(): { s: GameState; k: Entity } {
    const s = foggyGame()
    flood(s.map, 8, 8, 31, 31)
    putResource(s.map, 20, 20, 'food', FISH_AMOUNT.deep)
    s.map.starts = CORNERS
    s.tick = START
    startNature(s, settings(), 1)
    s.nature!.nextAt = Infinity
    run(s, 1 / SIM_HZ)
    return { s, k: krakens(s)[0] }
  }
  const join = (s: GameState, me: number): { client: GameState; next: () => string } => {
    const [encoder, decoder, client] = [new SnapshotEncoder(me), new SnapshotDecoder(me), emptyGame(40)]
    const next = (): string => {
      const text = JSON.stringify(encoder.encode(s))
      decoder.apply(client, JSON.parse(text))
      return text
    }
    next()
    return { client, next }
  }

  it('bubliny zná, kdo tam vidí nebo už byl, ostatní ne', () => {
    const { s, k } = foggy()
    const [me, foe] = [join(s, 0), join(s, 1)]
    expect([me.client.bubbles, foe.client.bubbles]).toEqual([[], []])
    const scout = spawn(s, 0, 'galley', 20, 26)
    run(s, 1)
    me.next()
    expect(me.client.bubbles).toEqual([{ x: 20, y: 20 }])
    expect(entityById(me.client, k.id)).toMatchObject({ kind: 'kraken' })
    scout.y = 31
    scout.x = 9
    run(s, 1)
    me.next()
    expect(me.client.bubbles).toEqual([{ x: 20, y: 20 }])
    expect(entityById(me.client, k.id)).toBe(undefined)
    expect(foe.next()).not.toContain('bubbles')
    expect(join(s, 0).client.bubbles).toEqual([{ x: 20, y: 20 }]) // i po obnovení stránky
  })

  it('že tam bubliny nejsou, i že přibyly nové, zjistí až na místě', () => {
    const { s, k } = foggy()
    const scout = spawn(s, 0, 'galley', 20, 26)
    run(s, 1)
    Object.assign(scout, { x: 9, y: 31 })
    run(s, 1)
    const me = join(s, 0)
    Object.assign(k, { hp: 0, hurtBy: 1, hurtAt: s.tick })
    run(s, 1)
    expect(me.next()).not.toContain('bubbles')
    expect(me.client.bubbles).toEqual([{ x: 20, y: 20 }])
    Object.assign(scout, { x: 20, y: 26 })
    run(s, 1)
    me.next()
    expect(me.client.bubbles).toEqual([])
    Object.assign(scout, { x: 9, y: 31 })
    run(s, 241)
    expect(krakens(s)).toHaveLength(1)
    expect(me.next()).not.toContain('bubbles')
    expect(me.client.bubbles).toEqual([]) // přišla v mlze, to hráč neví
    Object.assign(scout, { x: 20, y: 26 })
    run(s, 1)
    me.next()
    expect(me.client.bubbles).toEqual([{ x: 20, y: 20 }])
  })

  it('bez mlhy bubliny vidí každý', () => {
    const { s } = sea()
    expect(join(s, 1).client.bubbles).toEqual([{ x: 20, y: 20 }])
  })

  it('chycenou loď i odpočet zná každý, kdo ji vidí', () => {
    const { s, k, e } = caught()
    for (const me of [0, 1]) {
      const { client, next } = join(s, me)
      expect(entityById(client, e.id)).toMatchObject({ heldBy: k.id, heldUntil: e.heldUntil })
      expect(entityById(client, k.id)).toMatchObject({ act: 'fight' })
      k.hp -= 100
      run(s, 0.2)
      next()
      expect(entityById(client, e.id)).toMatchObject({ heldBy: null, heldUntil: 0 })
      run(s, 21)
    }
  })

  it('zpráva o chycení neprozradí, komu ještě přišla', () => {
    const { s } = caught()
    const text = join(s, 0)
    expect(text.client.news.find((n) => n.kind === 'omen')).toMatchObject({ nature: 'kraken', x: 23, y: 20 })
    expect(text.client.news.find((n) => n.kind === 'omen')!.to).toBe(undefined)
    expect(join(s, 1).client.news.some((n) => n.kind === 'omen')).toBe(false)
  })
})

describe('u hráče', () => {
  it('stisk chapadel je slyšet a panel řekne, kolik zbývá', () => {
    const { s } = sea()
    const e = ship(s, 0, 'galley', 23, 20)
    run(s, 8)
    const before = capture(s)
    run(s, 0.2)
    expect(soundEvents(before, capture(s), 1)).toContainEqual({ name: 'splash', x: 23, y: 20 })
    expect(unitInfo(s, e).notes[0]).toBe('Drží ji chobotnice, stáhne ji za 20 s')
    run(s, 5)
    expect(unitInfo(s, e, 1).notes[0]).toBe('Drží ji chobotnice, stáhne ji za 15 s')
  })

  it('kouká na jedinou stranu, ze které je vyfocená', () => {
    const { k } = sea()
    expect(MODELS.kraken.faces).toEqual([k.face])
    expect(baseFace('kraken')).toBe(k.face)
  })
})
