import { SIM_HZ } from '../../constants'
import { CAPS } from '../../data/nature'
import { Entity, Vec, entityById, footprintDist, isUnit } from '../state'
import { HALL, guards, band, hall, holds, ids, shooters } from './army'
import { afloat } from '../water'
import { forecast } from './forecast'
import { heard } from './nature'
import { isBrute, isRam } from './roles'
import { View, dist, dodges, once } from './view'

// Obr: vojsko na něj jde společně, nebo vůbec. K Town Center nedojde a po pár obětech odejde sám.

const PACK = 7 // kdo je takhle blízko Town Center nebo se už s ním bije, ten jde hned
const NEAR = 14 // z takové dálky by se do něj voják pustil sám
const BEHIND = 3 // kde se před ním čeká, měřeno od Town Center na druhou stranu
const CLEAR = 6 // blíž k němu se ani za nájezdníkem nechodí
const APART = 9 // odtud se na něj obranný postoj už nechytí
const LATELY = 5 * SIM_HZ // tak dlouho po ráně platí, že útok trvá
const REACH = 8 // z takové dálky mohla rána přijít
const STARTED = 1.5 // kolikrát víc padlých snese, když už se bojuje

const giantOf = (v: View): Entity | undefined => v.wild.find((e) => e.kind === 'giant')

/** Kde řádí obr, i když na něj nevidí. Když odchází, už nikomu neublíží. */
export const menace = (v: View): Vec | null => heard(v).find((e) => e.kind === 'giant' && e.on <= v.state.tick)?.at ?? null

const nearest = (at: Vec, all: readonly Entity[]): Entity => all.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a))

const health = (es: readonly Entity[]): number => es.reduce((n, e) => n + e.hp, 0)

/** Kolik vojáků asi zabije, než padne. Nekonečno = nepadne. */
export function toll(v: View, men: readonly Entity[], guns: readonly Entity[], giant: Entity): number {
  const left = men.length ? forecast(v.state, [...men, ...guns], [giant]) : -1
  return left > 0 ? (1 - left) * (health(men) + health(guns)) * (men.length / health(men)) : Infinity
}

/** Kdo nemá, ať se do něj sám nepouští, a ostatní zase smí. Při nájezdu se brání, kdo je od obra dost daleko. */
function hush(v: View, men: readonly Entity[], calm: (e: Entity) => boolean = () => false): void {
  const { quiet } = v.mem
  if (!quiet.size && !men.length) return
  // kdo zrovna uhýbá nebo je schovaný, k tomu rozkaz nedojde, dostane ho později
  const heeds = new Set(ids(v.army.filter((e) => !dodges(v, e))))
  const inside = once(v, 'inside', () => new Set(v.state.entities.flatMap((e) => (e.owner === v.me ? ids(e.garrison) : []))))
  const next = new Map([...quiet].filter(([id]) => !heeds.has(id) && (inside.has(id) || entityById(v.state, id))))
  for (const e of men) next.set(e.id, calm(e) ? 'defensive' : 'passive')
  for (const stance of ['aggressive', 'defensive', 'passive'] as const) {
    const set = v.army.filter((e) => (quiet.get(e.id) ?? 'aggressive') !== stance && (next.get(e.id) ?? 'aggressive') === stance)
    if (set.length) v.send({ type: 'stance', ids: ids(set), stance })
  }
  v.mem.quiet = next
}

/** Kdo opravdu útočí: bije se, nebo jeho hráč nedávno někoho poblíž zranil. Zvěd, který jen kouká, ne. */
function raiders(v: View, foes: readonly Entity[]): Entity[] {
  const hurt = [...v.army, ...v.workers, ...v.built].filter((e) => e.hurtBy >= 0 && v.state.tick - e.hurtAt < LATELY)
  return foes.filter((f) => f.act === 'fight' || hurt.some((e) => e.hurtBy === f.owner && footprintDist(e, f.x, f.y) < REACH))
}

/** Vede rovná cesta od vojáka k cíli celá dost daleko od obra? */
function clear(giant: Vec, from: Vec, to: Vec): boolean {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const k = Math.max(0, Math.min(1, ((giant.x - from.x) * dx + (giant.y - from.y) * dy) / (dx * dx + dy * dy || 1)))
  return dist(giant, { x: from.x + dx * k, y: from.y + dy * k }) >= CLEAR
}

