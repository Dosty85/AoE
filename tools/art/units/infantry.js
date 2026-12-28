import * as G from './gear.js'
import * as P from './poses.js'
import { ball, box, cloth, cone, joint, lathe, limb, loft, PI, put, ringY } from './rig.js'
import { BOX, foot } from './unit.js'

const { HOLD } = P
const { STEEL, IRON, GOLD, MAIL, LEATHER, CREAM, WOOD } = G

// ---- meč ----

const swordsmen = {
  militia: foot({
    speed: 0.9, hold: HOLD.arm, fight: P.slash,
    model(team) {
      const b = G.human({ sleeve: 0xcbb88e, trousers: 0x6b5a44 })
      G.tunic(b, team, { hem: -0.17 })
      G.belt(b)
      G.hair(b, 0x4a2f1a)
      G.cap(b, 0x7a5433)
      G.sword(b.R.hold, { len: 0.27, hilt: IRON })
      G.roundShield(b, team, { r: 0.14, rim: WOOD, mark: null, boss: IRON })
      return b
    },
  }),
  manAtArms: foot({
    speed: 0.96, hold: HOLD.arm, fight: P.slash,
    model(team) {
      const b = G.human({ sleeve: MAIL, trousers: 0x5d5a57, boots: 0x3b2a1d, skin: 0x5a4632 })
      G.surcoat(b, team, { cross: null })
      G.nasalHelm(b, { trim: IRON })
      G.sword(b.R.hold, { len: 0.36 })
      G.roundShield(b, team, { r: 0.175 })
      return b
    },
  }),
  longSwordsman: foot({
    speed: 0.96, hold: HOLD.arm, fight: P.slash,
    model(team) {
      const b = G.human({ sleeve: MAIL, trousers: MAIL, boots: 0x3b2a1d, skin: 0x5a4632 })
      G.surcoat(b, team)
      G.pauldrons(b, STEEL, 0.062)
      G.nasalHelm(b, { tall: 0.05 })
      G.sword(b.R.hold, { len: 0.46, w: 0.038 })
      G.heaterShield(b, team, { kite: true })
      return b
    },
  }),
  twoHandedSwordsman: foot({
    speed: 0.96, hold: { ...HOLD.shoulder, grip: [-0.1] }, fight: P.cleave,
    model(team) {
      const b = G.human({ sleeve: MAIL, trousers: MAIL, greaves: STEEL, skin: 0x5a4632 })
      G.surcoat(b, team)
      G.pauldrons(b, STEEL, 0.075)
      G.vambraces(b, STEEL)
      G.kettleHat(b, { band: team })
      G.sword(b.R.hold, { len: 0.64, w: 0.044, grip: 0.2 })
      return b
    },
  }),
  champion: foot({
    speed: 0.96, hold: { ...HOLD.shoulder, grip: [-0.1] }, fight: P.cleave,
    model(team) {
      const b = G.human({ sleeve: STEEL, trousers: 0x9aa2ab, greaves: STEEL, skin: IRON })
      G.cuirass(b, team, { trim: GOLD })
      G.pauldrons(b, STEEL, 0.085)
      G.vambraces(b, STEEL)
      G.cape(b, team, { len: 0.6 })
      G.greatHelm(b, { plume: team })
      G.sword(b.R.hold, { len: 0.7, w: 0.05, grip: 0.2 })
      return b
    },
  }),
}

// ---- kopí ----

