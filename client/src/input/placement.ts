import { Cost } from '@shared/constants'
import { BUILDINGS } from '@shared/data/buildings'
import { Axis, BuildingKind, GameState, defOf, footprintTiles } from '@shared/sim/state'
import { buildingDef } from '@shared/sim/stats'
import { Command, canAfford, gateAxis, lineTiles, siteFree } from '@shared/sim/step'
import { ResourceKind } from '@shared/types'
import type { Tile } from './orders'

const SNAP = 2 // o kolik dlaždic si pole poposedne k mlýnu nebo k dalšímu poli

const times = (c: Cost, n: number): Cost => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v * n]))

export interface SitePlan {
  tiles: (Tile & { ok: boolean; axis?: Axis })[]
  count: number // kolik se jich opravdu postaví
  short: number // na kolik dalších nejsou suroviny
  cost: Cost // dohromady
}

/** Zeď se táhne, ostatní stavby se jen položí. */
export const isLine = (kind: BuildingKind): boolean => BUILDINGS[kind].classes.includes('wall') && !BUILDINGS[kind].gate

/** Kde by stavba opravdu stála. Pole se přisune na nejbližší volné místo, aby šla skládat těsně vedle sebe. */
export function siteAt(state: GameState, me: number, kind: BuildingKind, at: Tile): Tile {
  if (!BUILDINGS[kind].farm || siteFree(state, me, kind, at.gx, at.gy)) return at
  let best = at
  let bd = Infinity
  for (let dy = -SNAP; dy <= SNAP; dy++) {
    for (let dx = -SNAP; dx <= SNAP; dx++) {
      const d = dx * dx + dy * dy
      if (d >= bd || !siteFree(state, me, kind, at.gx + dx, at.gy + dy)) continue
      bd = d
      best = { gx: at.gx + dx, gy: at.gy + dy }
    }
  }
  return best
}

/** Režim umisťování budovy. Vždy nejvýš jedna rozdělaná. */
export class Placement {
  kind: BuildingKind | null = null
  /** Odkud se táhne zeď. */
  from: Tile | null = null

  start(kind: BuildingKind): void {
    this.kind = kind
    this.from = null
  }

  cancel(): void {
    this.kind = this.from = null
  }

  /** Co by klik na dlaždici postavil. Stejný výpočet ukazuje náhled i posílá příkaz. */
  plan(state: GameState, me: number, at: Tile): SitePlan {
    const kind = this.kind!
    const { cost } = buildingDef(state.players[me], kind)
    if (!isLine(kind)) {
      const site = siteAt(state, me, kind, at)
      const ok = siteFree(state, me, kind, site.gx, site.gy)
      const axis = BUILDINGS[kind].gate ? gateAxis(state, me, site.gx, site.gy) : undefined
      return { tiles: [{ ...site, ok, axis }], count: +ok, short: 0, cost }
    }
    const from = this.from ?? at
    const walls = state.entities.filter((e) => e.owner === me && defOf(e.kind).classes.includes('wall'))
    const standing = new Set(walls.flatMap(footprintTiles).map((t) => `${t.x},${t.y}`))
    // kde už zeď stojí, tam není co stavět
    const wanted = lineTiles(from.gx, from.gy, at.gx, at.gy).filter((t) => !standing.has(`${t.gx},${t.gy}`))
    let count = 0
    let short = 0
    const tiles = wanted.map((t) => {
      const free = siteFree(state, me, kind, t.gx, t.gy)
      const ok = free && canAfford(state.players[me], times(cost, count + 1))
      if (ok) count++
      else if (free) short++
      return { ...t, ok }
    })
    return { tiles, count, short, cost: times(cost, count) }
  }

  /** Potvrzení. S `keep` (Shift) se pokračuje další stejnou budovou, pokud na ni zbude. */
  confirm(state: GameState, me: number, gx: number, gy: number, keep: boolean, builders: number[]): Command | null {
    const { kind } = this
    if (!kind) return null
    const { tiles, count, cost } = this.plan(state, me, { gx, gy })
    const from = this.from ?? { gx, gy }
    this.from = null
    if (!count) return null
    const one = buildingDef(state.players[me], kind).cost
    if (!keep || !canAfford(state.players[me], sum(cost, one))) this.cancel()
    if (isLine(kind)) return { type: 'buildLine', ids: builders, player: me, kind, ...from, tx: gx, ty: gy }
    return { type: 'build', ids: builders, player: me, kind, gx: tiles[0].gx, gy: tiles[0].gy }
  }
}

function sum(a: Cost, b: Cost): Cost {
  const out: Cost = { ...a }
  for (const [k, v] of Object.entries(b) as [ResourceKind, number][]) out[k] = (out[k] ?? 0) + v
  return out
}
