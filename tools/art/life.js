import * as THREE from 'three'
import { Kit } from './kit.js'
import { rng } from './studio.js'

// Drobný život kolem: bez stínu na zemi, ten si hra kreslí sama. Světlé kusy hra obarvuje podle krajiny.

const at = (dir, g) => {
  g.rotation.y = Math.PI / 4 - (dir * Math.PI) / 4
  return g
}

/** Křídlo: od těla k loktu a od lokte do špičky, konce per tmavší. */
function wing(side, flap) {
  const at = (span, bend, z) => [side * (Math.cos(flap) * Math.min(span, 0.11) + Math.cos(bend) * Math.max(0, span - 0.11)), 0.012 + Math.sin(flap) * Math.min(span, 0.11) + Math.sin(bend) * Math.max(0, span - 0.11), z]
  const tip = flap * 0.35 - 0.12
  const [a, b, c, d, e, f, g] = [at(0.01, tip, 0.05), at(0.01, tip, -0.05), at(0.11, tip, 0.07), at(0.11, tip, -0.035), at(0.2, tip, 0.045), at(0.19, tip, -0.03), at(0.28, tip, -0.035)]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, b, d, c, c, d, e, d, f, e, e, f, g].flat(), 3))
  const [light, dark] = [[0.8, 0.79, 0.76], [0.34, 0.33, 0.32]]
  geo.setAttribute('color', new THREE.Float32BufferAttribute([light, light, light, light, light, light, light, light, light, light, dark, light, light, dark, dark].flat(), 3))
  geo.computeVertexNormals()
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  m.castShadow = m.receiveShadow = true
  return m
}

/** Pták v letu, `t` = fáze mávnutí 0..1. Letí směrem +z. */
function bird(t) {
  const k = new Kit(1)
  const flap = Math.sin(t * Math.PI * 2) * 0.75 + 0.12
  const c = 0xe8e6e0
  const opt = { vary: 0.03, hue: 0 }
  k.add('ball', 0, 0, 0, 0.055, 0.05, 0.19, c, opt)
  k.add('ball', 0, 0.015, 0.09, 0.043, 0.043, 0.055, c, opt)
  k.add('cone', 0, 0.01, 0.125, 0.016, 0.04, 0.016, 0xd99a3a, { rot: [Math.PI / 2, 0, 0], ...opt })
  for (const s of [-1, 0, 1]) k.add('ball', s * 0.014, 0, -0.105, 0.026, 0.008, 0.1, 0xc8c6c0, { rot: [0, s * 0.25, 0], ...opt })
  const g = new THREE.Group()
  g.add(k.build(), wing(-1, flap), wing(1, flap))
  return g
}

function butterfly(t) {
  const k = new Kit(2)
  const a = 0.15 + t * 1.2
  k.add('ball', 0, 0, 0, 0.012, 0.012, 0.06, 0x2b2420)
  for (const s of [-1, 1])
    for (const [z, w] of [[0.018, 0.06], [-0.022, 0.045]]) k.add('ball', s * Math.cos(a) * w * 0.55, Math.sin(a) * w * 0.55, z, w, 0.005, w * 0.9, 0xf4f0e6, { rot: [0, 0, s * a], vary: 0.02, hue: 0 })
  return k.build()
}

function leaf(i) {
  const k = new Kit(3 + i)
  k.add('leaf', 0, 0, 0, 0.07, 0.09, 0.07, 0xf0ece0, { rot: [[0.3, 1.3, 2.2][i], i, i * 0.8], vary: 0 })
  return k.build()
}

/** Ryba vyskakující z vody, `i` = natočení v oblouku. */
function fish(i) {
  const k = new Kit(4)
  const g = new THREE.Group()
  k.add('ball', 0, 0, 0, 0.17, 0.065, 0.045, 0x9fb4bc)
  k.add('ball', 0.01, -0.012, 0, 0.14, 0.045, 0.04, 0xe2e6e0)
  k.add('cone', -0.095, 0, 0, 0.075, 0.07, 0.014, 0x7f969e, { rot: [0, 0, -Math.PI / 2] })
  k.add('box', 0.0, 0.035, 0, 0.05, 0.03, 0.006, 0x7f969e, { rot: [0, 0, 0.3] })
  g.add(k.build())
  g.rotation.set(0, Math.PI / 4, [0.85, 0.35, -0.2, -0.85][i], 'YXZ')
  return g
}

/** Hejno ryb pod hladinou, jen tmavé siluety. */
function shoal(i) {
  const k = new Kit(20 + i)
  const { r } = k
  for (let j = 0; j < 9; j++) {
    const [x, z] = [r.around(0.34), r.around(0.2)]
    const a = 0.785 + r.around(0.25)
    k.add('ball', x, 0, z, 0.12, 0.01, 0.036, 0x16262c, { rot: [0, a, 0], vary: 0 })
    k.add('cone', x - Math.cos(a) * 0.068, 0, z + Math.sin(a) * 0.068, 0.05, 0.05, 0.01, 0x16262c, { rot: [Math.PI / 2, 0, a - Math.PI / 2], vary: 0 })
  }
  return k.build()
}

