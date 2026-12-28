import { blend, PI, pose, sin, cos, step, smooth } from './rig.js'

// Pohyby lidí. Každý nastaví kostru `b` v čase t 0–1, `o` jsou odchylky jednotky (držení zbraně, délka kroku).

/** Postoj při chůzi a stání: co je v rukou. */
export const HOLD = {
  // jednoruční zbraň, štít vlevo
  arm: { R: [-0.19, 0.06, 0.13], w: [0.05, 0.75, 0.65], L: [0.17, 0.1, 0.15], n: [0.55, 0, 0.8] },
  free: { R: [-0.19, 0.0, 0.06], w: [0, 0.1, 1], L: [0.19, 0.0, 0.06] },
  // velký meč opřený o rameno
  shoulder: { R: [-0.12, 0.09, 0.17], w: [-0.18, 0.72, -0.62], L: [0.02, 0.0, 0.2] },
  // kopí svisle, pata u země
  upright: { R: [-0.2, 0.13, 0.13], w: [0.02, 1, 0.02], L: [0.17, 0.1, 0.15], n: [0.55, 0, 0.8] },
  // dlouhá zbraň oběma rukama šikmo přes tělo
  port: { R: [-0.13, 0.03, 0.15], w: [0.32, 0.9, 0.28], grip: [0.23] },
  bow: { R: [-0.18, 0.0, 0.06], w: [0, 0.1, 1], L: [0.2, 0.05, 0.12], n: [0.1, -0.35, 1] },
  crossbow: { R: [-0.12, 0.08, 0.13], w: [0.55, 0.35, 0.75], grip: [0.2] },
  gun: { R: [-0.12, 0.08, 0.13], w: [0.3, 0.8, 0.45], grip: [0.22] },
  javelin: { R: [-0.19, 0.05, 0.1], w: [0.05, 0.85, 0.5], L: [0.17, 0.1, 0.15], n: [0.55, 0, 0.8] },
}

const FEET = { RF: [-0.085, 0, -0.03, 0], LF: [0.085, 0, 0.05, 0] }
/** Bojový postoj, levá noha vpředu. */
const STANCE = { RF: [-0.1, 0, -0.17, 0.25], LF: [0.1, 0, 0.16, 0], hip: [0, -0.035, 0], knees: 0.35 }

export function idle(b, t, { hold = HOLD.free } = {}) {
  const br = sin(t * 2 * PI)
  pose(b, { ...FEET, ...hold, R: [hold.R[0], hold.R[1] + br * 0.006, hold.R[2]], hip: [0.008, -0.006 + br * 0.003, 0], lean: [0.03 + br * 0.012, 0, 0], head: [0, br * 0.14, 0] })
}

/** Chůze až klus. `stride` = kolik výšek postavy urazí za cyklus, tím pádem chodidla nekloužou. */
export function walk(b, t, { hold = HOLD.free, stride = 1.7, ground = 0.42, lift = 0.17, lean = 0.13, swing = 1, bob = 0.022 } = {}) {
  const travel = stride * ground
  const [ry, rz, rp] = step(t, { travel, lift, ground })
  const [ly, lz, lp] = step(t + 0.5, { travel, lift, ground })
  const a = (t + 0.29) * 2 * PI // v půli opory je tělo nejníž
  const arms = sin(t * 2 * PI + 0.25) * swing
  const up = cos((t - ground / 2) * 4 * PI)
  const free = hold === HOLD.free
  const R = hold.R.slice()
  const L = (hold.L ?? [0.17, 0, 0.07]).slice()
  R[2] += arms * -0.03 * (free ? 0 : 1)
  if (free) {
    // pravá ruka jde proti pravé noze
    Object.assign(R, [-0.17, 0.05 + 0.05 * Math.abs(arms), 0.08 - arms * 0.17])
    Object.assign(L, [0.17, 0.05 + 0.05 * Math.abs(arms), 0.08 + arms * 0.17])
  } else if (!hold.grip && hold.L) L[2] += arms * 0.03
  pose(b, {
    ...hold,
    R,
    L,
    RF: [-0.055, ry, rz, rp],
    LF: [0.055, ly, lz, lp],
    hip: [sin(a) * 0.008, -0.045 - up * bob, 0],
    turn: [arms * 0.14],
    lean: [lean, -arms * 0.24, sin(a) * 0.02],
    head: [-lean * 0.7, arms * 0.1, 0],
  })
}

