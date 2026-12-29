import { rng } from '../studio.js'
import * as P from './poses.js'
import { abs, ball, blend, box, clamp, cone, coneZ, cos, cylY, finish, H, joint, limb, loft, PI, plate, pose, put, ringY, sin, skeleton, smooth, step } from './rig.js'
import { crop } from './unit.js'

// Obři, které posílá uražený bůh: jedna postava, čtyři těla z toho, z čeho má bůh obětiště (altars.js). Barvu hráče nemají.

const SCALE = 3.7 // dvakrát výš než dům
const SPEED = 2 // dlaždic za sekundu, jako v datech
const STRIDE = 1.15
const GOLD = [0xf4bd2c, 0xffd34d, 0xffe27a]
const LEAVES = [0x5f7f2c, 0x7a9a38, 0x4c6a24]

/** Tělo bez hlavy: široká ramena, dlouhé ruce, nohy jako sloupy. `lump` = jak hrubý je povrch, `seg` = kolik má hran. */
function titan(skin, dark, { lump = 0.14, seg = 11, seed = 3, tint } = {}) {
  const b = skeleton()
  b.wide = [0.1, 0.05]
  b.R.shoulder.position.x = -0.205
  b.L.shoulder.position.x = 0.205
  b.RL.hip.position.x = -0.095
  b.LL.hip.position.x = 0.095
  const o = { amount: lump, seg, tint }
  loft(b.spine, [[-0.13, 0, 0.13, 0.11], [-0.04, 0.005, 0.165, 0.135], [0.08, 0.015, 0.17, 0.135], [0.2, 0.01, 0.215, 0.155], [0.29, -0.005, 0.215, 0.145], [0.35, -0.015, 0.13, 0.1], [0.37, -0.015, 0.05, 0.05]], skin, { ...o, seed })
  for (const [i, a] of [b.R, b.L].entries()) {
    loft(a.shoulder, [[0.085, 0, 0.045, 0.045], [0.045, 0, 0.09, 0.09], [-0.03, 0, 0.092, 0.092], [-0.17, 0, 0.066, 0.066]], skin, { ...o, seed: seed + 1 + i })
    loft(a.elbow, [[0.04, 0, 0.055, 0.055], [-0.02, 0, 0.076, 0.076], [-0.09, 0, 0.08, 0.08], [-0.16, 0, 0.06, 0.06]], skin, { ...o, seed: seed + 3 + i })
    put(a.hand, ball(0.07, 1, 1, 1.05), dark, 0, -0.02, 0.005)
  }
  for (const [i, l] of [b.RL, b.LL].entries()) {
    loft(l.hip, [[0.05, 0, 0.09, 0.09], [-0.06, 0, 0.108, 0.108], [-0.22, 0, 0.078, 0.078]], skin, { ...o, seed: seed + 5 + i })
    loft(l.knee, [[0.04, 0, 0.06, 0.06], [-0.01, 0.005, 0.086, 0.086], [-0.1, 0, 0.086, 0.086], [-0.2, 0, 0.076, 0.076]], skin, { ...o, seed: seed + 7 + i })
    put(l.foot, ball(0.085, 0.95, 0.6, 1.5), dark, 0, -0.012, 0.035)
  }
  return b
}

const eyes = (h, color, { x = 0.036, y = 0.095, z = 0.082, r = 0.015 } = {}) => {
  for (const s of [-1, 1]) put(h, ball(r), color, s * x, y, z)
}
/** Hustý vous z pramenů a knír. */
const beard = (h, color, light, long = 1) => {
  put(h, ball(0.074, 1.05, 1, 0.8), color, 0, 0.028, 0.03)
  for (const [i, [x, y, len, r]] of [[0, 0.05, 0.27, 0.046], [-0.036, 0.05, 0.23, 0.042], [0.036, 0.05, 0.23, 0.042], [-0.07, 0.07, 0.17, 0.036], [0.07, 0.07, 0.17, 0.036]].entries())
    put(h, limb(r, 0.01, len * long), i % 2 ? light : color, x, y, 0.075 - abs(x) * 0.5, -0.16, 0, x * 1.2)
  for (const s of [-1, 1]) put(h, limb(0.024, 0.008, 0.1), light, s * 0.006, 0.066, 0.106, -0.1, 0, s * 1.05)
}

