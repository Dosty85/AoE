import * as THREE from 'three'
import { rng } from './studio.js'

// Postavy: kostra z vnořených skupin, póza je funkce času. +z = kam se jednotka dívá.

const H = 0.76 // výška postavy v dlaždicích

const mats = new Map()
const mat = (color) => {
  if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color }))
  return mats.get(color)
}
const mesh = (geo, color) => {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? mat(color) : color)
  m.castShadow = m.receiveShadow = true
  return m
}
const put = (parent, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = mesh(geo, color)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}
const joint = (parent, x, y, z) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const limb = (r1, r2, len) => {
  const g = new THREE.CylinderGeometry(r1, r2, len, 12)
  g.translate(0, -len / 2, 0)
  return g
}
const ball = (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz)
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z)
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 22)

/** Látka nebo kroužkové brnění: barva po ploškách lehce kolísá. */
function woven(geo, color, amount, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const r = rng(seed)
  const c = new THREE.Color(color)
  const out = []
  for (let i = 0; i < g.attributes.position.count; i += 3) {
    const k = 1 + r.around(amount)
    for (let j = 0; j < 3; j++) out.push(c.r * k, c.g * k, c.b * k)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3))
  return g
}
const wovenMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
const cloth = (parent, geo, color, amount, seed, ...at) => put(parent, woven(geo, color, amount, seed), wovenMat, ...at)

/** Společná kostra, rozměry pro postavu vysokou 1. */
function skeleton() {
  const root = new THREE.Group()
  const hips = joint(root, 0, 0.47, 0)
  const spine = joint(hips, 0, 0.03, 0)
  const head = joint(spine, 0, 0.36, 0.005)
  const arm = (s) => {
    const shoulder = joint(spine, s * 0.125, 0.3, 0)
    const elbow = joint(shoulder, 0, -0.16, 0)
    const hand = joint(elbow, 0, -0.155, 0)
    return { shoulder, elbow, hand }
  }
  const leg = (s) => {
    const hip = joint(hips, s * 0.06, 0, 0)
    const knee = joint(hip, 0, -0.22, 0)
    return { hip, knee }
  }
  // pravá ruka je na −x (postava kouká na +z)
  return { root, hips, spine, head, R: arm(-1), L: arm(1), RL: leg(-1), LL: leg(1) }
}

function body(b, { skin, sleeve, trousers, boots }) {
  for (const a of [b.R, b.L]) {
    put(a.shoulder, ball(0.052), sleeve)
    put(a.shoulder, limb(0.05, 0.041, 0.165), sleeve)
    put(a.elbow, ball(0.041), sleeve)
    put(a.elbow, limb(0.04, 0.03, 0.15), sleeve)
    put(a.hand, ball(0.036), skin, 0, -0.012, 0)
  }
  for (const l of [b.RL, b.LL]) {
    put(l.hip, limb(0.064, 0.05, 0.22), trousers)
    put(l.knee, ball(0.05), trousers)
    put(l.knee, limb(0.05, 0.036, 0.2), trousers)
    put(l.knee, limb(0.054, 0.047, 0.13), boots, 0, -0.1, 0)
    put(l.knee, ball(0.05, 0.95, 0.62, 1.7), boots, 0, -0.225, 0.032)
  }
}

