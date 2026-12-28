import { Builder, HP } from './builder.js'
import { cart, cypress, figure, well } from './props.js'

/** Dům 1×1. `turned` = štít dopředu doleva, aby ulice nevypadala stejně. */
export function house(team, s, { turned = false } = {}) {
  const k = new Builder(turned ? 17 : 11, team, s)
  const [w, d, h] = [0.76, 0.6, 0.78]
  k.yard(1.02, 1.02)
  k.at(-0.04, 0, -0.06, turned ? HP : 0, () => {
    const gable = (put) => {
      put(0, h * 0.68, () => k.pane(0.1, 0.14))
      if (s.roof.shape === 'gable') put(0, h + 0.17, () => k.pane(0.08, 0.1))
    }
    k.hall(w, d, h, {
      faces: {
        front: (put) => {
          put(-0.14, 0, () => k.entry(0.18, 0.46))
          put(0.19, h * 0.6, () => k.pane(0.12, 0.15))
        },
        right: gable,
        left: gable,
      },
    })
    if (s.chimney) k.at(-0.2, h - 0.05, -0.12, 0, () => k.chimney(0.66))
    if (s.awning) k.at(0.14, h + 0.02, -0.1, 0, () => k.dome(0.17, 0.9))
    // vlajka v barvě hráče nad štítem
    k.flag(s.yurt ? 0.3 : w / 2 - 0.02, s.roof.shape === 'flat' ? h : h * 0.55, s.yurt ? 0.12 : -0.05, s.yurt ? 0.62 : 0.95, team, 0.26)
  })
  if (s.arch) k.jar(0.42, 0.36, 0.12)
  else k.logs(0.43, turned ? -0.05 : 0.02, 0, 3, 0.26, 0.06)
  k.barrel(-0.42, 0.4, 0.1)
  if (!turned) k.sack(0.3, 0.41, 0.1)
  if (s.cypress) cypress(k, 0.42, -0.3, 0.95)
  return k.build()
}

/** Town Center 3×3: vysoká síň s věží a otevřené přístřešky vpředu. */
export function townCenter(team, s) {
  const k = new Builder(37, team, s)
  k.yard(2.96, 2.96)
  k.paving(2.7, 2.7, 420)
  const [w, d, h] = [1.55, 1.36, 1.15]
  k.at(-0.3, 0, -0.3, 0, () => {
    k.hall(w, d, h, {
      faces: {
        front: (put) => {
          put(0, 0, () => k.entry(0.36, 0.62))
          for (const x of [-0.52, 0.52]) put(x, 0.94, () => k.pane(0.13, 0.17))
        },
        right: (put) => {
          for (const x of [-0.34, 0.34]) put(x, 0.94, () => k.pane(0.13, 0.17))
          if (s.roof.shape === 'gable') put(0, h + 0.1, () => k.banner(0.26, 0.42, team))
        },
      },
    })
    if (s.yurt) return k.flag(0, h + 0.4, 0, 0.75, team, 0.5)
    // věž na hřebeni
    const rise = s.roof.shape === 'flat' ? 0 : ((d + s.roof.over) / 2) * s.roof.pitch
    const t = 0.46
    const at = s.roof.shape === 'flat' ? [-0.4, -0.3] : [-0.36, 0]
    k.at(at[0], h + rise * 0.55, at[1], 0, () => {
      const up = Math.max(0.34, rise * 0.45 + 0.24)
      k.tower(t, up, { kind: s.wall === 'timber' ? 'timber' : undefined, corners: false, cap: s.cap === 'battlements' || s.cap === 'cone' ? null : {} })
      if (s.cap === 'battlements' || s.cap === 'cone') {
        for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.beam(x * 0.2, up, z * 0.2, x * 0.2, up + 0.28, z * 0.2, 0.05, s.wood)
        k.add('cone', 0, up + 0.13, 0, 0.19, 0.19, 0.19, 0xc79a3c, { vary: 0 })
        k.at(0, up + 0.27, 0, 0, () => k.hip(t + 0.18, t + 0.18, 0.5, { kind: s.roof.kind, color: s.roof.color, ridgeColor: s.roof.ridge }))
        k.flag(0, up + 0.72, 0, 0.45, team, 0.44)
      }
    })
    if (s.crooked) portal(k)
  })
  const back = { back: !!s.yurt }
  k.at(-0.3, 0, 0.39, 0, () => k.shed(s.crooked ? 0.62 : 1.75, 0.82, 0.92, 0.72, back))
  if (s.crooked) k.at(-1.05, 0, 0.39, 0, () => k.shed(0.5, 0.82, 0.92, 0.72, back))
  k.at(0.48, 0, -0.3, HP, () => k.shed(1.5, 0.8, 0.92, 0.72, back))
  // zboží a zásoby
  k.crate(0.98, 0.95, 0.22, 0.2)
  k.crate(1.22, 0.82, 0.18, 0.6)
  if (s.arch) for (const [x, z] of [[1.22, 1.08], [1.08, 1.22], [1.28, 1.26]]) k.jar(x, z, 0.17)
  else for (const [x, z] of [[1.22, 1.12], [1.04, 1.24]]) k.barrel(x, z, 0.16)
  for (const [x, z, c] of [[0.74, 1.12, 0xb59f74], [0.6, 1.24, 0xa58c5e], [0.78, 1.3, 0xc2ad82]]) k.sack(x, z, 0.14, c)
  k.logs(-1.3, -0.62, 0, 4, 0.5, 0.085)
  k.flag(1.36, 0, 0.62, 1.15, team, 0.42)
  k.flag(-1.38, 0, 1.36, 1.15, team, 0.42)
  if (s.cypress) for (const x of [-1.32, 1.3]) cypress(k, x, -1.3, 1.3)
  if (s.tourists) {
    figure(k, 0.95, 0.5, 0.9, { coat: 0xb0542c, umbrella: true })
    figure(k, 1.18, 0.42, 0.6, { coat: 0x4a7a5a })
    figure(k, 0.3, 1.36, 0.3, { coat: 0x7a8aa0 })
  }
  return k.build()
}

