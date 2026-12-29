import * as THREE from 'three'
import * as G from './gear.js'
import { ball, box, clamp, cone, coneZ, cylY, disc, finish, joint, kit, lathe, max, min, mix, PI, plate, put, rod, sin, cos, sheet, smooth } from './rig.js'
import { rng } from '../studio.js'
import { BOX } from './unit.js'

// Lodě. Hladina je y = 0, co je pod ní, se nekreslí. Barvu hráče nesou plachty, pruh na boku a vlajka.

const { IRON, GOLD, CREAM } = G
const [OAK, DARK, PALE] = [0x8a5f36, 0x553a22, 0xb08450]
const { pow, abs } = Math

/**
 * Trup z planěk. `len`, `beam`, `high` = výška boku uprostřed, `bow` a `stern` = o kolik se zvedá na koncích,
 * `full` = jak je záď široká (1 = rovná).
 */
function hull(g, team, { len, beam, high, bow = 0.2, stern = 0.2, full = 0.45, color = OAK, stripe = 1, deck = 0.07, rake = 0.18 }) {
  const n = 18
  const rows = 6
  const u = (i) => i / n // 0 = záď, 1 = příď
  const half = (i) => {
    const v = u(i)
    return (beam / 2) * (v < 0.45 ? mix(full, 1, pow(sin((v / 0.45) * PI * 0.5), 0.8)) : pow(max(0, cos(((v - 0.45) / 0.55) * PI * 0.5)), 0.72))
  }
  const top = (i) => high + (u(i) < 0.4 ? stern * pow(1 - u(i) / 0.4, 2) : bow * pow((u(i) - 0.4) / 0.6, 2.4))
  const z = (i, y) => (u(i) - 0.5) * len + (u(i) > 0.5 ? rake * pow((u(i) - 0.5) * 2, 3) : -rake * 0.6 * pow(1 - u(i) * 2, 3)) * (y / high)
  const side = (s) => (i, j) => {
    const v = j / rows
    const y = mix(-0.06, top(i), v)
    return [s * half(i) * mix(0.72, 1, pow(v, 0.6)), y, z(i, y)]
  }
  const paint = (i, j) => (j === rows - 1 ? DARK : j === rows - 1 - stripe || (stripe > 1 && j === rows - 2) ? team : j % 2 ? color : new THREE.Color(color).multiplyScalar(0.86).getHex())
  for (const s of [-1, 1]) sheet(g, n, rows, side(s), paint, { amount: 0.09, seed: 6 + s })
  // zrcadlo zádi, paluba a vnitřní bok
  const inner = (i) => top(i) - deck
  sheet(g, 1, rows, (i, j) => side(i ? 1 : -1)(0, j), (i, j) => paint(0, j), { seed: 9 })
  sheet(g, n, 8, (i, j) => [mix(-1, 1, j / 8) * half(i) * 0.98, inner(i), z(i, inner(i))], () => PALE, { amount: 0.13, seed: 10 })
  // zábradlí po obou stranách a kýlový trám
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const [a, b] = [side(s)(i, rows), side(s)(i + 1, rows)]
      const o = joint(g, ...a)
      o.lookAt(new THREE.Vector3(...b))
      put(o, box(0.045, 0.035, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + 0.01), DARK, 0, 0, Math.hypot(b[2] - a[2], b[1] - a[1]) / 2)
    }
  const tip = z(n, top(n))
  put(g, box(0.05, top(n) + 0.1, 0.07), DARK, 0, top(n) / 2 + 0.03, mix(z(n, 0), tip, 0.55), Math.atan2(tip - z(n, 0), top(n)), 0, 0)
  return { deckAt: (v) => inner(v * n), topAt: (v) => top(v * n), halfAt: (v) => half(v * n), zAt: (v) => z(v * n, top(v * n)), len, beam }
}

