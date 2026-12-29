import { rng } from '../studio.js'
import { ball, box, cloth, cone, coneZ, cylY, disc, joint, lathe, limb, loft, PI, plate, put, ring, ringY, rod, sin, cos, skeleton } from './rig.js'

// Oblečení, zbroj a zbraně. Zbraň leží podél +z od dlaně, ostří na −y.

export const SKIN = 0xd9a273
export const TAN = 0xb07a4c
export const [MAIL, STEEL, IRON, GOLD, WOOD, LEATHER, CREAM] = [0x858b94, 0xbcc4cd, 0x5f656c, 0xd8ab3e, 0x8a6238, 0x5a3b22, 0xe9dcb2]

// ---- tělo ----

/** Holé tělo s rukávy, nohavicemi a botami. */
export function human({ skin = SKIN, sleeve = 0xe0d2ae, trousers = 0x6d5438, boots = 0x46301f, bare = false, bulk = 1, greaves } = {}) {
  const b = skeleton()
  for (const a of [b.R, b.L]) {
    put(a.shoulder, ball(0.052 * bulk), sleeve)
    put(a.shoulder, limb(0.05 * bulk, 0.041 * bulk, 0.165), sleeve)
    put(a.elbow, ball(0.041 * bulk), sleeve)
    put(a.elbow, limb(0.04 * bulk, 0.03 * bulk, 0.15), sleeve)
    put(a.hand, ball(0.036), skin, 0, -0.012, 0)
  }
  for (const l of [b.RL, b.LL]) {
    put(l.hip, limb(0.066 * bulk, 0.05 * bulk, 0.22), trousers)
    put(l.knee, ball(0.05 * bulk), bare ? skin : trousers)
    put(l.knee, limb(0.049 * bulk, 0.034 * bulk, 0.2), bare ? skin : trousers)
    if (!bare) put(l.knee, limb(0.054 * bulk, 0.045 * bulk, 0.12), greaves ?? boots, 0, -0.085, 0)
    if (greaves) put(l.knee, ball(0.052, 1, 0.9, 1.1), greaves, 0, 0.01, 0.01)
    put(l.foot, ball(0.047, 0.9, 0.62, 1.75), greaves ?? boots, 0, -0.022, 0.03)
  }
  put(b.head, limb(0.036, 0.04, 0.05), skin, 0, 0.03, 0)
  put(b.head, ball(0.072, 0.92, 1.1, 1), skin, 0, 0.085, 0.004)
  put(b.head, ball(0.016), skin, 0, 0.082, 0.078)
  return b
}

const TUNIC = [0.14, -0.1, 0.115, 0.0, 0.108, 0.04, 0.122, 0.16, 0.13, 0.26, 0.1, 0.325, 0.045, 0.35]

