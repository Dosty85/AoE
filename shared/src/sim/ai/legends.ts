import { SIM_HZ } from '../../constants'
import { ALTAR, Gift as Goods, LAIR } from '../../data/nature'
import { UNITS } from '../../data/units'
import { blessing } from '../legends/altar'
import type { SeenSite } from '../legends/sites'
import { findPath } from '../pathfinding'
import { Entity, Vec, createEntity, entityById, isUnit } from '../state'
import type { Command } from '../step'
import { visitBlock } from '../visit'
import { CLOSE, LOSING, PATIENCE, assault, enter, guards, ids, musterPoint } from './army'
import { forecast } from './forecast'
import { Job, giftAt, manned, theirs } from './gifts'
import { covered, den, reachable, stirs, terrain } from './ground'
import { flight } from './hunting'
import type { Gift, Wave } from './memory'
import { heard } from './nature'
import { isBreaker, isFighter } from './roles'
import { View, dist, isFree, middle, workerCount } from './view'
import { flee } from './villagers'

// Legendární místa: komu a kdy obětovat a kdy jít na saň. Koně, meč a kameny nechává být.

const SPARE = 2 // kolikrát víc, než stojí oběť, musí mít
const LATE = 120 * SIM_HZ // za jak dlouho nosič svou cestu vzdá
const HANDS = 25 // s kolika vesničany se vrátí jídlo za rychlejší práci
const RUINS = 1 // kolik zdraví budovám dohromady chybí, než prosí za ně, 1 = celá jedna
const WOUNDS = 5 // totéž u vojáků
const REST = 5 * 60 * SIM_HZ // jak dlouho po neúspěchu na saň nejde
const SURE = 0.4 // odhad boje, při kterém na ni vyrazí
const STAY = 5 // kolik vojáků zůstane doma
const HOME = 14 // kdo je dál od domova, na toho se nečeká
const STAGE = 8 // jak daleko od saně se vojsko sejde
const GROUP = 4 // menší skupina projde kolem ní dřív, než se vzbudí
const ASIDE = 4 // a tady už stát i bojovat může
export const AVOID = 6 // takhle daleko ji vojsko obchází

// ---- obětiště a zlato po sani ----

/** Zařadí mezi dary obětiště a prázdnou jeskyni. Kolikrát už obětoval, pozná podle vlastního požehnání. */
export function noteSite(v: View, { id, kind, x, y, taken }: SeenSite): void {
  const { mem, profile, state } = v
  if (kind === 'altar') {
    const now = blessing(state, v.me) !== null
    if (now && !mem.blest) mem.offered++
    mem.blest = now
  }
  const wants = kind === 'altar' ? profile.offerings > 0 : kind === 'lair' && taken && profile.dragon > 0
  if (wants && !mem.gifts.has(id)) mem.gifts.set(id, giftAt(kind as Gift['kind'], { x, y }, state.tick, Infinity))
}

const missing = (all: readonly Entity[]): number => all.reduce((n, e) => n + 1 - e.hp / e.maxHp, 0)

/** O co teď boha požádat. */
function plea(v: View): Goods {
  if (missing(v.built) >= RUINS) return 'wood'
  return missing(v.army.filter((e) => isUnit(e.kind) && UNITS[e.kind].healable)) >= WOUNDS ? 'gold' : 'food'
}

/** Oběť přinese vesničan, jen v klidu a jen z přebytku. */
export function offering(v: View, g: Gift, site: number): Job | null {
  const { mem, state, me } = v
  if (mem.blest || mem.offered >= v.profile.offerings || mem.waves.length || mem.sea.voyage) return null
  if (!g.ids.length) {
    g.goods = plea(v)
    if (g.goods === 'food' && workerCount(v) < HANDS) return null
    if (!manned(v) || v.player[g.goods] < SPARE * ALTAR.price[g.goods]) return null
  } else if (state.tick - g.since > LATE) g.over = true
  if (g.over || visitBlock(state, me, site, g.goods) !== null) return null
  return { men: 1, who: 'worker', step: { type: 'visit', targetId: site, gift: g.goods } }
}

// ---- saň ----

/** Saň, jak s ní počítá, když na ni nevidí. */
function sanAt(v: View, { x, y }: Vec): Entity {
  const { hp } = UNITS.san
  return v.seen.find((e) => e.kind === 'san') ?? Object.assign(createEntity(-1, -1, 'san', x, y), { hp, maxHp: hp })
}

