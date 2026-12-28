import * as THREE from 'three'
import * as G from './gear.js'
import { ball, blend, box, cloth, cone, coneZ, finish, joint, lathe, loft, PI, pose, put, ringY, sin, smooth } from './rig.js'
import { camel, fall, go, horse, rest } from './beasts.js'
import { drawAt, nocked } from './poses.js'
import { BOX, cycle } from './unit.js'

const { STEEL, IRON, GOLD, MAIL, LEATHER, CREAM, WOOD } = G

// ---- postroj a zbroj koně ----

/** Dečka pod sedlem v barvě hráče a sedlo. */
function saddle(q, team, { drop = 0.3, len = 0.42, trim = CREAM, r = 0.17 } = {}) {
  const s = joint(q.seat, 0, 0, -0.04)
  loft(s, [[0.0, -len / 2, r * 0.55, 0.04], [0.02, 0, r * 0.62, 0.05], [0.0, len / 2, r * 0.55, 0.04]], team, { amount: 0.05 })
  for (const k of [-1, 1]) {
    put(s, box(0.014, drop, len), team, k * r * 0.96, -drop / 2 - 0.005, 0, 0, 0, k * 0.05)
    put(s, box(0.018, 0.03, len + 0.006), trim, k * (r * 0.96 + drop * 0.024), -drop, 0, 0, 0, k * 0.05)
  }
  put(s, ball(0.1, 0.9, 0.45, 1.25), LEATHER, 0, 0.045, 0.02)
  put(s, box(0.12, 0.09, 0.03), LEATHER, 0, 0.075, -0.12, -0.2, 0, 0)
  put(s, box(0.08, 0.07, 0.03), LEATHER, 0, 0.07, 0.15, 0.2, 0, 0)
}
/** Čabraka: látka přes celého koně až pod kolena, s lemem. */
function caparison(q, team, { trim = CREAM, low = 0.34, marks = true, top = true } = {}) {
  const drape = (parent, line, ys) => cloth(parent, skirt(line, ys), team, 0.05, 30)
  if (top) loft(q.body, [[0.79, -0.53, 0.07, 0.09], [0.775, -0.4, 0.17, 0.195], [0.75, -0.2, 0.172, 0.195], [0.73, 0, 0.178, 0.2], [0.735, 0.18, 0.172, 0.21], [0.76, 0.33, 0.155, 0.215], [0.78, 0.45, 0.11, 0.17], [0.79, 0.5, 0.04, 0.07]], team, { amount: 0.05, seg: 16 })
  drape(q.body, [[-0.05, -0.55], [-0.17, -0.46], [-0.19, -0.2], [-0.19, -0.02]], [0.8, low])
  drape(q.body, [[-0.18, 0.12], [-0.175, 0.32], [-0.12, 0.46], [0, 0.52], [0.12, 0.46], [0.175, 0.32], [0.18, 0.12]], [0.76, low])
  drape(q.body, [[0.05, -0.55], [0.17, -0.46], [0.19, -0.2], [0.19, -0.02]], [0.8, low])
  for (const [x, z, len, ry] of [[-0.19, -0.23, 0.42, 0], [0.19, -0.23, 0.42, 0], [-0.182, 0.22, 0.22, 0.02], [0.182, 0.22, 0.22, -0.02]]) put(q.body, box(0.022, 0.035, len), trim, x * 1.03, low + 0.02, z, 0, ry, 0)
  put(q.body, box(0.25, 0.035, 0.022), trim, 0, low + 0.02, 0.5)
  if (marks) for (const s of [-1, 1]) for (const z of [-0.3, 0.24]) {
    put(q.body, box(0.02, 0.15, 0.035), trim, s * 0.192, 0.6, z)
    put(q.body, box(0.02, 0.035, 0.12), trim, s * 0.192, 0.62, z)
  }
  if (top) loft(q.neck, [[-0.1, -0.03, 0.115, 0.205], [0.05, 0.06, 0.1, 0.18], [0.17, 0.15, 0.08, 0.14], [0.27, 0.21, 0.066, 0.115]], team, { amount: 0.05 })
}
/** Svislá látka podél lomené čáry [x, z], od výšky y0 do y1, dole rozšířená. */
function skirt(line, [y0, y1]) {
  const key = JSON.stringify([line, y0, y1])
  if (!skirts.has(key)) {
    const pos = []
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]]
      const p = ([x, z], y, k) => [x * k, y, z * (1 + (k - 1) * 0.5)]
      const [A, B, C, D] = [p(a, y0, 0.96), p(b, y0, 0.96), p(b, y1, 1.12), p(a, y1, 1.12)]
      pos.push(...A, ...B, ...C, ...A, ...C, ...D)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    skirts.set(key, g)
  }
  return skirts.get(key)
}
const skirts = new Map()
/** Plechy na hlavě a prsou koně. */
function chanfron(q, color = STEEL, { plume, spike } = {}) {
  loft(q.head, [[0.055, -0.045, 0.045, 0.05], [0.045, 0.02, 0.062, 0.08], [-0.028, 0.105, 0.055, 0.066], [-0.105, 0.185, 0.044, 0.048], [-0.15, 0.225, 0.03, 0.03]], color, { amount: 0.02 })
  for (const s of [-1, 1]) put(q.head, ball(0.016), 0x15110f, s * 0.056, 0.02, 0.06)
  if (spike) put(q.head, coneZ(0.016, 0.1), GOLD, 0, 0.09, 0.1, -0.5, 0, 0)
  if (plume) G.plumes(q.head, plume, 0.11, -0.02, 1.05)
}
/** Šupinová nebo plátová zbroj na trupu, spodní okraj v `low`. */
function barding(q, color, { low = 0.4, amount = 0.25, trim, neck = true, rear = true } = {}) {
  for (let i = 0; i < 6; i++) {
    const y1 = low + ((0.78 - low) * i) / 6
    const y0 = y1 + (0.78 - low) / 6 + 0.03
    const k = 1.04 - i * 0.012
    const c = trim && i === 0 ? trim : color
    const arc = (pts) => cloth(q.body, skirt(pts.map(([x, z]) => [x * k, z * k]), [y0, y1]), c, amount, 40 + i)
    arc([[-0.18, 0.1], [-0.175, 0.32], [-0.12, 0.46], [0, 0.52], [0.12, 0.46], [0.175, 0.32], [0.18, 0.1]])
    if (rear) arc([[-0.185, 0.08], [-0.185, -0.2], [-0.17, -0.45], [-0.06, -0.55], [0.06, -0.55], [0.17, -0.45], [0.185, -0.2], [0.185, 0.08]])
  }
  if (rear) loft(q.body, [[0.8, -0.53, 0.07, 0.08], [0.785, -0.4, 0.165, 0.185], [0.765, -0.2, 0.17, 0.18], [0.75, 0, 0.172, 0.18]], color, { amount, seg: 16 })
  if (neck) loft(q.neck, [[-0.1, -0.03, 0.115, 0.205], [0.05, 0.06, 0.1, 0.18], [0.17, 0.15, 0.08, 0.14], [0.27, 0.21, 0.066, 0.115]], color, { amount })
}

