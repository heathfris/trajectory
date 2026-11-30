import { targetHit, targetPoint } from './targetGeometry'
import { SKILL_CONFIG as S } from './config/skills'
import { VISUAL_CONFIG as V } from './config/visuals'
import { addBolt, canLockTarget, combatTargets, hurtTarget, nearestTarget, nearestTargets, type CombatTarget } from './combat'
import { WORLD_HEIGHT, WORLD_WIDTH, type GameState, type Meteor } from './data'
import { distance, type Point } from './geometry'
import { updatePoison } from './poison'

export const fireDamage = (game: GameState) => S.fireball.damage * (game.owned.includes('strong_flame') ? S.fireball.strongMultiplier : 1)
type FallingMeteor = Meteor & { multiplier?: number }

export function applyStrongBurn(target: CombatTarget) {
  if (!target.alive) return
  if (!(target.strongBurnFor && target.strongBurnFor > 0)) target.strongBurnIn = S.strongBurn.interval
  target.strongBurnFor = S.strongBurn.duration
  target.burnFor = 0; target.burnIn = 0
}
function applyBurn(target: CombatTarget) {
  if (!target.alive || (target.strongBurnFor ?? 0) > 0) return
  if (!(target.burnFor && target.burnFor > 0)) target.burnIn = S.burn.interval
  target.burnFor = S.burn.duration
}
export function summonDragon(game: GameState) {
  game.skills.stormFor = S.worm.stormFor; game.skills.stormIn = 0
  if (game.skills.dragon) return
  const x = Math.min(WORLD_WIDTH - 10, game.player.x + S.dragon.followRadius), y = game.player.y
  game.skills.dragon = { x, y, angle: 0, age: 0, passFor: 0, lastTargetId: null, touchingIds: [], body: Array.from({ length: S.dragon.segments }, (_, i) => ({ x: x - i * S.dragon.spacing, y: y + Math.sin(i * .45) * 18 })) }
}
function updateDragon(game: GameState, dt: number) {
  const dragon = game.skills.dragon
  if (!dragon || game.skills.stormFor <= 0) return
  const activeDt = Math.min(dt, game.skills.stormFor)
  dragon.age += activeDt
  const targets = combatTargets(game).filter(target => {
    if (!canLockTarget(target)) return false
    const point = targetPoint(target, game.player)
    return point.x >= 0 && point.x <= WORLD_WIDTH && point.y >= 0 && point.y <= WORLD_HEIGHT && distance(game.player, point) <= S.dragon.range
  })
  let target: CombatTarget | null = null, gap = Infinity
  const alternatives = targets.some(candidate => candidate.id !== dragon.lastTargetId)
  for (const candidate of targets) {
    if (alternatives && candidate.id === dragon.lastTargetId) continue
    const next = distance(dragon, targetPoint(candidate, dragon))
    if (next < gap) { target = candidate; gap = next }
  }
  const previous = { x: dragon.x, y: dragon.y }
  const returning = distance(game.player, dragon) > S.dragon.leash - 60
  const goal = !returning && target ? targetPoint(target, dragon) : { x: game.player.x + Math.cos(dragon.age * 2) * S.dragon.followRadius, y: game.player.y + Math.sin(dragon.age * 2) * S.dragon.followRadius }
  let turn = 0
  if (dragon.passFor <= 0 || returning || !target) {
    const desired = Math.atan2(goal.y - dragon.y, goal.x - dragon.x)
    turn = Math.atan2(Math.sin(desired - dragon.angle), Math.cos(desired - dragon.angle))
    dragon.angle += Math.max(-S.dragon.turnSpeed * activeDt, Math.min(S.dragon.turnSpeed * activeDt, turn))
  }
  const speed = S.dragon.speed * (.35 + .65 * Math.max(0, Math.cos(turn)))
  dragon.x += Math.cos(dragon.angle) * speed * activeDt
  dragon.y += Math.sin(dragon.angle) * speed * activeDt
  dragon.passFor = Math.max(0, dragon.passFor - activeDt)
  const leash = distance(game.player, dragon)
  if (leash > S.dragon.leash) {
    dragon.x = game.player.x + (dragon.x - game.player.x) / leash * S.dragon.leash
    dragon.y = game.player.y + (dragon.y - game.player.y) / leash * S.dragon.leash
  }
  dragon.x = Math.max(10, Math.min(WORLD_WIDTH - 10, dragon.x)); dragon.y = Math.max(10, Math.min(WORLD_HEIGHT - 10, dragon.y))
  Object.assign(dragon.body[0], { x: dragon.x, y: dragon.y })
  for (let i = 1; i < dragon.body.length; i++) {
    const previous = dragon.body[i - 1], point = dragon.body[i]
    const angle = Math.atan2(point.y - previous.y, point.x - previous.x)
    point.x = previous.x + Math.cos(angle) * S.dragon.spacing
    point.y = previous.y + Math.sin(angle) * S.dragon.spacing
  }
  // 每次穿过只结算一次：仍接触的目标必须先离开，再次穿过才重新命中。
  const touching: number[] = []
  for (const candidate of combatTargets(game)) {
    if (targetHit(previous, dragon, candidate, S.dragon.collisionRadius) && !dragon.touchingIds.includes(candidate.id)) {
      hurtTarget(game, candidate, S.dragon.collisionDamage, 'lightning')
      dragon.passFor = S.dragon.passFor; dragon.lastTargetId = candidate.id
    }
    if (candidate.alive && targetHit(dragon, dragon, candidate, S.dragon.collisionRadius)) touching.push(candidate.id)
  }
  dragon.touchingIds = touching
  game.skills.stormIn = Math.max(0, game.skills.stormIn - activeDt)
  if (game.skills.stormIn <= 1e-8) {
    game.skills.stormIn = S.worm.stormInterval
    const branches = nearestTargets(game, dragon, S.worm.stormBranches, S.lightning.chainRange)
    const hit = new Set<CombatTarget>(branches)
    const damage = game.stats.lightningDamage * S.worm.stormDamageMultiplier
    for (const first of branches) {
      let current: CombatTarget | null = first
      let origin: Point = dragon
      for (let chain = 0; current && chain < S.worm.stormChainTargets; chain++) {
        if (!current.alive) break
        hit.add(current)
        const impact = targetPoint(current, origin)
        addBolt(game, origin, impact, V.worm.color, V.worm.width)
        hurtTarget(game, current, damage, 'lightning')
        origin = impact
        current = nearestTarget(game, origin, S.lightning.chainRange, hit)
      }
    }
  }
  game.skills.stormFor = Math.max(0, game.skills.stormFor - dt)
  if (game.skills.stormFor <= 1e-8) { game.skills.stormFor = 0; game.skills.dragon = null }
}
function updateBurns(game: GameState, target: CombatTarget, dt: number) {
  if (!('bossKind' in target) && 'phase' in target) target.paralysisFor = Math.max(0, (target.paralysisFor ?? 0) - dt)
  const strong = (target.strongBurnFor ?? 0) > 0
  const duration = strong ? target.strongBurnFor ?? 0 : target.burnFor ?? 0
  if (duration <= 0) return
  let next = (strong ? target.strongBurnIn ?? S.strongBurn.interval : target.burnIn ?? S.burn.interval) - Math.min(dt, duration)
  const interval = strong ? S.strongBurn.interval : S.burn.interval
  const bossPhase = 'bossKind' in target ? target.phase : null
  while (next <= 1e-8 && target.alive) {
    const damage = strong ? target.maxHp * S.strongBurn.maxHpFraction + fireDamage(game) * S.strongBurn.fireDamageFraction : fireDamage(game) * S.burn.damageFraction
    hurtTarget(game, target, damage, 'fire', false)
    if ('bossKind' in target && target.phase !== bossPhase) return
    next += interval
  }
  if (strong) { target.strongBurnFor = Math.max(0, duration - dt); target.strongBurnIn = next }
  else { target.burnFor = Math.max(0, duration - dt); target.burnIn = next }
}
function emitFireballs(game: GameState) {
  const target = nearestTarget(game, game.player, S.fireball.range)
  if (!target) return
  const aim = targetPoint(target, game.player)
  const angle = Math.atan2(aim.y - game.player.y, aim.x - game.player.x)
  if (game.skills.fireballs.length >= S.fireball.limit) return
  game.skills.fireAttacks++
  const great = game.owned.includes('great_fireball') && game.skills.fireAttacks > S.greatFireball.normalAttacks
  if (great) game.skills.fireAttacks = 0
  const speed = S.fireball.speed * (great ? S.greatFireball.speedMultiplier : 1)
  for (const offset of game.owned.includes('split_fireball') ? S.fireball.splitAngles : [0]) {
    if (game.skills.fireballs.length >= S.fireball.limit) break
    game.skills.fireballs.push({ x: game.player.x, y: game.player.y, vx: Math.cos(angle + offset) * speed, vy: Math.sin(angle + offset) * speed, life: S.fireball.life, damage: fireDamage(game) * (great ? S.greatFireball.damageMultiplier : 1), great, hitIds: [], alive: true })
  }
}
function updateFireballs(game: GameState, dt: number) {
  if (game.owned.includes('fire_spark')) {
    game.skills.fireIn -= dt
    if (game.skills.fireIn <= 0) { game.skills.fireIn += S.fireball.interval; emitFireballs(game) }
  }
  for (const ball of game.skills.fireballs) {
    if (!ball.alive) continue
    const previous = { x: ball.x, y: ball.y }
    ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.life -= dt
    const hits = combatTargets(game).filter(target => {
      const id = target.id
      return !ball.hitIds?.includes(id) && targetHit(previous, ball, target, ball.great ? S.greatFireball.collisionRadius : S.fireball.collisionRadius)
    }).sort((a, b) => distance(previous, a) - distance(previous, b))
    for (const hit of ball.great ? hits : hits.slice(0, 1)) {
      const id = hit.id
      ;(ball.hitIds ??= []).push(id)
      hurtTarget(game, hit, ball.damage, 'fire')
      if (game.owned.includes('strong_flame')) applyBurn(hit)
      if (!ball.great) ball.alive = false
    }
    if (ball.life <= 0 || ball.x < -S.fireball.boundaryMargin || ball.y < -S.fireball.boundaryMargin || ball.x > WORLD_WIDTH + S.fireball.boundaryMargin || ball.y > WORLD_HEIGHT + S.fireball.boundaryMargin) ball.alive = false
  }
}
function explodeMeteor(game: GameState, meteor: FallingMeteor) {
  for (const target of combatTargets(game)) if (targetHit(meteor, meteor, target, S.meteor.radius)) {
    hurtTarget(game, target, fireDamage(game) * S.meteor.damageMultiplier * (meteor.multiplier ?? 1), 'fire')
    if (game.owned.includes('strong_flame')) applyBurn(target)
  }
  if (game.pulses.length < V.budgets.pulses) game.pulses.push({ x: meteor.x, y: meteor.y, radius: S.meteor.radius, life: V.meteor.pulseLife, maxLife: V.meteor.pulseLife, alive: true })
  if (meteor.enhanced) game.skills.fieldFor = S.meteor.fieldFor
}
function compact<T extends { alive: boolean }>(items: T[]) {
  for (let i = items.length - 1; i >= 0; i--) if (!items[i].alive) { items[i] = items[items.length - 1]; items.pop() }
}
export function updateSkills(game: GameState, dt: number) {
  game.skills.hasteFor = Math.max(0, game.skills.hasteFor - dt)
  for (const meteor of game.skills.meteors) if (meteor.alive) {
    meteor.fallFor -= dt
    if (meteor.fallFor <= 0) { meteor.alive = false; explodeMeteor(game, meteor) }
  }
  if (game.skills.fieldFor > 0) {
    for (const target of combatTargets(game)) applyStrongBurn(target)
    game.skills.fieldFor = Math.max(0, game.skills.fieldFor - dt)
  }
  for (const target of combatTargets(game)) updateBurns(game, target, dt)
  updateFireballs(game, dt)
  updateDragon(game, dt)
  updatePoison(game, dt)
  compact(game.skills.fireballs); compact(game.skills.meteors)
}
