import { describe, expect, it } from 'vitest'
import { ABILITIES, hasAbilityPrerequisites, rollCandidates } from '../src/abilities'
import { grantDebugAbility } from '../src/debug'
import { createGame } from '../src/state'

describe('当前技能候选池', () => {
  it('只包含20项互不重复的当前能力', () => {
    expect(ABILITIES.map(a => a.id).sort()).toEqual(['storm_core', 'extra_strike', 'overload', 'red_lightning', 'white_worm', 'fire_spark', 'split_fireball', 'strong_flame', 'sky_fire', 'great_fireball', 'ice_flower', 'ice_shards', 'enhanced_ice_shards', 'zero_field', 'voodoo', 'voodoo_enhanced', 'voodoo_healing', 'poison_breakthrough', 'plague', 'poison_burst'].sort())
    expect(new Set(ABILITIES.map(a => a.id)).size).toBe(20)
  })
  it('初次四基础选三，所有后续选择有效且20项耗尽', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const game = createGame(seed)
      rollCandidates(game)
      expect(game.candidates).toHaveLength(3)
      for (const id of game.candidates) expect(['storm_core', 'fire_spark', 'ice_flower', 'voodoo']).toContain(id)
      while (game.owned.length < 20) {
        rollCandidates(game)
        expect(game.candidates.length).toBeGreaterThan(0)
        expect(game.candidates.length).toBeLessThanOrEqual(3)
        expect(new Set(game.candidates).size).toBe(game.candidates.length)
        for (const id of game.candidates) {
          expect(game.owned).not.toContain(id)
          expect(hasAbilityPrerequisites(game, id)).toBe(true)
        }
        grantDebugAbility(game, game.candidates[0])
      }
      rollCandidates(game)
      expect(game.candidates).toEqual([])
    }
  })
  it('小白虫要求三项雷电被动，火球强化需要火球', () => {
    const game = createGame(41)
    expect(hasAbilityPrerequisites(game, 'extra_strike')).toBe(false)
    expect(hasAbilityPrerequisites(game, 'sky_fire')).toBe(false)
    grantDebugAbility(game, 'storm_core')
    grantDebugAbility(game, 'extra_strike')
    expect(hasAbilityPrerequisites(game, 'white_worm')).toBe(false)
    grantDebugAbility(game, 'red_lightning')
    expect(hasAbilityPrerequisites(game, 'white_worm')).toBe(true)
    grantDebugAbility(game, 'fire_spark')
    for (const id of ['split_fireball', 'strong_flame', 'sky_fire'] as const) expect(hasAbilityPrerequisites(game, id)).toBe(true)
  })
})