const keyed = (keys) => (b, t, o = {}) => pose(b, blend(typeof keys === 'function' ? keys(o) : keys, t))

/** Sek jednou rukou: nápřah za hlavu, krok a úder šikmo dolů, dopad v 0,5. */
export const slash = keyed(({ hold = HOLD.arm }) => {
  const rest = { ...STANCE, ...hold, lean: [0.06, -0.1, 0], turn: [-0.1], head: [0, 0.1, 0] }
  return [
    [0, rest],
    [0.3, { ...STANCE, R: [-0.2, 0.42, -0.06], w: [-0.1, 0.6, -0.8], L: [0.13, 0.17, 0.2], n: [0.25, 0, 1], lean: [-0.12, -0.55, 0], turn: [-0.3], hip: [0, -0.03, -0.05], head: [0.05, 0.5, 0] }, 'hit'],
    [0.5, { ...STANCE, R: [-0.02, 0.1, 0.3], w: [0.35, -0.25, 0.9], L: [0.19, 0.08, 0.05], n: [0.8, 0, 0.5], lean: [0.32, 0.4, 0], turn: [0.25], hip: [0, -0.07, 0.07], head: [-0.15, -0.3, 0] }],
    [0.64, { ...STANCE, R: [0.05, -0.02, 0.24], w: [0.75, -0.5, 0.5], L: [0.19, 0.08, 0.03], n: [0.8, 0, 0.5], lean: [0.3, 0.5, 0], turn: [0.25], hip: [0, -0.06, 0.06], head: [-0.12, -0.35, 0] }],
    [1, rest],
  ]
})

/** Rozmach oběma rukama od ramene do pasu. */
export const cleave = keyed(({ grip = -0.11, hold = HOLD.shoulder }) => {
  const g = { grip: [grip] }
  const rest = { ...STANCE, ...hold, ...g, R: [-0.08, 0.12, 0.2], w: [-0.25, 0.8, 0.45], lean: [0.05, -0.1, 0], turn: [-0.1], head: [0, 0.1, 0] }
  return [
    [0, rest],
    [0.32, { ...STANCE, ...g, R: [-0.12, 0.4, 0.06], w: [-0.3, 0.5, -0.8], lean: [-0.16, -0.5, 0], turn: [-0.3], hip: [0, -0.02, -0.06], head: [0.1, 0.45, 0] }, 'hit'],
    [0.5, { ...STANCE, ...g, R: [0.0, 0.08, 0.29], w: [0.12, -0.2, 1], lean: [0.42, 0.3, 0], turn: [0.25], hip: [0, -0.09, 0.08], head: [-0.25, -0.2, 0] }],
    [0.66, { ...STANCE, ...g, R: [0.03, -0.01, 0.26], w: [0.35, -0.65, 0.75], lean: [0.42, 0.42, 0], turn: [0.28], hip: [0, -0.09, 0.07], head: [-0.25, -0.3, 0] }],
    [1, rest],
  ]
})

