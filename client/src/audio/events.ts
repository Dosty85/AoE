import { DROP_RANGE } from '@shared/constants'
import type { Age } from '@shared/data/ages'
import { TECHS, TechId } from '@shared/data/techs'
import { EntityKind, GameState, Shot, defOf, isDropoff, isGate, isUnit } from '@shared/sim/state'
import { ResourceKind, tileAt } from '@shared/types'
import type { SoundName } from './bank'
import { AGE_SOUND, FALLEN, TRAINED, collapseSound, impactSound, launchSound, voiceOf } from './kinds'
import { Told, newsSound } from './news'

const STOCK: readonly ResourceKind[] = ['wood', 'food', 'gold', 'stone']
const GATE_REACH = 1.6 // jako v game/entities.ts, ať brána vrzne, když se otevře
const DOOR = 2 // blíž u budovy cizí jednotka nejspíš vešla, neumřela
const HEAL_REACH = 4.5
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
  maxHp: number
  radius: number
  act: string
  chant: boolean
  site: boolean
}

/** Otisk stavu. Simulace mění stav na místě, takže k porovnání nestačí odkaz. */
export interface Moment {
  ents: Map<number, Seen>
  inside: Set<number> // schovaní v budovách a vozech, u soupeře po síti neznámí
  open: Set<number> // brány, kterými někdo prochází
  shots: Map<number, Shot>
  trees: Uint8Array
  water: (x: number, y: number) => boolean
  size: number
  stock: number[][] // suroviny hráčů
  ages: Age[]
  techs: readonly TechId[][]
  news: readonly Told[]
  over: boolean
  winners: readonly number[]
}

export function capture(s: GameState): Moment {
  const ents = new Map<number, Seen>()
  const inside = new Set<number>()
  const gates: Seen[] = []
  for (const e of s.entities) {
    const { id, owner, kind, x, y, hp, maxHp, radius, act } = e
    const seen = { id, owner, kind, x, y, hp, maxHp, radius, act, chant: e.chant > 0, site: e.buildLeft > 0 }
    ents.set(id, seen)
    for (const g of e.garrison) inside.add(g.id)
    if (!seen.site && isGate(e)) gates.push(seen)
  }
  const open = new Set<number>()
  for (const g of gates) for (const e of ents.values()) if (e.owner === g.owner && isUnit(e.kind) && Math.hypot(e.x - g.x, e.y - g.y) < GATE_REACH) open.add(g.id)
  return {
    ents,
    inside,
    open,
    shots: new Map(s.shots.map((shot) => [shot.id, shot])),
    trees: Uint8Array.from(s.map.tiles, (t) => (t.resource === 'wood' ? 1 : 0)),
    water: (x, y) => tileAt(s.map, Math.round(x), Math.round(y))?.terrain === 'water',
    size: s.map.size,
    stock: s.players.map((p) => STOCK.map((k) => p[k])),
    ages: s.players.map((p) => p.age),
    techs: s.players.map((p) => [...p.techs]),
    news: [...s.news],
    over: s.over,
    winners: s.winner === null ? [] : [s.winner],
  }
}

const gapTo = (e: Seen, x: number, y: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - e.x) - e.radius), Math.max(0, Math.abs(y - e.y) - e.radius))

const say = (out: SoundEvent[], name: SoundName, e: { x: number; y: number }): number => out.push({ name, x: e.x, y: e.y })

/** Co se mezi dvěma okamžiky stalo a má být slyšet hráči `me`. Funguje stejně nad simulací i nad snapshoty. */
export function soundEvents(prev: Moment, next: Moment, me: number): SoundEvent[] {
  const out: SoundEvent[] = []
  arrivals(prev, next, me, out)
  shooting(prev, next, out)
  departures(prev, next, me, out)
  economy(prev, next, me, out)
  progress(prev, next, me, out)
  if (next.over && !prev.over) out.push({ name: next.winners.includes(me) ? 'victory' : 'defeat' })
  return out
}

