import * as THREE from 'three'
import { GEO, Kit } from '../kit.js'
import { rng } from '../studio.js'

// Kostra a díly společné všem jednotkám. Rozměry jsou pro člověka vysokého 1, +z = kam se jednotka dívá,
// pravá ruka je na −x. Ruce a nohy se neotáčejí po kloubech, dostanou cíl a loket nebo koleno se dopočítá.

export const H = 0.76 // výška člověka v dlaždicích
export const { sin, cos, PI, max, min, abs } = Math
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (t) => max(0, min(1, t))
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t))

// ---- tvary, každý se počítá jen jednou ----

const memo = new Map()
const once = (name, make) => (...a) => {
  const key = name + a.join()
  if (!memo.has(key)) memo.set(key, make(...a))
  return memo.get(key)
}
export const ball = once('ball', (r, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz))
export const box = once('box', (x, y, z) => new THREE.BoxGeometry(x, y, z))
/** Končetina visí z kloubu dolů. */
export const limb = once('limb', (r1, r2, len) => new THREE.CylinderGeometry(r1, r2, len, 10).translate(0, -len / 2, 0))
export const cylY = once('cylY', (r1, r2, len, n = 12) => new THREE.CylinderGeometry(r1, r2, len, n))
/** Tyč podél z od `from`, r1 je poloměr na konci. */
export const rod = once('rod', (r0, r1, len, from = 0, n = 8) => new THREE.CylinderGeometry(r1, r0, len, n).rotateX(PI / 2).translate(0, 0, from + len / 2))
export const disc = once('disc', (r, d, n = 24) => new THREE.CylinderGeometry(r, r, d, n).rotateX(PI / 2))
export const ring = once('ring', (r, t, arc = PI * 2, n = 20) => new THREE.TorusGeometry(r, t, 6, n, arc))
export const ringY = once('ringY', (r, t) => new THREE.TorusGeometry(r, t, 6, 20).rotateX(PI / 2))
export const cone = once('cone', (r, h, n = 10) => new THREE.ConeGeometry(r, h, n))
export const coneZ = once('coneZ', (r, h, n = 6) => new THREE.ConeGeometry(r, h, n).rotateX(PI / 2))
/** Rotační těleso z dvojic poloměr, výška. */
export const lathe = once('lathe', (...n) => {
  const pts = []
  for (let i = 0; i < n.length; i += 2) pts.push(new THREE.Vector2(n[i], n[i + 1]))
  return new THREE.LatheGeometry(pts, 18)
})
/** Deska vystřižená podle obrysu v rovině xy. */
export const plate = once('plate', (d, ...n) => {
  const pts = []
  for (let i = 0; i < n.length; i += 2) pts.push(new THREE.Vector2(n[i], n[i + 1]))
  return new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2)
})

const paint = (geo, amount, seed, tint) => {
  const g = geo.index ? geo.toNonIndexed() : geo.clone()
  const r = rng(seed)
  const out = []
  const p = g.attributes.position
  const c = new THREE.Color()
  for (let i = 0; i < p.count; i += 3) {
    const k = 1 + r.around(amount)
    tint(c, p, i)
    for (let j = 0; j < 3; j++) out.push(c.r * k, c.g * k, c.b * k)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3))
  return g
}

