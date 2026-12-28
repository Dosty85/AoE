import { Builder, HP } from './builder.js'
import { DIRS } from './pieces.js'
import { cannon, fence } from './props.js'

const flatCap = (s) => s.cap === 'battlements' || s.cap === 'cone'
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]]

/** Strážní věž 1×1: štíhlá, nahoře dřevěný ochoz. */
export function watchTower(team, s) {
  const k = new Builder(83, team, s)
  k.yard(1.0, 1.0)
  k.tower(0.52, 1.75, {
    cap: { name: flatCap(s) ? 'gallery' : undefined },
    faces: {
      front: (put) => {
        put(0, 0, () => k.entry(0.18, 0.46))
        put(0, 1.2, () => k.slit())
      },
      right: (put) => put(0, 0.95, () => k.slit()),
    },
  })
  if (s.awning || s.cap === 'dome' || s.cap === 'spire' || s.cap === 'spikes') k.at(0, 1.62, 0, 0, () => hoard(k, 0.52))
  k.barrel(0.38, 0.36, 0.09)
  return k.build()
}

/** Dřevěný ochoz na vzpěrách kolem věže. */
function hoard(k, w) {
  const o = w + 0.2
  k.sides(o, o, (len) => {
    k.at(0, -0.02, 0, 0, () => k.planks(len, 0.17, { color: k.s.wood, pw: 0.05 }))
    for (const x of [-0.42, 0, 0.42]) k.beam(x * len, -0.02, 0, x * w, -0.2, -0.1, 0.035, k.s.wood)
  })
}

/** Hlídková věž 1×1: širší, s vysazeným ochozem z kamene a závěsy. */
export function guardTower(team, s) {
  const k = new Builder(89, team, s)
  k.yard(1.02, 1.02)
  const [w, h] = [0.62, 1.95]
  skirt(k, w, 0.16)
  k.tower(w, h, {
    cap: null,
    faces: {
      front: (put) => {
        put(0, 0, () => k.entry(0.2, 0.48))
        put(0, 1.0, () => k.banner(0.2, 0.5, team))
      },
      right: (put) => {
        put(0, 1.3, () => k.slit())
        put(0, 0.65, () => k.slit())
      },
    },
  })
  k.at(0, h - 0.22, 0, 0, () => {
    corbels(k, w)
    k.at(0, 0.1, 0, 0, () => k.tower(w + 0.14, 0.24, { corners: false }))
  })
  return k.build()
}

/** Zešikmená pata zdi. */
function skirt(k, w, out, h = 0.28) {
  const color = k.s.yurt ? k.s.stone : k.s.fort
  k.sides(w + out, w + out, (len) => k.slope(len, out / 2 + 0.02, h, { kind: 'shingle', color, left: out / 2, right: out / 2 }))
}

/** Krakorce pod vysazeným ochozem. */
function corbels(k, w) {
  k.sides(w, w, (len) => {
    const n = Math.round(len / 0.14)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * len
      k.add('box', x, 0.07, 0.035, 0.06, 0.08, 0.09, k.s.trim, { vary: 0.06 })
      k.add('box', x, 0.0, 0.02, 0.055, 0.07, 0.05, k.s.trim, { vary: 0.06 })
    }
  })
}