/** Pěna u boku a brázda za jedoucí lodí. */
function foam(g, h, t, moving) {
  const r = rng(12)
  const white = [0xe4f1f0, 0xc9e2e4, 0xf4faf8]
  for (let i = 0; i < 46; i++) {
    const v = r()
    const s = r() < 0.5 ? -1 : 1
    const k = 0.5 + 0.5 * sin((t + r()) * 2 * PI)
    put(g, ball(1), r.pick(white), s * (h.halfAt(v) * 0.86 + 0.02 + k * 0.03), 0.0, (v - 0.5) * h.len).scale.set(0.03 + k * 0.02, 0.012, r(0.04, 0.1))
  }
  if (!moving) return
  for (let i = 0; i < 40; i++) {
    const d = (r() + t) % 1
    const s = r() < 0.5 ? -1 : 1
    put(g, ball(1), r.pick(white), s * (h.beam * 0.3 + d * 0.24 + r.around(0.03)), 0, -h.len * 0.45 - d * 0.6).scale.set(0.05 * (1 - d * 0.6), 0.012, 0.09 * (1 - d * 0.5))
  }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) put(g, ball(1), white[i % 3], s * (0.03 + i * 0.045), 0.01, h.len * 0.5 - i * 0.075 + sin(t * 2 * PI + i) * 0.01).scale.set(0.045, 0.035 - i * 0.003, 0.07)
}

