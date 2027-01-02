import { spriteUrl } from '../render/spriteUrl'

// Značky rozkazů, které nejsou v ikonách z grafiky.

const svg = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

const HOUSE =
  '<path d="M6 22L24 7l18 15v20H6z" fill="#d9c08a" stroke="#1d1209" stroke-width="2.5"/>' +
  '<path d="M16 42V27h16v15" fill="#3a2614" stroke="#1d1209" stroke-width="2.5"/>'
const BELL =
  '<path d="M24 6c-8 0-11 7-11 15 0 7-2 10-5 13h32c-3-3-5-6-5-13 0-8-3-15-11-15z" fill="#e2b13c" stroke="#1d1209" stroke-width="2.5"/>' +
  '<path d="M18 13c-1 3-1 7-1 11" stroke="#fbeecb" stroke-width="2.5"/><circle cx="24" cy="38" r="4" fill="#a8741c" stroke="#1d1209" stroke-width="2.5"/>'
const arrow = (d: string): string => `<path d="${d}" stroke="#1d1209" stroke-width="8"/><path d="${d}" stroke="#7be27f" stroke-width="4.5"/>`

const padlock = (shackle: string): string =>
  svg(
    `<path d="${shackle}" stroke="#1d1209" stroke-width="9"/><path d="${shackle}" stroke="#c3cad2" stroke-width="4.5"/>` +
      '<path d="M9 22h30v20H9z" fill="#e2b13c" stroke="#1d1209" stroke-width="2.5"/><path d="M24 29v6" stroke="#1d1209" stroke-width="5"/>',
  )

const GLYPHS: Record<string, string> = {
  garrison: svg(HOUSE + arrow('M24 14v20M17 27l7 7 7-7')),
  ungarrison: svg(HOUSE + arrow('M24 36V16M17 23l7-7 7 7')),
  bell: svg(BELL + '<path d="M6 12c-3 5-3 10-1 15M42 12c3 5 3 10 1 15" stroke="#ff9a7c" stroke-width="3"/>'),
  bellOff: svg(BELL + arrow('M14 41h22M29 34l7 7-7 7')),
  lock: padlock('M15 22v-6a9 9 0 0 1 18 0v6'),
  unlock: padlock('M15 22v-9a9 9 0 0 1 17-4'),
  wood: spriteUrl('icons/wood.webp'),
  food: spriteUrl('icons/food.webp'),
  stone: spriteUrl('icons/stone.webp'),
  gold: spriteUrl('icons/gold.webp'),
}

/** Obrázek značky, null když ji má dodat grafika. */
export const glyph = (name: string): string | null => GLYPHS[name] ?? null
