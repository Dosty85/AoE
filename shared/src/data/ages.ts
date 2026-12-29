import type { BuildingKind } from './buildings'

export const AGES = ['dark', 'feudal', 'castle', 'imperial'] as const
export type Age = (typeof AGES)[number]

export const AGE_NAME: Record<Age, string> = {
  dark: 'Temný věk',
  feudal: 'Feudální věk',
  castle: 'Hradní věk',
  imperial: 'Imperiální věk',
}

export const reached = (now: Age, wanted: Age): boolean => AGES.indexOf(now) >= AGES.indexOf(wanted)

/** Do dalšího věku jsou potřeba dvě různé z těchto budov, nebo jediná z `instead`. */
export const AGE_NEEDS: Record<Exclude<Age, 'dark'>, { count: number; of: readonly BuildingKind[]; instead?: BuildingKind }> = {
  feudal: { count: 2, of: ['barracks', 'mill', 'lumberCamp', 'miningCamp'] },
  castle: { count: 2, of: ['archeryRange', 'stable', 'blacksmith', 'market'] },
  imperial: { count: 2, of: ['siegeWorkshop', 'monastery', 'university'], instead: 'castle' },
}