// ---- pohyb jezdce ----

const SEAT = { RF: [-0.235, 0.12, 0.1, -0.15], LF: [0.235, 0.12, 0.1, -0.15], knees: 1.3 }
export const RIDE = {
  // zbraň vpravo, levá drží otěže (se štítem na předloktí)
  sabre: { R: [-0.2, 0.08, 0.12], w: [0.0, 0.85, 0.5], L: [0.1, 0.06, 0.2], n: [0.85, 0, 0.35] },
  lance: { R: [-0.2, 0.09, 0.08], w: [-0.02, 1, 0.12], L: [0.1, 0.07, 0.2], n: [0.85, 0, 0.35] },
  bow: { R: [-0.12, 0.05, 0.18], w: [0, 0.1, 1], L: [0.2, 0.08, 0.18], n: [0.2, 0.05, 1] },
}
const FIGHT = {
  sabre: (r) => [
    [0, { ...r, lean: [0.08, -0.1, 0] }],
    [0.32, { ...r, R: [-0.22, 0.45, -0.04], w: [-0.1, 0.7, -0.7], lean: [-0.08, -0.5, 0], head: [0, 0.4, 0] }, 'hit'],
    [0.5, { ...r, R: [-0.14, 0.02, 0.27], w: [-0.05, -0.35, 0.95], lean: [0.42, 0.2, 0.12], head: [-0.15, -0.1, 0] }],
    [0.66, { ...r, R: [-0.1, -0.04, 0.12], w: [0.2, -0.75, -0.3], lean: [0.32, 0.35, 0.1], head: [-0.1, -0.2, 0] }],
    [1, { ...r, lean: [0.08, -0.1, 0] }],
  ],
  lance: (r) => {
    const couch = { ...r, w: undefined, aim: [0.05, -0.1, 1] }
    return [
      [0, { ...couch, R: [-0.19, 0.12, 0.04], lean: [0.12, -0.15, 0], head: [0, 0.1, 0] }],
      [0.32, { ...couch, R: [-0.2, 0.14, -0.1], lean: [-0.02, -0.45, 0], head: [0, 0.4, 0] }, 'hit'],
      [0.5, { ...couch, R: [-0.15, 0.16, 0.22], lean: [0.4, 0.05, 0], head: [-0.2, 0, 0] }],
      [0.64, { ...couch, R: [-0.15, 0.16, 0.19], lean: [0.36, 0.05, 0], head: [-0.2, 0, 0] }],
      [1, { ...couch, R: [-0.19, 0.12, 0.04], lean: [0.12, -0.15, 0], head: [0, 0.1, 0] }],
    ]
  },
  // střílí se bokem doleva dopředu
  bow: (r) => {
    const s = { ...r, n: [0.55, 0.16, 0.82], Rp: [-1, 0.2, -0.6], lean: [0.02, -0.5, 0], head: [0, 0.6, 0] }
    const aimed = { ...s, L: [0.28, 0.33, 0.24], R: [-0.08, 0.31, 0.1] }
    return [[0, { ...s, L: [0.24, 0.2, 0.22], R: [0.1, 0.2, 0.16] }], [0.15, { ...s, L: [0.27, 0.3, 0.24], R: [0.14, 0.29, 0.18] }], [0.42, aimed], [0.52, aimed], [0.6, { ...aimed, R: [-0.18, 0.32, 0.03] }], [0.8, { ...s, L: [0.25, 0.22, 0.22], R: [-0.13, 0.42, -0.1] }], [1, { ...s, L: [0.24, 0.2, 0.22], R: [0.1, 0.2, 0.16] }]]
  },
  toss: (r) => [
    [0, { ...r, lean: [0.06, -0.15, 0] }],
    [0.34, { ...r, R: [-0.24, 0.42, -0.12], w: [0, 0.6, -0.8], lean: [-0.12, -0.65, 0], head: [0, 0.55, 0] }, 'hit'],
    [0.5, { ...r, R: [-0.08, 0.36, 0.26], w: [0, 0.2, 1], lean: [0.28, 0.3, 0], head: [-0.1, -0.2, 0] }],
    [0.66, { ...r, R: [0.0, 0.08, 0.26], w: [0.2, -0.5, 0.8], lean: [0.32, 0.35, 0], head: [-0.1, -0.2, 0] }],
    [1, { ...r, lean: [0.06, -0.15, 0] }],
  ],
}

