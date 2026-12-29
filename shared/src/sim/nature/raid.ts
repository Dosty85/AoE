import { SIM_HZ } from '../../constants'
import { AGES } from '../../data/ages'
import { CLEAR, PLUNDER, RAID, RAID_TROOP, RAIDERS, UNFINISHED } from '../../data/nature'
import { allied } from '../diplomacy'
import { groupMove, keepPace } from '../movement'
import type { NatureEvent, Place, Rule } from '../nature'
import { Ground, explore, groundOf, labelRegions, nearestWalkable } from '../pathfinding'
import { dist } from '../shots'
import { canSee } from '../sight'
import { regionsFor } from '../spots'
import { Entity, GameState, Vec, clearOrders, defOf, entityById, isUnit, isWorker } from '../state'
import { Band, areaOf, leaveBand, reaches } from './band'
import { isSacred } from './harm'
import { bases, probe, release } from './places'

const AREAS = 4 // oddělených částí mapy, než se hledání místa vzdá
const TRIES = 3 // hledání v každé z nich: základna bývá v rohu, většina pokusů padne mimo mapu
const THINK = SIM_HZ // jak často se rozhlédnou, na koho jít
const STRAY = 2 // o kolik dlaždic smí kořist popojít, než se cesta hledá znovu

const homeOf = (state: GameState, player: number): Vec => state.entities.find((e) => e.owner === player && e.kind === 'townCenter') ?? state.map.starts[player]

/** Stojí za plenění? Dům, tábor, mlýn, pole a rozestavěná věž. */
const isLoot = (e: Entity): boolean => PLUNDER.has(e.kind) || (UNFINISHED.has(e.kind) && e.buildLeft > 0)

/** Koho a co oběť má venku: vesničany a za nimi budovy, obojí od nejvzdálenějších od základny. */
function preyOf(state: GameState, player: number): Entity[] {
  const home = homeOf(state, player)
  const own = state.entities.filter((e) => e.owner === player && e.hp > 0)
  const far = (list: Entity[]): Entity[] => list.map((e) => ({ e, d: dist(e, home) })).sort((a, b) => b.d - a.d).map(({ e }) => e)
  return [...far(own.filter(isWorker)), ...far(own.filter(isLoot))]
}

/** Mapa, na které zdi oběti a jejích spojenců nestojí, s `all` ani jejich ostatní budovy. */
function breached(state: GameState, player: number, all: boolean): { ground: Ground; walls: Map<number, Entity> } {
  const ground = groundOf(state.map, -1)
  const tiles = [...ground.tiles]
  const walls = new Map<number, Entity>()
  for (const e of state.entities) {
    if (e.owner < 0 || isUnit(e.kind) || isSacred(e) || !allied(state, e.owner, player)) continue
    if (!all && !defOf(e.kind).classes.includes('wall')) continue
    for (let y = e.y - e.radius; y <= e.y + e.radius; y++) {
      for (let x = e.x - e.radius; x <= e.x + e.radius; x++) {
        const i = y * ground.size + x
        if (!tiles[i]?.blocked || tiles[i].terrain === 'water') continue
        tiles[i] = { ...tiles[i], blocked: false }
        walls.set(i, e)
      }
    }
  }
  return { ground: { ...ground, tiles }, walls }
}

/** První zeď nebo budova, která stojí v cestě ke kořisti. Kořist, ke které by se nedošlo ani bez zdí, se přeskočí. */
function wallToward(state: GameState, player: number, from: Vec, prey: readonly Entity[]): Entity | undefined {
  for (const all of [false, true]) {
    const { ground, walls } = breached(state, player, all)
    const label = labelRegions(ground)
    const door = nearestWalkable(ground, Math.round(from.x), Math.round(from.y))
    const goal = door && prey.find((e) => reaches(state, label, label[door.y * ground.size + door.x], e))
    if (!goal) continue
    const [gx, gy] = [Math.round(goal.x), Math.round(goal.y)]
    const way = explore(ground, from.x, from.y, (x, y) => Math.max(Math.abs(x - gx), Math.abs(y - gy)) <= 1, (x, y) => Math.max(0, Math.hypot(x - gx, y - gy) - Math.SQRT2))
    if (way.end < 0) continue
    for (const { x, y } of way.pathTo(way.end)) {
      const wall = walls.get(y * ground.size + x)
      if (wall) return wall
    }
  }
  return undefined
}