/** Nové věci na mapě a co se změnilo na těch starých. */
function arrivals(prev: Moment, next: Moment, me: number, out: SoundEvent[]): void {
  for (const e of next.ents.values()) {
    const old = prev.ents.get(e.id)
    const mine = e.owner === me
    if (!old) {
      if (!mine) continue
      if (prev.inside.has(e.id)) say(out, 'door', e)
      else if (e.site) say(out, 'place', e)
      else if (isUnit(e.kind)) say(out, TRAINED[voiceOf(e.kind)], e)
      continue
    }
    if (old.site && !e.site && mine) say(out, 'built', e)
    if (old.owner !== e.owner) say(out, old.owner === me ? 'converted_lost' : 'converted', e)
    if (e.chant) say(out, 'chant_convert', e)
    if (mine && next.open.has(e.id) !== prev.open.has(e.id)) say(out, next.open.has(e.id) ? 'gate_open' : 'gate_close', e)
    if (e.hp > old.hp && e.maxHp === old.maxHp && isUnit(e.kind)) {
      const healer = healerOf(next, e)
      if (healer) say(out, 'chant_heal', healer)
    }
    if (e.hp < old.hp && mine && (e.kind === 'villager' || !isUnit(e.kind))) out.push({ name: 'horn' })
  }
}

/** Mnich, který stojí u léčeného. Drak a budovy se léčí i bez něj. */
function healerOf(m: Moment, patient: Seen): Seen | undefined {
  for (const e of m.ents.values()) {
    if (e.owner === patient.owner && e.act === 'idle' && e !== patient && isUnit(e.kind) && voiceOf(e.kind) === 'monk' && Math.hypot(e.x - patient.x, e.y - patient.y) < HEAL_REACH) return e
  }
}

function shooting(prev: Moment, next: Moment, out: SoundEvent[]): void {
  for (const [id, shot] of next.shots) if (!prev.shots.has(id)) say(out, launchSound(shot.kind, shot.unit), shot.from)
  for (const [id, shot] of prev.shots) {
    if (next.shots.has(id)) continue
    const target = prev.ents.get(shot.target)
    const hit = target && gapTo(target, shot.to.x, shot.to.y) <= HIT ? target.kind : null
    say(out, impactSound(shot.kind, shot.unit, hit, next.water(shot.to.x, shot.to.y)), shot.to)
  }
}

function departures(prev: Moment, next: Moment, me: number, out: SoundEvent[]): void {
  for (const e of prev.ents.values()) {
    if (next.ents.has(e.id)) continue
    const mine = e.owner === me
    if (next.inside.has(e.id)) {
      if (mine) say(out, 'door', e)
      continue
    }
    // zdravý cizí jen zmizel z dohledu, raněný u vlastních dveří vešel dovnitř
    if (!mine && (e.hp >= e.maxHp || (isUnit(e.kind) && atDoor(next, e)))) continue
    say(out, isUnit(e.kind) ? FALLEN[voiceOf(e.kind)] : collapseSound(e.kind), e)
  }
}

function atDoor(m: Moment, e: Seen): boolean {
  for (const h of m.ents.values()) if (h.owner === e.owner && !h.site && defOf(h.kind).garrison > 0 && gapTo(h, e.x, e.y) <= DOOR) return true
  return false
}

function economy(prev: Moment, next: Moment, me: number, out: SoundEvent[]): void {
  const gained = STOCK.filter((_, i) => next.stock[me]?.[i] > prev.stock[me]?.[i])
  if (gained.length) {
    const mine = [...next.ents.values()].filter((e) => e.owner === me)
    const drops = mine.filter((e) => !e.site && gained.some((k) => isDropoff(e.kind, k)))
    const carrier = mine.find((v) => v.kind === 'villager' && drops.some((d) => gapTo(d, v.x, v.y) <= DROP_RANGE))
    if (carrier) say(out, 'deliver', carrier)
  }
  prev.trees.forEach((tree, i) => {
    if (tree && !next.trees[i]) say(out, 'tree_fall', { x: i % next.size, y: Math.floor(i / next.size) })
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
