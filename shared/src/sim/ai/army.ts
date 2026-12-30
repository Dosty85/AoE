import { SIM_HZ } from '../../constants'
import { ResourceKind } from '../../types'
import { trainBlock } from '../availability'
import { findPath } from '../pathfinding'
import { canSee, knownById } from '../sight'
import { Entity, Vec, createEntity, entityById, footprintDist, isUnit, isWorker } from '../state'
import { buildingDef, currentKind, defFor, hasUnit, unitDef } from '../stats'
import { nowDef, trainable } from './choice'
import { afloat } from '../water'
import { forecast } from './forecast'
import { Wave, memoryOf } from './memory'
import { den, reachable, terrain, waveLand } from './ground'
import { embark, explores } from './landing'
import { AVOID, slay } from './legends'
import { statsOf, usualArmy } from './recall'
import { FIGHTERS, RESOURCES, WORKERS, isBreaker, isBrute, isCenter, isFighter, isRam, isWall } from './roles'
import { lair, unchecked } from './scout'
import { abroad } from './sea'
import { stalled, supply } from './sources'
import { View, dist, dodges, isFree, middle, once, queued, seconds } from './view'

const GUARD = 9 // jak daleko od budovy už nepřítel ohrožuje základnu
const OUTING = 15 // dál od budov se na nájezdníky a vlky nechodí
export const HALL = 18 // za saní a obrem ani dál od Town Center, než přijde další rozhodnutí, popojdou ještě kousek
const STAGE = 14 // kolik dlaždic před cílem se vlna seřadí
export const CLOSE = 10 // co je takhle blízko vlny, s tím bojuje
export const PATIENCE = 20 // s, jak dlouho se čeká na opozdilce
export const LOSING = -0.35 // odhad, při kterém se opatrný soupeř stáhne
const WINNING = 0.25 // odhad, při kterém opatrný soupeř vyrazí
const TOGETHER = 0.4 // o kolik víc láká soupeř, na kterého jde i spojenec
const NEARBY = 8 // cíl pochodu tak blízko budovy platí za cestu k ní
const RESERVE = 15 // na míň vojáků už suroviny nestačí: šetří se na jeden pořádný útok
export const HOPELESS = 60 // s bez jednotek a bez naděje na další, pak se vzdá
export const LAST_WAIT = 120 // s, jak dlouho se čeká na příznivější poslední útok

/** Nepřátelé, i bez hráče, kteří jsou u mých budov nebo bijí moje lidi. */
export function threats(v: View): Entity[] {
  const mine = [...v.built, ...v.sites]
  return [...v.foes, ...v.wild].filter((f) => {
    if (!isUnit(f.kind) || afloat(f.kind)) return false // na lodě vojsko nedosáhne
    if (isWorker(f) && f.act !== 'fight') return false
    return mine.some((b) => Math.abs(b.x - f.x) < GUARD + b.radius && footprintDist(b, f.x, f.y) < GUARD) || v.workers.some((w) => dist(w, f) < 5)
  })
}

/** Vojsko, které je u některé ze spojencových budov. */
const besiegers = (v: View): Entity[] =>
  v.foes.filter((f) => isFighter(f.kind) && v.friends.some((b) => Math.abs(b.x - f.x) < GUARD + b.radius && footprintDist(b, f.x, f.y) < GUARD))

/** Když je doma klid, jde až polovina volných vojáků na pomoc spojenci. */
export function help(v: View): void {
  if (!v.profile.help || !v.friends.length) return
  const foes = besiegers(v)
  if (!foes.length) return
  const near = foes.sort((a, b) => dist(a, v.home) - dist(b, v.home) || a.id - b.id)[0]
  const men = guards(v).filter((e) => !isRam(e.kind))
  const away = men.filter((e) => e.task === 'attackMove' || e.target !== null).length
  const ready = men.filter(isFree).slice(0, Math.max(0, Math.floor(men.length / 2) - away))
  if (ready.length && reachable(v, near)) v.send({ type: 'attackMove', ids: ids(ready), tx: Math.round(near.x), ty: Math.round(near.y) })
}

