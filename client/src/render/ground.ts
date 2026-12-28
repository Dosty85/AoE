import { BufferImageSource, GlProgram, Mesh, MeshGeometry, Shader, UniformGroup } from 'pixi.js'
import { TILE_H, TILE_W } from '@shared/constants'
import { GameMap } from '@shared/types'
import { groundWeights, tread } from './groundMap'
import { Sprites } from './sprites'

const MARGIN = 3 // o kolik dlaždic povrch přesahuje mapu, než zmizí ve tmě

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
uniform float uTime, uSize;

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
  c = mix(c, texture(uSand, uv).rgb, smoothstep(.25, .6, k.b + grain * .5));

  // břeh: písek, mokrý okraj, pěna, mělčina, hloubka
  c = mix(c, texture(uSand, uv).rgb * .96, smoothstep(.1, .3, water + grain * .16));
  c *= 1. - .34 * smoothstep(.33, .48, water);
  float r = ripple(vWorld);
  float slope = r - ripple(vWorld + vec2(1.5, 3.));
  float deep = smoothstep(.5, 1., water + grain * .1);
  vec3 sea = mix(vec3(.25, .47, .47), vec3(.09, .25, .36), deep);
  sea += slope * mix(.45, .7, deep) + (r - .5) * .07;
  sea += vec3(1., .97, .88) * smoothstep(.13, .21, slope) * .3;
  float wet = smoothstep(.46, .54, water);
  c = mix(c, mix(c * vec3(.55, .78, .78), sea, .55 + .45 * smoothstep(.5, .72, water)), wet);
  float shore = water + sin(uTime * .9 + fbm(g * 1.3) * 9.) * .018;
  float foam = smoothstep(.045, .0, abs(shore - .53)) * smoothstep(.35, .7, noise(g * 7. + uTime * .25));
  c = mix(c, vec3(.93, .95, .92), foam * .6);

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
