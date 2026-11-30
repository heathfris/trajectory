import { iceMovementMultiplier, leaveIceTrail, updateIceStatus } from './ice'
import { ENEMY_CONFIG as C } from './config/enemies'
import { VISUAL_CONFIG } from './config/visuals'
import { ENEMY_STATS, MAX_BULLETS, MAX_ENEMIES, WORLD_HEIGHT, WORLD_WIDTH, type Bullet, type Elite, type Enemy, type EnemyKind, type GameState, type SpawnSide } from './data'
import { distance, type Point } from './geometry'

export function random(game: GameState) {
  game.randomState = (Math.imul(game.randomState, 1664525) + 1013904223) >>> 0
  return game.randomState / 0x100000000
}

const direction = (angle: number, speed: number) => ({ vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed })
const CELL_SIZE = 64
const GRID_COLUMNS = Math.ceil(WORLD_WIDTH / CELL_SIZE)
const GRID_ROWS = Math.ceil(WORLD_HEIGHT / CELL_SIZE)
// 离场判定用的外沿余量：越过屏幕边界这么远才计入“已离场”。
const OUTSIDE_EDGE = C.outsideEdge
// ponytail: 单局复用固定网格；只有需要并行模拟多局时再移入 GameState。
const enemyGrid: number[][] = Array.from({ length: GRID_COLUMNS * GRID_ROWS }, () => [])

export function spawnEnemy(game: GameState, kind: EnemyKind, forcedSide?: SpawnSide, single = false): Enemy | null {
  if (game.enemies.length >= MAX_ENEMIES) return null
  if (kind === 'WRAITH' && game.enemies.some(enemy => enemy.alive && enemy.kind === kind)) return null
  if (kind === 'SWARMER' && !single) {
    const side = forcedSide ?? (['left', 'right', 'top', 'bottom'] as const)[Math.floor(random(game) * 4)]
    const count = C.swarm.groupMin + Math.floor(random(game) * (C.swarm.groupMax - C.swarm.groupMin + 1))
    let first: Enemy | null = null
    for (let i = 0; i < count; i++) {
      const member = spawnEnemy(game, kind, side, true)
      if (!member) break
      if (!first) first = member
      else if (side === 'left' || side === 'right') { member.x = first.x; member.y = Math.max(24, Math.min(WORLD_HEIGHT - 24, first.y + i * 12)) }
      else { member.y = first.y; member.x = Math.max(24, Math.min(WORLD_WIDTH - 24, first.x + i * 12)) }
      member.orbitAngle = Math.atan2(member.y - game.player.y, member.x - game.player.x)
    }
    return first
  }
  const side = forcedSide ?? (['left', 'right', 'top', 'bottom'] as const)[Math.floor(random(game) * 4)]
  const edge = C.spawnEdge
  let x = random(game) * WORLD_WIDTH
  let y = random(game) * WORLD_HEIGHT
  if (side === 'left') x = -edge
  if (side === 'right') x = WORLD_WIDTH + edge
  if (side === 'top') y = -edge
  if (side === 'bottom') y = WORLD_HEIGHT + edge
  const stats = ENEMY_STATS[kind]
  const aim = Math.atan2(WORLD_HEIGHT / 2 - y, WORLD_WIDTH / 2 - x) + (random(game) - 0.5) * 0.7
  const moveSpeed = kind === 'BRUTE' ? stats.speed : stats.speed + C.speedOffset + random(game) * C.speedVariation
  const velocity = direction(aim, moveSpeed)
  const enemy: Enemy = { id: game.nextId++, kind, x, y, radius: stats.radius, hp: stats.hp, maxHp: stats.hp, moveSpeed, ...velocity, turnIn: 1 + random(game) * 2, attackIn: kind === 'BRUTE' ? C.statue.interval : C.bullet.interval + random(game) * C.bullet.intervalVariation, chantFor: kind === 'PINK_SQUARE' ? C.pink.wait : undefined, history: kind === 'BLUE_SQUARE' ? [] : undefined, outsideFor: 0, alive: true,
    swarmPhase: kind === 'SWARMER' ? 'orbit' : undefined, swarmFor: kind === 'SWARMER' ? C.swarm.orbitFor : undefined, orbitAngle: Math.atan2(y - game.player.y, x - game.player.x) }
  if (kind === 'WRAITH') enemy.wraith = { phase: 'stalk', timeLeft: C.wraith.stalkFor, angle: 0 }
  game.enemies.push(enemy)
  return enemy
}

