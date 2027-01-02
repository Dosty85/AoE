import { GameMap, tileAt } from '../types'
import { BUILDING_RADIUS, Cost } from '../constants'
import type { AnimalKind } from '../data/animals'
import { BUILDINGS } from '../data/buildings'
import { Axis, BuildingKind, Entity, Footprint, GameState, Player, TrainItem, Vec, buildProgress, clearOrders, defOf, entityById, footprintDist, footprintTiles, isAnimal, isGate, isGatherer, isUnit, isWorker, reachOf, setBuildingBlocked, spawn } from './state'
import { resume, ringBell } from './bell'
import { buildBlock, researchBlock, trainBlock } from './availability'
import { mayWorkOn, needsWork, startBuilding } from './build'
import { allied, hostile, negotiate } from './diplomacy'
import { startGathering } from './economy'
import { preyNear, startHunting } from './hunt'
import { gatherAt } from './farm'
import { letOut, startHiding } from './garrison'
import { give, trade } from './market'
import { SeenSite, sitesFor, siteUnder } from './legends/sites'
import { pushGold } from './nature/places'
import { isMonk, monkTarget } from './monk'
import { groupMove, halt, keepPace, rerouteAround, spotsInFormation } from './movement'
import { MAX_PLAN, PlanStep, append, isFree, mayOrder, returnOf } from './plan'
import { nearestWalkable, walkable } from './pathfinding'
import { settle } from './purse'
import { pushRelics, startFetching } from './relics'
import { canSee, isExplored, knownById, secretlyCleared, secretlyGrown } from './sight'
import { hasStance, setStance, returning } from './stance'
import { Formation, canForm, middleOf } from './formation'
import { startBombarding } from './bombard'
import { forgetSurvey, roomNear } from './spots'
import { buildingDef, currentKind, techDef, unitDef } from './stats'
import type { Command } from './step'
import { startUnloading } from './transport'
import { drop } from './victory'
import { skipVisit, startVisit } from './visit'
import { afloat, groundFor, onShore, shoreFree } from './water'
import { isLured, isMerchant, isSpared, staysPut } from './wild'

const AUTO_IDLE = 10 // odkud přijdou na stavbu bez určených stavitelů nečinní vesničané
const AUTO_CREW = 3
const MAX_LINE = 60 // dílků zdi na jeden příkaz
const STARTS = 30 // kolik jednotek jednoho hráče si v jednom kroku vezme další rozkaz z fronty, hledání cest něco stojí

export { canAfford } from './purse'

/** Lze na (cx,cy) s daným poloměrem postavit budovu? Přístav (`shore`) jen na břeh. Jednotky neřeší, viz siteFree. */
export function canPlace(map: GameMap, cx: number, cy: number, radius: number, shore = false): boolean {
  if (shore) return shoreFree(map, cx, cy, radius)
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const t = tileAt(map, cx + dx, cy + dy)
      if (!t || t.blocked || t.farm || t.terrain === 'water' || t.terrain === 'shallow') return false
    }
  }
  return true
}

/** Překáží jednotka stavbě? Obr stavby překračuje. */
const standsOn = (e: Entity, gx: number, gy: number, radius: number): boolean =>
  isUnit(e.kind) && e.kind !== 'giant' && Math.max(Math.abs(Math.round(e.x) - gx), Math.abs(Math.round(e.y) - gy)) <= radius

/** Vlastní dílek zdi, který může nahradit brána. */
const ownWall = (state: GameState, player: number, gx: number, gy: number): Entity | undefined =>
  state.entities.find((e) => e.x === gx && e.y === gy && e.owner === player && defOf(e.kind).classes.includes('wall') && !isGate(e))