/** Tvrz 1×1: mohutná věž s nárožními věžičkami. */
export function keep(team, s) {
  const k = new Builder(97, team, s)
  k.yard(1.04, 1.04)
  const [w, h] = [0.72, 2.25]
  skirt(k, w, 0.2, 0.4)
  k.tower(w, h, {
    cap: null,
    faces: {
      front: (put) => {
        put(0, 0, () => k.entry(0.22, 0.52))
        put(0, 1.05, () => k.banner(0.26, 0.62, team))
      },
      right: (put) => {
        put(0, 0.95, () => k.banner(0.26, 0.62, team))
        put(0, 0.55, () => k.slit())
      },
    },
  })
  k.at(0, h - 0.12, 0, 0, () => {
    corbels(k, w)
    for (const [x, z] of CORNERS)
      k.at(x * (w / 2 - 0.03), -0.16, z * (w / 2 - 0.03), 0, () => {
        k.round([[0.05, 0], [0.13, 0.14], [0.13, 0.52]], { color: s.yurt ? s.wood : s.fort, geo: 'stone', w: 0.07, row: 0.07, thick: 0.05, vary: 0.14 })
        k.at(0, 0.52, 0, 0, () => {
          if (s.cap === 'battlements') for (let i = 0; i < 6; i++) k.add('stone', Math.sin(i * 1.047) * 0.115, 0.04, Math.cos(i * 1.047) * 0.115, 0.07, 0.1, 0.05, s.fort, { rot: [0, i * 1.047, 0], vary: 0.12 })
          else if (s.arch) k.dome(0.14, 1.1)
          else if (s.cap === 'onion') k.onion(0.13)
          else k.round([[0.16, 0], [0.008, 0.38]], { color: s.slate ?? s.roof.color, w: 0.045, row: 0.06, vary: 0.12 })
        })
      })
  })
  k.at(0, h, 0, 0, () => {
    if (!flatCap(s)) return k.cap(w * 0.78)
    k.battlements(w + 0.04, w + 0.04)
    k.flag(0, 0, 0, 0.85, team, 0.46)
  })
  return k.build()
}

/** Dělová věž 1×1: nízká a široká, z ochozu míří děla. */
export function bombardTower(team, s) {
  const k = new Builder(101, team, s)
  k.yard(1.04, 1.04)
  const [w, h] = [0.76, 1.5]
  skirt(k, w, 0.18, 0.5)
  k.tower(w, h, {
    cap: null,
    faces: {
      front: (put) => {
        put(0, 0, () => k.entry(0.2, 0.46))
        put(0, 0.72, () => k.banner(0.2, 0.42, team))
      },
      right: (put) => put(0, 0.72, () => k.banner(0.2, 0.42, team)),
    },
  })
  for (const y of [0.66, 1.24]) k.sides(w + 0.02, w + 0.02, (len) => k.add('box', 0, y, 0.005, len, 0.05, 0.03, 0x3f4146, { vary: 0.03 }))
  k.at(0, h, 0, 0, () => {
    corbels(k, w)
    k.add('box', 0, 0.06, 0, w + 0.08, 0.06, w + 0.08, s.wood)
    // cimbuří se střílnami, v mezerách hlavně
    k.sides(w + 0.1, w + 0.1, (len) => {
      for (const e of [-1, 1]) k.at(e * len * 0.34, 0.06, 0, 0, () => k.stoneWall(len * 0.32, 0.26, { course: 0.085, color: s.yurt ? s.stone : s.fort }))
      k.add('stone', 0, 0.1, -0.01, len * 0.36, 0.08, 0.08, s.trim)
      if (k.seen()) cannon(k, 0, 0.12, -0.02, 0, 0.8)
    })
    for (let i = 0; i < 6; i++) k.add('ball', -0.2 + (i % 3) * 0.075, 0.13 + (i > 2 ? 0.05 : 0), -0.2, 0.075, 0.075, 0.075, 0x2c2d31)
    k.flag(-0.28, 0.06, -0.28, 0.85, team, 0.44)
  })
  return k.build()
}

/** Hrad 5×5: nejvyšší stavba ve hře. */
export function castle(team, s) {
  const k = new Builder(103, team, s)
  k.yard(4.9, 4.9)
  if (s.podium) pyramidFort(k)
  else if (s.lowCastle) lowFort(k)
  else fort(k)
  return k.build()
}

