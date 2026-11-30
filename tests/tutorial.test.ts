import { describe, expect, it } from 'vitest'
import { ABILITY_BY_ID, pickAbility } from '../src/abilities'
import { castActive } from '../src/actives'
import { typeChantLetter } from '../src/chant'
import { TRAINING_CONFIG } from '../src/config/player'
import type { GameState } from '../src/data'
import { createGame, movePlayer, resumeGame, skipTutorial, startTutorial, updateGame } from '../src/state'

const training = () => {
  const game = createGame(11)
  startTutorial(game)
  return game
}

function drawArc(game: GameState, radius: number, dt: number, sweep = Math.PI * 2, cx = TRAINING_CONFIG.x) {
  const y = TRAINING_CONFIG.y
  movePlayer(game, { x: cx + radius, y })
  resumeGame(game)
  for (let i = 1; i <= 24; i++) {
    const angle = sweep * i / 24
    movePlayer(game, { x: cx + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius })
    updateGame(game, dt)
  }
}

function advance(game: GameState, seconds: number) {
  for (let i = 0; i < Math.round(seconds / .05); i++) updateGame(game, .05)
}

describe('开局引导与闭环提示', () => {
  it('游荡者静止且不伤人，完成真实闭环后升级并出现三角', () => {
    const game = training()
    movePlayer(game, TRAINING_CONFIG)
    for (let i = 0; i < 100; i++) updateGame(game, .05)
    expect(game.enemies).toHaveLength(1)
    expect(game.tutorial).toMatchObject({ step: 'trail', target: { kind: 'WANDERER', x: TRAINING_CONFIG.x, y: TRAINING_CONFIG.y } })
    expect(game.player.hp).toBe(100)
    expect(game.time).toBe(0)
    drawArc(game, 68, .016)
    expect(game.tutorial?.step).toBe('pickup')
    expect(game.kills).toBe(1)
    expect(game.trail.feedback?.kind).toBe('success')
    expect(game.time).toBe(0)
    expect(game.level).toBe(2)
    expect(game.pickups).toHaveLength(1)
  })

  it('已经画圆但慢于尾迹寿命时有提示，练习不会被跳过', () => {
    const game = training()
    drawArc(game, 68, .034)
    expect(game.trail.feedback?.kind).toBe('slow')
    expect(game.tutorial?.step === 'trail' && game.tutorial.target.hp).toBe(19)
    const feedback = game.trail.feedback
    game.paused = true
    updateGame(game, .05)
    expect(game.trail.feedback).toBe(feedback)
  })

  it('过小、过大和没圈到怪分别给出提示', () => {
    const game = training()
    drawArc(game, 24, .016)
    expect(game.trail.feedback?.kind).toBe('small')
    drawArc(game, 260, .016)
    expect(game.trail.feedback?.kind).toBe('large')
    drawArc(game, 68, .016, Math.PI * 2, 1_260)
    expect(game.trail.feedback?.kind).toBe('empty')
    expect(game.kills).toBe(0)
  })

  it('停在尾迹起点附近时提示合拢，普通直线移动不提示', () => {
    const game = training()
    drawArc(game, 68, .016, Math.PI * 1.77)
    for (let i = 0; i < 4; i++) updateGame(game, .04)
    expect(game.trail.feedback?.kind).toBe('open')
    resumeGame(game)
    for (let i = 0; i < 40; i++) {
      movePlayer(game, { x: 800 + i * 6, y: 540 })
      updateGame(game, .016)
    }
    for (let i = 0; i < 4; i++) updateGame(game, .04)
    expect(game.trail.feedback).toBeNull()
  })

  it('连续空圈的提示在引导中只出现一次，开战后不出现', () => {
    const game = training()
    const emptyArc = () => drawArc(game, 68, .016, Math.PI * 2, 1_260)
    emptyArc()
    expect(game.trail.feedback?.kind).toBe('empty')
    for (let i = 0; i < 30; i++) updateGame(game, .05)
    emptyArc()
    expect(game.trail.feedback).toBeNull()
    skipTutorial(game)
    for (let i = 0; i < 3; i++) {
      emptyArc()
      expect(game.trail.feedback).toBeNull()
    }
    expect(game.trail.history).toHaveLength(0)
  })

  it('拾取、选卡、普通天火、真实吟唱和正式对局完整连通', () => {
    const game = training()
    drawArc(game, 68, .016)
    movePlayer(game, game.pickups[0])
    advance(game, .45)
    expect(game.awaitingUpgrade).toBe(true)
    expect(game.candidates).toEqual(['sky_fire'])
    expect(game.tutorial?.step).toBe('pickup')
    pickAbility(game, ABILITY_BY_ID.get('sky_fire')!)
    updateGame(game, .05)
    expect(game.tutorial?.step).toBe('normal')
    expect(game.owned).toEqual(['sky_fire'])
    expect(game.enemies).toHaveLength(3)
    movePlayer(game, TRAINING_CONFIG)
    updateGame(game, .05)
    expect(castActive(game, 'sky_fire')).toBe(true)
    expect(game.skills.meteors[0].enhanced).toBe(false)
    advance(game, .65)
    expect(game.tutorial?.step).toBe('chant')
    expect(game.enemies[0].hp).toBeLessThan(game.enemies[0].maxHp)
    expect(game.enemies.slice(1).every(target => target.hp === target.maxHp)).toBe(true)
    advance(game, 8)
    for (const letter of 'burn') typeChantLetter(game, letter)
    expect(game.chant.matched).toBe('sky_fire')
    expect(castActive(game, 'sky_fire')).toBe(true)
    expect(game.skills.meteors[0].enhanced).toBe(true)
    advance(game, .65)
    expect(game.tutorial?.step).toBe('complete')
    expect(game.enemies.every(target => (target.strongBurnFor ?? 0) > 0)).toBe(true)
    expect(game.time).toBe(0)
    skipTutorial(game)
    expect(game.level).toBe(1)
    expect(game.actives).toEqual([])
    expect(game.activeCooldowns).toEqual({})
    expect(game.kills).toBe(0)
    expect(game.enemies).toHaveLength(0)
    expect(game.skills.fieldFor).toBe(0)
    updateGame(game, .016)
    expect(game.time).toBe(.016)
  })

  it('跳过引导直接开局，不产生击杀与经验', () => {
    const game = training()
    skipTutorial(game)
    updateGame(game, .016)
    expect(game.tutorial).toBeNull()
    expect(game.enemies).toHaveLength(0)
    expect(game.kills).toBe(0)
    expect(game.xp).toBe(0)
    expect(game.time).toBe(.016)
  })
})