/** Perun: kmen s kůrou a větvemi, stříbrný vous, čapka a sekera. */
function perun() {
  const [WOOD, DARK, LIGHT, SILVER, WHITE] = [0x7a4a24, 0x4a2a14, 0x9c6636, 0xd2d6dc, 0xf0f2f4]
  const b = titan(WOOD, DARK, { lump: 0.3, seg: 13, seed: 60 })
  const r = rng(4)
  // pruhy kůry po těle, rukou a nohou
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    put(b.spine, box(0.03, r(0.16, 0.26), 0.024), i % 3 ? DARK : LIGHT, sin(a) * 0.19, r(0.04, 0.17), cos(a) * 0.145, 0, a, r.around(0.12))
  }
  for (const part of [b.R.elbow, b.L.elbow, b.RL.knee, b.LL.knee, b.RL.hip, b.LL.hip])
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + 0.3
      put(part, box(0.022, r(0.1, 0.15), 0.016), i % 2 ? DARK : LIGHT, sin(a) * 0.083, -0.09, cos(a) * 0.083, 0, a, 0)
    }
  // kořeny místo prstů u nohou
  for (const l of [b.RL, b.LL]) for (const x of [-0.05, 0, 0.05]) put(l.foot, coneZ(0.03, 0.13, 6), DARK, x, -0.02, 0.16, 0, x * 6, 0)
  // větve s listím z ramen
  for (const [s, a] of [[-1, b.R], [1, b.L]])
    for (const [x, z, len, tilt] of [[0.02, -0.03, 0.24, 0.5], [0.05, 0.03, 0.17, 1.0], [-0.03, -0.05, 0.19, 0.05]]) {
      const branch = joint(a.shoulder, s * x, 0.05, z)
      branch.rotation.set(-0.35, 0, -s * tilt)
      put(branch, cylY(0.008, 0.02, len, 6), DARK, 0, len / 2)
      for (let i = 0; i < 6; i++) put(branch, ball(0.05, 1.2, 0.8, 1.1), r.pick(LEAVES), r.around(0.055), len * r(0.7, 1.15), r.around(0.055))
    }
  put(b.spine, ringY(0.168, 0.022), 0xc8301a, 0, -0.02, 0.005).scale.z = 0.82
  put(b.spine, box(0.08, 0.075, 0.03), GOLD[0], 0, -0.02, 0.145)
  const h = b.head
  put(h, ball(0.088, 0.95, 1.12, 0.98), LIGHT, 0, 0.09, 0)
  put(h, box(0.15, 0.03, 0.05), DARK, 0, 0.125, 0.07)
  put(h, box(0.03, 0.06, 0.05), WOOD, 0, 0.085, 0.088)
  eyes(h, 0xffd34a, { y: 0.1 })
  beard(h, SILVER, WHITE, 1.15)
  put(h, cylY(0.103, 0.103, 0.035, 14), GOLD[0], 0, 0.152)
  put(h, ball(0.097, 1, 0.62, 1), 0xb42a1a, 0, 0.165)
  const axe = b.R.hold
  put(axe, cylY(0.018, 0.02, 0.78, 8), DARK, 0, 0, 0.16, PI / 2)
  const blade = joint(axe, 0, 0, 0.44)
  blade.rotation.set(0, PI / 2, 0)
  for (const s of [-1, 1]) {
    const side = joint(blade)
    side.rotation.x = s > 0 ? 0 : PI
    put(side, plate(0.03, -0.045, 0, 0.045, 0, 0.12, -0.19, 0, -0.225, -0.12, -0.19), 0xc3cad2)
    put(side, plate(0.034, -0.122, -0.178, 0, -0.214, 0.122, -0.178, 0.12, -0.2, 0, -0.238, -0.12, -0.2), 0xeef2f6)
  }
  put(axe, cylY(0.034, 0.034, 0.1, 8), GOLD[0], 0, 0, 0.44, PI / 2)
  return b
}

