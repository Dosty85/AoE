import * as THREE from 'three'
import { Kit } from './kit.js'
import { RES, rng, shoot } from './studio.js'
import { ball, cylY, finish, joint, kit, mix, PI, put, sheet, sin, cos, max } from './units/rig.js'

// Co přinese příroda: vrak na břehu, meteorit a kráter po něm, ohniště žoldáka.

const [OAK, DARK, PALE, SAIL] = [0x96693f, 0x4a3120, 0xb48a58, 0xe6dcc2]
const { pow } = Math

const LEN = 3.1
const HALF = 0.56
const N = 20 // žeber na délku
const ROWS = 7

const width = (u) => HALF * (u < 0.45 ? mix(0.55, 1, pow(sin((u / 0.45) * PI * 0.5), 0.8)) : pow(max(0, cos(((u - 0.45) / 0.55) * PI * 0.5)), 0.7))
const height = (u) => 0.72 + (u < 0.35 ? 0.42 * pow(1 - u / 0.35, 1.6) : 0.4 * pow((u - 0.35) / 0.65, 2.4))
/** Bod na boku: `u` od zádi k přídi, `v` od kýlu k zábradlí. */
const side = (s, u, v) => [s * width(u) * pow(sin(v * PI * 0.5), 0.55), height(u) * pow(v, 1.15), (u - 0.5) * LEN + (u > 0.5 ? 0.3 * pow((u - 0.5) * 2, 3) * v : 0)]

