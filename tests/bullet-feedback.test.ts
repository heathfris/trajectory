import { describe, expect, it } from 'vitest'
import { breakCrystal, castIceField } from '../src/ice'
import { createGame, updateGame } from '../src/state'
import type { Bullet } from '../src/data'
import { VISUAL_CONFIG as V } from '../src/config/visuals'
import { updatePickups } from '../src/upgrades'
import { hurtBoss, spawnReaperBoss, updateBoss } from '../src/boss'

const bullet = (x = 1200, life = 10): Bullet => ({ x, y: 540, vx: 0, vy: 0, radius: 3, life, warningFor: 0, alive: true })
describe('弹幕消失反馈', () => {
  it('全屏清弹同时消除普通弹和核心，各留一次短暂反馈', () => {
    const game = createGame(1); game.bullets = [bullet(), { ...bullet(1300), kind: 'core', element: 'reaper' }]
    castIceField(game, true); castIceField(game, true)
    expect(game.bullets.every(item => !item.alive)).toBe(true)
    expect(game.effects.filter(item => item.kind === 'bullet-clear')).toHaveLength(2)
  })
  it('命中玩家产生反馈，自然到期不产生反馈', () => {
    const game = createGame(1); game.spawnIn = Infinity
    game.bullets = [bullet(game.player.x), bullet(1300, .01)]
    updateGame(game, .02)
    expect(game.bullets).toHaveLength(0)
    expect(game.effects.filter(item => item.kind === 'bullet-clear')).toHaveLength(1)
    for (let i = 0; i < 6; i++) updateGame(game, .05)
    expect(game.effects.filter(item => item.kind === 'bullet-clear')).toHaveLength(0)
  })
  it('特效预算满时仍然清除全部弹幕', () => {
    const game = createGame(1); game.bullets = Array.from({ length: 800 }, () => bullet())
    castIceField(game, true)
    expect(game.bullets.every(item => !item.alive)).toBe(true)
    expect(game.effects.length).toBeLessThanOrEqual(V.budgets.effects)
  })
  it('三角冲击波与强化碎冰只消普通弹并产生反馈', () => {
    for (const source of ['triangle', 'ice']) {
      const game = createGame(1)
      game.bullets = [bullet(1000), { ...bullet(1000), kind: 'core' }]
      if (source === 'triangle') {
        game.shockwaves.push({ ...game.player, radius: 100, affected: [], alive: true }); updatePickups(game, .01)
      } else {
        game.owned.push('enhanced_ice_shards'); game.skills.crystals = 1; breakCrystal(game)
      }
      expect(game.effects.filter(item => item.kind === 'bullet-clear')).toHaveLength(1)
      expect(game.bullets[1].alive).toBe(true)
    }
  })
  it('死神进入二阶段和被击败时都清除旧弹幕，每颗播放一次反馈', () => {
    const game = createGame(1)
    spawnReaperBoss(game)
    const boss = game.boss!
    for (const mode of ['transform', 'dying'] as const) {
      game.bullets = [bullet(), { ...bullet(1300), kind: 'core', element: 'reaper' }]
      const before = game.effects.filter(effect => effect.kind === 'bullet-clear').length
      hurtBoss(game, boss, boss.hp)
      expect(boss).toMatchObject({ phase: 2, mode })
      expect(game.bullets).toHaveLength(0)
      expect(game.effects.filter(effect => effect.kind === 'bullet-clear')).toHaveLength(before + 2)
      if (mode === 'transform') updateBoss(game, boss.timer, () => false)
    }
  })
})
