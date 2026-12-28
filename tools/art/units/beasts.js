import { ball, box, cone, cylY, joint, limb, loft, max, PI, put, reach, sin, cos, smooth, step, aim, mix } from './rig.js'
import * as THREE from 'three'

// Čtyřnožci: trup, krk a hlava z eliptických řezů, nohy dopočítané k chodidlům. Rozměry vůči člověku vysokému 1.

/**
 * `s.body`, `s.neck.rings`, `s.head.rings` jsou řezy [y, z, šířka, výška], `s.legs` dvojice předních a zadních noh
 * { x, y, z, l: [délky], r: [poloměry], hoof, back: koleno dozadu }.
 */
export function beast(s) {
  const root = new THREE.Group()
  const body = joint(root)
  loft(body, s.body, s.color, { amount: s.fur ?? 0.05, seed: 3, seg: 16, tint: s.tint })
  const neck = joint(body, 0, ...s.neck.at)
  loft(neck, s.neck.rings, s.color, { amount: s.fur ?? 0.05, seed: 4, tint: s.neckTint })
  const head = joint(neck, 0, ...s.head.at)
  loft(head, s.head.rings, s.faceColor ?? s.color, { amount: 0.04, seed: 5, tint: s.headTint })
  const legs = s.legs.flatMap((l) =>
    [-1, 1].map((side) => {
      const hip = joint(body, side * l.x, l.y, l.z)
      const knee = joint(hip, 0, -l.l[0], 0)
      const foot = joint(knee, 0, -l.l[1], 0)
      const [r0, r1, r2] = l.r
      if (l.haunch) put(hip, ball(1, ...l.haunch), l.color ?? s.color, -side * 0.02, 0, 0)
      put(hip, limb(r0, r1, l.l[0]), l.color ?? s.color)
      put(knee, ball(r1 * 1.12), l.color ?? s.color)
      put(knee, limb(r1, r2, l.l[1]), l.sock ?? l.color ?? s.color)
      put(foot, cylY(r2 * 1.15, r2 * 1.7, l.hoof, 8), s.hoof ?? 0x2e2620, 0, -l.hoof / 2, r2 * 0.35)
      return { hip, knee, foot, side, ...l }
    }),
  )
  return { root, body, neck, head, legs }
}

/** Postaví nohy: `feet` = [výška, z, sklon] vůči místu pod kyčlí, v pořadí PP, LP, PZ, LZ. */
export function stand(q, feet) {
  q.legs.forEach((l, i) => {
    const [y, z, tilt] = feet[i]
    reach(l.hip, l.knee, ...l.l, q.root, [l.side * l.x * (l.narrow ?? 0.92), y + l.hoof, l.z + z], [0, 0, l.back ? -1 : 1])
    aim(l.foot, q.root, [0, -sin(tilt), cos(tilt)], [0, 1, 0.01])
  })
}
export const REST = [[0, 0.02, 0], [0, -0.01, 0], [0, -0.03, 0], [0, 0.04, 0]]

/** Cval, klus nebo krok podle fází noh. `stride` = dráha za cyklus v lidských výškách. */
export const GAITS = {
  canter: { phase: [0.5, 0.65, 0.0, 0.16], ground: 0.32, lift: 0.2, bob: 0.045, rock: 0.09, nod: 0.12 },
  trot: { phase: [0, 0.5, 0.5, 0], ground: 0.42, lift: 0.13, bob: 0.022, rock: 0.015, nod: 0.05 },
  walk: { phase: [0.25, 0.75, 0, 0.5], ground: 0.62, lift: 0.08, bob: 0.008, rock: 0.012, nod: 0.07 },
}
export function go(q, t, { stride, gait }) {
  const g = GAITS[gait]
  const a = t * 2 * PI
  const beats = gait === 'canter' ? 1 : 2
  q.body.position.y = -0.02 + sin(a * beats + 0.6) * g.bob
  q.body.rotation.x = sin(a * beats + 2.2) * g.rock
  q.neck.rotation.x = 0.12 + sin(a * beats + 0.2) * g.nod
  stand(q, g.phase.map((p) => step(t + p, { travel: stride * g.ground, lift: g.lift, ground: g.ground })))
}
export function rest(q, t) {
  const br = sin(t * 2 * PI)
  q.body.position.y = br * 0.004
  q.neck.rotation.x = 0.06 + br * 0.035
  q.head.rotation.y = br * 0.06
  stand(q, REST)
}
/** Pád na bok. `r` = poloviční šířka trupu, `h` = výška jeho středu. */
export function fall(q, t, { r, h }) {
  const s = Math.pow(max(0, (t - 0.12) / 0.88), 1.5)
  const buckle = sin(smooth(t / 0.7) * PI) * 0.16
  stand(q, REST.map(([, z], i) => [s * 0.1 * (i % 2), z + (i < 2 ? 0.16 : -0.12) * s, 0.4 * s]))
  q.root.rotation.z = s * PI * 0.47
  q.root.position.set(s * h * 0.75, mix(0, r, s) - buckle, 0)
  q.neck.rotation.x = 0.35 * s
}