const line = (k, a, b) => k.beam(...a, ...b, 0.011, 0x3b2f22, { vary: 0 })
/** Stěžeň s příčnou plachtou. `puff` = vydutí. */
function square(g, team, { z, y, h, w, sail, puff = 0.16, stripes = true, emblem = false, side = 0.3, flag = true }) {
  put(g, cylY(0.022, 0.036, h, 8), DARK, 0, y + h / 2, z)
  const top = y + h * 0.9
  const bottom = top - sail
  put(g, rod(0.02, 0.02, w * 1.08, (-w * 1.08) / 2, 7), DARK, 0, top, z + 0.03, 0, PI / 2, 0)
  sheet(g, 10, 8, (i, j) => {
    const [a, b] = [i / 10, j / 8]
    return [(a - 0.5) * w * (1 - 0.1 * b), top - b * sail + sin(a * PI) * 0.03 * b, z + 0.04 + sin(a * PI) * sin(min(1, b * 1.15 + 0.08) * PI * 0.8) * puff]
  }, (i) => (stripes && (i === 2 || i === 7) ? CREAM : team), { amount: 0.04 })
  if (emblem) {
    put(g, box(0.05, sail * 0.6, 0.02), CREAM, 0, top - sail * 0.48, z + 0.05 + puff)
    put(g, box(w * 0.34, 0.05, 0.02), CREAM, 0, top - sail * 0.38, z + 0.045 + puff * 0.97)
  }
  kit(g, 3, (k) => {
    for (const s of [-1, 1]) {
      for (const d of [-0.18, -0.04]) line(k, [s * side, y, z + d], [0, y + h * 0.95, z])
      line(k, [s * w * 0.45, bottom, z + 0.05], [s * side, y, z - 0.25])
    }
  })
  if (flag) pennant(g, team, z, y + h)
}
function pennant(g, team, z, y, size = 1) {
  put(g, cylY(0.009, 0.009, 0.16 * size, 5), DARK, 0, y + 0.06, z)
  put(g, plate(0.01, 0, 0, -0.34, 0.06, 0, 0.12), team, 0, y + 0.02, z, 0, PI / 2, 0).scale.setScalar(size)
  // vlaje dopředu po větru
  g.children.at(-1).rotation.y = -PI / 2
}
/** Latinská plachta na šikmém ráhně. */
function lateen(g, team, { z, y, h, l, puff = 0.14, side = 0.25 }) {
  put(g, cylY(0.022, 0.034, h, 8), DARK, 0, y + h / 2, z)
  const [a, b] = [[y + h * 0.42, z + l * 0.52], [y + h * 1.18, z - l * 0.42]]
  const yard = joint(g, 0.03, a[0], a[1])
  yard.rotation.x = -Math.atan2(b[0] - a[0], b[1] - a[1])
  put(yard, rod(0.02, 0.014, Math.hypot(b[0] - a[0], b[1] - a[1]), 0, 7), DARK)
  const foot = [y + h * 0.16, z - l * 0.55]
  sheet(g, 9, 7, (i, j) => {
    const [u, v] = [i / 9, j / 7]
    const p = [mix(a[0], b[0], u), mix(a[1], b[1], u)]
    const q = [mix(a[0], foot[0], u), mix(a[1], foot[1], u)]
    return [0.04 + sin(v * PI) * sin(u * PI * 0.9) * puff, mix(p[0], q[0], v), mix(p[1], q[1], v)]
  }, (i, j) => (j === 2 ? CREAM : team), { amount: 0.04 })
  kit(g, 3, (k) => { for (const s of [-1, 1]) for (const d of [-0.2, 0.1]) line(k, [s * side, y, z + d], [0, y + h * 0.95, z]) })
  pennant(g, team, z, y + h, 0.8)
}
function oars(g, h, { n, from, to, y, t, len = 0.62, moving }) {
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const v = mix(from, to, i / (n - 1))
      const a = moving ? t * 2 * PI : 0.6
      const o = joint(g, s * h.halfAt(v) * 0.97, y, h.zAt(v))
      o.rotation.set(0, s * (PI / 2 - cos(a) * 0.42), 0)
      const p = joint(o)
      p.rotation.x = 0.34 + sin(a) * 0.17
      put(p, rod(0.013, 0.013, len, -0.05, 6), PALE)
      put(p, box(0.05, 0.012, 0.15), PALE, 0, 0, len)
    }
}
/** Nástavba s cimbuřím na přídi nebo zádi. */
function castle(g, team, { z, y, w, d, h = 0.24, color = OAK }) {
  kit(g, 8, (k) => {
    for (const [x, zz, ww, r] of [[0, d / 2, w, 0], [0, -d / 2, w, PI], [w / 2, 0, d, PI / 2], [-w / 2, 0, d, -PI / 2]]) k.at(x, y, z + zz, r, () => k.planks(ww, h, { color, pw: 0.06 }))
    k.add('box', 0, y + h * 0.62, z, w * 0.96, 0.03, d * 0.96, PALE)
  })
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) put(g, box(0.035, 0.09, d / 4.4), i === 1 ? CREAM : team, (s * w) / 2, y + h + 0.03, z + ((i - 1) * d) / 2.9)
    put(g, box(0.02, h * 0.4, d * 0.94), team, s * (w / 2 + 0.014), y + h * 0.5, z)
  }
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) put(g, box(w / 4.4, 0.09, 0.035), i === 1 ? CREAM : team, ((i - 1) * w) / 2.9, y + h + 0.03, z + (e * d) / 2)
}
const barrel = (g, x, y, z, s = 1, color = 0x7d5632) => {
  const b = joint(g, x, y, z)
  b.scale.setScalar(s)
  put(b, lathe(0, 0, 0.07, 0, 0.088, 0.06, 0.09, 0.1, 0.086, 0.14, 0.07, 0.2, 0, 0.2), color)
  for (const h of [0.035, 0.165]) put(b, lathe(0.08, h - 0.012, 0.086, h - 0.012, 0.086, h + 0.012, 0.08, h + 0.012), 0x34373c)
}
/** Plameny, `t` je obíhá. */
export function fire(parent, t, s = 1, n = 9, seed = 2) {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    const p = (r() + t) % 1
    const size = s * (0.075 * sin(min(1, p * 1.6 + 0.25) * PI * 0.85) + 0.008)
    put(parent, cone(1, 2.4, 6), p < 0.35 ? 0xffe27a : p < 0.7 ? 0xffa42e : 0xe0561b, r.around(0.07) * s, p * 0.26 * s + size, r.around(0.07) * s, r.around(0.25), 0, r.around(0.25)).scale.setScalar(size)
  }
}
const smoke = (parent, t, s = 1, seed = 3) => {
  const r = rng(seed)
  for (let i = 0; i < 7; i++) {
    const p = (i / 7 + t) % 1
    put(parent, ball(1), r.pick([0x55534f, 0x6b6964, 0x7f7d78]), r.around(0.06) * s, (0.28 + p * 0.4) * s, -p * 0.24 * s + r.around(0.04)).scale.setScalar(s * (0.035 + p * 0.045))
  }
}

// ---- jednotlivé lodě ----

