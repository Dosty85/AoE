import * as THREE from 'three'
import { Kit } from './kit.js'

const dir = (r) => {
  const y = r(-0.6, 1)
  const a = r(Math.PI * 2)
  const s = Math.sqrt(1 - y * y)
  return [Math.cos(a) * s, y, Math.sin(a) * s]
}

/** Shluk listí na povrchu koule. */
function foliage(k, x, y, z, rad, n, greens, size) {
  const { r } = k
  for (let i = 0; i < n; i++) {
    const [dx, dy, dz] = dir(r)
    const q = rad * Math.pow(r(), 0.28)
    const light = (dy + 1) / 2
    const c = new THREE.Color(r.pick(greens)).offsetHSL(0, 0, (light - 0.5) * 0.09)
    k.add('leaf', x + dx * q, y + dy * q * 0.82, z + dz * q, size * r(0.7, 1.3), size * r(0.9, 1.5), size, c, {
      rot: [r.around(1.2), Math.atan2(dx, dz) + r.around(1), r(6.28)],
      vary: 0.09,
      hue: 0.016,
    })
  }
}

export function oak(seed, height = 1.75, greens = [0x55762b, 0x64862f, 0x486a26, 0x769438]) {
  const k = new Kit(seed)
  const { r } = k
  const trunk = height * 0.46
  const lean = [r.around(0.08), r.around(0.08)]
  for (let i = 0; i < 9; i++) {
    const [a, b] = [i / 9, (i + 1) / 9]
    k.beam(lean[0] * a, a * trunk, lean[1] * a, lean[0] * b, b * trunk + 0.02, lean[1] * b, 0.15 - a * 0.065, 0x5f4a33, { geo: 'cyl', vary: 0.12 })
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + r(0.6)
    k.beam(0, 0.08, 0, Math.cos(a) * 0.14, -0.01, Math.sin(a) * 0.14, 0.05, 0x5a452f, { geo: 'cyl' })
  }
  const blobs = 9
  for (let i = 0; i < blobs; i++) {
    const a = i * 2.4 + r(0.5)
    const lvl = i / (blobs - 1)
    const out = (0.44 - lvl * 0.3) * r(0.8, 1.2)
    const [x, y, z] = [lean[0] + Math.cos(a) * out, trunk + lvl * height * 0.38 + r.around(0.05), lean[1] + Math.sin(a) * out]
    k.beam(lean[0] * 0.8, trunk * 0.8, lean[1] * 0.8, x, y, z, 0.045, 0x5a452f, { geo: 'cyl' })
    foliage(k, x, y, z, r(0.22, 0.31) * (1 - lvl * 0.12), 640, greens, 0.05)
  }
  for (let i = 0; i < 9; i++) k.tuft(r.around(0.25), r.around(0.25), 0.07, 5)
  return k.build()
}

export function pine(seed, height = 2.05) {
  const k = new Kit(seed)
  const { r } = k
  k.beam(0, 0, 0, 0, height * 0.8, 0, 0.075, 0x57402b, { geo: 'cyl' })
  const tiers = 13
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers
    const y = height * (0.2 + 0.78 * f)
    const rad = (1 - f) * 0.43 + 0.05
    const boughs = Math.round(12 - f * 6)
    for (let b = 0; b < boughs; b++) {
      const a = (b / boughs) * 6.28 + t * 0.7 + r.around(0.2)
      const len = rad * r(0.8, 1.12)
      for (let i = 0; i < 34; i++) {
        const q = r()
        const side = r.around(0.075) * (1.2 - q)
        const [cx, cz] = [Math.cos(a), Math.sin(a)]
        k.add('box', cx * q * len - cz * side, y - q * q * len * 0.5 + r.around(0.012), cz * q * len + cx * side, 0.011, 0.075, 0.011, r.pick([0x3b5b30, 0x466a37, 0x325029, 0x567a40]), {
          rot: [Math.PI / 2 + 0.55 + r.around(0.4), Math.PI / 2 - a + r.around(0.9), 0],
          vary: 0.1,
        })
      }
    }
  }
  for (let i = 0; i < 7; i++) k.tuft(r.around(0.2), r.around(0.2), 0.06, 4)
  return k.build()
}

export function stump(seed) {
  const k = new Kit(seed)
  const { r } = k
  k.add('cyl', 0, 0.06, 0, 0.17, 0.12, 0.17, 0x5f4a33)
  k.add('cyl', 0, 0.122, 0, 0.145, 0.006, 0.145, 0xc7a267, { vary: 0 })
  k.add('cyl', 0, 0.126, 0, 0.08, 0.004, 0.08, 0xb08a50, { vary: 0 })
  for (let i = 0; i < 5; i++) k.beam(0, 0.05, 0, Math.cos(i * 1.3) * 0.13, -0.01, Math.sin(i * 1.3) * 0.13, 0.05, 0x5a452f, { geo: 'cyl' })
  for (let i = 0; i < 26; i++) k.add('box', r.around(0.28), 0.006, r.around(0.28), 0.03, 0.008, 0.014, 0xc7a267, { rot: [0, r(3), 0] })
  for (let i = 0; i < 4; i++) k.tuft(r.around(0.22), r.around(0.22), 0.06, 5)
  return k.build()
}

