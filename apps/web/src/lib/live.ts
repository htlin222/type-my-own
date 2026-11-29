import { useEffect, useState } from 'react'

export type Seat = { id: string; name: string; book: string | null; wpm: number }

let socket: WebSocket | null = null
let roster: Seat[] = []
let retry = 1000
// The latest status is kept so it can be sent as soon as the socket opens, and again after a reconnect.
let status: { book: string | null; wpm: number } = { book: null, wpm: 0 }
const listeners = new Set<(r: Seat[]) => void>()

function connect() {
  if (socket || typeof WebSocket === 'undefined') return
  try {
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`)
  } catch {
    return
  }
  socket.onopen = () => {
    retry = 1000
    if (status.book) socket?.send(JSON.stringify(status))
  }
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
  status = { book, wpm: Math.round(wpm) }
  connect()
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(status))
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
