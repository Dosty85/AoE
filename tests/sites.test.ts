import { describe, expect, it } from 'vitest'
import { DRAWN } from '@shared/data/nature'
import { MAPS, MOODS, MapSize, MapType, MatchSettings, Mood, defaultSettings, minSize } from '@shared/match'
import { MIDDLE_ISLE } from '@shared/sim/mapgen'
import { Site, allowed, placeSites, siteById, sitesFor } from '@shared/sim/legends/sites'
import { startNature } from '@shared/sim/nature'
import { roll } from '@shared/sim/rng'
import { createMatch, matchMap } from '@shared/sim/setup'
import { Entity, GameState, createState, spawn } from '@shared/sim/state'
import { applyCommand, siteFree } from '@shared/sim/step'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { faults, fieldOf, lay, reachAt, wantedOn } from '../tools/mista'
import { emptyGame, flood, foggyGame, putResource, run } from './helpers'

const TYPES = Object.keys(MAPS) as MapType[]
const SIZES: readonly MapSize[] = [60, 90, 120, 150, 180, 210]
const [someone] = defaultSettings().players

const settings = (players = 2, over: Partial<MatchSettings> = {}): MatchSettings =>
  defaultSettings({ legends: true, players: Array.from({ length: players }, () => someone), ...over })
const legends = (players = 2, over: Partial<MatchSettings> = {}, secret = 1): GameState => createMatch(settings(players, over), secret)
const sitesOf = (s: GameState): Site[] => s.nature!.sites
const kindsOf = (s: GameState): string[] => sitesOf(s).map((o) => o.kind)

/** Dlaždice, na kterých místo leží. */
function tilesOf({ x, y, radius }: Pick<Site, 'x' | 'y' | 'radius'>): { x: number; y: number }[] {
  const out = []
  for (let b = -radius; b <= radius; b++) for (let a = -radius; a <= radius; a++) if (a * a + b * b <= radius * radius) out.push({ x: x + a, y: y + b })
  return out
}

describe('co se vylosuje', () => {
  it('počty podle velikosti a Rázu', () => {
    expect(DRAWN).toEqual({ 60: 2, 90: 3, 120: 4, 150: 5, 180: 5, 210: 5 })
    for (const size of SIZES) {
      expect(sitesOf(legends(2, { size }))).toHaveLength(DRAWN[size])
      expect(sitesOf(legends(2, { size, mood: 'good' }))).toHaveLength(Math.min(DRAWN[size], 4))
      expect(sitesOf(legends(2, { size, mood: 'harsh' }))).toHaveLength(Math.min(DRAWN[size], 3))
    }
  })

  it('každý druh nejvýš jednou a pokaždé jiné', () => {
    const drawn = Array.from({ length: 30 }, (_, secret) => kindsOf(legends(2, {}, secret)))
    for (const kinds of drawn) expect(new Set(kinds).size).toBe(kinds.length)
    expect(new Set(drawn.flat()).size).toBe(5)
  })

  it('v harsh je vždy obětiště a není sword ani henge', () => {
    for (const map of TYPES) expect(allowed('harsh', map).filter((k) => k === 'sword' || k === 'henge')).toEqual([])
    for (let secret = 0; secret < 20; secret++) expect(kindsOf(legends(2, { mood: 'harsh' }, secret))).toContain('altar')
  })

  it('v good není lair', () => {
    expect(allowed('good', 'arabia')).toEqual(['altar', 'horse', 'sword', 'henge'])
  })

  it('v show nic', () => {
    for (const map of TYPES) expect(allowed('show', map)).toEqual([])
    expect(sitesOf(legends(2, { mood: 'show' }))).toEqual([])
  })

  it('na Ostrovech jedno, na prostředním ostrově, nikdy lair', () => {
    for (const mood of Object.keys(MOODS) as Mood[]) expect(allowed(mood, 'islands')).not.toContain('lair')
    for (const size of SIZES) {
      for (const players of [2, 4, 8]) {
        if (size < minSize('islands', players)) continue
        for (let secret = 0; secret < 3; secret++) {
          const s = legends(players, { size, mapType: 'islands' }, secret)
          expect(sitesOf(s)).toHaveLength(1)
          for (const t of tilesOf(sitesOf(s)[0])) expect((t.x - (size - 1) / 2) ** 2 + (t.y - (size - 1) / 2) ** 2).toBeLessThanOrEqual(MIDDLE_ISLE)
        }
      }
    }
  })
})