function fishing(g, team, { anim, t }) {
  const h = hull(g, team, { len: 1.5, beam: 0.62, high: 0.24, bow: 0.2, stern: 0.1, full: 0.6 })
  lateen(g, team, { z: 0.18, y: 0.2, h: 1.0, l: 0.95, side: 0.24 })
  for (const z of [-0.2, 0.32]) put(g, box(0.5, 0.03, 0.09), PALE, 0, 0.22, z)
  // koš ryb a rybář se sítí
  put(g, lathe(0, 0, 0.1, 0, 0.13, 0.13, 0.115, 0.13), 0xb08a4c, 0.08, 0.19, -0.02)
  for (let i = 0; i < 6; i++) put(g, ball(0.045, 0.5, 0.45, 1.5), i % 2 ? 0xa9bcc4 : 0xc6d3d6, 0.08 + sin(i * 2) * 0.05, 0.32, -0.02 + cos(i * 2) * 0.05, 0.3, i, 0)
  const b = G.human({ sleeve: 0xe0d2ae })
  G.tunic(b, team)
  G.strawHat(b, team)
  b.root.scale.setScalar(0.86)
  const w = anim === 'fish' ? sin(t * 2 * PI) : 0
  poseFisher(b, w)
  b.root.position.set(0.02, 0.19, -0.44)
  b.root.rotation.y = PI / 2
  g.add(b.root)
  if (anim === 'fish') {
    // síť přes bok, táhne se nahoru a dolů
    const top = 0.5 + w * 0.1
    sheet(g, 7, 7, (i, j) => [0.34 + (j / 7) * 0.3 + sin((i / 7) * PI) * 0.05, mix(top, -0.02, pow(j / 7, 0.7)), -0.44 + (i / 7 - 0.5) * (0.24 + (j / 7) * 0.42)], (i, j) => ((i + j) % 2 ? 0xcfc09a : null))
    for (let i = 0; i < 5; i++) put(g, ball(0.028), CREAM, 0.67, 0.02, -0.72 + i * 0.13)
  }
  return h
}
function poseFisher(b, w) {
  b.R.shoulder.rotation.set(-1.15 + w * 0.3, 0, 0.1)
  b.L.shoulder.rotation.set(-1.15 + w * 0.3, 0, -0.1)
  b.R.elbow.rotation.x = b.L.elbow.rotation.x = -0.5 + w * 0.35
  b.spine.rotation.x = 0.28 - w * 0.2
}

function transport(g, team) {
  const h = hull(g, team, { len: 2.3, beam: 1.0, high: 0.42, bow: 0.3, stern: 0.32, full: 0.72, deck: 0.12, stripe: 1 })
  square(g, team, { z: 0.05, y: 0.3, h: 1.55, w: 1.25, sail: 0.85, emblem: true, stripes: false, side: 0.46 })
  // náklad a plachtový přístřešek
  sheet(g, 6, 1, (i, j) => [cos((i / 6) * PI) * 0.36, 0.42 + sin((i / 6) * PI) * 0.32, -0.95 + j * 0.62], () => CREAM)
  put(g, box(0.74, 0.03, 0.03), team, 0, 0.44, -0.33)
  kit(g, 4, (k) => {
    k.at(0, 0.3, 0, 0, () => {
      k.crate(0.22, 0.5, 0.2, 0.2)
      k.crate(-0.24, 0.42, 0.17, 0.6)
      k.sack(-0.05, 0.62, 0.15)
      k.sack(0.1, 0.75, 0.13)
    })
  })
  barrel(g, -0.25, 0.3, 0.7)
  return h
}

function galley(g, team, { anim, t }, n) {
  const len = [2.3, 2.75][n]
  const h = hull(g, team, { len, beam: 0.62 + n * 0.12, high: 0.3 + n * 0.05, bow: 0.12, stern: 0.38, full: 0.42, rake: 0.24, stripe: 1 })
  oars(g, h, { n: 7 + n * 2, from: 0.2, to: 0.78, y: 0.24 + n * 0.03, t, moving: anim === 'walk', len: 0.6 + n * 0.08 })
  lateen(g, team, { z: 0.12, y: 0.25, h: 1.25 + n * 0.1, l: 1.35 + n * 0.1, side: 0.28 })
  if (n) lateen(g, team, { z: -0.7, y: 0.32, h: 0.9, l: 0.8, side: 0.25 })
  // klounec, štíty na boku, balista na přídi
  put(g, coneZ(0.055, 0.34, 8), GOLD, 0, 0.09, len / 2 + 0.2)
  for (const s of [-1, 1]) for (let i = 0; i < 4 + n; i++) {
    const v = mix(0.28, 0.72, i / (3 + n))
    put(g, disc(0.075, 0.02, 14), i % 2 ? CREAM : team, s * (h.halfAt(v) + 0.012), h.topAt(v) - 0.0, h.zAt(v), 0, PI / 2, 0)
  }
  if (n) castle(g, team, { z: len * 0.33, y: 0.3, w: 0.36, d: 0.4, h: 0.26 })
  const gun = joint(g, 0, n ? 0.62 : 0.43, len * 0.33)
  gun.scale.setScalar(0.9)
  G.crossbow(gun, { size: 0.6, draw: anim === 'fight' && t > 0.2 && t < 0.7 ? 0 : 1 })
  return h
}

