import { godOf } from '@shared/sim/legends/altar'
import { teamColor } from '../palette'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { SimDriver } from './driver'
import { GameView } from './view'

export interface SessionEvents {
  over(): void
  out(): void // já už prohrál, ostatní hrají dál
  leave(): void
  civs(closed: () => void): void // otevře přehled národů
  news(text: string): void // zpráva hry do rozhovoru
}

/** Jedna odehraná hra na obrazovce, od načtení po úklid. */
export class GameSession {
  private art: Sprites | null = null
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
    const { players, nature, mapType } = settings
    const art = await Sprites.load({ biome: state.map.biome, civs: players.map((p) => p.civ), nature, god: godOf(mapType) }, players.map((p) => teamColor(p.color)))
    if (this.ended) return art.close()
    this.art = art
    const scene = await Scene.create(this.mount)
    if (this.ended) return scene.dispose()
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
    this.art?.close()
  }
}