/** Na nájezdníky jde vojsko na rozkaz a ne kolem obra. Vrací, kdo se bije, ostatní se před obrem schovají. */
function repel(v: View, men: readonly Entity[], foes: readonly Entity[], at: Vec, giant: Vec): Set<Entity> {
  const busy = new Set<Entity>()
  const strike = (all: readonly Entity[], preys: (e: Entity) => readonly Entity[]): void => {
    const orders = new Map<Entity, Entity[]>()
    for (const e of all) {
      const prey = busy.has(e) ? [] : preys(e).filter((f) => clear(giant, e, f))
      if (!prey.length) continue
      busy.add(e)
      if (prey.some((f) => f.id === e.target)) continue
      const f = nearest(e, prey)
      orders.set(f, [...(orders.get(f) ?? []), e])
    }
    for (const [f, es] of orders) v.send({ type: 'attack', ids: ids(es), targetId: f.id })
  }
  if (foes.length) {
    const able = men.filter((e) => foes.some((f) => clear(giant, e, f)))
    const open = foes.filter((f) => able.some((e) => clear(giant, e, f)))
    const near = open.length ? nearest(v.home, open) : null
    // na silnější si počkají u Town Center
    const go = near && holds(v, able, near, band(v, near).filter((f) => !isBrute(f.kind)))
    strike(able, () => (go ? foes : foes.filter((f) => dist(f, at) < PACK)))
  }
  // koho někdo bije, ten se brání vždycky
  const now = v.state.tick
  strike(men.filter((e) => e.hurtBy >= 0 && now - e.hurtAt < LATELY), (e) => v.foes.filter((f) => f.owner === e.hurtBy && isUnit(f.kind) && !afloat(f.kind) && dist(f, e) < REACH))
  return busy
}

/** Obrana před obrem. Když ho vojsko i s věžemi nestihne skolit dřív, než se nasytí, vyhne se mu. */
export function fendOff(v: View, foes: readonly Entity[]): void {
  const giant = giantOf(v)
  const men = guards(v).filter((e) => !isRam(e.kind) && !dodges(v, e))
  if (!giant) return hush(v, [])
  // když útočí i někdo jiný, brání se jako jindy, pár otravů počká
  const others = foes.filter((f) => !isBrute(f.kind))
  const raided = others.length * 4 > men.length || raiders(v, others).length > 0
  const at = hall(v, giant)
  const fights = (e: Entity): boolean => e.target === giant.id
  const pack = men.filter((e) => fights(e) || dist(e, at) < PACK || dist(e, giant) < PACK)
  const most = CAPS.giant!.units * (men.some(fights) ? STARTED : 1)
  const brave = !menace(v) || toll(v, pack, shooters(v, giant), giant) < most
  if (raided && brave) return hush(v, [])
  const busy = brave ? new Set<Entity>() : repel(v, men, raided ? others : [], at, giant)
  const d = dist(giant, at) || 1
  const to = { x: Math.round(at.x + ((at.x - giant.x) / d) * BEHIND), y: Math.round(at.y + ((at.y - giant.y) / d) * BEHIND) }
  const home = foes.includes(giant) && d <= HALL
  const go = brave && home
  // u Town Center se sejdou všichni, a až jich bude dost, vyrazí
  const away = men.filter((e) => (go ? !pack.includes(e) : !brave && !busy.has(e) && (raided || home || dist(e, giant) < NEAR || fights(e) || (d < NEAR + PACK && v.mem.quiet.has(e.id)))))
  hush(v, brave ? [] : [...busy, ...away], (e) => raided && dist(e, giant) > APART)
  const late = away.filter((e) => {
    const end = e.path[e.path.length - 1] ?? e
    return e.target !== null || dist(end, to) > PACK - 1
  })
  if (late.length) v.send({ type: 'move', ids: ids(late), tx: to.x, ty: to.y })
  const ready = go ? pack.filter((e) => !fights(e)) : []
  if (ready.length) v.send({ type: 'attack', ids: ids(ready), targetId: giant.id })
}