/** Portál brněnské radnice: prostřední věžička je křivá, v průjezdu visí drak. */
function portal(k) {
  const { s } = k
  k.at(0.33, 0, 0.68, 0, () => {
    k.at(0, 0, 0.12, 0, () => {
      k.stoneWall(0.62, 0.95, { course: 0.07, color: s.trim })
      k.add('box', 0, 0.3, 0.02, 0.36, 0.6, 0.03, 0x1c1a1c, { vary: 0 })
      k.add('cyl', 0, 0.6, 0.02, 0.36, 0.03, 0.36, 0x1c1a1c, { rot: [HP, 0, 0], vary: 0 })
      // drak
      for (let i = 0; i < 9; i++) k.add('ball', -0.17 + i * 0.043, 0.6 + Math.sin(i * 0.9) * 0.012, 0.07, 0.075, 0.06 + 0.035 * Math.sin((i / 8) * Math.PI), 0.07, 0x55743a, { vary: 0.08 })
      for (const x of [-0.09, 0.09]) k.beam(x, 0.62, 0.07, x, 0.8, 0.05, 0.01, 0x3d3a38)
    })
    k.add('box', 0, 0.95, 0.04, 0.68, 0.06, 0.2, s.trim)
    const pinnacle = (x, h, bend) => {
      let [px, py] = [x, 0.97]
      for (let i = 0; i < 7; i++) {
        const lean = bend * Math.sin((i / 6) * Math.PI) * 0.5
        const nx = px + lean * 0.12
        k.beam(px, py, 0.06, nx, py + h / 7, 0.06, 0.11 * (1 - i / 8.5), s.trim, { vary: 0.04 })
        for (const e of [-1, 1]) k.add('ball', px + e * 0.055 * (1 - i / 9), py + 0.03, 0.1, 0.035, 0.035, 0.035, s.metal, { vary: 0.05 })
        ;[px, py] = [nx, py + h / 7]
      }
      k.add('ball', px, py + 0.02, 0.06, 0.06, 0.06, 0.06, s.metal, { vary: 0.02 })
    }
    pinnacle(-0.25, 0.5, 0)
    pinnacle(0, 0.78, 1.9)
    pinnacle(0.25, 0.5, 0)
  })
}

