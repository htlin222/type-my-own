// Every sound is synthesised in the browser: no audio files, nothing to license or download.
let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function noiseBuffer(ac: AudioContext): AudioBuffer {
  if (noise) return noise
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noise
}

const PACKS = {
  soft: { freq: 1800, q: 0.8, dur: 0.035, thump: 0 },
  clicky: { freq: 3600, q: 2.5, dur: 0.028, thump: 150 },
  typewriter: { freq: 2400, q: 1.2, dur: 0.06, thump: 95 },
}

export function keySound(pack: 'off' | keyof typeof PACKS, volume: number) {
  if (pack === 'off' || volume <= 0) return
  const ac = audio()
  if (!ac) return
  const p = PACKS[pack]
  const t = ac.currentTime
  const src = ac.createBufferSource()
  src.buffer = noiseBuffer(ac)
  src.playbackRate.value = 0.9 + Math.random() * 0.25
  const band = ac.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = p.freq * (0.92 + Math.random() * 0.16)
  band.Q.value = p.q
  const gain = ac.createGain()
  gain.gain.setValueAtTime(volume * 0.5, t)
  gain.gain.exponentialRampToValueAtTime(0.0008, t + p.dur)
  src.connect(band).connect(gain).connect(ac.destination)
  src.start(t, Math.random(), p.dur + 0.02)
  if (p.thump) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.frequency.setValueAtTime(p.thump, t)
    osc.frequency.exponentialRampToValueAtTime(p.thump / 2, t + 0.05)
    g.gain.setValueAtTime(volume * 0.35, t)
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.06)
    osc.connect(g).connect(ac.destination)
    osc.start(t)
    osc.stop(t + 0.07)
  }
}

export function errorSound(volume: number) {
  const ac = audio()
  if (!ac || volume <= 0) return
  const t = ac.currentTime
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(190, t)
  osc.frequency.exponentialRampToValueAtTime(120, t + 0.09)
  g.gain.setValueAtTime(volume * 0.4, t)
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.1)
  osc.connect(g).connect(ac.destination)
  osc.start(t)
  osc.stop(t + 0.11)
}

const AMBIENT_GAIN = { rain: 0.5, brown: 2.2, pink: 1 }
let ambientNodes: { stop: () => void; gain: GainNode; kind: string } | null = null

export function setAmbient(kind: 'off' | 'rain' | 'brown' | 'pink', volume: number) {
  if (ambientNodes && ambientNodes.kind !== kind) {
    ambientNodes.stop()
    ambientNodes = null
  }
  if (kind === 'off') return
  const ac = audio()
  if (!ac) return
  if (ambientNodes) {
    ambientNodes.gain.gain.setTargetAtTime(volume * AMBIENT_GAIN[kind], ac.currentTime, 0.1)
    return
  }
  const src = ac.createBufferSource()
  src.buffer = noiseBuffer(ac)
  src.loop = true
  const filter = ac.createBiquadFilter()
  const gain = ac.createGain()
  gain.gain.value = volume * AMBIENT_GAIN[kind]
  if (kind === 'brown') {
    filter.type = 'lowpass'
    filter.frequency.value = 220
  } else if (kind === 'pink') {
    filter.type = 'lowpass'
    filter.frequency.value = 1400
  } else {
    filter.type = 'highpass'
    filter.frequency.value = 900
  }
  src.connect(filter).connect(gain).connect(ac.destination)
  src.start()
  ambientNodes = { kind, gain, stop: () => src.stop() }
}
