import { describe, expect, it, vi } from 'vitest'
import { Graphics } from 'pixi.js'
import { hurtBoss, reaperVolleyAngle, spawnReaperBoss, updateBoss } from '../src/boss'
import { REAPER_CONFIG as C } from '../src/config/boss'
import { ENEMY_STATS } from '../src/config/enemies'
import { MAX_BULLETS, type GameState, type ReaperBoss } from '../src/data'
import { spawnEnemy } from '../src/enemies'
import { drawReaperBoss } from '../src/reaperRenderer'
import { createGame, updateGame } from '../src/state'
import type { Point } from '../src/geometry'

const ignoreHit = () => false

function advance(game: GameState, seconds: number, hit = ignoreHit) {
  while (seconds > 1e-8) {
    const dt = Math.min(.05, seconds)
    updateBoss(game, dt, hit)
    seconds -= dt
  }
}

function arena() {
  const game = createGame(711)
  game.spawnIn = 999
  spawnReaperBoss(game)
  return { game, boss: game.boss! }
}

function secondPhase(game: GameState, boss: ReaperBoss) {
  hurtBoss(game, boss, boss.hp)
  advance(game, C.transformFor)
}

function move(game: GameState, point: Point) {
  Object.assign(game.player, point)
  Object.assign(game.pointer, point)
  game.player.previous = { ...point }
}

