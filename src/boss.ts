import { removeBullet } from './bullets'
import { REAPER_CONFIG as C } from './config/boss'
import { VISUAL_CONFIG as V } from './config/visuals'
import { damageColor, type DamageSource } from './damageNumbers'
import { MAX_BULLETS, WORLD_HEIGHT, WORLD_WIDTH, type GameState, type ReaperArea, type ReaperBoss } from './data'
import { distance, pointInPolygon, segmentCircleHit, type Point } from './geometry'
import { iceMovementMultiplier, leaveIceTrail } from './ice'
import { onPoisonDeath } from './poison'
import { segmentGap } from './targetGeometry'

type Hit = (damage: number, source: Point) => boolean
type Line = Extract<ReaperArea, { shape: 'line' }>
const firstAttacks = ['scythe', 'volley', 'dash', 'sigils'] as const
const secondAttacks = ['dash', 'sigils', 'scythe', 'volley'] as const
const stats = (boss: ReaperBoss) => boss.phase === 1 ? C.phaseOne : C.phaseTwo
const variant = (boss: ReaperBoss) => boss.phase === 1 ? 0 : 1
const polar = (origin: Point, angle: number, length: number) => ({
  x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length,
})
const direction = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x)
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
function withinArena(point: Point, margin: number): Point {
  return { x: clamp(point.x, margin, WORLD_WIDTH - margin), y: clamp(point.y, margin, WORLD_HEIGHT - margin) }
}
function setMode(boss: ReaperBoss, mode: ReaperBoss['mode'], duration: number) {
  boss.mode = mode
  boss.timer = boss.duration = duration
}
function newPhase(hp: number) {
  return { hp, maxHp: hp, attackIndex: 0, attack: null, areas: [], embers: [], embersFor: 0, opening: false }
}
function clearBullets(game: GameState) {
  for (const bullet of game.bullets) removeBullet(game, bullet)
  game.bullets.length = 0
}

export function spawnReaperBoss(game: GameState) {
  if (game.bossSpawned) return
  game.bossSpawned = true
  game.boss = {
    bossKind: 'reaper', id: -1, x: WORLD_WIDTH / 2, y: 186, radius: C.radius, alive: true,
    phase: 1, mode: 'idle', age: 0, aim: Math.PI / 2, timer: C.entranceFor, duration: C.entranceFor,
    damage: 0, hitPlayer: false, volleyFired: 0, ...newPhase(C.phaseOne.hp),
  }
}

export function hurtBoss(game: GameState, boss: ReaperBoss, damage: number, source: DamageSource = 'other', directHit = true) {
  if (!boss.alive || game.gameOver || boss.mode === 'transform' || damage <= 0) return
  if (boss.opening && directHit) {
    damage += boss.maxHp * stats(boss).openingFraction
    boss.opening = false
  }
  const actual = Math.min(boss.hp, damage)
  boss.hp -= actual
  boss.hitFor = V.feedback.targetHitFor
  const life = V.feedback.numberLife
  if (game.damageNumbers.length < V.budgets.damageNumbers) {
    game.damageNumbers.push({ x: boss.x, y: boss.y - boss.radius, value: actual, color: damageColor(source), life, maxLife: life, alive: true })
  }
  if (boss.hp > 0) return
  clearBullets(game)
  if (boss.phase === 1) {
    Object.assign(boss, newPhase(C.phaseTwo.hp), { phase: 2, hitFor: 0, paralysisFor: 0 })
    setMode(boss, 'transform', C.transformFor)
    return
  }
  boss.alive = false
  boss.opening = false
  boss.attack = null
  boss.areas.length = boss.embers.length = 0
  boss.embersFor = 0
  game.bossDefeated = true
  game.kills++
  setMode(boss, 'dying', C.defeatFor)
  onPoisonDeath(game, boss)
  for (const enemy of game.enemies) enemy.alive = false
  for (const elite of game.elites) elite.alive = false
  game.enemies.length = game.elites.length = 0
  game.pickups.length = game.healPickups.length = 0
  game.upgradeDelay = game.pendingLevelUps = 0
}

