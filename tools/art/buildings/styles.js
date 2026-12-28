// Stavební styly: jen data. Stejné budovy z nich poskládá builder.js.
//
// wall   materiál zdí: timber hrázdění, plaster omítka, planks prkna, logs roubení, adobe hlína,
//        carved tesaný kámen, felt dřevo s plstí
// roof   shape gable | hip | flat | curved, kind tile | shingle | thatch | felt, pitch = stoupání, over = přesah
// small  co je na malých budovách (domy, boudy) jinak
// cap    zakončení věží, viz Builder.cap
// wonder div světa, viz landmarks.js

const western = {
  wall: 'timber', fort: 0xa89c86, stone: 0xa89c86, plaster: 0xd9c79f, wood: 0x5b3d24, trim: 0xb8ad97, metal: 0xd8b04a,
  roof: { shape: 'gable', kind: 'tile', color: 0x9a4a2c, ridge: 0x8a4024, pitch: 1.12, over: 0.18 },
  wonder: 'cathedral',
  cap: 'battlements', chimney: true, cross: true,
}

const northern = {
  wall: 'planks', fort: 0x8c8983, stone: 0x8c8983, plaster: 0x7c5a3a, wood: 0x4a3020, trim: 0x9a968e, metal: 0xc99a3c,
  roof: { shape: 'gable', kind: 'shingle', color: 0x54443a, ridge: 0x3d3029, pitch: 1.5, over: 0.2 },
  small: { kind: 'thatch', pitch: 1.4 },
  wonder: 'staveChurch',
  cap: 'gallery', beasts: true, cross: true,
}

const mediterranean = {
  wall: 'plaster', fort: 0xd6c8a6, stone: 0xcbbd9c, plaster: 0xeadfc6, wood: 0x6b4a2c, trim: 0xd8a27a, metal: 0xe0b84a,
  roof: { shape: 'hip', kind: 'tile', color: 0xc26a3a, ridge: 0xa8532c, pitch: 0.5, over: 0.16 },
  wonder: 'greatDome',
  cap: 'dome', dome: 0xb5603a, arch: true, cypress: true, cross: true, bands: 0xb06a48,
}

const middleEastern = {
  wall: 'adobe', fort: 0xd0ad70, stone: 0xc7a56c, plaster: 0xd9b57c, wood: 0x6e4c2c, trim: 0xe9d3a2, metal: 0xe0b84a,
  roof: { shape: 'flat', color: 0xc9a66c },
  wonder: 'spiralMosque',
  cap: 'cupola', dome: 0x4f9a94, arch: true, awning: true,
}

const steppe = {
  wall: 'felt', fort: 0x958a78, stone: 0x958a78, plaster: 0xded3b8, wood: 0x7a3f24, trim: 0xa88458, metal: 0xd8a83c,
  roof: { shape: 'curved', kind: 'felt', color: 0xd9cdb0, ridge: 0x7a3f24, pitch: 0.95, over: 0.24 },
  wonder: 'goldenTent',
  cap: 'tent', yurt: true,
}

const mesoamerican = {
  wall: 'carved', fort: 0xc9bd9c, stone: 0xc4b896, plaster: 0xd2c6a4, wood: 0x6a4a2a, trim: 0xa8402c, metal: 0x3f9a7c,
  roof: { shape: 'hip', kind: 'thatch', color: 0xb08e49, ridge: 0x8a6a34, pitch: 1.25, over: 0.24 },
  wonder: 'greatPyramid',
  cap: 'temple', podium: true,
}

const easternEuropean = {
  wall: 'logs', fort: 0xa79c88, stone: 0x9d9382, plaster: 0xe2d8c0, wood: 0x6a4526, trim: 0xe2d8c0, metal: 0xd8b04a,
  roof: { shape: 'hip', kind: 'shingle', color: 0x7b6450, ridge: 0x5a4636, pitch: 1.4, over: 0.22 },
  wonder: 'tentedChurch',
  cap: 'onion', dome: 0x4d7f62, chimney: true, cross: true,
}

const centralEuropean = {
  wall: 'plaster', fort: 0xc6b691, stone: 0xb3a481, plaster: 0xe9dcb4, wood: 0x5b3d24, trim: 0xc9bb9a, metal: 0xd8b04a,
  roof: { shape: 'gable', kind: 'tile', color: 0xb14a2b, ridge: 0x973c22, pitch: 1.2, over: 0.15 },
  cap: 'spire', chimney: true, cross: true, stepped: true,
}

/** Rodiny staveb. */
export const FAMILIES = { western, northern, mediterranean, middleEastern, steppe, mesoamerican, easternEuropean, centralEuropean }

const vary = (base, over) => ({ ...base, ...over, roof: { ...base.roof, ...over.roof } })

/** Vzhled podle národa. Klíče jsou stejné jako ve výběru národů. */
export const STYLES = {
  britons: vary(western, { small: { kind: 'thatch' } }),
  franks: vary(western, {
    fort: 0xc2b698, stone: 0xb9ad90, plaster: 0xe6d8b4, trim: 0xd6cbb0,
    roof: { kind: 'shingle', color: 0x4f6076, ridge: 0x3b495b, pitch: 1.35 },
    cap: 'cone',
  }),
  vikings: northern,
  byzantines: mediterranean,
  saracens: middleEastern,
  mongols: steppe,
  mayans: mesoamerican,
  bohemians: easternEuropean,
  brnane: vary(centralEuropean, { wonder: 'ferrisWheel', twins: true, crooked: true, lowCastle: true }),
  prazaci: vary(centralEuropean, {
    fort: 0x8a7d69, stone: 0x857963, plaster: 0xc9b98f, trim: 0x74695a, metal: 0xf0b92e,
    roof: { color: 0x96402a, ridge: 0xd9a52c, pitch: 1.35 },
    wonder: 'stoneBridge', cap: 'spikes', slate: 0x48505a, cathedral: true, tourists: true,
  }),
}
