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
  sand?: boolean // místo chuchvalců poryvy po větru
}

const FRAG = `#version 300 es
precision highp float;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uLevels, uNoise;
uniform vec3 uHaze;
uniform float uSize, uMix, uTime, uPower, uFar, uNear, uSand;

${SMOOTH_LEVELS}

float noise(vec2 p) { return texture(uNoise, p).r; }

/** Pomalé chuchvalce. Barva je násobek uHaze, k ní krytí. */
vec4 mist(vec2 p, float seen) {
  float clouds = noise(p / 2300. + uTime * vec2(-.011, .003)) * .62 + noise(p / 1050. + uTime * vec2(-.026, -.008)) * .38;
  float body = smoothstep(.25, .75, clouds);
  return vec4(vec3(.88 + .16 * body), mix(uFar * (.62 + .38 * body), uNear * (.25 + 1.15 * body), seen));
}

/** Poryvy po větru, zleva doprava. V dohledu jsou to jen šmouhy a mezi nimi čisto, ať nezešednou barvy hráčů. */
vec4 sand(vec2 p, vec2 g, float seen) {
  vec2 w = vec2(p.x * .985 + p.y * .17, p.y * .985 - p.x * .17);
  w.y += 50. * sin(w.x / 640. - uTime * 1.3); // šmouhy se vlní
  float gust = smoothstep(.36, .66, noise(w / vec2(3000., 1900.) + uTime * vec2(-.2, .012)));
  float dust = noise(w / vec2(1900., 1250.) + uTime * vec2(-.24, -.02));
  float wide = smoothstep(.46, .68, noise(w / vec2(3000., 330.) + uTime * vec2(-.36, .01)));
  float thin = smoothstep(.54, .74, noise(w / vec2(2300., 150.) + uTime * vec2(-.72, 0.)));

  // za krajem dohledu stojí stěna písku a vítr ji žene přes kraj, ale nikdy na dlaždice, které hráč vidí
  vec4 l = smoothLevels(g + vec2(-1.6, 1.6));
  float upwind = smoothstep(.12, .88, mix(l.x, l.z, uMix));
  float clear = smoothstep(.3, .6, seen);
  float push = smoothstep(.35, .62, dust) * (1. - clear);
  float wall = 1. - min(seen, mix(1., upwind, push));
  wall = smoothstep(.0, 1., wall + (dust - .5) * 1.5 * wall * (1. - wall) * 2. * (1. - clear));

  float near = uNear * (.14 + gust * (.25 * dust + .4 * wide) + (.35 + .65 * gust) * thin);
  float far = uFar * (.7 + .22 * dust + .14 * wide * gust + .1 * thin);
  float light = mix(.95 + .13 * thin, .58 + .7 * dust + .08 * wide * gust + .08 * thin, wall);
  return vec4(vec3(light), min(mix(.95, .45, clear), mix(near, far, wall)));
}

void main() {
  vec2 g = vec2(vWorld.x / ${TILE_W}. + vWorld.y / ${TILE_H}., vWorld.y / ${TILE_H}. - vWorld.x / ${TILE_W}.) + .5;
  vec4 l = smoothLevels(g);
  vec2 now = mix(l.xy, l.zw, uMix);
  vec2 rim = smoothstep(-1.5, 1.5, g) * smoothstep(-1.5, 1.5, uSize - g); // za krajem mapy nic není
  float known = smoothstep(.42, .92, now.y) * rim.x * rim.y;
  float seen = smoothstep(.12, .88, now.x);

  // svislý směr je v projekci poloviční
  vec2 p = vWorld * vec2(1., 2.);
  vec4 look = uSand > .5 ? sand(p, g, seen) : mist(p, seen);
  float a = known * uPower * look.a;
  finalColor = vec4(uHaze * look.rgb * a, a);
}`

export const NOISE = 128
const OCTAVES = [[4, 0.5], [8, 0.26], [16, 0.15], [32, 0.09]] as const // kolik políček a jak silně

const ease = (t: number): number => t * t * (3 - 2 * t)

/** Šum, který na sebe na krajích navazuje. Vzniká ve snímku s první mlhou, proto jen pole a smyčky. */
export function noise(): Uint8Array {
  const sum = new Float64Array(NOISE * NOISE)
  for (const [cells, weight] of OCTAVES) {
    const step = NOISE / cells
    const grid = new Float64Array(cells * cells)
    for (let k = 0; k < grid.length; k++) grid[k] = hash(k % cells, Math.floor(k / cells), 90 + cells)
    const curve = new Float64Array(step)
    for (let k = 0; k < step; k++) curve[k] = ease(k / step)
    for (let y = 0; y < NOISE; y++) {
      const row = Math.floor(y / step)
      const [up, down, fy] = [row * cells, ((row + 1) % cells) * cells, curve[y % step]]
      for (let x = 0; x < NOISE; x++) {
        const i = Math.floor(x / step)
        const j = (i + 1) % cells
        const fx = curve[x % step]
        sum[y * NOISE + x] += weight * ((grid[up + i] * (1 - fx) + grid[up + j] * fx) * (1 - fy) + (grid[down + i] * (1 - fx) + grid[down + j] * fx) * fy)
      }
    }
  }
  const out = new Uint8Array(sum.length)
  for (let i = 0; i < out.length; i++) out[i] = Math.round(sum[i] * 255)
  return out
}

/** Jedna plocha se shaderem, výhled čte ze stejné textury jako mlha války. */
export class Haze {
  readonly mesh: Mesh<MeshGeometry, Shader>
  private clouds = new BufferImageSource({ resource: noise(), width: NOISE, height: NOISE, format: 'r8unorm', scaleMode: 'linear', addressMode: 'repeat' })
  private uniforms: UniformGroup

  constructor(
    private fog: FogLayer,
    { color, far, near, sand }: HazeLook,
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
      uSand: { value: sand ? 1 : 0, type: 'f32' },
    })
    this.mesh = new Mesh({
      geometry: overMap(size),
      shader: new Shader({
        glProgram: GlProgram.from({ vertex: WORLD_VERT, fragment: FRAG, name: 'haze' }),
        resources: { haze: this.uniforms, uLevels: fog.texture, uNoise: this.clouds },
      }),
    })
  }

  /** `power` 0–1, `time` v sekundách. */
  update(power: number, time: number): void {
    this.mesh.visible = power > 0
    const { uniforms } = this.uniforms
    uniforms.uPower = power
    uniforms.uTime = time
    uniforms.uMix = this.fog.levels.mix
  }

  destroy(): void {
    const { geometry, shader } = this.mesh // Mesh po sobě tyhle dva nechává
    this.mesh.destroy()
    geometry.destroy(true)
    shader?.destroy()
    this.clouds.destroy()
  }
}
