import { MatchSettings } from '@shared/match'
import { teamColor } from '../palette'

/** Barva hráče na minimapě a v panelech. */
export function playerColor(settings: MatchSettings | null, owner: number): string {
  const c = teamColor(settings?.players[owner]?.color ?? owner) ?? 0xaaaaaa
  return `#${c.toString(16).padStart(6, '0')}`
}

export const playerName = (settings: MatchSettings | null, owner: number): string =>
  owner < 0 ? 'Příroda' : settings?.players[owner]?.name ?? `Hráč ${owner + 1}`
