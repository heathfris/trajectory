import { describe, expect, it } from 'vitest'
import { ABILITIES, grantXp, pickAbility } from '../src/abilities'
import { createGame, movePlayer, updateGame } from '../src/state'
import { updatePickups } from '../src/upgrades'
import { spawnEnemy } from '../src/enemies'

describe('升级黄色三角与战斗反馈', () => {
  it('升级只生成三角，不暂停、不立即回血或打开技能菜单', () => {
    const game = createGame(18)
    game.player.hp = 20
    grantXp(game, game.xpToNext)
    expect(game.level).toBe(2)
    expect(game.pickups).toHaveLength(1)
    expect(Math.hypot(game.pickups[0].x - game.player.x, game.pickups[0].y - game.player.y)).toBeGreaterThanOrEqual(200)
    expect([game.player.hp, game.paused, game.awaitingUpgrade, game.pendingLevelUps]).toEqual([20, false, false, 0])
  })

  it('三角远处靠近、近处逃跑，停留超过30秒也不会消失', () => {
    const game = createGame(1)
    game.pickups.push({ x: 1400, y: 540, vx: 0, vy: 0, age: 0, alive: true })
    updatePickups(game, 0.05)
    expect(game.pickups[0].vx).toBeLessThan(0)
    Object.assign(game.pickups[0], { x: 1050, vx: 0, age: 40 })
    updatePickups(game, 0.05)
    expect(game.pickups[0].vx).toBeGreaterThan(0)
    expect(game.pickups[0].alive).toBe(true)
  })

  it('扫掠拾取回血、清普通弹、击退敌人，延时后开卡', () => {
    const game = createGame(9)
    game.godMode = true
    game.spawnIn = 999
    game.player.hp = 20
    game.pickups.push({ x: 1000, y: 540, vx: 0, vy: 0, age: 1, alive: true })
    const enemy = spawnEnemy(game, 'WANDERER')!
    Object.assign(enemy, { x: 1040, y: 540, vx: 0, vy: 0, turnIn: 999 })
    game.bullets.push({ x: 1000, y: 540, vx: 0, vy: 0, radius: 3, life: 10, warningFor: 0, kind: 'normal', alive: true })
    movePlayer(game, { x: 1100, y: 540 })
    updateGame(game, 0.05)
    expect(game.pickups).toHaveLength(0)
    expect(game.player.hp).toBe(40)
    expect(game.bullets).toHaveLength(0)
    expect(game.paused).toBe(false)
    for (let i = 0; i < 8; i++) updateGame(game, 0.05)
    expect(game.enemies.find(item => item.id === enemy.id)!.knockX).toBeGreaterThan(0)
    expect(game.awaitingUpgrade).toBe(true)
    expect(game.candidates.length).toBeGreaterThan(0)
  })

  it('二十项耗尽后仍可回血清弹，不产生空选择或循环升级', () => {
    const game = createGame(12)
    game.owned = ABILITIES.map(ability => ability.id)
    game.player.hp = 10
    game.pickups.push({ x: 960, y: 540, vx: 0, vy: 0, age: 1, alive: true })
    updatePickups(game, 0.05)
    expect(game.player.hp).toBe(30)
    expect(game.shockwaves).toHaveLength(1)
    expect(game.pendingLevelUps).toBe(0)
    expect(game.awaitingUpgrade).toBe(false)
  })

  it('同时拾取多个三角会逐次选卡，暂停冻结波纹和数字', () => {
    const game = createGame(14)
    game.spawnIn = 999
    for (let i = 0; i < 2; i++) game.pickups.push({ x: 960, y: 540, vx: 0, vy: 0, age: 1, alive: true })
    updateGame(game, 0.05)
    for (let i = 0; i < 8; i++) updateGame(game, 0.05)
    expect(game.pendingLevelUps).toBe(2)
    const radius = game.shockwaves[0].radius
    updateGame(game, 0.05)
    expect(game.shockwaves[0].radius).toBe(radius)
    pickAbility(game, ABILITIES.find(ability => ability.id === game.candidates[0])!)
    expect(game.pendingLevelUps).toBe(1)
    expect(game.awaitingUpgrade).toBe(true)
  })
})
