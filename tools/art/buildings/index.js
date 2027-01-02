import * as THREE from 'three'
import { PX } from '../studio.js'
import * as economy from './economy.js'
import * as fortress from './fortress.js'
import * as landmarks from './landmarks.js'
import * as military from './military.js'
import { DIRS } from './pieces.js'
import * as sites from './sites.js'
import { STYLES } from './styles.js'
import * as town from './town.js'

export { STYLES } from './styles.js'
export { DIRS, wallPieces } from './pieces.js'

/** Pojmenované nebo číslované snímky, `opts` podle pořadí. */
const named = (names, opts) => Object.fromEntries(names.map((name, i) => [name, opts(i)]))
const count = (n, opts) => named(Array.from({ length: n }, (_, i) => i), opts)
const walls = Object.fromEntries(['post', ...Object.keys(DIRS)].map((piece) => [piece, { piece }]))
const gates = Object.fromEntries(['x', 'y'].flatMap((axis) => [false, true].map((open) => [`${axis}_${open ? 'open' : 'closed'}`, { axis, open }])))

/**
 * radius   poloměr půdorysu jako v simulaci (0 = 1×1, 1 = 3×3, 2 = 5×5) nebo [šířka, hloubka] v dlaždicích
 * frames   víc podob: přípona snímku → opts pro build, prázdná přípona je základní podoba
 * shared   vypadá u všech národů stejně, stačí vyrenderovat jednou
 * civs     staví ji jen tyto národy
 * overlay  kreslí se přes základní snímek, bez stínu na zemi
 * fires    kde hoří poškozená budova, [x, z] v dlaždicích od středu; výšku dopočítá `spots`
 * smoke    odkud se pořád kouří
 * chimney  totéž, ale jen ve stylech, které mají komín: opts → místa
 */
const TABLE = {
  townCenter: { radius: 1, model: town.townCenter, fires: [[-0.3, 0.1], [-0.9, -0.2], [0.75, -0.2], [0.2, -0.55]] },
  house: { radius: 0, model: town.house, frames: { '': {}, turned: { turned: true } }, fires: [[0.05, 0.08], [-0.2, 0.0]], chimney: ({ turned } = {}) => (turned ? [[-0.16, 0.14]] : [[-0.24, -0.18]]) },
  lumberCamp: { radius: 0, model: economy.lumberCamp, fires: [[-0.05, 0.02], [0.15, -0.15]] },
  miningCamp: { radius: 0, model: economy.miningCamp, fires: [[-0.12, -0.05], [0.1, -0.2]] },
  mill: { radius: 1, model: economy.mill, fires: [[-0.2, -0.15], [0.8, -0.45], [0.02, -0.4]] },
  mill_sails: { radius: 1, model: economy.millSails, overlay: true, frames: count(8, (i) => ({ spin: i / 8 })) },
  farm: { radius: 1, model: economy.farm, shared: true, frames: named(['plowed', 'sprout', 'green', 'ripe', 'spent'], (stage) => ({ stage })), fires: [[-0.6, 0.4], [0.5, -0.3], [0.4, 0.8]] },
  dock: { radius: 1, model: economy.dock, frames: named(['s', 'e', 'n', 'w'], (turn) => ({ turn })), fires: [[-0.5, -0.85], [-0.8, -0.75], [0.62, 0.9]] },
  barracks: { radius: 1, model: military.barracks, fires: [[0.3, -0.55], [-0.95, -0.5], [0.9, -0.6]] },
  archeryRange: { radius: 1, model: military.archeryRange, fires: [[-1.05, 0.5], [-0.8, -0.8], [-1.1, 1.0]] },
  stable: { radius: 1, model: military.stable, fires: [[-0.6, -0.65], [0.3, -0.65], [1.0, -0.7]] },
  siegeWorkshop: { radius: 1, model: military.siegeWorkshop, fires: [[-0.3, 0.0], [-0.9, -0.3], [0.3, -0.2]] },
  blacksmith: { radius: 1, model: military.blacksmith, fires: [[-0.4, -0.3], [-0.9, -0.5], [0.0, -0.5]], smoke: [[0.62, -0.75]] },
  market: { radius: 1, model: town.market, fires: [[-0.7, -1.0], [0.7, -1.0], [-1.0, 0.4]] },
  monastery: { radius: 1, model: town.monastery, fires: [[0.4, -0.55], [0.9, -0.6], [-0.2, -0.55]] },
  university: { radius: 1, model: town.university, fires: [[0.5, -0.8], [-0.85, 0.4], [1.0, -0.85]] },
  castle: { radius: 2, model: fortress.castle, fires: [[0.95, -0.4], [-1.7, 2.0], [2.0, 1.7], [0.0, 0.2], [2.0, -1.7]] },
  watchTower: { radius: 0, model: fortress.watchTower, fires: [[0.2, 0.2], [0.24, -0.1]] },
  guardTower: { radius: 0, model: fortress.guardTower, fires: [[0.25, 0.25], [0.28, -0.1]] },
  keep: { radius: 0, model: fortress.keep, fires: [[0.2, 0.3], [0.32, -0.05]] },
  bombardTower: { radius: 0, model: fortress.bombardTower, fires: [[0.15, 0.2], [0.25, -0.1]] },
  palisadeWall: { radius: 0, model: fortress.palisadeWall, shared: true, frames: walls },
  stoneWall: { radius: 0, model: fortress.stoneWall, frames: walls },
  fortifiedWall: { radius: 0, model: fortress.fortifiedWall, frames: walls },
  palisadeGate: { radius: [3, 1], model: fortress.palisadeGate, shared: true, frames: gates, fires: [[-1.1, 0], [1.1, 0]] },
  stoneGate: { radius: [3, 1], model: fortress.stoneGate, frames: gates, fires: [[-1.25, 0.1], [1.25, 0.1]] },
  wonder: { radius: 2, model: landmarks.wonder, fires: [[0.3, 0.4], [-1.0, 0.5], [1.0, 0.2], [0.2, -0.6]] },
  orloj: { radius: 0, model: landmarks.orloj, civs: ['brnane'], fires: [[0.05, 0.12]] },
  orlojPraha: { radius: 0, model: landmarks.orlojPraha, civs: ['prazaci'], fires: [[0.2, 0.2]] },
}
for (const [radius, size] of [1, 3, 5].entries()) {
  TABLE[`site_${radius}`] = { radius, shared: true, model: (_, s, { stage } = {}) => sites.site(s, size, stage), frames: count(3, (stage) => ({ stage })) }
  TABLE[`rubble_${radius}`] = { radius, shared: true, model: (_, s) => sites.rubble(s, size) }
}

