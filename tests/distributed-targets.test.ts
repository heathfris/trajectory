import { describe, expect, it } from 'vitest'
import { createGame } from '../src/state'
import { grantDebugAbility } from '../src/debug'
import { updateLightning } from '../src/combat'
import { updateSkills } from '../src/skills'
import { castActive } from '../src/actives'
import type { Enemy } from '../src/data'

const enemy = (id: number, x: number, y = 540): Enemy => ({ id, kind: 'WANDERER', x, y, hp: 1000, maxHp: 1000, radius: 5, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
describe('多道追踪攻击分配不同目标', () => {
  it('双雷击分别从玩家发向最近两个目标，少于两目标仍保留两道', () => {
    const game = createGame(1); grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'extra_strike')
    game.enemies = [enemy(3, 1200), enemy(1, 1000), enemy(2, 1100)]
    updateLightning(game, 0)
    const roots = game.bolts.filter(b => b.points[0] === game.player.x && b.points[1] === game.player.y)
    expect(roots.map(b => b.points.at(-2))).toEqual([1000, 1100])
    const single = createGame(1); grantDebugAbility(single, 'storm_core'); grantDebugAbility(single, 'extra_strike'); single.enemies = [enemy(1, 1000)]
    updateLightning(single, 0); expect(single.enemies[0].hp).toBe(984)
  })
  it('巫毒三发锁定最近三个不同目标，不把索敌范围外目标分配进去', () => {
    const game = createGame(1); grantDebugAbility(game, 'voodoo'); grantDebugAbility(game, 'voodoo_enhanced')
    game.enemies = [enemy(4, 1800), enemy(3, 1300), enemy(1, 1100), enemy(2, 1200)]
    game.skills.voodooIn = 0; updateSkills(game, 0)
    expect(game.skills.poisonShots.map(s => s.targetId)).toEqual([1, 2, 3])
  })
  it('游龙从龙头向最近三人放电，每道最多三个不同目标', () => {
    const game = createGame(1); grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'white_worm'); game.forceEnhanced = true
    game.enemies = Array.from({length: 20}, (_,i) => enemy(i + 1, 1150 + i % 5 * 25, 440 + Math.floor(i / 5) * 25))
    castActive(game, 'white_worm'); updateSkills(game, 0)
    const {x,y}=game.skills.dragon!
    const branches=game.bolts.filter(b=>b.points[0]===x&&b.points[1]===y)
    const closest=game.enemies.slice().sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y)).slice(0,3)
    expect(branches).toHaveLength(3)
    expect(branches.map(b=>[b.points.at(-2),b.points.at(-1)])).toEqual(closest.map(e=>[e.x,e.y]))
    expect(game.bolts).toHaveLength(9);expect(game.enemies.filter(e=>e.hp===992)).toHaveLength(9)
  })
  it('药液原目标死亡后优先找未被其他药液锁定的目标，单目标仍发三发', () => {
    const game = createGame(1); grantDebugAbility(game, 'voodoo'); grantDebugAbility(game, 'voodoo_enhanced')
    game.enemies = [enemy(1, 1100), enemy(2, 1200), enemy(3, 1300), enemy(4, 1400)]
    game.skills.voodooIn = 0; updateSkills(game, 0)
    game.enemies[0].alive = false; updateSkills(game, .25)
    expect(game.skills.poisonShots.map(s => s.targetId)).toEqual([4, 2, 3])
    const single = createGame(1); grantDebugAbility(single, 'voodoo'); grantDebugAbility(single, 'voodoo_enhanced'); single.enemies = [enemy(1, 1200)]
    single.skills.voodooIn = 0; updateSkills(single, 0)
    expect(single.skills.poisonShots.map(s => s.targetId)).toEqual([1, 1, 1])
  })
  it('落雷视觉预算满不漏分支伤害，单目标不重复连锁自身', () => {
    const game = createGame(1); grantDebugAbility(game, 'storm_core'); grantDebugAbility(game, 'white_worm'); game.forceEnhanced = true
    game.enemies = [enemy(1, 1100)]
    game.bolts = Array.from({length: 256}, () => ({points: [0,0,1,1], life: .1, maxLife: .1, alive: true}))
    castActive(game, 'white_worm'); updateSkills(game, .01)
    expect(game.enemies[0].hp).toBe(992); expect(game.bolts).toHaveLength(256)
  })
})
