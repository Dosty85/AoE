import { ClientMsg, PROTOCOL, ServerMsg } from '@shared/protocol'

export type Status = 'online' | 'lost'

const RETRY_MS = [500, 1000, 2000, 4000, 8000]
const CONNECT_MS = 8000 // déle se na navázání nečeká
const SILENCE_MS = 5000 // v zápase chodí zprávy pořád, ticho znamená výpadek

/** Spojení se serverem, které se po výpadku samo obnoví a vrátí hráče na jeho místo. */
export class Connection {
  token: string | null = null // tajný klíč k místu v místnosti
  private ws: WebSocket | null = null
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private watch: ReturnType<typeof setInterval> | undefined
  private heard = 0

  constructor(
    private url: string,
    private onMessage: (msg: ServerMsg) => void,
    private onStatus: (s: Status) => void,
    private make: (url: string) => WebSocket = (u) => new WebSocket(u),
  ) {}

  open(): void {
    if (this.ws) return
    clearTimeout(this.timer)
    const ws = (this.ws = this.make(this.url))
    this.timer = setTimeout(() => this.lost(), CONNECT_MS)
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, token: this.token ?? undefined }))
    ws.onclose = () => this.lost()
    ws.onmessage = (ev) => this.receive(JSON.parse(ev.data as string))
  }

  private receive(msg: ServerMsg): void {
    this.heard = Date.now()
    if (msg.t === 'hello') {
      clearTimeout(this.timer)
      this.attempt = 0
      this.onStatus('online')
    }
    if (msg.t === 'version' || msg.t === 'replaced') this.close()
    this.onMessage(msg)
  }

  /** Hlídá ticho. Zapnout jen v zápase, v místnosti server mlčí i minuty. */
  expectTraffic(on: boolean): void {
    clearInterval(this.watch)
    if (!on) return
    this.heard = Date.now()
    this.watch = setInterval(() => {
      if (this.ws?.readyState === 1 && Date.now() - this.heard > SILENCE_MS) this.lost()
    }, 1000)
  }

  private lost(): void {
    this.detach()
    this.timer = setTimeout(() => this.open(), RETRY_MS[Math.min(this.attempt++, RETRY_MS.length - 1)])
    this.onStatus('lost')
  }

  send(msg: ClientMsg): void {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(msg))
  }

  /** Skončí a znovu se nepřipojuje, dokud někdo nezavolá open(). */
  close(): void {
    this.detach()
    this.attempt = 0
    clearInterval(this.watch)
  }

  private detach(): void {
    clearTimeout(this.timer)
    if (!this.ws) return
    this.ws.onopen = this.ws.onclose = this.ws.onmessage = null
    this.ws.close()
    this.ws = null
  }
}
