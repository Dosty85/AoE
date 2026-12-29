import * as G from './gear.js'
import * as P from './poses.js'
import { ball, box, cloth, cone, coneZ, cylY, joint, lathe, loft, PI, put, ringY, rod } from './rig.js'
import { BOX, cycle, foot } from './unit.js'

const { HOLD } = P
const { STEEL, IRON, GOLD, MAIL, LEATHER, CREAM, WOOD } = G

/** Luk do levé ruky podle toho, co jednotka dělá. */
const armed = (b, { anim, t }, opt) => {
  const f = anim === 'fight'
  G.bow(b.L.hold, { ...opt, draw: f ? P.drawAt(t) : 0, arrow: f && P.nocked(t) })
  return b
}
const bowman = (model, over = {}) => foot({ speed: 0.96, hold: HOLD.bow, fight: P.shootBow, hit: 0.56, model, ...over })

const bows = {
  archer: bowman((team, c) => {
    const b = G.human({ sleeve: 0xcbb88e, trousers: 0x6b5a44 })
    G.tunic(b, team, { hem: -0.16 })
    G.belt(b)
    G.hood(b, team)
    G.quiver(b)
    return armed(b, c, { size: 0.66 })
  }),
  longbowman: bowman((team, c) => {
    const b = G.human({ sleeve: 0x5f6b35, trousers: 0x55452f })
    G.tunic(b, team, { hem: -0.2 })
    G.belt(b)
    G.hair(b, 0x8a5226)
    // klobouk se zahnutou krempou a perem
    cloth(b.head, lathe(0.125, 0.115, 0.13, 0.13, 0.085, 0.14, 0.07, 0.19, 0, 0.215), 0x5f6b35, 0.08, 5)
    put(b.head, coneZ(0.06, 0.13, 8), 0x5f6b35, 0, 0.13, 0.11)
    put(b.head, ball(1, 0.01, 0.1, 0.022), CREAM, 0.08, 0.22, -0.05, -0.7, 0, -0.2)
    G.quiver(b)
    return armed(b, c, { size: 0.95, color: 0xa06a34 })
  }, { box: BOX.pole, reach: 2 }),
  eliteLongbowman: bowman((team, c) => {
    const b = G.human({ sleeve: MAIL, trousers: 0x55452f, boots: 0x3b2a1d })
    G.surcoat(b, team)
    G.pauldrons(b, STEEL, 0.06)
    G.kettleHat(b, { band: team })
    G.quiver(b)
    return armed(b, c, { size: 1.0, color: 0xa06a34, tips: CREAM })
  }, { box: BOX.pole, reach: 2 }),
}

function plumed(team, c, elite) {
  const b = G.human({ skin: G.TAN, sleeve: G.TAN, trousers: G.TAN, bare: true, bulk: 0.95 })
  loft(b.spine, [[-0.02, 0, 0.098, 0.072], [0.08, 0, 0.098, 0.072], [0.2, 0.005, 0.12, 0.085], [0.29, 0, 0.115, 0.072], [0.34, 0, 0.05, 0.05]], elite ? 0xd9c08a : G.TAN, { amount: elite ? 0.16 : 0.03, seed: 5 })
  cloth(b.hips, lathe(0.14, -0.17, 0.118, -0.03, 0.1, 0.06), team, 0.06, 6).scale.z = 0.88
  put(b.spine, ringY(0.106, 0.016), GOLD, 0, 0.01, 0).scale.z = 0.8
  put(b.spine, ringY(0.08, 0.02), team, 0, 0.32, 0.01, 0.25, 0, 0)
  put(b.head, ball(0.076, 0.98, 1, 1), 0x1d1713, 0, 0.1, -0.014)
  put(b.head, ringY(0.08, 0.017), GOLD, 0, 0.13, 0)
  // velký vějíř per, podle něj se pozná na dálku
  G.feathers(b.head, [team, 0x1f8f7a, team, CREAM], { n: elite ? 13 : 9, len: elite ? 0.4 : 0.32, spread: elite ? 3.1 : 2.5, wide: 0.05, tilt: -0.3 })
  if (elite) G.cape(b, team, { len: 0.5 })
  G.quiver(b, { color: 0xb8893c, fletch: 0x1f8f7a })
  return armed(b, c, { size: 0.62, tips: GOLD })
}
const plumes = {
  plumedArcher: bowman((team, c) => plumed(team, c, false), { speed: 1.2, stride: 1.9 }),
  elitePlumedArcher: bowman((team, c) => plumed(team, c, true), { speed: 1.2, stride: 1.9 }),
}

