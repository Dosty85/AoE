import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js'
import { TILE_H, TILE_W } from '@shared/constants'
import { FogLevels } from './fogLevels'

const MARGIN = 4 // o kolik dlaždic přesahuje mapu, povrch pod ní přesahuje o tři

export const WORLD_VERT = `#version 300 es
in vec2 aPosition;
out vec2 vWorld;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  vWorld = aPosition;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`

/** GLSL: výhled na místě `p` v dlaždicích. Potřebuje `uLevels` a `uSize`. */
export const SMOOTH_LEVELS = `/** Hladké čtení přes 4 × 4 dlaždice (kubický B-spline ze čtyř vzorků), ať nejsou vidět schody ani kosočtverce. */
vec4 smoothLevels(vec2 p) {
  vec2 i = floor(p - .5) + .5, f = p - i, f2 = f * f, f3 = f2 * f;
  vec2 a = (1. - 3. * f + 3. * f2 - f3) / 6., b = (4. - 6. * f2 + 3. * f3) / 6., d = f3 / 6., c = 1. - a - b - d;
  vec2 lo = a + b, hi = c + d;
  vec2 u = (i - 1. + b / lo) / uSize, v = (i + 1. + d / hi) / uSize;
  return (texture(uLevels, u) * lo.x + texture(uLevels, vec2(v.x, u.y)) * hi.x) * lo.y
       + (texture(uLevels, vec2(u.x, v.y)) * lo.x + texture(uLevels, v) * hi.x) * hi.y;
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uLevels;
uniform float uSize, uMix;

${SMOOTH_LEVELS}

void main() {
  vec2 g = vec2(vWorld.x / ${TILE_W}. + vWorld.y / ${TILE_H}., vWorld.y / ${TILE_H}. - vWorld.x / ${TILE_W}.);
  vec4 l = smoothLevels(g + .5);
  vec2 now = mix(l.xy, l.zw, uMix);
  float dark = 1. - smoothstep(.42, .92, now.y);
  float dim = .5 * (1. - smoothstep(.12, .88, now.x));
  // černá přes ztlumenou, barva už je vynásobená krytím
  finalColor = vec4(vec3(.11, .12, .15) * dim * (1. - dark), 1. - (1. - dark) * (1. - dim));
}`

/** Jedna plocha přes celou mapu a `margin` dlaždic kolem, souřadnice jsou px světa. */
export function overMap(size: number, margin = MARGIN): MeshGeometry {
  const half = (size / 2 + margin) * TILE_W
  const [top, bottom] = [-(margin + 0.5) * TILE_H, (size + margin) * TILE_H]
  const geometry = new MeshGeometry({
    positions: new Float32Array([-half, top, half, top, half, bottom, -half, bottom]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  })
  delete geometry.attributes.aUV // WORLD_VERT ho nečte a PixiJS by na to upozorňoval
  return geometry
}

/** Mlha přes zem a všechno, co na ní leží. Jedna plocha s jednou malou texturou, 4 bajty na dlaždici. */
export class FogLayer {
  readonly mesh: Mesh<MeshGeometry, Shader>
  /** Výhled po dlaždicích, viz FogLevels.data. Čte ho i počasí. */
  readonly texture: BufferImageSource
  private uniforms: UniformGroup
  private rev = -1

  constructor(readonly levels: FogLevels) {
    const { size, data } = levels
    this.texture = new BufferImageSource({
      resource: data,
      width: size,
      height: size,
      format: 'rgba8unorm',
      alphaMode: 'no-premultiply-alpha',
      scaleMode: 'linear',
    })
    this.uniforms = new UniformGroup({ uSize: { value: size, type: 'f32' }, uMix: { value: 1, type: 'f32' } })
    this.mesh = new Mesh({
      geometry: overMap(size),
      shader: new Shader({
        glProgram: GlProgram.from({ vertex: WORLD_VERT, fragment: FRAG, name: 'fog' }),
        resources: { fog: this.uniforms, uLevels: this.texture },
      }),
    })
    this.update()
  }

  /** Do grafiky jde nová textura jen s novým výhledem, prolnutí mezi nimi je jedno číslo. */
  update(): void {
    this.mesh.visible = this.levels.on
    this.uniforms.uniforms.uMix = this.levels.mix
    if (this.rev === this.levels.rev) return
    this.rev = this.levels.rev
    this.texture.update()
  }

  destroy(): void {
    this.mesh.destroy()
    this.texture.destroy()
  }
}
