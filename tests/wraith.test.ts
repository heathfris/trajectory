import { describe, expect, it } from 'vitest'
import { nearestTarget, nearestTargets } from '../src/combat'
import { ENEMY_CONFIG, ENEMY_STATS } from '../src/config/enemies'
import { MAX_BULLETS, type Bullet } from '../src/data'
import { isWraithHidden, spawnEnemy, updateEnemies, updateWraithBullet } from '../src/enemies'
import { createGame, updateGame } from '../src/state'
import { getSpawnKind } from '../src/waves'
import { wraithHull } from '../src/wraithRenderer'

const W = ENEMY_CONFIG.wraith

function readyVolley() {
  const game = createGame(7)
  game.spawnIn = 999
  const enemy = spawnEnemy(game, 'WRAITH')!
  Object.assign(enemy, { x: 340, y: 340, wraith: { phase: 'aim', timeLeft: .01, angle: 0 } })
  return { game, enemy }
}

const heading = (bullet: Bullet) => Math.atan2(bullet.vy, bullet.vx)

describe('幽魄', () => {
  it('始终绘制一个凸八边形，呼吸变形会移动顶点', () => {
    const shape = wraithHull(200, 360, 28, 0)
    const later = wraithHull(200, 360, 28, Math.PI * .5)
    expect(shape).toHaveLength(16)
    expect(later).toHaveLength(16)
    expect(later).not.toEqual(shape)
    for (const points of [shape, later]) {
      for (let i = 0; i < 8; i++) {
        const a = i * 2, b = (i + 1) % 8 * 2, c = (i + 2) % 8 * 2
        const cross = (points[b] - points[a]) * (points[c + 1] - points[b + 1])
          - (points[b + 1] - points[a + 1]) * (points[c] - points[b])
        expect(cross).toBeGreaterThan(0)
      }
    }
  })

  it('达到解锁等级后进入普通抽选，且场上至多一只', () => {
    const game = createGame(77)
    game.level = W.level - 1
    expect(Array.from({ length: 256 }, () => getSpawnKind(game, 200))).not.toContain('WRAITH')
    game.level = W.level
    spawnEnemy(game, 'PINK_SQUARE')
    expect(Array.from({ length: 256 }, () => getSpawnKind(game, 200))).toContain('WRAITH')
    expect(spawnEnemy(game, 'WRAITH')?.hp).toBe(ENEMY_STATS.WRAITH.hp)
    expect(spawnEnemy(game, 'WRAITH')).toBeNull()
    expect(Array.from({ length: 256 }, () => getSpawnKind(game, 200))).not.toContain('WRAITH')
  })

  it('隐身期间退出自动索敌，重新现身时锁定弹道并等完预警', () => {
    const game = createGame(23)
    const wraith = spawnEnemy(game, 'WRAITH')!
    Object.assign(wraith, { x: 560, y: 540 })
    expect(nearestTarget(game, game.player)).toBe(wraith)
    for (let i = 0; i < 64; i++) updateEnemies(game, .05)
    expect(isWraithHidden(wraith)).toBe(true)
    expect(nearestTarget(game, game.player)).toBeNull()
    expect(nearestTargets(game, game.player, 3, 1000)).toEqual([])
    expect(game.bullets).toHaveLength(0)
    for (let i = 0; i < 33; i++) updateEnemies(game, .05)
    expect(wraith.wraith?.phase).toBe('aim')
    const lockedAngle = wraith.wraith!.angle
    game.player.y = 50
    for (let i = 0; i < 12; i++) updateEnemies(game, .05)
    expect(game.bullets).toHaveLength(0)
    updateEnemies(game, .025)
    expect(game.bullets).toHaveLength(2)
    const [left, right] = game.bullets
    for (const shot of game.bullets) expect(shot).toMatchObject({ element: 'wraith', damage: W.shotDamage, radius: W.shotRadius })
    expect(heading(left)).toBeCloseTo(lockedAngle - W.shotSpread)
    expect(heading(right)).toBeCloseTo(lockedAngle + W.shotSpread)
    expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeCloseTo(W.shotOffset * 2)
  })

  it('只剩一枚弹丸的预算时跳过整对，空间足够时发射两枚', () => {
    const { game, enemy } = readyVolley()
    const fixture: Bullet = { x: 0, y: 0, vx: 0, vy: 0, radius: 3, warningFor: 0, life: 1, alive: true }
    game.bullets = Array.from({ length: MAX_BULLETS - 1 }, () => ({ ...fixture }))
    updateEnemies(game, .02)
    expect(game.bullets).toHaveLength(MAX_BULLETS - 1)
    game.bullets.pop()
    enemy.wraith = { phase: 'aim', timeLeft: .01, angle: 0 }
    updateEnemies(game, .02)
    expect(game.bullets.slice(-2).map(bullet => bullet.element)).toEqual(['wraith', 'wraith'])
  })

  it('前段直飞，转向限速，追踪结束后直飞，拖尾按预算保留路径', () => {
    const { game, enemy } = readyVolley()
    updateEnemies(game, .02)
    enemy.alive = false
    const shot = game.bullets[0]
    game.pointer = { x: 560, y: 760 }
    for (let i = 0; i < 2; i++) updateGame(game, .05)
    expect(heading(shot)).toBeCloseTo(-W.shotSpread)
    updateGame(game, .05)
    expect(heading(shot)).toBeGreaterThan(-W.shotSpread)
    expect(heading(shot) + W.shotSpread).toBeLessThanOrEqual(W.shotTurnSpeed * (.15 - W.shotTrackDelay) + 1e-8)
    expect(Math.hypot(shot.vx, shot.vy)).toBeCloseTo(W.shotSpeed)
    for (let i = 0; i < 7; i++) updateGame(game, .05)
    expect(heading(shot) + W.shotSpread).toBeGreaterThan(.85)
    expect(shot.y).toBeGreaterThan(340)
    game.pointer = { x: 1500, y: 900 }
    for (let i = 0; i < 27; i++) updateGame(game, .05)
    const finalHeading = heading(shot)
    const tail = shot.wraithFlight!.trail
    expect(tail).toHaveLength(W.shotTrailLength)
    expect(tail[0].x).toBeLessThan(tail.at(-1)!.x)
    game.pointer = { x: 1620, y: 100 }
    updateGame(game, .05)
    expect(heading(shot)).toBeCloseTo(finalHeading)
    game.paused = true
    const age = shot.wraithFlight!.age
    updateGame(game, .05)
    expect(shot.wraithFlight!.age).toBe(age)
  })

  it('玩家擦身或绕到弹后时永久脱锁，后续也不回头', () => {
    const { game } = readyVolley()
    updateEnemies(game, .02)
    const shot = game.bullets[0]
    updateWraithBullet(shot, { x: shot.x - 100, y: shot.y }, .20)
    const angle = heading(shot)
    expect(shot.wraithFlight?.straight).toBe(true)
    updateWraithBullet(shot, { x: shot.x + 300, y: shot.y + 200 }, .25)
    expect(heading(shot)).toBe(angle)
  })

  it('白色弹丸扫过碰撞边缘时只造成伤害，并走通用消弹反馈', () => {
    const game = createGame(7)
    game.spawnIn = 999
    game.bullets.push({
      x: game.player.x - W.shotSpeed * .025,
      y: game.player.y + game.player.radius + W.shotRadius - .1,
      vx: W.shotSpeed, vy: 0, element: 'wraith', damage: W.shotDamage,
      radius: W.shotRadius, life: 1, warningFor: 0, alive: true,
    })
    updateGame(game, .05)
    expect(game.player.hp).toBe(100 - W.shotDamage)
    expect(game.player).not.toHaveProperty('visionFor')
    expect(game.bullets).toHaveLength(0)
    expect(game.effects.some(effect => effect.kind === 'bullet-clear')).toBe(true)
  })
})