/** Tržiště: plachty v barvě hráče kolem studny, žádná velká střecha. */
export function market(team, s) {
  const k = new Builder(61, team, s)
  const { r } = k
  k.yard(2.96, 2.96)
  k.paving(2.6, 2.6, 520)
  const stall = (x, z, rot, w, goods) =>
    k.at(x, 0, z, rot, () => {
      const [hi, lo, run] = [1.12, 0.86, 0.72]
      for (const e of [-1, 1]) {
        k.beam(e * (w / 2 - 0.03), 0, 0, e * (w / 2 - 0.03), hi, 0, 0.05, s.wood)
        k.beam(e * (w / 2 - 0.03), 0, run - 0.04, e * (w / 2 - 0.03), lo, run - 0.04, 0.05, s.wood)
      }
      k.at(0, hi, -0.05, 0, () => k.cloth(w + 0.1, run + 0.1, hi - lo))
      k.at(0, 0.3, run * 0.62, 0, () => {
        k.at(0, -0.3, 0, 0, () => k.planks(w * 0.86, 0.3, { color: 0x8a6236, pw: 0.07 }))
        k.add('box', 0, 0.01, -0.12, w * 0.9, 0.03, 0.3, 0x9a7445)
        const n = Math.round(w / 0.17)
        for (let i = 0; i < n; i++) {
          const cx = ((i + 0.5) / n - 0.5) * w * 0.84
          for (let j = 0; j < 9; j++) k.add('ball', cx + r.around(0.05), 0.045 + r(0.03), -0.1 + r.around(0.08), 0.055, 0.055, 0.055, r.pick(goods[i % goods.length]), { vary: 0.08 })
        }
      })
    })
  const [apple, green, bread, spice] = [[0xc4302c, 0xd8542f], [0x6f9a3a, 0x8fb04a], [0xc9964a, 0xb98238], [0xe0a52c, 0xb5482a]]
  k.at(-0.9, 0, -0.95, 0, () => k.hall(0.86, 0.76, 0.98, { faces: { front: (put) => put(0.05, 0, () => k.entry(0.24, 0.5)), right: (put) => put(0, 0.6, () => k.pane(0.12, 0.15)) } }))
  stall(0.12, -1.38, 0, 0.84, [apple, green, bread])
  stall(1.0, -1.38, 0, 0.8, [spice, bread, green])
  stall(-1.4, 0.5, HP, 1.25, [bread, spice, apple])
  stall(1.4, 0.45, -HP, 1.1, [green, apple])
  well(k, 0.05, 0.2, 0.56)
  // koberce
  for (const [x, z, c] of [[-0.42, 0.75, 0x9a3324], [0.02, 1.05, 0x2f6f6a]]) {
    k.add('box', x, 0.02, z, 0.42, 0.02, 0.62, c, { vary: 0.02 })
    for (const e of [-1, 1]) k.add('box', x, 0.024, z + e * 0.24, 0.42, 0.02, 0.05, 0xe2c06a, { vary: 0.03 })
    k.add('box', x, 0.024, z, 0.18, 0.02, 0.26, 0xd8a648, { rot: [0, 0.78, 0], vary: 0.03 })
  }
  for (const [x, z, q] of [[0.55, -0.5, 0.2], [0.72, -0.36, 0.17], [0.52, -0.3, 0.15]]) s.arch || s.podium ? k.jar(x, z, q) : k.barrel(x, z, q * 0.85)
  k.crate(-0.62, 1.28, 0.22, 0.3)
  k.crate(-0.86, 1.3, 0.18, 0.9)
  for (const [x, z] of [[-1.1, 1.22], [-0.98, 1.34], [-1.24, 1.34]]) k.sack(x, z, 0.14, r.pick([0xb59f74, 0xa58c5e]))
  cart(k, 0.75, 1.15, 0.2, 'sacks')
  k.flag(0.56, 0, -1.4, 1.75, team, 0.5)
  return k.build()
}

