import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { SimDriver } from './driver'
import { GameView } from './view'

let sprites: Promise<Sprites> | null = null

/** Obrázky se stahují jednou, klidně už v místnosti. Po chybě se to příště zkusí znovu. */
export function loadSprites(): Promise<Sprites> {
  sprites ??= Sprites.load().catch((err) => {
    sprites = null
    throw err
  })
  return sprites
}

/** Jedna odehraná hra na obrazovce, od načtení po úklid. */
export class GameSession {
  private scene: Scene | null = null
  private view: GameView | null = null
  private ended = false

  constructor(
    readonly driver: SimDriver,
    private mount: HTMLElement,
    private onOver: () => void,
  ) {}

  async start(): Promise<void> {
    const art = await loadSprites()
    const scene = await Scene.create(this.mount)
    if (this.ended) return scene.dispose()
    this.scene = scene
    this.view = new GameView(scene, art, this.driver)
    const { ticker } = scene.app
    const watch = () => {
      if (!this.driver.state.over) return
      ticker.remove(watch)
      this.onOver()
    }
    ticker.add(watch)
  }

  dispose(): void {
    this.ended = true
    this.view?.dispose()
    this.scene?.dispose()
  }
}