/** Zakřivené tělo z eliptických řezů [y, z, poloměr do stran, poloměr na výšku]. `tint(y, z, x)` vrací barvu. */
const loftGeo = (rings, seg) => {
  const pos = []
  const idx = []
  rings.forEach(([y, z, rx, ry], i) => {
    const a = rings[max(0, i - 1)]
    const b = rings[min(rings.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [ty, tz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    for (let k = 0; k < seg; k++) {
      const q = (k / seg) * PI * 2
      pos.push(cos(q) * rx, y + sin(q) * ry * tz, z - sin(q) * ry * ty)
    }
  })
  const n = rings.length
  for (let i = 0; i < n - 1; i++)
    for (let k = 0; k < seg; k++) {
      const [a, b] = [i * seg + k, i * seg + ((k + 1) % seg)]
      idx.push(a, b, a + seg, b, b + seg, a + seg)
    }
  for (const [i, flip] of [[0, false], [n - 1, true]]) {
    pos.push(0, rings[i][0], rings[i][1])
    const c = pos.length / 3 - 1
    for (let k = 0; k < seg; k++) {
      const [a, b] = [i * seg + k, i * seg + ((k + 1) % seg)]
      idx.push(...(flip ? [c, a, b] : [c, b, a]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
const lofts = new Map()

/** Plocha z mřížky bodů `at(i, j)` (nx × ny polí), každé pole má barvu `color(i, j)`. Plachty a boky lodí. */
export function sheet(parent, nx, ny, at, color, { amount = 0.06, seed = 5 } = {}) {
  const [pos, col] = [[], []]
  const r = rng(seed)
  const c = new THREE.Color()
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const [a, b, d, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      const hue = color(i, j)
      if (hue === null) continue
      pos.push(...a, ...b, ...d, ...a, ...d, ...e)
      c.set(hue).multiplyScalar(1 + r.around(amount))
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const o = put(parent, g, null)
  o.part.open = true
  return o
}

// ---- skládání ----

/** Přidá díl. Barva je číslo, nebo null, když ji nese tvar. */
export const put = (parent, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Object3D()
  o.part = { geo, color: color === null ? null : new THREE.Color(color) }
  o.position.set(x, y, z)
  o.rotation.set(rx, ry, rz)
  parent.add(o)
  return o
}
export const joint = (parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
/** Látka, kroužky nebo srst: barva po ploškách kolísá. Je vidět z obou stran. */
export const cloth = (parent, geo, color, amount, seed, ...at) => {
  const key = `${geo.uuid} ${color} ${amount} ${seed}`
  if (!memo.has(key)) memo.set(key, paint(geo, amount, seed, (c) => c.set(color)))
  const o = put(parent, memo.get(key), null, ...at)
  o.part.open = true
  return o
}
export const loft = (parent, rings, color, { amount = 0.08, seed = 3, seg = 12, tint } = {}) => {
  const key = `${JSON.stringify(rings)} ${color} ${amount} ${seed} ${seg} ${tint ?? ''}`
  if (!lofts.has(key))
    lofts.set(key, paint(loftGeo(rings, seg), amount, seed, (c, p, i) => c.set(tint ? (tint(p.getY(i), p.getZ(i), p.getX(i)) ?? color) : color)))
  return put(parent, lofts.get(key), null)
}
/** Díly ze stavebnice budov: prkna, trámy, sudy. */
export const kit = (parent, seed, fn) => {
  const k = new Kit(seed)
  fn(k)
  const o = joint(parent)
  o.kit = k.parts
  return o
}

const v = new THREE.Vector3()
const n3 = new THREE.Matrix3()
const m4 = new THREE.Matrix4()

/** Slije celý model do dvou meshů s barvou ve vrcholech. Co je pod zemí nebo pod hladinou, zmizí (kromě střel `air`). */
export function bake(root, air = false) {
  root.updateMatrixWorld(true)
  const parts = [[], []]
  root.traverse((o) => {
    if (o.part) parts[o.part.open ? 1 : 0].push([o.part.geo, o.matrixWorld, o.part.color])
    if (o.kit)
      for (const [geo, list] of Object.entries(o.kit))
        for (const [m, c] of list) parts[geo === 'leaf' || geo === 'blade' ? 1 : 0].push([GEO[geo], m4.clone().multiplyMatrices(o.matrixWorld, m), c])
  })
  const group = new THREE.Group()
  parts.forEach((list, open) => {
    const size = list.reduce((s, [g]) => s + (g.index ?? g.attributes.position).count, 0) * 3
    const [pos, nor, col] = [new Float32Array(size), new Float32Array(size), new Float32Array(size)]
    let at = 0
    for (const [g, m, c] of list) {
      const { position: p, normal: n, color } = g.attributes
      const count = (g.index ?? p).count
      n3.getNormalMatrix(m)
      const order = m.determinant() < 0 ? [0, 2, 1] : [0, 1, 2]
      for (let i = 0; i < count; i += 3) {
        let above = air
        for (let j = 0; j < 3; j++) {
          const k = g.index ? g.index.getX(i + order[j]) : i + order[j]
          const o = at + j * 3
          v.fromBufferAttribute(p, k).applyMatrix4(m)
          if (v.y > 0.001) above = true
          pos.set([v.x, air ? v.y : max(0, v.y), v.z], o)
          v.fromBufferAttribute(n, k).applyMatrix3(n3).normalize()
          nor.set([v.x, v.y, v.z], o)
          if (c) col.set([c.r, c.g, c.b], o)
          else col.set([color.getX(k), color.getY(k), color.getZ(k)], o)
        }
        if (above) at += 9
      }
    }
    if (!at) return
    const geo = new THREE.BufferGeometry()
    for (const [name, a] of [['position', pos], ['normal', nor], ['color', col]]) geo.setAttribute(name, new THREE.BufferAttribute(a.slice(0, at), 3))
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: open ? THREE.DoubleSide : THREE.FrontSide }))
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  })
  return group
}

/** Hotový model: měřítko a natočení do směru (0 = dolů po obrazovce, dál po směru hodin). */
export function finish(root, dir, scale = 1, air = false) {
  const g = new THREE.Group()
  g.add(root)
  g.scale.setScalar(H * scale)
  g.rotation.y = PI / 4 - (dir * PI) / 4
  return bake(g, air)
}

// ---- míření a dopočet kloubů ----

const [X, Y, Z] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
const q1 = new THREE.Quaternion()

/** Natočí kloub: jeho +z míří do `dir`, +y co nejblíž k `up`. Směry jsou v soustavě předka `frame`. */
export function aim(j, frame, dir, up) {
  frame.updateWorldMatrix(true, false)
  j.parent.updateWorldMatrix(true, false)
  Z.set(...dir).transformDirection(frame.matrixWorld)
  Y.set(...up).transformDirection(frame.matrixWorld)
  X.crossVectors(Y, Z)
  if (X.lengthSq() < 1e-6) X.set(1, 0, 0).transformDirection(frame.matrixWorld).addScaledVector(Z, -X.dot(Z))
  X.normalize()
  Y.crossVectors(Z, X)
  m4.makeBasis(X, Y, Z)
  j.quaternion.setFromRotationMatrix(m4).premultiply(j.parent.getWorldQuaternion(q1).invert())
}

const local = (frame, j) => frame.worldToLocal(j.getWorldPosition(new THREE.Vector3()))

/** Dvoudílná končetina `a` → `b` dosáhne na `target`, kloub se ohne směrem `pole`. */
export function reach(a, b, l1, l2, frame, target, pole) {
  frame.updateWorldMatrix(true, false)
  a.parent.updateWorldMatrix(true, false)
  const s = local(frame, a)
  const to = new THREE.Vector3(...target).sub(s)
  const d = min(max(to.length(), abs(l1 - l2) + 0.01), l1 + l2 - 0.002)
  to.normalize()
  const side = new THREE.Vector3(...pole)
  side.addScaledVector(to, -side.dot(to)).normalize()
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
  const off = Math.sqrt(max(0, l1 * l1 - along * along))
  const mid = to.clone().multiplyScalar(along).addScaledVector(side, off)
  const end = to.multiplyScalar(d)
  // −y dílu míří podél kosti, +z zhruba dopředu
  const bone = (j, from, tip) => {
    const down = tip.clone().sub(from).normalize()
    const front = abs(down.z) > 0.8 ? [0, down.z > 0 ? 1 : -1, 0] : [0, 0, 1]
    const f = new THREE.Vector3(...front).addScaledVector(down, -down.dot(new THREE.Vector3(...front))).normalize()
    aim(j, frame, f.toArray(), down.negate().toArray())
  }
  bone(a, new THREE.Vector3(), mid)
  bone(b, mid, end)
}

// ---- člověk ----

const ARM = [0.16, 0.155]
const LEG = [0.22, 0.2]

export function skeleton() {
  const root = new THREE.Group()
  const hips = joint(root, 0, 0.47, 0)
  const spine = joint(hips, 0, 0.03, 0)
  const head = joint(spine, 0, 0.36, 0.005)
  const arm = (s) => {
    const shoulder = joint(spine, s * 0.125, 0.3, 0)
    const elbow = joint(shoulder, 0, -ARM[0], 0)
    const hand = joint(elbow, 0, -ARM[1], 0)
    return { shoulder, elbow, hand, hold: joint(hand, 0, -0.012, 0) }
  }
  const leg = (s) => {
    const hip = joint(hips, s * 0.06, 0, 0)
    const knee = joint(hip, 0, -LEG[0], 0)
    return { hip, knee, foot: joint(knee, 0, -LEG[1], 0) }
  }
  return { root, hips, spine, head, R: arm(-1), L: arm(1), RL: leg(-1), LL: leg(1) }
}

/**
 * Nastaví postoj. Ruce `R`, `L` a směry `w` (zbraň v pravé) a `n` (štít nebo věc v levé) jsou v soustavě trupu,
 * `aim` je směr zbraně v soustavě postavy.
 * Nohy `RF`, `LF` = [x, výška kotníku, z, sklon chodidla] v soustavě postavy.
 * Kdo má jinou šířku než člověk, má v `b.wide`, o kolik jsou dál od sebe ruce a nohy.
 */
export function pose(b, p) {
  const [arms, legs] = b.wide ?? [0, 0]
  const [hx, hy, hz] = p.hip ?? [0, 0, 0]
  b.hips.position.set(hx, 0.47 + hy, hz)
  b.hips.rotation.set(0, p.turn?.[0] ?? 0, 0)
  b.spine.rotation.set(...(p.lean ?? [0.03, 0, 0]))
  b.head.rotation.set(...(p.head ?? [0, 0, 0]))
  for (const [l, f, s] of [[b.RL, p.RF ?? [-0.07, 0, 0, 0], -1], [b.LL, p.LF ?? [0.07, 0, 0, 0], 1]]) {
    reach(l.hip, l.knee, ...LEG, b.root, [f[0] + s * legs, f[1] + 0.05, f[2]], [s * (p.knees ?? 0.15), 0, 1])
    aim(l.foot, b.root, [s * 0.18, -sin(f[3] ?? 0), cos(f[3] ?? 0)], [0, 1, 0.01])
  }
  const dir = new THREE.Vector3(...(p.aim ?? p.w ?? [0, 0.2, 1])).normalize()
  // `aim` je směr vůči zemi, trup se pod zbraní otáčí
  if (p.aim) dir.applyQuaternion(q1.copy(b.hips.quaternion).multiply(b.spine.quaternion).invert())
  const out = ([x, y, z], s) => [x + s * arms, y, z]
  const R = out(p.R ?? [-0.17, 0.02, 0.07], -1)
  // obouruční zbraň: levá drží násadu o `grip` dál
  const L = p.grip ? R.map((c, i) => c + dir.getComponent(i) * p.grip[0]) : out(p.L ?? [0.17, 0.02, 0.07], 1)
  reach(b.R.shoulder, b.R.elbow, ...ARM, b.spine, R, p.Rp ?? [-0.6, -0.6, -0.5])
  reach(b.L.shoulder, b.L.elbow, ...ARM, b.spine, L, p.Lp ?? [0.6, -0.6, -0.5])
  // ostří je na −y a míří tam, kam zbraň dopadne
  aim(b.R.hold, b.spine, dir.toArray(), [-dir.x * 0.01, dir.z, -dir.y])
  if (b.shield) aim(b.shield, b.spine, p.n ?? [0.55, 0, 0.8], [0, 1, 0])
  else aim(b.L.hold, b.spine, p.n ?? [0, 0, 1], [0, 1, 0.05])
}

/** Plynulý přechod mezi klíčovými postoji [[čas, postoj], …]. */
export function blend(keys, t) {
  let i = 0
  while (i < keys.length - 2 && t >= keys[i + 1][0]) i++
  const [[t0, a, ease], [t1, b]] = [keys[i], keys[i + 1]]
  const u = clamp((t - t0) / (t1 - t0))
  const k = ease === 'hit' ? u * u : smooth(u)
  const out = {}
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const [p, q] = [a[key] ?? b[key], b[key] ?? a[key]]
    out[key] = Array.isArray(p) ? p.map((c, j) => mix(c, q[j], k)) : mix(p, q, k)
  }
  return out
}

/** Dráha chodidla: na zemi jede rovnoměrně dozadu, ve vzduchu se vrátí. Vrací [výška, z, sklon]. */
export function step(phase, { travel, lift, ground }) {
  const p = ((phase % 1) + 1) % 1
  if (p < ground) {
    const u = p / ground
    return [u > 0.75 ? (u - 0.75) * 0.12 : 0, travel * (0.5 - u), u > 0.75 ? (u - 0.75) * 2.4 : 0]
  }
  const u = (p - ground) / (1 - ground)
  return [sin(u * PI) * lift + (1 - u) * 0.03, travel * (smooth(u) - 0.5), mix(0.9, -0.25, u)]
}
