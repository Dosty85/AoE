import { Builder, HP } from './builder.js'
import { anvil, dummy, fence, hay, horse, target, trough, weaponRack, wheel } from './props.js'

/** Kasárna 3×3: hlavní křídlo, věž a cvičný dvůr za kůly. */
export function barracks(team, s) {
  const k = new Builder(23, team, s)
  k.yard(2.95, 2.95)
  const h = 0.92
  k.at(0.24, 0, -0.78, 0, () =>
    k.hall(1.95, 0.95, h, {
      faces: {
        front: (put) => {
          put(-0.3, 0, () => k.entry(0.28, 0.56))
          for (const x of [-0.74, 0.25, 0.76]) put(x, 0.7, () => k.pane(0.12, 0.14))
          for (const x of [0.0, 0.5]) put(x, 0.42, () => k.shield(0, 0))
        },
        right: (put) => put(0, 0.42, () => k.banner(0.22, 0.4, team)),
      },
    }),
  )
  k.at(-0.99, 0, -0.78, 0, () =>
    k.tower(0.76, 1.55, {
      faces: {
        front: (put) => {
          put(0, 1.26, () => k.slit())
          put(0, 0.55, () => k.banner(0.24, 0.5, team))
        },
        right: (put) => put(0, 1.26, () => k.slit()),
      },
    }),
  )
  for (const [a, b, c, d] of [[-1.34, -0.25, -1.34, 1.34], [-1.34, 1.34, -0.4, 1.34], [0.42, 1.34, 1.34, 1.34], [1.34, 1.34, 1.34, -0.15]]) fence(k, a, b, c, d, 'poles', 0.42)
  for (const x of [-0.38, 0.4]) {
    k.beam(x, 0, 1.34, x, 0.78, 1.34, 0.08, 0x5b3d24)
    k.add('ball', x, 0.81, 1.34, 0.1, 0.1, 0.1, team, { vary: 0, hue: 0 })
  }
  weaponRack(k, 0.92, 0.02, 0)
  dummy(k, -0.85, 0.5, 0.7)
  dummy(k, -0.6, 1.0, 0.8)
  dummy(k, 0.92, 0.8, 0.6)
  k.barrel(-1.1, 0.04, 0.13)
  k.barrel(-0.92, 0.08, 0.13)
  k.logs(0.12, 0.5, 0.9, 2, 0.34, 0.08)
  return k.build()
}

/** Střelnice 3×3: dlouhý otevřený přístřešek vlevo, terče podél zadní strany. */
export function archeryRange(team, s) {
  const k = new Builder(29, team, s)
  k.yard(2.95, 2.95)
  k.at(-1.36, 0, 0.42, HP, () => {
    k.shed(1.9, 0.72, 1.08, 0.84, { back: true })
    k.at(0, 0, 0.02, 0, () => k.planks(1.84, 0.62, { color: s.wood, pw: 0.07 }))
  })
  weaponRack(k, -1.08, 0.75, HP, true)
  weaponRack(k, -1.08, 0.05, HP, true)
  k.at(-0.86, 0, -0.98, 0, () =>
    k.hall(0.98, 0.82, 0.95, {
      faces: {
        front: (put) => put(0.1, 0, () => k.entry(0.24, 0.52)),
        right: (put) => put(0, 0.45, () => k.banner(0.2, 0.4, team)),
      },
    }),
  )
  // zástěna za terči
  k.at(0.62, 0, -1.34, 0, () => {
    k.planks(1.5, 0.92, { color: 0x8a6236, pw: 0.075 })
    for (const x of [-0.72, 0, 0.72]) k.beam(x, 0, 0.03, x, 1.02, 0.03, 0.06, s.wood)
    k.at(0, 1.02, 0.02, 0, () => k.cloth(1.56, 0.2, 0.08))
  })
  target(k, 0.1, -0.95, 0.1)
  target(k, 0.64, -1.0, 0)
  target(k, 1.18, -0.95, -0.1)
  // palebná čára
  fence(k, -0.35, 1.12, 1.3, 1.12, 'rails', 0.32)
  for (const x of [0.05, 0.62, 1.15]) {
    k.add('cyl', x, 0.12, 0.92, 0.12, 0.24, 0.12, 0x6d4a2c)
    for (let i = 0; i < 6; i++) k.beam(x + k.r.around(0.03), 0.2, 0.92 + k.r.around(0.03), x + k.r.around(0.05), 0.42, 0.92 + k.r.around(0.05), 0.01, 0xe0d8c0)
  }
  hay(k, 1.15, 0.1, 0.4)
  k.flag(1.38, 0, 0.2, 1.5, team, 0.44)
  k.flag(-0.4, 0, 1.3, 1.25, team, 0.44)
  return k.build()
}

