import { createServer, IncomingMessage } from 'node:http'
import { join } from 'node:path'
import { WebSocket, WebSocketServer } from 'ws'
import { SIM_HZ } from '@shared/constants'
import { Speed, SPEEDS } from '@shared/match'
import { PROTOCOL } from '@shared/protocol'
import { Gateway } from './gateway'
import { createStaticHandler } from './static'

const PORT = Number(process.env.PORT ?? 8080)
const STATIC_DIR = process.env.STATIC_DIR ?? join(process.cwd(), 'dist')
const MAX_MESSAGE = 16 * 1024 // bajtů, příkaz se 400 jednotkami se vejde
const HEARTBEAT_MS = 15_000

// Jeden proces: HTTP servíruje statický klient (dist/) a na stejném portu běží WebSocket.
const server = createServer(createStaticHandler(STATIC_DIR))
const wss = new WebSocketServer({ server, maxPayload: MAX_MESSAGE })
const gateway = new Gateway()
const alive = new WeakSet<WebSocket>()

/** Adresa hráče. Hlavičce věříme jen od proxy na stejném stroji. */
function addressOf(req: IncomingMessage): string {
  const ip = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '')
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim()
  return forwarded && (ip === '127.0.0.1' || ip === '::1') ? forwarded : ip
}

wss.on('connection', (ws, req) => {
  // bez posluchače by chyba spojení (vadný rámec, moc velká zpráva) shodila celý proces
  ws.on('error', (err) => console.log(`[server] chyba spojení: ${err.message}`))
  if (!gateway.connect(ws, addressOf(req))) {
    ws.close()
    return
  }
  alive.add(ws)
  ws.on('pong', () => alive.add(ws))
  ws.on('message', (data) => gateway.receive(ws, data.toString()))
  ws.on('close', () => gateway.disconnect(ws))
})

// Uspaný počítač nebo výpadek sítě nepošle close a držel by místo.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.delete(ws)) ws.terminate()
    else ws.ping()
  }
}, HEARTBEAT_MS)

// každá rychlost má vlastní hodiny, ať jsou kroky zápasu pravidelné
for (const [speed, { rate }] of Object.entries(SPEEDS)) setInterval(() => gateway.tick(speed as Speed), 1000 / SIM_HZ / rate)

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[server] Betelná řež běží na http://0.0.0.0:${PORT}  (statika: ${STATIC_DIR}, verze ${PROTOCOL})`)
})
