import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js'
import { TILE_H, TILE_W } from '@shared/constants'
import { Biome } from '@shared/match'
import { GameMap } from '@shared/types'
import { groundWeights, tread } from './groundMap'
import { Sprites } from './sprites'

const MARGIN = 3 // o kolik dlaždic povrch přesahuje mapu, než zmizí ve tmě

/** Barva hluboké a mělké vody, odstín písku na břehu. */
const SEAS: Record<Biome, { deep: number[]; shallow: number[]; bank: number[]; ice?: boolean }> = {
  temperate: { deep: [0.09, 0.25, 0.36], shallow: [0.25, 0.47, 0.47], bank: [1, 1, 1] },
  autumn: { deep: [0.1, 0.23, 0.29], shallow: [0.28, 0.42, 0.38], bank: [0.94, 0.9, 0.84] },
  mediterranean: { deep: [0.05, 0.31, 0.5], shallow: [0.2, 0.58, 0.64], bank: [1.06, 1.02, 0.96] },
  jungle: { deep: [0.03, 0.4, 0.48], shallow: [0.24, 0.72, 0.66], bank: [1.1, 1.07, 1.02] },
  snow: { deep: [0.1, 0.2, 0.29], shallow: [0.3, 0.44, 0.52], bank: [1, 1, 1], ice: true },
}

const VERT = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vWorld;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  vWorld = aPosition;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.)).xy, 0., 1.);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vWorld;
out vec4 finalColor;
uniform sampler2D uKinds, uGrass, uMeadow, uForest, uDirt, uSand;
uniform float uTime, uSize, uIce;
uniform vec3 uDeep, uShallow, uBank;

float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * .5 + noise(p * 2.03 + 7.) * .27 + noise(p * 4.1 + 3.) * .15 + noise(p * 8.3) * .08; }

/** Vlnky na hladině: sklon ze dvou posouvajících se šumů. */
float ripple(vec2 w) {
  vec2 p = w * vec2(.028, .075); // na obrazovce jsou vlnky protáhlé do šířky
  p += .6 * vec2(noise(p * .6 + uTime * .1), noise(p * .6 + 40. - uTime * .08));
  return noise(p + vec2(uTime * .35, uTime * .12)) * .6 + noise(p * 2.1 - vec2(uTime * .4, uTime * .1)) * .3 + noise(p * 4.3 + uTime * .3) * .14;
}

/** Světelná síťka na dně mělké vody. */
float caustics(vec2 w) {
  vec2 p = w * vec2(.03, .06) + .5 * vec2(noise(w * .02 + uTime * .25), noise(w * .02 - uTime * .2));
  float a = 1. - abs(noise(p + uTime * .18) - .5) * 2.;
  float b = 1. - abs(noise(p * 1.4 + 9. - uTime * .15) - .5) * 2.;
  return pow(a * b, 7.);
}