describe('kam se položí', () => {
  // celá sada velikostí, hráčů a semínek je v tools/mista.ts, tady jen krajní velikosti
  it('nejméně 14 dlaždic od Town Center a co nejspravedlivěji: do 25 %, pak do 50 %, pak do 2,2násobku', () => {
    const wrong: string[] = []
    const placed = { some: 0, wanted: 0 } // jen s osmi hráči
    for (const type of TYPES) {
      for (const players of [2, 4, 8]) {
        for (const size of [minSize(type, players), 180] as const) {
          const field = fieldOf(type, size, players, 1)
          for (const mood of ['both', 'harsh'] as const) {
            const sites = lay(field, mood, players)
            wrong.push(...faults(field, sites, mood))
            if (mood === 'harsh' || players < 8) continue
            placed.some += sites.length
            placed.wanted += wantedOn(type, size)
          }
        }
      }
    }
    expect(wrong).toEqual([])
    expect(placed.some / placed.wanted).toBeGreaterThan(0.77)
  }, 180_000)

  it('obětiště v harsh nechybí ani na mapě, kde se všichni pěšky nikam nedostanou', () => {
    const field = fieldOf('arena', 60, 4, 2)
    expect(faults(field, lay(field, 'harsh', 1), 'harsh')).toEqual([])
    expect(sitesOf(field.state)[0].kind).toBe('altar')
  })

  it('obětiště neskončí v uzavřeném lese, když jinam dojde víc hráčů', () => {
    for (const players of [3, 4]) {
      const field = fieldOf('arena', 60, players, 14)
      const [altar] = lay(field, 'harsh', 14)
      expect(faults(field, [altar], 'harsh')).toEqual([])
      expect(reachAt(field, altar.x, altar.y)).toBeGreaterThan(0)
    }
  })

  it('co se nevejde, vynechá se a na hledání místa se nelosuje', () => {
    const s = matchState(settings(2))
    flood(s.map, 0, 0, 59, 59)
    startNature(s, settings(2), 7)
    const luck = { ...s.nature!.luck }
    placeSites(s)
    expect(sitesOf(s)).toEqual([])
    for (let i = 0; i < DRAWN[60]; i++) roll(luck) // jen která to budou
    expect(s.nature!.luck).toEqual(luck)
  })

  it('tajné číslo rozhoduje, co a kde bude, stejné dá totéž', () => {
    const look = (secret: number): string => JSON.stringify(sitesOf(legends(2, { size: 120 }, secret)))
    expect(look(5)).toBe(look(5))
    expect(new Set(Array.from({ length: 10 }, (_, k) => look(k))).size).toBe(10)
  })

  it('relikvie, zvířata a mapa se proti vypnutým legendám nepohnou', () => {
    for (const mapType of TYPES) {
      const look = (s: GameState) => [s.map, s.relics, s.entities.filter((e) => e.kind !== 'trojanHorse'), s.rng]
      expect(look(legends(2, { mapType }))).toEqual(look(legends(2, { mapType, legends: false })))
    }
  })

  it('náhled mapy v místnosti je bez nich', () => {
    expect(matchMap(settings(2))).toEqual(matchMap(settings(2, { legends: false })))
  })
})

/** Mapa hráčů bez přírody, tu si test založí sám. */
function matchState(s: MatchSettings): GameState {
  return createMatch({ ...s, legends: false })
}

/** Zapne legendy a položí jedno místo ručně. */
function withSite(s: GameState, x: number, y: number, over: Partial<Site> = {}): Site {
  startNature(s, settings(s.players.length), 1)
  const site: Site = { id: s.nextId++, kind: 'horse', x, y, radius: 1, readyAt: 0, tries: {}, ...over }
  s.nature!.sites = [site]
  return site
}

function client(world: GameState, me = 0) {
  const state = createState(structuredClone(world.map))
  const [enc, dec] = [new SnapshotEncoder(me), new SnapshotDecoder(me)]
  const sync = (): SnapMsg => {
    const msg: SnapMsg = JSON.parse(JSON.stringify(enc.encode(world)))
    dec.apply(state, msg)
    return msg
  }
  return { state, sync, first: sync() }
}

