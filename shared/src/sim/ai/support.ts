import { SIM_HZ } from '../../constants'
import { BuildingKind } from '../../data/buildings'
import { UNITS, UNIT_KINDS, UnitKind } from '../../data/units'
import { Difficulty } from '../../match'
import { trainBlock } from '../availability'
import { convertible, isMonk } from '../monk'
import { canSee } from '../sight'
import { Entity, Vec, entityById, footprintDist, isUnit } from '../state'
import { defFor } from '../stats'
import { musterPoint } from './army'
import { nowDef } from './choice'
import { findSite } from './ground'
import { isFighter, total } from './roles'
import { abroad } from './sea'
import { View, dist, isFree, middle, once, queued, workerCount } from './view'
import { Wish, allowed, raise } from './wish'

// Mniši a věže: k vojsku přidají léčení, přetahování a pevný bod tam, kde už někdo útočil.

const SUPPORT: Record<Difficulty, { monks: number; towers: number }> = {
  beginner: { monks: 0, towers: 0 },
  easy: { monks: 0, towers: 0 },
  medium: { monks: 1, towers: 0 },
  hard: { monks: 3, towers: 2 },
}

const MONK: UnitKind = UNIT_KINDS.find((k) => UNITS[k].classes.includes('monk'))!
const SPARE = 250 // zlata, ze kterého už mnich nechybí vojsku
const DEAR = 110 // od téhle ceny stojí jednotka za přetažení
const EYE = 11 // jak daleko od mnicha se hledá koho přetáhnout
const CARE = 10 // a koho léčit
const SCARED = 3.5 // blíž nepřítele nepustí
const BEHIND = 4 // tak blízko vojska se drží
const TROOP = 8 // s menším vojskem mnichy nechce

const TOWER: BuildingKind = 'watchTower'
const REACH = 6 // jak daleko od napadeného místa smí věž stát
const SPREAD = 8 // blíž u sebe dvě věže nemají smysl
const FRESH = 240 * SIM_HZ // kroků, po které se místo počítá za ohrožené

export const monks = (v: View): Entity[] => once(v, 'monks', () => v.seen.filter((e) => e.owner === v.me && isUnit(e.kind) && isMonk(e)))

/** Klášter a pár mnichů, když je z čeho. */
export function clergy(v: View): Wish | null {
  const { monks: most } = SUPPORT[v.level]
  if (!most || v.army.length < TROOP || v.player.gold < SPARE) return null
  const home = UNITS[MONK].trainedAt
  const at = v.built.find((b) => b.kind === home)
  if (!at) return allowed(v, home) && !v.sites.some((s) => s.kind === home) ? raise(v, home, 3, () => findSite(v, home, v.home, 14), { calm: true, late: true }) : null
  if (at.queue.length || monks(v).length + queued(v, (k) => k === MONK) >= most) return null
  const block = trainBlock(v.state, at, MONK)
  if (block && block.why !== 'resources') return null
  const run = (): boolean => {
    v.send({ type: 'train', buildingId: at.id, unit: MONK })
    return true
  }
  return { cost: nowDef(v, MONK).cost, run, late: true }
}