export function isEliteEnemy(kind: EnemyKind) {
  return kind === 'PINK_SQUARE' || kind === 'BRUTE' || kind === 'WRAITH'
}

export function isWraithHidden(target: Enemy | { id: number }) {
  return 'wraith' in target && target.wraith?.phase === 'veil'
}

export function spawnEnemyGroup(game: GameState, kind: EnemyKind, count: number) {
  const sides: SpawnSide[] = ['left', 'right', 'top', 'bottom']
  const side = sides[Math.floor(random(game) * sides.length)]
  const length = side === 'left' || side === 'right' ? WORLD_HEIGHT : WORLD_WIDTH
  const center = random(game) * (length - 48) + 24
  for (let i = 0; i < count; i++) {
    const enemy = spawnEnemy(game, kind, side)
    if (!enemy) break
    const spread = (i - (count - 1) / 2) * 24 + (random(game) - 0.5) * 16
    const along = Math.max(24, Math.min(length - 24, center + spread))
    if (side === 'left' || side === 'right') enemy.y = along
    else enemy.x = along
  }
}

export function spawnElite(game: GameState, peakIndex: number): Elite {
  const side = Math.floor(random(game) * 4)
  const edge = 38
  const elite: Elite = {
    id: game.nextId++, x: random(game) * WORLD_WIDTH, y: random(game) * WORLD_HEIGHT,
    radius: C.elite.radius, hp: C.elite.hp[peakIndex] ?? C.elite.hp[2], maxHp: C.elite.hp[peakIndex] ?? C.elite.hp[2],
    vx: 0, vy: 0, phase: 'telegraph', phaseIn: C.elite.telegraph, peakIndex, charges: 0, alive: true,
  }
  if (side === 0) elite.x = edge
  else if (side === 1) elite.x = WORLD_WIDTH - edge
  else if (side === 2) elite.y = edge
  else elite.y = WORLD_HEIGHT - edge
  return elite
}

export function updateElite(game: GameState, elite: Elite, dt: number) {
  const previous = { x: elite.x, y: elite.y }
  elite.hitFor = Math.max(0, (elite.hitFor ?? 0) - dt)
  if (updateIceStatus(elite, dt) || (elite.paralysisFor ?? 0) > 0) return
  elite.x += (elite.knockX ?? 0) * dt
  elite.y += (elite.knockY ?? 0) * dt
  elite.knockX = (elite.knockX ?? 0) * Math.exp(-9 * dt)
  elite.knockY = (elite.knockY ?? 0) * Math.exp(-9 * dt)
  let remaining = dt
  while (remaining > 0 && elite.alive) {
    const step = Math.min(remaining, elite.phaseIn)
    if (elite.phase === 'telegraph') {
      const angle = Math.atan2(game.player.y - elite.y, game.player.x - elite.x)
      elite.vx = Math.cos(angle) * C.elite.speed
      elite.vy = Math.sin(angle) * C.elite.speed
    }
    if (elite.phase === 'dash') {
      elite.x = Math.max(-24, Math.min(WORLD_WIDTH + 24, elite.x + elite.vx * step * iceMovementMultiplier(game, elite)))
      elite.y = Math.max(-24, Math.min(WORLD_HEIGHT + 24, elite.y + elite.vy * step * iceMovementMultiplier(game, elite)))
    }
    elite.phaseIn -= step
    remaining -= step
    if (elite.phaseIn > 0) continue
    if (elite.phase === 'telegraph') {
      elite.phase = 'dash'
      elite.phaseIn = C.elite.dash
    } else if (elite.phase === 'dash') {
      elite.vx = 0
      elite.vy = 0
      elite.phase = 'recover'
      elite.charges++
      elite.phaseIn = C.elite.recover
      if (elite.charges % 2 === 0 && (elite.chilledFor ?? 0) <= 0) {
        for (let i = 0; i < 12 && game.bullets.length < MAX_BULLETS; i++) {
          const angle = i * Math.PI / 6
          game.bullets.push({ x: elite.x, y: elite.y, vx: Math.cos(angle) * 210, vy: Math.sin(angle) * 210, radius: 5, warningFor: 0.6, life: 5, alive: true })
        }
      }
    } else {
      elite.phase = 'telegraph'
      elite.phaseIn = C.elite.telegraph
    }
  }
  leaveIceTrail(game, elite, previous, dt)
}

