import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js'
import { WORLD_VERT } from './fog'
import { NOISE, noise } from './haze'

// Trychtýř tornáda: jedna plocha se shaderem. Souřadnice jsou v px vůči místu, kde se dotýká země, nahoru záporně.

export const TALL = 640 // px, hrad má kolem 400
const [WIDE, UNDER] = [330, 110] // px do stran a pod nohu
const [FOOT, MOUTH] = [15, 150] // px, poloměr dole a oč je nahoře širší
const LEAN = 70 // px, o kolik se nahoře naklání

/** Osa a poloměr trychtýře ve výšce `h` (0 u země, 1 nahoře). Stejně je počítá shader. */
export const axisAt = (h: number, time: number): number => h * h * LEAN * (0.6 + Math.sin(time * 0.6)) + 20 * h * Math.sin(h * 6 - time * 1.9)
export const radiusAt = (h: number): number => FOOT + 24 * h + MOUTH * h ** 2.4

const FRAG = `#version 300 es
precision highp float;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uNoise;
uniform vec3 uDust;
uniform float uTime, uPower;

const float TALL = ${TALL}.;
const float PI = 3.14159;

float noise(vec2 p) { return texture(uNoise, p).r; }
float axis(float h) { return h * h * ${LEAN}. * (.6 + sin(uTime * .6)) + 20. * h * sin(h * 6. - uTime * 1.9); }
float radius(float h) { return ${FOOT}. + 24. * h + ${MOUTH}. * pow(h, 2.4); }

/** Stěna trychtýře. \`side\` 1 = přední, -1 = zadní, ta je vidět jen ústím a je ve stínu. */
vec4 wall(vec2 p, float side) {
  float h = clamp(p.y / TALL, 0., 1.);
  float r = radius(h);
  float rag = (noise(vec2(p.y / 420. - uTime * .35, uTime * .11)) - .5) * .5; // cáry na krajích
  float u = (p.x - axis(h)) / (r * (1. + rag));
  if (abs(u) >= 1.) return vec4(0.);
  float deep = sqrt(1. - u * u);
  if (p.y < -deep * r * .42) return vec4(0.); // pod nohou už je zem
  float z = h + side * deep * r * .42 / TALL; // prstence jsou z pohledu shora elipsy
  if (z > 1. || z < 0.) return vec4(0.);
  float a = asin(u) * side / (2. * PI) + (side < 0. ? .5 : 0.);
  float spin = a - uTime * .85;
  float bands = noise(vec2(spin + z * 1.6, z * 3.1 + uTime * .05));
  float fine = noise(vec2(spin * 2. + z * 5., z * 7.5 - uTime * .1));
  float n = smoothstep(.22, .8, bands * .62 + fine * .38);
  float light = .62 + .5 * deep - .3 * u; // slunce svítí zleva
  float top = 1. - smoothstep(.62, 1., z + (bands - .5) * .35);
  float edge = smoothstep(0., .45, deep);
  float body = mix(.55, .97, n) * edge * top;
  vec3 c = uDust * (.42 + .75 * n) * (side > 0. ? light : .5);
  return vec4(c, body * (side > 0. ? 1. : .8));
}

/** Kotouč prachu u nohy. */
vec4 skirt(vec2 p) {
  vec2 q = vec2(p.x / 165., (p.y - 22.) / (p.y > 22. ? 92. : 78.));
  float a = atan(q.y, q.x) / (2. * PI);
  float d = length(q);
  float swirl = noise(vec2(a * 2. - uTime * .55 + d * .35, d * .55 - uTime * .22));
  float drift = noise(vec2(p.x / 260. - uTime * .4, p.y / 200. + uTime * .16));
  float puffs = mix(drift, swirl, .6 * smoothstep(.15, .6, d)); // uprostřed by se paprsky sbíhaly do hvězdy
  float body = smoothstep(1.02, .3, d + (.5 - puffs) * 1.1);
  return vec4(uDust * (.7 + .75 * puffs - .16 * q.x + .12 * q.y), body * .94);
}

vec4 over(vec4 a, vec4 b) { return vec4(a.rgb * a.a + b.rgb * (1. - a.a), a.a + b.a * (1. - a.a)); }

void main() {
  vec2 p = vec2(vWorld.x, -vWorld.y);
  vec4 c = vec4(0.);
  vec4 back = wall(p, -1.), front = wall(p, 1.);
  c = over(back, c);
  c = over(front, c);
  // spouští se shora a nakonec se zase vytáhne
  c *= smoothstep(0., .25, p.y / TALL - (1. - uPower) * 1.25 + .25);
  c = over(skirt(p) * vec4(1., 1., 1., uPower), c);
  finalColor = c;
}`

/** Trychtýř i s prachem u nohy. */
export class Funnel {
  readonly mesh: Mesh<MeshGeometry, Shader>
  private grain = new BufferImageSource({ resource: noise(), width: NOISE, height: NOISE, format: 'r8unorm', scaleMode: 'linear', addressMode: 'repeat' })
  private uniforms = new UniformGroup({
    uDust: { value: new Float32Array(3), type: 'vec3<f32>' },
    uTime: { value: 0, type: 'f32' },
    uPower: { value: 0, type: 'f32' },
  })

  constructor() {
    const geometry = new MeshGeometry({
      positions: new Float32Array([-WIDE, -TALL, WIDE, -TALL, WIDE, UNDER, -WIDE, UNDER]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    })
    delete geometry.attributes.aUV // WORLD_VERT ho nečte a PixiJS by na to upozorňoval
    this.mesh = new Mesh({
      geometry,
      shader: new Shader({
        glProgram: GlProgram.from({ vertex: WORLD_VERT, fragment: FRAG, name: 'funnel' }),
        resources: { funnel: this.uniforms, uNoise: this.grain },
      }),
    })
  }

  /** `power` 0–1 = jak je celý, `dust` = z čeho je, `time` v sekundách. */
  update(power: number, dust: readonly [number, number, number], time: number): void {
    const { uniforms } = this.uniforms
    uniforms.uPower = power
    uniforms.uTime = time
    uniforms.uDust.set(dust)
  }

  destroy(): void {
    const { geometry, shader } = this.mesh // Mesh po sobě tyhle dva nechává
    this.mesh.destroy()
    geometry.destroy(true)
    shader?.destroy()
    this.grain.destroy()
  }
}
