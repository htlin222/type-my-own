// Every sound is synthesised in the browser: no audio files, nothing to license or download.
let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
let keyBus: GainNode | null = null

function audio(resume = true): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  try {
    ctx ??= new AudioContext({ latencyHint: 'interactive' })
  } catch {
    return null
  }
  if (resume && ctx.state !== 'running') void ctx.resume().catch(() => {})
  return ctx
}

export function warmTypingAudio() {
  audio()
}

function noiseBuffer(ac: BaseAudioContext): AudioBuffer {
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
type KeyPack = keyof typeof PACKS
type Clip = KeyPack | 'error'

function synthesizeKey(ac: BaseAudioContext, output: AudioNode, pack: KeyPack) {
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
  gain.gain.setValueAtTime(0.5, t)
  gain.gain.exponentialRampToValueAtTime(0.0008, t + p.dur)
  src.connect(band).connect(gain).connect(output)
  src.start(t, Math.random(), p.dur + 0.02)
  if (p.thump) {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.frequency.setValueAtTime(p.thump, t)
    osc.frequency.exponentialRampToValueAtTime(p.thump / 2, t + 0.05)
    g.gain.setValueAtTime(0.35, t)
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.06)
    osc.connect(g).connect(output)
    osc.start(t)
    osc.stop(t + 0.07)
  }
}

function synthesizeError(ac: BaseAudioContext, output: AudioNode) {
  const t = ac.currentTime
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(190, t)
  osc.frequency.exponentialRampToValueAtTime(120, t + 0.09)
  g.gain.setValueAtTime(0.4, t)
  g.gain.exponentialRampToValueAtTime(0.0008, t + 0.1)
  osc.connect(g).connect(output)
  osc.start(t)
  osc.stop(t + 0.11)
}

const clips = new Map<Clip, AudioBuffer>()
const prepared = new Set<Clip>()

function synthesize(ac: BaseAudioContext, output: AudioNode, clip: Clip) {
  if (clip === 'error') synthesizeError(ac, output)
  else synthesizeKey(ac, output, clip)
}

function prepareClip(clip: Clip) {
  if (typeof OfflineAudioContext === 'undefined' || prepared.has(clip)) return
  prepared.add(clip)
  try {
    const sampleRate = 48000
    const offline = new OfflineAudioContext(1, sampleRate * (clip === 'error' ? 0.12 : 0.09), sampleRate)
    synthesize(offline, offline.destination, clip)
    void offline.startRendering().then((buffer) => clips.set(clip, buffer)).catch(() => {})
  } catch {
    // The same sound can still be synthesized directly by the live context.
  }
}

export function prepareTypingSounds(pack: 'off' | KeyPack, errors: boolean) {
  // Allocate early. Playback still unlocks on a user gesture.
  audio(false)
  if (pack !== 'off') prepareClip(pack)
  if (errors) prepareClip('error')
}

function playClip(clip: Clip, volume: number) {
  if (volume <= 0) return false
  const ac = audio()
  if (!ac) return false
  if (!keyBus) {
    keyBus = ac.createGain()
    keyBus.connect(ac.destination)
  }
  if (keyBus.gain.value !== volume) keyBus.gain.value = volume
  const buffer = clips.get(clip)
  if (buffer) {
    const source = ac.createBufferSource()
    source.buffer = buffer
    if (clip !== 'error') source.playbackRate.value = 0.96 + Math.random() * 0.08
    source.connect(keyBus)
    source.start()
  } else synthesize(ac, keyBus, clip)
  return true
}

export function keySound(pack: 'off' | KeyPack, volume: number) {
  return pack !== 'off' && playClip(pack, volume)
}

export function errorSound(volume: number) {
  playClip('error', volume)
}

const AMBIENT_GAIN = { rain: 0.5, brown: 2.2, pink: 1 }
let ambientNodes: { stop: () => void; gain: GainNode; kind: string; volume: number } | null = null

export function setAmbient(kind: 'off' | 'rain' | 'brown' | 'pink', volume: number) {
  if (ambientNodes && ambientNodes.kind !== kind) {
    ambientNodes.stop()
    ambientNodes = null
  }
  if (kind === 'off') return
  if (ambientNodes?.volume === volume) return
  const ac = audio()
  if (!ac) return
  if (ambientNodes) {
    ambientNodes.gain.gain.setTargetAtTime(volume * AMBIENT_GAIN[kind], ac.currentTime, 0.1)
    ambientNodes.volume = volume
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
  ambientNodes = { kind, gain, volume, stop: () => src.stop() }
}
