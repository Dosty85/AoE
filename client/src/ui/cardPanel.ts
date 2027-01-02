import { CARD_SIZE, CardItem } from '../input/commandCard'
import { KeyLayout, keyLabel, slotKey } from '../input/hotkeys'
import { el, image, setImage, setText } from './dom'
import { glyph } from './glyphs'
import { Icons } from './icons'
import { clock } from './newsText'

const COSTS = ['wood', 'food', 'gold', 'stone'] as const

interface Slot {
  button: HTMLButtonElement
  img: HTMLImageElement
  key: HTMLElement
  word: HTMLElement
  badge: HTMLElement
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
      const word = el('span', 'word')
      const badge = el('span', 'tag')
      const button = el('button', 'plate', img, word, badge, key)
      button.hidden = true
      button.onclick = (e) => run(i, e.shiftKey)
      const slot = el('div', 'key', button)
      slot.onpointerenter = () => this.hover(i)
      slot.onpointerleave = () => this.hover(-1)
      this.slots.push({ button, img, key, word, badge })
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

  /** `active` je id příkazu, který právě čeká na klik do mapy, na `pointed` ukazuje průvodce. */
  update(card: (CardItem | null)[], active: string | null, pointed: string | null, wasd: boolean): void {
    this.card = card
    this.wasd = wasd
    card.forEach((item, i) => {
      const { button, img, key, word, badge } = this.slots[i]
      button.hidden = !item
      if (!item) return
      const src = glyph(item.icon) ?? this.icons.src(item.icon)
      img.hidden = !src
      word.hidden = !!src
      if (src) setImage(img, src)
      setText(word, item.short)
      setText(badge, item.badge)
      setText(key, this.keyOf(i))
      button.setAttribute('aria-label', item.label)
      button.setAttribute('aria-disabled', String(item.blocked !== null))
      button.classList.toggle('active', item.id === active)
      button.classList.toggle('held', item.held === 'all')
      button.classList.toggle('part', item.held === 'some')
      if (item.held) button.setAttribute('aria-pressed', item.held === 'all' ? 'true' : 'mixed')
      else button.removeAttribute('aria-pressed')
      button.classList.toggle('pointed', item.id === pointed)
    })
    this.showTip()
  }

  /** Klávesa pole, prázdná když žádnou nemá. */
  keyOf(i: number): string {
    const code = this.card[i]?.mouseOnly ? null : slotKey(i, this.wasd)
    return code ? keyLabel(code, this.layout) : ''
  }

  private hover(i: number): void {
    this.hovered = i
    this.showTip()
  }

  private showTip(): void {
    const item = this.card[this.hovered]
    this.tip.hidden = !item
    const key = item ? `${item.id}|${item.blocked}|${JSON.stringify(item.cost)}|${item.lack}|${item.facts}|${this.keyOf(this.hovered)}` : ''
    if (!item || key === this.tipKey) return
    this.tipKey = key
    const title = el('h4', '', el('kbd', '', this.keyOf(this.hovered)), item.label)
    const rows: HTMLElement[] = [title]
    if (item.cost || item.time) rows.push(this.cost(item))
    if (item.hint) rows.push(el('p', '', item.hint))
    for (const f of item.facts) rows.push(el('p', 'fact', f))
    if (item.action.type === 'train' || item.action.type === 'trade') rows.push(el('p', '', 'Se Shiftem pět najednou.'))
    if (item.blocked) rows.push(el('p', 'why', item.blocked))
    this.tip.replaceChildren(...rows)
  }

  /** Cena a čas, červeně to, na co hráč nemá. */
  private cost({ cost, lack, time }: CardItem): HTMLElement {
    const parts = COSTS.filter((k) => cost?.[k]).map((k) =>
      el('span', lack.includes(k) ? 'lack' : '', this.icons.resource(k), String(cost![k])),
    )
    if (time) parts.push(el('span', 'time', clock(Math.max(1, Math.round(time)))))
    return el('div', 'cost', ...parts)
  }
}