/** Chodí obr, nebo se blíží? To o něm ví každý. Dokud se neztratí, saň nejde vzbudit ani zranit. */
const giantAbout = (v: View): boolean => !!den(v)?.numb || heard(v).some((e) => e.kind === 'giant') || v.wild.some((e) => e.kind === 'giant')

/** Odvede od jeskyně vesničany, které k ní zavedla práce, a než na saň půjde vojsko nebo když je vzhůru, i ty opodál. */
export function clearDen(v: View): void {
  const lair = den(v)
  if (!lair) return
  const fray = v.mem.waves.some((w) => w.lair !== undefined) || v.wild.some((e) => e.kind === 'san')
  for (const w of v.workers) {
    // kdo kolem spící jen jde, ten ji nevzbudí
    if (w.task === 'garrison' || (!fray && w.task !== 'gather' && !isFree(w))) continue
    const prey = w.task === 'gather' && w.gather?.animal !== undefined ? v.seen.find((e) => e.id === w.gather!.animal) : undefined
    const at = prey ?? (w.task === 'gather' && w.gather ? { x: w.gather.gx, y: w.gather.gy } : w)
    if (stirs(v, at, 0, prey && flight(prey))) flee(v, w, lair)
  }
}

/** Nejbližší místo, odkud ji nikdo nevzbudí. */
function aside(v: View, lair: Vec, at: Vec): Vec {
  const from = dist(at, lair) > 0.1 ? at : v.home
  const k = ASIDE / dist(from, lair)
  return { x: Math.round(lair.x + (from.x - lair.x) * k), y: Math.round(lair.y + (from.y - lair.y) * k) }
}

/** Kdo se u spící saně bije nebo zastavil, ten od ní poodejde dřív, než se vzbudí. */
export function stepAside(v: View): void {
  const lair = den(v)
  if (!lair || lair.numb || v.wild.some((e) => e.kind === 'san')) return
  const hunters = v.mem.waves.flatMap((w) => (w.lair === undefined ? [] : w.ids))
  const chasing = v.workers.filter((e) => e.target !== null)
  for (const e of [...v.army, ...chasing]) {
    if (dist(e, lair) > LAIR.near + 0.5 || hunters.includes(e.id) || (e.target === null && e.path.length)) continue
    const to = aside(v, lair, e)
    v.send({ type: 'move', ids: [e.id], tx: to.x, ty: to.y })
  }
}

/** Vyšle vojsko na spící saň, když je klid, dost lidí a vychází to. Když mezitím někdo napadne základnu, ještě ho cestou otočí. */
export function seekLair(v: View, foes: readonly Entity[]): void {
  const { mem, profile, state } = v
  const out = mem.waves.find((w) => w.lair !== undefined)
  if (out?.phase === 'march' && foes.length * 4 > guards(v).length) {
    mem.waves = mem.waves.filter((w) => w !== out)
    mem.lairAt = 0
    return
  }
  const lair = profile.dragon ? den(v) : undefined
  if (!lair || foes.length || mem.waves.length || state.tick < mem.lairAt || giantAbout(v)) return
  const men = guards(v).filter((e) => !isBreaker(e.kind) && dist(e, v.home) < HOME && !mem.dodging.has(e.id))
  if (men.length < profile.dragon || v.wild.some((e) => e.kind === 'san')) return
  if (theirs(v, lair) || covered(state, v.foes, lair) || !reachable(v, { ...lair, radius: 0 })) return
  // doma zůstanou ti nejvíc zranění
  const team = men.sort((a, b) => b.hp / b.maxHp - a.hp / a.maxHp || a.id - b.id).slice(0, men.length - STAY)
  if (forecast(state, team, [sanAt(v, lair)]) < SURE) return
  const stage = findPath(terrain(v), v.home.x, v.home.y, lair.x, lair.y).filter((at) => dist(at, lair) >= STAGE).pop()
  if (!stage) return
  mem.waves.push({ ids: ids(team), foe: -1, phase: 'march', stage, since: state.tick, lair: lair.id })
  v.send({ type: 'attackMove', ids: ids(team), tx: stage.x, ty: stage.y })
}

