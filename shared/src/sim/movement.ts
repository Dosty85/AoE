import { UNITS, UnitDef } from '../data/units'
import { Entity, Footprint, GameState, UnitKind, Vec, isUnit, reachOf } from './state'
import { Ground, explore, findPath, nearestWalkable, straightPath, walkable } from './pathfinding'
import { AT_SPOT, extentOf, formUp, formationOf, headingOf, middleOf, settleIn } from './formation'
import { slowZones, slowed } from './customs'
import { RELIC_SLOW } from './relics'
import { onFreeTile } from './spots'
import { defFor } from './stats'
import { afloat, groundFor } from './water'
import { staysPut } from './wild'

const ownSpeed = (state: GameState, e: Entity): number => (defFor(state, e) as UnitDef).speed * (e.relics ? RELIC_SLOW : 1)

/** Jak rychle právě jde. Na společném pochodu drží krok se skupinou, za nepřítelem běží naplno. */
export const speedOf = (state: GameState, e: Entity): number =>
  e.pace && e.target === null ? Math.min(e.pace, ownSpeed(state, e)) : ownSpeed(state, e)

/** Skupina půjde pohromadě podle nejpomalejšího, lodě a pěší zvlášť. */
export function keepPace(state: GameState, units: Entity[]): void {
  for (const water of [false, true]) {
    const group = units.filter((e) => afloat(e.kind) === water)
    if (group.length < 2) continue
    const pace = Math.min(...group.map((e) => ownSpeed(state, e)))
    for (const e of group) e.pace = pace
  }
}
const bodyOf = (e: Entity): number => UNITS[e.kind as UnitKind].body

/** Trebuchet se před cestou složí. False = teď jet nemůže. */
function packUp(e: Entity, dt: number): boolean {
  if (e.modeCd > 0) {
    e.modeCd = Math.max(0, e.modeCd - dt)
    if (e.modeCd > 0) return false
    e.mode = e.mode === 'unpacking' ? 'unpacked' : 'packed'
  }
  if (e.mode === 'unpacked' && e.path.length) {
    e.mode = 'packing'
    e.modeCd = UNITS[e.kind as UnitKind].unpacked!.time
  }
  return e.mode === 'packed'
}

function moveAlong(state: GameState, e: Entity, dt: number): void {
  let remaining = speedOf(state, e) * dt
  while (remaining > 0 && e.path.length) {
    const wp = e.path[0]
    // průchozí dlaždice stačí dosáhnout, na střed se jde až v cíli; sousední volné dlaždice tvoří
    // konvexní plochu, takže se tím roh neprořízne
    if (e.path.length > 1 && Math.round(e.x) === wp.x && Math.round(e.y) === wp.y) {
      e.path.shift()
      continue
    }
    const dx = wp.x - e.x
    const dy = wp.y - e.y
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d <= remaining) {
      e.x = wp.x
      e.y = wp.y
      e.path.shift()
      remaining -= d
    } else {
      e.x += (dx / d) * remaining
      e.y += (dy / d) * remaining
      remaining = 0
    }
  }
}

export function moveSystem(state: GameState, dt: number): void {
  const zones = slowZones(state)
  for (const e of state.entities) {
    if (e.stun > 0 || e.heldBy !== null || (e.mode !== 'packed' && !packUp(e, dt)) || !e.path.length) continue
    moveAlong(state, e, zones.length ? dt * slowed(state, zones, e) : dt)
  }
  spread(state)
}

// ---- rozestupy ----
const MAX_PUSH = 0.05 // dlaždic za krok, méně než ujde nejpomalejší jednotka
const TOLERANCE = 0.02 // menší překryv se neřeší, ať skupina v klidu opravdu stojí
const AWAY: readonly Vec[] = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]].map(
  ([x, y]) => ({ x, y }),
)

/**
 * Jemně od sebe odtlačí jednotky, které se překrývají. Stojící ustupují jen stojícím a chodící chodícím,
 * takže kolemjdoucí nikoho nevystrčí z práce. Kdo drží místo, neustoupí nikomu, odejít musí ten druhý. Obr každého překročí.
 */
