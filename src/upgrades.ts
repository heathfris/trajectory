import { removeBullet } from './bullets'
import { PROGRESSION_CONFIG as P } from './config/progression'
import { WORLD_WIDTH, WORLD_HEIGHT } from './data'
import { ABILITIES, hasAbilityPrerequisites } from './abilities'
import type { GameState } from './data'
import { segmentCircleHit } from './geometry'
import { healPlayer } from './health'

/** 升级只生成三角；追逐、拾取和选择分别发生，全部随模拟时间暂停。 */
export function updatePickups(game: GameState, dt: number) {
  for (const pickup of game.pickups) {
    if (!pickup.alive) continue
    pickup.age += dt
    const dx = game.player.x - pickup.x, dy = game.player.y - pickup.y
    const distance = Math.hypot(dx, dy) || 1
    const speed = distance < P.pickup.fleeDistance ? -P.pickup.fleeSpeed : P.pickup.approachSpeed
    const smooth = Math.min(1, dt * (distance < P.pickup.fleeDistance ? P.pickup.fleeSmoothing : P.pickup.approachSmoothing))
    pickup.vx += (dx / distance * speed - pickup.vx) * smooth
    pickup.vy += (dy / distance * speed - pickup.vy) * smooth
    pickup.x = Math.max(P.pickup.radius, Math.min(WORLD_WIDTH - P.pickup.radius, pickup.x + pickup.vx * dt))
    pickup.y = Math.max(P.pickup.radius, Math.min(WORLD_HEIGHT - P.pickup.radius, pickup.y + pickup.vy * dt))
    if (!segmentCircleHit(game.player.previous, game.player, pickup, game.player.radius + P.pickup.radius)) continue
    pickup.alive = false
    healPlayer(game, game.player.maxHp * P.pickup.healFraction)
    if (game.shockwaves.length < P.shockwave.limit) game.shockwaves.push({ x: pickup.x, y: pickup.y, radius: P.shockwave.initialRadius, affected: [], alive: true })
    const eligible = ABILITIES.some(ability => !game.owned.includes(ability.id) && hasAbilityPrerequisites(game, ability.id) && (!ability.available || ability.available(game)))
    if (eligible) {
      game.pendingLevelUps++
      // 连续拾取仅排队，后续拾取不延后第一次开卡。
      if (game.upgradeDelay <= 0) game.upgradeDelay = P.pickup.choiceDelay
    }
  }
  game.pickups = game.pickups.filter(pickup => pickup.alive)
  for (const wave of game.shockwaves) {
    if (!wave.alive) continue
    wave.radius = Math.min(P.shockwave.radius, wave.radius + P.shockwave.speed * dt)
    for (const bullet of game.bullets) {
      if (bullet.alive && bullet.kind !== 'core' && Math.hypot(bullet.x - wave.x, bullet.y - wave.y) <= wave.radius * P.shockwave.clearRadiusFraction) removeBullet(game, bullet)
    }
    for (const enemy of [...game.enemies, ...game.elites]) {
      if (!enemy.alive || wave.affected.includes(enemy.id)) continue
      const dx = enemy.x - wave.x, dy = enemy.y - wave.y
      const distance = Math.hypot(dx, dy)
      if (distance > wave.radius + enemy.radius) continue
      wave.affected.push(enemy.id)
      const force = P.shockwave.knockback + Math.min(1, distance / P.shockwave.radius) * P.shockwave.additionalKnockback
      enemy.knockX = distance > 0 ? dx / distance * force : force
      enemy.knockY = distance > 0 ? dy / distance * force : 0
      enemy.hitFor = P.shockwave.hitFor
    }
    if (wave.radius >= P.shockwave.radius) wave.alive = false
  }
  game.shockwaves = game.shockwaves.filter(wave => wave.alive)
}
