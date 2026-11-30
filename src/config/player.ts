import { SKILL_CONFIG } from './skills'
import type { CombatStats, TrailStats } from '../data'

/** 生命与角色碰撞：距离为1920×1080逻辑像素，时间为秒。 */
export const PLAYER_CONFIG = {
  hp: 100, radius: 6, invulnerableFor: 0.35,
  shieldInvulnerableFor: 0.25, contactKnockback: 450,
  defaultDamage: 12, eliteContactDamage: 24, paralysisContactMultiplier: 0.5,
}
/** 尾迹基础参数；这里只改变数据来源，不改变闭环判定。 */
export const TRAIL_CONFIG = { spacing: 3.5, recentPoints: 8, maxLength: 900, executeThreshold: 0.1 }
export const TRAIL_FEEDBACK_CONFIG = { historyFor: 1.4, historyPoints: 80, nearDistance: 68, stopFor: .12, showFor: 1.25 }
export const TRAINING_CONFIG = { x: 960, y: 540, guideRadius: 68 }
export const BASE_TRAIL: TrailStats = { life: 0.45, maxPoints: 65, closeDistance: 35, damage: 20, lightningDamage: 0 }
export const BASE_STATS: CombatStats = {
  lightningInterval: 0, lightningDamage: SKILL_CONFIG.lightning.damage, lightningChains: SKILL_CONFIG.lightning.chains, chainRange: SKILL_CONFIG.lightning.chainRange,
  lightningTargets: 1, firstHitMultiplier: 1, chainGrowth: 0, lightningCritChance: 0,
  splashDamage: 0, periodicStorm: false,
  killHealChance: 0, xpMultiplier: 1,
  invulnerableFor: PLAYER_CONFIG.invulnerableFor, dodgeChance: 0,
}
