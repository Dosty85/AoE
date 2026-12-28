import { SIM_HZ } from '../constants'
import { tell } from './customs'
import { rerouteAround } from './movement'
import { mark } from './score'
import { forgetSurvey } from './spots'
import { GameState, Offer, Pact, isGate } from './state'
import type { Command } from './step'
import { finish } from './victory'

// Vztah je vždy vzájemný a po dvojicích: válka, spojenectví, nebo výpověď spojenectví.

export const NOTICE = 45 // s výpovědi, než začne válka
export const OFFER_LASTS = 30 // s, než nabídka propadne
export const REFUSED_FOR = 60 // s, než jde odmítnutému zkusit znovu
export const WAR_LASTS = 120 // s války bez nového spojenectví, ať nejde přepínáním zastavovat bitvy

/** Dvojice leží v `pacts` v pořadí 01, 02, 12, 03, 13, 23. */
export const pactOf = (state: GameState, a: number, b: number): Pact | undefined =>
  a > b ? pactOf(state, b, a) : a < 0 || a === b ? undefined : state.pacts[(b * (b - 1)) / 2 + a]

/**
 * Smí na sebe bojovat? Jediné místo, kde se to rozhoduje, místo porovnávání majitelů.
 * Příroda (majitel -1) smlouvy nemá, kdo ji má nechat být, vyřadí ji sám.
 */
export function hostile(state: GameState, a: number, b: number): boolean {
  if (a === b) return false
  return a < 0 || b < 0 || (pactOf(state, a, b)?.state ?? 'war') === 'war'
}

/** Já sám nebo spojenec. Ve výpovědi už ne. */
export const allied = (state: GameState, a: number, b: number): boolean => a === b || pactOf(state, a, b)?.state === 'ally'

/** Kdo vidí, co já. Používá to výhled v sight.ts. */
export const sharesSight = allied

const living = (state: GameState): number[] => state.players.filter((p) => !p.out).map((p) => p.id)

/** Jsou všichni živí spojenci? `plus` se počítá, jako by už smlouvu měli. */
export function allFriends(state: GameState, plus?: Pact): boolean {
  const ids = living(state)
  return ids.every((b) => ids.every((a) => a >= b || allied(state, a, b) || pactOf(state, a, b) === plus))
}

/** Kdo projde čí bránou. Ve výpovědi ještě ano, ať se dá odejít. */
export function openGates(state: GameState): void {
  state.map.gatePass = state.players.map((p) => state.players.reduce((mask, o) => (hostile(state, p.id, o.id) ? mask : mask | (1 << o.id)), 0))
  forgetSurvey(state)
}

/** Týmy na začátku zápasu: stejné číslo = spojenci. */
export function joinTeams(state: GameState): void {
  for (const p of state.pacts) {
    const team = state.teams[p.a] ?? null
    if (team !== null && team === state.teams[p.b]) p.state = 'ally'
  }
  openGates(state)
}

// ---- nabídky ----
export type OfferBlock = 'locked' | 'out' | 'ally' | 'waiting' | 'refused' | 'war' | 'last'

export const offerFrom = (state: GameState, from: number, to: number): Offer | undefined =>
  state.offers.find((o) => o.from === from && o.to === to)

const isOpen = (o: Offer | undefined): boolean => !!o && !o.refused

/** Skončil by tímhle spojenectvím zápas smírem? */
export const wouldEnd = (state: GameState, a: number, b: number): boolean => allFriends(state, pactOf(state, a, b))

/** Proč teď nejde nabídnout spojenectví, nebo null. */
export function offerBlock(state: GameState, from: number, to: number): OfferBlock | null {
  const pact = pactOf(state, from, to)
  if (state.diplomacy !== 'free') return 'locked'
  if (from === to || !pact || state.players[from].out || state.players[to].out) return 'out'
  if (pact.state === 'ally') return 'ally'
  if (pact.state === 'war' && pact.until > state.tick) return 'war'
  if (state.victory === 'single' && wouldEnd(state, from, to)) return 'last'
  const old = offerFrom(state, from, to)
  return old ? (old.refused ? 'refused' : 'waiting') : null
}

