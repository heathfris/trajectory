import { castActive } from '../src/actives'
import { grantDebugAbility } from '../src/debug'
import { describe, expect, it } from 'vitest'
import { updateSkills } from '../src/skills'
import { createGame, hurtPlayer, updateGame } from '../src/state'
import type { Enemy } from '../src/data'

describe('柔和受伤与雷龙放电', () => {
  it('定向伤害记录来袭角度，非定向伤害没有伪造来源', () => {
    const game = createGame(1)
    hurtPlayer(game, 12, false, { x: game.player.x - 100, y: game.player.y })
    expect(Math.abs(game.damageDirection!)).toBeCloseTo(Math.PI)
    expect(game.damageFlashFor).toBeLessThanOrEqual(0.18)
    game.player.invulnerableFor = 0
    hurtPlayer(game, 12)
    expect(game.damageDirection).toBeNull()
    expect(game.damageNumbers).toHaveLength(2)
  })

  it('运动弹丸依据速度反向记录来源，受伤数字和无敌规则保持', () => {
    const game = createGame(2)
    game.spawnIn = 999
    game.bullets.push({ x: 950, y: 540, vx: 300, vy: 0, radius: 3, damage: 10, warningFor: 0, life: 2, alive: true })
    updateGame(game, 0.05)
    expect(game.player.hp).toBe(90)
    expect(Math.abs(game.damageDirection!)).toBeCloseTo(Math.PI)
    expect(game.player.invulnerableFor).toBeGreaterThan(0)
  })

  it('强化小白虫从龙头向当前存活目标放电，目标死亡后仍继续', () => {
    const game = createGame(3)
    grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'white_worm'); game.forceEnhanced = true
    const enemy: Enemy = { id: 1, kind: 'WANDERER', x: 1100, y: 500, radius: 5, hp: 100, maxHp: 100, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true }
    game.enemies.push(enemy); castActive(game, 'white_worm'); updateSkills(game, .01)
    expect(game.bolts[0].points.slice(0, 2)).toEqual([game.skills.dragon!.x, game.skills.dragon!.y])
    expect(enemy.hp).toBe(92)
    enemy.alive = false
    const next = { ...enemy, id: 2, x: 1300, alive: true, hp: 100 }
    game.enemies.push(next); updateSkills(game, .35)
    expect(game.bolts.at(-1)!.points.slice(0, 2)).toEqual([game.skills.dragon!.x, game.skills.dragon!.y])
  })
})