export const inWave = (v: View): Set<number> => new Set([...v.mem.waves.flatMap((w) => w.ids), ...(v.mem.sea.voyage?.ids ?? []), ...(v.mem.scout ? [v.mem.scout.id] : []), ...[...v.mem.gifts.values()].flatMap((g) => g.ids)])

/** Vojáci, kteří nejsou ve vlně, na zvědách ani pro dar přírody. */
export function guards(v: View): Entity[] {
  const away = inWave(v)
  return v.army.filter((e) => !away.has(e.id) && !abroad(v, e))
}

export const ids = (es: readonly Entity[]): number[] => es.map((e) => e.id)

/** Kde se vojsko schází: před základnou směrem ke středu mapy. */
export function musterPoint(v: View): Vec {
  const c = (v.state.map.size - 1) / 2
  const d = dist(v.home, { x: c, y: c }) || 1
  const k = Math.min(1, 6 / d)
  return { x: Math.round(v.home.x + (c - v.home.x) * k), y: Math.round(v.home.y + (c - v.home.y) * k) }
}

export const shooters = (v: View, near: Vec): Entity[] =>
  v.built.filter((b) => {
    const range = defFor(v.state, b).attack?.range
    return range !== undefined && footprintDist(b, near.x, near.y) <= range + 2
  })

/** Nejbližší Town Center, bez něj domov. */
export const hall = (v: View, at: Vec): Vec => v.centers.reduce<Vec>((a, b) => (dist(b, at) < dist(a, at) ? b : a), v.centers[0] ?? v.home)

/** Všichni útočníci kolem toho místa. */
export const band = (v: View, near: Vec): Entity[] => [...v.foes.filter((f) => isFighter(f.kind)), ...v.wild.filter((f) => !afloat(f.kind))].filter((f) => dist(f, near) < CLOSE + 4)

/** Ubrání se jim tam tihle obránci? */
export const holds = (v: View, men: readonly Entity[], near: Vec, pack: readonly Entity[]): boolean => forecast(v.state, [...men, ...shooters(v, near)], pack) > -0.2

/** Obrana základny. Vojáci jdou proti nepříteli, a když je silnější, počkají na něj u střílející budovy. */
export function defend(v: View, foes: Entity[]): void {
  const home = guards(v)
  // za saní a obrem se nechodí daleko, ani když odcházejí
  const far = (f: Entity): boolean => isBrute(f.kind) && dist(f, hall(v, f)) > HALL
  const strays = home.filter((e) => v.wild.some((f) => f.id === e.target && far(f)))
  if (strays.length) v.send({ type: 'move', ids: ids(strays), tx: Math.round(v.home.x), ty: Math.round(v.home.y) })
  const close = foes.filter((f) => f.owner >= 0 || (f.kind !== 'giant' && !far(f) && v.built.some((b) => footprintDist(b, f.x, f.y) < OUTING)))
  if (!close.length || !home.length) return
  const near = close.sort((a, b) => dist(a, v.home) - dist(b, v.home) || a.id - b.id)[0]
  const to = !v.profile.careful || holds(v, home, near, band(v, near)) ? near : v.home
  const ready = home.filter((e) => e.target === null && !v.mem.quiet.has(e.id) && (e.task !== 'attackMove' || !e.dest || dist(e.dest, to) > 5) && dist(e, to) > 3)
  if (ready.length) v.send({ type: 'attackMove', ids: ids(ready), tx: Math.round(to.x), ty: Math.round(to.y) })
}