function aimAtPlayer(game: GameState, enemy: GameState['enemies'][number], speed: number) {
  const angle = Math.atan2(game.player.y - enemy.y, game.player.x - enemy.x)
  enemy.vx = Math.cos(angle) * speed
  enemy.vy = Math.sin(angle) * speed
}

// 短暂离场的敌人沿原方向折返：保留切向速度，翻转越界方向的法向分量，
// 让它从离开时的那一侧重新进入战场，而不是斜穿回中心。
function reenter(enemy: GameState['enemies'][number]) {
  if (enemy.x < -OUTSIDE_EDGE) enemy.vx = Math.abs(enemy.vx)
  else if (enemy.x > WORLD_WIDTH + OUTSIDE_EDGE) enemy.vx = -Math.abs(enemy.vx)
  if (enemy.y < -OUTSIDE_EDGE) enemy.vy = Math.abs(enemy.vy)
  else if (enemy.y > WORLD_HEIGHT + OUTSIDE_EDGE) enemy.vy = -Math.abs(enemy.vy)
}

function fire(game: GameState, enemy: GameState['enemies'][number]) {
  if (game.bullets.length >= MAX_BULLETS) return
  const angle = Math.atan2(game.player.y - enemy.y, game.player.x - enemy.x)
  game.bullets.push({ x: enemy.x, y: enemy.y, vx: Math.cos(angle) * C.bullet.speed, vy: Math.sin(angle) * C.bullet.speed, radius: C.bullet.radius, damage: C.bullet.damage, warningFor: C.bullet.warningFor, life: C.bullet.life, alive: true })
}

export const WRAITH_SHOT_SIDES = [-1, 1] as const

export function wraithShotStart(origin: Point, aim: number, side: typeof WRAITH_SHOT_SIDES[number]) {
  const offset = C.wraith.shotOffset
  return {
    x: origin.x + (Math.cos(aim) - Math.sin(aim) * side) * offset,
    y: origin.y + (Math.sin(aim) + Math.cos(aim) * side) * offset,
    angle: aim + C.wraith.shotSpread * side,
  }
}

export function updateWraithBullet(bullet: Bullet, player: Point, dt: number) {
  const flight = bullet.wraithFlight
  if (!flight) return

  const settings = C.wraith
  const last = flight.trail.at(-1)
  if (!last || distance(last, bullet) >= settings.shotTrailSpacing) {
    flight.trail.push({ x: bullet.x, y: bullet.y })
    if (flight.trail.length > settings.shotTrailLength) flight.trail.shift()
  }
  const age = flight.age + dt
  const trackingDt = Math.min(age, settings.shotTrackDelay + settings.shotTrackFor) - Math.max(flight.age, settings.shotTrackDelay)
  flight.age = age
  if (trackingDt <= 0 || flight.straight) return

  const dx = player.x - bullet.x, dy = player.y - bullet.y
  const speed = Math.hypot(bullet.vx, bullet.vy)
  if (dx * bullet.vx + dy * bullet.vy <= 0 || Math.hypot(dx, dy) < settings.shotMinRange) {
    flight.straight = true
    return
  }
  const current = Math.atan2(bullet.vy, bullet.vx)
  const error = Math.atan2(dy, dx) + flight.side * settings.shotAimBias - current
  const delta = Math.atan2(Math.sin(error), Math.cos(error))
  const limit = settings.shotTurnSpeed * trackingDt
  Object.assign(bullet, direction(current + Math.max(-limit, Math.min(limit, delta)), speed))
}

