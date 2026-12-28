import * as THREE from 'three'
import { Kit } from './kit.js'
import { shoot, RES } from './studio.js'

// Povrchy země: 512×512 px při zoomu 1, na všech stranách navazují.
const SIZE = 512
const A = [4, -4] // posun o 512 px doprava v dlaždicích
const B = [8, 8] // posun o 512 px dolů

/** Rozhodí díly po ploše a u okrajů je zopakuje, aby textura navazovala. */
function scatter(k, n, fn) {
  for (let i = 0; i < n; i++) {
    const [u, v] = [k.r(-0.5, 0.5), k.r(-0.5, 0.5)]
    const copies = []
    for (const du of [-1, 0, 1])
      for (const dv of [-1, 0, 1]) {
        const [a, b] = [u + du, v + dv]
        if (Math.abs(a) < 0.56 && Math.abs(b) < 0.56) copies.push([a * A[0] + b * B[0], a * A[1] + b * B[1]])
      }
    fn(copies)
  }
}

/** Přidá stejný díl na všechna opakovaná místa (náhodu si bere jen jednou). */
const stamp = (k, copies, geo, y, size, color, rot) => {
  const c = new THREE.Color(color).offsetHSL(k.r.around(0.012), k.r.around(0.05), k.r.around(0.035))
  for (const [x, z] of copies) k.add(geo, x, y, z, ...size, c, { rot, vary: 0, hue: 0 })
}

/** Navazující mramorování: součet vln s celým počtem period. */
function mottle(seed, colors) {
  const r = new Kit(seed).r
  const waves = Array.from({ length: 16 }, () => [Math.round(r.around(5)), Math.round(r.around(5)), r(6.28), r(0.4, 1)])
  const S = SIZE * RES
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(S, S)
  const cs = colors.map((h) => new THREE.Color(h).convertLinearToSRGB())
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      let s = 0
      for (const [a, b, p, w] of waves) s += Math.sin(((a * x + b * y) / S) * 2 * Math.PI + p) * w
      const t = Math.min(1, Math.max(0, 0.5 + s * 0.14 + r.around(0.13)))
      const q = cs[0].clone().lerp(cs[1], t)
      img.data.set([q.r * 255, q.g * 255, q.b * 255, 255], (y * S + x) * 4)
    }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  // plocha natočená ke kameře, aby textura seděla na obrazovku 1:1
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: tex }))
  const w = SIZE / (64 * Math.SQRT2)
  m.scale.set(w * 1.0, w * 2.0, 1)
  m.rotation.set(-Math.PI / 2, 0, Math.PI / 4, 'XYZ')
  m.receiveShadow = true
  const g = new THREE.Group()
  for (const i of [-1, 0, 1])
    for (const j of [-1, 0, 1]) {
      const q = m.clone()
      q.position.set(i * A[0] + j * B[0], 0, i * A[1] + j * B[1])
      g.add(q)
    }
  return g
}

const grassBlades = (k, n, h, colors) =>
  scatter(k, n, (c) =>
    stamp(k, c, 'blade', 0, [0.026, h * k.r(0.6, 1.2), h * 1.5], k.r.pick(colors), [k.r.around(0.5), k.r(6.28), k.r.around(0.4)]),
  )
const stones = (k, n, lo, hi, color) =>
  scatter(k, n, (c) => {
    const s = k.r(lo, hi)
    stamp(k, c, 'stone', s * 0.2, [s, s * 0.6, s], color, [0, k.r(3), 0])
  })

const KINDS = {
  grass(k) {
    grassBlades(k, 30000, 0.085, [0x6f8a38, 0x7c953f, 0x647f32, 0x88a048])
    stones(k, 60, 0.02, 0.05, 0x9a917c)
    return mottle(1, [0x5f7a30, 0x71893a])
  },
  meadow(k) {
    grassBlades(k, 28000, 0.09, [0x8e9446, 0x9c9d50, 0x7d8a3e, 0xaaa65c])
    stones(k, 130, 0.02, 0.05, 0xa39880)
    return mottle(2, [0x7c803c, 0x8d8a48])
  },
  forest(k) {
    scatter(k, 9000, (c) => stamp(k, c, 'leaf', 0.01, [0.075, 0.1, 0.08], k.r.pick([0x7a5a30, 0x8d6a38, 0x5f4a28, 0x6b6030, 0x9a7a40]), [Math.PI / 2 + k.r.around(0.4), k.r(6.28), 0]))
    grassBlades(k, 9000, 0.09, [0x59702c, 0x667d34, 0x4c6226])
    return mottle(3, [0x4a3c24, 0x5b4a2c])
  },
  dirt(k) {
    stones(k, 5200, 0.012, 0.045, 0x9a8258)
    stones(k, 300, 0.04, 0.08, 0x9d937f)
    grassBlades(k, 2600, 0.045, [0x7c8a3e, 0x8f9448])
    return mottle(4, [0x7d6440, 0x927650])
  },
  sand(k) {
    stones(k, 4200, 0.01, 0.028, 0xcdb584)
    stones(k, 160, 0.03, 0.06, 0xa99e88)
    return mottle(5, [0xc0a670, 0xd2ba86])
  },
}

export const GROUNDS = Object.keys(KINDS)

export function ground(kind) {
  const k = new Kit(90 + kind.length)
  const g = new THREE.Group()
  g.add(KINDS[kind](k))
  g.add(k.build())
  const half = SIZE / 2
  const shot = shoot(g, { x0: -half, x1: half, y0: -half, y1: half }, { passes: 40, reach: 9, ground: false })
  return shot.canvas
}
