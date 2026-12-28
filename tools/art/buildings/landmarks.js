import { Builder, HP } from './builder.js'
import { figure } from './props.js'
import { arcade, glass, minaret } from './town.js'

const TAU = Math.PI * 2
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]]

/** Brněnský orloj 1×1: hladký černý kámen, nahoře zašpičatělý. */
export function orloj(team, s) {
  const k = new Builder(149, team, s)
  k.yard(1.0, 1.0)
  k.round([[0.4, 0], [0.4, 0.07]], { color: 0xb9b2a4, geo: 'stone', w: 0.14, row: 0.07, thick: 0.09 })
  k.add('cyl', 0, 0.05, 0, 0.78, 0.06, 0.78, 0xb9b2a4, { vary: 0 })
  k.add('bullet', 0, 0.08, 0, 0.46, 1.62, 0.46, 0x14161a, { vary: 0, hue: 0 })
  for (const y of [0.98, 1.06]) k.add('cyl', 0, y, 0, 0.436, 0.012, 0.436, 0x5a5f66, { vary: 0, hue: 0 })
  // výdejní otvor na kuličku
  k.add('cyl', 0, 0.62, 0.222, 0.1, 0.02, 0.1, 0x6a7076, { rot: [HP, 0, 0], vary: 0, hue: 0 })
  k.add('cyl', 0, 0.62, 0.228, 0.07, 0.02, 0.07, 0x050606, { rot: [HP, 0, 0], vary: 0, hue: 0 })
  k.add('ball', 0.14, 0.12, 0.33, 0.075, 0.075, 0.075, 0xe2b12f, { vary: 0 })
  for (const [x, z] of [[0.43, 0.43], [-0.43, 0.43], [0.43, -0.43]]) {
    k.add('cyl', x, 0.13, z, 0.06, 0.26, 0.06, 0x3a3e42)
    k.add('ball', x, 0.28, z, 0.075, 0.075, 0.075, 0x3a3e42)
  }
  k.flag(-0.43, 0, -0.2, 1.1, team, 0.28)
  return k.build()
}

/** Pražský orloj 1×1: gotická věž se dvěma ciferníky a okénky pro apoštoly. */
export function orlojPraha(team, s) {
  const k = new Builder(151, team, s)
  k.yard(1.02, 1.02)
  k.tower(0.7, 1.95, {
    cap: { flag: false, rise: 1.0 },
    faces: {
      front: (put) => {
        put(0, 0.42, () => dial(k, 0.42, 0xd9b45a, 0xb98a34, 0x7a3020))
        put(0, 0.98, () => dial(k, 0.54, 0x2a5086, 0x4f86b8, 0xb5542c))
        for (const x of [-0.13, 0.13])
          put(x, 1.46, () => {
            k.add('box', 0, 0, 0.01, 0.16, 0.22, 0.03, s.metal, { vary: 0.02 })
            k.add('box', 0, 0, 0.02, 0.11, 0.17, 0.03, 0x1a2430, { vary: 0 })
            k.add('ball', 0, 0.02, 0.04, 0.055, 0.06, 0.04, 0xe0b28c, { vary: 0 })
            k.add('box', 0, -0.05, 0.04, 0.08, 0.08, 0.03, x < 0 ? 0x9a3a2c : 0x3f6a4a, { vary: 0 })
          })
        for (const x of [-0.31, 0.31])
          for (const y of [0.24, 0.8])
            put(x, y, () => {
              k.add('cyl', 0, 0.1, 0.05, 0.055, 0.17, 0.05, s.metal, { vary: 0.03 })
              k.add('ball', 0, 0.21, 0.05, 0.05, 0.06, 0.05, 0xe0b28c, { vary: 0 })
              k.add('box', 0, 0.0, 0.05, 0.08, 0.03, 0.08, s.trim)
            })
        put(0, 1.68, () => k.add('ball', 0, 0, 0.05, 0.08, 0.09, 0.08, s.metal, { vary: 0 }))
      },
      right: (put) => {
        put(0, 0, () => k.entry(0.22, 0.5))
        put(0, 1.4, () => glass(k, 0.16, 0.36))
        put(0, 0.72, () => k.banner(0.2, 0.42, team))
      },
    },
  })
  return k.build()
}

