import { SIM_HZ } from '../constants'
import type { Age } from '../data/ages'
import type { Cost } from '../data/defs'
import { TECHS, TechId } from '../data/techs'
import type { ResourceKind } from '../types'
import { hostile } from './diplomacy'
import { BY_NATURE } from './nature/harm'
import { exploredPercent } from './sight'
import { Entity, GameState, buildProgress, defOf, isAnimal, isGatherer, isUnit, isWorker } from './state'

// Skóre se počítá z výsledků, nikdy z kliknutí. O vítězi nerozhoduje.

/** Co hráč za zápas dokázal. Ceny jsou prosté součty surovin. */
export interface Tally {
  killValue: number // cena zničených a přetažených nepřátel
  lostValue: number
  kills: number
  losses: number
  villagersKilled: number
  razed: number // zbořené nepřátelské budovy
  buildingsLost: number
  gathered: Record<ResourceKind, number> // donesené do skladu
  sent: number
  received: number
  techs: number
  techValue: number // dokončené technologie a věky
  built: number
  builtValue: number // dokončené budovy bez těch, které si sám zbořil
  worked: number // sekundy, kdy vesničané opravdu pracovali
  idle: number // sekundy, kdy vesničané stáli
  hallIdle: number // sekundy, kdy žádné Town Center nic nedělalo
  army: number // nejvíc vojáků najednou
  villagers: number
  relics: number // nejvíc uložených relikvií najednou
  relicGold: number // co vydělaly
  ages: Partial<Record<Age, number>> // krok, kdy hráč věku dosáhl
}

export interface Score {
  combat: number
  economy: number
  activity: number
  total: number
}

/** Vzorek časové osy: vojáci, vesničané, donesené suroviny, skóre. */
export type Sample = [army: number, villagers: number, gathered: number, score: number]

/** Událost na časové ose. */
export interface Mark {
  tick: number
  kind: 'age' | 'fight' | 'war' | 'out'
  player: number
}

/** Všechno, co hráči uvidí po zápase. */
export interface Summary {
  ticks: number
  players: (Tally & { score: Score; explored: number })[]
  every: number // sekund mezi vzorky
  timeline: Sample[][]
  marks: Mark[]
}

export const noScore = (): Score => ({ combat: 0, economy: 0, activity: 0, total: 0 })

export const freshTally = (): Tally => ({
  killValue: 0, lostValue: 0, kills: 0, losses: 0, villagersKilled: 0, razed: 0, buildingsLost: 0,
  gathered: { wood: 0, food: 0, gold: 0, stone: 0 }, sent: 0, received: 0,
  techs: 0, techValue: 0, built: 0, builtValue: 0, worked: 0, idle: 0, hallIdle: 0, army: 0, villagers: 0, relics: 0, relicGold: 0, ages: {},
})

const SAMPLE = 10 // s mezi vzorky časové osy
const TRIP = 15 // s, déle cesta za prací jako práce neplatí

const priceOf = (c: Cost): number => Object.values(c).reduce((sum, v) => sum + v, 0)
const gatheredBy = (t: Tally): number => t.gathered.wood + t.gathered.food + t.gathered.gold + t.gathered.stone

/** Kolik procent mapy hráč viděl. */
export const explored = (state: GameState, player: number): number => exploredPercent(state, player)

export function scoreOf(t: Tally, seen = 0): Score {
  const combat = 0.2 * t.killValue
  const economy = 0.1 * (gatheredBy(t) + t.relicGold)
  const activity = 10 * seen + 0.2 * t.techValue + 0.1 * Math.max(0, t.builtValue) + t.worked / 60 + 25 * t.relics
  return { combat: Math.round(combat), economy: Math.round(economy), activity: Math.round(activity), total: Math.round(combat + economy + activity) }
}

export const mark = (state: GameState, kind: Mark['kind'], player: number): void => void state.marks.push({ tick: state.tick, kind, player })

// ---- co se počítá, volají to ostatní systémy ----
export function countGathered(state: GameState, player: number, kind: ResourceKind, amount: number): void {
  state.tallies[player].gathered[kind] += amount
}

export function countBuilt(state: GameState, b: Entity): void {
  const t = state.tallies[b.owner]
  t.built++
  t.builtValue += priceOf(defOf(b.kind).cost)
}