/** Posadí jezdce do sedla a pohne oběma. */
export function ride(q, b, anim, t, { style, stride, tall = 0.72 }) {
  const r = { ...SEAT, ...(RIDE[style] ?? RIDE.sabre) }
  q.seat.add(b.root)
  b.root.position.set(0, -0.36, -0.03)
  if (anim === 'walk') {
    go(q, t, { stride, gait: 'canter' })
    if (q.tail) q.tail.rotation.x = 0.55 + sin(t * 2 * PI) * 0.15
    const a = sin(t * 2 * PI + 0.6)
    pose(b, { ...r, lean: [0.2 - a * 0.05, 0, 0], hip: [0, 0.01 - a * 0.012, 0], R: [r.R[0], r.R[1] + a * 0.012, r.R[2]], head: [-0.12, 0, 0] })
  } else if (anim === 'fight') {
    rest(q, t)
    // kůň se při úderu opře do předních nohou
    const k = sin(smooth(t) * PI)
    q.body.rotation.x = -0.07 * sin(t * 2 * PI)
    q.neck.rotation.x = 0.06 - 0.16 * k
    pose(b, blend(FIGHT[style](r), t))
  } else if (anim === 'die') {
    fall(q, t, { r: 0.16, h: tall })
    // jezdec vypadne ze sedla na stranu
    const s = smooth((t - 0.1) / 0.75)
    pose(b, blend([[0, { ...r, lean: [0.06, 0, 0] }], [1, { RF: [-0.13, 0.03, 0.12, 0.4], LF: [0.14, 0.05, 0.05, 0.3], R: [-0.3, 0.25, 0.12], w: [-0.6, 0.4, 0.5], L: [0.33, 0.24, 0.1], n: [0.5, 0.2, 0.8], lean: [-0.15, 0.2, -0.2], head: [-0.1, 0.3, 0.2] }]], s))
    b.root.position.set(-s * 0.05, -0.36 + s * 0.1, -0.03)
    b.root.rotation.set(-s * 0.35, s * 0.3, s * 0.1)
  } else {
    rest(q, t)
    const br = sin(t * 2 * PI)
    pose(b, { ...r, lean: [0.03 + br * 0.012, 0, 0], head: [0, br * 0.16, 0] })
  }
}