function dial(k, q, outer, inner, spot) {
  const flat = { rot: [HP, 0, 0], vary: 0, hue: 0 }
  const m = k.s.metal
  k.add('cyl', 0, 0, 0.012, q + 0.05, 0.03, q + 0.05, m, flat)
  k.add('cyl', 0, 0, 0.02, q, 0.03, q, outer, flat)
  k.add('cyl', 0, 0, 0.024, q * 0.72, 0.03, q * 0.72, m, flat)
  k.add('cyl', 0, 0, 0.028, q * 0.66, 0.03, q * 0.66, inner, flat)
  k.add('cyl', 0, -q * 0.12, 0.032, q * 0.36, 0.03, q * 0.36, spot, flat)
  for (let i = 0; i < 12; i++) k.add('box', Math.sin((i / 12) * TAU) * q * 0.43, Math.cos((i / 12) * TAU) * q * 0.43, 0.04, 0.014, 0.04, 0.01, 0xf2dc90, { rot: [0, 0, (-i / 12) * TAU], vary: 0 })
  k.beam(0, 0, 0.055, q * 0.26, q * 0.3, 0.055, 0.016, 0xf6e2a0, { vary: 0 })
  k.beam(0, 0, 0.055, -q * 0.3, q * 0.08, 0.055, 0.016, 0xf6e2a0, { vary: 0 })
  k.add('ball', 0, 0, 0.055, 0.04, 0.04, 0.03, 0xf6e2a0, { vary: 0 })
}

const WONDERS = { cathedral, staveChurch, greatDome, spiralMosque, goldenTent, greatPyramid, tentedChurch, ferrisWheel, stoneBridge }

/** Div světa 5×5, který to je, říká styl. */
export function wonder(team, s) {
  const k = new Builder(157, team, s)
  k.yard(4.9, 4.9)
  WONDERS[s.wonder](k)
  for (const [x, z] of [[-2.25, 2.25], [2.25, -2.25]]) k.flag(x, 0, z, 1.5, team, 0.52)
  return k.build()
}

const lights = (k, n, w, y, gw, gh) => (put) => {
  for (let i = 0; i < n; i++) put(((i + 0.5) / n - 0.5) * w, y, () => glass(k, gw, gh))
}

/** Gotická katedrála s opěráky. */
function cathedral(k) {
  const { s, team } = k
  k.paving(4.2, 4.2, 700)
  k.at(0.2, 0, -0.2, 0, () => {
    // boční lodě a vyšší hlavní loď
    k.hall(3.2, 1.9, 1.15, { kind: 'stone', square: true, roof: { pitch: 0.62, shape: 'hip' }, faces: { front: lights(k, 6, 3.0, 0.62, 0.17, 0.44) } })
    k.hall(3.2, 1.0, 2.3, { kind: 'stone', square: true, roof: { pitch: 1.5 }, faces: { front: lights(k, 7, 3.0, 1.85, 0.16, 0.42), right: (put) => put(0, 1.7, () => glass(k, 0.42, 0.7)) } })
    for (let i = 0; i <= 6; i++) {
      const x = (i / 6 - 0.5) * 3.1
      k.beam(x, 0, 1.02, x, 1.5, 1.02, 0.13, s.trim)
      k.add('cone', x, 1.64, 1.02, 0.14, 0.32, 0.14, s.trim)
      k.beam(x, 1.4, 1.0, x, 1.95, 0.52, 0.08, s.trim)
    }
    k.at(0.5, 3.05, 0, 0, () => k.tower(0.4, 0.42, { cap: { name: 'spire', rise: 1.3, flag: false }, corners: false }))
  })
  const three = (ys) => (put) => ys.forEach((y) => put(0, y, () => glass(k, 0.22, 0.48)))
  for (const z of [-0.85, 0.45]) k.at(-1.6, 0, z, 0, () => k.tower(0.88, 3.2, { cap: { name: 'spire', rise: 1.15, flag: false }, faces: { front: three([1.1, 1.95, 2.75]), right: three([1.95, 2.75]) } }))
  k.at(-1.6, 0.3, 0.9, 0, () => k.banner(0.36, 0.5, team))
  k.at(0.4, 0, 0.75, HP, () => k.hall(0.7, 0.8, 0.75, { kind: 'stone', square: true, roof: { shape: 'gable', small: false }, faces: { left: (put) => put(0, 0, () => k.entry(0.34, 0.6)) } }))
}