describe('死神', () => {
  it('六分钟只登场一次，一阶段生命是石像的 100 倍', () => {
    const game = createGame(712)
    game.time = C.arrival - .05
    updateBoss(game, .01, ignoreHit)
    expect(game.boss).toBeNull()
    game.time = C.arrival
    updateBoss(game, .05, ignoreHit)
    const boss = game.boss
    expect(boss).toMatchObject({ phase: 1, hp: ENEMY_STATS.BRUTE.hp * 100 })
    spawnReaperBoss(game)
    updateBoss(game, .05, ignoreHit)
    expect(game.boss).toBe(boss)
  })

  it('一阶段循环使用镰斩、扇弹、冲锋、印记，预警和图形都存在', () => {
    const { game, boss } = arena()
    const graphics = new Graphics()
    const names = new Set()
    for (let frame = 0; frame < 250; frame++) {
      updateBoss(game, .05, ignoreHit)
      if (boss.mode !== 'warning' || names.has(boss.attack)) continue
      names.add(boss.attack)
      graphics.clear()
      drawReaperBoss(graphics, boss, boss.age)
      expect(graphics.context.instructions.length).toBeGreaterThan(8)
      if (names.size === 4) break
    }
    expect([...names]).toEqual(['scythe', 'volley', 'dash', 'sigils'])
    expect(game.bullets.filter(bullet => bullet.element === 'reaper')).toHaveLength(C.volley.count[0])
    graphics.destroy()
  })

  it('第一次死亡蜕变为低血量的二阶段，冲锋变为两段且预警缩短', () => {
    const { game, boss } = arena()
    hurtBoss(game, boss, boss.hp)
    const hp = boss.hp
    expect(boss).toMatchObject({ phase: 2, mode: 'transform', hp: C.phaseTwo.hp })
    expect(hp).toBeLessThan(C.phaseOne.hp)
    expect(game.bossDefeated).toBe(false)
    hurtBoss(game, boss, hp)
    expect(boss.hp).toBe(hp)
    advance(game, C.transformFor)
    expect(boss).toMatchObject({ mode: 'warning', attack: 'dash', duration: C.dash.warning[1] })
    expect(boss.areas).toHaveLength(2)
    expect(boss.duration).toBeLessThan(C.dash.warning[0])
    advance(game, 8)
    const shots = game.bullets.filter(bullet => bullet.element === 'reaper')
    expect(shots).toHaveLength(C.volley.count[1] * C.volley.rounds[1])
    const angle = (index: number) => Math.atan2(shots[index].vy, shots[index].vx)
    const delta = angle(C.volley.count[1]) - angle(0)
    expect(Math.atan2(Math.sin(delta), Math.cos(delta))).toBeCloseTo(C.volley.spread[1] * .5)
    expect((C.volley.count[1] - 1) * C.volley.spread[1]).toBeGreaterThan(Math.PI)
  })

  it('破绽只放大一次直接命中，持续伤害不消耗破绽', () => {
    const { game, boss } = arena()
    advance(game, C.entranceFor + C.scythe.warning[0] + C.scythe.duration[0] + .05)
    expect(boss).toMatchObject({ mode: 'recover', opening: true })
    hurtBoss(game, boss, 10, 'fire', false)
    expect(boss.opening).toBe(true)
    expect(boss.hp).toBe(C.phaseOne.hp - 10)
    hurtBoss(game, boss, 20, 'lightning')
    expect(boss.hp).toBe(C.phaseOne.hp * (1 - C.phaseOne.openingFraction) - 30)
    expect(boss.opening).toBe(false)
    hurtBoss(game, boss, 30, 'lightning')
    expect(boss.hp).toBe(C.phaseOne.hp * (1 - C.phaseOne.openingFraction) - 60)
  })

  it('镰斩预警不伤人，随后只命中一次', () => {
    const { game, boss } = arena()
    move(game, { x: boss.x, y: boss.y + 400 })
    const hit = vi.fn(() => true)
    advance(game, C.entranceFor, hit)
    move(game, { x: boss.x, y: boss.y + C.scythe.outer[0] - 10 })
    advance(game, C.scythe.warning[0], hit)
    expect(boss.mode).toBe('strike')
    expect(hit).not.toHaveBeenCalled()
    advance(game, C.scythe.duration[0], hit)
    expect(hit).toHaveBeenCalledTimes(1)
    expect(hit.mock.calls[0]).toEqual([C.scythe.damage[0], boss])
  })

  it('扇弹预警的方向和实弹一致，场上弹数受总预算限制', () => {
    const { game, boss } = arena()
    for (const duration of [C.entranceFor, C.scythe.warning[0], C.scythe.duration[0], C.phaseOne.recovery]) advance(game, duration)
    expect(boss).toMatchObject({ mode: 'warning', attack: 'volley' })
    const firstAngle = reaperVolleyAngle(boss, 0, 0)
    expect(game.bullets).toHaveLength(0)
    for (let i = 0; i < MAX_BULLETS - 3; i++) {
      game.bullets.push({ x: 20, y: 20, vx: 0, vy: 0, damage: 10, radius: 5, warningFor: 0, life: 10, alive: true })
    }
    advance(game, C.volley.warning[0] + .05)
    const shots = game.bullets.filter(bullet => bullet.element === 'reaper')
    expect(game.bullets).toHaveLength(MAX_BULLETS)
    expect(shots).toHaveLength(3)
    expect(shots[0].vx).toBeCloseTo(Math.cos(firstAngle) * C.volley.speed[0])
    expect(shots[0].vy).toBeCloseTo(Math.sin(firstAngle) * C.volley.speed[0])
  })

  it('二阶段印记在恢复后仍会施压，逼玩家在下一招预警中移出余烬', () => {
    const { game, boss } = arena()
    secondPhase(game, boss)
    for (const window of [C.dash.warning[1], C.dash.duration[1], C.phaseTwo.recovery]) advance(game, window)
    expect(boss).toMatchObject({ mode: 'warning', attack: 'sigils' })
    const sigil = boss.areas[0]
    if (sigil.shape !== 'circle') throw new Error('缺少印记')
    advance(game, C.sigils.warning[1])
    advance(game, C.sigils.duration[1])
    advance(game, C.phaseTwo.recovery)
    expect(boss).toMatchObject({ mode: 'warning', attack: 'scythe' })
    expect(boss.embersFor).toBeGreaterThan(.75)
    move(game, sigil.center)
    const hit = vi.fn(() => true)
    updateBoss(game, .05, hit)
    expect(hit).toHaveBeenCalledWith(C.sigils.emberDamage, sigil.center)
    advance(game, C.sigils.emberFor)
    expect(boss.embers).toEqual([])
  })

  it('第二次死亡立即清场，不再攻击，满一秒才弹出结算', () => {
    const { game, boss } = arena()
    secondPhase(game, boss)
    const enemy = spawnEnemy(game, 'WANDERER')!
    boss.embers = [{ shape: 'circle', center: { ...game.player }, radius: 104 }]
    boss.embersFor = 1
    game.bullets.push({ ...game.player, vx: 0, vy: 0, damage: 10, radius: 5, warningFor: 0, life: 10, alive: true })
    game.pickups.push({ x: 10, y: 15, vx: 0, vy: 0, age: 0, alive: true })
    game.upgradeDelay = game.pendingLevelUps = 1
    hurtBoss(game, boss, boss.hp)
    expect(boss).toMatchObject({ phase: 2, mode: 'dying', alive: false, timer: 1, attack: null, areas: [], embers: [] })
    expect(game.bossDefeated).toBe(true)
    expect(enemy.alive).toBe(false)
    expect(game.enemies).toHaveLength(0)
    expect(game.bullets).toHaveLength(0)
    expect(game.pickups).toHaveLength(0)
    expect(game.upgradeDelay).toBe(0)
    expect(game.pendingLevelUps).toBe(0)
    expect(game.runResult).toBeNull()
    expect(game.kills).toBe(1)

    const graphics = new Graphics()
    drawReaperBoss(graphics, boss, boss.age)
    expect(graphics.context.instructions.length).toBeGreaterThan(12)
    graphics.destroy()
    for (let frame = 0; frame < 19; frame++) updateGame(game, .05)
    expect(boss.timer).toBeCloseTo(.05)
    expect(game.player.hp).toBe(game.player.maxHp)
    expect(game.runResult).toBeNull()
    game.paused = true
    updateGame(game, .05)
    expect(boss.timer).toBeCloseTo(.05)
    game.paused = false
    updateGame(game, .05)
    expect(game.runResult).toBe('victory')
    expect(game.kills).toBe(1)
  })
})