const loaded = ({ anim, t }) => (anim !== 'fight' || t < 0.45 || t > 0.9 ? 1 : t < 0.66 ? 0 : (t - 0.66) / 0.24)
const crossbows = {
  crossbowman: foot({
    speed: 0.96, hold: HOLD.crossbow, fight: P.shootCrossbow, hit: 0.45,
    model(team, c) {
      const b = G.human({ sleeve: 0xb7a67c, trousers: 0x5d5a57, boots: 0x3b2a1d })
      G.surcoat(b, team, { hem: -0.17, cross: null, mail: 0x8a7650 })
      G.kettleHat(b)
      G.quiver(b, { x: 0.07 })
      G.crossbow(b.R.hold, { size: 0.5, draw: loaded(c) })
      return b
    },
  }),
  arbalester: foot({
    speed: 0.96, hold: HOLD.crossbow, fight: P.shootCrossbow, hit: 0.45,
    model(team, c) {
      const b = G.human({ sleeve: MAIL, trousers: MAIL, greaves: STEEL, skin: 0x5a4632 })
      G.cuirass(b, team)
      G.pauldrons(b, STEEL, 0.078)
      G.kettleHat(b, { band: team })
      // pavéza na zádech
      const p = joint(b.spine, 0, 0.1, -0.15)
      put(p, box(0.27, 0.46, 0.022), IRON)
      put(p, box(0.235, 0.425, 0.026), team, 0, 0, -0.003)
      put(p, box(0.045, 0.42, 0.03), CREAM, 0, 0, -0.005)
      G.crossbow(b.R.hold, { size: 0.62, draw: loaded(c), steel: true })
      return b
    },
  }),
}

const thrower = ({ anim, t }) => anim !== 'fight' || t < 0.5 || t > 0.8
function spareJavelins(b, n = 3) {
  const q = joint(b.spine, 0.05, 0.15, -0.13)
  q.rotation.set(-PI / 2 + 0.1, 0, 0)
  for (let i = 0; i < n; i++) {
    const h = joint(q, (i - 1) * 0.03, 0, 0)
    h.rotation.y = 0.35 + (i - 1) * 0.07
    G.javelin(h, { len: 0.66, back: 0.32 })
  }
}
const throwers = {
  skirmisher: foot({
    speed: 0.96, hold: HOLD.javelin, fight: P.toss, time: 1.3,
    model(team, c) {
      const b = G.human({ sleeve: 0xd8c9a0, trousers: 0xb59a6a, boots: 0x5a3b22 })
      G.tunic(b, team, { hem: -0.12 })
      G.belt(b)
      G.hair(b, 0x3f2716, { beard: false })
      put(b.head, ringY(0.078, 0.014), team, 0, 0.12, 0)
      spareJavelins(b)
      if (thrower(c)) G.javelin(b.R.hold)
      G.roundShield(b, 0xb98a52, { r: 0.12, rim: LEATHER, mark: null, boss: IRON })
      return b
    },
  }),
  eliteSkirmisher: foot({
    speed: 0.96, hold: HOLD.javelin, fight: P.toss, time: 1.3,
    model(team, c) {
      const b = G.human({ sleeve: MAIL, trousers: 0x6b5a44, boots: 0x3b2a1d })
      G.surcoat(b, team, { hem: -0.15, cross: null })
      G.nasalHelm(b, { trim: IRON })
      G.plumes(b.head, team, 0.22, 0, 0.9)
      spareJavelins(b, 4)
      if (thrower(c)) G.javelin(b.R.hold, { len: 0.8 })
      G.roundShield(b, team, { r: 0.15, mark: 'ring' })
      return b
    },
  }),
}

