import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { SIGHTS } from '@shared/data/nature'
import { GameState, spawn } from '@shared/sim/state'
import { Figure, SIGHT_KINDS, SightKind, Sights, Stage } from '../client/src/game/sights'
import { Rect } from '../client/src/render/fauna'
import { tileToWorld, worldToTile } from '../client/src/render/iso'
import { emptyGame } from './helpers'

const LATE = 20 * 60 * SIM_HZ
const [W, H] = [1500, 900] // běžné okno

/** Okno se středem na dlaždici. */
const viewAt = (gx: number, gy: number): Rect => {
  const { x, y } = tileToWorld(gx, gy)
  return { x0: x - W / 2, y0: y - H / 2, x1: x + W / 2, y1: y + H / 2 }
}
/** Hra uprostřed zápasu na louce 80×80, `wet` je moře. */
function game(wet: (x: number, y: number) => boolean = () => false): GameState {
  const s = emptyGame(80)
  s.map.tiles.forEach((t, i) => {
    if (wet(i % 80, Math.floor(i / 80))) Object.assign(t, { terrain: 'water', blocked: true })
  })
  s.tick = LATE
  return s
}
const sea = () => game(() => true)
/** Mlýn uprostřed louky. */
function milling(): GameState {
  const s = game()
  spawn(s, 0, 'mill', 40, 40)
  return s
}
const stage = (state: GameState, over: Partial<Stage> = {}): Stage => ({ state, view: viewAt(40, 40), light: () => 1, mist: false, ready: () => true, ...over })

/** Pustí výjevy na `sec` sekund a vrátí, co bylo kdy vidět. Čas hry běží s nimi. */
function watch(sights: Sights, at: Stage, sec: number): { t: number; figures: Figure[] }[] {
  const out = []
  for (let i = 0; i < sec * 10; i++) {
    sights.step(0.1, at)
    at.state.tick += SIM_HZ / 10
    out.push({ t: i / 10, figures: sights.figures.map((f) => ({ ...f })) })
  }
  return out
}
const seen = (shots: { figures: Figure[] }[]): Figure[] => shots.flatMap((s) => s.figures).filter((f) => f.alpha > 0)
const kinds = (shots: { figures: Figure[] }[]): SightKind[] => [...new Set(seen(shots).map((f) => f.kind))]
const make = (seed = 1): Sights => new Sights(() => (seed = (seed * 48271) % 2147483647) / 2147483647)