/** Jezdecká jednotka: `mount(barva)` je zvíře se zbrojí, `rider(barva, { anim, t })` jezdec. */
const cavalry = ({ mount, rider, speed, style = 'sabre', time = 1, hit = 0.5, stride = 2.5, tall, box = BOX.rider, reach = 2.1 }) => ({
  anims: { idle: { frames: 4, time: 3 }, walk: { frames: 8, time: cycle(stride, speed) }, fight: { frames: 8, time, hit }, die: { frames: 6, time: 0.8, once: true } },
  box,
  reach,
  build(team, anim, t, dir) {
    const q = mount(team)
    ride(q, rider(team, { anim, t }), anim, t, { style, stride, tall })
    return finish(q.root, dir)
  },
})

// ---- lehká jízda ----

const scouts = {
  scoutCavalry: cavalry({
    speed: 1.2, stride: 2.3,
    mount(team) {
      const q = horse('bay')
      saddle(q, team, { drop: 0.16, len: 0.34 })
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: 0xcbb88e, trousers: 0x6b5a44 })
      G.tunic(b, team, { hem: -0.12 })
      G.belt(b)
      G.hood(b, team)
      G.sword(b.R.hold, { len: 0.32, hilt: IRON })
      return b
    },
  }),
  lightCavalry: cavalry({
    speed: 1.5,
    mount(team) {
      const q = horse('chestnut')
      saddle(q, team, { drop: 0.28 })
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: MAIL, trousers: 0x6b5a44 })
      G.surcoat(b, team, { hem: -0.12, cross: null })
      G.kettleHat(b)
      G.sabre(b.R.hold, { len: 0.46 })
      G.roundShield(b, team, { r: 0.15 })
      return b
    },
  }),
  hussar: cavalry({
    speed: 1.5, time: 0.95,
    mount(team) {
      const q = horse('black')
      saddle(q, team, { drop: 0.34, len: 0.5, trim: GOLD })
      put(q.body, ringY(0.2, 0.014), GOLD, 0, 0.8, 0.31, 1.15, 0, 0).scale.x = 0.85
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: team, trousers: 0xb9322a, boots: 0x231a15 })
      G.tunic(b, team, { hem: -0.1 })
      G.belt(b, { color: GOLD })
      for (let i = 0; i < 5; i++) put(b.spine, box(0.15 - i * 0.008, 0.013, 0.012), GOLD, 0, 0.09 + i * 0.045, 0.1)
      // vysoká čapka s perem, kožíšek přes rameno, křídla z per
      G.hair(b, 0x33241a, { beard: false })
      put(b.head, ball(0.022, 2.6, 0.6, 1), 0x33241a, 0, 0.055, 0.072)
      cloth(b.head, lathe(0.088, 0.1, 0.095, 0.16, 0.09, 0.25, 0, 0.26), 0x4a3524, 0.3, 17)
      put(b.head, ball(1, 0.014, 0.1, 0.03), CREAM, 0.04, 0.35, 0.03, -0.1, 0, -0.15)
      for (const s of [-1, 1]) {
        const w = joint(b.spine, s * 0.075, 0.08, -0.13)
        w.rotation.set(-0.1, 0, -s * 0.12)
        for (let i = 0; i < 9; i++) {
          const u = i / 8
          const [y, z] = [0.08 + u * 0.52, -0.02 - sin(u * PI * 0.62) * 0.05 + u * u * 0.16]
          put(w, box(0.02, 0.075, 0.022), WOOD, 0, y, z, 0.3 - u * 1.1, 0, 0)
          put(w, ball(1, 0.01, 0.028, 0.075), i % 3 === 2 ? team : 0xf4efe4, 0, y + 0.01, z - 0.075, 0.35 - u * 0.5, 0, 0)
        }
      }
      G.sabre(b.R.hold, { len: 0.52 })
      return b
    },
  }),
}

