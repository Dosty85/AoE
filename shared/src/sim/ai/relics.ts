import { isMonk } from '../monk'
import { isMonastery, knownRelics } from '../relics'
import { Entity, Vec } from '../state'
import { FAR, homeField, unsafe } from './ground'
import { isFighter } from './roles'
import { abroad } from './sea'
import { View, dist } from './view'

const CLEAR = 9 // blíž k relikvii ani k mnichovi nesmí být žádný nepřátelský voják
const LONG = 1.3 // pro relikvii, ke které má nepřítel o tolik blíž, nejde

/** Pošle mnichy pro relikvie, o kterých ví, když je u nich klid, a donesené uloží v klášteři. */
export function fetchRelics(v: View): void {
  const houses = v.built.filter(isMonastery)
  if (!houses.length) return
  const enemies = v.foes.filter((f) => isFighter(f.kind))
  const calm = (at: Vec): boolean => !enemies.some((f) => dist(f, at) < CLEAR)
  const monks = v.seen.filter((e) => e.owner === v.me && isMonk(e))
  const closest = <T extends Vec>(list: readonly T[], from: Vec): T => list.reduce((a, b) => (dist(b, from) < dist(a, from) ? b : a))

  for (const m of monks) {
    if (m.relics && m.task !== 'garrison') v.send({ type: 'garrison', ids: [m.id], targetId: closest(houses, m).id })
    else if (m.task === 'relic' && !(calm(m) && calm(m.dest!))) v.send({ type: 'move', ids: [m.id], tx: Math.round(v.home.x), ty: Math.round(v.home.y) })
  }

  const free = monks.filter((m) => !m.relics && !v.mem.sea.voyage?.ids.includes(m.id) && !abroad(v, m) && m.task === 'idle' && m.target === null && calm(m))
  if (!free.length) return
  const field = homeField(v)
  const towns = v.foes.filter((f) => f.kind === 'townCenter')
  const taken = monks.filter((m) => m.task === 'relic').map((m) => m.dest!)
  const worth = knownRelics(v.state, v.me)
    .filter((r) => field[r.y * v.state.map.size + r.x] !== FAR && !taken.some((t) => t.x === r.x && t.y === r.y))
    .filter((r) => calm(r) && !unsafe(v, r) && !towns.some((t) => dist(t, r) * LONG < dist(v.home, r)))
  for (const r of [...worth].sort((a, b) => dist(a, v.home) - dist(b, v.home))) {
    if (!free.length) return
    const m: Entity = closest(free, r)
    free.splice(free.indexOf(m), 1)
    v.send({ type: 'relic', ids: [m.id], gx: r.x, gy: r.y })
  }
}
