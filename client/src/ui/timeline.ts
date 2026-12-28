import { SIM_HZ } from '@shared/constants'
import { MatchSettings } from '@shared/match'
import { Summary } from '@shared/sim/score'
import { h, setText } from './elements'
import { playerColor, playerName } from './players'
import { MARKS, METRICS, clock, niceMax } from './summaryModel'

const [W, H] = [860, 190]
const [LEFT, RIGHT, TOP, BOTTOM] = [48, 12, 22, 22]

function svg(tag: string, attrs: Record<string, string | number>, text = ''): SVGElement {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v))
  if (text) e.textContent = text
  return e
}

/** Průběh zápasu: jedna čára na hráče v jeho barvě, nad ní značky událostí. */
export class Timeline {
  readonly root = h('div', 'timeline')
  private plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Průběh zápasu v čase' })
  private readout = h('div', 'timeline-readout')
  private metric = METRICS.length - 1
  private line = svg('line', { y1: TOP, y2: H - BOTTOM, class: 'timeline-cursor', visibility: 'hidden' })
  private seconds: number

  constructor(
    private summary: Summary,
    private settings: MatchSettings,
  ) {
    this.seconds = summary.ticks / SIM_HZ
    const pick = h('div', 'timeline-pick')
    pick.setAttribute('role', 'radiogroup')
    pick.setAttribute('aria-label', 'Co graf ukazuje')
    METRICS.forEach((name, i) => {
      const input = h('input')
      Object.assign(input, { type: 'radio', name: 'timeline', checked: i === this.metric })
      input.onchange = () => {
        this.metric = i
        this.draw()
      }
      pick.append(h('label', 'choice', input, h('span', '', name)))
    })
    const used = new Set(summary.marks.map((m) => m.kind))
    const legend = Object.entries(MARKS).flatMap(([kind, { sign, text }]) => (used.has(kind as keyof typeof MARKS) ? [`${sign} ${text}`] : []))
    this.root.append(h('div', 'timeline-top', pick, h('span', 'note', legend.join('   '))), this.plot as unknown as Node, this.readout)
    this.plot.addEventListener('pointermove', (e) => this.hover(e as PointerEvent))
    this.plot.addEventListener('pointerleave', () => this.readAt(null))
    this.draw()
  }

  private x = (seconds: number): number => LEFT + (seconds / this.seconds) * (W - LEFT - RIGHT)

  /** Hodnoty hráče od začátku do konce zápasu. */
  private values(id: number): number[] {
    return [0, ...this.summary.timeline[id].map((s) => s[this.metric])]
  }

  private draw(): void {
    const { summary, settings } = this
    const all = settings.players.map((_, id) => this.values(id))
    const max = niceMax(Math.max(...all.flat()))
    const y = (v: number): number => H - BOTTOM - (v / max) * (H - TOP - BOTTOM)
    const parts: SVGElement[] = []
    for (const v of [0, max / 2, max]) {
      parts.push(svg('line', { x1: LEFT, x2: W - RIGHT, y1: y(v), y2: y(v), class: 'timeline-grid' }))
      parts.push(svg('text', { x: LEFT - 7, y: y(v) + 4, 'text-anchor': 'end' }, v.toLocaleString('cs')))
    }
    const every = [30, 60, 120, 300, 600, 1200].find((s) => this.seconds / s <= 8) ?? 3600
    for (let t = 0; t <= this.seconds; t += every) parts.push(svg('text', { x: this.x(t), y: H - 5, 'text-anchor': t ? 'middle' : 'start' }, clock(t)))
    all.forEach((values, id) => {
      const d = values.map((v, i) => `${i ? 'L' : 'M'}${this.x(i * summary.every).toFixed(1)} ${y(v).toFixed(1)}`).join('')
      // tmavý podklad oddělí čáry, které jdou přes sebe
      parts.push(svg('path', { d, class: 'timeline-shade' }), svg('path', { d, class: 'timeline-line', stroke: playerColor(settings, id) }))
    })
    for (const m of summary.marks) {
      const mark = svg('text', { x: this.x(m.tick / SIM_HZ), y: TOP - 8, 'text-anchor': 'middle', class: 'timeline-mark', style: `fill: ${playerColor(settings, m.player)}` }, MARKS[m.kind].sign)
      mark.append(svg('title', {}, `${clock(m.tick / SIM_HZ)} ${playerName(settings, m.player)}: ${MARKS[m.kind].text}`))
      parts.push(mark)
    }
    this.plot.replaceChildren(...parts, this.line)
    this.readAt(null)
  }

  private hover(e: PointerEvent): void {
    const r = this.plot.getBoundingClientRect()
    const t = (((e.clientX - r.left) / r.width) * W - LEFT) / (W - LEFT - RIGHT)
    this.readAt(Math.round((Math.min(1, Math.max(0, t)) * this.seconds) / this.summary.every))
  }

  /** Jména s hodnotami pod grafem: samy o sobě legenda, nad grafem čísla z daného okamžiku. */
  private readAt(index: number | null): void {
    const last = this.summary.timeline[0].length
    const i = Math.min(index ?? last, last)
    const items = this.settings.players.map((_, id) => {
      const key = h('i')
      key.style.background = playerColor(this.settings, id)
      return h('span', '', key, playerName(this.settings, id), ' ', h('b', '', this.values(id)[i].toLocaleString('cs')))
    })
    const time = h('span', 'timeline-time')
    setText(time, clock(i * this.summary.every))
    this.readout.replaceChildren(time, ...items)
    this.line.setAttribute('visibility', index === null ? 'hidden' : 'visible')
    const x = String(this.x(i * this.summary.every))
    this.line.setAttribute('x1', x)
    this.line.setAttribute('x2', x)
  }
}