function crescent(origin: Point, aim: number, inner: number, outer: number, halfAngle: number): ReaperArea {
  const points: Point[] = []
  const segments = 14
  for (let i = 0; i <= segments; i++) points.push(polar(origin, aim + (i / segments * 2 - 1) * halfAngle, outer))
  for (let i = segments; i >= 0; i--) points.push(polar(origin, aim + (i / segments * 2 - 1) * halfAngle, inner))
  return { shape: 'crescent', points }
}
function dashLane(start: Point, aim: number, reach: number, width: number): Line {
  const dx = Math.cos(aim), dy = Math.sin(aim), margin = C.radius + 5
  const xLimit = dx > 0 ? WORLD_WIDTH - margin : margin
  const yLimit = dy > 0 ? WORLD_HEIGHT - margin : margin
  const allowed = Math.max(0, Math.min(reach, dx ? (xLimit - start.x) / dx : Infinity, dy ? (yLimit - start.y) / dy : Infinity))
  return { shape: 'line', start, end: polar(start, aim, allowed), width }
}

export function reaperVolleyAngle(boss: ReaperBoss, index: number, round: number) {
  const tier = variant(boss)
  const stagger = tier ? (round === 0 ? -.25 : .25) : 0
  return boss.aim + (index - (C.volley.count[tier] - 1) / 2 + stagger) * C.volley.spread[tier]
}

function beginAttack(game: GameState, boss: ReaperBoss) {
  const deck = boss.phase === 1 ? firstAttacks : secondAttacks
  const attack = deck[boss.attackIndex++ % deck.length]
  const tier = variant(boss)
  const move = C[attack]
  boss.attack = attack
  boss.areas = []
  boss.hitPlayer = false
  boss.volleyFired = 0
  boss.aim = direction(boss, game.player)
  boss.damage = move.damage[tier]
  setMode(boss, 'warning', move.warning[tier])

  if (attack === 'scythe') {
    const offsets = tier ? [-.7, .7] : [0]
    boss.areas = offsets.map(offset => crescent(boss, boss.aim + offset, C.scythe.inner[tier], C.scythe.outer[tier], C.scythe.halfAngle[tier]))
  } else if (attack === 'dash') {
    const start = { x: boss.x, y: boss.y }
    const lead = Math.max(C.dash.distance[tier], distance(boss, game.player) + 160)
    const lane = dashLane(start, boss.aim, lead, C.dash.width[tier])
    boss.areas.push(lane)
    if (tier) {
      const echoTarget = { x: WORLD_WIDTH - game.player.x * .63 - WORLD_WIDTH * .17, y: WORLD_HEIGHT - game.player.y * .63 - WORLD_HEIGHT * .14 }
      boss.areas.push(dashLane(lane.end, direction(lane.end, echoTarget), C.dash.distance[tier], C.dash.width[tier]))
    }
  } else if (attack === 'sigils') {
    const locked = { x: game.player.x, y: game.player.y }
    const side = boss.aim + Math.PI / 2
    const spacing = C.sigils.spacing[tier], radius = C.sigils.radius[tier]
    const angles = tier ? [0, Math.PI / 2, Math.PI, Math.PI * 1.5] : [0, Math.PI]
    boss.areas.push({ shape: 'circle', center: withinArena(locked, radius / 2), radius })
    for (const angle of angles) {
      boss.areas.push({ shape: 'circle', center: withinArena(polar(locked, side + angle, spacing), radius / 2), radius })
    }
  }
}

function fireVolley(game: GameState, boss: ReaperBoss, progress: number) {
  const tier = variant(boss)
  const rounds = C.volley.rounds[tier]
  while (boss.volleyFired < rounds && progress >= boss.volleyFired * C.volley.interval) {
    const round = boss.volleyFired++
    for (let i = 0; i < C.volley.count[tier] && game.bullets.length < MAX_BULLETS; i++) {
      const angle = reaperVolleyAngle(boss, i, round)
      game.bullets.push({
        ...polar(boss, angle, boss.radius * .8),
        vx: Math.cos(angle) * C.volley.speed[tier], vy: Math.sin(angle) * C.volley.speed[tier],
        damage: boss.damage, radius: C.volley.radius, warningFor: .12,
        life: C.volley.life, element: 'reaper', alive: true,
      })
    }
  }
}

function areaHits(area: ReaperArea, player: GameState['player']) {
  if (area.shape === 'circle') return segmentCircleHit(player.previous, player, area.center, area.radius + player.radius)
  if (area.shape === 'line') return segmentGap(player.previous, player, area.start, area.end) <= area.width / 2 + player.radius
  if (pointInPolygon(player, area.points) || pointInPolygon(player.previous, area.points)) return true
  return area.points.some((point, i) => segmentGap(player.previous, player, point, area.points[(i + 1) % area.points.length]) <= player.radius)
}

