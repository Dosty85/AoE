import { SIM_HZ } from '../../constants'
import { MERCENARY, NatureKind } from '../../data/nature'
import { PlanStep, goalOf } from '../plan'
import { seesTile } from '../sight'
import { Entity, Vec, entityById, footprintDist, isDropoff, isWorker } from '../state'
import { isMerchant } from '../wild'
import { guards } from './army'
import { findSite, reachable, terrain, unsafe } from './ground'
import type { Gift } from './memory'
import { heard, resume, returnOf } from './nature'
import { campsFor, isCenter, isRam } from './roles'
import { View, dist, dodges, isFree, workerCount } from './view'
import { Wish, allowed, raise } from './wish'

// Dary přírody: kdo pro ně jde a kdy se vrátí. Kde co je, ví počítač z události jako každý hráč, zbytek musí vidět.

const KINDS: ReadonlySet<NatureKind> = new Set<NatureKind>(['pilgrims', 'wreck', 'mercenary', 'merchant', 'meteor'])
const HOME = 20 // dlaždic od domova, dál to už není u základny
const RIVAL = 14 // blíž k cizímu Town Center se pro nic nechodí
const ESCORT = 2 // kolik vojáků hlídá kupce
const PILE = 8 // tak daleko od vraku ještě leží jeho zlato
const LATER = 180 * SIM_HZ // tak dlouho po konci události si zlato na břehu pamatuje
const ARRIVED = 0.5 // hromádky zlata leží těsně vedle sebe
const CROWDED = 3 // když je na místě plno, stačí stát takhle blízko
const SETTLE = SIM_HZ // kroků, než se pozná, že dál nedojde
const ORE = 4 // tak blízko sklad ložisku stačí
const MINERS = 3
const CREW = 12 // s tolika vesničany už jsou lidi i na důl uprostřed mapy

/** Smí si pro to počítač téhle obtížnosti dojít a vyplatí se to? */
export function worthIt(v: View, at: Vec): boolean {
  const far = dist(v.home, at)
  if (v.profile.gifts === 'home' && far > HOME) return false
  // k cizí základně blíž než k vlastní se nechodí
  if (v.foes.some((f) => isCenter(f.kind) && dist(f, at) < Math.max(RIVAL, far * 0.8))) return false
  return !unsafe(v, at) && reachable(v, { ...at, radius: 0 })
}

const move = ({ x, y }: Vec): PlanStep => ({ type: 'move', tx: Math.round(x), ty: Math.round(y) })

interface Job {
  men: number
  who: 'worker' | 'soldier' | 'any'
  step: PlanStep
}

/** Co se s darem dá zrovna dělat. Null = nic, nebo už nic. */
function jobAt(v: View, { kind, at, half }: Gift): Job | null {
  const { state, me, player, profile } = v
  const sees = seesTile(state, me, Math.round(at.x), Math.round(at.y))
  if (kind === 'pilgrims') return { men: 1, who: 'any', step: move(at) }
  if (kind === 'wreck') {
    const piles = state.items.filter((i) => i.kind === 'gold' && dist(i, at) < PILE && seesTile(state, me, Math.round(i.x), Math.round(i.y)))
    if (!piles.length && sees) return null
    return { men: 1, who: 'worker', step: move(piles[0] ?? at) }
  }
  if (kind === 'mercenary') {
    if (profile.trade === 'none' || player.gold < MERCENARY.price) return null
    const merc = v.seen.find((e) => e.neutral && e.kind === MERCENARY.looks && dist(e, at) < PILE)
    if (!merc && sees) return null
    return { men: 1, who: 'any', step: merc ? { type: 'visit', targetId: merc.id } : move(at) }
  }
  if (kind !== 'merchant' || profile.trade !== 'all') return null
  const man = v.seen.find(isMerchant)
  // okradený už nic neplatí a kdo přijde pozdě, ten ho uprostřed nepotká
  if (man ? !man.carry : state.tick > half) return null
  return { men: ESCORT, who: 'soldier', step: man ? { type: 'guard', targetId: man.id } : move(at) }
}

/** Nejbližší volní vojáci, a kde stačí kdokoli, tak jinak vesničan od práce. */
function pick(v: View, { men, who }: Job, at: Vec): Entity[] {
  const nearest = (all: Entity[]): Entity[] => all.filter((e) => !dodges(v, e)).sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id).slice(0, men)
  const troops = who === 'worker' ? [] : nearest(guards(v).filter((e) => isFree(e) && !isRam(e.kind)))
  if (troops.length === men) return troops
  return who === 'soldier' ? [] : nearest(v.workers.filter((w) => w.task !== 'build' && w.task !== 'garrison' && w.target === null))
}