function galleon(g, team, { anim, t }, cannon) {
  const len = 2.9
  const h = hull(g, team, { len, beam: 0.98, high: 0.5, bow: 0.22, stern: 0.52, full: 0.66, stripe: 1, color: cannon ? 0x6d4a2c : OAK, deck: 0.1 })
  castle(g, team, { z: -len * 0.38, y: 0.72, w: 0.72, d: 0.62, h: 0.3 })
  castle(g, team, { z: len * 0.32, y: 0.46, w: 0.5, d: 0.42, h: 0.24 })
  square(g, team, { z: 0.0, y: 0.4, h: 1.85, w: 1.3, sail: 0.88, emblem: true, stripes: false, side: 0.46 })
  square(g, team, { z: 0.0, y: 1.45, h: 0.95, w: 0.82, sail: 0.42, puff: 0.1, stripes: false, side: 0.1, flag: false })
  square(g, team, { z: 0.78, y: 0.6, h: 1.3, w: 0.95, sail: 0.7, side: 0.24 })
  if (!cannon) lateen(g, team, { z: -0.85, y: 0.95, h: 0.95, l: 0.9, side: 0.3 })
  // čelen a zlacená záď
  put(g, rod(0.035, 0.018, 0.62, 0), DARK, 0, 0.72, len / 2 - 0.02, -0.42, 0, 0)
  put(g, box(0.5, 0.06, 0.02), GOLD, 0, 0.72, -len / 2 - 0.13)
  for (const x of [-0.15, 0, 0.15]) put(g, box(0.09, 0.12, 0.02), 0xffd978, x, 0.58, -len / 2 - 0.1)
  // dělové střílny
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const v = mix(0.26, 0.7, i / 4)
    put(g, box(0.02, 0.1, 0.12), 0x1b1512, s * (h.halfAt(v) * 0.93 + 0.012), 0.27, h.zAt(v))
    if (!cannon) put(g, rod(0.03, 0.034, 0.12, 0, 8), 0x3d4147, s * h.halfAt(v) * 0.93, 0.27, h.zAt(v), 0, (s * PI) / 2, 0)
  }
  if (cannon) {
    // jedno obří dělo na přídi
    const kick = anim === 'fight' && t < 0.7 ? -0.16 * pow(1 - t / 0.7, 2) : 0
    const c = joint(g, 0, 0.9, len * 0.33 + kick)
    c.rotation.x = -0.16
    put(c, rod(0.14, 0.11, 0.95, -0.3, 14), 0x4f545b)
    for (const z of [-0.28, 0, 0.3, 0.6]) put(c, rod(0.15, 0.15, 0.05, z, 14), 0xc08a3a)
    put(c, disc(0.075, 0.02, 12), 0x0e0e10, 0, 0, 0.66)
    put(g, box(0.36, 0.16, 0.5), DARK, 0, 0.74, len * 0.33)
    if (anim === 'fight' && t < 0.6) G.blast(joint(c, 0, 0, 0.66), t / 0.6, 2.6)
  } else if (anim === 'fight' && t > 0.1 && t < 0.75)
    for (const s of [-1, 1]) for (const i of [0, 2, 4]) {
      const v = mix(0.26, 0.7, i / 4)
      const b = joint(g, s * (h.halfAt(v) + 0.1), 0.27, h.zAt(v))
      b.rotation.y = (s * PI) / 2
      G.blast(b, clamp((t - 0.1) / 0.65), 1, 4 + i)
    }
  return h
}

