import { SIM_HZ } from '../../constants'
import { CLEAR, METEOR } from '../../data/nature'
import { tileAt } from '../../types'
import { siteUnder } from '../legends/sites'
import { rerouteAround } from '../movement'
import type { NatureEvent, Rule } from '../nature'
import { groundOf, nearestWalkable, walkable } from '../pathfinding'
import { dist } from '../shots'
import { growResource } from '../sight'
import { GameState, Vec, isUnit } from '../state'
import { staysPut } from '../wild'
import { bases, fairSpot, nearestSpot, pushGold } from './places'

/** Dlaždice ložiska ve čtverci 2 × 2, roh blíž k divákovi zůstane volný. */
const ore = ({ x, y }: Vec): Vec[] => [{ x, y }, { x: x + 1, y }, { x, y: y + 1 }]

/** Smí sem dopadnout? Drží odstup od základen a kolem čtverce 2 × 2 musí být volno, dá se pak obejít, a tak nikoho nezavře. */
function fits(state: GameState, at: Vec): boolean {
  if (bases(state).some((b) => ore(at).some((t) => dist(b, t) < CLEAR))) return false
  const { map, fog } = state
  const ground = groundOf(map, -1)
  for (let y = at.y - 1; y <= at.y + 2; y++) {
    for (let x = at.x - 1; x <= at.x + 2; x++) if (!walkable(ground, x, y) || siteUnder(state, x, y, 0)) return false
  }
  const soil = ore(at).every((t) => {
    const { terrain, farm } = tileAt(map, t.x, t.y)!
    const i = t.y * map.size + t.x
    return !farm && terrain !== 'shallow' && !fog?.resources.includes(i) && !fog?.cleared.includes(i)
  })
  // co leží nebo stojí na místě, vadí i ve volném rohu
  const under = (o: Vec): boolean => [...ore(at), { x: at.x + 1, y: at.y + 1 }].some((t) => dist(o, t) < 1)
  return soil && !state.relics.some(under) && !state.entities.some((e) => staysPut(e) && under(e))
}

/** Kam opravdu dopadne: během varování mohl na místě nebo u něj někdo postavit. Když není kam, událost skončí. */
function aim(state: GameState, ev: NatureEvent): Vec | null {
  const wanted = { x: Math.floor(ev.at.x), y: Math.floor(ev.at.y) }
  const free = (t: Vec): boolean => fits(state, t)
  const at = free(wanted) ? wanted : nearestSpot(state, wanted, METEOR.aside, free)
  if (at) ev.at = middle(at)
  else state.nature!.events = state.nature!.events.filter((o) => o !== ev)
  return at
}

/** Nic nezraní. Kdo na místě stojí, ocitne se vedle ložiska. */
function begin(state: GameState, ev: NatureEvent): void {
  const { map } = state
  const at = aim(state, ev)
  if (!at) return
  const tiles = ore(at)
  for (const { x, y } of tiles) growResource(state, y * map.size + x, 'gold', METEOR.gold)
  const ground = groundOf(map, -1)
  for (const e of state.entities) {
    const [x, y] = [Math.round(e.x), Math.round(e.y)]
    if (isUnit(e.kind) && tiles.some((t) => t.x === x && t.y === y)) Object.assign(e, nearestWalkable(ground, x, y))
  }
  const sites = tiles.map((t) => ({ ...t, radius: 0 }))
  for (const site of sites) pushGold(state, site)
  rerouteAround(state, sites)
}

const middle = ({ x, y }: Vec): Vec => ({ x: x + 0.5, y: y + 0.5 })

/** Kus zlata z nebe. Kam dopadne, vědí všichni předem, a zůstane po něm obyčejné ložisko. */
export const meteor: Rule = {
  place(state) {
    const at = fairSpot(state, (t) => fits(state, t))
    return at && { at: middle(at), radius: 1.5 }
  },
  warn(state, ev) {
    if (ev.on - state.tick <= METEOR.aim * SIM_HZ) aim(state, ev)
  },
  begin,
}