/** Balvan z náhodně zvlněné koule. */
function boulder(r, size, color) {
  const g = new THREE.IcosahedronGeometry(size * 1.12, 5)
  const planes = Array.from({ length: 16 }, () => [new THREE.Vector3(...dir(r)).normalize(), size * r(0.55, 0.86)])
  const p = g.attributes.position
  const colors = []
  const base = new THREE.Color(color)
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i)
    for (const [n, d] of planes) {
      const over = v.dot(n) - d
      if (over > 0) v.addScaledVector(n, -over)
    }
    p.setXYZ(i, v.x, v.y * 0.85, v.z)
  }
  g.computeVertexNormals()
  for (let i = 0; i < p.count; i += 3) {
    const c = base.clone().offsetHSL(r.around(0.012), 0, r.around(0.03))
    for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }))
  m.castShadow = m.receiveShadow = true
  return m
}

export function goldMine(seed) {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  const spots = [[0, -0.05, 0.3], [-0.24, 0.14, 0.2], [0.24, 0.1, 0.22], [0.02, 0.27, 0.15], [-0.2, -0.22, 0.18], [0.24, -0.22, 0.16]]
  for (const [x, z, s] of spots) {
    const b = boulder(r, s, 0x8f8472)
    b.position.set(x, s * 0.35, z)
    b.rotation.y = r(6)
    group.add(b)
    for (let i = 0; i < 60 * (s / 0.2); i++) {
      const [dx, dy, dz] = dir(r)
      if (dy < 0) continue
      const q = s * r(0.72, 0.86)
      const g = r(0.018, 0.05)
      k.add('stone', x + dx * q, s * 0.35 + dy * q * 0.85, z + dz * q, g, g, g, r.pick([0xf2b920, 0xffd34d, 0xe09a12, 0xffe27a]), { rot: [r(3), r(3), r(3)], vary: 0.1 })
    }
  }
  for (let i = 0; i < 46; i++) {
    const s = r(0.018, 0.05)
    k.add('stone', r.around(0.46), s * 0.3, r.around(0.46), s, s, s, r() < 0.45 ? 0xf2b920 : 0x8f8472, { rot: [0, r(3), 0], vary: 0.16 })
  }
  group.add(k.build())
  return group
}

export function berryBush(seed) {
  const k = new Kit(seed)
  const { r } = k
  const lumps = [[0, 0.2, 0, 0.23], [-0.2, 0.15, 0.08, 0.17], [0.2, 0.15, 0.04, 0.18], [0.02, 0.14, 0.2, 0.17], [0, 0.15, -0.2, 0.16]]
  for (const [x, y, z, s] of lumps) {
    foliage(k, x, y, z, s, 520, [0x4d7330, 0x5b8236, 0x3f6328, 0x6d9140], 0.042)
    for (let i = 0; i < 26; i++) {
      const [dx, dy, dz] = dir(r)
      if (dy < -0.1) continue
      const b = r(0.03, 0.042)
      k.add('ball', x + dx * s * 1.02, y + dy * s * 0.86, z + dz * s * 1.02, b, b, b, r.pick([0xc4202c, 0xe0343a, 0x9c1626]), { vary: 0.06 })
    }
  }
  for (let i = 0; i < 8; i++) k.tuft(r.around(0.36), r.around(0.36), 0.08, 6)
  return k.build()
}

// ---- drobnosti jen na okrasu ----
export function grassTuft(seed) {
  const k = new Kit(seed)
  for (let i = 0; i < 5; i++) k.tuft(k.r.around(0.1), k.r.around(0.1), 0.15, 12, [0x7c9440, 0x8fa24c, 0x6a8436, 0xa9ab5c])
  return k.build()
}

export function flowers(seed) {
  const k = new Kit(seed)
  const { r } = k
  const c = [0xfdf6e0, 0xf4d23c, 0xd06aa8][seed % 3]
  for (let i = 0; i < 5; i++) k.tuft(r.around(0.16), r.around(0.16), 0.08, 7)
  for (let i = 0; i < 15; i++) {
    const [x, z, h] = [r.around(0.2), r.around(0.2), r(0.07, 0.13)]
    k.beam(x, 0, z, x, h, z, 0.007, 0x5a7a2c)
    k.add('ball', x, h, z, 0.05, 0.026, 0.05, c, { vary: 0.06 })
    k.add('ball', x, h + 0.008, z, 0.02, 0.016, 0.02, 0xd89a20)
  }
  return k.build()
}

export function pebbles(seed) {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const s = r(0.035, 0.1)
    const b = boulder(r, s, 0x948b7a)
    b.position.set(r.around(0.16), s * 0.2, r.around(0.16))
    group.add(b)
  }
  for (let i = 0; i < 3; i++) k.tuft(r.around(0.14), r.around(0.14), 0.07, 6)
  group.add(k.build())
  return group
}