// ---- kůň ----

export const COATS = { bay: [0x7a4727, 0x1f1713, 0x2b1d15], chestnut: [0x94562c, 0x7b431f, 0xcbb79a], grey: [0xb9b4ab, 0x6d6963, 0x8f8a82], black: [0x38302b, 0x14110f, 0x1d1815], dun: [0xb08a55, 0x3a2a1b, 0x3a2a1b], white: [0xdcd6ca, 0xc4bcae, 0xb5ada0] }

const HORSE = {
  body: [[0.77, -0.52, 0.03, 0.05], [0.77, -0.49, 0.09, 0.11], [0.755, -0.38, 0.155, 0.18], [0.73, -0.2, 0.158, 0.18], [0.705, 0.0, 0.165, 0.185], [0.71, 0.18, 0.158, 0.195], [0.735, 0.32, 0.14, 0.2], [0.76, 0.43, 0.1, 0.16], [0.77, 0.48, 0.04, 0.07]],
  neck: { at: [0.82, 0.34], rings: [[-0.08, -0.04, 0.1, 0.19], [0.06, 0.06, 0.085, 0.16], [0.18, 0.15, 0.066, 0.12], [0.29, 0.22, 0.054, 0.095], [0.35, 0.26, 0.04, 0.06]] },
  head: { at: [0.31, 0.25], rings: [[0.045, -0.05, 0.04, 0.05], [0.03, 0.02, 0.056, 0.082], [-0.04, 0.1, 0.05, 0.07], [-0.12, 0.18, 0.038, 0.05], [-0.18, 0.245, 0.038, 0.044], [-0.205, 0.275, 0.02, 0.026]] },
  legs: [
    { x: 0.095, y: 0.7, z: 0.33, l: [0.33, 0.34], r: [0.065, 0.034, 0.024], hoof: 0.05, haunch: [0.06, 0.13, 0.085] },
    { x: 0.1, y: 0.74, z: -0.36, l: [0.37, 0.37], r: [0.078, 0.036, 0.025], hoof: 0.05, haunch: [0.075, 0.16, 0.12], back: true },
  ],
}
export function horse(coat = 'bay') {
  const [color, dark, sock] = COATS[coat]
  const q = beast({ ...HORSE, color, legs: HORSE.legs.map((l) => ({ ...l, sock })) })
  for (const s of [-1, 1]) {
    put(q.head, cone(0.02, 0.075, 6), color, s * 0.034, 0.105, -0.03, -0.2, 0, -s * 0.2)
    put(q.head, ball(0.013), 0x15110f, s * 0.049, 0.005, 0.055)
    put(q.head, ball(0.01), 0x15110f, s * 0.03, -0.165, 0.265)
  }
  // hříva, ocas, uzda
  for (let i = 0; i < 7; i++) put(q.neck, box(0.026, 0.11, 0.075), dark, 0, 0.13 + i * 0.04, -0.045 + i * 0.034, -0.62, 0, (i % 2 ? 1 : -1) * 0.12)
  put(q.head, box(0.03, 0.06, 0.06), dark, 0, 0.09, 0.02, 0.7, 0, 0)
  q.tail = joint(q.body, 0, 0.82, -0.5)
  loft(q.tail, [[0.02, 0.02, 0.022, 0.022], [0.0, -0.06, 0.03, 0.032], [-0.12, -0.12, 0.042, 0.045], [-0.28, -0.13, 0.036, 0.04], [-0.42, -0.12, 0.01, 0.01]], dark, { amount: 0.2, seed: 9, seg: 8 })
  for (const [y, z, r] of [[-0.09, 0.15, 0.047], [0.0, 0.06, 0.066]]) put(q.head, box(r * 2.05, r * 2.5, 0.012), 0x3a2517, 0, y, z, -0.85, 0, 0)
  q.seat = joint(q.body, 0, 0.88, 0.02)
  return q
}

