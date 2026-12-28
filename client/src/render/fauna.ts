import { Biome } from '@shared/match'
import { GameMap, tileAt } from '@shared/types'
import { hash } from './scatter'
import { tileToWorld, worldToTile } from './iso'

// Ptáci, ryby, motýli, listí a sníh. Jen na okrasu, simulace o nich neví. Bez PixiJS, kreslí je life.ts.

export interface Rect {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Jedna kreslená věc. Je jich pořád stejně, neviditelná má `alpha` 0. */
export interface Critter {
  sprite: string
  low: boolean // kreslí se pod jednotkami
  x: number
  y: number
  scale: number
  rotation: number
  alpha: number
  tint: number
}

interface Look {
  birds: number // barva ptáků
  drift: 'butterfly' | 'leaf' | 'flake'
  count: number
  tints: number[]
}
const BUTTERFLIES = [0xffffff, 0xf6d84a, 0xf0943a, 0x8fb4f0]
const LOOKS: Record<Biome, Look> = {
  temperate: { birds: 0x6f675f, drift: 'butterfly', count: 9, tints: BUTTERFLIES },
  autumn: { birds: 0x5a5450, drift: 'leaf', count: 26, tints: [0xd2742e, 0xe0a53c, 0xb04a26] },
  mediterranean: { birds: 0xffffff, drift: 'butterfly', count: 9, tints: BUTTERFLIES },
  jungle: { birds: 0xe2483a, drift: 'butterfly', count: 14, tints: [0x4aa8f0, 0xf6d84a, 0xf0643a, 0xffffff] },
  snow: { birds: 0x55565c, drift: 'flake', count: 90, tints: [0xffffff] },
}

const FLOCK = 7
const ALTITUDE = 190 // px nad zemí
const BIRD_SPEED = 150 // px za sekundu
const SHOALS = 6
const JUMP = 0.8 // s
// směry letu po obrazovce, stejné číslování jako u jednotek; svisle je izometrie poloviční
const HEADINGS = [[0, 0.5], [-0.71, 0.35], [-1, 0], [-0.71, -0.35], [0, -0.5], [0.71, -0.35], [1, 0], [0.71, 0.35]]

const none = (low: boolean): Critter => ({ sprite: 'flake_0', low, x: 0, y: 0, scale: 1, rotation: 0, alpha: 0, tint: 0xffffff })
const wrap = (v: number, lo: number, hi: number): number => lo + ((((v - lo) % (hi - lo)) + (hi - lo)) % (hi - lo))

export class Fauna {
  readonly critters: Critter[] = []
  private look: Look
  private time = 0
  private draws = 0

  private birds = Array.from({ length: FLOCK }, () => ({ body: this.add(false), shadow: this.add(true) }))
  private flight = { x: 0, y: 0, dir: 0, size: 0, left: 0, wait: 4 }
  private drifters: { c: Critter; x: number; y: number; seed: number }[]
  private water: { x: number; y: number }[] = []
  private shoals: { c: Critter; x: number; y: number }[] = []
  private jump = { fish: this.add(true), ring: this.add(true), x: 0, y: 0, side: 1, t: Infinity, wait: 3 }

