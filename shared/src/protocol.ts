import { Entity, GameState } from './sim/state'
import { CivId, MapSize, MapType, MatchSettings } from './match'
import { LobbyAction, LobbyState } from './lobby'
import { Command } from './sim/step'

declare const __PROTOCOL__: string | undefined
/** Otisk složky shared při buildu. Klient a server s různým otiskem by hráli každý jinou hru. */
export const PROTOCOL = typeof __PROTOCOL__ === 'undefined' ? 'dev' : __PROTOCOL__

/** Kompaktní stav entity posílaný klientům (jen co je potřeba pro render). */
export interface EntitySnap {
  id: number
  owner: number
  kind: Entity['kind']
  x: number
  y: number
  hp: number
  maxHp: number
  buildLeft: number
  radius: number
  act: Entity['act']
  face: number
}

export interface PlayerSnap {
  wood: number
  food: number
  gold: number
  stone: number
}

export interface ChatLine {
  from: { name: string; color: number } | null // null = zpráva hry
  text: string
}

/** Řádek v seznamu veřejných místností. */
export interface RoomInfo {
  code: string
  host: string
  mapType: MapType
  size: MapSize
  players: number
  max: number
}

export type ServerMsg =
  | { t: 'hello' } // verze sedí, server čeká na příkazy
  | { t: 'version' } // jiná verze, klient musí obnovit stránku
  | { t: 'rooms'; rooms: RoomInfo[] }
  | { t: 'joined'; token: string; chat: ChatLine[] } // token = tajný klíč k návratu na stejné místo
  | { t: 'room'; room: LobbyState; you: number }
  | { t: 'chat'; line: ChatLine }
  | { t: 'gone' } // místnost z tokenu už není
  | { t: 'replaced' } // stejný hráč se připojil z jiné záložky
  | { t: 'error'; text: string }
  | { t: 'init'; settings: MatchSettings; you: number; depleted: number[] }
  | { t: 'snap'; tick: number; players: PlayerSnap[]; ents: EntitySnap[]; depleted: number[]; over: boolean; winner: number | null }

export type ClientMsg =
  | { t: 'hello'; v: string; token?: string }
  | { t: 'rooms' }
  | { t: 'create'; name: string; civ?: CivId; color?: number }
  | { t: 'join'; code: string; name: string; civ?: CivId; color?: number }
  | { t: 'leave' }
  | { t: 'start' }
  | { t: 'chat'; text: string }
  | LobbyAction
  | { t: 'cmd'; cmd: Command }

export function snapEntity(e: Entity): EntitySnap {
  return {
    id: e.id,
    owner: e.owner,
    kind: e.kind,
    x: Math.round(e.x * 100) / 100,
    y: Math.round(e.y * 100) / 100,
    hp: Math.round(e.hp),
    maxHp: e.maxHp,
    buildLeft: e.buildLeft > 0 ? 1 : 0,
    radius: e.radius,
    act: e.act,
    face: e.face,
  }
}

export function makeSnapshot(state: GameState, depleted: number[]): ServerMsg {
  return {
    t: 'snap',
    tick: state.tick,
    players: state.players.map((p) => ({ wood: Math.floor(p.wood), food: Math.floor(p.food), gold: Math.floor(p.gold), stone: Math.floor(p.stone) })),
    ents: state.entities.map(snapEntity),
    depleted,
    over: state.over,
    winner: state.winner,
  }
}