/** Tunika nebo prošívanice, `hem` = jak nízko sahá. */
export function tunic(b, color, { hem = -0.19, flare = 0.155, amount = 0.07, fit = 0.8, grow = 1, seed = 3 } = {}) {
  const s = cloth(b.spine, lathe(flare, hem, ...TUNIC), color, amount, seed)
  s.scale.set(grow, 1, fit * grow)
  return s
}
export function belt(b, { color = 0x4a3018, buckle = 0xc9a24a, r = 0.114, fit = 0.84 } = {}) {
  put(b.spine, ringY(r, 0.014), color, 0, 0.02, 0).scale.z = fit
  put(b.spine, box(0.036, 0.036, 0.02), buckle, 0, 0.02, r * fit + 0.004)
}
/** Kroužková košile a přes ni varkoč v barvě hráče. */
export function surcoat(b, team, { hem = -0.21, cross = CREAM, mail = MAIL } = {}) {
  cloth(b.spine, lathe(0.15, -0.15, 0.135, -0.06, 0.12, 0.02, 0.13, 0.16, 0.142, 0.26, 0.11, 0.33, 0.05, 0.36), mail, 0.3, 8).scale.z = 0.82
  cloth(b.spine, lathe(0.158, hem, 0.14, -0.08, 0.126, 0.02, 0.136, 0.16, 0.139, 0.25, 0.1, 0.32), team, 0.05, 9).scale.set(0.95, 1, 0.87)
  if (cross)
    for (const z of [0.12, -0.12]) {
      put(b.spine, box(0.026, 0.17, 0.008), cross, 0, 0.17, z)
      put(b.spine, box(0.1, 0.026, 0.008), cross, 0, 0.19, z)
    }
  belt(b, { r: 0.128, color: 0x3d2817, fit: 0.88 })
}
/** Plátový kyrys, pod ním sukně v barvě hráče. */
export function cuirass(b, team, { steel = STEEL, trim, hem = -0.2 } = {}) {
  cloth(b.spine, lathe(0.165, hem, 0.145, -0.08, 0.12, 0.02), team, 0.05, 11).scale.z = 0.86
  put(b.spine, lathe(0.142, -0.06, 0.12, 0.02, 0.126, 0.08, 0.15, 0.2, 0.145, 0.28, 0.1, 0.33, 0.045, 0.35), steel).scale.z = 0.88
  belt(b, { r: 0.124, color: trim ?? 0x3d2817, fit: 0.88 })
  if (trim) put(b.spine, box(0.018, 0.2, 0.012), trim, 0, 0.17, 0.128)
}
/** Šupiny nebo lamely v řadách. */
export function scales(b, color, { hem = -0.16, rows = 7, trim } = {}) {
  for (let i = 0; i < rows; i++) {
    const y = hem + ((0.33 - hem) * i) / rows
    const r = y < 0 ? 0.13 - y * 0.14 : 0.125 + 0.022 * sin((y / 0.33) * PI)
    cloth(b.spine, lathe(r + 0.012, y, r, y + 0.075), trim && i % 2 ? trim : color, 0.22, 20 + i).scale.z = 0.85
  }
}
export function pauldrons(b, color, r = 0.07) {
  for (const a of [b.R, b.L]) {
    put(a.shoulder, ball(r, 1.05, 0.8, 1.1), color, 0, 0.012, 0)
    put(a.shoulder, limb(r * 0.88, r * 0.72, 0.06), color, 0, -0.01, 0)
  }
}
export function vambraces(b, color) {
  for (const a of [b.R, b.L]) {
    put(a.elbow, ball(0.047), color)
    put(a.elbow, limb(0.046, 0.037, 0.12), color, 0, -0.02, 0)
  }
}
/** Plášť na zádech. */
export function cape(b, color, { len = 0.62, wide = 0.15, amount = 0.07 } = {}) {
  const c = loft(b.spine, [[0.33, -0.05, wide * 0.55, 0.03], [0.24, -0.105, wide * 0.95, 0.028], [0.0, -0.14, wide * 1.05, 0.03], [0.33 - len, -0.2, wide * 1.3, 0.035]], color, { amount, seed: 14 })
  return c
}
export function quiver(b, { color = LEATHER, fletch = 0xe8e2d0, x = -0.07 } = {}) {
  const q = joint(b.spine, x, 0.2, -0.135)
  q.rotation.z = -0.35 * Math.sign(-x)
  put(q, cylY(0.042, 0.034, 0.26), color)
  put(q, ringY(0.042, 0.007), GOLD, 0, 0.12, 0)
  const r = rng(5)
  for (let i = 0; i < 6; i++) {
    const [ax, az] = [r.around(0.022), r.around(0.022)]
    put(q, cylY(0.004, 0.004, 0.1, 5), WOOD, ax, 0.15, az)
    put(q, box(0.02, 0.05, 0.006), fletch, ax, 0.19, az, 0, r(3), 0)
  }
}
export function pouch(b, x = 0.1) {
  put(b.spine, box(0.055, 0.06, 0.035), 0x6b4524, x, -0.02, 0.055)
}