const spearmen = {
  spearman: foot({
    speed: 1, hold: HOLD.upright, fight: P.thrust, time: 1.3, box: BOX.pole, reach: 2,
    model(team) {
      const b = G.human({ sleeve: 0xcbb88e, trousers: 0x6b5a44 })
      G.tunic(b, team, { hem: -0.18 })
      G.belt(b)
      G.hair(b, 0x5a371d)
      G.cap(b, IRON, LEATHER)
      G.spear(b.R.hold, { len: 1.15, back: 0.6 })
      G.roundShield(b, team, { r: 0.15, rim: WOOD, mark: null, boss: IRON })
      return b
    },
  }),
  pikeman: foot({
    speed: 1, hold: { ...HOLD.port, w: [0.12, 1, 0.12] }, fight: P.thrust, opt: { grip: 0.26 }, time: 1.3, box: BOX.pole, reach: 2.2,
    model(team) {
      const b = G.human({ sleeve: 0xa79468, trousers: 0x5d5a57, boots: 0x3b2a1d })
      G.surcoat(b, team, { hem: -0.17, cross: null, mail: LEATHER })
      G.pauldrons(b, LEATHER, 0.062)
      G.kettleHat(b)
      G.spear(b.R.hold, { len: 1.72, back: 0.66, head: 0.15, r: 0.016 })
      return b
    },
  }),
  halberdier: foot({
    speed: 1, hold: { ...HOLD.port, w: [0.16, 1, 0.1] }, fight: P.cleave, opt: { grip: 0.26 }, time: 1.3, box: BOX.pole, reach: 2.2,
    model(team) {
      const b = G.human({ sleeve: MAIL, trousers: 0x5d5a57, greaves: STEEL })
      G.cuirass(b, team)
      G.pauldrons(b, STEEL, 0.075)
      G.vambraces(b, STEEL)
      G.kettleHat(b, { band: team })
      G.halberd(b.R.hold, { len: 1.5, back: 0.55 })
      return b
    },
  }),
}

// ---- orlí válečníci ----

const TEAL = 0x1f8f7a
function eagle(team, { grade }) {
  const b = G.human({ skin: G.TAN, sleeve: G.TAN, trousers: G.TAN, bare: true })
  loft(b.spine, [[-0.02, 0, 0.1, 0.075], [0.08, 0, 0.1, 0.075], [0.2, 0.005, 0.125, 0.088], [0.29, 0, 0.12, 0.075], [0.34, 0, 0.05, 0.05]], grade ? 0xd9c08a : G.TAN, { amount: grade ? 0.16 : 0.03, seed: 5 })
  // bederní rouška
  cloth(b.hips, lathe(0.125, -0.13, 0.115, -0.02, 0.1, 0.06), team, 0.06, 6).scale.z = 0.85
  for (const z of [0.105, -0.105]) put(b.hips, box(0.1, 0.25, 0.012), team, 0, -0.12, z)
  put(b.spine, ringY(0.108, 0.017), GOLD, 0, 0.0, 0).scale.z = 0.8
  put(b.spine, ringY(0.075, 0.018), grade > 1 ? GOLD : TEAL, 0, 0.32, 0.015, 0.3, 0, 0)
  // orlí hlava: zobák nad čelem, pera dozadu
  put(b.head, ball(0.088, 0.95, 1.0, 1.1), grade > 1 ? GOLD : 0x8a5a30, 0, 0.125, -0.015)
  put(b.head, ball(0.058, 0.95, 1.05, 0.9), G.TAN, 0, 0.075, 0.035)
  put(b.head, cone(0.036, 0.12), 0xf0b52a, 0, 0.13, 0.115, 2.0, 0, 0)
  for (const s of [-1, 1]) put(b.head, ball(0.015), 0xfff6dc, s * 0.055, 0.15, 0.062)
  G.feathers(b.head, [team, CREAM, team, TEAL], { n: 5 + grade * 2, len: 0.17 + grade * 0.05, y: 0.15, z: -0.05, tilt: -0.55 })
  if (grade)
    for (const [a, s] of [[b.R, -1], [b.L, 1]])
      for (let i = 0; i < 4 + grade; i++) put(a.elbow, ball(1, 0.012, 0.06 + grade * 0.018, 0.026), i % 2 ? CREAM : team, s * 0.03, -0.02 - i * 0.026, -0.05, 0.9, 0, s * 0.4)
  if (grade > 1) {
    const back = joint(b.spine, 0, 0.18, -0.08)
    G.feathers(back, [team, TEAL, CREAM], { n: 11, len: 0.42, spread: 3.6, y: 0, tilt: -0.35, wide: 0.05 })
  }
  for (const l of [b.RL, b.LL]) put(l.knee, ringY(0.044, 0.013), grade ? GOLD : CREAM, 0, -0.03, 0)
  if (grade) G.macuahuitl(b.R.hold, { len: 0.34 + grade * 0.05 })
  else G.spear(b.R.hold, { len: 0.72, back: 0.26 })
  G.roundShield(b, team, { r: 0.135 + grade * 0.012, rim: GOLD, mark: 'ring', boss: TEAL })
  for (let i = 0; i < 5; i++) put(b.shield, ball(1, 0.013, 0.05, 0.007), i % 2 ? CREAM : TEAL, (i - 2) * 0.045, -0.17 + Math.abs(i - 2) * 0.012, 0.045)
  return b
}
const eagles = {
  eagleScout: foot({ speed: 1.1, stride: 1.9, hold: HOLD.arm, fight: P.thrust, model: (team) => eagle(team, { grade: 0 }) }),
  eagleWarrior: foot({ speed: 1.15, stride: 1.9, hold: HOLD.arm, fight: P.slash, model: (team) => eagle(team, { grade: 1 }) }),
  eliteEagleWarrior: foot({ speed: 1.3, stride: 2, hold: HOLD.arm, fight: P.slash, model: (team) => eagle(team, { grade: 2 }) }),
}

