import { AGES, Age } from '@shared/data/ages'
import { TECHS, TechId } from '@shared/data/techs'
import { SIM_HZ } from '@shared/constants'
import { MatchSettings } from '@shared/match'
import { Entity, GameState, News } from '@shared/sim/state'
import type { CardItem } from '../input/commandCard'
import { AGE_TEXT, TECH_TEXT } from './names'
import { playerName } from './players'

export interface Told {
  title: string
  text: string
  big: boolean // přes půl obrazovky, jinak jen řádek nahoře
  bad: boolean
}

const line = (title: string, text = '', bad = false): Told => ({ title, text, big: false, bad })

/** Který výzkum vede do věku. */
const ageTech = (age: Age): TechId | undefined => (Object.keys(TECHS) as TechId[]).find((t) => TECHS[t].advances === age)

/** Co hráči říct ke zprávě ze simulace. */
export function newsText({ kind, player }: News, state: GameState, me: number, settings: MatchSettings | null): Told {
  const mine = player === me
  const who = playerName(settings, player)
  switch (kind) {
    case 'bells':
      return line('Poledne! Je jedenáct.', mine ? 'Vesničané teď půl minuty pracují rychleji.' : `${who}: vesničané teď půl minuty pracují rychleji.`)
    case 'apostles':
      return line('Apoštolové! Nikdo se nehýbe.', mine ? 'Nepřátelé kolem orloje koukají a sotva jdou.' : 'Kdo nebojuje, u cizího orloje se zakouká.', !mine)
    case 'marble':
      return line('Kulička! Kdo dřív přijde.', mine ? 'Leží u tvého orloje, pošli pro ni vesničana.' : `Leží u orloje, který patří: ${who}.`)
    case 'marbleTaken':
      return line(mine ? 'Kulička je tvoje: 111 zlata.' : `Kuličku sebral ${who}.`)
    case 'bounty':
      return line('Orloj soupeře je na kusy.', mine ? 'Bereš za něj 111 zlata.' : `111 zlata bere ${who}.`)
    case 'migrants':
      return mine ? line('Dva noví. Zase z Moravy.', 'Vesničané zdarma čekají u Town Center.') : line(`${who}: přistěhovali se dva noví.`)
    case 'derby':
      return line('Derby.', 'Hosté ať parkují na okraji.')
    case 'age': {
      const { age } = state.players[player]
      if (!mine) return line(`${who}: ${AGE_TEXT[age].toLowerCase()}`)
      const tech = ageTech(age)
      return { title: AGE_TEXT[age], text: tech ? TECH_TEXT[tech].hint : '', big: true, bad: false }
    }
    case 'wonder':
      return mine
        ? { title: 'Div stojí', text: 'Ubraň ho pět minut a vyhrál jsi.', big: true, bad: false }
        : { title: `${who} má div`, text: 'Zboř ho do pěti minut, jinak je konec.', big: true, bad: true }
    case 'wonderLost':
      return mine ? line('Tvůj div padl.', 'Odpočet se ruší.', true) : line(`${who}: div padl, hraje se dál.`)
  }
}

export interface AgeState {
  name: string
  next: { name: string; part: number; left: number; at: number } | null // kam se jde, část 0–1, sekund do konce, budova
}

/** Věk hráče a jak daleko je postup do dalšího. */
export function ageState(state: GameState, me: number): AgeState {
  const { age } = state.players[me]
  for (const b of state.entities) {
    if (b.owner !== me) continue
    const item = b.queue.find((q) => q.kind in TECHS && TECHS[q.kind as TechId].advances)
    if (!item) continue
    const before = b.queue.slice(0, b.queue.indexOf(item)).reduce((sum, q) => sum + q.left, 0)
    const to = TECHS[item.kind as TechId].advances!
    return { name: AGE_TEXT[age], next: { name: AGE_TEXT[to], part: 1 - item.left / item.total, left: Math.ceil(before + item.left), at: b.id } }
  }
  return { name: AGE_TEXT[age], next: null }
}

export const AGE_NUMBER: Record<Age, string> = Object.fromEntries(AGES.map((a, i) => [a, ['I', 'II', 'III', 'IV'][i]])) as Record<Age, string>

/** 95 → „1:35“ */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Odpočet do výhry divem, null když žádný nestojí. */
export function wonderText({ wonder, tick }: GameState, me: number, settings: MatchSettings | null): string | null {
  if (!wonder) return null
  const left = clock(Math.max(0, Math.ceil((wonder.until - tick) / SIM_HZ)))
  return wonder.player === me ? `Tvůj div vyhraje za ${left}` : `Div, který má ${playerName(settings, wonder.player)}, vyhraje za ${left}`
}

/** Odmítnutí po brněnsku a po pražsku. */
export function refusal(civ: string, item: CardItem): string {
  const why = item.blocked ?? ''
  if (civ === 'brnane' && item.lack.includes('gold')) return `Nejsou love. ${why}`
  if (civ === 'prazaci' && item.id === 'build:house' && item.lack.includes('wood')) return `Na byt nemáte. ${why}`
  return why
}

const SAYS: Partial<Record<Entity['kind'], string>> = {
  salina: 'Šalina jede.',
  eliteSalina: 'Šalina jede.',
  defenestrator: 'Kde máte okna?',
}

/** Hláška vybrané jednotky, většina mlčí. */
export const says = (kind: Entity['kind']): string | null => SAYS[kind] ?? null
