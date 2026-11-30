import { PROGRESSION_CONFIG as P } from './config/progression'
import type { EnemyKind, GameState } from './data'
import { random } from './enemies'
import { ENEMY_CONFIG } from './config/enemies'

// Legacy executable wave: 60 seconds of rest followed by 3 seconds of bursts.
export const PEAK_TIMES = P.peakTimes

export function isPeakTime(time: number) {
  return PEAK_TIMES.some(start => time >= start && time < start + P.peakDuration)
}

export function getSpawnInterval(time: number, peakActive = isPeakTime(time), level = 1, count = 0) {
  let interval = Math.max(P.spawn.minimumInterval, P.spawn.baseInterval - (level - 1) * P.spawn.perLevelReduction)
  if (time < P.openingCalm) interval = P.spawn.openingInterval
  if (!peakActive) {
    if (count > P.spawn.saturatedCount) interval = Math.max(interval, P.spawn.saturatedInterval)
    else if (count > P.spawn.crowdedCount) interval = Math.max(interval, P.spawn.crowdedInterval)
  }
  return peakActive ? P.spawn.peakInterval : interval
}

export function getSpawnKind(game: GameState, _time: number, excludeSwarm = false): EnemyKind {
  let ticket = random(game)
  if (game.level >= P.spawn.pinkLevel && !game.enemies.some(enemy => enemy.alive && enemy.kind === 'PINK_SQUARE')) return 'PINK_SQUARE'
  if (game.level >= ENEMY_CONFIG.wraith.level && ticket >= 1 - ENEMY_CONFIG.wraith.chance && !game.enemies.some(enemy => enemy.alive && enemy.kind === 'WRAITH')) return 'WRAITH'
  if (game.level >= ENEMY_CONFIG.statue.level && ticket < ENEMY_CONFIG.statue.chance && game.enemies.filter(enemy => enemy.alive && enemy.kind === 'BRUTE').length < ENEMY_CONFIG.statue.maxAlive) return 'BRUTE'
  if (!excludeSwarm && game.level >= ENEMY_CONFIG.swarm.level && ticket < ENEMY_CONFIG.statue.chance + ENEMY_CONFIG.swarm.chance && ticket >= ENEMY_CONFIG.statue.chance) return 'SWARMER'
  if (game.level >= ENEMY_CONFIG.swarm.level) ticket = random(game)
  const greenCount = game.enemies.filter(enemy => enemy.alive && enemy.kind === 'GREEN').length
  const greenAllowed = greenCount < (game.level >= P.spawn.pinkLevel ? ENEMY_CONFIG.green.lateMaxAlive : ENEMY_CONFIG.green.earlyMaxAlive)
  if (game.level >= P.spawn.pinkLevel) {
    return ticket < 0.8 - ENEMY_CONFIG.green.lateChance ? 'HUNTER' : ticket < 0.8 ? (greenAllowed ? 'GREEN' : 'HUNTER') : 'BLUE_SQUARE'
  }
  if (game.level >= P.spawn.blueLevel) return ticket < 0.6 - ENEMY_CONFIG.green.middleChance ? 'HUNTER' : ticket < 0.6 ? (greenAllowed ? 'GREEN' : 'HUNTER') : 'BLUE_SQUARE'
  if (game.level >= P.spawn.greenLevel) return greenAllowed && ticket < ENEMY_CONFIG.green.earlyChance ? 'GREEN' : 'HUNTER'
  if (game.level >= P.spawn.hunterLevel) return ticket < 0.5 ? 'HUNTER' : 'WANDERER'
  return 'WANDERER'
}

export function updateWaveSchedule(game: GameState) {
  const started: number[] = []
  while (game.nextPeakIndex < PEAK_TIMES.length && game.time >= PEAK_TIMES[game.nextPeakIndex]) {
    started.push(game.nextPeakIndex++)
  }
  return started
}