function strike(game: GameState, boss: ReaperBoss, hit: Hit, previousTimer: number) {
  const elapsed = boss.duration - boss.timer
  if (boss.attack === 'volley') {
    fireVolley(game, boss, elapsed)
    return
  }
  let areas = boss.areas
  if (boss.attack === 'dash') {
    const lanes = boss.areas as Line[]
    const progress = elapsed / boss.duration * lanes.length
    const laneIndex = Math.min(lanes.length - 1, Math.floor(progress))
    const lane = lanes[laneIndex]
    const portion = progress - laneIndex
    const previous = { x: boss.x, y: boss.y }
    boss.x = lane.start.x + (lane.end.x - lane.start.x) * portion
    boss.y = lane.start.y + (lane.end.y - lane.start.y) * portion
    boss.aim = direction(lane.start, lane.end)
    const previousLaneIndex = Math.min(lanes.length - 1, Math.floor((boss.duration - previousTimer) / boss.duration * lanes.length))
    areas = previousLaneIndex === laneIndex
      ? [{ shape: 'line', start: previous, end: boss, width: lane.width }]
      : [{ shape: 'line', start: previous, end: lane.start, width: lane.width }, { shape: 'line', start: lane.start, end: boss, width: lane.width }]
  }
  if (boss.hitPlayer) return
  const impact = areas.find(area => areaHits(area, game.player))
  if (impact) {
    const source = impact.shape === 'circle' ? impact.center : boss
    boss.hitPlayer = hit(boss.damage, source)
  }
}

export function updateBoss(game: GameState, dt: number, hit: Hit) {
  if (game.paused || game.gameOver || game.performanceScene) return
  if (!game.bossSpawned && game.time + 1e-8 >= C.arrival) spawnReaperBoss(game)
  const boss = game.boss
  if (!boss) return
  if (boss.mode === 'dying') {
    boss.timer = Math.max(0, boss.timer - dt)
    return
  }
  if (!boss.alive) return
  boss.age += dt
  if (boss.embersFor > 0) {
    const danger = boss.embers.find(area => areaHits(area, game.player))
    if (danger) hit(C.sigils.emberDamage, danger.center)
    if (game.gameOver) return
    boss.embersFor = Math.max(0, boss.embersFor - dt)
    if (boss.embersFor <= 1e-8) boss.embers.length = 0
  }
  boss.hitFor = Math.max(0, (boss.hitFor ?? 0) - dt)
  const paralyzed = (boss.paralysisFor ?? 0) > 0
  boss.paralysisFor = Math.max(0, (boss.paralysisFor ?? 0) - dt)
  if ((boss.mode === 'idle' || boss.mode === 'recover') && !paralyzed) {
    const previous = { x: boss.x, y: boss.y }
    const gap = distance(boss, game.player)
    boss.aim = direction(boss, game.player)
    if (gap > boss.radius + game.player.radius + 10) {
      Object.assign(boss, polar(boss, boss.aim, Math.min(gap, stats(boss).speed * dt * iceMovementMultiplier(game, boss))))
      leaveIceTrail(game, boss, previous, dt)
    }
  }
  if (boss.alive && (boss.mode === 'idle' || boss.mode === 'warning') &&
    segmentCircleHit(game.player.previous, game.player, boss, game.player.radius + boss.radius)) {
    hit(stats(boss).contactDamage * (paralyzed ? .5 : 1), boss)
  }
  const previousTimer = boss.timer
  boss.timer = Math.max(0, previousTimer - dt)
  if (boss.mode === 'strike') strike(game, boss, hit, previousTimer)
  if (game.gameOver || boss.timer > 1e-8) return

  switch (boss.mode) {
    case 'idle': case 'transform': case 'recover':
      boss.opening = false
      beginAttack(game, boss)
      break
    case 'warning':
      if (boss.attack) setMode(boss, 'strike', C[boss.attack].duration[variant(boss)])
      break
    case 'strike':
      if (boss.phase === 2 && boss.attack === 'sigils') {
        boss.embers = boss.areas.filter(area => area.shape === 'circle')
        boss.embersFor = C.sigils.emberFor
      }
      boss.areas = []
      boss.opening = true
      setMode(boss, 'recover', stats(boss).recovery)
      break
  }
}
