import { SIM_HZ } from '../../constants'
import { findPath } from '../pathfinding'
import { Entity, Vec, defOf, entityById, footprintDist, isUnit, isWorker } from '../state'
import { forecast } from './forecast'
import { Wave } from './memory'
import { trainable } from './plan'
import { FIGHTERS, RESOURCES, isCenter, isFighter } from './roles'
import { UNITS } from '../../data/units'
import { sources } from './sources'
import { View, dist, isFree, middle, seconds } from './view'

const GUARD = 9 // jak daleko od budovy už nepřítel ohrožuje základnu
const STAGE = 14 // kolik dlaždic před cílem se vlna seřadí
const CLOSE = 10 // co je takhle blízko vlny, s tím bojuje
const PATIENCE = 20 // s, jak dlouho se čeká na opozdilce
const LOSING = -0.35 // odhad, při kterém se opatrný soupeř stáhne
const WINNING = 0.15 // odhad, při kterém opatrný soupeř vyrazí

/** Nepřátelé, kteří jsou u mých budov nebo bijí moje lidi. */
export function threats(v: View): Entity[] {
  const mine = [...v.built, ...v.sites]
  return v.foes.filter((f) => {
    if (!isUnit(f.kind)) return false
    if (isWorker(f) && f.act !== 'fight') return false
    return mine.some((b) => footprintDist(b, f.x, f.y) < GUARD) || v.workers.some((w) => dist(w, f) < 5)
  })
}

const inWave = (v: View): Set<number> => new Set(v.mem.waves.flatMap((w) => w.ids))

/** Vojáci, kteří nejsou ve vlně. */
export function guards(v: View): Entity[] {
  const away = inWave(v)
  return v.army.filter((e) => !away.has(e.id))
}

const ids = (es: readonly Entity[]): number[] => es.map((e) => e.id)

/** Kde se vojsko schází: před základnou směrem ke středu mapy. */
export function musterPoint(v: View): Vec {
  const c = (v.state.map.size - 1) / 2
  const d = dist(v.home, { x: c, y: c }) || 1
  const k = Math.min(1, 6 / d)
  return { x: Math.round(v.home.x + (c - v.home.x) * k), y: Math.round(v.home.y + (c - v.home.y) * k) }
}

const shooters = (v: View, near: Vec): Entity[] =>
  v.built.filter((b) => {
    const range = defOf(b.kind).attack?.range
    return range !== undefined && footprintDist(b, near.x, near.y) <= range + 2
  })

/** Obrana základny. Vojáci jdou proti nepříteli, a když je silnější, počkají na něj u střílející budovy. */
export function defend(v: View, foes: Entity[]): void {
  const home = guards(v)
  if (!foes.length || !home.length) return
  const near = [...foes].sort((a, b) => dist(a, v.home) - dist(b, v.home) || a.id - b.id)[0]
  const pack = foes.filter((f) => dist(f, near) < CLOSE)
  const brave = !v.profile.careful || forecast([...home, ...shooters(v, near)], pack) > -0.2
  const to = brave ? near : v.home
  const ready = home.filter((e) => e.target === null && (e.task !== 'attackMove' || !e.dest || dist(e.dest, to) > 5) && dist(e, to) > 3)
  if (ready.length) v.send({ type: 'attackMove', ids: ids(ready), tx: Math.round(to.x), ty: Math.round(to.y) })
}

/** Volní vojáci čekají pohromadě. */
export function muster(v: View): void {
  const at = musterPoint(v)
  const lost = guards(v).filter((e) => isFree(e) && dist(e, at) > 7)
  if (lost.length) v.send({ type: 'attackMove', ids: ids(lost), tx: at.x, ty: at.y })
}

/** Už nejde vycvičit nikoho dalšího: suroviny nejsou v zásobě ani na mapě. */
export function exhausted(v: View): boolean {
  return !FIGHTERS.some((k) => {
    const { cost } = UNITS[k]
    if (!v.built.some((b) => trainable(v, b, [k]).length)) return false
    return RESOURCES.every((r) => v.player[r] >= (cost[r] ?? 0) || sources(v, r).length > 0)
  })
}

/** Na koho teď jít: nejslabší obrana, při podobné síle ten bližší. */
function pickFoe(v: View, force: Entity[]): { foe: number; odds: number } | null {
  let best: { foe: number; odds: number; score: number } | null = null
  for (const foe of new Set(v.foes.map((f) => f.owner))) {
    const theirs = v.foes.filter((f) => f.owner === foe)
    const goal = mainTarget(v, foe)
    if (!goal) continue
    const odds = forecast(force, theirs.filter((f) => isFighter(f.kind) || (isUnit(f.kind) ? false : defOf(f.kind).attack && f.buildLeft <= 0)))
    const score = odds - dist(v.home, goal) / v.state.map.size
    if (!best || score > best.score) best = { foe, odds, score }
  }
  return best
}

/** Co zbourat: hlavní budovu, pak ostatní, nakonec poslední jednotky. */
export function mainTarget(v: View, foe: number, from: Vec = v.home): Entity | null {
  const rank = (e: Entity): number => (isCenter(e.kind) ? (e.buildLeft > 0 ? 1 : 0) : isUnit(e.kind) ? 3 : 2)
  const all = v.foes.filter((f) => f.owner === foe)
  return all.sort((a, b) => rank(a) - rank(b) || dist(a, from) - dist(b, from) || a.id - b.id)[0] ?? null
}

