import { CIVS } from '@shared/civs'
import { cleanText, Newcomer } from '@shared/lobby'
import { MAX_NAME, PLAYER_COLORS } from '@shared/match'

// Co si prohlížeč pamatuje: jméno a volby hráče napořád, klíč k místnosti jen v téhle záložce.

const PROFILE = 'aoe.hrac'
const TICKET = 'aoe.mistnost'
const VETERAN = 'aoe.vyhra'

export interface Ticket {
  token: string
  code: string
}

function read(store: () => Storage, key: string): Record<string, unknown> {
  try {
    return JSON.parse(store().getItem(key) ?? '{}') ?? {}
  } catch {
    return {} // zakázané úložiště nebo cizí obsah
  }
}

function write(store: () => Storage, key: string, value: object | null): void {
  try {
    if (value) store().setItem(key, JSON.stringify(value))
    else store().removeItem(key)
  } catch {
    // bez úložiště se jen nic nezapamatuje
  }
}

export function loadProfile(): Newcomer {
  const p = read(() => localStorage, PROFILE)
  return {
    name: typeof p.name === 'string' ? cleanText(p.name, MAX_NAME) : '',
    civ: typeof p.civ === 'string' && Object.hasOwn(CIVS, p.civ) ? p.civ : undefined,
    color: typeof p.color === 'number' && p.color in PLAYER_COLORS ? p.color : undefined,
  }
}

export const saveProfile = (p: Newcomer): void => write(() => localStorage, PROFILE, p)

/** Porazil už hráč někdy počítač? Podle toho menu nabízí první zápas. */
export const hasWon = (): boolean => read(() => localStorage, VETERAN).won === true
export const rememberWin = (): void => write(() => localStorage, VETERAN, { won: true })

export function loadTicket(): Ticket | null {
  const { token, code } = read(() => sessionStorage, TICKET)
  return typeof token === 'string' && typeof code === 'string' ? { token, code } : null
}

export const saveTicket = (t: Ticket | null): void => write(() => sessionStorage, TICKET, t)