export function gateAxis(state: GameState, player: number, gx: number, gy: number): Axis {
  let [alongX, alongY] = [0, 0]
  for (const e of state.entities) {
    if (e.owner !== player || !defOf(e.kind).classes.includes('wall')) continue
    for (const { x, y } of footprintTiles(e)) {
      if (y === gy && x !== gx && Math.abs(x - gx) <= 2) alongX++
      if (x === gx && y !== gy && Math.abs(y - gy) <= 2) alongY++
    }
  }
  return alongY > alongX ? 'y' : 'x'
}

function plotsOf(state: GameState, player: number, kind: BuildingKind, x: number, y: number): Footprint[] {
  const radius = BUILDING_RADIUS[kind]
  if (!BUILDINGS[kind].gate) return [{ x, y, radius }]
  const tiles = footprintTiles({ x, y, radius, axis: gateAxis(state, player, x, y) })
  return tiles.filter((t) => !ownWall(state, player, t.x, t.y)).map((t) => ({ ...t, radius: 0 }))
}

/** Zná hráč celé místo, na které chce stavět? */
export const siteKnown = (state: GameState, player: number, kind: BuildingKind, gx: number, gy: number): boolean =>
  plotsOf(state, player, kind, gx, gy).every((p) => footprintTiles(p).every(({ x, y }) => !tileAt(state.map, x, y) || isExplored(state, player, x, y)))

/** Volné místo pro budovu i s ohledem na jednotky: cizí překáží, vlastní uhnou a cizí, o kterých hráč neví, taky. Postava, která drží místo, a legendární místo překáží vždycky, obr nikdy. */
export function siteFree(state: GameState, player: number, kind: BuildingKind, gx: number, gy: number): boolean {
  if (!siteKnown(state, player, kind, gx, gy)) return false
  return plotsOf(state, player, kind, gx, gy).every(({ x, y, radius }) => {
    if (!canPlace(state.map, x, y, radius, onShore(kind)) || siteUnder(state, x, y, radius)) return false
    return !state.entities.some((e) => e.owner !== player && !isAnimal(e.kind) && standsOn(e, x, y, radius) && (staysPut(e) || canSee(state, player, e)))
  })
}

/** Kdo z nich poslouchá. */
const units = (state: GameState, ids: number[]): Entity[] =>
  [...new Set(ids)].map((id) => entityById(state, id)).filter((e): e is Entity => !!e && isUnit(e.kind) && !isLured(e))

const workers = (state: GameState, ids: number[]): Entity[] => units(state, ids).filter(isWorker)

/** Stavitelé, když je hráč neurčil: nečinní poblíž, jinak nejbližší vesničan. */
function pickBuilders(state: GameState, player: number, gx: number, gy: number): Entity[] {
  const all = state.entities
    .filter((e) => e.owner === player && isWorker(e) && e.task !== 'build' && !e.duty && !isLured(e))
    .map((e) => ({ e, idle: isFree(e) && !e.plan.length, d: Math.hypot(e.x - gx, e.y - gy) }))
    .sort((a, b) => a.d - b.d)
  const idle = all.filter((c) => c.idle && c.d <= AUTO_IDLE).slice(0, AUTO_CREW)
  return (idle.length ? idle : all.slice(0, 1)).map((c) => c.e)
}

/** Založí staveniště, když je kde a za co. Brána nahradí vlastní dílky zdi. Cesty kolem přepočítá volající. */
function place(state: GameState, player: number, wanted: BuildingKind, gx: number, gy: number): Entity | null {
  const p = state.players[player]
  if (!p || p.out) return null
  const kind = currentKind(p, wanted)
  if (!siteFree(state, player, kind, gx, gy) || buildBlock(state, player, kind)) return null
  const axis = BUILDINGS[kind].gate ? gateAxis(state, player, gx, gy) : undefined
  const walls = axis ? footprintTiles({ x: gx, y: gy, radius: BUILDING_RADIUS[kind], axis }).map((t) => ownWall(state, player, t.x, t.y)) : []
  if (walls.length) state.entities = state.entities.filter((e) => !walls.includes(e))
  const { cost, time } = buildingDef(p, kind)
  settle(p, cost, -1)
  const site = spawn(state, player, kind, gx, gy, time, axis)
  pushRelics(state, site)
  pushGold(state, site)
  forgetSurvey(state)
  return site
}

