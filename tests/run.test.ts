import { describe, expect, it } from 'vitest'
import { createGame, hurtPlayer, updateGame } from '../src/state'
import { PROGRESSION_CONFIG } from '../src/config/progression'
import { REAPER_CONFIG } from '../src/config/boss'
import { hurtBoss, spawnReaperBoss } from '../src/boss'

describe('普通阶段与死神', () => {
  it('二阶段倒下后停战一秒再通关，暂停冻结收尾演出', () => {
    const game = createGame(1)
    game.time = 390
    spawnReaperBoss(game)
    const boss = game.boss!
    hurtBoss(game, boss, boss.hp)
    for (let i = 0; i < 30; i++) updateGame(game, .05)
    expect(boss.phase).toBe(2)
    hurtBoss(game, boss, boss.hp)
    const defeatedAt = game.time
    expect(game.bossDefeated).toBe(true)
    expect(boss.mode).toBe('dying')
    expect(boss.timer).toBe(1)
    expect(game.runResult).toBeNull()
    game.paused = true
    updateGame(game, .05)
    expect(boss.timer).toBe(1)
    game.paused = false
    for (let i = 0; i < 19; i++) updateGame(game, .05)
    expect(game.runResult).toBeNull()
    hurtPlayer(game, game.player.hp)
    expect(game.player.hp).toBe(100)
    updateGame(game, .05)
    expect(game.runResult).toBe('victory')
    updateGame(game, .05)
    expect(game.time).toBeCloseTo(defeatedAt)
  })

  it('死神登场前正常刷怪', () => {
    for (const time of [120, 240, 350]) {
      const game = createGame(2)
      game.time = time
      game.nextPeakIndex = PROGRESSION_CONFIG.peakTimes.length
      game.spawnIn = 0
      updateGame(game, .05)
      expect(game.enemies.length).toBeGreaterThan(0)
      expect(game.spawnIn).toBeCloseTo(.5 - .05)
      expect(game.runResult).toBeNull()
      expect(game.bullets).toHaveLength(0)
    }
  })
  it('自然或手动生成死神后便停止普通刷怪，场上敌人保留', () => {
    for (const debug of [false, true]) {
      const game = createGame(9)
      game.godMode = true
      game.time = debug ? 120 : REAPER_CONFIG.arrival - .1
      game.nextPeakIndex = PROGRESSION_CONFIG.peakTimes.length
      game.spawnIn = 0
      updateGame(game, .05)
      const existing = [...game.enemies]
      expect(existing).not.toHaveLength(0)
      if (debug) spawnReaperBoss(game)
      game.spawnIn = 0
      updateGame(game, .05)
      expect(game.boss?.bossKind).toBe('reaper')
      for (let i = 0; i < 100; i++) updateGame(game, .05)
      expect(game.enemies).toEqual(existing)
      expect(game.spawnIn).toBe(0)
    }
  })

  it('暂停冻结通关计时，玩家死亡仍立即失败', () => {
    const game = createGame(3)
    game.time = REAPER_CONFIG.arrival - .05
    game.paused = true
    updateGame(game, .05)
    expect(game.runResult).toBeNull()
    game.paused = false
    hurtPlayer(game, game.player.hp)
    expect(game.runResult).toBe('defeat')
    updateGame(game, .05)
    expect(game.time).toBe(REAPER_CONFIG.arrival - .05)
  })
  it('性能场景使用独立计时，期间不生成死神', () => {
    const game = createGame(4)
    game.performanceScene = true
    game.godMode = true
    game.time = REAPER_CONFIG.arrival - .05
    updateGame(game, .05)
    expect(game.runResult).toBeNull()
    expect(game.performanceElapsed).toBe(.05)
    expect(game.boss).toBeNull()
  })
})
