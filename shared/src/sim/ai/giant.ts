import { CAPS } from '../../data/nature'
import { Entity, Vec } from '../state'
import { HALL, guards, hall, ids, shooters } from './army'
import { forecast } from './forecast'
import { heard } from './nature'
import { isBrute, isRam } from './roles'
import { View, dist, dodges } from './view'

// Obr: vojsko na něj jde společně, nebo vůbec. K Town Center nedojde a po pár obětech odejde sám.

const PACK = 7 // kdo je takhle blízko Town Center nebo se už s ním bije, ten jde hned
const NEAR = 14 // z takové dálky by se do něj voják pustil sám
const BEHIND = 3 // kde se před ním čeká, měřeno od Town Center na druhou stranu
const STARTED = 1.5 // kolikrát víc padlých snese, když už se bojuje

const giantOf = (v: View): Entity | undefined => v.wild.find((e) => e.kind === 'giant')

/** Kde řádí obr, i když na něj nevidí. Když odchází, už nikomu neublíží. */
export const menace = (v: View): Vec | null => heard(v).find((e) => e.kind === 'giant' && e.on <= v.state.tick)?.at ?? null

const health = (es: readonly Entity[]): number => es.reduce((n, e) => n + e.hp, 0)

/** Kolik vojáků asi zabije, než padne. Nekonečno = nepadne. */
export function toll(v: View, men: readonly Entity[], guns: readonly Entity[], giant: Entity): number {
  const left = men.length ? forecast(v.state, [...men, ...guns], [giant]) : -1
  return left > 0 ? (1 - left) * (health(men) + health(guns)) * (men.length / health(men)) : Infinity
}

/** Kdo nemá, ať se do něj sám nepouští, a ostatní zase smí. */
function hush(v: View, men: readonly Entity[]): void {
  const { quiet } = v.mem
  const still = new Set(ids(men))
  const free = v.army.filter((e) => quiet.has(e.id) && !still.has(e.id))
  const fresh = men.filter((e) => !quiet.has(e.id))
  if (free.length) v.send({ type: 'stance', ids: ids(free), stance: 'aggressive' })
  if (fresh.length) v.send({ type: 'stance', ids: ids(fresh), stance: 'passive' })
  v.mem.quiet = still
}

/** Obrana před obrem. Když ho vojsko i s věžemi nestihne skolit dřív, než se nasytí, vyhne se mu. */
export function fendOff(v: View, foes: readonly Entity[]): void {
  const giant = giantOf(v)
  const men = guards(v).filter((e) => !isRam(e.kind) && !dodges(v, e))
  // když útočí i někdo jiný, brání se jako jindy, pár otravů počká
  if (!giant || foes.filter((f) => !isBrute(f.kind)).length * 4 > men.length) return hush(v, [])
  const at = hall(v, giant)
  const fights = (e: Entity): boolean => e.target === giant.id
  const pack = men.filter((e) => fights(e) || dist(e, at) < PACK || dist(e, giant) < PACK)
  const most = CAPS.giant!.units * (men.some(fights) ? STARTED : 1)
  const brave = !menace(v) || toll(v, pack, shooters(v, giant), giant) < most
  const d = dist(giant, at) || 1
  const to = { x: Math.round(at.x + ((at.x - giant.x) / d) * BEHIND), y: Math.round(at.y + ((at.y - giant.y) / d) * BEHIND) }
  const home = foes.includes(giant) && d <= HALL
  const go = brave && home
  // u Town Center se sejdou všichni, a až jich bude dost, vyrazí
  const away = men.filter((e) => (go ? !pack.includes(e) : !brave && (home || dist(e, giant) < NEAR || fights(e) || (d < NEAR + PACK && v.mem.quiet.has(e.id)))))
  hush(v, brave ? [] : away)
  const late = away.filter((e) => {
    const end = e.path[e.path.length - 1] ?? e
    return e.target !== null || dist(end, to) > PACK - 1
  })
  if (late.length) v.send({ type: 'move', ids: ids(late), tx: to.x, ty: to.y })
  const ready = go ? pack.filter((e) => !fights(e)) : []
  if (ready.length) v.send({ type: 'attack', ids: ids(ready), targetId: giant.id })
}
