import { WebSocket } from 'ws'
import { NetDriver } from './client/src/game/driver.ts'

// Ověření holého protokolu proti vývojovému serveru (npm run server), tam je verze 'dev'.
// Spouští se přes `npx tsx test_server.mjs`, snapshoty čte stejným kódem jako hra.
const ws = new WebSocket('ws://localhost:8080')
const send = (msg) => ws.send(JSON.stringify(msg))
let driver = null
let snaps = 0
let id = -1
let from = null

ws.on('open', () => send({ t: 'hello', v: 'dev' }))
ws.on('message', (data) => {
  const msg = JSON.parse(data.toString())
  if (msg.t === 'hello') {
    send({ t: 'create', name: 'Test' })
    send({ t: 'slot', index: 1, type: 'bot' })
    send({ t: 'start' })
  } else if (msg.t === 'error') console.log('server:', msg.text)
  else if (msg.t === 'init') {
    driver = new NetDriver(msg, send)
    console.log('init: jsem hráč', msg.you)
  } else if (msg.t === 'snap') {
    driver.snap(msg)
    const { state, me } = driver
    if (++snaps === 1) {
      const mine = state.entities.filter((e) => e.owner === me)
      const v = mine.find((e) => e.kind === 'villager')
      console.log('1. snapshot: entit', state.entities.length, '| mých', mine.length, '| dřevo', state.players[me].wood)
      id = v.id
      from = { x: v.x, y: v.y }
      driver.command({ type: 'move', ids: [id], tx: Math.round(v.x) + 8, ty: Math.round(v.y) + 4 })
    }
    if (snaps < 60) return
    const v = state.entities.find((e) => e.id === id)
    const d = Math.hypot(v.x - from.x, v.y - from.y)
    console.log('po', snaps, 'snapshotech posun', d.toFixed(2), 'dlaždic')
    console.log(d > 1 ? 'PASS' : 'FAIL')
    process.exit(d > 1 ? 0 : 1)
  }
})
ws.on('error', (e) => { console.log('chyba:', e.message); process.exit(1) })
setTimeout(() => { console.log('TIMEOUT'); process.exit(1) }, 15000)