/** Legendární místo, které stavbě překáží a hráč o něm neví. */
function hiddenLegend(state: GameState, player: number, gx: number, gy: number, radius: number): SeenSite | undefined {
  const legend = siteUnder(state, gx, gy, radius)
  return legend && !sitesFor(state, player).some((s) => s.id === legend.id) ? legend : undefined
}

/** Překáží stavbě ložisko, o kterém hráč neví? */
function hiddenOre(state: GameState, player: number, gx: number, gy: number, radius: number): boolean {
  for (let y = gy - radius; y <= gy + radius; y++) {
    for (let x = gx - radius; x <= gx + radius; x++) if (tileAt(state.map, x, y)?.resource && secretlyGrown(state, player, x, y)) return true
  }
  return false
}

/** Stavitelé se jdou podívat na místa, kde se stavět nedalo, a pak případně stavět. */
function goLook(state: GameState, player: number, { ids, queue }: { ids: number[]; queue?: true }, spots: Vec[], site?: Entity): void {
  const [at] = spots
  const chosen = workers(state, ids).filter((e) => e.owner === player)
  const crew = chosen.length ? chosen : pickBuilders(state, player, at.x, at.y)
  const [first, ...rest]: PlanStep[] = spots.map(({ x, y }) => ({ type: 'move', tx: x, ty: y }))
  const now = queue && chosen.length ? append(crew, first, readyToBuild) : crew
  // koho hra vybrala sama, ten se pak vrátí ke své práci; bez přírody nikdy nechodil zpátky a zůstává to tak
  const back = new Map(chosen.length || !state.nature ? [] : crew.map((e) => [e, jobOf(e)]))
  now.forEach(clearOrders)
  groupMove(state, now, at.x, at.y)
  if (site) rest.push({ type: 'assist', buildingId: site.id })
  for (const step of rest) append(crew, step, () => false)
  for (const [e, steps] of back) e.plan = [...rest, ...steps].slice(0, MAX_PLAN)
}

/** K čemu se vrátit, i s tím, co těžil, kdyby to mezitím došlo. */
const jobOf = (e: Entity): PlanStep[] => returnOf(e).map((s, i) => (!i && s.type === 'gather' && e.gather ? { ...s, kind: e.gather.kind } : s))

/** Místo zabírá budova, stojící postava, legendární místo nebo ložisko, o kterém hráč neví. Z mlčení by ji poznal, tak se tam stavitelé jdou podívat. */
function lookAtSite(state: GameState, cmd: Extract<Command, { type: 'build' }>): void {
  const { player, kind: wanted, gx, gy } = cmd
  const p = state.players[player]
  if (!p || p.out) return
  const kind = currentKind(p, wanted)
  const plots = plotsOf(state, player, kind, gx, gy)
  const secret = plots.some(({ x, y, radius }) => hiddenLegend(state, player, x, y, radius) || hiddenOre(state, player, x, y, radius))
  if ((cmd.queue || plots.some(({ x, y, radius }) => siteUnder(state, x, y, radius))) && !secret) return
  const inWay = state.entities.filter((e) => plots.some(({ x, y, radius }) => {
    const [rx, ry] = reachOf(e)
    return isUnit(e.kind) ? staysPut(e) && standsOn(e, x, y, radius) : Math.abs(e.x - x) <= radius + rx && Math.abs(e.y - y) <= radius + ry
  }))
  if ((!inWay.length && !secret) || inWay.some((e) => knownById(state, player, e.id))) return
  if (!siteKnown(state, player, kind, gx, gy) || buildBlock(state, player, kind)) return
  goLook(state, player, cmd, [{ x: gx, y: gy }])
}

