import { NATURE, NatureKind, NatureTopic } from '@shared/data/nature'
import type { SoundName } from './bank'

/** Zpráva ze `state.news`. Druhy jsou text, aby nová zpráva nevyžadovala zásah sem. */
export interface Told {
  id: number
  kind: string
  player: number // koho se týká
  other?: number // druhý z dvojice
  to?: readonly number[] // kdo ji smí vidět, chybí = všichni
  nature?: NatureTopic // která událost přírody, nebo chobotnice
}

/** Všichni slyší všechno, `mine` jen ten, komu patří, `other` jen druhý z dvojice. */
type Who = 'all' | 'mine' | 'other'

const NEWS: Record<string, { name: SoundName; who: Who }> = {
  relic: { name: 'relic_placed', who: 'all' },
  relicLost: { name: 'marble', who: 'all' },
  alarm: { name: 'town_bell', who: 'mine' }, // zvon v Town Center
  calm: { name: 'town_bell_clear', who: 'mine' },
  bells: { name: 'bells_brno', who: 'all' },
  apostles: { name: 'orloj', who: 'all' },
  marble: { name: 'marble', who: 'all' },
  marbleTaken: { name: 'marble_taken', who: 'mine' },
  bounty: { name: 'bounty', who: 'mine' },
  migrants: { name: 'migrants', who: 'mine' },
  derby: { name: 'derby', who: 'all' },
  wonder: { name: 'wonder', who: 'all' },
  wonderLost: { name: 'wonder_lost', who: 'all' },
  // diplomacie: `player` nabízí, odmítá nebo vypovídá, `other` je protějšek
  offer: { name: 'ally_offer', who: 'other' },
  declined: { name: 'ally_declined', who: 'other' },
  expired: { name: 'ally_declined', who: 'all' },
  ally: { name: 'ally', who: 'all' },
  ending: { name: 'ally_ending', who: 'all' },
  dissolved: { name: 'ally_ending', who: 'all' },
  war: { name: 'war', who: 'all' },
  out: { name: 'player_out', who: 'all' },
  resigned: { name: 'player_out', who: 'all' },
  gift: { name: 'coins', who: 'other' },
  // příroda: kdo co dostane, rozhoduje `to`
  omen: { name: 'omen', who: 'all' },
  harmless: { name: 'marble', who: 'all' },
  prize: { name: 'bounty', who: 'mine' },
  lost: { name: 'wonder_lost', who: 'mine' },
  knock: { name: 'knock', who: 'all' }, // ťukání z trojského koně
}

/** Škodlivé události, které se ohlásí vlastním hlasem. */
const OMENS: Partial<Record<NatureKind, SoundName>> = { pack: 'howl', raid: 'war', piper: 'pipe' }

/** Čím se zpráva ozve hráči `me`, null = nijak. Nový věk se pozná ze stavu hráčů, ne odsud. */
export function newsSound(n: Told, me: number): SoundName | null {
  const rule = NEWS[n.kind]
  if (!rule || (n.to && !n.to.includes(me))) return null
  const hears = { all: true, mine: n.player === me, other: n.other === me }
  if (!hears[rule.who]) return null
  if (n.kind !== 'omen' || !n.nature || n.nature === 'kraken') return rule.name
  // před dobrou událostí se netroubí
  return NATURE[n.nature].harm ? (OMENS[n.nature] ?? rule.name) : 'marble'
}
