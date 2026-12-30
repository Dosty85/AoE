import { SIM_HZ } from '../../constants'
import { BUILDING_KINDS, BuildingKind } from '../../data/buildings'
import { UNITS, UNIT_KINDS, UnitKind } from '../../data/units'
import { MapTile, tileAt } from '../../types'
import { trainBlock } from '../availability'
import { canPlace, siteFree } from '../commands'
import { isExplored } from '../sight'
import { Entity, Vec, footprintDist } from '../state'
import { buildingDef, economyOf } from '../stats'
import { onShore } from '../water'
import type { Shoal } from './memory'
import { nowDef } from './choice'
import { workerGoal } from './plan'
import { FAR, homeField, terrain, unsafe } from './ground'
import { docks, isFisher, isTransport, isWarship, nearestDock, openSea, pirates, raided, seaProfile, ships } from './sea'
import { supply } from './sources'
import { View, dist, isFree, once, queued, seconds, workerCount } from './view'
import { Wish, allowed, raise } from './wish'

// Přístav, rybolov a stavba lodí.

const PORT: BuildingKind = BUILDING_KINDS.find(onShore)!
const BOATS: readonly UnitKind[] = UNIT_KINDS.filter((k) => UNITS[k].trainedAt === PORT && !UNITS[k].upgradeFrom)
const FISHER = BOATS.find(isFisher)!
const TRANSPORT = BOATS.find(isTransport)!
/** Válečná loď do všeho: střílí na lodě i na břeh. */
const GALLEY = BOATS.find((k) => isWarship(k) && !UNITS[k].attack!.selfDestruct && UNITS[k].attack!.shot === 'arrow')!

const WATERS = 14 // dál od přístavu se neloví
const WORTH = 900 // jídla v moři, od kterého se přístav vyplatí kvůli rybám
const SOME = 200 // na ostrovech stačí jediné hejno, další se najdou
const LATEST = 22 // s tolika vesničany se staví i bez ryb, když se jinak k nepříteli nedostane
const SHOAL = 260 // jídla na jednu loď
const PORT_KEEP = 20 * SIM_HZ
const SHOAL_KEEP = 3 * SIM_HZ
const PORT_REACH = 0.42 // jak daleko od základny smí přístav být, díl velikosti mapy
const TRIP = 0.6 // jaký díl času loď opravdu loví
const NO_SHIPS_BEFORE = 6 // s tolika vojáky už má cenu chystat dopravu

const isFish = (t: MapTile): boolean => t.resource === 'food' && t.terrain === 'water'

/** Známá hejna na hlavním moři. Přehled chvíli platí, ryb ubývá pomalu. */
const shoals = (v: View): Shoal[] =>
  once(v, 'shoals', () => {
    const { sea } = v.mem
    if (sea.shoals && sea.shoals.until > v.state.tick) return sea.shoals.list
    const { size, tiles } = terrain(v)
    const wet = openSea(v)
    const list: Shoal[] = []
    for (let i = 0; i < tiles.length; i++) {
      const [x, y] = [i % size, Math.floor(i / size)]
      if (isFish(tiles[i]) && wet(x, y)) list.push({ x, y, amount: tiles[i].amount })
    }
    sea.shoals = { list, until: v.state.tick + SHOAL_KEEP }
    return list
  })

/** Kolik jídla plave u místa, bez hejn, na která už dosáhne některý přístav. */
const fishAround = (v: View, at: Vec): number =>
  shoals(v).reduce((n, f) => n + (dist(f, at) < WATERS && !docks(v).some((b) => dist(b, f) < WATERS) ? f.amount : 0), 0)

