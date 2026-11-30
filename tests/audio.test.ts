import { expect, it, vi } from 'vitest'
import { createVoiceLimiter, playSfx, setSfxPaused, setSfxVolume, unlockAudio } from '../src/audio'

it('限制并发音效声部，释放后允许新声音', () => {
  const limiter = createVoiceLimiter(2)
  const first = limiter.acquire()
  const second = limiter.acquire()
  expect(first).not.toBeNull()
  expect(second).not.toBeNull()
  expect(limiter.acquire()).toBeNull()
  limiter.release(first!)
  expect(limiter.acquire()).not.toBeNull()
})

it('战斗提示音由浏览器合成，支持频率限制、暂停降音与静音', async () => {
  const start = vi.fn()
  const stop = vi.fn()
  const disconnect = vi.fn()
  const parameter = () => ({ setValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() })
  const master = parameter()
  const compressor = { threshold: { value: 0 }, knee: { value: 0 }, ratio: { value: 0 },
    attack: { value: 0 }, release: { value: 0 }, connect: vi.fn() }
  const fakeContext = {
    state: 'suspended', currentTime: 0, destination: {},
    resume: vi.fn(async () => { fakeContext.state = 'running' }),
    createOscillator: vi.fn(() => ({
      type: '', frequency: parameter(), connect: vi.fn(), disconnect, start, stop, onended: null,
    })),
    createGain: vi.fn(() => ({ gain: parameter(), connect: vi.fn(), disconnect }))
      .mockReturnValueOnce({ gain: master, connect: vi.fn(), disconnect }),
    createDynamicsCompressor: vi.fn(() => compressor),
  }
  const fetchAsset = vi.fn()
  vi.stubGlobal('AudioContext', class { constructor() { return fakeContext } })
  vi.stubGlobal('fetch', fetchAsset)
  try {
    await unlockAudio()
    expect(fakeContext.resume).toHaveBeenCalledOnce()
    expect(fetchAsset).not.toHaveBeenCalled()
    expect(compressor.connect).toHaveBeenCalledWith(fakeContext.destination)

    playSfx('kill')
    fakeContext.currentTime = .05
    playSfx('kill')
    expect(start).toHaveBeenCalledTimes(1)
    expect(stop).toHaveBeenCalledWith(.07)

    fakeContext.currentTime = .1
    playSfx('kill')
    playSfx('hurt')
    playSfx('streak')
    playSfx('elite-charge')
    expect(start).toHaveBeenCalledTimes(5)

    setSfxPaused(true)
    expect(master.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(.168)
    setSfxPaused(false)
    expect(master.setTargetAtTime.mock.lastCall?.[0]).toBeCloseTo(.6)

    setSfxVolume(0)
    fakeContext.currentTime = 1
    playSfx('hurt')
    expect(start).toHaveBeenCalledTimes(5)

    setSfxVolume(.6)
    playSfx('hurt')
    expect(start).toHaveBeenCalledTimes(6)
  } finally {
    setSfxVolume(.6)
    vi.unstubAllGlobals()
  }
})