function curtain(k, half, h, gap) {
  const { s } = k
  k.sides(half * 2, half * 2, (len, name) => {
    const part = (x, w) =>
      k.at(x, 0, 0, 0, () => {
        k.wall(w, h, { kind: s.yurt ? 'planks' : 'stone' })
        k.add('box', 0, h - 0.02, -0.16, w, 0.05, 0.3, s.trim, { vary: 0.03 })
        k.add('box', 0, h + 0.02, 0.01, w, 0.05, 0.08, s.trim, { vary: 0.03 })
        const n = Math.max(1, Math.round(w / 0.2))
        for (let i = 0; i < n; i++) {
          const mx = ((i + 0.5) / n - 0.5) * w
          if (s.yurt) k.add('cone', mx, h + 0.1, 0, 0.1, 0.2, 0.08, s.wood, { vary: 0.1 })
          else for (const j of [0, 1]) k.add('stone', mx, h + 0.08 + j * 0.07, 0, j && s.awning ? 0.06 : 0.115, 0.072, 0.09, s.fort, { vary: 0.14 })
        }
      })
    if (name === 'front') for (const e of [-1, 1]) part((e * (len + gap)) / 4, (len - gap) / 2)
    else {
      part(0, len)
      if (k.seen()) for (const x of [-0.8, 0, 0.8]) k.at(x, h * 0.6, 0.01, 0, () => k.slit())
    }
  })
}

function fort(k) {
  const { s, team } = k
  const half = 1.9
  curtain(k, half, 1.15, 1.0)
  k.paving(3.3, 3.3, 420)
  // brána s mostkem
  k.at(0, 0, half, 0, () => {
    gatehouse(k, 1.0, 1.4)
    k.at(0, 0.05, 0.36, 0, () => {
      for (let i = 0; i < 8; i++) k.add('box', 0, 0, -0.22 + i * 0.065, 0.6, 0.04, 0.058, 0x8a6236, { vary: 0.12 })
      for (const e of [-1, 1]) k.beam(e * 0.3, 0.02, 0.24, e * 0.3, 0.75, -0.24, 0.014, 0x3d3a38)
    })
  })
  // nárožní věže
  for (const [x, z] of CORNERS)
    k.at(x * half, 0, z * half, 0, () => {
      // zadní věž schovaná za donjonem je nižší, přední nezakrývá nádvoří
      const back = s.cathedral || s.yurt ? 2.0 : 1.45
      const [w, th] = [0.82, z + x < 0 ? back : z + x > 0 ? 1.6 : 1.8]
      skirt(k, w, 0.16)
      k.tower(w, th, {
        cap: { flag: x + z === 0 },
        faces: {
          front: (put) => {
            put(0, th * 0.74, () => k.slit())
            if (z > 0) put(0, 0.62, () => k.banner(0.28, 0.62, team))
          },
          right: (put) => put(0, th * 0.6, () => k.slit()),
        },
      })
    })
  if (s.cathedral) return palace(k)
  if (s.yurt) {
    k.at(-0.15, 0, -0.2, 0, () => {
      k.steps(2.3, 2.3, 0.5, { stairs: 0.5 })
      k.at(0, 0.5, 0, 0, () => {
        k.yurt(1.0, 0.95, { top: 0.62 })
        k.at(0, 0, 1.0, 0, () => k.entry(0.34, 0.62))
        k.at(0, 1.6, 0, 0, () => k.yurt(0.42, 0.34, { top: 0.36 }))
        k.flag(0, 2.3, 0, 0.8, team, 0.62)
      })
    })
    return
  }
  // donjon
  k.at(-0.2, 0, -0.3, 0, () =>
    k.tower(1.35, 2.75, {
      cap: { rise: s.cap === 'cone' ? 1.2 : s.cap === 'gallery' ? 1.25 : undefined },
      faces: {
        front: (put) => {
          for (const x of [-0.36, 0.36]) put(x, 2.25, () => k.pane(0.14, 0.26))
          put(0, 1.35, () => k.banner(0.42, 0.86, team))
        },
        right: (put) => {
          for (const x of [-0.36, 0.36]) for (const y of [1.6, 2.25]) put(x, y, () => k.pane(0.14, 0.26))
        },
      },
    }),
  )
  const window = (put) => put(0, 0.9, () => k.pane(0.14, 0.2))
  k.at(1.0, 0, -0.55, HP, () => k.hall(1.5, 0.85, 1.25, { kind: 'stone', square: true, faces: { front: window, left: window } }))
}