/** Poseidon: mořská skála porostlá korálem a chaluhami, v ruce zlatý trojzubec. */
function poseidon() {
  const [ROCK, WET, PALE, WEED, KELP, CORAL] = [0x5f8a96, 0x3f6672, 0x9cc0c4, 0x2f7a52, 0x4f9a5a, 0xf0705a]
  const b = titan(ROCK, WET, { lump: 0.22, seg: 9, seed: 80 })
  const r = rng(9)
  const coral = (parent, x, y, z, s, color, tilt = 0) => {
    const c = joint(parent, x, y, z)
    c.rotation.z = tilt
    c.scale.setScalar(s)
    for (const [dx, lean, len] of [[0, 0, 0.2], [-0.03, 0.55, 0.16], [0.03, -0.55, 0.17], [-0.01, 0.25, 0.23], [0.015, -0.3, 0.21]]) {
      const twig = joint(c, dx, 0, 0)
      twig.rotation.set(r.around(0.5), 0, lean)
      put(twig, cylY(0.013, 0.022, len, 6), color, 0, len / 2)
      put(twig, ball(0.022), 0xffa58c, 0, len)
    }
  }
  coral(b.R.shoulder, -0.02, 0.06, 0, 1.15, CORAL, 0.45)
  coral(b.L.shoulder, 0.02, 0.06, 0, 1.15, CORAL, -0.45)
  coral(b.spine, 0, 0.3, -0.13, 1.1, 0xf59a4a, 0)
  coral(b.L.elbow, 0.06, -0.03, -0.02, 0.6, 0xf59a4a, -1.1)
  coral(b.R.elbow, -0.06, -0.03, -0.02, 0.6, 0xf59a4a, 1.1)
  // sukně z chaluh a prameny přes hruď
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2
    put(b.spine, limb(0.034, 0.008, r(0.2, 0.32)), i % 2 ? WEED : KELP, sin(a) * 0.155, -0.03, cos(a) * 0.125, -cos(a) * 0.22, 0, sin(a) * 0.22)
  }
  for (let i = 0; i < 9; i++) put(b.spine, ball(0.034, 1.2, 0.8, 0.7), i % 2 ? WEED : KELP, -0.15 + i * 0.037, 0.29 - i * 0.034, 0.142 + 0.012 * sin(i), 0, 0, -0.7)
  put(b.spine, ringY(0.166, 0.02), GOLD[0], 0, -0.03, 0.005).scale.z = 0.82
  // mušle na pásu a svijonožci
  for (let i = -2; i <= 2; i++) put(b.spine, limb(0.02, 0.008, 0.085), i % 2 ? 0xf2a58c : 0xfff2e2, sin(i * 0.4) * 0.03, 0.015, 0.155, 0, 0, i * 0.4)
  for (const [p, x, y, z] of [[b.spine, 0.12, 0.16, 0.13], [b.spine, 0.15, 0.1, 0.1], [b.RL.hip, -0.05, -0.1, 0.09], [b.LL.knee, 0.03, -0.07, 0.085], [b.LL.knee, 0.06, -0.12, 0.06], [b.RL.knee, -0.04, -0.12, 0.08]]) put(p, cone(0.024, 0.04, 6), 0xf0ead8, x, y, z, 1.2)
  const h = b.head
  put(h, ball(0.09, 0.95, 1.12, 0.98), PALE, 0, 0.09, 0)
  put(h, box(0.15, 0.028, 0.05), WET, 0, 0.125, 0.07)
  put(h, box(0.03, 0.06, 0.05), ROCK, 0, 0.085, 0.088)
  eyes(h, 0xeafcff, { y: 0.1 })
  beard(h, WEED, KELP, 1.3)
  for (let i = 0; i < 9; i++) {
    const a = PI * (0.55 + (i / 8) * 0.9)
    put(h, limb(0.034, 0.008, 0.24), i % 2 ? WEED : KELP, sin(a) * 0.07, 0.14, cos(a) * 0.07, 0.25, 0, sin(a) * 0.2)
  }
  put(h, ringY(0.092, 0.016), GOLD[0], 0, 0.15)
  for (let i = -2; i <= 2; i++) put(h, cone(0.018, i ? 0.08 : 0.12, 5), GOLD[1], sin(i * 0.6) * 0.092, i ? 0.19 : 0.21, cos(i * 0.6) * 0.092)
  const t = b.R.hold
  put(t, cylY(0.017, 0.017, 0.95, 8), GOLD[0], 0, 0, 0.16, PI / 2)
  put(t, box(0.03, 0.27, 0.035), GOLD[1], 0, 0, 0.62)
  for (const y of [-0.12, 0, 0.12]) {
    const len = y ? 0.16 : 0.22
    put(t, cylY(0.014, 0.016, len, 7), GOLD[1], 0, y, 0.62 + len / 2, PI / 2)
    put(t, coneZ(0.036, 0.1, 4), GOLD[2], 0, y, 0.64 + len + 0.03)
  }
  return b
}