function villagerModel(team, tool) {
  const b = skeleton()
  const skin = 0xd9a273
  body(b, { skin, sleeve: 0xe0d2ae, trousers: 0x6d5438, boots: 0x46301f })
  // tunika v barvě hráče, sahá do půli stehen
  cloth(b.spine, lathe([[0.155, -0.19], [0.14, -0.1], [0.115, 0.0], [0.108, 0.04], [0.122, 0.16], [0.13, 0.26], [0.1, 0.325], [0.045, 0.35]]), team, 0.07, 3).scale.z = 0.8
  put(b.spine, new THREE.TorusGeometry(0.112, 0.014, 8, 24).rotateX(Math.PI / 2), 0x4a3018, 0, 0.02, 0).scale.z = 0.84
  put(b.spine, box(0.035, 0.035, 0.02), 0xc9a24a, 0, 0.02, 0.096)
  put(b.spine, box(0.055, 0.06, 0.035), 0x6b4524, 0.1, -0.02, 0.05)
  cloth(b.spine, lathe([[0.075, 0.3], [0.1, 0.32], [0.07, 0.365], [0.045, 0.36]]), 0xcdbb8e, 0.06, 4)
  // hlava, vlasy, vousy, slaměný klobouk
  put(b.head, limb(0.036, 0.04, 0.05), skin, 0, 0.03, 0)
  put(b.head, ball(0.072, 0.92, 1.1, 1), skin, 0, 0.085, 0.004)
  put(b.head, ball(0.016), skin, 0, 0.082, 0.078)
  put(b.head, ball(0.072, 0.98, 1.0, 1), 0x5a371d, 0, 0.098, -0.014)
  put(b.head, ball(0.05, 1.05, 0.95, 0.85), 0x5a371d, 0, 0.04, 0.036)
  cloth(b.head, lathe([[0.165, 0.118], [0.155, 0.126], [0.085, 0.142], [0.078, 0.19], [0.05, 0.215], [0, 0.22]]), 0xd4b464, 0.16, 5)
  put(b.head, new THREE.TorusGeometry(0.083, 0.009, 6, 24).rotateX(Math.PI / 2), 0x6b4524, 0, 0.148, 0)

  const hold = joint(b.R.hand, 0, -0.012, 0)
  if (tool === 'axe' || tool === 'pick') {
    put(hold, new THREE.CylinderGeometry(0.012, 0.014, 0.46, 8).rotateX(Math.PI / 2), 0x8a6238, 0, 0, 0.13)
    if (tool === 'axe') {
      const blade = new THREE.Shape([new THREE.Vector2(0, -0.03), new THREE.Vector2(0.1, -0.075), new THREE.Vector2(0.115, 0), new THREE.Vector2(0.1, 0.075), new THREE.Vector2(0, 0.03)])
      const g = new THREE.ExtrudeGeometry(blade, { depth: 0.022, bevelEnabled: false }).translate(0, 0, -0.011)
      put(hold, g, 0xbfc5cb, 0, -0.01, 0.33, 0, Math.PI / 2, -Math.PI / 2)
      put(hold, box(0.035, 0.045, 0.05), 0x6f757c, 0, 0, 0.33)
    } else {
      const g = new THREE.TorusGeometry(0.17, 0.017, 6, 16, 1.7).rotateZ(Math.PI / 2 - 0.85)
      put(hold, g, 0x8f959c, 0, 0, 0.17, 0, -Math.PI / 2, 0)
      put(hold, box(0.04, 0.045, 0.05), 0x5f656c, 0, 0, 0.34)
    }
  }
  if (tool === 'basket') {
    const basket = joint(b.L.hand, 0, -0.03, 0.03)
    cloth(basket, lathe([[0, -0.1], [0.07, -0.1], [0.095, 0.0], [0.085, 0]]), 0xb08a4c, 0.2, 6)
    put(basket, new THREE.TorusGeometry(0.08, 0.008, 6, 18, Math.PI), 0x8a6238)
    const r = rng(3)
    for (let i = 0; i < 12; i++) put(basket, ball(0.02), 0xc8301a, r.around(0.055), -0.005, r.around(0.055))
  }
  return b
}

