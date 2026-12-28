import { ImageSource } from 'pixi.js'
import { HitMask, maskFromAlpha } from '../input/picking'
import { Atlas, Manifest } from './frames'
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

async function loadSource(file: string, repeat = false): Promise<ImageSource> {
  return new ImageSource({
    resource: await createImageBitmap(await (await download(file)).blob()),
    scaleMode: 'linear',
    autoGenerateMipmaps: true, // při oddálení se textura nemihotá
    addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    alphaMode: 'premultiply-alpha-on-upload',
  })
}

/** Snímky jednotek se liší jen pózou, stačí jeden na druh. Na okrasu, trosky a lopatky se neklikne. */
const needsMask = (name: string, atlas: Atlas): boolean =>
  !atlas.team ? /^(tree|gold|stone|berry)_/.test(name) : atlas.job.startsWith('nation_') ? !/^rubble|_sails_|_shade_/.test(name) : name.endsWith('_idle_0_0')

function cutMasks(atlas: Atlas, image: ImageBitmap): Map<string, HitMask> {
  const masks = new Map<string, HitMask>()
  const canvas = new OffscreenCanvas(1, 1)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  for (const [name, [x, y, w, h, ax, ay]] of Object.entries(atlas.frames)) {
    if (!needsMask(name, atlas)) continue
    canvas.width = w
    canvas.height = h
    ctx.drawImage(image, x, y, w, h, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)
    masks.set(name, maskFromAlpha((px, py) => data[(py * w + px) * 4 + 3], w, h, ax / w, ay / h, 1 / atlas.resolution))
  }
  return masks
}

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
    return this.once(a.file, async () => {
      const source = await loadSource(a.file)
      return { atlas: a, source, masks: cutMasks(a, source.resource as ImageBitmap) }
    })
  }

  ground(file: string): Promise<ImageSource> {
    return this.once(file, async () => ({ source: await loadSource(file, true) })).then((g) => g.source)
  }

  /** Každý soubor se stahuje jednou, po chybě to jde zkusit znovu. */
  private once<T extends { source: ImageSource }>(file: string, load: () => Promise<T>): Promise<T> {
    const known = this.files.get(file) as Promise<T> | undefined
    if (known) return known
    const job = load()
    this.files.set(file, job)
    job.catch(() => this.files.get(file) === job && this.files.delete(file))
    return job
  }

  /** Uvolní všechno, co další zápas nepotřebuje. Volat, jen když se nehraje. */
  keep(files: ReadonlySet<string>): void {
    for (const [file, job] of this.files) {
      if (files.has(file)) continue
      this.files.delete(file)
      job.then(({ source }) => {
        const image = source.resource as ImageBitmap
        source.destroy()
        image.close()
      }, () => {})
    }
  }
}