function fireShip(g, team, { anim, t }, n) {
  const len = 1.75 + n * 0.3
  const h = hull(g, team, { len, beam: 0.58 + n * 0.08, high: 0.3 + n * 0.03, bow: 0.34 + n * 0.05, stern: 0.3, full: 0.4, color: 0x5c3a24, rake: 0.3, stripe: 1 })
  oars(g, h, { n: 5 + n, from: 0.22, to: 0.7, y: 0.24, t, moving: anim === 'walk', len: 0.55 })
  if (n < 2) lateen(g, team, { z: -0.12, y: 0.24, h: 1.05 + n * 0.12, l: 1.05, side: 0.24 })
  else {
    lateen(g, team, { z: 0.02, y: 0.26, h: 1.2, l: 1.15, side: 0.26 })
    lateen(g, team, { z: -0.66, y: 0.34, h: 0.85, l: 0.7, side: 0.22 })
  }
  // měděný sifon ve tvaru dračí hlavy, kotel a věčný oheň
  const c = joint(g, 0, h.topAt(0.92) + 0.08, len * 0.4)
  const copper = n > 1 ? GOLD : 0xb8743a
  put(c, rod(0.055, 0.05, 0.42, -0.1, 10), copper)
  put(c, ball(0.09, 0.85, 0.85, 1.25), copper, 0, 0.02, 0.36)
  for (const s of [-1, 1]) {
    put(c, cone(0.022, 0.13, 6), copper, s * 0.05, 0.12, 0.28, -0.8, 0, 0)
    put(c, ball(0.018), 0xfff0a0, s * 0.065, 0.06, 0.42)
  }
  put(g, lathe(0, 0, 0.13, 0.02, 0.15, 0.12, 0.11, 0.2, 0, 0.23), copper, 0, h.deckAt(0.7), len * 0.18)
  fire(joint(g, 0, h.deckAt(0.7) + 0.2, len * 0.18), t, 0.75 + n * 0.12, 8)
  smoke(joint(g, 0, h.deckAt(0.7) + 0.2, len * 0.18), t, 0.7)
  if (anim === 'fight') {
    // proud ohně před lodí
    const r = rng(9)
    for (let i = 0; i < 26 + n * 6; i++) {
      const p = (r() + t) % 1
      const s = 0.03 + p * 0.1
      put(c, ball(1), p < 0.35 ? 0xfff0a0 : p < 0.7 ? 0xffab33 : 0xdd5a1c, r.around(0.03 + p * 0.13), r.around(0.03 + p * 0.09) - p * p * 0.22, 0.48 + p * (0.75 + n * 0.12)).scale.set(s, s, s * 1.3)
    }
  }
  return h
}

function demolition(g, team, { anim, t }, n) {
  let h
  if (n === 0) {
    // vor ze svázaných klád
    for (let i = 0; i < 7; i++) put(g, rod(0.062, 0.062, 1.35 - abs(i - 3) * 0.05, -0.68, 9), i % 2 ? 0x7a5433 : 0x6a4b2e, (i - 3) * 0.115, 0.05, 0)
    for (const z of [-0.42, 0.38]) put(g, box(0.84, 0.045, 0.07), PALE, 0, 0.12, z)
    h = { halfAt: () => 0.42, len: 1.35, beam: 0.84 }
    square(g, team, { z: -0.3, y: 0.1, h: 0.95, w: 0.7, sail: 0.52, side: 0.34 })
  } else {
    h = hull(g, team, { len: 1.75 + (n - 1) * 0.35, beam: 0.68 + (n - 1) * 0.1, high: 0.3, bow: 0.18, stern: 0.2, full: 0.55, color: 0x4d3423, deck: 0.1, stripe: 1 })
    square(g, team, { z: -0.35, y: 0.22, h: 1.1 + n * 0.1, w: 0.9, sail: 0.6, side: 0.3 })
  }
  // sudy s prachem do pyramidy, červený pruh a doutnající knot
  const y = n ? 0.2 : 0.14
  const s = n === 2 ? 1.25 : 1.1
  const d = 0.19 * s
  const spots = [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1], [0, 0.5, 1]]
  if (n === 2) spots.push([-0.5, 2], [0.5, 2], [0, 1.5, 1], [0, 1, 2])
  for (const [x, z, up = 0] of spots) barrel(g, x * d, y + up * 0.2 * s, 0.05 + z * d, s, up ? 0x9a4326 : 0x7d5632)
  const fuse = joint(g, 0, y + (n === 2 ? 3 : 2) * 0.2 * s, 0.05 + (n === 2 ? 1 : 0.5) * d)
  put(fuse, cylY(0.009, 0.009, 0.12, 5), CREAM, 0, 0.05, 0, 0.3, 0, 0)
  fire(joint(fuse, 0, 0.1, 0.02), t, 0.4, 5)
  if (anim === 'fight') explosion(g, t, 1 + n * 0.25, y)
  return h
}
/** Výbuch: záblesk, ohnivá koule a dým, trosky do stran. */
function explosion(g, t, s, y) {
  const r = rng(31)
  if (t < 0.1) return
  const k = (t - 0.1) / 0.9
  for (let i = 0; i < 34; i++) {
    const a = r() * 2 * PI
    const e = r(0.1, 1.3)
    const d = (0.15 + pow(k, 0.5) * 0.62) * s * r(0.45, 1)
    const hot = k + r() * 0.4
    put(g, ball(1), hot < 0.4 ? 0xfff0a0 : hot < 0.75 ? 0xffa42e : hot < 0.95 ? 0xd9531a : 0x5a5651, cos(a) * cos(e) * d, y + 0.1 + sin(e) * d * 1.2 + k * 0.1, sin(a) * cos(e) * d).scale.setScalar(s * (0.1 + 0.1 * sin(min(1, k * 1.3) * PI * 0.8)) * r(0.7, 1.2))
  }
  for (let i = 0; i < 16; i++) {
    const a = r() * 2 * PI
    const d = k * r(0.6, 1.15) * s
    put(g, box(0.05, 0.03, 0.22), i % 3 ? DARK : PALE, cos(a) * d, max(0.02, y + 1.6 * k * (1.0 - k) * r(0.5, 1.2) * s), sin(a) * d, r(6), r(6), r(6))
  }
}

