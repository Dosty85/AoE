import { CIVS, DEFAULT_CIV } from './civs'
import { CivId, Difficulty, MAPS, MapSize, MapType, MatchSettings, MAX_NAME, MAX_PLAYERS, minSize, PLAYER_COLORS } from './match'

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
  slots: Slot[]
}

export type LobbyAction =
  | { t: 'me'; name?: string; civ?: CivId; color?: number; ready?: boolean }
  | { t: 'map'; mapType?: MapType; size?: MapSize; seed?: number; listed?: boolean }
  | { t: 'slot'; index: number; type: 'open' | 'closed' | 'bot'; level?: Difficulty; civ?: CivId; color?: number }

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
  ready: false,
  online: false,
})

export function newLobby(code: string, seed: number): LobbyState {
  const slots = Array.from({ length: MAX_PLAYERS }, () => freeSlot('open'))
  return { code, phase: 'lobby', listed: true, host: 0, mapType: 'arabia', size: 48, seed, slots }
}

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
  if (!name || !colorFree(l, color, by)) return false
  Object.assign(s, { name, color, civ: a.civ ?? s.civ, ready: a.ready ?? s.ready })
  return true
}

function editMap(l: LobbyState, a: Extract<LobbyAction, { t: 'map' }>): boolean {
  l.mapType = a.mapType ?? l.mapType
  l.size = a.size ?? l.size
  l.seed = a.seed ?? l.seed
  l.listed = a.listed ?? l.listed
  // kdo souhlasil s jinou mapou, ať se rozhodne znovu
  if (a.mapType || a.size || a.seed !== undefined) for (const s of l.slots) s.ready = false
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
  if (!colorFree(l, color, a.index)) return false
  l.slots[a.index] = {
    ...freeSlot('bot'),
    name: `Počítač ${a.index + 1}`,
    civ: a.civ ?? was?.civ ?? Object.keys(CIVS)[a.index],
    color,
    level: a.level ?? was?.level ?? 'medium',
  }
  return true
}

/** Proč ještě nejde začít, nebo null. */
export function startBlock(l: LobbyState): string | null {
  const waiting = l.slots.filter((s, i) => s.type === 'human' && i !== l.host && !(s.ready && s.online))
  if (waiting.length) return `Čeká se na: ${waiting.map((s) => s.name).join(', ')}`
  if (playerSlots(l).length < 2) return 'Chybí soupeř. Přidej počítač nebo někoho pozvi.'
  if (l.mapType === 'islands') return 'Ostrovy zatím hrát nejdou, chybějí lodě.'
  if (l.size < minSize(l.mapType, playerSlots(l).length)) return `Pro tolik hráčů je na mapě ${MAPS[l.mapType].name} potřeba větší mapa.`
  return null
}

/** Místa, která hrají. Pořadí odpovídá hráčům v zápase. */
export const playerSlots = (l: LobbyState): number[] => l.slots.flatMap((s, i) => (isTaken(s) ? [i] : []))

export function matchSettings(l: LobbyState): MatchSettings {
  const players = playerSlots(l).map((i) => {
    const { name, civ, color, type, level } = l.slots[i]
    return { name, civ, color, bot: type === 'bot' ? level : null }
  })
  return { seed: l.seed, mapType: l.mapType, size: l.size, players }
}

/** Zápas skončil, stejní lidé se vracejí do místnosti. */
export function afterMatch(l: LobbyState, seed: number): void {
  l.phase = 'lobby'
  l.seed = seed
  for (const s of l.slots) s.ready = false
}