/** Těžba sama nekončí, od ní se jde stavět hned. */
const readyToBuild = (e: Entity): boolean => isFree(e) || e.task === 'gather'

/** Pošle na stavbu vybrané vesničany, a když hráč nikoho nevybral, někoho najde. */
function sendCrew(state: GameState, player: number, { ids, queue }: { ids: number[]; queue?: true }, site: Entity): void {
  let chosen = workers(state, ids).filter((e) => e.owner === player)
  if (queue && chosen.length) {
    chosen = append(chosen, { type: 'assist', buildingId: site.id }, readyToBuild)
    if (!chosen.length) return
  } else for (const e of chosen) e.plan = []
  for (const e of chosen.length ? chosen : pickBuilders(state, player, site.x, site.y)) {
    const { gather } = e
    clearOrders(e)
    halt(state, e)
    // koho hra vybrala sama, ten se po stavbě vrátí ke své práci
    if (!chosen.length) e.gather = gather
    if (!startBuilding(state, e, site) && gather && !chosen.length) startGathering(state, e, gather)
  }
}

/** Dílky zdi od–do: šikmo a pak rovně. Šikmá řada je neprůchozí stejně jako rovná. */
export function lineTiles(gx: number, gy: number, tx: number, ty: number): { gx: number; gy: number }[] {
  const n = Math.min(MAX_LINE, Math.max(Math.abs(tx - gx), Math.abs(ty - gy)))
  return Array.from({ length: n + 1 }, (_, i) => ({
    gx: gx + Math.sign(tx - gx) * Math.min(i, Math.abs(tx - gx)),
    gy: gy + Math.sign(ty - gy) * Math.min(i, Math.abs(ty - gy)),
  }))
}

function buildLine(state: GameState, cmd: Extract<Command, { type: 'buildLine' }>): void {
  const { player } = cmd
  const { classes, gate } = BUILDINGS[cmd.kind]
  if (!classes.includes('wall') || gate) return
  const sites: Entity[] = []
  const gaps = new Map<number, Vec>() // kde zeď nepustilo místo, o kterém hráč neví, z mezery by ho poznal
  for (const { gx, gy } of lineTiles(cmd.gx, cmd.gy, cmd.tx, cmd.ty)) {
    const site = place(state, player, cmd.kind, gx, gy)
    if (site) sites.push(site)
    else {
      // ložisko číslo nemá, zastoupí ho dlaždice
      const secret = hiddenLegend(state, player, gx, gy, 0)?.id ?? (hiddenOre(state, player, gx, gy, 0) ? -1 - gy * state.map.size - gx : null)
      if (secret !== null && !gaps.has(secret) && isGap(state, player, cmd.kind, gx, gy)) gaps.set(secret, { x: gx, y: gy })
    }
  }
  if (sites.length) rerouteAround(state, sites)
  if (gaps.size) {
    if (!cmd.queue) for (const e of workers(state, cmd.ids)) if (e.owner === player) e.plan = []
    goLook(state, player, cmd, [...gaps.values()], sites[0])
  } else if (sites.length) sendCrew(state, player, cmd, sites[0])
}

/** Stál by tu dílek zdi, kdyby nebylo legendární místo nebo ložisko, o kterém hráč neví? */
function isGap(state: GameState, player: number, wanted: BuildingKind, gx: number, gy: number): boolean {
  const p = state.players[player]
  if (!p || p.out) return false
  const kind = currentKind(p, wanted)
  return siteKnown(state, player, kind, gx, gy) && (canPlace(state.map, gx, gy, 0) || hiddenOre(state, player, gx, gy, 0)) && !buildBlock(state, player, kind)
}

