import type { Cost } from '../data/defs'
import type { ResourceKind } from '../types'
import { Block, costBlock } from './availability'
import { tell } from './customs'
import { allied } from './diplomacy'
import { settle } from './purse'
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

const hasMarket = (state: GameState, player: number): boolean =>
  state.entities.some((e) => e.owner === player && e.kind === 'market' && e.buildLeft <= 0)

export function tradeBlock(state: GameState, player: number, goods: Goods, buy: boolean): Block | null {
  if (!hasMarket(state, player)) return { why: 'noMarket' }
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

// ---- dary spojencům ----
export const GIFTS = [100, 500] as const

/** Kolik dar stojí odesílatele i s poplatkem. */
export const giftCost = (goods: ResourceKind, amount: number): Cost => ({ [goods]: Math.round(amount * (1 + FEE)) })

export function giftBlock(state: GameState, from: number, to: number, goods: ResourceKind, amount: number): Block | null {
  if (from === to || !allied(state, from, to) || state.players[from].out || state.players[to].out) return { why: 'notAlly' }
  return hasMarket(state, from) ? costBlock(state.players[from], giftCost(goods, amount)) : { why: 'noMarket' }
}

export function give(state: GameState, from: number, to: number, goods: ResourceKind, amount: number): void {
  if (!state.players[from] || !state.players[to] || !GIFTS.some((g) => g === amount) || giftBlock(state, from, to, goods, amount)) return
  settle(state.players[from], giftCost(goods, amount), -1)
  state.players[to][goods] += amount
  state.tallies[from].sent += amount
  state.tallies[to].received += amount
  tell(state, 'gift', from, undefined, { other: to, to: [from, to], goods, amount })
}
