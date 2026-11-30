import { describe, expect, it } from 'vitest'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { castActive, equipActive, updateActives } from '../src/actives'
import { chantHint, CHANT_READY_TIME, typeChantLetter, updateChant } from '../src/chant'
import { grantDebugAbility } from '../src/debug'
import { createGame, resetGame, updateGame } from '../src/state'

function setup() {
  const game = createGame(303)
  game.spawnIn = 999
  grantDebugAbility(game, 'white_worm')
  grantDebugAbility(game, 'sky_fire')
  game.enemies.push({ id: 1, kind: 'WANDERER', x: 1000, y: 540, radius: 5, hp: 900, maxHp: 900, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
  return game
}
function typeWord(game: ReturnType<typeof createGame>, word: string) { for (const letter of word) typeChantLetter(game, letter) }

describe('技能冷却与吟唱', () => {
  it('没有主动技能时不监听输入', () => {
    const game = createGame(301); typeWord(game, 'thor')
    expect(game.chant.typed).toBe('')
  })
  it.each([['thor', 'white_worm'], ['burn', 'sky_fire']] as const)('%s逐字反馈，完整匹配后进入强化就绪', (word, id) => {
    const game = setup()
    for (let i = 0; i < word.length; i++) {
      typeChantLetter(game, word[i])
      expect(game.chant.typed).toBe(word.slice(0, i + 1))
      expect(game.chant.readyFor).toBe(CHANT_READY_TIME)
    }
    expect(game.chant.matched).toBe(id)
    typeChantLetter(game, 'x'); expect(game.chant.typed).toBe(word)
  })
  it('错误字母清除未完成的咒文，之后可以立刻重输', () => {
    const game = setup(); typeWord(game, 'tx')
    expect(game.chant.typed).toBe('')
    typeWord(game, 'thor')
    expect(game.chant.matched).toBe('white_worm')
  })
  it('输入后显示后续字母，不输入时无提示', () => {
    const game = setup(); expect(chantHint(game)).toBe('')
    typeWord(game, 't'); expect(chantHint(game)).toBe('thor')
  })
  it.each(['th', 'thor'])('未完成或就绪的 %s 到时清除', word => {
    const game = setup(); typeWord(game, word)
    updateChant(game, CHANT_READY_TIME)
    expect(game.chant).toEqual({ typed: '', matched: null, readyFor: 0 })
  })
  it('暂停冻结吟唱和主动冷却，不接受技能输入', () => {
    const game = setup(); castActive(game, 'white_worm'); typeWord(game, 't')
    updateGame(game, .05)
    expect(game.activeCooldowns.white_worm).toBeCloseTo(ACTIVE_SKILLS.white_worm.cooldown - .05)
    expect(game.chant.readyFor).toBeCloseTo(CHANT_READY_TIME - .05)
    game.paused = true
    const readyFor = game.chant.readyFor
    const remaining = game.activeCooldowns.white_worm
    updateGame(game, .05); typeWord(game, 'hor')
    expect(game.chant.typed).toBe('t'); expect(game.chant.readyFor).toBe(readyFor)
    expect(game.activeCooldowns.white_worm).toBe(remaining)
    expect(castActive(game, 'sky_fire')).toBe(false)
  })
  it('普通和强化共用冷却，失败尝试不会消耗完整咒文', () => {
    const game = setup()
    expect(castActive(game, 'white_worm')).toBe(true)
    updateActives(game, ACTIVE_SKILLS.white_worm.cooldown - .5)
    typeWord(game, 'thor')
    expect(castActive(game, 'white_worm')).toBe(false)
    expect(game.chant.matched).toBe('white_worm')
    expect(game.activeCooldowns.white_worm).toBeCloseTo(.5)
    updateActives(game, .5); updateChant(game, .5)
    expect(castActive(game, 'white_worm')).toBe(true)
    expect(game.skills.stormFor).toBe(15)
    expect(game.chant.typed).toBe('')
    expect(game.activeCooldowns.white_worm).toBe(ACTIVE_SKILLS.white_worm.cooldown)
    expect(castActive(game, 'white_worm')).toBe(false)
  })
  it('burn 匹配释放强化天火，另一技能仍按通用倍率结算', () => {
    const game = setup(); typeWord(game, 'burn')
    expect(castActive(game, 'sky_fire')).toBe(true)
    expect(game.skills.meteors[0].enhanced).toBe(true)
    typeWord(game, 'burn'); expect(castActive(game, 'white_worm')).toBe(true)
    expect(game.skills.hasteFor).toBe(8); expect(game.skills.hasteDamageMultiplier).toBeCloseTo(.36); expect(game.skills.stormFor).toBe(0)
    expect(game.chant.matched).toBeNull()
  })
  it('普通释放成功会结束未完成的咒文', () => {
    const game = setup(); typeWord(game, 'th')
    expect(castActive(game, 'white_worm')).toBe(true)
    expect(game.chant.typed).toBe('')
  })
  it('四个主动技能独立冷却，重开清除冷却与咒文', () => {
    const game = createGame(379)
    const cooldowns = [['sky_fire', 3], ['white_worm', 10], ['zero_field', 8], ['poison_burst', 3]] as const
    for (const [id, seconds] of cooldowns) {
      equipActive(game, id)
      expect(castActive(game, id)).toBe(true)
      expect(game.activeCooldowns[id]).toBe(seconds)
      expect(castActive(game, id)).toBe(false)
    }
    updateActives(game, 3)
    expect(game.activeCooldowns).toEqual({ white_worm: 7, zero_field: 5 })
    equipActive(game, 'sky_fire')
    expect(game.actives).toEqual(['sky_fire', 'white_worm', 'zero_field', 'poison_burst'])
    typeWord(game, 'burn'); resetGame(game)
    expect(game.chant.typed).toBe(''); expect(game.activeCooldowns).toEqual({})
  })
})
