import type { Entity } from '@shared/sim/state'
import { isExplored } from '@shared/sim/sight'
import type { Command } from '@shared/sim/step'
import type { SimDriver } from '../game/driver'
import type { Manifest } from '../render/frames'
import { tileToWorld, worldToTile } from '../render/iso'
import { settings, volumes } from '../settings'
import { Ambience } from './ambience'
import type { SoundName } from './bank'
import { Moment, SoundEvent, capture, soundEvents } from './events'
import { MIX } from './mix'
import { Music } from './music'
import { orderSound, selectSound } from './orders'
import { Rhythm } from './rhythm'
import { Ear, hear, waterNear } from './spatial'
import { Tape } from './tape'
import { Voices } from './voices'

const LEVEL = 2.5 // nahrávky mají rezervu pro souběh, tady se dorovná celková hlasitost

/** Co zvuk potřebuje vědět o hře. */
export interface Listened {
  driver: SimDriver
  scene: {
    app: { screen: { width: number; height: number }; ticker: { add(f: () => void): unknown; remove(f: () => void): unknown } }
    world: { x: number; y: number; scale: { x: number } }
  }
  units: Manifest['units']
  selected: ReadonlySet<number>
}

type Bus = 'effects' | 'alert' | 'ambient' | 'music'
const UI: ReadonlySet<SoundName> = new Set(['click', 'denied', 'chat', 'victory', 'defeat', 'horn'])

/** Upozornění mají vlastní hlasitost. */
const ALERTS: ReadonlySet<SoundName> = new Set(['horn', 'chat'])

/**
 * Zvuk hry. Použití:
 * - `audio.play('chat')` přehraje zvuk všude stejně, `audio.play('sword', { x, y })` na místě mapy (v dlaždicích).
 *   Jména jsou v bank.ts, hlasitosti a limity v mix.ts. Před prvním kliknutím hráče se nic nepřehraje.
 * - `audio.attach({ driver, scene, units, selected })` napojí zápas: události, práci, boj, výběr, rozkazy i krajinu
 *   si pak zvuk hlídá sám. Vrací funkci pro odpojení, další attach předchozí zápas odpojí.
 * - Kliknutí na jakýkoli <button> cvakne samo, s aria-disabled="true" zazní odmítnutí.
 * - Hlasitost řídí settings.ts, změna platí hned.
 */
class GameAudio {
  private ctx: AudioContext | null = null
  private tape: Tape | null = null
  private buses: Record<Bus, GainNode> | null = null
  private music: Music | null = null
  private ambience: Ambience | null = null
  private voices = new Voices()
  private playing = new Map<number, { source: AudioBufferSourceNode; gain: GainNode; from: number }>()
  private game: Listened | null = null
  private detach: (() => void) | null = null

