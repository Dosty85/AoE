import { BuildingKind } from '../../data/buildings'
import { Cost } from '../../data/defs'
import { TechId } from '../../data/techs'
import { buildBlock, researchBlock } from '../availability'
import { Entity, Vec } from '../state'
import { buildingDef, currentKind, techDef } from '../stats'
import { View, dist, dodges } from './view'

/** Stavba nebo výzkum, který chce. Zařídí se, až když na něj má. */
export interface Wish {
  cost: Cost
  calm?: boolean // pod útokem počká
  late?: boolean // až z toho, co zbude po jednotkách
  run: () => boolean // false = nejde to, nemá smysl na to šetřit
}

type When = Pick<Wish, 'calm' | 'late'>

/** Dá se budova postavit hned, jak na ni budou suroviny? */
export function allowed(v: View, kind: BuildingKind): boolean {
  const block = buildBlock(v.state, v.me, kind)
  return !block || block.why === 'resources'
}

/** Nejbližší vesničané, kteří nestaví, nebojují ani neuhýbají blesku. */
export function crew(v: View, at: Vec, n: number, fits: (w: Entity) => boolean = () => true): Entity[] {
  const free = v.workers.filter((w) => w.task !== 'build' && w.target === null && !dodges(v, w) && fits(w))
  return free.sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id).slice(0, Math.max(1, Math.min(n, Math.floor(free.length / 3))))
}

export function raise(v: View, kind: BuildingKind, men: number, site: () => Vec | null, when: When = {}): Wish {
  const run = (): boolean => {
    const at = site()
    if (!at) return false
    const ids = crew(v, at, men).map((e) => e.id)
    if (ids.length) v.send({ type: 'build', player: v.me, ids, kind, gx: at.x, gy: at.y })
    return true
  }
  return { cost: buildingDef(v.player, currentKind(v.player, kind)).cost, run, ...when }
}

/** Kde se dá technologie zkoumat, jakmile na ni bude. Kdo má dlouhou frontu, ten počká. */
export const labFor = (v: View, tech: TechId): Entity | undefined =>
  v.built.find((b) => {
    if (b.queue.length > 1) return false
    const block = researchBlock(v.state, b, tech)
    return !block || block.why === 'resources'
  })

export function study(v: View, lab: Entity, tech: TechId, when: When = {}): Wish {
  const run = (): boolean => {
    v.send({ type: 'research', buildingId: lab.id, tech })
    return true
  }
  return { cost: techDef(v.player, tech).cost, run, ...when }
}
