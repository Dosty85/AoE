import * as G from './gear.js'
import { ball, box, cloth, coneZ, joint, lathe, limb, plate, put, ring, rod, PI } from './rig.js'
import { rng } from '../studio.js'
import * as P from './poses.js'
import { cycle, foot } from './unit.js'

// Vesničan a vesničanka: stejné animace, jiné oblečení. Nástroj se mění podle práce.

const { HOLD } = P
const LOADS = {
  carryWood(b) {
    const g = joint(b.spine, -0.12, 0.4, 0.03)
    g.rotation.set(0.12, 0.12, 0)
    for (const [x, y] of [[-0.05, 0], [0.045, 0.01], [-0.005, 0.075]]) {
      put(g, rod(0.043, 0.04, 0.62, -0.31), 0x6a4b2e, x, y, 0)
      for (const z of [-0.312, 0.312]) put(g, rod(0.033, 0.033, 0.006, 0), 0xcfae78, x, y, z)
    }
  },
  carryGold: (b) => tray(b, [0xf2c230, 0xd99f1c, 0xffdc62]),
  carryStone: (b) => tray(b, [0xa9a69e, 0x8d8a83, 0xc0bdb5]),
  carryFood(b) {
    const g = joint(b.spine, 0, 0.05, 0.25)
    basket(g, 1.35)
    const r = rng(8)
    for (let i = 0; i < 16; i++) put(g, ball(0.034), r.pick([0xc8301a, 0xd9a03a, 0x7f9c3a, 0xc8301a]), r.around(0.09), 0.02 + r(0.03), r.around(0.09))
  },
}
const basket = (g, s = 1) => {
  const o = joint(g)
  o.scale.setScalar(s)
  cloth(o, lathe(0, -0.1, 0.07, -0.1, 0.095, 0.0, 0.085, 0), 0xb08a4c, 0.2, 6)
  put(o, ring(0.08, 0.008, PI), 0x8a6238)
}
/** Nůše na zádech plná kamenů. */
const tray = (b, colors) => {
  const g = joint(b.spine, 0, 0.12, -0.2)
  put(g, lathe(0, -0.12, 0.075, -0.12, 0.13, 0.12, 0.118, 0.12, 0.07, -0.1), 0x9a7440).scale.z = 0.85
  for (const y of [-0.05, 0.05]) put(g, lathe(0.108 + y * 0.45, y - 0.012, 0.112 + y * 0.45, y + 0.012), 0x5f4526).scale.z = 0.87
  const r = rng(9)
  for (let i = 0; i < 15; i++) put(g, box(0.075, 0.06, 0.07), r.pick(colors), r.around(0.075), 0.12 + r(0.05), r.around(0.06), r(3), r(3), r(3))
  for (const s of [-1, 1]) put(b.spine, box(0.024, 0.26, 0.012), 0x4a3018, s * 0.075, 0.22, 0.095, -0.12, 0, 0)
}

const TOOLS = {
  chop: (b) => G.axe(b.R.hold, { len: 0.62, s: 1.15, back: 0.25 }),
  mine(b) {
    G.shaft(b.R.hold, 0.62, 0.25)
    // oblouk hrotů napříč násadou, hroty na ±y
    for (const s of [-1, 1]) put(b.R.hold, coneZ(0.022, 0.19, 6), 0x9aa1a9, 0, s * 0.1, 0.325, s * 1.32, 0, 0)
    put(b.R.hold, box(0.04, 0.05, 0.05), G.IRON, 0, 0, 0.35)
  },
  forage(b) {
    basket(joint(b.L.hold, 0, -0.03, 0.03))
    const r = rng(3)
    for (let i = 0; i < 12; i++) put(b.L.hold, ball(0.02), 0xc8301a, r.around(0.055), -0.035, 0.03 + r.around(0.055))
  },
  build(b) {
    G.hammer(b.R.hold, { len: 0.36 })
    put(b.L.hold, box(0.09, 0.03, 0.46), 0xb98a52, 0, -0.02, 0.05, 0.25, PI / 2, 0)
  },
  farm(b) {
    G.shaft(b.R.hold, 0.95, 0.28)
    put(b.R.hold, box(0.13, 0.15, 0.016), 0x9aa1a9, 0, -0.07, 0.66, 0.35, 0, 0)
  },
}
for (const a of ['idle', 'walk', 'fight', 'die']) TOOLS[a] = (b) => G.axe(b.R.hold, { len: 0.44 })

