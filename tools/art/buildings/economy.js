import { Builder, HP } from './builder.js'
import { cart, hay } from './props.js'

/** Sklad dřeva 1×1: otevřený přístřešek nad kládami, špalek se sekerou. */
export function lumberCamp(team, s) {
  const k = new Builder(41, team, s)
  k.yard(1.02, 1.02)
  k.at(-0.06, 0, -0.14, 0, () => {
    k.canopy(0.78, 0.6, 0.8, { rise: s.roof.shape === 'flat' ? undefined : 0.36 })
    k.logs(-0.02, 0, HP, 4, 0.62, 0.11)
  })
  k.logs(0.36, 0.3, 0.2, 2, 0.34, 0.085)
  k.add('cyl', -0.24, 0.09, 0.36, 0.17, 0.18, 0.17, 0x6a4b2e)
  k.add('cyl', -0.24, 0.183, 0.36, 0.14, 0.01, 0.14, 0xc9a56c)
  k.beam(-0.24, 0.19, 0.36, -0.08, 0.42, 0.4, 0.024, 0x8a6a42)
  k.add('box', -0.22, 0.23, 0.365, 0.05, 0.11, 0.025, 0xc0c5cb, { rot: [0, 0, -0.6] })
  for (let i = 0; i < 40; i++) k.add('box', -0.1 + k.r.around(0.3), 0.012, 0.38 + k.r.around(0.1), 0.05, 0.008, 0.02, 0xd8b578, { rot: [0, k.r(3), 0], vary: 0.1 })
  k.flag(-0.46, 0, 0.26, 1.5, team, 0.28)
  return k.build()
}

/** Důl 1×1: vstup do štoly pod boudou s kladkou, vozík rudy. */
export function miningCamp(team, s) {
  const k = new Builder(43, team, s)
  const { r } = k
  k.yard(1.02, 1.02)
  // suť vzadu
  for (let i = 0; i < 260; i++) {
    const [x, z] = [r.around(0.48), r(-0.48, 0.02)]
    const q = r(0.07, 0.15)
    k.add('stone', x, r(0.26) * (1 - Math.abs(x) * 1.4), z, q, q * 0.8, q, r.pick([0x8d8a84, 0x9c978d, 0x7a7872]), { rot: [r(3), r(3), 0], vary: 0.14 })
  }
  k.at(-0.12, 0, -0.16, 0, () => {
    const [w, d, h] = [0.54, 0.5, 0.82]
    k.sides(w, d, (len, name) => {
      if (!k.seen()) return k.add('box', 0, h / 2, 0, len, h, 0.03, s.wood, { vary: 0 })
      k.planks(len, h, { color: s.wall === 'adobe' || s.wall === 'carved' ? s.plaster : 0x8a6236, pw: 0.06 })
      if (name !== 'front') return
      k.add('box', 0, 0.28, 0.02, 0.3, 0.56, 0.03, 0x161416, { vary: 0 })
      for (const e of [-1, 1]) k.beam(e * 0.17, 0, 0.04, e * 0.15, 0.6, 0.04, 0.055, s.wood)
      k.beam(-0.22, 0.61, 0.04, 0.22, 0.61, 0.04, 0.06, s.wood)
    })
    k.at(0, h, 0, 0, () => k.roof(w, d))
  })
  // rumpál s kladkou
  for (const x of [0.22, 0.42]) {
    k.beam(x, 0, -0.2, x, 0.95, -0.02, 0.045, s.wood)
    k.beam(x, 0, 0.16, x, 0.95, -0.02, 0.045, s.wood)
  }
  k.beam(0.16, 0.95, -0.02, 0.48, 0.95, -0.02, 0.05, s.wood)
  k.add('cyl', 0.32, 0.88, -0.02, 0.17, 0.05, 0.17, 0x8a6236, { rot: [0, 0, HP] })
  k.beam(0.32, 0.86, 0.06, 0.32, 0.34, 0.06, 0.013, 0xd0bd90)
  k.add('cyl', 0.32, 0.27, 0.06, 0.15, 0.15, 0.15, 0x7d5632)
  // vozík s rudou
  k.at(-0.02, 0, 0.36, 0.15, () => {
    k.add('box', 0, 0.17, 0, 0.32, 0.15, 0.2, 0x6d4a2c)
    k.add('box', 0, 0.17, 0, 0.335, 0.03, 0.215, 0x3d3a38)
    for (const x of [-0.1, 0.1]) for (const z of [-0.1, 0.1]) k.add('cyl', x, 0.055, z, 0.11, 0.03, 0.11, 0x3d3a38, { rot: [HP, 0, 0] })
    for (let i = 0; i < 34; i++) k.add('stone', r.around(0.13), 0.25 + r(0.05), r.around(0.07), 0.07, 0.06, 0.06, i % 2 ? 0xe2b12f : 0xa8a59d, { rot: [r(3), r(3), 0], vary: 0.12 })
  })
  for (const z of [0.29, 0.43]) k.beam(-0.42, 0.012, z, 0.38, 0.012, z + 0.02, 0.02, 0x55504a)
  k.beam(0.4, 0, 0.32, 0.3, 0.36, 0.24, 0.022, 0x8a6a42)
  k.beam(0.2, 0.33, 0.27, 0.4, 0.38, 0.21, 0.025, 0x6b6f75)
  k.flag(-0.46, 0, 0.2, 1.5, team, 0.28)
  return k.build()
}