/** Z divočiny k nejvzdálenějšímu vesničanovi nebo budově oběti, ke kterým se dá dojít. Zdi v cestě nevadí, ty si prosekají. */
function place(state: GameState, target: number | null): Place | null {
  if (state.nature!.mapType === 'islands' || target === null) return null
  const { size, tiles } = state.map
  const { ground } = breached(state, target, true)
  const label = labelRegions(ground)
  // z každé oddělené oblasti stačí první cíl, ostatní v ní na tom jsou s cestou stejně
  const goals = new Map<number, Vec>()
  for (const e of preyOf(state, target)) {
    const at = { x: Math.round(e.x), y: Math.round(e.y) }
    const door = nearestWalkable(ground, at.x, at.y)
    const area = door ? label[door.y * size + door.x] : 0
    if (area && !goals.has(area)) goals.set(area, at)
  }
  if (!goals.size) return null
  const home = homeOf(state, target)
  const owned = state.entities.filter((e) => e.owner >= 0)
  const avoid = bases(state)
  for (const apart of RAID.unseen) {
    for (const [area, at] of [...goals].slice(0, AREAS)) {
      const wild = (t: Vec): boolean =>
        label[t.y * size + t.x] === area && !tiles[t.y * size + t.x].blocked && avoid.every((b) => dist(b, t) >= CLEAR) && owned.every((e) => dist(e, t) >= apart)
      for (let i = 0; i < TRIES; i++) {
        const start = probe(state, home, RAID.from, wild)
        if (start) return { at, radius: RAID.radius, path: [start, at] }
      }
    }
  }
  return null
}

/** Banda vyrazí. Kolik jich je a kdo, řídí nejvyšší věk ve hře a krajina. */
function begin(state: GameState, ev: NatureEvent): void {
  const { mapType, bands } = state.nature!
  if (mapType === 'islands') return
  const oldest = Math.max(...state.players.filter((p) => !p.out).map((p) => AGES.indexOf(p.age)))
  const [{ x, y }] = ev.path!
  const start = nearestWalkable(groundOf(state.map, -1), x, y) // mezitím tam někdo mohl stavět
  if (!start) return
  const men: Entity[] = []
  for (const kind of RAID_TROOP[RAIDERS[mapType]][AGES[oldest]]) {
    men.push(...release(state, kind, start, 1, (t) => men.every((o) => o.x !== t.x || o.y !== t.y)))
  }
  if (!men.length) return
  for (const e of men) e.raider = true
  bands.push({ ev: ev.id, of: ev.targets[0], ids: men.map((e) => e.id), whole: true, flee: null, land: regionsFor(state, -1, false) })
}

const menOf = (state: GameState, band: Band): Entity[] => band.ids.flatMap((id) => entityById(state, id) ?? []).filter((e) => e.hp > 0)

/** Na co se vrhnou ti, kdo stojí spolu: vesničan, pak budova, a když se k ničemu nedá, tak zeď v cestě. Rozdělané drží. */
function choose(state: GameState, { of, land }: Band, prey: readonly Entity[], men: readonly Entity[], home: number): Entity | undefined {
  const near = prey.filter((e) => reaches(state, land, home, e))
  const now = near.find((e) => e.id === men[0].prey)
  if (now && (isUnit(now.kind) || !isUnit(near[0].kind))) return now
  if (near.length) return near[0]
  const wall = entityById(state, men[0].prey ?? -1)
  if (wall && !isUnit(wall.kind) && wall.hp > 0) return wall
  return wallToward(state, of, men[0], prey)
}

