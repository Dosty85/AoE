import { DROP_RANGE, SIM_HZ } from '@shared/constants'
import type { Age } from '@shared/data/ages'
import { TECHS, TechId } from '@shared/data/techs'
import { UNITS } from '@shared/data/units'
import type { SeenEvent } from '@shared/sim/nature'
import { allied } from '@shared/sim/diplomacy'
import { unspoiled } from '@shared/sim/nature/harm'
import { funnelAt } from '@shared/sim/nature/tornado'
import { seesTile } from '@shared/sim/sight'
import { Entity, EntityKind, GameState, Shot, isAnimal, isDropoff, isGate, isUnit } from '@shared/sim/state'
import { ResourceKind, tileAt } from '@shared/types'
import { LEFT } from '@shared/shotView'
import { insideIds } from '../game/entering'
import { isTwister } from '../render/tornado'
import type { SoundName } from './bank'
import { AGE_SOUND, CRIES, Crier, FALLEN, TRAINED, Voice, collapseSound, impactSound, launchSound, voiceOf } from './kinds'
import { Told, newsSound } from './news'
import { ROLL } from '../render/tremor'

const STOCK: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']
const GATE_REACH = 1.6 // jako v game/entities.ts, ať brána vrzne, když se otevře
const HEAL_REACH = 4.5
const WARN = 7 // jak blízko musí být člověk, aby na něj rozběhnuté zvíře zavrčelo
const HIT = 0.8 // jak daleko od místa dopadu ještě stojí zasažený

/** Zvuk na mapě (v dlaždicích). Bez souřadnic zní všude stejně. */
export interface SoundEvent {
  name: SoundName
  x?: number
  y?: number
}

interface Seen {
  id: number
  owner: number
  kind: EntityKind
  x: number
  y: number
  hp: number
  unspoiled: number
  maxHp: number
  radius: number
  act: string
  chant: boolean
  held: boolean // v chapadlech chobotnice
  relics: number // kolik jich nese, u budov vždy 0
  site: boolean
  e: Entity
}

/** Otisk stavu. Simulace mění stav na místě, takže k porovnání nestačí odkaz. */
export interface Moment {
  ents: Map<number, Seen>
  inside: Set<number> // schovaní v budovách a vozech, u soupeře po síti neznámí
  open: Set<number> // brány, kterými někdo prochází
  shots: Map<number, Shot>
  trees: Uint8Array // 0 nic, 1 strom, 2 strom, na který hráč vidí
  water: (x: number, y: number) => boolean
  size: number
  stock: number[][] // suroviny hráčů
  ages: Age[]
  techs: readonly TechId[][]
  news: readonly Told[]
  over: boolean
  winners: readonly number[]
  truce: boolean
  tick: number
  events: readonly SeenEvent[]
  friends: (a: number, b: number) => boolean // stejný hráč nebo spojenec
}

export function capture(s: GameState, me = 0): Moment {
  const ents = new Map<number, Seen>()
  const gates: Seen[] = []
  for (const e of s.entities) {
    const { id, owner, kind, x, y, hp, maxHp, radius, act } = e
    const seen = { e, id, owner, kind, x, y, hp, unspoiled: unspoiled(e), maxHp, radius, act, chant: e.chant > 0, held: e.heldBy !== null, relics: isUnit(kind) ? e.relics : 0, site: e.buildLeft > 0 }
    ents.set(id, seen)
    if (!seen.site && isGate(e)) gates.push(seen)
  }
  const open = new Set<number>()
  for (const g of gates) for (const e of ents.values()) if (e.owner === g.owner && isUnit(e.kind) && Math.hypot(e.x - g.x, e.y - g.y) < GATE_REACH) open.add(g.id)
  return {
    ents,
    inside: insideIds(s),
    open,
    shots: new Map(s.shots.map((shot) => [shot.id, shot])),
    trees: Uint8Array.from(s.map.tiles, (t, i) => (t.resource !== 'wood' ? 0 : seesTile(s, me, i % s.map.size, Math.floor(i / s.map.size)) ? 2 : 1)),
    water: (x, y) => tileAt(s.map, Math.round(x), Math.round(y))?.terrain === 'water',
    size: s.map.size,
    stock: s.players.map((p) => STOCK.map((k) => p[k])),
    ages: s.players.map((p) => p.age),
    techs: s.players.map((p) => [...p.techs]),
    news: [...s.news],
    over: s.over,
    winners: s.winners,
    truce: s.truce,
    tick: s.tick,
    events: s.seenEvents, // snapshot přinese vždy nové pole
    friends: (a, b) => allied(s, a, b),
  }
}

