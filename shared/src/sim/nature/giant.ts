import { SIM_HZ } from '../../constants'
import { GIANT } from '../../data/nature'
import { UNITS } from '../../data/units'
import { tell } from '../customs'
import type { NatureEvent, Place, Rule } from '../nature'
import { dist } from '../shots'
import { inReach } from '../stance'
import { Entity, GameState, Vec, clearOrders, defOf, entityById, footprintDist, isAnimal, isUnit, reachOf, spawn } from '../state'
import { startEvent } from './events'
import { countHit, isStrong, mayHarm, victim } from './fair'
import { BY_NATURE, isFull, isSacred, remains } from './harm'
import { Zone, isOutside, nearestTo, stride, zonesOf } from './stride'

// Obr: rozzlobený bůh ho pošle jednou za zápas na jednoho hráče. Cestu nehledá, jde rovně přes všechno, kudy, je v stride.ts.

export interface Giant {
  unit: number
  of: number // na koho jde
  leaves: boolean // odchází, už nikomu neublíží
}

const { reload, damage, blast, range } = UNITS.giant.attack!

const RETHINK = SIM_HZ // jak často se rozhlédne, na koho jít
const HOUSE = 3 // o kolik dlaždic dál smí být člověk, aby měl přednost před budovou
const KEEN = 2 // o kolik víc ho láká, na koho už jde

// ---- kdy a na koho ----
const isSanAwake = (state: GameState): boolean =>
  state.nature!.sites.some(({ kind, unit }) => kind === 'lair' && unit !== undefined && entityById(state, unit)?.neutral === false)

/** Na koho půjde. Kdo boha urazil, na toho i v klidu. Když má málo vesničanů, chvíli se počká a pak jde na jiného. Null = teď na nikoho. */
function chosen(state: GameState): number | null {
  const { player, at } = state.nature!.wrath!
  if (player !== null && !state.players[player].out) {
    if (isStrong(state, player)) return player
    if (state.tick < at + GIANT.waits * SIM_HZ) return null
  }
  return victim(state)
}

/** Pošle obra, jakmile smí. Bez hněvu přijde sám, když do té doby nikdo neobětoval. */
function summon(state: GameState): void {
  const nature = state.nature!
  if (state.tick % RETHINK || nature.events.some((ev) => ev.kind === 'giant')) return
  const altar = nature.sites.find((s) => s.kind === 'altar')
  if (!altar || nature.mood === 'good' || nature.mood === 'show') return
  if (!nature.wrath) {
    if (state.tick < GIANT.alone * SIM_HZ || Object.keys(altar.tries).length) return
    nature.wrath = { player: null, at: state.tick }
  }
  if (state.tick < nature.wrath.at || !mayHarm(state) || isSanAwake(state)) return
  const who = chosen(state)
  const ev = who === null ? null : startEvent(state, 'giant', who)
  if (ev) countHit(state, ev)
}

/** Dlaždice na kraji mapy nejblíž základně oběti, od každého Town Center dost daleko. Když taková není, tak nejdál od nich. */
function place(state: GameState, target: number | null): Place | null {
  if (target === null) return null
  const { map: { size, starts }, entities } = state
  const halls = entities.filter((e) => e.kind === 'townCenter')
  const home = halls.find((e) => e.owner === target) ?? entities.find((e) => e.owner === target) ?? starts[target]
  const rim = Array.from({ length: size }, (_, i) => [{ x: i, y: 0 }, { x: size - 1, y: i }, { x: i, y: size - 1 }, { x: 0, y: i }]).flat()
  const room = (at: Vec): number => Math.min(GIANT.edge, ...halls.map((h) => dist(h, at)))
  const at = rim.reduce((a, b) => (room(b) - room(a) || dist(home, a) - dist(home, b)) > 0 ? b : a)
  return { at, radius: GIANT.radius }
}

function begin(state: GameState, ev: NatureEvent): void {
  const { id } = spawn(state, -1, 'giant', ev.at.x, ev.at.y)
  state.nature!.giant = { unit: id, of: ev.targets[0], leaves: false }
}

