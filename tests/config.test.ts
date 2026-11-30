import { describe, expect, it } from 'vitest'
import { ABILITIES, hasAbilityPrerequisites } from '../src/abilities'
import { ENEMY_STATS as EXPORTED_ENEMIES } from '../src/data'
import { ENEMY_STATS } from '../src/config/enemies'
import { PLAYER_CONFIG } from '../src/config/player'
import { SKILL_CONFIG, ABILITY_DEFINITIONS } from '../src/config/skills'
import { PROGRESSION_CONFIG } from '../src/config/progression'
import { createGame } from '../src/state'
import { fireDamage } from '../src/skills'

describe('实际配置来源', () => {
  it('玩家创建直接读取配置，敌人兼容导出使用同一数据', () => {
    const hp = PLAYER_CONFIG.hp
    try {
      PLAYER_CONFIG.hp = 123
      const game = createGame(1)
      expect(game.player.hp).toBe(123)
      expect(game.player.maxHp).toBe(123)
      expect(game.player.radius).toBe(PLAYER_CONFIG.radius)
      expect(game.rerolls).toBe(PROGRESSION_CONFIG.rerolls)
      expect(EXPORTED_ENEMIES).toBe(ENEMY_STATS)
    } finally { PLAYER_CONFIG.hp = hp }
  })
  it('火球计算直接读取配置，候选元数据和前置接通', () => {
    const damage = SKILL_CONFIG.fireball.damage
    try {
      SKILL_CONFIG.fireball.damage = 26
      const game = createGame(2)
      expect(fireDamage(game)).toBe(26)
      game.owned.push('strong_flame')
      expect(fireDamage(game)).toBeCloseTo(26 * SKILL_CONFIG.fireball.strongMultiplier)
      expect(hasAbilityPrerequisites(game, 'overload')).toBe(false)
      game.owned.push('storm_core')
      expect(hasAbilityPrerequisites(game, 'overload')).toBe(true)
      expect(ABILITIES.map(item => item.id)).toEqual(ABILITY_DEFINITIONS.map(item => item.id))
      expect(ABILITIES).toHaveLength(20)
    } finally { SKILL_CONFIG.fireball.damage = damage }
  })
})