function demolish(state: GameState, id: number): void {
  const e = entityById(state, id)
  if (!e || e.hp <= 0 || isLured(e)) return // zbořená zmizí až na konci kroku, cenu nevrací dvakrát
  // za nedostavěné se vrátí část ceny, za nezačaté všechno
  if (e.buildLeft > 0 && !isUnit(e.kind)) settle(state.players[e.owner], buildingDef(state.players[e.owner], e.kind).cost, 1 - buildProgress(e))
  e.hp = 0
  e.hurtBy = -1 // za vlastní demolici odměna není
}

function wayOut(state: GameState, gate: Entity, e: Entity): Vec[] {
  const ground = groundFor(state.map, e)
  const ahead = e.path.findIndex((p) => footprintDist(gate, Math.round(p.x), Math.round(p.y)) > 0)
  if (ahead >= 0 && walkable(ground, Math.round(e.path[ahead].x), Math.round(e.path[ahead].y))) return e.path.slice(0, ahead + 1)
  const away = (t: Vec): number => Math.hypot(t.x - e.x, t.y - e.y)
  const beside = footprintTiles({ ...gate, radius: gate.radius + 1, axis: null }).filter((t) => footprintDist(gate, t.x, t.y) === 1 && walkable(ground, t.x, t.y))
  const out = beside.sort((a, b) => away(a) - away(b))[0] ?? nearestWalkable(ground, Math.round(e.x), Math.round(e.y))
  return out ? [out] : []
}

function lockGate(state: GameState, id: number, on: boolean): void {
  const gate = entityById(state, id)
  if (!gate || !isGate(gate) || gate.buildLeft > 0 || gate.hp <= 0 || gate.locked === on) return
  const inside = state.entities.filter((e) => isUnit(e.kind) && e.hp > 0 && e.kind !== 'giant' && footprintDist(gate, Math.round(e.x), Math.round(e.y)) === 0)
  gate.locked = on
  setBuildingBlocked(state, gate, true)
  forgetSurvey(state)
  if (!on) return
  const leaving = inside.map((e) => ({ e, from: { x: e.x, y: e.y }, way: wayOut(state, gate, e) }))
  for (const { e, way } of leaving) Object.assign(e, way[way.length - 1])
  rerouteAround(state, [gate])
  for (const { e, from, way } of leaving) Object.assign(e, from, { path: [...way, ...e.path] })
}

function rally(state: GameState, id: number, gx: number, gy: number): void {
  const b = entityById(state, id)
  const tile = tileAt(state.map, gx, gy)
  if (!b || isUnit(b.kind) || !tile) return
  // shromaždiště na budově samotné = zrušit
  const self = Math.max(Math.abs(gx - b.x), Math.abs(gy - b.y)) <= b.radius
  b.rally = self ? null : { x: gx, y: gy, resource: isExplored(state, b.owner, gx, gy) && !secretlyGrown(state, b.owner, gx, gy) ? tile.resource : null, beast: preyNear(state, b.owner, gx, gy)?.kind as AnimalKind | undefined }
}

function enqueue(p: Player, b: Entity, kind: TrainItem['kind'], { cost, time }: { cost: Cost; time: number }): void {
  settle(p, cost, -1)
  b.queue.push({ kind, left: time, total: time, paid: cost })
}

/** Útok na to, co hráč vidí. Na zapamatovanou budovu se jde tam, kde stála, a bojuje se s tím, kdo tam je. */
function attack(state: GameState, ids: number[], targetId: number): void {
  const blind: Entity[] = []
  for (const e of units(state, ids)) {
    const foe = knownById(state, e.owner, targetId)
    if (!foe) continue
    if (isMerchant(foe)) {
      startVisit(state, [e], foe.id) // nebojuje se s ním, okrade se
      continue
    }
    const foreign = hostile(state, e.owner, foe.owner)
    if (isAnimal(foe.kind) && isWorker(e) && (foreign || foe.owner === e.owner)) {
      clearOrders(e)
      startHunting(state, e, foe)
      continue
    }
    if (e.id === foe.id || foe.hp <= 0 || !foreign || isSpared(state, foe)) continue
    if (isMonk(e) ? !monkTarget(state, e, foe) : !defOf(e.kind).attack) continue
    clearOrders(e)
    if (canSee(state, e.owner, foe)) Object.assign(e, { target: foe.id, seenAt: state.tick })
    else blind.push(e)
  }
  const place = blind.length && knownById(state, blind[0].owner, targetId)
  if (place) marchTo(state, blind, place.x, place.y)
}

