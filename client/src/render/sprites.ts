import { ImageSource, Rectangle, Texture } from 'pixi.js'
import { Biome } from '@shared/match'
import { EntityKind, isUnit } from '@shared/sim/state'
import { HitMask, maskFromAlpha } from '../input/picking'
import { Atlas, atlasesFor, Manifest, teamFrame, unitFrame } from './frames'
import { installTeamBatcher, TeamTexture } from './teamBatcher'

// Sadu vyrábí `npm run art` (tools/art), hra ji jen načte.

installTeamBatcher()

export interface Piece {
  texture: Texture
  anchorX: number
  anchorY: number
  scale: number
  top: number // výška nad kotvou ve world px
}

async function loadImage(file: string): Promise<ImageBitmap> {
  const res = await fetch(`sprites/${file}`)
  if (!res.ok) throw new Error(`Chybí grafika ${file}`)
  return createImageBitmap(await res.blob())
}

const source = (resource: ImageBitmap, repeat = false): ImageSource =>
  new ImageSource({
    resource,
    scaleMode: 'linear',
    autoGenerateMipmaps: true, // při oddálení se textura nemihotá
    addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    alphaMode: 'premultiply-alpha-on-upload',
  })

export class Sprites {
  private pieces = new Map<string, Piece>()
  private masks = new Map<string, HitMask>()
  private frames = new Map<string, { atlas: Atlas; source: ImageSource }>()

  private constructor(
    readonly units: Manifest['units'],
    readonly grounds: Record<string, ImageSource>,
    readonly colors: number[], // barvy hráčů v pořadí, jak jsou ve hře
  ) {}

  /** `colors` = barvy hráčů v pořadí, jak jsou ve hře. Z krajin se stáhne jen ta, ve které se hraje. */
  static async load(colors: number[], biome: Biome): Promise<Sprites> {
    const res = await fetch('sprites/manifest.json')
    if (!res.ok) throw new Error('Chybí grafika, spusť npm run art')
    const m: Manifest = await res.json()
    const atlases = atlasesFor(m, biome)
    const [sheets, grounds] = await Promise.all([
      Promise.all(atlases.map((a) => loadImage(a.file))),
      Promise.all(Object.entries(m.grounds[biome]).map(async ([k, f]) => [k, source(await loadImage(f), true)] as const)),
    ])
    const out = new Sprites(m.units, Object.fromEntries(grounds), colors)
    atlases.forEach((a, i) => out.addAtlas(sheets[i], a))
    return out
  }

  private addAtlas(image: ImageBitmap, atlas: Atlas): void {
    const src = source(image)
    const canvas = new OffscreenCanvas(1, 1)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    for (const [name, [x, y, w, h, ax, ay]] of Object.entries(atlas.frames)) {
      this.frames.set(name, { atlas, source: src })
      if (!needsMask(name, atlas)) continue
      canvas.width = w
      canvas.height = h
      ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
      const { data } = ctx.getImageData(0, 0, w, h)
      this.masks.set(name, maskFromAlpha((px, py) => data[(py * w + px) * 4 + 3], w, h, ax / w, ay / h, 1 / atlas.resolution))
    }
  }

  /** Snímek podle jména, u jednotek a budov s číslem hráče: `soldier_2_walk_0_1`, `house_0`. */
  get(name: string): Piece {
    const known = this.pieces.get(name)
    if (known) return known
    const team = this.frames.has(name) ? null : teamFrame(name)
    const frame = team?.frame ?? name
    const found = this.frames.get(frame)
    if (!found) throw new Error(`Neznámý sprite ${name}`)
    const [x, y, w, h, ax, ay] = found.atlas.frames[frame]
    const options = { source: found.source, frame: new Rectangle(x, y, w, h) }
    const piece = {
      texture: team ? new TeamTexture(options, this.colors[team.player]) : new Texture(options),
      anchorX: ax / w,
      anchorY: ay / h,
      scale: 1 / found.atlas.resolution,
      top: ay / found.atlas.resolution,
    }
    this.pieces.set(name, piece)
    return piece
  }

  /** Klikací tvar. U jednotek platí pro celou postavu bez ohledu na pózu. */
  mask(name: string): HitMask {
    return (this.masks.get(name) ?? this.masks.get(teamFrame(name)?.frame ?? name))!
  }

  /** Sprite entity v klidu. */
  static base(kind: EntityKind, player: number): string {
    return isUnit(kind) ? unitFrame(kind, player, 'idle', 0, 0) : `${kind}_${player}`
  }
}

/** Snímky jednotek se liší jen pózou, stačí jeden na druh. Na okrasu se neklikne. */
const needsMask = (name: string, atlas: Atlas): boolean =>
  atlas.team ? atlas.job === 'buildings' || name.endsWith('_idle_0_0') : /^(tree|gold|stone|berry)_/.test(name)
