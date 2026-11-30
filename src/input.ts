import { castActive } from './actives'
import { typeChantLetter } from './chant'
import { WORLD_HEIGHT, WORLD_WIDTH, type GameState } from './data'
import { movePlayer, resetGame, resumeGame } from './state'

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>

export const toWorldPoint = (clientX: number, clientY: number, rect: Rect) => ({
  x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
  y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT,
})

// 鼠标离开游戏区域后等待 200ms 再暂停，避免边缘误触频繁闪停。
const LEAVE_DELAY = 200

export function bindInput(canvas: HTMLCanvasElement, game: GameState, hooks: {
  onToggleFullscreen: () => void
  onToggleDebug: () => void
  isDebugOpen: () => boolean
  onMenuKey?: (event: KeyboardEvent) => boolean
  onRestart?: () => void
}) {
  let leaveTimer = 0
  let rect = canvas.getBoundingClientRect()
  const pause = () => { game.paused = true }

  window.addEventListener('resize', () => { rect = canvas.getBoundingClientRect() })

  // 监听挂在 window 上：暂停期间也持续记录指针，恢复时玩家才能平滑接管，
  // 不会从暂停前的位置一下扫到鼠标当前位置。
  window.addEventListener('pointermove', event => {
    if (game.gameOver) return
    movePlayer(game, toWorldPoint(event.clientX, event.clientY, rect))
  })

  canvas.addEventListener('pointerleave', event => {
    // 移到暂停遮罩等界面元素上不算离开游戏区域。
    if ((event.relatedTarget as Element | null)?.closest?.('[data-ui]')) return
    leaveTimer = window.setTimeout(pause, LEAVE_DELAY)
  })
  canvas.addEventListener('pointerenter', () => window.clearTimeout(leaveTimer))
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || game.gameOver || game.awaitingUpgrade) return
    if (game.paused) resumeGame(game)
  })
  canvas.addEventListener('contextmenu', event => event.preventDefault())
  window.addEventListener('blur', pause)
  window.addEventListener('keydown', event => {
    // 0 = 开发控制面板，8 = 全屏。两者都用数字键，避开吟唱字母。
    if (event.code === 'Digit8') { event.preventDefault(); if (!event.repeat) hooks.onToggleFullscreen(); return }
    if (hooks.onMenuKey?.(event)) return
    if ((event.code === 'Digit0' || event.code === 'Numpad0') && import.meta.env.DEV) {
      event.preventDefault()
      if (!event.repeat) hooks.onToggleDebug()
      return
    }
    if (hooks.isDebugOpen()) return
    if (game.awaitingUpgrade) return
    if (game.paused || game.gameOver) {
      if (event.repeat) return
      if (event.code === 'Space' && game.paused && !game.gameOver && !(event.target as Element | null)?.closest?.('button')) {
        event.preventDefault()
        resumeGame(game)
      } else if (event.code === 'Escape' && !game.gameOver) resumeGame(game)
      else if (event.code === 'KeyR' && game.gameOver) {
        if (hooks.onRestart) hooks.onRestart()
        else resetGame(game)
      }
      return
    }
    if (event.code === 'Escape') { if (!event.repeat) pause(); return }
    if (game.bossDefeated) return
    // 数字键 1–4 释放对应主动技能；恢复游戏的那次点击不得同时释放。
    const slot = event.code.match(/^Digit([1-4])$/)
    if (slot) {
      const id = game.actives[Number(slot[1]) - 1]
      const step = game.tutorial?.step
      if (id && (!step || step === 'normal' || (step === 'chant' && game.chant.matched === id))) castActive(game, id)
      return
    }
    // 只监听字母键，避免方向键、修饰键等误触发吟唱。
    if ((!game.tutorial || game.tutorial.step === 'chant') && !event.repeat && event.key.length === 1 && /[a-zA-Z]/.test(event.key)) typeChantLetter(game, event.key)
  })
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
}