/** Bodnutí kopím. S `grip` drží oběma rukama. */
export const thrust = keyed(({ grip }) => {
  const g = grip ? { grip: [grip] } : { L: [0.16, 0.14, 0.18], n: [0.45, 0, 0.9] }
  const ready = { ...STANCE, ...g, R: [-0.17, 0.1, 0.0], aim: [0.03, -0.04, 1], lean: [0.08, -0.35, 0], turn: [-0.25], head: [0, 0.3, 0] }
  return [
    [0, ready],
    [0.32, { ...STANCE, ...g, R: [-0.18, 0.12, -0.12], aim: [0.03, -0.04, 1], lean: [0.0, -0.6, 0], turn: [-0.35], hip: [0, -0.04, -0.07], head: [0, 0.5, 0] }, 'hit'],
    [0.5, { ...STANCE, ...g, LF: [0.1, 0, 0.24, 0], R: [-0.1, 0.17, 0.23], aim: [0.03, -0.04, 1], lean: [0.32, 0.1, 0], turn: [0.1], hip: [0, -0.09, 0.1], head: [-0.2, 0, 0] }],
    [0.62, { ...STANCE, ...g, LF: [0.1, 0, 0.24, 0], R: [-0.1, 0.17, 0.21], aim: [0.03, -0.04, 1], lean: [0.3, 0.1, 0], turn: [0.1], hip: [0, -0.09, 0.09], head: [-0.2, 0, 0] }],
    [1, ready],
  ]
})

/** Lukostřelec stojí bokem, pravá ruka táhne tětivu. Tah hlásí `drawAt`. */
export const shootBow = keyed(({ up = 0.12 }) => {
  const side = { RF: [-0.1, 0, -0.14, 0], LF: [0.06, 0, 0.14, 0], hip: [0, -0.02, 0], turn: [-0.6], n: [0.62, up + 0.05, 0.78], Rp: [-1, 0.2, -0.6], Lp: [0.6, -1, 0] }
  const aimed = { ...side, L: [0.29, 0.3 + up * 0.25, 0.23], R: [-0.08, 0.3, 0.1], lean: [-0.02, -0.15, 0], head: [0, 0.7, 0] }
  return [
    [0, { ...side, L: [0.24, 0.16, 0.2], R: [0.1, 0.18, 0.15], lean: [0.08, -0.1, 0], head: [0.15, 0.5, 0] }],
    [0.15, { ...side, L: [0.28, 0.26, 0.22], R: [0.15, 0.27, 0.17], lean: [0.03, -0.1, 0], head: [0, 0.65, 0] }],
    [0.42, { ...aimed }],
    [0.52, { ...aimed }],
    [0.6, { ...aimed, R: [-0.17, 0.32, 0.03], lean: [-0.04, -0.2, 0] }],
    [0.8, { ...side, L: [0.26, 0.2, 0.21], R: [-0.13, 0.42, -0.1], lean: [0.02, -0.1, 0], head: [0.05, 0.5, 0] }],
    [1, { ...side, L: [0.24, 0.16, 0.2], R: [0.1, 0.18, 0.15], lean: [0.08, -0.1, 0], head: [0.15, 0.5, 0] }],
  ]
})
export const drawAt = (t) => (t < 0.15 ? 0 : t < 0.42 ? smooth((t - 0.15) / 0.27) : t < 0.55 ? 1 : 0)
export const nocked = (t) => t < 0.55 || t > 0.92

/** Kuše u líce, po výstřelu se skloní a natáhne. */
export const shootCrossbow = keyed(() => {
  const base = { RF: [-0.1, 0, -0.15, 0.2], LF: [0.09, 0, 0.13, 0], hip: [0, -0.03, 0], grip: [0.2], turn: [-0.2], Rp: [-1, -0.6, -0.2] }
  const aimed = { ...base, R: [-0.07, 0.29, 0.13], w: [0.1, 0.05, 1], lean: [0.07, -0.05, 0], head: [0.08, 0.1, 0.12] }
  const down = { ...base, R: [-0.05, 0.06, 0.12], w: [0.05, -0.75, 0.7], lean: [0.32, 0, 0], head: [0.2, 0, 0], hip: [0, -0.06, 0] }
  return [[0, aimed], [0.42, aimed, 'hit'], [0.5, { ...aimed, R: [-0.07, 0.31, 0.08], w: [0.1, 0.14, 1], lean: [-0.02, -0.08, 0] }], [0.66, down], [0.84, { ...down, R: [-0.05, 0.1, 0.1] }], [1, aimed]]
})