// ---- velbloud ----

const CAMEL = {
  body: [[0.93, -0.5, 0.03, 0.04], [0.93, -0.46, 0.08, 0.1], [0.93, -0.34, 0.135, 0.17], [0.92, -0.16, 0.16, 0.2], [0.92, 0.05, 0.165, 0.21], [0.91, 0.24, 0.145, 0.2], [0.92, 0.37, 0.1, 0.15], [0.94, 0.43, 0.04, 0.06]],
  neck: { at: [0.92, 0.36], rings: [[-0.02, -0.04, 0.085, 0.13], [-0.06, 0.09, 0.068, 0.1], [0.0, 0.2, 0.055, 0.078], [0.14, 0.27, 0.047, 0.064], [0.3, 0.29, 0.043, 0.055], [0.38, 0.29, 0.03, 0.035]] },
  head: { at: [0.36, 0.29], rings: [[0.02, -0.07, 0.03, 0.035], [0.025, 0.0, 0.05, 0.06], [0.0, 0.09, 0.044, 0.05], [-0.03, 0.17, 0.04, 0.042], [-0.045, 0.21, 0.018, 0.022]] },
  legs: [
    { x: 0.09, y: 0.86, z: 0.3, l: [0.41, 0.42], r: [0.058, 0.034, 0.024], hoof: 0.045, haunch: [0.055, 0.13, 0.08] },
    { x: 0.09, y: 0.88, z: -0.34, l: [0.44, 0.44], r: [0.066, 0.034, 0.024], hoof: 0.045, haunch: [0.065, 0.16, 0.1], back: true },
  ],
}
export function camel(color = 0xc39a63) {
  const q = beast({ ...CAMEL, color, fur: 0.07, hoof: 0x8a6a42 })
  const dark = 0x8d6638
  // hrb za sedlem, srst na krku a hlavě
  loft(q.body, [[1.05, -0.36, 0.05, 0.05], [1.14, -0.27, 0.09, 0.12], [1.18, -0.17, 0.085, 0.13], [1.1, -0.06, 0.05, 0.07]], color, { amount: 0.12, seed: 6 })
  loft(q.neck, [[-0.13, 0.1, 0.045, 0.05], [-0.08, 0.22, 0.04, 0.045], [0.05, 0.32, 0.025, 0.03]], dark, { amount: 0.18, seed: 8, seg: 8 })
  put(q.head, ball(0.045, 1, 0.8, 1), dark, 0, 0.06, -0.02)
  for (const s of [-1, 1]) {
    put(q.head, cone(0.015, 0.05, 6), color, s * 0.045, 0.075, -0.035, -0.3, 0, -s * 0.6)
    put(q.head, ball(0.012), 0x15110f, s * 0.044, 0.035, 0.05)
  }
  put(q.head, box(0.092, 0.012, 0.012), 0x8e2b1c, 0, 0.0, 0.1)
  q.tail = joint(q.body, 0, 0.98, -0.48)
  put(q.tail, limb(0.014, 0.01, 0.3), dark, 0, 0, 0, 0.25, 0, 0)
  put(q.tail, ball(0.024, 1, 1.9, 1), dark, 0, -0.3, -0.08)
  q.seat = joint(q.body, 0, 1.13, 0.06)
  return q
}