export function countRelics(state: GameState, player: number, held: number): void {
  const t = state.tallies[player]
  t.relics = Math.max(t.relics, held)
}

export function countTech(state: GameState, player: number, id: TechId): void {
  const t = state.tallies[player]
  const { cost, advances } = TECHS[id]
  t.techValue += priceOf(cost)
  if (!advances) return void t.techs++
  t.ages[advances] = state.tick
  mark(state, 'age', player)
}

/** Jednotka nebo budova padla nebo přešla k hráči `by`. Body jsou jen za nepřítele, za vlastní zbořenou budovu se odečtou. Co zničila příroda, se nepočítá nikomu. */
export function countFall(state: GameState, e: Entity, by: number): void {
  if (by === BY_NATURE) return
  const mine = state.tallies[e.owner]
  const unit = isUnit(e.kind)
  const value = priceOf(defOf(e.kind).cost) * buildProgress(e)
  const theirs = state.tallies[by]
  if (!mine) return
  if (!theirs || !hostile(state, by, e.owner)) {
    if (by < 0 && !unit && e.buildLeft <= 0 && !state.players[e.owner].out) mine.builtValue -= value
    return
  }
  if (!theirs.kills && !theirs.razed && !state.marks.some((m) => m.kind === 'fight')) mark(state, 'fight', by)
  theirs.killValue += value
  mine.lostValue += value
  if (unit) {
    theirs.kills++
    mine.losses++
    if (isWorker(e)) theirs.villagersKilled++
  } else {
    theirs.razed++
    mine.buildingsLost++
  }
}

/** Pracuje vesničan? Těží, staví, nebo jde krátce za zadanou prací. Obyčejný přesun práce není. */
function works(e: Entity, dt: number): boolean {
  if (e.task !== 'gather' && e.task !== 'build') return false
  if (e.act === 'walk') return (e.trip += dt) <= TRIP
  if (e.act === 'idle' || e.act === 'fight') return false
  e.trip = 0
  return true
}

function refreshScores(state: GameState): void {
  state.scores = state.tallies.map((t, i) => scoreOf(t, explored(state, i)))
}

export function scoreSystem(state: GameState, dt: number): void {
  if (state.over) return
  const n = state.players.length
  const counts = state.players.map((): [number, number] => [0, 0]) // vojáci, vesničané
  const halls = new Int8Array(n) // 1 = má Town Center, 2 = některé pracuje
  for (const e of state.entities) {
    const t = state.tallies[e.owner]
    if (!t || isAnimal(e.kind)) continue
    if (isUnit(e.kind)) {
      if (isGatherer(e)) {
        if (isWorker(e)) counts[e.owner][1]++
        if (works(e, dt)) t.worked += dt
        else if (isWorker(e) && e.task === 'idle' && !e.path.length && e.target === null) t.idle += dt
      } else counts[e.owner][0]++
    } else if (e.kind === 'townCenter' && e.buildLeft <= 0) halls[e.owner] = e.queue.length ? 2 : Math.max(1, halls[e.owner])
    for (const g of e.garrison) counts[e.owner][isWorker(g) ? 1 : 0]++
  }
  state.tallies.forEach((t, i) => {
    if (i >= n) return
    if (halls[i] === 1) t.hallIdle += dt
    t.army = Math.max(t.army, counts[i][0])
    t.villagers = Math.max(t.villagers, counts[i][1])
  })
  if (state.tick % SIM_HZ === 0) refreshScores(state)
  // první vzorek hned na začátku, další po deseti sekundách
  if ((state.tick - 1) % (SAMPLE * SIM_HZ)) return
  state.players.forEach((_, i) => state.timeline[i].push([...counts[i], gatheredBy(state.tallies[i]), state.scores[i].total]))
}

export function summarize(state: GameState): Summary {
  refreshScores(state)
  const players = state.players.map((_, i) => {
    const t = state.tallies[i]
    const whole = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v) : v])) as unknown as Tally
    return { ...whole, gathered: { ...t.gathered }, ages: { ...t.ages }, score: state.scores[i], explored: explored(state, i) }
  })
  return { ticks: state.tick, players, every: SAMPLE, timeline: state.timeline, marks: state.marks }
}
