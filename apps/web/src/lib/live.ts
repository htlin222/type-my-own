import { useEffect, useState } from 'react'

export type Seat = { id: string; name: string; book: string | null; wpm: number }

let socket: WebSocket | null = null
let roster: Seat[] = []
let retry = 1000
const listeners = new Set<(r: Seat[]) => void>()

function connect() {
  if (socket || typeof WebSocket === 'undefined') return
  try {
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`)
  } catch {
    return
  }
  socket.onopen = () => (retry = 1000)
  socket.onmessage = (e) => {
    try {
      roster = JSON.parse(e.data)
      listeners.forEach((fn) => fn(roster))
    } catch {}
  }
  socket.onclose = () => {
    socket = null
    retry = Math.min(retry * 2, 60000)
    setTimeout(connect, retry)
  }
}

export function announce(book: string | null, wpm = 0) {
  connect()
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ book, wpm }))
}

export function useRoster(): Seat[] {
  const [r, setR] = useState(roster)
  useEffect(() => {
    connect()
    listeners.add(setR)
    return () => void listeners.delete(setR)
  }, [])
  return r
}