describe('výjevy', () => {
  it('každý se ukáže tam, kam patří, a nejvýš jednou', () => {
    for (const [kind, s, over] of [
      ['nessie', sea(), {}],
      ['icarus', sea(), {}],
      ['quixote', milling(), {}],
      ['knights', game(), { mist: true }],
      ['knights', game(), { view: viewAt(3, 40) }],
    ] as [SightKind, GameState, Partial<Stage>][]) {
      const all = watch(make(), stage(s, over), 60 * 40)
      expect(kinds(all), kind).toContain(kind)
      let runs = 0
      all.forEach(({ figures }, i) => {
        if (figures.some((f) => f.kind === kind) && !all[i - 1]?.figures.some((f) => f.kind === kind)) runs++
      })
      expect(runs, kind).toBe(1)
    }
  })

  it('kde pro ně není místo, tam nic není', () => {
    const lake = (r: number) => game((x, y) => Math.hypot(x - 40, y - 40) <= r)
    expect(kinds(watch(make(), stage(game()), 1800))).toEqual([]) // louka
    expect(kinds(watch(make(), stage(lake(1)), 1800))).toEqual([]) // louže
    expect(kinds(watch(make(), stage(lake(3)), 1800))).toEqual(['icarus']) // na Nessie malé jezero
    expect(new Set(kinds(watch(make(), stage(lake(12)), 1800)))).toEqual(new Set(['icarus', 'nessie']))
    const site = milling()
    site.entities[0].buildLeft = 5
    expect(kinds(watch(make(), stage(site), 1800))).toEqual([]) // rozestavěný mlýn
    const walled = milling()
    for (const x of [35, 36, 44, 45]) for (let y = 34; y < 47; y++) spawn(walled, 0, 'house', x, y)
    expect(kinds(watch(make(), stage(walled), 1800))).toEqual([]) // k mlýnu se nedá rozjet
  })

  it('za domem ani za lesem se neukáže', () => {
    // pruh domů nebo stromů blíž k divákovi, než kudy se jezdí po okraji mapy
    const edge = (): Partial<Stage> => ({ view: viewAt(3, 40) })
    expect(kinds(watch(make(), stage(game(), edge()), 1800))).toEqual(['knights'])
    const wood = game()
    wood.map.tiles.forEach((t, i) => {
      if (i % 80 >= 3 && i % 80 <= 4) Object.assign(t, { resource: 'wood', amount: 100, blocked: true })
    })
    expect(kinds(watch(make(), stage(wood, edge()), 1800))).toEqual([])
    const street = game()
    for (let y = 1; y < 80; y += 2) spawn(street, 0, 'house', 3, y)
    expect(kinds(watch(make(), stage(street, edge()), 1800))).toEqual([])
  })

  it('první tři minuty nic a mezi dvěma aspoň čtyři', () => {
    for (let seed = 1; seed < 6; seed++) {
      const s = sea()
      s.tick = 0
      const all = watch(make(seed), stage(s, { mist: true }), 60 * 30)
      const shown = all.filter((a) => a.figures.length)
      expect(shown[0].t).toBeGreaterThanOrEqual(SIGHTS.first)
      const gaps = shown.slice(1).map((a, i) => a.t - shown[i].t).filter((g) => g > 0.2)
      expect(gaps.length).toBeGreaterThan(0)
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(SIGHTS.gap)
    }
    expect([SIGHTS.first, SIGHTS.gap]).toEqual([180, 240])
  })

  it('jen v záběru, a co je v mlze, to se neukáže', () => {
    const { view } = stage(sea())
    const all = seen(watch(make(), stage(sea()), 60 * 40))
    for (const f of all) expect(f.y > view.y0 && f.y < view.y1 && f.x > view.x0 && f.x < view.x1).toBe(true)
    expect(kinds(watch(make(), stage(sea(), { light: () => 0 }), 1800))).toEqual([])
    // půlka záběru je v mlze: nic se tam nehne
    const half = (gx: number): number => (gx < 40 ? 1 : 0)
    const lit = seen(watch(make(), stage(sea(), { light: half }), 60 * 40))
    expect(lit.length).toBeGreaterThan(0)
    for (const f of lit) expect(half(worldToTile(f.x, f.y).gx)).toBe(1)
  })

  it('když se kamera přesune jinam, výjev zůstane na místě a dohraje', () => {
    const s = milling()
    const sights = make()
    const at = stage(s)
    while (!sights.figures.length && s.tick < LATE * 3) watch(sights, at, 0.1)
    const [{ x }] = sights.figures
    at.view = viewAt(10, 10)
    const rest = watch(sights, at, 30)
    expect(Math.abs(rest[0].figures[0].x - x)).toBeLessThan(40)
    expect(sights.figures).toEqual([])
  })

  it('při boji v záběru žádný nezačne a rozběhlý hned zmizí', () => {
    const s = sea()
    const ship = spawn(s, 1, 'galley', 38, 42)
    ship.act = 'fight'
    expect(kinds(watch(make(), stage(s), 1800))).toEqual([])
    // boj daleko od záběru nevadí
    ship.x = ship.y = 5
    const sights = make()
    const at = stage(s)
    while (!sights.figures.length && s.tick < LATE * 3) watch(sights, at, 0.1)
    watch(sights, at, 1)
    expect(sights.figures.length).toBeGreaterThan(0)
    Object.assign(ship, { x: 38, y: 42 })
    const rest = watch(sights, at, 2)
    expect(rest.at(-1)!.figures).toEqual([])
  })

  it('obrázky si řekne, až když se má ukázat, a počká na ně', () => {
    const s = milling()
    const asked: SightKind[] = []
    let here = false
    const at = stage(s, { ready: (k) => (asked.push(k), here) })
    s.tick = 0
    const sights = make()
    watch(sights, at, SIGHTS.first - 1)
    expect(asked).toEqual([])
    watch(sights, at, 600)
    expect(new Set(asked)).toEqual(new Set(['quixote']))
    expect(sights.figures).toEqual([])
    // stažený už na štěstí nečeká
    here = true
    ;(sights as unknown as { random: () => number }).random = () => 0.99
    expect(kinds(watch(sights, at, 2))).toEqual(['quixote'])
  })

  it('zápas ani výběr o nich neví', () => {
    const s = sea()
    const before = JSON.stringify({ ...s, tick: 0 })
    expect(kinds(watch(make(), stage(s, { mist: true }), 60 * 40)).length).toBeGreaterThan(1)
    expect(JSON.stringify({ ...s, tick: 0 })).toBe(before)
  })

  it('Ikaros letí vysoko, padá a skončí ve vodě', () => {
    const s = sea()
    const all = seen(watch(make(), stage(s), 60 * 40)).filter((f) => f.kind === 'icarus')
    expect([...new Set(all.map((f) => f.anim))]).toEqual(['fly', 'fall', 'splash'])
    expect(all[0].lift).toBeGreaterThan(200)
    expect(all.filter((f) => f.anim === 'splash').every((f) => f.lift === 0)).toBe(true)
  })

  it('Don Quijote dojede k lopatkám mlýna a tam spadne', () => {
    const s = milling()
    const all = seen(watch(make(), stage(s), 60 * 40)).filter((f) => f.kind === 'quixote')
    expect([...new Set(all.map((f) => f.anim))]).toEqual(['idle', 'charge', 'fall'])
    const mill = tileToWorld(40, 40)
    const away = (f: Figure): number => Math.hypot(f.x - mill.x, (f.y - mill.y) * 2) / 90
    expect(away(all[0])).toBeGreaterThan(5)
    expect(away(all.at(-1)!)).toBeLessThan(4)
  })

  it('Don Quijotovi stačí i menší okno a jedna volná strana mlýna', () => {
    const { x0, y0, x1, y1 } = viewAt(40, 40)
    const view = { x0: x0 + 30, y0: y0 + 20, x1: x1 - 30, y1: y1 - 20 }
    for (const x of [35, 45]) {
      const s = milling()
      for (let y = 34; y < 47; y++) spawn(s, 0, 'house', x, y)
      expect(kinds(watch(make(), stage(s, { view }), 1800)), `domy na x ${x}`).toEqual(['quixote'])
    }
  })

  it('seznam druhů sedí s obrázky', () => {
    expect([...SIGHT_KINDS].sort()).toEqual(['icarus', 'knights', 'nessie', 'quixote'])
  })
})