/** Severský roubený chrám: střechy nad sebou, nahoře dračí hlavy. */
function staveChurch(k) {
  const { s, team } = k
  k.at(0, 0, -0.1, 0, () => {
    arcade(k, -1.75, 1.45, 1.75, 1.45, 0.62)
    arcade(k, 1.75, 1.45, 1.75, -1.3, 0.62)
    k.hall(3.0, 2.5, 1.05, { square: true, roof: { shape: 'hip', pitch: 0.85 } })
    k.at(0, 1.3, 0, 0, () => k.hall(2.2, 1.6, 0.9, { square: true, base: 0.02, roof: { shape: 'hip', pitch: 0.9 } }))
    k.at(0, 2.35, 0, 0, () => k.hall(1.5, 0.95, 0.75, { square: true, base: 0.02, roof: { small: false, pitch: 1.5 }, faces: { right: (put) => put(0, 0.45, () => k.pane(0.16, 0.2)), front: (put) => [-0.4, 0, 0.4].forEach((x) => put(x, 0.45, () => k.pane(0.12, 0.16))) } }))
    k.at(0, 3.45, 0, 0, () => {
      k.tower(0.5, 0.62, { kind: 'planks', cap: { flag: false, name: 'spire', rise: 1.0 } })
      k.emblem(0, 1.62, 0, 0.3)
    })
    k.at(0, 0, 1.55, HP, () => k.hall(0.9, 0.7, 0.95, { square: true, roof: { small: false, pitch: 1.3 }, faces: { left: (put) => put(0, 0, () => k.entry(0.34, 0.62)) } }))
    for (const x of [-0.95, 0.95]) k.at(x, 0.4, 1.27, 0, () => k.banner(0.3, 0.5, team))
  })
}

/** Chrám s obří kupolí a polokupolemi. */
function greatDome(k) {
  const { s, team } = k
  k.paving(4.3, 4.3, 700)
  const row = lights(k, 8, 3.2, 0.62, 0.17, 0.4)
  k.hall(3.4, 3.4, 1.15, { roof: { pitch: 0.28 }, faces: { front: row, right: row } })
  for (const [x, z] of [[0, 1.05], [1.05, 0], [-1.05, 0], [0, -1.05]])
    k.at(x, 1.2, z, 0, () => {
      k.round([[0.72, 0], [0.72, 0.32]], { color: s.plaster, w: 0.12, row: 0.1 })
      k.at(0, 0.3, 0, 0, () => k.dome(0.75, 0.75))
    })
  k.sides(1.9, 1.9, (len) => k.at(0, 1.2, 0, 0, () => k.wall(len, 1.05, { base: 0.02 })))
  k.at(0, 2.2, 0, 0, () => {
    k.round([[1.0, 0], [1.0, 0.36]], { color: s.plaster, w: 0.12, row: 0.1 })
    for (let i = 0; i < 20; i++) k.at(Math.sin((i / 20) * TAU), 0.18, Math.cos((i / 20) * TAU), (i / 20) * TAU, () => k.pane(0.1, 0.16))
    k.at(0, 0.36, 0, 0, () => k.dome(1.05, 0.82))
    k.emblem(0, 1.22, 0, 0.5)
  })
  const window = (put) => put(0, 1.5, () => k.pane(0.12, 0.22))
  for (const [x, z] of CORNERS) k.at(x * 1.75, 0, z * 1.75, 0, () => k.tower(0.5, 1.9, { cap: { flag: false }, faces: { front: window, right: window } }))
  k.at(0, 0, 1.85, 0, () =>
    k.hall(0.95, 0.45, 0.95, {
      faces: {
        front: (put) => {
          put(0, 0, () => k.entry(0.34, 0.5))
          for (const x of [-0.36, 0.36]) put(x, 0.3, () => k.banner(0.16, 0.4, team))
        },
      },
    }),
  )
}

