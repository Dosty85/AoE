import { GameMap, MapTile, ResourceKind, StartSpot, tileAt } from '../types'
import { MAPS, MapType, isCrowded } from '../match'
import { FISH, FISH_AMOUNT, MapRecipe, RECIPES, TILE_AMOUNT, arenaGate, arenaRing, arenaShift, arenaWall, sizeStep } from '../data/maps'
import { groundOf, Heap, labelRegions } from './pathfinding'
import { RNG } from './rng'

// Mapu skládá server i každý klient zvlášť, proto jen +, -, *, / a sqrt: sinus a spol. dávají
// v různých prohlížečích různé poslední číslice.

type Spot = [number, number]

/** Vzdálenost Town Center od okraje: 9, 12, 15, 18 a 21 podle velikosti mapy. */
const edgeOf = (size: number): number => 9 + (size - 60) / 10
export const BASE_CLEAR = 10 // kolem Town Center není nic náhodného
export const MIDDLE_ISLE = 11 // Ostrovy: druhá mocnina poloměru prostředního ostrova
const RESERVED_GAP = 13 // jak daleko od základen začínají sporná ložiska
const WIDE_GAP_TILES = 10

/** Pootočí posun o `turn` čtvrtotáček. */
export function rotate([x, y]: Spot, turn: number): Spot {
  for (let i = 0; i < turn; i++) [x, y] = [-y, x]
  return [x, y]
}

const seaWidth = (size: number): number => size / 6 - 3

/**
 * Rohy mapy natočené tak, že posun (+,+) míří vždy do středu. Hráči 0 a 1 jsou proti sobě.
 * Pátý a další hráč má základnu uprostřed strany, ke středu mapy od ní míří posun (0,+).
 */
function startSpots(type: MapType, size: number, players: number): StartSpot[] {
  const edge = edgeOf(size)
  const far = size - 1 - edge
  const near = type === 'coast' ? seaWidth(size) + 11 : edge
  const all: StartSpot[] =
    type === 'coast' // první dva mají k moři stejně daleko
      ? [
          { x: near, y: edge, turn: 0 },
          { x: near, y: far, turn: 3 },
          { x: far, y: edge, turn: 1 },
          { x: far, y: far, turn: 2 },
        ]
      : [
          { x: edge, y: edge, turn: 0 },
          { x: far, y: far, turn: 2 },
          { x: far, y: edge, turn: 1 },
          { x: edge, y: far, turn: 3 },
        ]
  if (isCrowded(players)) {
    const [mx, my] = [Math.floor((near + far) / 2), Math.floor((size - 1) / 2)]
    all.push({ x: mx, y: edge, turn: 0 }, { x: near + far - mx, y: far, turn: 2 }, { x: far, y: my, turn: 1 }, { x: near, y: size - 1 - my, turn: 3 })
  }
  return all.slice(0, players)
}

/** Hladký náhodný průběh od -1 do 1, opakovatelný pro stejné souřadnice. */
function noise(rng: RNG, cell: number): (x: number, y?: number) => number {
  const n = 40
  const grid = Array.from({ length: n * n }, () => rng.next() * 2 - 1)
  const smooth = (t: number): number => t * t * (3 - 2 * t)
  return (x, y = 0) => {
    const [fx, fy] = [x / cell + n / 2, y / cell + n / 2]
    const [ix, iy] = [Math.floor(fx), Math.floor(fy)]
    const [tx, ty] = [smooth(fx - ix), smooth(fy - iy)]
    const g = (i: number, j: number): number => grid[(((iy + j) % n) + n) % n * n + ((((ix + i) % n) + n) % n)]
    return (g(0, 0) * (1 - tx) + g(1, 0) * tx) * (1 - ty) + (g(0, 1) * (1 - tx) + g(1, 1) * tx) * ty
  }
}

type Image = (x: number, y: number) => Spot

/** Souměrnost mapy: kam se místo zobrazí u ostatních. Pobřeží je zrcadlo, jinak čtvrtotáčky. */
export function imagesOf(type: MapType, size: number, players: number): Image[] {
  const s = size - 1
  if (type === 'coast') return [(x, y) => [x, y], (x, y) => [x, s - y]]
  return (players === 2 ? [0, 2] : [0, 1, 2, 3]).map((k) => (x, y) => {
    const [dx, dy] = rotate([x - s / 2, y - s / 2], k)
    return [dx + s / 2, dy + s / 2]
  })
}