describe('kdo o místě ví', () => {
  it('neprozkoumané místo ve snapshotu není, prozkoumané zůstane i v mlze', () => {
    for (const mode of ['hidden', 'explored'] as const) {
      const s = foggyGame(mode)
      const site = withSite(s, 20, 20)
      const c = client(s)
      expect(c.first.sites).toBeUndefined()
      expect(c.state.seenSites).toEqual([])
      const scout = spawn(s, 0, 'villager', 20, 23)
      run(s, 0.3)
      c.sync()
      expect(c.state.seenSites).toEqual([{ id: site.id, kind: 'horse', x: 20, y: 20, radius: 1, readyAt: 0 }])
      Object.assign(scout, { x: 4, y: 30 })
      run(s, 0.3)
      expect(c.sync().sites).toBeUndefined()
      expect(c.state.seenSites).toHaveLength(1)
      expect(sitesFor(s, 1)).toEqual([])
      // kdo se vrátí po výpadku, dostane ho v první zprávě
      expect(client(s).state.seenSites).toEqual(c.state.seenSites)
    }
  })

  it('v mlze platí, co hráč viděl naposledy, i po výpadku, a zbytečně se neposílá', () => {
    const s = foggyGame()
    const site = withSite(s, 20, 20)
    const scout = spawn(s, 0, 'villager', 20, 23)
    run(s, 0.3)
    const c = client(s)
    const old = { id: site.id, kind: 'horse', x: 20, y: 20, radius: 1, readyAt: 0 }
    const go = (x: number, y: number): void => {
      Object.assign(scout, { x, y })
      run(s, 0.3)
    }
    go(4, 30)
    Object.assign(site, { readyAt: 900, taken: true })
    run(s, 0.3)
    expect(c.sync().sites).toBeUndefined()
    expect(c.state.seenSites).toEqual([old])
    expect(client(s).state.seenSites).toEqual([old])
    go(20, 23)
    expect(c.sync().sites).toEqual([{ ...old, readyAt: 900, taken: true }])
    go(4, 30)
    expect(c.sync().sites).toBeUndefined()
  })

  it('co hráč vidí a co si jen pamatuje, chodí pořád ve stejném pořadí', () => {
    const s = foggyGame()
    const far = withSite(s, 30, 20)
    s.nature!.sites.push({ ...far, id: s.nextId++, x: 12, y: 20 })
    const scout = spawn(s, 0, 'villager', 30, 23)
    for (const x of [30, 12, 30, 21]) {
      scout.x = x
      run(s, 0.3)
    }
    const c = client(s)
    expect(c.state.seenSites).toHaveLength(2)
    for (const x of [30, 12, 30]) {
      scout.x = x
      run(s, 0.3)
      expect(c.sync().sites).toBeUndefined()
    }
  })

  it('na odkryté mapě zná všechna každý hned', () => {
    const s = foggyGame('revealed')
    withSite(s, 20, 20)
    expect(client(s, 1).state.seenSites).toHaveLength(1)
  })

  it('postava, pokusy ani nic dalšího ze serveru neodejde', () => {
    const s = emptyGame(40)
    const site = withSite(s, 20, 20, { unit: 77, tries: { 3: 1 }, taken: true, readyAt: 40 })
    Object.assign(site, { inside: 'soldiers' })
    const { first } = client(s)
    expect(first.sites).toEqual([{ id: site.id, kind: 'horse', x: 20, y: 20, radius: 1, readyAt: 40, taken: true }])
  })

  it('číslo místa nemá žádná postava', () => {
    const s = legends(2, { size: 120 })
    for (const o of sitesOf(s)) {
      expect(siteById(s, o.id)).toBe(o)
      expect(s.entities.some((e) => e.id === o.id) || o.id >= s.nextId).toBe(false)
    }
    expect(siteById(s, 1)).toBeUndefined()
  })
})

