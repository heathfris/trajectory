import { describe, expect, it } from 'vitest'
import { createGame, updateGame } from '../src/state'
import { PERFORMANCE_ENEMIES, PERFORMANCE_PARTICLES, startPerformanceScene, summarizeFrameTimes } from '../src/performance'

describe('可重复性能场景', () => {
  it('每次都创建500只敌人与1000个种子可复现粒子', () => {
    const first = createGame(41)
    const second = createGame(41)
    startPerformanceScene(first)
    startPerformanceScene(second)
    expect(first.enemies).toHaveLength(PERFORMANCE_ENEMIES)
    expect(first.performanceParticles).toHaveLength(PERFORMANCE_PARTICLES)
    expect(first.performanceParticles.slice(0, 5)).toEqual(second.performanceParticles.slice(0, 5))
    expect(first.performanceScene).toBe(true)
    expect(first.paused).toBe(false)
    expect(first.godMode).toBe(true)
  })

  it('60秒后暂停场景并恢复进入前的无敌状态', () => {
    const game = createGame(42)
    startPerformanceScene(game)
    game.performanceElapsed = 59.99
    updateGame(game, 0.05)
    expect(game.performanceScene).toBe(false)
    expect(game.paused).toBe(true)
    expect(game.godMode).toBe(false)
    expect(game.enemies).toHaveLength(PERFORMANCE_ENEMIES)
  })

  it('统计平均FPS与超过16.7ms的帧比例', () => {
    expect(summarizeFrameTimes([10, 20])).toEqual({ durationSeconds: 0.03, averageFps: 2000 / 30, slowFramePercent: 50, frames: 2 })
    expect(summarizeFrameTimes([])).toEqual({ durationSeconds: 0, averageFps: 0, slowFramePercent: 0, frames: 0 })
  })
})