  constructor() {
    Tape.load()
      .then((t) => {
        this.tape = t
        this.begin()
      })
      .catch((e) => console.warn('Hra poběží bez zvuku:', e))
    for (const ev of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(ev, this.wake, true)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend()
      else void this.ctx?.resume()
    })
    document.addEventListener(
      'click',
      (e) => {
        const b = e.target instanceof Element ? e.target.closest('button') : null
        if (b) this.play(b.getAttribute('aria-disabled') === 'true' ? 'denied' : 'click')
      },
      true,
    )
    settings.subscribe(() => this.applyVolumes())
  }

  play(name: SoundName, at?: { x: number; y: number }): void {
    if (!this.tape || !this.buses || this.ctx?.state !== 'running') return
    let place = { gain: 1, pan: 0 }
    if (at && this.game) {
      const w = tileToWorld(at.x, at.y)
      place = hear(this.ear(this.game), w.x, w.y)
    }
    this.start(name, ALERTS.has(name) ? this.buses.alert : this.buses.effects, place.gain, place.pan)
  }

  attach(game: Listened): () => void {
    this.detach?.()
    this.game = game
    const { driver, scene } = game
    const rhythm = new Rhythm(game.units)
    const send = driver.command
    driver.command = (c: Command) => {
      const name = orderSound(c)
      if (name) this.play(name)
      send.call(driver, c)
    }

    let prev: Moment | null = null
    let tick = -1
    let last = performance.now()
    let chosen = new Set<number>()
    const update = (): void => {
      const now = performance.now()
      const dt = (now - last) / 1000
      last = now
      const { state, me } = driver
      const fresh = [...game.selected].some((id) => !chosen.has(id))
      if (fresh || chosen.size !== game.selected.size) chosen = new Set(game.selected)
      const heard: SoundEvent[] = rhythm.advance(state, dt)
      if (state.tick !== tick) {
        const next = capture(state, me)
        // po návratu do okna se minulost nedohání
        if (prev && dt < 1) heard.push(...soundEvents(prev, next, me))
        prev = next
        tick = state.tick
      }
      if (this.ctx?.state !== 'running') return
      if (fresh) {
        const s = selectSound(state.entities.filter((e: Entity) => chosen.has(e.id)))
        if (s) this.play(s)
      }
      for (const e of heard) this.play(e.name, e.x === undefined || e.y === undefined ? undefined : { x: e.x, y: e.y })
      this.air(game)
    }
    scene.app.ticker.add(update)
    this.begin()

    const detach = (): void => {
      scene.app.ticker.remove(update)
      driver.command = send
      this.ambience?.stop()
      this.ambience = this.game = this.detach = null
    }
    this.detach = detach
    return detach
  }

  /** Stav pro ladění a testy v prohlížeči. */
  debug(): { state: string; voices: number; ready: boolean } {
    return { state: this.ctx?.state ?? 'none', voices: this.playing.size, ready: this.tape !== null }
  }

  /** Prohlížeč pustí zvuk až po prvním kliknutí nebo klávese. */
  private wake = (): void => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
    if (!this.ctx) {
      this.ctx = new AudioContext()
      const limiter = this.ctx.createDynamicsCompressor()
      limiter.threshold.value = -12
      limiter.ratio.value = 8
      limiter.attack.value = 0.003
      limiter.release.value = 0.2
      limiter.connect(this.ctx.destination)
      const bus = (): GainNode => {
        const g = this.ctx!.createGain()
        g.connect(limiter)
        return g
      }
      this.buses = { effects: bus(), alert: bus(), ambient: bus(), music: bus() }
      this.applyVolumes()
      this.begin()
    }
    // iOS umí zvuk uspat i později, proto posluchače zůstávají
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume()
  }

  /** Krajina a hudba začnou, jakmile je pás, zvukový výstup i zápas. */
  private begin(): void {
    if (!this.tape || !this.buses) return
    this.music ??= new Music(this.tape, this.buses.music)
    if (this.game && !this.ambience) this.ambience = new Ambience(this.tape, this.buses.ambient, this.game.driver.state.map.biome)
  }

  private applyVolumes(): void {
    if (!this.buses || !this.ctx) return
    const now = volumes(settings.get())
    const master = LEVEL * now.master ** 2 // ucho slyší hlasitost zhruba kvadraticky
    for (const k of Object.keys(this.buses) as Bus[]) {
      this.buses[k].gain.setTargetAtTime(master * now[k] ** 2, this.ctx.currentTime, 0.03)
    }
  }

  private ear({ scene }: Listened): Ear {
    const { screen } = scene.app
    const zoom = scene.world.scale.x
    const [halfW, halfH] = [screen.width / 2 / zoom, screen.height / 2 / zoom]
    return { x: halfW - scene.world.x / zoom, y: halfH - scene.world.y / zoom, halfW, halfH, zoom }
  }

  private air(game: Listened): void {
    this.music?.update(volumes(settings.get()).music > 0)
    if (!this.ambience || !this.buses) return
    const ear = this.ear(game)
    const t = worldToTile(ear.x, ear.y)
    const { state, me } = game.driver
    // moře pod černou mapou neprozradí ani šumění
    const bird = this.ambience.update(isExplored(state, me, t.gx, t.gy) ? waterNear(state.map, t.gx, t.gy) : 0)
    if (bird) this.start(bird, this.buses.ambient, 0.4 + Math.random() * 0.6, Math.random() * 1.6 - 0.8)
  }

  private start(name: SoundName, out: AudioNode, gain: number, pan: number): void {
    const { tape, ctx } = this
    if (!tape || !ctx) return
    const rate = UI.has(name) ? 1 : 0.95 + Math.random() * 0.1
    const voice = this.voices.admit(name, gain, tape.length(name) / rate, ctx.currentTime)
    if (!voice) return
    const old = voice.evict === undefined ? undefined : this.playing.get(voice.evict)
    if (old) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.005)
      old.source.stop(ctx.currentTime + (old.from >= ctx.currentTime ? 0 : 0.025))
    }
    const from = ctx.currentTime + voice.wait
    const v = tape.play(name, out, { when: from, gain: gain * MIX[name].vol, pan, rate })
    this.playing.set(voice.id, { ...v, from })
    v.source.onended = () => this.playing.delete(voice.id)
  }
}

export const audio = new GameAudio()
;(window as unknown as { __audio: unknown }).__audio = audio // pro ladění v konzoli, jako __aoe
