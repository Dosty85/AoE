import * as THREE from 'three'

// Izometrie hry: dlaždice 128×64 px, kamera 30° nad zemí. x = gx (doprava dolů), z = gy (doleva dolů).
export const PX = 64 * Math.SQRT2 // px na jednu dlaždici při zoomu 1
export const RES = 2 // sprity mají dvojnásobné rozlišení (retina a přiblížení)
/** Klíčová barva hráče: v obrázcích je purpurová, hra ji při kreslení vymění (render/teamBatcher.ts). */
export const KEY = 0xaa00aa
const ELEV = Math.PI / 6
const VIEW = new THREE.Vector3(Math.cos(ELEV) / Math.SQRT2, Math.sin(ELEV), Math.cos(ELEV) / Math.SQRT2)
const SUN = new THREE.Vector3(-0.3, 0.95, 0.72).normalize() // zleva shora, stín padá doprava dozadu

export function rng(seed) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const r = (lo = 1, hi) => (hi === undefined ? next() * lo : lo + next() * (hi - lo))
  r.pick = (list) => list[Math.floor(next() * list.length)]
  r.around = (d) => (next() * 2 - 1) * d
  return r
}

let renderer
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
const quadScene = new THREE.Scene().add(quad)
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const VERT = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const addMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = texture2D(t, u); }',
  uniforms: { t: { value: null } },
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor,
  blendDstAlpha: THREE.OneFactor,
  depthTest: false,
  depthWrite: false,
})
const outMat = new THREE.ShaderMaterial({
  vertexShader: VERT,
  fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float n; uniform vec2 px; uniform float sharp;
    vec3 col(vec4 c){ return c.a > 0.001 ? c.rgb / c.a : vec3(0.); }
    vec3 tone(vec3 x){ x = max(x, 0.); x = x * (1. + x * 0.12) / (1. + x * 0.32);
      return mix(12.92 * x, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); }
    void main(){
      vec4 c = texture2D(t, u) / n;
      vec4 b = (texture2D(t, u + vec2(px.x, 0.)) + texture2D(t, u - vec2(px.x, 0.))
              + texture2D(t, u + vec2(0., px.y)) + texture2D(t, u - vec2(0., px.y))) / (4. * n);
      vec3 rgb = tone(col(c));
      if (b.a > .98) rgb += (rgb - tone(col(b))) * sharp;
      gl_FragColor = vec4(clamp(rgb, 0., 1.), clamp((c.a - .035) / .965, 0., 1.)); }`, // bez sotva znatelného závoje kolem stínu
  uniforms: { t: { value: null }, n: { value: 1 }, px: { value: new THREE.Vector2() }, sharp: { value: 0.45 } },
  blending: THREE.NoBlending,
  depthTest: false,
  depthWrite: false,
})

function init() {
  renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.BasicShadowMap // měkkost dá skládání mnoha světel
  renderer.setClearColor(0, 0)
  renderer.autoClear = false
}

/**
 * Vyfotí model. Snímek je průměr mnoha průchodů, každý s jedním směrem světla (slunce nebo kus oblohy),
 * z toho jsou měkké stíny i zastínění spár. Vrací canvas s průhledností a stínem na zemi.
 * `only: 'shadow'` = jen stín na zemi, bez modelu.
 * `box` = výřez v px při zoomu 1 vůči kotvě (počátek modelu na zemi).
 */
export function shoot(model, box, { passes = 64, shadow = 0.62, reach = 3, ground = true, only = '', res = RES } = {}) {
  if (!renderer) init()
  const w = Math.round((box.x1 - box.x0) * res)
  const h = Math.round((box.y1 - box.y0) * res)
  const scene = new THREE.Scene()
  scene.add(model)
  if (only === 'shadow') model.traverse((o) => o.material && Object.assign(o.material, { colorWrite: false, depthWrite: false }))

  const cam = new THREE.OrthographicCamera(box.x0 / PX, box.x1 / PX, -box.y0 / PX, -box.y1 / PX, 0.1, 200)
  cam.position.copy(VIEW).multiplyScalar(60)
  cam.lookAt(0, 0, 0)

  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial())
  catcher.rotation.x = -Math.PI / 2
  catcher.receiveShadow = true
  if (ground) scene.add(catcher)

  const light = new THREE.DirectionalLight()
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 })
  light.shadow.normalBias = reach * 0.004
  light.shadow.bias = -0.0004
  const fill = new THREE.HemisphereLight(0xbcd2ff, 0x9a8050, 0.55)
  scene.add(light, light.target, fill)

  const one = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType })
  const sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false })
  renderer.setRenderTarget(sum)
  renderer.clear()

  const r = rng(7)
  const suns = Math.round(passes * 0.4)
  for (let i = 0; i < passes; i++) {
    const isSun = i < suns
    let dir
    if (isSun) {
      light.color.set(0xfff0d2)
      light.intensity = (Math.PI * 1.5 * passes) / suns
      dir = SUN.clone().add(new THREE.Vector3(r.around(0.05), r.around(0.05), r.around(0.05)))
      catcher.material.opacity = (shadow * 0.72 * passes) / suns
    } else {
      const skies = passes - suns
      const k = i - suns + 0.5
      const y = 0.12 + 0.88 * (k / skies)
      const a = k * 2.399963
      const s = Math.sqrt(1 - y * y)
      dir = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s)
      light.color.set(0xc3d8ff)
      light.intensity = (2 * Math.PI * 0.42 * passes) / skies
      catcher.material.opacity = (shadow * 0.55 * passes * y * 1.6) / skies
    }
    light.position.copy(dir).multiplyScalar(30)
    cam.setViewOffset(w, h, r.around(0.5), r.around(0.5), w, h)
    renderer.setRenderTarget(one)
    renderer.clear()
    renderer.render(scene, cam)
    quad.material = addMat
    addMat.uniforms.t.value = one.texture
    renderer.setRenderTarget(sum)
    renderer.render(quadScene, quadCam)
  }

  const out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
  quad.material = outMat
  outMat.uniforms.t.value = sum.texture
  outMat.uniforms.n.value = passes
  outMat.uniforms.px.value.set(1 / w, 1 / h)
  renderer.setRenderTarget(out)
  renderer.clear()
  renderer.render(quadScene, quadCam)
  const raw = new Uint8Array(w * h * 4)
  renderer.readRenderTargetPixels(out, 0, 0, w, h, raw)
  for (const t of [one, sum, out]) t.dispose()
  light.shadow.map?.dispose()
  scene.remove(model)

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) img.data.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
  ctx.putImageData(img, 0, 0)
  return { canvas, anchorX: -box.x0 * res, anchorY: -box.y0 * res }
}

/** Ořízne prázdný okraj a posune kotvu. */
export function trim({ canvas, anchorX, anchorY }, faint = 9) {
  const { width: w, height: h } = canvas
  const d = canvas.getContext('2d').getImageData(0, 0, w, h).data
  let [x0, y0, x1, y1] = [w, h, 0, 0]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (d[(y * w + x) * 4 + 3] > faint) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  const c = document.createElement('canvas')
  c.width = x1 - x0 + 1
  c.height = y1 - y0 + 1
  c.getContext('2d').drawImage(canvas, -x0, -y0)
  return { canvas: c, anchorX: anchorX - x0, anchorY: anchorY - y0 }
}

const PAD = 6 // mezera, aby se při oddálení sousední snímky nemíchaly

const MAX = 4096 // větší texturu slabší grafika nevezme

/** Složí snímky po řádcích do obrázků nejvýš 4096 px vysokých. */
export function pack(frames, width) {
  const names = Object.keys(frames).sort((a, b) => frames[b].canvas.height - frames[a].canvas.height)
  const sheets = []
  let [x, y, row, out] = [0, 0, 0, null]
  for (const n of names) {
    const { canvas, anchorX, anchorY } = frames[n]
    if (x + canvas.width > width) [x, y, row] = [0, y + row + PAD, 0]
    if (!out || y + canvas.height > MAX) {
      sheets.push({ frames: (out = {}) })
      ;[x, y, row] = [0, 0, 0]
    }
    out[n] = [x, y, canvas.width, canvas.height, Math.round(anchorX * 10) / 10, Math.round(anchorY * 10) / 10]
    x += canvas.width + PAD
    row = Math.max(row, canvas.height)
    const sheet = sheets.at(-1)
    sheet.height = y + row
    sheet.width = Math.max(sheet.width ?? 0, x - PAD)
  }
  return sheets.map(({ frames: out, height, width }) => {
    const atlas = document.createElement('canvas')
    atlas.width = width
    atlas.height = height
    const ctx = atlas.getContext('2d')
    for (const n of Object.keys(out)) ctx.drawImage(frames[n].canvas, out[n][0], out[n][1])
    return { atlas, frames: out }
  })
}
