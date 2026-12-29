import { lineFrom } from '../data/effects'
import { TECHS, TechId, raisesOf } from '../data/techs'
import { Entity, GameState, Player } from './state'
import { currentKind, defFor } from './stats'

/** Srovná nejvyšší zdraví s dnešními hodnotami majitele, poměr zůstane. */
export function refresh(state: GameState, e: Entity): void {
  const { hp } = defFor(state, e)
  if (hp === e.maxHp) return
  e.hp *= hp / e.maxHp
  e.maxHp = hp
}

/** Dá hráči technologii i s následky pro všechno, co už stojí nebo čeká ve frontě. */
export function gainTech(state: GameState, p: Player, id: TechId): void {
  if (p.techs.includes(id)) return
  p.techs.push(id)
  const { advances } = TECHS[id]
  if (advances) p.age = advances
  const lower = raisesOf(TECHS[id]).flatMap(([from]) => lineFrom(from as Entity['kind']))
  const raise = <K extends Entity['kind']>(kind: K): K => (lower.includes(kind) ? currentKind(p, kind) : kind)
  for (const e of state.entities.flatMap((o) => (o.garrison.length ? [o, ...o.garrison] : [o]))) {
    if (e.owner !== p.id) continue
    e.kind = raise(e.kind)
    for (const q of e.queue) if (!(q.kind in TECHS)) q.kind = raise(q.kind as Entity['kind']) as typeof q.kind
    refresh(state, e)
  }
}