function spread(state: GameState): void {
  const { map } = state
  const units = state.entities.filter((e) => isUnit(e.kind) && e.hp > 0 && e.kind !== 'giant')
  const byTile = new Map<number, number[]>()
  units.forEach((e, i) => {
    const key = Math.round(e.y) * map.size + Math.round(e.x)
    const cell = byTile.get(key)
    if (cell) cell.push(i)
    else byTile.set(key, [i])
  })
  const px = new Float64Array(units.length)
  const py = new Float64Array(units.length)
  units.forEach((a, i) => {
    const key = Math.round(a.y) * map.size + Math.round(a.x)
    for (let row = -map.size; row <= map.size; row += map.size) {
      for (let k = key + row - 1; k <= key + row + 1; k++) {
        const cell = byTile.get(k)
        if (!cell) continue
        for (const j of cell) {
          if (j <= i) continue
          const b = units[j]
          if (!a.path.length !== !b.path.length) continue
          const want = bodyOf(a) + bodyOf(b)
          let dx = a.x - b.x
          let dy = a.y - b.y
          let d = Math.sqrt(dx * dx + dy * dy)
          if (d >= want - TOLERANCE) continue
          const push = (want - d) / 2
          if (d < 1e-6) {
            // přesně na sobě: směr určí čísla jednotek, ať je výsledek všude stejný
            ;({ x: dx, y: dy } = AWAY[(a.id * 3 + b.id * 5) % 8])
            d = 1
          }
          px[i] += (dx / d) * push
          py[i] += (dy / d) * push
          px[j] -= (dx / d) * push
          py[j] -= (dy / d) * push
        }
      }
    }
  })
  units.forEach((e, i) => {
    const len = Math.sqrt(px[i] * px[i] + py[i] * py[i])
    if (len === 0 || staysPut(e)) return
    const k = Math.min(1, MAX_PUSH / len)
    nudge(state, e, px[i] * k, py[i] * k)
  })
}

/** Posune jednotku, ale ne do překážky. Chodící zůstane ve své dlaždici, aby jí dál platila cesta. */
function nudge(state: GameState, e: Entity, dx: number, dy: number): void {
  const [tx, ty] = [Math.round(e.x), Math.round(e.y)]
  const ok = (x: number, y: number): boolean => {
    const [nx, ny] = [Math.round(x), Math.round(y)]
    return (nx === tx && ny === ty) || (!e.path.length && walkable(groundFor(state.map, e), nx, ny))
  }
  if (ok(e.x + dx, e.y)) e.x += dx
  if (ok(e.x, e.y + dy)) e.y += dy
}

// ---- rozkazy k přesunu ----
/**
 * Pošle skupinu k cíli, každého na vlastní dlaždici. Mapa se prohledá jednou od cíle a cesta je společná,
 * jen poslední kousek má každý svůj. Kdo se k cíli nedostane, dojde co nejblíž. Lodě a pěší jdou zvlášť.
 */
export function groupMove(state: GameState, units: Entity[], tx: number, ty: number): void {
  for (const water of [false, true]) marchTogether(state, units.filter((e) => afloat(e.kind) === water), tx, ty)
}

