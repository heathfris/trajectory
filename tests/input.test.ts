import { expect, it, vi } from 'vitest'
import { equipActive, updateActives } from '../src/actives'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { bindInput, toWorldPoint } from '../src/input'
import { createGame } from '../src/state'

it('把缩放后的浏览器坐标准确映射到 1920×1080 逻辑坐标', () => {
  const rect = { left: 100, top: 50, width: 960, height: 540 }
  expect(toWorldPoint(580, 320, rect)).toEqual({ x: 960, y: 540 })
})

it('长按主动技能键在冷却中不重复施放，冷却结束后可以施放', () => {
  const fakeWindow = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
  }) as unknown as HTMLCanvasElement
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', new EventTarget())
  try {
    const game = createGame(421)
    equipActive(game, 'white_worm')
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 1000, y: 540, radius: 7, hp: 900, maxHp: 900, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
    game.enemies.push({ ...game.enemies[0], id: 2, x: 1050 })
    bindInput(canvas, game, { onToggleFullscreen: () => {}, onToggleDebug: () => {}, isDebugOpen: () => false })
    const press = (repeat: boolean) => {
      const event = new Event('keydown', { cancelable: true })
      Object.defineProperties(event, { code: { value: 'Digit1' }, key: { value: '1' }, repeat: { value: repeat } })
      fakeWindow.dispatchEvent(event)
    }
    const cooldown = ACTIVE_SKILLS.white_worm.cooldown
    press(false)
    expect(game.skills.hasteFor).toBe(8)
    updateActives(game, .5); press(true)
    expect(game.activeCooldowns.white_worm).toBeCloseTo(cooldown - .5)
    updateActives(game, cooldown - .5); press(true)
    expect(game.activeCooldowns.white_worm).toBe(cooldown)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('结算后按R在游戏内重开并保留固定种子', () => {
  const fakeWindow = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
  }) as unknown as HTMLCanvasElement
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', new EventTarget())
  try {
    const game = createGame(421)
    game.time = 640
    game.gameOver = true
    game.runResult = 'defeat'
    bindInput(canvas, game, { onToggleFullscreen: () => {}, onToggleDebug: () => {}, isDebugOpen: () => false })
    const event = new Event('keydown', { cancelable: true })
    Object.defineProperties(event, { code: { value: 'KeyR' }, key: { value: 'r' }, repeat: { value: false } })
    fakeWindow.dispatchEvent(event)
    expect(game.gameOver).toBe(false)
    expect(game.runResult).toBeNull()
    expect(game.time).toBe(0)
    expect(game.initialSeed).toBe(421)
    expect(game.randomState).toBe(421)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('菜单接管键盘时保持暂停，关闭后可以继续', () => {
  const fakeWindow = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1920, height: 1080 }),
  }) as unknown as HTMLCanvasElement
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', new EventTarget())
  try {
    const game = createGame(421)
    game.paused = true
    let childMenu = true
    bindInput(canvas, game, {
      onToggleFullscreen: () => {},
      onToggleDebug: () => {},
      isDebugOpen: () => false,
      onMenuKey: event => {
        if (!childMenu) return false
        if (event.code === 'Escape') childMenu = false
        return true
      },
    })
    const press = (code: string, repeat = false) => {
      const event = new Event('keydown', { cancelable: true })
      Object.defineProperties(event, { code: { value: code }, key: { value: '' }, repeat: { value: repeat } })
      fakeWindow.dispatchEvent(event)
    }
    press('Space')
    press('Escape')
    expect(game.paused).toBe(true)
    press('Escape', true)
    expect(game.paused).toBe(true)
    press('Space')
    expect(game.paused).toBe(false)
  } finally {
    vi.unstubAllGlobals()
  }
})
