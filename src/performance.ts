import type { GameState, PerformanceReport } from './data'
import { random, spawnEnemy } from './enemies'
import { resetGame } from './state'

export const PERFORMANCE_ENEMIES = 500
export const PERFORMANCE_PARTICLES = 1000

export function startPerformanceScene(game: GameState) {
  const restoreGodMode = game.godMode
  resetGame(game)
  game.performanceScene = true
  game.performanceElapsed = 0
  game.performanceRestoreGodMode = restoreGodMode
  game.performanceReport = null
  game.godMode = true
  game.paused = false
  for (let i = 0; i < PERFORMANCE_ENEMIES; i++) spawnEnemy(game, i % 2 === 0 ? 'WANDERER' : 'HUNTER')
  for (let i = 0; i < PERFORMANCE_PARTICLES; i++) {
    game.performanceParticles.push({
      x: random(game) * 1920, y: random(game) * 1080,
      vx: (random(game) - 0.5) * 20, vy: (random(game) - 0.5) * 20,
      radius: 0.8 + random(game) * 1.4,
    })
  }
}

export function summarizeFrameTimes(samples: number[]): PerformanceReport {
  const count = samples.length
  const totalMs = samples.reduce((sum, value) => sum + value, 0)
  return {
    durationSeconds: totalMs / 1000,
    averageFps: totalMs > 0 ? count * 1000 / totalMs : 0,
    slowFramePercent: count ? samples.filter(value => value > 16.7).length / count * 100 : 0,
    frames: count,
  }
}
