import { describe, expect, it } from 'vitest'
import { ABILITY_BY_ID, hasAbilityPrerequisites, rollCandidates } from '../src/abilities'
import { castActive } from '../src/actives'
import { typeChantLetter } from '../src/chant'
import { hurtTarget } from '../src/combat'
import { ACTIVE_SKILLS, SKILL_CONFIG as S } from '../src/config/skills'
import { VISUAL_CONFIG as V } from '../src/config/visuals'
import type { Enemy, GameState } from '../src/data'
import { grantDebugAbility, removeDebugAbility } from '../src/debug'
import { spawnElite, updateElite, updateEnemies } from '../src/enemies'
import { castIceField, updateIce, updateIceStatus } from '../src/ice'
import { updateSkills } from '../src/skills'
import { createGame, hurtPlayer, updateGame } from '../src/state'

const enemy = (id: number, x: number, y = 540, kind: Enemy['kind'] = 'WANDERER'): Enemy => ({ id, kind, x, y, hp: 1000, maxHp: 1000, radius: 5, vx: 100, vy: 0, turnIn: 99, attackIn: 0, outsideFor: 0, alive: true })
function fire(game: GameState) { game.skills.fireIn = 0; updateSkills(game, 0) }

describe('火冰构筑与伤害反馈', () => {
  it('新基础冰花在开局候选，四项强化前置准确，碎冰强化不依赖碎冰', () => {
    const game = createGame(1); rollCandidates(game)
    expect(game.candidates).toHaveLength(3)
    for (const id of game.candidates) expect(['storm_core', 'fire_spark', 'ice_flower', 'voodoo']).toContain(id)
    for (const id of ['great_fireball', 'ice_shards', 'enhanced_ice_shards', 'zero_field'] as const) expect(hasAbilityPrerequisites(game, id)).toBe(false)
    grantDebugAbility(game, 'ice_flower')
    for (const id of ['ice_shards', 'enhanced_ice_shards', 'zero_field'] as const) expect(hasAbilityPrerequisites(game, id)).toBe(true)
    expect(ABILITY_BY_ID.size).toBe(20)
  })
  it('第4轮是豪火球，分裂同轮强化，空转不计数', () => {
    const game = createGame(2)
    grantDebugAbility(game, 'fire_spark'); grantDebugAbility(game, 'great_fireball'); grantDebugAbility(game, 'split_fireball')
    fire(game); expect(game.skills.fireAttacks).toBe(0)
    game.enemies = [enemy(1, 1200)]
    for (let round = 1; round <= 8; round++) {
      game.skills.fireballs = []; fire(game)
      expect(game.skills.fireballs).toHaveLength(3)
      for (const ball of game.skills.fireballs) {
        expect(ball.great).toBe(round % 4 === 0)
        expect(ball.damage).toBeCloseTo(S.fireball.damage * (round % 4 === 0 ? 1.2 : 1))
        expect(Math.hypot(ball.vx, ball.vy)).toBeCloseTo(S.fireball.speed * (round % 4 === 0 ? 1.5 : 1))
      }
    }
  })
  it('每颗豪火球穿透多敌，重复接触每敌只伤一次，普通火球仍单目标', () => {
    const game = createGame(3); game.enemies = [enemy(1, 1000), enemy(2, 1050)]
    const ball = { x: 960, y: 540, vx: 480, vy: 0, life: 4, damage: 28.8, great: true, hitIds: [] as number[], alive: true }
    game.skills.fireballs.push(ball); updateSkills(game, .2)
    expect(game.enemies.map(item => item.hp)).toEqual([971.2, 971.2]); expect(ball.alive).toBe(true)
    ball.x = 960; updateSkills(game, .2)
    expect(game.enemies.map(item => item.hp)).toEqual([971.2, 971.2]); expect(ball.hitIds).toEqual([1, 2])
    game.skills.fireballs = [{ ...ball, x: 960, great: false, damage: 24, hitIds: [], alive: true }]; updateSkills(game, .2)
    expect(game.enemies[0].hp).toBe(947.2); expect(game.enemies[1].hp).toBe(971.2)
  })
  it('火/电伤害颜色覆盖小怪、精英；玩家显示暗红实际扣血', () => {
    const game = createGame(4); game.enemies.push(enemy(1, 1100))
    const elite = spawnElite(game, 0); game.elites.push(elite)
    for (const target of [game.enemies[0], elite]) {
      hurtTarget(game, target, 8, 'fire'); expect(game.damageNumbers.at(-1)?.color).toBe(V.numbers.fire)
      hurtTarget(game, target, 8, 'lightning'); expect(game.damageNumbers.at(-1)?.color).toBe(V.numbers.lightning)
    }
    game.player.hp = 3; hurtPlayer(game, 12)
    expect(game.damageNumbers.at(-1)?.color).toBe(V.numbers.player)
    expect(game.damageNumbers.at(-1)?.value).toBe(3)
  })

  it('冰晶3秒生成、最多3，暂停停止增长；冰花被移除会清空', () => {
    const game = createGame(5); grantDebugAbility(game, 'ice_flower')
    updateIce(game, 2.99); expect(game.skills.crystals).toBe(0)
    updateIce(game, .01); expect(game.skills.crystals).toBe(1)
    updateIce(game, 30); expect(game.skills.crystals).toBe(3)
    game.skills.crystals = 0; game.paused = true; updateGame(game, .05); expect(game.skills.crystals).toBe(0)
    game.skills.crystals = 3; removeDebugAbility(game, 'ice_flower'); expect(game.skills.crystals).toBe(0)
  })
  it('一次实际受击耗一晶减伤50%，无敌/护盾/开发无敌不耗；数字保留过渡起色', () => {
    const game = createGame(6); grantDebugAbility(game, 'ice_flower'); game.skills.crystals = 3
    hurtPlayer(game, 20)
    expect(game.player.hp).toBe(90); expect(game.skills.crystals).toBe(2)
    expect(game.damageNumbers.at(-1)).toMatchObject({ value: 10, color: V.numbers.player, fromColor: V.numbers.ice, maxLife: .8 })
    hurtPlayer(game, 20); expect(game.skills.crystals).toBe(2)
    game.player.invulnerableFor = 0; game.shieldCharges = 1; hurtPlayer(game, 20); expect(game.skills.crystals).toBe(2)
    game.godMode = true; hurtPlayer(game, 20, true); expect(game.skills.crystals).toBe(2)
    game.godMode = false; hurtPlayer(game, 30, true); expect(game.player.hp).toBe(75); expect(game.skills.crystals).toBe(1)
    expect(game.effects.some(effect => effect.kind === 'ice-break')).toBe(true)
  })
  it('碎冰只命中面向最近敌人的40度短扇形；强化独立80度26并清弹推敌', () => {
    const game = createGame(7); grantDebugAbility(game, 'ice_flower'); grantDebugAbility(game, 'ice_shards'); game.skills.crystals = 1
    game.enemies = [enemy(1, 1000), enemy(2, 1040, 590), enemy(3, 1120), enemy(4, 880)]
    hurtPlayer(game, 10)
    expect(game.enemies.map(item => item.hp)).toEqual([983, 1000, 1000, 1000])
    const enhanced = createGame(8); grantDebugAbility(enhanced, 'ice_flower'); grantDebugAbility(enhanced, 'enhanced_ice_shards'); enhanced.skills.crystals = 1
    enhanced.enemies = [enemy(1, 1000), enemy(2, 1040, 590), enemy(3, 1120), enemy(4, 880)]
    enhanced.bullets = [
      { x: 1000, y: 540, vx: 0, vy: 0, radius: 3, warningFor: 0, life: 3, alive: true },
      { x: 1000, y: 540, vx: 0, vy: 0, radius: 3, kind: 'core', warningFor: 0, life: 3, alive: true },
      { x: 1200, y: 540, vx: 0, vy: 0, radius: 3, warningFor: 0, life: 3, alive: true },
    ]
    hurtPlayer(enhanced, 10)
    expect(enhanced.enemies.map(item => item.hp)).toEqual([974, 974, 1000, 1000])
    expect(enhanced.enemies[3].knockX).toBeLessThan(0)
    expect(enhanced.bullets.map(item => item.alive)).toEqual([false, true, true])
    expect(enhanced.pulses.at(-1)).toMatchObject({ radius: 140, color: V.ice.color })
  })
  it('冰域施放后进入冷却，域内敌人减速20%、弹丸30%，离域恢复', () => {
    const game = createGame(9); grantDebugAbility(game, 'zero_field'); game.spawnIn = 999
    expect(castActive(game, 'zero_field')).toBe(true); expect(game.activeCooldowns.zero_field).toBe(ACTIVE_SKILLS.zero_field.cooldown); expect(game.skills.iceFieldFor).toBe(10)
    game.enemies = [enemy(1, 1050), enemy(2, 1300)]
    game.bullets.push({ x: 1050, y: 500, vx: 100, vy: 0, radius: 3, warningFor: 0, life: 4, alive: true })
    updateGame(game, .05)
    expect(game.enemies[0].x).toBeCloseTo(1054); expect(game.enemies[1].x).toBeCloseTo(1305)
    expect(game.bullets[0].x).toBeCloseTo(1053.5); expect(game.bullets[0].vx).toBe(100)
    game.pointer.x = 1500; updateGame(game, .05); expect(game.bullets[0].x).toBeCloseTo(1058.5)
  })
  it('asd 唱完可清所有弹丸、冻结普通敌人7秒和精英3秒', () => {
    const game = createGame(10); grantDebugAbility(game, 'zero_field')
    game.enemies = [enemy(1, 1200, 540, 'GREEN')]; game.elites.push(spawnElite(game, 0))
    game.bullets.push({ x: 0, y: 0, vx: 0, vy: 0, radius: 3, kind: 'core', warningFor: 0, life: 4, alive: true })
    for (const letter of 'asd') typeChantLetter(game, letter)
    expect(game.chant.matched).toBe('zero_field'); expect(castActive(game, 'zero_field')).toBe(true); expect(game.chant.typed).toBe('')
    expect(game.skills.iceFieldFor).toBe(10); expect(game.bullets.every(item => !item.alive)).toBe(true)
    expect(game.enemies[0].frozenFor).toBe(7); expect(game.elites[0].frozenFor).toBe(3)
    const point = { x: game.enemies[0].x, y: game.enemies[0].y }; updateEnemies(game, 1)
    expect({ x: game.enemies[0].x, y: game.enemies[0].y }).toEqual(point); expect(game.bullets.filter(item => item.alive)).toHaveLength(0)
    expect(game.enemies[0].chilledFor).toBe(5)
  })
  it('寒冷从解冻后开始，冻住不会发弹，禁弹5秒后恢复发射', () => {
    const game = createGame(11); const target = enemy(1, 1200, 540, 'GREEN'); game.enemies.push(target)
    castIceField(game, true); updateEnemies(game, 7)
    expect(target.frozenFor).toBe(0); expect(target.chilledFor).toBe(5); expect(game.bullets).toHaveLength(0)
    updateEnemies(game, 4.9); expect(target.chilledFor).toBeCloseTo(.1); expect(game.bullets).toHaveLength(0)
    updateEnemies(game, .11); expect(game.bullets).toHaveLength(1)
    const elite = spawnElite(game, 0); game.elites.push(elite); elite.phase = 'dash'; elite.phaseIn = .01; elite.charges = 1; elite.chilledFor = 5
    game.bullets = []; updateElite(game, elite, .02); expect(game.bullets).toHaveLength(0)
    const frozen = { frozenFor: 3, chilledFor: 5 }; updateIceStatus(frozen, 3.2); expect(frozen.chilledFor).toBeCloseTo(4.8)
  })
})
