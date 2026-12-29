import { SIM_HZ } from '../constants'
import { AIMED, CROWD, DRAWS, GIFTS_FROM, MARK_AHEAD, NATURE, NatureKind, OPEN, PACE, SHOWS, SWAY, TAMED, calmOf } from '../data/nature'
import { MapType, MatchSettings, Mood, NATURES, NatureLevel } from '../match'
import { tell } from './customs'
import { allied } from './diplomacy'
import { eligible, mayHarm, victim } from './nature/fair'
import { fire } from './nature/fire'
import { chance, pick } from './nature/luck'
import { rainbow } from './nature/rainbow'
import { smoulder, storm } from './nature/storm'
import { seesTile } from './sight'
import type { GameState, Vec } from './state'

// Příroda: kdy co přijde a na koho. Co která událost dělá, je v nature/, čísla v data/nature.ts.

export interface NatureEvent {
  id: number
  kind: NatureKind
  at: Vec
  radius: number
  start: number // krok, kdy začalo varování
  on: number // krok, kdy začne účinek
  until: number // krok, kdy skončí
  targets: number[] // hráči, na které míří, prázdné = nikdo nebo všichni
  show: boolean // jen na pohled
  path?: Vec[]
  marks?: { x: number; y: number; at: number }[]
  ids?: number[]
  toll: Record<number, { units: number; buildings: number }> // co komu zničila, viz CAPS
}

/** Co o události ví klient. Místo, dráhu a blesky jen kdo je smí znát. */
export interface SeenEvent {
  id: number
  kind: NatureKind
  start: number
  on: number
  until: number
  show: boolean
  at?: Vec
  radius?: number
  path?: Vec[]
  marks?: NatureEvent['marks']
}

/** Celý zůstává na serveru, klient z něj dostane jen to, co smí vidět. */
export interface NatureState {
  level: NatureLevel
  legends: boolean
  mood: Mood
  mapType: MapType
  luck: { rng: number }
  events: NatureEvent[]
  nextAt: number // krok, kdy přijde další
  hits: { count: number; calmUntil: number }[] // škodlivé události podle hráčů
  burning: { id: number; ev: NatureEvent }[] // budovy zapálené bleskem, hoří i po bouřce
}

/** Kde událost je a co se o ní ví předem. */
export type Place = Pick<NatureEvent, 'at' | 'radius'> & Partial<NatureEvent>

/** Co událost dělá. `place` najde místo, null = nevejde se. */
export interface Rule {
  place(state: GameState, target: number | null): Place | null
  begin?(state: GameState, ev: NatureEvent): void
  tick?(state: GameState, ev: NatureEvent, dt: number): void
  end?(state: GameState, ev: NatureEvent): void
}

/** Plánovač losuje jen z těch, které tu jsou. */
export const RULES: Partial<Record<NatureKind, Rule>> = { storm, fire, rainbow }

/** Založí přírodu na začátku zápasu. Vypnutá i s Legendami = žádná není. */
export function startNature(state: GameState, s: MatchSettings, secret: number): void {
  const { nature: level = 'off', legends = false, mood = 'both', mapType } = s
  if (level === 'off' && !legends) return
  const hits = s.players.map(() => ({ count: 0, calmUntil: 0 }))
  state.nature = { level, legends, mood, mapType, luck: { rng: s.seed ^ secret ^ 0x4a7e }, events: [], nextAt: 0, hits, burning: [] }
  plan(state)
}

/** Kdy přijde další událost. */
function plan(state: GameState): void {
  const nature = state.nature!
  if (nature.level === 'off') return
  nature.nextAt = state.tick + Math.round(PACE[nature.level] * SIM_HZ * (1 - SWAY + 2 * SWAY * chance(state)))
}

const LEVELS = Object.keys(NATURES) as NatureLevel[]
const ALL = Object.keys(NATURE) as NatureKind[]

const fitsMood = (mood: Mood, kind: NatureKind): boolean =>
  mood === 'both' || (mood === 'harsh' ? NATURE[kind].harm : !NATURE[kind].harm || TAMED.includes(kind))

/** Které druhy se v téhle úrovni, Rázu a mapě plánují. */
export function candidates(level: NatureLevel, mood: Mood, mapType: MapType): NatureKind[] {
  if (level === 'off') return []
  if (mood === 'show') return [...SHOWS]
  return ALL.filter((k) => {
    const { from, maps } = NATURE[k]
    return from !== null && LEVELS.indexOf(from) <= LEVELS.indexOf(level) && (maps === 'all' || maps.includes(mapType)) && fitsMood(mood, k)
  })
}

const isShow = (mood: Mood, kind: NatureKind): boolean => mood === 'show' || (mood === 'good' && NATURE[kind].harm)

/** Vylosuje druh, v Rázu Obojí napřed jestli škodlivý, nebo dobrý. Null = teď nesmí žádný. */
function draw(state: GameState, failed: readonly NatureKind[]): NatureKind | null {
  const { level, mood, mapType } = state.nature!
  const harmful = mayHarm(state)
  const aimed = harmful && eligible(state).length > 0 // bez oběti by cílené druhy jen spotřebovaly pokusy
  const allowed = (k: NatureKind): boolean => !NATURE[k].harm || isShow(mood, k) || (AIMED.has(k) ? aimed : harmful)
  const open = candidates(level, mood, mapType).filter((k) => RULES[k] && !failed.includes(k) && allowed(k))
  const sides = mood === 'both' ? [true, false].map((harm) => open.filter((k) => NATURE[k].harm === harm)) : [open]
  const full = sides.filter((side) => side.length)
  return full.length ? pick(state, pick(state, full)) : null
}

