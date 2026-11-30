import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type GameSettings } from '../src/settings'

function storage(initial?: string) {
  let value = initial ?? null
  return {
    getItem: (_key: string) => value,
    setItem: (_key: string, next: string) => { value = next },
  }
}

describe('本机设置', () => {
  it('使用默认设置并为损坏的数据回退', () => {
    expect(loadSettings(storage())).toEqual(DEFAULT_SETTINGS)
    expect(loadSettings(storage('{bad json'))).toEqual(DEFAULT_SETTINGS)
  })

  it('读取时钳制滑杆范围并保留全屏偏好', () => {
    expect(loadSettings(storage(JSON.stringify({ sfxVolume: 3, shake: -1, fullscreen: true })))).toEqual({ sfxVolume: 1, shake: 0, fullscreen: true })
  })

  it('把修改后的设置写入版本化键', () => {
    const store = storage()
    const value: GameSettings = { sfxVolume: 0.4, shake: 0.2, fullscreen: false }
    saveSettings(value, store)
    expect(store.getItem('trajectory.settings.v1')).toBe(JSON.stringify(value))
  })
})
