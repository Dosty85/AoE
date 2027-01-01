import { CIVS, DEFAULT_CIV, RANDOM_CIV } from './civs'
import { CivId, Difficulty, Era, FogMode, MAP_SIZES, MAPS, MapSize, MapType, MatchSettings, MAX_NAME, MAX_PLAYERS, minSize, Mode, Mood, NatureLevel, PLAYER_COLORS, PopLimit, teamsIn, Speed, Stock, Victory } from './match'

// Místnost před zápasem. Stejná pravidla platí na serveru i pro hru na jednom počítači.

export const MAX_CHAT = 200
export const MAX_SEED = 2 ** 31 - 1

export type SlotType = 'open' | 'closed' | 'human' | 'bot'

export interface Slot {
  type: SlotType
  name: string
  civ: CivId
  color: number
  level: Difficulty // platí jen pro počítač
  team: number | null // null = sám za sebe
  ready: boolean
  online: boolean
}

export interface LobbyState {
  code: string // prázdný = hra na tomto počítači
  phase: 'lobby' | 'match'
  listed: boolean // je vidět v seznamu místností
  host: number // místo zakladatele
  mapType: MapType
  size: MapSize
  seed: number
  mode: Mode
  wonders: boolean // dá se vyhrát divem světa
  lock: boolean // týmy se za hry nemění
  victory: Victory // jen když se vztahy za hry mění
  fog: FogMode
  speed: Speed
  pop: PopLimit
  stock: Stock
  era: Era
  allTechs: boolean
  nature: NatureLevel
  legends: boolean
  mood: Mood // platí pro přírodu i legendy
  slots: Slot[]
}

/** Co zakladatel nastavuje pro celou hru. */
type GameOptions = Partial<Pick<LobbyState, 'mapType' | 'size' | 'seed' | 'listed' | 'mode' | 'lock' | 'victory' | 'wonders' | 'fog' | 'speed' | 'pop' | 'stock' | 'era' | 'allTechs' | 'nature' | 'legends' | 'mood'>>

export type LobbyAction =
  | { t: 'me'; name?: string; civ?: CivId; color?: number; team?: number | null; ready?: boolean }
  | ({ t: 'map' } & GameOptions)
  | { t: 'slot'; index: number; type: 'open' | 'closed' | 'bot'; level?: Difficulty; civ?: CivId; color?: number; team?: number | null }

export interface Newcomer {
  name: string
  civ?: CivId
  color?: number
}

/** Text na jeden řádek: bez řídicích a neviditelných znaků, nejvýš max znaků. */
export function cleanText(text: string, max: number): string {
  const visible = text
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[\p{Cf}\p{Cs}]/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1') // hromada háčků přes půl obrazovky
    .replace(/\s+/g, ' ')
    .trim()
  return [...visible].slice(0, max).join('').trim()
}

export const randomSeed = (): number => Math.floor(Math.random() * MAX_SEED)

const isTaken = (s: Slot): boolean => s.type === 'human' || s.type === 'bot'

const freeSlot = (type: SlotType): Slot => ({
  type,
  name: '',
  civ: DEFAULT_CIV,
  color: 0,
  level: 'medium',
  team: null,
  ready: false,
  online: false,
})

export function newLobby(code: string, seed: number): LobbyState {
  const slots = Array.from({ length: MAX_PLAYERS }, () => freeSlot('open'))
  return {
    code, phase: 'lobby', listed: true, host: 0, mapType: 'arabia', size: 60, seed, mode: 'ffa', lock: true, victory: 'shared', wonders: true,
    fog: 'hidden', speed: 'normal', pop: 200, stock: 'standard', era: 'standard', allTechs: false,
    nature: 'off', legends: false, mood: 'both', slots,
  }
}

/** Dá si v tomhle režimu každý vybrat tým sám? */
export const picksTeam = (mode: Mode): boolean => teamsIn(mode).length > 0

/** Tým místa podle režimu. */
export function teamOf(l: LobbyState, index: number): number | null {
  const s = l.slots[index]
  if (!isTaken(s) || l.mode === 'ffa') return null
  return l.mode === 'bots' ? (s.type === 'human' ? 1 : 2) : s.team
}

/** Ve hře na dva týmy nikdo nesmí zůstat bez týmu. Kdo přijde, doplní ten menší. */
function fillTeams(l: LobbyState): void {
  if (l.mode !== 'two') return
  const count = (team: number): number => l.slots.filter((s) => isTaken(s) && s.team === team).length
  for (const s of l.slots) if (isTaken(s) && s.team === null) s.team = count(2) < count(1) ? 2 : 1
}

