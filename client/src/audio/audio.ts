import { fogLook } from '@shared/sim/nature/fog'
import { isExplored } from '@shared/sim/sight'
import type { Entity, GameState } from '@shared/sim/state'
import type { Command } from '@shared/sim/step'
import type { SimDriver } from '../game/driver'
import type { Manifest } from '../render/frames'
import { tileToWorld, worldToTile } from '../render/iso'
import { galeAt } from '../render/tornado'
import { clear, skyEvents, weatherOf } from '../render/weather'
import { settings, volumes } from '../settings'
import { Ambience, LOUD } from './ambience'
import type { SoundName } from './bank'
import { Moment, SoundEvent, capture, soundEvents } from './events'
import { Jukebox } from './jukebox'
import { Library, Playing, lengthOf, tapeOf } from './library'
import { MIX, isAlert, steady } from './mix'
import { Mixer } from './mixer'
import { orderSound, selectSound } from './orders'
import { Rhythm } from './rhythm'
import { Ear, Place, hear, waterNear } from './spatial'
import { Voices } from './voices'
import { Wildlife } from './wildlife'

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

const PATIENCE = { news: 3, world: 0.4 } // s, jak dlouho smí zvuk čekat na stažení svého pásu
const DIN = { from: 6, full: 30 } // kolik slyšitelných bojujících začne a naplní vřavu
const LISTEN = 0.25 // s, jak často se přepočítá vřava
const HERE: Place = { gain: 1, pan: 0, dull: 0 }

/**
 * Zvuk hry. Použití:
 * - `audio.play('chat')` přehraje zvuk všude stejně, `audio.play('sword', { x, y })` na místě mapy (v dlaždicích).
 *   Jména jsou v bank.ts, hlasitosti a limity v mix.ts. Před prvním kliknutím hráče se nic nepřehraje.
 * - `audio.attach({ driver, scene, units, selected })` napojí zápas: události, práci, boj, výběr, rozkazy i krajinu
 *   si pak zvuk hlídá sám. Vrací funkci pro odpojení, další attach předchozí zápas odpojí.
 * - Zprávy ze `state.news` se ozvou samy podle tabulky v news.ts, včetně diplomacie.
 * - Kliknutí na jakýkoli <button> cvakne samo, s aria-disabled="true" zazní odmítnutí.
 * - Hudba hraje od prvního kliknutí v menu i v zápase, seznam skladeb je v playlist.ts.
 * - Hlasitost řídí settings.ts, změna platí hned.
 */
class GameAudio {
  private ctx: AudioContext | null = null
  private mixer: Mixer | null = null
  private aside: { ctx: AudioContext; mixer: Mixer; until: number } | null = null
  private library = new Library()
  private music: Jukebox | null = null
  private ambience: Ambience | null = null
  private voices = new Voices()
  private playing = new Map<number, Playing & { from: number }>()
  private log: SoundName[] = []
  private game: Listened | null = null
  private detach: (() => void) | null = null
  private battle = 0
  private weather = clear()