/** Mešita s kupolí a točitým minaretem. */
function spiralMosque(k) {
  const { s, team, r } = k
  k.paving(4.3, 4.3, 700)
  const row = (xs) => (put) => xs.forEach((x) => put(x, 0.55, () => k.pane(0.18, 0.36)))
  k.at(0.45, 0, -0.55, 0, () => {
    k.hall(2.8, 2.5, 1.25, { faces: { front: row([-1.1, -0.72, 0.72, 1.1]), right: row([-0.85, -0.3, 0.3, 0.85]) } })
    // vysoký portál s kachlíky
    k.at(0, 0, 1.3, 0, () => {
      k.wall(1.0, 1.75)
      k.add('box', 0, 1.0, 0.0, 0.82, 1.3, 0.03, s.dome, { vary: 0 })
      for (let i = 0; i < 13; i++) for (let j = 0; j < 20; j++) k.add('box', (i - 6) * 0.061, 0.39 + j * 0.064, 0.018, 0.035, 0.035, 0.012, r.pick([0xe9d3a2, 0x2f6f8a, 0x3f8a86]), { rot: [0, 0, HP / 2], vary: 0.06 })
      k.at(0, 0, 0.02, 0, () => k.entry(0.44, 0.72))
    })
    k.at(0, 1.3, -0.1, 0, () => {
      k.round([[0.84, 0], [0.84, 0.4]], { color: s.fort, w: 0.12, row: 0.09 })
      for (let i = 0; i < 16; i++) k.at(Math.sin((i / 16) * TAU) * 0.845, 0.2, Math.cos((i / 16) * TAU) * 0.845, (i / 16) * TAU, () => k.pane(0.1, 0.16))
      k.at(0, 0.4, 0, 0, () => k.dome(0.9, 1.05))
      k.emblem(0, 1.42, 0, 0.42)
    })
    for (const [x, z] of [[-1.05, 0.9], [1.05, 0.9], [1.05, -0.9]]) k.at(x, 1.28, z, 0, () => k.dome(0.3, 1))
  })
  minaret(k, 1.95, 1.2, 3.0)
  k.at(-1.5, 0, 1.0, 0, () => {
    k.tower(1.25, 0.4, { kind: 'adobe', cap: null })
    let [q, y] = [0.56, 0.4]
    for (let t = 0; t < 5; t++) {
      k.round([[q, y], [q - 0.03, y + 0.5]], { color: s.plaster, w: 0.09, row: 0.08, vary: 0.07 })
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU
        const rq = q - (0.09 * i) / 26
        k.add('box', Math.sin(a) * rq, y + (i / 26) * 0.5, Math.cos(a) * rq, 0.16, 0.05, 0.14, s.trim, { rot: [0, a, 0], vary: 0.05 })
      }
      q -= 0.095
      y += 0.5
    }
    k.at(0, y, 0, 0, () => k.dome(0.17, 1.2))
    k.flag(0, y + 0.3, 0, 0.55, team, 0.5)
  })
}

/** Obří zlatý stan chána na kamenné terase. */
function goldenTent(k) {
  const { s, team, r } = k
  k.steps(4.5, 4.5, 0.6, { n: 3, stairs: 1.0, shrink: 0.18 })
  k.at(0, 0.6, 0, 0, () => {
    k.s = { ...s, plaster: 0xe6cf94, roof: { ...s.roof, color: 0xe2b548 } }
    k.yurt(1.55, 1.05, { top: 0.95 })
    k.at(0, 1.98, 0, 0, () => k.yurt(0.72, 0.5, { top: 0.62 }))
    k.s = s
    k.at(0, 0, 1.55, 0, () => {
      k.entry(0.55, 0.85)
      k.at(0, 1.08, 0, 0, () => k.cloth(1.0, 0.42, 0.14, 0xe2b548))
      for (const e of [-0.47, 0.47]) k.beam(e, 0, 0.4, e, 0.95, 0.4, 0.05, s.metal, { geo: 'cyl' })
    })
    k.at(0, 3.08, 0, 0, () => {
      k.finial(0, 0, 0, 0.5)
      k.flag(0, 0.3, 0, 0.6, team, 0.6)
    })
    for (const [x, z] of CORNERS) k.at(x * 1.62, 0, z * 1.62, 0, () => k.yurt(0.36, 0.56, { top: 0.3 }))
    for (const x of [-0.8, 0.8]) {
      k.beam(x, 0, 1.85, x, 1.1, 1.85, 0.04, s.wood, { geo: 'cyl' })
      for (let i = 0; i < 26; i++) k.add('box', x + r.around(0.06), 0.98 + r.around(0.05), 1.85 + r.around(0.06), 0.014, 0.26, 0.014, 0x2a1a10)
      k.add('cone', x, 1.18, 1.85, 0.05, 0.16, 0.05, s.metal)
    }
  })
}

