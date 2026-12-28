import { ImageSource, Rectangle, Texture } from 'pixi.js'
import { EntityKind } from '@shared/sim/state'
import { HitMask, maskFromAlpha } from '../input/picking'

// Sadu vyrábí `npm run art` (tools/art), hra ji jen načte.

/** x, y, šířka, výška, kotva x, kotva y v pixelech atlasu. */
type Frame = [number, number, number, number, number, number]

export interface Anim {
  frames: number
  time: number // délka cyklu v sekundách
  once: boolean
}

export interface Manifest {
  units: Record<string, Record<string, Anim>>
  atlases: Record<string, { file: string; resolution: number; frames: Record<string, Frame> }>
  grounds: Record<string, string>
}

export interface Piece {
  texture: Texture
  anchorX: number
  anchorY: number
  scale: number
  top: number // výška nad kotvou ve world px
}

export const unitFrame = (kind: string, team: number, anim: string, dir: number, frame: number): string =>
  `${kind}_${team}_${anim}_${dir}_${frame}`

/** Číslo snímku v čase `t` sekund. */
export function frameAt(t: number, frames: number, time: number, once: boolean): number {
  const i = Math.floor((t / time) * frames)
  return once ? Math.min(i, frames - 1) : i % frames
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

  private constructor(
    readonly units: Manifest['units'],
    readonly grounds: Record<string, ImageSource>,
  ) {}

  static async load(): Promise<Sprites> {
    const res = await fetch('sprites/manifest.json')
    if (!res.ok) throw new Error('Chybí grafika, spusť npm run art')
    const m: Manifest = await res.json()
    const atlases = Object.values(m.atlases)
    const [sheets, grounds] = await Promise.all([
      Promise.all(atlases.map((a) => loadImage(a.file))),
      Promise.all(Object.entries(m.grounds).map(async ([k, f]) => [k, source(await loadImage(f), true)] as const)),
    ])
    const out = new Sprites(m.units, Object.fromEntries(grounds))
    atlases.forEach((a, i) => out.addAtlas(sheets[i], a))
    return out
  }

  private addAtlas(image: ImageBitmap, { frames, resolution }: Manifest['atlases'][string]): void {
    const src = source(image)
    const canvas = new OffscreenCanvas(1, 1)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    for (const [name, [x, y, w, h, ax, ay]] of Object.entries(frames)) {
      this.pieces.set(name, {
        texture: new Texture({ source: src, frame: new Rectangle(x, y, w, h) }),
        anchorX: ax / w,
        anchorY: ay / h,
        scale: 1 / resolution,
        top: ay / resolution,
      })
      if (!needsMask(name)) continue
      canvas.width = w
      canvas.height = h
      ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
      const { data } = ctx.getImageData(0, 0, w, h)
      this.masks.set(name, maskFromAlpha((px, py) => data[(py * w + px) * 4 + 3], w, h, ax / w, ay / h, 1 / resolution))
    }
  }

  get(name: string): Piece {
    const p = this.pieces.get(name)
    if (!p) throw new Error(`Neznámý sprite ${name}`)
    return p
  }

  /** Klikací tvar. U jednotek platí pro celou postavu bez ohledu na pózu. */
  mask(name: string): HitMask {
    return this.masks.get(name)!
  }

  /** Sprite entity v klidu. */
  static base(kind: EntityKind, team: number): string {
    return kind === 'villager' || kind === 'soldier' ? unitFrame(kind, team, 'idle', 0, 0) : `${kind}_${team}`
  }
}

/** Snímky jednotek se liší jen pózou, stačí jeden na druh. */
const needsMask = (name: string): boolean => !/^(villager|soldier)_/.test(name) || /_idle_0_0$/.test(name)