/** Brána mezi dvěma věžičkami, průjezd tmavý s mříží. */
function gatehouse(k, w, h) {
  const { s, team } = k
  for (const e of [-1, 1]) k.at(e * (w / 2 + 0.02), 0, 0, 0, () => k.tower(0.42, h, { cap: { flag: false, rise: flatCap(s) ? 0.62 : undefined }, faces: { front: (put) => put(0, h * 0.68, () => k.slit()) } }))
  k.at(0, 0, 0.08, 0, () => {
    k.wall(w - 0.36, h * 0.86, { kind: s.yurt ? 'planks' : 'stone' })
    k.add('box', 0, 0.3, 0.012, 0.46, 0.6, 0.03, 0x151515, { vary: 0 })
    if (!s.yurt) k.add('cyl', 0, 0.6, 0.012, 0.46, 0.03, 0.46, 0x151515, { rot: [HP, 0, 0], vary: 0 })
    for (let i = 0; i < 5; i++) k.add('box', -0.18 + i * 0.09, 0.56, 0.03, 0.018, 0.4, 0.012, 0x55504a, { vary: 0 })
    for (const y of [0.45, 0.58, 0.71]) k.add('box', 0, y, 0.032, 0.42, 0.016, 0.012, 0x55504a, { vary: 0 })
    k.at(0, h * 0.86 - 0.22, 0.02, 0, () => k.shield(0, 0))
  })
  k.flag(0, h * 0.86, 0, 0.85, team, 0.42)
}

/** Pražský hrad: dlouhý palác a uprostřed katedrála se dvěma věžemi. */
function palace(k) {
  const { s, team } = k
  const row = (n, w, ys) => (put) => {
    for (let i = 0; i < n; i++) for (const y of ys) put(((i + 0.5) / n - 0.5) * w, y, () => k.pane(0.12, 0.2))
  }
  k.at(0, 0, -1.2, 0, () => k.hall(3.0, 0.75, 1.75, { square: true, faces: { front: row(9, 2.9, [0.85, 1.35]), right: row(2, 0.6, [0.85, 1.35]) } }))
  k.at(0.2, 0, -0.35, HP, () => k.hall(1.7, 0.85, 2.2, { kind: 'stone', square: true, roof: { kind: 'shingle', color: s.slate, pitch: 1.7 }, faces: { front: row(4, 1.5, [1.2, 1.7]), left: (put) => put(0, 1.75, () => k.pane(0.26, 0.4)) } }))
  const lights = (put) => [1.7, 2.35].forEach((y) => put(0, y, () => k.pane(0.12, 0.34)))
  for (const x of [-0.28, 0.68]) k.at(x, 0, 0.52, 0, () => k.tower(0.44, 2.85, { cap: { flag: false }, faces: { front: lights, right: lights } }))
  k.at(0.2, 0, 0.52, 0, () => k.wall(0.56, 1.5, { kind: 'stone' }))
  k.at(0.2, 0.85, 0.55, 0, () => k.banner(0.3, 0.6, team))
  k.at(0.2, 3.1, -0.6, 0, () => k.round([[0.12, 0], [0.12, 0.3], [0.17, 0.3], [0.01, 0.95]], { color: 0x5f9a82, w: 0.05, row: 0.06 }))
  k.flag(0.2, 4.0, -0.6, 0.45, team, 0.6)
}