/** Náklad nosí vesničan a rybářská loď. */
const gathers = (k: EntityKind): boolean => isUnit(k) && (UNITS[k].worker || !!UNITS[k].fisher)

const gapTo = (e: Seen, x: number, y: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - e.x) - e.radius), Math.max(0, Math.abs(y - e.y) - e.radius))

const say = (out: SoundEvent[], name: SoundName, e: { x: number; y: number }): number => out.push({ name, x: e.x, y: e.y })

/** Co se mezi dvěma okamžiky stalo a má být slyšet hráči `me`. Funguje stejně nad simulací i nad snapshoty. */
export function soundEvents(prev: Moment, next: Moment, me: number): SoundEvent[] {
  const out: SoundEvent[] = []
  arrivals(prev, next, me, out)
  shooting(prev, next, out)
  departures(prev, next, out)
  economy(prev, next, me, out)
  progress(prev, next, me, out)
  weather(prev, next, out)
  if (next.over && !prev.over) out.push({ name: next.truce ? 'ally' : next.winners.includes(me) ? 'victory' : 'defeat' })
  return out
}

/** Nové věci na mapě a co se změnilo na těch starých. */
function arrivals(prev: Moment, next: Moment, me: number, out: SoundEvent[]): void {
  for (const e of next.ents.values()) {
    const old = prev.ents.get(e.id)
    const mine = e.owner === me
    if (isAnimal(e.kind)) {
      cry(next, old, e, out)
      continue
    }
    if (!old) {
      if (!mine || prev.inside.has(e.id)) continue // vyšel z úkrytu
      if (e.site) say(out, 'place', e)
      else if (isUnit(e.kind)) say(out, TRAINED[voiceOf(e.kind) as Exclude<Voice, 'beast'>], e)
      continue
    }
    if (old.site && !e.site && mine) say(out, 'built', e)
    if (old.owner !== e.owner) say(out, old.owner === me ? 'converted_lost' : 'converted', e)
    if (e.held && !old.held) say(out, 'splash', e) // chapadla
    if (e.chant) say(out, 'chant_convert', e)
    if (e.relics > old.relics) say(out, 'relic_pickup', e)
    if (mine && next.open.has(e.id) !== prev.open.has(e.id)) say(out, next.open.has(e.id) ? 'gate_open' : 'gate_close', e)
    if (e.hp > old.hp && e.maxHp === old.maxHp && isUnit(e.kind)) {
      const healer = healerOf(next, e)
      if (healer) say(out, 'chant_heal', healer)
    }
    if (e.unspoiled < old.unspoiled && mine && (e.kind === 'villager' || !isUnit(e.kind))) out.push({ name: 'horn' })
  }
}

/** Zvíře se ozve, když dostane ránu, když padne a když se rozběhne na člověka. */
function cry(m: Moment, old: Seen | undefined, e: Seen, out: SoundEvent[]): void {
  if (e.kind === 'whale') return // moře ji vyplavilo už mrtvou
  const { hurt, die, attack } = CRIES[e.kind as Crier]
  if (old && old.hp > 0 && e.hp < old.hp) say(out, e.hp > 0 ? hurt : die, e)
  if (!attack || e.hp <= 0 || !old || old.act !== 'idle' || e.act === 'idle') return
  for (const o of m.ents.values()) {
    if (o.owner >= 0 && isUnit(o.kind) && !isAnimal(o.kind) && Math.hypot(o.x - e.x, o.y - e.y) < WARN) return void say(out, attack, e)
  }
}

/** Mnich, který stojí u léčeného. Drak a budovy se léčí i bez něj. */
function healerOf(m: Moment, patient: Seen): Seen | undefined {
  for (const e of m.ents.values()) {
    if (m.friends(e.owner, patient.owner) && e.act === 'idle' && e !== patient && isUnit(e.kind) && voiceOf(e.kind) === 'monk' && Math.hypot(e.x - patient.x, e.y - patient.y) < HEAL_REACH) return e
  }
}