/** Klášter: svatyně s věží a zahrada s ochozem. */
export function monastery(team, s) {
  const k = new Builder(67, team, s)
  k.yard(2.96, 2.96)
  const [w, d, h] = [1.75, 0.95, 1.12]
  k.at(0.25, 0, -0.78, 0, () => {
    if (s.podium) {
      // stupňovitý chrám
      k.steps(2.0, 1.25, 0.72, { n: 4, stairs: 0.5, shrink: 0.1 })
      k.at(0, 0.72, 0, 0, () => k.hall(1.05, 0.62, 0.66, { podium: false, faces: { front: (put) => put(0, 0, () => k.entry(0.26, 0.46)), right: (put) => put(0, 0.38, () => k.pane(0.12, 0.14)) } }))
      return
    }
    k.hall(w, d, h, {
      square: true,
      kind: s.wall === 'timber' ? 'stone' : undefined,
      faces: {
        front: (put) => {
          for (const x of [-0.55, -0.18, 0.18, 0.55]) put(x, 0.62, () => glass(k, 0.13, 0.4))
          if (s.wall !== 'planks' && s.wall !== 'logs' && !s.yurt) for (const x of [-0.72, -0.365, 0, 0.365, 0.72]) put(x, 0, () => k.add('box', 0, 0.42, 0.04, 0.075, 0.84, 0.1, s.trim, { vary: 0.05 }))
        },
        right: (put) => {
          put(0, 0, () => k.entry(0.28, 0.5))
          put(0, h - 0.18, () => rose(k, 0.36))
        },
      },
    })
    if (s.dome && s.cap !== 'onion') k.at(0.05, h + 0.18, 0, 0, () => {
      k.round([[0.44, 0], [0.44, 0.24]], { color: s.fort, w: 0.1, row: 0.08 })
      for (let i = 0; i < 10; i++) k.add('box', Math.sin(i * 0.628) * 0.445, 0.14, Math.cos(i * 0.628) * 0.445, 0.06, 0.13, 0.02, 0x1c1a1c, { rot: [0, i * 0.628, 0], vary: 0 })
      k.at(0, 0.24, 0, 0, () => k.dome(0.47, 0.9))
      k.emblem(0, 0.24 + 0.44, 0, 0.32)
    })
  })
  // věž
  const spire = { flag: false, name: s.cap === 'battlements' || s.cap === 'cone' ? 'spire' : undefined, rise: s.cap === 'battlements' || s.cap === 'cone' ? 0.95 : undefined }
  if (s.twins) {
    for (const z of [-1.2, -0.36])
      k.at(-0.95, 0, z, 0, () => {
        k.tower(0.38, 1.85, { cap: { flag: false, rise: 1.3 }, faces: { front: (put) => put(0, 1.4, () => k.slit(0.24)), right: (put) => put(0, 1.4, () => k.slit(0.24)) } })
        k.emblem(0, 3.2, 0, 0.18)
      })
  } else if (s.awning) minaret(k, -1.02, -0.8, 2.2)
  else if (!s.podium)
    k.at(-0.98, 0, -0.78, 0, () => {
      const t = 0.56
      k.tower(t, 1.6, { cap: spire, faces: { front: (put) => put(0, 1.25, () => k.pane(0.12, 0.24)), right: (put) => put(0, 1.25, () => k.pane(0.12, 0.24)) } })
    })
  // zahrada s ochozem
  k.at(0.25, 0, 0.55, 0, () => {
    const [gw, gd] = [2.0, 1.35]
    for (let i = 0; i < 420; i++) k.add('ball', k.r.around(0.86), 0.012, k.r.around(0.54), 0.15, 0.03, 0.13, k.r.pick([0x6c8a35, 0x7e9a40, 0x5a7a2c]), { vary: 0.08 })
    for (let i = 0; i < 900; i++) k.tuft(k.r.around(0.88), k.r.around(0.56), 0.06, 1)
    for (const [px, pz, a] of [[0.35, 0.18, 0], [-0.35, 0.18, 0], [0.35, -0.18, 0], [-0.35, -0.18, 0]]) {
      k.add('box', px, 0.03, pz, 0.36, 0.05, 0.2, 0x6a4b30, { vary: 0.03, rot: [0, a, 0] })
      for (let i = 0; i < 26; i++) k.add('ball', px + k.r.around(0.16), 0.09, pz + k.r.around(0.08), 0.05, 0.05, 0.05, k.r.pick([0x5f8a3a, 0x7aa04a, 0xd8c84a, 0xe8e2d0]), { vary: 0.08 })
    }
    well(k, 0, 0, 0.32)
    arcade(k, -gw / 2, -gd / 2, -gw / 2, gd / 2)
    arcade(k, -gw / 2, gd / 2, -0.25, gd / 2)
    arcade(k, 0.3, gd / 2, gw / 2, gd / 2)
    arcade(k, gw / 2, gd / 2, gw / 2, -0.25)
  })
  k.flag(1.4, 0, -1.36, 1.7, team, 0.46)
  k.at(-1.0, 0.02, 0.05, HP, () => k.banner(0.2, 0.44, team))
  if (s.cypress) for (const z of [0.35, 0.9]) cypress(k, -1.2, z, 1.0)
  return k.build()
}

