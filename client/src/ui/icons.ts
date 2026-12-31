import { BUILDINGS } from '@shared/data/buildings'
import { BuildingKind, EntityKind, isAnimal, isUnit } from '@shared/sim/state'
import { ResourceKind } from '@shared/types'
import { WILD_COLOR } from '../palette'
import { WILD } from '../render/frames'
import { Sprites } from '../render/sprites'
import { spriteUrl } from '../render/spriteUrl'
import { recolor } from '../render/teamColor'
import { image } from './dom'

const svg = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

const outlined = (d: string, color: string, width: number): string =>
  `<path d="${d}" stroke="#1d1209" stroke-width="${width + 3}"/><path d="${d}" stroke="${color}" stroke-width="${width}"/>`

const SPEAKER = '<path d="M5 18h8l12-10v32L13 30H5z" fill="#fbeecb" stroke="#1d1209" stroke-width="2"/>'
const NOTE =
  outlined('M18 35V11l20-4v24', '#fbeecb', 4) +
  '<ellipse cx="13" cy="36" rx="6" ry="5" fill="#fbeecb" stroke="#1d1209" stroke-width="2"/><ellipse cx="33" cy="32" rx="6" ry="5" fill="#fbeecb" stroke="#1d1209" stroke-width="2"/>'

const SHIELD = '<path d="M24 5l16 5v12c0 11-7 17-16 21C15 39 8 33 8 22V10z" fill="#4c86c6" stroke="#1d1209" stroke-width="2"/>'
const BLADE = '<path d="M41 5l-4 11-15 15-6-6L31 10z" fill="#e8edf2" stroke="#1d1209" stroke-width="2"/>' + outlined('M13 22l13 13M18 31l-6 6', '#c9803b', 4)

