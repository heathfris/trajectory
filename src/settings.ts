export type GameSettings = { sfxVolume: number; shake: number; fullscreen: boolean }
export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>

export const SETTINGS_KEY = 'trajectory.settings.v1'
export const DEFAULT_SETTINGS: GameSettings = { sfxVolume: 0.6, shake: 0.5, fullscreen: false }

function clamp(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback
}

export function loadSettings(storage: SettingsStorage = localStorage): GameSettings {
  try {
    const parsed = JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null') as Partial<GameSettings> | null
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS }
    return {
      sfxVolume: clamp(parsed.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      shake: clamp(parsed.shake, DEFAULT_SETTINGS.shake),
      fullscreen: typeof parsed.fullscreen === 'boolean' ? parsed.fullscreen : DEFAULT_SETTINGS.fullscreen,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: GameSettings, storage: SettingsStorage = localStorage) {
  const value = {
    sfxVolume: clamp(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    shake: clamp(settings.shake, DEFAULT_SETTINGS.shake),
    fullscreen: Boolean(settings.fullscreen),
  }
  storage.setItem(SETTINGS_KEY, JSON.stringify(value))
  return value
}
