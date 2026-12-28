import { spriteUrl } from '../render/spriteUrl'

// Značky rozkazů, které nejsou v ikonách z grafiky.

const svg = (body: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}`

const HOUSE =
  '<path d="M6 22L24 7l18 15v20H6z" fill="#d9c08a" stroke="#1d1209" stroke-width="2.5"/>' +
  '<path d="M16 42V27h16v15" fill="#3a2614" stroke="#1d1209" stroke-width="2.5"/>'
const arrow = (d: string): string => `<path d="${d}" stroke="#1d1209" stroke-width="8"/><path d="${d}" stroke="#7be27f" stroke-width="4.5"/>`

const GLYPHS: Record<string, string> = {
  garrison: svg(HOUSE + arrow('M24 14v20M17 27l7 7 7-7')),
  ungarrison: svg(HOUSE + arrow('M24 36V16M17 23l7-7 7 7')),
  wood: spriteUrl('icons/wood.webp'),
  food: spriteUrl('icons/food.webp'),
  stone: spriteUrl('icons/stone.webp'),
}

/** Obrázek značky, null když ji má dodat grafika. */
export const glyph = (name: string): string | null => GLYPHS[name] ?? null
