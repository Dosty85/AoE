import { Source } from '@shared/data/effects'
import { Deed } from '../input/orders'

export type CursorName = 'default' | 'select' | 'build' | 'forbidden' | 'mine' | 'farm' | 'berries' | 'fish' | 'hunt' | Exclude<Deed, 'none'>

export interface CursorState {
  placing: 'ok' | 'blocked' | null
  canOrder: boolean // je vybraný někdo, kdo přijímá rozkazy
  order: Deed // co by klik v místě pod kurzorem udělal
  overOwn: boolean
  source?: Source
}

export function cursorFor(s: CursorState): CursorName {
  if (s.placing) return s.placing === 'ok' ? 'build' : 'forbidden'
  if (!s.canOrder) return s.overOwn ? 'select' : 'default'
  if (s.order === 'gather' && s.source) return GATHER[s.source]
  return s.order === 'none' ? 'forbidden' : s.order
}

const GATHER: Record<Source, CursorName> = {
  wood: 'gather',
  gold: 'mine',
  stone: 'mine',
  farm: 'farm',
  berries: 'berries',
  shoreFish: 'fish',
  shipFish: 'fish',
  sheep: 'hunt',
  hunt: 'hunt',
}

const svg = (body: string, fallback: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`,
  )}") 3 3, ${fallback}`

// aktivní bod je vlevo nahoře (3,3), u všech stejný jako u běžné šipky
const SWORD =
  '<path d="M3 3l4 1 14 14-3 3L4 7z" fill="#e8edf2" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M15 23l8-8M20 20l7 7" stroke="#222" stroke-width="5"/><path d="M15 23l8-8M20 20l7 7" stroke="#d2452f" stroke-width="2.5"/>'
const AXE =
  '<path d="M5 5l23 23" stroke="#222" stroke-width="6"/><path d="M5 5l23 23" stroke="#a9713b" stroke-width="3"/>' +
  '<path d="M13 5l5 5-5 5c0 4 1 7 3 11C8 26 1 19 1 10c4 2 7 2 9-2z" fill="#c3cad2" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M3 13.5c1.5 5 5 8.5 9.5 10" fill="none" stroke="#fff" stroke-width="1.5"/>'
const PICKAXE =
  '<path d="M9 9l18 18" stroke="#222" stroke-width="6"/><path d="M9 9l18 18" stroke="#a9713b" stroke-width="3"/>' +
  '<path d="M3 20Q3 3 20 3" fill="none" stroke="#222" stroke-width="6.5"/><path d="M3 20Q3 3 20 3" fill="none" stroke="#c3cad2" stroke-width="3.5"/>'
const PITCHFORK =
  '<path d="M14 14l14 14" stroke="#222" stroke-width="6"/><path d="M14 14l14 14" stroke="#a9713b" stroke-width="3"/>' +
  '<path d="M3 12l6 6L19 8l-6-6M3 3l11 11" fill="none" stroke="#222" stroke-width="5"/><path d="M3 12l6 6L19 8l-6-6M3 3l11 11" fill="none" stroke="#c3cad2" stroke-width="2.5"/>'
const BASKET =
  '<path d="M3 3l9 2-7 7z" fill="#ff6b8a" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M10 19c0-13 18-13 18 0" fill="none" stroke="#222" stroke-width="4"/><path d="M10 19c0-13 18-13 18 0" fill="none" stroke="#d9a35c" stroke-width="2"/>' +
  '<g fill="#d6244f" stroke="#222" stroke-width="1.5"><circle cx="13" cy="18" r="3.5"/><circle cx="25" cy="18" r="3.5"/><circle cx="19" cy="16" r="4"/></g>' +
  '<path d="M7 19h24l-4 11H11z" fill="#d9a35c" stroke="#222" stroke-width="1.5"/><path d="M10 24h18" stroke="#222" stroke-width="1.5"/>'
const FISH =
  '<path d="M3 3l9 2-7 7z" fill="#7fd0ff" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M6 19c5-9 14-9 19-1l5-6v15l-5-6c-5 8-14 7-19-2z" fill="#7fd0ff" stroke="#222" stroke-width="1.5"/><circle cx="12" cy="18" r="1.8" fill="#222"/>'
const BOW =
  '<path d="M9 25C24 35 35 24 25 9" fill="none" stroke="#222" stroke-width="6"/><path d="M9 25C24 35 35 24 25 9" fill="none" stroke="#c9803b" stroke-width="3"/>' +
  '<path d="M9 25L25 9" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M7 7l22 22M25 30v-5h5" fill="none" stroke="#222" stroke-width="4.5"/><path d="M7 7l22 22M25 30v-5h5" fill="none" stroke="#e8edf2" stroke-width="2"/>' +
  '<path d="M3 3l10 3-7 7z" fill="#e8edf2" stroke="#222" stroke-width="1.5"/>'

// útok za pochodu: oranžový meč s čárkami pohybu, ať se neplete s obyčejným útokem
const SWORD_MARCH =
  SWORD.replace('#e8edf2', '#ffb347') +
  '<path d="M3 17l6 6M3 25l3 3" stroke="#222" stroke-width="5"/><path d="M3 17l6 6M3 25l3 3" stroke="#ffb347" stroke-width="2.5"/>'
// hlídka: meč a šipky tam a zpátky
const SWORD_PATROL =
  SWORD.replace('#e8edf2', '#8fe0c0') +
  '<path d="M3 20h9M9 17l3 3-3 3M12 28H3M6 25l-3 3 3 3" fill="none" stroke="#222" stroke-width="4.5"/><path d="M3 20h9M9 17l3 3-3 3M12 28H3M6 25l-3 3 3 3" fill="none" stroke="#8fe0c0" stroke-width="2"/>'
// doprovod: štít s hrotem vlevo nahoře
const SHIELD =
  '<path d="M3 3l9 2-7 7z" fill="#8fe0c0" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M19 8l9 3v7c0 6-4 9-9 12-5-3-9-6-9-12v-7z" fill="#8fe0c0" stroke="#222" stroke-width="1.5"/><path d="M19 12v13M14 17h10" stroke="#222" stroke-width="2"/>'
// útok na zem: kámen letí do kráteru
const CRATER =
  '<path d="M3 3l9 2-7 7z" fill="#ff7a5c" stroke="#222" stroke-width="1.5"/>' +
  '<ellipse cx="18" cy="24" rx="11" ry="5" fill="#5d4024" stroke="#222" stroke-width="1.5"/><circle cx="18" cy="17" r="5" fill="#c3cad2" stroke="#222" stroke-width="1.5"/>'
const HAMMER =
  '<path d="M9 9l18 18" stroke="#222" stroke-width="6"/><path d="M9 9l18 18" stroke="#a9713b" stroke-width="3"/>' +
  '<path d="M3 11L11 3l6 6-8 8z" fill="#c3cad2" stroke="#222" stroke-width="1.5"/>'
const FLAG =
  '<path d="M4 3v25" stroke="#222" stroke-width="5"/><path d="M4 3v25" stroke="#d9c08a" stroke-width="2.5"/>' +
  '<path d="M6 4l18 6-18 7z" fill="#4c9be8" stroke="#222" stroke-width="1.5"/>'

const HOUSE =
  '<path d="M3 3l9 2-7 7z" fill="#7fd0ff" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M8 19l10-9 10 9v10H8z" fill="#e8d3a0" stroke="#222" stroke-width="1.5"/><path d="M15 29v-7h6v7" fill="#5d4024" stroke="#222" stroke-width="1.5"/>'
const CROSS =
  '<path d="M3 3l9 2-7 7z" fill="#8dffb0" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M16 10h6v6h6v6h-6v6h-6v-6h-6v-6h6z" fill="#8dffb0" stroke="#222" stroke-width="1.5"/>'
const STAFF =
  '<path d="M3 3l9 2-7 7z" fill="#d79bff" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M12 28l9-13" stroke="#222" stroke-width="5"/><path d="M12 28l9-13" stroke="#a9713b" stroke-width="2.5"/>' +
  '<circle cx="23" cy="12" r="4.5" fill="#d79bff" stroke="#222" stroke-width="1.5"/>'
// jednání: bublina s mincí
const DEAL =
  '<path d="M3 3l9 2-7 7z" fill="#ffd24a" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M12 9h14q3 0 3 3v9q0 3-3 3h-7l-6 5 1-5h-2q-3 0-3-3v-9q0-3 3-3z" fill="#fbeecb" stroke="#222" stroke-width="1.5"/>' +
  '<circle cx="19" cy="16.5" r="4.5" fill="#f4bd2c" stroke="#222" stroke-width="1.5"/>'
// okradení: měšec
const LOOT =
  '<path d="M3 3l9 2-7 7z" fill="#ff5a42" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M15 12l-2-4q6-3 12 0l-2 4q7 5 6 12-1 5-10 5t-10-5q-1-7 6-12z" fill="#b5803f" stroke="#222" stroke-width="1.5"/><path d="M14 12h10" stroke="#d2452f" stroke-width="3"/>' +
  '<circle cx="19" cy="21" r="4" fill="#f4bd2c" stroke="#222" stroke-width="1.5"/>'
const RELIC =
  '<path d="M3 3l9 2-7 7z" fill="#ffd24a" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M9 17l10-6 10 6v11H9z" fill="#f4bd2c" stroke="#222" stroke-width="1.5"/><path d="M9 17h20M19 4v7M16 6.5h6" fill="none" stroke="#222" stroke-width="1.5"/><circle cx="19" cy="22" r="2.5" fill="#c8301a"/>'

// legendární místo: meč v kameni
const STONE =
  '<path d="M3 3l9 2-7 7z" fill="#9fe0f5" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M18.5 8h3v14h-3z" fill="#e8edf2" stroke="#222" stroke-width="1.5"/><path d="M15 11h10M20 5v5" stroke="#222" stroke-width="5"/><path d="M15 11h10M20 5v5" stroke="#ffd24a" stroke-width="2.5"/>' +
  '<path d="M10 29l2-8 6-3 7 1 4 10z" fill="#a9b0b8" stroke="#222" stroke-width="1.5"/>'

// Stonehenge: dva kameny s překladem
const STONES =
  '<path d="M3 3l9 2-7 7z" fill="#9fe0f5" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M11 15h5v14h-6zM22 15h5l1 14h-6z" fill="#a9b0b8" stroke="#222" stroke-width="1.5"/><path d="M9 10h20v5H9z" fill="#c3cad2" stroke="#222" stroke-width="1.5"/>'

// obětiště: mísa s ohněm
const BOWL =
  '<path d="M3 3l9 2-7 7z" fill="#ffd24a" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M20 6c5 5 6 8 5 13h-10c-2-4 1-6 1-9 2 1 3 2 3 3 1-2 2-4 1-7z" fill="#ff8a2a" stroke="#222" stroke-width="1.5"/><path d="M20 13c2 2 3 4 2 6h-4c-1-2 1-3 2-6z" fill="#ffe27a"/>' +
  '<path d="M10 19h20c-1 5-4 7-7 7v3h-6v-3c-3 0-6-2-7-7z" fill="#c3cad2" stroke="#222" stroke-width="1.5"/>'
// zahnat krysaře: přeškrtnutá píšťala
const FLUTE =
  '<path d="M3 3l9 2-7 7z" fill="#8fe0c0" stroke="#222" stroke-width="1.5"/>' +
  '<path d="M10 27L26 11" stroke="#222" stroke-width="7"/><path d="M10 27L26 11" stroke="#d9a860" stroke-width="4"/><path d="M14 23h0M18 19h0M22 15h0" stroke="#222" stroke-width="2.5"/>' +
  '<path d="M11 12l14 15" stroke="#222" stroke-width="5"/><path d="M11 12l14 15" stroke="#ff4433" stroke-width="2.5"/>'

const CSS: Record<CursorName, string> = {
  default: 'default',
  select: 'pointer',
  move: 'default',
  gather: svg(AXE, 'grab'),
  mine: svg(PICKAXE, 'grab'),
  farm: svg(PITCHFORK, 'grab'),
  berries: svg(BASKET, 'grab'),
  fish: svg(FISH, 'grab'),
  hunt: svg(BOW, 'grab'),
  attack: svg(SWORD, 'crosshair'),
  attackMove: svg(SWORD_MARCH, 'crosshair'),
  patrol: svg(SWORD_PATROL, 'crosshair'),
  guard: svg(SHIELD, 'crosshair'),
  attackGround: svg(CRATER, 'crosshair'),
  assist: svg(HAMMER, 'grab'),
  rally: svg(FLAG, 'cell'),
  garrison: svg(HOUSE, 'pointer'),
  heal: svg(CROSS, 'help'),
  convert: svg(STAFF, 'help'),
  relic: svg(RELIC, 'grab'),
  visit: svg(DEAL, 'pointer'),
  rob: svg(LOOT, 'grab'),
  pull: svg(STONE, 'pointer'),
  watch: svg(STONES, 'pointer'),
  offer: svg(BOWL, 'pointer'),
  shoo: svg(FLUTE, 'crosshair'),
  build: 'copy',
  forbidden: 'not-allowed',
}

export const cursorCss = (name: CursorName): string => CSS[name]