/** Vysoké barevné okno. */
export function glass(k, w, h) {
  k.add('box', 0, 0, 0.004, w + 0.05, h, 0.03, k.s.trim, { vary: 0.03 })
  k.add('cyl', 0, h / 2, 0.004, w + 0.05, 0.03, w + 0.05, k.s.trim, { rot: [HP, 0, 0], vary: 0.03 })
  for (let j = 0; j < 6; j++) for (let i = 0; i < 2; i++) k.add('box', (i - 0.5) * w * 0.46, ((j + 0.5) / 6 - 0.5) * h, 0.014, w * 0.42, h / 6.6, 0.02, k.r.pick([0x2f5f8a, 0x2a4f78, 0xb08a34, 0x8f3a30]), { vary: 0.08 })
  k.add('cyl', 0, h / 2 + 0.005, 0.012, w * 0.8, 0.026, w * 0.8, 0x2a4f78, { rot: [HP, 0, 0], vary: 0 })
}

function rose(k, q) {
  k.add('cyl', 0, 0, 0.006, q, 0.03, q, k.s.trim, { rot: [HP, 0, 0], vary: 0 })
  k.add('cyl', 0, 0, 0.014, q * 0.82, 0.026, q * 0.82, 0x1f3450, { rot: [HP, 0, 0], vary: 0 })
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    k.add('cyl', Math.cos(a) * q * 0.27, Math.sin(a) * q * 0.27, 0.022, q * 0.16, 0.024, q * 0.16, i % 2 ? 0xc79a3c : 0x9a3a34, { rot: [HP, 0, 0], vary: 0 })
  }
  k.add('cyl', 0, 0, 0.024, q * 0.22, 0.026, q * 0.22, 0xe2c06a, { rot: [HP, 0, 0], vary: 0 })
}

/** Ochoz s oblouky z bodu A do bodu B. */
export function arcade(k, ax, az, bx, bz, h = 0.44) {
  const { s } = k
  const len = Math.hypot(bx - ax, bz - az)
  const n = Math.max(1, Math.round(len / 0.26))
  for (let i = 0; i <= n; i++) {
    const [x, z] = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]
    k.add('cyl', x, h * 0.42, z, 0.055, h * 0.84, 0.055, s.yurt || s.wall === 'logs' || s.wall === 'planks' ? s.wood : s.trim, { vary: 0.06 })
    k.add('stone', x, 0.03, z, 0.1, 0.06, 0.1, s.stone)
    k.add('box', x, h * 0.84, z, 0.09, 0.04, 0.09, s.trim, { vary: 0.05 })
  }
  k.at((ax + bx) / 2, h * 0.88, (az + bz) / 2, -Math.atan2(bz - az, bx - ax), () => {
    k.add('box', 0, 0.03, 0, len + 0.1, 0.07, 0.1, s.trim, { vary: 0.04 })
    if (s.roof.shape === 'flat') k.add('box', 0, 0.08, 0, len + 0.16, 0.04, 0.18, s.plaster, { vary: 0.03 })
    else k.at(0, 0.05, 0, 0, () => k.gable(len + 0.14, 0.24, 0.12, { kind: s.roof.kind === 'thatch' ? 'thatch' : 'shingle', color: s.roof.color, ridgeColor: s.roof.ridge }))
  })
}

export function minaret(k, x, z, h) {
  const { s } = k
  k.at(x, 0, z, 0, () => {
    k.at(0, 0, 0, 0, () => k.tower(0.44, h * 0.4, { cap: null, corners: false }))
    k.at(0, h * 0.4, 0, 0, () => {
      k.round([[0.19, 0], [0.155, h * 0.42]], { color: s.fort, w: 0.07, row: 0.07, pick: (m, row) => (row % 5 === 0 ? 0xa8703c : s.fort) })
      k.round([[0.16, h * 0.4], [0.25, h * 0.43], [0.25, h * 0.48]], { color: s.trim, w: 0.06, row: 0.05 })
      k.round([[0.12, h * 0.44], [0.12, h * 0.56]], { color: s.fort, w: 0.05, row: 0.06 })
      k.at(0, h * 0.56, 0, 0, () => k.dome(0.14, 1.4))
      k.emblem(0, h * 0.56 + 0.2, 0, 0.2)
    })
  })
}

