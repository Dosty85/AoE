import './guide.css'
import { GuideView } from '../guide/guide'
import { el, setText } from './dom'

/** Panel průvodce vpravo nahoře: cíl, jak na něj, a pod ním občas rada. Jen kreslí. */
export class GuidePanel {
  readonly root = el('aside', 'guide')
  folded = false
  private step = el('span', 'guide-step')
  private title = el('h3')
  private text = el('p')
  private state = el('p', 'guide-state')
  private tip = el('p', 'guide-tip')
  private bar = el('b')
  private fold = el('button', 'plate')

  constructor(off: () => void) {
    const close = el('button', 'plate', '×')
    close.title = 'Vypnout průvodce'
    close.setAttribute('aria-label', close.title)
    close.onclick = off
    this.fold.onclick = () => this.setFolded(!this.folded)
    this.title.setAttribute('aria-live', 'polite')
    this.root.setAttribute('aria-label', 'Průvodce')
    const head = el('div', 'guide-head', this.step, this.title, this.fold, close)
    this.root.append(head, el('i', 'guide-bar', this.bar), this.text, this.state, this.tip)
    this.setFolded(false)
  }

  show(goal: GuideView | null, tip: string | null): void {
    this.root.hidden = !goal
    if (!goal) return
    this.root.classList.toggle('done', goal.done)
    setText(this.step, goal.done ? '✓' : `${goal.step}/${goal.total}`)
    setText(this.title, goal.title)
    setText(this.text, goal.text)
    const state = [goal.progress, goal.lack].filter(Boolean).join('. ')
    setText(this.state, goal.done ? 'Hotovo!' : state)
    this.state.hidden = !goal.done && !state
    setText(this.tip, tip ?? '')
    this.tip.hidden = !tip
    this.bar.style.width = `${((goal.step - (goal.done ? 0 : 1)) / goal.total) * 100}%`
  }

  private setFolded(on: boolean): void {
    this.folded = on
    this.root.classList.toggle('folded', on)
    setText(this.fold, on ? '+' : '−')
    this.fold.title = on ? 'Rozbalit průvodce' : 'Sbalit průvodce'
    this.fold.setAttribute('aria-label', this.fold.title)
    this.fold.setAttribute('aria-expanded', String(!on))
  }
}
