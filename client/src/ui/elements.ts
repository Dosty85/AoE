import { teamColor } from '../palette'

/** Prvek stránky. Text jde vždy jako text, takže jméno hráče nikdy není HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  e.append(...children)
  return e
}

export function button(text: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', cls, text)
  b.type = 'button'
  b.onclick = onClick
  return b
}

export const options = (items: [value: string, text: string][]): HTMLOptionElement[] =>
  items.map(([value, text]) => new Option(text, value))

export function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text
}

export const cssColor = (color: number): string => `#${teamColor(color).toString(16).padStart(6, '0')}`

/** Okno přes stránku. Fokus drží uvnitř, Esc a klik mimo ho zavřou, zavřené ze stránky zmizí. */
export function openDialog(parent: HTMLElement, cls: string, label: string, ...children: HTMLElement[]): HTMLDialogElement {
  const d = h('dialog', cls, ...children)
  d.setAttribute('aria-label', label)
  d.onclick = (e) => {
    if (e.target === d) d.close()
  }
  d.onclose = () => d.remove()
  parent.append(d)
  d.showModal()
  return d
}