/** Výstřel z mlhy ani dopad do ní slyšet není. */
function shooting(prev: Moment, next: Moment, out: SoundEvent[]): void {
  for (const [id, shot] of next.shots) if (!prev.shots.has(id) && shot.by) say(out, launchSound(shot.kind, shot.unit), shot.from)
  for (const [id, shot] of prev.shots) {
    if (next.shots.has(id) || shot.target === LEFT) continue
    const target = prev.ents.get(shot.target)
    const hit = target && gapTo(target, shot.to.x, shot.to.y) <= HIT ? target.kind : null
    say(out, impactSound(shot.kind, shot.unit, hit, next.water(shot.to.x, shot.to.y)), shot.to)
  }
}

function departures(prev: Moment, next: Moment, out: SoundEvent[]): void {
  for (const e of prev.ents.values()) {
    // kdo padl, má na posledním objektu nulu; ostatní se schovali nebo odešli do mlhy. Zabité zvíře umřelo už dřív.
    if (next.ents.has(e.id) || e.e.hp > 0 || e.hp <= 0) continue
    if (isUnit(e.kind) && UNITS[e.kind].attack?.selfDestruct && e.act === 'fight') say(out, 'cannon_hit', e) // zápalná loď se trefila
    if (isAnimal(e.kind)) say(out, CRIES[e.kind as Crier].die, e) // vlk po sobě mršinu nenechá
    else say(out, isUnit(e.kind) ? FALLEN[voiceOf(e.kind) as Exclude<Voice, 'beast'>] : collapseSound(e.kind), e)
  }
}

function economy(prev: Moment, next: Moment, me: number, out: SoundEvent[]): void {
  const gained = STOCK.filter((_, i) => next.stock[me]?.[i] > prev.stock[me]?.[i])
  if (gained.length) {
    const mine = [...next.ents.values()].filter((e) => e.owner === me)
    const drops = mine.filter((e) => !e.site && gained.some((k) => isDropoff(e.kind, k)))
    const carrier = mine.find((v) => gathers(v.kind) && drops.some((d) => gapTo(d, v.x, v.y) <= DROP_RANGE))
    if (carrier) say(out, 'deliver', carrier)
  }
  prev.trees.forEach((tree, i) => {
    if (tree === 2 && !next.trees[i]) say(out, 'tree_fall', { x: i % next.size, y: Math.floor(i / next.size) })
  })
}

/** Výzkumy s vlastní znělkou. */
const TECH_SOUND: Partial<Record<TechId, SoundName>> = { trdelnik: 'trdelnik', dragonInTownHall: 'dragon_roar', shem: 'golem_wake' }

/** Výzkumy, věky a zprávy ze hry. */
function progress(prev: Moment, next: Moment, me: number, out: SoundEvent[]): void {
  next.ages.forEach((age, p) => {
    if (prev.ages[p] !== undefined && age !== prev.ages[p]) out.push({ name: p === me ? AGE_SOUND[age] : 'age_foe' })
  })
  const known = new Set(prev.techs[me])
  for (const t of next.techs[me] ?? []) if (!known.has(t) && !TECHS[t].advances) out.push({ name: TECH_SOUND[t] ?? 'research' })
  // čísla zpráv jen rostou, po novém připojení tak staré zprávy znovu nezazní
  const told = Math.max(-1, ...prev.news.map((n) => n.id))
  for (const n of next.news) {
    const name = n.id > told ? newsSound(n, me) : null
    if (name) out.push({ name })
  }
}

const ROAR = 3 // s, po kolika hřmí tornádo tam, kde zrovna je

/** Hrom při úderu blesku a dopadu meteoritu, před bouřkou a tornádem jen z dálky. Co je bez místa, je jinde a slyšet není, obra cítí všichni. */
function weather(prev: Moment, next: Moment, out: SoundEvent[]): void {
  const now = (tick: number): boolean => tick > prev.tick && tick <= next.tick
  for (const e of next.events) {
    const { kind, at, start, on, until, marks } = e
    if (kind === 'meteor' && at && now(on)) say(out, 'thunder', at)
    if (kind !== 'giant' && ((kind !== 'storm' && kind !== 'tornado') || !at)) continue
    for (let t = start + ROLL.first * SIM_HZ; t < on; t += ROLL.every * SIM_HZ) if (now(t)) out.push({ name: 'rumble' })
    if (isTwister(e)) for (let t = on; t < until; t += ROAR * SIM_HZ) if (now(t)) say(out, 'rumble', funnelAt(e, t))
    for (const m of marks ?? []) if (now(m.at)) say(out, 'thunder', m)
  }
}
