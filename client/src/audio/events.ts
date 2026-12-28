import { DROP_RANGE } from '@shared/constants'
import { seesTile } from '@shared/sim/sight'
import { Entity, GameState, Shot, isAnimal, isDropoff, isUnit } from '@shared/sim/state'
import { ResourceKind } from '@shared/types'
import { insideIds } from '../game/entering'
import type { SoundName } from './bank'

const STOCK: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']

/** Zvuk na mapě (v dlaždicích). Bez souřadnic zní všude stejně. */
export interface SoundEvent {
  name: SoundName
  x?: number
  y?: number
}

type Seen = Pick<Entity, 'id' | 'owner' | 'kind' | 'x' | 'y' | 'hp' | 'maxHp' | 'radius' | 'act'> & { site: boolean; e: Entity }

/** Otisk stavu. Simulace mění stav na místě, takže k porovnání nestačí odkaz. */
export interface Moment {
  ents: Map<number, Seen>
  inside: Set<number> // schovaní v budovách a vozech
  shots: Map<number, Shot>
  trees: Uint8Array // 0 nic, 1 strom, 2 strom, na který hráč vidí
  size: number
  stock: number[][] // suroviny hráčů
  over: boolean
  winners: number[]
}

export function capture(s: GameState, me = 0): Moment {
  const ents = new Map<number, Seen>()
  for (const e of s.entities) {
    const { id, owner, kind, x, y, hp, maxHp, radius, act, buildLeft } = e
    ents.set(id, { e, id, owner, kind, x, y, hp, maxHp, radius, act, site: buildLeft > 0 })
  }
  return {
    ents,
    inside: insideIds(s),
    shots: new Map(s.shots.map((shot) => [shot.id, shot])),
    trees: Uint8Array.from(s.map.tiles, (t, i) => (t.resource !== 'wood' ? 0 : seesTile(s, me, i % s.map.size, Math.floor(i / s.map.size)) ? 2 : 1)),
    size: s.map.size,
    stock: s.players.map((p) => STOCK.map((k) => p[k])),
    over: s.over,
    winners: s.winners,
  }
}

const gapTo = (e: Seen, x: number, y: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - e.x) - e.radius), Math.max(0, Math.abs(y - e.y) - e.radius))

/** Co se mezi dvěma okamžiky stalo a má být slyšet hráči `me`. Funguje stejně nad simulací i nad snapshoty. */
export function soundEvents(prev: Moment, next: Moment, me: number): SoundEvent[] {
  const out: SoundEvent[] = []
  const at = (name: SoundName, e: { x: number; y: number }): number => out.push({ name, x: e.x, y: e.y })

  for (const e of next.ents.values()) {
    const old = prev.ents.get(e.id)
    if (!old) {
      if (e.owner !== me || isAnimal(e.kind) || prev.inside.has(e.id)) continue // zvíře, nebo vyšel z úkrytu
      if (e.site) at('place', e)
      else if (isUnit(e.kind)) at(e.kind === 'villager' ? 'trained_villager' : 'trained_soldier', e)
      continue
    }
    if (old.site && !e.site && e.owner === me) at('built', e)
    if (e.hp >= old.hp) continue
    if (e.owner === me && (e.kind === 'villager' || !isUnit(e.kind))) out.push({ name: 'horn' })
  }

  for (const [id, shot] of next.shots) if (!prev.shots.has(id)) at('arrow_shot', shot.from)
  for (const [id, shot] of prev.shots) if (!next.shots.has(id)) at('arrow_hit', shot.to)

  for (const e of prev.ents.values()) {
    // kdo padl, má na posledním objektu nulu; ostatní se schovali nebo odešli do mlhy. Zabité zvíře umřelo už dřív.
    if (next.ents.has(e.id) || e.e.hp > 0 || e.hp <= 0) continue
    at(isUnit(e.kind) ? 'death' : 'collapse', e)
  }

  const gained = STOCK.filter((_, i) => next.stock[me]?.[i] > prev.stock[me]?.[i])
  if (gained.length) {
    const mine = [...next.ents.values()].filter((e) => e.owner === me)
    const drops = mine.filter((e) => !e.site && gained.some((k) => isDropoff(e.kind, k)))
    const carrier = mine.find((v) => v.kind === 'villager' && drops.some((d) => gapTo(d, v.x, v.y) <= DROP_RANGE))
    if (carrier) at('deliver', carrier)
  }

  prev.trees.forEach((tree, i) => {
    if (tree === 2 && !next.trees[i]) at('tree_fall', { x: i % next.size, y: Math.floor(i / next.size) })
  })

  if (next.over && !prev.over) out.push({ name: next.winners.includes(me) ? 'victory' : 'defeat' })
  return out
}
