import { SIM_HZ } from '../../constants'
import { MERCENARY, NatureKind } from '../../data/nature'
import { PlanStep, goalOf, returnOf } from '../plan'
import { isExplored, seesTile } from '../sight'
import { Entity, Vec, entityById, footprintDist, isDropoff, isWorker } from '../state'
import { isMerchant } from '../wild'
import { guards } from './army'
import { findSite, legends, reachable, terrain, unsafe } from './ground'
import type { Gift } from './memory'
import { noteSite, offering } from './legends'
import { heard, resume, stormy } from './nature'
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
const CREW = 12 // s tolika vesničany už jsou lidi i na důl uprostřed mapy nebo na lov
const AROUND = 2 // dlaždic kolem místa, které musí vidět, než řekne, že tam nic není
const PAUSE = 60 * SIM_HZ // jak dlouho po napadení pro tentýž dar nikdo nejde
const RELIEF = 30 * SIM_HZ // za jak dlouho vyrazí nový zvěd, když ten první šel k meteoritu

/** Je to k cizí základně blíž než k vlastní? Tam se nechodí. */
export const theirs = (v: View, at: Vec): boolean => v.foes.some((f) => isCenter(f.kind) && dist(f, at) < Math.max(RIVAL, dist(v.home, at) * 0.8))

/** Smí si pro to počítač téhle obtížnosti dojít a vyplatí se to? */
export function worthIt(v: View, at: Vec): boolean {
  if ((v.profile.gifts === 'home' && dist(v.home, at) > HOME) || theirs(v, at)) return false
  return !unsafe(v, at) && reachable(v, { ...at, radius: 0 })
}

/** Má dost lidí, aby se někdo mohl vzdálit od základny? Malé vesnici stačí většina toho, co chce mít. */
export const manned = (v: View): boolean => workerCount(v) >= Math.min(CREW, Math.round(v.profile.workers * 0.8))

/** Platí to pro všechny dlaždice kolem místa? */
function around({ state: { map } }: View, at: Vec, test: (x: number, y: number) => boolean): boolean {
  const [cx, cy] = [Math.round(at.x), Math.round(at.y)]
  for (let y = Math.max(0, cy - AROUND); y <= Math.min(map.size - 1, cy + AROUND); y++) {
    for (let x = Math.max(0, cx - AROUND); x <= Math.min(map.size - 1, cx + AROUND); x++) if (dist({ x, y }, { x: cx, y: cy }) <= AROUND && !test(x, y)) return false
  }
  return true
}

const move = ({ x, y }: Vec): PlanStep => ({ type: 'move', tx: Math.round(x), ty: Math.round(y) })

export const giftAt = (kind: Gift['kind'], at: Vec, on: number, until: number): Gift => ({ kind, at, on, half: (on + until) / 2, until, ids: [], back: [], to: null, since: 0, spots: new Map(), again: [], rest: 0, over: false })

export interface Job {
  men: number
  who: 'worker' | 'soldier' | 'any' | 'scout'
  step: PlanStep
}

/** Co se s darem dá zrovna dělat. Null = nic. Co viděl prázdné, to si zapamatuje, ať se tam z mlhy nevrací. */
function jobAt(v: View, g: Gift, id: number): Job | null {
  const { state, me, player, profile } = v
  const { kind, at, half } = g
  if (kind === 'pilgrims') return { men: 1, who: 'any', step: move(at) }
  if (kind === 'altar') return offering(v, g, id)
  if (kind === 'wreck' || kind === 'lair') {
    const piles = state.items.filter((i) => i.kind === 'gold' && dist(i, at) < PILE && seesTile(state, me, Math.round(i.x), Math.round(i.y)))
    if (!piles.length && around(v, at, (x, y) => seesTile(state, me, x, y))) g.over = true
    if (g.over) return null
    return { men: 1, who: 'worker', step: move(piles[0] ?? at) }
  }
  if (kind === 'mercenary') {
    // kdo už jde, ten jde dál, zlato může přijít cestou
    if (profile.trade === 'none' || (player.gold < MERCENARY.price && !g.ids.length)) return null
    const merc = v.seen.find((e) => e.neutral && e.kind === MERCENARY.looks && dist(e, at) < PILE)
    if (!merc && seesTile(state, me, Math.round(at.x), Math.round(at.y))) return null
    const pays = player.gold >= MERCENARY.price || g.ids.some((id) => entityById(state, id)?.task === 'visit')
    return { men: 1, who: 'any', step: merc && pays ? { type: 'visit', targetId: merc.id } : move(at) }
  }
  if (kind === 'meteor') return unexplored(v, g) ? { men: 1, who: 'scout', step: move(at) } : null
  if (kind !== 'merchant' || profile.trade !== 'all') return null
  const man = merchantOf(v, g)
  if (man && !man.carry) g.over = true // okradený už nic neplatí
  // kdo přijde pozdě, ten ho uprostřed nepotká
  if (g.over || (!man && state.tick > half)) return null
  return { men: ESCORT, who: 'soldier', step: man ? { type: 'guard', targetId: man.id } : move(at) }
}

