import { AGE_NAME } from '@shared/data/ages'
import { SIM_HZ } from '@shared/constants'
import { CIVS } from '@shared/civs'
import { MatchSettings } from '@shared/match'
import { offerBlock, offerFrom, pactOf, wouldEnd } from '@shared/sim/diplomacy'
import { GameState, Offer } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import { playerName } from './players'

type Act = Extract<Command, { type: 'diplomacy' }>['act']

export type Relation = 'me' | 'out' | 'ally' | 'ending' | 'war'

export interface Deal {
  act: Act
  label: string
  why: string // proč to teď nejde, prázdné = jde
}

export interface PlayerRow {
  id: number
  relation: Relation
  status: string
  about: string // národ a věk
  score: number
  deals: Deal[]
  ends: boolean // přijetím nabídky by zápas skončil smírem
}

const left = (state: GameState, until: number): number => Math.max(0, Math.ceil((until - state.tick) / SIM_HZ))

export function relationOf(state: GameState, a: number, b: number): Relation {
  if (a === b) return 'me'
  if (state.players[a].out || state.players[b].out) return 'out'
  return pactOf(state, a, b)?.state ?? 'war'
}

export const RELATION_TEXT: Record<Relation, string> = { me: '', out: 'konec', ally: 'spojenci', ending: 'výpověď', war: 'válka' }

const openOffer = (state: GameState, from: number, to: number): Offer | null => {
  const o = offerFrom(state, from, to)
  return o && !o.refused ? o : null
}

function dealsWith(state: GameState, me: number, id: number): Deal[] {
  const relation = relationOf(state, me, id)
  if (state.diplomacy !== 'free' || relation === 'me' || relation === 'out') return []
  if (relation === 'ally') return [{ act: 'cancel', label: 'Zrušit spojenectví', why: '' }]
  if (openOffer(state, id, me)) {
    return [
      { act: 'accept', label: 'Přijmout', why: '' },
      { act: 'decline', label: 'Odmítnout', why: '' },
    ]
  }
  const mine = offerFrom(state, me, id)
  const pact = pactOf(state, me, id)!
  switch (offerBlock(state, me, id)) {
    case 'waiting':
      return [{ act: 'cancel', label: `Stáhnout nabídku (${left(state, mine!.until)} s)`, why: '' }]
    case 'refused':
      return [{ act: 'offer', label: 'Nabídnout spojenectví', why: `Odmítnuto, znovu za ${left(state, mine!.until)} s` }]
    case 'war':
      return [{ act: 'offer', label: 'Nabídnout spojenectví', why: `Válka právě začala, jednat jde za ${left(state, pact.until)} s` }]
    case 'last':
      return [{ act: 'offer', label: 'Nabídnout spojenectví', why: 'Vyhrát může jen jeden' }]
    default:
      return [{ act: 'offer', label: 'Nabídnout spojenectví', why: '' }]
  }
}

function statusOf(state: GameState, me: number, id: number): string {
  const relation = relationOf(state, me, id)
  if (relation === 'me') return state.players[me].out ? 'Tvoje město padlo' : 'Ty'
  if (relation === 'out') return state.players[id].out ? 'Mimo hru' : ''
  if (relation === 'ally') return 'Spojenec'
  return relation === 'ending' ? `Válka za ${left(state, pactOf(state, me, id)!.until)} s` : 'Válka'
}

export const playerRows = (state: GameState, settings: MatchSettings, me: number): PlayerRow[] =>
  state.players.map((p) => ({
    id: p.id,
    relation: relationOf(state, me, p.id),
    status: statusOf(state, me, p.id),
    about: `${CIVS[settings.players[p.id].civ].name}, ${AGE_NAME[p.age].toLowerCase()}`,
    score: state.scores[p.id].total,
    deals: dealsWith(state, me, p.id),
    ends: openOffer(state, p.id, me) !== null && wouldEnd(state, me, p.id),
  }))

export interface ScoreLine {
  id: number
  name: string
  team: string // prázdné = sám za sebe
  total: number
  out: boolean
}

/** Pořadí všech hráčů podle skóre, od nejlepšího. */
export const scoreLines = (state: GameState, settings: MatchSettings): ScoreLine[] =>
  state.players
    .map((p) => {
      // kde se spojenci mění za hry, by číslo týmu z místnosti klamalo
      const team = state.diplomacy === 'locked' ? (settings.teams?.[p.id] ?? null) : null
      return { id: p.id, name: playerName(settings, p.id), team: team === null ? '' : `tým ${team}`, total: state.scores[p.id].total, out: p.out }
    })
    .sort((a, b) => b.total - a.total || a.id - b.id)

export interface Notice {
  from: number
  offer: boolean // nabídka k vyřízení, jinak odpočet do války
  text: string
  urgent: boolean
}

/** Co na mě čeká, i když je panel zavřený: nabídky a běžící výpovědi. */
export function notices(state: GameState, settings: MatchSettings, me: number): Notice[] {
  if (state.players[me]?.out) return []
  const name = (id: number): string => playerName(settings, id)
  const offers = state.offers
    .filter((o) => o.to === me && !o.refused)
    .map((o): Notice => {
      const truce = wouldEnd(state, me, o.from) ? ' Přijetím zápas skončí smírem.' : ''
      return { from: o.from, offer: true, text: `${name(o.from)} ti nabízí spojenectví (${left(state, o.until)} s).${truce}`, urgent: false }
    })
  const endings = state.pacts
    .filter((p) => p.state === 'ending' && (p.a === me || p.b === me))
    .map((p): Notice => {
      const foe = p.a === me ? p.b : p.a
      const s = left(state, p.until)
      return { from: foe, offer: false, text: `${name(foe)}: válka za ${s} s`, urgent: s <= 10 }
    })
  return [...offers, ...endings]
}
