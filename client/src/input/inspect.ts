import { isExplored } from '@shared/sim/sight'
import { GameState, entityById } from '@shared/sim/state'
import { PickTarget, hits, pickTarget } from './picking'

/** Co si hráč jen prohlíží: cizí jednotka, budova nebo zvíře, případně dlaždice se surovinou nebo legendární místo. */
export type Viewed = { id: number } | { tile: number } | { site: number; by?: number } // by = kdo k obětišti ponese oběť

/**
 * Co vybere levý klik do bodu (world px). Vlastní jednotka má přednost, pak to, co je nejvíc vpředu.
 * Zdroje mají v `id` číslo dlaždice a berou se, jen když bod netrefí žádnou jednotku.
 * Legendární místo až nakonec, leží na zemi pod vším ostatním.
 */
export function viewPick(own: PickTarget[], foreign: PickTarget[], resources: PickTarget[], x: number, y: number, slack: number, sites: PickTarget[] = []): Viewed | null {
  const id = pickTarget(own, x, y, slack)
  const mine = own.find((t) => t.id === id)
  if (mine?.unit && (hits(mine, x, y) || !foreign.some((t) => t.unit && hits(t, x, y)))) return { id: mine.id }

  const all = [...own, ...foreign]
  const near = pickTarget(all, x, y, slack)
  const found = all.find((t) => t.id === near)
  if (found?.unit) return { id: found.id }
  const tile = pickTarget(resources, x, y, 0)
  const front = resources.find((t) => t.id === tile)
  if (front && hits(front, x, y) && !(found && hits(found, x, y) && found.order > front.order)) return { tile: front.id }
  if (found) return { id: found.id }
  const site = pickTarget(sites, x, y, 0)
  return site === null ? null : { site }
}

/** Legendární místo pod bodem. Null i tehdy, když je tam přes něj nakreslené něco, co stojí před ním. Na `others` se ptá, až když bod místo trefí. */
export function pickSite(sites: PickTarget[], others: () => PickTarget[], x: number, y: number): number | null {
  const id = pickTarget(sites, x, y, 0)
  const site = sites.find((t) => t.id === id)
  return site && !others().some((t) => t.order > site.order && hits(t, x, y)) ? site.id : null
}

/** Je to ještě k vidění? Jednotku v mlze klient nezná, budovu a zdroj si pamatuje. */
export function stillThere(state: GameState, me: number, v: Viewed): boolean {
  if ('id' in v) return entityById(state, v.id) !== undefined
  if ('site' in v) return state.seenSites.some((s) => s.id === v.site)
  const { size, tiles } = state.map
  return !!tiles[v.tile]?.resource && isExplored(state, me, v.tile % size, Math.floor(v.tile / size))
}
