import * as THREE from 'three'
import { rng } from './studio.js'

// Stavebnice: tisíce drobných dílů (kameny, prkna, tašky, stébla, listy), každý s vlastním odstínem.

const box = new THREE.BoxGeometry(1, 1, 1)
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 14)
const ball = new THREE.SphereGeometry(0.5, 16, 12)
const cone = new THREE.ConeGeometry(0.5, 1, 14)
/** Kámen se sraženými hranami. */
const stone = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i)
    const edges = [v.x, v.y, v.z].filter((c) => Math.abs(c) > 0.49).length
    if (edges >= 2) v.multiplyScalar(edges === 3 ? 0.86 : 0.93)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
})()
const leaf = (() => {
  const g = new THREE.CircleGeometry(0.5, 6)
  g.scale(0.62, 1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.5)
  g.computeVertexNormals()
  return g
})()
const blade = (() => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0.25], 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0.8, 0.6, 0, 0.8, 0.6, 0, 0.9, 0.4], 3))
  return g
})()
/** Hladký zašpičatělý sloup, výška i průměr 1. */
const bullet = new THREE.LatheGeometry([[0.5, 0], [0.5, 0.06], [0.46, 0.09], [0.47, 0.3], [0.46, 0.5], [0.42, 0.66], [0.33, 0.8], [0.2, 0.91], [0.08, 0.98], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 40)
export const GEO = { box, cyl, ball, cone, stone, leaf, blade, bullet, glow: box }
/** Díly, které nejsou matné: žár ve výhni svítí sám, hladký kámen se leskne. */
const SPECIAL = {
  glow: () => new THREE.MeshBasicMaterial(),
  bullet: () => new THREE.MeshPhongMaterial({ shininess: 50, specular: 0x6a7078 }),
}

export const DEG = Math.PI / 180
const HALF_PI = Math.PI / 2

/** Poprašek shora: sníh nebo mech na plochách otočených k nebi. `from` = od jakého sklonu drží. */
export function dust(group, color, from) {
  const c = new THREE.Color(color)
  group.traverse((o) => {
    if (!o.material) return
    const before = o.material.onBeforeCompile
    const flat = o.material.side === THREE.DoubleSide
    o.material.onBeforeCompile = (s) => {
      before(s)
      s.vertexShader = s.vertexShader
        .replace('void main() {', 'varying vec3 vAt;\nvoid main() {')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 dustAt = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            dustAt = instanceMatrix * dustAt;
          #endif
          vAt = (modelMatrix * dustAt).xyz;`)
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying vec3 vAt;\nvoid main() {')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float up = (vec4(normalize(vNormal), 0.) * viewMatrix).y;
          ${flat ? 'up = abs(up);' : ''}
          up += .16 * sin(vAt.x * 23. + 2. * sin(vAt.z * 17.)) * sin(vAt.z * 21. + vAt.y * 9.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)}), smoothstep(${from.toFixed(2)}, ${(from + 0.22).toFixed(2)}, up));`)
    }
    o.material.customProgramCacheKey = () => `dust ${color} ${from} ${before}`
  })
  return group
}
const tmp = new THREE.Object3D()
const col = new THREE.Color()

/** Sbírá díly a na konci z nich udělá pár instancovaných meshů. */
export class Kit {
  constructor(seed = 1) {
    this.r = rng(seed)
    this.parts = {}
    this.stack = [new THREE.Matrix4()]
  }

