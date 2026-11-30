import { expect, it } from 'vitest'
import { castActive, getActiveCooldown, updateActives } from '../src/actives'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { grantDebugAbility, removeDebugAbility, setDebugEnhanced } from '../src/debug'
import { createGame, resetGame } from '../src/state'

function setup() {
  const game = createGame(403)
  grantDebugAbility(game, 'white_worm')
  game.enemies.push({ id: 1, kind: 'WANDERER', x: 1000, y: 540, radius: 5, hp: 900, maxHp: 900, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
  game.enemies.push({ ...game.enemies[0], id: 2, x: 1050 }, { ...game.enemies[0], id: 3, x: 1100 })
  return game
}
it('调试授予绕过前置，但不重复获得或消耗升级次数', () => {
  const game = createGame(401); game.awaitingUpgrade = true; game.paused = true
  game.pendingLevelUps = 1; game.candidates = ['storm_core', 'fire_spark']
  expect(grantDebugAbility(game, 'white_worm')).toBe(true)
  expect(grantDebugAbility(game, 'white_worm')).toBe(false)
  expect(game.actives).toEqual(['white_worm'])
  expect(game.pendingLevelUps).toBe(1); expect(game.awaitingUpgrade).toBe(true)
})
it('调试移除再授予技能仍须等待原来的冷却', () => {
  const game = setup(); expect(castActive(game, 'white_worm')).toBe(true)
  removeDebugAbility(game, 'white_worm'); grantDebugAbility(game, 'white_worm')
  expect(castActive(game, 'white_worm')).toBe(false)
  updateActives(game, ACTIVE_SKILLS.white_worm.cooldown)
  expect(castActive(game, 'white_worm')).toBe(true)
})
it('获得当前候选后刷新，不留下已拥有项', () => {
  const game = createGame(405); game.awaitingUpgrade = true; game.pendingLevelUps = 1
  game.candidates = ['storm_core', 'fire_spark']; grantDebugAbility(game, 'storm_core')
  expect(game.candidates).not.toContain('storm_core'); expect(game.pendingLevelUps).toBe(1)
})
it('移除过载重算雷击伤害和链数，允许重新获得', () => {
  const game = createGame(407); grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'overload')
  expect(game.stats.lightningDamage).toBeCloseTo(9.6)
  expect(game.stats.lightningChains).toBe(3)
  expect(removeDebugAbility(game, 'overload')).toBe(true); expect(removeDebugAbility(game, 'overload')).toBe(false)
  expect(game.stats.lightningDamage).toBe(8); expect(game.stats.lightningChains).toBe(2)
  expect(grantDebugAbility(game, 'overload')).toBe(true)
})
it('移除核心级联移除依赖与主动键位', () => {
  const game = createGame(408)
  for (const id of ['storm_core', 'extra_strike', 'overload', 'red_lightning', 'white_worm'] as const) grantDebugAbility(game, id)
  removeDebugAbility(game, 'storm_core')
  expect(game.owned).toEqual([]); expect(game.actives).toEqual([]); expect(game.stats.lightningInterval).toBe(0)
})
it('移除吟唱技能会清除对应咒文并解绑', () => {
  const game = setup(); game.chant = { typed: 'thor', matched: 'white_worm', readyFor: 6 }
  removeDebugAbility(game, 'white_worm')
  expect(game.actives).toEqual([]); expect(game.chant.typed).toBe(''); expect(game.chant.matched).toBeNull()
})
it('免吟唱开关只修改状态，按键才释放，仍受冷却限制', () => {
  const game = setup(); setDebugEnhanced(game, true)
  expect(game.skills.stormFor).toBe(0)
  expect(castActive(game, game.actives[0])).toBe(true)
  expect(game.skills.stormFor).toBe(15)
  expect(castActive(game, game.actives[0])).toBe(false)
  setDebugEnhanced(game, false)
  expect(castActive(game, game.actives[0])).toBe(false)
  updateActives(game, ACTIVE_SKILLS.white_worm.cooldown)
  expect(castActive(game, game.actives[0])).toBe(true); expect(game.skills.hasteFor).toBe(8)
})
it('无冷却允许四个主动连发，开关独立并保留原本的计时', () => {
  const game = createGame(409)
  const ids = ['white_worm', 'sky_fire', 'zero_field', 'poison_burst'] as const
  for (const id of ids) {
    grantDebugAbility(game, id)
    expect(castActive(game, id)).toBe(true)
    expect(getActiveCooldown(game, id)).toBe(ACTIVE_SKILLS[id].cooldown)
  }
  game.godMode = true
  expect(castActive(game, 'sky_fire')).toBe(false)
  game.godMode = false
  game.noCooldown = true
  updateActives(game, 1)
  for (const id of ids) {
    expect(getActiveCooldown(game, id)).toBe(0)
    expect(castActive(game, id)).toBe(true)
    expect(castActive(game, id)).toBe(true)
  }
  expect(game.skills.meteors.every(meteor => !meteor.enhanced)).toBe(true)
  game.paused = true
  expect(castActive(game, 'sky_fire')).toBe(false)
  game.paused = false
  game.noCooldown = false
  for (const id of ids) {
    expect(getActiveCooldown(game, id)).toBe(ACTIVE_SKILLS[id].cooldown - 1)
    expect(castActive(game, id)).toBe(false)
  }
  game.noCooldown = true
  resetGame(game)
  expect(game.noCooldown).toBe(false)
})

it('开启免吟唱清除先前的咒文', () => {
  const game = setup(); game.chant = { typed: 'thor', matched: 'white_worm', readyFor: 6 }
  setDebugEnhanced(game, true); expect(game.chant.typed).toBe(''); expect(game.chant.matched).toBeNull()
})