/** Prorezaná loď položená na bok: v boku díra, kterou jsou vidět žebra, zlomený stěžeň a cár plachty. */
export function wreck() {
  const g = new THREE.Group()
  const hull = joint(g, 0, 0.0, 0)
  hull.rotation.set(-0.1, 0, 0.42)
  const r = rng(41)
  // čím blíž k díře, tím spíš prkno chybí, a u zábradlí je okraj ulámaný
  const torn = (s, i, j) => {
    const hole = Math.hypot((i - 9) / 4.6, (j - 4.6) / 2.6)
    return (s < 0 && hole + r.around(0.22) < 1) || (j === ROWS - 1 && r() < 0.34)
  }
  const wood = [OAK, 0x835a37, 0xa3764a, 0x8c6340]
  for (const s of [-1, 1])
    sheet(hull, N, ROWS, (i, j) => side(s, i / N, j / ROWS), (i, j) => (torn(s, i, j) ? null : j === ROWS - 2 ? DARK : wood[(j + (i >> 2)) % 4]), { amount: 0.16, seed: 9 + s })
  // zrcadlo zádi
  sheet(hull, 1, ROWS, (i, j) => side(i ? 1 : -1, 0, j / ROWS), (_, j) => wood[j % 4], { amount: 0.16, seed: 4 })
  kit(hull, 12, (k) => {
    for (let i = 1; i < N; i += 2)
      for (const s of [-1, 1])
        for (let j = 0; j < 6; j++) {
          const [a, b] = [side(s, i / N, j / 6), side(s, i / N, (j + 1) / 6)]
          k.beam(a[0] * 0.95, a[1] + 0.01, a[2], b[0] * 0.95, b[1] + (j === 5 ? 0.09 * r() : 0), b[2], 0.06, PALE, { vary: 0.12 })
        }
    // zbytky paluby, příčné trámy a příďový vaz
    for (const u of [0.12, 0.24, 0.62, 0.74, 0.84]) k.beam(-width(u) * 0.95, height(u) * 0.8, (u - 0.5) * LEN, width(u) * 0.95, height(u) * 0.8, (u - 0.5) * LEN, 0.07, DARK)
    for (let i = 0; i < 9; i++) k.add('box', (i / 8 - 0.5) * 0.72, 0.8, -1.2 + r.around(0.05), 0.075, 0.03, 0.62 + r.around(0.14), r.pick([OAK, PALE, 0x86684a]), { vary: 0.14 })
    for (let i = 0; i < 6; i++) k.add('box', (i / 5 - 0.5) * 0.46, 0.76, 0.86 + r.around(0.05), 0.075, 0.03, 0.42 + r.around(0.12), r.pick([OAK, PALE]), { vary: 0.14 })
    const tip = side(1, 1, 1)
    k.beam(0, 0, LEN * 0.46, 0, tip[1] + 0.16, tip[2] + 0.05, 0.1, DARK)
    k.beam(0, tip[1] - 0.05, tip[2] - 0.1, 0, tip[1] + 0.3, tip[2] + 0.62, 0.06, PALE)
  })
  // pahýl stěžně a spadlá ráhna s plachtou
  put(hull, cylY(0.06, 0.07, 1.15, 9), PALE, 0, 0.95, 0.1, 0.05, 0, 0.04)
  kit(hull, 15, (k) => { for (let i = 0; i < 5; i++) k.beam(r.around(0.03), 1.48, 0.12 + r.around(0.03), r.around(0.07), 1.62 + r(0.12), 0.14 + r.around(0.07), 0.028, 0xc9a673) })
  const yard = joint(hull, -0.1, 1.32, 0.2)
  yard.rotation.set(0, PI / 2 + 0.12, -0.42)
  put(yard, cylY(0.028, 0.035, 1.5, 7), DARK, 0, 0, 0, 0, 0, PI / 2)
  sheet(yard, 9, 7, (i, j) => [(i / 9 - 0.5) * 1.3, -0.03 - (j / 7) * (0.62 + 0.18 * sin(i * 1.9)), sin(i * 0.8) * 0.07 + (j / 7) * 0.12], (i, j) => ((j > 4 && (i * 7 + j * 3) % 5 < 2) || (i === 3 && j > 2) ? null : i % 3 === 1 ? 0xa8503c : SAIL), { amount: 0.08, seed: 22 })
  // prkna, sud a bedna kolem
  kit(g, 19, (k) => {
    for (let i = 0; i < 12; i++) k.add('box', -0.75 + r.around(0.5), 0.03, r.around(1.5), 0.08, 0.03, 0.4 + r(0.35), r.pick([OAK, PALE, DARK]), { rot: [r.around(0.12), r(6), r.around(0.1)], vary: 0.14 })
  })
  for (const [x, z, a] of [[-0.98, 0.55, 0.5], [0.85, -0.95, 1.9]]) {
    const keg = joint(g, x, 0.15, z)
    keg.rotation.set(PI / 2, 0, a)
    put(keg, cylY(0.13, 0.13, 0.34, 12), OAK)
    put(keg, ball(0.155, 1, 0.8, 1), 0x8a6643)
    for (const y of [-0.12, 0.12]) put(keg, cylY(0.142, 0.142, 0.03, 12), 0x3f4347, 0, y, 0)
  }
  return finish(g, 6, 0.84)
}

/** Padající kus skály se žhavými žilami zlata. */
export function meteor() {
  const k = new Kit(77)
  const { r } = k
  for (let i = 0; i < 160; i++) {
    const [a, y] = [r(PI * 2), r(-1, 1)]
    const q = Math.sqrt(1 - y * y) * 0.2
    const s = r(0.08, 0.15)
    k.add('stone', cos(a) * q, 0.3 + y * 0.2, sin(a) * q, s, s, s, r.pick([0x6b5040, 0x7d5c44, 0x544034]), { rot: [r(3), r(3), r(3)], vary: 0.14 })
  }
  for (let i = 0; i < 90; i++) {
    const [a, y] = [r(PI * 2), r(-1, 1)]
    const q = Math.sqrt(1 - y * y) * 0.27
    const s = r(0.02, 0.055)
    k.add(i % 2 ? 'glow' : 'stone', cos(a) * q, 0.3 + y * 0.27, sin(a) * q, s, s, s, r.pick([0xffb01e, 0xffd75a, 0xff7a18]), { rot: [r(3), r(3), r(3)], vary: 0.06 })
  }
  return k.build()
}