// ---- hlava ----

export function hair(b, color = 0x5a371d, { beard = true, long = false } = {}) {
  put(b.head, ball(0.072, 0.98, 1.0, 1), color, 0, 0.1, -0.014)
  if (beard) put(b.head, ball(0.05, 1.05, 0.95, 0.85), color, 0, 0.04, 0.036)
  if (long) put(b.head, ball(0.066, 1, 1.5, 0.7), color, 0, 0.035, -0.04)
}
export function strawHat(b, band) {
  cloth(b.head, lathe(0.168, 0.118, 0.155, 0.126, 0.085, 0.142, 0.078, 0.19, 0.05, 0.215, 0, 0.22), 0xd4b464, 0.16, 5)
  put(b.head, ringY(0.083, 0.011), band, 0, 0.148, 0)
}
export function kerchief(b, color) {
  put(b.head, ball(0.08, 0.98, 1.02, 1.02), color, 0, 0.1, -0.014)
  put(b.head, coneZ(0.05, 0.11), color, 0, 0.05, -0.085, 0.5, PI, 0)
}
export function cap(b, color, trim = LEATHER) {
  put(b.head, lathe(0.083, 0.1, 0.08, 0.14, 0.055, 0.18, 0, 0.195), color)
  put(b.head, ringY(0.082, 0.011), trim, 0, 0.108, 0)
}
/** Kukla se špičkou dozadu a límcem. */
export function hood(b, color) {
  cloth(b.spine, lathe(0.15, 0.24, 0.13, 0.3, 0.075, 0.36, 0.06, 0.38), color, 0.07, 12).scale.z = 0.9
  put(b.head, ball(0.086, 0.98, 1.1, 1.0), color, 0, 0.098, -0.018)
  put(b.head, ball(0.064, 0.92, 1.05, 0.9), SKIN, 0, 0.085, 0.032)
  put(b.head, ball(0.014), SKIN, 0, 0.08, 0.092)
  put(b.head, coneZ(0.055, 0.17, 8), color, 0, 0.1, -0.13, -0.35, PI, 0)
}
export function coif(b, color = MAIL) {
  cloth(b.head, lathe(0.112, -0.04, 0.088, 0.03, 0.08, 0.1, 0.05, 0.16, 0, 0.17), color, 0.3, 10)
  put(b.head, ball(0.06, 0.92, 1.05, 1), SKIN, 0, 0.08, 0.03)
}
/** Kuželová helma s nánosníkem. */
export function nasalHelm(b, { steel = STEEL, trim = GOLD, tall = 0 } = {}) {
  coif(b)
  put(b.head, lathe(0.09, 0.1, 0.087, 0.135, 0.07, 0.18 + tall * 0.4, 0.035, 0.22 + tall * 0.8, 0, 0.24 + tall), steel)
  put(b.head, ringY(0.089, 0.01), trim, 0, 0.106, 0)
  put(b.head, box(0.018, 0.075, 0.012), steel, 0, 0.082, 0.09)
}
/** Železný klobouk. */
export function kettleHat(b, { steel = STEEL, band } = {}) {
  coif(b)
  put(b.head, lathe(0.142, 0.098, 0.135, 0.112, 0.088, 0.132, 0.08, 0.18, 0.045, 0.215, 0, 0.225), steel)
  if (band) put(b.head, ringY(0.088, 0.012), band, 0, 0.14, 0)
}
/** Kbelcová nebo uzavřená helma. */
export function greatHelm(b, { steel = STEEL, trim = GOLD, plume, crest } = {}) {
  cloth(b.spine, lathe(0.13, 0.27, 0.09, 0.34, 0.08, 0.38), MAIL, 0.3, 10)
  put(b.head, lathe(0.08, -0.01, 0.09, 0.05, 0.091, 0.15, 0.075, 0.185, 0, 0.2), steel)
  put(b.head, box(0.13, 0.014, 0.06), 0x17181a, 0, 0.105, 0.063)
  put(b.head, box(0.016, 0.16, 0.012), trim, 0, 0.09, 0.09)
  put(b.head, box(0.14, 0.012, 0.05), trim, 0, 0.128, 0.068)
  if (plume) plumes(b.head, plume, 0.19, -0.02)
  if (crest) for (const s of [-1, 1]) put(b.head, limb(0.012, 0.02, 0.11), crest, s * 0.07, 0.29, 0, 0, 0, s * 0.5)
}
/** Chochol dozadu. */
export function plumes(parent, color, y = 0.2, z = 0, size = 1) {
  const p = joint(parent, 0, y, z)
  p.scale.setScalar(size)
  loft(p, [[-0.01, 0.0, 0.014, 0.014], [0.07, -0.01, 0.028, 0.03], [0.12, -0.06, 0.034, 0.036], [0.1, -0.13, 0.03, 0.032], [0.03, -0.17, 0.016, 0.018], [-0.03, -0.18, 0.004, 0.004]], color, { amount: 0.12, seed: 21, seg: 8 })
}
export function turban(b, color = 0xeee6d2, { spike, wrap = color } = {}) {
  put(b.head, ball(0.05, 1.05, 1.0, 0.85), 0x2e2018, 0, 0.036, 0.036)
  for (const [y, r, t, z] of [[0.118, 0.07, 0.034, 0.05], [0.145, 0.066, 0.036, -0.08], [0.17, 0.046, 0.034, 0.04]]) put(b.head, ringY(r, t), y > 0.13 && y < 0.15 ? wrap : color, 0, y, 0, z, 0, z)
  put(b.head, ball(0.05), color, 0, 0.18, 0)
  if (spike) {
    put(b.head, cone(0.045, 0.12), spike, 0, 0.24, 0)
    put(b.head, ball(0.012), GOLD, 0, 0.3, 0)
  }
  put(b.head, box(0.1, 0.17, 0.02), color, 0, 0.01, -0.082, 0.12, 0, 0)
}
/** Kožešinová čapka se špičkou. */
export function furHat(b, color, { fur = 0x5b4028, tall = 0.1, spike } = {}) {
  put(b.head, cone(0.078, 0.1 + tall), color, 0, 0.17 + tall / 2, 0)
  cloth(b.head, ringY(0.076, 0.03), fur, 0.3, 17, 0, 0.12, 0)
  if (spike) put(b.head, cylY(0.004, 0.004, 0.08, 5), spike, 0, 0.26 + tall, 0)
}
/** Čelenka z per, `n` per do vějíře. */
export function feathers(parent, colors, { n = 9, len = 0.26, spread = 2.4, y = 0.13, z = -0.02, tilt = -0.25, wide = 0.034 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = ((i / (n - 1)) * 2 - 1) * (spread / 2)
    const f = joint(parent, sin(a) * 0.055, y + cos(a) * 0.03, z)
    f.rotation.set(tilt, 0, -a)
    const l = len * (0.78 + 0.22 * cos(a))
    put(f, ball(1, wide / 2, l / 2, 0.008), colors[i % colors.length], 0, l / 2, 0)
    put(f, ball(1, wide * 0.42, l * 0.13, 0.01), CREAM, 0, l * 0.9, 0)
  }
}