/** Stáj 3×3: dlouhá budova s půlenými vraty, vpředu výběh s koňmi. */
export function stable(team, s) {
  const k = new Builder(31, team, s)
  k.yard(2.95, 2.95)
  const horses = [0x7a4a28, 0x3f2a1e, 0xb08a5a]
  k.at(0, 0, -0.86, 0, () =>
    k.hall(2.62, 0.9, 0.98, {
      faces: {
        front: (put) => {
          for (let i = 0; i < 4; i++)
            put(-0.93 + i * 0.62, 0, () => {
              k.add('box', 0, 0.36, 0, 0.42, 0.74, 0.03, s.wood, { vary: 0.04 })
              k.add('box', 0, 0.37, 0.012, 0.34, 0.68, 0.03, 0x1a1715, { vary: 0 })
              k.at(0, 0, 0.03, 0, () => k.planks(0.34, 0.33, { color: 0x94703f, pw: 0.06 }))
              k.beam(-0.16, 0.03, 0.06, 0.16, 0.3, 0.06, 0.03, s.wood)
              if (i === 3) return
              const c = horses[i]
              const o = { geo: 'cyl', vary: 0.03, hue: 0.004 }
              k.beam(0, 0.32, -0.02, 0, 0.56, 0.12, 0.13, c, o)
              k.beam(0, 0.57, 0.1, 0, 0.44, 0.25, 0.1, c, o)
              for (const e of [-1, 1]) k.add('cone', e * 0.035, 0.64, 0.1, 0.035, 0.07, 0.035, c, { vary: 0 })
              k.add('box', 0, 0.55, 0.23, 0.035, 0.1, 0.02, 0xe8e0d0, { rot: [0.7, 0, 0], vary: 0 })
            })
        },
        right: (put) => put(0, 0.45, () => k.banner(0.22, 0.4, team)),
      },
    }),
  )
  for (const [a, b, c, d] of [[-1.36, -0.3, -1.36, 1.34], [-1.36, 1.34, 1.36, 1.34], [1.36, 1.34, 1.36, -0.3]]) fence(k, a, b, c, d, 'rails', 0.46)
  horse(k, -0.62, 0.62, 0.75, 0x8a5630)
  horse(k, 0.55, 0.62, -2.2, 0xd8cdb8)
  hay(k, 1.1, -0.05, 0.42)
  trough(k, -1.05, 0.45, HP, 0.6)
  k.flag(1.38, 0, 0.2, 1.5, team, 0.44)
  k.flag(-1.36, 0, 1.34, 1.2, team, 0.44)
  return k.build()
}

/** Obléhací dílna 3×3: vysoká otevřená hala, uvnitř beranidlo, venku katapult. */
export function siegeWorkshop(team, s) {
  const k = new Builder(73, team, s)
  k.yard(2.95, 2.95)
  k.at(-0.35, 0, -0.5, 0, () => {
    k.canopy(2.0, 1.62, 1.3)
    k.at(0, 0, -0.76, 0, () => k.wall(1.95, 1.2))
    k.at(-0.95, 0, 0, HP, () => k.wall(1.5, 1.2))
    k.at(0, 0.98, 0.8, 0, () => k.banner(0.3, 0.3, team))
    // beranidlo
    k.at(0.1, 0, 0.05, 0, () => {
      for (const x of [-0.5, 0.5]) for (const z of [-0.26, 0.26]) wheel(k, x, 0.17, z, 0.34)
      for (const x of [-0.55, 0.55]) for (const e of [-1, 1]) k.beam(x, 0.15, e * 0.26, x, 0.82, 0, 0.055, 0x6d4a2c)
      for (const e of [-1, 1]) k.beam(-0.62, 0.2, e * 0.24, 0.62, 0.2, e * 0.24, 0.06, 0x6d4a2c)
      k.beam(-0.62, 0.83, 0, 0.62, 0.83, 0, 0.06, 0x6d4a2c)
      k.beam(-0.75, 0.4, 0, 0.85, 0.4, 0, 0.17, 0x8a6236, { geo: 'cyl' })
      k.add('cone', 0.95, 0.4, 0, 0.21, 0.24, 0.21, 0x5b6068, { rot: [0, 0, -HP], vary: 0.03 })
      for (const x of [-0.35, 0.35]) k.beam(x, 0.8, 0, x, 0.48, 0, 0.016, 0xd0bd90)
    })
  })
  // katapult na dvoře
  k.at(0.62, 0, 0.92, 0.25, () => {
    for (const x of [-0.36, 0.36]) for (const z of [-0.24, 0.24]) wheel(k, x, 0.15, z, 0.3)
    for (const e of [-1, 1]) {
      k.beam(-0.5, 0.2, e * 0.18, 0.5, 0.2, e * 0.18, 0.07, 0x7a5433)
      k.beam(0.05, 0.2, e * 0.18, 0.05, 0.66, e * 0.18, 0.06, 0x7a5433)
      k.beam(0.4, 0.2, e * 0.18, 0.06, 0.6, e * 0.18, 0.045, 0x7a5433)
    }
    k.beam(0.05, 0.66, -0.22, 0.05, 0.66, 0.22, 0.07, 0x7a5433)
    k.beam(0.12, 0.24, 0, -0.42, 0.84, 0, 0.055, 0x94703f)
    k.add('ball', -0.45, 0.87, 0, 0.17, 0.1, 0.17, 0x5a3f26)
    k.add('stone', -0.46, 0.94, 0, 0.13, 0.12, 0.13, 0x9a9690)
  })
  k.logs(-0.95, 1.05, HP, 3, 0.7, 0.1)
  wheel(k, 1.05, 0.22, -0.75, 0.46, HP)
  wheel(k, 1.13, 0.22, -0.72, 0.46, HP)
  for (let i = 0; i < 9; i++) k.add('stone', 1.12 + k.r.around(0.12), 0.07 + (i > 5 ? 0.11 : 0), -0.05 + k.r.around(0.14), 0.15, 0.13, 0.14, 0x9a9690, { rot: [0, k.r(3), 0], vary: 0.12 })
  k.crate(-0.3, 1.18, 0.22, 0.4)
  k.barrel(-0.05, 1.25, 0.14)
  k.flag(1.38, 0, 0.35, 1.4, team, 0.46)
  k.flag(-1.38, 0, 1.36, 1.3, team, 0.46)
  return k.build()
}

