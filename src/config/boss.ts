import { ENEMY_STATS } from './enemies'

/** 死神。距离使用战场逻辑像素，时间以秒计。 */
export const REAPER_CONFIG = {
  arrival: 360,
  radius: 48,
  entranceFor: 1.2,
  transformFor: 1.25,
  defeatFor: 1,
  phaseOne: { hp: ENEMY_STATS.BRUTE.hp * 100, speed: 112, contactDamage: 32, recovery: .74, openingFraction: .04 },
  phaseTwo: { hp: 24_000, speed: 180, contactDamage: 44, recovery: .53, openingFraction: .05 },
  scythe: {
    damage: [38, 48], warning: [.88, .64], duration: [.24, .26],
    inner: [54, 80], outer: [385, 520], halfAngle: [1.02, .63],
  },
  volley: {
    warning: [.76, .66], duration: [.24, .48], damage: [21, 27], speed: [294, 375],
    count: [15, 27], spread: [.16, .19], rounds: [1, 2], interval: .23, radius: 6, life: 5,
  },
  dash: {
    damage: [42, 52], warning: [.85, .66], duration: [.6, .72], width: [126, 148], distance: [1240, 1480],
  },
  sigils: {
    damage: [36, 46], warning: [1.05, .82], duration: [.22, .26], radius: [104, 104], spacing: [188, 177], emberFor: 1.45, emberDamage: 19,
  },
} as const
