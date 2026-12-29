import { GATHER_RANGE } from '@shared/constants'
import { hostile } from '@shared/sim/diplomacy'
import { Entity, GameState, isUnit } from '@shared/sim/state'
import { UNITS, UnitKind } from '@shared/data/units'
import { tileAt } from '@shared/types'
import type { Manifest } from '../render/frames'
import { atlasFor } from '../render/looks'
import type { SoundName } from './bank'
import type { SoundEvent } from './events'
import { CHARGE, STEPS, blowSound, voiceOf } from './kinds'

/** Ve které části cyklu animace přijde úder. */
const HIT: Record<string, number> = { chop: 0.625, mine: 0.625, fight: 0.625, build: 0.625, forage: 0.45 }
/** Rybářská loď v každém cyklu síť spustí a vytáhne. Nejníž je v obrázcích ve třech čtvrtinách. */
const NET: [number, SoundName][] = [[0.45, 'fish_cast'], [0.85, 'fish_haul']]
const HAMMER_EVERY = 0.7 // s, na stavbě, u které nikdo nemá animaci stavění
const REACH = 1.7 // dlaždic, kde hledat toho, kdo dostal ránu

interface Beat {
  act: string
  since: number
  blows: number
}

const gapTo = (e: Entity, x: number, y: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - e.x) - e.radius), Math.max(0, Math.abs(y - e.y) - e.radius))

/** Zvuky práce, chůze a boje v rytmu animací. Počítá čas stejně jako GameView, takže úder zní se snímkem dopadu. */
export class Rhythm {
  private beats = new Map<number, Beat>()
  private sites = new Map<number, { left: number; idle: number; since: number }>()
  private times = new Map<string, number>()

  constructor(private units: Manifest['units']) {}

  advance(s: GameState, dt: number): SoundEvent[] {
    const out: SoundEvent[] = []
    const alive = new Set<number>()
    for (const e of s.entities) {
      if (!isUnit(e.kind)) {
        if (e.buildLeft > 0 && this.hammered(s, e, dt)) out.push({ name: 'hammer', x: e.x, y: e.y })
        else if (e.buildLeft <= 0) this.sites.delete(e.id)
        continue
      }
      alive.add(e.id)
      const b = this.beats.get(e.id) ?? { act: e.act, since: (e.id * 0.37) % 1, blows: e.id }
      this.beats.set(e.id, b)
      const before = b.since
      b.since += dt
      if (b.act !== e.act) {
        Object.assign(b, { act: e.act, since: 0 })
        const cry = e.act === 'fight' ? CHARGE[voiceOf(e.kind)] : undefined
        if (cry) out.push({ name: cry, x: e.x, y: e.y })
        continue
      }
      const name = this.due(s, e, b, before)
      if (name) out.push({ name, x: e.x, y: e.y })
    }
    for (const id of this.beats.keys()) if (!alive.has(id)) this.beats.delete(id)
    return out
  }

  /** Co má právě teď zaznít. */
  private due(s: GameState, e: Entity, b: Beat, before: number): SoundName | null {
    const passed = (time: number, hit: number): boolean => Math.floor(b.since / time - hit) > Math.floor(before / time - hit)
    if (e.act === 'walk') {
      const step = STEPS[voiceOf(e.kind)]
      return step && passed(step.every, 0.2) ? step.name : null
    }
    if (e.act === 'forage' && UNITS[e.kind as UnitKind].fisher) {
      const time = this.cycle(e, 'fish')
      return (time && NET.find(([at]) => passed(time, at))?.[1]) || null
    }
    const time = HIT[e.act] === undefined ? 0 : this.cycle(e)
    if (!time || !passed(time, HIT[e.act])) return null
    if (e.act !== 'fight') return this.work(s, e, b)
    // výstřel ohlásí střela sama
    if (UNITS[e.kind as UnitKind].attack?.shot) return null
    return blowSound(e.kind, this.victim(s, e)?.kind ?? null, b.blows++)
  }

  /** Délka cyklu animace. Kdo nemá vlastní obrázky, má je i s časem od souseda v řadě. */
  private cycle(e: Entity, anim: string = e.act): number {
    const key = `${e.kind}/${anim}`
    let t = this.times.get(key)
    if (t === undefined) this.times.set(key, (t = this.units[atlasFor({ units: this.units }, e.kind) ?? '']?.[anim]?.time ?? 0))
    return t
  }

  private work(s: GameState, e: Entity, b: Beat): SoundName {
    if (e.act === 'forage') {
      if (tileAt(s.map, Math.round(e.x), Math.round(e.y))?.farm) return 'farm'
      return this.fishes(s, e) ? NET[b.blows++ % 2][1] : 'berries'
    }
    if (e.act === 'chop') {
      if (e.task !== 'build') return 'chop'
      const site = this.nearest(s, e, (o) => o.owner === e.owner && !isUnit(o.kind))
      return site && site.buildLeft <= 0 ? 'repair' : 'hammer'
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (tileAt(s.map, Math.round(e.x) + dx, Math.round(e.y) + dy)?.resource === 'gold') return 'mine_gold'
    }
    return 'mine_stone'
  }

  /** Je nejbližší jídlo ve vodě? Co vesničan sbírá, po síti nechodí. */
  private fishes({ map }: GameState, e: Entity): boolean {
    let water = false
    let bd = GATHER_RANGE
    for (let y = Math.round(e.y) - 2; y <= Math.round(e.y) + 2; y++) {
      for (let x = Math.round(e.x) - 2; x <= Math.round(e.x) + 2; x++) {
        const t = tileAt(map, x, y)
        const d = Math.hypot(x - e.x, y - e.y)
        if (t?.resource === 'food' && d <= bd) [bd, water] = [d, t.terrain === 'water']
      }
    }
    return water
  }

  /** Koho jednotka bije. Cíl po síti nechodí, vezme se nejbližší cizí. */
  private victim(s: GameState, e: Entity): Entity | null {
    const known = e.target === null ? undefined : s.entities.find((o) => o.id === e.target)
    return known ?? this.nearest(s, e, (o) => o.hp > 0 && hostile(s, e.owner, o.owner))
  }

  private nearest(s: GameState, e: Entity, fits: (o: Entity) => boolean): Entity | null {
    let best: Entity | null = null
    let bd = REACH
    for (const o of s.entities) {
      if (Math.abs(o.x - e.x) > REACH + o.radius || !fits(o)) continue
      const d = gapTo(o, e.x, e.y)
      if (d < bd) [bd, best] = [d, o]
    }
    return best
  }

  /** Buší se, jen dokud stavbě ubývá práce. */
  private hammered(s: GameState, e: Entity, dt: number): boolean {
    const b = this.sites.get(e.id) ?? { left: e.buildLeft, idle: 1, since: 0 }
    this.sites.set(e.id, b)
    b.idle = e.buildLeft < b.left ? 0 : b.idle + dt
    b.left = e.buildLeft
    if (b.idle > 0.2) return false
    b.since += dt
    if (b.since < HAMMER_EVERY) return false
    b.since -= HAMMER_EVERY
    return !s.entities.some((v) => v.task === 'build' && Math.hypot(v.x - e.x, v.y - e.y) < e.radius + 3)
  }
}
