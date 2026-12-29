import './overview.css'
import { CIVS, DEFAULT_CIV } from '@shared/civs'
import { AGES, AGE_NAME } from '@shared/data/ages'
import { Kind } from '@shared/data/effects'
import { CivId } from '@shared/match'
import { teamColor } from '../palette'
import { Difference, compareCivs } from './civDiff'
import { Branch, Details, ItemId, Node, civTree, details, nodesOf, uniques } from './civTree'
import { civBonuses, num, plural } from './effectText'
import { button, h, openDialog, options, setText } from './elements'
import { nearest } from './nearest'
import { RESOURCE_TEXT } from './names'
import { dropSheets, pictureUrl } from './pictures'
import { spriteUrl } from '../render/spriteUrl'

export interface OverviewOptions {
  civ: CivId // za koho hráč hraje
  color: number
  note?: string // co v téhle hře platí jinak
  pick?(civ: CivId): void // chybí = jen ke čtení, hra už běží
}

const TYPE_TEXT = { unit: 'jednotka', building: 'budova', tech: 'technologie' }
const MANY = 4 // víc jmen v řádku porovnání se zkrátí

const list = (items: string[]): HTMLElement => h('ul', '', ...items.map((t) => h('li', '', t)))

/** Přehled národů přes celou obrazovku: seznam, strom národa nebo porovnání dvou a podrobnosti vpravo. */
class Overview {
  readonly dialog: HTMLDialogElement
  private body = h('div', 'cv-body')
  private aside = h('aside', 'cv-detail')
  private take: HTMLButtonElement
  private versus = h('select', 'field')
  private items: { root: HTMLButtonElement; civ: CivId; id: ItemId }[] = []
  private picked: ItemId = 'villager'
  private shown = ''
  private mine: CivId
  private civ: CivId

  constructor(
    parent: HTMLElement,
    private opt: OverviewOptions,
  ) {
    this.mine = opt.civ
    this.civ = Object.hasOwn(CIVS, opt.civ) ? opt.civ : DEFAULT_CIV // náhodný nemá co ukázat
    this.take = button('', 'btn primary', () => this.choose())
    this.versus.append(...options([['', 'nikým'], ...Object.entries(CIVS).map(([id, c]): [string, string] => [id, c.name])]))
    this.versus.onchange = () => this.render()
    const compare = h('label', 'cv-versus', 'Porovnat s', this.versus)
    this.take.hidden = !opt.pick
    const close = button('Zavřít', 'btn', () => this.dialog.close())
    this.aside.setAttribute('aria-live', 'polite')
    this.aside.setAttribute('aria-label', 'Podrobnosti')
    this.aside.tabIndex = 0

    this.body.addEventListener('pointermove', (e) => this.show(this.itemAt(e)))
    this.body.addEventListener('pointerleave', () => this.show(this.current()))
    this.body.addEventListener('focusin', (e) => this.select(this.itemAt(e)))
    this.body.addEventListener('click', (e) => this.select(this.itemAt(e)))
    this.body.addEventListener('keydown', (e) => this.move(e))

    const head = h('header', 'cv-head', h('h2', '', 'Přehled národů'), h('span', 'cv-note', opt.note ?? ''), compare, this.take, close)
    this.dialog = openDialog(parent, 'cv', 'Přehled národů', head, this.civList(), this.body, this.aside)
    this.dialog.addEventListener('close', dropSheets)
    this.open(this.civ)
    this.dialog.querySelector<HTMLElement>('.cv-list :checked')?.focus()
  }

  private civList(): HTMLElement {
    const root = h('div', 'cv-list')
    root.setAttribute('role', 'radiogroup')
    root.setAttribute('aria-label', 'Národ')
    for (const [id, { name }] of Object.entries(CIVS)) {
      const input = h('input')
      Object.assign(input, { type: 'radio', name: 'cv-civ', value: id, checked: id === this.civ })
      input.onchange = () => this.open(id)
      root.append(h('label', '', input, h('span', '', name)))
    }
    return root
  }

  private open(civ: CivId): void {
    this.civ = civ
    // sám se sebou se národ neporovnává
    for (const o of this.versus.options) o.disabled = o.value === civ
    if (this.versus.value === civ) this.versus.value = ''
    this.render()
  }

  private choose(): void {
    this.mine = this.civ
    this.opt.pick?.(this.civ)
    this.showTake()
  }

  private showTake(): void {
    const mine = this.civ === this.mine
    setText(this.take, mine ? 'Hraješ za ně' : `Hrát za: ${CIVS[this.civ].name}`)
    this.take.setAttribute('aria-disabled', String(mine))
  }