/** Přesun, při kterém jednotky napadnou, koho potkají. */
function marchTo(state: GameState, movers: Entity[], tx: number, ty: number): void {
  groupMove(state, movers, tx, ty)
  for (const e of movers) {
    const { x, y } = e.path[e.path.length - 1] ?? e
    Object.assign(e, { task: 'attackMove', dest: { x, y } })
  }
}

const SAME_ARMY = 12 // jak daleko od středu smí být cíle pochodu, aby šlo o jednu skupinu

/** Zapamatuje si tvar a hned se do něj srovná: kdo stojí, na místě, kdo jde, v cíli, kdo bojuje, až dobojuje. Hlídku to nepřeruší. */
function setFormation(state: GameState, crew: Entity[], formation: Formation): void {
  const able = crew.filter((e) => canForm(e.kind))
  for (const e of able) e.formation = formation
  if (formation === 'none') {
    for (const e of able) e.regroup = false
    return
  }
  const end = (e: Entity): Vec => e.path[e.path.length - 1] ?? e
  const goingBack = (e: Entity): boolean => e.regroup || returning(e) // to není rozkaz hráče
  const ready = able.filter((e) => !e.plan.length && !e.duty)
  const calm = ready.filter((e) => e.target === null)
  const fighting = ready.filter((e) => e.target !== null && e.task === 'idle')
  const standing = [...calm.filter((e) => e.task === 'idle' && (!e.path.length || goingBack(e))), ...fighting]
  const walking = calm.filter((e) => e.task === 'idle' && e.path.length && !goingBack(e))
  const attacking = calm.filter((e) => e.task === 'attackMove' && e.path.length)
  for (const group of [standing, walking, attacking]) {
    if (group.length < 2) continue
    const to = middleOf(group === standing ? group : group.map(end))
    if (group !== standing && group.some((e) => Math.hypot(end(e).x - to.x, end(e).y - to.y) > SAME_ARMY)) continue // každý jde jinam
    if (group === standing) {
      const before = new Map(fighting.map((e) => [e, e.path]))
      for (const e of group) Object.assign(e, { pace: 0, spot: null, ...(!before.has(e) && { post: null }) })
      groupMove(state, group, to.x, to.y)
      for (const e of group) e.regroup = fighting.length > 0 && e.spot !== null
      before.forEach((path, e) => (e.path = path)) // místo má, ale napřed dobojuje
      continue
    }
    if (group === attacking) marchTo(state, group, to.x, to.y)
    else groupMove(state, group, to.x, to.y)
  }
}

/** Rozkaz ve frontě plní každý sám, proto dostane svoje místo ve formaci už teď. False = formaci nemají. */
function queueInFormation(state: GameState, crew: Entity[], step: PlanStep): boolean {
  if (step.type !== 'move' && step.type !== 'attackMove' && step.type !== 'patrol') return false
  if (crew.every(isFree) && crew.every((e) => !e.plan.length)) return false // vyrazí hned a společně
  const last = (e: Entity): Vec => {
    const s = e.plan[e.plan.length - 1]
    return s && 'tx' in s ? { x: s.tx, y: s.ty } : (e.dest ?? e.path[e.path.length - 1] ?? e)
  }
  const spots = crew.length > 1 && spotsInFormation(state, crew, middleOf(crew.map(last)), step.tx, step.ty)
  if (!spots) return false
  for (const [e, { x, y }] of spots) {
    const own = { ...step, tx: x, ty: y }
    if (append([e], own).length) {
      execute(state, { ...own, ids: [e.id] })
      e.spot = { x, y }
    }
  }
  return true
}

