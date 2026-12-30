import { rotation, trackUrl } from './playlist'

const LEVEL = 0.6 // skladby jsou nahrané na -16 LUFS, pod zvuky hry patří tišeji
const FADE = 0.4 // s, jak rychle hudba mizí a vrací se
const RETRY = 10e3 // ms, za jak dlouho po chybě zkusit další skladbu

/** Přehrává nahrané skladby jednu za druhou. Soubor se čte průběžně, celý dekódovaný by zabral desítky MB paměti. */
export class Jukebox {
  track = ''
  private el = new Audio()
  private gain: GainNode
  private next = rotation(Math.random)
  private on = false
  private timer = 0

  constructor(ctx: AudioContext, out: AudioNode) {
    this.gain = ctx.createGain()
    this.gain.gain.value = 0
    ctx.createMediaElementSource(this.el).connect(this.gain).connect(out)
    this.el.addEventListener('ended', () => this.skip())
    this.el.addEventListener('error', () => {
      console.warn('Skladba nejde přehrát:', this.track)
      this.track = ''
      if (this.on) this.later(() => this.skip(), RETRY)
    })
  }

  /** Smí se volat pořád dokola. Vypnutá hudba se ztiší, zastaví a potom pokračuje, kde přestala. */
  set(on: boolean): void {
    if (on === this.on) return
    this.on = on
    this.gain.gain.setTargetAtTime(on ? LEVEL : 0, this.gain.context.currentTime, FADE)
    if (!on) return this.later(() => this.el.pause(), FADE * 4000)
    clearTimeout(this.timer)
    if (this.track) this.play()
    else this.skip()
  }

  private skip(): void {
    this.track = this.next()
    this.el.src = trackUrl(this.track)
    this.play()
  }

  private play(): void {
    this.el.play().catch((e: DOMException) => {
      // prohlížeč ještě čeká na kliknutí, zkusí se to s dalším
      if (e.name === 'NotAllowedError') this.on = false
    })
  }

  private later(run: () => void, ms: number): void {
    clearTimeout(this.timer)
    this.timer = window.setTimeout(run, ms)
  }
}
