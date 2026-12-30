import { isFarm } from '../farm'
import { tileAt } from '../../types'
import { Entity, Vec, footprintDist, isDropoff } from '../state'
import { buildingDef, economyOf } from '../stats'
import { canPlace, siteFree } from '../commands'
import { terrain, unsafe } from './ground'
import { sources } from './sources'
import { View, once, workerCount } from './view'
import { Wish, allowed, raise } from './wish'

const KIND = 'farm' // jediná budova s příznakem `farm`
const CLOSE = 8 // dál od skladu se jídlo za rozumnou práci nepočítá
const AHEAD = 60 // s, na jak dlouho má jídlo v keřích vystačit
const PART = 0.5 // jaký díl vesničanů má skončit na polích
const REACH = 4 // jak daleko od skladu smí pole být
const AT_ONCE = 2 // kolik polí se staví najednou

/** Vlastní hotová pole, na kterých nikdo nepracuje. */
export const freeFields = (v: View): Entity[] =>
  once(v, 'fields', () => {
    const taken = new Set(v.workers.map((w) => (w.task === 'gather' ? w.gather?.farm : undefined)))
    return v.built.filter((b) => isFarm(b) && !taken.has(b.id))
  })

/** Další pole, když divoké jídlo poblíž dochází. */
export function field(v: View): Wish | null {
  if (!allowed(v, KIND) || v.sites.filter(isFarm).length >= AT_ONCE) return null
  const eaters = v.workers.filter((w) => w.gather?.kind === 'food').length
  const wild = sources(v, 'food').filter((s) => s.cost <= CLOSE)
  const left = wild.reduce((n, s) => n + tileAt(terrain(v), s.gx, s.gy)!.amount, 0)
  if (left > Math.max(4, eaters) * economyOf(v.player).gather.berries * AHEAD) return null
  const have = v.built.filter(isFarm).length + v.sites.length
  if (have >= workerCount(v) * PART || freeFields(v).length) return null
  return raise(v, KIND, 1, () => fieldSite(v))
}

/** Místo pro pole co nejblíž skladu jídla. Pole je průchozí, takže nikomu nezavazí. */
function fieldSite(v: View): Vec | null {
  const { radius } = buildingDef(v.player, KIND)
  let best: Vec | null = null
  let bd = Infinity
  for (const b of v.built.filter((e) => isDropoff(e.kind, 'food'))) {
    const r = b.radius + radius + REACH
    for (let y = b.y - r; y <= b.y + r; y++) {
      for (let x = b.x - r; x <= b.x + r; x++) {
        const d = footprintDist(b, x, y) + Math.sqrt((x - v.home.x) ** 2 + (y - v.home.y) ** 2) / 100
        if (d >= bd || !canPlace(terrain(v), x, y, radius) || !siteFree(v.state, v.me, KIND, x, y) || unsafe(v, { x, y }, radius)) continue
        bd = d
        best = { x, y }
      }
    }
  }
  return best
}