const HUB = [-0.2, 1.72, 0.42] // střed lopatek mlýna

/** Mlýn 3×3 bez lopatek, ty jsou zvlášť, aby se točily bez výměny celého obrázku. */
export function mill(team, s) {
  const k = new Builder(47, team, s)
  k.yard(2.7, 2.7)
  k.at(HUB[0], 0, -0.38, 0, () => {
    const wood = s.wall === 'planks' || s.wall === 'logs' || s.yurt
    if (s.podium) k.steps(1.5, 1.5, 0.16, { n: 1, stairs: 0.4 })
    k.round([[0.62, 0], [0.56, 0.5]], { color: s.stone, geo: 'stone', w: 0.13, row: 0.09, thick: 0.08, vary: 0.18 })
    if (wood) k.round([[0.55, 0.5], [0.44, 1.5]], { color: s.yurt ? s.plaster : s.wall === 'logs' ? 0x8f6438 : s.plaster, w: 0.075, row: 0.25, vary: 0.14 })
    else k.round([[0.56, 0.5], [0.46, 1.5]], s.wall === 'plaster' || s.wall === 'adobe' ? { color: s.plaster, w: 0.1, row: 0.09, vary: 0.06 } : { color: s.stone, geo: 'stone', w: 0.13, row: 0.09, thick: 0.07, vary: 0.18 })
    k.ring(0.565, 0.5, 0.05, s.trim)
    k.ring(0.48, 1.49, 0.07, s.wood)
    k.at(0, 0, 0.6, 0, () => k.entry(0.26, 0.5))
    for (const a of [0.75, HP]) k.at(Math.sin(a) * 0.53, 0.95, Math.cos(a) * 0.53, a, () => k.pane(0.12, 0.17))
    // čepička
    k.at(0, 1.5, 0, 0, () => {
      if (s.arch) k.dome(0.52, 0.9)
      else if (s.cap === 'onion') k.onion(0.5, s.roof.color)
      else if (s.roof.kind === 'thatch') k.hip(1.12, 1.12, 0.62, { kind: 'thatch', ridgeColor: s.roof.ridge })
      else k.round([[0.6, -0.03], [0.44, 0.24], [0.02, 0.66]], { color: s.roof.color, w: 0.08, row: 0.07, vary: 0.12 })
    })
    k.beam(0, HUB[1], 0.2, 0, HUB[1], 0.78, 0.1, s.wood, { geo: 'cyl' })
    k.flag(0, s.cap === 'onion' ? 2.4 : 2.02, 0, 0.42, team, 0.36)
  })
  // zásoby a vůz
  k.at(0.78, 0, -0.62, 0, () => k.hall(0.8, 0.78, 0.74, { square: true, faces: { front: (put) => put(0, 0, () => k.entry(0.22, 0.46)), right: (put) => put(0, 0.45, () => k.pane(0.12, 0.13)) } }))
  cart(k, 0.75, 0.62, 0.5, 'sacks')
  for (const [x, z, c] of [[-0.95, 0.35, 0xb59f74], [-0.82, 0.5, 0xa58c5e], [-1.0, 0.56, 0xc2ad82], [-0.85, 0.28, 0xc2ad82]]) k.sack(x, z, 0.17, c)
  hay(k, -0.85, 0.98, 0.42)
  k.add('cyl', 0.1, 0.07, 1.02, 0.5, 0.13, 0.5, s.stone, { vary: 0 })
  k.add('cyl', 0.1, 0.14, 1.02, 0.12, 0.05, 0.12, s.wood)
  return k.build()
}