// ---- rytíři ----

const lance = (b, team, len = 1.35) => G.spear(b.R.hold, { len, back: 0.42, head: 0.13, r: 0.019, pennon: team, color: 0xb08a55 })
const knights = {
  knight: cavalry({
    speed: 1.35, time: 0.9, style: 'lance', box: BOX.long,
    mount(team) {
      const q = horse('bay')
      caparison(q, team)
      saddle(q, team, { drop: 0.05 })
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: MAIL, trousers: MAIL, boots: 0x3b2a1d, skin: 0x5a4632 })
      G.surcoat(b, team)
      G.greatHelm(b, { trim: IRON })
      lance(b, team)
      G.heaterShield(b, team)
      return b
    },
  }),
  cavalier: cavalry({
    speed: 1.35, time: 0.9, style: 'lance', box: BOX.long,
    mount(team) {
      const q = horse('grey')
      caparison(q, team, { trim: GOLD, low: 0.28 })
      chanfron(q, STEEL)
      saddle(q, team, { drop: 0.05 })
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: STEEL, trousers: MAIL, greaves: STEEL, skin: IRON })
      G.cuirass(b, team)
      G.pauldrons(b, STEEL, 0.078)
      G.greatHelm(b, { plume: team })
      lance(b, team, 1.45)
      G.heaterShield(b, team, { mark: GOLD, rim: GOLD })
      return b
    },
  }),
  paladin: cavalry({
    speed: 1.35, time: 0.95, style: 'lance', box: BOX.long,
    mount(team) {
      const q = horse('white')
      caparison(q, team, { trim: GOLD, low: 0.27, marks: false, top: false })
      barding(q, STEEL, { low: 0.52, amount: 0.06, trim: GOLD })
      chanfron(q, STEEL, { plume: team, spike: true })
      saddle(q, team, { drop: 0.05, trim: GOLD })
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: STEEL, trousers: STEEL, greaves: STEEL, skin: IRON })
      G.cuirass(b, team, { trim: GOLD })
      G.pauldrons(b, GOLD, 0.088)
      G.vambraces(b, STEEL)
      G.cape(b, team, { len: 0.55, wide: 0.16 })
      G.greatHelm(b, { crest: GOLD, plume: team })
      lance(b, team, 1.55)
      G.heaterShield(b, team, { mark: GOLD, rim: GOLD, size: 1.12 })
      return b
    },
  }),
}

// ---- střelci v sedle ----