/** Vojáci shora: tečky na zadaných místech. */
const troops = (...at: [number, number][]): string =>
  svg(at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#fbeecb" stroke="#1d1209" stroke-width="2"/>`).join(''))
const grid = (xs: number[], ys: number[]): [number, number][] => ys.flatMap((y) => xs.map((x): [number, number] => [x, y]))

const DRAWN: Record<string, string> = {
  'census:normal': svg(outlined('M11 14h26M11 24h26M11 34h16', '#d9c08a', 4)),
  'census:military': svg(BLADE),
  'census:economy': svg(
    [[17, 33], [31, 29], [24, 16]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#ffd24a" stroke="#1d1209" stroke-width="2"/><circle cx="${x}" cy="${y}" r="5" stroke="#a8741c" stroke-width="2"/>`).join(''),
  ),
  'stance:aggressive': svg(
    '<path d="M7 5l4 11 15 15 6-6L17 10z" fill="#e8edf2" stroke="#1d1209" stroke-width="2"/>' + outlined('M35 22L22 35M30 31l6 6', '#d2452f', 4) + BLADE.replace('#c9803b', '#d2452f'),
  ),
  'stance:defensive': svg(SHIELD + outlined('M24 13v21M15 21h18', '#fbeecb', 4)),
  'stance:stand': svg(SHIELD + outlined('M24 11v15M17 20l7 7 7-7M14 33h20', '#ffd24a', 4)),
  'stance:passive': svg(BLADE + outlined('M8 8l32 32', '#ff7a5c', 5)),
  'formation:line': troops(...grid([7, 18, 30, 41], [13, 24, 35])),
  'formation:box': troops(...grid([8, 19, 29, 40], [8, 40]), ...grid([8, 40], [19, 29])),
  'formation:staggered': troops(...grid([8, 24, 40], [10, 38]), ...grid([16, 32], [24])),
  'formation:flank': troops(...grid([6, 15, 33, 42], [15, 33])),
  attackGround: svg(
    '<ellipse cx="24" cy="36" rx="19" ry="8" fill="#5d4024" stroke="#1d1209" stroke-width="2"/><ellipse cx="24" cy="37" rx="11" ry="4" fill="#1d1209"/>' +
      outlined('M8 20l5 6M40 20l-5 6M24 4v7', '#ff7a5c', 3) + '<circle cx="24" cy="22" r="8" fill="#c3cad2" stroke="#1d1209" stroke-width="2"/>',
  ),
  guard: svg(
    '<circle cx="15" cy="14" r="7" fill="#fbeecb" stroke="#1d1209" stroke-width="2"/><path d="M4 41c0-11 4-17 11-17s11 6 11 17z" fill="#fbeecb" stroke="#1d1209" stroke-width="2"/>' +
      '<path d="M33 16l11 4v8c0 8-5 12-11 15-6-3-11-7-11-15v-8z" fill="#8fe0c0" stroke="#1d1209" stroke-width="2"/>',
  ),
  attackMove: svg(
    outlined('M6 34h9M4 26h7M10 42h9', '#ffb347', 3) +
      '<path d="M41 5l-4 11-15 15-6-6L31 10z" fill="#e8edf2" stroke="#1d1209" stroke-width="2"/>' +
      outlined('M13 22l13 13M18 31l-6 6', '#c9803b', 4),
  ),
  patrol: svg(
    outlined('M9 17h27M29 9l8 8-8 8', '#8fe0c0', 4) + outlined('M39 33H12M19 25l-8 8 8 8', '#fbeecb', 4),
  ),
  stop: svg(
    '<path d="M16 4h16l12 12v16L32 44H16L4 32V16z" fill="#b8392a" stroke="#1d1209" stroke-width="2"/>' +
      '<path d="M15 24h18" stroke="#fbeecb" stroke-width="6"/>',
  ),
  demolish: svg(
    '<path d="M24 5c-11 0-17 7-17 16 0 6 3 10 7 12v8h20v-8c4-2 7-6 7-12 0-9-6-16-17-16z" fill="#eadfc4" stroke="#1d1209" stroke-width="2"/>' +
      '<path d="M16 19a4 5 0 1 0 .1 0zM32 19a4 5 0 1 0 .1 0zM24 28l-2 5h4z" fill="#1d1209"/><path d="M20 36v5M24 36v5M28 36v5" stroke="#1d1209" stroke-width="2"/>',
  ),
  page: svg(outlined('M12 12l12 12-12 12M25 12l12 12-12 12', '#fbeecb', 5)),
  menu: svg(outlined('M10 14h28M10 24h28M10 34h28', '#fbeecb', 4)),
  sound: svg(SPEAKER + outlined('M31 17c4 4 4 10 0 14M36 11c8 8 8 18 0 26', '#fbeecb', 3)),
  soundOff: svg(SPEAKER + outlined('M32 18l12 12M44 18L32 30', '#ff9a7c', 4)),
  music: svg(NOTE),
  musicOff: svg(NOTE + outlined('M7 7l34 34', '#ff9a7c', 4)),
  pause: svg(outlined('M17 12v24M31 12v24', '#fbeecb', 6)),
  play: svg('<path d="M15 9l24 15-24 15z" fill="#fbeecb" stroke="#1d1209" stroke-width="3"/>'),
  stone: svg(
    '<path d="M5 37l5-15 11-6 9 5 9 3 5 13z" fill="#9aa0a6" stroke="#1d1209" stroke-width="2"/>' +
      '<path d="M10 22l9 5 2-11M19 27l-3 10M30 21l-4 9 5 7M26 30l-7-3" stroke="#5e646b" stroke-width="2"/>',
  ),
}

function canvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  c.getContext('2d')!.imageSmoothingQuality = 'high'
  return c
}

/** Obrázky pro panely v barvě hráče. Jednotky mají v sadě portréty, budovy se berou z atlasu národa. */
export class Icons {
  private portraits = new Map<string, string>()

  constructor(
    private art: Sprites,
    private player: number,
  ) {}

  /** `owner` = čí barva a národ. Příroda žádné nemá, kdo nikomu nepatří, je hnědý. */
  src(name: string, owner = this.player): string {
    return DRAWN[name] ?? this.portrait(name as EntityKind, owner >= 0 ? owner : isUnit(name as EntityKind) && !isAnimal(name as EntityKind) ? WILD : this.player)
  }

  /** Strom nebo ložisko podle jména jeho obrázku, hejno ryb má portrét. */
  nature(name: string): string {
    if (!this.art.has(name)) return this.src('fish')
    return this.cached(name, () => {
      const c = canvas()
      this.fit(c.getContext('2d')!, [name], name)
      return c.toDataURL()
    })
  }

  /** Surovina z balíku ikon. Když obrázek chybí, zastoupí ho kreslený. */
  resource(kind: ResourceKind | 'pop'): HTMLImageElement {
    const i = image(spriteUrl(`icons/${kind}.webp`))
    i.onerror = () => {
      i.onerror = null
      if (DRAWN[kind]) i.src = DRAWN[kind]
    }
    return i
  }

  private portrait(kind: EntityKind, owner: number): string {
    return this.cached(`${kind} ${owner}`, () => this.draw(kind, owner))
  }

  private cached(key: string, draw: () => string): string {
    let src = this.portraits.get(key)
    if (src === undefined) this.portraits.set(key, (src = draw()))
    return src
  }

  /** Jednotka má hotový portrét, budova se vejde celá. Neznámé jméno je bez obrázku. */
  private draw(kind: EntityKind, owner: number): string {
    const c = canvas()
    const ctx = c.getContext('2d')!
    const unit = this.art.portrait(kind, owner)
    if (unit) {
      const { texture } = this.art.get(unit)
      const { x, y, width, height } = texture.frame
      const px = texture.source.resolution
      ctx.drawImage(texture.source.resource as ImageBitmap, x * px, y * px, width * px, height * px, 0, 0, 128, 128)
    } else {
      if (!(kind in BUILDINGS)) return ''
      const { parts, base } = this.art.building(kind as BuildingKind, owner)
      this.fit(ctx, parts, base)
    }
    const image = ctx.getImageData(0, 0, 128, 128)
    recolor(image.data, this.art.colors[owner] ?? WILD_COLOR)
    ctx.putImageData(image, 0, 0)
    return c.toDataURL()
  }

  /** Složí dílky doprostřed čtverce tak velké, aby se vešly celé. */
  private fit(ctx: CanvasRenderingContext2D, parts: string[], base: string): void {
    const { bounds: b } = this.art.mask(base)
    const k = 128 / (Math.max(b.x1 - b.x0, b.y1 - b.y0) * 1.04)
    for (const name of parts) {
      const { texture, scale, anchorX, anchorY } = this.art.get(name)
      const { x, y, width, height } = texture.frame
      const [w, h] = [width * scale * k, height * scale * k]
      const [cx, cy] = [64 - ((b.x0 + b.x1) / 2) * k, 64 - ((b.y0 + b.y1) / 2) * k]
      const px = texture.source.resolution
      ctx.drawImage(texture.source.resource as ImageBitmap, x * px, y * px, width * px, height * px, cx - anchorX * w, cy - anchorY * h, w, h)
    }
  }
}