/** Zeus: socha z bílého mramoru v řase, zlatý věnec a v ruce blesk. */
function zeus() {
  const [MARBLE, WARM, SHADE, VEIN, CLOTH] = [0xf4f0e6, 0xe3dccb, 0xcfc6b4, 0xa9a698, 0xfffdf6]
  const b = titan(MARBLE, WARM, { lump: 0.05, seg: 18, seed: 100 })
  // svaly a žilky v kameni
  for (const s of [-1, 1]) {
    put(b.spine, ball(0.1, 1, 0.75, 0.42), MARBLE, s * 0.092, 0.225, 0.122)
    for (const y of [0.12, 0.06, 0.005]) put(b.spine, ball(0.044, 1.05, 0.66, 0.4), MARBLE, s * 0.044, y, 0.133)
  }
  for (const [p, x, y, z, a, len] of [[b.spine, -0.13, 0.12, 0.115, 0.7, 0.15], [b.spine, 0.1, 0.17, 0.152, -0.9, 0.12], [b.R.shoulder, -0.05, -0.05, 0.075, 0.4, 0.12], [b.L.elbow, 0.03, -0.07, 0.074, -0.4, 0.12], [b.RL.knee, -0.02, -0.08, 0.085, 0.4, 0.14], [b.LL.knee, 0.02, -0.06, 0.085, -0.5, 0.12]])
    put(p, box(0.007, len, 0.008), VEIN, x, y, z, 0, 0, a)
  // řasnatá suknice a přehoz přes levé rameno, lem zlatý
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * PI * 2
    put(b.spine, limb(0.03, 0.04, 0.3), i % 2 ? CLOTH : SHADE, sin(a) * 0.15, 0.0, cos(a) * 0.125, -cos(a) * 0.16, 0, sin(a) * 0.16)
    put(b.spine, ball(0.026), GOLD[0], sin(a) * 0.198, -0.29, cos(a) * 0.172)
  }
  for (const z of [1, -1]) for (let i = 0; i < 4; i++) put(b.spine, box(0.036, 0.42, 0.024), i % 2 ? SHADE : CLOTH, 0.03 + i * 0.03, 0.18, z * (0.158 - i * 0.004), z * -0.03, 0, -0.62)
  put(b.L.shoulder, ball(0.1, 1.05, 0.8, 1.1), CLOTH, -0.01, 0.03)
  put(b.spine, ringY(0.17, 0.02), GOLD[0], 0, 0.0, 0.005).scale.z = 0.84
  for (const a of [b.R, b.L]) put(a.elbow, cylY(0.084, 0.078, 0.06, 14), GOLD[0], 0, -0.12)
  const h = b.head
  put(h, ball(0.088, 0.93, 1.14, 0.98), MARBLE, 0, 0.09, 0)
  put(h, box(0.13, 0.022, 0.04), WARM, 0, 0.122, 0.074)
  put(h, box(0.026, 0.065, 0.045), MARBLE, 0, 0.088, 0.09)
  eyes(h, 0x6fd0ff, { y: 0.1, r: 0.014 })
  beard(h, WARM, CLOTH)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2
    put(h, ball(0.036), i % 2 ? WARM : CLOTH, sin(a) * 0.075, 0.15 - 0.05 * clamp(-cos(a)), cos(a) * 0.075 - 0.012)
  }
  put(h, ball(0.075), CLOTH, 0, 0.155, -0.012)
  // vavřínový věnec: listy do stran a dozadu
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2
    const leaf = joint(h, sin(a) * 0.105, 0.155, cos(a) * 0.105 - 0.012)
    leaf.rotation.set(0, a, 0)
    put(leaf, ball(0.034, 0.55, 1.25, 0.4), GOLD[i % 3], 0, 0.014, 0, 0.4, 0, i % 2 ? 0.55 : -0.55)
  }
  // blesk v pěsti, cikcak na obě strany
  const bolt = joint(b.R.hold)
  bolt.rotation.set(0, PI / 2, PI / 2)
  for (const s of [1, -1]) {
    const half = joint(bolt)
    half.rotation.z = s > 0 ? 0 : PI
    put(half, plate(0.04, -0.035, 0, 0.06, 0, 0.1, 0.16, 0.05, 0.15, 0.12, 0.34, 0.065, 0.325, 0.07, 0.52, -0.045, 0.27, 0.01, 0.285, -0.04, 0.12, 0.01, 0.135), GOLD[1])
    put(half, plate(0.05, -0.01, 0, 0.035, 0, 0.07, 0.14, 0.03, 0.135, 0.09, 0.32, 0.055, 0.31, 0.065, 0.44, -0.01, 0.285, 0.03, 0.295, -0.01, 0.14, 0.025, 0.15), 0xfff6c8)
  }
  return b
}

