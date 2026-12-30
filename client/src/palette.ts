import type { SiteKind } from '@shared/data/nature'
import { PLAYER_COLORS } from '@shared/match'
import { Palette, settings } from './settings'

// Barvy hráčů na obrazovce. Do místnosti a zápasu se posílá jen pořadí barvy, takže každý může vidět jiné odstíny.

/** Náhradní odstíny (vychází z Okabeho a Ita): liší se i jasem, takže je rozezná i barvoslepý hráč. */
const SAFE = [0x0050b0, 0xb84000, 0x1fa87c, 0xf0e442, 0x5cc0f5, 0xc060c0, 0xffffff, 0x202020] as const

const NAMES: Record<Palette, readonly string[]> = {
  normal: ['Modrá', 'Červená', 'Zelená', 'Žlutá', 'Tyrkysová', 'Fialová', 'Šedá', 'Oranžová'],
  safe: ['Modrá', 'Cihlová', 'Zelená', 'Žlutá', 'Světle modrá', 'Fialová', 'Bílá', 'Černá'],
}

export const paletteOf = (p: Palette): readonly number[] => (p === 'safe' ? SAFE : PLAYER_COLORS)

export const teamColor = (index: number): number => paletteOf(settings.get().palette)[index]
export const teamColorName = (index: number): string => NAMES[settings.get().palette][index]

/** Kdo nikomu nepatří, hlavně nájezdníci: tmavě hnědá, dost daleko od všech hráčů v obou paletách. */
export const WILD_COLOR = 0x5a3510

const HEALTH = {
  normal: { mine: 0x46d65a, ally: 0x6db8ff, foe: 0xe24a3a },
  safe: { mine: 0x56b4e9, ally: 0xf5f5f5, foe: 0xe69f00 }, // zelená s červenou se barvoslepým plete
}

/** Pruh zdraví podle toho, čí to je. */
export const healthColor = (whose: 'mine' | 'ally' | 'foe'): number => HEALTH[settings.get().palette][whose]

/** Legendární místa na mapě i na minimapě. */
export const SITE_COLOR: Record<SiteKind, number> = { altar: 0xf2dfa0, horse: 0xc98a4a, sword: 0x9fe0f5, henge: 0xb9cfa8, lair: 0xe0643c }
