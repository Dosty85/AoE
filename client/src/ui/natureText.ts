import { PACE, SiteKind, TAMED } from '@shared/data/nature'
import { MapType, Mood, NatureLevel, MapSize } from '@shared/match'
import { allowed } from '@shared/sim/legends/sites'
import { candidates } from '@shared/sim/nature'
import { densFor } from '@shared/sim/nature/kraken'
import { eventName } from './newsText'

/** Co z místnosti rozhoduje o přírodě a legendách. */
export interface NatureChoice {
  nature: NatureLevel
  mood: Mood
  legends: boolean
  mapType: MapType
  size: MapSize
}

const SITE_WORD: Record<SiteKind, string> = { altar: 'obětiště', horse: 'trojský kůň', sword: 'Excalibur', henge: 'Stonehenge', lair: 'dračí jeskyně' }

const and = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} a ${words.at(-1)}`)
const often = (level: Exclude<NatureLevel, 'off'>): string => `Průměrně jednou za ${(PACE[level] / 60).toLocaleString('cs')} ${PACE[level] % 60 ? 'minuty' : 'minut'}`

/** Jaké události můžou přijít, jednou nebo dvěma větami. */
function describeEvents({ nature, mood, mapType, size }: NatureChoice): string {
  if (nature === 'off') return ''
  const names = (kinds: ReturnType<typeof candidates>): string[] => kinds.map((k) => eventName(k, mapType))
  const all = candidates(nature, mood, mapType)
  if (mood === 'show') return `${often(nature)} se změní počasí: ${and(names(all))}. Je to jen na pohled, nikomu neublíží ani nepomůže.`
  const real = mood === 'good' ? all.filter((k) => !TAMED.includes(k)) : all
  const kraken = densFor({ nature, mood, mapType, size, seed: 0, players: [] }).length ? ' V hlubokém moři číhá chobotnice.' : ''
  const tame = mood === 'good' ? ` Přijde i ${and(names(all.filter((k) => TAMED.includes(k))))}, ale jen na pohled.` : ''
  return `${often(nature)} přijde něco z tohohle: ${and(names(real))}.${tame}${kraken}`
}

function describeLegends({ mood, mapType, legends }: NatureChoice): string {
  if (!legends) return ''
  if (mood === 'show') return 'Z legend zahlédneš jen výjevy v krajině, třeba Ikara. Hru neovlivní.'
  const met = [...allowed(mood, mapType).map((k) => SITE_WORD[k]), ...(mood === 'good' ? [] : ['krysař'])]
  return `Z legend můžeš potkat: ${and(met)}.`
}

/** Co zvolená příroda a legendy udělají se hrou, ať to nikdo nemusí luštit z názvů voleb. */
export const describeNature = (c: NatureChoice): string =>
  [describeEvents(c), describeLegends(c)].filter(Boolean).join(' ') || 'Příroda ani legendy do hry nezasáhnou.'

/** Čeho se druhá volba týká. */
export const moodLabel = ({ nature, legends }: Pick<NatureChoice, 'nature' | 'legends'>): string =>
  !legends ? 'Události budou' : nature === 'off' ? 'Legendy budou' : 'Události a legendy budou'
