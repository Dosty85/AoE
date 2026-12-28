import { canSee, seesTile } from './sim/sight'
import { GameState, Shot, Vec, entityById } from './sim/state'

/** Cíl střely, která hráči zmizí v mlze dřív, než dopadne. */
export const LEFT = -1
const STEP = 0.5 // dlaždic mezi body, na kterých se zkouší, jestli je let vidět

/** Střela očima hráče: jen ten kus letu, na který vidí, a bez střelce a cíle, které nevidí. Null = neví o ní. */
export function shotFor(state: GameState, player: number, s: Shot): Shot | null {
  const [dx, dy] = [s.to.x - s.from.x, s.to.y - s.from.y]
  const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / STEP))
  const at = (i: number): Vec => ({ x: s.from.x + (dx * i) / n, y: s.from.y + (dy * i) / n })
  const sees = (i: number): boolean => seesTile(state, player, Math.round(at(i).x), Math.round(at(i).y))
  let first = 0
  while (first <= n && !sees(first)) first++
  if (first > n) return null
  let last = n
  while (!sees(last)) last--
  const when = (i: number): number => s.start + Math.round(((s.land - s.start) * i) / n)
  const known = (id: number): boolean => {
    const e = entityById(state, id)
    return !!e && canSee(state, player, e)
  }
  const part: Shot = { ...s, from: first ? at(first) : s.from, to: last < n ? at(last) : s.to, start: when(first), land: when(last) }
  if (last < n) part.target = LEFT
  else if (!known(s.target)) part.target = 0
  return known(s.by) ? part : { ...part, by: 0, owner: -1, unit: 'villager', damage: 0 }
}