/** Mniši přetahují drahé jednotky, léčí a jinak se drží za vojskem. */
export function bless(v: View): void {
  const all = monks(v)
  if (!all.length) return
  const taken = new Set(all.map((m) => m.target))
  const enemies = v.foes.filter((f) => isFighter(f.kind))
  const aboard = new Set(v.mem.sea.voyage?.ids)
  for (const m of all) {
    if (aboard.has(m.id) || m.task === 'garrison' || m.task === 'relic' || m.relics) continue
    const close = enemies.some((f) => dist(f, m) < SCARED && (defFor(v.state, f).attack?.range ?? 0) < 2)
    if (close && !v.army.some((a) => dist(a, m) < SCARED)) {
      const to = abroad(v, m) ? away(v, m, enemies) : v.home
      if (!m.path.length || m.target !== null) v.send({ type: 'move', ids: [m.id], tx: Math.round(to.x), ty: Math.round(to.y) })
      continue
    }
    const busy = m.target === null ? undefined : entityById(v.state, m.target)
    if (busy && busy.owner !== v.me) continue // už přemlouvá
    const prey = m.atkCd > 0 ? undefined : nearest(m, enemies.filter((f) => !taken.has(f.id) && convertible(f) && total(defFor(v.state, f).cost) >= DEAR && canSee(v.state, v.me, f)), EYE)
    if (prey) {
      taken.add(prey.id)
      v.send({ type: 'attack', ids: [m.id], targetId: prey.id })
      continue
    }
    if (busy) continue
    const hurt = nearest(m, v.army.filter((a) => UNITS[a.kind as UnitKind].healable && a.hp < a.maxHp * 0.8 && abroad(v, a) === abroad(v, m)), CARE)
    const camp = post(v, m)
    if (hurt) v.send({ type: 'assist', ids: [m.id], buildingId: hurt.id })
    else if (isFree(m) && dist(m, camp) > BEHIND + 2) v.send({ type: 'move', ids: [m.id], tx: Math.round(camp.x), ty: Math.round(camp.y) })
  }
}

const nearest = (from: Entity, list: readonly Entity[], reach: number): Entity | undefined =>
  list.reduce<Entity | undefined>((a, b) => (dist(b, from) < (a ? dist(a, from) : reach) ? b : a), undefined)

/** Z cizího ostrova domů neuteče, tak aspoň od nejbližšího nepřítele. */
function away(v: View, m: Entity, enemies: readonly Entity[]): Vec {
  const foe = nearest(m, enemies, SCARED)!
  const d = dist(m, foe) || 1
  const last = v.state.map.size - 1
  const at = (x: number): number => Math.max(0, Math.min(last, x))
  return { x: at(m.x + ((m.x - foe.x) / d) * 6), y: at(m.y + ((m.y - foe.y) / d) * 6) }
}

/** Kde mnich čeká: za největší vlnou, na kterou dojde, jinak u vojska doma. Na cizím ostrově bez vlny počká na loď. */
function post(v: View, m: Entity): Vec {
  const out = abroad(v, m)
  const crew = (ids: readonly number[]): Entity[] => v.army.filter((e) => ids.includes(e.id) && abroad(v, e) === out)
  const men = v.mem.waves.map((w) => crew(w.ids)).sort((a, b) => b.length - a.length)[0] ?? []
  if (!men.length) return out ? m : musterPoint(v)
  const at = middle(men)
  if (out) return at // směr k domovu vede do moře
  const d = dist(at, v.home) || 1
  const k = Math.max(0, d - BEHIND) / d
  return { x: v.home.x + (at.x - v.home.x) * k, y: v.home.y + (at.y - v.home.y) * k }
}

/** Zapamatuje si, kde na základnu někdo útočil. */
export function noteAttack(v: View, foes: readonly Entity[]): void {
  const { mem, state } = v
  const men = foes.filter((f) => isFighter(f.kind))
  if (men.length < 2 || !SUPPORT[v.level].towers) return
  const at = middle(men)
  const near = v.built.reduce<Entity | null>((a, b) => (a && footprintDist(a, at.x, at.y) <= footprintDist(b, at.x, at.y) ? a : b), null)
  if (!near) return
  mem.attacked = mem.attacked.filter((a) => state.tick - a.tick < FRESH && dist(a, near) > SPREAD)
  mem.attacked.push({ x: near.x, y: near.y, tick: state.tick })
}

/** Věž u místa, kde už se bojovalo. */
export function tower(v: View): Wish | null {
  const towers = [...v.built, ...v.sites].filter((b) => !isUnit(b.kind) && defFor(v.state, b).classes.includes('stoneDefense'))
  if (towers.length >= SUPPORT[v.level].towers || v.sites.some((s) => towers.includes(s)) || workerCount(v) < v.profile.armyAt || !allowed(v, TOWER)) return null
  const spot = v.mem.attacked.find((a) => v.state.tick - a.tick < FRESH && !towers.some((t) => dist(t, a) < SPREAD))
  return spot ? raise(v, TOWER, 3, () => findSite(v, TOWER, spot, REACH), { calm: true, late: true }) : null
}