/** Kukulkan: hranatý kamenný bojovník s čelenkou a křídly z per, v ruce kyj s obsidiánem. */
function kukulkan() {
  const [LIME, DIM, SKY, JADE, RED, DEEP] = [0xd8c08c, 0xb0925e, 0x1fa28c, 0x2f9e4e, 0xc8301a, 0x8a6f44]
  const FEATHERS = [RED, SKY, GOLD[1], JADE]
  const b = titan(LIME, DIM, { lump: 0.12, seg: 6, seed: 120 })
  const feather = (parent, x, y, z, len, color, tip, rx, rz) => {
    const f = joint(parent, x, y, z)
    f.rotation.set(rx, 0, rz)
    put(f, plate(0.014, -0.016, 0, 0.016, 0, 0.042, len * 0.45, 0.04, len * 0.8, -0.04, len * 0.8, -0.042, len * 0.45), color)
    put(f, plate(0.014, -0.04, len * 0.8, 0.04, len * 0.8, 0.026, len, 0, len * 1.1, -0.026, len), tip)
  }
  // kamenné desky s rytím
  put(b.spine, box(0.31, 0.2, 0.05), LIME, 0, 0.2, 0.135)
  put(b.spine, box(0.24, 0.13, 0.02), DEEP, 0, 0.2, 0.158)
  put(b.spine, cylY(0.062, 0.062, 0.03, 12), GOLD[0], 0, 0.2, 0.17, PI / 2)
  put(b.spine, cylY(0.036, 0.036, 0.04, 10), JADE, 0, 0.2, 0.172, PI / 2)
  put(b.spine, box(0.36, 0.055, 0.29), RED, 0, -0.02, 0.005)
  for (let i = -2; i <= 2; i++) put(b.spine, box(0.045, 0.045, 0.03), GOLD[0], i * 0.068, -0.02, 0.15)
  put(b.spine, box(0.13, 0.25, 0.03), JADE, 0, -0.16, 0.145, -0.08)
  put(b.spine, box(0.07, 0.17, 0.034), GOLD[1], 0, -0.15, 0.148, -0.08)
  put(b.spine, box(0.16, 0.25, 0.03), JADE, 0, -0.16, -0.135, 0.08)
  for (const a of [b.R, b.L]) {
    put(a.shoulder, box(0.18, 0.09, 0.19), DIM, 0, 0.055)
    put(a.shoulder, box(0.13, 0.05, 0.14), SKY, 0, 0.11)
    put(a.elbow, box(0.155, 0.045, 0.155), RED, 0, -0.11)
    put(a.elbow, box(0.16, 0.03, 0.16), GOLD[0], 0, -0.075)
  }
  for (const l of [b.RL, b.LL]) {
    put(l.knee, box(0.16, 0.06, 0.17), DIM, 0, 0.01, 0.01)
    put(l.knee, box(0.165, 0.04, 0.165), SKY, 0, -0.13)
    put(l.foot, box(0.17, 0.075, 0.25), DIM, 0, -0.012, 0.045)
  }
  // pera podél paží jako křídla
  for (const [s, a] of [[-1, b.R], [1, b.L]])
    for (let i = 0; i < 5; i++) feather(a.shoulder, s * 0.05, 0.03 - i * 0.045, -0.06, 0.24 - i * 0.015, FEATHERS[i % 4], GOLD[1], -0.5, -s * (1.3 + i * 0.22))
  // hlava jako stéla, za ní vějíř per
  const h = b.head
  put(h, box(0.185, 0.2, 0.175), LIME, 0, 0.085, 0)
  put(h, box(0.2, 0.045, 0.19), JADE, 0, 0.165, 0.002)
  put(h, box(0.05, 0.05, 0.03), GOLD[0], 0, 0.165, 0.1)
  put(h, box(0.045, 0.085, 0.05), DIM, 0, 0.085, 0.1)
  put(h, box(0.12, 0.034, 0.02), 0x3a2416, 0, 0.018, 0.088)
  for (const x of [-0.04, -0.013, 0.013, 0.04]) put(h, box(0.018, 0.026, 0.024), 0xfff4d0, x, 0.022, 0.09)
  for (const s of [-1, 1]) {
    put(h, box(0.055, 0.036, 0.02), 0x3a2416, s * 0.05, 0.11, 0.086)
    put(h, ball(0.016), 0x7dffb0, s * 0.05, 0.11, 0.096)
    put(h, cylY(0.036, 0.036, 0.04, 10), GOLD[0], s * 0.108, 0.08, 0, 0, 0, PI / 2)
    put(h, cylY(0.018, 0.018, 0.05, 8), JADE, s * 0.11, 0.08, 0, 0, 0, PI / 2)
  }
  for (let i = -5; i <= 5; i++) feather(h, sin(i * 0.27) * 0.075, 0.16, -0.045, 0.3 - abs(i) * 0.016, FEATHERS[abs(i) % 4], FEATHERS[(abs(i) + 2) % 4], -0.22, -i * 0.27)
  const club = b.R.hold
  put(club, cylY(0.02, 0.022, 0.26, 7), DEEP, 0, 0, 0.02, PI / 2)
  put(club, box(0.04, 0.12, 0.5), 0x9c6636, 0, 0, 0.38)
  put(club, box(0.046, 0.045, 0.46), JADE, 0, 0, 0.38)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put(club, box(0.018, 0.05, 0.062), 0x23282c, 0, s * 0.075, 0.18 + i * 0.08)
  return b
}

