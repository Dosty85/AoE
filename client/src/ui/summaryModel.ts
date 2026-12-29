import { AGES, AGE_NAME } from '@shared/data/ages'
import { SIM_HZ } from '@shared/constants'
import { MatchSettings } from '@shared/match'
import { Mark, Summary } from '@shared/sim/score'
import { GameState } from '@shared/sim/state'
import { playerName } from './players'

export interface Tab {
  name: string
  columns: [label: string, value: (p: Summary['players'][number], id: number) => string][]
}

const num = (n: number): string => Math.round(n).toLocaleString('cs')
const minutes = (seconds: number): string => num(seconds / 60)

export function clock(seconds: number): string {
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function ratio(won: number, lost: number): string {
  if (!lost) return won ? 'bez ztrát' : '–'
  return (won / lost).toLocaleString('cs', { maximumFractionDigits: 1 })
}

export const summaryTabs = (state: GameState): Tab[] => [
  {
    name: 'Přehled',
    columns: [
      ['Výsledek', (_, id) => (state.truce && !state.players[id].out ? 'smír' : state.winners.includes(id) ? 'výhra' : state.winners.length ? 'prohra' : 'remíza')],
      ['Boj', (p) => num(p.score.combat)],
      ['Ekonomika', (p) => num(p.score.economy)],
      ['Aktivita', (p) => num(p.score.activity)],
      ['Skóre', (p) => num(p.score.total)],
    ],
  },
  {
    name: 'Boj',
    columns: [
      ['Zabito', (p) => num(p.kills)],
      ['Ztraceno', (p) => num(p.losses)],
      ['Zabití vesničané', (p) => num(p.villagersKilled)],
      ['Zbořeno', (p) => num(p.razed)],
      ['Ztracené budovy', (p) => num(p.buildingsLost)],
      ['Zničeno za ztracené', (p) => ratio(p.killValue, p.lostValue)],
      ['Největší armáda', (p) => num(p.army)],
    ],
  },
  {
    name: 'Ekonomika',
    columns: [
      ['Jídlo', (p) => num(p.gathered.food)],
      ['Dřevo', (p) => num(p.gathered.wood)],
      ['Zlato', (p) => num(p.gathered.gold)],
      ['Kámen', (p) => num(p.gathered.stone)],
      ['Nejvíc vesničanů', (p) => num(p.villagers)],
      ['Lidé stáli (min)', (p) => minutes(p.idle)],
      ['Centrum stálo (min)', (p) => minutes(p.hallIdle)],
      ['Posláno / přijato', (p) => `${num(p.sent)} / ${num(p.received)}`],
    ],
  },
  {
    name: 'Rozvoj',
    columns: [
      ...AGES.slice(1).map((age): Tab['columns'][number] => [AGE_NAME[age], (p) => (p.ages[age] === undefined ? '–' : clock(p.ages[age] / SIM_HZ))]),
      ['Technologie', (p) => num(p.techs)],
      ['Postavené budovy', (p) => num(p.built)],
      ['Relikvie', (p) => num(p.relics)],
      ['Zlato z relikvií', (p) => num(p.relicGold)],
    ],
  },
]

/** Průměr skóre týmů, prázdné bez týmů. */
export function teamLine({ teams, summary }: GameState): string {
  const ids = [...new Set(teams.filter((t): t is number => t !== null))].sort()
  if (!ids.length || !summary) return ''
  const average = (team: number): string => {
    const all = summary.players.filter((_, i) => teams[i] === team).map((p) => p.score.total)
    return `tým ${team}: ${num(all.reduce((a, b) => a + b, 0) / all.length)}`
  }
  return `Průměrné skóre, ${ids.map(average).join(', ')}.`
}

/** Nadpis a věta, jak to dopadlo pro mě. */
export function verdict(state: GameState, settings: MatchSettings, me: number): { cls: string; title: string; text: string } {
  const names = (ids: number[]): string => ids.map((id) => playerName(settings, id)).join(', ')
  if (state.truce) return { cls: '', title: 'Smír', text: 'Nezbyl nikdo, s kým by šlo bojovat.' }
  if (!state.winners.length) return { cls: '', title: 'Remíza', text: 'Poslední města padla ve stejnou chvíli.' }
  const friends = state.winners.filter((id) => id !== me)
  if (state.winners.includes(me)) {
    return { cls: 'win', title: 'Vítězství', text: friends.length ? `Spolu s tebou vyhrává: ${names(friends)}.` : 'Soupeři nemají jak pokračovat.' }
  }
  return { cls: 'loss', title: 'Porážka', text: `Vyhrává: ${names(state.winners)}.` }
}

export const MARKS: Record<Mark['kind'], { sign: string; text: string }> = {
  age: { sign: '▲', text: 'nový věk' },
  fight: { sign: '◆', text: 'první boj' },
  war: { sign: '!', text: 'vyhlášená válka' },
  out: { sign: '✕', text: 'konec hráče' },
}

export const METRICS = ['Vojáci', 'Vesničané', 'Suroviny', 'Skóre'] as const

/** Horní konec osy: nejbližší hezké číslo nad maximem. */
export function niceMax(max: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(max, 4)))
  return [1, 2, 4, 6, 8, 10].map((k) => k * step).find((v) => v >= max && v >= 4)!
}