function marchTogether(state: GameState, units: Entity[], tx: number, ty: number): void {
  if (!units.length) return
  const map = groundFor(state.map, units[0])
  const clamp = (v: number): number => Math.max(0, Math.min(map.size - 1, Math.round(v)))
  tx = clamp(tx)
  ty = clamp(ty)
  let goal = nearestWalkable(map, tx, ty)
  let rest = units
  const formation = map.water ? 'none' : formationOf(units)
  const face = formation === 'none' ? null : headingOf(units, middleOf(units), { x: tx, y: ty })
  while (rest.length && goal) {
    const starts = new Map(rest.map((e) => [e, tileOf(state, e)]))
    const waiting = new Set(starts.values())
    const wide = face === null ? 0 : extentOf(formUp(rest, formation, face, goal), goal) + 1
    const enough = Math.max(rest.length, 4 * (wide + 1) ** 2) // kolem formace i kus navíc pro ty, kterým něco překáží
    const free: number[] = [] // dlaždice kolem cíle od nejbližší
    const field = explore(map, goal.x, goal.y, (gx, gy) => {
      const i = gy * map.size + gx
      if (!map.water || (gx + gy + goal!.x + goal!.y) % 2 === 0) free.push(i) // lodě ob dlaždici, jsou dlouhé
      waiting.delete(i)
      return !waiting.size && free.length >= (face === null ? rest.length : enough)
    })
    const cost = (e: Entity): number => field.cost[starts.get(e)!]
    const reached = rest.filter((e) => cost(e) < Infinity).sort((a, b) => cost(a) - cost(b) || a.id - b.id)
    const near = Math.max(wide, Math.ceil(Math.sqrt(reached.length)) + 1)
    const spots = face === null || !reached.length ? null : settleIn(formUp(reached, formation, face, goal), free, map.size)
    reached.forEach((e, i) => {
      const spot = spots?.get(e) ?? free[Math.min(i, free.length - 1)]
      e.front = face
      e.spot = spots ? at(map.size, spot) : null
      const from = starts.get(e)!
      e.path = branch(map, [at(map.size, from), ...field.pathBack(from)], [at(map.size, spot), ...field.pathBack(spot)], near)
      // kdo vychází ze staveniště, projde nejdřív jeho okrajem
      if (!onFreeTile(state, e)) e.path.unshift(at(map.size, from))
    })
    rest = rest.filter((e) => cost(e) === Infinity)
    if (rest.length) {
      const path = findPath(map, rest[0].x, rest[0].y, tx, ty)
      goal = path[path.length - 1] ?? at(map.size, tileOf(state, rest[0]))
    }
  }
}

/**
 * Z cesty jednotky k cíli odbočí na její vlastní místo: rovně, jakmile je na dohled,
 * nejpozději tam, kde se cesta potká s cestou od toho místa. Obě cesty končí v cíli.
 */
function branch(map: Ground, route: Vec[], fromSpot: Vec[], near: number): Vec[] {
  const spot = fromSpot[0]
  const joins = new Map(fromSpot.map((p, i) => [p.y * map.size + p.x, i]))
  for (let i = 0; i < route.length; i++) {
    const p = route[i]
    const seen = Math.max(Math.abs(p.x - spot.x), Math.abs(p.y - spot.y)) <= near ? straightPath(map, p, spot) : null
    if (seen) return [...route.slice(1, i + 1), ...seen]
    const join = joins.get(p.y * map.size + p.x)
    if (join !== undefined) return [...route.slice(1, i + 1), ...fromSpot.slice(0, join).reverse()]
  }
  return route.slice(1)
}

/** Kdo měl při srovnání ještě boj, dojde na své místo po něm. Platí i pro toho, koho kamarádi do boje teprve přitáhnou, dokud všichni nedobojují. */
export function regroupSystem(state: GameState): void {
  const waiting = state.entities.filter((e) => e.regroup && e.hp > 0)
  const busy = new Set(waiting.filter((e) => e.target !== null).map((e) => e.owner))
  for (const e of waiting) {
    const { spot, post } = e
    // obranného boj posílá tam, odkud vyběhl, teď ale patří jinam
    const elsewhere = e.stance === 'defensive' && spot && post && Math.hypot(post.x - spot.x, post.y - spot.y) > AT_SPOT
    if (e.target !== null || (e.path.length && !elsewhere)) continue
    if (spot && e.task === 'idle' && !e.plan.length && Math.hypot(e.x - spot.x, e.y - spot.y) > AT_SPOT) {
      const path = findPath(groundFor(state.map, e), e.x, e.y, spot.x, spot.y)
      if (path.length) {
        Object.assign(e, { path, post: spot }) // vrací se, není to rozkaz
        continue
      }
    }
    if (elsewhere) Object.assign(e, { path: [], post: spot })
    if (e.stance !== 'defensive') e.post = null
    if (!busy.has(e.owner)) e.regroup = false
  }
}