/** Vyšle vlnu, když je čas a dost lidí. */
export function launch(v: View): void {
  const { mem, profile, state } = v
  if (seconds(state) < profile.firstAttack || state.tick < mem.nextWave) return
  const force = guards(v)
  const size = Math.min(profile.wave.max, profile.wave.first + profile.wave.growth * mem.sent)
  const last = exhausted(v)
  if (!force.length || (force.length < size && !last)) return
  const pick = pickFoe(v, force)
  if (!pick || (profile.careful && pick.odds < WINNING && force.length < profile.wave.max && !last)) return
  const goal = mainTarget(v, pick.foe)!
  const path = findPath(state.map, v.home.x, v.home.y, goal.x, goal.y)
  const stage = path[Math.max(0, path.length - STAGE)] ?? v.home
  const chosen = profile.all ? force : force.slice(0, size)
  mem.waves.push({ ids: ids(chosen), foe: pick.foe, phase: 'march', stage, since: state.tick })
  mem.sent++
  mem.nextWave = state.tick + profile.waveGap * SIM_HZ
  v.send({ type: 'attackMove', ids: ids(chosen), tx: stage.x, ty: stage.y })
}

/** Vede rozeslané vlny. */
export function leadWaves(v: View): void {
  for (const w of v.mem.waves) {
    const men = w.ids.map((id) => entityById(v.state, id)).filter((e): e is Entity => !!e && e.owner === v.me)
    w.ids = ids(men)
    if (men.length) lead(v, w, men)
  }
  v.mem.waves = v.mem.waves.filter((w) => w.ids.length)
}

function enter(v: View, w: Wave, phase: Wave['phase']): void {
  w.phase = phase
  w.since = v.state.tick
}

function lead(v: View, w: Wave, men: Entity[]): void {
  const waited = (v.state.tick - w.since) / SIM_HZ
  const at = middle(men)
  if (w.phase === 'retreat') {
    if (dist(at, v.home) < 12 || waited > 60) w.ids = [] // doma se vlna rozpustí mezi obránce
    return
  }
  const goal = mainTarget(v, w.foe, at)
  if (!goal) {
    w.ids = []
    return
  }
  const around = v.foes.filter((f) => footprintDist(f, at.x, at.y) < CLOSE)
  const fighters = around.filter((f) => isFighter(f.kind))
  if (v.profile.careful && w.phase === 'assault' && fighters.length && !exhausted(v)) {
    const guns = around.filter((f) => !isUnit(f.kind) && f.buildLeft <= 0 && defOf(f.kind).attack)
    if (forecast(men, [...fighters, ...guns]) < LOSING) {
      enter(v, w, 'retreat')
      const to = musterPoint(v)
      v.send({ type: 'move', ids: w.ids, tx: to.x, ty: to.y })
      return
    }
  }
  if (w.phase === 'march') {
    const late = men.filter((e) => dist(e, w.stage) > 6)
    const arrived = men.length - late.length
    if (arrived >= men.length * 0.8 || (arrived > 0 && waited > PATIENCE * 4)) enter(v, w, 'assault')
    else {
      const stuck = late.filter(isFree)
      if (stuck.length) v.send({ type: 'attackMove', ids: ids(stuck), tx: w.stage.x, ty: w.stage.y })
      if (waited > PATIENCE * 6) enter(v, w, 'assault')
      return
    }
  }
  assault(v, men, goal, fighters)
}

/** Napřed vojáci poblíž, pak hlavní budova. */
function assault(v: View, men: Entity[], goal: Entity, fighters: Entity[]): void {
  if (fighters.length) {
    // kdo buší do budovy, otočí se proti vojákům
    const busy = men.filter((e) => {
      const foe = e.target === null ? undefined : entityById(v.state, e.target)
      return foe ? !isUnit(foe.kind) : e.task !== 'attackMove'
    })
    if (!busy.length) return
    const near = [...fighters].sort((a, b) => dist(a, busy[0]) - dist(b, busy[0]) || a.id - b.id)[0]
    v.send({ type: 'attackMove', ids: ids(busy), tx: Math.round(near.x), ty: Math.round(near.y) })
    return
  }
  const strays = men.filter((e) => {
    if (e.target === goal.id) return false
    const foe = e.target === null ? undefined : entityById(v.state, e.target)
    // rozdělaný souboj s jednotkou na dosah se dokončí
    return !foe || !isUnit(foe.kind) || dist(e, foe) > 3
  })
  if (strays.length) v.send({ type: 'attack', ids: ids(strays), targetId: goal.id })
}

/** Poslední možnost: nikdo už nemá co těžit, do útoku jdou i vesničané. */
export function lastStand(v: View, jobless: Entity[]): void {
  if (!jobless.length || !exhausted(v)) return
  const goal = v.foes.length ? mainTarget(v, v.foes[0].owner) : null
  if (goal) v.send({ type: 'attack', ids: ids(jobless), targetId: goal.id })
}