export function applyCommand(state: GameState, cmd: Command): void {
  forgetSurvey(state)
  if ('ids' in cmd) for (const e of units(state, cmd.ids)) {
    e.duty = null // vlastní rozkaz platí víc než zvon
    delete e.led // i než cesta od krysaře
  }
  if (!('ids' in cmd) || cmd.type === 'build' || cmd.type === 'buildLine') return execute(state, cmd)
  const crew = units(state, cmd.ids)
  if (cmd.type === 'stance') return crew.forEach((e) => setStance(e, cmd.stance))
  if (cmd.type === 'formation') return setFormation(state, crew, cmd.formation)
  if (cmd.type === 'stop' || !cmd.queue) {
    for (const e of crew) e.plan = []
    return execute(state, cmd)
  }
  const { ids: _ids, queue: _queue, ...step } = cmd
  if (queueInFormation(state, crew, step)) return
  const now = append(crew, step)
  if (now.length) execute(state, { ...step, ids: now.map((e) => e.id) })
}

/** Kdo je volný a má další rozkaz, pustí se do něj. Co už neplatí, to přeskočí. */
export function planSystem(state: GameState): void {
  const started = new Map<number, number>()
  for (const e of state.entities) {
    if (!e.plan.length || !isFree(e)) continue
    const n = started.get(e.owner) ?? 0
    if (n >= STARTS) continue
    started.set(e.owner, n + 1)
    const step = e.plan.shift()!
    if (!mayOrder(state, e.owner, step)) {
      if (step.type === 'visit') skipVisit(state, e, step.targetId, step.gift)
      continue
    }
    // každý dojde ve vlastní chvíli, proto si volné místo hledá sám
    const place = step.type === 'move' || step.type === 'attackMove' || step.type === 'patrol' ? roomNear(state, e, step.tx, step.ty) : null
    const { pace } = e
    execute(state, { ...step, ...(place && { tx: place.x, ty: place.y }), ids: [e.id] } as Command)
    if (!place) continue
    e.pace = pace // na další cestu vyrazí stejným tempem
    if (e.formation !== 'none') e.spot = place
  }
}