function man(team) {
  const b = G.human()
  G.tunic(b, team)
  G.belt(b)
  G.pouch(b)
  cloth(b.spine, lathe(0.075, 0.3, 0.1, 0.32, 0.07, 0.365, 0.045, 0.36), 0xcdbb8e, 0.06, 4)
  G.hair(b)
  G.strawHat(b, team)
  return b
}
function woman(team) {
  const b = G.human({ bulk: 0.88, sleeve: 0xe6dac0, trousers: 0x5a4632 })
  // sukně po kotníky, zástěra a šátek
  cloth(b.hips, lathe(0.185, -0.36, 0.165, -0.2, 0.125, -0.03, 0.09, 0.06), 0x7c5a3a, 0.07, 15).scale.z = 0.95
  G.tunic(b, team, { hem: -0.11, flare: 0.135, grow: 0.94 })
  put(b.hips, plate(0.014, -0.06, 0.05, 0.06, 0.05, 0.085, -0.27, -0.085, -0.27), G.CREAM, 0, 0, 0.142, -0.16, 0, 0)
  G.belt(b, { r: 0.108 })
  G.hair(b, 0x6e4423, { beard: false })
  G.kerchief(b, team)
  put(b.head, limb(0.02, 0.012, 0.13), 0x6e4423, 0.03, 0.03, -0.075)
  return b
}

const CARRY = {
  carryWood: { R: [-0.15, 0.42, 0.16], w: [0, 0, 1], L: [0.17, 0.05, 0.07], Rp: [-1, -0.4, 0.3] },
  carryGold: { R: [-0.08, 0.2, 0.14], w: [0, 0, 1], L: [0.08, 0.2, 0.14] },
  carryStone: { R: [-0.08, 0.2, 0.14], w: [0, 0, 1], L: [0.08, 0.2, 0.14] },
  carryFood: { R: [-0.12, 0.01, 0.25], w: [0, 0, 1], L: [0.12, 0.01, 0.25] },
}
const SPEED = 0.8
const STRIDE = 1.55
const villager = (dress) =>
  foot({
    model(team, { anim }) {
      const b = dress(team)
      ;(TOOLS[anim] ?? LOADS[anim])(b)
      return b
    },
    speed: SPEED,
    stride: STRIDE,
    fight: P.slash,
    hold: HOLD.arm,
    anims: {
      chop: { frames: 8, time: 1.1, hit: 0.6 },
      mine: { frames: 8, time: 1.25, hit: 0.6 },
      forage: { frames: 6, time: 1.6 },
      build: { frames: 8, time: 0.9, hit: 0.6 },
      farm: { frames: 8, time: 1.5, hit: 0.52 },
      ...Object.fromEntries(Object.keys(LOADS).map((k) => [k, { frames: 8, time: cycle(STRIDE, SPEED) }])),
    },
    poses: {
      chop: P.chop,
      mine: P.mine,
      forage: P.forage,
      build: P.build,
      farm: P.farm,
      ...Object.fromEntries(Object.keys(LOADS).map((k) => [k, (b, t, o) => P.walk(b, t, { ...o, hold: CARRY[k], lean: k === 'carryFood' ? 0.04 : k === 'carryWood' ? 0.15 : 0.3 })])),
    },
  })

export const VILLAGERS = { villager: villager(man), villagerWoman: villager(woman) }
