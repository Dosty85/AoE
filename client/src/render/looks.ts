import { buildProgress, Entity, isUnit } from '@shared/sim/state'
import type { God } from '@shared/data/nature'
import { UNITS } from '@shared/data/units'
import type { WildKind } from '@shared/data/wild'
import { GameMap, tileAt } from '@shared/types'
import { wallPieces } from '../../../tools/art/buildings/pieces.js'
import { Anim, Manifest } from './frames'

// Jediné místo, kde se z entity a národa jejího majitele stane jméno obrázku. Bez PixiJS.
// Co v sadě chybí, dostane náhradu: hra kvůli obrázku nikdy nespadne.

/** Co je zrovna k dispozici. `has` = snímek v atlasu, `ready` = stažená jednotka, `units` = vyrenderované jednotky. */
export interface Catalog {
  has(frame: string): boolean
  ready(unit: string): boolean
  units: Manifest['units']
  civs: readonly string[] // národ každého hráče
  god?: God // bůh mapy, podle něj vypadá obr
}

/** Jen stín. Kreslí se, když není po ruce ani náhrada. */
export const SHADOW = 'shadow'

// ---------- jednotky ----------

/** Jména z pravidel, která mají v grafice jiné jméno. */
const ALIAS: Record<string, string> = {
  soldier: 'manAtArms',
  gate: 'stoneGate',
  wall: 'stoneWall',
  palisade: 'palisadeWall',
  tower: 'watchTower',
}

/** Kdo zastupuje postavy bez hráče, než dostanou vlastní model. S modelem řádek zmizí. */
export const WILD_STANDIN: Partial<Record<WildKind, string>> = {
  merchant: 'monk',
  piper: 'villager',
}
const artName = (kind: string): string => ALIAS[kind] ?? WILD_STANDIN[kind as WildKind] ?? kind

/** Řady vylepšení. Kdo nemá vlastní obrázky, vypadá jako soused v řadě. */
const LINES = [
  'militia manAtArms longSwordsman twoHandedSwordsman champion',
  'spearman pikeman halberdier',
  'eagleScout eagleWarrior eliteEagleWarrior',
  'archer crossbowman arbalester',
  'skirmisher eliteSkirmisher',
  'longbowman eliteLongbowman',
  'plumedArcher elitePlumedArcher',
  'scoutCavalry lightCavalry hussar',
  'knight cavalier paladin',
  'camelRider heavyCamelRider',
  'cavalryArcher heavyCavalryArcher',
  'mangudai eliteMangudai',
  'cataphract eliteCataphract',
  'mameluke eliteMameluke',
  'throwingAxeman eliteThrowingAxeman',
  'berserk eliteBerserk',
  'defenestrator eliteDefenestrator',
  'batteringRam cappedRam siegeRam',
  'mangonel onager siegeOnager',
  'scorpion heavyScorpion',
  'bombardCannon houfnice',
  'hussiteWagon eliteHussiteWagon',
  'salina eliteSalina',
  'galley warGalley galleon cannonGalleon',
  'fireGalley fireShip fastFireShip',
  'demolitionRaft demolitionShip heavyDemolitionShip',
].map((l) => l.split(' '))

/** Poslední záchrana podle třídy. Stroj ani loď pěšák nezastoupí, od nich je do té doby vidět jen stín. */
const BY_CLASS: Record<string, string[]> = {
  villager: ['villager'],
  infantry: ['manAtArms', 'militia', 'villager'],
  archer: ['archer', 'militia', 'villager'],
  cavalry: ['scoutCavalry', 'knight'],
  siege: ['mangonel', 'batteringRam'],
  ship: ['galley'],
  monk: ['monk', 'villager'],
}

const chains = new Map<string, string[]>()

/** Čí obrázky smí druh použít, od nejlepších. */
function chain(kind: string): string[] {
  let c = chains.get(kind)
  if (!c) {
    const own = artName(kind)
    const line = LINES.find((l) => l.includes(own)) ?? []
    const at = line.indexOf(own)
    const classes: readonly string[] = (UNITS as Record<string, { classes: readonly string[] } | undefined>)[kind]?.classes ?? []
    c = [...new Set([own, ...line.slice(0, Math.max(0, at)).reverse(), ...line.slice(at + 1), ...classes.flatMap((k) => BY_CLASS[k] ?? [])])]
    chains.set(kind, c)
  }
  return c
}

const ofGod = (thing: string, god: God): string => `${thing}${god[0].toUpperCase()}${god.slice(1)}`

/** Obr má podobu podle boha, který ho poslal. */
const dressed = (cat: Pick<Catalog, 'god'>, kind: string): string => (kind === 'giant' ? ofGod(kind, cat.god ?? 'perun') : kind)

/** Vesničané a vesničanky se střídají podle id. */
const variants = (cat: Pick<Catalog, 'god'>, kind: string, id: number): string[] => (kind === 'villager' && id % 2 ? ['villagerWoman', ...chain(kind)] : chain(dressed(cat, kind)))

