import { SIM_HZ } from '../../constants'
import { Entity, Vec, entityById, footprintDist, isUnit } from '../state'
import { afloat, onShore } from '../water'
import { forecast } from './forecast'
import { bases, docks, isFisher, isTransport, isWarship, landingSite, nearestDock, pirates, raided, seaProfile, ships, waterNear } from './sea'
import { View, dist, dodges, isFree, seconds } from './view'
import { flee } from './villagers'

// Válečné lodě a zvědové na moři.

const GUARD = 13 // cizí loď takhle blízko ohrožuje přístav nebo rybáře
const APART = 6 // jak daleko od sebe jsou místa, odkud si zvěd prohlíží břeh
const LONG = 90 * SIM_HZ // déle na jedno místo nepluje
const SETTLE = SIM_HZ
const LOOKS = 12 // víc míst u jedné základny nezkouší
const AGAIN = 30 * SIM_HZ // kroků, než pošle další loď za tu, která se nevrátila
const MOOR = 6 // jak daleko od přístavu smí loď kotvit
const RISK = -0.2 // horší střet opatrný soupeř odmítne
const RAIDERS = 5 // s tolika loděmi už jde na cizí přístav

const ids = (es: readonly Entity[]): number[] => es.map((e) => e.id)

/** Válečné lodě, které zrovna nehledají nepřítele. */
export const navy = (v: View): Entity[] => ships(v, isWarship).filter((s) => s.id !== v.mem.sea.scout?.id)

/** Pošle lodě bojovat k místu. Kdo tam už pluje nebo bojuje, toho nechá být. */
export function sailTo(v: View, fleet: readonly Entity[], to: Vec): void {
  const ready = fleet.filter((s) => s.target === null && (s.task !== 'attackMove' || !s.dest || dist(s.dest, to) > 5) && dist(s, to) > 4)
  if (ready.length) v.send({ type: 'attackMove', ids: ids(ready), tx: Math.round(to.x), ty: Math.round(to.y) })
}

/** Hlídá přístav, rybáře a převoz, jinak kotví doma. */
export function patrol(v: View): void {
  if (!v.naval) return
  dodge(v)
  const fleet = navy(v)
  if (!fleet.length) return
  const mine = [...docks(v), ...ships(v, isFisher), ...ships(v, isTransport)]
  const near = v.foes.filter((f) => afloat(f.kind) && mine.some((m) => dist(m, f) < GUARD))
  const brave = (foes: readonly Entity[]): boolean => !v.profile.careful || forecast(v.state, fleet, foes) > RISK
  if (near.length) {
    const first = near.reduce((a, b) => (dist(b, fleet[0]) < dist(a, fleet[0]) ? b : a))
    const base = nearestDock(v, first)
    return sailTo(v, fleet, brave(near.filter((f) => isWarship(f.kind))) || !base ? first : base)
  }
  const { voyage } = v.mem.sea
  if (voyage && !voyage.back) return sailTo(v, fleet, voyage.at)
  if (v.mem.waves.length) return // kryje vyloděné
  const target = seaProfile(v).raids && fleet.length >= RAIDERS ? v.foes.find((f) => onShore(f.kind)) : undefined
  if (target && brave([target, ...pirates(v)])) return attack(v, fleet, target)
  const base = nearestDock(v, fleet[0])
  const away = base ? fleet.filter((s) => isFree(s) && footprintDist(base, s.x, s.y) > MOOR) : []
  if (away.length) v.send({ type: 'attackMove', ids: ids(away), tx: base!.x, ty: base!.y })
}

function attack(v: View, fleet: Entity[], target: Entity): void {
  const free = fleet.filter((s) => s.target === null && s.task !== 'attackMove')
  if (free.length) v.send({ type: 'attack', ids: ids(free), targetId: target.id })
}

/** Vesničané na dostřel cizí lodi utečou od břehu. */
function dodge(v: View): void {
  if (!pirates(v).length) return
  for (const w of v.workers) {
    if (w.task === 'garrison' || !raided(v, w, 0)) continue
    const from = pirates(v).reduce((a, b) => (dist(b, w) < dist(a, w) ? b : a))
    if (!v.mem.danger.some((d) => dist(d, from) < 3)) v.mem.danger.push({ x: from.x, y: from.y, until: v.state.tick + 15 * SIM_HZ })
    flee(v, w, from)
  }
}

/** Základna, u které ještě neviděl břeh, kde by se dalo přistát. */
const unseen = (v: View): Vec | null => {
  const open = bases(v).filter((b) => !landingSite(v, b.at))
  return open.length ? open.reduce((a, b) => (dist(b.at, v.home) < dist(a.at, v.home) ? b : a)).at : null
}

/** Loď objíždí cizí břehy, dokud nenajde místo k přistání. */
export function seaScout(v: View): void {
  if (!v.apart || !docks(v).length) return
  const { sea } = v.mem
  const { tick } = v.state
  if (sea.scout && v.mem.dodging.has(sea.scout.id)) return // čeká, než uhodí blesk
  let ship: Entity | undefined
  if (sea.scout) {
    ship = entityById(v.state, sea.scout.id)
    const alive = !!ship && ship.owner === v.me && ship.hp > 0
    const going = tick - sea.scout.since < (alive ? LONG : AGAIN) && !(alive && isFree(ship!) && tick - sea.scout.since > SETTLE)
    if (going && unseen(v)) return
    sea.looked.push(sea.scout.goal)
    sea.scout = null
    if (!alive) ship = undefined
  } else if (seconds(v.state) < seaProfile(v).scoutAt) return
  const base = unseen(v)
  if (!base) return
  if (sea.looked.filter((l) => dist(l, base) < v.state.map.size / 2).length > LOOKS) sea.looked = []
  const goal = waterNear(v, base, sea.looked, APART)
  ship ??= pickShip(v)
  if (!goal || !ship) return
  sea.scout = { id: ship.id, goal, since: tick }
  v.send({ type: 'move', ids: [ship.id], tx: goal.x, ty: goal.y })
}

function pickShip(v: View): Entity | undefined {
  const free = (s: Entity): boolean => isUnit(s.kind) && s.target === null && !s.garrison.length && !raided(v, s) && !dodges(v, s)
  return navy(v).find(free) ?? ships(v, isFisher).filter(free).sort((a, b) => a.carry - b.carry || a.id - b.id)[0] ?? ships(v, isTransport).find((s) => free(s) && !v.mem.sea.voyage)
}
