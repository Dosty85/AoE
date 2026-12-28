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

/** Pruh zdraví: můj a cizí. Zelená s červenou se barvoslepým plete. */
export const healthColor = (mine: boolean): number =>
  settings.get().palette === 'safe' ? (mine ? 0x56b4e9 : 0xe69f00) : mine ? 0x46d65a : 0xe24a3a