/** Obě pěsti nad hlavu a dolů. */
export const slam = keyed(({ hold }) => {
  const rest = { ...STANCE, ...hold, lean: [0.1, 0, 0], head: [0, 0, 0] }
  const wide = { RF: [-0.13, 0, -0.12, 0.1], LF: [0.13, 0, 0.12, 0], Rp: [-1, 0, 0.2], Lp: [1, 0, 0.2] }
  return [
    [0, { ...rest, ...wide }],
    [0.36, { ...rest, ...wide, R: [-0.13, 0.55, 0.05], L: [0.13, 0.55, 0.05], lean: [-0.25, 0, 0], head: [0.1, 0, 0], hip: [0, 0, -0.05] }, 'hit'],
    [0.5, { ...rest, ...wide, R: [-0.09, 0.02, 0.29], L: [0.09, 0.02, 0.29], lean: [0.55, 0, 0], head: [-0.3, 0, 0], hip: [0, -0.11, 0.05] }],
    [0.66, { ...rest, ...wide, R: [-0.09, 0.0, 0.28], L: [0.09, 0.0, 0.28], lean: [0.55, 0, 0], head: [-0.3, 0, 0], hip: [0, -0.11, 0.05] }],
    [1, { ...rest, ...wide }],
  ]
})

/** Hod přes rameno, předmět letí v 0,5. */
export const toss = keyed(({ hold = HOLD.javelin }) => {
  const rest = { ...STANCE, ...hold, lean: [0.05, -0.2, 0], turn: [-0.2], head: [0, 0.2, 0] }
  return [
    [0, rest],
    [0.34, { ...STANCE, R: [-0.24, 0.38, -0.14], w: [0.05, 0.3, 1], L: [0.2, 0.24, 0.22], n: [0.4, 0.2, 0.9], lean: [-0.2, -0.75, 0], turn: [-0.4], hip: [0, -0.03, -0.08], head: [0, 0.7, 0] }, 'hit'],
    [0.5, { ...STANCE, LF: [0.1, 0, 0.2, 0], R: [-0.08, 0.4, 0.25], w: [0.05, 0.05, 1], L: [0.2, 0.05, 0.0], n: [0.9, 0, 0.3], lean: [0.28, 0.35, 0], turn: [0.25], hip: [0, -0.06, 0.09], head: [-0.15, -0.2, 0] }],
    [0.64, { ...STANCE, LF: [0.1, 0, 0.2, 0], R: [0.03, 0.05, 0.25], w: [0.3, -0.6, 0.8], L: [0.2, 0.05, -0.02], n: [0.9, 0, 0.3], lean: [0.38, 0.45, 0], turn: [0.28], hip: [0, -0.07, 0.08], head: [-0.2, -0.3, 0] }],
    [1, rest],
  ]
})

/** Pád dozadu. */
export function die(b, t, { hold = HOLD.free } = {}) {
  const f = Math.min(1, t * 1.15)
  pose(b, blend([
    [0, { ...FEET, ...hold, lean: [0.05, 0, 0], hip: [0, 0, 0], head: [0, 0, 0] }],
    [0.3, { RF: [-0.1, 0, 0.04, 0], LF: [0.09, 0, 0.12, 0], R: [-0.24, 0.12, 0.16], w: [-0.6, 0.5, 0.6], L: [0.26, 0.2, 0.12], n: [0.8, 0.3, 0.5], grip: undefined, hip: [0, -0.12, -0.04], lean: [0.35, 0.15, 0.1], head: [0.35, 0, 0] }],
    [1, { RF: [-0.11, 0, 0.02, 0], LF: [0.1, 0.03, -0.06, 0], R: [-0.36, 0.22, 0.0], w: [-0.8, 0.45, -0.1], L: [0.4, 0.24, 0.0], n: [0.3, 0.1, 1], hip: [0, 0, 0], lean: [-0.06, 0.1, 0], head: [-0.15, 0.35, 0] }],
  ].map(([k, { grip: _, ...p }]) => [k, { ...p, L: p.L ?? [0.17, 0.05, 0.1] }]), f))
  // koleno povolí, tělo padá zrychleně jako kyvadlo
  const s = Math.pow(Math.max(0, (f - 0.18) / 0.82), 1.8)
  b.root.rotation.x = -s * PI * 0.485
  b.root.position.set(0, s * 0.075, s * 0.3)
}

