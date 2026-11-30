import { describe, expect, it } from 'vitest'
import { castActive, updateActives } from '../src/actives'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { typeChantLetter } from '../src/chant'
import { updateLightning } from '../src/combat'
import type { Enemy } from '../src/data'
import { grantDebugAbility } from '../src/debug'
import { applyStrongBurn, fireDamage, updateSkills } from '../src/skills'
import { createGame, updateGame } from '../src/state'

function enemy(id: number, x: number, hp = 1000): Enemy {
  return { id, kind: 'WANDERER', x, y: 540, radius: 5, hp, maxHp: hp, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true }
}
describe('九技能战斗回归', () => {
  it('麻痹冻结敌人移动和攻击，碰撞伤害减半', () => {
    const game = createGame(13); game.spawnIn = 999
    const target = enemy(1, game.player.x)
    target.paralysisFor = 0.7; target.attackIn = 0.01
    target.vx = 80; game.enemies = [target]
    const point = { x: target.x, y: target.y }
    updateGame(game, 0.05)
    expect({ x: target.x, y: target.y }).toEqual(point)
    expect(target.attackIn).toBe(0.01)
    expect(target.paralysisFor).toBeCloseTo(0.65)
    expect(game.player.hp).toBe(94)
    expect(game.damageFlashFor).toBeGreaterThan(0)
    expect(target.knockX).toBeGreaterThan(0)
  })
  it('强化雷击增加一道独立电击，过载每道四目标并增伤20%', () => {
    const game = createGame(2)
    for (const id of ['storm_core', 'extra_strike', 'overload'] as const) grantDebugAbility(game, id)
    game.enemies = Array.from({ length: 10 }, (_, index) => enemy(index + 1, 1000 + index * 40))
    updateLightning(game, 0.05)
    expect(game.bolts.filter(bolt => bolt.points[0] === game.player.x && bolt.points[1] === game.player.y)).toHaveLength(2)
    expect(game.stats.lightningTargets).toBe(2)
    expect(game.stats.lightningChains).toBe(3)
    expect(game.enemies[0].hp).toBeCloseTo(990.4)
    expect(game.enemies.filter(target => target.hp < 1000)).toHaveLength(5)
  })
  it('红电按种子每轮判定，触发六目标且伤害1.5倍', () => {
    let red = 0, yellow = 0, paralyzed = 0
    for (let seed = 1; seed <= 1000; seed++) {
      const game = createGame(seed * 2654435761)
      grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'red_lightning')
      game.enemies = Array.from({ length: 8 }, (_, index) => enemy(index + 1, 1000 + index * 40))
      updateLightning(game, 0.01)
      const count = game.enemies.filter(target => target.hp < 1000).length
      if (count === 6) {
        red++; expect(game.enemies[0].hp).toBe(988)
        for (const target of game.enemies) if (target.paralysisFor) { expect(target.paralysisFor).toBe(0.7); paralyzed++ }
      } else { yellow++; expect(count).toBe(3); expect(game.enemies[0].hp).toBe(992) }
    }
    expect(red).toBeGreaterThan(70); expect(red).toBeLessThan(130); expect(yellow).toBeGreaterThan(800)
    expect(paralyzed).toBeGreaterThan(red * 2); expect(paralyzed).toBeLessThan(red * 6)
  })
  it('火球1.2秒发射，扫过目标18伤害，分裂三个方向', () => {
    const game = createGame(6); grantDebugAbility(game, 'fire_spark'); game.enemies = [enemy(1, 1200)]
    updateSkills(game, 1.19); expect(game.skills.fireballs).toHaveLength(0)
    updateSkills(game, 0.011); expect(game.skills.fireballs).toHaveLength(1)
    for (let i = 0; i < 20; i++) updateSkills(game, 0.05)
    expect(game.enemies[0].hp).toBe(982)
    game.skills.fireballs = []; game.skills.fireIn = 0
    grantDebugAbility(game, 'split_fireball'); updateSkills(game, 0)
    expect(game.skills.fireballs).toHaveLength(3)
    expect(new Set(game.skills.fireballs.map(ball => ball.vy)).size).toBe(3)
  })
  it('强烈火焰增伤20%并附加三个普通灼烧tick', () => {
    const game = createGame(7); grantDebugAbility(game, 'strong_flame')
    const target = enemy(1, 1000); game.enemies = [target]
    game.skills.fireballs.push({ x: 1000, y: 540, vx: 0, vy: 0, damage: fireDamage(game), life: 4, alive: true })
    updateSkills(game, 0)
    expect(target.hp).toBeCloseTo(978.4); expect(target.burnFor).toBe(3)
    for (let i = 0; i < 60; i++) updateSkills(game, 0.05)
    expect(target.hp).toBeCloseTo(1000 - 21.6 - 3 * 4.32)
    expect(target.burnFor).toBeCloseTo(0)
    updateSkills(game, 1); expect(target.hp).toBeCloseTo(1000 - 21.6 - 3 * 4.32)
  })
  it('天火落地范围180、伤害当前火球300%，burn额外全场点燃一秒', () => {
    const game = createGame(10); grantDebugAbility(game, 'sky_fire')
    game.enemies = [enemy(1, 1000), enemy(2, 1100), enemy(3, 1500)]
    castActive(game, 'sky_fire'); updateSkills(game, 0.6)
    expect(game.enemies.map(target => target.hp)).toEqual([946, 946, 1000])
    updateActives(game, ACTIVE_SKILLS.sky_fire.cooldown)
    for (const letter of 'burn') typeChantLetter(game, letter)
    castActive(game, 'sky_fire'); updateSkills(game, 0.05)
    expect(game.skills.fieldFor).toBe(0)
    for (let i = 0; i < 12; i++) updateSkills(game, 0.05)
    expect(game.skills.fieldFor).toBeGreaterThan(0)
    expect(game.enemies[2].strongBurnFor).toBeGreaterThan(6)
    const arrived = enemy(4, 1800); game.enemies.push(arrived); updateSkills(game, 0.05)
    expect(arrived.strongBurnFor).toBeGreaterThan(6)
    for (let i = 0; i < 20; i++) updateSkills(game, 0.05)
    expect(game.skills.fieldFor).toBe(0)
  })
  it('强灼烧共10tick，不叠层，刷新时长', () => {
    const game = createGame(11); const target = enemy(1, 1000, 100); game.enemies = [target]
    applyStrongBurn(target); updateSkills(game, 0.25); applyStrongBurn(target)
    expect(target.strongBurnFor).toBe(7); expect(target.strongBurnIn).toBeCloseTo(0.45)
    target.strongBurnFor = 7; target.strongBurnIn = 0.7
    let damage = 0
    for (let i = 0; i < 10; i++) {
      target.hp = 100; updateSkills(game, 0.7); damage += 100 - target.hp
    }
    expect(damage).toBeCloseTo(10 * (2 + 0.9)); expect(target.strongBurnFor).toBe(0)

  })

})