/** Kam s přístavem: blízko domova a u ryb. */
function findPort(v: View): { at: Vec | null; fish: number } {
  const map = terrain(v)
  const { size } = map
  const { radius } = buildingDef(v.player, PORT)
  const sea = openSea(v)
  const reach = size * PORT_REACH
  const c = { x: (size - 1) / 2, y: (size - 1) / 2 }
  const spots: { x: number; y: number; score: number }[] = []
  for (let y = radius; y < size - radius; y++) {
    for (let x = radius; x < size - radius; x++) {
      const at = { x, y }
      if (map.tiles[y * size + x].terrain !== 'water' || dist(at, v.home) > reach || !canPlace(map, x, y, radius, true)) continue
      let [walk, wet] = [FAR, false]
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          if (Math.max(Math.abs(a), Math.abs(b)) < 2) continue
          wet ||= sea(x + a, y + b)
          if (tileAt(map, x + a, y + b)) walk = Math.min(walk, homeField(v)[(y + b) * size + x + a])
        }
      if (!wet || walk === FAR) continue
      spots.push({ x, y, score: walk - Math.min(2500, fishAround(v, at)) / 150 + (v.apart ? dist(at, c) * 0.15 : 0) })
    }
  }
  spots.sort((a, b) => a.score - b.score)
  const at = spots.slice(0, 30).find((s) => siteFree(v.state, v.me, PORT, s.x, s.y) && !unsafe(v, s, radius) && !raided(v, s))
  return { at: at ? { x: at.x, y: at.y } : null, fish: at ? fishAround(v, at) : 0 }
}

function port(v: View): { at: Vec | null; fish: number } {
  const { sea } = v.mem
  if (!sea.port || sea.port.until <= v.state.tick) sea.port = { ...findPort(v), until: v.state.tick + PORT_KEEP }
  return sea.port
}

function dock(v: View): Wish | null {
  const have = docks(v).length
  const { dockAt, docks: most } = seaProfile(v)
  if (have >= most || v.sites.some((s) => onShore(s.kind)) || workerCount(v) < dockAt * (have + 1) || !allowed(v, PORT)) return null
  const { at, fish } = port(v)
  const needed = v.apart && !have && workerCount(v) >= Math.min(LATEST, workerGoal(v))
  if (!at || (!needed && fish < (v.apart && !have ? SOME : WORTH))) return null
  v.mem.sea.port!.until = 0 // místo se ověří znovu, až se bude stavět příště
  return raise(v, PORT, 3, () => at)
}

const count = (v: View, test: (k: Entity['kind']) => boolean): number => ships(v, test).length + queued(v, test)

/** Loď, když má přístav volno. */
function boat(v: View, kind: UnitKind, late = false): Wish | null {
  const at = docks(v).find((b) => {
    if (b.queue.length) return false
    const block = trainBlock(v.state, b, kind)
    return !block || block.why === 'resources'
  })
  if (!at) return null
  const run = (): boolean => {
    v.send({ type: 'train', buildingId: at.id, unit: kind })
    return true
  }
  return { cost: nowDef(v, kind).cost, run, late }
}

/** Kolik rybářských lodí uživí moře kolem přístavů. */
function fisherGoal(v: View): number {
  const left = shoals(v).reduce((n, f) => n + (docks(v).some((b) => dist(b, f) < WATERS) ? f.amount : 0), 0)
  return Math.max(+v.apart, Math.min(seaProfile(v).fishers, Math.floor(left / SHOAL)))
}

/** Neznámá voda poblíž přístavu, kde můžou být ryby. */
function unknownWater(v: View, from: Vec): Vec | null {
  const { size } = v.state.map
  const sea = openSea(v)
  let best: Vec | null = null
  let bs = Infinity
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!sea(x, y) || isExplored(v.state, v.me, x, y) || v.mem.sea.looked.some((l) => dist(l, { x, y }) < 3)) continue
      const at = { x, y }
      const home = dist(nearestDock(v, at)!, at)
      const score = home + dist(at, from)
      if (home < WATERS && score < bs) [best, bs] = [at, score]
    }
  }
  return best
}

/** Kolik jednotek se vejde na jednu loď. */
export const capacity = (v: View): number => nowDef(v, TRANSPORT).garrison

