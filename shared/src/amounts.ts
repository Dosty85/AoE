import { FISH_AMOUNT, TILE_AMOUNT } from './data/maps'
import { seesTile } from './sim/sight'
import type { GameState } from './sim/state'
import { MapTile, ResourceKind } from './types'

// Kolik zbývá v ložiskách. Posílá se jen to, co hráč právě vidí, a po desítkách, ať se neposílá pořád.

const EVERY = 5 // kroků mezi kontrolami

const tens = (n: number): number => Math.ceil(n / 10) * 10

/** S čím klient začíná: má stejnou mapu ze seedu. Hejna jsou dvojí, u nich se to z dlaždice nepozná. */
const isWhole = (t: MapTile, now: number): boolean =>
  t.terrain === 'water' ? now === tens(FISH_AMOUNT.deep) || t.amount === FISH_AMOUNT.shore : now === tens(TILE_AMOUNT[t.resource!])

/** Jeden na klienta. `seen` = co už hráč viděl, po návratu do hry se mu to pošle znovu. */
export class AmountsEncoder {
  private tiles: number[] | null = null
  private next = 0

  constructor(
    private me: number,
    readonly seen: Map<number, number> = new Map(),
  ) {}

  /** Začne sledovat ložisko, které přibylo až za hry, a vrátí, kolik v něm hráč viděl naposledy. */
  watch(tile: number, kind: ResourceKind): number {
    if (this.tiles && !this.tiles.includes(tile)) this.tiles.push(tile)
    return this.seen.get(tile) ?? TILE_AMOUNT[kind]
  }

  /** Dvojice dlaždice, množství. Undefined = nic nového. */
  encode(state: GameState): number[] | undefined {
    const { tiles, size } = state.map
    const first = !this.tiles
    if (!first && state.tick < this.next) return undefined
    this.next = state.tick + EVERY
    this.tiles = (this.tiles ?? tiles.map((_, i) => i)).filter((i) => tiles[i].resource)

    // vytěžené v mlze tu zůstává schválně, že je pryč, hráč ještě neví
    const news = new Map(first ? this.seen : [])
    for (const i of this.tiles) {
      const now = tens(tiles[i].amount)
      const last = this.seen.get(i)
      if (last === now || (last === undefined && isWhole(tiles[i], now)) || !seesTile(state, this.me, i % size, Math.floor(i / size))) continue
      this.seen.set(i, now)
      news.set(i, now)
    }
    return news.size ? [...news].flat() : undefined
  }
}

export function applyAmounts({ map }: GameState, pairs: readonly number[]): void {
  for (let i = 0; i < pairs.length; i += 2) if (map.tiles[pairs[i]]?.resource) map.tiles[pairs[i]].amount = pairs[i + 1]
}
