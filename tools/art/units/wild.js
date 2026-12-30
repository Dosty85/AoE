import * as THREE from 'three'
import * as G from './gear.js'
import * as P from './poses.js'
import { ball, box, cone, cylY, finish, joint, kit, loft, max, mix, PI, put, ring, rod, sin, cos, sheet, smooth } from './rig.js'
import { rng } from '../studio.js'
import { go, horse, rest } from './beasts.js'
import { wheel, wreck } from './machines.js'
import { PIPER } from './piper.js'
import { SAN } from './san.js'
import { crop, cycle } from './unit.js'

// Postavy bez hráče. Barvu hráče na sobě nemají.

const [OAK, DARK, PALE, SEAM, IRON, ROPE] = [0x9a6c3c, 0x5f4226, 0xb98a52, 0x3a2716, 0x3f4347, 0xc7ab72]

/** Trup z klenutých prken: řezy [y, z, poloměr do stran, na výšku] jako u `loft`, mezi prkny je tmavá spára. */
function staves(parent, rings, n, seed) {
  const r = rng(seed)
  const wood = Array.from({ length: n }, () => r.pick([OAK, OAK, PALE, 0x8a5c30, 0xa67844]))
  const edge = (j) => ((Math.floor(j / 2) + (j % 2 ? 0.88 : 0)) / n) * PI * 2
  const at = (i, j) => {
    const [y, z, rx, ry] = rings[i]
    const [a, b] = [rings[Math.max(0, i - 1)], rings[Math.min(rings.length - 1, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const q = -edge(j) // ven z trupu, jinak by na sebe prkna házela stín
    return [cos(q) * rx, y + (sin(q) * ry * (b[1] - a[1])) / l, z - (sin(q) * ry * (b[0] - a[0])) / l]
  }
  sheet(parent, rings.length - 1, n * 2, at, (i, j) => (j % 2 ? SEAM : wood[j / 2]), { amount: 0.1, seed }).part.open = false
}

/** Velký dřevěný kůň na vozíku: prkenné břicho s poklopem, hřeben místo hřívy, provaz na tažení. */
function trojanHorse() {
  const g = new THREE.Group()
  for (const s of [-1, 1]) for (const z of [-0.72, 0.72]) wheel(g, s * 0.56, z, 0.25, 0.2, { w: 0.1, color: DARK })
  // vozík
  kit(g, 11, (k) => {
    for (const s of [-1, 1]) k.beam(s * 0.4, 0.34, -1.05, s * 0.4, 0.34, 1.05, 0.12, DARK)
    for (const z of [-0.72, 0.72]) k.beam(-0.56, 0.27, z, 0.56, 0.27, z, 0.09, DARK)
    for (let i = 0; i < 13; i++) k.add('box', 0, 0.43, (i / 12 - 0.5) * 2.05, 1.02 + k.r.around(0.03), 0.05, 0.155, k.r.pick([OAK, 0x8a5c30, PALE]), { vary: 0.14 })
  })
  // nohy ze silných trámů, kopyta a příčky
  for (const s of [-1, 1])
    for (const [top, foot] of [[0.42, 0.62], [-0.46, -0.66]]) {
      const knee = (foot - top) / 2 + 0.03
      kit(joint(g, s * 0.3, 0.97, top), 20 + s + top * 10, (k) => {
        k.beam(s * -0.03, 0.48, 0, 0, -0.02, knee, 0.23, OAK)
        k.beam(0, 0.03, knee, s * 0.01, -0.47, foot - top, 0.17, 0x8a5c30)
        k.add('box', s * 0.01, -0.46, foot - top + 0.02, 0.23, 0.13, 0.27, DARK)
        k.add('box', 0, 0, knee, 0.22, 0.06, 0.22, IRON)
      })
    }
  // břicho
  const belly = joint(g, 0, 1.55, 0)
  staves(belly, [[0.05, -0.86, 0.02, 0.02], [0.05, -0.84, 0.26, 0.27], [0.03, -0.6, 0.42, 0.43], [0, -0.1, 0.46, 0.45], [0.02, 0.4, 0.44, 0.45], [0.09, 0.7, 0.3, 0.33], [0.11, 0.74, 0.02, 0.02]], 18, 31)
  for (const [z, r] of [[-0.6, 0.43], [-0.02, 0.465], [0.42, 0.445]]) put(belly, ring(r, 0.024, PI * 2, 28), IRON, 0, z < -0.1 ? 0.03 : 0.005, z).scale.z = 2
  // poklop na obou bocích, ze kterého se dá vylézt
  for (const s of [-1, 1]) {
    const hatch = joint(belly, s * 0.455, 0.01, 0.2)
    hatch.rotation.y = (s * PI) / 2
    put(hatch, box(0.34, 0.36, 0.05), SEAM)
    for (const x of [-0.1, 0, 0.1]) put(hatch, box(0.088, 0.31, 0.03), PALE, x, 0, 0.03)
    for (const y of [-0.1, 0.1]) put(hatch, box(0.3, 0.035, 0.02), IRON, 0, y, 0.05)
    put(hatch, ring(0.03, 0.01), IRON, 0.1, 0, 0.065)
  }
  // krk a hlava
  const neck = joint(g, 0, 1.95, 0.7)
  staves(neck, [[-0.4, -0.28, 0.29, 0.42], [-0.13, -0.07, 0.26, 0.37], [0.11, 0.1, 0.22, 0.3], [0.33, 0.23, 0.185, 0.23], [0.49, 0.3, 0.13, 0.12], [0.51, 0.31, 0.01, 0.01]], 12, 37)
  const head = joint(g, 0, 2.27, 0.98)
  head.scale.setScalar(1.18)
  staves(head, [[0.12, -0.14, 0.01, 0.01], [0.11, -0.12, 0.14, 0.16], [0.04, 0.06, 0.165, 0.2], [-0.09, 0.28, 0.135, 0.155], [-0.22, 0.5, 0.115, 0.125], [-0.27, 0.58, 0.09, 0.095], [-0.275, 0.59, 0.01, 0.01]], 10, 41)
  for (const s of [-1, 1]) {
    put(head, cone(0.06, 0.26, 6), OAK, s * 0.1, 0.32, -0.06, -0.15, 0, -s * 0.18)
    put(head, ball(0.05, 0.5, 1, 1), 0xf0e4c4, s * 0.15, 0.07, 0.1)
    put(head, ball(0.028, 0.6, 1, 1), 0x17110c, s * 0.172, 0.07, 0.11)
    put(head, ball(0.022), 0x17110c, s * 0.08, -0.2, 0.53)
    // uzda
    put(head, box(0.02, 0.035, 0.44), ROPE, s * 0.15, -0.04, 0.22, 0.52, s * 0.1, 0)
  }
  put(head, ring(0.15, 0.02), ROPE, 0, -0.12, 0.33, 0.5, 0, 0).scale.y = 1.12
  // hříva z prken na hřebenu krku
  for (let i = 0; i < 9; i++) {
    const u = i / 8
    put(neck, box(0.075, 0.3, 0.14), i % 2 ? 0xa8442c : 0xd9c08a, 0, 0.02 + u * 0.63, -0.43 + u * 0.52 - sin(u * PI) * 0.05, -0.75 + u * 0.5, 0, 0)
  }
  // ocas ze svazku provazů
  const tail = joint(g, 0, 1.75, -0.84)
  for (let i = 0; i < 7; i++) put(tail, cylY(0.034, 0.02, 0.85, 6), i % 2 ? ROPE : 0xa98c56, (i - 3) * 0.032, -0.38, -0.12 - (i % 3) * 0.03, 0.22, 0, (i - 3) * 0.05)
  put(tail, ball(0.09), DARK)
  // provaz, za který ho sem dotáhli
  kit(g, 51, (k) => {
    const at = (u) => [sin(u * 7) * 0.16 * u, u < 0.25 ? 0.34 - u * 1.3 : 0.025, 1.08 + u * 0.75]
    for (let i = 0; i < 14; i++) k.beam(...at(i / 14), ...at((i + 1) / 14), 0.035, ROPE)
  })
  return g
}

const STRIDE = 0.85 // volný krok
const WHEEL = STRIDE / PI // za cyklus půl otáčky, smyčka navazuje
const DONKEY = 0.78
const [CANVAS, STRIPE] = [0xeadfc0, 0xb5532c]

/** Dvoukolák naložený zbožím, vzadu pod pruhovanou plachtou. */
function cart(g, turn) {
  for (const s of [-1, 1]) wheel(g, s * 0.36, 0, WHEEL, turn, { w: 0.06 })
  kit(g, 61, (k) => {
    k.beam(-0.36, WHEEL, 0, 0.36, WHEEL, 0, 0.06, DARK)
    for (const s of [-1, 1]) {
      k.beam(s * 0.2, 0.33, 0.4, s * 0.17, 0.56, 1.28, 0.04, DARK) // oje
      for (const y of [0.42, 0.53]) k.beam(s * 0.28, y, -0.5, s * 0.28, y, 0.42, 0.045, y > 0.5 ? DARK : OAK)
      for (const z of [-0.48, -0.04, 0.4]) k.beam(s * 0.28, 0.33, z, s * 0.28, 0.58, z, 0.045, DARK)
    }
    for (let i = 0; i < 9; i++) k.add('box', 0, 0.35, (i / 8 - 0.5) * 0.86 - 0.04, 0.54, 0.04, 0.1, k.r.pick([OAK, PALE, 0x8a5c30]), { vary: 0.14 })
    // truhla, pytle a role látek
    k.add('box', 0.1, 0.5, 0.3, 0.27, 0.24, 0.2, 0x7a4d28)
    for (const y of [0.43, 0.56]) k.add('box', 0.1, y, 0.3, 0.285, 0.03, 0.215, G.GOLD)
    for (const [x, y, z, c] of [[-0.13, 0.47, 0.3, 0xcdb487], [-0.13, 0.5, 0.08, 0xb89a68], [0.09, 0.5, 0.05, 0xd8c49a]]) k.add('ball', x, y, z, 0.23, 0.27, 0.22, c)
  })
  for (const [x, y, c] of [[-0.12, 0.45, 0x2f7f86], [0.02, 0.45, 0xc98a2b], [0.14, 0.45, 0x9c3b26], [-0.05, 0.56, 0x9c3b26], [0.08, 0.56, 0x2f7f86]]) {
    put(g, rod(0.062, 0.062, 0.5, -0.64, 10), c, x, y, 0)
    put(g, rod(0.035, 0.035, 0.504, -0.642, 8), CANVAS, x, y, 0)
  }
  // plachta na obloucích
  const arch = (i, j) => {
    const a = (j / 10) * PI
    return [cos(a) * 0.31, 0.56 + sin(a) * 0.4, -0.52 + (i / 6) * 0.56]
  }
  sheet(g, 6, 10, arch, (i) => (i % 2 ? STRIPE : CANVAS), { amount: 0.05, seed: 63 })
}

/** Kupec vede oslíka s vozem. Všechno je jedna postava. */
function merchant(anim, t) {
  const g = new THREE.Group()
  const walks = anim === 'walk'
  const ass = joint(g, 0.1, 0, 0.42)
  ass.scale.setScalar(DONKEY)
  const q = horse('grey')
  ass.add(q.root)
  for (const s of [-1, 1]) put(q.head, cone(0.028, 0.2, 6), 0x8f8a82, s * 0.045, 0.16, -0.05, -0.35, 0, -s * 0.32)
  put(q.head, ball(0.045, 1, 0.8, 0.9), 0xe6e0d4, 0, -0.17, 0.25)
  put(q.body, ring(0.2, 0.022), DARK, 0, 0.74, 0.3).scale.x = 0.85
  put(q.body, box(0.3, 0.03, 0.26), STRIPE, 0, 0.9, -0.06)
  if (walks) go(q, t, { stride: STRIDE / DONKEY, gait: 'walk' })
  else rest(q, t)
  cart(joint(g, 0.1, 0, -0.72), walks ? t * PI : 0.2)
  const b = G.human({ sleeve: 0x2f7f86, trousers: 0xd9c79c, boots: 0x6b4524 })
  G.tunic(b, 0x2f7f86, { hem: -0.33, flare: 0.17 })
  G.belt(b, { color: 0xc98a2b })
  G.pouch(b)
  G.turban(b, CANVAS, { wrap: STRIPE })
  const hold = { ...P.HOLD.free, L: [0.16, 0.17, 0.12] } // levou drží uzdu
  if (walks) P.walk(b, t, { stride: STRIDE, hold })
  else P.idle(b, t, { hold })
  joint(g, -0.36, 0, 0.72).add(b.root)
  kit(g, 65, (k) => k.beam(-0.2, 0.62, 0.86, 0.06, 0.72, 0.98, 0.018, ROPE))
  return g
}

// Chobotnice. Hladina je y = 0 jako u lodí. Pod hladinou je z ní jen tmavý obrys, ten leží na vodě.
const [SKIN, BACK, SUCKER, DEEP] = [0xb2502c, 0x7a3020, 0xecca9a, 0x1d3a40]

/** Chapadlo od `at` směrem `turn` (0 = k divákovi). `lift` = sklon u kořene, `bend` a `curl` = o kolik se ohne po délce a u špičky. */
function arm(parent, at, turn, { len, thick, lift, bend, curl, seed = 1 }) {
  const j = joint(parent, ...at)
  j.rotation.y = turn
  const n = 16
  const rings = []
  let [y, z] = [0, 0]
  for (let i = 0; i <= n; i++) {
    const u = i / n
    const a = lift + bend * u + curl * u * u * u
    const r = thick * mix(1, 0.16, u ** 0.8)
    rings.push([y, z, r, r])
    if (i > 1 && i < n) for (const s of [-1, 1]) put(j, ball(0.42 * r), SUCKER, s * 0.45 * r, y - cos(a) * r * 0.8, z + sin(a) * r * 0.8)
    y += (sin(a) * len) / n
    z += (cos(a) * len) / n
  }
  loft(j, rings, SKIN, { amount: 0.12, seed, seg: 10 })
}

/** Bílá pěna kolem místa, kde něco leze z vody. */
export function froth(parent, x, z, radius, t, seed, n = 16) {
  const r = rng(seed)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * PI + r.around(0.2)
    const k = 0.5 + 0.5 * sin((t + r()) * 2 * PI)
    put(parent, ball(1), r.pick([0xe4f1f0, 0xc9e2e4, 0xf4faf8]), x + cos(a) * radius * (1 + k * 0.12), 0, z + sin(a) * radius * (1 + k * 0.12)).scale.set(0.05 + k * 0.03, 0.014, 0.04 + k * 0.03)
  }
}

/** Oči na výšce `y` a kus před hlavou. `mad` = přimhouřené, `shut` = zavřené. */
function eyes(head, y, z, mad, shut = false) {
  for (const s of [-1, 1]) {
    const eye = joint(head, s * 0.27, y, z)
    eye.rotation.y = s * 0.35
    put(eye, ball(0.17), BACK, 0, 0, -0.04)
    if (!shut) {
      put(eye, ball(0.135), 0xf4d442, 0, 0, 0.035)
      put(eye, ball(1), 0x140d08, 0, -0.01, 0.15).scale.set(0.085, 0.036, 0.03)
    }
    // víčko šikmo dolů k nosu, ať kouká zle
    put(eye, ball(1), BACK, 0, 0.1 - mad * 0.04, 0.05, 0.3, 0, s * 0.5).scale.set(0.2, 0.075, 0.13)
  }
}

/** Hlava s očima. `up` = o kolik kouká z vody. */
function headOf(g, up, { lean = 0, mad = 0.5, shut = false } = {}) {
  const head = joint(g, 0, up, 0)
  head.rotation.x = -0.35 + lean
  loft(head, [[-0.6, 0, 0.42, 0.42], [-0.25, 0, 0.4, 0.38], [0.05, -0.02, 0.44, 0.42], [0.4, -0.06, 0.56, 0.53], [0.75, -0.12, 0.55, 0.52], [1.02, -0.18, 0.38, 0.36], [1.13, -0.2, 0.12, 0.12]], SKIN, { amount: 0.1, seed: 4, seg: 18, tint: (y, z) => (z < -0.12 ? BACK : undefined) })
  const r = rng(8)
  for (let i = 0; i < 16; i++) {
    const [a, y] = [r.around(1.3), r(0.35, 0.95)]
    const w = 0.55 * (y > 0.75 ? 1 - (y - 0.75) * 1.2 : 1)
    put(head, ball(1), i % 3 ? BACK : 0xd07a3c, sin(a) * w * 0.96, y, -0.09 + cos(a) * w * 0.93).scale.set(r(0.035, 0.08), r(0.035, 0.08), 0.03)
  }
  eyes(head, 0.1, 0.33, mad, shut)
}

/** Obrys pod hladinou v měřítku `size`: placaté tělo a osm zvlněných ramen. */
function shape(parent, t, size = 1) {
  const g = joint(parent)
  g.scale.set(size, 1, size)
  put(g, ball(1), DEEP, 0, 0, -0.1).scale.set(0.72, 0.004, 0.85)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * PI + 0.2
    for (let k = 0; k < 28; k++) {
      const u = k / 27
      const q = a + sin(u * 4 + t * 2 * PI + i * 1.7) * 0.28 * u
      const d = 0.55 + u * 1.15
      put(g, ball(1), DEEP, sin(q) * d, 0, cos(q) * d).scale.set(mix(0.2, 0.05, u), 0.003, mix(0.2, 0.05, u))
    }
  }
}

/** Celá chobotnice u svého místa. */
function kraken(anim, t) {
  const g = new THREE.Group()
  if (anim === 'idle') {
    shape(g, t)
    // z vody kouká jen temeno a oči
    const top = joint(g, 0, 0.04 + sin(t * 2 * PI) * 0.035, 0)
    put(top, ball(1), 0x8a4028, 0, -0.06, -0.12).scale.set(0.5, 0.26, 0.46)
    for (const [x, z] of [[-0.2, -0.2], [0.12, -0.05], [0.24, -0.32], [-0.05, -0.4]]) put(top, ball(1), BACK, x, 0.12 - Math.abs(x) * 0.2, z).scale.set(0.08, 0.04, 0.07)
    eyes(top, 0.08, 0.27, 0)
    froth(g, 0, -0.02, 0.6, t, 5, 14)
    // tu a tam vykoukne špička
    arm(g, [0.95, -0.3 + sin(t * 2 * PI) * 0.12, 0.6], 0.9, { len: 0.75, thick: 0.1, lift: 1.5, bend: -0.6, curl: -2.4 })
    arm(g, [-1.05, -0.3 + sin(t * 2 * PI + 2) * 0.12, 0.2], -1.2, { len: 0.75, thick: 0.1, lift: 1.5, bend: -0.5, curl: -2.6 })
    return g
  }
  const down = anim === 'die' ? smooth(t) : 0
  const hurt = anim === 'hit' ? 1 - t : 0
  const beat = anim === 'fight' ? t : 0
  shape(g, beat, 1 - down * 0.85)
  const root = joint(g, 0, -down * 1.75, 0)
  root.rotation.z = down * 0.5
  headOf(root, 0.12 + sin(beat * 2 * PI) * 0.06 - hurt * 0.16, { lean: -hurt * 0.35 - down * 0.3, mad: hurt ? 0 : 0.6, shut: hurt > 0.4 || down > 0 })
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * 2 * PI
    const w = sin(beat * 2 * PI + i * 2.2)
    const front = cos(a) > 0.6 // před obličejem nízko, ať je vidět
    arm(root, [sin(a) * 0.38, -0.12, cos(a) * 0.38], a, {
      len: front ? 1.35 : 1.75,
      thick: 0.17,
      lift: (front ? 0.45 : 1.0) + w * 0.12 + hurt * 0.35 - down * 0.6,
      bend: (front ? -0.8 : 0.3) + w * 0.25 - hurt * 0.8,
      curl: (i % 2 ? -2.6 : 2.2) - w * 0.5 - hurt * 1.5,
      seed: i,
    })
  }
  froth(g, 0, 0, 0.85, beat + t, 6, 26)
  return g
}

