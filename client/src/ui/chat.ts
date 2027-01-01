import { MAX_CHAT } from '@shared/lobby'
import { Channel, ChatLine } from '@shared/protocol'
import { allied, hostile } from '@shared/sim/diplomacy'
import { GameState } from '@shared/sim/state'
import { cssColor, h, setText } from './elements'
import { mutes } from './mutes'

const MAX_LINES = 100

export function splitLinks(text: string): string[] {
  const parts = ['']
  let from = 0
  for (const { 0: found, index } of text.matchAll(/\bhttps?:\/\/[^\s<>"“”„]+/gi)) {
    let url = found
    const extra = (open: string, close: string): boolean => url.endsWith(close) && url.split(close).length > url.split(open).length
    while (/[.,!?;:'‘’…]$/.test(url) || extra('(', ')') || extra('[', ']')) url = url.slice(0, -1)
    if (url.endsWith('//')) continue
    parts[parts.length - 1] += text.slice(from, index)
    parts.push(url, '')
    from = index + url.length
  }
  parts[parts.length - 1] += text.slice(from)
  return parts
}

function link(url: string): HTMLAnchorElement {
  const a = h('a', '', url)
  a.href = url
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  return a
}

function render({ from, text, channel }: ChatLine): HTMLElement {
  if (!from) return h('div', 'chat-line system', text)
  const name = h('b', '', from.name)
  name.style.setProperty('--c', cssColor(from.color))
  const body = splitLinks(text).map((part, i) => (i % 2 ? link(part) : part))
  if (!channel) return h('div', 'chat-line', name, ...body)
  return h('div', `chat-line to-${channel}`, name, h('span', 'chat-tag', channel === 'allies' ? 'spojencům' : 'soupeřům'), ...body)
}

/** Výpis zpráv a políčko na psaní. Používá ho místnost i hra. */
export class Chat {
  readonly log = h('div', 'chat-log')
  readonly input = h('input', 'field')

  /** `send` vrátí false, když zpráva neodešla a má zůstat v políčku. */
  constructor(send: (text: string) => boolean | void) {
    this.log.setAttribute('role', 'log')
    this.input.maxLength = MAX_CHAT
    this.input.placeholder = 'Napiš zprávu a stiskni Enter'
    this.input.setAttribute('aria-label', 'Zpráva ostatním')
    this.input.autocomplete = 'off'
    this.input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      const text = this.input.value.trim()
      if (!text || send(text) !== false) this.input.value = ''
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
const TO: Record<Channel, string> = { all: 'Všem', allies: 'Spojencům', foes: 'Soupeřům' }

/** Komu teď můžu psát. Bez spojenců nemá cenu kanály rozlišovat a padlý píše jen všem. */
export function channelsFor(state: GameState, me: number): Channel[] {
  const others = state.players.filter((p) => !p.out && p.id !== me)
  if (state.players[me]?.out || !others.some((p) => allied(state, me, p.id))) return ['all']
  return others.some((p) => hostile(state, me, p.id)) ? ['allies', 'all', 'foes'] : ['allies', 'all']
}

interface GameChatOptions {
  /** Hra na tomhle počítači nemá komu psát, je z ní jen výpis událostí. */
  send: ((text: string, channel: Channel) => void) | null
  channels(): Channel[]
}

/** Chat ve hře: nové zprávy se na chvíli ukážou, Enter otevře psaní, Tab změní příjemce. */
export class GameChat {
  readonly root = h('div', 'game-chat')
  private chat: Chat
  private to = h('button', 'chat-to')
  private note = h('div', 'chat-note')
  private channel: Channel = 'all'
  private off = new AbortController()

  constructor(private on: GameChatOptions) {
    this.chat = new Chat((text) => this.submit(text))
    const { input, log } = this.chat
    this.to.type = 'button'
    this.to.tabIndex = -1
    this.to.title = 'Komu píšeš, přepíná Tab'
    this.to.onmousedown = (e) => {
      e.preventDefault() // psaní nesmí přijít o fokus
      this.next()
    }
    this.note.setAttribute('role', 'alert')
    this.root.append(log)
    this.root.tabIndex = -1
    if (on.send) this.root.append(this.note, h('div', 'chat-write', this.to, input))
    // psaní nesmí hýbat kamerou ani spouštět zkratky hry
    input.addEventListener('keyup', (e) => e.stopPropagation())
    input.addEventListener('keydown', (e) => {
      e.stopPropagation()
      if (e.key === 'Tab') {
        e.preventDefault()
        this.next()
      }
      // rozepsaná zpráva po Esc zůstane
      if (e.key === 'Escape' || (e.key === 'Enter' && !input.value && !this.note.textContent)) this.toggle(false)
    })
    this.root.addEventListener('focusout', (e) => {
      if (!this.root.contains(e.relatedTarget as Node | null)) this.toggle(false)
    })
    if (on.send) {
      this.root.addEventListener('keydown', (e) => {
        if (!this.root.classList.contains('writing') || e.ctrlKey || e.metaKey) return
        e.stopPropagation()
        if (e.key === 'Escape') return this.toggle(false)
        if (e.target instanceof HTMLAnchorElement && e.key === 'Enter') return
        if (e.key === 'Tab') e.preventDefault()
        if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Tab') input.focus()
      })
    }
    const open = (e: KeyboardEvent) => {
      const el = e.target as Element
      if (e.key !== 'Enter' || el instanceof HTMLInputElement || el.closest?.('.cover')) return
      e.preventDefault() // jinak by Enter zmáčkl naposledy použité tlačítko
      this.pick(e.shiftKey ? 'all' : on.channels()[0])
      this.toggle(on.send ? true : !this.root.classList.contains('writing'))
    }
    window.addEventListener('keydown', open, { signal: this.off.signal })
    const unmark = (e: PointerEvent) => {
      const marked = getSelection()
      if (!this.root.contains(e.target as Node) && this.root.contains(marked?.anchorNode ?? null)) marked!.removeAllRanges()
    }
    window.addEventListener('pointerdown', unmark, { signal: this.off.signal })
  }

  private pick(channel: Channel): void {
    this.channel = channel
    setText(this.to, `${TO[channel]}:`)
    this.root.dataset.to = channel
    setText(this.note, '')
  }

  private next(): void {
    const all = this.on.channels()
    this.pick(all[(all.indexOf(this.channel) + 1) % all.length])
  }

  /** Když mezitím spojenec přestal být spojencem, zpráva nesmí odejít nikomu jinému. */
  private submit(text: string): boolean {
    if (!this.on.channels().includes(this.channel)) {
      setText(this.note, `Zpráva neodešla, mezi ${this.channel === 'allies' ? 'spojenci' : 'soupeři'} už nikdo není. Tab změní příjemce.`)
      return false
    }
    this.on.send?.(text, this.channel)
    this.toggle(false)
    return true
  }

  add(line: ChatLine): void {
    if (line.from && mutes.has(line.from.color)) return
    const el = this.chat.add(line)
    const fade = (): void => {
      const marked = getSelection()
      if (el.matches(':hover') || (marked && !marked.isCollapsed && marked.containsNode(el, true))) setTimeout(fade, 1000)
      else el.classList.add('old')
    }
    setTimeout(fade, SHOW_MS)
  }

  private toggle(on: boolean): void {
    if (this.root.classList.contains('writing') === on) return
    this.root.classList.toggle('writing', on)
    if (on) this.chat.input.focus()
    else if (this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    this.chat.log.scrollTop = this.chat.log.scrollHeight
  }

  dispose(): void {
    this.off.abort()
    this.root.remove()
  }
}
