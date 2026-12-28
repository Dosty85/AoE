import { MatchSettings, PLAYER_COLORS } from '@shared/match'

/** Barva hráče na minimapě a v panelech. */
export function playerColor(settings: MatchSettings | null, owner: number): string {
  const c = PLAYER_COLORS[settings?.players[owner]?.color ?? owner] ?? 0xaaaaaa
  return `#${c.toString(16).padStart(6, '0')}`
}

/** Číslo barevné sady spritů. Dokud pro barvu hráče není grafika, zastoupí ji jedna ze dvou základních. */
export function playerSkin(settings: MatchSettings | null, owner: number, drawn: (color: number) => boolean): number {
  const color = settings?.players[owner]?.color ?? owner
  return drawn(color) ? color : Math.max(0, owner) % 2
}

export const playerName = (settings: MatchSettings | null, owner: number): string =>
  settings?.players[owner]?.name ?? `Hráč ${owner + 1}`
