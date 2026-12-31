import { GameState } from '@shared/sim/state'
import { StatsMode, settings } from '../settings'
import { Job, census } from './census'
import { el, image, setImage, setText } from './dom'
import { Icons } from './icons'

const MODES: Record<StatsMode, { name: string; next: StatsMode }> = {
  normal: { name: 'Běžná', next: 'military' },
  military: { name: 'Vojenská', next: 'economy' },
  economy: { name: 'Hospodářská', next: 'normal' },
}

export class CensusPanel {
  readonly box = el('div', 'census')
  private img = image()
  readonly button = el('button', 'plate census-mode', this.img)
  private jobs = new Map<number, Job>()

  constructor(private icons: Icons) {
    this.button.type = 'button'
    this.button.onclick = () => settings.set('statsMode', MODES[settings.get().statsMode].next)
    this.box.hidden = true
  }

  update(state: GameState, me: number): void {
    const { statsMode } = settings.get()
    const economy = census(state, me, 'economy', this.jobs)
    const shown = statsMode === 'economy' ? economy : census(state, me, statsMode, this.jobs)
    setText(this.box, shown.map(([label, n]) => `${label}: ${n}`).join('\n'))
    this.box.hidden = !shown.length
    setImage(this.img, this.icons.src(`census:${statsMode}`))
    const title = `Statistiky: ${MODES[statsMode].name}`
    if (this.button.title === title) return
    this.button.title = title
    this.button.setAttribute('aria-label', title)
  }
}