const horseArcher = (over) => cavalry({ speed: 1.4, style: 'bow', hit: 0.56, ...over })
const bowFor = (b, { anim, t }, opt) => {
  const f = anim === 'fight'
  G.bow(b.L.hold, { size: 0.56, curl: 1, ...opt, draw: f ? drawAt(t) : 0, arrow: f && nocked(t) })
  return b
}
const pony = (q) => (q.root.scale.setScalar(0.9), q)
const horseArchers = {
  cavalryArcher: horseArcher({
    mount(team) {
      const q = horse('dun')
      saddle(q, team, { drop: 0.24 })
      return q
    },
    rider(team, c) {
      const b = G.human({ sleeve: 0xe6dac0, trousers: 0x8a5a34 })
      G.tunic(b, team, { hem: -0.16 })
      G.belt(b)
      G.turban(b, 0xeee6d2, { wrap: team })
      G.quiver(b)
      return bowFor(b, c, {})
    },
  }),
  heavyCavalryArcher: horseArcher({
    mount(team) {
      const q = horse('black')
      barding(q, MAIL, { low: 0.45, trim: team, rear: false })
      saddle(q, team, { drop: 0.34, len: 0.46 })
      chanfron(q, IRON)
      return q
    },
    rider(team, c) {
      const b = G.human({ sleeve: MAIL, trousers: MAIL })
      G.scales(b, STEEL, { hem: -0.14, trim: team })
      G.belt(b, { r: 0.128 })
      G.pauldrons(b, team, 0.07)
      G.nasalHelm(b, { tall: 0.1 })
      G.quiver(b)
      return bowFor(b, c, { size: 0.62, tips: GOLD })
    },
  }),
  mangudai: horseArcher({
    mount(team) {
      const q = pony(horse('chestnut'))
      saddle(q, team, { drop: 0.2, len: 0.36, trim: 0x8e2b1c })
      return q
    },
    rider(team, c) {
      const b = G.human({ sleeve: 0x8a6a42, trousers: 0x5a4632, boots: 0x7a2f20 })
      G.tunic(b, team, { hem: -0.18, grow: 1.04 })
      G.belt(b, { r: 0.12, color: 0x8e2b1c })
      put(b.head, ball(0.02, 2.4, 0.6, 1), 0x1d1713, 0, 0.055, 0.07)
      G.furHat(b, team, { tall: 0.05 })
      G.quiver(b, { fletch: 0xc8301a })
      return bowFor(b, c, { color: 0x5a2f18 })
    },
  }),
  eliteMangudai: horseArcher({
    mount(team) {
      const q = pony(horse('black'))
      barding(q, 0x8a4a2c, { low: 0.45, amount: 0.3, trim: GOLD })
      saddle(q, team, { drop: 0.26, trim: GOLD })
      return q
    },
    rider(team, c) {
      const b = G.human({ sleeve: 0x8a6a42, trousers: 0x5a4632, boots: 0x7a2f20 })
      G.scales(b, 0x9a5a34, { hem: -0.17, trim: team })
      G.belt(b, { r: 0.128, color: GOLD })
      G.pauldrons(b, team, 0.076)
      put(b.head, ball(0.02, 2.4, 0.6, 1), 0x1d1713, 0, 0.055, 0.07)
      G.furHat(b, STEEL, { tall: 0.08, spike: IRON })
      // koňský ohon na přilbě
      G.plumes(b.head, 0xc8301a, 0.33, 0, 0.9)
      G.quiver(b, { fletch: 0xc8301a })
      return bowFor(b, c, { color: 0x5a2f18, tips: GOLD, size: 0.6 })
    },
  }),
}

// ---- katafrakti ----

function cataphract(team, elite) {
  const b = G.human({ sleeve: elite ? GOLD : MAIL, trousers: MAIL, greaves: elite ? GOLD : STEEL })
  G.scales(b, elite ? 0xd0a040 : 0xa9b0b8, { hem: -0.18, trim: team })
  G.belt(b, { r: 0.13, color: 0x8e2b1c })
  G.pauldrons(b, elite ? GOLD : STEEL, 0.075)
  G.cape(b, team, { len: 0.5 })
  // kroužkový závoj přes obličej, špičatá přilba
  cloth(b.head, lathe(0.125, -0.05, 0.095, 0.03, 0.088, 0.12), MAIL, 0.3, 10)
  put(b.head, ball(0.075, 1, 1.1, 1), 0x5b6067, 0, 0.075, 0.006)
  put(b.head, box(0.1, 0.014, 0.04), 0x15110f, 0, 0.1, 0.062)
  put(b.head, lathe(0.094, 0.115, 0.085, 0.16, 0.05, 0.22, 0.012, 0.28, 0, 0.3), elite ? GOLD : STEEL)
  G.plumes(b.head, team, 0.29, 0, elite ? 0.95 : 0.7)
  G.spear(b.R.hold, { len: 1.3, back: 0.45, head: 0.17, r: 0.016 })
  G.roundShield(b, team, { r: 0.14, rim: GOLD, mark: 'ring', boss: GOLD })
  return b
}
const armoured = (team, elite) => {
  const q = horse(elite ? 'white' : 'bay')
  barding(q, elite ? 0xd0a040 : 0xa9b0b8, { low: 0.33, trim: team, amount: 0.3 })
  chanfron(q, elite ? GOLD : STEEL, elite ? { plume: team } : {})
  saddle(q, team, { drop: 0.24, len: 0.36, trim: GOLD, r: 0.19 })
  return q
}
const cataphracts = Object.fromEntries(
  [['cataphract', false], ['eliteCataphract', true]].map(([id, elite]) => [
    id,
    cavalry({ speed: 1.35, time: elite ? 0.85 : 0.9, style: 'lance', box: BOX.long, mount: (team) => armoured(team, elite), rider: (team) => cataphract(team, elite) }),
  ]),
)

// ---- velbloudi ----