/** Špilberk: nízký a široký, bastiony a příkop. */
function lowFort(k) {
  const { s, team, r } = k
  // příkop
  for (const [x, z, w, d] of [[0, 2.22, 4.8, 0.36], [0, -2.22, 4.8, 0.36], [2.22, 0, 0.36, 4.8], [-2.22, 0, 0.36, 4.8]]) {
    k.add('box', x, 0.01, z, w, 0.02, d, 0x2f5f6e, { vary: 0 })
    const wide = w > d
    for (let i = 0; i < 110; i++) {
      const edge = (r() < 0.5 ? -1 : 1) * 0.19
      k.add('stone', x + (wide ? r.around(w / 2) : edge), 0.02, z + (wide ? edge : r.around(d / 2)), 0.1, 0.07, 0.09, s.stone, { rot: [0, r(3), 0], vary: 0.14 })
    }
    for (let i = 0; i < 24; i++) k.add('box', x + r.around(w / 2 - 0.1), 0.024, z + r.around(d / 2 - 0.05), r(0.08, 0.2), 0.01, 0.012, 0x6f9fae, { rot: [0, wide ? 0 : HP, 0], vary: 0.05 })
  }
  const half = 1.62
  curtain(k, half, 0.85, 0.9)
  k.at(0, 0, half, 0, () => {
    gatehouse(k, 0.9, 1.15)
    for (let i = 0; i < 9; i++) k.add('box', 0, 0.06, 0.22 + i * 0.065, 0.58, 0.04, 0.058, 0x8a6236, { vary: 0.12 })
  })
  for (const [x, z] of CORNERS)
    k.at(x * half, 0, z * half, 0, () => {
      skirt(k, 0.86, 0.2, 0.5)
      const slit = (put) => put(0, 0.75, () => k.slit())
      k.tower(0.86, 1.1, { cap: null, faces: { front: slit, right: slit } })
      k.at(0, 1.1, 0, 0, () => k.hip(1.02, 1.02, 0.55, { kind: 'tile', color: s.roof.color, ridgeColor: s.roof.ridge }))
      k.finial(0, 1.62, 0, 0.18)
    })
  const row = (n, w) => (put) => {
    for (let i = 0; i < n; i++) for (const y of [0.85, 1.28]) put(((i + 0.5) / n - 0.5) * w, y, () => k.pane(0.13, 0.18))
  }
  k.at(0, 0, -0.82, 0, () => k.hall(2.7, 0.85, 1.6, { square: true, faces: { front: row(8, 2.6), right: row(2, 0.7) } }))
  k.at(-0.92, 0, 0.32, HP, () => k.hall(1.5, 0.8, 1.35, { square: true, faces: { front: (put) => [-0.5, 0, 0.5].forEach((x) => put(x, 0.95, () => k.pane(0.13, 0.18))), left: (put) => put(0, 0.95, () => k.pane(0.13, 0.18)) } }))
  k.at(0.55, 2.0, -0.82, 0, () => k.tower(0.42, 0.62, { kind: 'plaster', cap: { rise: 0.55 } }))
  k.at(0.55, 0.62, -0.38, 0, () => k.banner(0.34, 0.72, team))
  for (let i = 0; i < 700; i++) k.tuft(0.75 + r.around(0.6), 0.45 + r.around(0.6), 0.05, 1)
}