/** Má ještě z čeho postavit transport? */
export const canShip = (v: View): boolean => supply(v, 'wood') >= (nowDef(v, TRANSPORT).cost.wood ?? 0) + (docks(v).length ? 0 : (buildingDef(v.player, PORT).cost.wood ?? 0))

/** Kolik lodí je potřeba na příští výsadek. */
function transportGoal(v: View): number {
  if (v.army.length < Math.min(NO_SHIPS_BEFORE, v.profile.wave.first)) return 0
  const men = Math.min(v.profile.wave.max, Math.max(v.army.length, v.profile.wave.first))
  return Math.min(seaProfile(v).transports, Math.ceil(men / capacity(v)))
}

/** Válečné lodě jsou potřeba tam, kde se po moři vozí vojsko, jinde jen když tam nějaké má i nepřítel. */
function navyGoal(v: View): number {
  const { navy } = seaProfile(v)
  if (!v.apart) return Math.min(navy, pirates(v).length && pirates(v).length + 1)
  return Math.min(navy, Math.max(Math.floor(v.army.length / 4), pirates(v).length + 1))
}

/** Přístav a rybáři. Loď uživí víc než pole a nestojí vesničana, proto jde napřed. */
export function fishing(v: View): Wish | null {
  if (!v.naval) return null
  const port = dock(v)
  if (port || !docks(v).length) return port
  return count(v, isFisher) < fisherGoal(v) ? boat(v, FISHER) : null
}

/** Lodě pro výsadek a na jeho ochranu. */
export function warfleet(v: View): Wish | null {
  if (!v.naval || !docks(v).length) return null
  if (v.apart && count(v, isTransport) < transportGoal(v)) return boat(v, TRANSPORT)
  return count(v, isWarship) < navyGoal(v) ? boat(v, GALLEY, !pirates(v).length) : null
}

/** Kolik jídla za sekundu přivezou rybářské lodě. */
export const landed = (v: View): number =>
  v.naval ? ships(v, isFisher).filter((s) => s.task === 'gather').length * economyOf(v.player).gather.shipFish * TRIP : 0

/** Rybářské lodě loví, a když se objeví cizí válečná loď, schovají se v přístavu. */
export function fish(v: View): void {
  if (!v.naval || !docks(v).length) return
  const calm = docks(v).filter((b) => !raided(v, b, 5))
  for (const b of calm) if (b.garrison.length && seconds(v.state) > 0) v.send({ type: 'ungarrison', id: b.id })
  const taken = new Map<string, number>()
  const crew = ships(v, isFisher).filter((s) => s.id !== v.mem.sea.scout?.id)
  for (const s of crew) if (s.gather) taken.set(`${s.gather.gx},${s.gather.gy}`, (taken.get(`${s.gather.gx},${s.gather.gy}`) ?? 0) + 1)
  for (const s of crew) {
    const base = nearestDock(v, s)!
    if (raided(v, s, 2)) {
      if (s.task !== 'garrison') v.send({ type: 'garrison', ids: [s.id], targetId: base.id })
      continue
    }
    if (!isFree(s)) continue
    // první loď napřed obhlédne okolí
    const at = s === crew[0] && !raided(v, s, 6) ? unknownWater(v, s) : null
    if (at) {
      v.mem.sea.looked.push(at)
      v.send({ type: 'move', ids: [s.id], tx: at.x, ty: at.y })
      continue
    }
    let best: Vec | null = null
    let bs = Infinity
    for (const f of shoals(v)) {
      const drop = nearestDock(v, f)!
      const score = footprintDist(drop, f.x, f.y) * 2 + dist(s, f) * 0.5 + (taken.get(`${f.x},${f.y}`) ?? 0) * 5
      if (score < bs && !raided(v, f) && !unsafe(v, f)) [best, bs] = [f, score]
    }
    if (!best) continue
    taken.set(`${best.x},${best.y}`, (taken.get(`${best.x},${best.y}`) ?? 0) + 1)
    v.send({ type: 'gather', ids: [s.id], gx: best.x, gy: best.y })
  }
}
