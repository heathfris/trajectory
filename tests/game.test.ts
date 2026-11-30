import { describe, expect, it } from 'vitest'
import { ENEMY_STATS, MAX_BULLETS, MAX_ENEMIES } from '../src/data'
import { spawnEnemy } from '../src/enemies'
import { createGame, movePlayer, resumeGame, updateGame, OPENING_CALM } from '../src/state'
import { getSpawnKind } from '../src/waves'

function drawLoop(game: ReturnType<typeof createGame>, corners = [{ x: 880, y: 450 }, { x: 1_040, y: 450 }, { x: 1_040, y: 630 }, { x: 880, y: 630 }, { x: 930, y: 480 }]) {
  game.spawnIn = 999
  Object.assign(game.player, corners[0], { previous: { ...corners[0] } })
  Object.assign(game.pointer, corners[0])
  game.trail.points = []
  for (let side = 1; side < corners.length; side++) for (let step = 0; step <= 6; step++) {
    const from = corners[side - 1]
    const to = corners[side]
    movePlayer(game, { x: from.x + (to.x - from.x) * step / 6, y: from.y + (to.y - from.y) * step / 6 })
    updateGame(game, 0.016)
  }
}

describe('基础战斗', () => {
  it('玩家移动时自动留下轨迹', () => {
    const game = createGame(7)
    game.spawnIn = 999
    movePlayer(game, { x: 1_060, y: 540 })
    updateGame(game, 0.016)
    expect(game.trail.points.length).toBeGreaterThan(0)
  })

  it('尾迹按距离限制长度，静止后逐点淡出并在约半秒后消散', () => {
    const game = createGame(9)
    game.spawnIn = 999
    for (let i = 0; i < 80; i++) {
      movePlayer(game, { x: 100 + i * 20, y: 100 })
      updateGame(game, 0.001)
    }
    expect(game.trail.points.length).toBeLessThanOrEqual(65)
    const before = game.trail.points.at(-1)!.life
    for (let i = 0; i < 3; i++) updateGame(game, 0.05)
    expect(game.trail.points.at(-1)!.life).toBeLessThan(before)
    for (let i = 0; i < 8; i++) updateGame(game, 0.05)
    expect(game.trail.points).toHaveLength(0)
  })

  it('旧版尾迹每帧最多采样一点，高速扫动仍受闭环长度限制', () => {
    const game = createGame(90)
    game.spawnIn = 999
    movePlayer(game, { x: 1911, y: 540 })
    updateGame(game, 0.016)
    expect(game.trail.points).toHaveLength(2)
    expect(game.trail.points.length).toBeLessThanOrEqual(65)
    expect(game.trail.points[0].x).toBe(960)
    expect(game.trail.points.at(-1)!.x).toBeGreaterThan(1895)
  })

  it('靠近较早尾迹时宽松闭环并范围伤害圈内敌人', () => {
    const game = createGame(8)
    game.spawnIn = 999
    const base = { kind: 'WANDERER' as const, radius: 12, hp: 100, maxHp: 100, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true }
    game.enemies.push({ ...base, id: 1, x: 960, y: 540 }, { ...base, id: 2, x: 1_300, y: 800 })
    drawLoop(game)
    expect(game.enemies[0].hp).toBeLessThan(100)
    expect(game.enemies[1].hp).toBe(100)
  })

  it('快速扫过全屏形成的巨圈不会触发闭环伤害', () => {
    const game = createGame(80)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 100, maxHp: 100, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
    drawLoop(game, [{ x: 300, y: 150 }, { x: 1620, y: 150 }, { x: 1620, y: 930 }, { x: 300, y: 930 }, { x: 330, y: 180 }])
    expect(game.enemies[0].hp).toBe(100)
  })

  it('延长尾迹让稍大的闭环有效，但普通尾迹无法覆盖', () => {
    const corners = [{ x: 820, y: 420 }, { x: 1100, y: 420 }, { x: 1100, y: 660 }, { x: 820, y: 660 }, { x: 850, y: 450 }]
    for (const extended of [false, true]) {
      const game = createGame(81)
      if (extended) { game.trailStats.maxPoints += 20; game.trailStats.life += 0.18 }
      game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 100, maxHp: 100, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
      drawLoop(game, corners)
      expect(game.enemies[0].hp).toBe(extended ? 80 : 100)
    }
  })

  it('自动闭环处决低生命敌人', () => {
    const game = createGame(7)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 10, maxHp: 60, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
    drawLoop(game)
    expect(game.kills).toBe(1)
  })

  it('闭环伤害冲撞者但不触发普通敌人式处决', () => {
    const game = createGame(71)
    game.elites.push({ id: 99, x: 960, y: 540, radius: 18, hp: 260, maxHp: 260, vx: 0, vy: 0, phase: 'recover', phaseIn: 1.7, peakIndex: 0, charges: 0, alive: true })
    drawLoop(game)
    expect(game.elites[0].hp).toBe(240)
    expect(game.elites[0].alive).toBe(true)
  })



  it('闭环清除普通弹幕但保留危险核心弹幕', () => {
    const game = createGame(73)
    game.bullets.push(
      { x: 960, y: 540, vx: 0, vy: 0, radius: 5, kind: 'normal', warningFor: 0.3, life: 5, alive: true },
      { x: 960, y: 540, vx: 0, vy: 0, radius: 8, kind: 'core', warningFor: 0.8, life: 5, alive: true },
    )
    drawLoop(game)
    expect(game.bullets.filter(bullet => bullet.alive && bullet.kind === 'normal')).toHaveLength(0)
    expect(game.bullets.filter(bullet => bullet.alive && bullet.kind === 'core')).toHaveLength(1)
    expect(game.effects.filter(effect => effect.kind === 'bullet-clear')).toHaveLength(1)
  })

  it('玩家保持在场内且快速穿过敌人仍受伤', () => {
    const game = createGame(3)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 18, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true })
    movePlayer(game, { x: -100, y: 540 })
    updateGame(game, 0.016)
    expect(game.player.x).toBe(game.player.radius)
    game.player.invulnerableFor = 0
    movePlayer(game, { x: 2_000, y: 540 })
    updateGame(game, 0.016)
    expect(game.player.hp).toBe(76)
  })

  it('God Mode 开启时扫过敌人不受伤', () => {
    const game = createGame(5)
    game.godMode = true
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 18, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true })
    movePlayer(game, { x: 1_400, y: 540 })
    updateGame(game, 0.016)
    expect(game.player.hp).toBe(100)
  })

  it('新增蜂群和石像的数值职责彼此不同', () => {
    const game = createGame(13)
    expect(game.player).toMatchObject({ radius: 6, hp: 100, maxHp: 100 })
    expect(ENEMY_STATS).toMatchObject({
      WANDERER: { radius: 5, hp: 19, xp: 10 },
      HUNTER: { radius: 5, hp: 21, xp: 15 },
      GREEN: { radius: 5, hp: 36, xp: 25 },
      SWARMER: { hp: 21, speed: 120, xp: 8 },
      BRUTE: { hp: 500, speed: 27.5, xp: 80 },
    })
  })

  it('三种敌人保持各自职责且离场过久会回收', () => {
    const game = createGame(11)
    const wanderer = spawnEnemy(game, 'WANDERER', 'left')!
    const hunter = spawnEnemy(game, 'HUNTER', 'right')!
    const green = spawnEnemy(game, 'GREEN', 'top')!
    hunter.x = 1_200
    hunter.y = 540
    const before = Math.abs(hunter.x - game.player.x)
    green.attackIn = 0
    updateGame(game, 0.1)
    expect(Math.abs(hunter.x - game.player.x)).toBeLessThan(before)
    expect(game.bullets[0]?.warningFor).toBeGreaterThan(0)
    wanderer.x = -500
    wanderer.outsideFor = 7.95
    updateGame(game, 0.1)
    expect(wanderer.alive).toBe(false)
  })

  it('蜂群快速追击，石像缓慢逼近', () => {
    const game = createGame(12)
    game.spawnIn = 999
    const swarmer = spawnEnemy(game, 'SWARMER', 'left')!
    const brute = spawnEnemy(game, 'BRUTE', 'right')!
    for (const enemy of [swarmer, brute]) {
      enemy.x = enemy.kind === 'SWARMER' ? 400 : 1_500
      enemy.y = 540
    }
    updateGame(game, 0.05)
    expect(Math.hypot(swarmer.vx, swarmer.vy)).toBeCloseTo(swarmer.moveSpeed!)
    expect(Math.hypot(brute.vx, brute.vy)).toBeCloseTo(brute.moveSpeed!)
    expect(brute.vx).toBeLessThan(0)
  })

  it('重叠敌怪会相互分离而不是堆在一起', () => {
    const game = createGame(17)
    const base = { kind: 'WANDERER' as const, x: 300, y: 300, radius: 12, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true }
    game.enemies.push({ ...base, id: 1 }, { ...base, id: 2 })
    updateGame(game, 0.016)
    expect(Math.hypot(game.enemies[0].x - game.enemies[1].x, game.enemies[0].y - game.enemies[1].y)).toBeGreaterThanOrEqual(24)
  })

  it('闭环会同时伤害范围内的全部敌怪', () => {
    const game = createGame(19)
    const base = { kind: 'WANDERER' as const, radius: 12, hp: 10, maxHp: 60, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true }
    game.enemies.push(
      { ...base, id: 1, x: 940, y: 520 },
      { ...base, id: 2, x: 980, y: 520 },
      { ...base, id: 3, x: 960, y: 570 },
      { ...base, id: 4, x: 1_300, y: 800 },
    )
    drawLoop(game)
    expect(game.kills).toBe(3)
    expect(game.enemies.map(enemy => enemy.id)).toEqual([4])
  })

  it('轨迹命中和击杀会留下局部视觉反馈', () => {
    const game = createGame(23)
    const base = { kind: 'WANDERER' as const, radius: 12, maxHp: 100, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true }
    game.enemies.push({ ...base, id: 1, x: 940, y: 520, hp: 100 }, { ...base, id: 2, x: 980, y: 520, hp: 10 })
    drawLoop(game)
    expect(game.effects.some(effect => effect.kind === 'hit')).toBe(true)
    expect(game.effects.some(effect => effect.kind === 'kill')).toBe(true)
  })

  it('玩家受伤会启动短促红闪和电流反馈', () => {
    const game = createGame(29)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true })
    movePlayer(game, { x: 1_200, y: 540 })
    updateGame(game, 0.016)
    expect(game.damageFlashFor).toBeGreaterThan(0)
    expect(game.effects.some(effect => effect.kind === 'damage')).toBe(true)
  })

  it('短促视觉反馈会自动结束并回收', () => {
    const game = createGame(31)
    game.effects.push({ x: 100, y: 100, kind: 'hit', life: 0.1, maxLife: 0.1, alive: true })
    updateGame(game, 0.05)
    updateGame(game, 0.05)
    expect(game.effects).toHaveLength(0)
  })

  it('短暂离场的敌人沿原方向折返而不是斜穿回中心', () => {
    const game = createGame(37)
    const green = spawnEnemy(game, 'GREEN', 'left')!
    green.x = -120
    green.y = 200
    green.vx = -30
    green.vy = 5
    green.outsideFor = 0.4
    updateGame(game, 0.016)
    expect(green.vx).toBeGreaterThan(0)
    expect(green.vy).toBeGreaterThan(0)
  })
})