/** Loď: `model(g, barva, { anim, t })` ji postaví a vrátí rozměry trupu. */
const ship = (model, { fight, sway = 0.03, extra = {} } = {}) => ({
  anims: { idle: { frames: 4, time: 3 }, walk: { frames: 6, time: 0.9 }, ...(fight && { fight }), ...extra, die: { frames: 6, time: 1.6, once: true } },
  box: BOX.ship,
  reach: 3.3,
  build(team, anim, t, dir) {
    const root = new THREE.Group()
    const g = joint(root)
    const loop = anim === 'die' || (anim === 'fight' && fight?.once) ? 0 : t
    const h = model(g, team, { anim, t })
    const a = loop * 2 * PI
    g.rotation.set((anim === 'walk' ? -0.02 : 0) + sin(a) * sway * 0.5, 0, cos(a) * sway)
    g.position.y = sin(a + 1) * 0.012
    if (anim === 'die') {
      // nabere vodu zádí, nakloní se a zmizí pod hladinou
      const s = pow(t, 1.4)
      g.rotation.set(-s * 0.5, 0, s * 0.55)
      g.position.set(0, -s * h.len * 0.85, -s * 0.15)
    }
    foam(root, h, loop, anim === 'walk')
    return finish(root, dir)
  },
})

const shot = (time) => ({ frames: 6, time, hit: 0.15 })
const spray = { frames: 4, time: 0.4 }
const boom = { frames: 8, time: 0.8, once: true, hit: 0.1 }
export const SHIPS = {
  fishingShip: ship(fishing, { extra: { fish: { frames: 6, time: 2 } } }),
  transportShip: ship(transport),
  galley: ship((g, c, o) => galley(g, c, o, 0), { fight: shot(1.5) }),
  warGalley: ship((g, c, o) => galley(g, c, o, 1), { fight: shot(1.5) }),
  galleon: ship((g, c, o) => galleon(g, c, o, false), { fight: shot(1.5), sway: 0.022 }),
  cannonGalleon: ship((g, c, o) => galleon(g, c, o, true), { fight: { frames: 6, time: 2, hit: 0 }, sway: 0.022 }),
  fireGalley: ship((g, c, o) => fireShip(g, c, o, 0), { fight: spray }),
  fireShip: ship((g, c, o) => fireShip(g, c, o, 1), { fight: spray }),
  fastFireShip: ship((g, c, o) => fireShip(g, c, o, 2), { fight: spray }),
  demolitionRaft: ship((g, c, o) => demolition(g, c, o, 0), { fight: boom }),
  demolitionShip: ship((g, c, o) => demolition(g, c, o, 1), { fight: boom }),
  heavyDemolitionShip: ship((g, c, o) => demolition(g, c, o, 2), { fight: boom }),
}