const unready = (l: LobbyState): void => l.slots.forEach((s) => (s.ready = false))

const colorFree = (l: LobbyState, color: number, except: number): boolean =>
  !l.slots.some((s, i) => i !== except && isTaken(s) && s.color === color)

/** Barva, kterou nemá nikdo jiný. Hledá od zadané dál, takže jde i procházet dokola. */
export function nextColor(l: LobbyState, from: number, except: number): number {
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = (from + i) % PLAYER_COLORS.length
    if (colorFree(l, c, except)) return c
  }
  return from
}

/** Posadí člověka na první volné místo a vrátí jeho číslo, nebo null. */
export function seat(l: LobbyState, who: Newcomer): number | null {
  const i = l.slots.findIndex((s) => s.type === 'open')
  if (i < 0) return null
  l.slots[i] = {
    ...freeSlot('human'),
    name: cleanText(who.name, MAX_NAME) || `Hráč ${i + 1}`,
    civ: who.civ ?? DEFAULT_CIV,
    color: nextColor(l, who.color ?? i, i),
    online: true,
  }
  fillTeams(l)
  return i
}

export function unseat(l: LobbyState, index: number): void {
  l.slots[index] = freeSlot('open')
  if (l.host === index) passHost(l)
}

/** Práva zakladatele dostane další připojený člověk. */
export function passHost(l: LobbyState): void {
  const n = l.slots.length
  const order = Array.from({ length: n }, (_, i) => (l.host + 1 + i) % n)
  l.host = order.find((i) => l.slots[i].type === 'human' && l.slots[i].online) ?? l.host
}

/** Provede změnu od hráče na místě `by`. Vrátí false, když na ni nemá právo nebo nedává smysl. */
export function applyAction(l: LobbyState, by: number, a: LobbyAction): boolean {
  if (l.phase !== 'lobby') return false
  if (a.t === 'me') return editMe(l, by, a)
  if (by !== l.host) return false
  return a.t === 'map' ? editMap(l, a) : editSlot(l, a)
}

function editMe(l: LobbyState, by: number, a: Extract<LobbyAction, { t: 'me' }>): boolean {
  const s = l.slots[by]
  const name = a.name === undefined ? s.name : cleanText(a.name, MAX_NAME)
  const color = a.color ?? s.color
  if (!name || !colorFree(l, color, by) || !editTeam(l, s, a.team)) return false
  Object.assign(s, { name, color, civ: a.civ ?? s.civ, ready: a.ready ?? s.ready })
  return true
}

const fitsMode = (mode: Mode, team: number | null): boolean => (team === null ? mode === 'teams' : teamsIn(mode).includes(team))

/** Kdo s kým hraje, se týká všech, takže se musí rozhodnout znovu. */
function editTeam(l: LobbyState, s: Slot, team: number | null | undefined): boolean {
  if (team === undefined || team === s.team) return true
  if (!fitsMode(l.mode, team)) return false
  s.team = team
  unready(l)
  return true
}

function setMode(l: LobbyState, mode: Mode): void {
  if (mode === l.mode) return
  l.mode = mode
  // dvě stejně velké strany, vlastní týmy se v menší hře plní po dvou
  const half = Math.max(mode === 'teams' ? 2 : 1, Math.ceil(playerSlots(l).length / 2))
  if (picksTeam(mode)) playerSlots(l).forEach((i, k) => (l.slots[i].team = k < half ? 1 : 2))
  else for (const s of l.slots) s.team = null
}

function editMap(l: LobbyState, a: Extract<LobbyAction, { t: 'map' }>): boolean {
  const { t: _t, mode, listed = l.listed, ...rest } = a
  l.listed = listed
  if (mode) setMode(l, mode)
  const game = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))
  Object.assign(l, game)
  // kdo souhlasil s jinou hrou, ať se rozhodne znovu
  if (mode || Object.keys(game).length) unready(l)
  return true
}

function editSlot(l: LobbyState, a: Extract<LobbyAction, { t: 'slot' }>): boolean {
  const old = l.slots[a.index]
  if (!old || a.index === l.host || (old.type === 'human' && old.online)) return false
  if (a.type !== 'bot') {
    l.slots[a.index] = freeSlot(a.type)
    return true
  }
  const was = old.type === 'bot' ? old : null
  const color = a.color ?? was?.color ?? nextColor(l, a.index, a.index)
  const team = a.team === undefined ? (was?.team ?? null) : a.team
  if (!colorFree(l, color, a.index) || (team !== null && !teamsIn(l.mode).includes(team))) return false
  if (was && was.team !== team) unready(l)
  l.slots[a.index] = {
    ...freeSlot('bot'),
    name: `Počítač ${a.index + 1}`,
    civ: a.civ ?? was?.civ ?? Object.keys(CIVS)[a.index % Object.keys(CIVS).length],
    color,
    level: a.level ?? was?.level ?? 'medium',
    team,
  }
  fillTeams(l)
  return true
}

