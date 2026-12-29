import { SIM_HZ } from '../../constants'
import { ACROSS, AIMED, MARK_AHEAD, NATURE, NatureKind, OPEN, calmOf } from '../../data/nature'
import type { Mood } from '../../match'
import { tell } from '../customs'
import { allied } from '../diplomacy'
import type { NatureEvent, Place, SeenEvent } from '../nature'
import { seesTile } from '../sight'
import type { GameState, Vec } from '../state'
import { thief, victim } from './fair'
import { RULES } from './registry'

// Spuštění události a kdo o ní co ví.

/** Je v tomhle Rázu jen na pohled? */
export const isShow = (mood: Mood, kind: NatureKind): boolean => mood === 'show' || (mood === 'good' && NATURE[kind].harm)

/**
 * Spustí událost, začíná varováním. Bez `target` si škodlivá najde oběť podle pravidel férovosti, null = nemíří na nikoho.
 * Do střídání a klidu se počítá jen oběť, kterou si našla sama. Vrátí null, když se nenašlo místo nebo oběť.
 * `here` = místo už zná ten, kdo ji spouští. Když je míst víc, spustí se všechna a vrátí se první.
 */
export function startEvent(state: GameState, kind: NatureKind, target?: number | null, here?: Place): NatureEvent | null {
  const { nature } = state
  const rule = RULES[kind]
  if (!nature || !rule) return null
  const show = isShow(nature.mood, kind)
  const seeks = target === undefined && AIMED.has(kind) && !show
  const wanted = seeks && kind === 'raid' ? thief(state) : null
  let who = seeks ? (wanted ?? victim(state)) : (target ?? null)
  if (seeks && who === null) return null
  let spot = here ?? rule.place(state, who)
  if (!spot && wanted !== null) {
    // k hledanému se nedá dojít, zatím tedy na jiného
    who = victim(state, wanted)
    spot = who === null ? null : rule.place(state, who)
  }
  if (!spot) return null
  const { others = [], ...first } = spot
  const { warn, lasts } = NATURE[kind]
  const on = state.tick + warn * SIM_HZ
  const ev: NatureEvent = { id: state.nextId++, kind, start: state.tick, on, until: on + lasts * SIM_HZ, targets: who === null ? [] : [who], show, toll: {}, ...first }
  nature.events.push(ev)
  announce(state, ev)
  if (seeks) {
    if (kind === 'raid' && who === nature.wanted) nature.wanted = null
    const hit = nature.hits[who!]
    hit.count++
    hit.calmUntil = Math.max(hit.calmUntil, ev.until + calmOf(nature.level) * SIM_HZ)
  }
  if (ev.on <= state.tick) rule.begin?.(state, ev)
  for (const o of others) startEvent(state, kind, null, o)
  return ev
}

/** Projde dlaždice do `r` od úsečky ab, které hráč vidí. `hit` dostane, jak daleko na úsečce leží (0–1), a true = to stačí. */
function scan(state: GameState, me: number, a: Vec, b: Vec, r: number, hit: (t: number) => boolean): boolean {
  const last = state.map.size - 1
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y) - r)); y <= Math.min(last, Math.max(a.y, b.y) + r); y++) {
    for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x) - r)); x <= Math.min(last, Math.max(a.x, b.x) + r); x++) {
      if (!seesTile(state, me, x, y)) continue
      const t = long ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / long)) : 0
      if (Math.hypot(x - a.x - t * dx, y - a.y - t * dy) <= r && hit(t)) return true
    }
  }
  return false
}

/** Vidí hráč aspoň dlaždici do `r` od úsečky ab? U první skončí. */
const seesNear = (state: GameState, me: number, a: Vec, b: Vec, r: number): boolean => scan(state, me, a, b, r, () => true)

const wide = (radius: number): number => Math.max(radius, Math.SQRT1_2) // i bod mezi dlaždicemi někam patří

