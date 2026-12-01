import { useT } from '../lib/i18n'
import { useSettings, type Settings, type Widget } from '../lib/settings'
import { FONTS, THEMES } from '../lib/themes'

function Choice<K extends keyof Settings>({ label, k, options }: { label: string; k: K; options: [Settings[K], string][] }) {
  const s = useSettings()
  const t = useT()
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      {options.map(([value, text]) => (
        <label key={String(value)} className={s[k] === value ? 'on' : ''}>
          <input type="radio" name={k} checked={s[k] === value} onChange={() => s.set({ [k]: value } as Partial<Settings>)} />
          {t(text)}
        </label>
      ))}
    </fieldset>
  )
}

function Range({ label, k, min, max, step, unit = '' }: { label: string; k: 'fontSize' | 'lineWidth' | 'keyVolume' | 'ambientVolume'; min: number; max: number; step: number; unit?: string }) {
  const s = useSettings()
  return (
    <label className="range">
      <span>
        {label} <output>{unit === '%' ? Math.round(s[k] * 100) : s[k]}{unit}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => s.set({ [k]: Number(e.target.value) })} />
    </label>
  )
}

export function Appearance({ compact = false }: { compact?: boolean }) {
  const s = useSettings()
  const t = useT()
  const names = ['Page', 'Typed text', 'Untyped text', 'Caret', 'Mistakes']
  return (
    <section className="stack">
      {!compact && <h2>{t('Appearance')}</h2>}
      <fieldset className="themes">
        <legend>{t('Theme')}</legend>
        {[...THEMES, { id: 'custom', name: 'Custom', c: s.customTheme }].map((th) => (
          <label key={th.id} className={s.theme === th.id ? 'on' : ''} style={{ background: th.c[0], color: th.c[1] }}>
            <input type="radio" name="theme" checked={s.theme === th.id} onChange={() => s.set({ theme: th.id })} />
            <span>{t(th.name)}</span>
            <i style={{ background: th.c[3] }} />
            <i style={{ background: th.c[4] }} />
          </label>
        ))}
      </fieldset>
      {s.theme === 'custom' && (
        <div className="colors">
          {names.map((n, i) => (
            <label key={n}>
              <input
                type="color"
                value={s.customTheme[i]}
                onChange={(e) => {
                  const c = [...s.customTheme] as Settings['customTheme']
                  c[i] = e.target.value
                  s.set({ customTheme: c })
                }}
              />
              {t(n)}
            </label>
          ))}
        </div>
      )}
      <label>
        {t('Book typeface')}
        <select value={s.font} onChange={(e) => s.set({ font: e.target.value })}>
          {FONTS.map((f) => (
            <option key={f.id} value={f.id}>
              {t(f.name)}
            </option>
          ))}
        </select>
      </label>
      <Range label={t('Text size')} k="fontSize" min={15} max={34} step={1} unit="px" />
      <Range label={t('Line length')} k="lineWidth" min={36} max={90} step={2} unit={` ${t('characters')}`} />
      <Choice label={t('Caret')} k="caret" options={[['line', 'Line'], ['block', 'Block'], ['underline', 'Underline']]} />
      <label className="check">
        <input type="checkbox" checked={s.smoothCaret} onChange={(e) => s.set({ smoothCaret: e.target.checked })} />
        {t('Glide the caret between letters')}
      </label>
    </section>
  )
}

export function TypingSettings() {
  const s = useSettings()
  const t = useT()
  const all: [Widget, string][] = [['wpm', 'Speed'], ['accuracy', 'Accuracy'], ['progress', 'Progress'], ['xp', 'XP'], ['time', 'Typing time']]
  return (
    <section className="stack">
      <h2>{t('Typing')}</h2>
      <Choice label={t('When you mistype')} k="mode" options={[['strict', 'Fix it before the next paragraph'], ['stop', 'Wrong keys do not land'], ['flow', 'Leave it and keep going']]} />
      <label className="check">
        <input type="checkbox" checked={s.forgiving} onChange={(e) => s.set({ forgiving: e.target.checked })} />
        <span>
          {t('Forgiving punctuation')}
          <small>{t('Straight quotes count as curly ones, a hyphen counts as any dash, and half-width punctuation counts as full-width.')}</small>
        </span>
      </label>
      <Choice label={t('Speed unit')} k="unit" options={[['wpm', 'Words per minute'], ['cpm', 'Characters per minute']]} />
      <fieldset className="choice">
        <legend>{t('Numbers shown while typing')}</legend>
        {all.map(([w, text]) => (
          <label key={w} className={s.widgets.includes(w) ? 'on' : ''}>
            <input type="checkbox" checked={s.widgets.includes(w)} onChange={(e) => s.set({ widgets: all.map(([x]) => x).filter((x) => (x === w ? e.target.checked : s.widgets.includes(x))) })} />
            {t(text)}
          </label>
        ))}
      </fieldset>
      <Choice label={t('Where the numbers sit')} k="statsAt" options={[['top', 'Top'], ['bottom', 'Bottom'], ['hidden', 'Hidden']]} />
    </section>
  )
}

export function SoundSettings() {
  const t = useT()
  return (
    <section className="stack">
      <h2>{t('Sound')}</h2>
      <Choice label={t('Key sound')} k="keySound" options={[['off', 'Off'], ['soft', 'Soft'], ['clicky', 'Mechanical'], ['typewriter', 'Typewriter']]} />
      <Range label={t('Key volume')} k="keyVolume" min={0} max={1} step={0.05} unit="%" />
      <Toggle k="errorSound" label={t('Play a low note on mistakes')} />
      <Choice label={t('Background sound')} k="ambient" options={[['off', 'Off'], ['rain', 'Rain'], ['brown', 'Brown noise'], ['pink', 'Pink noise']]} />
      <Range label={t('Background volume')} k="ambientVolume" min={0} max={1} step={0.05} unit="%" />
      <p className="quiet">{t('Sounds start with your next keystroke.')}</p>
    </section>
  )
}

function Toggle({ k, label }: { k: 'errorSound'; label: string }) {
  const s = useSettings()
  return (
    <label className="check">
      <input type="checkbox" checked={s[k]} onChange={(e) => s.set({ [k]: e.target.checked })} />
      {label}
    </label>
  )
}
