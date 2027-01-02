import { ImageSource, Rectangle, Texture } from 'pixi.js'
import { BUILDINGS, BuildingKind } from '@shared/data/buildings'
import type { God } from '@shared/data/nature'
import { GameMap } from '@shared/types'
import { HitMask } from '../input/picking'
import { WILD_COLOR } from '../palette'
import { Atlas, baseFace, coreAtlases, Manifest, MatchArt, NEXT_UNITS, stripOf, teamFrame, unitAtlases, unitFrame, WILD } from './frames'
import { animOf, atlasFor, buildingLook, Catalog, drawnAs, isWall, Look, portraitOf, SHADOW } from './looks'
import { Sheet, Sheets } from './sheets'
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

const sheets = new Sheets()
const RETRY = 2 // s, po každém dalším neúspěchu dvakrát víc
const RETRY_MAX = 30

async function core(art: MatchArt) {
  const m = await sheets.manifest()
  const atlases = coreAtlases(m, art)
  const grounds = Object.entries(m.grounds[art.biome])
  const next = NEXT_UNITS.flatMap((k) => unitAtlases(m, k))
  sheets.keep(new Set([...[...atlases, ...next].map((a) => a.file), ...grounds.map(([, f]) => f)]))
  const loaded = await Promise.all([
    Promise.all(atlases.map((a) => sheets.atlas(a))),
    Promise.all(grounds.map(async ([k, f]) => [k, await sheets.ground(f)] as const)),
  ])
  return { m, loaded, next }
}

/** Stáhne předem, co zápas potřebuje na začátku. Volat, jen když se nehraje: co se nehodí, uvolní. */
export async function preload(art: MatchArt): Promise<void> {
  const { next } = await core(art)
  await Promise.all(next.map((a) => sheets.atlas(a)))
}

/** Obrázky jednoho zápasu. Jednotky se dostahují, až když se objeví, viz `need`. */
export class Sprites implements Catalog {
  private pieces = new Map<string, Piece>()
  private frames = new Map<string, Sheet>()
  private jobs = new Map<string, 'loading' | 'ready'>()
  private asked = new Set<string>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private closed = false
  private shadow = shadowPiece()

  private constructor(
    private manifest: Manifest,
    readonly grounds: Record<string, ImageSource>,
    readonly civs: readonly string[],
    readonly colors: readonly number[],
    readonly god?: God,
  ) {}

  /** `colors` = barvy hráčů ve stejném pořadí jako jejich národy. */
  static async load(art: MatchArt, colors: readonly number[]): Promise<Sprites> {
    const { m, loaded: [atlases, grounds] } = await core(art)
    const out = new Sprites(m, Object.fromEntries(grounds), art.civs, colors, art.god)
    for (const s of atlases) out.add(s)
    for (const s of atlases) if (s.atlas.job in m.units) out.jobs.set(s.atlas.job, 'ready')
    out.need(NEXT_UNITS)
    return out
  }

  /** Které jednotky jsou vyrenderované a jaké mají animace. */
  get units(): Manifest['units'] {
    return this.manifest.units
  }

  /** Zastaví stahování. Obrázky zůstanou pro příští zápas, dokud je `preload` neuvolní. */
  close(): void {
    this.closed = true
    for (const t of this.timers) clearTimeout(t)
    for (const p of this.pieces.values()) p.texture.destroy()
    this.shadow.texture.destroy(true)
  }

  /**
   * Tyhle druhy budou potřeba: co chybí, začne se stahovat na pozadí. Volat jde kdykoli a opakovaně.
   * Než obrázky dorazí, kreslí se náhrada. Nepovedené stahování se zkouší znovu.
   */
  need(kinds: Iterable<string>, id = 0): void {
    for (const kind of kinds) {
      const key = id % 2 ? `${kind}+` : kind
      if (this.asked.has(key)) continue
      this.asked.add(key)
      const unit = atlasFor(this, kind, id)
      if (unit && !this.jobs.has(unit)) this.fetch(unit, RETRY)
    }
  }

  private fetch(unit: string, wait: number): void {
    this.jobs.set(unit, 'loading')
    Promise.all(unitAtlases(this.manifest, unit).map((a) => sheets.atlas(a))).then(
      (loaded) => {
        if (this.closed) return
        for (const s of loaded) this.add(s)
        this.jobs.set(unit, 'ready')
      },
      () => {
        if (this.closed) return
        const timer = setTimeout(() => {
          this.timers.delete(timer)
          this.fetch(unit, Math.min(wait * 2, RETRY_MAX))
        }, wait * 1000)
        this.timers.add(timer)
      },
    )
  }