/** Velká stupňovitá pyramida, schody na obou viditelných stranách. */
function greatPyramid(k) {
  const { s, team } = k
  k.steps(4.5, 4.5, 2.7, { n: 9, stairs: 0, shrink: 0.18 })
  for (const a of [0, HP])
    k.at(0, 0, 0, a, () => {
      k.stairway(0.72, 2.7, 2.36, 0.84)
      for (const e of [-1, 1]) k.add('stone', e * 0.42, 0.13, 2.36, 0.22, 0.26, 0.2, s.trim)
    })
  k.at(0, 2.7, 0, 0, () => {
    k.hall(1.2, 1.0, 0.85, { podium: false, roof: false, faces: { front: (put) => [-0.36, 0, 0.36].forEach((x) => put(x, 0, () => k.entry(0.2, 0.5))), right: (put) => put(0, 0, () => k.entry(0.24, 0.5)) } })
    k.at(0, 0.85, 0, 0, () => {
      k.patchFloor(1.24, 1.04, 0, s.plaster)
      // hřeben chrámu
      for (let j = 0; j < 4; j++) for (let i = 0; i < 6 - j; i++) k.add('stone', (i - (5 - j) / 2) * 0.17, 0.1 + j * 0.17, 0, 0.13, 0.15, 0.16, (i + j) % 2 ? s.trim : s.plaster, { vary: 0.08 })
      k.flag(0, 0.7, 0, 0.7, team, 0.62)
    })
  })
  for (const x of [-1.2, 1.2]) k.at(x, 0.35, 2.13, 0, () => k.banner(0.4, 0.55, team))
}

/** Východní chrám: tři stanové střechy a cibule. */
function tentedChurch(k) {
  const { s, team } = k
  k.paving(4.2, 4.2, 600)
  k.hall(3.3, 2.0, 1.45, {
    kind: 'stone',
    roof: false,
    faces: {
      front: (put) => {
        lights(k, 6, 3.1, 0.85, 0.2, 0.6)(put)
        for (let i = 0; i <= 6; i++)
          put((i / 6 - 0.5) * 3.2, 0, () => {
            k.beam(0, 0, 0.1, 0, 1.3, 0.1, 0.12, s.trim)
            k.add('cone', 0, 1.46, 0.1, 0.13, 0.34, 0.13, s.trim)
          })
      },
      right: (put) => {
        put(0, 0, () => k.entry(0.4, 0.72))
        for (const x of [-0.6, 0.6]) put(x, 0.8, () => glass(k, 0.2, 0.6))
      },
    },
  })
  for (const x of [-1.1, 0, 1.1])
    k.at(x, 1.45, 0, HP, () => {
      k.hip(2.15, 1.18, 1.5, { kind: 'shingle', color: x ? 0x4f5a58 : s.dome, ridgeColor: s.roof.ridge })
      k.finial(0, 1.46, 0, 0.45)
    })
  const window = (put) => put(0, 1.65, () => k.pane(0.14, 0.24))
  for (const [x, z] of CORNERS) k.at(x * 1.72, 0, z * 1.25, 0, () => k.tower(0.58, z > 0 ? 2.1 : 2.5, { cap: { flag: false }, faces: { front: window, right: window } }))
  k.at(0, 0, 1.2, 0, () => k.at(0, 0.1, 0, 0, () => k.banner(0.36, 0.62, team)))
}