const handCannoneer = foot({
  speed: 0.96, hold: HOLD.gun, fight: P.shootCrossbow, time: 1.73, hit: 0.45,
  model(team, { anim, t }) {
    const b = G.human({ sleeve: 0x3e3b37, trousers: 0xcfc3a6, boots: 0x2b211a })
    // prošívanice s bandalírem a prachovnicemi, široký klobouk
    G.tunic(b, team, { hem: -0.2, grow: 1.05 })
    G.belt(b, { r: 0.12 })
    put(b.spine, box(0.036, 0.42, 0.02), LEATHER, 0, 0.16, 0.112, 0.02, 0, -0.65)
    for (let i = -2; i < 3; i++) put(b.spine, cylY(0.016, 0.016, 0.055), 0xc9a56c, i * 0.045, 0.145 + i * 0.058, 0.128)
    G.hair(b, 0x33241a)
    cloth(b.head, lathe(0.185, 0.115, 0.175, 0.128, 0.085, 0.14, 0.076, 0.195, 0, 0.21), 0x383430, 0.08, 5)
    put(b.head, ringY(0.084, 0.014), team, 0, 0.15, 0)
    G.plumes(b.head, CREAM, 0.17, -0.03, 0.9)
    const h = b.R.hold
    put(h, rod(0.02, 0.018, 0.42, -0.3), WOOD)
    put(h, rod(0.036, 0.04, 0.36, 0.1, 10), 0x4b4f55)
    for (const z of [0.14, 0.28, 0.43]) put(h, rod(0.046, 0.046, 0.03, z, 10), 0x34373c)
    if (anim === 'fight' && t >= 0.45 && t < 0.85) G.blast(joint(h, 0, 0, 0.48), (t - 0.45) / 0.4)
    return b
  },
  box: BOX.pole, reach: 2,
})

// ---- mnich ----

function monk(team, { anim }) {
  const b = G.human({ sleeve: 0x6a4a30, trousers: 0x6a4a30, boots: 0x7a5636 })
  // kutna po kotníky, škapulíř a kápě v barvě hráče
  cloth(b.hips, lathe(0.165, -0.38, 0.15, -0.2, 0.125, -0.03, 0.1, 0.06), 0x6a4a30, 0.07, 15).scale.z = 0.95
  G.tunic(b, 0x6a4a30, { hem: -0.1, flare: 0.14 })
  for (const s of [1, -1]) put(b.spine, box(0.13, 0.55, 0.012), team, 0, 0.02, s * 0.125, s * -0.1, 0, 0)
  cloth(b.spine, lathe(0.155, 0.22, 0.135, 0.3, 0.085, 0.36, 0.05, 0.37), team, 0.06, 12).scale.z = 0.92
  put(b.spine, ringY(0.13, 0.012), 0xe8dcc0, 0, 0.02, 0).scale.z = 0.92
  // tonzura a vousy
  put(b.head, ringY(0.062, 0.022), 0x8a8078, 0, 0.115, -0.004)
  put(b.head, ball(0.045, 1, 1.4, 0.8), 0xb5aca0, 0, 0.025, 0.045)
  if (anim === 'relic' || anim === 'relicIdle') {
    const g = joint(b.spine, 0, 0.12, 0.27)
    put(g, box(0.19, 0.12, 0.13), GOLD)
    put(g, box(0.2, 0.02, 0.14), 0xfff0a8, 0, 0.0, 0)
    for (const x of [-1, 1]) put(g, cone(0.022, 0.07, 6), 0xffe88a, x * 0.075, 0.12, 0)
    put(g, cone(0.085, 0.09, 4), 0xf4cf57, 0, 0.1, 0, 0, PI / 4, 0)
    put(g, box(0.016, 0.1, 0.016), 0xfff6c8, 0, 0.18, 0)
    put(g, box(0.06, 0.016, 0.016), 0xfff6c8, 0, 0.19, 0)
    put(g, ball(0.02), 0xc8301a, 0, 0, 0.068)
  } else {
    // berla
    const h = b.R.hold
    put(h, rod(0.013, 0.013, 0.95, -0.5), WOOD)
    put(h, box(0.02, 0.17, 0.02), GOLD, 0, 0, 0.5, 0, 0, PI / 2)
    put(h, box(0.02, 0.02, 0.17), GOLD, 0, 0, 0.51)
    put(h, ball(0.026), GOLD, 0, 0, 0.44)
  }
  return b
}
const RELIC = { R: [-0.12, 0.08, 0.24], w: [0, 0, 1], L: [0.12, 0.08, 0.24] }
const monks = {
  monk: foot({
    speed: 0.7, stride: 1.25, hold: { ...HOLD.upright, R: [-0.2, 0.1, 0.14] }, step: { ground: 0.52, lift: 0.08, lean: 0.06 }, model: monk,
    anims: { convert: { frames: 6, time: 1.6 }, heal: { frames: 6, time: 1.6 }, relic: { frames: 8, time: cycle(1.25, 0.7) }, relicIdle: { frames: 4, time: 3 } },
    poses: {
      convert: P.convert,
      heal: P.heal,
      relic: (b, t, o) => P.walk(b, t, { ...o, hold: RELIC }),
      relicIdle: (b, t) => P.idle(b, t, { hold: RELIC }),
    },
  }),
}

export const ARCHERS = { ...bows, ...plumes, ...crossbows, ...throwers, handCannoneer, ...monks }
