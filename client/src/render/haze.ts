import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js'
import { TILE_H, TILE_W } from '@shared/constants'
import { FogLayer, SMOOTH_LEVELS, WORLD_VERT, overMap } from './fog'
import { hash } from './scatter'

// Mlha, písek a clona lijáku přes jednotky a budovy. Kam hráč nevidí, tam je hustá, kolem jeho lidí řídká.
// Černá mapa zůstává černá, ať se počasí neplete s mlhou války.

export interface HazeLook {
  color: readonly [number, number, number]
  far: number // krytí, kam hráč nevidí
  near: number // krytí tam, kam vidí
  streaks: number // 0 = chuchvalce, 1 = šmouhy po větru
}

const FRAG = `#version 300 es
precision highp float;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uLevels, uNoise;
uniform vec3 uHaze;
uniform float uSize, uMix, uTime, uPower, uFar, uNear, uStreaks;

${SMOOTH_LEVELS}

float noise(vec2 p) { return texture(uNoise, p).r; }

void main() {
  vec2 g = vec2(vWorld.x / ${TILE_W}. + vWorld.y / ${TILE_H}., vWorld.y / ${TILE_H}. - vWorld.x / ${TILE_W}.) + .5;
  vec4 l = smoothLevels(g);
  vec2 now = mix(l.xy, l.zw, uMix);
  vec2 rim = smoothstep(-1.5, 1.5, g) * smoothstep(-1.5, 1.5, uSize - g); // za krajem mapy nic není
  float known = smoothstep(.42, .92, now.y) * rim.x * rim.y;
  float seen = smoothstep(.12, .88, now.x);

  // svislý směr je v projekci poloviční
  vec2 p = vWorld * vec2(1., 2.);
  float clouds = noise(p / 2300. + uTime * vec2(-.011, .003)) * .62 + noise(p / 1050. + uTime * vec2(-.026, -.008)) * .38;
  vec2 wind = vec2(p.x * .985 + p.y * .17, p.y * .985 - p.x * .17);
  float gusts = noise(wind / vec2(3600., 900.) + uTime * vec2(-.17, 0.));
  float lines = noise(wind / vec2(2600., 210.) + uTime * vec2(-.42, .01)) * .6 + noise(wind / vec2(1500., 97.) + uTime * vec2(-.8, 0.)) * .4;
  float body = mix(smoothstep(.25, .75, clouds), smoothstep(.2, .8, gusts) * .4 + smoothstep(.42, .64, lines) * .6, uStreaks);

  float a = known * uPower * mix(uFar * (.62 + .38 * body), uNear * (.25 + 1.15 * body), seen);
  finalColor = vec4(uHaze * (.88 + .16 * body) * a, a);
}`

const NOISE = 256
const OCTAVES = [[4, 0.5], [8, 0.26], [16, 0.15], [32, 0.09]] as const // kolik políček a jak silně

/** Šum, který na sebe na krajích navazuje. */
function noise(): Uint8Array {
  const out = new Uint8Array(NOISE * NOISE)
  const ease = (t: number): number => t * t * (3 - 2 * t)
  for (let y = 0; y < NOISE; y++) {
    for (let x = 0; x < NOISE; x++) {
      let v = 0
      for (const [cells, weight] of OCTAVES) {
        const [u, w] = [(x / NOISE) * cells, (y / NOISE) * cells]
        const [i, j] = [Math.floor(u), Math.floor(w)]
        const [fx, fy] = [ease(u - i), ease(w - j)]
        const at = (a: number, b: number): number => hash((i + a) % cells, (j + b) % cells, 90 + cells)
        v += weight * ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy)
      }
      out[y * NOISE + x] = Math.round(v * 255)
    }
  }
  return out
}

/** Jedna plocha se shaderem, výhled čte ze stejné textury jako mlha války. */
export class Haze {
  readonly mesh: Mesh<MeshGeometry, Shader>
  private noise = new BufferImageSource({ resource: noise(), width: NOISE, height: NOISE, format: 'r8unorm', scaleMode: 'linear', addressMode: 'repeat' })
  private uniforms: UniformGroup

  constructor(
    private fog: FogLayer,
    { color, far, near, streaks }: HazeLook,
  ) {
    const { size } = fog.levels
    this.uniforms = new UniformGroup({
      uHaze: { value: new Float32Array(color), type: 'vec3<f32>' },
      uSize: { value: size, type: 'f32' },
      uMix: { value: 1, type: 'f32' },
      uTime: { value: 0, type: 'f32' },
      uPower: { value: 0, type: 'f32' },
      uFar: { value: far, type: 'f32' },
      uNear: { value: near, type: 'f32' },
      uStreaks: { value: streaks, type: 'f32' },
    })
    this.mesh = new Mesh({
      geometry: overMap(size),
      shader: new Shader({
        glProgram: GlProgram.from({ vertex: WORLD_VERT, fragment: FRAG, name: 'haze' }),
        resources: { haze: this.uniforms, uLevels: fog.texture, uNoise: this.noise },
      }),
    })
  }

  /** `power` 0–1, `time` v sekundách. */
  update(power: number, time: number): void {
    this.mesh.visible = power > 0
    Object.assign(this.uniforms.uniforms, { uPower: power, uTime: time, uMix: this.fog.levels.mix })
  }

  destroy(): void {
    this.mesh.destroy()
    this.noise.destroy()
  }
}