function sign(state: GameState, pact: Pact): void {
  const { a, b } = pact
  Object.assign(pact, { state: 'ally', until: 0 })
  state.offers = state.offers.filter((o) => !(o.from === a && o.to === b) && !(o.from === b && o.to === a))
  openGates(state)
  tell(state, 'ally', a, undefined, { other: b })
  if (allFriends(state)) finish(state, [], true)
}

/** Vypoví spojenectví. Válka začne až po výpovědi a všichni o tom vědí. */
function giveNotice(state: GameState, pact: Pact, by: number): void {
  Object.assign(pact, { state: 'ending', until: state.tick + NOTICE * SIM_HZ, broke: by })
  tell(state, 'ending', by, undefined, { other: pact.a === by ? pact.b : pact.a })
}

export function negotiate(state: GameState, { player, to, act }: Extract<Command, { type: 'diplomacy' }>): void {
  const pact = pactOf(state, player, to)
  if (state.over || state.diplomacy !== 'free' || !pact || player === to || state.players[player]?.out || state.players[to]?.out) return
  const theirs = offerFrom(state, to, player)
  const mine = offerFrom(state, player, to)
  switch (act) {
    case 'offer':
    case 'accept':
      // kdo nabízí tomu, kdo už nabídl, tím přijímá
      if (isOpen(theirs)) {
        if (pact.state !== 'ally' && !(state.victory === 'single' && wouldEnd(state, player, to))) sign(state, pact)
      } else if (act === 'offer' && !offerBlock(state, player, to)) {
        state.offers.push({ from: player, to, until: state.tick + OFFER_LASTS * SIM_HZ, refused: false })
        // kdo nabídku stahuje a posílá znovu, soupeře zprávami nezahltí
        if (!state.news.some((n) => n.kind === 'offer' && n.player === player && n.other === to)) tell(state, 'offer', player, undefined, { other: to, to: [player, to] })
      }
      break
    case 'decline':
      if (!theirs || theirs.refused) break
      Object.assign(theirs, { refused: true, until: state.tick + REFUSED_FOR * SIM_HZ })
      tell(state, 'declined', player, undefined, { other: to, to: [player, to] })
      break
    case 'cancel':
      if (pact.state === 'ally') giveNotice(state, pact, player)
      else if (isOpen(mine)) state.offers = state.offers.filter((o) => o !== mine)
  }
}

function startWar(state: GameState, pact: Pact): void {
  Object.assign(pact, { state: 'war', until: state.tick + WAR_LASTS * SIM_HZ })
  openGates(state)
  // brány se jim zavřou, i když už jsou na cestě
  rerouteAround(state, state.entities.filter((e) => isGate(e) && (e.owner === pact.a || e.owner === pact.b)))
  // co si nabídli ve výpovědi, neplatí, jinak by šlo válku hned zastavit
  state.offers = state.offers.filter((o) => pactOf(state, o.from, o.to) !== pact)
  const [first, second] = pact.broke === pact.b ? [pact.b, pact.a] : [pact.a, pact.b]
  tell(state, 'war', first, undefined, { other: second })
  mark(state, 'war', first)
}

/** Propadlé nabídky a konce výpovědí. */
export function diplomacySystem(state: GameState): void {
  const gone = (id: number): boolean => state.players[id].out
  if (state.offers.length) {
    state.offers = state.offers.filter((o) => {
      if (gone(o.from) || gone(o.to)) return false
      if (o.until > state.tick) return true
      if (!o.refused) tell(state, 'expired', o.to, undefined, { other: o.from, to: [o.from] })
      return false
    })
  }
  for (const p of state.pacts) {
    if (p.state !== 'ending') continue
    if (gone(p.a) || gone(p.b)) Object.assign(p, { state: 'war', until: 0 })
    else if (p.until <= state.tick) startWar(state, p)
  }
}