describe('开局限流与暂停恢复', () => {
  it('前十五秒一级只生成旧版游荡光球', () => {
    const game = createGame(41)
    game.player.invulnerableFor = Number.MAX_SAFE_INTEGER
    while (game.time < OPENING_CALM - 1) updateGame(game, 0.05)
    expect(game.enemies.length).toBeGreaterThan(0)
    expect(game.enemies.every(enemy => enemy.kind === 'WANDERER')).toBe(true)
  })

  it('敌人池按旧版等级门槛加入猎人、绿光球和蓝方块', () => {
    const game = createGame(43)
    game.godMode = true
    game.level = 2
    while (game.time < 44) updateGame(game, 0.05)
    expect(new Set(game.enemies.map(enemy => enemy.kind))).toEqual(new Set(['WANDERER', 'HUNTER']))
    game.level = 3
    while (game.time < 55) updateGame(game, 0.05)
    // 低权重敌人不保证在此短窗口仍存活；门槛应验证自然池可抽中。
    expect(Array.from({ length: 300 }, () => getSpawnKind(game, game.time))).toContain('GREEN')
    game.level = 6
    while (game.time < 80) updateGame(game, 0.05)
    expect(game.enemies.some(enemy => enemy.kind === 'BLUE_SQUARE')).toBe(true)
  })

  it('恢复暂停会把玩家与尾迹同步到当前指针位置，且恢复瞬间不因扫掠受伤', () => {
    const game = createGame(47)
    game.spawnIn = 999
    movePlayer(game, { x: 300, y: 300 })
    updateGame(game, 0.016)
    game.paused = true
    movePlayer(game, { x: 1_500, y: 900 })
    // 敌人挡在暂停前位置和恢复后指针位置之间，恢复不应该把它当成一次扫掠命中。
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 900, y: 600, radius: 18, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 1, attackIn: 9, outsideFor: 0, alive: true })
    resumeGame(game)
    expect(game.player).toMatchObject({ x: 1_500, y: 900 })
    expect(game.player.previous).toEqual({ x: 1_500, y: 900 })
    expect(game.trail.points).toHaveLength(0)
    updateGame(game, 0.016)
    expect(game.player.hp).toBe(100)
  })
})