/** Který atlas stáhnout, null = nic vhodného v sadě není. */
export const atlasFor = (cat: Pick<Catalog, 'units' | 'god'>, kind: string, id = 0): string | null => variants(cat, kind, id).find((k) => k in cat.units) ?? null

/** Čí obrázky kreslit teď hned, null = zatím jen stín. */
export const drawnAs = (cat: Catalog, kind: string, id = 0): string | null => variants(cat, kind, id).find((k) => cat.ready(k)) ?? null

/** Pod jakým jménem má portrét obětiště kterého boha. */
export const altarLook = (god: God): string => ofGod('altar', god)

/** Portrét je v sadě pro každou jednotku, náhradu potřebuje jen druh, který grafika nezná. */
export const portraitOf = (cat: Pick<Catalog, 'has' | 'god'>, kind: string): string | null =>
  chain(dressed(cat, kind)).map((k) => `portrait_${k}`).find((f) => cat.has(f)) ?? null

const INSTEAD: Record<string, string[]> = {
  build: ['chop', 'fight'],
  farm: ['forage', 'mine'],
  fish: ['idle'],
  chop: ['fight'],
  mine: ['fight'],
  forage: ['fish', 'idle'],
  heal: ['convert'],
  convert: ['heal'],
  relic: ['walk'],
  relicIdle: ['idle'],
  graze: ['idle'],
}
const LOAD: Record<string, string> = { wood: 'carryWood', food: 'carryFood', gold: 'carryGold', stone: 'carryStone' }

/** Animace podle toho, co jednotka dělá a co nese. Neznámá činnost skončí u chůze nebo stání. */
export function animOf(e: Pick<Entity, 'act' | 'task' | 'carry' | 'carryKind'> & Partial<Pick<Entity, 'relics' | 'neutral'>>, anims: Record<string, Anim>): string {
  const act: string = e.act
  const loaded = act === 'walk' && e.carry >= 1 && e.carryKind
  if (e.relics) return act === 'walk' ? 'relic' : 'relicIdle'
  if (e.neutral && act === 'idle' && 'sleep' in anims) return 'sleep' // saň, dokud ji nikdo nevzbudí
  const want = loaded ? LOAD[e.carryKind!] : act === 'chop' && e.task === 'build' ? 'build' : act
  if (want in anims) return want
  if (loaded && 'walk' in anims) return 'walk'
  return INSTEAD[want]?.find((a) => a in anims) ?? 'idle'
}

// ---------- budovy ----------

export interface Look {
  parts: string[] // sprity v pořadí kreslení, všechny se stejnou kotvou
  shades: string[] // stíny zdí, patří pod celou řadu, jinak by padaly na sousední dílky
  base: string // podle čeho se kliká a jak vysoko je ukazatel zdraví
  flat: boolean // leží na zemi, chodí se po ní
}

export interface Around {
  /** Stojí na dlaždici hotová zeď nebo konec brány? */
  wall(gx: number, gy: number): boolean
  /** Prochází bránou někdo z jejích lidí? */
  passing(gate: Site): boolean
  map: GameMap
}

export type Site = Pick<Entity, 'kind' | 'x' | 'y' | 'radius'> & { owner: number; buildLeft?: number }

export const isWall = (kind: string): boolean => /Wall$/.test(artName(kind))
export const isGate = (kind: string): boolean => /Gate$/.test(artName(kind))
export const isFarm = (kind: string): boolean => kind === 'farm'
const BY_SIZE = ['house', 'barracks', 'castle']
const STAND_IN: Record<string, string> = { fortifiedWall: 'stoneWall', guardTower: 'watchTower', keep: 'guardTower', bombardTower: 'keep' }

/** Brána stojí podél zdi, na kterou navazuje. Samotná podél gx. */
export function gateAxis(at: Pick<Site, 'x' | 'y'>, wall: Around['wall']): 'x' | 'y' {
  const along = (dx: number, dy: number): number => +wall(at.x + dx, at.y + dy) + +wall(at.x - dx, at.y - dy)
  return along(0, 2) > along(2, 0) ? 'y' : 'x'
}

const TURNS = [['s', 0, 1], ['e', 1, 0], ['n', 0, -1], ['w', -1, 0]] as const

/** Molo míří tam, kde je nejvíc vody. */
export function dockTurn(at: Pick<Site, 'x' | 'y' | 'radius'>, map: GameMap): string {
  const water = ([, dx, dy]: (typeof TURNS)[number]): number => {
    let n = 0
    for (let far = 0; far <= 3; far++)
      for (let side = -at.radius; side <= at.radius; side++) {
        const [gx, gy] = [at.x + dx * (at.radius + far) + dy * side, at.y + dy * (at.radius + far) + dx * side]
        if (tileAt(map, Math.round(gx), Math.round(gy))?.terrain === 'water') n++
      }
    return n
  }
  return TURNS.reduce((best, t) => (water(t) > water(best) ? t : best))[0]
}