class Painter {
  readonly map: GameMap
  readonly rng: RNG
  readonly recipe: MapRecipe
  /** Dlaždice, na které už další krok nesmí sahat: ložiska, dvory základen, brody. */
  private taken: Uint8Array
  private own!: Uint8Array
  private side!: Spot
  /** Dlaždice zlata, kamene a keřů po ložiscích, ať se na závěr ověří přístup. */
  private deposits: Spot[][] = []
  /** Souměrnost mapy: co dostane jeden roh, dostanou i ostatní. */
  private images: Image[]
  /** Základny jsou i uprostřed stran. */
  private crowded: boolean

  constructor(
    seed: number,
    readonly size: number,
    readonly type: MapType,
    players: number,
  ) {
    this.rng = new RNG(seed)
    this.recipe = RECIPES[type]
    this.taken = new Uint8Array(size * size)
    const tiles: MapTile[] = Array.from({ length: size * size }, () => ({
      terrain: this.rng.chance(0.18) ? 'grass_dark' : 'grass',
      resource: null,
      amount: 0,
      blocked: false,
    }))
    this.map = { size, biome: MAPS[type].biome, tiles, starts: startSpots(type, size, players) }
    this.images = imagesOf(type, size, players)
    this.crowded = isCrowded(players)
  }

  // ---- jednotlivé dlaždice ----
  private at(x: number, y: number): MapTile | undefined {
    return tileAt(this.map, x, y)
  }
  private isTaken(x: number, y: number): boolean {
    return !this.at(x, y) || this.taken[y * this.size + x] === 1
  }
  private take(x: number, y: number): void {
    if (this.at(x, y)) this.taken[y * this.size + x] = 1
  }
  private land(x: number, y: number): void {
    const t = this.at(x, y)
    if (!t) return
    Object.assign(t, { terrain: t.terrain === 'water' ? 'grass' : t.terrain, resource: null, amount: 0, blocked: false })
  }
  private water(x: number, y: number, ford = false): void {
    const t = this.at(x, y)
    if (t) Object.assign(t, { terrain: ford ? 'shallow' : 'water', resource: null, amount: 0, blocked: !ford })
  }
  private put(x: number, y: number, kind: ResourceKind): void {
    const t = this.at(x, y)!
    if (kind === 'gold') t.terrain = 'sand'
    Object.assign(t, { resource: kind, amount: TILE_AMOUNT[kind], blocked: true })
  }
  private tree(x: number, y: number): void {
    const t = this.at(x, y)
    if (t && t.terrain !== 'water' && t.terrain !== 'shallow' && !t.resource && !this.isTaken(x, y)) this.put(x, y, 'wood')
  }
  private each(fn: (x: number, y: number) => void): void {
    for (let y = 0; y < this.size; y++) for (let x = 0; x < this.size; x++) fn(x, y)
  }
  /** Kruh s roztřepeným okrajem. */
  private disc(cx: number, cy: number, r: number, fn: (x: number, y: number) => void): void {
    for (let y = Math.ceil(cy - r); y <= cy + r; y++) {
      for (let x = Math.ceil(cx - r); x <= cx + r; x++) {
        const d2 = (x - cx) ** 2 + (y - cy) ** 2
        if (d2 <= (r * (0.7 + this.rng.next() * 0.3)) ** 2) fn(x, y)
      }
    }
  }
  private startDist(x: number, y: number): number {
    return Math.sqrt(Math.min(...this.map.starts.map((s) => (s.x - x) ** 2 + (s.y - y) ** 2)))
  }