/** Vyrazí spolu, tempem nejpomalejšího. Cestou se pustí do každého, koho smí, viz raids(). */
function march(state: GameState, men: Entity[], { x, y }: Vec): void {
  for (const e of men) clearOrders(e)
  keepPace(state, men)
  groupMove(state, men, x, y)
  for (const e of men) {
    const end = e.path[e.path.length - 1] ?? e
    Object.assign(e, { task: 'attackMove', dest: { x: end.x, y: end.y } })
  }
}

function hunt(state: GameState, band: Band, men: Entity[]): void {
  band.land = regionsFor(state, -1, false)
  const prey = state.players[band.of].out ? [] : preyOf(state, band.of)
  const groups = new Map<number, Entity[]>()
  for (const e of men) {
    const home = areaOf(state, band.land, e)
    groups.set(home, [...(groups.get(home) ?? []), e])
  }
  let busy = false
  for (const [home, group] of groups) {
    const goal = choose(state, band, prey, group, home)
    if (!goal) continue
    busy = true
    const lost = group.filter((e) => {
      const fresh = e.prey !== goal.id
      const old = fresh && e.target !== null && e.target === e.prey // budovu nechá být, vesničan má přednost
      e.prey = goal.id
      if (e.target !== null && !old) return false
      return old || fresh || !e.dest || dist(e.dest, goal) > goal.radius + Math.max(STRAY, dist(e, goal) / 4)
    })
    if (lost.length) march(state, lost, goal)
  }
  if (!busy) flee(state, band, men) // není koho a co plenit
}

function flee(state: GameState, band: Band, men: Entity[]): void {
  band.flee = state.tick
  for (const e of men) {
    clearOrders(e)
    delete e.prey
  }
}

/** K nejbližšímu kraji mapy, kam se dá dojít. V jednom kroku hledá cestu jen jeden. */
function escape(state: GameState, band: Band, men: Entity[]): void {
  const { size } = state.map
  const toEdge = (x: number, y: number): number => Math.min(x, y, size - 1 - x, size - 1 - y)
  const late = (state.tick - band.flee!) / SIM_HZ
  const seen = (e: Entity): boolean => state.players.some((p) => !p.out && canSee(state, p.id, e))
  for (const e of men) {
    if (toEdge(e.x, e.y) >= RAID.band && late < RAID.gone && (late < RAID.stuck || seen(e))) continue
    leaveBand(state, e)
    state.entities = state.entities.filter((o) => o !== e)
  }
  const lost = men.find((e) => e.raider && !e.path.length && e.pathCd <= 0)
  if (!lost) return
  const { end, pathTo } = explore(groundOf(state.map, -1), lost.x, lost.y, (x, y) => toEdge(x, y) < RAID.band)
  if (end < 0) lost.pathCd = 1 // zavřený to za vteřinu zkusí znovu
  else lost.path = pathTo(end)
}

/** Vede bandy, i když už jejich událost skončila a jsou na útěku. */
export function raidSystem(state: GameState): void {
  for (const band of state.nature!.bands) {
    const men = menOf(state, band)
    if (band.flee !== null) escape(state, band, men)
    else if (state.tick % THINK === 0) hunt(state, band, men)
  }
}

const bandFrom = (state: GameState, ev: NatureEvent): Band | undefined => state.nature!.bands.find((b) => b.ev === ev.id)

/** Pobitá nebo prchající banda už nikoho neohrožuje. */
function tick(state: GameState, ev: NatureEvent): void {
  if (bandFrom(state, ev)?.flee !== null) ev.until = state.tick
}

function end(state: GameState, ev: NatureEvent): void {
  const band = bandFrom(state, ev)
  if (band?.flee === null) flee(state, band, menOf(state, band))
}

export const raid: Rule = { place, begin, tick, end }