function styleOf(civ) {
  if (!STYLES[civ]) throw new Error(`Neznámý styl: ${civ}`)
  return STYLES[civ]
}

/** Všechny budovy hry: `build(barva hráče, národ, opts)` vrátí model s počátkem uprostřed půdorysu. */
export const BUILDINGS = Object.fromEntries(
  Object.entries(TABLE).map(([id, { model, fires = [], smoke = [], ...rest }]) => [id, { ...rest, fires, smoke, build: (team, civ, opts) => model(team, styleOf(civ), opts) }]),
)

/** Snímky jedné budovy: [jméno, opts]. */
export const framesOf = (id) => Object.entries(BUILDINGS[id].frames ?? { '': {} }).map(([n, opts]) => [n ? `${id}_${n}` : id, opts])

/** Budovy, které patří do atlasu národa, bez národa ty společné. */
export const buildingsOf = (civ) => Object.keys(BUILDINGS).filter((id) => (civ ? !BUILDINGS[id].shared && (BUILDINGS[id].civs ?? [civ]).includes(civ) : BUILDINGS[id].shared))

/** Jméno snímku v atlasu: `house_franks`, `stoneWall_ne_franks`, společné bez národa. */
export const frameName = (name, civ) => (civ ? `${name}_${civ}` : name)

/** Projde kvádry kolem všech dílů modelu. */
function eachPart(group, fn) {
  const m = new THREE.Matrix4()
  const box = new THREE.Box3()
  for (const mesh of group.children) {
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      fn(box.copy(mesh.geometry.boundingBox).applyMatrix4(m))
    }
  }
}

/** Rozměry modelu v dlaždicích. */
export function bounds(group) {
  const all = new THREE.Box3()
  eachPart(group, (b) => all.union(b))
  return all
}

/** Bod modelu na obrazovce: px při zoomu 1 vůči kotvě. */
export const project = (x, y, z) => [(x - z) * 64, (x + z) * 32 - y * PX * Math.cos(Math.PI / 6)]

/** Výřez a dosah světla pro `shoot()` podle skutečné velikosti modelu, i se stínem doprava dozadu. */
export function frameBox(group, { ground = true } = {}) {
  const { min, max } = bounds(group)
  const [xs, ys] = [[], []]
  let reach = 0
  for (const x of [min.x, max.x])
    for (const y of [min.y, max.y])
      for (const z of [min.z, max.z]) {
        reach = Math.max(reach, Math.hypot(x, y, z))
        for (const [px, py] of [project(x, y, z), ...(ground ? [project(x + y * 0.36, 0, z - y * 0.82)] : [])]) {
          xs.push(px)
          ys.push(py)
        }
      }
  const pad = ground ? 26 : 6
  return {
    box: { x0: Math.floor(Math.min(...xs)) - pad, x1: Math.ceil(Math.max(...xs)) + pad, y0: Math.floor(Math.min(...ys)) - pad, y1: Math.ceil(Math.max(...ys)) + pad },
    reach: reach * 1.03,
  }
}

const down = new THREE.Vector3(0, -1, 0)

/** Výška povrchu modelu nad místem [x, z]. Žerdě a vlajky se nepočítají, oheň by visel ve vzduchu. */
function heightAt(group, x, z) {
  const m = new THREE.Matrix4()
  const box = new THREE.Box3()
  const ray = new THREE.Ray()
  const hit = new THREE.Vector3()
  let top = 0
  for (const mesh of group.children) {
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      box.copy(mesh.geometry.boundingBox).applyMatrix4(m)
      if (Math.max(box.max.x - box.min.x, box.max.z - box.min.z) < 0.07) continue
      ray.set(hit.set(x, 20, z), down).applyMatrix4(m.clone().invert())
      if (ray.intersectBox(mesh.geometry.boundingBox, hit)) top = Math.max(top, hit.applyMatrix4(m).y)
    }
  }
  return top
}

/** Místa z `fires` nebo `smoke` na povrchu modelu, v px při zoomu 1 vůči kotvě. Otočená podoba je má otočená taky. */
export function spots(group, places, { turn, axis } = {}) {
  const quarter = turn ?? (axis === 'y' ? 1 : 0)
  return places.map(([px, pz]) => {
    let [x, z] = [px, pz]
    for (let i = 0; i < quarter; i++) [x, z] = [z, -x]
    return project(x, heightAt(group, x, z), z).map(Math.round)
  })
}
