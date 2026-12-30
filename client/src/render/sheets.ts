import { ImageSource } from 'pixi.js'
import { HitMask, maskFromAlpha } from '../input/picking'
import { settings } from '../settings'
import { Atlas, baseFace, Manifest } from './frames'
import { spriteUrl } from './spriteUrl'

/** Stažený atlas: textura na grafické kartě a klikací tvary. */
export interface Sheet {
  atlas: Atlas
  source: ImageSource
  masks: Map<string, HitMask>
}

async function download(file: string): Promise<Response> {
  const res = await fetch(spriteUrl(file))
  if (!res.ok) throw new Error(`Chybí grafika ${file}`)
  return res
}

/** Poloviční obrázek. Lichý rozměr se doplní průhlednou řadou, ať souřadnice snímků sedí. */
async function half(image: ImageBitmap): Promise<ImageBitmap> {
  const [w, h] = [Math.ceil(image.width / 2), Math.ceil(image.height / 2)]
  const small = await createImageBitmap(image, 0, 0, w * 2, h * 2, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
  image.close()
  return small
}

async function loadSource(file: string, light: boolean, repeat = false): Promise<ImageSource> {
  const image = await createImageBitmap(await (await download(file)).blob())
  return new ImageSource({
    resource: light ? await half(image) : image,
    resolution: light ? 0.5 : 1, // rozměry a snímky zůstanou v původních pixelech
    scaleMode: 'linear',
    autoGenerateMipmaps: true, // při oddálení se textura nemihotá
    addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    alphaMode: 'premultiply-alpha-on-upload',
  })
}

/** Snímky jednotek se liší jen pózou, stačí jeden na druh. Obětiště má každý bůh jiné. Na okrasu, trosky a lopatky se neklikne. */
const needsMask = (name: string, atlas: Atlas): boolean =>
  !atlas.team ? /^(tree|gold|stone|berry)_/.test(name) : atlas.job.startsWith('nation_') ? !/^rubble|_sails_|_shade_/.test(name) : atlas.job === 'altar' || name.endsWith(`_idle_${baseFace(atlas.job)}_0`)

function cutMasks(atlas: Atlas, { resource, resolution: px }: ImageSource): Map<string, HitMask> {
  const masks = new Map<string, HitMask>()
  const canvas = new OffscreenCanvas(1, 1)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (const [name, [x, y, w, h, ax, ay]] of Object.entries(atlas.frames)) {
    if (!needsMask(name, atlas)) continue
    canvas.width = w
    canvas.height = h
    ctx.drawImage(resource as ImageBitmap, x * px, y * px, w * px, h * px, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)
    masks.set(name, maskFromAlpha((px, py) => data[(py * w + px) * 4 + 3], w, h, ax / w, ay / h, 1 / atlas.resolution))
  }
  return masks
}

/** Plný a úsporný obrázek jsou dvě různé věci. */
const keyOf = (file: string): string => (settings.get().lightArt ? `${file} light` : file)

/** Stažené obrázky. Žijí déle než zápas, odveta je nestahuje znovu. */
export class Sheets {
  private files = new Map<string, Promise<{ source: ImageSource }>>()
  private list: Promise<Manifest> | null = null

  manifest(): Promise<Manifest> {
    this.list ??= download('manifest.json').then((r) => r.json())
    this.list.catch(() => (this.list = null))
    return this.list
  }

  atlas(a: Atlas): Promise<Sheet> {
    return this.once(a.file, async (light) => {
      const source = await loadSource(a.file, light)
      return { atlas: a, source, masks: cutMasks(a, source) }
    })
  }

  ground(file: string): Promise<ImageSource> {
    return this.once(file, async (light) => ({ source: await loadSource(file, light, true) })).then((g) => g.source)
  }

  /** Každý soubor se stahuje jednou, po chybě to jde zkusit znovu. */
  private once<T extends { source: ImageSource }>(file: string, load: (light: boolean) => Promise<T>): Promise<T> {
    const { lightArt } = settings.get()
    const key = keyOf(file)
    const known = this.files.get(key) as Promise<T> | undefined
    if (known) return known
    const job = load(lightArt)
    this.files.set(key, job)
    job.catch(() => this.files.get(key) === job && this.files.delete(key))
    return job
  }

  /** Uvolní všechno, co další zápas nepotřebuje. Volat, jen když se nehraje. */
  keep(files: ReadonlySet<string>): void {
    const wanted = new Set([...files].map(keyOf))
    for (const [key, job] of this.files) {
      if (wanted.has(key)) continue
      this.files.delete(key)
      job.then(({ source }) => {
        const image = source.resource as ImageBitmap
        source.destroy()
        image.close()
      }, () => {})
    }
  }
}
