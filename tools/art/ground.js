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
function mottle(seed, colors, grain = 0.13) {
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
      const t = Math.min(1, Math.max(0, 0.5 + s * 0.14 + r.around(grain)))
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

const leaves = (k, n, colors, size = 1) =>
  scatter(k, n, (c) => stamp(k, c, 'leaf', 0.01, [0.075 * size, 0.1 * size, 0.08 * size], k.r.pick(colors), [Math.PI / 2 + k.r.around(0.4), k.r(6.28), 0]))
const twigs = (k, n, color) => scatter(k, n, (c) => stamp(k, c, 'box', 0.008, [0.012, 0.012, k.r(0.08, 0.2)], color, [0, k.r(6.28), 0]))

const dirt = (k) => {
  stones(k, 5200, 0.012, 0.045, 0x9a8258)
  stones(k, 300, 0.04, 0.08, 0x9d937f)
  grassBlades(k, 2600, 0.045, [0x7c8a3e, 0x8f9448])
  return mottle(4, [0x7d6440, 0x927650])
}
const sand = (k) => {
  stones(k, 4200, 0.01, 0.028, 0xcdb584)
  stones(k, 160, 0.03, 0.06, 0xa99e88)
  return mottle(5, [0xc0a670, 0xd2ba86])
}

/** Povrchy krajin. `grass` je základ, `meadow` jeho suchá nebo řidší místa, `forest` půda pod stromy. */
const KINDS = {
  temperate: {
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
      leaves(k, 9000, [0x7a5a30, 0x8d6a38, 0x5f4a28, 0x6b6030, 0x9a7a40])
      grassBlades(k, 9000, 0.09, [0x59702c, 0x667d34, 0x4c6226])
      return mottle(3, [0x4a3c24, 0x5b4a2c])
    },
    dirt,
    sand,
  },
  autumn: {
    grass(k) {
      grassBlades(k, 28000, 0.085, [0x8f8c3e, 0x9d9546, 0x7f8238, 0xaca052])
      leaves(k, 420, [0xc8762c, 0xb85a28, 0xd9a040], 0.8)
      return mottle(1, [0x77753a, 0x8a8140])
    },
    meadow(k) {
      grassBlades(k, 28000, 0.1, [0xb09a50, 0xbfa85c, 0x9c8844, 0xcbb670])
      leaves(k, 260, [0xb06a30, 0x9a5228], 0.8)
      return mottle(2, [0x94803f, 0xa58e4a])
    },
    forest(k) {
      leaves(k, 15000, [0xb8602a, 0xcc7c30, 0x96461f, 0xd49a3c, 0x7a4a26, 0xa8702e])
      grassBlades(k, 1800, 0.08, [0x8a8240, 0x776f34])
      return mottle(3, [0x5a3c22, 0x6d4a2a])
    },
    dirt,
    sand,
  },
  mediterranean: {
    grass(k) {
      grassBlades(k, 24000, 0.08, [0xa8a254, 0xb5ac60, 0x969448, 0xc2b86e])
      stones(k, 420, 0.015, 0.05, 0xc0b08c)
      return mottle(1, [0x9a8f52, 0xaa9c5c])
    },
    meadow(k) {
      grassBlades(k, 8200, 0.07, [0xc2ae6c, 0xb29f5c, 0xcfbd7e])
      stones(k, 2600, 0.012, 0.04, 0xc4ac80)
      stones(k, 170, 0.04, 0.08, 0xc6b896)
      return mottle(2, [0xb0935c, 0xc2a66c])
    },
    forest(k) {
      twigs(k, 5200, 0x8a6a3c)
      leaves(k, 3200, [0x8c7440, 0x9c8448, 0x746034], 0.6)
      grassBlades(k, 5200, 0.07, [0x8f8f48, 0x7c8040])
      return mottle(3, [0x7a6238, 0x8c7244])
    },
    dirt,
    sand,
  },
  jungle: {
    grass(k) {
      grassBlades(k, 32000, 0.105, [0x4f8430, 0x5d9438, 0x437428, 0x6fa444])
      return mottle(1, [0x3f6a26, 0x4d7a2e])
    },
    meadow(k) {
      grassBlades(k, 26000, 0.1, [0x74a03e, 0x84b048, 0x669236, 0x98bc58])
      leaves(k, 2600, [0x5f9438, 0x77a844], 0.8)
      return mottle(2, [0x5c8432, 0x6c923a])
    },
    forest(k) {
      leaves(k, 6500, [0x4a4a22, 0x5c5228, 0x3a5a22, 0x6b5a2c, 0x46702a], 1.35)
      grassBlades(k, 13000, 0.12, [0x3f6a26, 0x4c7a2c, 0x34581f])
      return mottle(3, [0x33301a, 0x423c20])
    },
    dirt,
    sand,
  },
  snow: {
    grass(k) {
      grassBlades(k, 420, 0.07, [0xa8a88c, 0x96967c])
      return mottle(1, [0xa9b8ca, 0xc6d1dd], 0.12)
    },
    meadow(k) {
      grassBlades(k, 6800, 0.085, [0x9c9c70, 0xb0ab84, 0x85885e])
      return mottle(2, [0x9aa39c, 0xbcc6cc], 0.1)
    },
    forest(k) {
      twigs(k, 1700, 0x6a553c)
      leaves(k, 900, [0x7c6440, 0x6a5a3c], 0.7)
      return mottle(3, [0x8b9496, 0xb0bac2], 0.1)
    },
    dirt(k) {
      stones(k, 3800, 0.012, 0.045, 0x8f8270)
      stones(k, 2600, 0.02, 0.06, 0xd5d9dc)
      grassBlades(k, 1200, 0.05, [0x8a8660])
      return mottle(4, [0x7c6c56, 0xa09484])
    },
    sand(k) {
      stones(k, 5200, 0.012, 0.045, 0x9aa0a4)
      stones(k, 420, 0.04, 0.09, 0x84898e)
      return mottle(5, [0x9a9c9c, 0xb4b8ba])
    },
  },
}

export const GROUNDS = Object.fromEntries(Object.entries(KINDS).map(([b, kinds]) => [b, Object.keys(kinds)]))

export const isShared = (biome, kind) => biome !== 'temperate' && KINDS[biome][kind] === KINDS.temperate[kind]

export function ground(biome, kind) {
  const k = new Kit(90 + kind.length)
  const g = new THREE.Group()
  g.add(KINDS[biome][kind](k))
  g.add(k.build())
  const half = SIZE / 2
  const shot = shoot(g, { x0: -half, x1: half, y0: -half, y1: half }, { passes: 40, reach: 9, ground: false })
  return shot.canvas
}
