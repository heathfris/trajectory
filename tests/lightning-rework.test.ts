import { describe, expect, it } from 'vitest'
import { castActive } from '../src/actives'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { updateLightning } from '../src/combat'
import { grantDebugAbility, removeDebugAbility } from '../src/debug'
import type { Enemy } from '../src/data'
import { createGame, updateGame } from '../src/state'
import { updateSkills } from '../src/skills'

const enemy = (id: number, x = 1100): Enemy => ({ id, kind: 'WANDERER', x, y: 540, hp: 1000, maxHp: 1000, radius: 5, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
const arena = () => { const game = createGame(1); game.spawnIn = Infinity; grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'white_worm'); return game }
describe('迅雷急速与雷龙', () => {
  it('普通版空场可释放，8秒急速、间隔0.1、单击三成，冷却中无法刷新', () => {
    const game = arena(); expect(castActive(game, 'white_worm')).toBe(true)
    expect(game.activeCooldowns.white_worm).toBe(ACTIVE_SKILLS.white_worm.cooldown); expect(game.skills.hasteFor).toBe(8)
    const target = enemy(1); game.enemies = [target]; game.lightningIn = 0
    updateLightning(game, 0); expect(game.lightningIn).toBeCloseTo(.1); expect(target.hp).toBeCloseTo(997.6)
    updateSkills(game, 2); expect(castActive(game, 'white_worm')).toBe(false); expect(game.skills.hasteFor).toBe(6)
    updateSkills(game, 6); game.lightningIn = 0; updateLightning(game, 0)
    expect(game.lightningIn).toBe(1); expect(target.hp).toBeCloseTo(989.6)
  })
  it('强化15秒每0.35秒雷龙放电，不加速普通雷击且不会选屏外目标', () => {
    const game = arena(); game.forceEnhanced = true; game.enemies = [enemy(1), enemy(2, 2000)]
    expect(castActive(game, 'white_worm')).toBe(true); expect(game.skills.stormFor).toBe(15)
    expect(game.skills.hasteFor).toBe(0)
    updateSkills(game, .01); expect(game.enemies[0].hp).toBe(992); expect(game.enemies[1].hp).toBe(1000)
    expect(game.bolts[0].points[1]).toBeGreaterThanOrEqual(0)
    updateSkills(game, .33); expect(game.enemies[0].hp).toBe(972)
    updateSkills(game, .02); expect(game.enemies[0].hp).toBe(964)
    updateSkills(game, 15); const hp = game.enemies[0].hp; updateSkills(game, 1)
    expect(game.skills.stormFor).toBe(0); expect(game.enemies[0].hp).toBe(hp)
  })
  it('暂停冻结两种计时，移除技能结束两种状态', () => {
    for (const enhanced of [false, true]) {
      const game = arena(); game.forceEnhanced = enhanced; castActive(game, 'white_worm')
      game.paused = true; updateGame(game, .05)
      expect(game.skills.hasteFor).toBe(enhanced ? 0 : 8); expect(game.skills.stormFor).toBe(enhanced ? 15 : 0)
      removeDebugAbility(game, 'white_worm'); expect(game.skills.hasteFor).toBe(0); expect(game.skills.stormFor).toBe(0)
    }
  })
})
