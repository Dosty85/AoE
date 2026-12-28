import { DROP_RANGE } from '@shared/constants'
import { Entity, GameState, isDropoff, isUnit } from '@shared/sim/state'
import type { SoundName } from './bank'

/** Zvuk na mapě (v dlaždicích). Bez souřadnic zní všude stejně. */
export interface SoundEvent {
  name: SoundName
  x?: number
  y?: number
}

type Seen = Pick<Entity, 'id' | 'owner' | 'kind' | 'x' | 'y' | 'hp' | 'maxHp' | 'radius' | 'act'> & { site: boolean }

/** Otisk stavu. Simulace mění stav na místě, takže k porovnání nestačí odkaz. */
export interface Moment {
  ents: Map<number, Seen>
  trees: Uint8Array
  size: number
  stock: number[][] // suroviny hráčů
  over: boolean
  winner: number | null
}

export function capture(s: GameState): Moment {
  const ents = new Map<number, Seen>()
  for (const { id, owner, kind, x, y, hp, maxHp, radius, act, buildLeft } of s.entities) {
    ents.set(id, { id, owner, kind, x, y, hp, maxHp, radius, act, site: buildLeft > 0 })
  }
  return {
    ents,
    trees: Uint8Array.from(s.map.tiles, (t) => (t.resource === 'wood' ? 1 : 0)),
    size: s.map.size,
    stock: s.players.map((p) => [p.wood, p.food, p.gold, p.stone]),
    over: s.over,
    winner: s.winner,
  }
}

const MELEE = 2 // dlaždice od okraje půdorysu
const ARROW = 14

const gapTo = (e: Seen, x: number, y: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - e.x) - e.radius), Math.max(0, Math.abs(y - e.y) - e.radius))

/** Kdo zraněného trefil na dálku. Null = ránu dal někdo zblízka nebo střelec není vidět. */
function shooterOf(hurt: Seen, all: Iterable<Seen>): Seen | null {
  let best: Seen | null = null
  let bd = ARROW
  for (const e of all) {
    if (e.owner === hurt.owner || e.owner < 0 || e.site) continue
    const d = gapTo(hurt, e.x, e.y)
    if (isUnit(e.kind) && e.act !== 'fight') continue
    if (isUnit(e.kind) && d <= MELEE) return null
    if (d < bd) [best, bd] = [e, d]
  }
  return best
}

/** Co se mezi dvěma okamžiky stalo a má být slyšet hráči `me`. Funguje stejně nad simulací i nad snapshoty. */
export function soundEvents(prev: Moment, next: Moment, me: number): SoundEvent[] {
  const out: SoundEvent[] = []
  const at = (name: SoundName, e: { x: number; y: number }): number => out.push({ name, x: e.x, y: e.y })

  for (const e of next.ents.values()) {
    const old = prev.ents.get(e.id)
    if (!old) {
      if (e.owner !== me) continue
      if (e.site) at('place', e)
      else if (isUnit(e.kind)) at(e.kind === 'villager' ? 'trained_villager' : 'trained_soldier', e)
      continue
    }
    if (old.site && !e.site && e.owner === me) at('built', e)
    if (e.hp >= old.hp) continue
    if (e.owner === me && (e.kind === 'villager' || !isUnit(e.kind))) out.push({ name: 'horn' })
    const shooter = shooterOf(e, next.ents.values())
    if (shooter) {
      at('arrow_shot', shooter)
      at('arrow_hit', e)
    }
  }

  for (const e of prev.ents.values()) {
    // zdravý cizí jen zmizel z dohledu
    if (next.ents.has(e.id) || (e.owner !== me && e.hp >= e.maxHp)) continue
    at(isUnit(e.kind) ? 'death' : 'collapse', e)
  }

  if (next.stock[me]?.some((v, i) => v > (prev.stock[me]?.[i] ?? v))) {
    const mine = [...next.ents.values()].filter((e) => e.owner === me)
    const drops = mine.filter((e) => isDropoff(e.kind) && !e.site)
    const carrier = mine.find((v) => v.kind === 'villager' && drops.some((d) => gapTo(d, v.x, v.y) <= DROP_RANGE))
    if (carrier) at('deliver', carrier)
  }

  prev.trees.forEach((tree, i) => {
    if (tree && !next.trees[i]) at('tree_fall', { x: i % next.size, y: Math.floor(i / next.size) })
  })

  if (next.over && !prev.over) out.push({ name: next.winner === me ? 'victory' : 'defeat' })
  return out
}