describe('闭环处决语义', () => {
  it('满血敌人只吃固定闭环伤害，不被处决', () => {
    const game = createGame(53)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
    drawLoop(game)
    expect(game.enemies[0].hp).toBe(40)
    expect(game.kills).toBe(0)
  })

  it('已残血敌人进入闭环会被处决', () => {
    const game = createGame(59)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 15, maxHp: 60, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
    drawLoop(game)
    expect(game.kills).toBe(1)
  })

  it('自交路径按鞋带面积与奇偶判定处理，规则固定为当前简化', () => {
    const game = createGame(61)
    game.enemies.push({ id: 1, kind: 'WANDERER', x: 960, y: 540, radius: 12, hp: 60, maxHp: 60, vx: 0, vy: 0, turnIn: 99, attackIn: 99, outsideFor: 0, alive: true })
    game.spawnIn = 999
    const corners = [{ x: 800, y: 400 }, { x: 1_120, y: 680 }, { x: 1_120, y: 400 }, { x: 800, y: 680 }, { x: 850, y: 430 }]
    Object.assign(game.player, corners[0], { previous: { ...corners[0] } })
    Object.assign(game.pointer, corners[0])
    for (let side = 1; side < corners.length; side++) for (let step = 0; step <= 6; step++) {
      const from = corners[side - 1]
      const to = corners[side]
      movePlayer(game, { x: from.x + (to.x - from.x) * step / 6, y: from.y + (to.y - from.y) * step / 6 })
      updateGame(game, 0.016)
    }
    expect(game.enemies[0].hp).toBe(40)
  })
})

