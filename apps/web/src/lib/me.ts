import type { Me } from '@tmo/shared'
import { create } from 'zustand'
import { api, ApiError } from './api'
import { onXp, setOutboxAccount } from './offline'

type MeStore = {
  me: Me | null
  signedOut: boolean
  load: () => Promise<void>
  patch: (p: { name?: string; isPublic?: boolean; settings?: Record<string, unknown> }) => Promise<void>
}

const cached = (): Me | null => {
  try {
    return JSON.parse(localStorage.getItem('tmo.me') ?? 'null')
  } catch {
    return null
  }
}
function remember(me: Me) {
  try { localStorage.setItem('tmo.me', JSON.stringify(me)) } catch {}
  return me
}

export const useMe = create<MeStore>((set) => ({
  me: cached(),
  signedOut: false,
  load: async () => {
    try {
      const me = await api<Me>('/me')
      setOutboxAccount(me.id)
      set({ me: remember(me), signedOut: false })
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setOutboxAccount(null)
        set({ signedOut: true })
      }
    }
  },
  patch: async (p) => set({ me: remember(await api<Me>('/me', { method: 'PATCH', json: p })) }),
}))

onXp((xp) => useMe.setState((s) => (s.me ? { me: remember({ ...s.me, xp }) } : s)))