/** Saň měla od varování tvrdě spát. Kdyby byla přece vzhůru, příchod se odkládá, dokud neusne. */
function warn(state: GameState, ev: NatureEvent): void {
  if (state.tick < ev.on - 1 || !isSanAwake(state)) return
  ev.on++
  ev.until++
}

// ---- co dělá ----
/** Zdí, bran a stavenišť si nevšímá, nezraní je a do stropu se nepočítají. */
const isBeneath = (o: Entity): boolean => o.buildLeft > 0 || defOf(o.kind).classes.includes('wall')

/** Do koho se smí pustit: lidé a budovy oběti a kdo na něj zrovna útočí. Koho by strop zabít nedovolil, toho nechá být. */
function isPrey(e: Entity, o: Entity, of: number): boolean {
  if (o.owner < 0 || o.hp <= 1 || isAnimal(o.kind) || isSacred(o) || isBeneath(o)) return false
  return o.owner === of || (o.target === e.id && footprintDist(o, e.x, e.y) <= UNITS.giant.sight)
}

/** Ke komu od kraje jít první a kudy: k nejbližšímu, ke kterému se dá dojít. */
function choose(state: GameState, e: Entity, zones: readonly Zone[], of: number): { prey: Entity; path: Vec[] } | null {
  const pull = (o: Entity): number => footprintDist(o, e.x, e.y) + (isUnit(o.kind) ? 0 : HOUSE) - (o.id === e.target ? KEEN : 0)
  const outside = isOutside(zones, e)
  const open = state.entities.filter((o) => isPrey(e, o, of)).map((o) => ({ o, d: pull(o) })).sort((a, b) => a.d - b.d)
  for (const { o } of open) {
    if (outside && inReach(state, e, o)) return { prey: o, path: [] }
    const spot = nearestTo(state, zones, o)
    const path = spot && footprintDist(o, spot.x, spot.y) <= range ? stride(state, zones, e, spot) : null
    if (path) return { prey: o, path }
  }
  return null
}

/** Smí odsud někoho bít? Z kruhu kolem Town Center, které vedle něj někdo postavil, napřed odejde. */
const strikes = (state: GameState, e: Entity, prey: Entity): boolean => prey.hp > 0 && inReach(state, e, prey) && isOutside(zonesOf(state), e)

function hunt(state: GameState, e: Entity, of: number): void {
  const now = e.target === null ? undefined : entityById(state, e.target)
  const near = !!now && strikes(state, e, now)
  if (near && e.path.length) {
    e.path = []
    e.atkCd = Math.max(e.atkCd, reload / 2) // došel a rozmachuje se
  }
  if (state.tick % RETHINK && (near || e.target === null || (now && now.hp > 0))) return
  const zones = zonesOf(state)
  const next = choose(state, e, zones, of)
  if (next) return void Object.assign(e, { target: next.prey.id, path: next.path })
  // všichni jsou schovaní: dojde k základně a čeká
  const home = zones.length ? state.entities.find((o) => o.owner === of && o.kind === 'townCenter') : undefined
  const gate = home && nearestTo(state, zones, { x: home.x + (e.x - home.x) / 100, y: home.y + (e.y - home.y) / 100 })
  Object.assign(e, { target: null, path: (gate && dist(gate, e) > 1 && stride(state, zones, e, gate)) || [] })
}

/** Nejkratší cestou ke kraji mapy, tam zmizí. */
function leave(state: GameState, e: Entity): void {
  const last = state.map.size - 1
  if (Math.min(e.x, e.y, last - e.x, last - e.y) <= 0) {
    state.entities = state.entities.filter((o) => o !== e)
    return
  }
  if (e.path.length) return
  const zones = zonesOf(state)
  const sides = [{ x: 0, y: e.y }, { x: last, y: e.y }, { x: e.x, y: 0 }, { x: e.x, y: last }].sort((a, b) => dist(a, e) - dist(b, e))
  for (const side of sides) {
    const path = nearestTo(state, zones, side) && stride(state, zones, e, side)
    if (path) return void (e.path = path)
  }
  e.path = [sides[0]]
}