const GRIP = [[0.35, 1], [1.3, 0.85], [2.4, 1.05], [3.6, 0.9], [4.7, 1.1], [5.7, 0.95]] // směr od lodi a délka
/** Chapadla kolem lodi, `half` = zadní (−1), přední (1), nebo všechna (0). `down` je zatáhne pod hladinu. */
function grip(half, beat, down) {
  const g = new THREE.Group()
  GRIP.forEach(([a, len], i) => {
    if (half && cos(a) > 0 !== half > 0) return
    const w = sin(beat * 2 * PI + i * 2.4)
    const [x, z] = [sin(a) * 0.95, cos(a) * 0.95]
    arm(g, [x, -0.2 - down * 1.7, z], a + PI, { len: len * 1.75, thick: 0.16, lift: 1.75 + w * 0.06, bend: -1.2 - w * 0.12, curl: -2.0 + w * 0.35, seed: i })
    froth(g, x, z, 0.23, beat, i, 9)
  })
  if (down) froth(g, 0, 0, max(0.15, 0.95 * (1 - down * 0.7)), down, 9, 30)
  return g
}

export const WILD = {
  merchant: {
    anims: { idle: { frames: 1, time: 1 }, walk: { frames: 8, time: cycle(STRIDE, 0.72) } },
    box: crop(140, 190, 125, 85),
    reach: 2,
    build(_team, anim, t, dir) {
      return finish(merchant(anim, t), dir)
    },
  },
  kraken: {
    // `grip`, `gripBack` a `drag` jsou chapadla kolem chycené lodi, kreslí je game/kraken.ts
    anims: {
      idle: { frames: 6, time: 3 },
      fight: { frames: 8, time: 1.8 },
      hit: { frames: 3, time: 0.36, once: true },
      die: { frames: 7, time: 1.6, once: true },
      grip: { frames: 8, time: 1.8 },
      gripBack: { frames: 8, time: 1.8 },
      drag: { frames: 6, time: 1.2, once: true },
    },
    box: crop(230, 330, 260, 150),
    reach: 3,
    faces: [0], // z místa se nehne a kouká pořád k divákovi
    build(_team, anim, t, dir) {
      const g = anim === 'grip' ? grip(1, t, 0) : anim === 'gripBack' ? grip(-1, t, 0) : anim === 'drag' ? grip(0, 0, t) : kraken(anim, t)
      return finish(g, dir, 1)
    },
  },
  san: SAN,
  piper: PIPER,
  trojanHorse: {
    anims: { idle: { frames: 1, time: 1 }, die: { frames: 5, time: 0.7, once: true } },
    box: crop(200, 330, 280, 150),
    reach: 3,
    faces: [7], // nikam nechodí a stojí pořád stejně, viz HORSE.face
    build(_team, anim, t, dir) {
      const g = trojanHorse()
      if (anim === 'die') wreck(g, t, 9)
      return finish(g, dir, 1.18)
    },
  },
}