/** Univerzita: patrová budova s ochozem, věž hvězdárny a nebeská koule na nádvoří. */
export function university(team, s) {
  const k = new Builder(71, team, s)
  k.yard(2.96, 2.96)
  k.paving(2.6, 2.6, 520)
  const windows = (n, w) => (put) => {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * w
      put(x, 1.02, () => k.pane(0.11, 0.2))
      put(x, 0.4, () => k.pane(0.12, 0.24))
    }
  }
  const kind = s.wall === 'timber' ? 'stone' : undefined
  k.at(0.28, 0, -0.98, 0, () => k.hall(2.1, 0.8, 1.3, { kind, square: true, roof: { small: false }, faces: { front: windows(6, 2.0), right: (put) => put(0, 0.85, () => k.banner(0.24, 0.44, team)) } }))
  k.at(-0.98, 0, 0.42, 0, () =>
    k.at(0, 0, 0, HP, () =>
      k.hall(1.55, 0.72, 1.05, {
        kind,
        square: true,
        faces: {
          front: (put) => {
            put(0.1, 0, () => k.entry(0.28, 0.5))
            for (const x of [-0.55, -0.24, 0.52]) put(x, 0.5, () => k.pane(0.12, 0.24))
          },
          left: (put) => put(0, 0.55, () => k.pane(0.13, 0.26)),
        },
      }),
    ),
  )
  // hvězdárna
  k.at(-0.98, 0, -0.95, 0, () => {
    k.tower(0.78, 1.75, { kind: s.yurt ? 'felt' : 'stone', cap: null, faces: { front: (put) => put(0, 1.42, () => k.pane(0.12, 0.22)), right: (put) => put(0, 1.42, () => k.pane(0.12, 0.22)) } })
    k.at(0, 1.75, 0, 0, () => {
      k.add('box', 0, 0.02, 0, 0.86, 0.06, 0.86, s.trim)
      k.round([[0.36, 0.03], [0.36, 0.2]], { color: s.fort, w: 0.09, row: 0.08 })
      k.at(0, 0.2, 0, 0, () => k.dome(0.38, 0.95, s.dome ?? 0x5f8f86))
      // dalekohled ve štěrbině kopule
      k.beam(-0.02, 0.3, 0.16, -0.28, 0.62, 0.5, 0.1, 0xb08a3e, { geo: 'cyl', vary: 0.03 })
      k.beam(-0.25, 0.585, 0.46, -0.34, 0.69, 0.57, 0.13, 0xd0a850, { geo: 'cyl', vary: 0.03 })
    })
  })
  // nebeská koule
  k.at(0.55, 0, 0.55, 0, () => {
    k.round([[0.34, 0], [0.34, 0.1]], { color: s.stone, geo: 'stone', w: 0.12, row: 0.1, thick: 0.1 })
    k.add('cyl', 0, 0.09, 0, 0.66, 0.05, 0.66, s.stone)
    k.beam(0, 0.1, 0, 0, 0.34, 0, 0.1, s.stone, { geo: 'cyl' })
    k.at(0, 0.66, 0, 0, () => {
      k.add('ball', 0, 0, 0, 0.17, 0.17, 0.17, 0x2f6f8a, { vary: 0 })
      for (const rot of [[0, 0, 0], [HP, 0, 0], [HP, HP, 0], [0.5, 0.3, 0.4]]) k.at(0, 0, 0, rot, () => k.ring(0.31, 0, 0.028, s.metal, { vary: 0.03 }))
    })
  })
  for (const [x, z] of [[1.36, -0.3], [-0.3, 1.34]]) s.cypress ? cypress(k, x, z, 0.9) : k.flag(x, 0, z, 1.05, team, 0.34)
  k.add('box', 0.05, 0.13, 1.05, 0.5, 0.04, 0.16, s.wood)
  for (const e of [-0.2, 0.2]) k.add('box', 0.05 + e, 0.06, 1.05, 0.05, 0.12, 0.14, s.stone)
  figure(k, 1.05, 0.25, -1.2, { coat: 0x4a5a6a })
  return k.build()
}
