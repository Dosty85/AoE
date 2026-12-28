import { Cost, TRAINS } from '@shared/constants'
import { Block, buildBlock, trainBlock } from '@shared/sim/availability'
import { BuildingKind, Entity, GameState, UnitKind, isUnit } from '@shared/sim/state'
import { buildingDef, unitDef } from '@shared/sim/stats'
import { describeBlock } from '../ui/blockText'
import { KIND_TEXT } from '../ui/names'
import { isMilitary } from './selection'

// Panel příkazů je mřížka 3 × 5. Horní dvě řady patří nabídce (stavby, výcvik), spodní rozkazům.
export const CARD_SIZE = 15
const OFFER = 10

// jen to, co už má grafiku
const BUILDABLE: readonly BuildingKind[] = ['house', 'barracks', 'dock']
const TRAINABLE: readonly UnitKind[] = ['villager', 'soldier', 'fishingShip', 'transportShip', 'galley', 'fireGalley', 'demolitionRaft', 'cannonGalleon']

export type CardAction =
  | { type: 'train'; unit: UnitKind }
  | { type: 'build'; kind: BuildingKind }
  | { type: 'page'; page: number }
  | { type: 'attackMove' | 'stop' | 'demolish' }

export interface CardItem {
  id: string
  icon: string
  label: string
  hint: string
  cost: Cost | null
  blocked: string | null // proč to teď nejde
  action: CardAction
}

const order = (type: 'attackMove' | 'stop' | 'demolish', label: string, hint: string): CardItem => ({
  id: type,
  icon: type,
  label,
  hint,
  cost: null,
  blocked: null,
  action: { type },
})

const ATTACK_MOVE = order('attackMove', 'Útok za pochodu', 'Pak klikni na cíl. Cestou napadnou každého nepřítele.')
const STOP = order('stop', 'Stop', 'Přestanou s tím, co dělají.')
const DISBAND = order('demolish', 'Rozpustit', 'Vybrané jednotky zmizí. Cena se nevrací.')
const DEMOLISH = order('demolish', 'Zbořit', 'Budova zmizí. Cena se nevrací.')

const why = (b: Block | null): string | null => b && describeBlock(b)

const buildItem = (state: GameState, me: number, kind: BuildingKind): CardItem => ({
  id: `build:${kind}`,
  icon: kind,
  label: KIND_TEXT[kind].name,
  hint: KIND_TEXT[kind].hint,
  cost: buildingDef(state.players[me], kind).cost,
  blocked: why(buildBlock(state, me, kind)),
  action: { type: 'build', kind },
})

const trainItem = (state: GameState, trainer: Entity, unit: UnitKind): CardItem => ({
  id: `train:${unit}`,
  icon: unit,
  label: KIND_TEXT[unit].name,
  hint: KIND_TEXT[unit].hint,
  cost: unitDef(state.players[trainer.owner], unit).cost,
  blocked: why(trainBlock(state, trainer, unit)),
  action: { type: 'train', unit },
})

/** Která z vybraných budov výcvik převezme: hotová s nejkratší frontou, jinak aspoň rozestavěná. */
export function pickTrainer(selection: Entity[], unit: UnitKind): Entity | null {
  const can = selection.filter((e) => !isUnit(e.kind) && TRAINS[e.kind].includes(unit))
  const done = can.filter((e) => e.buildLeft <= 0).sort((a, b) => a.queue.length - b.queue.length)
  return done[0] ?? can[0] ?? null
}

/** Rozdělí `n` kusů mezi vybrané budovy tak, aby fronty byly vyrovnané. Vrací id budovy pro každý kus. */
export function trainPlan(selection: Entity[], unit: UnitKind, n: number): number[] {
  const first = pickTrainer(selection, unit)
  if (!first) return []
  const load = selection
    .filter((e) => !isUnit(e.kind) && TRAINS[e.kind].includes(unit) && e.buildLeft <= 0)
    .map((e) => ({ id: e.id, n: e.queue.length }))
  if (!load.length) load.push({ id: first.id, n: 0 })
  return Array.from({ length: n }, () => {
    const free = load.reduce((a, b) => (b.n < a.n ? b : a))
    free.n++
    return free.id
  })
}

/** Rozloží nabídku a rozkazy do mřížky. Rozkaz říká, na které pole spodní řady patří. */
export function layoutCard(offer: CardItem[], orders: { at: number; item: CardItem }[], page: number): (CardItem | null)[] {
  const card: (CardItem | null)[] = Array(CARD_SIZE).fill(null)
  const pages = Math.max(1, Math.ceil(offer.length / OFFER))
  const now = page % pages
  offer.slice(now * OFFER, (now + 1) * OFFER).forEach((item, i) => (card[i] = item))
  for (const { at, item } of orders) card[OFFER + at] = item
  if (pages > 1) {
    const action: CardAction = { type: 'page', page: (now + 1) % pages }
    card[OFFER + 3] = { id: 'page', icon: 'page', label: 'Další nabídka', hint: '', cost: null, blocked: null, action }
  }
  return card
}

/** Co jde s výběrem dělat. */
export function commandCard(state: GameState, me: number, selection: Entity[], page: number): (CardItem | null)[] {
  if (!selection.length) return layoutCard([], [], 0)

  if (isUnit(selection[0].kind)) {
    const offer = selection.some((e) => e.kind === 'villager') ? BUILDABLE.map((k) => buildItem(state, me, k)) : []
    const orders = [
      { at: 1, item: STOP },
      { at: 4, item: DISBAND },
    ]
    if (selection.some((e) => isMilitary(e.kind))) orders.push({ at: 0, item: ATTACK_MOVE })
    return layoutCard(offer, orders, page)
  }

  const units = [...new Set(selection.flatMap((e) => (isUnit(e.kind) ? [] : TRAINS[e.kind])))].filter((u) => TRAINABLE.includes(u))
  const offer = units.map((u) => trainItem(state, pickTrainer(selection, u)!, u))
  return layoutCard(offer, [{ at: 4, item: DEMOLISH }], page)
}