// ---- unikátní pěšáci ----

function axeman(team, { t, anim }, elite) {
  const b = G.human({ sleeve: elite ? MAIL : 0xd8c9a0, trousers: 0x8a7a52, boots: 0x5a3b22, bulk: 1.06 })
  if (elite) G.surcoat(b, team, { hem: -0.17, cross: null })
  else {
    G.tunic(b, team, { hem: -0.15, grow: 1.05 })
    G.belt(b, { r: 0.12 })
  }
  // knír a dlouhé světlé vlasy
  G.hair(b, 0xc98f3a, { beard: false, long: true })
  put(b.head, ball(0.026, 2.3, 0.7, 1), 0xc98f3a, 0, 0.055, 0.07)
  if (elite) {
    put(b.head, lathe(0.09, 0.11, 0.085, 0.15, 0.05, 0.2, 0, 0.215), STEEL)
    put(b.head, ringY(0.089, 0.012), GOLD, 0, 0.118, 0)
    for (const s of [-1, 1]) put(b.head, ball(1, 0.01, 0.075, 0.03), team, s * 0.08, 0.22, -0.02, -0.3, 0, -s * 0.35)
    G.pauldrons(b, STEEL, 0.066)
  } else put(b.head, limb(0.018, 0.01, 0.17), 0xc98f3a, 0.05, 0.05, -0.05)
  if (anim !== 'fight' || t < 0.5 || t > 0.8) G.axe(b.R.hold, { len: 0.4, s: elite ? 1.45 : 1.25, both: elite })
  // zásoba seker za pasem a jedna v levé
  for (const s of [-1, 1]) {
    const h = joint(b.spine, s * 0.09, 0.05, -0.12)
    h.rotation.set(1.2, 0, s * 0.3)
    G.axe(h, { len: 0.3, s: 0.8 })
  }
  return b
}
function berserk(team, elite) {
  const b = G.human({ sleeve: elite ? MAIL : G.SKIN, trousers: 0x5d4a36, boots: 0x6b4c30, bulk: 1.12 })
  if (elite) G.surcoat(b, team, { hem: -0.16, cross: null })
  else {
    loft(b.spine, [[-0.02, 0, 0.115, 0.085], [0.08, 0, 0.115, 0.085], [0.2, 0.01, 0.145, 0.1], [0.29, 0, 0.14, 0.085], [0.34, 0, 0.05, 0.05]], G.SKIN, { amount: 0.03, seed: 5 })
    cloth(b.hips, lathe(0.15, -0.15, 0.13, -0.04, 0.115, 0.06), team, 0.06, 6).scale.z = 0.85
    put(b.spine, box(0.045, 0.42, 0.02), LEATHER, 0, 0.15, 0.088, 0.02, 0, 0.7)
  }
  G.belt(b, { r: 0.124 })
  // medvědí kůže přes ramena a hlavu
  const fur = 0x4d3522
  cloth(b.spine, lathe(0.18, 0.2, 0.155, 0.28, 0.1, 0.36, 0.07, 0.38), fur, 0.35, 31).scale.z = 0.95
  G.cape(b, fur, { len: 0.52, wide: 0.17, amount: 0.35 })
  G.hair(b, 0xb5651f, { long: true })
  put(b.head, ball(0.046, 1.1, 1.7, 0.9), 0xb5651f, 0, 0.0, 0.05)
  if (elite) {
    put(b.head, lathe(0.09, 0.1, 0.086, 0.14, 0.055, 0.2, 0, 0.22), STEEL)
    put(b.head, box(0.15, 0.035, 0.03), GOLD, 0, 0.108, 0.075)
  } else {
    put(b.head, ball(0.092, 1, 0.85, 1.05), fur, 0, 0.145, -0.012)
    put(b.head, ball(0.045, 0.9, 0.7, 1.2), fur, 0, 0.15, 0.085)
    put(b.head, ball(0.014), 0x1a1512, 0, 0.155, 0.137)
  }
  for (const s of [-1, 1]) put(b.head, ball(0.026, 1, 1, 0.6), fur, s * 0.066, 0.215, -0.02)
  G.axe(b.R.hold, { len: 0.56, s: elite ? 1.7 : 1.4 })
  G.roundShield(b, team, { r: 0.18, rim: WOOD, mark: 'quarter', boss: IRON })
  return b
}