  private add(sheet: Sheet): void {
    for (const name of Object.keys(sheet.atlas.frames)) this.frames.set(name, sheet)
  }

  has(frame: string): boolean {
    return this.frames.has(frame)
  }

  ready(unit: string): boolean {
    return this.jobs.get(unit) === 'ready'
  }

  /** Jednotka v klidu: podle ní se kliká, měří výška a výběr. */
  unitBase(kind: string, owner: number, id = 0): string {
    const unit = drawnAs(this, kind, id)
    if (!unit) return SHADOW
    return unitFrame(unit, owner, animOf({ act: 'idle', task: 'idle', carry: 0, carryKind: null }, this.units[unit]), baseFace(unit), 0)
  }

  /** Budova sama v prázdné krajině, tak ji ukazují panely. Zeď je tu jako kus řady. */
  building(kind: BuildingKind, owner: number): Look {
    const map: GameMap = { size: 0, biome: 'temperate', tiles: [], starts: [] }
    const wall = isWall(kind) ? (x: number, y: number): boolean => !y && Math.abs(x) === 1 : (): boolean => false
    return buildingLook(this, { kind, x: 0, y: 1, radius: BUILDINGS[kind].radius, owner }, { map, wall: (x, y) => wall(x, y - 1), passing: () => false })
  }

  /** Snímek podle jména, u jednotek a budov s číslem hráče: `militia_2_walk_0_1`, `house_0_franks`. Neznámé jméno je jen stín. */
  get(name: string): Piece {
    const known = this.pieces.get(name)
    if (known) return known
    const [whole, strip] = name.split('|')
    const { atlas, source, frame, player } = this.find(whole) ?? {}
    if (!atlas || !source || !frame) return this.shadow
    const [x, y, w, h, ax, ay] = strip ? stripOf(atlas.frames[frame], Number(strip), atlas.resolution) : atlas.frames[frame]
    const options = { source, frame: new Rectangle(x, y, w, h) }
    const piece = {
      texture: atlas.team && player !== undefined ? new TeamTexture(options, this.colors[player] ?? (player === WILD ? WILD_COLOR : 0x808080)) : new Texture(options),
      anchorX: ax / w,
      anchorY: ay / h,
      scale: 1 / atlas.resolution,
      top: ay / atlas.resolution,
    }
    this.pieces.set(name, piece)
    return piece
  }

  private find(name: string): { atlas: Atlas; source: ImageSource; frame: string; player?: number } | null {
    const team = this.frames.has(name) ? null : teamFrame(name)
    const frame = team?.frame ?? name
    const sheet = this.frames.get(frame)
    return sheet ? { atlas: sheet.atlas, source: sheet.source, frame, player: team?.player } : null
  }

  /** Klikací tvar. U jednotek platí pro celou postavu bez ohledu na pózu. */
  mask(name: string): HitMask {
    const frame = this.frames.has(name) ? name : (teamFrame(name)?.frame ?? name)
    return this.frames.get(frame)?.masks.get(frame) ?? SHADOW_MASK
  }

  /** Místa, kde budova hoří nebo se z ní kouří, v px při zoomu 1 vůči kotvě. */
  spots(name: string, what: 'fires' | 'smoke'): readonly (readonly [number, number])[] {
    const found = this.find(name)
    return found?.atlas[what]?.[found.frame] ?? []
  }

  /** Jméno obrázku do panelu, null = jednotka v sadě není. */
  portrait(kind: string, player: number): string | null {
    return portraitOf(this, kind)?.replace('_', `_${player}_`) ?? null
  }
}

const SHADOW_SIZE = [44, 22]
const SHADOW_MASK: HitMask = {
  cell: 11,
  cols: 4,
  rows: 4,
  left: -22,
  top: -33,
  solid: new Uint8Array(16).fill(1),
  bounds: { x0: -22, y0: -33, x1: 22, y1: 11 },
}

/** Měkký ovál místo jednotky, jejíž obrázek ještě nedorazil. */
function shadowPiece(): Piece {
  const [w, h] = SHADOW_SIZE
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = w
  const ctx = canvas.getContext('2d')!
  ctx.scale(1, h / w)
  const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2)
  g.addColorStop(0, 'rgba(20,24,12,0.6)')
  g.addColorStop(1, 'rgba(20,24,12,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, w)
  return { texture: Texture.from(canvas, true), anchorX: 0.5, anchorY: h / 2 / w, scale: 1, top: 40 }
}