/** Vede vojsko na saň: sejde se, zaútočí naráz, a když prohrává, stáhne se. */
export function slay(v: View, w: Wave, men: Entity[]): void {
  const { mem, state } = v
  const lair = den(v)
  if (!lair) {
    w.ids = [] // je po ní
    return
  }
  mem.lairAt = state.tick + REST // platí, jen když se to nepovede
  if (!men.length) return
  if (giantAbout(v)) {
    mem.lairAt = state.tick + LATE
    w.ids = []
    return
  }
  const waited = state.tick - w.since
  const at = middle(men)
  if (w.phase === 'retreat') {
    if (dist(at, v.home) < HOME || waited > PATIENCE * 3 * SIM_HZ) w.ids = []
    return
  }
  const san = sanAt(v, lair)
  const awake = v.wild.includes(san)
  const fighters = v.foes.filter((f) => isFighter(f.kind) && dist(f, at) < CLOSE)
  const pack = w.phase === 'assault' || awake ? [san, ...fighters] : fighters
  if (forecast(state, men, pack) < LOSING) {
    enter(v, w, 'retreat')
    const to = musterPoint(v)
    v.send({ type: 'move', ids: w.ids, tx: to.x, ty: to.y })
    return
  }
  if (w.phase === 'march') {
    const here = men.filter((e) => dist(e, w.stage) <= 6)
    if (here.length < men.length * 0.8) {
      const stuck = men.filter((e) => !here.includes(e) && isFree(e))
      if (stuck.length) v.send({ type: 'attackMove', ids: ids(stuck), tx: w.stage.x, ty: w.stage.y })
      if (waited > PATIENCE * 6 * SIM_HZ) w.ids = []
      return
    }
    // počká, až vesničané odejdou
    if (waited < PATIENCE * 2 * SIM_HZ && v.workers.some((e) => stirs(v, e))) return
    enter(v, w, 'assault')
  } else if (!v.seen.includes(san) && waited > PATIENCE * 6 * SIM_HZ) {
    w.ids = [] // není doma
    return
  }
  if (v.seen.includes(san)) return assault(v, men, san, fighters)
  const idle = men.filter(isFree)
  if (idle.length) v.send({ type: 'attackMove', ids: ids(idle), tx: lair.x, ty: lair.y })
}

/** Skupinu, která by šla těsně kolem spící saně, pošle obloukem, a k ní samé nikoho. */
export function tiptoe(v: View): (cmd: Command) => void {
  const { send, state } = v
  return (cmd) => {
    const lair = den(v)
    if (!lair || (cmd.type !== 'move' && cmd.type !== 'attackMove') || v.mem.waves.some((w) => w.lair !== undefined && w.ids.includes(cmd.ids[0]))) return send(cmd)
    if (dist({ x: cmd.tx, y: cmd.ty }, lair) < ASIDE - 1) {
      const to = aside(v, lair, { x: cmd.tx, y: cmd.ty })
      return send({ ...cmd, tx: to.x, ty: to.y })
    }
    if (cmd.queue || cmd.ids.length < GROUP) return send(cmd)
    const men = cmd.ids.map((id) => entityById(state, id)).filter((e): e is Entity => !!e)
    const via = men.length ? detour(v, men, { x: cmd.tx, y: cmd.ty }, lair) : null
    if (!via) return send(cmd)
    send({ ...cmd, tx: via.x, ty: via.y })
    send({ ...cmd, queue: true })
  }
}

/** Kudy jeskyni obejít. Null = nevede kolem ní cesta, nebo to jinak nejde. */
function detour(v: View, men: readonly Entity[], to: Vec, lair: Vec): Vec | null {
  const nearest = <T extends Vec>(all: readonly T[], at: Vec): T => all.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a))
  // jde ten uprostřed a ten, kdo to má k ní nejblíž
  const from = [nearest(men, middle(men)), nearest(men, lair)]
  if (dist(from[1], lair) < AVOID || dist(to, lair) < AVOID) return null
  const ground = terrain(v)
  const start = from.find((e) => findPath(ground, e.x, e.y, to.x, to.y).some((at) => dist(at, lair) < AVOID - 1))
  if (!start) return null
  const { size } = ground
  const tiles = ground.tiles.map((t, i) => (dist({ x: i % size, y: Math.floor(i / size) }, lair) < AVOID ? { ...t, blocked: true } : t))
  const path = findPath({ ...ground, tiles }, start.x, start.y, to.x, to.y)
  const end = path[path.length - 1]
  if (!end || dist(end, to) > 2) return null
  const arc = path.filter((at) => dist(at, lair) < AVOID + 1.5)
  return arc[Math.floor(arc.length / 2)] ?? nearest(path, lair)
}
