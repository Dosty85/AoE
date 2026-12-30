import { SIM_HZ } from '../constants'
import { AIMED, CROWD, DRAWS, GIFTS_FROM, NATURE, NatureKind, PACE, SHOWS, SWAY, TAMED } from '../data/nature'
import { MapType, MatchSettings, Mood, NATURES, NatureLevel } from '../match'
import { altarSystem } from './legends/altar'
import { horseSystem } from './legends/horse'
import { lairSystem } from './legends/lair'
import { homingSystem } from './legends/led'
import { Piping, piperSystem } from './legends/piper'
import type { SeenSite, Site } from './legends/sites'
import type { Band } from './nature/band'
import './nature/all'
import { isShow, startEvent } from './nature/events'
import { eligible, mayHarm } from './nature/fair'
import { Den, densFor, krakenSystem } from './nature/kraken'
import { Giant, giantSystem } from './nature/giant'
import { chance, pick } from './nature/luck'
import { raidSystem } from './nature/raid'
import { RULES } from './nature/registry'
import { smoulder } from './nature/storm'
import type { GameState, Vec } from './state'

export { eventsFor, startEvent } from './nature/events'
export { RULES } from './nature/registry'

// Příroda: kdy co přijde a na koho. Co která událost dělá, je v nature/, čísla v data/nature.ts.
// Soubory v nature/ odsud berou jen typy, jinak by vznikl kruh importů.

export interface NatureEvent {
  id: number
  kind: NatureKind
  at: Vec
  radius: number
  start: number // krok, kdy začalo varování
  on: number // krok, kdy začne účinek
  until: number // krok, kdy skončí
  targets: number[] // hráči, na které míří, prázdné = nikdo nebo všichni
  owner?: number // komu dobrá událost patří, třeba na jeho ostrově; ostatní o ní nevědí, dokud ji neuvidí
  show: boolean // jen na pohled
  path?: Vec[]
  marks?: { x: number; y: number; at: number }[]
  ids?: number[]
  to?: Vec // kam dojde, klient to neví
  piper?: Piping // krysařova cesta a kdo za ním jde, klient to neví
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
  sites: Site[] // legendární místa, viz legends/sites.ts
  known: SeenSite[][] // co z nich který hráč viděl naposledy
  dens: Den[] // co hlídají chobotnice, viz nature/kraken.ts
  bubbles: Vec[][] // o kterých z těch míst který hráč ví
  wanted: number | null // kdo okradl kupce, na toho půjdou příští nájezdníci
  wrath: { player: number | null; at: number } | null // uražený bůh: kdo ho urazil (null = nikdo, obr jde sám) a od kterého kroku smí poslat obra. Jednou za zápas, zpátky na null se nevrací
  giant: Giant | null // jednou za zápas, zpátky na null se nevrací
  damage: Record<number, Record<number, number>> // id příšery → hráč → kolik HP jí ubral
  bands: Band[] // nájezdníci na mapě, na útěku jsou i po své události
  piperAt: number | null // krok, kdy přijde krysař, viz legends/piper.ts
}

/** Kde událost je a co se o ní ví předem. Každé místo v `others` je hned další událost téhož druhu, třeba pro každý ostrov jedna. */
export type Place = Pick<NatureEvent, 'at' | 'radius'> & Partial<NatureEvent> & { others?: Place[] }

/** Co událost dělá. `place` najde místo, null = nevejde se. */
export interface Rule {
  place(state: GameState, target: number | null): Place | null
  warn?(state: GameState, ev: NatureEvent): void // každý krok varování
  begin?(state: GameState, ev: NatureEvent): void
  tick?(state: GameState, ev: NatureEvent, dt: number): void
  end?(state: GameState, ev: NatureEvent): void
}

/** Založí přírodu na začátku zápasu. Vypnutá i s Legendami = žádná není. */
export function startNature(state: GameState, s: MatchSettings, secret: number): void {
  const { nature: level = 'off', legends = false, mood = 'both', mapType } = s
  if (level === 'off' && !legends) return
  const hits = s.players.map(() => ({ count: 0, calmUntil: 0 }))
  state.nature = { level, legends, mood, mapType, luck: { rng: s.seed ^ secret ^ 0x4a7e }, events: [], nextAt: 0, hits, burning: [], sites: [], known: [], dens: densFor(s), bubbles: [], wanted: null, wrath: null, giant: null, damage: {}, bands: [], piperAt: null }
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

/** Můžou v zápase s tímhle nastavením přijít nájezdníci? */
export const raidsCome = ({ nature = 'off', mood = 'both', mapType }: MatchSettings): boolean => candidates(nature, mood, mapType).includes('raid')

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
  if (nature.bands.length) raidSystem(state)
  if (nature.sites.length) {
    horseSystem(state)
    lairSystem(state)
    altarSystem(state)
    giantSystem(state)
  }
  if (nature.dens.length) krakenSystem(state)
  if (nature.legends) {
    homingSystem(state)
    piperSystem(state)
  }
  for (const ev of [...nature.events]) {
    if (ev.start === state.tick) continue // spustil ji někdo v tomhle kroku, běží až od příštího
    const rule = RULES[ev.kind]
    if (state.tick < ev.on) rule?.warn?.(state, ev)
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