/** Kovárna 3×3: kamenný dům se širokým komínem a otevřená výheň. */
export function blacksmith(team, s) {
  const k = new Builder(79, team, s)
  const { r } = k
  k.yard(2.95, 2.95)
  k.at(-0.45, 0, -0.62, 0, () =>
    k.hall(1.45, 1.2, 1.02, {
      square: true,
      kind: s.wall === 'timber' || s.wall === 'plaster' ? 'stone' : undefined,
      faces: {
        front: (put) => {
          put(-0.36, 0, () => k.entry(0.28, 0.56))
          put(0.28, 0.55, () => k.pane(0.16, 0.18))
        },
        right: (put) => put(-0.36, 0.45, () => k.banner(0.2, 0.42, team)),
      },
    }),
  )
  // komín s výhní na pravé straně
  k.at(0.62, 0, -0.75, 0, () => {
    k.sides(0.62, 0.62, (len, name) => {
      k.stoneWall(len, 1.15, { course: 0.085, color: s.stone, depth: 0.06 })
      if (name !== 'front' && name !== 'right') return
      k.add('box', 0, 0.42, 0.03, 0.38, 0.34, 0.03, 0x1a0f0a, { vary: 0 })
      k.add('glow', 0, 0.36, 0.04, 0.34, 0.16, 0.02, 0xff7a1a, { vary: 0 })
      for (let i = 0; i < 26; i++) k.add('glow', r.around(0.15), 0.31 + r(0.17), 0.055, 0.05, r(0.04, 0.09), 0.02, r.pick([0xffb52e, 0xff8a1e, 0xf2551a, 0xffd560]), { rot: [0, 0, r.around(0.8)], vary: 0 })
      k.add('stone', 0, 0.62, 0.03, 0.5, 0.07, 0.08, s.trim)
      k.add('stone', 0, 0.22, 0.05, 0.5, 0.08, 0.12, s.trim)
    })
    k.sides(0.46, 0.46, () => k.at(0, 1.13, 0, 0, () => k.stoneWall(0.46, 0.95, { course: 0.085, color: s.stone })))
    k.sides(0.62, 0.62, (len) => k.at(0, 1.13, 0, 0, () => k.slope(len, 0.1, 0.14, { kind: 'shingle', color: s.trim, left: 0.09, right: 0.09 })))
    k.add('stone', 0, 2.1, 0, 0.58, 0.07, 0.58, s.trim)
    k.add('box', 0, 2.13, 0, 0.32, 0.03, 0.32, 0x141110, { vary: 0 })
  })
  anvil(k, 0.55, 0.45, 0.5)
  // káď, měchy, uhlí
  k.add('cyl', 1.15, 0.15, 0.1, 0.3, 0.3, 0.3, 0x7d5632)
  k.add('cyl', 1.15, 0.3, 0.1, 0.25, 0.01, 0.25, 0x3f6f86, { vary: 0 })
  for (let i = 0; i < 90; i++) {
    const [a, q] = [r(6.28), Math.sqrt(r()) * 0.26]
    k.add('stone', -1.1 + Math.cos(a) * q, 0.03 + (0.26 - q) * r(0.6), 0.35 + Math.sin(a) * q, 0.08, 0.06, 0.07, 0x26272a, { rot: [r(3), r(3), 0], vary: 0.08 })
  }
  weaponRack(k, -0.35, 0.72, 0.1)
  for (const [x, y] of [[-0.55, 0.18], [-0.2, 0.18]]) k.at(x, 0.05, 1.12, [-0.35, 0, 0], () => k.shield(0, y))
  k.add('box', -0.38, 0.1, 1.05, 0.7, 0.18, 0.06, s.wood)
  k.crate(0.95, 1.05, 0.22, 0.2)
  k.barrel(1.2, 0.85, 0.14)
  k.logs(-1.2, 1.0, 0, 3, 0.5, 0.09)
  k.flag(1.36, 0, -0.3, 1.5, team, 0.44)
  return k.build()
}