// ---- práce vesničanů ----

/** Sekera šikmo do kmene. */
export const chop = keyed([
  [0, { ...STANCE, grip: [-0.16], R: [-0.03, 0.12, 0.27], w: [0.55, -0.15, 0.8], lean: [0.28, 0.3, 0], turn: [0.15], head: [-0.1, -0.2, 0] }],
  [0.4, { ...STANCE, grip: [-0.13], R: [-0.15, 0.4, 0.05], w: [-0.55, 0.6, -0.5], lean: [-0.1, -0.7, 0], turn: [-0.35], hip: [0, -0.02, -0.05], head: [0, 0.6, 0] }, 'hit'],
  [0.6, { ...STANCE, grip: [-0.16], R: [-0.02, 0.13, 0.28], w: [0.5, -0.2, 0.85], lean: [0.3, 0.38, 0], turn: [0.2], hip: [0, -0.06, 0.05], head: [-0.1, -0.3, 0] }],
  [0.76, { ...STANCE, grip: [-0.16], R: [-0.02, 0.12, 0.27], w: [0.5, -0.18, 0.85], lean: [0.29, 0.36, 0], turn: [0.2], hip: [0, -0.055, 0.05], head: [-0.1, -0.3, 0] }],
  [1, { ...STANCE, grip: [-0.16], R: [-0.03, 0.12, 0.27], w: [0.55, -0.15, 0.8], lean: [0.28, 0.3, 0], turn: [0.15], head: [-0.1, -0.2, 0] }],
])
/** Krumpáč nad hlavu a do skály. */
export const mine = keyed([
  [0, { ...STANCE, grip: [-0.17], R: [-0.04, 0.06, 0.28], w: [0.02, -0.45, 0.9], lean: [0.55, 0, 0], head: [-0.3, 0, 0], hip: [0, -0.08, 0.02] }],
  [0.42, { ...STANCE, grip: [-0.17], R: [-0.06, 0.52, 0.06], w: [0.02, 0.35, -0.9], lean: [-0.2, -0.05, 0], head: [0.1, 0, 0], hip: [0, -0.01, -0.04] }, 'hit'],
  [0.6, { ...STANCE, grip: [-0.17], R: [-0.04, 0.06, 0.29], w: [0.02, -0.5, 0.88], lean: [0.62, 0, 0], head: [-0.35, 0, 0], hip: [0, -0.1, 0.03] }],
  [0.74, { ...STANCE, grip: [-0.17], R: [-0.04, 0.08, 0.28], w: [0.02, -0.4, 0.9], lean: [0.56, 0, 0], head: [-0.32, 0, 0], hip: [0, -0.09, 0.02] }],
  [1, { ...STANCE, grip: [-0.17], R: [-0.04, 0.06, 0.28], w: [0.02, -0.45, 0.9], lean: [0.55, 0, 0], head: [-0.3, 0, 0], hip: [0, -0.08, 0.02] }],
])
/** Sběr bobulí: pravá z keře do košíku v levé. */
export const forage = keyed([
  [0, { ...STANCE, hip: [0, -0.1, 0], R: [-0.08, 0.16, 0.29], L: [0.14, 0.02, 0.2], n: [0, 0, 1], w: [0, 0, 1], lean: [0.5, 0.1, 0], head: [-0.15, 0, 0] }],
  [0.35, { ...STANCE, hip: [0, -0.1, 0], R: [-0.14, 0.2, 0.28], L: [0.14, 0.02, 0.2], n: [0, 0, 1], w: [0, 0, 1], lean: [0.55, 0.2, 0], head: [-0.2, 0, 0] }],
  [0.7, { ...STANCE, hip: [0, -0.09, 0], R: [0.09, 0.07, 0.21], L: [0.14, 0.02, 0.2], n: [0, 0, 1], w: [0, 0, 1], lean: [0.45, -0.15, 0], head: [0.05, 0.25, 0] }],
  [1, { ...STANCE, hip: [0, -0.1, 0], R: [-0.08, 0.16, 0.29], L: [0.14, 0.02, 0.2], n: [0, 0, 1], w: [0, 0, 1], lean: [0.5, 0.1, 0], head: [-0.15, 0, 0] }],
])
/** Kladivo: na jednom koleni přitlouká, levá drží prkno. */
export const build = keyed(() => {
  const k = { RF: [-0.1, 0.03, -0.2, 1.1], LF: [0.12, 0, 0.17, 0], hip: [0, -0.2, -0.02], knees: 0.3, L: [0.1, 0.04, 0.27], n: [0, 0, 1] }
  const down = { ...k, R: [-0.06, 0.06, 0.24], w: [0.35, -0.3, 0.85], lean: [0.42, 0.15, 0], head: [0.05, 0, 0] }
  return [[0, down], [0.4, { ...k, R: [-0.2, 0.36, 0.06], w: [-0.1, 0.85, -0.35], lean: [0.18, -0.25, 0], head: [0.15, 0.2, 0] }, 'hit'], [0.6, down], [0.72, { ...down, R: [-0.07, 0.1, 0.24] }], [1, down]]
})
/** Motyka: natáhnout, zaseknout, přitáhnout. */
export const farm = keyed([
  [0, { ...STANCE, grip: [0.24], R: [-0.13, 0.06, 0.12], w: [0.15, -0.35, 0.93], lean: [0.35, -0.1, 0], head: [-0.05, 0, 0] }],
  [0.35, { ...STANCE, grip: [0.24], R: [-0.13, 0.17, 0.08], w: [0.15, 0.3, 0.93], lean: [0.12, -0.2, 0], hip: [0, -0.02, -0.02], head: [0.1, 0.1, 0] }, 'hit'],
  [0.52, { ...STANCE, grip: [0.24], R: [-0.13, 0.1, 0.17], w: [0.15, -0.5, 0.85], lean: [0.45, 0.05, 0], hip: [0, -0.06, 0.03], head: [-0.1, 0, 0] }],
  [1, { ...STANCE, grip: [0.24], R: [-0.13, 0.06, 0.1], w: [0.15, -0.42, 0.9], lean: [0.33, -0.12, 0], head: [-0.05, 0, 0] }],
])

