import { SIM_HZ } from '@shared/constants'
import { SIGHTS } from '@shared/data/nature'
import { GameState, Vec, isUnit, reachOf } from '@shared/sim/state'
import { tileAt } from '@shared/types'
import type { Rect } from '../render/fauna'
import { tileToWorld, worldToTile } from '../render/iso'

// Výjevy jen na pohled: Nessie, Ikaros, Don Quijote a Blaničtí rytíři. Simulace ani ostatní hráči o nich nevědí.
// Bez PixiJS, kreslí je sightLayer.ts.

export const SIGHT_KINDS = ['nessie', 'icarus', 'quixote', 'knights'] as const
export type SightKind = (typeof SIGHT_KINDS)[number]

/** Jedna kreslená postava. Místo na zemi je ve world px, `lift` = o kolik px nad ním letí, `t` = čas v animaci. */
export interface Figure {
  kind: SightKind
  anim: string
  dir: number
  t: number
  x: number
  y: number
  lift: number
  alpha: number
}

/** Co hráč zrovna vidí. */
export interface Stage {
  state: GameState
  view: Rect
  light: (gx: number, gy: number) => number // jak moc je na dlaždici vidět, 0–1
  mist: boolean // je zrovna mlha?
  ready: (kind: SightKind) => boolean // má obrázky? Když ne, začne je stahovat.
}

/** Postavy v čase `t` sekund, null = konec. */
type Play = (t: number) => Figure[] | null

const TRY = 1 // s mezi pokusy
const CHANCE = 0.15 // ať výjev nepřijde hned, jak může
const SPOTS = 30 // tolik míst se na jeden pokus zkusí
const LIT = 0.9
const VANISH = 0.5 // s, za jak dlouho zmizí, když se začne bojovat
const HIDES = [0, 1, 2, 3] // tolik dlaždic k divákovi nesmí stát budova ani strom
const INSET = { side: 0.08, top: 0.15, bottom: 0.25 } // dole je panel

// směry na mapě podle čísla strany, ze které je postava vyfocená
const DIRS: Record<number, Vec> = { 1: { x: 0, y: 1 }, 2: { x: -Math.SQRT1_2, y: Math.SQRT1_2 }, 6: { x: Math.SQRT1_2, y: -Math.SQRT1_2 }, 7: { x: 1, y: 0 } }

const clamp = (v: number): number => Math.max(0, Math.min(1, v))
/** Náběh na začátku a doznění na konci úseku. */
const ease = (t: number, end: number, by: number): number => clamp(Math.min(t, end - t) / by)
const along = (from: Vec, dir: number, d: number): Vec => ({ x: from.x + DIRS[dir].x * d, y: from.y + DIRS[dir].y * d })
const figure = (kind: SightKind, anim: string, dir: number, t: number, at: Vec, alpha = 1, lift = 0): Figure => ({ kind, anim, dir, t, ...tileToWorld(at.x, at.y), alpha, lift })

export class Sights {
  figures: Figure[] = []
  private left = new Set<SightKind>(SIGHT_KINDS)
  private from = SIGHTS.first * SIM_HZ // dřív se nic neukáže
  private wait = TRY
  private asked = false // obrázky už se stahují, teď se jen čeká na ně
  private now: { play: Play; t: number; shown: number } | null = null

  constructor(private random: () => number = Math.random) {}

  step(dt: number, stage: Stage): void {
    if (dt <= 0) return
    if (!this.now) this.look(dt, stage)
    const { now } = this
    if (!now) return
    now.t += dt
    if (now.shown < 1 || fighting(stage)) now.shown -= dt / VANISH
    const figures = now.shown > 0 && now.play(now.t)
    this.figures = figures || []
    for (const f of this.figures) {
      const { gx, gy } = worldToTile(f.x, f.y)
      f.alpha *= now.shown * stage.light(gx, gy)
    }
    if (figures) return
    this.now = null
    this.from = stage.state.tick + SIGHTS.gap * SIM_HZ
  }

