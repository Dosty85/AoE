import { CivId, MapSize, MapType, MatchSettings } from './match'
import { LobbyAction, LobbyState } from './lobby'
import { Command } from './sim/step'
import { SnapMsg } from './snapshot'

declare const __PROTOCOL__: string | undefined
/** Otisk složky shared při buildu. Klient a server s různým otiskem by hráli každý jinou hru. */
export const PROTOCOL = typeof __PROTOCOL__ === 'undefined' ? 'dev' : __PROTOCOL__

/** Komu zpráva jde. Příjemce určuje server podle vztahů ve chvíli, kdy ji dostane. */
export const CHANNELS = ['all', 'allies', 'foes'] as const
export type Channel = (typeof CHANNELS)[number]

export interface ChatLine {
  from: { name: string; color: number } | null // null = zpráva hry
  text: string
  channel?: Exclude<Channel, 'all'> // chybí = všem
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
  | { t: 'paused'; by: string | null } // kdo hru zastavil, null = běží. V pauze chodí pořád, jinak by ticho vypadalo jako výpadek
  | SnapMsg

export type ClientMsg =
  | { t: 'hello'; v: string; token?: string }
  | { t: 'rooms' }
  | { t: 'create'; name: string; civ?: CivId; color?: number }
  | { t: 'join'; code: string; name: string; civ?: CivId; color?: number }
  | { t: 'leave' }
  | { t: 'start' }
  | { t: 'chat'; text: string; channel?: Channel }
  | { t: 'pause'; on: boolean }
  | LobbyAction
  | { t: 'cmd'; cmd: Command }