  /** Všechno uvnitř `fn` se posune a otočí. */
  at(x, y, z, rot, fn) {
    const [rx, ry, rz] = Array.isArray(rot) ? rot : [0, rot, 0]
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)
    this.stack.push(this.stack.at(-1).clone().multiply(m))
    fn()
    this.stack.pop()
  }

  /** Jeden díl: střed, rozměry, natočení, barva a její rozptyl. */
  add(geo, x, y, z, sx, sy, sz, color, { rot = [0, 0, 0], vary = 0.08, hue = 0.01 } = {}) {
    tmp.position.set(x, y, z)
    tmp.rotation.set(rot[0], rot[1], rot[2], 'YXZ')
    tmp.scale.set(sx, sy, sz)
    tmp.updateMatrix()
    col.set(color)
    if (vary || hue) col.offsetHSL(this.r.around(hue), this.r.around(vary * 0.4), this.r.around(vary) * 0.5)
    const list = (this.parts[geo] ??= [])
    list.push([this.stack.at(-1).clone().multiply(tmp.matrix), col.clone()])
  }

  /** Míří osa +z současného natočení (případně zvednutá o `up`) ke kameře? Odvrácené plochy nemusí mít detaily. */
  seen(up = 0) {
    const e = this.stack.at(-1).elements
    return (e[8] + e[10]) * 0.612 * Math.cos(up) + 0.5 * Math.sin(up) > -0.01
  }

  build() {
    const group = new THREE.Group()
    for (const [geo, list] of Object.entries(this.parts)) {
      const flat = geo === 'leaf' || geo === 'blade'
      const mat = SPECIAL[geo]?.() ?? new THREE.MeshLambertMaterial({ side: flat ? THREE.DoubleSide : THREE.FrontSide })
      if (geo === 'blade') {
        // stéblo svítí z obou stran stejně, jinak je polovina trávy černá
        mat.onBeforeCompile = (s) => {
          s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        }
      }
      const mesh = new THREE.InstancedMesh(GEO[geo], mat, list.length)
      list.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, c)
      })
      mesh.castShadow = mesh.receiveShadow = geo !== 'glow'
      mesh.frustumCulled = false
      group.add(mesh)
    }
    return group
  }

  // ---- větší celky ----

  /** Trám z bodu A do bodu B. */
  beam(ax, ay, az, bx, by, bz, t, color, opt = {}) {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az)
    const len = d.length()
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    this.add(opt.geo ?? 'box', (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, opt.wide ?? t, len, opt.t2 ?? t, color, {
      rot: [e.x, e.y, e.z],
      ...opt,
    })
  }

  /** Kamenná zeď podél osy x, líc směrem +z v rovině z = 0. */
  stoneWall(w, h, { course = 0.07, color = 0xa89c86, holes = [], depth = 0.06 } = {}) {
    const { r } = this
    this.add('box', 0, h / 2, -depth, w, h, depth, 0x5d5547, { vary: 0 })
    for (let y = 0; y < h - 0.01; y += course) {
      const ch = Math.min(course, h - y)
      for (let x = -w / 2; x < w / 2 - 0.005; ) {
        const len = Math.min(r(course * 1.0, course * 2.4), w / 2 - x)
        const cx = x + len / 2
        const cy = y + ch / 2
        x += len
        if (holes.some(([hx, hy, hw, hh]) => Math.abs(cx - hx) < hw / 2 && cy > hy && cy < hy + hh)) continue
        this.add('stone', cx, cy, -0.02 + r(0.016), len * 0.97, ch * 0.95, 0.06, color, { vary: 0.2, hue: 0.018 })
      }
    }
  }

  /** Omítka s hrázděním, líc +z. */
  timberWall(w, h, { plaster = 0xd9c79f, wood = 0x5b3d24, bays = 3, brace = true, depth = 0.05 } = {}) {
    const { r } = this
    const [nx, ny] = [Math.ceil(w / 0.07), Math.ceil(h / 0.07)]
    // omítka z plátků, ať není plocha jednolitá
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const low = 1 - j / ny
        col.set(plaster).lerp(new THREE.Color(0x8f7a55), low * low * 0.35 + r(0.08))
        this.add('box', ((i + 0.5) / nx - 0.5) * w, ((j + 0.5) / ny) * h, -depth / 2, w / nx + 0.002, h / ny + 0.002, depth, col.clone(), { vary: 0.045, hue: 0.004 })
      }
    const t = 0.045
    const z = 0.006
    for (const y of [t / 2, h - t / 2]) this.beam(-w / 2, y, z, w / 2, y, z, t, wood, { vary: 0.1 })
    for (let i = 0; i <= bays; i++) {
      const x = (i / bays - 0.5) * (w - t)
      this.beam(x, 0, z, x + r.around(0.008), h, z, t, wood, { vary: 0.1 })
      if (brace && i < bays && i % 2 === 0) {
        const x2 = ((i + 1) / bays - 0.5) * (w - t)
        this.beam(x, t, z - 0.004, x2, h - t, z - 0.004, t * 0.75, wood, { vary: 0.1 })
      }
    }
  }

  /** Prkna svisle, líc +z. */
  planks(w, h, { color = 0x7a5433, pw = 0.05 } = {}) {
    const n = Math.max(1, Math.round(w / pw))
    for (let i = 0; i < n; i++)
      this.add('box', ((i + 0.5) / n - 0.5) * w, h / 2 + this.r.around(0.006), this.r(0.008), (w / n) * 0.93, h, 0.02, color, { vary: 0.16, hue: 0.012 })
  }

  door(w, h, color = 0x5e3d22) {
    this.add('box', 0, h / 2, 0.0, w + 0.05, h + 0.04, 0.03, 0x3f2a18, { vary: 0.05 })
    this.at(0, 0, 0.02, 0, () => this.planks(w, h, { color, pw: 0.035 }))
    for (const y of [0.25, 0.75]) this.add('box', 0, h * y, 0.04, w * 0.92, 0.018, 0.012, 0x2b2724, { vary: 0.03 })
    this.add('ball', w * 0.32, h * 0.5, 0.05, 0.022, 0.022, 0.022, 0xb08a3e)
  }

  window(w, h, shutters = true) {
    this.add('box', 0, 0, 0.0, w + 0.035, h + 0.035, 0.03, 0x4a3120, { vary: 0.05 })
    this.add('box', 0, 0, 0.012, w, h, 0.02, 0x1c1b1a, { vary: 0 })
    this.add('box', 0, 0, 0.026, 0.012, h, 0.01, 0x4a3120)
    this.add('box', 0, 0, 0.026, w, 0.012, 0.01, 0x4a3120)
    if (shutters)
      for (const s of [-1, 1]) this.at(s * (w * 0.78 + 0.02), -h / 2, 0.012, s * 0.25, () => this.planks(w * 0.5, h, { color: 0x6d5a35, pw: 0.022 }))
  }

  /**
   * Jedna střešní plocha: okap podél x v y = 0, z = 0, stoupá směrem −z.
   * `left`/`right` zkosí boky (valba): o kolik se plocha nahoře zúží z každé strany.
   */
  slope(w, run, rise, { kind = 'tile', color = 0xa4502f, left = 0, right = 0 } = {}) {
    const { r } = this
    const len = Math.hypot(run, rise)
    const pitch = Math.atan2(rise, run)
    const detail = this.seen(HALF_PI - pitch)
    this.at(0, 0, 0, [pitch - Math.PI / 2, 0, 0], () => {
      // teď y = po ploše nahoru, z = ven z plochy
      const span = (v) => [-w / 2 + left * (v / len), w / 2 - right * (v / len)]
      const steps = 14
      for (let i = 0; i < steps; i++) {
        const [a, b] = span(((i + 0.5) / steps) * len)
        this.add('box', (a + b) / 2, ((i + 0.5) / steps) * len, -0.02, Math.max(0.001, b - a), len / steps + 0.004, 0.03, kind === 'thatch' ? 0x7d6430 : kind === 'felt' ? color : 0x4a2c1c, { vary: 0 })
      }
      if (!detail) return
      if (kind === 'felt') {
        const rows = Math.max(1, Math.round(len / 0.12))
        for (let i = 0; i < rows; i++) {
          const [a, b] = span(((i + 0.5) / rows) * len)
          const n = Math.max(1, Math.round((b - a) / 0.14))
          for (let j = 0; j < n; j++) this.add('box', a + ((j + 0.5) / n) * (b - a), ((i + 0.5) / rows) * len, 0.004 + r(0.006), (b - a) / n + 0.002, len / rows + 0.01, 0.02, color, { vary: 0.06, hue: 0.004 })
        }
        const n = Math.max(2, Math.round(w / 0.24))
        const [a, b] = span(len)
        for (let i = 0; i <= n; i++) this.beam((i / n - 0.5) * w * 0.98, 0, 0.022, a + (i / n) * (b - a), len, 0.022, 0.013, 0x7a5a38)
      } else if (kind === 'thatch') {
        const n = Math.round(w * len * 5200)
        for (let i = 0; i < n; i++) {
          const v = Math.pow(r(), 1.05) * len
          const [a, b] = span(v)
          const x = r(a - 0.012, b + 0.012)
          const l = r(0.09, 0.17)
          const lift = 0.012 + r(0.022) + (Math.floor(v / 0.13) % 2) * 0.006
          this.add('box', x, v - l * 0.35, lift, 0.0085, l, 0.0085, r.pick([0xc3a25a, 0xb08e49, 0xd2b56e, 0x9a7a3c, 0xa98f5a]), {
            rot: [r(-0.02, 0.14), 0, r.around(0.13)],
            vary: 0.14,
          })
        }
      } else {
        const rowH = kind === 'tile' ? 0.062 : 0.075
        const tw = kind === 'tile' ? 0.05 : 0.062
        for (let v = 0, row = 0; v < len; v += rowH, row++) {
          const [a, b] = span(v)
          for (let x = a - (row % 2) * tw * 0.5; x < b; x += tw) {
            const cx = Math.min(Math.max(x + tw / 2, a + tw * 0.3), b - tw * 0.3)
            const moss = r() < 0.03
            this.add(kind === 'tile' ? 'cyl' : 'box', cx, v + rowH * 0.3, 0.014, tw * 0.98, rowH * 1.45, kind === 'tile' ? 0.034 : 0.016, moss ? (kind === 'tile' ? 0x77743c : 0x5e6242) : color, {
              rot: [0.13 + r.around(0.03), 0, r.around(0.035)],
              vary: 0.12,
              hue: 0.01,
            })
          }
        }
      }
    })
  }

  /** Hřeben střechy podél x. */
  ridge(w, { kind = 'tile', color = 0x8a4024 } = {}) {
    const { r } = this
    if (kind === 'thatch') {
      for (let i = 0; i < w * 520; i++)
        this.add('box', r.around(w / 2), 0.012 + r(0.02), r.around(0.045), 0.009, 0.11, 0.009, 0xa98644, { rot: [Math.PI / 2 + r.around(0.5), r.around(0.3), 0], vary: 0.14 })
      for (let x = -w / 2 + 0.06; x < w / 2; x += 0.13) {
        for (const s of [-1, 1]) this.beam(x, 0.04, 0, x + s * 0.02, -0.045, s * 0.09, 0.012, 0x5f4526)
      }
    } else {
      const n = Math.round(w / 0.06)
      for (let i = 0; i < n; i++) this.add('cyl', ((i + 0.5) / n - 0.5) * w, 0.008, 0, 0.055, 0.07, 0.055, color, { rot: [0, 0, Math.PI / 2 + r.around(0.05)], vary: 0.14 })
    }
  }

  /** Sedlová střecha s hřebenem podél x, středem v počátku ve výšce okapu. */
  gable(w, d, rise, opt = {}) {
    for (const back of [false, true])
      this.at(0, 0, 0, back ? Math.PI : 0, () => this.at(0, 0, d / 2, 0, () => this.slope(w, d / 2, rise, opt)))
    this.at(0, rise, 0, 0, () => this.ridge(w, { ...opt, color: opt.ridgeColor ?? opt.color }))
  }

  /** Valbová střecha, hřeben podél x. */
  hip(w, d, rise, opt = {}) {
    const k = d / 2
    for (const back of [0, Math.PI])
      this.at(0, 0, 0, back, () => this.at(0, 0, d / 2, 0, () => this.slope(w, d / 2, rise, { ...opt, left: k, right: k })))
    for (const side of [Math.PI / 2, -Math.PI / 2])
      this.at(0, 0, 0, side, () => this.at(0, 0, w / 2, 0, () => this.slope(d, k, rise, { ...opt, left: d / 2 - 0.001, right: d / 2 - 0.001 })))
    if (w > d) this.at(0, rise, 0, 0, () => this.ridge(w - d, { ...opt, color: opt.ridgeColor ?? opt.color }))
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1]]) {
      const n = Math.round(Math.hypot(k, k, rise) / 0.06)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        this.add('ball', sx * (w / 2 - k * t), rise * t + 0.018, sz * (d / 2) * (1 - t), 0.06, 0.05, 0.06, opt.ridgeColor ?? 0x8a4024, { vary: 0.14 })
      }
    }
  }

  /** Štít (trojúhelník) nad zdí, líc +z. */
  gableEnd(w, rise, { plaster = 0xd9c79f, wood = 0x5b3d24, boards = false } = {}) {
    const n = Math.round(w / 0.035)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * w
      const h = rise * (1 - Math.abs(x) / (w / 2))
      this.add('box', x, h / 2, -0.02, w / n + 0.001, h, 0.04, boards ? 0x7a5433 : plaster, { vary: boards ? 0.16 : 0.04, hue: 0.004 })
    }
    if (!boards) {
      this.beam(0, 0, 0.006, 0, rise, 0.006, 0.04, wood)
      this.beam(-w / 4, 0, 0.006, -w / 4, rise / 2, 0.006, 0.035, wood)
      this.beam(w / 4, 0, 0.006, w / 4, rise / 2, 0.006, 0.035, wood)
    }
    for (const s of [-1, 1]) this.beam(s * (w / 2 + 0.03), -0.03, 0.035, 0, rise + 0.01, 0.035, 0.04, wood, { t2: 0.022 })
  }

  /** Udusaná hlína pod budovou s neostrým okrajem. */
  yard(w, d) {
    const { r } = this
    const n = Math.round(w * d * 420)
    for (let i = 0; i < n; i++) {
      const x = r.around(w / 2)
      const z = r.around(d / 2)
      const edge = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (d / 2))
      if (edge > 0.82 && r() < (edge - 0.82) * 5) continue
      const s = r(0.05, 0.13) * (edge > 0.85 ? 0.6 : 1)
      this.add('ball', x, 0, z, s, 0.012, s * r(0.7, 1), r.pick([0x8a7350, 0x7f6846, 0x94805c, 0x86704e]), { vary: 0.07, rot: [0, r(6.28), 0] })
    }
    for (let i = 0; i < w * d * 26; i++) {
      const s = r(0.012, 0.032)
      this.add('stone', r.around(w / 2) * 0.95, 0.008, r.around(d / 2) * 0.95, s, s * 0.7, s, 0x9a9282, { rot: [0, r(3), 0], vary: 0.2 })
    }
    for (let i = 0; i < (w + d) * 34; i++) {
      const side = r() < 0.5
      const x = side ? r.around(w / 2) : (r() < 0.5 ? -1 : 1) * w * r(0.43, 0.5)
      const z = side ? (r() < 0.5 ? -1 : 1) * d * r(0.43, 0.5) : r.around(d / 2)
      this.tuft(x, z, 0.06, 5)
    }
  }

  tuft(x, z, h = 0.09, n = 9, colors = [0x6c8a35, 0x7e9a40, 0x5a7a2c, 0x93a450]) {
    const { r } = this
    for (let i = 0; i < n; i++)
      this.add('blade', x + r.around(0.03), 0, z + r.around(0.03), 0.012, h * r(0.6, 1.2), h * 1.6, r.pick(colors), { rot: [r.around(0.25), r(6.28), r.around(0.3)], vary: 0.1 })
  }

  barrel(x, z, s = 0.13) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      this.add('box', x + Math.cos(a) * s * 0.42, s * 0.62, z + Math.sin(a) * s * 0.42, s * 0.12, s * 1.24, s * 0.27, 0x7d5632, { rot: [0, -a, 0], vary: 0.14 })
    }
    for (const y of [0.25, 0.62, 1.0]) this.add('cyl', x, s * y, z, s * 1.02, s * 0.07, s * 1.02, 0x3d3a38)
    this.add('cyl', x, s * 1.2, z, s * 0.8, s * 0.05, s * 0.8, 0x94703f)
  }

  crate(x, z, s = 0.13, rot = 0.3) {
    this.at(x, 0, z, rot, () => {
      this.add('box', 0, s / 2, 0, s * 0.94, s * 0.94, s * 0.94, 0x6b4a2a)
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) this.at(0, 0, 0, a, () => this.at(0, 0, s * 0.47, 0, () => this.planks(s, s, { color: 0x94703f, pw: s / 4 })))
    })
  }

  sack(x, z, s = 0.1, color = 0xb59f74) {
    this.add('ball', x, s * 0.45, z, s, s * 1.0, s * 0.85, color)
    this.add('ball', x, s * 0.95, z, s * 0.35, s * 0.35, s * 0.35, color)
  }

  logs(x, z, rot, n = 3, len = 0.4, t = 0.075) {
    this.at(x, 0, z, rot, () => {
      for (let row = 0; row < n; row++)
        for (let i = 0; i < n - row; i++) {
          const px = (i - (n - row - 1) / 2) * t
          const py = t * 0.5 + row * t * 0.86
          const dz = this.r.around(0.02)
          this.add('cyl', px, py, dz, t * 0.97, len, t * 0.97, 0x6a4b2e, { rot: [Math.PI / 2, 0, 0], vary: 0.12 })
          this.add('cyl', px, py, dz, t * 0.8, len + 0.006, t * 0.8, 0xc9a56c, { rot: [Math.PI / 2, 0, 0], vary: 0.06 })
        }
    })
  }

  /** Prapor v barvě hráče na žerdi. */
  flag(x, y, z, h, team, size = 0.3) {
    this.beam(x, y, z, x, y + h, z, 0.022, 0x5b3d24, { geo: 'cyl' })
    this.add('ball', x, y + h, z, 0.045, 0.045, 0.045, 0xd8b04a, { vary: 0 })
    const n = 14
    for (let i = 0; i < n; i++) {
      const t = i / n
      // vlaje doprava po obrazovce (+x, −z)
      const along = (t + 0.5 / n) * size
      const wave = Math.sin(t * 7) * 0.025 * (0.3 + t)
      const fh = size * 0.58 * (1 - t * 0.12)
      this.add('box', x + along * 0.707 + wave * 0.707, y + h - 0.03 - size * 0.3 - t * 0.03, z - along * 0.707 + wave * 0.707, size / n + 0.004, fh, 0.008, team, { rot: [0, Math.PI / 4 + Math.cos(t * 7) * 0.35, 0], vary: 0.02, hue: 0 })
      this.add('box', x + along * 0.707 + wave * 0.707, y + h - 0.03 - size * 0.3 - t * 0.03, z - along * 0.707 + wave * 0.707, size / n + 0.004, fh * 0.16, 0.011, 0xe6d9b0, { rot: [0, Math.PI / 4 + Math.cos(t * 7) * 0.35, 0], vary: 0.02, hue: 0 })
    }
  }

  /** Svislý závěs v barvě hráče na zdi, líc +z. */
  banner(w, h, team) {
    this.beam(-w * 0.62, h, 0.03, w * 0.62, h, 0.03, 0.022, 0x5b3d24)
    this.add('box', 0, h / 2 + 0.02, 0.03, w, h, 0.012, team, { vary: 0, hue: 0 })
    for (const s of [-1, 1]) this.add('box', s * w * 0.42, h / 2 + 0.02, 0.034, w * 0.08, h, 0.012, 0xd9bd6a, { vary: 0.03 })
    this.add('cyl', 0, h * 0.6, 0.038, w * 0.42, 0.01, w * 0.42, 0xe6d9b0, { rot: [Math.PI / 2, 0, 0], vary: 0 })
    this.add('box', 0, 0.0, 0.03, w * 0.7, w * 0.7, 0.011, team, { rot: [0, 0, Math.PI / 4], vary: 0, hue: 0 })
  }
}