/** Okno místo štítu: rám, kříž, sklo a cár záclony. */
function windowShield(b, team, elite) {
  const s = (b.shield = joint(b.L.elbow, 0, -0.08, 0))
  const [w, h] = elite ? [0.4, 0.52] : [0.36, 0.46]
  const wood = elite ? 0x6b3f1f : 0x8f5f33
  for (const x of [-1, 1]) for (const y of [-1, 1]) put(s, box(w * 0.38, h * 0.41, 0.012), 0xaed3de, x * w * 0.23, y * h * 0.24, 0.06)
  for (const x of [-1, 0, 1]) put(s, box(x ? 0.044 : 0.03, h + 0.04, 0.04), wood, (x * w) / 2, 0, 0.06)
  for (const y of [-1, 0, 1]) put(s, box(w + 0.05, y ? 0.044 : 0.03, 0.042), y < 0 ? 0xa87844 : wood, 0, (y * h) / 2, 0.061)
  put(s, box(w * 0.36, h * 0.42, 0.014), team, w * 0.24, h * 0.24, 0.074)
  if (elite) for (const x of [-1, 1]) for (const y of [-1, 1]) put(s, box(0.075, 0.075, 0.05), GOLD, (x * w) / 2, (y * h) / 2, 0.062)
}
function defenestrator(team, elite) {
  const b = G.human({ sleeve: 0x2d2b27, trousers: 0xcfc3a6, boots: 0x2b211a, bulk: 1.2 })
  // kabátec přes břicho, bílé okruží, široké kalhoty
  loft(b.spine, [[-0.14, 0, 0.175, 0.135], [-0.03, 0.005, 0.155, 0.125], [0.08, 0.02, 0.165, 0.145], [0.2, 0.01, 0.165, 0.125], [0.3, 0, 0.14, 0.09], [0.35, 0, 0.05, 0.05]], team, { amount: 0.05, seed: 7, seg: 16 })
  for (let i = 0; i < 5; i++) put(b.spine, ball(0.013), GOLD, 0, -0.05 + i * 0.075, 0.137 + (i === 2 || i === 1 ? 0.022 : i === 3 ? 0.01 : 0))
  put(b.spine, ringY(0.165, 0.018), LEATHER, 0, -0.03, 0.005).scale.z = 0.82
  cloth(b.spine, lathe(0.11, 0.335, 0.135, 0.35, 0.11, 0.372, 0.05, 0.37), 0xf4efe2, 0.12, 8)
  for (const l of [b.RL, b.LL]) put(l.hip, ball(0.09, 1, 1.15, 1), 0x2d2b27, 0, -0.07, 0)
  G.hair(b, 0x3a2516)
  put(b.head, cone(0.03, 0.09), 0x3a2516, 0, -0.01, 0.055, PI * 0.95, 0, 0)
  // baret s perem, elitní má helmu
  if (elite) {
    G.pauldrons(b, STEEL, 0.085)
    put(b.head, lathe(0.125, 0.105, 0.09, 0.13, 0.085, 0.17, 0.04, 0.225, 0, 0.235), STEEL)
    put(b.head, box(0.012, 0.07, 0.17), STEEL, 0, 0.225, 0)
  } else {
    cloth(b.head, lathe(0.13, 0.125, 0.135, 0.145, 0.09, 0.18, 0, 0.19), 0x2d2b27, 0.1, 13)
    put(b.head, ringY(0.088, 0.013), GOLD, 0, 0.125, 0)
  }
  G.plumes(b.head, CREAM, 0.16, -0.02, 1.1)
  G.hammer(b.R.hold, { len: elite ? 0.58 : 0.5, s: elite ? 1.5 : 1.25 })
  windowShield(b, team, elite)
  return b
}

