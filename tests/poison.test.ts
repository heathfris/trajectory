import { describe, expect, it } from 'vitest'
import { ABILITY_BY_ID, hasAbilityPrerequisites, rollCandidates } from '../src/abilities'
import { castActive } from '../src/actives'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { spawnReaperBoss } from '../src/boss'
import { typeChantLetter } from '../src/chant'
import { hurtEnemy } from '../src/combat'
import type { Enemy, GameState } from '../src/data'
import { grantDebugAbility, removeDebugAbility } from '../src/debug'
import { updateSkills } from '../src/skills'
import { createGame, updateGame } from '../src/state'
import { VISUAL_CONFIG } from '../src/config/visuals'

const enemy = (id: number, x = 1100, hp = 1000): Enemy => ({ id, kind: 'WANDERER', x, y: 540, hp, maxHp: hp, radius: 5, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
const poison = (target: Enemy, layers: number, duration = 5) => Object.assign(target, { poisonLayers: layers, poisonFor: duration, poisonTickIn: 1 })
const arena = () => { const game = createGame(8); game.spawnIn = Infinity; game.godMode = true; Object.assign(game.skills, { voodooIn: 99 }); return game }
const advance = (game: GameState, seconds: number) => { for (let step = 0; step < Math.round(seconds * 20); step++) updateSkills(game, .05) }

describe('巫毒、中毒与瘟疫', () => {
  it('六项巫毒加入20项能力池，基础四选三且每种基础都有机会出现', () => {
    expect(ABILITY_BY_ID.size).toBe(20)
    const seen = new Set<string>()
    for (let seed = 1; seed <= 30; seed++) {
      const game = createGame(seed); rollCandidates(game)
      expect(game.candidates).toHaveLength(3)
      for (const id of game.candidates) { expect(['storm_core', 'fire_spark', 'ice_flower', 'voodoo']).toContain(id); seen.add(id) }
    }
    expect(seen.size).toBe(4)
    const game = arena(); expect(hasAbilityPrerequisites(game, 'plague')).toBe(false)
    grantDebugAbility(game, 'voodoo'); expect(hasAbilityPrerequisites(game, 'plague')).toBe(true)
  })
  it('中毒每层每秒基础3加1%最大生命，巫毒强化基础4', () => {
    const game = arena(); game.owned.push('voodoo'); const target = poison(enemy(1), 2); game.enemies = [target]
    updateSkills(game, 1); expect(target.hp).toBeCloseTo(974)
    game.owned.push('voodoo_enhanced'); updateSkills(game, 1); expect(target.hp).toBeCloseTo(946)
  })
  it('Boss持续中毒只受逐层基础伤害，免疫百分比部分', () => {
    const game = arena(); game.owned.push('voodoo', 'voodoo_enhanced'); spawnReaperBoss(game)
    Object.assign(game.boss!, { poisonLayers: 5, poisonFor: 5, poisonTickIn: 1 })
    updateSkills(game, 1); expect(game.boss!.hp).toBeCloseTo(game.boss!.maxHp - 20)
  })
  it('药液追踪移动目标，强化发射三个方向', () => {
    const game = arena(); expect(grantDebugAbility(game, 'voodoo')).toBe(true)
    game.enemies = [enemy(1, 1300)]; game.skills.voodooIn = 0; updateSkills(game, .05)
    expect(game.skills.poisonShots).toHaveLength(1)
    const shot = game.skills.poisonShots[0]; game.enemies[0].y = 700
    updateSkills(game, .05); expect(shot.vy).toBeGreaterThan(0)
    grantDebugAbility(game, 'voodoo_enhanced'); game.skills.poisonShots = []; game.skills.voodooIn = 0; updateSkills(game, .01)
    expect(game.skills.poisonShots).toHaveLength(3)
    expect(new Set(game.skills.poisonShots.map(item => item.vy)).size).toBe(3)
    game.enemies[0].y = 540
    updateSkills(game, .14)
    const heights = game.skills.poisonShots.map(item => item.y)
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(35)
    const side = game.skills.poisonShots.find(item => item.vy > 0)!
    const originalVy = side.vy
    updateSkills(game, .2)
    expect(side.vy).toBeLessThan(originalVy)
  })
  it('连续命中增加中毒层数、同步减速，基础最多3层、突破最多5层', () => {
    const game = arena(); grantDebugAbility(game, 'voodoo'); const target = enemy(1, 985, 100000); game.enemies = [target]
    for (let round = 0; round < 6; round++) { game.skills.voodooIn = 0; updateSkills(game, .05) }
    expect(target.poisonLayers).toBe(3)
    grantDebugAbility(game, 'poison_breakthrough')
    for (let round = 0; round < 4; round++) { game.skills.voodooIn = 0; updateSkills(game, .05) }
    expect(target.poisonLayers).toBe(5)
    expect(target.poisonFor).toBeCloseTo(5)
  })
  it('普通五层毒爆造成25%最大生命加基础伤害，之后清零', () => {
    const game = arena(); expect(grantDebugAbility(game, 'poison_burst')).toBe(true)
    const target = poison(enemy(1), 5); game.enemies = [target]
    expect(castActive(game, 'poison_burst')).toBe(true)
    expect(target.hp).toBeCloseTo(736); expect(target.poisonLayers).toBe(0); expect(target.poisonFor).toBe(0)
    expect(game.activeCooldowns.poison_burst).toBe(ACTIVE_SKILLS.poison_burst.cooldown)
  })
  it('强化五层毒爆造成45%加基础伤害，之后只减少一层', () => {
    const game = arena(); expect(grantDebugAbility(game, 'poison_burst')).toBe(true)
    const target = poison(enemy(1), 5); game.enemies = [target]
    for (const letter of 'veno') typeChantLetter(game, letter)
    expect(game.chant.matched).toBe('poison_burst'); expect(castActive(game, 'poison_burst')).toBe(true)
    expect(target.hp).toBeCloseTo(528); expect(target.poisonLayers).toBe(4); expect(game.chant.typed).toBe('')
  })
  it('Boss毒爆仅百分比减半，普通与强化分别12.5%/22.5%加基础', () => {
    for (const enhanced of [false, true]) {
      const game = arena(); expect(grantDebugAbility(game, 'poison_burst')).toBe(true); spawnReaperBoss(game)
      Object.assign(game.boss!, { x: 1100, y: 540, poisonLayers: 5, poisonFor: 5, poisonTickIn: 1 }); game.forceEnhanced = enhanced
      castActive(game, 'poison_burst')
      expect(game.boss!.hp).toBeCloseTo(game.boss!.maxHp * (enhanced ? .775 : .875) - (enhanced ? 22 : 14))
    }
  })
  it('强化毒爆先结算范围伤害，再向最近最终存活目标传染一层', () => {
    const game = arena(); expect(grantDebugAbility(game, 'poison_burst')).toBe(true); game.forceEnhanced = true
    const doomed = poison(enemy(1, 1100), 3); doomed.hp = 10
    const survivor = enemy(2, 1120); const outside = enemy(3, 1500)
    game.enemies = [doomed, survivor, outside]; castActive(game, 'poison_burst')
    expect(doomed.alive).toBe(false); expect(survivor.hp).toBe(978)
    expect(survivor.poisonLayers).toBe(1); expect(outside.poisonLayers ?? 0).toBe(0)
  })
  it('瘟疫持续贴近3秒传播一层，逐轮最多到来源层数，下一跳不能同轮传播', () => {
    const game = arena(); game.owned.push('voodoo', 'plague')
    const source = poison(enemy(1, 1000, 1000000), 3); const close = enemy(2, 1060, 1000000); const next = enemy(3, 1120, 1000000)
    game.enemies = [source, close, next]
    advance(game, 2.8); expect(close.poisonLayers ?? 0).toBe(0)
    advance(game, .2); expect(close.poisonLayers).toBe(1); expect(next.poisonLayers ?? 0).toBe(0)
    advance(game, 3); expect(close.poisonLayers).toBe(2); expect(next.poisonLayers).toBe(1)
    advance(game, 3); expect(close.poisonLayers).toBe(3); expect(next.poisonLayers).toBe(2)
  })
  it('离开瘟疫范围重置接触；一层来源不会放大成更高层', () => {
    const game = arena(); game.owned.push('voodoo', 'plague')
    const source = poison(enemy(1, 1000, 1000000), 1, 99); const target = enemy(2, 1040, 1000000); game.enemies = [source, target]
    advance(game, 2); target.x = 1300; advance(game, .2); target.x = 1040
    advance(game, 2.8); expect(target.poisonLayers ?? 0).toBe(0)
    advance(game, .2); expect(target.poisonLayers).toBe(1)
    advance(game, 3); expect(target.poisonLayers).toBeLessThanOrEqual(1)
  })
  it('中毒与传播暂停冻结，到期清空中毒和减速', () => {
    const game = arena(); const target = poison(enemy(1), 3, .5); game.enemies = [target]
    game.paused = true; updateGame(game, .05); expect(target.poisonFor).toBe(.5)
    game.paused = false; updateSkills(game, .5); expect(target.poisonLayers).toBe(0); expect(target.poisonFor).toBe(0)
  })
  it('调试移除突破钳制层数，移除基础清空中毒与附属技能', () => {
    const game = arena(); grantDebugAbility(game, 'voodoo'); grantDebugAbility(game, 'poison_breakthrough'); grantDebugAbility(game, 'plague')
    const target = poison(enemy(1), 5); game.enemies = [target]
    removeDebugAbility(game, 'poison_breakthrough'); expect(target.poisonLayers).toBe(3)
    removeDebugAbility(game, 'voodoo'); expect(target.poisonLayers).toBe(0); expect(game.owned).not.toContain('plague')
  })
  it('中毒死亡连锁爆炸每敌只结算一次，特效预算满不漏伤害', () => {
    const game = arena(); game.owned.push('voodoo', 'voodoo_enhanced')
    const first = poison(enemy(1, 1000, 1), 1), second = poison(enemy(2, 1045, 9), 1), third = enemy(3, 1090, 10)
    game.enemies = [first, second, third]
    game.effects = Array.from({ length: VISUAL_CONFIG.budgets.effects }, () => ({ x: 0, y: 0, kind: 'hit' as const, life: 1, maxLife: 1, alive: true }))
    hurtEnemy(game, first, 1, 'fire'); updateSkills(game, 0)
    expect(game.kills).toBe(3); expect(game.enemies.every(target => !target.alive)).toBe(true)
    expect(game.skills.poisonExplosions).toHaveLength(0); expect(game.effects).toHaveLength(VISUAL_CONFIG.budgets.effects)
  })
  it('治疗每个死亡只掷一次，爱心扫掠拾取回复10%最大生命', () => {
    const game = arena(); game.owned.push('voodoo', 'voodoo_healing'); game.randomState = 1972
    game.player.maxHp = 120; game.player.hp = 50
    const target = enemy(1, 1000, 1); game.enemies = [target]
    hurtEnemy(game, target, 1); hurtEnemy(game, target, 1)
    expect(game.kills).toBe(1); expect(game.healPickups).toHaveLength(1)
    game.pointer.x = 1040; updateGame(game, .05)
    expect(game.player.hp).toBe(62); expect(game.healPickups).toHaveLength(0)
    expect(game.damageNumbers.find(number => number.healing)?.value).toBe(12)
    expect(game.awaitingUpgrade).toBe(false)
  })
  it('爱心满血封顶、暂停冻结、过期消失、场上最多32枚', () => {
    const game = arena(); game.owned.push('voodoo', 'voodoo_healing'); game.player.hp = 98
    game.healPickups.push({ x: 960, y: 540, age: 1, life: 20, alive: true })
    updateGame(game, .05); expect(game.player.hp).toBe(100)
    expect(game.damageNumbers.find(number => number.healing)?.value).toBe(2)
    game.healPickups.push({ x: 1400, y: 540, age: 1, life: .02, alive: true })
    game.paused = true; updateGame(game, .05); expect(game.healPickups[0].life).toBe(.02)
    game.paused = false; updateGame(game, .05); expect(game.healPickups).toHaveLength(0)
    game.healPickups = Array.from({ length: 32 }, () => ({ x: 1400, y: 540, age: 1, life: 20, alive: true }))
    game.randomState = 1972; hurtEnemy(game, enemy(2, 1000, 1), 1)
    expect(game.healPickups).toHaveLength(32)
  })
  it('第四主动毒爆可完成咒文并结算叠层伤害', () => {
    const game = arena()
    for (const id of ['white_worm', 'sky_fire', 'zero_field', 'poison_burst'] as const) grantDebugAbility(game, id)
    expect(game.actives).toEqual(['white_worm', 'sky_fire', 'zero_field', 'poison_burst'])
    const target = poison(enemy(1), 5); game.enemies = [target]
    for (const letter of 'veno') typeChantLetter(game, letter)
    expect(game.chant.matched).toBe('poison_burst'); expect(castActive(game, game.actives[3])).toBe(true)
    expect(target.hp).toBeCloseTo(528); expect(game.activeCooldowns.poison_burst).toBe(ACTIVE_SKILLS.poison_burst.cooldown)
  })
})
