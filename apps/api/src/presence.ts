import { DurableObject } from 'cloudflare:workers'

type Seat = { id: string; name: string; hidden: boolean; book: string | null; wpm: number }

/**
 * One room for the whole instance: who has the app open and what they are typing.
 * Uses WebSocket hibernation, so an idle room costs nothing.
 */
export class Presence extends DurableObject {
  async fetch(request: Request): Promise<Response> {
    const q = new URL(request.url).searchParams
    const pair = new WebSocketPair()
    this.ctx.acceptWebSocket(pair[1])
    pair[1].serializeAttachment({ id: q.get('id')!, name: q.get('name')!, hidden: !!q.get('hidden'), book: null, wpm: 0 } satisfies Seat)
    this.broadcast()
    return new Response(null, { status: 101, webSocket: pair[0] })
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    try {
      const msg = JSON.parse(String(message)) as { book?: string | null; wpm?: number }
      const seat = ws.deserializeAttachment() as Seat
      seat.book = typeof msg.book === 'string' ? msg.book.slice(0, 200) : null
      seat.wpm = Math.min(400, Math.max(0, Math.round(Number(msg.wpm) || 0)))
      ws.serializeAttachment(seat)
      this.broadcast()
    } catch {
      // Ignore anything that is not a status update.
    }
  }

  webSocketClose(ws: WebSocket) {
    ws.close()
    this.broadcast(ws)
  }

  webSocketError(ws: WebSocket) {
    this.broadcast(ws)
  }

  private broadcast(leaving?: WebSocket) {
    const sockets = this.ctx.getWebSockets().filter((s) => s !== leaving)
    const seen = new Map<string, Seat>()
    for (const s of sockets) {
      const seat = s.deserializeAttachment() as Seat
      if (seat.hidden) continue
      const prev = seen.get(seat.id)
      if (!prev || (seat.book && !prev.book)) seen.set(seat.id, seat)
    }
    const roster = JSON.stringify([...seen.values()].map(({ id, name, book, wpm }) => ({ id, name, book, wpm })))
    for (const s of sockets) {
      try {
        s.send(roster)
      } catch {
        // Socket is already gone.
      }
    }
  }
}
