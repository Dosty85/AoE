import { Biome, PLAYER_COLORS } from '@shared/match'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { SimDriver } from './driver'
import { GameView } from './view'

let loaded: { biome: Biome; art: Promise<Sprites> } | null = null

/** Obrázky pro krajinu. Stahují se jednou, klidně už v místnosti. Po chybě se to příště zkusí znovu. */
export function loadSprites(biome: Biome): Promise<Sprites> {
  if (loaded?.biome === biome) return loaded.art
  loaded?.art.then((old) => old.destroy(), () => {})
  const art = Sprites.load(biome).catch((err) => {
    if (loaded?.art === art) loaded = null
    throw err
  })
  loaded = { biome, art }
  return art
}

export interface SessionEvents {
  over(): void
  out(): void // já už prohrál, ostatní hrají dál
  leave(): void
  news(text: string): void // zpráva hry do rozhovoru
}

/** Jedna odehraná hra na obrazovce, od načtení po úklid. */
export class GameSession {
  private scene: Scene | null = null
  private view: GameView | null = null
  private ended = false

  constructor(
    readonly driver: SimDriver,
    private mount: HTMLElement,
    private on: SessionEvents,
  ) {}

  async start(): Promise<void> {
    const { state, settings, me } = this.driver
    const art = await loadSprites(state.map.biome)
    const scene = await Scene.create(this.mount)
    if (this.ended) return scene.dispose()
    art.paint(settings.players.map((p) => PLAYER_COLORS[p.color]))
    this.scene = scene
    this.view = new GameView(scene, art, this.driver, this.on)
    const { ticker } = scene.app
    let out = false
    const watch = () => {
      if (state.over) {
        ticker.remove(watch)
        this.on.over()
      } else if (!out && state.players[me]?.out) {
        out = true
        this.on.out()
      }
    }
    ticker.add(watch)
  }

  dispose(): void {
    this.ended = true
    this.view?.dispose()
    this.scene?.dispose()
  }
}