// ---- mnich ----

export const convert = keyed(() => {
  const s = { ...FEET, hip: [0, -0.01, 0], w: [0.05, 1, 0.05] }
  return [[0, { ...s, R: [-0.2, 0.3, 0.2], L: [0.18, 0.34, 0.2], lean: [0.0, 0, 0], head: [-0.05, 0, 0] }], [0.5, { ...s, R: [-0.2, 0.42, 0.17], L: [0.24, 0.5, 0.12], lean: [-0.1, 0.12, 0], head: [-0.25, 0, 0] }], [1, { ...s, R: [-0.2, 0.3, 0.2], L: [0.18, 0.34, 0.2], lean: [0.0, 0, 0], head: [-0.05, 0, 0] }]]
})
export const heal = keyed(() => {
  const s = { ...FEET, LF: [0.085, 0, 0.12, 0], w: [-0.05, 1, 0.1], R: [-0.2, 0.18, 0.12] }
  return [[0, { ...s, L: [0.08, 0.2, 0.28], lean: [0.2, 0.1, 0], head: [0.15, 0, 0] }], [0.5, { ...s, L: [0.12, 0.3, 0.27], lean: [0.12, 0.15, 0], head: [0.05, 0, 0] }], [1, { ...s, L: [0.08, 0.2, 0.28], lean: [0.2, 0.1, 0], head: [0.15, 0, 0] }]]
})