function execute(state: GameState, cmd: Command): void {
  switch (cmd.type) {
    case 'move': {
      const movers = units(state, cmd.ids)
      movers.forEach(clearOrders)
      keepPace(state, movers)
      groupMove(state, movers, cmd.tx, cmd.ty)
      break
    }
    case 'attackMove': {
      const movers = units(state, cmd.ids)
      movers.forEach(clearOrders)
      keepPace(state, movers)
      marchTo(state, movers, cmd.tx, cmd.ty)
      break
    }
    case 'patrol': {
      const movers = units(state, cmd.ids)
      movers.forEach(clearOrders)
      keepPace(state, movers)
      marchTo(state, movers, cmd.tx, cmd.ty)
      for (const e of movers) Object.assign(e, { task: 'patrol', post: { x: e.x, y: e.y } })
      break
    }
    case 'guard':
      for (const e of units(state, cmd.ids)) {
        if (e.id === cmd.targetId || !hasStance(e.kind)) continue
        clearOrders(e)
        halt(state, e)
        Object.assign(e, { task: 'guard', site: cmd.targetId })
      }
      break
    case 'attack':
      attack(state, cmd.ids, cmd.targetId)
      break
    case 'attackGround':
      if (tileAt(state.map, cmd.tx, cmd.ty)) startBombarding(state, units(state, cmd.ids), { x: cmd.tx, y: cmd.ty })
      break
    case 'stop':
      for (const e of units(state, cmd.ids)) {
        clearOrders(e)
        halt(state, e)
      }
      break
    case 'gather': {
      for (const e of units(state, cmd.ids).filter(isGatherer)) {
        const { gx, gy, kind } = cmd
        let want = gatherAt(state, e.owner, gx, gy)
        const secret = !want && secretlyCleared(state, e.owner, gx, gy)
        if (kind && !secret) want ??= { gx, gy, kind }
        if (!want) {
          // z odmítnutí by se poznalo, že tam už nic není, tak se jde podívat
          if (!secret) continue
          clearOrders(e)
          groupMove(state, [e], gx, gy)
          continue
        }
        clearOrders(e)
        startGathering(state, e, want)
      }
      break
    }
    case 'assist': {
      const b = entityById(state, cmd.buildingId)
      if (!b) break
      for (const e of units(state, cmd.ids)) {
        if (!isMonk(e) || !allied(state, e.owner, b.owner) || !monkTarget(state, e, b)) continue
        clearOrders(e)
        Object.assign(e, { target: b.id, seenAt: state.tick })
      }
      if (!needsWork(b)) break
      for (const e of workers(state, cmd.ids)) {
        if (!mayWorkOn(state, e, b)) continue
        clearOrders(e)
        startBuilding(state, e, b)
      }
      break
    }
    case 'train': {
      const b = entityById(state, cmd.buildingId)
      if (!b || trainBlock(state, b, cmd.unit)) break
      const p = state.players[b.owner]
      const kind = currentKind(p, cmd.unit)
      enqueue(p, b, kind, unitDef(p, kind))
      break
    }
    case 'research': {
      const b = entityById(state, cmd.buildingId)
      if (!b || researchBlock(state, b, cmd.tech)) break
      const p = state.players[b.owner]
      enqueue(p, b, cmd.tech, techDef(p, cmd.tech))
      break
    }
    case 'cancelTrain': {
      const b = entityById(state, cmd.buildingId)
      const [item] = b && cmd.index >= 0 ? b.queue.splice(cmd.index, 1) : []
      if (b && item?.paid) settle(state.players[b.owner], item.paid, 1)
      break
    }
    case 'build': {
      const site = place(state, cmd.player, cmd.kind, cmd.gx, cmd.gy)
      if (!site) {
        lookAtSite(state, cmd)
        break
      }
      rerouteAround(state, [site])
      sendCrew(state, cmd.player, cmd, site)
      break
    }
    case 'buildLine':
      buildLine(state, cmd)
      break
    case 'garrison': {
      const host = entityById(state, cmd.targetId)
      if (host) startHiding(state, units(state, cmd.ids), host)
      break
    }
    case 'relic':
      startFetching(state, units(state, cmd.ids), cmd.gx, cmd.gy)
      break
    case 'visit':
      startVisit(state, units(state, cmd.ids), cmd.targetId, cmd.gift)
      break
    case 'ungarrison': {
      const host = entityById(state, cmd.id)
      if (!host) break
      const out = host.garrison.filter((e) => !cmd.who || cmd.who.includes(e.id))
      letOut(state, host, out)
      for (const e of out) if (!host.garrison.includes(e)) resume(state, e)
      break
    }
    case 'bell':
      ringBell(state, cmd.player, cmd.on)
      break
    case 'unload':
      for (const e of units(state, cmd.ids)) if (afloat(e.kind) && e.garrison.length) startUnloading(state, e, { x: cmd.tx, y: cmd.ty })
      break
    case 'trade':
      trade(state, cmd.player, cmd.goods, cmd.buy)
      break
    case 'rally':
      rally(state, cmd.buildingId, cmd.gx, cmd.gy)
      break
    case 'demolish':
      demolish(state, cmd.id)
      break
    case 'lock':
      lockGate(state, cmd.id, cmd.on)
      break
    case 'resign':
      if (state.players[cmd.player]) drop(state, state.players[cmd.player], 'resigned')
      break
    case 'diplomacy':
      negotiate(state, cmd)
      break
    case 'gift':
      give(state, cmd.player, cmd.to, cmd.goods, cmd.amount)
      break
  }
}
