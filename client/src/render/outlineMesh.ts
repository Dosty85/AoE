import { Buffer, BufferUsage, Container, Geometry, GlProgram, Mesh, Shader, TextureSource } from 'pixi.js'
import { Placed, QUAD, VERTEX, writeOverlap } from './cover'

const WIDTH = 2 // px obrazovky

const VERT = `#version 300 es
in vec2 aPosition, aUnit, aCover;
in vec4 aFrame, aColor;
out vec2 vUnit, vCover;
flat out vec4 vFrame, vColor;
uniform mat3 uProjectionMatrix, uWorldTransformMatrix, uTransformMatrix;
void main() {
  vUnit = aUnit;
  vCover = aCover;
  vFrame = aFrame;
  vColor = aColor;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`

// Kreslí se jen v místech, kde je neprůhledné to vpředu. Obrys je kraj postavy: bod v ní, který má vedle sebe prázdno.
// Poloprůhledný stín se nepočítá ani u jednoho. Barva je plná, takže víc stromů přes sebe nic nezmění.
const frag = (width: number): string => `#version 300 es
precision highp float;
in vec2 vUnit, vCover;
flat in vec4 vFrame, vColor;
out vec4 finalColor;
uniform sampler2D uUnit, uCover;
vec2 dx, dy;
float body(vec2 uv) {
  vec2 inside = step(vFrame.xy, uv) * step(uv, vFrame.zw);
  return smoothstep(.6, .85, textureGrad(uUnit, uv, dx, dy).a) * inside.x * inside.y;
}
void main() {
  dx = dFdx(vUnit);
  dy = dFdy(vUnit);
  float cover = smoothstep(.6, .85, texture(uCover, vCover).a);
  if (cover == 0.) discard;
  float here = body(vUnit);
  if (here == 0.) discard;
  vec2 x = dx * ${width.toFixed(2)}, y = dy * ${width.toFixed(2)};
  float all = min(min(body(vUnit + x), body(vUnit - x)), min(body(vUnit + y), body(vUnit - y)));
  finalColor = vec4(vColor.rgb, 1.) * here * cover * (1. - all);
}`

/** Čtyřúhelníky jedné dvojice atlasů: odkud je jednotka a odkud to, co ji kryje. */
class Pair {
  readonly mesh: Mesh<Geometry, Shader>
  private f32 = new Float32Array(0)
  private u32 = new Uint32Array(0)
  private vertices = new Buffer({ data: new Float32Array(0), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false })
  private indices = new Buffer({ data: new Uint32Array(0), usage: BufferUsage.INDEX | BufferUsage.COPY_DST, shrinkToFit: false })
  private count = 0
  private drawn = 0

  constructor(unit: TextureSource, cover: TextureSource, program: GlProgram) {
    this.grow(16)
    const { vertices: buffer } = this
    const stride = VERTEX * 4
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer, format: 'float32x2', stride, offset: 0 },
        aUnit: { buffer, format: 'float32x2', stride, offset: 8 },
        aCover: { buffer, format: 'float32x2', stride, offset: 16 },
        aFrame: { buffer, format: 'float32x4', stride, offset: 24 },
        aColor: { buffer, format: 'unorm8x4', stride, offset: 40 },
      },
      indexBuffer: this.indices,
    })
    this.mesh = new Mesh({ geometry, shader: new Shader({ glProgram: program, resources: { uUnit: unit, uCover: cover } }) })
  }

  private grow(quads: number): void {
    const f32 = new Float32Array(quads * QUAD)
    f32.set(this.f32)
    this.f32 = f32
    this.u32 = new Uint32Array(f32.buffer)
    const index = new Uint32Array(quads * 6)
    for (let i = 0; i < quads; i++) index.set([0, 1, 2, 0, 2, 3].map((v) => v + i * 4), i * 6)
    this.indices.data = index
  }

  add(unit: Placed, cover: Placed, color: number): void {
    if ((this.count + 1) * QUAD > this.f32.length) this.grow(this.count * 2)
    writeOverlap(this.f32, this.u32, this.count++ * QUAD, unit, cover, color)
  }

  flush(): void {
    const { count, drawn } = this
    this.mesh.visible = count > 0
    this.f32.fill(0, count * QUAD, Math.max(count, drawn) * QUAD) // co zbylo z minula, se smrskne do bodu
    if (count || drawn) this.vertices.setDataWithSize(this.f32, Math.max(count, drawn) * QUAD, true)
    this.drawn = count
    this.count = 0
  }

  destroy(): void {
    const { geometry, shader } = this.mesh
    this.mesh.destroy()
    geometry.destroy(true)
    shader?.destroy()
  }
}

/** Obrysy zakrytých jednotek. Jedno kreslení na dvojici atlasů, dílků může být kolik chce. */
export class OutlineMesh {
  readonly view = new Container()
  private pairs = new Map<string, Pair>()
  private program: GlProgram

  constructor(resolution: number) {
    this.program = GlProgram.from({ vertex: VERT, fragment: frag(WIDTH * resolution), name: 'outline' })
  }

  add(unit: Placed, from: TextureSource, cover: Placed, by: TextureSource, color: number): void {
    const key = `${from.uid} ${by.uid}`
    let pair = this.pairs.get(key)
    if (!pair) {
      pair = new Pair(from, by, this.program)
      this.pairs.set(key, pair)
      this.view.addChild(pair.mesh)
    }
    pair.add(unit, cover, color)
  }

  flush(): void {
    for (const p of this.pairs.values()) p.flush()
  }

  destroy(): void {
    for (const p of this.pairs.values()) p.destroy()
    this.pairs.clear()
  }
}
