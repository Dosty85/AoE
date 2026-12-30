import { SIM_HZ } from '../../constants'
import { Entity, Vec, entityById, footprintDist, isUnit, isWorker } from '../state'
import { defFor } from '../stats'
import { afloat } from '../water'
import { pickSource } from './economy'
import { forecast } from './forecast'
import { ambushed } from './gifts'
import { menace } from './giant'
import { stirs } from './ground'
import { RESOURCES, isBrute } from './roles'
import { View, dist, dodges, middle } from './view'

const ALERT = 5 // na jakou vzdálenost vesničan před vojákem uteče
const AFRAID = 8 // před saní a obrem dřív
const TOGETHER = 8 // odkud si vesničané přijdou na pomoc
const REMEMBER = 15 * SIM_HZ // jak dlouho se napadenému místu vyhýbají
const EASY_WIN = 0.55 // brání se, jen když jim to vychází s malými ztrátami

/** Vesničané v nebezpečí se společně ubrání, nebo jdou pracovat jinam. */
export function protectWorkers(v: View, foes: Entity[]): void {
  const { mem, state } = v
  mem.danger = mem.danger.filter((d) => d.until > state.tick)
  // kdo jde pro dar přírody, o toho se základna nestará, ale utéct umí taky
  const away = [...mem.gifts.values()].flatMap((g) => g.ids).flatMap((id) => entityById(state, id) ?? []).filter((e) => isWorker(e) && !dodges(v, e))
  const workers = [...v.workers, ...away]
  // z cesty se mohl vrátit až po tom, co se hrozby počítaly
  const met = mem.gifts.size ? [...v.foes, ...v.wild].filter((f) => isUnit(f.kind) && !afloat(f.kind) && !foes.includes(f) && workers.some((w) => dist(w, f) < ALERT)) : []
  const outside = workers.filter((w) => w.task !== 'garrison')
  // se saní a obrem se nepere nikdo
  const giant = menace(v)
  for (const at of [...v.wild.filter((e) => e.kind === 'san'), ...(giant ? [giant] : [])]) escape(v, outside.filter((w) => dist(w, at) < AFRAID), at, away)
  const raiders = [...foes, ...met].filter((f) => !isBrute(f.kind) && (!isWorker(f) || f.act === 'fight'))
  const scared = outside.filter((w) => raiders.some((f) => dist(w, f) < ALERT))
  if (!scared.length) return
  const near = raiders.filter((f) => scared.some((w) => dist(w, f) < TOGETHER))
  const at = middle(near)
  const crowd = outside.filter((w) => near.some((f) => dist(w, f) < TOGETHER))
  const guns = v.built.filter((b) => footprintDist(b, at.x, at.y) <= (defFor(state, b).attack?.range ?? -1))
  const help = v.army.filter((e) => dist(e, at) < TOGETHER)
  // rvačka u jeskyně by vzbudila saň
  if (!near.some((f) => stirs(v, f)) && forecast(state, [...crowd, ...help, ...guns], near) > EASY_WIN) {
    for (const f of near) {
      const ids = crowd.filter((w) => w.target === null && closest(near, w) === f).map((w) => w.id)
      if (ids.length) v.send({ type: 'attack', ids, targetId: f.id })
    }
    return
  }
  escape(v, scared, at, away)
}

/** Všichni od toho místa utečou a chvíli se mu vyhýbají. */
function escape(v: View, scared: readonly Entity[], at: Vec, away: readonly Entity[]): void {
  if (!scared.length) return
  const { mem, state } = v
  if (!mem.danger.some((d) => dist(d, at) < 3)) mem.danger.push({ x: at.x, y: at.y, until: state.tick + REMEMBER })
  for (const g of mem.gifts.values()) {
    const ids = g.ids.filter((id) => !scared.some((w) => w.id === id))
    if (ids.length === g.ids.length) continue
    g.ids = ids
    ambushed(v, g)
  }
  for (const w of scared) flee(v, w, at, away.includes(w))
}

const closest = (foes: Entity[], w: Entity): Entity => foes.reduce((a, b) => (dist(b, w) < dist(a, w) ? b : a))

/** `turn` = cestu, po které jde, si nevybral jako útěk. */
export function flee(v: View, w: Entity, from: Vec, turn = false): void {
  const end = w.path[w.path.length - 1]
  if (!turn && end && w.target === null && dist(end, from) > TOGETHER) return // už utíká
  for (const r of RESOURCES) {
    const s = pickSource(v, w, r) // napadeným místům se vyhýbá
    if (!s || dist({ x: s.gx, y: s.gy }, from) < TOGETHER) continue
    v.send({ type: 'gather', ids: [w.id], gx: s.gx, gy: s.gy })
    return
  }
  // není kde pracovat: na druhou stranu hlavní budovy, ta střílí
  const d = dist(v.home, from) || 1
  const away = { x: v.home.x + ((v.home.x - from.x) / d) * 3, y: v.home.y + ((v.home.y - from.y) / d) * 3 }
  v.send({ type: 'move', ids: [w.id], tx: Math.round(away.x), ty: Math.round(away.y) })
}
