import { describe, expect, it } from 'vitest'
import { ABILITIES, ABILITY_BY_ID, grantXp, pickAbility, rerollCandidates, rollCandidates, xpRequirement } from '../src/abilities'
import { killEnemy, updateLightning } from '../src/combat'
import { grantDebugAbility } from '../src/debug'
import { createGame, updateGame } from '../src/state'

function idle(game: ReturnType<typeof createGame>) { game.spawnIn = 999; game.godMode = true }
function collect(game: ReturnType<typeof createGame>) {
  for (const pickup of game.pickups) Object.assign(pickup, { x: game.player.x, y: game.player.y })
  updateGame(game, 0.01)
}
function delay(game: ReturnType<typeof createGame>) { for (let i = 0; i < 8; i++) updateGame(game, 0.05) }

describe('经验与黄色三角', () => {
  it('经验公式保留且需求逐级增长', () => {
    expect(xpRequirement(1)).toBe(76)
    expect(xpRequirement(10)).toBe(360)
    expect(xpRequirement(25)).toBe(1372)
    for (let level = 2; level <= 25; level++) expect(xpRequirement(level)).toBeGreaterThan(xpRequirement(level - 1))
  })
  it('升级生成远处三角，不暂停、不立即回血或进入待选', () => {
    const game = createGame(103); idle(game); game.player.hp = 1
    grantXp(game, xpRequirement(1))
    expect(game.level).toBe(2); expect(game.xp).toBe(0)
    expect(game.xpToNext).toBe(xpRequirement(2))
    expect(game.paused).toBe(false); expect(game.awaitingUpgrade).toBe(false)
    expect(game.pendingLevelUps).toBe(0); expect(game.player.hp).toBe(1)
    expect(game.pickups).toHaveLength(1)
    expect(Math.hypot(game.pickups[0].x - game.player.x, game.pickups[0].y - game.player.y)).toBeGreaterThanOrEqual(200)
  })
  it('拾取回复20%最大生命，冲击波后0.35秒才暂停选择', () => {
    const game = createGame(107); idle(game); game.player.hp = 1
    grantXp(game, xpRequirement(1)); collect(game)
    expect(game.player.hp).toBe(21); expect(game.shockwaves).toHaveLength(1)
    expect(game.paused).toBe(false); expect(game.awaitingUpgrade).toBe(false)
    updateGame(game, 0.05); expect(game.paused).toBe(false)
    delay(game)
    expect(game.paused).toBe(true); expect(game.awaitingUpgrade).toBe(true)
    expect(game.candidates).toHaveLength(3)
    for (const id of game.candidates) expect(['storm_core', 'fire_spark', 'ice_flower', 'voodoo']).toContain(id)
  })
  it('多个拾取排队，不丢失选择', () => {
    const game = createGame(109); idle(game)
    grantXp(game, xpRequirement(1) + xpRequirement(2))
    expect(game.pickups).toHaveLength(2)
    collect(game); delay(game)
    expect(game.pendingLevelUps).toBe(2)
    pickAbility(game, ABILITY_BY_ID.get(game.candidates[0])!)
    expect(game.pendingLevelUps).toBe(1); expect(game.awaitingUpgrade).toBe(true)
    pickAbility(game, ABILITY_BY_ID.get(game.candidates[0])!)
    expect(game.pendingLevelUps).toBe(0); expect(game.awaitingUpgrade).toBe(false); expect(game.paused).toBe(false)
  })
  it('二十项耗尽后拾取仍回血和冲击波，不出现空选择', () => {
    const game = createGame(111); idle(game)
    for (const ability of ABILITIES) grantDebugAbility(game, ability.id)
    game.player.hp = 1; grantXp(game, xpRequirement(1)); collect(game); delay(game)
    expect(game.player.hp).toBe(21); expect(game.shockwaves.length).toBeGreaterThan(0)
    expect(game.awaitingUpgrade).toBe(false); expect(game.paused).toBe(false); expect(game.candidates).toEqual([])
  })
  it('刷新次数与未获得候选保持有效', () => {
    const game = createGame(113); grantDebugAbility(game, 'storm_core'); game.awaitingUpgrade = true; rollCandidates(game)
    expect(game.candidates).not.toContain('storm_core'); expect(game.rerolls).toBe(3)
    rerollCandidates(game); expect(game.rerolls).toBe(2)
    rerollCandidates(game); rerollCandidates(game); expect(game.rerolls).toBe(0)
  })
  it('选择入口拒绝不在候选内、缺少前置和已拥有的能力', () => {
    const game = createGame(115); idle(game)
    game.awaitingUpgrade = true; game.pendingLevelUps = 1; game.paused = true
    game.candidates = ['storm_core', 'fire_spark']
    pickAbility(game, ABILITY_BY_ID.get('overload')!)
    expect(game.owned).toEqual([]); expect(game.pendingLevelUps).toBe(1)
    pickAbility(game, ABILITY_BY_ID.get('storm_core')!)
    expect(game.owned).toEqual(['storm_core'])
    pickAbility(game, ABILITY_BY_ID.get('storm_core')!)
    expect(game.owned).toEqual(['storm_core'])
  })
  it('击杀直接结算经验和击杀数', () => {
    const game = createGame(102)
    const enemy = { id: 1, kind: 'GREEN' as const, x: 200, y: 200, radius: 5, hp: 1, maxHp: 40, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true }
    killEnemy(game, enemy); killEnemy(game, enemy)
    expect(enemy.alive).toBe(false); expect(game.kills).toBe(1); expect(game.xp).toBe(25)
  })
})
describe('自动雷击', () => {
  it('没有雷击时不放电，获得后每秒基础8伤害连锁三目标', () => {
    const game = createGame(137)
    game.enemies = Array.from({ length: 8 }, (_, index) => ({ id: index + 1, kind: 'WANDERER' as const, x: 1000 + index * 50, y: 540, radius: 5, hp: 100, maxHp: 100, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true }))
    updateLightning(game, 0.05); expect(game.bolts).toHaveLength(0)
    grantDebugAbility(game, 'storm_core'); updateLightning(game, 0.05)
    expect(game.stats.lightningInterval).toBe(1)
    expect(game.enemies.filter(enemy => enemy.hp < 100)).toHaveLength(3)
    expect(game.enemies[0].hp).toBe(92)
    expect(game.damageNumbers.length).toBeGreaterThan(0)
  })
})
