export interface HudCallbacks {
  trainVillager(): void
  trainSoldier(): void
  buildHouse(): void
  buildBarracks(): void
}

export type HudContext = 'townCenter' | 'barracks' | 'villager' | 'none'

/** Důvod, proč akce nejde, nebo null. */
export type HudBlocks = Record<'villager' | 'soldier' | 'house' | 'barracks', string | null>

function el(tag: string, style: string, text = ''): HTMLElement {
  const e = document.createElement(tag)
  e.style.cssText = style
  if (text) e.textContent = text
  return e
}

const WOOD =
  'background:repeating-linear-gradient(92deg,rgba(0,0,0,.12) 0 2px,transparent 2px 9px),' +
  'linear-gradient(#5d4024,#3a2614);box-shadow:inset 0 1px 0 #a57b47,inset 0 0 14px rgba(0,0,0,.55),0 3px 12px rgba(0,0,0,.6);'
const BTN =
  'width:92px;padding:5px 4px 7px;margin:0 6px 6px 0;border:1px solid #1d1209;border-radius:5px;vertical-align:top;' +
  'background:linear-gradient(#8c6a40,#543a20);box-shadow:inset 0 1px 0 #c9a469,0 2px 4px rgba(0,0,0,.5);' +
  'color:#fbeecb;font:12px/1.25 Georgia,serif;text-shadow:0 1px 2px #000;cursor:pointer;'

function icon(name: string, size: number): HTMLImageElement {
  const i = new Image(size, size)
  i.src = `sprites/icons/${name}.webp`
  i.alt = ''
  i.draggable = false
  return i
}

function button(name: string, text: string): HTMLElement {
  const b = el('button', BTN)
  const img = icon(name, 56)
  img.style.cssText = 'display:block;margin:0 auto 3px;'
  b.append(img, text)
  return b
}

/** Políčko v horní liště: ikona a číslo. */
function counter(name: string, value: HTMLElement, title: string): HTMLElement {
  const box = el('div', 'display:flex;align-items:center;gap:6px;min-width:92px;')
  box.title = title
  box.append(icon(name, 32), value)
  return box
}

export class Hud {
  private wood = el('span', '')
  private food = el('span', '')
  private gold = el('span', '')
  private pop = el('span', '')
  private panel = el('div', '')
  private btnVillager: HTMLElement
  private btnSoldier: HTMLElement
  private btnHouse: HTMLElement
  private btnBarracks: HTMLElement
  private toast = el(
    'div',
    'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);padding:8px 14px;border-radius:6px;' +
      'background:rgba(90,20,12,0.92);color:#ffe3d6;font:14px sans-serif;opacity:0;transition:opacity .2s;' +
      'pointer-events:none;z-index:20;',
  )
  private toastTimer = 0
  private hint = el('div', 'color:#e6d3a3;font:13px/1.35 Georgia,serif;text-shadow:0 1px 2px #000')

  constructor(cb: HudCallbacks) {
    const bar = el(
      'div',
      'position:fixed;top:0;left:0;right:0;height:42px;display:flex;align-items:center;gap:14px;' +
        'padding:0 16px;color:#fbeecb;font:600 17px Georgia,serif;text-shadow:0 1px 3px #000;' +
        'border-bottom:2px solid #1d1209;z-index:10;' +
        WOOD,
    )
    bar.append(
      counter('wood', this.wood, 'Dřevo'),
      counter('food', this.food, 'Jídlo'),
      counter('gold', this.gold, 'Zlato'),
      counter('pop', this.pop, 'Populace'),
    )
    document.body.appendChild(bar)

    this.panel = el(
      'div',
      'position:fixed;left:12px;bottom:12px;min-width:200px;max-width:320px;padding:10px 6px 10px 12px;' +
        'border:2px solid #1d1209;border-radius:8px;z-index:10;' +
        WOOD,
    )
    this.btnVillager = button('villager', 'Vesničan (50 j.)')
    this.btnSoldier = button('soldier', 'Voják (60 j. 20 z.)')
    this.btnHouse = button('house', 'Dům (30 d.)')
    this.btnBarracks = button('barracks', 'Kasárna (150 d.)')
    this.btnVillager.onclick = cb.trainVillager
    this.btnSoldier.onclick = cb.trainSoldier
    this.btnHouse.onclick = cb.buildHouse
    this.btnBarracks.onclick = cb.buildBarracks
    this.panel.append(this.btnVillager, this.btnSoldier, this.btnHouse, this.btnBarracks, this.hint)
    document.body.append(this.panel, this.toast)
    this.setContext('none')
  }

  setResources(wood: number, food: number, gold: number, pop: number, cap: number): void {
    this.wood.textContent = String(Math.floor(wood))
    this.food.textContent = String(Math.floor(food))
    this.gold.textContent = String(Math.floor(gold))
    this.pop.textContent = `${pop}/${cap}`
  }

  setContext(ctx: HudContext, queueLen = 0): void {
    const show = (e: HTMLElement, on: boolean) => (e.style.display = on ? 'inline-block' : 'none')
    show(this.btnVillager, ctx === 'townCenter')
    show(this.btnSoldier, ctx === 'barracks')
    show(this.btnHouse, ctx === 'villager')
    show(this.btnBarracks, ctx === 'villager')
    if (ctx === 'none') this.hint.textContent = 'Vyber jednotku nebo budovu (levý klik / tažení).'
    else if (ctx === 'villager') this.hint.textContent = 'Pravý klik na zdroj = těžba. Postav budovu.'
    else if (ctx === 'townCenter') this.hint.textContent = `Town Center — fronta: ${queueLen}`
    else this.hint.textContent = `Kasárna — fronta: ${queueLen}`
  }

  /** Zašedne nedostupné akce a důvod dá do popisku. */
  setBlocks(b: HudBlocks): void {
    const set = (e: HTMLElement, reason: string | null) => {
      e.setAttribute('aria-disabled', String(reason !== null))
      e.style.opacity = reason === null ? '1' : '0.45'
      e.style.cursor = reason === null ? 'pointer' : 'not-allowed'
      e.title = reason ?? ''
    }
    set(this.btnVillager, b.villager)
    set(this.btnSoldier, b.soldier)
    set(this.btnHouse, b.house)
    set(this.btnBarracks, b.barracks)
  }

  /** Krátká zpráva nad panelem (proč akce neprošla). */
  notify(text: string): void {
    this.toast.textContent = text
    this.toast.style.opacity = '1'
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => (this.toast.style.opacity = '0'), 2000)
  }

  setPlacing(kind: string | null): void {
    this.hint.textContent = kind
      ? `Umísti ${kind}: levý klik = postavit, se Shiftem další, pravý klik / Esc = zrušit.`
      : this.hint.textContent
  }
}