  private render(): void {
    const other = this.versus.value
    this.items = []
    this.showTake()
    this.body.scrollTop = 0
    this.body.replaceChildren(...(other ? this.comparison(this.civ, other) : this.single(this.civ)))
    // vybraná věc zůstane i u dalšího národa, ať jde srovnávat pouhým přepínáním
    if (!this.items.some((i) => i.id === this.picked)) this.picked = (uniques(this.civ)[0] ?? this.items[0]).id
    this.shown = ''
    this.select(this.current())
  }

  // ---------- jeden národ ----------
  private single(civ: CivId): HTMLElement[] {
    const tree = civTree(civ)
    const ages = h('div', 'cv-ages', h('span', '', 'Budova'), ...AGES.map((a) => h('span', '', AGE_NAME[a])))
    const branches = tree.map((b) => this.branch(civ, b))
    const lacks = nodesOf(tree).filter((n) => !n.has).length
    const legend = h('p', 'cv-legend', h('span', 'cv-key', 'jednotka nebo budova'), h('span', 'cv-key tech', 'technologie'), h('span', 'cv-key own', '★ jen tento národ'))
    legend.append(h('span', 'cv-key lacks', `✕ nemá (${lacks})`))
    return [this.intro(civ, tree), legend, h('div', 'cv-tree', ages, ...branches)]
  }

  private intro(civ: CivId, tree: Branch[]): HTMLElement {
    const lacks = nodesOf(tree).filter((n) => !n.has)
    const techs = lacks.filter((n) => n.type === 'tech').length
    const without = [...lacks.filter((n) => n.type !== 'tech').map((n) => n.name), ...(techs ? [plural(techs, 'technologii', 'technologie', 'technologií')] : [])]
    const own = uniques(civ)
    const chips = (nodes: Node[]): HTMLElement => (nodes.length ? h('div', 'cv-chips', ...nodes.map((n) => this.item(civ, n))) : h('p', '', 'Žádné'))
    const part = (title: string, content: HTMLElement): HTMLElement => h('section', '', h('h4', '', title), content)
    return h(
      'div',
      'cv-intro',
      h('h3', '', CIVS[civ].name),
      h('p', 'cv-style', CIVS[civ].hint),
      part('Bonusy', list(civBonuses(civ))),
      part('Zvláštní jednotky a budovy', chips(own.filter((n) => n.type !== 'tech'))),
      part('Zvláštní technologie', chips(own.filter((n) => n.type === 'tech'))),
      h('p', 'cv-without', h('b', '', 'Nemá: '), without.join(', ') || 'nic mu nechybí'),
    )
  }

  private branch(civ: CivId, { building, rows }: Branch): HTMLElement {
    const root = h('section', 'cv-branch', building ? this.item(civ, building) : h('span', 'cv-rest', 'Ostatní stavby'))
    const grid = h('div', 'cv-rows')
    for (const row of rows) for (const a of AGES) grid.append(h('div', 'cv-cell', ...row[a].map((n) => this.item(civ, n))))
    root.append(grid)
    root.setAttribute('aria-label', building?.name ?? 'Ostatní stavby')
    return root
  }

  /** Políčko ve stromu. Že ho národ nemá, říká křížek, přeškrtnutí i popisek, nejen barva. */
  private item(civ: CivId, n: Node): HTMLElement {
    const b = button('', `cv-item ${n.type}`, () => {})
    b.classList.toggle('lacks', !n.has)
    b.classList.toggle('own', n.unique)
    b.classList.toggle('next', n.next)
    b.append(h('span', 'cv-name', n.name))
    const said = [n.name, TYPE_TEXT[n.type], AGE_NAME[n.age], ...(n.unique ? ['jen tento národ'] : []), ...(n.has ? [] : ['tento národ nemá'])]
    b.setAttribute('aria-label', said.join(', '))
    b.tabIndex = -1
    this.picture(b, civ, n)
    this.items.push({ root: b, civ, id: n.id })
    return b
  }

  private picture(into: HTMLElement, civ: CivId, n: Node): void {
    if (n.type === 'tech') return
    void pictureUrl(n.id as Kind, civ, teamColor(this.opt.color)).then((src) => {
      if (!src) return
      const img = h('img')
      Object.assign(img, { src, alt: '', draggable: false })
      into.prepend(img)
    })
  }

  // ---------- porovnání ----------
  private comparison(a: CivId, b: CivId): HTMLElement[] {
    const { onlyA, onlyB, early, late, economy } = compareCivs(a, b)
    const side = (civ: CivId, only: Node[]): HTMLElement => {
      const chips = only.length ? h('div', 'cv-chips', ...only.map((n) => this.item(civ, n))) : h('p', '', 'Nic navíc')
      return h('section', 'cv-side', h('h3', '', CIVS[civ].name), h('p', 'cv-style', CIVS[civ].hint), list(civBonuses(civ)), h('h4', '', 'Má navíc'), chips)
    }
    return [
      h('div', 'cv-sides', side(a, onlyA), side(b, onlyB)),
      this.table('Rozdíly od začátku', early, a, b),
      this.table('Rozdíly po všem výzkumu', late, a, b),
      this.table('Rozdíly v hospodářství', economy, a, b),
    ]
  }

