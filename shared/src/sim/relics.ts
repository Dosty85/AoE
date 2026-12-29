import { tell } from './customs'
import { groundOf, nearestWalkable, walkable } from './pathfinding'
import { countRelics } from './score'
import { seesTile } from './sight'
import { spotFinder } from './spots'
import { Entity, GameState, Vec, clearOrders, defOf, footprintDist } from './state'
import { afloat } from './water'
import { isDown } from './wild'

// Relikvie: leží na mapě, mnich ji donese do vlastního kláštera a tam vydělává zlato. Kde která je, ví jen tenhle
// soubor: na zemi ve `state.relics`, u mnicha a v klášteře v `Entity.relics`. Žádná nikdy nezmizí.

export const RELIC_GOLD = 0.5 // zlata za sekundu z každé uložené
export const RELIC_SLOW = 0.75 // kolikrát rychleji jde mnich s relikvií
const REACH = 1.1 // odkud ji mnich zvedne
const RETRY = 0.5 // s mezi hledáními cesty

const same = (a: Vec, b: Vec): boolean => a.x === b.x && a.y === b.y

export const isMonastery = (e: Entity): boolean => e.kind === 'monastery'

/** Kolik relikvií má hráč uložených. */
export const relicsHeld = (state: GameState, player: number): number =>
  state.entities.reduce((n, e) => (e.owner === player && isMonastery(e) ? n + e.relics : n), 0)

/** Kolik jich v zápase je, ať je má kdokoli. */
export const relicsAll = (state: GameState): number =>
  state.entities.reduce((n, e) => n + e.relics + e.garrison.reduce((m, g) => m + g.relics, 0), state.relics.length)

// ---- kdo o které ví ----
/** Relikvie na zemi, o kterých hráč ví, tam, kde je viděl naposledy. Klient má jen je rovnou ve `state.relics`. */
export function knownRelics(state: GameState, player: number): readonly Vec[] {
  return state.fog && state.fog.mode !== 'revealed' ? state.fog.relics[player] : state.relics
}

/** Na co hráč vidí, to si zapamatuje, a co tam už není, zapomene. */
export function rememberRelics(state: GameState): void {
  const { fog, relics } = state
  if (!fog) return
  fog.relics = fog.relics.map((known, player) => {
    const sees = (r: Vec): boolean => seesTile(state, player, r.x, r.y)
    return [...known.filter((r) => !sees(r)), ...relics.filter(sees)]
  })
}

// ---- co s ní jde dělat ----
/** Pošle mnichy pro relikvii. Kdo už jednu nese, zůstane při svém. */
export function startFetching(state: GameState, monks: Entity[], gx: number, gy: number): void {
  for (const e of monks) {
    if (e.relics || !defOf(e.kind).classes.includes('monk') || !knownRelics(state, e.owner).some((r) => same(r, { x: gx, y: gy }))) continue
    clearOrders(e)
    Object.assign(e, { task: 'relic', dest: { x: gx, y: gy }, chant: 0 })
  }
}

/** Přinesl by mnich do budovy relikvii? */
export const brings = (e: Entity, host: Entity): boolean =>
  e.relics > 0 && isMonastery(host) && host.owner === e.owner && host.buildLeft <= 0 && host.hp > 0

export function storeRelic(state: GameState, e: Entity, host: Entity): void {
  host.relics += e.relics
  e.relics = 0
  const amount = relicsHeld(state, host.owner)
  countRelics(state, host.owner, amount)
  tell(state, 'relic', host.owner, host, { amount, total: relicsAll(state) })
}

/** Volná dlaždice, na které ještě žádná neleží. */
function layAt(state: GameState, x: number, y: number): Vec {
  const ground = groundOf(state.map, -1)
  const at = nearestWalkable(ground, Math.round(x), Math.round(y)) ?? { x: Math.round(x), y: Math.round(y) }
  for (let r = 0; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const spot = { x: at.x + dx, y: at.y + dy }
        if (walkable(ground, spot.x, spot.y) && !state.relics.some((o) => same(o, spot))) return spot
      }
    }
  }
  return at
}

/** Padlý mnich i zbořený klášter relikvie pustí na zem. Z potopené lodi je moře vyplaví na břeh. */
export function dropRelics(state: GameState, fallen: Entity): void {
  if (fallen.relics && isMonastery(fallen)) tell(state, 'relicLost', fallen.owner, fallen)
  for (const e of afloat(fallen.kind) ? [fallen, ...fallen.garrison] : [fallen]) {
    for (; e.relics > 0; e.relics--) state.relics = [...state.relics, layAt(state, fallen.x, fallen.y)]
  }
}

/** Nová stavba relikvii odsune vedle sebe, ať pod ní nezůstane. */
export function pushRelics(state: GameState, site: Entity): void {
  const under = state.relics.filter((r) => footprintDist(site, r.x, r.y) === 0 && !walkable(groundOf(state.map, -1), r.x, r.y))
  if (!under.length) return
  state.relics = state.relics.filter((r) => !under.includes(r))
  for (const r of under) state.relics = [...state.relics, layAt(state, r.x, r.y)]
}

function fetch(state: GameState, e: Entity): void {
  const relic = state.relics.find((r) => same(r, e.dest!))
  if (!relic) {
    if (seesTile(state, e.owner, e.dest!.x, e.dest!.y)) clearOrders(e) // někdo byl rychlejší
  } else if (Math.sqrt((e.x - relic.x) ** 2 + (e.y - relic.y) ** 2) <= REACH) {
    state.relics = state.relics.filter((r) => r !== relic)
    e.relics = 1
    return clearOrders(e)
  }
  if (e.task !== 'relic' || e.path.length || e.pathCd > 0) return
  const path = spotFinder(state, e)({ ...e.dest!, radius: 0 }, REACH)
  if (path?.length) Object.assign(e, { path, pathCd: RETRY })
  else clearOrders(e)
}

export function relicSystem(state: GameState, dt: number): void {
  for (const e of state.entities) {
    if (e.task === 'relic' && !isDown(e)) fetch(state, e)
    if (!e.relics || !isMonastery(e)) continue
    const gold = e.relics * RELIC_GOLD * dt
    state.players[e.owner].gold += gold
    state.tallies[e.owner].relicGold += gold
  }
}