/** Brněnské vyhlídkové kolo ze dřeva. */
function ferrisWheel(k) {
  const { s, team, r } = k
  k.paving(4.2, 4.2, 600)
  const [q, hub, n] = [1.75, 2.25, 12]
  const rim = (a, rr, z) => [Math.cos(a) * rr, hub + Math.sin(a) * rr, z]
  // kolo stojí čelem ke kameře
  k.at(-0.1, 0, -0.1, HP / 2, () => {
    for (const z of [-0.34, 0.34]) {
      for (const e of [-1, 1]) {
        k.beam(e * 1.15, 0, z * 1.7, 0, hub, z, 0.15, s.wood)
        k.add('stone', e * 1.15, 0.1, z * 1.7, 0.4, 0.22, 0.34, s.stone)
      }
      k.beam(-0.72, 0.85, z * 1.45, 0.72, 0.85, z * 1.45, 0.1, s.wood)
    }
    k.beam(0, hub, -0.45, 0, hub, 0.45, 0.2, 0x4a3120, { geo: 'cyl' })
    for (const z of [-0.2, 0.2]) {
      for (let i = 0; i < 36; i++) for (const [rr, t] of [[q, 0.075], [q * 0.8, 0.05]]) k.beam(...rim((i / 36) * TAU, rr, z), ...rim(((i + 1) / 36) * TAU, rr, z), t, 0x9a6f40)
      for (let i = 0; i < n; i++) {
        const [a, b, c] = [i, i + 0.5, i + 1].map((v) => (v / n) * TAU)
        k.beam(0, hub, z, ...rim(a, q, z), 0.055, 0x8a6236)
        k.beam(...rim(a, q * 0.8, z), ...rim(b, q, z), 0.035, 0x8a6236)
        k.beam(...rim(c, q * 0.8, z), ...rim(b, q, z), 0.035, 0x8a6236)
      }
    }
    k.add('cyl', 0, hub, 0.44, 0.42, 0.06, 0.42, s.metal, { rot: [HP, 0, 0], vary: 0 })
    k.add('cyl', 0, hub, 0.48, 0.3, 0.04, 0.3, team, { rot: [HP, 0, 0], vary: 0, hue: 0 })
    for (let i = 0; i < n; i++) {
      const [x, y] = rim((i / n) * TAU, q, 0)
      k.at(x, y - 0.12, 0, 0, () => {
        k.add('box', 0, -0.16, 0, 0.3, 0.17, 0.3, i % 2 ? 0xa84a2c : 0xe9dcb4, { vary: 0.04 })
        for (const e of [-1, 1]) for (const f of [-1, 1]) k.beam(e * 0.13, -0.1, f * 0.13, e * 0.13, 0.1, f * 0.13, 0.025, s.wood)
        k.at(0, 0.1, 0, 0, () => k.round([[0.22, 0], [0.02, 0.14]], { w: 0.1, row: 0.08, vary: 0, hue: 0, color: team }))
      })
    }
  })
  // pokladna a zábradlí
  const window = (put) => put(0.2, 0.5, () => k.pane(0.14, 0.16))
  k.at(1.85, 0, 0.5, 0, () =>
    k.hall(0.75, 0.6, 0.85, {
      faces: {
        front: (put) => {
          put(-0.16, 0, () => k.entry(0.2, 0.5))
          window(put)
        },
        right: window,
      },
    }),
  )
  for (const [x, z, a] of [[-1.3, 1.6, 0.4], [-0.9, 1.75, -0.2], [0.35, 1.85, 0.2]]) figure(k, x, z, a, { coat: r.pick([0x8a4a3a, 0x4a6a7a, 0x6a7a3a]) })
  for (let i = 0; i < 7; i++) k.beam(-2.2 + i * 0.36, 0, 2.1, -2.2 + i * 0.36, 0.42, 2.1, 0.05, s.wood)
  k.beam(-2.2, 0.4, 2.1, -0.04, 0.4, 2.1, 0.05, s.wood)
}

