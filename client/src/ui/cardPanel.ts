import { Cost } from '@shared/constants'
import { CARD_SIZE, CardItem } from '../input/commandCard'
import { KeyLayout, keyLabel, slotKey } from '../input/hotkeys'
import { el, image, setImage, setText } from './dom'
import { Icons } from './icons'

const COSTS = ['wood', 'food', 'gold', 'stone'] as const

interface Slot {
  button: HTMLButtonElement
  img: HTMLImageElement
  key: HTMLElement
}

/** Mřížka příkazů 3 × 5 s nápovědou nad ní. */
export class CardPanel {
  readonly root = el('div', 'card')
  private slots: Slot[] = []
  private card: (CardItem | null)[] = []
  private hovered = -1
  private tip = el('div', 'tip wood')
  private tipKey = ''
  private wasd = false
  private layout: KeyLayout = null

  constructor(
    private icons: Icons,
    run: (index: number, many: boolean) => void,
  ) {
    for (let i = 0; i < CARD_SIZE; i++) {
      const img = image()
      const key = el('kbd')
      const button = el('button', 'plate', img, key)
      button.hidden = true
      button.onclick = (e) => run(i, e.shiftKey)
      const slot = el('div', 'key', button)
      slot.onpointerenter = () => this.hover(i)
      slot.onpointerleave = () => this.hover(-1)
      this.slots.push({ button, img, key })
      this.root.append(slot)
    }
    this.root.append(this.tip)
    this.showTip()
    // rozložení klávesnice prozradí jen některé prohlížeče, jinde zůstanou písmena podle polohy
    const { keyboard } = navigator as { keyboard?: { getLayoutMap?(): Promise<NonNullable<KeyLayout>> } }
    keyboard?.getLayoutMap?.().then(
      (map) => (this.layout = map),
      () => undefined,
    )
  }

  /** `active` je id příkazu, který právě čeká na klik do mapy. */
  update(card: (CardItem | null)[], active: string | null, wasd: boolean): void {
    this.card = card
    this.wasd = wasd
    card.forEach((item, i) => {
      const { button, img, key } = this.slots[i]
      button.hidden = !item
      if (!item) return
      setImage(img, this.icons.src(item.icon))
      setText(key, this.keyOf(i))
      button.setAttribute('aria-label', item.label)
      button.setAttribute('aria-disabled', String(item.blocked !== null))
      button.classList.toggle('active', item.id === active)
    })
    this.showTip()
  }

  private keyOf(i: number): string {
    const code = slotKey(i, this.wasd)
    return code ? keyLabel(code, this.layout) : ''
  }

  private hover(i: number): void {
    this.hovered = i
    this.showTip()
  }

  private showTip(): void {
    const item = this.card[this.hovered]
    this.tip.hidden = !item
    const key = item ? `${item.id}|${item.blocked}|${this.keyOf(this.hovered)}` : ''
    if (!item || key === this.tipKey) return
    this.tipKey = key
    const title = el('h4', '', el('kbd', '', this.keyOf(this.hovered)), item.label)
    const rows: HTMLElement[] = [title]
    if (item.cost) rows.push(this.cost(item.cost))
    if (item.hint) rows.push(el('p', '', item.hint))
    if (item.action.type === 'train') rows.push(el('p', '', 'Se Shiftem pět najednou.'))
    if (item.blocked) rows.push(el('p', 'why', item.blocked))
    this.tip.replaceChildren(...rows)
  }

  private cost(cost: Cost): HTMLElement {
    const parts = COSTS.filter((k) => cost[k]).map((k) => el('span', '', this.icons.resource(k), String(cost[k])))
    return el('div', 'cost', ...parts)
  }
}