/** Ohniště: kruh kamenů, zkřížená polena a kláda na sezení. Plamen kreslí hra. */
export function campfire() {
  const g = new THREE.Group()
  kit(g, 71, (k) => {
    const { r } = k
    for (let i = 0; i < 10; i++) {
      const [a, s] = [(i / 10) * PI * 2, r(0.08, 0.12)]
      k.add('stone', cos(a) * 0.21, 0.035, sin(a) * 0.21, s, s * 0.8, s, r.pick([0x9a958a, 0x7f7a70, 0xb0a99b]), { rot: [r(3), r(3), r(3)], vary: 0.12 })
    }
    for (let i = 0; i < 14; i++) k.add('stone', r.around(0.13), 0.015, r.around(0.13), 0.06, 0.03, 0.06, i % 3 ? 0x2c2520 : 0xd8622a, { rot: [r(3), r(3), r(3)] })
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 + 0.3
      k.beam(cos(a) * 0.17, 0.03, sin(a) * 0.17, -cos(a) * 0.03, 0.2, -sin(a) * 0.03, 0.05, i % 2 ? DARK : 0x6a4a2e)
    }
  })
  const seat = joint(g, -0.36, 0.07, 0.2)
  seat.rotation.set(PI / 2, 0, 0.7)
  put(seat, cylY(0.07, 0.075, 0.5, 9), 0x7a5636)
  for (const s of [-1, 1]) put(seat, cylY(0.055, 0.055, 0.012, 9), PALE, 0, s * 0.25, 0)
  return finish(g, 0)
}

const EDGE = 96 // px od středu ke kraji kráteru

/** Spálená zem pod ložiskem s hroudami kolem. Kreslí se rovnou do obrázku, měkký okraj model neumí. */
export function crater() {
  const canvas = document.createElement('canvas')
  canvas.width = EDGE * 2 * RES
  canvas.height = EDGE * RES
  const c = canvas.getContext('2d')
  const r = rng(31)
  c.save()
  c.scale(RES, RES / 2)
  const spot = (x, y, size, color, alpha) => {
    const s = c.createRadialGradient(x, y, 0, x, y, size)
    s.addColorStop(0, `rgba(${color},${alpha})`)
    for (let i = 1; i <= 8; i++) s.addColorStop(i / 8, `rgba(${color},${alpha * cos((i / 8) * PI * 0.5) ** 2})`) // do ztracena
    c.fillStyle = s
    c.fillRect(0, 0, EDGE * 2, EDGE * 2)
  }
  spot(EDGE, EDGE, EDGE * 0.9, '52,36,24', 1)
  for (let i = 0; i < 26; i++) {
    const [a, q] = [r(PI * 2), r(0.2, 0.62) * EDGE]
    spot(EDGE + cos(a) * q, EDGE + sin(a) * q, r(9, 26), i % 3 ? '30,20,14' : '104,74,46', 0.5)
  }
  c.restore()
  const k = new Kit(32)
  for (let i = 0; i < 130; i++) {
    const [a, q, s] = [r(PI * 2), 0.5 + r.around(0.17), r(0.025, 0.085)]
    k.add('stone', cos(a) * q, s * 0.25, sin(a) * q, s, s * 0.8, s, r.pick([0x5a4230, 0x74573c, 0x463428, 0x8a6a48]), { rot: [r(3), r(3), r(3)], vary: 0.1 })
  }
  const box = { x0: -EDGE, x1: EDGE, y0: -EDGE / 2, y1: EDGE / 2 }
  c.drawImage(shoot(k.build(), box, { reach: 1 }).canvas, 0, 0)
  return { canvas, anchorX: EDGE * RES, anchorY: (EDGE / 2) * RES }
}