/**
 * Spustí událost, začíná varováním. Bez `target` si škodlivá najde oběť podle pravidel férovosti, null = nemíří na nikoho.
 * Do střídání a klidu se počítá jen oběť, kterou si našla sama. Vrátí null, když se nenašlo místo nebo oběť.
 * `here` = místo už zná ten, kdo ji spouští.
 */
export function startEvent(state: GameState, kind: NatureKind, target?: number | null, here?: Place): NatureEvent | null {
  const { nature } = state
  const rule = RULES[kind]
  if (!nature || !rule) return null
  const show = isShow(nature.mood, kind)
  const seeks = target === undefined && AIMED.has(kind) && !show
  const who = seeks ? victim(state) : (target ?? null)
  if (seeks && who === null) return null
  const spot = here ?? rule.place(state, who)
  if (!spot) return null
  const { warn, lasts } = NATURE[kind]
  const on = state.tick + warn * SIM_HZ
  const ev: NatureEvent = { id: state.nextId++, kind, start: state.tick, on, until: on + lasts * SIM_HZ, targets: who === null ? [] : [who], show, toll: {}, ...spot }
  nature.events.push(ev)
  announce(state, ev)
  if (seeks) {
    const hit = nature.hits[who!]
    hit.count++
    hit.calmUntil = Math.max(hit.calmUntil, ev.until + calmOf(nature.level) * SIM_HZ)
  }
  if (ev.on <= state.tick) rule.begin?.(state, ev)
  return ev
}

/** Vidí hráč aspoň dlaždici do `r` od úsečky ab? U první skončí. */
function seesNear(state: GameState, me: number, a: Vec, b: Vec, r: number): boolean {
  const last = state.map.size - 1
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y) - r)); y <= Math.min(last, Math.max(a.y, b.y) + r); y++) {
    for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x) - r)); x <= Math.min(last, Math.max(a.x, b.x) + r); x++) {
      if (!seesTile(state, me, x, y)) continue
      const t = long ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / long)) : 0
      if (Math.hypot(x - a.x - t * dx, y - a.y - t * dy) <= r) return true
    }
  }
  return false
}

/** Vidí právě teď kus kruhu události nebo pruhu kolem její dráhy? */
function seesEvent(state: GameState, { at, radius, path }: NatureEvent, me: number): boolean {
  const r = Math.max(radius, Math.SQRT1_2) // i bod mezi dlaždicemi někam patří
  return seesNear(state, me, at, at, r) || !!path?.some((p, i) => seesNear(state, me, path[Math.max(0, i - 1)], p, r))
}

/** Smí hráč právě teď znát, kde to je? */
const knowsPlace = (state: GameState, ev: NatureEvent, me: number): boolean =>
  OPEN.has(ev.kind) || ev.targets.some((t) => allied(state, me, t)) || seesEvent(state, ev, me)

/** Kdo smí znát místo, dostane zprávu s ním, ostatní jen že se něco děje. Že to jde na něj, ví jen cíl. */
function announce(state: GameState, ev: NatureEvent): void {
  const news = ev.show ? 'harmless' : 'omen'
  const send = (to: number[], at?: Vec, player = -1): void => {
    if (to.length) tell(state, news, player, at, { nature: ev.kind, to })
  }
  const knows: number[] = []
  const rest: number[] = []
  for (const { id } of state.players) if (!ev.targets.includes(id)) (knowsPlace(state, ev, id) ? knows : rest).push(id)
  // cizí napřed, ať ani z čísla zprávy nepoznají, komu dalšímu šla
  send(rest)
  send(knows, ev.at)
  for (const t of ev.targets) send([t], ev.at, t)
}

/** Běžící události očima hráče. Vždy kopie, do stavu serveru klient nesahá. */
export function eventsFor(state: GameState, me: number): SeenEvent[] {
  return (state.nature?.events ?? []).map((ev) => {
    const { id, kind, start, on, until, show, at, radius, path, marks } = ev
    const seen: SeenEvent = { id, kind, start, on, until, show }
    if (!knowsPlace(state, ev, me)) return seen
    Object.assign(seen, { at: { x: at.x, y: at.y }, radius })
    if (path) seen.path = path.map(({ x, y }) => ({ x, y }))
    if (marks) seen.marks = marks.filter((m) => m.at - state.tick <= MARK_AHEAD * SIM_HZ).map(({ x, y, at }) => ({ x, y, at }))
    return seen
  })
}

/** Zkusí pár druhů, co se nevejde, to přeskočí. Ve velké hře se škodlivá stane u dvou hráčů naráz. */
function strike(state: GameState): void {
  const failed: NatureKind[] = []
  while (failed.length < DRAWS) {
    const kind = draw(state, failed)
    if (!kind) return
    const ev = startEvent(state, kind)
    if (ev) {
      if (ev.targets.length && state.players.filter((p) => !p.out).length >= CROWD) startEvent(state, kind)
      return
    }
    failed.push(kind)
  }
}

export function natureSystem(state: GameState, dt: number): void {
  const { nature } = state
  if (!nature) return
  if (nature.burning.length) smoulder(state, dt)
  for (const ev of [...nature.events]) {
    if (ev.start === state.tick) continue // spustil ji někdo v tomhle kroku, běží až od příštího
    const rule = RULES[ev.kind]
    if (state.tick === ev.on) rule?.begin?.(state, ev)
    if (state.tick >= ev.on && state.tick < ev.until) rule?.tick?.(state, ev, dt)
    if (state.tick < ev.until) continue
    nature.events = nature.events.filter((o) => o !== ev)
    rule?.end?.(state, ev)
  }
  if (nature.level === 'off' || state.tick < nature.nextAt) return
  if (state.tick >= GIFTS_FROM * SIM_HZ) strike(state)
  plan(state)
}
