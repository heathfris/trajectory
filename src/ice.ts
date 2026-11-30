import { targetPoint } from './targetGeometry'
import { removeBullet } from './bullets'
import { SKILL_CONFIG as S } from './config/skills'
import { VISUAL_CONFIG as V } from './config/visuals'
import { combatTargets, hurtTarget, nearestTarget } from './combat'
import type { GameState, StatusEffects } from './data'
import { distance, type Point } from './geometry'
import { isEliteEnemy } from './enemies'

export function iceMovementMultiplier(game: GameState, point: Point & StatusEffects, bullet = false) {
  const inField = game.skills.iceFieldFor > 0 && distance(game.player, point) <= S.iceField.radius
  if (bullet) return inField ? S.iceField.bulletSpeedMultiplier : 1
  const layers = (point.poisonFor ?? 0) > 0 ? Math.min(S.voodoo.slowMaxLayers, point.poisonLayers ?? 0) : 0
  const poison = 1 - layers * (game.owned.includes('voodoo_healing') ? S.voodoo.healingSlowPerLayer : S.voodoo.slowPerLayer)
  return Math.min(inField ? S.iceField.enemySpeedMultiplier : 1, poison)
}

export function leaveIceTrail(game: GameState, target: Point & { iceTrailIn?: number }, previous: Point, dt: number) {
  target.iceTrailIn = Math.max(0, (target.iceTrailIn ?? 0) - dt)
  if (game.skills.iceFieldFor <= 0 || distance(game.player, target) > S.iceField.radius || target.iceTrailIn > 0) return
  const travel = distance(previous, target)
  if (travel < .5 || game.effects.length >= Math.min(V.budgets.effects, V.iceTrail.limit)) return
  target.iceTrailIn = V.iceTrail.interval
  game.effects.push({ x: target.x, y: target.y, kind: 'ice-trail', angle: Math.atan2(target.y - previous.y, target.x - previous.x), radius: Math.min(16, Math.max(5, travel * 3)), life: V.iceTrail.life, maxLife: V.iceTrail.life, alive: true })
}

/** 冻结期间不计寒冷时长；解冻后才开始五秒禁弹幕。 */
export function updateIceStatus(target: StatusEffects, dt: number) {
  const frozen = target.frozenFor ?? 0
  target.frozenFor = Math.max(0, frozen - dt)
  target.chilledFor = Math.max(0, (target.chilledFor ?? 0) - Math.max(0, dt - frozen))
  return frozen > 0
}

export function updateIce(game: GameState, dt: number) {
  if (game.owned.includes('ice_flower')) {
    game.skills.crystalIn -= dt
    while (game.skills.crystalIn <= 0) {
      game.skills.crystalIn += S.iceFlower.interval
      game.skills.crystals = Math.min(S.iceFlower.maxCrystals, game.skills.crystals + 1)
    }
  }
  game.skills.iceFieldFor = Math.max(0, game.skills.iceFieldFor - dt)
}

export function castIceField(game: GameState, enhanced: boolean) {
  game.skills.iceFieldFor = S.iceField.duration
  if (!enhanced) return
  for (const bullet of game.bullets) removeBullet(game, bullet)
  for (const enemy of game.enemies) if (enemy.alive) {
    enemy.frozenFor = Math.max(enemy.frozenFor ?? 0, isEliteEnemy(enemy.kind) ? S.iceField.freezeEliteFor : S.iceField.freezeEnemyFor)
    enemy.chilledFor = S.iceField.chilledFor
  }
  for (const elite of game.elites) if (elite.alive) {
    elite.frozenFor = Math.max(elite.frozenFor ?? 0, S.iceField.freezeEliteFor)
    elite.chilledFor = S.iceField.chilledFor
  }
}

/** 只在真正承受一次攻击时调用；护盾、闪避与无敌优先结算。 */
export function breakCrystal(game: GameState) {
  if (game.skills.crystals <= 0) return false
  game.skills.crystals--
  if (game.effects.length < V.budgets.effects) game.effects.push({ ...game.player, kind: 'ice-break', life: .35, maxLife: .35, alive: true })
  const enhanced = game.owned.includes('enhanced_ice_shards')
  if (enhanced || game.owned.includes('ice_shards')) {
    const target = nearestTarget(game, game.player, S.iceShards.range)
    if (target) {
      const aim = targetPoint(target, game.player)
      const angle = Math.atan2(aim.y - game.player.y, aim.x - game.player.x)
      const spread = enhanced ? S.iceShards.enhancedAngle : S.iceShards.angle
      if (game.effects.length < V.budgets.effects) game.effects.push({ x: game.player.x, y: game.player.y, kind: 'ice-shards', angle, spread, radius: S.iceShards.range, life: .3, maxLife: .3, alive: true })
      for (const enemy of combatTargets(game)) {
        const point = targetPoint(enemy, game.player)
        const relative = Math.atan2(point.y - game.player.y, point.x - game.player.x) - angle
        const delta = Math.abs(Math.atan2(Math.sin(relative), Math.cos(relative)))
        if (distance(game.player, point) <= S.iceShards.range + enemy.radius && delta <= spread / 2) {
          hurtTarget(game, enemy, enhanced ? S.iceShards.enhancedDamage : S.iceShards.damage, 'ice')
        }
      }
    }
  }
  if (enhanced) {
    if (game.pulses.length < V.budgets.pulses) game.pulses.push({ x: game.player.x, y: game.player.y, radius: S.iceShards.waveRadius, color: V.ice.color, life: .3, maxLife: .3, alive: true })
    for (const bullet of game.bullets) if (bullet.kind !== 'core' && distance(game.player, bullet) <= S.iceShards.waveRadius) removeBullet(game, bullet)
    for (const enemy of [...game.enemies, ...game.elites]) if (enemy.alive && distance(game.player, enemy) <= S.iceShards.waveRadius + enemy.radius) {
      const gap = distance(game.player, enemy)
      enemy.knockX = gap > 0 ? (enemy.x - game.player.x) / gap * S.iceShards.waveKnockback : S.iceShards.waveKnockback
      enemy.knockY = gap > 0 ? (enemy.y - game.player.y) / gap * S.iceShards.waveKnockback : 0
    }
  }
  return true
}
