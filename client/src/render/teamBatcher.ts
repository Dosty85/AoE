import {
  Batcher,
  BatcherOptions,
  BatcherPipe,
  Buffer,
  BufferUsage,
  colorBitGl,
  compileHighShaderGlProgram,
  DefaultBatchableMeshElement,
  DefaultBatchableQuadElement,
  extensions,
  generateTextureBatchBitGl,
  Geometry,
  getBatchSamplersUniformGroup,
  InstructionSet,
  roundPixelsBitGl,
  Shader,
  Texture,
  TextureOptions,
} from 'pixi.js'

// Barva hráče se mění až při kreslení. Obrázek je jeden pro všechny, místa v barvě hráče má purpurová
// (KEY v tools/art/studio.js) a shader je přebarví. Nic se tím nestahuje ani nedrží v paměti víckrát.

const VERTEX = 7 // x, y, u, v, barva, textura, barva hráče
const GAIN = 255 / 0xaa // klíčová barva není v plném jasu, ať se na slunci nepřepálí

/** Textura, ve které se klíčová barva kreslí barvou hráče. */
export class TeamTexture extends Texture {
  readonly team: number

  constructor(options: TextureOptions, color: number) {
    super(options)
    this.team = (0xff000000 | ((color & 0xff) << 16) | (color & 0xff00) | (color >> 16)) >>> 0
  }
}

const teamBitGl = {
  name: 'team-bit',
  vertex: { header: 'in vec4 aTeam; out vec4 vTeam;', main: 'vTeam = aTeam;' },
  fragment: {
    header: 'in vec4 vTeam;',
    // purpurová = červená i modrá převyšují zelenou; kůže, dřevo, ocel ani zlato takové nejsou
    main: `
      float key = max(0., min(outColor.r, outColor.b) - outColor.g);
      key *= vTeam.a * smoothstep(.02, .08, key / max(max(outColor.r, outColor.b), .001));
      outColor.rgb += key * (vTeam.rgb * ${GAIN.toFixed(3)} - vec3(1., 0., 1.));`,
  },
}

class TeamShader extends Shader {
  constructor(readonly maxTextures: number) {
    super({
      glProgram: compileHighShaderGlProgram({ name: 'team-batch', bits: [colorBitGl, generateTextureBatchBitGl(maxTextures), teamBitGl, roundPixelsBitGl] }),
      resources: { batchSamplers: getBatchSamplersUniformGroup(maxTextures) },
    })
  }
}
let shared: TeamShader | null = null

function geometry(): Geometry {
  const buffer = new Buffer({ data: new Float32Array(1), usage: BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit: false })
  const indexBuffer = new Buffer({ data: new Uint32Array(1), usage: BufferUsage.INDEX | BufferUsage.COPY_DST, shrinkToFit: false })
  const stride = VERTEX * 4
  return new Geometry({
    attributes: {
      aPosition: { buffer, format: 'float32x2', stride, offset: 0 },
      aUV: { buffer, format: 'float32x2', stride, offset: 8 },
      aColor: { buffer, format: 'unorm8x4', stride, offset: 16 },
      aTextureIdAndRound: { buffer, format: 'uint16x2', stride, offset: 20 },
      aTeam: { buffer, format: 'unorm8x4', stride, offset: 24 },
    },
    indexBuffer,
  })
}

/** Výchozí batcher PixiJS s barvou hráče navíc. */
class TeamBatcher extends Batcher {
  name = 'default' as const
  geometry = geometry()
  shader: TeamShader
  protected vertexSize = VERTEX

  constructor(options: BatcherOptions) {
    super(options)
    this.shader = shared ??= new TeamShader(options.maxTextures!)
  }

  packAttributes(e: DefaultBatchableMeshElement, f32: Float32Array, u32: Uint32Array, index: number, textureId: number): void {
    const { a, b, c, d, tx, ty } = e.transform
    const { positions, uvs } = e
    for (let i = e.attributeOffset; i < e.attributeOffset + e.attributeSize; i++, index += VERTEX) {
      const [x, y] = [positions[i * 2], positions[i * 2 + 1]]
      f32[index] = a * x + c * y + tx
      f32[index + 1] = d * y + b * x + ty
      f32[index + 2] = uvs[i * 2]
      f32[index + 3] = uvs[i * 2 + 1]
      u32[index + 4] = e.color
      u32[index + 5] = (textureId << 16) | e.roundPixels
      u32[index + 6] = 0
    }
  }

  packQuadAttributes(e: DefaultBatchableQuadElement, f32: Float32Array, u32: Uint32Array, index: number, textureId: number): void {
    const { a, b, c, d, tx, ty } = e.transform
    const { minX, minY, maxX, maxY } = e.bounds
    const { uvs } = e.texture
    const team = e.texture instanceof TeamTexture ? e.texture.team : 0
    const id = (textureId << 16) | e.roundPixels
    const corner = (i: number, x: number, y: number, u: number, v: number): void => {
      f32[i] = a * x + c * y + tx
      f32[i + 1] = d * y + b * x + ty
      f32[i + 2] = u
      f32[i + 3] = v
      u32[i + 4] = e.color
      u32[i + 5] = id
      u32[i + 6] = team
    }
    corner(index, minX, minY, uvs.x0, uvs.y0)
    corner(index + VERTEX, maxX, minY, uvs.x1, uvs.y1)
    corner(index + VERTEX * 2, maxX, maxY, uvs.x2, uvs.y2)
    corner(index + VERTEX * 3, minX, maxY, uvs.x3, uvs.y3)
  }

  _updateMaxTextures(maxTextures: number): void {
    if (this.shader.maxTextures !== maxTextures) this.shader = shared = new TeamShader(maxTextures)
  }
}

/** PixiJS zakládá výchozí batcher napevno, tak mu ho podstrčíme dřív, než si ho vytvoří. */
class TeamBatcherPipe extends BatcherPipe {
  buildStart(set: InstructionSet): void {
    const own = this as unknown as { _batchersByInstructionSet: Record<number, { default: Batcher }> }
    own._batchersByInstructionSet[set.uid] ??= { default: new TeamBatcher({ maxTextures: this.renderer.limits.maxBatchableTextures }) }
    super.buildStart(set)
  }
}

/** Zavolat před založením aplikace. */
export function installTeamBatcher(): void {
  extensions.remove(BatcherPipe)
  extensions.add(TeamBatcherPipe)
}
