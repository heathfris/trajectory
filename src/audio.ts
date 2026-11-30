type SfxKind = 'hurt' | 'kill' | 'streak' | 'elite-charge'
type Sound = {
  frequency: number
  endFrequency: number
  duration: number
  type: OscillatorType
  gain: number
  cooldown?: number
  lowPriority?: boolean
}

export function createVoiceLimiter(limit: number) {
  const active = new Set<number>()
  let nextId = 1
  return {
    acquire() {
      if (active.size >= limit) return null
      const id = nextId++
      active.add(id)
      return id
    },
    release(id: number) { active.delete(id) },
    get activeCount() { return active.size },
  }
}

const voices = createVoiceLimiter(8)
let context: AudioContext | null = null
let mix: GainNode | null = null
let volume = 0.6
let paused = false
const lastPlayed = new Map<SfxKind, number>()

const SOUNDS: Record<SfxKind, Sound> = {
  hurt: { frequency: 105, endFrequency: 48, duration: .13, type: 'sawtooth', gain: .12 },
  kill: { frequency: 520, endFrequency: 760, duration: .07, type: 'sine', gain: .11, cooldown: .07, lowPriority: true },
  streak: { frequency: 740, endFrequency: 1180, duration: .18, type: 'triangle', gain: .12, cooldown: .16, lowPriority: true },
  'elite-charge': { frequency: 180, endFrequency: 620, duration: .42, type: 'sawtooth', gain: .12 },
}

function updateMix() {
  if (!mix || !context) return
  mix.gain.setTargetAtTime(volume * (paused ? .28 : 1), context.currentTime, .025)
}

export function setSfxVolume(value: number) {
  volume = Math.max(0, Math.min(1, value))
  updateMix()
}

export function setSfxPaused(value: boolean) {
  if (paused === value) return
  paused = value
  updateMix()
}

export async function unlockAudio() {
  if (typeof AudioContext === 'undefined') return
  try {
    context ??= new AudioContext()
    if (!mix) {
      mix = context.createGain()
      const compressor = context.createDynamicsCompressor()
      compressor.threshold.value = -13
      compressor.knee.value = 6
      compressor.ratio.value = 8
      compressor.attack.value = .001
      compressor.release.value = .12
      mix.connect(compressor)
      compressor.connect(context.destination)
      mix.gain.setValueAtTime(volume * (paused ? .28 : 1), context.currentTime)
    }
    if (context.state === 'suspended') await context.resume()
  } catch {
    // 浏览器限制播放时，下次交互还可以解锁。
  }
}

export function playSfx(kind: SfxKind) {
  if (volume <= 0 || !context || !mix || context.state !== 'running') return
  const sound = SOUNDS[kind]
  const now = context.currentTime
  if (now - (lastPlayed.get(kind) ?? -Infinity) < (sound.cooldown ?? 0)) return
  if (sound.lowPriority && voices.activeCount >= 6) return
  const token = voices.acquire()
  if (token === null) return
  lastPlayed.set(kind, now)

  const gain = context.createGain()
  const oscillator = context.createOscillator()
  oscillator.type = sound.type
  oscillator.frequency.setValueAtTime(sound.frequency, now)
  oscillator.frequency.exponentialRampToValueAtTime(sound.endFrequency, now + sound.duration)
  gain.gain.setValueAtTime(sound.gain, now)
  gain.gain.exponentialRampToValueAtTime(.0001, now + sound.duration)
  oscillator.connect(gain)
  gain.connect(mix)
  oscillator.onended = () => {
    oscillator.disconnect()
    gain.disconnect()
    voices.release(token)
  }
  oscillator.start(now)
  oscillator.stop(now + sound.duration)
}
