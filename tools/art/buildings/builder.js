import * as THREE from 'three'
import { Kit } from '../kit.js'

export const HP = Math.PI / 2
const TAU = Math.PI * 2
const DARK = 0x1c1a1c

/** Stavebnice, která zná styl národa a barvu hráče. Kreslí celé zdi, střechy a věže. */
export class Builder extends Kit {
  constructor(seed, team, style) {
    super(seed)
    this.team = team
    this.s = style
  }

  /** Stěna na straně kvádru: 'front' = +z, 'right' = +x. Obě jsou na obrazovce vidět. */
  side(name, w, d, fn) {
    if (name === 'front') this.at(0, 0, d / 2, 0, fn)
    else if (name === 'right') this.at(w / 2, 0, 0, HP, fn)
    else if (name === 'back') this.at(0, 0, -d / 2, Math.PI, fn)
    else this.at(-w / 2, 0, 0, -HP, fn)
  }

  sides(w, d, fn) {
    for (const s of ['front', 'right', 'back', 'left']) this.side(s, w, d, () => fn(s === 'front' || s === 'back' ? w : d, s))
  }

  // ---- zdi ----

  patches(w, h, color, { dirt = 0.3, size = 0.08, vary = 0.05 } = {}) {
    const [nx, ny] = [Math.ceil(w / size), Math.ceil(h / size)]
    const c = new THREE.Color()
    const mud = new THREE.Color(0x8f7a55)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const low = 1 - j / ny
        c.set(color).lerp(mud, low * low * dirt + this.r(0.07))
        this.add('box', ((i + 0.5) / nx - 0.5) * w, ((j + 0.5) / ny) * h, -0.025, w / nx + 0.002, h / ny + 0.002, 0.05, c.clone(), { vary, hue: 0.004 })
      }
  }

  /** Zeď ve stylu národa, líc +z. Odvrácené strany jsou jen plocha. */
  wall(w, h, { kind = this.s.wall, base = Math.min(0.16, h * 0.22), color } = {}) {
    const { s, r } = this
    if (!this.seen()) {
      this.add('box', 0, h / 2, -0.03, w, h, 0.06, kind === 'stone' ? s.fort : s.plaster, { vary: 0 })
      return
    }
    if (kind === 'stone') return this.stoneWall(w, h, { course: 0.08, color: color ?? s.fort })
    if (kind === 'carved') {
      this.stoneWall(w, h, { course: 0.1, color: s.stone })
      this.add('box', 0, h * 0.62, 0.015, w + 0.05, 0.05, 0.06, s.plaster, { vary: 0.04 })
      this.add('box', 0, h - 0.03, 0.02, w + 0.07, 0.06, 0.07, s.plaster, { vary: 0.04 })
      const n = Math.max(2, Math.round(w / 0.13))
      for (let i = 0; i < n; i++) this.add('box', ((i + 0.5) / n - 0.5) * w, h * 0.81, 0.014, 0.075, h * 0.13, 0.02, i % 2 ? s.trim : 0x3f8a78, { vary: 0.06 })
      return
    }
    if (kind === 'adobe') {
      this.patches(w, h, s.plaster, { dirt: 0.35, vary: 0.06 })
      const n = Math.max(2, Math.round(w / 0.17))
      for (let i = 0; i < n; i++) this.add('cyl', ((i + 0.5) / n - 0.5) * w, h - 0.09, 0.03, 0.032, 0.09, 0.032, s.wood, { rot: [HP, 0, 0], vary: 0.12 })
      for (let i = 0; i < w * h * 5; i++) {
        const [x, y] = [r.around(w * 0.42), r(0.05, h * 0.75)]
        for (let j = 0; j < 4; j++) this.add('box', x + (j % 2) * 0.05, y + (j >> 1) * 0.026, 0.002, 0.045, 0.02, 0.01, 0xa8764a, { vary: 0.12 })
      }
      return
    }
    this.stoneWall(w + 0.03, base, { course: 0.055, color: s.stone })
    this.at(0, base, 0, 0, () => {
      const hh = h - base
      if (kind === 'timber') this.timberWall(w, hh, { plaster: s.plaster, wood: s.wood, bays: Math.max(2, Math.round(w / 0.27)) })
      if (kind === 'plaster') {
        this.patches(w, hh, s.plaster)
        if (s.bands) for (let y = 0.2; y < hh - 0.05; y += 0.24) this.add('box', 0, y, 0.002, w, 0.026, 0.012, s.bands, { vary: 0.05 })
        else {
          this.add('box', 0, hh - 0.03, 0.01, w + 0.04, 0.05, 0.04, s.trim, { vary: 0.03 })
          for (const e of [-1, 1])
            for (let y = 0.03, i = 0; y < hh - 0.06; y += 0.07, i++) this.add('stone', e * (w / 2 - (i % 2 ? 0.03 : 0.045)), y + 0.02, -0.004, i % 2 ? 0.06 : 0.09, 0.066, 0.04, s.trim, { vary: 0.08 })
        }
      }
      if (kind === 'planks') {
        this.planks(w, hh, { color: s.plaster, pw: 0.055 })
        for (const y of [0.02, hh - 0.03]) this.beam(-w / 2, y, 0.02, w / 2, y, 0.02, 0.045, s.wood)
        const n = Math.max(1, Math.round(w / 0.45))
        for (let i = 0; i <= n; i++) this.beam((i / n - 0.5) * w, 0, 0.02, (i / n - 0.5) * w, hh, 0.02, 0.055, s.wood)
      }
      if (kind === 'logs') {
        this.add('box', 0, hh / 2, -0.03, w, hh, 0.05, s.plaster, { vary: 0 })
        const n = Math.round(hh / 0.085)
        for (let i = 0; i < n; i++) {
          this.add('cyl', 0, ((i + 0.5) / n) * hh, -0.01, 0.078, w + (i % 2 ? 0.13 : 0.07), 0.078, 0x8f6438, { rot: [0, 0, HP], vary: 0.12 })
          for (const e of [-1, 1]) this.add('cyl', e * (w / 2 + (i % 2 ? 0.067 : 0.037)), ((i + 0.5) / n) * hh, -0.01, 0.062, 0.006, 0.062, 0xc79f66, { rot: [0, 0, HP], vary: 0.06 })
        }
      }
      if (kind === 'felt') {
        this.patches(w, hh, s.plaster, { size: 0.11 })
        const n = Math.max(2, Math.round(w / 0.3))
        for (let i = 0; i <= n; i++) this.add('cyl', (i / n - 0.5) * w, hh / 2, 0.01, 0.055, hh, 0.055, s.wood, { vary: 0.08 })
        for (const y of [0.02, hh * 0.35, hh - 0.03]) this.beam(-w / 2, y, 0.012, w / 2, y, 0.012, 0.035, s.wood)
        for (let i = 0; i < n; i++)
          for (const e of [-1, 1]) this.beam(((i + 0.5) / n - 0.5) * w - (e * w * 0.42) / n, 0.02, 0.005, ((i + 0.5) / n - 0.5) * w + (e * w * 0.42) / n, hh * 0.35, 0.005, 0.016, s.trim)
      }
    })
  }

  // ---- otvory a ozdoby na zdi ----

  entry(w, h, color = 0x5a3a20) {
    const { s } = this
    if (s.arch) {
      this.add('box', 0, h / 2, 0, w + 0.09, h, 0.035, s.trim, { vary: 0.04 })
      this.add('cyl', 0, h, 0, w + 0.09, 0.035, w + 0.09, s.trim, { rot: [HP, 0, 0], vary: 0.04 })
      this.add('cyl', 0, h, 0.006, w, 0.035, w, color, { rot: [HP, 0, 0], vary: 0.02 })
      this.at(0, 0, 0.012, 0, () => this.planks(w, h, { color, pw: 0.045 }))
      if (s.awning) this.at(0, h + w * 0.62, 0.02, 0, () => this.cloth(w * 1.9, w * 0.9, w * 0.35))
    } else if (s.podium) {
      this.add('box', 0, h / 2, 0.012, w, h, 0.03, DARK, { vary: 0 })
      for (const e of [-1, 1]) this.add('box', e * (w / 2 + 0.03), h / 2, 0.02, 0.06, h, 0.05, s.plaster, { vary: 0.05 })
      this.add('box', 0, h + 0.03, 0.025, w + 0.18, 0.07, 0.07, s.trim, { vary: 0.05 })
      this.add('box', 0, h * 0.72, 0.03, w * 0.96, h * 0.5, 0.012, this.team, { vary: 0, hue: 0 })
    } else {
      this.door(w, h, color)
      if (s.wall === 'plaster') {
        this.add('stone', 0, h + 0.06, 0.02, w + 0.13, 0.06, 0.06, s.trim, { vary: 0.05 })
        for (const e of [-1, 1]) this.add('box', e * (w / 2 + 0.035), h / 2, 0.012, 0.045, h, 0.04, s.trim, { vary: 0.05 })
      }
    }
    this.add('stone', 0, 0.012, 0.06, w + 0.08, 0.03, 0.1, 0x9a9282)
  }

  pane(w, h) {
    const { s } = this
    if (s.arch) {
      this.add('box', 0, 0, 0, w + 0.04, h + 0.03, 0.03, s.trim, { vary: 0.04 })
      this.add('cyl', 0, h / 2, 0, w + 0.04, 0.03, w + 0.04, s.trim, { rot: [HP, 0, 0], vary: 0.04 })
      this.add('box', 0, 0, 0.008, w, h, 0.03, DARK, { vary: 0 })
      this.add('cyl', 0, h / 2, 0.008, w, 0.03, w, DARK, { rot: [HP, 0, 0], vary: 0 })
      this.add('box', 0, h * 0.1, 0.022, 0.012, h * 1.3, 0.01, s.wood)
      this.add('box', 0, 0, 0.022, w, 0.012, 0.01, s.wood)
    } else if (s.podium) {
      this.add('box', 0, 0, 0.005, w, h * 0.8, 0.03, DARK, { vary: 0 })
      this.add('box', 0, h * 0.5, 0.012, w + 0.06, 0.03, 0.04, s.trim)
    } else this.window(w, h, s.wall === 'timber')
  }

  slit(h = 0.16) {
    this.add('box', 0, 0, 0, 0.075, h + 0.04, 0.03, this.s.trim, { vary: 0.05 })
    this.add('box', 0, 0, 0.012, 0.032, h, 0.02, DARK, { vary: 0 })
  }

  /** Pruhovaná plachta od zdi dopředu a dolů. */
  cloth(w, run, drop, second = 0xe9dfc4) {
    const n = Math.max(3, Math.round(w / 0.09) | 1)
    const rows = Math.max(2, Math.round(run / 0.12))
    for (let i = 0; i < n; i++) {
      const c = i % 2 ? second : this.team
      const x = ((i + 0.5) / n - 0.5) * w
      const y = (t) => -drop * t - Math.sin(t * Math.PI) * 0.03
      for (let j = 0; j < rows; j++) this.beam(x, y(j / rows), (j / rows) * run, x, y((j + 1) / rows), ((j + 1) / rows) * run, 0.014, c, { t2: 0.014, vary: 0, hue: 0, wide: w / n })
      this.add('box', x, y(1) - 0.03, run, w / n, 0.065, 0.012, c, { vary: 0, hue: 0 })
    }
  }

  shield(x, y) {
    this.add('cyl', x, y, 0.03, 0.17, 0.022, 0.17, 0x6b6763, { rot: [HP, 0, 0], vary: 0.03 })
    this.add('cyl', x, y, 0.036, 0.145, 0.022, 0.145, this.team, { rot: [HP, 0, 0], vary: 0, hue: 0 })
    this.add('ball', x, y, 0.05, 0.05, 0.05, 0.035, 0xd0b060)
  }

  // ---- střechy ----

  /** Střecha ve stylu národa, počátek ve výšce okapu. */
  roof(w, d, { rise, small = w * d < 0.75, ends = true, ...over } = {}) {
    const { s } = this
    const f = { ...s.roof, ...(small ? s.small : {}), ...over }
    if (f.shape === 'flat') return this.flatRoof(w, d)
    if (d > w && f.shape !== 'gable') return this.at(0, 0, 0, HP, () => this.roof(d, w, { rise, small, ...over }))
    const o = f.over
    const top = rise ?? ((d + o) / 2) * f.pitch
    const look = { kind: f.kind, color: f.color, ridgeColor: f.ridge }
    if (f.shape === 'curved') return this.curvedRoof(w + o, d + o, top, look)
    if (f.shape === 'hip') this.at(0, -0.03, 0, 0, () => this.hip(w + o, d + o, top, look))
    else {
      if (ends)
        for (const e of ['right', 'left'])
          this.side(e, w, d, () => {
            if (this.seen()) this.gableEnd(d, (top * d) / (d + o) - 0.03, { plaster: s.plaster, wood: s.wood, boards: s.wall === 'planks' })
            else this.add('box', 0, 0.02, -0.03, d, 0.04, 0.04, s.wood)
          })
      this.at(0, -0.03, 0, 0, () => this.gable(w + o, d + o, top, { ...look, color: f.color }))
      if (s.beasts)
        for (const e of [-1, 1])
          for (const q of [-1, 1]) {
            this.beam(e * (w + o) / 2, top - 0.2, q * 0.13, e * (w + o) / 2, top + 0.13, -q * 0.09, 0.04, s.wood)
            this.add('ball', e * (w + o) / 2, top + 0.14, -q * 0.12, 0.05, 0.05, 0.1, s.metal, { vary: 0.03 })
          }
      if (s.stepped && ends && !small)
        this.side('right', w, d, () => {
          if (!this.seen()) return
          const n = Math.round(top / 0.13)
          for (const e of [-1, 1])
            for (let i = 0; i < n; i++) this.add('box', e * (1 - (i + 0.5) / n) * (d / 2 + 0.02), (i / n) * top + 0.05, 0.03, d / 2 / n + 0.03, 0.17, 0.07, s.trim, { vary: 0.05 })
          this.add('box', 0, top + 0.05, 0.03, 0.1, 0.16, 0.07, s.trim, { vary: 0.05 })
          this.finial(0, top + 0.12, 0.03, 0.12)
        })
    }
  }

  flatRoof(w, d) {
    const { s, r } = this
    this.patchFloor(w, d, 0.0, s.roof.color)
    this.sides(w, d, (len) => {
      this.at(0, -0.02, 0.012, 0, () => this.patches(len + 0.03, 0.12, s.plaster, { dirt: 0 }))
      this.add('box', 0, 0.11, -0.015, len + 0.05, 0.03, 0.07, s.trim, { vary: 0.04 })
      const n = Math.max(2, Math.round(len / 0.16))
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * len
        this.add('box', x, 0.145, -0.015, 0.085, 0.05, 0.05, s.plaster, { vary: 0.04 })
        this.add('box', x, 0.185, -0.015, 0.04, 0.04, 0.045, s.plaster, { vary: 0.04 })
      }
    })
    if (w * d < 0.75) {
      this.add('box', w * 0.18, 0.02, d * 0.1, w * 0.35, 0.012, d * 0.4, 0xa8472f, { vary: 0.03 })
      for (const x of [-0.05, 0.05]) this.jar(-w * 0.25 + x, d * 0.12 + r.around(0.04), 0.09, 0.01)
    }
  }

  patchFloor(w, d, y, color, size = 0.13) {
    const [nx, nz] = [Math.ceil(w / size), Math.ceil(d / size)]
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.add('box', ((i + 0.5) / nx - 0.5) * w, y, ((j + 0.5) / nz - 0.5) * d, w / nx + 0.002, 0.03, d / nz + 0.002, color, { vary: 0.06, hue: 0.004 })
  }

  /** Prohnutá střecha: dole mírná, nahoře strmá, rohy zvednuté. */
  curvedRoof(w, d, rise, look) {
    const { s } = this
    const k = d * 0.22
    const low = k * 0.45
    for (const [a, len, off] of [[0, w, d / 2], [Math.PI, w, d / 2], [HP, d, w / 2], [-HP, d, w / 2]])
      this.at(0, 0, 0, a, () => this.at(0, 0, off, 0, () => {
        this.slope(len, k, low, { ...look, left: k, right: k })
        if (this.seen()) this.beam(-len / 2, 0, 0.01, len / 2, 0, 0.01, 0.045, this.team, { vary: 0, hue: 0 })
      }))
    this.at(0, low, 0, 0, () => this.hip(w - 2 * k, d - 2 * k, rise * 0.85, look))
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1]]) {
      this.beam(x * (w / 2 - k), low + 0.02, z * (d / 2 - k), (x * w) / 2, 0.02, (z * d) / 2, 0.045, s.wood)
      this.beam((x * w) / 2, 0.02, (z * d) / 2, x * (w / 2 + 0.07), 0.12, z * (d / 2 + 0.07), 0.04, s.metal)
    }
  }

  // ---- kulaté tvary ----

  /** Rotační plocha z plátků podle profilu [[poloměr, výška], …]. */
  round(points, { color, geo = 'box', w = 0.09, row = 0.08, thick = 0.025, vary = 0.08, hue = 0.008, pick } = {}) {
    let odd = 0
    for (let i = 0; i + 1 < points.length; i++) {
      const [[r0, y0], [r1, y1]] = [points[i], points[i + 1]]
      const len = Math.hypot(r1 - r0, y1 - y0)
      const rows = Math.max(1, Math.round(len / row))
      const tilt = Math.atan2(r1 - r0, y1 - y0)
      for (let j = 0; j < rows; j++, odd++) {
        const t = (j + 0.5) / rows
        const q = r0 + (r1 - r0) * t
        const wide = Math.max(r0 + ((r1 - r0) * j) / rows, r0 + ((r1 - r0) * (j + 1)) / rows)
        const n = Math.max(7, Math.round((TAU * wide) / w))
        for (let m = 0; m < n; m++) {
          const a = ((m + (odd % 2) * 0.5) / n) * TAU
          this.add(geo, Math.sin(a) * q, y0 + (y1 - y0) * t, Math.cos(a) * q, 2 * wide * Math.tan(Math.PI / n) * 1.03, (len / rows) * 1.06, thick, pick ? pick(m, odd, n) : color, { rot: [tilt, a, 0], vary, hue })
        }
      }
    }
  }

  ring(q, y, t, color, opt = {}) {
    const n = Math.max(10, Math.round(q * 34))
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU
      this.add('box', Math.sin(a) * q, y, Math.cos(a) * q, 2 * q * Math.tan(Math.PI / n) * 1.04, t, t, color, { rot: [0, a, 0], vary: 0.05, ...opt })
    }
  }

  dome(q, high = 1, color = this.s.dome) {
    const pts = []
    for (let i = 0; i <= 7; i++) pts.push([Math.max(0.01, q * Math.cos((i / 7) * HP)), q * high * Math.sin((i / 7) * HP)])
    this.round(pts, { color, w: 0.075, row: 0.07, vary: 0.09 })
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 6; j++) {
        const [a, b] = [[...pts[j]], [...pts[j + 1]]]
        const t = (i / 12) * TAU
        this.beam(Math.sin(t) * a[0] * 1.015, a[1], Math.cos(t) * a[0] * 1.015, Math.sin(t) * b[0] * 1.015, b[1], Math.cos(t) * b[0] * 1.015, 0.018 + q * 0.02, color, { vary: 0.05 })
      }
    this.finial(0, q * high, 0, Math.min(0.3, q * 0.6))
  }

  onion(q, color = this.s.dome) {
    this.round([[0.7, 0], [0.98, 0.28], [1.04, 0.55], [0.86, 0.9], [0.5, 1.22], [0.2, 1.5], [0.04, 1.9]].map(([a, b]) => [a * q, b * q]), { color, w: 0.06, row: 0.055, vary: 0.12 })
    this.finial(0, q * 1.85, 0, q * 0.9)
  }

  /** Prapor vlaje vždycky doprava po obrazovce, i když je budova otočená. */
  flag(x, y, z, h, team, size) {
    const at = new THREE.Vector3(x, y, z).applyMatrix4(this.stack.at(-1))
    this.stack.push(new THREE.Matrix4().setPosition(at))
    super.flag(0, 0, 0, h, team, size)
    this.stack.pop()
  }

  finial(x, y, z, h = 0.2) {
    const { s } = this
    this.beam(x, y, z, x, y + h, z, 0.016, s.metal, { geo: 'cyl', vary: 0.02 })
    this.add('ball', x, y + h * 0.35, z, h * 0.28, h * 0.28, h * 0.28, s.metal, { vary: 0.03 })
    this.add('cone', x, y + h, z, 0.026, h * 0.3, 0.026, s.metal, { vary: 0.03 })
  }

  /** Znamení na svatyni: kříž, půlměsíc nebo kotouč. */
  emblem(x, y, z, h = 0.24) {
    const { s } = this
    this.beam(x, y, z, x, y + h, z, 0.024, s.metal, { vary: 0.02 })
    if (s.cross) this.beam(x - h * 0.24, y + h * 0.68, z + h * 0.24, x + h * 0.24, y + h * 0.68, z - h * 0.24, 0.024, s.metal, { vary: 0.02 })
    else
      for (let i = 0; i < 9; i++) {
        const a = s.awning ? -0.9 + (i / 8) * 4.9 : (i / 9) * TAU
        const q = Math.cos(a - (s.awning ? 1.55 : 0)) * h * 0.24
        this.add('ball', x + Math.cos(a) * h * 0.2 + q * 0, y + h + Math.sin(a) * h * 0.26, z - Math.cos(a) * h * 0.2, 0.032, 0.032, 0.032, s.metal, { vary: 0.02 })
      }
  }

  /** Jurta: plstěná stěna, střecha s kruhovým otvorem, provazy a pás v barvě hráče. */
  yurt(q, h, { top = q * 0.62 } = {}) {
    const { s } = this
    this.round([[q, 0], [q, h]], { color: s.plaster, w: 0.15, row: 0.13, vary: 0.05 })
    this.round([[q * 1.07, h - 0.03], [q * 0.82, h + top * 0.42], [q * 0.5, h + top * 0.78], [q * 0.2, h + top]], { color: s.roof.color, w: 0.15, row: 0.12, thick: 0.03, vary: 0.05 })
    this.ring(q * 1.02, h * 0.3, 0.018, 0x7a5a38)
    this.ring(q * 1.02, h * 0.62, 0.018, 0x7a5a38)
    this.ring(q * 1.075, h - 0.02, 0.055, this.team, { vary: 0, hue: 0 })
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU
      const p = (k, y) => [Math.sin(a) * k, y, Math.cos(a) * k]
      this.beam(...p(q * 1.09, h - 0.02), ...p(q * 0.84, h + top * 0.42 + 0.02), 0.014, 0x7a5a38)
      this.beam(...p(q * 0.84, h + top * 0.42 + 0.02), ...p(q * 0.52, h + top * 0.78 + 0.02), 0.014, 0x7a5a38)
    }
    this.add('cyl', 0, h + top, 0, q * 0.42, 0.05, q * 0.42, s.wood)
    this.add('cyl', 0, h + top + 0.02, 0, q * 0.32, 0.03, q * 0.32, DARK, { vary: 0 })
    for (const a of [0.4, 0.4 + HP]) this.beam(Math.sin(a) * q * 0.2, h + top + 0.035, Math.cos(a) * q * 0.2, -Math.sin(a) * q * 0.2, h + top + 0.035, -Math.cos(a) * q * 0.2, 0.025, s.wood)
  }

  // ---- celé hmoty ----

  /** Stupňovitá podezdívka se schody vpředu. */
  steps(w, d, h, { n = 2, stairs = 0.4, shrink = 0.09 } = {}) {
    const { s } = this
    for (let i = 0; i < n; i++) {
      const [ww, dd] = [w - i * shrink * 2, d - i * shrink * 2]
      this.at(0, (i * h) / n, 0, 0, () => {
        this.sides(ww, dd, (len) => {
          if (!this.seen()) return
          this.stoneWall(len, h / n, { course: Math.min(0.09, h / n), color: s.stone })
          this.add('box', 0, h / n - 0.015, 0.015, len + 0.04, 0.035, 0.06, s.plaster, { vary: 0.05 })
        })
        this.patchFloor(ww - 0.02, dd - 0.02, h / n - 0.015, s.plaster, 0.16)
      })
    }
    if (!stairs) return
    const m = Math.max(2, Math.round(h / 0.05))
    const run = Math.min(0.28 + (n - 1) * shrink, h * 0.9 + 0.05)
    for (let i = 0; i < m; i++) this.add('box', 0, ((i + 0.5) / m) * h, d / 2 + 0.03 + (0.5 - i / m) * run - run * 0.3, stairs, h / m, run * 0.55, s.plaster, { vary: 0.05 })
    for (const e of [-1, 1]) this.beam(e * (stairs / 2 + 0.03), 0.02, d / 2 + run * 0.4, e * (stairs / 2 + 0.03), h + 0.02, d / 2 - run * 0.55, 0.06, s.stone)
  }

  /** Dlouhé schodiště: od z = `from` u země po z = `to` ve výšce `h`. */
  stairway(w, h, from, to) {
    const { s } = this
    const n = Math.round(h / 0.055)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n
      this.add('box', 0, t * h - 0.05, from + (to - from) * t, w, h / n + 0.06, 0.13, s.plaster, { vary: 0.05 })
    }
    for (const e of [-1, 1]) this.beam(e * (w / 2 + 0.05), 0.04, from + 0.05, e * (w / 2 + 0.05), h + 0.05, to, 0.12, s.stone)
  }

  /**
   * Stavba se zdmi a střechou. `front`, `right`, … dostanou `put(x, y, fn)`, které posadí dveře nebo okno
   * na zeď. V jurtě se x obtočí po obvodu, takže rozmístění platí ve všech stylech.
   */
  hall(w, d, h, { roof = {}, kind, base, square = false, podium = true, faces = {} } = {}) {
    const { s } = this
    if (s.yurt && !square && Math.max(w, d) / Math.min(w, d) < 1.45) {
      const q = Math.min(w, d) * 0.54
      this.yurt(q, h)
      for (const name of Object.keys(faces))
        this.at(0, 0, 0, { front: 0, right: HP, back: Math.PI, left: -HP }[name], () => {
          if (!this.seen()) return
          faces[name]((x, y, fn) => this.at(Math.sin(x / q) * q, y, Math.cos(x / q) * q + 0.015, x / q, fn), h)
        })
      return
    }
    const up = s.podium && podium ? 0.12 : 0
    if (up) this.steps(w + 0.22, d + 0.22, up, { stairs: w > 1 ? 0.4 : 0.26, shrink: 0.05 })
    this.at(0, up, 0, 0, () => {
      this.sides(w, d, (len, name) => {
        this.wall(len, h - up, { kind, base })
        if (faces[name] && this.seen()) faces[name]((x, y, fn) => this.at(x, Math.max(0, y - up), 0.015, 0, fn), h - up)
      })
      if (roof) this.at(0, h - up, 0, 0, () => this.roof(w, d, roof))
    })
  }

  /** Přístřešek na kůlech, vyšší strana u z = 0, nižší vpředu. */
  shed(w, run, hi, lo, { back = false } = {}) {
    const { s } = this
    const n = Math.max(1, Math.round(w / 0.55))
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + 0.05 + (i * (w - 0.1)) / n
      this.beam(x, 0, run - 0.06, x, lo, run - 0.06, 0.06, s.wood)
      if (back) this.beam(x, 0, 0.03, x, hi, 0.03, 0.06, s.wood)
      this.beam(x, lo, run - 0.06, x, hi - 0.02, 0, 0.04, s.wood)
      for (const e of [-1, 1]) this.beam(x, lo - 0.14, run - 0.06, x + e * 0.12, lo, run - 0.06, 0.028, s.wood)
      this.add('stone', x, 0.03, run - 0.06, 0.11, 0.06, 0.11, s.stone)
    }
    this.beam(-w / 2, lo, run - 0.06, w / 2, lo, run - 0.06, 0.05, s.wood)
    this.at(0, lo + 0.03, run + 0.05, 0, () => this.leanTo(w + 0.12, run + 0.05, hi - lo))
  }

  /** Pultová střecha ve stylu národa. */
  leanTo(w, run, rise) {
    const { s } = this
    if (s.roof.shape !== 'flat') return this.slope(w, run, rise, { kind: s.roof.kind, color: s.roof.color })
    this.at(0, rise, -run, 0, () => this.cloth(w, run, rise))
  }

  /** Střecha na sloupech bez stěn. */
  canopy(w, d, h, { rise } = {}) {
    const { s } = this
    const [nx, nz] = [Math.max(1, Math.round(w / 0.7)), Math.max(1, Math.round(d / 0.7))]
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= nz; j++) {
        if (i % nx && j % nz) continue
        const [x, z] = [(i / nx - 0.5) * (w - 0.08), (j / nz - 0.5) * (d - 0.08)]
        this.beam(x, 0, z, x, h, z, 0.07, s.wood)
        this.add('stone', x, 0.03, z, 0.13, 0.06, 0.13, s.stone)
      }
    for (const e of [-1, 1]) {
      this.beam(-w / 2, h - 0.03, (e * (d - 0.08)) / 2, w / 2, h - 0.03, (e * (d - 0.08)) / 2, 0.06, s.wood)
      this.beam((e * (w - 0.08)) / 2, h - 0.03, -d / 2, (e * (w - 0.08)) / 2, h - 0.03, d / 2, 0.06, s.wood)
    }
    this.at(0, h, 0, 0, () => this.roof(w, d, { rise }))
  }

  battlements(w, d, { color = this.s.fort } = {}) {
    this.sides(w, d, (len) => {
      this.add('box', 0, 0.02, 0.01, len + 0.06, 0.05, 0.08, color, { vary: 0.03 })
      const n = Math.max(2, Math.round(len / 0.18))
      for (let i = 0; i < n; i++) for (const j of [0, 1]) this.add('stone', ((i + 0.5) / n - 0.5) * len, 0.075 + j * 0.065, -0.005, 0.1, 0.066, 0.085, color, { vary: 0.16 })
    })
  }

  /** Jehlancová střecha se špičkou. */
  spire(w, rise, { color = this.s.slate ?? this.s.roof.color, kind = 'shingle' } = {}) {
    this.hip(w, w, rise, { kind, color, ridgeColor: this.s.roof.ridge })
    this.finial(0, rise - 0.02, 0, 0.12 + w * 0.2)
  }

  /** Zakončení věže o straně w ve stylu národa. `big` = hradní a hlavní věže. */
  cap(w, { flag = true, name = this.s.cap, rise } = {}) {
    const { s } = this
    const pole = (y, h = 0.5) => flag && this.flag(0, y, 0, h, this.team, 0.2 + w * 0.3)
    this.add('box', 0, 0, 0, w, 0.05, w, s.trim, { vary: 0.03 })
    if (name === 'battlements') {
      this.battlements(w + 0.06, w + 0.06)
      pole(0, 0.62)
    } else if (name === 'cone') {
      this.battlements(w + 0.06, w + 0.06)
      this.at(0, 0.12, 0, 0, () => this.round([[w * 0.5, 0], [w * 0.4, 0.14], [0.012, rise ?? w * 1.35]], { color: s.roof.color, w: 0.06, row: 0.07, vary: 0.12 }))
      this.add('cyl', 0, 0.07, 0, w * 0.86, 0.14, w * 0.86, s.fort)
      pole(0.1 + (rise ?? w * 1.35), 0.36)
    } else if (name === 'gallery' || name === 'tent') {
      const o = w + 0.2
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        this.beam((x * w) / 2, -0.17, (z * w) / 2, (x * o) / 2, 0.02, (z * o) / 2, 0.04, s.wood)
        this.beam((x * o) / 2, 0, (z * o) / 2, (x * o) / 2, 0.5, (z * o) / 2, 0.045, s.wood)
      }
      this.add('box', 0, 0.01, 0, o, 0.04, o, s.wood)
      this.sides(o, o, (len) => {
        this.planks(len, 0.2, { color: name === 'tent' ? s.wood : s.plaster, pw: 0.05 })
        this.beam(-len / 2, 0.21, 0.01, len / 2, 0.21, 0.01, 0.035, s.wood)
      })
      this.at(0, 0.48, 0, 0, () => {
        if (name === 'tent') this.curvedRoof(o + 0.12, o + 0.12, o * 0.55, { kind: 'felt', color: s.roof.color, ridgeColor: s.roof.ridge })
        else this.hip(o + 0.14, o + 0.14, rise ?? o * 0.95, { kind: 'shingle', color: s.roof.color, ridgeColor: s.roof.ridge })
      })
      pole(0.46 + (name === 'tent' ? o * 0.6 : (rise ?? o * 0.95)), 0.36)
    } else if (name === 'dome' || name === 'cupola') {
      if (name === 'cupola') this.sides(w + 0.04, w + 0.04, (len) => {
        const n = Math.max(2, Math.round(len / 0.13))
        for (let i = 0; i < n; i++) {
          this.add('box', ((i + 0.5) / n - 0.5) * len, 0.05, 0, 0.09, 0.09, 0.05, s.fort, { vary: 0.07 })
          this.add('box', ((i + 0.5) / n - 0.5) * len, 0.115, 0, 0.045, 0.05, 0.045, s.fort, { vary: 0.07 })
        }
      })
      else this.sides(w + 0.05, w + 0.05, (len) => this.add('box', 0, 0.05, 0, len, 0.07, 0.07, s.trim, { vary: 0.04 }))
      const q = w * (name === 'dome' ? 0.45 : 0.36)
      this.round([[q, 0], [q, 0.16]], { color: s.fort, w: 0.08, row: 0.08 })
      for (let i = 0; i < 8; i++) this.add('box', Math.sin(i * 0.785) * q * 1.01, 0.09, Math.cos(i * 0.785) * q * 1.01, 0.045, 0.1, 0.02, DARK, { rot: [0, i * 0.785, 0], vary: 0 })
      this.at(0, 0.16, 0, 0, () => this.dome(q * 1.06, name === 'dome' ? 0.85 : 1.15))
      if (flag) this.flag(w * 0.42, 0.05, -w * 0.42, 0.75, this.team, 0.2 + w * 0.3)
    } else if (name === 'onion') {
      this.at(0, 0, 0, 0, () => this.hip(w + 0.12, w + 0.12, w * 0.35, { kind: 'shingle', color: s.roof.color, ridgeColor: s.roof.ridge }))
      this.at(0, w * 0.17, 0, 0, () => {
        this.round([[w * 0.3, 0], [w * 0.3, 0.2]], { color: s.plaster, w: 0.08, row: 0.1 })
        this.at(0, 0.19, 0, 0, () => this.onion(w * 0.4))
      })
      if (flag) this.flag(w * 0.46, 0.0, -w * 0.46, 0.85, this.team, 0.2 + w * 0.3)
    } else if (name === 'temple') {
      this.add('box', 0, 0.03, 0, w + 0.1, 0.07, w + 0.1, s.plaster, { vary: 0.04 })
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) this.beam(x * w * 0.42, 0, z * w * 0.42, x * w * 0.42, 0.42, z * w * 0.42, 0.055, s.wood)
      this.at(0, 0.42, 0, 0, () => this.roof(w, w, { small: true }))
      pole(0.42 + ((w + 0.24) / 2) * s.roof.pitch, 0.36)
    } else if (name === 'spire' || name === 'spikes') {
      this.sides(w + 0.05, w + 0.05, (len) => this.add('box', 0, 0.01, 0, len, 0.07, 0.07, s.trim, { vary: 0.04 }))
      const high = rise ?? w * (name === 'spikes' ? 1.7 : 1.35)
      this.at(0, 0.03, 0, 0, () => this.spire(w + 0.1, high))
      if (name === 'spikes')
        for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
          this.at(x * w * 0.46, -0.12, z * w * 0.46, 0, () => {
            this.round([[w * 0.07, 0], [w * 0.13, 0.1], [w * 0.13, 0.3]], { color: s.fort, w: 0.06, row: 0.07 })
            this.at(0, 0.3, 0, 0, () => this.round([[w * 0.16, 0], [0.008, w * 0.62 + 0.1]], { color: s.slate ?? s.roof.color, w: 0.045, row: 0.06, vary: 0.12 }))
            this.finial(0, w * 0.62 + 0.36, 0, 0.12)
          })
      pole(high + 0.1, 0.42)
    }
  }

  /** Hranatá věž se zakončením. `faces` jako u `hall`. */
  tower(w, h, { kind = this.s.yurt ? 'felt' : 'stone', cap = {}, faces = {}, corners = true } = {}) {
    const { s } = this
    this.sides(w, w, (len, name) => {
      this.wall(len, h, { kind })
      if (faces[name] && this.seen()) faces[name]((x, y, fn) => this.at(x, y, 0.015, 0, fn))
    })
    if (corners && kind === 'stone')
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1]])
        for (let y = 0, i = 0; y < h - 0.04; y += 0.1, i++) this.add('stone', x * (w / 2 - 0.02), y + 0.05, z * (w / 2 - 0.02), i % 2 ? 0.14 : 0.09, 0.097, i % 2 ? 0.09 : 0.14, s.trim, { vary: 0.1 })
    if (cap) this.at(0, h, 0, 0, () => this.cap(w, cap))
  }

  /** Komín: dřík `h` nad počátkem. */
  chimney(h, w = 0.13) {
    for (const a of [0, HP]) this.at(0, 0, 0, a, () => this.at(0, 0, w / 2, 0, () => this.stoneWall(w, h, { course: 0.045, color: this.s.stone })))
    this.add('box', 0, h / 2, 0, w * 0.9, h, w * 0.9, 0x5d5547, { vary: 0 })
    this.add('stone', 0, h + 0.01, 0, w * 1.3, 0.035, w * 1.3, this.s.trim)
    this.add('box', 0, h + 0.025, 0, w * 0.6, 0.02, w * 0.6, 0x1a1614, { vary: 0 })
  }

  jar(x, z, s = 0.1, y = 0) {
    this.add('ball', x, y + s * 0.6, z, s, s * 1.15, s, 0xb5683c)
    this.add('cyl', x, y + s * 1.2, z, s * 0.42, s * 0.3, s * 0.42, 0xa85c34)
    this.add('cyl', x, y + s * 1.36, z, s * 0.6, s * 0.08, s * 0.6, 0xc47a4a)
  }

  /** Kameny nebo dlaždice naplocho. */
  paving(w, d, n, color = this.s.stone) {
    for (let i = 0; i < n; i++) this.add('stone', this.r.around(w / 2), 0.008, this.r.around(d / 2), this.r(0.07, 0.15), 0.03, this.r(0.07, 0.13), color, { rot: [0, this.r(3), 0], vary: 0.14 })
  }
}