/** Místa ve formaci pro rozkaz, který teprve čeká ve frontě: každý na něj dojde sám. Null = formaci nemají. */
export function spotsInFormation(state: GameState, units: Entity[], from: Vec, tx: number, ty: number): Map<Entity, Vec> | null {
  const formation = formationOf(units)
  if (formation === 'none' || units.some((e) => afloat(e.kind))) return null
  const map = groundFor(state.map, units[0])
  const goal = nearestWalkable(map, tx, ty)
  if (!goal) return null
  const wanted = formUp(units, formation, headingOf(units, from, goal), goal)
  const enough = Math.max(units.length, 4 * (extentOf(wanted, goal) + 2) ** 2)
  const open: number[] = []
  explore(map, goal.x, goal.y, (gx, gy) => open.push(gy * map.size + gx) >= enough)
  return new Map([...settleIn(wanted, open, map.size)].map(([e, i]) => [e, at(map.size, i)]))
}

const at = (size: number, i: number): Vec => ({ x: i % size, y: Math.floor(i / size) })

/** Dlaždice, ze které jednotka vychází. */
function tileOf({ map }: GameState, e: Entity): number {
  const from = nearestWalkable(groundFor(map, e), Math.round(e.x), Math.round(e.y))!
  return from.y * map.size + from.x
}

/** Zastaví jednotku. Uvnitř staveniště ji nejdřív vyvede ven. */
export function halt(state: GameState, e: Entity): void {
  const out = onFreeTile(state, e) ? null : nearestWalkable(groundFor(state.map, e), Math.round(e.x), Math.round(e.y))
  e.path = out ? [out] : []
}

const SAME_WAY = 8 // dlaždic mezi cíli, do kterých se nová cesta hledá společně

/** Po postavení překážek najde novou cestu všem, komu vede přes ně. Všechny naráz, celá zeď by jinak byla na sekundy. */
export function rerouteAround(state: GameState, sites: readonly Footprint[]): void {
  const near = sites.map((b) => ({ b, reach: reachOf(b) }))
  const hit = (p: Vec): boolean => near.some(({ b, reach: [rx, ry] }) => Math.abs(p.x - b.x) < rx + 1.5 && Math.abs(p.y - b.y) < ry + 1.5)
  let lost: { e: Entity; end: Vec }[] = []
  for (const e of state.entities) {
    if (!isUnit(e.kind) || e.hp <= 0 || e.kind === 'giant') continue
    if (!e.path.some(hit)) {
      if (!onFreeTile(state, e)) halt(state, e)
      continue
    }
    const end = e.path[e.path.length - 1]
    // pracující a bojující si cestu najdou samy, ví, kam potřebují, a zvíře s cestou také: obyčejná by vedla i základnou
    if (e.route || e.target !== null || e.task === 'gather' || e.task === 'build' || e.task === 'garrison') halt(state, e)
    else if (e.task === 'idle' || e.task === 'attackMove' || e.task === 'patrol') lost.push({ e, end })
    else e.path = findPath(groundFor(state.map, e), e.x, e.y, end.x, end.y)
  }
  while (lost.length) {
    const [{ e, end }] = lost
    const along = (o: (typeof lost)[number]): boolean => o.e.owner === e.owner && Math.max(Math.abs(o.end.x - end.x), Math.abs(o.end.y - end.y)) <= SAME_WAY
    const group = lost.filter(along)
    if (group.length > 1) {
      const movers = group.map((o) => o.e)
      const to = formationOf(movers) === 'none' ? end : middleOf(group.map((o) => o.end)) // srovnaní se srovnají znovu kolem téhož středu
      groupMove(state, movers, to.x, to.y)
    }
    else e.path = findPath(groundFor(state.map, e), e.x, e.y, end.x, end.y)
    lost = lost.filter((o) => !along(o))
  }
}