/** Pole během setby zraje, sklizené je prázdné. `left` = zbývající díl úrody, když ho pravidla znají. */
export function farmStage(done: number, left = 1): string {
  if (done < 1) return done < 0.4 ? 'plowed' : done < 0.75 ? 'sprout' : 'green'
  return left > 0 ? 'ripe' : 'spent'
}

/** Snímek budovy v první podobě, kterou sada má: vlastní národ, společné, cizí národ. */
function frame(cat: Catalog, kind: string, look: string, owner: number): { name: string; sprite: string } | null {
  for (const v of look ? [look, ''] : ['']) {
    const [name, sprite] = v ? [`${kind}_${v}`, `${kind}_${owner}_${v}`] : [kind, `${kind}_${owner}`]
    for (const civ of new Set([cat.civs[owner], ...cat.civs])) if (cat.has(`${name}_${civ}`)) return { name: `${name}_${civ}`, sprite: `${sprite}_${civ}` }
    if (cat.has(name)) return { name, sprite }
  }
  return null
}

/** Podoba budovy podle okolí: natočení, dílek zdi, brána, úroda. */
function shapes(e: Site, kind: string, around: Around): string[] {
  if (isWall(kind)) return wallPieces((dx, dy) => around.wall(e.x + dx, e.y + dy))
  if (isGate(kind)) return [`${gateAxis(e, around.wall)}_${around.passing(e) ? 'open' : 'closed'}`]
  if (kind === 'house') return [(e.x * 7 + e.y * 11) % 3 === 0 ? 'turned' : '']
  if (kind === 'dock') return [dockTurn(e, around.map)]
  if (kind === 'farm') return [farmStage(1, (e as { amount?: number }).amount)]
  return ['']
}

const plain = (name: string, flat = false): Look => ({ parts: [name], shades: [], base: name, flat })
const bySize = (radius: number): number => Math.max(0, Math.min(2, Math.round(radius)))

/** Hotová budova, tak ji ukazuje i náhled při stavění. */
export function buildingLook(cat: Catalog, e: Site, around: Around): Look {
  const own = artName(e.kind)
  for (let kind: string | undefined = own; kind; kind = STAND_IN[kind]) {
    const pieces = shapes(e, kind, around)
    const parts = pieces.map((s) => frame(cat, kind!, s, e.owner)?.sprite)
    if (parts.some((p) => !p)) continue
    const base = isWall(kind) ? frame(cat, kind, 'post', e.owner)!.sprite : parts[0]!
    const sails = kind === 'mill' ? [frame(cat, kind, 'sails_0', e.owner)!.sprite] : []
    const shades = isWall(kind) ? pieces.map((s) => frame(cat, kind!, `shade_${s}`, e.owner)?.sprite ?? SHADOW) : []
    return { parts: [...(parts as string[]), ...sails], shades, base, flat: isFarm(kind) }
  }
  const other = frame(cat, BY_SIZE[bySize(e.radius)], '', e.owner)
  return plain(other?.sprite ?? SHADOW)
}

/** Budova v kterékoli chvíli: staveniště roste po třetinách, pole rovnou klíčí. */
export function lookOf(cat: Catalog, e: Site & Pick<Entity, 'buildLeft'>, around: Around): Look {
  if (e.buildLeft <= 0) return buildingLook(cat, e, around)
  const done = buildProgress(e as Entity)
  if (isFarm(e.kind)) {
    const field = frame(cat, 'farm', farmStage(done), e.owner)
    if (field) return plain(field.sprite, true)
  }
  const size = isGate(e.kind) ? 0 : bySize(e.radius)
  const name = `site_${size}_${done < 0.34 ? 0 : done < 0.7 ? 1 : 2}`
  return plain(cat.has(name) ? name : SHADOW)
}

export const rubbleOf = (cat: Catalog, radius: number): string => {
  const name = `rubble_${bySize(radius)}`
  return cat.has(name) ? name : SHADOW
}

export const SAILS = 8
const SAIL_TIME = 0.22 // s na snímek

/** Lopatky mlýna se točí: `mill_2_sails_0_franks` → snímek v čase `t`. */
export const spin = (sprite: string, t: number): string => sprite.replace(/_sails_\d/, `_sails_${Math.floor(t / SAIL_TIME) % SAILS}`)

/** Všechny dlaždice, na které se napojí zeď: hotové zdi a oba konce bran. */
export function wallTiles(entities: readonly Entity[]): Set<string> {
  const tiles = new Set<string>()
  const gates: Entity[] = []
  for (const e of entities) {
    if (isUnit(e.kind) || e.buildLeft > 0) continue
    if (isWall(e.kind)) tiles.add(`${e.x},${e.y}`)
    else if (isGate(e.kind)) gates.push(e)
  }
  const walls = new Set(tiles)
  for (const g of gates) {
    const [dx, dy] = gateAxis(g, (x, y) => walls.has(`${x},${y}`)) === 'x' ? [1, 0] : [0, 1]
    for (const s of [-1, 0, 1]) tiles.add(`${g.x + dx * s},${g.y + dy * s}`)
  }
  return tiles
}