/** Těžký krok: chodidlo stojí víc než půl cyklu, trup se kolébá za nohou. */
function walk(b, t) {
  const ground = 0.58
  const s = { travel: STRIDE * ground, lift: 0.11, ground }
  const [ry, rz, rp] = step(t, s)
  const [ly, lz, lp] = step(t + 0.5, s)
  const a = (t + 0.21) * 2 * PI // tělo jde nad nohu, která stojí
  const arms = sin(t * 2 * PI + 0.25)
  pose(b, {
    RF: [-0.085, ry, rz, rp],
    LF: [0.085, ly, lz, lp],
    R: [-0.2, 0.03, 0.14 - arms * 0.07],
    w: [0.12, 0.72, 0.68],
    L: [0.19, 0.0 + 0.02 * arms, 0.08 + arms * 0.16],
    hip: [-sin(a) * 0.035, -0.055 - 0.022 * cos((t - ground / 2) * 4 * PI), 0],
    turn: [arms * 0.13],
    lean: [0.12, -arms * 0.2, sin(a) * 0.05],
    head: [-0.04, arms * 0.07, 0],
  })
}

const READY = { RF: [-0.1, 0, -0.14, 0.1], LF: [0.1, 0, 0.13, 0], hip: [0, -0.04, 0], knees: 0.35 }
/** Rozmach vysoko za hlavu a rána do země před sebe, dopad v polovině. */
function smash(b, t) {
  const rest = { ...READY, R: [-0.2, 0.05, 0.14], w: [0.12, 0.72, 0.68], L: [0.18, 0.05, 0.12], lean: [0.08, 0, 0], turn: [0], head: [0, 0, 0] }
  const down = { ...READY, LF: [0.1, 0, 0.22, 0], R: [-0.02, 0.03, 0.3], w: [0.1, -0.42, 0.9], L: [0.22, 0.12, -0.02], lean: [0.62, 0.3, 0], turn: [0.2], hip: [0, -0.13, 0.08], head: [-0.35, -0.2, 0] }
  pose(b, blend([
    [0, rest],
    [0.34, { ...READY, R: [-0.17, 0.5, -0.02], w: [0.05, 0.55, -0.83], L: [0.16, 0.36, 0.18], lean: [-0.25, -0.35, 0], turn: [-0.2], hip: [0, -0.01, -0.06], head: [0.12, 0.25, 0] }, 'hit'],
    [0.5, down],
    [0.66, down],
    [1, rest],
  ], t))
}

