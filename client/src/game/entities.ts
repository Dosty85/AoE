import { Container, Sprite } from 'pixi.js'
import { UNITS } from '@shared/data/units'
import { Entity, footprintTiles, isUnit, Vec } from '@shared/sim/state'
import { isDown, isMerchant } from '@shared/sim/wild'
import { GameMap } from '@shared/types'
import { frameAt, unitFrame } from '../render/frames'
import { FogLevels, tintOf } from '../render/fogLevels'
import { Ground } from '../render/ground'
import { depth, tileToWorld, worldToGrid } from '../render/iso'
import { calm } from '../render/life'
import { animOf, Around, drawnAs, Look, lookOf, opensFor, rubbleOf, SHADOW, Site, spin, wallTiles } from '../render/looks'
import { Motion, isFlung, tilesOf } from '../render/motion'
import { Sprites } from '../render/sprites'
import { Undergrowth } from '../render/undergrowth'
import { makeSprite, showSprite } from './spriteKit'

/** Kdo po odhození leží. Loď a stroj zůstanou, jak jsou, jejich pád je vrak. */
const falls = (e: Entity): boolean => isUnit(e.kind) && isDown(e) && !UNITS[e.kind].classes.some((c) => c === 'ship' || c === 'siege')

interface EntityView {
  sprite: Sprite
  extra: Sprite[] // další dílky zdi a jejich stíny, lopatky mlýna
  look: Look | null // jen u budov
  motion: Motion
  act: Entity['act'] | 'die'
  since: number // jak dlouho dělá totéž
  hp: number
  hurt: number // jak dlouho je to od poslední rány
  last: Entity
  x: number // kde byl v minulém snímku, v dlaždicích
  y: number
  down: number // jak dlouho leží
}

interface Remains {
  sprite: Sprite
  name: (t: number) => string
  age: number
  stay: number
}

/** Sprity jednotek a budov a to, co po nich zbude. */
export class EntityLayer {
  private views = new Map<number, EntityView>()
  private remains: Remains[] = []
  private entities: Entity[] = []
  private walls = new Set<string>()
  private time = 0
  private still = calm()
  readonly around: Around

  constructor(
    private art: Sprites,
    private ground: Ground,
    private objects: Container,
    private litter: Container,
    private undergrowth: Undergrowth,
    map: GameMap,
    private fog: FogLevels,
  ) {
    this.around = {
      map,
      wall: (gx, gy) => this.walls.has(`${gx},${gy}`),
      passing: (gate) => this.entities.some((e) => opensFor(map, gate, e)),
    }
  }

  /** Kde je entita právě nakreslená. */
  spriteOf(id: number): Sprite | undefined {
    return this.views.get(id)?.sprite
  }

  /** Všechny dílky budov, které stojí nad zemí. */
  eachBuilding(fn: (s: Sprite) => void): void {
    for (const { look, sprite, extra } of this.views.values()) {
      if (!look || look.flat) continue
      fn(sprite)
      for (let i = 0; i < look.parts.length - 1; i++) fn(extra[i])
    }
  }

  /** Obrázek, podle kterého se do entity kliká a měří její výška. */
  baseOf(e: Entity): string {
    return isUnit(e.kind) ? this.art.unitBase(e.kind, e.owner, e.id) : (this.views.get(e.id)?.look?.base ?? SHADOW)
  }

  update(entities: Entity[], dt: number): void {
    this.entities = entities
    this.time += dt
    this.walls = wallTiles(entities)
    const alive = new Set<number>()
    for (const e of entities) {
      alive.add(e.id)
      this.sync(e, this.views.get(e.id) ?? this.add(e), dt)
      if (e.queue.length) this.art.need(e.queue.map((q) => q.kind))
    }
    for (const [id, v] of this.views) {
      if (alive.has(id)) continue
      // kdo zmizel živý, ten se schoval nebo odešel do mlhy
      if (v.last.hp > 0) for (const s of [v.sprite, ...v.extra]) s.destroy()
      else this.leaveRemains(v)
      this.views.delete(id)
    }
  }

  updateRemains(dt: number): void {
    this.remains = this.remains.filter((r) => {
      r.age += dt
      showSprite(this.art, r.sprite, r.name(r.age))
      r.sprite.alpha = Math.min(1, (r.stay - r.age) / 2)
      if (r.age < r.stay) return true
      r.sprite.destroy()
      return false
    })
  }

  /** Jednotky animuje činnost ze simulace. */
  private unitSprite(e: Entity, act: EntityView['act'], since: number, hurt: number, down: number): string {
    const unit = drawnAs(this.art, e.kind, e.id)
    if (!unit) return SHADOW
    const { hit, die } = this.art.units[unit]
    if (die && down > 0) return unitFrame(unit, e.owner, 'die', e.face, frameAt(Math.min(down, e.stun), die.frames, die.time, true)) // padne a zase vstane
    if (hit && act !== 'die' && hurt < hit.time) return unitFrame(unit, e.owner, 'hit', e.face, frameAt(hurt, hit.frames, hit.time, true))
    const anim = act === 'die' ? (this.art.units[unit].die ? 'die' : 'idle') : animOf(e, this.art.units[unit])
    const a = this.art.units[unit][anim]
    return unitFrame(unit, e.owner, anim, e.face, frameAt(since, a.frames, a.time, a.once))
  }

