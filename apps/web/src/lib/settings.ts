import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Theme } from './themes'

export type Widget = 'wpm' | 'accuracy' | 'progress' | 'xp' | 'time'

export interface Settings {
  locale: 'en' | 'zh-TW'
  theme: string
  customTheme: Theme['c']
  font: string
  fontSize: number
  lineWidth: number
  caret: 'line' | 'block' | 'underline'
  smoothCaret: boolean
  /** strict: fix mistakes before moving on. stop: wrong keys do not land. flow: mistakes stay behind. */
  mode: 'strict' | 'stop' | 'flow'
  forgiving: boolean
  unit: 'wpm' | 'cpm'
  widgets: Widget[]
  statsAt: 'top' | 'bottom' | 'hidden'
  keySound: 'off' | 'soft' | 'clicky' | 'typewriter'
  keyVolume: number
  errorSound: boolean
  ambient: 'off' | 'rain' | 'brown' | 'pink'
  ambientVolume: number
}

export const DEFAULTS: Settings = {
  locale: typeof navigator !== 'undefined' && navigator.language.startsWith('zh') ? 'zh-TW' : 'en',
  theme: typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'blueprint' : 'carbon',
  customTheme: ['#F2EFEA', '#23212B', '#9C98A6', '#6B4EE6', '#D1345B'],
  font: 'literata',
  fontSize: 22,
  lineWidth: 64,
  caret: 'line',
  smoothCaret: true,
  mode: 'strict',
  forgiving: true,
  unit: 'wpm',
  widgets: ['wpm', 'accuracy', 'progress'],
  statsAt: 'top',
  keySound: 'off',
  keyVolume: 0.5,
  errorSound: false,
  ambient: 'off',
  ambientVolume: 0.3,
}

type Store = Settings & { set: (patch: Partial<Settings>) => void; touched: number }

export const useSettings = create<Store>()(
  persist((set) => ({ ...DEFAULTS, touched: 0, set: (patch) => set({ ...patch, touched: Date.now() }) }), { name: 'tmo.settings' }),
)

export function pickSettings(s: Store): Settings {
  const out = {} as Record<string, unknown>
  for (const k of Object.keys(DEFAULTS)) out[k] = (s as unknown as Record<string, unknown>)[k]
  return out as unknown as Settings
}