const camelry = (o) => cavalry({ tall: 0.92, stride: 2.6, box: BOX.long, reach: 2.4, ...o })
const camels = {
  camelRider: camelry({
    speed: 1.45,
    mount(team) {
      const q = camel()
      saddle(q, team, { drop: 0.34, trim: 0xc8301a })
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: 0xeee6d2, trousers: 0xeee6d2, boots: 0x8a5a34, skin: G.TAN })
      G.tunic(b, 0xeee6d2, { hem: -0.2 })
      G.belt(b, { color: team, r: 0.116 })
      G.cape(b, team, { len: 0.5 })
      G.turban(b, 0xf4eddc, { wrap: team })
      G.sabre(b.R.hold, { len: 0.46 })
      G.roundShield(b, team, { r: 0.135, rim: LEATHER, mark: null, boss: GOLD })
      return b
    },
  }),
  heavyCamelRider: camelry({
    speed: 1.45,
    mount(team) {
      const q = camel(0xa87c48)
      saddle(q, team, { drop: 0.46, len: 0.62, trim: GOLD, r: 0.18 })
      loft(q.neck, [[-0.04, -0.03, 0.1, 0.15], [-0.07, 0.09, 0.084, 0.118], [0.0, 0.21, 0.068, 0.092], [0.13, 0.28, 0.058, 0.076]], MAIL, { amount: 0.3 })
      put(q.head, box(0.075, 0.03, 0.13), STEEL, 0, 0.055, 0.07, 0.3, 0, 0)
      return q
    },
    rider(team) {
      const b = G.human({ sleeve: MAIL, trousers: 0xeee6d2, boots: 0x8a5a34, skin: G.TAN })
      G.surcoat(b, team, { hem: -0.17, cross: null })
      G.pauldrons(b, STEEL, 0.07)
      G.turban(b, 0xf4eddc, { wrap: team, spike: STEEL })
      G.sabre(b.R.hold, { len: 0.54, w: 0.04 })
      G.roundShield(b, team, { r: 0.16, rim: STEEL, mark: 'ring', boss: GOLD })
      return b
    },
  }),
}
/** Mamlúk hází šavle, další má v pochvách na zádech. */
function mameluke(team, { anim, t }, elite) {
  const b = G.human({ sleeve: elite ? GOLD : MAIL, trousers: 0xb9322a, boots: 0x3b2a1d, skin: G.TAN })
  G.scales(b, elite ? 0xd0a040 : 0x9aa1a9, { hem: -0.16, trim: team })
  G.belt(b, { r: 0.13, color: team })
  G.pauldrons(b, elite ? GOLD : STEEL, 0.072)
  if (elite) G.cape(b, team, { len: 0.5 })
  G.turban(b, team, { wrap: 0xf4eddc, spike: elite ? GOLD : STEEL })
  for (const s of [-1, 1]) {
    const h = joint(b.spine, s * 0.06, 0.2, -0.13)
    h.rotation.set(-PI / 2 - 0.3, 0, 0)
    h.rotation.y = s * 0.6
    G.sabre(h, { len: 0.34 })
  }
  if (anim !== 'fight' || t < 0.5 || t > 0.8) G.sabre(b.R.hold, { len: elite ? 0.52 : 0.46, w: 0.04 })
  return b
}
const thrower = (id, elite) => [
  id,
  camelry({
    speed: 1.4, style: 'toss',
    mount(team) {
      const q = camel(elite ? 0xe0cba0 : 0xb58c55)
      saddle(q, team, { drop: 0.42, len: elite ? 0.6 : 0.5, trim: GOLD, r: 0.18 })
      // střapce na postroji
      for (let i = 0; i < 5; i++) put(q.neck, cone(0.018, 0.07, 6), i % 2 ? GOLD : 0xc8301a, 0, -0.16 + i * 0.035 * (i > 2 ? 1.6 : 0.6), 0.02 + i * 0.075, PI, 0, 0)
      if (elite) put(q.head, box(0.08, 0.03, 0.13), GOLD, 0, 0.055, 0.07, 0.3, 0, 0)
      return q
    },
    rider: (team, c) => mameluke(team, c, elite),
  }),
]

export const CAVALRY = { ...scouts, ...knights, ...horseArchers, ...cataphracts, ...camels, ...Object.fromEntries([thrower('mameluke', false), thrower('eliteMameluke', true)]) }