/** Vidí právě teď kus kruhu události nebo pruhu kolem její dráhy? */
function seesEvent(state: GameState, { at, radius, path }: NatureEvent, me: number): boolean {
  const r = wide(radius)
  return seesNear(state, me, at, at, r) || !!path?.some((p, i) => seesNear(state, me, path[Math.max(0, i - 1)], p, r))
}

/** Smí hráč právě teď znát, kde to je? */
const knowsPlace = (state: GameState, ev: NatureEvent, me: number): boolean =>
  (ev.owner === undefined ? OPEN.has(ev.kind) || ev.targets.some((t) => allied(state, me, t)) : allied(state, me, ev.owner)) || seesEvent(state, ev, me)

/** Kus dráhy od prvního do posledního místa, na které hráč vidí. */
function seenPart(state: GameState, path: readonly Vec[], radius: number, me: number): Vec[] {
  let first: Vec | null = null
  let between: Vec[] = []
  let part: Vec[] = []
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    let [from, to] = [Infinity, -Infinity]
    scan(state, me, a, b, wide(radius), (t) => {
      from = Math.min(from, t)
      to = Math.max(to, t)
      return false
    })
    if (to >= from) {
      const at = (t: number): Vec => ({ x: Math.round(a.x + (b.x - a.x) * t), y: Math.round(a.y + (b.y - a.y) * t) })
      first ??= at(from)
      part = [first, ...between, at(to)]
    }
    if (first) between = [...between, b]
  }
  return part
}

/** Místo a dráha očima hráče, který místo znát smí. Kdo není oběť ani její spojenec, z nich nesmí poznat, kde má oběť základnu. */
function placeFor(state: GameState, { kind, at, radius, path, targets }: NatureEvent, me: number): Pick<NatureEvent, 'at' | 'path'> {
  if (!path || !targets.length || targets.some((t) => allied(state, me, t))) return { at, path }
  if (ACROSS.has(kind)) return { at: path[0], path }
  const part = seenPart(state, path, radius, me)
  return { at: part[part.length - 1] ?? path[0], path: part }
}

/** Kdo smí znát místo, dostane zprávu s ním, ostatní jen že se něco děje. Že to jde na něj, ví jen cíl. O události, která někomu patří, se dozví jen on. */
function announce(state: GameState, ev: NatureEvent): void {
  const news = ev.show ? 'harmless' : 'omen'
  const send = (to: number[], at?: Vec, player = -1): void => {
    if (to.length) tell(state, news, player, at, { nature: ev.kind, to })
  }
  if (ev.owner !== undefined) return send([ev.owner], ev.at)
  const knows: number[] = []
  const rest: number[] = []
  for (const { id } of state.players) if (!ev.targets.includes(id)) (knowsPlace(state, ev, id) ? knows : rest).push(id)
  // cizí napřed, ať ani z čísla zprávy nepoznají, komu dalšímu šla
  send(rest)
  const strange = knows.filter((id) => placeFor(state, ev, id).at !== ev.at)
  for (const id of strange) send([id], placeFor(state, ev, id).at)
  send(knows.filter((id) => !strange.includes(id)), ev.at)
  for (const t of ev.targets) send([t], ev.at, t)
}

/** Běžící události očima hráče. Cizí, která někomu patří, tu bez místa není vůbec, i její konec by něco prozradil. Vždy kopie, do stavu serveru klient nesahá. */
export function eventsFor(state: GameState, me: number): SeenEvent[] {
  return (state.nature?.events ?? []).flatMap((ev) => {
    const { id, kind, start, on, until, show, radius, marks } = ev
    const seen: SeenEvent = { id, kind, start, on, until, show }
    if (!knowsPlace(state, ev, me)) return ev.owner === undefined ? seen : []
    const { at, path } = placeFor(state, ev, me)
    Object.assign(seen, { at: { x: at.x, y: at.y }, radius })
    if (path) seen.path = path.map(({ x, y }) => ({ x, y }))
    if (marks) seen.marks = marks.filter((m) => m.at - state.tick <= MARK_AHEAD * SIM_HZ).map(({ x, y, at }) => ({ x, y, at }))
    return seen
  })
}