// ---- štíty (kloub `b.shield`, líc +z) ----

const onArm = (b) => (b.shield = joint(b.L.elbow, 0.0, -0.1, 0.0))
export function roundShield(b, team, { r = 0.165, rim = IRON, boss = STEEL, mark = 'cross', d = 0.05 } = {}) {
  const s = onArm(b)
  put(s, disc(r, 0.022), rim, 0, 0, d)
  put(s, disc(r * 0.89, 0.026), team, 0, 0, d + 0.004)
  if (mark === 'cross') for (const [w, h] of [[2, 0.2], [0.2, 2]]) put(s, box(r * w * 0.88, r * h, 0.03), CREAM, 0, 0, d + 0.004)
  if (mark === 'ring') put(s, ring(r * 0.55, 0.012), GOLD, 0, 0, d + 0.018)
  if (mark === 'quarter') for (const k of [1, -1]) put(s, box(r * 0.84, r * 0.84, 0.03), CREAM, k * r * 0.31, k * r * 0.31, d + 0.003).scale.set(0.72, 0.72, 1)
  put(s, ball(0.045, 1, 1, 0.7), boss, 0, 0, d + 0.02)
}
const HEATER = [-0.14, 0.17, 0.14, 0.17, 0.142, 0.05, 0.11, -0.08, 0.06, -0.17, 0, -0.225, -0.06, -0.17, -0.11, -0.08, -0.142, 0.05]
const KITE = [-0.09, 0.2, 0, 0.235, 0.09, 0.2, 0.135, 0.12, 0.13, 0.0, 0.085, -0.17, 0, -0.34, -0.085, -0.17, -0.13, 0.0, -0.135, 0.12]
export function heaterShield(b, team, { rim = STEEL, mark = CREAM, kite = false, size = 1, d = 0.05 } = {}) {
  const s = onArm(b)
  s.scale.setScalar(size)
  const shape = kite ? KITE : HEATER
  put(s, plate(0.02, ...shape), rim, 0, 0, d)
  put(s, plate(0.026, ...shape), team, 0, 0, d + 0.004).scale.set(0.87, 0.87, 1)
  put(s, box(0.034, kite ? 0.38 : 0.28, 0.03), mark, 0, kite ? -0.03 : 0, d + 0.005)
  put(s, box(0.2, 0.034, 0.03), mark, 0, 0.07, d + 0.005)
}