function idle(b, t) {
  const br = sin(t * 2 * PI)
  pose(b, { RF: [-0.08, 0, -0.05, 0], LF: [0.08, 0, 0.06, 0], R: [-0.21, 0.04 + br * 0.008, 0.14], w: [0.12, 0.72, 0.68], L: [0.2, 0.0 + br * 0.006, 0.09], hip: [0.01, -0.02 + br * 0.004, 0], lean: [0.06 + br * 0.016, 0, 0], head: [0, br * 0.12, 0] })
}

/** Klesne na kolena a pomalu se skácí na záda. */
function die(b, t) {
  P.die(b, smooth(t * 0.35) + t * 0.65, { hold: { R: [-0.2, 0.05, 0.14], w: [0.12, 0.72, 0.68], L: [0.19, 0.05, 0.1] } })
}

const MOVES = { idle, walk, fight: smash, die }
/** `res` je menší než u ostatních jednotek, jinak by se do 1,5 MB nevešel. */
const giant = (model, res = 0.8) => ({
  anims: {
    idle: { frames: 2, time: 3 },
    walk: { frames: 6, time: Math.round(((STRIDE * H * SCALE) / SPEED) * 100) / 100 },
    fight: { frames: 6, time: 2, hit: 0.5 },
    die: { frames: 5, time: 1.6, once: true },
  },
  box: crop(410, 530, 410, 230),
  reach: 4.5,
  res,
  build(_team, anim, t, dir) {
    const b = model()
    MOVES[anim](b, t)
    return finish(b.root, dir, SCALE)
  },
})

export const GIANTS = { giantPerun: giant(perun), giantPoseidon: giant(poseidon, 0.66), giantZeus: giant(zeus), giantKukulkan: giant(kukulkan, 0.68) }