/** Pražský kamenný most se sochami a mosteckou věží. */
function stoneBridge(k) {
  const { s, team, r } = k
  // řeka
  k.add('box', 0.25, 0.012, 0.1, 4.1, 0.02, 4.5, 0x2f5f78, { vary: 0 })
  for (let i = 0; i < 260; i++) k.add('box', 0.25 + r.around(2.0), 0.026, 0.1 + r.around(2.2), 0.02, 0.008, r(0.1, 0.3), r.pick([0x5f90a6, 0x47788e, 0x86b0c0]), { rot: [0, r.around(0.25), 0], vary: 0.05 })
  const [deck, half, arches] = [1.25, 0.55, 4]
  const span = 4.6 / arches
  const dark = 0x6a6152
  k.at(0, 0, 0.25, 0, () => {
    k.side('front', 1, half * 2, () => {
      for (let y = 0; y < deck; y += 0.1)
        for (let x = -2.3; x < 2.29; ) {
          const len = Math.min(r(0.12, 0.24), 2.3 - x)
          const cx = x + len / 2
          x += len
          const u = (((cx + 2.3) / span) % 1) - 0.5
          if (Math.abs(u) < 0.36 && y + 0.05 < Math.sqrt(0.36 * 0.36 - u * u) * span * 0.95 + 0.42) continue
          k.add('stone', cx, y + 0.05, -0.02 + r(0.016), len * 0.97, 0.096, 0.08, s.fort, { vary: 0.18, hue: 0.016 })
        }
      for (let i = 0; i < arches; i++)
        for (let j = 0; j < 13; j++) {
          const a = ((j + 0.5) / 13) * Math.PI
          k.add('stone', (i + 0.5) * span - 2.3 + Math.cos(a) * span * 0.37, 0.42 + Math.sin(a) * span * 0.35, 0.02, 0.09, 0.1, 0.1, s.trim, { rot: [0, 0, a], vary: 0.1 })
        }
      k.add('box', 0, deck + 0.16, 0, 4.6, 0.06, 0.12, s.trim, { vary: 0.03 })
      k.at(0, deck - 0.03, 0, 0, () => k.stoneWall(4.6, 0.18, { course: 0.09, color: s.fort }))
    })
    k.add('box', 0, deck + 0.06, -half, 4.6, 0.24, 0.1, s.fort, { vary: 0 })
    // klenby zevnitř, je mezi nimi vidět skrz
    for (let i = 0; i < arches; i++)
      for (let j = 0; j < 12; j++) {
        const a = ((j + 0.5) / 12) * Math.PI
        k.add('box', (i + 0.5) * span - 2.3 + Math.cos(a) * span * 0.38, 0.42 + Math.sin(a) * span * 0.36, 0, 0.05, 0.14, half * 2 - 0.05, dark, { rot: [0, 0, a], vary: 0.06 })
      }
    for (let i = 0; i <= arches; i++) {
      const edge = i === 0 ? 0.08 : i === arches ? -0.08 : 0
      const x = i * span - 2.3
      k.add('box', x + edge, 0.25, 0, edge ? 0.16 : 0.3, 0.5, half * 2 - 0.04, dark, { vary: 0 })
      if (edge) continue
      k.at(x, 0, half + 0.08, 0, () => {
        k.wall(0.32, 0.62, { kind: 'stone' })
        k.add('cone', 0, 0.72, 0, 0.34, 0.24, 0.2, s.trim)
      })
    }
    k.add('box', 0, deck - 0.02, 0, 4.6, 0.05, half * 2, s.stone, { vary: 0 })
    for (let i = 0; i < 380; i++) k.add('stone', r.around(2.28), deck + 0.01, r.around(half - 0.08), 0.11, 0.03, 0.1, s.trim, { rot: [0, r(3), 0], vary: 0.12 })
    // sochy na zábradlí
    for (let i = 0; i < 5; i++)
      for (const e of [-1, 1]) {
        const x = -0.95 + i * 0.72
        k.add('box', x, deck + 0.28, e * half, 0.2, 0.2, 0.2, s.trim, { vary: 0.05 })
        figure(k, x, e * half, 0.4, { y: deck + 0.38, s: 0.8, stone: true })
        k.add('ball', x, deck + 1.05, e * half, 0.045, 0.045, 0.045, s.metal, { vary: 0 })
      }
    // mostecká věž
    k.at(-1.75, 0, 0, 0, () =>
      k.tower(1.12, 3.15, {
        faces: {
          front: (put) => {
            put(0, 1.75, () => k.banner(0.36, 0.7, team))
            for (const x of [-0.3, 0.3]) put(x, 2.7, () => glass(k, 0.16, 0.4))
          },
          right: (put) => {
            put(0, deck, () => {
              k.add('box', 0, 0.3, 0.01, 0.6, 0.6, 0.03, 0x151515, { vary: 0 })
              k.add('cyl', 0, 0.6, 0.01, 0.6, 0.03, 0.6, 0x151515, { rot: [HP, 0, 0], vary: 0 })
            })
            for (const x of [-0.3, 0, 0.3]) put(x, 2.7, () => glass(k, 0.15, 0.4))
          },
        },
      }),
    )
  })
}