function soldierModel(team) {
  const b = skeleton()
  const [mail, steel] = [0x8b9098, 0xb9c0c8]
  body(b, { skin: 0x5a4632, sleeve: mail, trousers: 0x5d5a57, boots: 0x3b2a1d })
  cloth(b.spine, lathe([[0.15, -0.15], [0.135, -0.06], [0.12, 0.02], [0.13, 0.16], [0.142, 0.26], [0.11, 0.33], [0.05, 0.36]]), mail, 0.3, 8).scale.z = 0.82
  // varkoč v barvě hráče
  cloth(b.spine, lathe([[0.156, -0.21], [0.14, -0.08], [0.126, 0.02], [0.136, 0.16], [0.139, 0.25], [0.1, 0.32]]), team, 0.05, 9).scale.set(0.93, 1, 0.86)
  for (const z of [0.119, -0.119]) {
    put(b.spine, box(0.026, 0.17, 0.008), 0xe9dcb2, 0, 0.17, z)
    put(b.spine, box(0.1, 0.026, 0.008), 0xe9dcb2, 0, 0.19, z)
  }
  put(b.spine, new THREE.TorusGeometry(0.126, 0.016, 8, 24).rotateX(Math.PI / 2), 0x3d2817, 0, 0.02, 0).scale.z = 0.88
  put(b.spine, box(0.04, 0.04, 0.02), 0xd0b060, 0, 0.02, 0.114)
  for (const a of [b.R, b.L]) put(a.shoulder, ball(0.066, 1, 0.75, 1), steel, 0, 0.015, 0)
  // helma s nánosníkem a kroužková kukla
  cloth(b.head, lathe([[0.105, -0.03], [0.085, 0.03], [0.078, 0.1], [0.05, 0.16]]), mail, 0.3, 10)
  put(b.head, ball(0.062, 0.95, 1.05, 1), 0xd9a273, 0, 0.082, 0.02)
  put(b.head, lathe([[0.088, 0.1], [0.086, 0.135], [0.07, 0.18], [0.035, 0.22], [0, 0.238]]), steel)
  put(b.head, new THREE.TorusGeometry(0.087, 0.009, 6, 24).rotateX(Math.PI / 2), 0xd0b060, 0, 0.106, 0)
  put(b.head, box(0.016, 0.07, 0.012), steel, 0, 0.082, 0.088)
  // meč
  const hold = joint(b.R.hand, 0, -0.012, 0)
  put(hold, box(0.032, 0.012, 0.38), 0xdfe5ea, 0, 0, 0.25)
  put(hold, new THREE.ConeGeometry(0.02, 0.06, 4).rotateX(Math.PI / 2), 0xdfe5ea, 0, 0, 0.465)
  put(hold, box(0.13, 0.022, 0.022), 0xd0b060, 0, 0, 0.055)
  put(hold, new THREE.CylinderGeometry(0.013, 0.013, 0.1, 8).rotateX(Math.PI / 2), 0x3d2817)
  put(hold, ball(0.02), 0xd0b060, 0, 0, -0.055)
  // štít
  const sh = joint(b.L.elbow, 0.045, -0.09, 0.01)
  sh.rotation.set(0, Math.PI / 2 - 0.35, 0)
  put(sh, new THREE.CylinderGeometry(0.165, 0.165, 0.022, 28).rotateX(Math.PI / 2), 0x6f757c)
  put(sh, new THREE.CylinderGeometry(0.147, 0.147, 0.026, 28).rotateX(Math.PI / 2), team, 0, 0, 0.004)
  put(sh, box(0.29, 0.034, 0.03), 0xe9dcb2, 0, 0, 0.004)
  put(sh, box(0.034, 0.29, 0.03), 0xe9dcb2, 0, 0, 0.004)
  put(sh, ball(0.045, 1, 1, 0.7), steel, 0, 0, 0.02)
  return b
}

const { sin, cos, PI, max, min } = Math
const mix = (a, b, t) => a + (b - a) * t
/** Nápřah a rychlý úder: 0 = nápřah nahoře, 1 = dopad. */
const swing = (t) => (t < 0.45 ? 1 - smooth(t / 0.45) : t < 0.62 ? Math.pow((t - 0.45) / 0.17, 1.6) : 1)
const smooth = (t) => t * t * (3 - 2 * t)

