export interface Theme {
  id: string
  name: string
  dark: boolean
  /** page, typed text, untyped text, caret and accents, mistakes */
  c: [bg: string, ink: string, ghost: string, accent: string, error: string]
}

export const THEMES: Theme[] = [
  { id: 'carbon', name: 'Carbon Copy', dark: false, c: ['#E8ECEF', '#16263D', '#8E9BAA', '#2456C7', '#C4314B'] },
  { id: 'blueprint', name: 'Blueprint', dark: true, c: ['#0F2540', '#E6EEF8', '#5F7A9C', '#FFC857', '#FF6B6B'] },
  { id: 'paper', name: 'Paper', dark: false, c: ['#FAFAF7', '#1F1F1F', '#A8A8A0', '#0F766E', '#C2410C'] },
  { id: 'sepia', name: 'Sepia', dark: false, c: ['#F1E7D0', '#433422', '#A39274', '#8B5E34', '#B3261E'] },
  { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', dark: true, c: ['#1E1E2E', '#CDD6F4', '#6C7086', '#CBA6F7', '#F38BA8'] },
  { id: 'catppuccin-latte', name: 'Catppuccin Latte', dark: false, c: ['#EFF1F5', '#4C4F69', '#9CA0B0', '#8839EF', '#D20F39'] },
  { id: 'nord', name: 'Nord', dark: true, c: ['#2E3440', '#ECEFF4', '#616E88', '#88C0D0', '#BF616A'] },
  { id: 'rose-pine', name: 'Rosé Pine', dark: true, c: ['#191724', '#E0DEF4', '#6E6A86', '#EBBCBA', '#EB6F92'] },
  { id: 'rose-pine-dawn', name: 'Rosé Pine Dawn', dark: false, c: ['#FAF4ED', '#575279', '#9893A5', '#D7827E', '#B4637A'] },
  { id: 'tokyo-night', name: 'Tokyo Night', dark: true, c: ['#1A1B26', '#C0CAF5', '#565F89', '#7AA2F7', '#F7768E'] },
  { id: 'dracula', name: 'Dracula', dark: true, c: ['#282A36', '#F8F8F2', '#6272A4', '#BD93F9', '#FF5555'] },
  { id: 'gruvbox-dark', name: 'Gruvbox Dark', dark: true, c: ['#282828', '#EBDBB2', '#7C6F64', '#FABD2F', '#FB4934'] },
  { id: 'gruvbox-light', name: 'Gruvbox Light', dark: false, c: ['#FBF1C7', '#3C3836', '#A89984', '#B57614', '#CC241D'] },
  { id: 'material', name: 'Material', dark: true, c: ['#263238', '#EEFFFF', '#546E7A', '#80CBC4', '#FF5370'] },
  { id: 'one-dark', name: 'One Dark', dark: true, c: ['#282C34', '#D7DAE0', '#5C6370', '#61AFEF', '#E06C75'] },
  { id: 'night-owl', name: 'Night Owl', dark: true, c: ['#011627', '#D6DEEB', '#5F7E97', '#82AAFF', '#EF5350'] },
  { id: 'monokai', name: 'Monokai', dark: true, c: ['#272822', '#F8F8F2', '#75715E', '#A6E22E', '#F92672'] },
  { id: 'ayu-dark', name: 'Ayu Dark', dark: true, c: ['#0B0E14', '#BFBDB6', '#565B66', '#E6B450', '#F07178'] },
  { id: 'ayu-light', name: 'Ayu Light', dark: false, c: ['#FCFCFC', '#5C6166', '#ABADB1', '#FA8D3E', '#E65050'] },
  { id: 'solarized-dark', name: 'Solarized Dark', dark: true, c: ['#002B36', '#EEE8D5', '#586E75', '#268BD2', '#DC322F'] },
  { id: 'solarized-light', name: 'Solarized Light', dark: false, c: ['#FDF6E3', '#073642', '#93A1A1', '#268BD2', '#DC322F'] },
  { id: 'everforest', name: 'Everforest', dark: true, c: ['#2D353B', '#D3C6AA', '#7A8478', '#A7C080', '#E67E80'] },
  { id: 'kanagawa', name: 'Kanagawa', dark: true, c: ['#1F1F28', '#DCD7BA', '#727169', '#7E9CD8', '#E46876'] },
  { id: 'github-light', name: 'GitHub Light', dark: false, c: ['#FFFFFF', '#1F2328', '#8C959F', '#0969DA', '#CF222E'] },
  { id: 'github-dark', name: 'GitHub Dark', dark: true, c: ['#0D1117', '#E6EDF3', '#6E7681', '#58A6FF', '#F85149'] },
  { id: 'synthwave', name: 'Synthwave', dark: true, c: ['#262335', '#F4EEFF', '#6D5A9C', '#FF7EDB', '#FE4450'] },
  { id: 'phosphor', name: 'Phosphor', dark: true, c: ['#07120B', '#B5F5C8', '#3F6B4E', '#4AF08A', '#FF6B5E'] },
  { id: 'ink-wash', name: '水墨 Ink Wash', dark: false, c: ['#F3F2EE', '#22252B', '#9A9B98', '#8C2F26', '#B5471D'] },
]

export const FONTS: { id: string; name: string; stack: string }[] = [
  { id: 'literata', name: 'Literata', stack: "'Literata Variable', 'Noto Serif TC', 'Songti TC', 'PMingLiU', Georgia, serif" },
  { id: 'plex', name: 'IBM Plex Sans', stack: "'IBM Plex Sans', 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif" },
  { id: 'atkinson', name: 'Atkinson Hyperlegible', stack: "'Atkinson Hyperlegible', 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif" },
  { id: 'jetbrains', name: 'JetBrains Mono', stack: "'JetBrains Mono Variable', 'Noto Sans Mono CJK TC', 'PingFang TC', monospace" },
  { id: 'system-serif', name: 'System serif', stack: "ui-serif, 'Noto Serif TC', 'Songti TC', Georgia, serif" },
  { id: 'system-sans', name: 'System sans', stack: "system-ui, 'PingFang TC', 'Noto Sans TC', sans-serif" },
]

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

export function resolveTheme(id: string, custom: Theme['c']): Theme {
  if (id === 'custom') return { id, name: 'Custom', dark: luminance(custom[0]) < 0.5, c: custom }
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!
}

export function applyTheme(theme: Theme) {
  const s = document.documentElement.style
  const [bg, ink, ghost, accent, error] = theme.c
  s.setProperty('--bg', bg)
  s.setProperty('--ink', ink)
  s.setProperty('--ghost', ghost)
  s.setProperty('--accent', accent)
  s.setProperty('--error', error)
  s.colorScheme = theme.dark ? 'dark' : 'light'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg)
}