  /** Občas zkusí, jestli se do záběru nějaký výjev hodí. */
  private look(dt: number, stage: Stage): void {
    if (!this.left.size || stage.state.tick < this.from) return
    this.wait -= dt
    if (this.wait > 0) return
    this.wait = TRY
    if ((!this.asked && this.random() > CHANCE) || fighting(stage)) return
    const kinds = [...this.left]
    for (let i = Math.floor(this.random() * kinds.length), n = kinds.length; n > 0; i++, n--) {
      const kind = kinds[i % kinds.length]
      const play = this.find(kind, stage)
      if (!play) continue
      this.asked = !stage.ready(kind)
      if (this.asked) return
      this.left.delete(kind)
      this.now = { play, t: 0, shown: 1 }
      return
    }
  }

  private find(kind: SightKind, stage: Stage): Play | null {
    if (kind === 'quixote') return this.quixote(stage)
    for (let i = 0; i < SPOTS; i++) {
      const play = this[kind](stage, this.spot(stage))
      if (play) return play
    }
    return null
  }

  /** Náhodná dlaždice v záběru. */
  private spot({ view }: Stage): Vec {
    const { x0, y0, x1, y1 } = inner(view)
    const { gx, gy } = worldToTile(x0 + this.random() * (x1 - x0), y0 + this.random() * (y1 - y0))
    return { x: gx, y: gy }
  }

  /** Vynoří se na širé vodě, kus popluje a zase se ponoří. */
  private nessie(stage: Stage, at: Vec): Play | null {
    if (!openWater(stage, at, 3) || !visible(stage, along(at, 7, -3.5))) return null // i s ocasem
    const [rise, swim] = [1.6, 9]
    return (t) => {
      const where = along(at, 7, clamp(t / (rise * 2 + swim)) * 0.9 - 0.4)
      if (t < rise) return [figure('nessie', 'rise', 7, t, where, ease(t, Infinity, 0.3))]
      if (t < rise + swim) return [figure('nessie', 'swim', 7, t - rise, where)]
      const down = rise * 2 + swim - t
      return down > 0 ? [figure('nessie', 'rise', 7, down, where, ease(down, Infinity, 0.3))] : null
    }
  }

  /** Letí nad vodou, křídla ho přestanou nést a spadne do ní. */
  private icarus(stage: Stage, at: Vec): Play | null {
    const [fly, fall, splash] = [3.6, 1.2, 1.7]
    const [glide, height] = [1.1, 300] // dlaždic za sekundu, px
    const start = along(at, 7, -glide * (fly + fall))
    if (!openWater(stage, at, 1) || stage.light(start.x, start.y) < LIT) return null
    if (tileToWorld(at.x, at.y).y - height < stage.view.y0 + 100) return null // odkud padá, je taky vidět
    return (t) => {
      const where = along(start, 7, glide * Math.min(t, fly + fall))
      if (t < fly) return [figure('icarus', 'fly', 7, t, where, ease(t, Infinity, 0.6), height + Math.sin(t * 2.4) * 14)]
      const down = (t - fly) / fall
      if (down < 1) return [figure('icarus', 'fall', 7, t - fly, where, 1, (height + Math.sin(fly * 2.4) * 14) * (1 - down * down))]
      const wet = t - fly - fall
      return wet < splash ? [figure('icarus', 'splash', 7, wet, where, ease(splash - wet, Infinity, 0.5))] : null
    }
  }

  /** Rozjede se proti lopatkám mlýna, ty ho shodí. */
  private quixote(stage: Stage): Play | null {
    const [salute, run, speed, lies] = [1.8, 4, 3, 3.4]
    for (const mill of stage.state.entities) {
      if (mill.kind !== 'mill' || mill.buildLeft > 0 || mill.hp <= 0) continue
      // lopatky míří doleva dolů, proto zleva končí vedle nich a zprava před nimi
      for (const [dir, x, y] of [[6, -1.6, 1.6], [2, 2, 1.4]]) {
        const end = { x: mill.x + x, y: mill.y + y }
        const start = along(end, dir, -run)
        if (!passable(stage, start, dir, run)) continue
        const hit = salute + run / speed
        return (t) => {
          if (t < salute) return [figure('quixote', 'idle', dir, t, start, ease(t, Infinity, 0.6))]
          if (t < hit) return [figure('quixote', 'charge', dir, t - salute, along(start, dir, (t - salute) * speed))]
          return t < hit + lies ? [figure('quixote', 'fall', dir, t - hit, end, ease(hit + lies - t, Infinity, 0.8))] : null
        }
      }
    }
    return null
  }