/** Kupec, který k události patří. Kterého si vybral, u toho zůstane, a okradeného bere, jen když jiný jít nemůže. */
function merchantOf(v: View, g: Gift): Entity | undefined {
  const others = [...v.mem.gifts.values()].filter((o) => o !== g && o.kind === 'merchant' && !o.over)
  const men = v.seen.filter((e) => isMerchant(e) && !others.some((o) => o.man === e.id))
  const known = men.find((e) => e.id === g.man)
  const paying = men.filter((e) => e.carry).sort((a, b) => dist(a, g.at) - dist(b, g.at) || a.id - b.id)[0]
  const man = known ?? (g.man === undefined ? (paying ?? (others.length ? undefined : men[0])) : undefined)
  g.man ??= man?.id
  return man
}

/** Stojí meteorit za důl, jen neví, jak to tam vypadá? */
const unexplored = (v: View, g: Gift): boolean =>
  v.state.tick >= g.on && (g.ids.length > 0 || manned(v)) && mineFor(v) !== undefined && !around(v, g.at, (x, y) => isExplored(v.state, v.me, x, y))

/** Nejbližší volní vojáci, a kde stačí kdokoli, tak jinak vesničan od práce. Podívat se jde před ním ještě zvěd. */
function pick(v: View, { men, who }: Job, at: Vec): Entity[] {
  const nearest = (all: Entity[]): Entity[] => all.filter((e) => !dodges(v, e)).sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id).slice(0, men)
  const troops = who === 'worker' ? [] : nearest(guards(v).filter((e) => isFree(e) && !isRam(e.kind)))
  if (troops.length === men) return troops
  const spy = who === 'scout' && v.mem.scout ? entityById(v.state, v.mem.scout.id) : undefined
  if (spy?.owner === v.me && !dodges(v, spy)) {
    v.mem.scout = null
    v.mem.scoutAt = v.state.tick + RELIEF
    return [spy]
  }
  return who === 'soldier' ? [] : nearest(v.workers.filter((w) => w.task !== 'build' && w.task !== 'garrison' && w.target === null))
}

/** Dá rozkaz tomu, kdo ho ještě neplní. False = dál se nedostane. */
function send(v: View, g: Gift, e: Entity, step: PlanStep): boolean {
  if (e.target !== null) return true // zrovna se brání
  if (step.type !== 'move') {
    const now = goalOf(e)
    if (now?.type !== step.type || e.site !== (step as { targetId: number }).targetId) v.send({ ...step, ids: [e.id] })
    return true
  }
  const to = { x: step.tx, y: step.ty }
  if (dist(e, to) <= ARRIVED) return true
  if (g.to && dist(g.to, to) < 1 && !g.again.includes(e.id)) {
    if (!isFree(e) || v.state.tick - g.since < SETTLE) return true
    if (dist(e, to) > CROWDED) return false
  }
  v.send({ ...step, ids: [e.id] })
  return true
}

/** Cestou je někdo napadl: chvíli tam nikdo nepůjde, a po druhém napadení už vůbec. */
export function ambushed({ state }: View, g: Gift): void {
  if (g.rest) g.over = true
  g.rest = state.tick + PAUSE
}