// ---- zbraně, `h` je kloub dlaně ----

const steelZ = (h, len, w, color = 0xdfe5ea) => {
  put(h, box(0.012, w, len), color, 0, 0, 0.06 + len / 2)
  put(h, coneZ(w * 0.62, w * 1.8, 4), color, 0, 0, 0.06 + len + w * 0.85, 0, 0, PI / 4).scale.x = 0.4
}
export function sword(h, { len = 0.38, w = 0.034, hilt = GOLD, grip = 0.1 } = {}) {
  steelZ(h, len, w)
  put(h, box(0.022, 0.13 + len * 0.04, 0.022), hilt, 0, 0, 0.055)
  put(h, rod(0.013, 0.013, grip, 0.05 - grip), 0x3d2817)
  put(h, ball(0.021), hilt, 0, 0, 0.045 - grip)
}
export function sabre(h, { len = 0.4, hilt = GOLD, w = 0.032 } = {}) {
  const n = 7
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n
    put(h, box(0.012, w * (1.15 - u * 0.5), len / n + 0.014), 0xdfe5ea, 0, u * u * len * 0.24, 0.05 + u * len, -u * 0.48, 0, 0)
  }
  put(h, box(0.02, 0.09, 0.02), hilt, 0, 0, 0.045)
  put(h, rod(0.013, 0.013, 0.09, -0.045), 0x3d2817)
}
export function shaft(h, len, back, { r = 0.013, color = WOOD } = {}) {
  put(h, rod(r, r, len, -back), color)
}
/** Kopí: list nebo bodec, praporek v barvě hráče. */
export function spear(h, { len = 1.1, back = 0.45, head = 0.13, r = 0.014, pennon, color } = {}) {
  shaft(h, len, back, { r, color })
  const z = len - back
  put(h, coneZ(0.034, head, 4), 0xdfe5ea, 0, 0, z + head / 2 + 0.012).scale.x = 0.5
  put(h, coneZ(0.034, 0.045, 4), 0xdfe5ea, 0, 0, z, PI, 0, 0).scale.x = 0.5
  put(h, rod(r * 1.5, r * 1.5, 0.05, z - 0.05), IRON)
  if (pennon) put(h, plate(0.008, 0, 0, -0.02, 0.15, -0.075, 0.105, -0.13, 0.15, -0.13, 0), pennon, 0, 0, z - 0.02, 0, PI / 2, 0)
}
const AXE = [0, -0.022, 0.05, -0.028, 0.1, -0.085, 0.125, -0.03, 0.125, 0.04, 0.1, 0.08, 0.05, 0.026, 0, 0.022]
/** Hlavice sekery na vzdálenosti z, ostří na −y. */
export const axeHead = (h, z, s = 1, color = 0xc8ced5) => {
  put(h, plate(0.022, ...AXE), color, 0, 0, z, 0, PI / 2, -PI / 2).scale.set(s, s, 1)
  put(h, box(0.034, 0.044, 0.05), IRON, 0, 0, z)
}
export function axe(h, { len = 0.46, s = 1, both = false, back = 0.1 } = {}) {
  shaft(h, len, back)
  axeHead(h, len - back - 0.04, s)
  if (both) put(h, plate(0.02, ...AXE), 0xc8ced5, 0, 0, len - back - 0.04, 0, PI / 2, PI / 2).scale.set(-s, s, 1)
}
export function halberd(h, { len = 1.35, back = 0.5 } = {}) {
  spear(h, { len, back, head: 0.2 })
  axeHead(h, len - back - 0.07, 1.45)
  put(h, cone(0.028, 0.13, 4), 0xc8ced5, 0, 0.075, len - back - 0.07)
}
export function mace(h, { len = 0.36, color = STEEL } = {}) {
  shaft(h, len, 0.08, { color: 0x4a3220 })
  put(h, ball(0.045), color, 0, 0, len - 0.08)
  for (let i = 0; i < 6; i++) put(h, box(0.012, 0.13, 0.05), color, 0, 0, len - 0.08, 0, 0, (i * PI) / 6)
}
/** Dřevěný meč s obsidiánovými zuby. */
export function macuahuitl(h, { len = 0.42 } = {}) {
  put(h, box(0.024, 0.066, len), 0x9a6b3a, 0, 0, 0.06 + len / 2)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put(h, box(0.012, 0.034, len / 7), 0x23262b, 0, s * 0.045, 0.09 + ((i + 0.3) * len) / 6)
  put(h, rod(0.015, 0.015, 0.12, -0.05), 0x6b4524)
}
export function hammer(h, { len = 0.4, s = 1 } = {}) {
  shaft(h, len, 0.1)
  put(h, box(0.06 * s, 0.13 * s, 0.065 * s), IRON, 0, 0, len - 0.12)
}

