import { MatchSettings } from '@shared/match'
import { Entity, isAnimal } from '@shared/sim/state'
import { teamColor, WILD_COLOR } from '../palette'

/** Barva hráče na minimapě a v panelech. */
export const playerColor = (settings: MatchSettings | null, owner: number): string => css(teamColor(settings?.players[owner]?.color ?? owner) ?? 0xaaaaaa)

/** Barva jednotky nebo budovy: nájezdníci a pocestní mají svoji, zvířata jsou šedá. */
export const entityColor = (settings: MatchSettings | null, { owner, kind }: Pick<Entity, 'owner' | 'kind'>): string =>
  owner < 0 && !isAnimal(kind) ? css(WILD_COLOR) : playerColor(settings, owner)

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`

export const playerName = (settings: MatchSettings | null, owner: number): string =>
  owner < 0 ? 'Příroda' : settings?.players[owner]?.name ?? `Hráč ${owner + 1}`