/** Lopatky mlýna, `spin` 0–1 je čtvrt otočky (pak se obrázek opakuje). */
export function millSails(team, s, { spin = 0 } = {}) {
  const k = new Builder(48, team, s)
  k.at(HUB[0], HUB[1], HUB[2], 0, () => {
    k.add('cyl', 0, 0, 0.02, 0.17, 0.12, 0.17, s.wood, { rot: [HP, 0, 0] })
    k.add('ball', 0, 0, 0.09, 0.1, 0.1, 0.07, s.metal)
    for (let i = 0; i < 4; i++)
      k.at(0, 0, 0, [0, 0, -(i + spin) * HP - 0.2], () => {
        k.beam(0, 0, 0, 0, 1.06, 0, 0.045, 0x6d4a2c)
        for (let j = 0; j < 9; j++) k.beam(-0.02, 0.24 + j * 0.1, 0.012, 0.24, 0.24 + j * 0.1, 0.03, 0.016, 0x8a6236)
        k.beam(0.24, 0.22, 0.03, 0.24, 1.06, 0.03, 0.02, 0x8a6236)
        for (let j = 0; j < 8; j++) k.add('box', 0.12, 0.29 + j * 0.1, 0.034, 0.2, 0.094, 0.012, j === 7 ? team : s.podium || s.roof.kind === 'thatch' ? 0xcbb070 : 0xefe5cc, j === 7 ? { vary: 0, hue: 0 } : { vary: 0.03 })
      })
  })
  return k.build()
}