const POSES = {
  idle(b, t) {
    const br = sin(t * 2 * PI)
    b.spine.rotation.x = 0.03 + br * 0.012
    b.R.shoulder.rotation.set(0.05 + br * 0.02, 0, -0.14)
    b.L.shoulder.rotation.set(0.05 - br * 0.02, 0, 0.14)
    b.R.elbow.rotation.x = -0.4
    b.L.elbow.rotation.x = -0.35
    b.head.rotation.y = br * 0.12
  },
  walk(b, t) {
    const a = t * 2 * PI
    for (const [l, p] of [[b.RL, a], [b.LL, a + PI]]) {
      l.hip.rotation.x = -sin(p) * 0.6
      l.knee.rotation.x = max(0, cos(p)) * 0.95 + 0.08
    }
    b.hips.position.y += Math.abs(cos(a)) * 0.016 - 0.012
    b.hips.rotation.y = sin(a) * 0.1
    b.spine.rotation.set(0.09, -sin(a) * 0.2, 0)
    b.R.shoulder.rotation.set(sin(a) * 0.55, 0, -0.12)
    b.L.shoulder.rotation.set(-sin(a) * 0.55, 0, 0.12)
    b.R.elbow.rotation.x = b.L.elbow.rotation.x = -0.55
  },
  /** Sekera: šikmo z ramene do kmene. */
  chop(b, t) {
    const s = swing(t)
    stance(b)
    b.hips.rotation.y = mix(-0.35, 0.2, s)
    b.spine.rotation.set(mix(-0.08, 0.32, s), mix(-0.65, 0.35, s), 0)
    b.R.shoulder.rotation.set(mix(-2.5, -1.0, s), 0, mix(-0.5, 0.15, s))
    b.R.elbow.rotation.x = mix(-1.35, -0.35, s)
    b.L.shoulder.rotation.set(mix(-2.0, -1.0, s), 0, mix(-0.55, -0.35, s))
    b.L.elbow.rotation.x = mix(-1.5, -0.5, s)
  },
  /** Krumpáč: přes hlavu k zemi. */
  mine(b, t) {
    const s = swing(t)
    stance(b)
    b.spine.rotation.x = mix(-0.18, 0.75, s)
    b.R.shoulder.rotation.set(mix(-2.9, -1.25, s), 0, 0.12)
    b.L.shoulder.rotation.set(mix(-2.75, -1.15, s), 0, -0.28)
    b.R.elbow.rotation.x = mix(-1.0, -0.2, s)
    b.L.elbow.rotation.x = mix(-1.1, -0.3, s)
    b.head.rotation.x = mix(0.1, -0.35, s)
  },
  forage(b, t) {
    const s = (1 - cos(t * 2 * PI)) / 2
    stance(b)
    b.hips.position.y -= 0.07
    for (const l of [b.RL, b.LL]) l.knee.rotation.x += 0.6
    b.RL.hip.rotation.x -= 0.35
    b.LL.hip.rotation.x -= 0.35
    b.spine.rotation.x = 0.55
    b.R.shoulder.rotation.set(mix(-1.5, -0.75, s), 0, mix(0.1, -0.35, s))
    b.R.elbow.rotation.x = mix(-0.2, -1.25, s)
    b.L.shoulder.rotation.set(-0.75, 0, 0.1)
    b.L.elbow.rotation.x = -0.75
    b.head.rotation.x = -0.2
  },
  fight(b, t) {
    const s = swing(t)
    stance(b)
    b.hips.rotation.y = mix(-0.3, 0.25, s)
    b.spine.rotation.set(mix(-0.05, 0.25, s), mix(-0.45, 0.4, s), 0)
    b.R.shoulder.rotation.set(mix(-2.7, -1.0, s), 0, mix(-0.45, 0.2, s))
    b.R.elbow.rotation.x = mix(-1.2, -0.15, s)
    b.L.shoulder.rotation.set(-0.85, 0, 0.25)
    b.L.elbow.rotation.x = -1.2
  },
  die(b, t) {
    const f = min(1, t * 1.25)
    const s = f * f
    b.root.rotation.x = -s * PI * 0.47
    b.root.position.y = s * 0.07
    for (const l of [b.RL, b.LL]) l.knee.rotation.x = sin(f * PI) * 0.8 + 0.1
    b.RL.hip.rotation.x = -0.3 * f
    b.R.shoulder.rotation.set(-0.5 * f, 0, -1.2 * f)
    b.L.shoulder.rotation.set(-0.3 * f, 0, 1.3 * f)
    b.R.elbow.rotation.x = b.L.elbow.rotation.x = -0.4
    b.head.rotation.x = -0.2 * f
  },
}

function stance(b) {
  b.RL.hip.rotation.set(0.28, 0, -0.08)
  b.LL.hip.rotation.set(-0.34, 0, 0.08)
  b.RL.knee.rotation.x = 0.12
  b.LL.knee.rotation.x = 0.3
  b.hips.position.y -= 0.02
}

/** Animace jednotek: počet snímků, délka cyklu v sekundách a nástroj v ruce. */
export const ANIMS = {
  villager: {
    idle: { frames: 4, time: 3, tool: 'axe' },
    walk: { frames: 8, time: 0.72, tool: 'axe' },
    chop: { frames: 8, time: 1.1, tool: 'axe' },
    mine: { frames: 8, time: 1.25, tool: 'pick' },
    forage: { frames: 6, time: 1.6, tool: 'basket' },
    fight: { frames: 8, time: 1.3, tool: 'axe', pose: 'chop' },
    die: { frames: 6, time: 0.6, tool: 'axe', once: true },
  },
  soldier: {
    idle: { frames: 4, time: 3 },
    walk: { frames: 8, time: 0.8 },
    fight: { frames: 8, time: 1 },
    die: { frames: 6, time: 0.6, once: true },
  },
}

/** Jednotka v dané animaci, čase 0..1 a směru (osminy otáčky, 0 = dolů po obrazovce). */
export function unit(kind, team, anim, t, dir) {
  const spec = ANIMS[kind][anim]
  const b = kind === 'villager' ? villagerModel(team, spec.tool) : soldierModel(team)
  POSES[spec.pose ?? anim](b, t)
  const g = new THREE.Group()
  g.add(b.root)
  g.scale.setScalar(H)
  g.rotation.y = PI / 4 - (dir * PI) / 4
  return g
}
