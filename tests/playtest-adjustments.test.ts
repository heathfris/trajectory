import { describe, expect, it } from 'vitest'
import { castActive } from '../src/actives'
import { ENEMY_CONFIG } from '../src/config/enemies'
import { typeChantLetter } from '../src/chant'
import type { Enemy } from '../src/data'
import { grantDebugAbility } from '../src/debug'
import { spawnEnemy } from '../src/enemies'
import { castIceField, iceMovementMultiplier } from '../src/ice'
import { updateSkills } from '../src/skills'
import { createGame, updateGame } from '../src/state'
import { getSpawnKind } from '../src/waves'

const enemy = (id: number, x: number): Enemy => ({ id, kind: 'WANDERER', x, y: 540, hp: 1000, maxHp: 1000, radius: 5, vx: 100, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })

describe('试玩反馈回归', () => {
  it('普通领域区分敌人20%与弹丸30%，离域恢复并留下短冰痕', () => {
    const game = createGame(1); game.spawnIn = Infinity; game.godMode = true
    const target = enemy(1, 1050); game.enemies.push(target)
    const bullet = { x: 1050, y: 560, vx: 100, vy: 0, radius: 3, warningFor: 0, life: 8, alive: true }
    game.bullets.push(bullet); castIceField(game, false)
    updateGame(game, .05)
    expect(target.x).toBeCloseTo(1054)
    expect(bullet.x).toBeCloseTo(1053.5)
    expect(game.effects.some(effect => effect.kind === 'ice-trail')).toBe(true)
    Object.assign(target, { x: 1400, y: 540 }); bullet.x = 1400
    updateGame(game, .05)
    expect(target.x).toBeCloseTo(1405); expect(bullet.x).toBeCloseTo(1405)
  })
  it('迅雷可在空场完成吟唱并召唤雷龙', () => {
    const game = createGame(3); grantDebugAbility(game, 'white_worm')
    for (const letter of 'thor') typeChantLetter(game, letter)
    expect(castActive(game, 'white_worm')).toBe(true)
    expect(game.chant.typed).toBe('')
    expect(game.skills.stormFor).toBe(15); expect(game.skills.hasteFor).toBe(0)
  })
  it('蜂群每组2–3，兽潮每批至多展开一组', () => {
    const game = createGame(5)
    for (let seed = 1; seed <= 30; seed++) {
      game.enemies = []; game.randomState = seed
      spawnEnemy(game, 'SWARMER')
      expect(game.enemies.length).toBeGreaterThanOrEqual(2); expect(game.enemies.length).toBeLessThanOrEqual(3)
    }
    const chance = ENEMY_CONFIG.swarm.chance
    try {
      ENEMY_CONFIG.swarm.chance = 1
      for (let seed = 1; seed <= 20; seed++) {
        const run = createGame(seed); run.godMode = true; run.level = 3; run.time = 60; run.nextPeakIndex = 1; run.spawnIn = 0
        updateGame(run, .01)
        expect(run.enemies.filter(item => item.kind === 'SWARMER').length).toBeLessThanOrEqual(3)
      }
    } finally { ENEMY_CONFIG.swarm.chance = chance }
  })
  it('绿色猎人达到自然生成上限后不继续抽中', () => {
    const game = createGame(6); game.level = 3
    game.enemies = Array.from({ length: 8 }, (_, id) => ({ ...enemy(id, 1000), kind: 'GREEN' as const }))
    expect(Array.from({ length: 300 }, () => getSpawnKind(game, 0))).not.toContain('GREEN')
    game.level = 10; game.enemies.push(...Array.from({ length: 4 }, (_, id) => ({ ...enemy(id + 8, 1000), kind: 'GREEN' as const })), { ...enemy(13, 1300), kind: 'PINK_SQUARE' })
    expect(Array.from({ length: 300 }, () => getSpawnKind(game, 0))).not.toContain('GREEN')
  })
  it('巫毒与领域减速取较强者，减速最多三层', () => {
    const game = createGame(7); const target = enemy(1, 1000)
    Object.assign(target, { poisonLayers: 5, poisonFor: 5 }); castIceField(game, false)
    expect(iceMovementMultiplier(game, target)).toBeCloseTo(.7)
    game.owned.push('voodoo_healing'); expect(iceMovementMultiplier(game, target)).toBeCloseTo(.55)
  })
})