/** Proč ještě nejde začít, nebo null. */
export function startBlock(l: LobbyState): string | null {
  const waiting = l.slots.filter((s, i) => s.type === 'human' && i !== l.host && !(s.ready && s.online))
  if (waiting.length) return `Čeká se na: ${waiting.map((s) => s.name).join(', ')}`
  if (playerSlots(l).length < 2) return 'Chybí soupeř. Přidej počítač nebo někoho pozvi.'
  const sides = sidesBlock(l)
  if (sides) return sides
  if (l.size < minSize(l.mapType, playerSlots(l).length)) return `Pro tolik hráčů je na mapě ${MAPS[l.mapType].name} potřeba větší mapa, aspoň ${MAP_SIZES[minSize(l.mapType, playerSlots(l).length)].toLowerCase()}.`
  return null
}

/** Kolik má která strana hráčů, od největší. Kdo je bez týmu, je sám za sebe. */
function sideSizes(l: LobbyState): number[] {
  const sizes = new Map<string, number>()
  for (const i of playerSlots(l)) {
    const team = teamOf(l, i)
    const side = team === null ? `sám ${i}` : `tým ${team}`
    sizes.set(side, (sizes.get(side) ?? 0) + 1)
  }
  return [...sizes.values()].sort((a, b) => b - a)
}

function sidesBlock(l: LobbyState): string | null {
  const sizes = sideSizes(l)
  if (l.mode === 'bots' && sizes.length < 2) return 'Chybí počítač, proti kterému budete hrát.'
  if (sizes.length < 2) return 'Všichni jsou ve stejném týmu. Někdo musí být soupeř.'
  return null
}

/** Upozornění na nevyrovnané týmy. Hrát se tak dá. */
export function sidesNote(l: LobbyState): string {
  const sizes = sideSizes(l)
  return l.mode !== 'ffa' && sizes.length > 1 && sizes[0] !== sizes[sizes.length - 1] ? `Strany nejsou vyrovnané: ${sizes.join(' proti ')}.` : ''
}

/** Místa, která hrají. Pořadí odpovídá hráčům v zápase. */
export const playerSlots = (l: LobbyState): number[] => l.slots.flatMap((s, i) => (isTaken(s) ? [i] : []))

export function matchSettings(l: LobbyState): MatchSettings {
  const players = playerSlots(l).map((i) => {
    const { name, civ, color, type, level } = l.slots[i]
    return { name, civ, color, bot: type === 'bot' ? level : null }
  })
  const settings: MatchSettings = { seed: l.seed, mapType: l.mapType, size: l.size, players, wonders: l.wonders }
  if (l.fog !== 'hidden') settings.fog = l.fog
  if (l.speed !== 'normal') settings.speed = l.speed
  if (l.pop !== 200) settings.pop = l.pop
  if (l.stock !== 'standard') settings.stock = l.stock
  if (l.era !== 'standard') settings.era = l.era
  if (l.allTechs) settings.allTechs = true
  if (l.nature !== 'off') settings.nature = l.nature
  if (l.legends) settings.legends = true
  if (l.mood !== 'both' && (settings.nature || settings.legends)) settings.mood = l.mood
  if (l.mode !== 'ffa') settings.teams = playerSlots(l).map((i) => teamOf(l, i))
  return l.lock ? settings : { ...settings, diplomacy: 'free', victory: l.victory }
}

/** Vylosuje národ každému, kdo si ho nechal náhodně. Volá se až při startu, místnost dál ukazuje „náhodný“. */
export function drawCivs(s: MatchSettings, random: () => number = Math.random): MatchSettings {
  const all = Object.keys(CIVS)
  return { ...s, players: s.players.map((p) => (p.civ === RANDOM_CIV ? { ...p, civ: all[Math.floor(random() * all.length)] } : p)) }
}

/** Zápas skončil, stejní lidé se vracejí do místnosti. */
export function afterMatch(l: LobbyState, seed: number): void {
  l.phase = 'lobby'
  l.seed = seed
  unready(l)
}
