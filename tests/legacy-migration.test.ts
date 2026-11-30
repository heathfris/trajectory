import { hurtBoss } from '../src/boss'
import { REAPER_CONFIG } from '../src/config/boss'
import { expect, it } from 'vitest'
import { pickAbility, ABILITY_BY_ID } from '../src/abilities'
import { grantDebugAbility } from '../src/debug'
import { spawnEnemy } from '../src/enemies'
import { createGame, hurtPlayer, updateGame } from '../src/state'

it('旧版粉方块有10秒等待与7秒吟唱，爆炸穿透无敌帧，调试无敌仍有效', () => {
  const game = createGame(601)
  game.spawnIn = 999
  const pink = spawnEnemy(game, 'PINK_SQUARE')!
  Object.assign(pink, { x: 980, y: 540, chantFor: -6.99, vx: 0, vy: 0 })
  game.player.invulnerableFor = 999
  updateGame(game, 0.02)
  expect(game.player.hp).toBe(65)
  expect(pink.chantFor).toBe(10)
  game.godMode = true
  pink.chantFor = -6.99
  updateGame(game, 0.02)
  expect(game.player.hp).toBe(65)
})

it('100生命与0.35秒保护同时结算，生命归零立即失败', () => {
  const game = createGame(602)
  hurtPlayer(game, 14)
  expect(game.player.hp).toBe(86)
  expect(game.player.invulnerableFor).toBe(0.35)
  hurtPlayer(game, 24)
  expect(game.player.hp).toBe(86)
  game.player.invulnerableFor = 0
  hurtPlayer(game, 100)
  expect(game.player.hp).toBe(0)
  expect(game.runResult).toBe('defeat')
})

it('真实模拟六分钟普通阶段，击败死神后延迟一秒结算', () => {
  const game = createGame(603)
  game.godMode = true
  grantDebugAbility(game, 'storm_core')
  for (let frame = 0; frame < 10_000 && !game.gameOver; frame++) {
    if (game.awaitingUpgrade) pickAbility(game, ABILITY_BY_ID.get(game.candidates[0])!)
    else if (game.pickups[0]) Object.assign(game.pointer, { x: game.pickups[0].x, y: game.pickups[0].y })
    if (game.time >= REAPER_CONFIG.arrival && game.boss?.alive) hurtBoss(game, game.boss, game.boss.hp)
    updateGame(game, 0.05)

  }
  expect(game.time).toBeGreaterThan(REAPER_CONFIG.arrival)
  expect(game.runResult).toBe('victory')
  const frozen = game.time
  updateGame(game, 0.05)
  expect(game.time).toBe(frozen)
})
