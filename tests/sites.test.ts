import { describe, expect, it } from 'vitest'
import { DRAWN, SITE } from '@shared/data/nature'
import { MAPS, MOODS, MapSize, MapType, MatchSettings, Mood, defaultSettings, minSize } from '@shared/match'
import { MIDDLE_ISLE, rotate } from '@shared/sim/mapgen'
import { Site, allowed, placeSites, siteById, sitesFor } from '@shared/sim/legends/sites'
import { startNature } from '@shared/sim/nature'
import { explore, groundOf } from '@shared/sim/pathfinding'
import { roll } from '@shared/sim/rng'
import { createMatch, matchMap } from '@shared/sim/setup'
import { GameState, createState, spawn } from '@shared/sim/state'
import { applyCommand, siteFree } from '@shared/sim/step'
import { SnapMsg, SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { emptyGame, flood, foggyGame, run } from './helpers'

const TYPES = Object.keys(MAPS) as MapType[]
const SIZES: readonly MapSize[] = [48, 72, 96, 120, 144]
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

/** Jak daleko to má k místu každý hráč, počítáno od místa. */
function waysTo({ map }: GameState, { x, y }: Site, type: MapType): number[] {
  if (type === 'islands') return map.starts.map((s) => Math.hypot(s.x - x, s.y - y))
  return map.starts.map((s, k) => {
    const [dx, dy] = rotate([2, 0], s.turn)
    const [tx, ty] = [s.x + dx, s.y + dy]
    return explore(groundOf(map, k), x, y, (a, b) => a === tx && b === ty, (a, b) => Math.hypot(a - tx, b - ty)).cost[ty * map.size + tx]
  })
}

describe('co se vylosuje', () => {
  it('počty podle velikosti a Rázu', () => {
    expect(DRAWN).toEqual({ 48: 2, 72: 3, 96: 4, 120: 5, 144: 5 })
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
      for (const players of [2, 4]) {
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
  it('každé nejméně 14 dlaždic od Town Center, nejvzdálenější hráč to má nejvýš o 25 % dál, když to nejde, o 50 %', () => {
    const wrong: string[] = []
    for (const mapType of TYPES) {
      for (const size of SIZES) {
        for (const players of [2, 4, 8]) {
          if (size < minSize(mapType, players)) continue
          for (let seed = 1; seed <= 5; seed++) {
            const s = legends(players, { seed, size, mapType }, seed)
            for (const site of sitesOf(s)) {
              const say = (why: string): number => wrong.push(`${mapType} ${size} pro ${players}, semínko ${seed}, ${site.kind}: ${why}`)
              const far = waysTo(s, site, mapType)
              if (!(Math.max(...far) <= Math.min(...far) * 1.5 + 1e-6)) say(`daleko ${far.map(Math.round)}`)
              if (s.map.starts.some((t) => Math.hypot(t.x - site.x, t.y - site.y) < 14)) say('moc blízko Town Center')
              for (const t of tilesOf(site)) {
                const tile = s.map.tiles[t.y * size + t.x]
                if (!tile || tile.blocked || tile.resource || tile.terrain === 'shallow') say('není volno')
                if (s.relics.some((r) => r.x === t.x && r.y === t.y)) say('leží na relikvii')
              }
              if (sitesOf(s).some((o) => o !== site && Math.hypot(o.x - site.x, o.y - site.y) < SITE.apart)) say('dvě u sebe')
            }
          }
        }
      }
    }
    expect(wrong).toEqual([])
  }, 90_000)

  it('dokud to jde, je rozdíl do 25 %', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = legends(2, { seed, size: 96 })
      for (const site of sitesOf(s)) {
        const far = waysTo(s, site, 'arabia')
        expect(Math.max(...far) / Math.min(...far)).toBeLessThanOrEqual(1.25 + 1e-6)
      }
    }
  })

  it('co se nevejde, vynechá se, nejvýš 600 pokusů na místo', () => {
    const s = matchState(settings(2))
    flood(s.map, 0, 0, 47, 47)
    const luck = { rng: 0 }
    startNature(s, settings(2), 7)
    luck.rng = s.nature!.luck.rng
    placeSites(s)
    expect(sitesOf(s)).toEqual([])
    let draws = 0
    while (luck.rng !== s.nature!.luck.rng && draws <= 600 * DRAWN[48]) {
      roll(luck)
      draws++
    }
    expect(draws).toBeLessThanOrEqual(600 * DRAWN[48])
  })

  it('tajné číslo rozhoduje, co a kde bude, stejné dá totéž', () => {
    const look = (secret: number): string => JSON.stringify(sitesOf(legends(2, { size: 96 }, secret)))
    expect(look(5)).toBe(look(5))
    expect(new Set(Array.from({ length: 10 }, (_, k) => look(k))).size).toBe(10)
  })

  it('relikvie, zvířata a mapa se proti vypnutým legendám nepohnou', () => {
    for (const mapType of TYPES) {
      const look = (s: GameState) => [s.map, s.relics, s.entities, s.rng]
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
    const s = legends(2, { size: 96 })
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

  it('na známé místo stavitel nejde', () => {
    const s = emptyGame(40)
    withSite(s, 20, 20)
    const v = spawn(s, 0, 'villager', 8, 30)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 20, gy: 20 })
    expect(v.path).toEqual([])
  })
})
