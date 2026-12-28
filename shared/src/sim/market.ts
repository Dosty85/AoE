import { Block, costBlock } from './availability'
import { Goods, GameState } from './state'

// Směna po stovkách za zlato. Ceny jsou společné všem hráčům: nákup je zvedá, prodej snižuje.
export const LOT = 100
const FEE = 0.3
const STEP = 3
const LOWEST = 20
const HIGHEST = 999

/** Kolik zlata stojí nákup stovky, nebo kolik za ni prodej vynese. */
export const quote = (state: GameState, goods: Goods, buy: boolean): number =>
  Math.floor(state.prices[goods] * (buy ? 1 + FEE : 1 - FEE))

export function tradeBlock(state: GameState, player: number, goods: Goods, buy: boolean): Block | null {
  if (!state.entities.some((e) => e.owner === player && e.kind === 'market' && e.buildLeft <= 0)) return { why: 'noMarket' }
  return costBlock(state.players[player], buy ? { gold: quote(state, goods, true) } : { [goods]: LOT })
}

export function trade(state: GameState, player: number, goods: Goods, buy: boolean): void {
  if (!state.players[player] || tradeBlock(state, player, goods, buy)) return
  const p = state.players[player]
  const gold = quote(state, goods, buy)
  p.gold += buy ? -gold : gold
  p[goods] += buy ? LOT : -LOT
  state.prices[goods] = Math.max(LOWEST, Math.min(HIGHEST, state.prices[goods] + (buy ? STEP : -STEP)))
}