describe('上限与弹幕生命周期', () => {
  it('敌人数量到达上限后不再生成', () => {
    const game = createGame(67)
    for (let i = 0; i < MAX_ENEMIES + 20; i++) spawnEnemy(game, 'WANDERER')
    expect(game.enemies).toHaveLength(MAX_ENEMIES)
    expect(spawnEnemy(game, 'WANDERER')).toBeNull()
  })

  it('弹幕数量到达上限后不再发射', () => {
    const game = createGame(71)
    while (game.bullets.length < MAX_BULLETS) game.bullets.push({ x: 0, y: 0, vx: 0, vy: 0, radius: 4, warningFor: 1, life: 5, alive: true })
    const green = spawnEnemy(game, 'GREEN', 'top')!
    green.attackIn = 0
    green.x = 960
    game.player.invulnerableFor = Number.MAX_SAFE_INTEGER
    updateGame(game, 0.1)
    expect(game.bullets).toHaveLength(MAX_BULLETS)
  })

  it('弹幕依次经历预警、飞行、命中与超时回收', () => {
    const game = createGame(73)
    game.spawnIn = 999
    game.bullets.push({ x: 100, y: 100, vx: 0, vy: 0, radius: 4, warningFor: 0.2, life: 99, alive: true })
    updateGame(game, 0.05)
    expect(game.bullets[0].warningFor).toBeGreaterThan(0)
    expect(game.bullets[0].x).toBe(100)
    for (let i = 0; i < 4; i++) updateGame(game, 0.05)
    expect(game.bullets[0].warningFor).toBeLessThanOrEqual(0)
    game.player.invulnerableFor = 0
    Object.assign(game.player, { x: 100, y: 100 }, { previous: { x: 100, y: 100 } })
    Object.assign(game.pointer, { x: 100, y: 100 })
    updateGame(game, 0.016)
    expect(game.player.hp).toBe(90)
    expect(game.bullets).toHaveLength(0)

    const timeout = createGame(79)
    timeout.spawnIn = 999
    timeout.bullets.push({ x: 100, y: 100, vx: 0, vy: 0, radius: 4, warningFor: 0, life: 0.05, alive: true })
    updateGame(timeout, 0.05)
    expect(timeout.bullets).toHaveLength(0)
  })
})
