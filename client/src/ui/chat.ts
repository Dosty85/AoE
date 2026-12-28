import { MAX_CHAT } from '@shared/lobby'
import { ChatLine } from '@shared/protocol'
import { cssColor, h } from './elements'

const MAX_LINES = 100

function render({ from, text }: ChatLine): HTMLElement {
  if (!from) return h('div', 'chat-line system', text)
  const name = h('b', '', from.name)
  name.style.setProperty('--c', cssColor(from.color))
  return h('div', 'chat-line', name, text)
}

/** Výpis zpráv a políčko na psaní. Používá ho místnost i hra. */
export class Chat {
  readonly log = h('div', 'chat-log')
  readonly input = h('input', 'field')

  constructor(send: (text: string) => void) {
    this.log.setAttribute('role', 'log')
    this.input.maxLength = MAX_CHAT
    this.input.placeholder = 'Napiš zprávu a stiskni Enter'
    this.input.setAttribute('aria-label', 'Zpráva ostatním')
    this.input.autocomplete = 'off'
    this.input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      const text = this.input.value.trim()
      if (text) send(text)
      this.input.value = ''
    })
  }

  add(line: ChatLine): HTMLElement {
    const el = render(line)
    const atEnd = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 40
    this.log.append(el)
    while (this.log.childElementCount > MAX_LINES) this.log.firstElementChild!.remove()
    if (atEnd) this.log.scrollTop = this.log.scrollHeight
    return el
  }

  reset(lines: ChatLine[]): void {
    this.log.replaceChildren(...lines.map(render))
    this.log.scrollTop = this.log.scrollHeight
  }
}

const SHOW_MS = 9000

/** Rozhovor ve hře: nové zprávy se na chvíli ukážou, Enter otevře psaní. */
export class GameChat {
  readonly root = h('div', 'game-chat')
  private chat: Chat
  private off = new AbortController()

  constructor(send: (text: string) => void) {
    this.chat = new Chat((text) => {
      send(text)
      this.toggle(false)
    })
    const { input, log } = this.chat
    this.root.append(log, input)
    // psaní nesmí hýbat kamerou ani spouštět zkratky hry
    input.addEventListener('keyup', (e) => e.stopPropagation())
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Escape' || (e.key === 'Enter' && !input.value)) this.toggle(false)
    })
    input.addEventListener('blur', () => this.toggle(false))
    const open = (e: KeyboardEvent) => {
      const el = e.target as Element
      if (e.key !== 'Enter' || el instanceof HTMLInputElement || el.closest?.('.cover')) return
      e.preventDefault() // jinak by Enter zmáčkl naposledy použité tlačítko
      this.toggle(true)
    }
    window.addEventListener('keydown', open, { signal: this.off.signal })
  }

  add(line: ChatLine): void {
    const el = this.chat.add(line)
    setTimeout(() => el.classList.add('old'), SHOW_MS)
  }

  private toggle(on: boolean): void {
    if (this.root.classList.contains('writing') === on) return
    this.root.classList.toggle('writing', on)
    if (on) this.chat.input.focus()
    else this.chat.input.blur()
    this.chat.log.scrollTop = this.chat.log.scrollHeight
  }

  dispose(): void {
    this.off.abort()
    this.root.remove()
  }
}