  // ---- ložiska ----
  /** Souvislý nepravidelný tvar: posuny od středu seřazené podle vzdálenosti s trochou náhody. */
  private shape(): Spot[] {
    const cells: { d: number; at: Spot }[] = []
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) cells.push({ d: x * x + y * y + this.rng.next() * 2.5, at: [x, y] })
    return cells.sort((a, b) => a.d - b.d).map((c) => c.at)
  }

  /** Položí přesně `count` dlaždic suroviny na nejbližší volná místa tvaru. */
  private deposit(kind: ResourceKind, count: number, spots: Spot[]): void {
    const placed: Spot[] = []
    this.deposits.push(placed)
    for (const [x, y] of spots) {
      if (count <= 0) return
      if (this.isTaken(x, y)) continue
      this.land(x, y)
      this.put(x, y, kind)
      this.take(x, y)
      placed.push([x, y])
      count--
    }
  }

  /** Náhodná místa mimo základny, stejná pro všechny strany mapy. */
  private scatter(perPair: number, gap: number, clear: number, fn: (at: Spot, image: (x: number, y: number) => Spot) => void): void {
    const n = Math.round((perPair * (this.size / 48) ** 2 * 2) / this.images.length)
    for (let i = 0; i < n; i++) {
      for (let attempt = 0; attempt < 200; attempt++) {
        if (attempt === 100) clear = Math.min(clear, 1) // těsná mapa: spokojí se s menším místem
        const at: Spot = [this.rng.int(2, this.size - 3), this.rng.int(2, this.size - 3)]
        const places = this.images.map((im) => im(...at))
        const apart = places.every((p, a) => places.every((q, b) => a === b || (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > (2 * clear) ** 2))
        if (!apart || !places.every(([x, y]) => this.startDist(x, y) >= gap && this.isLand(x, y, clear))) continue
        for (const image of this.images) fn(at, image)
        break
      }
    }
  }

  private isLand(cx: number, cy: number, r: number): boolean {
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        const t = this.at(x, y)
        if (t && (t.terrain === 'water' || t.terrain === 'shallow' || this.isTaken(x, y))) return false
      }
    }
    return true
  }

  // ---- krajina podle typu ----
  landscape(): void {
    const { type, size, rng, recipe } = this
    if (type === 'coast') this.coast()
    if (type === 'islands') this.islands()
    if (type === 'rivers') this.rivers()
    if (type === 'blackForest') this.each((x, y) => rng.chance(0.97) && this.tree(x, y))
    const c = (size - 1) / 2
    this.scatter(recipe.lakes, BASE_CLEAR + 5 + arenaShift(type, this.map), 1, ([x, y], image) => {
      if ((x - c) ** 2 + (y - c) ** 2 < 100) return // střed patří sporným ložiskům
      this.disc(...image(x, y), rng.int(3, 4), (a, b) => this.water(a, b))
    })
    if (type === 'islands') this.drain()
    if (recipe.beach) this.beaches()
    for (const { x: sx, y: sy } of this.map.starts) {
      this.each((x, y) => (x - sx) ** 2 + (y - sy) ** 2 <= BASE_CLEAR ** 2 && this.land(x, y))
    }
    if (type === 'arena') this.rings()
    if (type === 'blackForest') this.passages(Math.round(size / 24))
  }

  private coast(): void {
    const shore = noise(this.rng, 7)
    const mid = (this.size - 1) / 2
    // pobřeží je souměrné podle vodorovné osy, ať mají oba přímořští hráči totéž
    this.each((x, y) => x < seaWidth(this.size) + shore(Math.abs(y - mid)) * 1.5 && this.water(x, y))
  }

  private islands(): void {
    const { size } = this
    const next = (size - 1) / 2 - edgeOf(size) // k sousední základně uprostřed strany
    const r = this.crowded ? next / 2 - 3.5 : 0.24 * size
    // větší ostrov se rozkládá víc ke středu mapy, v plné hře by tím narazil do souseda;
    // i při nejčlenitějším břehu musí uprostřed strany zbýt průliv, jinak by se vnitřní moře vysušilo
    const push = this.crowded ? 0 : Math.max(0, Math.min((r - 11.5) * 0.65, next - r - 2.5))
    const shore = noise(this.rng, 6)
    this.each((x, y) => {
      const land = this.map.starts.some((s) => {
        const [dx, dy] = rotate([x - s.x, y - s.y], (4 - s.turn) % 4)
        const limit = r + shore(dx, dy) * 1.5
        return (dx - push) ** 2 + (dy - push) ** 2 <= limit * limit
      })
      if (!land) this.water(x, y)
    })
    const c = (size - 1) / 2
    this.each((x, y) => (x - c) ** 2 + (y - c) ** 2 <= MIDDLE_ISLE && this.land(x, y))
  }

  /** Vysuší vodu odříznutou od moře. Přístav na ní by byl k ničemu, loď by z ní nevyplula. */
  private drain(): void {
    const { size } = this
    const label = labelRegions(groundOf(this.map, -1, true))
    const area = new Map<number, number>()
    for (const l of label) if (l) area.set(l, (area.get(l) ?? 0) + 1)
    const largest = Math.max(...area.values())
    this.each((x, y) => {
      const l = label[y * size + x]
      if (l && area.get(l)! < largest) this.land(x, y)
    })
  }

  /** Dva hráče dělí jedna řeka napříč, čtyři kříž, víc hráčů osm ramen mezi základnami. Brody jsou na všech stranách stejně. */
  private rivers(): void {
    const { size } = this
    const c = (size - 1) / 2
    const bend = noise(this.rng, 8)
    const wave = (s: number): number => (s < 0 ? -bend(-s) : bend(s)) * Math.min(1, Math.abs(s) / 6) * 2
    const width = 0.6 + size / 48
    const ford = size * (this.crowded ? 0.2 : 0.27) // v plné hře dál od základen uprostřed stran
    const river = (along: number, across: number): void | 'ford' | 'water' => {
      if (Math.abs(across - wave(along)) > width) return
      return Math.abs(along) <= 2.5 || Math.abs(Math.abs(along) - ford) <= 2 ? 'ford' : 'water'
    }
    const diagonal = this.images.length === 2
    // ramena v plné hře svírají se stranami 22,5°, takže vedou středem mezi rohem a stranou
    const [cos, sin] = [Math.sqrt(2 + Math.SQRT2) / 2, Math.sqrt(2 - Math.SQRT2) / 2]
    this.each((x, y) => {
      const [dx, dy] = [x - c, y - c]
      const star = (): ReturnType<typeof river>[] => {
        if (dx * dx + dy * dy < (size / 10) ** 2) return ['ford'] // ramena by se u středu slila v jezero
        const lines = [[cos, sin], [sin, cos]].map(([a, b]) => [dx * a + dy * b, dy * a - dx * b])
        return lines.flatMap(([along, across]) => [river(along, across), river(across, -along)])
      }
      const arms = this.crowded ? star() : diagonal ? [river((dx - dy) / Math.SQRT2, (dx + dy) / Math.SQRT2)] : [river(dx, dy), river(dy, -dx)]
      const kind = arms.includes('ford') ? 'ford' : arms.includes('water') ? 'water' : undefined
      if (!kind) return
      this.water(x, y, kind === 'ford')
      if (kind === 'ford') for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) this.take(x + a, y + b)
    })
  }

  private beaches(): void {
    const shore: MapTile[] = []
    this.each((x, y) => {
      const t = this.at(x, y)!
      if (t.terrain === 'water') return
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (this.at(x + a, y + b)?.terrain === 'water') shore.push(t)
    })
    for (const t of shore) t.terrain = 'sand'
  }

  /** Aréna: kolem každé základny prstenec lesa se dvěma vchody. */
  private rings(): void {
    const ring = arenaRing(this.map)
    const gate = arenaGate(ring.wall)
    const side = (this.side = this.rng.chance(0.5) ? [1, 0] : [0, 1])
    for (const s of this.map.starts) {
      for (let far = -2; far <= 4; far++) {
        for (let along = -2; along <= 2; along++) {
          const flank = ring.wall + Math.min(far, 2)
          const doors: Spot[] = [[gate + along, gate + far], side[0] ? [flank, along] : [along, flank]]
          for (const door of doors) {
            const [dx, dy] = rotate(door, s.turn)
            this.land(s.x + dx, s.y + dy)
            this.take(s.x + dx, s.y + dy)
          }
        }
      }
    }
    this.each((x, y) => {
      for (const s of this.map.starts) {
        const [dx, dy] = rotate([x - s.x, y - s.y], (4 - s.turn) % 4)
        const d2 = dx * dx + dy * dy
        if (d2 < ring.from ** 2 || d2 > ring.to ** 2) continue
        const corner = dx > 0 && dy > 0 && Math.abs(dx - gate) <= 2
        const flank = dx * side[0] + dy * side[1] > 0 && Math.abs(dx * side[1] + dy * side[0]) <= 2
        if (!corner && !flank) this.tree(x, y)
        this.take(x, y)
      }
    })
  }

  /** Temný les: mýtina uprostřed a klikaté cesty k ní i podél okrajů. */
  private passages(clearings: number): void {
    const { size, rng } = this
    const c = (size - 1) / 2
    this.disc(c, c, 6, (x, y) => this.land(x, y))
    const jitter = (): number => rng.int(-3, 3)
    const edge = edgeOf(size)
    const start: Spot = [edge, edge]
    const middle: Spot[] = [start, [size * 0.3 + jitter(), size * 0.3 + jitter()], [c, c]]
    const side: Spot[] = [start, [size * 0.3, edge - 1 + jitter()], [size * 0.5, edge - 2 + jitter()], [size * 0.7, edge - 1 + jitter()], [size - 1 - edge, edge]]
    // jen celá čtyřnásobná souměrnost, ať mají všichni stejně cest i na mapě pro dva
    for (let k = 0; k < 4; k++) {
      const turn = ([x, y]: Spot): Spot => {
        const [dx, dy] = rotate([x - c, y - c], k)
        return [dx + c, dy + c]
      }
      this.trail(middle.map(turn))
      this.trail(side.map(turn))
      if (this.crowded) this.trail([[c, edge] as Spot, [c + jitter(), size * 0.3] as Spot, [c, c] as Spot].map(turn))
    }
    this.scatter((clearings * 48 * 48) / size ** 2, RESERVED_GAP + 1, 1, ([x, y], image) =>
      this.disc(...image(x, y), rng.int(3, 4), (a, b) => this.land(a, b)),
    )
  }

  private trail(points: Spot[]): void {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]
      const [bx, by] = points[i]
      const n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)))
      for (let k = 0; k <= n; k++) this.widen(Math.round(ax + ((bx - ax) * k) / n), Math.round(ay + ((by - ay) * k) / n))
    }
  }

  /** Prošlápne cestu širokou tři dlaždice: stromy zmizí, přes vodu vznikne brod. Ložiska nechá být. */
  private widen(cx: number, cy: number): void {
    for (let y = cy - 1; y <= cy + 1; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) {
        const t = this.at(x, y)
        if (t?.terrain === 'water') this.water(x, y, true)
        else if (t?.resource === 'wood' && !this.isBaseWood(x, y)) this.land(x, y)
      }
    }
  }
  private isBaseWood(x: number, y: number): boolean {
    return this.isTaken(x, y) && this.startDist(x, y) <= BASE_CLEAR + 1
  }

  // ---- suroviny ----
  /** Každá základna dostane totéž, jen pootočené: dvakrát les, keře, zlato a kámen. */
  bases(): void {
    const { rng, recipe, type } = this
    const { base } = recipe
    for (const s of this.map.starts) {
      for (let y = -6; y <= 7; y++) {
        for (let x = -5; x <= 5; x++) {
          if (x * x + y * y > 20 && !(x >= -3 && x <= 1 && y >= 0)) continue // dvůr a kasárna
          const [dx, dy] = rotate([x, y], s.turn)
          this.take(s.x + dx, s.y + dy)
        }
      }
    }
    // směry na jih a na střed mapy zůstávají volné jako cesta ven
    const slots: Spot[] = [[8, 1], [6, -6], [0, -7], [-5, -5], [-7, 0], [-7, 5]]
    for (let i = slots.length - 1; i > 0; i--) {
      const j = rng.int(0, i)
      ;[slots[i], slots[j]] = [slots[j], slots[i]]
    }
    const plan: [ResourceKind, number][] = [['wood', base.wood], ['wood', base.wood], ['food', base.berries], ['gold', base.gold], ['stone', base.stone]]
    if (type === 'islands') plan.push(['wood', base.wood])
    plan.forEach(([kind, count], i) => {
      const shape = this.shape()
      for (const s of this.map.starts) this.deposit(kind, count, this.aroundStart(s, slots[i], shape))
    })
    this.stragglers()
    if (type === 'islands') this.islandExtras()
    this.own = this.taken.slice()
  }

  /** Pár osamocených stromů blízko Town Center na první dřevo. */
  private stragglers(): void {
    const spots = this.shape().filter(([x, y]) => x * x + y * y > 0)
    const near: Spot[] = spots.map(([x, y]) => [x + 3 * Math.sign(x || 1), y + 3 * Math.sign(y || 1)])
    let left = 4
    for (const at of near) {
      const places = this.map.starts.map((s): Spot => {
        const [dx, dy] = rotate(at, s.turn)
        return [s.x + dx, s.y + dy]
      })
      // jen kde je volno i kolem, ať strom nikomu nezahradí cestu
      if (at[0] ** 2 + at[1] ** 2 > 49 || !places.every(([x, y]) => this.isLand(x, y, 0) && !this.neighboursTree(x, y))) continue
      for (const [x, y] of places) this.deposit('wood', 1, [[x, y]])
      if (--left === 0) return
    }
  }
  private neighboursTree(x: number, y: number): boolean {
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (this.at(x + a, y + b)?.resource) return true
    return false
  }

  private aroundStart(s: StartSpot, [cx, cy]: Spot, shape: Spot[]): Spot[] {
    return shape.map(([x, y]) => {
      const [dx, dy] = rotate([cx + x, cy + y], s.turn)
      return [s.x + dx, s.y + dy]
    })
  }

  /** Roh mapy za základnou zaroste lesem. Na větších ostrovech je dál od základny ještě jedna sada. */
  private islandExtras(): void {
    this.each((x, y) => {
      const behind = this.map.starts.some((s) => {
        const [dx, dy] = rotate([x - s.x, y - s.y], (4 - s.turn) % 4)
        const d = Math.sqrt(dx * dx + dy * dy)
        return dx < 0 && dy < 0 && d > BASE_CLEAR + 1 && d <= this.startDist(x, y) // u souseda ne
      })
      if (behind) this.tree(x, y)
    })
    if (this.size === 60) return
    const reach = Math.round(this.size * 0.4)
    for (const [kind, count] of [['wood', 24], ['food', 10], ['gold', 7], ['stone', 5]] as [ResourceKind, number][]) {
      const shape = this.shape()
      for (let attempt = 0; attempt < 200; attempt++) {
        const at: Spot = [this.rng.int(-6, reach), this.rng.int(-6, reach)]
        const ok = this.map.starts.every((s) => {
          const [dx, dy] = rotate(at, s.turn)
          const d = Math.sqrt(at[0] ** 2 + at[1] ** 2)
          return d >= RESERVED_GAP && d <= this.startDist(s.x + dx, s.y + dy) && this.at(s.x + dx, s.y + dy) && this.isLand(s.x + dx, s.y + dy, 2)
        })
        if (!ok) continue
        for (const s of this.map.starts) this.deposit(kind, count, this.aroundStart(s, at, shape))
        break
      }
    }
  }

  /** Sporná ložiska mimo základny a lesy v krajině. */
  contested(): void {
    const { recipe, rng, size } = this
    const c = Math.floor((size - 1) / 2)
    const shift = arenaShift(this.type, this.map)
    this.deposit('gold', recipe.middleGold, this.shape().map(([x, y]) => [c + x, c + y]))
    const patches: [ResourceKind, number, number][] = [['gold', recipe.gold, 6], ['stone', recipe.stone, 5], ['food', recipe.berries, 7]]
    for (const [kind, sets, count] of patches) {
      let shape: Spot[] = []
      this.scatter(sets, RESERVED_GAP + shift, 2, ([x, y], image) => {
        if (image === this.images[0]) shape = this.shape()
        this.deposit(kind, count, shape.map(([dx, dy]) => image(x + dx, y + dy)))
      })
    }
    this.scatter(recipe.forests, BASE_CLEAR + 5 + shift, 1, ([x, y], image) => {
      this.disc(...image(x, y), rng.int(...recipe.forestSize), (a, b) => this.tree(a, b))
    })
  }

  /**
   * Na souši musí jít dojít od každé základny ke každé, doprostřed i ke každému ložisku.
   * Kde to nejde, cesta se prošlápne.
   */
  connect(): void {
    if (this.type === 'islands') return
    const { size } = this
    const [first, ...others] = this.map.starts
    const c = Math.floor((size - 1) / 2)
    const mustReach: { x: number; y: number; tiles?: Spot[] }[] = [...others, this.openTile(c, c)]
    for (const tiles of this.deposits) if (tiles.length) mustReach.push({ x: tiles[0][0], y: tiles[0][1], tiles })
    let label = labelRegions(this.map)
    for (const to of mustReach) {
      const home = label[first.y * size + first.x]
      const near = (x: number, y: number): boolean => {
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (this.at(x + a, y + b) && label[(y + b) * size + x + a] === home) return true
        return false
      }
      if (to.tiles ? to.tiles.some(([x, y]) => near(x, y)) : label[to.y * size + to.x] === home) continue
      this.breakThrough(first, to)
      label = labelRegions(this.map)
    }
    if (this.type === 'arena') this.aroundRings()
  }

  private aroundRings(): void {
    const { size, map } = this
    const { wall } = arenaRing(map)
    const closed = map.tiles.map((_, i) => map.starts.some((s) => {
      const [dx, dy] = rotate([(i % size) - s.x, Math.floor(i / size) - s.y], (4 - s.turn) % 4)
      return dx * dx + dy * dy < (wall + 0.5) ** 2 || arenaWall(wall, dx, dy)
    }))
    const inside = (x: number, y: number): boolean => closed[y * size + x]
    const ways: Spot[] = [[arenaGate(wall), arenaGate(wall) + 4], this.side[0] ? [wall + 2, 0] : [0, wall + 2]]
    const [first, ...others] = ways.flatMap((out) => map.starts.map((s) => {
      const [dx, dy] = rotate(out, s.turn)
      return { x: s.x + dx, y: s.y + dy }
    }))
    const c = Math.floor((size - 1) / 2)
    for (const goal of [...others, this.openTile(c, c)]) {
      const label = labelRegions(map, (i) => map.tiles[i].blocked || closed[i])
      if (label[goal.y * size + goal.x] && label[goal.y * size + goal.x] === label[first.y * size + first.x]) continue
      this.breakThrough(first, goal, inside)
    }
  }

  openFords(): void {
    if (this.type !== 'rivers') return
    const { size, map } = this
    const { tiles } = map
    const wet = (i: number): boolean => tiles[i].terrain === 'water' || tiles[i].terrain === 'shallow'
    const byFord = (i: number, reach: number): boolean => this.around(i, reach).some((k) => tiles[k].terrain === 'shallow')
    const price = (t: MapTile, x: number, y: number): number => {
      const i = y * size + x
      if (t.resource && (wet(i) || this.own[i])) return Infinity
      return wet(i) ? 1e4 : t.resource ? 100 : 1
    }
    const bank = labelRegions(map, wet)
    const landing = labelRegions(map, (i) => wet(i) || !byFord(i, 2))
    const shores = new Map<number, number[]>()
    landing.forEach((l, i) => l && byFord(i, 1) && shores.set(l, [...(shores.get(l) ?? []), i]))
    const hubs = new Map(map.starts.map((s) => [bank[s.y * size + s.x], s.y * size + s.x]))
    for (const shore of shores.values()) {
      const walk = labelRegions(map, (i) => wet(i) || tiles[i].blocked)
      const hub = hubs.get(bank[shore[0]])
      if (hub === undefined) hubs.set(bank[shore[0]], shore.find((i) => walk[i]) ?? shore[0])
      if (hub === undefined || shore.some((i) => walk[i] && walk[i] === walk[hub])) continue
      const ford = shore.flatMap((i) => this.around(i, 1)).filter((i) => tiles[i].terrain === 'shallow')
      const lane = this.route(hub, ford, price)
      const deep = lane.filter((i) => tiles[i].terrain === 'water').flatMap((i) => this.around(i))
      for (const i of deep) if (tiles[i].terrain === 'water' && !tiles[i].resource) this.water(i % size, Math.floor(i / size), true)
      for (const i of lane.flatMap((k) => this.around(k))) this.taken[i] = 1
      const gap = lane.filter((i) => tiles[i].resource)
      const wide = new Set(gap.flatMap((i) => this.around(i)).filter((i) => tiles[i].resource && !wet(i) && !this.own[i]))
      this.shiftAside(wide.size <= WIDE_GAP_TILES ? [...wide] : gap, bank)
    }
  }

  private around(i: number, reach = 2): number[] {
    const { size } = this
    const out: number[] = []
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (Math.abs(a) + Math.abs(b) <= reach && this.at((i % size) + a, Math.floor(i / size) + b)) out.push(i + a + b * size)
    return out
  }

  private shiftAside(from: number[], bank: Uint16Array): void {
    const { size, map } = this
    const { tiles } = map
    const lifted = from.map((i) => tiles[i])
    for (const i of from) tiles[i] = { terrain: 'grass', resource: null, amount: 0, blocked: false }
    const walk = labelRegions(map)
    const home = walk[map.starts[0].y * size + map.starts[0].x]
    from.forEach((i, n) => {
      const resource = lifted[n].resource!
      let best = i
      let least = Infinity
      for (let q = 0; q < tiles.length; q++) {
        const away = ((i % size) - (q % size)) ** 2 + (Math.floor(i / size) - Math.floor(q / size)) ** 2
        if (away >= least || bank[q] !== bank[i] || walk[q] !== home) continue
        const cost = away + 150 / (1 + this.around(q).filter((k) => tiles[k].resource === resource).length)
        if (cost >= least || !this.hasRoom(q, resource)) continue
        best = q
        least = cost
      }
      tiles[best] = lifted[n]
    })
  }

  private hasRoom(i: number, kind: ResourceKind): boolean {
    const { size, map } = this
    const [x, y] = [i % size, Math.floor(i / size)]
    if (map.tiles[i].blocked || this.taken[i] || this.startDist(x, y) <= BASE_CLEAR + 1) return false
    if (this.around(i).some((k) => map.tiles[k].terrain === 'water' || map.tiles[k].terrain === 'shallow' || (map.tiles[k].resource ?? kind) !== kind)) return false
    const ring: Spot[] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]
    const free = ring.map(([a, b]) => this.at(x + a, y + b)?.blocked === false)
    return free.filter((f, k) => f && !free[(k + 7) % 8]).length <= 1
  }

  // ---- ryby ----
  /** Hejna přijdou až nakonec, ať nepohnou ničím jiným. Každé má obraz u všech stran mapy. */
  fish(): void {
    const plan = FISH[this.type]
    if (!plan) return
    const step = sizeStep(this.size)
    this.shoals(plan.shore[step], FISH_AMOUNT.shore, (x, y) => this.nearLand(x, y, 1) && (this.type !== 'islands' || this.startDist(x, y) <= this.size * 0.36))
    this.shoals(plan.deep[step], FISH_AMOUNT.deep, (x, y) => !this.nearLand(x, y, 2))
  }

  private shoals(count: number, amount: number, fits: (x: number, y: number) => boolean): void {
    let left = Math.round(count / this.images.length)
    const spots: Spot[] = []
    this.each((x, y) => this.images.every((im) => this.at(...im(x, y))?.terrain === 'water' && fits(...im(x, y))) && spots.push([x, y]))
    while (left > 0 && spots.length) {
      const [[x, y]] = spots.splice(this.rng.int(0, spots.length - 1), 1)
      const places = this.images.map((im) => im(x, y))
      const apart = places.every((p, i) => !this.fishNear(...p) && places.every((q, j) => i === j || (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > 8))
      if (!apart) continue
      for (const p of places) Object.assign(this.at(...p)!, { resource: 'food', amount })
      left--
    }
  }
  private fishNear(x: number, y: number): boolean {
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (this.at(x + a, y + b)?.terrain === 'water' && this.at(x + a, y + b)!.resource) return true
    return false
  }
  /** Je v okolí volná souš, odkud se dá lovit? */
  private nearLand(x: number, y: number, r: number): boolean {
    for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (this.at(x + a, y + b)?.blocked === false) return true
    return false
  }

  private openTile(cx: number, cy: number): { x: number; y: number } {
    for (let r = 0; ; r++) {
      for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (this.at(x, y)?.blocked === false) return { x, y }
    }
  }

  /** Nejlevnější cesta přes překážky: lesem raději než vodou, ložisky co nejméně. */
  private breakThrough(from: { x: number; y: number }, to: { x: number; y: number }, shut?: (x: number, y: number) => boolean): void {
    const { size } = this
    const price = (t: MapTile, x: number, y: number): number =>
      shut?.(x, y) ? 1e6 : !t.blocked ? 1 : t.terrain === 'water' ? 9 : t.resource === 'wood' && !this.isBaseWood(x, y) ? 4 : 200
    const end = to.y * size + to.x
    for (const i of this.route(from.y * size + from.x, [end], price)) {
      const [x, y] = [i % size, Math.floor(i / size)]
      this.widen(x, y)
      const t = this.at(x, y)!
      if (t.blocked && (i !== end || !t.resource)) this.land(x, y)
    }
  }

  private route(start: number, ends: number[], price: (t: MapTile, x: number, y: number) => number): number[] {
    const { size } = this
    const cost = new Float64Array(size * size).fill(Infinity)
    const came = new Int32Array(size * size).fill(-1)
    const done = new Uint8Array(size * size)
    const open = new Heap()
    const path: number[] = []
    cost[start] = 0
    open.push(start, 0)
    while (open.size) {
      const cur = open.pop()
      if (done[cur]) continue
      done[cur] = 1
      const x = cur % size
      const y = (cur - x) / size
      if (ends.includes(cur)) {
        for (let i = cur; i >= 0; i = came[i]) path.push(i)
        break
      }
      for (let side = 0; side < 4; side++) {
        const nx = side === 0 ? x + 1 : side === 1 ? x - 1 : x
        const ny = side === 2 ? y + 1 : side === 3 ? y - 1 : y
        const next = ny * size + nx
        const t = this.at(nx, ny)
        if (!t || cost[cur] + 1 >= cost[next]) continue // levněji než za jedna to nejde
        const c = cost[cur] + price(t, nx, ny)
        if (c >= cost[next]) continue
        cost[next] = c
        came[next] = cur
        open.push(next, c)
      }
    }
    return path
  }
}

/** Ze stejného nastavení vznikne vždy stejná mapa. */
export function generateMap(seed: number, size: number, type: MapType = 'arabia', players = 2): GameMap {
  const p = new Painter(seed, size, type, players)
  p.landscape()
  p.bases()
  p.contested()
  p.connect()
  p.fish()
  p.openFords()
  return p.map
}