/** Mayská pevnost: stupňovitá základna, nárožní chrámky a velký chrám uprostřed. */
function pyramidFort(k) {
  const { s, team } = k
  k.steps(4.7, 4.7, 0.95, { n: 3, stairs: 0.9, shrink: 0.12 })
  k.at(0, 0.95, 0, 0, () => {
    k.sides(4.0, 4.0, (len, name) => {
      const n = Math.round(len / 0.2)
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n - 0.5) * len
        if (name !== 'front' || Math.abs(x) > 0.5) k.add('stone', x, 0.09, -0.04, 0.12, 0.18, 0.1, s.stone, { vary: 0.12 })
      }
    })
    for (const [x, z] of CORNERS)
      k.at(x * 1.6, 0, z * 1.6, 0, () => k.tower(0.68, 0.85, { cap: { flag: x + z === 0 }, faces: { front: (put) => put(0, 0.22, () => k.banner(0.24, 0.46, team)), right: (put) => put(0, 0.45, () => k.pane(0.12, 0.2)) } }))
    k.at(-0.1, 0, -0.3, 0, () => {
      k.steps(2.5, 2.3, 1.45, { n: 5, stairs: 0, shrink: 0.14 })
      k.stairway(0.6, 1.45, 1.32, 0.52)
      k.at(0, 1.45, 0, 0, () => {
        k.hall(1.05, 0.85, 0.85, { podium: false, square: true, faces: { front: (put) => put(0, 0, () => k.entry(0.3, 0.5)), right: (put) => put(0, 0.45, () => k.pane(0.14, 0.2)) } })
        k.flag(0, 1.42, 0, 0.7, team, 0.62)
      })
      for (const x of [-0.7, 0.7]) k.at(x, 0.35, 1.08, 0, () => k.banner(0.3, 0.5, team))
    })
  })
}

// ---- zdi a brány ----

const TURN = { e: 0, ne: HP / 2, n: HP, nw: HP * 1.5, w: Math.PI, sw: -HP * 1.5, s: -HP, se: -HP / 2 }
const seedOf = (base, piece) => base + (piece === 'post' ? 0 : 1 + Object.keys(DIRS).indexOf(piece))

/** Dílek hradby: `piece` = 'post' nebo směr ramene, viz pieces.js. */
const masonry = ({ h, t, strong }) => (team, s, { piece = 'post' } = {}) => {
  const k = new Builder(seedOf(107, piece), team, s)
  const color = s.yurt ? s.stone : s.fort
  if (piece === 'post') {
    const w = t + 0.14
    if (strong) skirt(k, w, 0.12, 0.3)
    k.sides(w, w, (len) => k.stoneWall(len, h + 0.16, { course: 0.085, color }))
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1]]) for (let y = 0, i = 0; y < h + 0.1; y += 0.1, i++) k.add('stone', x * (w / 2 - 0.02), y + 0.05, z * (w / 2 - 0.02), i % 2 ? 0.13 : 0.08, 0.097, i % 2 ? 0.08 : 0.13, s.trim, { vary: 0.1 })
    k.at(0, h + 0.16, 0, 0, () => {
      k.add('box', 0, 0, 0, w, 0.05, w, s.trim, { vary: 0.03 })
      if (strong && !s.awning && !s.podium) k.at(0, 0.02, 0, 0, () => k.hip(w + 0.12, w + 0.12, 0.34, { kind: s.roof.kind, color: s.roof.color, ridgeColor: s.roof.ridge }))
      else k.battlements(w + 0.02, w + 0.02, { color })
    })
    if (strong) k.sides(w, w, () => k.seen() && k.at(0, h * 0.42, 0, 0, () => k.banner(0.16, 0.34, team)))
    return k.build()
  }
  const len = Math.hypot(...DIRS[piece]) / 2
  k.at(0, 0, 0, TURN[piece], () =>
    k.at(len / 2, 0, 0, 0, () => {
      k.add('box', 0, h / 2, 0, len, h, t - 0.06, 0x5d5547, { vary: 0 })
      k.patchFloor(len, t, h - 0.01, s.trim, 0.12)
      for (const name of ['front', 'back'])
        k.side(name, len, t, () => {
          k.stoneWall(len, h, { course: 0.085, color })
          if (strong) {
            k.at(0, 0, 0.09, 0, () => k.slope(len, 0.1, 0.3, { kind: 'shingle', color }))
            k.add('box', 0, h - 0.16, 0.015, len, 0.05, 0.05, s.trim, { vary: 0.05 })
          }
          const n = Math.max(1, Math.round(len / 0.24))
          for (let i = 0; i < n; i++) {
            const x = ((i + 0.5) / n - 0.5) * len
            for (const j of [0, 1]) k.add('stone', x, h + 0.04 + j * 0.075, -0.035, j && s.awning ? 0.07 : 0.135, 0.076, 0.08, color, { vary: 0.15 })
          }
          k.add('box', 0, h + 0.005, -0.03, len, 0.03, 0.08, s.trim, { vary: 0.04 })
        })
    }),
  )
  return k.build()
}

