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
import { fairSpot, probe, pushGold } from './places'

/** Dlaždice ložiska ve čtverci 2 × 2, roh blíž k divákovi zůstane volný. */
const ore = ({ x, y }: Vec): Vec[] => [{ x, y }, { x: x + 1, y }, { x, y: y + 1 }]

/** Vejde se sem ložisko? Kolem čtverce 2 × 2 musí být volno, dá se pak obejít, a tak nikoho nezavře. */
function fits(state: GameState, at: Vec): boolean {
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

/** Nic nezraní. Kdo na místě stojí, ocitne se vedle ložiska. */
function begin(state: GameState, ev: NatureEvent): void {
  const { map } = state
  const wanted = { x: Math.floor(ev.at.x), y: Math.floor(ev.at.y) }
  // během varování tam mohl někdo postavit
  const at = fits(state, wanted) ? wanted : probe(state, wanted, [1, METEOR.aside], (t) => fits(state, t))
  if (!at) return
  ev.at = middle(at)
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
    const halls = state.entities.filter((e) => e.kind === 'townCenter')
    const at = fairSpot(state, (t) => ore(t).every((o) => halls.every((h) => dist(h, o) >= CLEAR)) && fits(state, t))
    return at && { at: middle(at), radius: 1.5 }
  },
  begin,
}