/** Farma 3×3: ploché průchozí pole. 0 zorané, 1 vzešlé, 2 zelené, 3 zralé, 4 vyčerpané. */
export function farm(team, s, { stage = 3 } = {}) {
  const k = new Builder(53, team, s)
  const { r } = k
  const half = 1.42
  const rows = 13
  const soil = stage === 4 ? [0xa08a62, 0x937c56, 0xac956c] : [0x6b4c30, 0x5f432a, 0x775638]
  for (let i = 0; i < 1500; i++) k.add('ball', r.around(half), 0.0, r.around(half), r(0.1, 0.18), 0.014, r(0.08, 0.14), r.pick(soil), { rot: [0, r(3), 0], vary: 0.07 })
  for (let j = 0; j < rows; j++) {
    const z = ((j + 0.5) / rows - 0.5) * half * 2
    for (let i = 0; i < 62; i++) {
      const x = ((i + r()) / 62 - 0.5) * half * 2
      k.add('ball', x, 0.012, z + r.around(0.012), 0.11, stage === 4 ? 0.04 : 0.075, 0.12, r.pick(soil), { rot: [0, r(3), 0], vary: 0.1 })
    }
    if (stage === 0) continue
    const count = stage === 4 ? 26 : stage === 1 ? 46 : 96
    for (let i = 0; i < count; i++) {
      if (stage === 4 && r() < 0.35) continue
      const x = ((i + r()) / count - 0.5) * half * 1.96
      const zz = z + r.around(0.035)
      if (stage === 1) k.tuft(x, zz, 0.08, 4, [0x6fa03a, 0x86b548, 0x5c8c30])
      else if (stage === 2) k.tuft(x, zz, 0.2, 5, [0x5f9434, 0x74a840, 0x4f822c, 0x8ab850])
      else if (stage === 4) k.tuft(x, zz, 0.06, 4, [0xb99a5a, 0xa88a4c, 0x8f8a58])
      else
        for (let q = 0; q < 3; q++) {
          const [px, pz, h, lean] = [x + r.around(0.03), zz + r.around(0.03), r(0.2, 0.29), r.around(0.16)]
          k.add('box', px, h / 2, pz, 0.009, h, 0.009, 0xc9a13c, { rot: [lean, 0, lean], vary: 0.1 })
          k.add('ball', px - lean * h * 0.5, h, pz + lean * h * 0.5, 0.026, 0.085, 0.026, r.pick([0xe6bf4e, 0xd8ab38, 0xf0d070]), { rot: [lean, 0, lean], vary: 0.08 })
        }
    }
  }
  // proutěný plot jen v rozích, polem se chodí
  for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]])
    for (const [dx, dz] of [[-cx, 0], [0, -cz]]) {
      const at = (t) => [cx * 1.45 + dx * t * 0.44, cz * 1.45 + dz * t * 0.44]
      for (let i = 0; i <= 5; i++) {
        const [x, z] = at(i / 5)
        k.beam(x, 0, z, x, 0.2 + r(0.03), z, 0.024, 0x6d4a2c)
      }
      for (let i = 0; i < 5; i++) k.beam(...[at(0)[0], 0.03 + i * 0.035, at(0)[1]], ...[at(1)[0], 0.03 + i * 0.035, at(1)[1]], 0.022, 0x9a7845, { vary: 0.14 })
    }
  k.beam(-1.45, 0, 1.45, -1.45, 0.42, 1.45, 0.03, 0x5b3d24)
  k.add('box', -1.4, 0.36, 1.4, 0.15, 0.1, 0.012, team, { rot: [0, HP / 2, 0], vary: 0, hue: 0 })
  return k.build()
}

/**
 * Přístav 3×3. Molo míří do vody: `turn` 0 = +gy, 1 = +gx, 2 = −gy, 3 = −gx.
 * Na souši stojí zadní řada dlaždic, zbytek je nad vodou na kůlech.
 */
