import { UNITS } from '@shared/data/units'
import { Kind } from '@shared/data/effects'
import { recolor } from '../render/teamColor'
import { spriteUrl } from '../render/spriteUrl'

// Obrázky jednotek a budov mimo zápas, bez PixiJS. Co v sadě grafiky ještě není, to zůstane jen jménem.

type Frame = readonly number[] // x, y, šířka, výška, …
export interface Sheets {
  atlases: Record<string, { file: string; frames: Record<string, Frame> }>
}

export interface Picture {
  file: string
  frame: Frame
}

/** Kde je v sadě obrázek druhu. Budovy mají národy každý svoje, portrét má přednost před postavou. */
export function pictureOf(sheets: Sheets, kind: Kind, civ: string): Picture | null {
  // domobrana má v nové sadě grafiky jméno militia
  const ids = kind === 'soldier' ? ['militia', kind] : [kind]
  const wanted = kind in UNITS ? ids.flatMap((k) => [`portrait_${k}`, `${k}_idle_0_0`]) : [`${kind}_${civ}`, kind]
  for (const name of wanted) {
    for (const { file, frames } of Object.values(sheets.atlases)) if (Object.hasOwn(frames, name)) return { file, frame: frames[name] }
  }
  return null
}

const SIZE = 96 // px, dvojnásobek toho, co je na stránce

let sheets: Promise<Sheets> | null = null
const atlases = new Map<string, Promise<ImageBitmap>>()
const done = new Map<string, Promise<string>>()

async function load(url: string): Promise<Response> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Chybí ${url}`)
  return res
}

const atlas = (file: string): Promise<ImageBitmap> => {
  let a = atlases.get(file)
  if (!a) atlases.set(file, (a = load(spriteUrl(file)).then(async (r) => createImageBitmap(await r.blob()))))
  return a
}

async function draw({ file, frame: [x, y, w, h] }: Picture, unit: boolean, color: number): Promise<string> {
  const image = await atlas(file)
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  // celá postava by byla moc drobná, stačí hlava a trup
  const tall = unit && h > w * 1.2 ? 0.62 : 1
  const side = Math.max(w, h * tall)
  const k = SIZE / side
  ctx.drawImage(image, x, y, w, h * tall, ((side - w) / 2) * k, ((side - h * tall) / 2) * k, w * k, h * tall * k)
  const data = ctx.getImageData(0, 0, SIZE, SIZE)
  recolor(data.data, color)
  ctx.putImageData(data, 0, 0)
  return c.toDataURL()
}

/** Adresa obrázku v barvě hráče, null když ho sada nemá. */
export async function pictureUrl(kind: Kind, civ: string, color: number): Promise<string | null> {
  sheets ??= load(spriteUrl('manifest.json')).then((r) => r.json() as Promise<Sheets>)
  try {
    const p = pictureOf(await sheets, kind, civ)
    if (!p) return null
    const key = `${p.file}|${p.frame[0]}|${p.frame[1]}|${color}`
    if (!done.has(key)) done.set(key, draw(p, kind in UNITS, color))
    return await done.get(key)!
  } catch {
    return null // bez obrázků je přehled pořád čitelný
  }
}

/** Velké obrázky atlasů uvolní, hotové výřezy zůstanou. */
export function dropSheets(): void {
  for (const a of atlases.values()) a.then((i) => i.close()).catch(() => {})
  atlases.clear()
}
