import * as THREE from 'three'
import { rng } from '../studio.js'
import * as G from './gear.js'
import { ball, box, coneZ, finish, joint, PI, put, rod } from './rig.js'
import { fire } from './ships.js'
import { crop } from './unit.js'

// Střely. Letí doprava po obrazovce, hra je natočí podle dráhy. Kotva je ve středu, stín na zemi nemají.

const TO_RIGHT = 6
const shot = (model, { frames = 1, time = 1, size = 40, scale = 1 } = {}) => ({
  anims: { fly: { frames, time } },
  box: crop(size, size, size, size),
  reach: 1,
  ground: false,
  build(team, _, t) {
    const g = new THREE.Group()
    model(joint(g), t, team)
    return finish(g, TO_RIGHT, scale, true)
  },
})
const feathered = (g, { len, r, tip, fletch }) => {
  put(g, rod(r, r, len, -len / 2, 6), 0xb08a55)
  put(g, coneZ(tip, tip * 3.4, 4), 0xdfe5ea, 0, 0, len / 2 + tip * 1.4)
  for (const a of [0, PI / 2]) put(g, box(fletch, 0.01, fletch * 1.9), 0xf0ead8, 0, 0, -len / 2 + fletch, 0, 0, a + PI / 4)
}
/** Kolem příčné osy, tedy v letu přes sebe. */
const spin = (g, t) => (g.rotation.x = t * 2 * PI)
const rock = (g, s, color, seed) => {
  const r = rng(seed)
  for (let i = 0; i < 5; i++) put(g, box(s, s * 0.85, s * 0.9), color, r.around(s * 0.12), r.around(s * 0.12), r.around(s * 0.12), r(3), r(3), r(3))
}

export const PROJECTILES = {
  arrow: shot((g) => feathered(g, { len: 0.44, r: 0.011, tip: 0.026, fletch: 0.05 })),
  bolt: shot((g) => feathered(g, { len: 0.62, r: 0.02, tip: 0.05, fletch: 0.085 })),
  javelin: shot((g) => G.javelin(g, { len: 0.72, back: 0.36 }), { size: 50 }),
  axe: shot((g, t) => (spin(g, t), G.axe(joint(g, 0, 0, -0.12), { len: 0.4, s: 1.3 })), { frames: 6, time: 0.35 }),
  scimitar: shot((g, t) => (spin(g, t), G.sabre(joint(g, 0, 0, -0.22), { len: 0.42, w: 0.042 })), { frames: 6, time: 0.35 }),
  bullet: shot((g) => (put(g, ball(0.035, 1, 1, 1.6), 0x34373c), put(g, coneZ(0.028, 0.16), 0xc9c6bf, 0, 0, -0.1, PI, 0, 0)), { size: 30 }),
  stone: shot((g, t) => (spin(g, t), rock(g, 0.13, 0x9a958a, 3)), { frames: 4, time: 0.5 }),
  boulder: shot((g, t) => (spin(g, t), rock(g, 0.22, 0x9a958a, 5)), { frames: 4, time: 0.7 }),
  cannonball: shot((g) => put(g, ball(0.085), 0x3a3d42), { size: 30 }),
  fire: shot((g, t) => {
    g.rotation.x = -PI / 2
    fire(joint(g, 0, 0, 0), t, 1.1, 14)
    put(g, ball(0.075), 0xfff0a0)
  }, { frames: 6, time: 0.4 }),
}