/** Volní vojáci čekají pohromadě. */
export function muster(v: View): void {
  const at = musterPoint(v)
  const lost = guards(v).filter((e) => isFree(e) && !v.mem.quiet.has(e.id) && dist(e, at) > 7)
  if (lost.length) v.send({ type: 'attackMove', ids: ids(lost), tx: at.x, ty: at.y })
}

/** Vystačí suroviny ještě aspoň na `n` vojáků? */
function canRaise(v: View, n: number): boolean {
  // bez vesničanů zbývá jen to, co je ve skladu
  const workers = v.workers.length > 0 || v.centers.some((c) => WORKERS.some((k) => !trainBlock(v.state, c, k)))
  const left = Object.fromEntries(RESOURCES.map((r) => [r, workers ? supply(v, r) : v.player[r]])) as Record<ResourceKind, number>
  return FIGHTERS.some((k) => {
    if (!hasUnit(v.player, k)) return false
    const { cost, trainedAt } = nowDef(v, k)
    const ready = v.built.some((b) => trainable(v, b, [k]).length)
    const first = ready ? {} : buildingDef(v.player, trainedAt).cost
    if (!ready && !workers) return false
    return RESOURCES.every((r) => left[r] >= (cost[r] ?? 0) * n + (first[r] ?? 0))
  })
}

/** Nic nepřibývá a nic se necvičí, takže odhad zásob nesedí. */
const spent = (v: View): boolean => stalled(v) && !queued(v, () => true)

/** Vojáci, které opatrný soupeř ještě neviděl, ale počítá s nimi. */
function unseen(v: View, foe: number, met: number): Entity[] {
  if (!v.profile.careful) return []
  const kind = currentKind(v.player, FIGHTERS[0])
  const { hp } = unitDef(v.player, kind)
  const missing = Math.max(0, usualArmy(v.state) - met)
  return Array.from({ length: missing }, () => Object.assign(createEntity(-1, foe, kind, 0, 0), { hp, maxHp: hp }))
}

/** Jak by dopadl útok na hráče, i s vojáky, které jen tuší. */
export function oddsAgainst(v: View, foe: number, force: Entity[]): number {
  const theirs = [...v.foes, ...v.recalled].filter((f) => f.owner === foe)
  const guns = theirs.filter((f) => !isUnit(f.kind) && statsOf(v.state, f).attack && f.buildLeft <= 0)
  const men = theirs.filter((f) => isFighter(f.kind))
  return forecast(v.state, force, [...men, ...unseen(v, foe, men.length), ...guns])
}

/** Na koho teď jít: nejslabší obrana, při podobné síle ten bližší. */
function pickFoe(v: View, force: Entity[]): { foe: number; odds: number } | null {
  let best: { foe: number; odds: number; score: number } | null = null
  // na koho zrovna jdou spojenci, toho je lepší dorazit společně
  const joint = new Set([...new Set(v.friends.map((b) => b.owner))].flatMap((id) => memoryOf(v.state, id).waves.map((w) => w.foe)))
  for (const foe of new Set(v.foes.map((f) => f.owner))) {
    const goal = mainTarget(v, foe)
    if (!goal) continue
    const odds = oddsAgainst(v, foe, force)
    const score = odds - dist(v.home, goal) / v.state.map.size + (joint.has(foe) ? TOGETHER : 0)
    if (!best || score > best.score) best = { foe, odds, score }
  }
  return best
}

/** Co zbourat: hlavní budovu. Když k ní nevede cesta, tak zeď, pak cokoli, kam se dá dojít. */
export function mainTarget(v: View, foe: number, from: Vec = v.home, land?: Uint16Array): Entity | null {
  const rank = (e: Entity): number => (isCenter(e.kind) && e.buildLeft <= 0 ? 0 : isWall(e.kind) ? 1 : isUnit(e.kind) ? 3 : 2)
  const all = v.foes.filter((f) => f.owner === foe)
  all.sort((a, b) => rank(a) - rank(b) || dist(a, from) - dist(b, from) || a.id - b.id)
  return all.find((f) => reachable(v, f, land)) ?? null
}