/** Hliněný obr: hranatý, bez krku, na čele lístek se šémem. */
function golem(team) {
  const clay = 0x9a6a45
  const dark = 0x74492c
  const b = G.human({ skin: clay, sleeve: clay, trousers: clay, boots: dark, bulk: 1.55 })
  const o = { amount: 0.16, seed: 44, seg: 9 }
  loft(b.spine, [[-0.12, 0, 0.14, 0.12], [0.0, 0, 0.15, 0.125], [0.12, 0.01, 0.2, 0.15], [0.25, 0, 0.235, 0.16], [0.34, -0.01, 0.17, 0.13], [0.38, 0, 0.08, 0.08]], clay, o)
  for (const a of [b.R, b.L]) {
    loft(a.shoulder, [[0.07, 0, 0.05, 0.05], [0.02, 0, 0.1, 0.1], [-0.08, 0, 0.09, 0.09], [-0.16, 0, 0.065, 0.065]], clay, o)
    loft(a.elbow, [[0.03, 0, 0.06, 0.06], [-0.06, 0, 0.09, 0.09], [-0.15, 0, 0.08, 0.08]], clay, { ...o, seed: 45 })
    put(a.hand, ball(0.088, 1, 1.05, 1.1), dark, 0, -0.03, 0.01)
  }
  // hlava bez krku, svítící oči, papírek na čele
  put(b.head, ball(0.108, 1, 1.02, 1), clay, 0, 0.05, 0.01)
  put(b.head, box(0.17, 0.035, 0.05), dark, 0, 0.082, 0.09)
  for (const s of [-1, 1]) put(b.head, ball(0.019), 0xffd34a, s * 0.042, 0.052, 0.105)
  put(b.head, box(0.07, 0.012, 0.02), 0x3a2416, 0, -0.005, 0.105)
  put(b.head, box(0.085, 0.06, 0.012), 0xfffbe8, 0, 0.125, 0.093, -0.35, 0, 0)
  for (const y of [0.137, 0.12]) put(b.head, box(0.055, 0.007, 0.014), 0x2a2a30, 0, y, 0.0965 + (0.125 - y) * 0.3, -0.35, 0, 0)
  // bederní plachta v barvě hráče a trhliny s mechem
  cloth(b.hips, lathe(0.185, -0.17, 0.17, -0.05, 0.15, 0.05), team, 0.06, 6).scale.z = 0.9
  put(b.spine, ringY(0.2, 0.03), team, 0, 0.14, 0, 0, 0, 0.62).scale.z = 0.8
  for (const [x, y, z] of [[-0.18, 0.31, 0.03], [0.12, 0.33, -0.08], [0.19, 0.29, 0.02]]) put(b.spine, ball(0.045, 1.2, 0.5, 1), 0x6f7f3a, x, y, z)
  return b
}

const uniques = {
  throwingAxeman: foot({ speed: 1, hold: HOLD.arm, fight: P.toss, model: (team, c) => axeman(team, c, false) }),
  eliteThrowingAxeman: foot({ speed: 1, hold: HOLD.arm, fight: P.toss, model: (team, c) => axeman(team, c, true) }),
  berserk: foot({ speed: 1.05, stride: 1.8, hold: HOLD.arm, fight: P.slash, model: (team) => berserk(team, false) }),
  eliteBerserk: foot({ speed: 1.05, stride: 1.8, hold: HOLD.arm, fight: P.slash, model: (team) => berserk(team, true) }),
  defenestrator: foot({ speed: 1, hold: HOLD.arm, fight: P.slash, model: (team) => defenestrator(team, false) }),
  eliteDefenestrator: foot({ speed: 1, hold: HOLD.arm, fight: P.slash, model: (team) => defenestrator(team, true) }),
  golem: foot({
    speed: 0.75, stride: 1.1, scale: 1.5, box: BOX.rider, reach: 2, fight: P.slam, time: 1.4,
    hold: { R: [-0.27, 0.02, 0.08], w: [0, 0, 1], L: [0.27, 0.02, 0.08] },
    step: { ground: 0.56, lift: 0.1, lean: 0.1, bob: 0.03 },
    model: (team) => golem(team),
  }),
}

export const INFANTRY = { ...swordsmen, ...spearmen, ...eagles, ...uniques }