function updateWraith(game: GameState, enemy: Enemy, dt: number, speed: number) {
  const wraith = enemy.wraith!
  const { orbitRadius, hideSpeedMultiplier, hideFor, aimFor, stalkFor, shotSpeed, shotRadius, shotDamage, shotLife } = C.wraith
  const dx = game.player.x - enemy.x
  const dy = game.player.y - enemy.y
  const onScreen = enemy.x >= 0 && enemy.x <= WORLD_WIDTH && enemy.y >= 0 && enemy.y <= WORLD_HEIGHT
  if (!onScreen) {
    aimAtPlayer(game, enemy, speed)
    return
  }
  if (wraith.phase === 'aim') {
    enemy.vx = 0
    enemy.vy = 0
    if ((enemy.chilledFor ?? 0) > 0) return
  } else {
    const hidden = wraith.phase === 'veil'
    const radial = Math.max(-1, Math.min(1, (Math.hypot(dx, dy) - orbitRadius) / 140))
    const orbit = (enemy.id % 2 ? 1 : -1) * (hidden ? .85 : .45)
    const angle = Math.atan2(dy, dx) + Math.atan2(orbit, radial)
    Object.assign(enemy, direction(angle, speed * (hidden ? hideSpeedMultiplier : 1)))
  }
  wraith.timeLeft -= dt
  if (wraith.timeLeft > 1e-8) return
  if (wraith.phase === 'stalk') {
    wraith.phase = 'veil'
    wraith.timeLeft = hideFor
  } else if (wraith.phase === 'veil') {
    wraith.phase = 'aim'
    wraith.timeLeft = aimFor
    wraith.angle = Math.atan2(dy, dx)
  } else {
    if (game.bullets.length <= MAX_BULLETS - WRAITH_SHOT_SIDES.length) {
      for (const side of WRAITH_SHOT_SIDES) {
        const { x, y, angle } = wraithShotStart(enemy, wraith.angle, side)
        game.bullets.push({
          x, y, ...direction(angle, shotSpeed), damage: shotDamage, radius: shotRadius,
          element: 'wraith', warningFor: 0, life: shotLife, alive: true,
          wraithFlight: { side, age: 0, trail: [{ x, y }] },
        })
      }
    }
    wraith.phase = 'stalk'
    wraith.timeLeft = stalkFor
  }
}

function separateEnemies(game: GameState) {
  for (const bucket of enemyGrid) bucket.length = 0
  for (let i = 0; i < game.enemies.length; i++) {
    const enemy = game.enemies[i]
    if (!enemy.alive || isWraithHidden(enemy)) continue
    const column = Math.max(0, Math.min(GRID_COLUMNS - 1, Math.floor(enemy.x / CELL_SIZE)))
    const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(enemy.y / CELL_SIZE)))
    enemyGrid[row * GRID_COLUMNS + column].push(i)
  }
  for (let i = 0; i < game.enemies.length; i++) {
    const a = game.enemies[i]
    if (!a.alive || isWraithHidden(a) || (a.frozenFor ?? 0) > 0) continue
    const column = Math.max(0, Math.min(GRID_COLUMNS - 1, Math.floor(a.x / CELL_SIZE)))
    const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(a.y / CELL_SIZE)))
    for (let y = Math.max(0, row - 1); y <= Math.min(GRID_ROWS - 1, row + 1); y++) for (let x = Math.max(0, column - 1); x <= Math.min(GRID_COLUMNS - 1, column + 1); x++) for (const j of enemyGrid[y * GRID_COLUMNS + x]) {
      if (j <= i) continue
      const b = game.enemies[j]
      if ((b.frozenFor ?? 0) > 0) continue
      let dx = b.x - a.x
      let dy = b.y - a.y
      let gap = Math.hypot(dx, dy)
      const minimum = a.radius + b.radius + 2
      if (gap >= minimum) continue
      if (gap < 0.001) {
        const angle = ((a.id * 31 + b.id * 17) % 360) * Math.PI / 180
        dx = Math.cos(angle)
        dy = Math.sin(angle)
        gap = 1
      }
      const push = (minimum - gap) / 2 + 0.01
      const nx = dx / gap
      const ny = dy / gap
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
    }
  }
}