  constructor() {
    void this.library.load('zaklad').catch(() => {})
    for (const ev of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(ev, this.wake, true)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void this.ctx?.suspend()
      else void this.ctx?.resume()
      this.tune()
    })
    document.addEventListener(
      'click',
      (e) => {
        const b = e.target instanceof Element ? e.target.closest('button') : null
        if (b) this.play(b.getAttribute('aria-disabled') === 'true' ? 'denied' : 'click')
      },
      true,
    )
    settings.subscribe((s) => {
      this.mixer?.apply(s)
      this.aside?.mixer.apply(s)
      this.standby()
      this.tune()
    })
  }

  play(name: SoundName, at?: { x: number; y: number }): void {
    if (name === 'chat' && document.hidden && settings.get().chatHidden) return this.playAside(name)
    if (!this.mixer || this.ctx?.state !== 'running') return
    const place = this.placeOf(at)
    if (this.library.has(name)) return this.start(name, place)
    // vzácný zvuk se stáhne teď, a když to netrvá dlouho, ještě zazní
    const asked = this.ctx.currentTime
    const patience = MIX[name].group === 'alert' ? PATIENCE.news : PATIENCE.world
    const late = (): void => {
      if (this.ctx?.state === 'running' && this.ctx.currentTime - asked < patience) this.start(name, place)
    }
    this.library.load(tapeOf(name)).then(late, () => {})
  }

  attach(game: Listened): () => void {
    this.detach?.()
    this.game = game
    const { driver, scene } = game
    const rhythm = new Rhythm(game.units)
    const wildlife = new Wildlife()
    const send = driver.command
    driver.command = (c: Command) => {
      const name = orderSound(c, driver.state.entities)
      if (name) this.play(name)
      send.call(driver, c)
    }

    let prev: Moment | null = null
    let tick = -1
    let last = performance.now()
    let since = 0
    let chosen = new Set<number>()
    const update = (): void => {
      const now = performance.now()
      const dt = (now - last) / 1000
      last = now
      const { state, me } = driver
      const fresh = [...game.selected].some((id) => !chosen.has(id))
      if (fresh || chosen.size !== game.selected.size) chosen = new Set(game.selected)
      const heard: SoundEvent[] = state.over ? [] : rhythm.advance(state, dt)
      if (state.tick !== tick) {
        const next = capture(state, me)
        // po návratu do okna se minulost nedohání
        if (prev && !prev.over && dt < 1) heard.push(...soundEvents(prev, next, me))
        prev = next
        tick = state.tick
      }
      since += dt
      if (since >= LISTEN) {
        this.battle = state.over ? 0 : this.uproar(state)
        since = 0
      }
      if (this.ctx?.state !== 'running') return
      if (fresh) {
        const s = selectSound(state.entities.filter((e: Entity) => chosen.has(e.id)))
        if (s) this.play(s)
      }
      // za okrajem obrazovky zvuk ztrácí výšky, zvíře tam hráč nevidí
      const call = !state.over && this.battle <= LOUD ? wildlife.advance(state, dt, (e) => !this.placeOf(e).dull) : null
      if (call) heard.push(call)
      this.playAll(heard)
      this.air(game)
    }
    scene.app.ticker.add(update)
    // zvuky boje a krajiny se stáhnou na pozadí, na začátku zápasu ještě nejsou potřeba
    void this.library.load('krajina').then(() => this.begin(), () => {})
    for (const tape of ['boj', 'zver', 'rozkazy'] as const) void this.library.load(tape).catch(() => {})
    if ((driver.settings.nature ?? 'off') !== 'off' || driver.settings.legends) void this.library.load('priroda').catch(() => {})
    this.begin()

    const detach = (): void => {
      scene.app.ticker.remove(update)
      driver.command = send
      this.ambience?.stop()
      this.ambience = this.game = this.detach = null
      this.battle = 0
      this.tune()
    }
    this.detach = detach
    return detach
  }

  /** Stav pro ladění a testy v prohlížeči. `log` = co naposledy zaznělo. */
  debug(): { state: string; voices: number; ready: boolean; music: string; battle: number; log: readonly SoundName[] } {
    return { state: this.ctx?.state ?? 'none', voices: this.playing.size, ready: this.library.has('click'), music: this.music?.track ?? '', battle: this.battle, log: this.log }
  }

  /** Prohlížeč pustí zvuk až po prvním kliknutí nebo klávese. */
  private wake = (): void => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.mixer = new Mixer(this.ctx)
      this.mixer.apply(settings.get())
      this.begin()
    }
    // iOS umí zvuk uspat i později, proto posluchače zůstávají
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume()
    this.standby()
    this.tune()
  }

  private standby(): void {
    if (!settings.get().chatHidden || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return
    if (!this.aside) {
      const ctx = new AudioContext()
      this.aside = { ctx, mixer: new Mixer(ctx), until: 0 }
      this.aside.mixer.apply(settings.get())
    }
    if (this.aside.ctx.state !== 'running') void this.aside.ctx.resume()
  }

  private playAside(name: SoundName): void {
    const { aside } = this
    if (!aside || aside.ctx.state !== 'running' || !this.library.has(name) || aside.ctx.currentTime < aside.until) return
    const when = aside.ctx.currentTime + 0.3
    this.library.play(name, aside.mixer.buses.alert, { when, gain: MIX[name].vol })
    aside.until = when + lengthOf(name)
    this.log = [...this.log.slice(-199), name]
  }

  /** Krajina začne, jakmile je pás, zvukový výstup i zápas. */
  private begin(): void {
    if (!this.mixer || !this.game || this.ambience || !this.library.has('wind')) return
    const { ambient, effects } = this.mixer.buses
    this.ambience = new Ambience(this.library, ambient, effects, this.game.driver.state.map.biome)
  }

  private ear({ scene }: Listened): Ear {
    const { screen } = scene.app
    const zoom = scene.world.scale.x
    const [halfW, halfH] = [screen.width / 2 / zoom, screen.height / 2 / zoom]
    return { x: halfW - scene.world.x / zoom, y: halfH - scene.world.y / zoom, halfW, halfH, zoom }
  }

  private placeOf(at?: { x?: number; y?: number }): Place {
    if (at?.x === undefined || at.y === undefined || !this.game) return HERE
    const w = tileToWorld(at.x, at.y)
    return hear(this.ear(this.game), w.x, w.y)
  }

  /** Co je důležité a blízko, si vezme hlas jako první. */
  private playAll(events: SoundEvent[]): void {
    const weight = (e: SoundEvent): number => MIX[e.name].prio + this.placeOf(e).gain
    const sorted = events.length > 1 ? events.map((e) => ({ e, w: weight(e) })).sort((a, b) => b.w - a.w).map(({ e }) => e) : events
    for (const e of sorted) this.play(e.name, e.x === undefined || e.y === undefined ? undefined : { x: e.x, y: e.y })
  }

  /** Jak velká bitva je u kamery slyšet, 0–1. */
  private uproar(s: GameState): number {
    let near = 0
    for (const e of s.entities) if (e.act === 'fight') near += this.placeOf(e).gain
    return Math.max(0, Math.min(1, (near - DIN.from) / (DIN.full - DIN.from)))
  }

  private air(game: Listened): void {
    this.tune()
    if (!this.ambience || !this.mixer) return
    const ear = this.ear(game)
    const t = worldToTile(ear.x, ear.y)
    const { state, me, settings: match } = game.driver
    const [events, here] = [skyEvents(state), { x: t.gx, y: t.gy }]
    const { rain, sand } = weatherOf(events, state.tick, here, this.weather, fogLook(match.mapType))
    const gale = Math.max(sand, galeAt(events, state.tick, here))
    // moře pod černou mapou neprozradí ani šumění
    const bird = this.ambience.update(isExplored(state, me, t.gx, t.gy) ? waterNear(state.map, t.gx, t.gy) : 0, this.battle, rain, gale)
    if (bird) this.start(bird, { gain: 0.4 + Math.random() * 0.6, pan: Math.random() * 1.6 - 0.8, dull: 0 }, this.mixer.buses.ambient)
  }

  /** Pustí nebo zastaví hudbu podle nastavení. Po konci zápasu mlčí, dokud hráč neodejde do menu. */
  private tune(): void {
    if (!this.ctx || !this.mixer) return
    const { master, music } = volumes(settings.get())
    const on = master > 0 && music > 0 && !document.hidden && !this.game?.driver.state.over
    if (on) this.music ??= new Jukebox(this.ctx, this.mixer.buses.music)
    this.music?.set(on)
  }

  private start(name: SoundName, { gain, pan, dull }: Place, to?: AudioNode): void {
    const { ctx, mixer, library } = this
    if (!ctx || !mixer) return
    const loose = !steady(name)
    const rate = loose ? 0.93 + Math.random() * 0.14 : 1
    const voice = this.voices.admit(name, gain, lengthOf(name) / rate, ctx.currentTime)
    if (!voice) return
    const old = voice.evict === undefined ? undefined : this.playing.get(voice.evict)
    if (old) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.005)
      old.source.stop(ctx.currentTime + (old.from >= ctx.currentTime ? 0 : 0.025))
    }
    const from = ctx.currentTime + voice.wait
    const loud = gain * MIX[name].vol * (loose ? voice.soft * (0.85 + Math.random() * 0.3) : 1)
    const v = library.play(name, to ?? (isAlert(name) ? mixer.buses.alert : mixer.buses.effects), { when: from, gain: loud, pan, rate, dull })
    if (MIX[name].group === 'alert') mixer.duck(lengthOf(name))
    this.playing.set(voice.id, { ...v, from })
    this.log = [...this.log.slice(-199), name]
    v.source.onended = () => this.playing.delete(voice.id)
  }
}

export const audio = new GameAudio()
;(window as unknown as { __audio: unknown }).__audio = audio // pro ladění v konzoli, jako __aoe