  /** Průvod přízraků v mlze, jinak po okraji mapy. */
  private knights(stage: Stage, at: Vec): Play | null {
    const [riders, gap, route, speed] = [5, 1.6, 8, 1.6]
    const far = stage.state.map.size - 2
    const dir = this.random() < 0.5 ? 1 : 7
    const edge = this.random() < 0.5 ? 1 : far
    const middle = stage.mist ? at : dir === 1 ? { x: edge, y: at.y } : { x: at.x, y: edge }
    const start = along(middle, dir, -route / 2)
    if (!passable(stage, start, dir, route)) return null
    return (t) => {
      if (t * speed > route + gap * (riders - 1)) return null
      return Array.from({ length: riders }, (_, i) => {
        const d = t * speed - i * gap
        const where = along(start, dir, Math.max(0, Math.min(route, d)))
        return figure('knights', 'ride', dir, t + i * 0.37, where, 0.7 * ease(d, route, 2))
      })
    }
  }
}

/** Kus záběru, kde výjevu nic nepřekáží. */
function inner({ x0, y0, x1, y1 }: Rect): Rect {
  const [w, h] = [x1 - x0, y1 - y0]
  return { x0: x0 + w * INSET.side, y0: y0 + h * INSET.top, x1: x1 - w * INSET.side, y1: y1 - h * INSET.bottom }
}

function visible({ state: { map }, view, light }: Stage, { x, y }: Vec): boolean {
  const [w, { x0, y0, x1, y1 }] = [tileToWorld(x, y), inner(view)]
  return w.x > x0 && w.x < x1 && w.y > y0 && w.y < y1 && !!tileAt(map, Math.round(x), Math.round(y)) && light(x, y) >= LIT
}

/** Bojuje se v záběru nebo těsně vedle? */
function fighting({ state, view }: Stage): boolean {
  const near = ({ x, y }: Vec): boolean => {
    const w = tileToWorld(x, y)
    return w.x > view.x0 - 100 && w.x < view.x1 + 100 && w.y > view.y0 - 100 && w.y < view.y1 + 100
  }
  return state.entities.some((e) => e.act === 'fight' && near(e)) || state.shots.some((s) => near(s.to))
}

/** Voda `r` dlaždic na všechny strany, kam hráč vidí a kde nikdo není. */
function openWater(stage: Stage, at: Vec, r: number): boolean {
  if (!visible(stage, at)) return false
  const { map, entities } = stage.state
  for (let y = at.y - r; y <= at.y + r; y++) for (let x = at.x - r; x <= at.x + r; x++) if (tileAt(map, x, y)?.terrain !== 'water' || stage.light(x, y) < LIT) return false
  return !entities.some((e) => Math.hypot(e.x - at.x, e.y - at.y) < r + 1)
}

/** Vede tudy přes `length` dlaždic volná cesta, kterou nic nezakrývá? */
function passable(stage: Stage, from: Vec, dir: number, length: number): boolean {
  const { map, entities } = stage.state
  for (let d = 0; d <= length; d += 0.5) {
    const at = along(from, dir, d)
    const tile = tileAt(map, Math.round(at.x), Math.round(at.y))
    if (!visible(stage, at) || !tile || tile.terrain === 'water' || tile.blocked) return false
    for (const k of HIDES) {
      const [x, y] = [at.x + k, at.y + k]
      if (tileAt(map, Math.round(x), Math.round(y))?.resource === 'wood') return false
      if (entities.some((e) => {
        const [rx, ry] = reachOf(e)
        return (!isUnit(e.kind) || e.radius >= 1) && Math.abs(e.x - x) < rx + 0.5 && Math.abs(e.y - y) < ry + 0.5
      })) return false
    }
  }
  return true
}
