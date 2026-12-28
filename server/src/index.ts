import { createServer } from 'node:http'
import { join } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { Room } from './room'
import { createStaticHandler } from './static'
import { parseMessage } from './validate'

const PORT = Number(process.env.PORT ?? 8080)
const STATIC_DIR = process.env.STATIC_DIR ?? join(process.cwd(), 'dist')
const MAX_MESSAGE = 16 * 1024 // bajtů, příkaz se 400 jednotkami se vejde
const HEARTBEAT_MS = 15_000

// Jeden proces: HTTP servíruje statický klient (dist/) a na stejném portu běží WebSocket.
const server = createServer(createStaticHandler(STATIC_DIR))
const wss = new WebSocketServer({ server, maxPayload: MAX_MESSAGE })

// MVP: jediná místnost pro 2 hráče. (Lobby s více místnostmi lze přidat později.)
const room = new Room(12345)
room.start()

const alive = new WeakSet<WebSocket>()

wss.on('connection', (ws) => {
  // bez posluchače by chyba spojení (vadný rámec, moc velká zpráva) shodila celý proces
  ws.on('error', (err) => console.log(`[server] chyba spojení: ${err.message}`))

  const player = room.addClient(ws)
  if (player === null) {
    console.log('[server] plno, spojení odmítnuto')
    return
  }
  console.log(`[server] hráč ${player} připojen`)
  alive.add(ws)
  ws.on('pong', () => alive.add(ws))

  ws.on('message', (data) => {
    const cmd = parseMessage(data.toString())
    if (cmd) room.receive(ws, cmd)
  })

  ws.on('close', () => {
    room.removeClient(ws)
    console.log(`[server] hráč ${player} odpojen`)
  })
})

// Uspaný počítač nebo výpadek sítě nepošle close a držel by slot.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.delete(ws)) ws.terminate()
    else ws.ping()
  }
}, HEARTBEAT_MS)

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] AoE RTS běží na http://0.0.0.0:${PORT}  (statika: ${STATIC_DIR})`)
})