export const stoneWall = masonry({ h: 0.92, t: 0.34 })
export const fortifiedWall = masonry({ h: 1.08, t: 0.42, strong: true })

/** Dílek palisády, jména dílků jako u hradby. */
export function palisadeWall(team, s, { piece = 'post' } = {}) {
  const k = new Builder(seedOf(127, piece), team, s)
  const { r } = k
  if (piece === 'post') {
    k.add('cyl', 0, 0.48, 0, 0.15, 0.96, 0.15, 0x6a4a2c, { vary: 0.05 })
    k.add('cone', 0, 1.03, 0, 0.15, 0.15, 0.15, 0xa87f4f, { vary: 0.05 })
    for (const y of [0.34, 0.72]) for (let i = 0; i < 3; i++) k.add('cyl', 0, y + i * 0.02, 0, 0.165, 0.016, 0.165, 0xcbb482, { vary: 0.08 })
    return k.build()
  }
  const len = Math.hypot(...DIRS[piece]) / 2
  k.at(0, 0, 0, TURN[piece], () => {
    const n = Math.round(len / 0.083)
    for (let i = 0; i < n; i++) {
      const [x, z, h] = [((i + 0.5) / n) * len, r.around(0.012), 0.78 + r(0.12)]
      k.add('cyl', x, h / 2, z, 0.085, h, 0.085, 0x73502f, { vary: 0.18, rot: [r.around(0.02), 0, 0] })
      k.add('cone', x, h + 0.045, z, 0.085, 0.09, 0.085, 0xa87f4f, { vary: 0.12 })
    }
    for (const y of [0.32, 0.64]) for (const e of [-1, 1]) k.beam(0, y, e * 0.055, len, y, e * 0.055, 0.035, 0x5b3d24)
  })
  return k.build()
}

/** Brána 3×1 podél osy `axis` ('x' = podél gx, 'y' = podél gy), `open` = průchozí. */
export function palisadeGate(team, s, { axis = 'x', open = false } = {}) {
  const k = new Builder(137, team, s)
  k.at(0, 0, 0, axis === 'x' ? 0 : HP, () => {
    for (const e of [-1, 1]) {
      fence(k, e * 0.72, 0, e * 1.46, 0, 'poles', 0.84)
      for (const x of [0.62, 1.44]) {
        k.add('cyl', e * x, 0.62, 0, 0.15, 1.24, 0.15, 0x6a4a2c, { vary: 0.05 })
        k.add('cone', e * x, 1.31, 0, 0.15, 0.15, 0.15, 0xa87f4f, { vary: 0.05 })
      }
      k.beam(e * 0.62, 0.95, 0, e * 0.36, 1.18, 0, 0.05, 0x5b3d24)
      // křídlo se otáčí kolem krajního sloupu
      k.at(e * 0.56, 0.04, 0, open ? e * HP * 0.92 : 0, () =>
        k.at(-e * 0.28, 0, 0, 0, () => {
          for (const q of [0, Math.PI]) k.at(0, 0, 0, q, () => k.planks(0.55, 0.86, { color: 0x94703f, pw: 0.08 }))
          for (const q of [-0.03, 0.03]) {
            for (const y of [0.18, 0.7]) k.beam(-0.27, y, q, 0.27, y, q, 0.05, 0x5b3d24)
            k.beam(-0.25, 0.2, q, 0.25, 0.68, q, 0.04, 0x5b3d24)
          }
        }),
      )
    }
    k.beam(-0.72, 1.2, 0, 0.72, 1.2, 0, 0.11, 0x6a4a2c, { geo: 'cyl' })
    for (const q of [0, Math.PI]) k.at(0, 0, 0, q, () => k.seen() && k.at(0, 1.18, 0.03, 0, () => k.shield(0, 0)))
  })
  k.flag(axis === 'x' ? 0.62 : 0, 1.3, axis === 'x' ? 0 : -0.62, 0.45, team, 0.32)
  return k.build()
}