/** Volá se každý krok: pošle ho, vede ho a odvede, i když jeho událost už skončila. */
export function giantSystem(state: GameState): void {
  const { giant } = state.nature!
  if (!giant) return summon(state)
  const e = entityById(state, giant.unit)
  if (!e || e.hp <= 0) return
  if (giant.leaves) leave(state, e)
  else hunt(state, e, giant.of)
}

/** Úder: všichni do dlaždice od místa, kam dopadne, dostanou stejně. Brnění nepomůže. Koho zasáhne, ten se brání přes `alarm`. */
export function pound(state: GameState, e: Entity, alarm: (state: GameState, victim: Entity, foe: Entity) => void): void {
  const { nature } = state
  const ev = nature?.events.find((o) => o.kind === 'giant')
  const prey = e.target === null ? undefined : entityById(state, e.target)
  if (!ev || nature!.giant?.unit !== e.id || nature!.giant.leaves || e.atkCd > 0 || !prey || !strikes(state, e, prey)) return
  e.atkCd = reload
  const onto = (from: number, mid: number, r: number): number => Math.max(mid - r, Math.min(mid + r, from))
  const [rx, ry] = reachOf(prey)
  const at = { x: onto(e.x, prey.x, rx), y: onto(e.y, prey.y, ry) }
  for (const o of state.entities) {
    if (o.owner < 0 || o.hp <= 0 || isSacred(o) || isBeneath(o) || footprintDist(o, at.x, at.y) > blast!) continue
    // na rozdíl od bouřky je to útok, takže se do `spoiled` nepočítá a klient ho ohlásí
    Object.assign(o, { hp: remains(ev, o, damage), hurtAt: state.tick, hurtBy: BY_NATURE })
    alarm(state, o, e)
  }
}

/** Padlý, sytý nebo bez oběti: událost končí. */
function tick(state: GameState, ev: NatureEvent): void {
  const { unit, of } = state.nature!.giant!
  const e = entityById(state, unit)
  if (e) ev.at = { x: e.x, y: e.y }
  if (!e || isFull(ev) || state.players[of].out) ev.until = state.tick
}

function end(state: GameState): void {
  const { giant } = state.nature!
  const e = entityById(state, giant!.unit)
  giant!.leaves = true
  if (e) clearOrders(e)
}

export const giant: Rule = { place, warn, begin, tick, end }

// ---- odměna ----
/** Zapíše, kolik HP hráč obrovi ubral. Volá se před zásahem, víc než zbývá se nepočítá. */
export function countDamage(state: GameState, e: Entity, by: number, hp: number): void {
  if (!state.nature || by < 0) return
  const shares = (state.nature.damage[e.id] ??= {})
  shares[by] = (shares[by] ?? 0) + Math.min(hp, Math.max(0, e.hp))
}

/** Rozdělí zlato mezi ty, kdo ho pomohli skolit, podle toho, kolik mu kdo ubral. Zbytky po zaokrouhlení dostanou ti s největším zlomkem. Kdo vypadl, o ten díl se podělí ostatní. */
export function payShares(state: GameState, id: number, gold: number): void {
  const { damage } = state.nature!
  const done = state.players.map((p) => ({ p, hp: p.out ? 0 : (damage[id]?.[p.id] ?? 0) })).filter(({ hp }) => hp > 0)
  delete damage[id]
  const all = done.reduce((sum, { hp }) => sum + hp, 0)
  const shares = done.map(({ p, hp }) => ({ p, exact: (gold * hp) / all, gets: Math.floor((gold * hp) / all) }))
  const rest = gold - shares.reduce((sum, s) => sum + s.gets, 0)
  const byRest = [...shares].sort((a, b) => b.exact - b.gets - (a.exact - a.gets) || a.p.id - b.p.id)
  for (const s of byRest.slice(0, rest)) s.gets++
  for (const { p, gets } of shares) {
    if (!gets) continue
    p.gold += gets
    tell(state, 'prize', p.id, undefined, { nature: 'giant', amount: gets, to: [p.id] })
  }
}