/** Dá rozkaz tomu, kdo ho ještě neplní. False = dál se nedostane. */
function send(v: View, g: Gift, e: Entity, step: PlanStep): boolean {
  if (step.type !== 'move') {
    const now = goalOf(e)
    if (now?.type !== step.type || e.site !== (step as { targetId: number }).targetId) v.send({ ...step, ids: [e.id] })
    return true
  }
  const to = { x: step.tx, y: step.ty }
  if (dist(e, to) <= ARRIVED || e.target !== null) return true
  if (g.to && dist(g.to, to) < 1) {
    if (!isFree(e) || v.state.tick - g.since < SETTLE) return true
    if (dist(e, to) > CROWDED) return false
  }
  v.send({ ...step, ids: [e.id] })
  return true
}

/** Pustí ho zpátky k tomu, co dělal. Kdo zrovna uhýbá blesku, ten počká. */
function release(v: View, g: Gift): void {
  g.ids = g.ids.filter((id) => {
    if (v.mem.dodging.has(id)) return true
    if (g.back.length) resume(v, id, g.back)
    else v.send({ type: 'stop', ids: [id] })
    return false
  })
  g.to = null
}

/** Rozešle lidi pro dary a dohlédne na ty, kdo už jdou. Při nebezpečí doma se vojáci vrátí a nikdo nový nevyrazí. */
export function fetchGifts(v: View, foes: readonly Entity[]): void {
  const { mem, state } = v
  const events = heard(v)
  for (const e of events) {
    if (!e.at || !KINDS.has(e.kind)) continue
    const g = mem.gifts.get(e.id)
    if (g) g.at = e.at // meteorit mohl uhnout stavbě
    else mem.gifts.set(e.id, { kind: e.kind, at: e.at, on: e.on, half: (e.on + e.until) / 2, until: e.until, ids: [], back: [], to: null, since: 0, lost: false })
  }
  for (const [id, g] of mem.gifts) {
    if (g.kind === 'meteor') continue // o ten se stará crater
    const lasts = events.some((e) => e.id === id) || (g.kind === 'wreck' && state.tick < g.until + LATER)
    g.ids = g.ids.filter((i) => entityById(state, i)?.owner === v.me)
    const busy = foes.length > 0 && !g.back.length
    const job = lasts && !g.lost && !busy && worthIt(v, g.at) ? jobAt(v, g) : null
    if (!job) {
      release(v, g)
      if (!lasts && !g.ids.length) mem.gifts.delete(id)
      continue
    }
    if (g.ids.length < job.men) {
      if (g.ids.length) release(v, g)
      const men = foes.length ? [] : pick(v, job, g.at)
      if (men.length < job.men || g.ids.length) continue
      g.ids = men.map((e) => e.id)
      g.back = isWorker(men[0]) ? returnOf(men[0]) : []
      v.workers = v.workers.filter((w) => !men.includes(w))
    }
    const { step } = job
    const men = g.ids.filter((i) => !mem.dodging.has(i)).map((i) => entityById(state, i)!)
    g.lost = !men.map((e) => send(v, g, e, step)).every(Boolean)
    const to = step.type === 'move' ? { x: step.tx, y: step.ty } : null
    if (to && men.length && !(g.to && dist(g.to, to) < 1)) Object.assign(g, { to, since: state.tick })
  }
}

/** Důl u ložiska z meteoritu. Že tam zlato je, ví z ohlášeného místa. */
export function crater(v: View): Wish | null {
  const { mem, state } = v
  if (v.profile.gifts !== 'map') return null
  const kind = campsFor('gold').find((k) => allowed(v, k))
  for (const [id, g] of mem.gifts) {
    if (g.kind !== 'meteor' || state.tick < g.on) continue
    const { x, y } = g.at
    const gone = seesTile(state, v.me, Math.floor(x), Math.floor(y)) && !hasGold(v, g.at)
    if (gone || v.built.some((b) => isDropoff(b.kind, 'gold') && footprintDist(b, x, y) < ORE)) {
      mem.gifts.delete(id)
      continue
    }
    if (!kind || workerCount(v) < CREW || v.sites.some((b) => b.kind === kind) || !worthIt(v, g.at)) continue
    return raise(v, kind, MINERS, () => findSite(v, kind, g.at, ORE, true), { calm: true })
  }
  return null
}

function hasGold(v: View, at: Vec): boolean {
  const { size, tiles } = terrain(v)
  return tiles.some((t, i) => t.resource === 'gold' && dist({ x: i % size, y: Math.floor(i / size) }, at) < 2)
}

/** Kde leží velryba, pro kterou se vyplatí jít. */
export const beached = (v: View): Vec[] => heard(v).flatMap((e) => (e.kind === 'whale' && e.at && worthIt(v, e.at) ? [e.at] : []))