/** Pustí ho zpátky k tomu, co dělal, a základna se o něj zase stará. Kdo zrovna uhýbá blesku, ten počká. */
function release(v: View, g: Gift): void {
  g.ids = g.ids.filter((id) => {
    if (v.mem.dodging.has(id)) return true
    const e = entityById(v.state, id)
    if (!e) return false
    if (isWorker(e)) v.workers.push(e)
    if (g.back.length) resume(v, id, g.back)
    else v.send({ type: 'stop', ids: [id] })
    return false
  })
  g.to = null
  g.again = []
  g.spots.clear()
}

/** Rozešle lidi pro dary a dohlédne na ty, kdo už jdou. Při nebezpečí doma se vojáci vrátí a nikdo nový nevyrazí. */
export function fetchGifts(v: View, foes: readonly Entity[]): void {
  const { mem, state } = v
  const events = heard(v)
  for (const e of events) {
    if (!e.at || !KINDS.has(e.kind)) continue
    const g = mem.gifts.get(e.id)
    if (g) g.at = e.at // meteorit mohl uhnout stavbě
    else mem.gifts.set(e.id, giftAt(e.kind, e.at, e.on, e.until))
  }
  for (const s of legends(v)) noteSite(v, s)
  for (const [id, g] of mem.gifts) {
    // ložisko z meteoritu leží, dokud ho crater neodškrtne
    const lasts = events.some((e) => e.id === id) || (g.kind === 'wreck' && state.tick < g.until + LATER) || (g.kind === 'meteor' && !g.over) || g.kind === 'altar' || g.kind === 'lair'
    const alive = g.ids.filter((i) => entityById(state, i)?.owner === v.me)
    // koho zabil blesk nebo tornádo, toho nikdo nepřepadl
    if (g.ids.some((i) => !alive.includes(i) && !stormy(v, g.spots.get(i)))) ambushed(v, g)
    g.ids = alive
    const busy = foes.length > 0 && (!g.back.length || g.kind === 'altar')
    const job = lasts && !g.over && state.tick >= g.rest && !busy && worthIt(v, g.at) ? jobAt(v, g, id) : null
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
      g.since = state.tick
      g.back = v.workers.includes(men[0]) ? returnOf(men[0]) : []
      v.workers = v.workers.filter((w) => !men.includes(w))
    }
    const { step } = job
    for (const i of g.ids) {
      const e = entityById(state, i)
      if (e) g.spots.set(i, { x: e.x, y: e.y })
    }
    const men = g.ids.filter((i) => !mem.dodging.has(i)).flatMap((i) => entityById(state, i) ?? [])
    // nedojde se tam, v dalším kole se vrátí
    if (!men.map((e) => send(v, g, e, step)).every(Boolean)) g.over = true
    const to = step.type === 'move' ? { x: step.tx, y: step.ty } : null
    if (to && men.length && !(g.to && !g.again.length && dist(g.to, to) < 1)) Object.assign(g, { to, since: state.tick })
    g.again = men.filter((e) => e.target !== null).map((e) => e.id) // až se ubrání, dostane rozkaz znovu
  }
}

const mineFor = (v: View) => campsFor('gold').find((k) => allowed(v, k))

/** Důl u ložiska z meteoritu. Že tam zlato je, ví z ohlášeného místa. */
export function crater(v: View): Wish | null {
  const { mem, state } = v
  const kind = mineFor(v)
  for (const g of mem.gifts.values()) {
    if (g.kind !== 'meteor' || g.over || state.tick < g.on) continue
    const { x, y } = g.at
    const gone = seesTile(state, v.me, Math.floor(x), Math.floor(y)) && !hasGold(v, g.at)
    if (gone || v.built.some((b) => isDropoff(b.kind, 'gold') && footprintDist(b, x, y) < ORE)) {
      g.over = true
      continue
    }
    if (!kind || state.tick < g.rest || !manned(v) || v.sites.some((b) => b.kind === kind) || !worthIt(v, g.at)) continue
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
