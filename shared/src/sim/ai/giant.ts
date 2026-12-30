import { SIM_HZ } from '../../constants'
import { CAPS } from '../../data/nature'
import { Entity, Vec, entityById, footprintDist } from '../state'
import { HALL, guards, hall, holds, ids, shooters } from './army'
import { forecast } from './forecast'
import { heard } from './nature'
import { isBrute, isRam } from './roles'
import { View, dist, dodges } from './view'

// Obr: vojsko na něj jde společně, nebo vůbec. K Town Center nedojde a po pár obětech odejde sám.

const PACK = 7 // kdo je takhle blízko Town Center nebo se už s ním bije, ten jde hned
const NEAR = 14 // z takové dálky by se do něj voják pustil sám
const BEHIND = 3 // kde se před ním čeká, měřeno od Town Center na druhou stranu
const CLEAR = 6 // blíž k němu se ani za nájezdníkem nechodí
const APART = 7 // odtud se na něj obranný postoj už nechytí
const LATELY = 5 * SIM_HZ // tak dlouho po ráně platí, že útok trvá
const REACH = 8 // z takové dálky mohla rána přijít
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

/** Kdo nemá, ať se do něj sám nepouští, a ostatní zase smí. Při nájezdu se brání, kdo je od obra dost daleko. */
function hush(v: View, men: readonly Entity[], calm: (e: Entity) => boolean = () => false): void {
  const { quiet } = v.mem
  // kdo zrovna uhýbá nebo je schovaný, k tomu rozkaz nedojde, dostane ho později
  const heeds = new Set(ids(v.army.filter((e) => !dodges(v, e))))
  const next = new Map([...quiet].filter(([id]) => !heeds.has(id) && entityById(v.state, id)))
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

/** Na nájezdníky jde vojsko na rozkaz, poblíž obra se samo nepouští do nikoho. Vrací, jestli má na koho jít. */
function repel(v: View, men: readonly Entity[], foes: readonly Entity[], at: Vec, giant: Vec): boolean {
  if (!men.length || !foes.length) return false
  const nearest = (e: Vec, all: readonly Entity[]): Entity => all.reduce((a, b) => (dist(b, e) < dist(a, e) ? b : a))
  // na silnější si počká u Town Center
  const prey = holds(v, men, nearest(v.home, foes)) ? foes : foes.filter((f) => dist(f, at) < PACK)
  if (!prey.length) return false
  hush(v, men, (e) => dist(e, giant) > APART)
  for (const f of prey) {
    const go = men.filter((e) => !prey.some((p) => p.id === e.target) && nearest(e, prey) === f)
    if (go.length) v.send({ type: 'attack', ids: ids(go), targetId: f.id })
  }
  return true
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
  if (raided && repel(v, men, others.filter((f) => dist(f, giant) >= CLEAR), at, giant)) return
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
