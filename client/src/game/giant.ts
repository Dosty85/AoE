import { TILE_W } from '@shared/constants'
import { UNITS } from '@shared/data/units'
import type { SeenEvent } from '@shared/sim/nature'
import type { Entity, GameState } from '@shared/sim/state'
import { GameMap, tileAt } from '@shared/types'
import { Container, Graphics, Sprite } from 'pixi.js'
import { Rect } from '../render/fauna'
import { depth, tileToWorld, worldToGrid } from '../render/iso'
import { calm } from '../render/life'
import { atlasFor } from '../render/looks'
import { hash } from '../render/scatter'
import { Scene } from '../render/scene'
import { Sprites } from '../render/sprites'
import { ahead, omenShake, thud } from '../render/tremor'
import { skyEvents } from '../render/weather'
import { EntityLayer } from './entities'
import { showSprite } from './spriteKit'

const HALF = 0.5 // krok i rána dopadají v půlce, krok ještě jednou na začátku cyklu
const SWAY = { omen: 5, step: 2.5, blow: 8 } // px, o kolik se obraz nejvýš pohne
const BLAST = UNITS.giant.attack!.blast! * TILE_W * Math.SQRT1_2 // vodorovný poloměr rány v px
const REACHES = 95 // px před ním dopadne zbraň
const DUST = 0.7 // s, než se prach po ráně usadí
const SEA = 0x1c507c // stejná jako hluboká voda, viz render/ground.ts
const SPLASHES = 7
const SPLASH_TIME = 0.8 // s
const EARTH = 0xcdb98c

/** Co patří k obrovi kromě něj samého: třesení země, prach po ráně a voda kolem kotníků. */
export class GiantLayer {
  private dust = new Graphics()
  private water = new Container()
  private splashes = Array.from({ length: SPLASHES }, () => new Sprite())
  private act: Entity['act'] | null = null
  private since = 0 // jak dlouho dělá totéž, stejně běží i jeho animace
  private time = 0
  private still = calm()

  constructor(
    private scene: Scene,
    private art: Sprites,
    private entities: EntityLayer,
    private map: GameMap,
  ) {
    scene.decals.addChild(this.dust)
    const deep = new Graphics()
    for (const r of [66, 60, 54, 48]) deep.ellipse(0, 5, r, r * 0.4).fill({ color: SEA, alpha: 0.42 })
    this.water.addChild(deep, ...this.splashes)
    scene.objects.addChild(this.water)
  }

  update(state: GameState, dt: number, view: Rect): void {
    this.time += dt
    this.dust.clear()
    this.water.visible = false
    const events = skyEvents(state)
    if (events.some((e) => e.kind === 'giant')) this.art.need(['giant']) // ohlásí se půl minuty předem, to stihne dorazit
    this.warn(events, state.tick)
    let sway = SWAY.omen * omenShake(events, state.tick)
    const e = state.entities.find((o) => o.kind === 'giant')
    if (e) sway = Math.max(sway, this.follow(e, dt, view))
    else this.act = null
    this.shake(sway)
  }

  /** Otřes od jeho kroků a ran v px. */
  private follow(e: Entity, dt: number, view: Rect): number {
    this.since = e.act === this.act ? this.since + dt : 0
    this.act = e.act
    const s = this.entities.spriteOf(e.id)
    const look = atlasFor(this.art, 'giant')
    if (!s || !look) return 0
    if (tileAt(this.map, Math.round(e.x), Math.round(e.y))?.terrain === 'water') this.wade(e, s.x, s.y)
    const { walk, fight } = this.art.units[look]
    const eye = worldToGrid((view.x0 + view.x1) / 2, (view.y0 + view.y1) / 2)
    const far = Math.hypot(eye.gx - e.x, eye.gy - e.y)
    if (e.act === 'walk') return SWAY.step * thud(this.since % (walk.time * HALF), far)
    if (e.act !== 'fight') return 0
    const after = (this.since % fight.time) - fight.time * HALF
    if (after >= 0 && after < DUST) {
      const { x, y } = ahead(e.face, REACHES)
      this.ring(s.x + x, s.y + y, BLAST, after / DUST)
    }
    return SWAY.blow * thud(after, far)
  }

  /** Tam, odkud přijde, se s každým zaduněním rozběhne po zemi kruh. Kdo místo nezná, nedostal ho ani ze serveru. */
  private warn(events: readonly SeenEvent[], tick: number): void {
    const ev = events.find((e) => e.kind === 'giant')
    if (!ev?.at || tick >= ev.on) return
    const { x, y } = tileToWorld(ev.at.x, ev.at.y)
    const shake = omenShake(events, tick)
    if (shake) this.ring(x, y, ev.radius! * TILE_W * Math.SQRT1_2, 1 - Math.sqrt(shake))
  }

  /** Kruh prachu, který se za `k` 0–1 rozběhne po zemi až na poloměr `far` a usadí se. */
  private ring(x: number, y: number, far: number, k: number): void {
    const r = far * (this.still ? 1 : 0.35 + 0.65 * Math.sqrt(k))
    this.dust.ellipse(x, y, r, r / 2).fill({ color: EARTH, alpha: 0.22 * (1 - k) })
    for (const [part, width] of [[1, 6], [0.72, 3]]) this.dust.ellipse(x, y, r * part, (r * part) / 2).stroke({ width, color: EARTH, alpha: 0.8 * (1 - k) })
  }

  /** Stojí po kotníky ve vodě: hladina přes chodidla a kolem nohou to cáká. */
  private wade(e: Entity, x: number, y: number): void {
    this.water.visible = true
    this.water.position.set(x, y)
    this.water.zIndex = depth(e.x, e.y) * 100 + 11 // přes něj
    for (const [i, s] of this.splashes.entries()) {
      const age = (this.still ? 0 : this.time) / SPLASH_TIME + i / SPLASHES
      const turn = Math.floor(age)
      const k = age - turn
      showSprite(this.art, s, `splash_${Math.floor(k * 4)}`)
      s.scale.set(this.art.get('splash_0').scale * 2.4)
      const a = hash(i, turn, 95) * 2 * Math.PI
      s.position.set(Math.cos(a) * 40, 4 + Math.sin(a) * 17)
      s.alpha = 1 - k
    }
  }

  /** Hýbe jen obrazem, ne kamerou, takže klikání ani okraje mapy nepozná. Kdo má omezené animace, tomu se netřese nic. */
  private shake(px: number): void {
    const { world } = this.scene
    const by = this.still ? 0 : px / world.scale.x
    world.pivot.set(by * Math.sin(this.time * 61), by * Math.sin(this.time * 83 + 1))
  }

  destroy(): void {
    this.scene.world.pivot.set(0, 0)
  }
}