  private add(e: Entity): EntityView {
    const w = tileToWorld(e.x, e.y)
    const sprite = new Sprite()
    this.objects.addChild(sprite)
    // posun začátku, ať skupina nepochoduje jako jeden muž
    const v = { sprite, extra: [], look: null, motion: new Motion(w.x, w.y), act: e.act, since: (e.id * 0.37) % 1, hp: e.hp, hurt: Infinity, last: e, x: e.x, y: e.y, down: 0 }
    this.views.set(e.id, v)
    if (isUnit(e.kind)) this.art.need([e.kind], e.id)
    else {
      for (const { x, y, radius } of e.axis ? footprintTiles(e).map((t) => ({ ...t, radius: 0 })) : [e]) {
        this.ground.tread(Math.round(x), Math.round(y), radius)
        this.undergrowth.clear(Math.round(x), Math.round(y), radius)
      }
    }
    return v
  }

  private sync(e: Entity, v: EntityView, dt: number): void {
    v.last = e
    if (!isUnit(e.kind)) return this.syncBuilding(e, v)
    const w = tileToWorld(e.x, e.y)
    if (!this.still && isFlung(e, v)) v.motion.fly(w.x, w.y)
    else v.motion.to(w.x, w.y)
    v.x = e.x
    v.y = e.y
    const at = v.motion.advance(dt)
    const { x, y } = v.sprite.position
    // kdo tahá meč, opírá se do něj
    const strain = e.act === 'pull' && !this.still ? Math.sin(this.time * 9) * 2.5 : 0
    v.sprite.position.set(at.x + strain, at.y)
    const over = v.motion.flying ? worldToGrid(v.motion.ground.x, v.motion.ground.y) : { gx: e.x, gy: e.y }
    v.sprite.zIndex = depth(over.gx, over.gy) * 100 + 10
    // kupec se cestou loudá, nohy i kola mu jdou podle toho, kolik opravdu ujel
    v.since += isMerchant(e) && e.act === 'walk' ? tilesOf(at.x - x, at.y - y) / UNITS.merchant.speed : dt
    v.down = falls(e) ? v.down + dt : 0
    v.hurt = e.hp < v.hp ? 0 : v.hurt + dt
    v.hp = e.hp
    const act = e.hp <= 0 ? 'die' : e.act // zabité zvíře zůstává ležet
    if (v.act !== act) {
      v.act = act
      v.since = 0
    }
    showSprite(this.art, v.sprite, this.unitSprite(e, act, v.since, v.hurt, v.down))
  }

  private syncBuilding(e: Entity, v: EntityView): void {
    const look = (v.look = lookOf(this.art, e as Site & Entity, this.around))
    const light = this.fog.on ? this.fog.lightOn(e) : 1
    const tint = tintOf(light)
    const tiles: Vec[] = e.axis ? [e, ...footprintTiles(e).filter((t) => t.x !== e.x || t.y !== e.y)] : []
    const layers = [...look.parts, ...look.shades]
    while (v.extra.length < layers.length - 1) v.extra.push(this.objects.addChild(new Sprite()))
    while (v.extra.length > layers.length - 1) v.extra.pop()!.destroy()
    layers.forEach((name, i) => {
      const s = i ? v.extra[i - 1] : v.sprite
      const tile = tiles[i] ?? e
      const at = name.includes('|') ? tileToWorld(e.x, e.y) : tileToWorld(tile.x, tile.y)
      s.position.set(at.x, at.y)
      s.zIndex = buildingOrder(tile, look) + i * 0.001 - (i < look.parts.length ? 0 : UNDER)
      s.tint = tint
      // na zapamatovaném mlýně se lopatky netočí
      showSprite(this.art, s, name.includes('_sails_') ? spin(name, this.still || !light ? 0 : this.time + e.id * 0.7) : name)
    })
  }

  /** Padlá jednotka se skácí a zmizí, po budově zbudou trosky. */
  private leaveRemains({ sprite, extra, last, act }: EntityView): void {
    const { x, y } = sprite
    for (const s of [sprite, ...extra]) s.destroy()
    if (act === 'die') return // dojedené zvíře už leželo
    const unit = isUnit(last.kind) ? drawnAs(this.art, last.kind, last.id) : null
    if (isUnit(last.kind) && !unit) return
    const name = (t: number): string => {
      if (!unit) return rubbleOf(this.art, last.axis ? 0 : last.radius)
      const a = this.art.units[unit].die
      return a ? unitFrame(unit, last.owner, 'die', last.face, frameAt(t, a.frames, a.time, true)) : SHADOW
    }
    for (const at of last.axis ? footprintTiles(last).map((t) => tileToWorld(t.x, t.y)) : [{ x, y }]) {
      const s = makeSprite(this.art, name(0), at.x, at.y)
      if (last.kind === 'giant') {
        // padlý obr je větší než keř i kámen pod ním, na zemi mezi troskami by ho nebylo vidět
        s.zIndex = depth(last.x, last.y) * 100 + 9
        this.objects.addChild(s)
      } else this.litter.addChild(s)
      this.remains.push({ sprite: s, name, age: 0, stay: unit ? 6 : 25 })
    }
  }
}

const UNDER = 1e5 // o kolik níž je to, co leží na zemi

/** Pořadí kreslení budovy. Pole leží pode vším, dílky zdi ve stejné hloubce jdou zleva doprava. */
export const buildingOrder = (e: Pick<Entity, 'x' | 'y'>, look: Look): number =>
  depth(e.x, e.y) * 100 + 5 + (e.x - e.y) * 0.01 - (look.flat ? UNDER * 2 : 0)
