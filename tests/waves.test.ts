import { describe, expect, it } from 'vitest'
import { createGame, updateGame } from '../src/state'
import { getSpawnInterval, getSpawnKind, updateWaveSchedule } from '../src/waves'
import { spawnElite, updateElite } from '../src/enemies'

describe('死神登场前的普通波次', () => {
  it('等级加快生成，数量拥挤时限流', () => {
    expect(getSpawnInterval(0)).toBe(0.9)
    expect(getSpawnInterval(15)).toBe(0.5)
    expect(getSpawnInterval(90, false, 6)).toBeCloseTo(0.3)
    expect(getSpawnInterval(90, false, 20)).toBe(0.2)
    expect(getSpawnInterval(90, false, 20, 101)).toBe(1.5)
    expect(getSpawnInterval(90, false, 20, 141)).toBe(3)
  })

  it('旧版执行代码的每60秒休整后开启3秒爆发，间隔0.08秒', () => {
    for (const start of [60, 123, 186, 249, 312]) {
      expect(getSpawnInterval(start)).toBe(0.08)
      expect(getSpawnInterval(start + 2.99)).toBe(0.08)
      expect(getSpawnInterval(start + 3)).toBe(0.5)
    }
  })

  it('每个事件只触发一次，跳过节点时能补齐调度', () => {
    const game = createGame(11)
    game.time = 61
    expect(updateWaveSchedule(game)).toEqual([0])
    expect(updateWaveSchedule(game)).toEqual([])
    game.time = 340
    expect(updateWaveSchedule(game)).toEqual([1, 2, 3, 4])
  })

  it('一级只生成游荡光球，同种子重现旧版组合', () => {
    const game = createGame(3)
    expect(getSpawnKind(game, 0)).toBe('WANDERER')
    const a = createGame(88), b = createGame(88)
    a.level = b.level = 6
    const seqA = Array.from({ length: 300 }, () => getSpawnKind(a, 100))
    expect(seqA).toEqual(Array.from({ length: 300 }, () => getSpawnKind(b, 100)))
    expect(new Set(seqA)).toEqual(new Set(['HUNTER', 'GREEN', 'BLUE_SQUARE', 'SWARMER']))
  })

  it('3级解锁绿球、6级蓝方块、10级最多一只粉方块', () => {
    const game = createGame(89)
    game.level = 2
    expect(Array.from({ length: 200 }, () => getSpawnKind(game, 10))).not.toContain('GREEN')
    game.level = 3
    expect(Array.from({ length: 200 }, () => getSpawnKind(game, 10))).toContain('GREEN')
    game.level = 6
    expect(Array.from({ length: 200 }, () => getSpawnKind(game, 10))).toContain('BLUE_SQUARE')
    game.level = 10
    expect(getSpawnKind(game, 10)).toBe('PINK_SQUARE')
    game.enemies.push({ id: 1, kind: 'PINK_SQUARE', x: 100, y: 100, radius: 10, hp: 200, maxHp: 200, vx: 0, vy: 0, turnIn: 1, attackIn: 1, outsideFor: 0, alive: true })
    expect(Array.from({ length: 200 }, () => getSpawnKind(game, 10))).not.toContain('PINK_SQUARE')
  })

  it('压力事件从同一侧涌入8只蓝方块', () => {
    const game = createGame(91)
    game.godMode = true
    game.time = 59.99
    game.spawnIn = 999
    updateGame(game, 0.05)
    const blue = game.enemies.filter(enemy => enemy.kind === 'BLUE_SQUARE')
    expect(blue).toHaveLength(8)
    const sideCounts = [blue.filter(e => e.x < 0).length, blue.filter(e => e.x > 1920).length, blue.filter(e => e.y < 0).length, blue.filter(e => e.y > 1080).length]
    expect(Math.max(...sideCounts)).toBe(8)
    expect(game.elites).toHaveLength(0)
  })
})

describe('精英冲撞者', () => {
  it('按压力节点设置生命，并在蓄力结束锁定冲刺方向', () => {
    const game = createGame(5)
    game.player.x = 900
    game.player.y = 500
    const elite = spawnElite(game, 0)
    expect(elite.hp).toBe(260)
    elite.x = 700
    elite.y = 500
    elite.phaseIn = 0.01
    updateElite(game, elite, 0.05)
    expect(elite.phase).toBe('dash')
    expect(elite.vx).toBeGreaterThan(0)
    const locked = { x: elite.vx, y: elite.vy }
    game.player.y = 900
    updateElite(game, elite, 0.05)
    expect(elite.vx).toBe(locked.x)
    expect(elite.vy).toBe(locked.y)
  })

  it('完成冲刺后进入明确的恢复窗口，再次蓄力前保持静止', () => {
    const game = createGame(6)
    const elite = spawnElite(game, 2)
    expect(elite.hp).toBe(420)
    elite.phase = 'dash'
    elite.phaseIn = 0.01
    elite.vx = 420
    const x = elite.x
    updateElite(game, elite, 0.05)
    expect(elite.phase).toBe('recover')
    expect(elite.x).toBeGreaterThan(x)
    const stoppedX = elite.x
    updateElite(game, elite, 0.05)
    expect(elite.x).toBe(stoppedX)
  })

  it('每两次冲刺后向四周发射一次带预警的环形弹幕', () => {
    const game = createGame(7)
    const elite = spawnElite(game, 1)
    for (let charge = 0; charge < 2; charge++) {
      elite.phase = 'dash'
      elite.phaseIn = 0.01
      elite.vx = 480
      elite.vy = 0
      updateElite(game, elite, 0.05)
      expect(elite.phase).toBe('recover')
      if (charge === 0) elite.phase = 'dash'
    }
    expect(game.bullets).toHaveLength(12)
    expect(game.bullets.every(bullet => bullet.warningFor > 0)).toBe(true)
  })
})
