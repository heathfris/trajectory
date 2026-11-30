import type { EnemyKind } from '../data'

/** 敌人：hp生命；radius碰撞半径；speed逻辑像素/秒；xp击杀经验。 */
export const ENEMY_STATS: Record<EnemyKind, { hp: number; radius: number; speed: number; xp: number }> = {
  WANDERER: { hp: 19, radius: 5, speed: 55, xp: 10 },
  HUNTER: { hp: 21, radius: 5, speed: 50, xp: 15 },
  GREEN: { hp: 36, radius: 5, speed: 30, xp: 25 },
  BLUE_SQUARE: { hp: 12, radius: 8, speed: 140, xp: 45 },
  PINK_SQUARE: { hp: 210, radius: 10, speed: 28, xp: 50 },
  SWARMER: { hp: 21, get radius() { return ENEMY_STATS.WANDERER.radius * ENEMY_CONFIG.swarm.radiusMultiplier }, speed: 120, xp: 8 },
  BRUTE: { hp: 500, radius: 18, get speed() { return ENEMY_STATS.WANDERER.speed * ENEMY_CONFIG.statue.speedMultiplier }, xp: 80 },
  WRAITH: { hp: 85, radius: 28, speed: 94, xp: 85 },
}
export const ENEMY_NAMES: Record<EnemyKind, string> = {
  WANDERER: '游荡者', HUNTER: '猎犬', GREEN: '猎人', BLUE_SQUARE: '幽灵', PINK_SQUARE: '术士（精英）', SWARMER: '蜂群', BRUTE: '石像', WRAITH: '幽魄（精英）',
}
export const ENEMY_CONTACT_DAMAGE: Record<EnemyKind, number> = { WANDERER: 12, HUNTER: 16, GREEN: 12, BLUE_SQUARE: 24, PINK_SQUARE: 2, SWARMER: 7, BRUTE: 33, WRAITH: 32 }
export const ENEMY_CONFIG = {
  spawnEdge: 24, speedOffset: -8, speedVariation: 20, outsideEdge: 80, reenterAfter: 0.35, disappearAfter: 8,
  bullet: { damage: 10, speed: 160, radius: 3, warningFor: 0.3, life: 8, interval: 3.5, intervalVariation: 2.5 },
  pink: { wait: 10, chant: 7, range: 500, damage: 35, retry: 1 },
  elite: { hp: [260, 340, 420], radius: 18, xp: 10, speed: 480, telegraph: 0.65, dash: 0.45, recover: 1.7 },
  green: { earlyChance: 0.08, middleChance: 0.05, lateChance: 0.15, earlyMaxAlive: 8, lateMaxAlive: 12 },
  swarm: { level: 3, chance: 0.06, groupMin: 2, groupMax: 3, radiusMultiplier: 0.6, orbitRadius: 260, orbitFor: 4, angularSpeed: 0.9, dashSpeed: 450, dashFor: 0.9, dashDamage: 14 },
  statue: { level: 12, chance: 0.08, maxAlive: 2, speedMultiplier: 0.5, regen: 10, interval: 7, rockSpeed: 420, rockRadius: 20, rockDamage: 45, rockLife: 7, warningFor: 0.35 },
  wraith: {
    level: 10, chance: 0.06, stalkFor: 3.2, hideFor: 1.65, aimFor: 0.62,
    orbitRadius: 380, hideSpeedMultiplier: 1.45,
    shotSpeed: 325, shotRadius: 9, shotDamage: 22, shotLife: 4.2, shotSpread: .25, shotOffset: 13,
    shotTrackDelay: .12, shotTrackFor: 1.60, shotTurnSpeed: 3.05, shotAimBias: .065, shotMinRange: 40,
    shotTrailSpacing: 7, shotTrailLength: 11,
  },
}