/** Kamenná brána 3×1: oblouk mezi dvěma věžičkami, padací mříž. */
export function stoneGate(team, s, { axis = 'x', open = false } = {}) {
  const k = new Builder(139, team, s)
  const color = s.yurt ? s.stone : s.fort
  const [gap, t, h] = [0.92, 0.44, 1.3]
  const look = (put) => {
    put(0, 1.22, () => k.slit())
    put(0, 0.5, () => k.banner(0.2, 0.44, team))
  }
  k.at(0, 0, 0, axis === 'x' ? 0 : HP, () => {
    for (const e of [-1, 1])
      k.at(e * 1.14, 0, 0, 0, () =>
        k.tower(0.68, 1.62, {
          kind: 'stone',
          cap: { flag: false, name: s.yurt ? 'battlements' : undefined, rise: s.cap === 'cone' ? 0.7 : undefined },
          faces: { front: look, right: look, back: look, left: look },
        }),
      )
    // oblouk ze dvou pilířů a klenby, průjezd je opravdu volný
    for (const name of ['front', 'back'])
      k.side(name, 1, t, () => {
        for (const e of [-1, 1]) k.at(e * (gap / 2 + 0.06), 0, 0, 0, () => k.stoneWall(0.14, h, { course: 0.085, color }))
        k.at(0, 0.98, 0, 0, () => k.stoneWall(gap, h - 0.98, { course: 0.08, color }))
        for (let i = 0; i < 11; i++) {
          const a = ((i + 0.5) / 11) * Math.PI
          const x = Math.cos(a) * (gap / 2 - 0.02)
          k.add('stone', x, 0.56 + Math.sin(a) * 0.4, 0, 0.13, 0.13, 0.1, s.trim, { rot: [0, 0, a], vary: 0.1 })
          for (let y = 0.6 + Math.sin(a) * 0.4; y < 1.0; y += 0.09) k.add('stone', x, y, -0.03, 0.12, 0.1, 0.06, color, { vary: 0.16 })
        }
        for (let i = 0; i < 5; i++) for (const j of [0, 1]) k.add('stone', ((i + 0.5) / 5 - 0.5) * 1.1, h + 0.04 + j * 0.075, -0.035, 0.125, 0.076, 0.08, color, { vary: 0.15 })
        if (k.seen()) k.shield(0, 1.14)
      })
    k.patchFloor(1.1, t, h - 0.01, s.trim, 0.12)
    k.add('box', 0, 1.0, 0, gap, 0.03, t - 0.05, 0x4a4238, { vary: 0 })
    for (const e of [-1, 1]) k.add('box', e * (gap / 2 + 0.03), 0.5, 0, 0.05, 1.0, t - 0.06, color, { vary: 0 })
    // mříž, při otevření vytažená pod klenbu
    const low = open ? 0.72 : 0.02
    for (let i = 0; i < 9; i++) {
      const x = (i / 8 - 0.5) * (gap - 0.06)
      const top = 0.56 + Math.sqrt(Math.max(0, 0.18 - x * x))
      if (top <= low) continue
      k.beam(x, low, 0, x, top, 0, 0.032, 0x4f4a45, { vary: 0.04 })
      k.add('cone', x, low, 0, 0.035, 0.07, 0.035, 0x6b6560, { rot: [Math.PI, 0, 0] })
    }
    for (let y = low + 0.1; y < 0.86; y += 0.13) k.beam(-gap / 2 + 0.04, y, 0, gap / 2 - 0.04, y, 0, 0.026, 0x4f4a45, { vary: 0.04 })
  })
  k.flag(0, 1.3, 0, 0.75, team, 0.4)
  return k.build()
}