/** Vyšle vlnu, když je čas a dost lidí. */
export function launch(v: View): void {
  const { mem, profile, state } = v
  if (seconds(state) < profile.firstAttack || state.tick < mem.nextWave || mem.waves.some((w) => w.lair !== undefined)) return
  if (canRaise(v, 1) && !spent(v)) mem.dry = null
  else mem.dry ??= state.tick
  if (v.apart) return embark(v)
  if (mem.dry !== null) return lastWave(v, mem.dry)
  const force = guards(v)
  const size = Math.min(profile.wave.max, profile.wave.first + profile.wave.growth * mem.sent)
  if (force.length < size) return
  const pick = pickFoe(v, force)
  if (!pick) return
  // opatrně i ten, komu docházejí suroviny: další vojsko už nemusí být z čeho postavit
  const wary = (profile.careful && force.length < profile.wave.max) || !canRaise(v, RESERVE)
  if (wary && pick.odds < WINNING) return
  sendWave(v, profile.all ? force : force.slice(0, size), pick.foe)
}

/** Vojsko už nejde doplnit: jdou všichni i s vesničany, jakmile to vychází, nejpozději po chvíli čekání. */
function lastWave(v: View, since: number): void {
  const all = [...guards(v), ...v.workers]
  // nemá nikoho a nikdo už nepřibude: vzdá se, pokud nehraje i za spojence, ať zápas nestojí
  if (!v.friends.length && !v.workers.length && !v.army.length && v.state.tick - since > HOPELESS * SIM_HZ) return v.send({ type: 'resign', player: v.me })
  const pick = all.length ? pickFoe(v, all) : null
  if (pick && (pick.odds > 0 || v.state.tick - since > LAST_WAIT * SIM_HZ)) sendWave(v, all, pick.foe)
}

function sendWave(v: View, men: Entity[], foe: number): void {
  const { mem, profile, state } = v
  const goal = mainTarget(v, foe)!
  const path = findPath(terrain(v), v.home.x, v.home.y, goal.x, goal.y)
  const lair = den(v)
  // ani u spící saně se nečeká
  const stage = path.slice(0, Math.max(0, path.length - STAGE) + 1).filter((at) => !lair || dist(at, lair) > AVOID).pop() ?? v.home
  mem.waves.push({ ids: ids(men), foe, phase: 'march', stage, since: state.tick })
  mem.sent++
  mem.nextWave = state.tick + profile.waveGap * SIM_HZ
  v.send({ type: 'attackMove', ids: ids(men), tx: stage.x, ty: stage.y })
}

/** Vede rozeslané vlny. */
export function leadWaves(v: View): void {
  for (const w of v.mem.waves) {
    const men = w.ids.map((id) => entityById(v.state, id)).filter((e): e is Entity => !!e && e.owner === v.me)
    w.ids = ids(men)
    if (w.lair !== undefined) slay(v, w, men)
    else if (men.length && !explores(v, w, men)) lead(v, w, men)
  }
  v.mem.waves = v.mem.waves.filter((w) => w.ids.length)
}

export function enter(v: View, w: Wave, phase: Wave['phase']): void {
  w.phase = phase
  w.since = v.state.tick
}

/** Hradbu bourá celá vlna na jednom místě, dokud neudělá díru. */
function breach(v: View, w: Wave, goal: Entity | null): Entity | null {
  if (!goal || !isWall(goal.kind)) {
    w.wall = undefined
    return goal
  }
  const begun = w.wall === undefined ? undefined : knownById(v.state, v.me, w.wall)
  if (begun && begun.hp > 0) return begun
  if (w.wall !== undefined) v.mem.tried = [] // je v ní díra, dá se zkusit projít
  w.wall = goal.id
  return goal
}