export function dock(team, s, { turn = 0 } = {}) {
  const k = new Builder(59, team, s)
  const { r } = k
  const deck = (x, z, w, d, y = 0.2) => {
    const n = Math.round(d / 0.085)
    for (let i = 0; i < n; i++) k.add('box', x + r.around(0.015), y, z + ((i + 0.5) / n - 0.5) * d, w, 0.035, (d / n) * 0.9, 0x9a7a50, { vary: 0.14 })
    for (const e of [-1, 1]) k.beam(x + (e * w) / 2 - e * 0.05, y - 0.04, z - d / 2, x + (e * w) / 2 - e * 0.05, y - 0.04, z + d / 2, 0.05, 0x5b4630)
    const m = Math.max(1, Math.round(d / 0.45))
    for (let i = 0; i <= m; i++)
      for (const e of [-1, 1]) {
        const pz = z + (i / m - 0.5) * (d - 0.08)
        k.add('cyl', x + e * (w / 2 - 0.01), 0.14, pz, 0.075, 0.36, 0.075, 0x5a4532, { vary: 0.12 })
        k.add('cyl', x + e * (w / 2 - 0.01), 0.02, pz, 0.082, 0.07, 0.082, 0x3f4a38)
      }
  }
  k.at(0, 0, 0, turn * HP, () => {
    k.at(0, 0, -1.02, 0, () => k.yard(2.9, 0.9))
    deck(-0.1, -0.25, 2.3, 0.75)
    deck(0.62, 0.78, 0.62, 1.32)
    deck(-0.85, 0.5, 0.5, 0.75)
    // bouda na břehu, stojí stranou od mola, ať ji neschová
    k.at(-0.5, 0.0, -0.82, 0, () => {
      const door = (put) => put(0.2, 0.2, () => k.entry(0.26, 0.5))
      const win = (put) => put(0, 0.55, () => k.pane(0.13, 0.16))
      k.hall(1.3, 0.85, 1.0, { square: true, podium: false, faces: { front: door, back: door, right: win, left: win } })
    })
    // jeřáb
    k.at(0.72, 0.2, 0.05, 0, () => {
      k.beam(0, 0, 0, 0, 1.25, 0, 0.09, s.wood)
      for (const [x, z] of [[0.2, 0], [-0.2, 0], [0, -0.2]]) k.beam(x, 0, z, 0, 0.4, 0, 0.045, s.wood)
      k.beam(0, 0.85, -0.2, 0, 1.5, 0.62, 0.065, s.wood)
      k.beam(0, 1.24, 0, 0, 1.46, 0.58, 0.014, 0xd0bd90)
      k.beam(0, 1.47, 0.58, 0, 0.62, 0.58, 0.014, 0xd0bd90)
      k.at(0, 0.44, 0.58, 0, () => k.crate(0, 0, 0.2, 0.4))
    })
    k.at(0, 0.21, 0, 0, () => {
      k.barrel(0.72, 1.2, 0.13)
      k.barrel(0.52, 1.3, 0.13)
      k.barrel(0.15, -0.1, 0.14)
      k.crate(-0.05, -0.02, 0.2, 0.3)
      k.crate(-0.92, 0.68, 0.17, 0.1)
      // sušák na sítě
      for (const x of [-1.02, -0.68]) k.beam(x, 0, 0.35, x, 0.5, 0.35, 0.035, s.wood)
      k.beam(-1.06, 0.48, 0.35, -0.64, 0.48, 0.35, 0.03, s.wood)
      for (let i = 0; i < 9; i++) k.beam(-1.02 + i * 0.043, 0.48, 0.355, -1.02 + i * 0.043, 0.1, 0.37, 0.009, 0xb8a888)
      for (let i = 0; i < 7; i++) k.beam(-1.02, 0.12 + i * 0.055, 0.365, -0.68, 0.12 + i * 0.055, 0.365, 0.009, 0xb8a888)
    })
    // loďka
    k.at(-0.2, 0, 0.85, 0.25, () => {
      const hull = (t, j) => [0.17 * Math.sqrt(Math.max(0, 1 - (t * 2) ** 2)) * (0.5 + j * 0.17), 0.02 + j * 0.045 + t * t * 0.28, t * 0.84]
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 4; j++) {
          const [[x0, y0, z0], [x1, y1, z1]] = [hull(i / 10 - 0.5, j), hull((i + 1) / 10 - 0.5, j)]
          for (const e of [-1, 1]) k.beam(e * x0, y0, z0, e * x1, y1, z1, 0.05, j === 3 ? 0x5a3f26 : 0x8a6236, { t2: 0.03, vary: 0.05 })
          if (j === 0) k.add('box', 0, 0.03, (z0 + z1) / 2, x0 + x1, 0.02, 0.09, 0x5a3f26)
        }
      for (const z of [-0.15, 0.15]) k.add('box', 0, 0.12, z, 0.27, 0.02, 0.07, 0x9a7a50)
    })
    k.flag(1.2, 0, -0.95, 1.5, team, 0.46)
    k.barrel(0.7, -1.2, 0.14)
    k.crate(0.92, -1.05, 0.2, 0.4)
  })
  return k.build()
}