/** Luk v levé ruce: střílí podél +z, drží se uprostřed. `draw` 0–1 natáhne tětivu. */
export function bow(h, { size = 0.62, draw = 0, color = 0x7d4f28, curl = 0.0, arrow = false, tips } = {}) {
  const n = 8
  const pt = (u) => {
    const a = Math.abs(u)
    // prohnutí dozadu, u reflexního luku se konce stočí dopředu
    return [u * (size / 2) * (1 - draw * 0.13), -(a * a) * size * (0.17 + draw * 0.17) + curl * Math.pow(a, 5) * size * 0.3]
  }
  for (let i = -n; i < n; i++) {
    const [[y0, z0], [y1, z1]] = [pt(i / n), pt((i + 1) / n)]
    const len = Math.hypot(y1 - y0, z1 - z0)
    put(h, box(0.017, len * 1.12, 0.026 - Math.abs(i + 0.5) * 0.0014), color, 0, (y0 + y1) / 2, (z0 + z1) / 2, Math.atan2(z1 - z0, y1 - y0), 0, 0)
  }
  const nock = [0, pt(1)[1] - draw * 0.24]
  for (const s of [-1, 1]) {
    const [y, z] = pt(s)
    const len = Math.hypot(y, nock[1] - z)
    put(h, box(0.005, len, 0.005), 0xe8e2d0, 0, y / 2, (z + nock[1]) / 2, Math.atan2(z - nock[1], y), 0, 0)
    if (tips) put(h, ball(0.016), tips, 0, y, z)
  }
  if (arrow) {
    put(h, rod(0.006, 0.006, 0.4, nock[1]), 0xc9a56c)
    put(h, coneZ(0.015, 0.045, 4), 0xdfe5ea, 0, 0, nock[1] + 0.42)
    put(h, box(0.03, 0.006, 0.06), 0xe8e2d0, 0, 0, nock[1] + 0.04)
    put(h, box(0.006, 0.03, 0.06), 0xe8e2d0, 0, 0, nock[1] + 0.04)
  }
}
/** Kuše: pažba podél z, lučiště napříč. `draw` 1 = natažená. */
export function crossbow(h, { size = 0.46, draw = 1, steel = false, bolt = draw > 0.9 } = {}) {
  put(h, box(0.036, 0.05, 0.42), 0x7a4e2a, 0, 0, 0.1)
  put(h, box(0.042, 0.075, 0.12), 0x6a4122, 0, -0.012, -0.12)
  const n = 6
  const pt = (u) => [(u * size) / 2, 0.29 - u * u * size * (0.12 + draw * 0.12)]
  for (let i = -n; i < n; i++) {
    const [[x0, z0], [x1, z1]] = [pt(i / n), pt((i + 1) / n)]
    put(h, box(Math.hypot(x1 - x0, z1 - z0) * 1.12, 0.03, 0.022), steel ? STEEL : 0x4a2f1a, (x0 + x1) / 2, 0.02, (z0 + z1) / 2, 0, -Math.atan2(z1 - z0, x1 - x0), 0)
  }
  const nz = 0.24 - draw * 0.17
  for (const s of [-1, 1]) {
    const [x, z] = pt(s)
    put(h, box(Math.hypot(x, z - nz), 0.006, 0.006), 0xe8e2d0, x / 2, 0.034, (z + nz) / 2, 0, -Math.atan2(z - nz, x), 0)
  }
  put(h, ring(0.032, 0.007), IRON, 0, 0, 0.34)
  if (bolt) {
    put(h, rod(0.008, 0.008, 0.24, nz), 0xc9a56c, 0, 0.036, 0)
    put(h, coneZ(0.018, 0.05, 4), 0xdfe5ea, 0, 0.036, nz + 0.26)
  }
}
/** Oštěp pro hod, `back` je délka za rukou. */
export function javelin(h, { len = 0.72, back = 0.3 } = {}) {
  shaft(h, len, back, { r: 0.01 })
  put(h, coneZ(0.024, 0.1, 4), 0xdfe5ea, 0, 0, len - back + 0.045).scale.x = 0.6
}
/** Výšleh a oblak dýmu z ústí, `t` 0–1. */
export function blast(parent, t, s = 1, seed = 4) {
  const r = rng(seed)
  if (t < 0.4) {
    put(parent, coneZ(0.06 * s, 0.24 * s, 9), 0xffd23c, 0, 0, 0.1 * s, PI, 0, 0)
    put(parent, ball(0.05 * s, 1, 1, 1.8), 0xfff3b0, 0, 0, 0.05 * s)
    for (let i = 0; i < 5; i++) put(parent, coneZ(0.02 * s, 0.13 * s, 5), 0xff9420, r.around(0.05) * s, r.around(0.05) * s, 0.18 * s)
  }
  for (let i = 0; i < 9; i++) {
    const g = (0.03 + t * 0.055) * s * r(0.6, 1.2)
    put(parent, ball(1), r.pick([0xd9d6cf, 0xc4c1ba, 0xeae7e0]), r.around(0.05 + t * 0.09) * s, (t * 0.16 + r.around(0.05 + t * 0.05)) * s, r(0.02, 0.2 + t * 0.22) * s).scale.setScalar(g)
  }
}