  private table(title: string, rows: Difference[], a: CivId, b: CivId): HTMLElement {
    if (!rows.length) return h('p', 'cv-same', `${title}: nic`)
    const head = h('tr', '', ...['Co', 'Vlastnost', CIVS[a].name, CIVS[b].name].map((t) => h('th', '', t)))
    for (const th of head.children) (th as HTMLTableCellElement).scope = 'col'
    const lines = rows.map(({ names, label, a: x, b: y }) => {
      const short = names.length > MANY + 1 ? `${names.slice(0, MANY).join(', ')} a dalších ${names.length - MANY}` : names.join(', ')
      const what = h('th', '', short)
      what.scope = 'row'
      if (short !== names.join(', ')) what.title = names.join(', ')
      return h('tr', '', what, h('td', '', label), h('td', '', x || 'základ'), h('td', '', y || 'základ'))
    })
    return h('table', 'cv-table', h('caption', '', title), h('thead', '', head), h('tbody', '', ...lines))
  }

  // ---------- výběr ----------
  private itemAt(e: Event): (typeof this.items)[number] | undefined {
    const root = (e.target as Element).closest('.cv-item')
    return this.items.find((i) => i.root === root)
  }

  private current(): (typeof this.items)[number] | undefined {
    return this.items.find((i) => i.root.tabIndex === 0) ?? this.items.find((i) => i.id === this.picked)
  }

  private select(item: (typeof this.items)[number] | undefined): void {
    if (!item) return
    this.picked = item.id
    for (const i of this.items) {
      i.root.tabIndex = i === item ? 0 : -1
      i.root.classList.toggle('picked', i === item)
    }
    this.show(item)
  }

  private move(e: KeyboardEvent): void {
    const from = this.items.findIndex((i) => i.root === document.activeElement)
    const to = nearest(this.items.map((i) => i.root.getBoundingClientRect()), from, e.key)
    if (from < 0 || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    this.items[to]?.root.focus()
  }

  private show(item: (typeof this.items)[number] | undefined): void {
    if (!item || this.shown === `${item.civ}|${item.id}`) return
    this.shown = `${item.civ}|${item.id}`
    this.aside.replaceChildren(...this.describe(item.civ, details(item.civ, item.id)))
    this.aside.scrollTop = 0
  }

  private describe(civ: CivId, d: Details): HTMLElement[] {
    const head = h('div', 'cv-title', h('h3', '', d.node.name), h('p', '', d.where))
    this.picture(head, civ, d.node)
    const out: HTMLElement[] = [head]
    if (this.versus.value) out.push(h('p', 'cv-of', CIVS[civ].name))
    if (!d.node.has) out.push(h('p', 'cv-none', '✕ Tento národ to nemá'))
    const price = h('p', 'cv-price', ...Object.entries(d.cost).map(([k, v]) => this.price(k as keyof typeof RESOURCE_TEXT, v)))
    if (!Object.keys(d.cost).length) price.append(h('span', '', 'Zdarma'))
    price.append(h('span', '', `${d.time.label} ${num(d.time.seconds)} s`))
    out.push(price)
    if (d.stats.length) {
      const later = d.node.has && d.stats.some((s) => s.now !== s.full)
      const rows = d.stats.map((s) => h('tr', '', h('th', '', s.label), h('td', s.base ? 'cv-civ' : '', s.now, ...(s.base ? [h('small', '', ` (běžně ${s.base})`)] : [])), ...(later ? [h('td', s.now === s.full ? 'cv-equal' : '', s.full)] : [])))
      const head = later ? [h('tr', '', h('td'), h('th', '', 'Hned'), h('th', '', 'Po výzkumu'))] : []
      out.push(h('table', 'cv-stats', ...head, ...rows))
    }
    const part = (title: string, lines: string[]): void => {
      if (lines.length) out.push(h('h4', '', title), list(lines))
    }
    part('Bonus k útoku', d.strong.length ? [d.strong.join(', ')] : [])
    part('Pozor na', d.beware.length ? [d.beware.join(', ')] : [])
    part(d.node.type === 'tech' ? 'Co udělá' : 'Dobré vědět', d.notes)
    part('Bonus národa', d.bonuses)
    part('Další stupeň', d.next ? [d.next] : [])
    return out
  }

  private price(kind: keyof typeof RESOURCE_TEXT, amount: number): HTMLElement {
    const img = h('img')
    Object.assign(img, { src: spriteUrl(`icons/${kind}.webp`), alt: RESOURCE_TEXT[kind], title: RESOURCE_TEXT[kind] })
    return h('span', '', img, num(amount))
  }
}

export const openOverview = (parent: HTMLElement, opt: OverviewOptions): HTMLDialogElement => new Overview(parent, opt).dialog