/** Není za kým jít: ke všem, o kterých ví, vede jen voda, a nezbývá, kde další hledat. */
export const stranded = (v: View): boolean =>
  once(v, 'stranded', () => !v.apart && !unchecked(v).length && ![...new Set(v.foes.map((f) => f.owner))].some((foe) => mainTarget(v, foe)))

function lead(v: View, w: Wave, men: Entity[]): void {
  const waited = (v.state.tick - w.since) / SIM_HZ
  const at = middle(men)
  if (w.phase === 'retreat') {
    if (dist(at, v.home) < 12 || waited > 60) w.ids = [] // doma se vlna rozpustí mezi obránce
    return
  }
  const goal = breach(v, w, mainTarget(v, w.foe, at, v.apart ? waveLand(v, w, men[0]) : undefined))
  if (!goal) {
    w.ids = []
    return
  }
  const around = v.foes.filter((f) => footprintDist(f, at.x, at.y) < CLOSE)
  const fighters = around.filter((f) => isFighter(f.kind))
  if (v.profile.careful && !v.apart && w.phase === 'assault' && fighters.length && v.mem.dry === null) {
    const guns = around.filter((f) => !isUnit(f.kind) && f.buildLeft <= 0 && statsOf(v.state, f).attack)
    if (forecast(v.state, men, [...fighters, ...guns]) < LOSING) {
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
  if (!isCenter(goal.kind) && !fighters.length && search(v, w, men)) return
  assault(v, men, goal, fighters)
}

/** O hlavní budově ještě neví: jde se podívat tam, kde by mohla stát. Kde to nejde, to si poznamená. */
function search(v: View, w: Wave, men: Entity[]): boolean {
  const at = lair(v, w.foe)
  if (!at) return false
  if (w.search && dist(w.search, at) < 1 && men.every((e) => isFree(e) && !dodges(v, e))) {
    v.mem.tried.push(at)
    w.search = undefined
    return false
  }
  const idle = w.search ? men.filter(isFree) : men
  w.search = { x: at.x, y: at.y }
  if (idle.length) v.send({ type: 'attackMove', ids: ids(idle), tx: at.x, ty: at.y })
  return true
}

/** Napřed vojáci poblíž, pak hlavní budova. Beranidla a kanony se nerozptylují a buší. */
export function assault(v: View, men: Entity[], goal: Entity, fighters: Entity[]): void {
  const ordered = (e: Entity): boolean => e.target === goal.id
  const breakers = men.filter((e) => isBreaker(e.kind) && !ordered(e))
  if (breakers.length && !isUnit(goal.kind)) v.send({ type: 'attack', ids: ids(breakers), targetId: goal.id })
  const troops = men.filter((e) => !isBreaker(e.kind))
  if (fighters.length) {
    // kdo buší do budovy, otočí se proti vojákům
    const busy = troops.filter((e) => {
      const foe = e.target === null ? undefined : knownById(v.state, v.me, e.target)
      return foe ? !isUnit(foe.kind) : e.task !== 'attackMove'
    })
    if (!busy.length) return
    const near = [...fighters].sort((a, b) => dist(a, busy[0]) - dist(b, busy[0]) || a.id - b.id)[0]
    v.send({ type: 'attackMove', ids: ids(busy), tx: Math.round(near.x), ty: Math.round(near.y) })
    return
  }
  const blind = !canSee(v.state, v.me, goal)
  const strays = troops.filter((e) => {
    if (ordered(e)) return false
    // k budově, kterou si jen pamatuje, už jde
    if (blind && e.task === 'attackMove' && e.dest && dist(e.dest, goal) < NEARBY) return false
    const foe = e.target === null ? undefined : knownById(v.state, v.me, e.target)
    // rozdělaný souboj s jednotkou na dosah se dokončí
    return !foe || !isUnit(foe.kind) || dist(e, foe) > 3
  })
  if (strays.length) v.send({ type: 'attack', ids: ids(strays), targetId: goal.id })
}
