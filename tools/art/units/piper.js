import * as G from './gear.js'
import { ball, box, cloth, cone, joint, lathe, loft, put, ringY, rod, sin, PI } from './rig.js'
import * as P from './poses.js'
import { crop, foot } from './unit.js'

// Krysař: půlený červenožlutý šat, špičatý klobouk s perem a píšťala u pusy. Barvu hráče na sobě nemá.

const [RED, YELLOW, PIPE, DARK] = [0xc22f1c, 0xf0be34, 0xd9a860, 0x3a2716]
/** Půlené látky: pravá strana červená, levá žlutá. */
const halves = (_y, _z, x) => (x > 0.001 ? YELLOW : RED)

function dress(anim) {
  const b = G.human({ sleeve: RED, trousers: YELLOW, boots: 0x5a2f1c })
  // levý rukáv žlutý, levá nohavice červená, ať je šat křížem
  for (const o of [b.L.shoulder, b.L.elbow]) recolor(o, RED, YELLOW)
  for (const o of [b.LL.hip, b.LL.knee]) recolor(o, YELLOW, RED)
  loft(b.spine, [[-0.2, 0, 0.17, 0.145], [-0.1, 0, 0.142, 0.12], [0.02, 0, 0.114, 0.095], [0.16, 0, 0.124, 0.1], [0.26, 0, 0.13, 0.1], [0.325, 0, 0.1, 0.08], [0.35, 0, 0.045, 0.04]], RED, { tint: halves, seg: 16, amount: 0.05 })
  // cípy na lemu a krátký plášť
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * PI + 0.3
    put(b.spine, cone(0.045, 0.1, 4), sin(a) > 0 ? YELLOW : RED, sin(a) * 0.155, -0.235, Math.cos(a) * 0.13, PI, 0, 0)
  }
  G.belt(b, { r: 0.118, color: DARK })
  cloth(b.spine, lathe(0.155, 0.24, 0.13, 0.3, 0.075, 0.36, 0.06, 0.38), 0x3f6b3a, 0.07, 12).scale.z = 0.9
  G.hair(b, 0x33211a, { beard: false, long: true })
  put(b.head, cone(0.028, 0.07, 6), 0x33211a, 0, 0.0, 0.07, PI - 0.25, 0, 0)
  // klobouk se širokou krempou, vpředu do zobáčku, a dlouhé pero
  const hat = joint(b.head, 0, 0.12, 0)
  hat.rotation.x = -0.1
  cloth(hat, lathe(0.155, -0.005, 0.15, 0.012, 0.09, 0.024, 0.082, 0.07, 0.05, 0.17, 0.018, 0.27, 0, 0.29), RED, 0.06, 5).scale.z = 1.25
  put(hat, ringY(0.09, 0.014), YELLOW, 0, 0.034, 0).scale.z = 1.2
  loft(hat, [[0.05, -0.02, 0.012, 0.012], [0.16, -0.1, 0.028, 0.03], [0.24, -0.22, 0.03, 0.034], [0.23, -0.33, 0.018, 0.02], [0.19, -0.38, 0.003, 0.003]], 0xf3efe2, { seg: 8 }).position.x = 0.075
  if (anim === 'run') put(b.R.hold, rod(0.013, 0.017, 0.36, -0.06), PIPE)
  else {
    const pipe = joint(b.head, 0, 0.055, 0.085)
    pipe.rotation.x = 0.42
    put(pipe, rod(0.014, 0.024, 0.4), PIPE)
    for (const z of [0.12, 0.17, 0.22, 0.27]) put(pipe, ball(0.009), DARK, 0, 0.017, z)
    put(pipe, rod(0.02, 0.03, 0.035, 0.38), 0x8a5a2c)
  }
  return b
}
function recolor(joint, from, to) {
  for (const o of joint.children) if (o.part?.color?.getHex() === from) o.part.color.set(to)
}

const PLAY = { R: [-0.03, 0.35, 0.2], w: [0.3, 0, 1], L: [0.035, 0.29, 0.28], n: [-0.3, 0, 1], Rp: [-1, -0.35, -0.1], Lp: [1, -0.35, -0.1] }

export const PIPER = foot({
  model: (_team, { anim }) => dress(anim),
  speed: 0.7,
  stride: 1.4,
  hold: PLAY,
  box: crop(100, 135, 130, 55),
  anims: { idle: { frames: 4, time: 1.6 }, run: { frames: 8, time: 0.5 } },
  poses: {
    idle: (b, t, o) => {
      P.idle(b, t, o)
      b.root.rotation.z = sin(t * 2 * PI) * 0.03
    },
    // při hraní si poskakuje
    walk: (b, t, o) => P.walk(b, t, { ...o, lift: 0.22, lean: 0.02, bob: 0.035 }),
    run: (b, t) => P.walk(b, t, { stride: 2.1, lift: 0.24, lean: 0.3, swing: 1.4 }),
  },
})
delete PIPER.anims.die // neumírá, uteče