  constructor(
    private map: GameMap,
    private seed: number,
  ) {
    this.look = LOOKS[map.biome]
    this.drifters = Array.from({ length: this.look.count }, (_, i) => ({ c: this.add(false), x: this.random() * 4000, y: this.random() * 4000, seed: i }))
    // jen voda, která má vodu i kolem sebe, ať ryby nejezdí po písku
    map.tiles.forEach((_, i) => {
      const [gx, gy] = [i % map.size, Math.floor(i / map.size)]
      if ([[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => tileAt(map, gx + dx, gy + dy)?.terrain === 'water')) this.water.push(tileToWorld(gx, gy))
    })
    if (this.water.length)
      for (let i = 0; i < SHOALS; i++) this.shoals.push({ c: Object.assign(this.add(true), { sprite: `shoal_${i % 2}` }), ...this.water[Math.floor(this.random() * this.water.length)] })
  }

  private add(low: boolean): Critter {
    const c = none(low)
    this.critters.push(c)
    return c
  }

  private random(): number {
    return hash(this.draws++, this.seed, 90)
  }

  step(dt: number, view: Rect): void {
    this.time += dt
    this.fly(dt, view)
    this.driftAlong(dt, view)
    this.swim(dt, view)
  }

  private fly(dt: number, view: Rect): void {
    const f = this.flight
    if (f.left <= 0) {
      f.wait -= dt
      if (f.wait > 0) return
      f.dir = Math.floor(this.random() * 8)
      f.size = 3 + Math.floor(this.random() * (FLOCK - 2))
      const [hx, hy] = HEADINGS[f.dir]
      const reach = Math.hypot(view.x1 - view.x0, view.y1 - view.y0) / 2 + 300
      // proletí poblíž středu obrazu
      f.x = (view.x0 + view.x1) / 2 + (this.random() - 0.5) * 500 - hx * reach
      f.y = (view.y0 + view.y1) / 2 + ALTITUDE + (this.random() - 0.5) * 300 - hy * reach
      f.left = (reach * 2) / BIRD_SPEED
      f.wait = 14 + this.random() * 22
    }
    f.left -= dt
    const [hx, hy] = HEADINGS[f.dir]
    f.x += hx * BIRD_SPEED * dt
    f.y += hy * BIRD_SPEED * dt
    this.birds.forEach(({ body, shadow }, i) => {
      const on = i < f.size && f.left > 0
      // klín: každý další pár kus za vůdcem a do strany
      const [rank, side] = [Math.ceil(i / 2), i % 2 ? 1 : -1]
      const back = rank * 34
      const wide = rank * 26 * side
      const x = f.x - hx * back - hy * 2 * wide + Math.sin(this.time * 0.9 + i * 2) * 6
      const y = f.y - hy * back + (hx * wide) / 2 + Math.cos(this.time * 0.7 + i * 3) * 4
      // chvíli mává, chvíli plachtí
      const beat = this.time * 1.9 + i * 0.37
      const frame = Math.sin(this.time * 0.8 + i * 1.7) > 0.55 ? 0 : Math.floor((beat % 1) * 6)
      const sprite = `bird_${f.dir}_${frame}`
      Object.assign(body, { sprite, x, y: y - ALTITUDE, alpha: on ? 1 : 0, tint: this.look.birds, scale: 1.1 })
      Object.assign(shadow, { sprite, x: x + ALTITUDE * 0.55, y: y - ALTITUDE * 0.1, alpha: on ? 0.2 : 0, tint: 0, scale: 0.9 })
    })
  }

  /** Motýli, listí a vločky: drží se v obraze, co vyjede na jedné straně, vrátí se na druhé. */
  private driftAlong(dt: number, view: Rect): void {
    const { drift, tints } = this.look
    const [x0, y0, x1, y1] = [view.x0 - 60, view.y0 - 60, view.x1 + 60, view.y1 + 60]
    for (const d of this.drifters) {
      const { c, seed } = d
      const p = this.time + seed * 1.7
      c.tint = tints[seed % tints.length]
      if (drift === 'butterfly') {
        d.x += Math.cos(p * 0.5 + seed) * 34 * dt
        d.y += Math.sin(p * 0.37 + seed * 2) * 18 * dt
        c.sprite = `butterfly_${[0, 1, 2, 3, 2, 1][Math.floor(p * 14) % 6]}`
      } else if (drift === 'leaf') {
        d.x += (26 + Math.sin(p * 1.6) * 30) * dt
        d.y += (30 + Math.cos(p * 3.2) * 14) * dt
        c.sprite = `leaf_${Math.floor(p * 2.5) % 3}`
        c.rotation = Math.sin(p * 1.3) * 1.4
      } else {
        d.x += (14 + Math.sin(p * 0.9) * 14) * dt
        d.y += (42 + (seed % 5) * 9) * dt
        c.scale = 0.6 + (seed % 4) * 0.22
      }
      c.x = d.x = wrap(d.x, x0, x1)
      c.y = d.y = wrap(d.y, y0, y1)
      if (drift === 'butterfly') c.y += Math.sin(p * 5) * 5
      c.alpha = drift === 'flake' ? 0.85 : drift === 'leaf' || this.overGround(c.x, c.y) ? 1 : 0
    }
  }

  private overGround(x: number, y: number): boolean {
    const { gx, gy } = worldToTile(x, y)
    const t = tileAt(this.map, gx, gy)
    return !!t && t.terrain !== 'water'
  }

  private swim(dt: number, view: Rect): void {
    this.shoals.forEach(({ c, x, y }, i) => {
      const p = this.time * 0.22 + i * 2.1
      c.x = x + Math.cos(p) * 26
      c.y = y + Math.sin(p) * 11
      c.alpha = 0.34 + Math.sin(p * 1.7) * 0.12
    })
    const j = this.jump
    j.t += dt
    if (j.t > JUMP * 1.6) {
      j.wait -= dt
      if (j.wait < 0) {
        j.wait = 2 + this.random() * 5
        const near = this.water.filter((w) => w.x > view.x0 && w.x < view.x1 && w.y > view.y0 && w.y < view.y1)
        if (near.length) Object.assign(j, near[Math.floor(this.random() * near.length)], { t: 0, side: this.random() < 0.5 ? -1 : 1 })
      }
    }
    const k = j.t / JUMP
    Object.assign(j.fish, {
      sprite: `fish_${Math.min(3, Math.floor(k * 4))}`,
      x: j.x + (k - 0.5) * 34 * j.side,
      y: j.y - Math.sin(Math.min(1, k) * Math.PI) * 26,
      scale: j.side, // záporné měřítko = zrcadlově, plave doleva
      alpha: k < 1 ? 1 : 0,
    })
    // kruh nejdřív tam, kde vyskočila, pak kde dopadla
    const ring = k < 0.8 ? k / 0.6 : (k - 0.8) / 0.8
    Object.assign(j.ring, {
      sprite: `splash_${Math.max(0, Math.min(3, Math.floor(ring * 4)))}`,
      x: j.x + (k < 0.8 ? -17 : 17) * j.side,
      y: j.y,
      alpha: ring < 1 ? 1 - ring : 0,
    })
  }
}
