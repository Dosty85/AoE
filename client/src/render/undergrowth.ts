import { Container, Sprite } from 'pixi.js'
import { GameMap } from '@shared/types'
import { tileToWorld } from './iso'
import { decorFor } from './scatter'
import { Sprites } from './sprites'

/** Tráva, květiny, kapradí a kamení. Leží pod jednotkami a kreslí se samostatně, protože se skoro nemění. */
export class Undergrowth {
  readonly view = new Container({ isRenderGroup: true })
  private tiles = new Map<number, Sprite[]>()

  constructor(
    private map: GameMap,
    art: Sprites,
  ) {
    const all: Sprite[] = []
    map.tiles.forEach((_, idx) => {
      const [gx, gy] = [idx % map.size, Math.floor(idx / map.size)]
      const w = tileToWorld(gx, gy)
      const sprites = decorFor(map, gx, gy).map((d) => {
        const p = art.get(d.name)
        const s = new Sprite({ texture: p.texture, anchor: { x: p.anchorX, y: p.anchorY }, scale: p.scale })
        s.position.set(w.x + d.x, w.y + d.y)
        return s
      })
      if (sprites.length) this.tiles.set(idx, sprites)
      all.push(...sprites)
    })
    all.sort((a, b) => a.y - b.y)
    if (all.length) this.view.addChild(...all)
  }

  /** Pod budovou nic neroste. */
  clear(gx: number, gy: number, radius: number): void {
    for (let y = gy - radius; y <= gy + radius; y++)
      for (let x = gx - radius; x <= gx + radius; x++) {
        const idx = y * this.map.size + x
        for (const s of this.tiles.get(idx) ?? []) s.destroy()
        this.tiles.delete(idx)
      }
  }
}