describe('na místě se nestaví', () => {
  it('chodit po něm jde, stavět ne, ani když budova zasahuje jen krajem', () => {
    const s = emptyGame(40)
    withSite(s, 20, 20)
    expect(s.map.tiles[20 * 40 + 20].blocked).toBe(false)
    for (const g of [s, client(s).state]) {
      expect(siteFree(g, 0, 'palisadeWall', 20, 20)).toBe(false)
      expect(siteFree(g, 0, 'palisadeWall', 21, 20)).toBe(false)
      expect(siteFree(g, 0, 'palisadeWall', 21, 21)).toBe(true) // roh už k místu nepatří
      expect(siteFree(g, 0, 'barracks', 22, 20)).toBe(false)
      expect(siteFree(g, 0, 'barracks', 23, 20)).toBe(true)
    }
  })

  it('o neznámém místě se hráč z odmítnuté stavby nedozví, stavitel se tam jde podívat', () => {
    const s = foggyGame('explored')
    withSite(s, 20, 20)
    const v = spawn(s, 0, 'villager', 8, 30)
    run(s, 0.3)
    expect(siteFree(client(s).state, 0, 'house', 20, 20)).toBe(true)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 20, gy: 20 })
    expect(s.entities.some((e) => e.kind === 'house')).toBe(false)
    expect(v.path.length).toBeGreaterThan(0)
  })

  /** Vesničan kácí, hráč nikoho nevybral a stavba narazila na neznámé místo. */
  function pickedByGame(cmd: (s: GameState) => void): { s: GameState; v: Entity } {
    const s = foggyGame('explored')
    withSite(s, 20, 20)
    s.players[0].wood = 500
    spawn(s, 0, 'lumberCamp', 8, 27)
    for (const x of [6, 7, 8]) putResource(s.map, x, 30, 'wood', 300)
    const v = spawn(s, 0, 'villager', 8, 31)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 8, gy: 30 })
    run(s, 2)
    cmd(s)
    expect(v.task).toBe('idle')
    expect(v.path.length).toBeGreaterThan(0)
    return { s, v }
  }

  it('koho na obhlídku vybrala hra, ten se vrátí ke své práci, i když strom mezitím padl', () => {
    for (const felled of [false, true]) {
      const { s, v } = pickedByGame((g) => applyCommand(g, { type: 'build', player: 0, ids: [], kind: 'house', gx: 20, gy: 20 }))
      if (felled) Object.assign(s.map.tiles[30 * 40 + 8], { resource: null, amount: 0, blocked: false })
      run(s, 25)
      expect(sitesFor(s, 0)).toHaveLength(1)
      expect(v).toMatchObject({ task: 'gather', gather: { gx: felled ? 7 : 8, gy: 30, kind: 'wood' } })
    }
  })

  it('a po zdi s mezerou taky, napřed ji ale dostaví', () => {
    const { s, v } = pickedByGame((g) => applyCommand(g, { type: 'buildLine', player: 0, ids: [], kind: 'palisadeWall', gx: 18, gy: 20, tx: 22, ty: 20 }))
    run(s, 60)
    expect(s.entities.filter((e) => e.kind === 'palisadeWall').every((e) => !e.buildLeft)).toBe(true)
    expect(v.task).toBe('gather')
  })

  it('koho poslal hráč, ten na místě zůstane', () => {
    const { s, v } = pickedByGame((g) => applyCommand(g, { type: 'build', player: 0, ids: [g.entities.find((e) => e.kind === 'villager')!.id], kind: 'house', gx: 20, gy: 20 }))
    run(s, 25)
    expect([v.task, v.plan]).toEqual(['idle', []])
  })

  it('na známé místo stavitel nejde', () => {
    const s = emptyGame(40)
    withSite(s, 20, 20)
    const v = spawn(s, 0, 'villager', 8, 30)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 20, gy: 20 })
    expect(v.path).toEqual([])
  })

  it('zeď přes neznámé místo nenechá mezeru mlčky, stavitel se tam jde podívat a pak staví', () => {
    const s = foggyGame('explored')
    withSite(s, 20, 20)
    s.players[0].wood = 500
    const v = spawn(s, 0, 'villager', 8, 30)
    run(s, 0.3)
    applyCommand(s, { type: 'buildLine', player: 0, ids: [v.id], kind: 'palisadeWall', gx: 14, gy: 20, tx: 26, ty: 20 })
    const wall = s.entities.filter((e) => e.kind === 'palisadeWall')
    expect(wall.map((e) => e.x)).toEqual([14, 15, 16, 17, 18, 22, 23, 24, 25, 26])
    expect(v.task).toBe('idle')
    expect(v.path.at(-1)!.x).toBeGreaterThan(17)
    expect(v.plan).toEqual([{ type: 'assist', buildingId: wall[0].id }])
    run(s, 90)
    expect(sitesFor(s, 0)).toHaveLength(1)
    expect(wall.every((e) => !e.buildLeft)).toBe(true)
  })

  it('zeď přes místo, o kterém hráč ví, nebo přes les, který zná, se staví rovnou', () => {
    for (const known of [true, false]) {
      const s = known ? emptyGame(40) : foggyGame('explored')
      if (known) withSite(s, 20, 20)
      else flood(s.map, 19, 20, 21, 20)
      s.players[0].wood = 500
      const v = spawn(s, 0, 'villager', 8, 30)
      applyCommand(s, { type: 'buildLine', player: 0, ids: [v.id], kind: 'palisadeWall', gx: 14, gy: 20, tx: 26, ty: 20 })
      expect([v.task, v.plan]).toEqual(['build', []])
    }
  })

  it('se Shiftem si stavitel cestu k neznámému místu zařadí', () => {
    const line = { type: 'buildLine', kind: 'palisadeWall', gx: 20, gy: 20, tx: 20, ty: 20 } as const
    const house = { type: 'build', kind: 'house', gx: 20, gy: 20 } as const
    for (const cmd of [line, house]) {
      const s = foggyGame('explored')
      withSite(s, 20, 20)
      const v = spawn(s, 0, 'villager', 8, 30)
      run(s, 0.3)
      applyCommand(s, { type: 'move', ids: [v.id], tx: 8, ty: 34 })
      applyCommand(s, { ...cmd, player: 0, ids: [v.id], queue: true })
      expect(v.plan).toEqual([{ type: 'move', tx: 20, ty: 20 }])
      run(s, 60)
      expect(sitesFor(s, 0)).toHaveLength(1)
    }
  })
})