function splash(i) {
  const k = new Kit(9)
  const { r } = k
  const q = 0.06 + i * 0.06
  for (let j = 0; j < 130; j++) {
    const a = (j / 130) * Math.PI * 2
    k.add('ball', Math.cos(a) * q, 0, Math.sin(a) * q, 0.03 - i * 0.004, 0.005, 0.03 - i * 0.004, 0xf4fafa, { vary: 0 })
  }
  for (let j = 0; j < 9 - i * 2; j++) {
    const s = r(0.012, 0.024)
    k.add('ball', r.around(q), r(0.1) * (i + 1) * 0.7, r.around(q), s, s, s, 0xffffff, { vary: 0 })
  }
  return k.build()
}

function flake() {
  const k = new Kit(1)
  k.add('ball', 0, 0, 0, 0.045, 0.045, 0.045, 0xffffff, { vary: 0, hue: 0 })
  return k.build()
}

export const FLAMES = 8

/** Jazyk ohně: kapka se špičkou nahoře, vítr ji ohýbá o `lean`. */
function tongue(ctx, x, base, w, h, lean) {
  ctx.beginPath()
  ctx.moveTo(x + lean, base - h)
  ctx.bezierCurveTo(x + lean * 0.3 + w * 0.35, base - h * 0.62, x + w, base - h * 0.42, x + w * 0.72, base - h * 0.1)
  ctx.quadraticCurveTo(x, base + h * 0.1, x - w * 0.72, base - h * 0.1)
  ctx.bezierCurveTo(x - w, base - h * 0.42, x + lean * 0.3 - w * 0.35, base - h * 0.62, x + lean, base - h)
  ctx.fill()
}

/** Plamen na hořící budově, `i`-tý snímek smyčky. Kreslí se jako kouř, z modelu vypadal jako hromádka kuželů. */
export function flame(i) {
  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 112
  const ctx = canvas.getContext('2d')
  const t = (i / FLAMES) * Math.PI * 2
  const glow = ctx.createRadialGradient(48, 76, 0, 48, 76, 46)
  glow.addColorStop(0, 'rgba(255,150,40,0.4)')
  glow.addColorStop(1, 'rgba(255,110,20,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 96, 112)
  // [barva, velikost, rozmazání]: od červeného okraje k žlutému jádru
  for (const [color, size, blur] of [['rgba(214,58,12,0.85)', 1, 2.5], ['rgba(250,128,22,0.95)', 0.74, 2], ['rgba(255,205,70,0.95)', 0.48, 1.8], ['rgba(255,246,190,0.95)', 0.24, 1.8]]) {
    ctx.filter = `blur(${blur}px)`
    ctx.fillStyle = color
    for (const [x, w, h, phase] of [[31, 13, 48, 0], [64, 13, 54, 2.1], [48, 18, 84, 4.2]])
      tongue(ctx, 48 + (x - 48) * (0.6 + size * 0.4), 100, w * size, h * size * (1 + Math.sin(t + phase) * 0.16), Math.sin(t * 2 + phase) * 7 * size)
  }
  return { canvas, anchorX: 48, anchorY: 98 }
}

/** Obláček kouře. Kreslí se, z kuliček by měl ostrý okraj. Bílý, odstín mu dá hra. */
export function puff(i) {
  const r = rng(40 + i)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d')
  for (let j = 0; j < 16; j++) {
    const [a, q] = [r(6.28), r(20)]
    const [x, y, s] = [48 + Math.cos(a) * q, 48 + Math.sin(a) * q, r(12, 24)]
    const light = Math.round(205 + (48 - y) * 1.6 + r.around(14)) // shora světlejší
    const g = ctx.createRadialGradient(x, y, 0, x, y, s)
    g.addColorStop(0, `rgba(${light},${light},${light},0.42)`)
    g.addColorStop(1, `rgba(${light},${light},${light},0)`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 96, 96)
  }
  return { canvas, anchorX: 48, anchorY: 48 }
}

/** Všechny snímky života: [jméno, model]. */
export function* creatures() {
  for (let d = 0; d < 8; d++) for (let i = 0; i < 6; i++) yield [`bird_${d}_${i}`, at(d, bird(i / 6))]
  for (let i = 0; i < 4; i++) yield [`butterfly_${i}`, at(1, butterfly(i / 3))]
  for (let i = 0; i < 3; i++) yield [`leaf_${i}`, leaf(i)]
  for (let i = 0; i < 4; i++) yield [`fish_${i}`, fish(i)]
  for (let i = 0; i < 2; i++) yield [`shoal_${i}`, shoal(i)]
  for (let i = 0; i < 4; i++) yield [`splash_${i}`, splash(i)]
  yield ['flake_0', flake()]
}