void main() {
  vec2 uv = vWorld / 512.;
  vec2 g = vec2(vWorld.x / ${TILE_W}. + vWorld.y / ${TILE_H}., vWorld.y / ${TILE_H}. - vWorld.x / ${TILE_W}.);
  vec2 bend = vec2(fbm(g * .9), fbm(g * .9 + 31.)) - .5;
  vec4 k = texture(uKinds, (g + bend * 1.5 + .5) / uSize);
  float water = texture(uKinds, (g + bend * .7 + .5) / uSize).a;
  float grain = fbm(g * 3.2) - .5;

  // tráva: sytá a suchá místa po velkých plochách, k tomu jemné změny jasu
  float dry = smoothstep(.42, .66, fbm(g * .17 + 5.) + grain * .22);
  vec3 c = mix(texture(uGrass, uv).rgb, texture(uMeadow, uv).rgb, dry * .8);
  c *= .86 + .3 * fbm(g * .42 + 11.);

  c = mix(c, texture(uForest, uv).rgb, smoothstep(.28, .62, k.r + grain * .5) * .9);
  c = mix(c, texture(uDirt, uv).rgb, smoothstep(.3, .75, k.g + grain * .75) * .92);
  vec3 sand = texture(uSand, uv).rgb * uBank;
  c = mix(c, sand, smoothstep(.25, .6, k.b + grain * .5));

  // břeh: písek, mokrý okraj, dno prosvítající mělčinou, hloubka, pěna
  c = mix(c, sand * .96, smoothstep(.08, .24, water + grain * .16));
  c *= 1. - .34 * smoothstep(.25, .38, water);
  if (water > .3) {
    float r = ripple(vWorld);
    float slope = r - ripple(vWorld + vec2(1.5, 3.));
    float deep = smoothstep(.62, .98, water + grain * .1);
    vec3 sea = mix(uShallow, uDeep, deep);
    sea += slope * mix(.3, .7, deep) + (r - .5) * .07;
    sea += vec3(1., .97, .88) * smoothstep(.13, .21, slope) * .3;
    vec3 bed = mix(sand, texture(uDirt, uv).rgb * 1.25, .4 * smoothstep(.35, .7, noise(g * 2.3))) * mix(vec3(.72, .86, .84), uShallow * 1.5, .35) + caustics(vWorld) * vec3(.34, .36, .3) + slope * .16;
    vec3 wave = mix(bed, sea, smoothstep(.56, .86, water + grain * .1) * .88 + .08);
    c = mix(c, wave, smoothstep(.36, .43, water));
    float shore = water + sin(uTime * .9 + fbm(g * 1.3) * 9.) * .018;
    float foam = smoothstep(.04, .0, abs(shore - .425)) * smoothstep(.35, .7, noise(g * 7. + uTime * .25));
    // druhá, slabší vlna doběhne kus od břehu
    foam += .45 * smoothstep(.02, .0, abs(shore - .5 - .02 * sin(uTime * .6 + g.x))) * smoothstep(.5, .8, noise(g * 5. - uTime * .2));
    c = mix(c, vec3(.93, .95, .92), min(1., foam) * .6 * (1. - uIce));
    // v zimě je u břehu led s popraskaným okrajem
    float ice = smoothstep(.02, -.02, water - .55 - (fbm(g * 2.2) - .5) * .3) * smoothstep(.36, .42, water) * uIce;
    float crack = smoothstep(.03, .0, abs(noise(g * 4.) - .5)) * .12;
    c = mix(c, vec3(.78, .87, .92) + grain * .12 - crack, ice * .88);
  }

  // za hranou mapy povrch zmizí ve tmě
  vec2 out2 = max(-g - .5, g - uSize + .5);
  float edge = smoothstep(${MARGIN - 1}.6, -.1, max(out2.x, out2.y) + grain * 1.2);
  finalColor = vec4(c * edge, 1.);
}`

/** Celý povrch mapy jako jedna plocha: plynulé přechody, břehy a voda v pohybu. */
export class Ground {
  readonly mesh: Mesh<MeshGeometry, Shader>
  private weights: Uint8Array
  private kinds: BufferImageSource
  private uniforms: UniformGroup
  private size: number

  constructor(map: GameMap, sprites: Sprites) {
    this.size = map.size
    const sea = SEAS[map.biome]
    this.weights = groundWeights(map)
    this.kinds = new BufferImageSource({
      resource: this.weights,
      width: map.size,
      height: map.size,
      format: 'rgba8unorm',
      alphaMode: 'no-premultiply-alpha',
      scaleMode: 'linear',
    })
    this.uniforms = new UniformGroup({
      uTime: { value: 0, type: 'f32' },
      uSize: { value: map.size, type: 'f32' },
      uIce: { value: sea.ice ? 1 : 0, type: 'f32' },
      uDeep: { value: new Float32Array(sea.deep), type: 'vec3<f32>' },
      uShallow: { value: new Float32Array(sea.shallow), type: 'vec3<f32>' },
      uBank: { value: new Float32Array(sea.bank), type: 'vec3<f32>' },
    })
    const g = sprites.grounds
    const shader = new Shader({
      glProgram: GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'ground' }),
      resources: {
        ground: this.uniforms,
        uKinds: this.kinds,
        uGrass: g.grass,
        uMeadow: g.meadow,
        uForest: g.forest,
        uDirt: g.dirt,
        uSand: g.sand,
      },
    })
    const half = (map.size / 2 + MARGIN) * TILE_W
    const [top, bottom] = [-(MARGIN + 0.5) * TILE_H, (map.size + MARGIN) * TILE_H]
    const geometry = new MeshGeometry({
      positions: new Float32Array([-half, top, half, top, half, bottom, -half, bottom]),
      uvs: new Float32Array(8),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    })
    this.mesh = new Mesh({ geometry, shader })
  }

  update(time: number): void {
    this.uniforms.uniforms.uTime = time
  }

  /** Budova kolem sebe vyšlape trávu. */
  tread(gx: number, gy: number, radius: number): void {
    tread(this.weights, this.size, gx, gy, radius)
    this.kinds.update()
  }
}