export function updateEnemies(game: GameState, dt: number, hurt?: (damage: number, unavoidable?: boolean) => void) {
  for (const enemy of game.enemies) {
    if (!enemy.alive) continue
    enemy.paralysisFor = Math.max(0, (enemy.paralysisFor ?? 0) - dt)
    enemy.hitFor = Math.max(0, (enemy.hitFor ?? 0) - dt)
    if (enemy.kind === 'BRUTE') enemy.hp = Math.min(enemy.maxHp, enemy.hp + C.statue.regen * dt)
    if (updateIceStatus(enemy, dt) || (enemy.paralysisFor ?? 0) > 0) continue
    if (Math.hypot(enemy.knockX ?? 0, enemy.knockY ?? 0) > 5) {
      enemy.x += (enemy.knockX ?? 0) * dt
      enemy.y += (enemy.knockY ?? 0) * dt
      const decay = Math.exp(-9 * dt)
      enemy.knockX = (enemy.knockX ?? 0) * decay
      enemy.knockY = (enemy.knockY ?? 0) * decay
    }
    const stats = ENEMY_STATS[enemy.kind]
    const speed = enemy.moveSpeed ?? stats.speed
    enemy.slowFor = Math.max(0, (enemy.slowFor ?? 0) - dt)
    enemy.markedFor = Math.max(0, (enemy.markedFor ?? 0) - dt)
    if (enemy.kind === 'WRAITH') updateWraith(game, enemy, dt, speed)
    else if (enemy.kind === 'SWARMER') {
      if (enemy.swarmPhase === 'dash') {
        enemy.swarmFor = (enemy.swarmFor ?? 0) - dt
        if (enemy.swarmFor <= 0) { enemy.swarmPhase = 'orbit'; enemy.swarmFor = C.swarm.orbitFor; enemy.orbitAngle = Math.atan2(enemy.y - game.player.y, enemy.x - game.player.x) }
      }
      if (enemy.swarmPhase !== 'dash') {
        const gap = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y)
        if (Math.abs(gap - C.swarm.orbitRadius) < 80) { enemy.orbitAngle = Math.atan2(enemy.y - game.player.y, enemy.x - game.player.x) + Math.min(C.swarm.angularSpeed, speed / C.swarm.orbitRadius) * dt; enemy.swarmFor = (enemy.swarmFor ?? C.swarm.orbitFor) - dt }
        const tx = game.player.x + Math.cos(enemy.orbitAngle ?? 0) * C.swarm.orbitRadius
        const ty = game.player.y + Math.sin(enemy.orbitAngle ?? 0) * C.swarm.orbitRadius
        const angle = Math.atan2(ty - enemy.y, tx - enemy.x)
        enemy.vx = Math.cos(angle) * speed; enemy.vy = Math.sin(angle) * speed
        if ((enemy.swarmFor ?? 0) <= 0) { enemy.swarmPhase = 'dash'; enemy.swarmFor = C.swarm.dashFor; aimAtPlayer(game, enemy, C.swarm.dashSpeed) }
      }
    }
    else if (enemy.outsideFor > C.reenterAfter) reenter(enemy)
    else if (enemy.kind === 'HUNTER' || enemy.kind === 'BRUTE' || enemy.kind === 'BLUE_SQUARE') aimAtPlayer(game, enemy, speed)
    else if (enemy.kind === 'PINK_SQUARE') {
      const onScreen = enemy.x >= 0 && enemy.x <= WORLD_WIDTH && enemy.y >= 0 && enemy.y <= WORLD_HEIGHT
      const withinRange = Math.hypot(game.player.x - enemy.x, game.player.y - enemy.y) < C.pink.range
      const before = enemy.chantFor ?? C.pink.wait
      enemy.chantFor = before - dt
      if (before > 0 && enemy.chantFor <= 0 && (!onScreen || !withinRange)) enemy.chantFor = C.pink.retry
      if (enemy.chantFor <= -C.pink.chant) {
        hurt?.(C.pink.damage, true)
        enemy.chantFor = C.pink.wait
        if (game.effects.length < VISUAL_CONFIG.budgets.effects) game.effects.push({ x: game.player.x, y: game.player.y, kind: 'damage', life: 0.3, maxLife: 0.3, alive: true })
      }
      if (enemy.chantFor > 0) {
        enemy.turnIn -= dt
        if (enemy.turnIn <= 0) {
          Object.assign(enemy, direction(Math.atan2(enemy.vy, enemy.vx) + (random(game) - 0.5) * 0.8, speed))
          enemy.turnIn = 2 + random(game) * 3
        }
      }
      else { enemy.vx *= Math.max(0, 1 - dt * 6); enemy.vy *= Math.max(0, 1 - dt * 6) }
    }
    else {
      enemy.turnIn -= dt
      if (enemy.turnIn <= 0) {
        const current = Math.atan2(enemy.vy, enemy.vx) + (random(game) - 0.5) * 1.2
        Object.assign(enemy, direction(current, speed))
        enemy.turnIn = 1.2 + random(game) * 2
      }
    }
    if (enemy.kind === 'GREEN' && enemy.outsideFor <= C.reenterAfter) {
      enemy.attackIn -= dt
      if (enemy.attackIn <= 0 && (enemy.chilledFor ?? 0) <= 0) {
        fire(game, enemy)
        enemy.attackIn = C.bullet.interval + random(game) * C.bullet.intervalVariation
      }
    }
    if (enemy.kind === 'BRUTE') {
      enemy.attackIn -= dt
      if (enemy.attackIn <= 0 && (enemy.chilledFor ?? 0) <= 0) {
        enemy.attackIn = C.statue.interval
        const angle = Math.atan2(game.player.y - enemy.y, game.player.x - enemy.x)
        if (game.bullets.length < MAX_BULLETS) game.bullets.push({ x: enemy.x, y: enemy.y, vx: Math.cos(angle) * C.statue.rockSpeed, vy: Math.sin(angle) * C.statue.rockSpeed, radius: C.statue.rockRadius, damage: C.statue.rockDamage, element: 'rock', warningFor: C.statue.warningFor, life: C.statue.rockLife, alive: true })
      }
    }
    if (enemy.history) {
      enemy.history.push({ x: enemy.x, y: enemy.y })
      if (enemy.history.length > 12) enemy.history.shift()
    }
    const previous = { x: enemy.x, y: enemy.y }
    const movement = Math.min((enemy.slowFor ?? 0) > 0 ? 0.5 : 1, iceMovementMultiplier(game, enemy))
    enemy.x += enemy.vx * dt * movement
    enemy.y += enemy.vy * dt * movement
    leaveIceTrail(game, enemy, previous, dt)
    const outside = enemy.x < -OUTSIDE_EDGE || enemy.x > WORLD_WIDTH + OUTSIDE_EDGE || enemy.y < -OUTSIDE_EDGE || enemy.y > WORLD_HEIGHT + OUTSIDE_EDGE
    enemy.outsideFor = outside ? enemy.outsideFor + dt : 0
    if (enemy.outsideFor >= C.disappearAfter) enemy.alive = false
  }
  separateEnemies(game)
}
