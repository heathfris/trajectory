import { targetHit, targetPoint } from './targetGeometry'
import { SKILL_CONFIG as S } from './config/skills'
import { VISUAL_CONFIG as V } from './config/visuals'
import { canLockTarget, combatTargets, hurtTarget, nearestTarget, nearestTargets, type CombatTarget } from './combat'
import { WORLD_HEIGHT, WORLD_WIDTH, type GameState, type StatusEffects } from './data'
import { random } from './enemies'
import { distance, segmentCircleHit, type Point } from './geometry'
import { healPlayer } from './health'

export const poisonLimit = (game: GameState) => game.owned.includes('poison_breakthrough') ? S.voodoo.breakthroughLayers : S.voodoo.maxLayers

export function clearPoison(target: StatusEffects) {
  target.poisonLayers = 0; target.poisonFor = 0; target.poisonTickIn = 0; target.plagueExposureFor = 0
}

export function applyPoison(game: GameState, target: CombatTarget) {
  if (!target.alive) return
  if ((target.poisonFor ?? 0) <= 0 || (target.poisonLayers ?? 0) <= 0) {
    target.poisonLayers = 0; target.poisonTickIn = S.voodoo.tickInterval
  }
  target.poisonLayers = Math.min(poisonLimit(game), (target.poisonLayers ?? 0) + 1)
  target.poisonFor = S.voodoo.duration
}

function burstEffect(game: GameState, point: Point, radius: number) {
  if (game.effects.length >= V.budgets.effects) return
  game.effects.push({ ...point, kind: 'poison-burst', radius, life: V.poison.burstFor, maxLife: V.poison.burstFor, alive: true })
}
function transferEffect(game: GameState, from: Point, to: Point) {
  if (game.effects.length >= V.budgets.effects) return
  game.effects.push({ x: from.x, y: from.y, kind: 'poison-transfer', angle: Math.atan2(to.y - from.y, to.x - from.x), radius: distance(from, to), life: V.poison.transferFor, maxLife: V.poison.transferFor, alive: true })
}

/** 只由已确认死亡的入口调用一次。爆炸排队，避免连锁击杀递归。 */
export function onPoisonDeath(game: GameState, target: CombatTarget) {
  if (game.owned.includes('voodoo_healing') && random(game) < S.healing.chance && game.healPickups.length < S.healing.limit) {
    game.healPickups.push({ x: target.x, y: target.y, age: 0, life: S.healing.life, alive: true })
  }
  if (game.owned.includes('voodoo_enhanced') && (target.poisonFor ?? 0) > 0 && (target.poisonLayers ?? 0) > 0) {
    game.skills.poisonExplosions.push({ x: target.x, y: target.y })
  }
}

function resolveExplosions(game: GameState) {
  const queue = game.skills.poisonExplosions
  for (let index = 0; index < queue.length; index++) {
    const center = queue[index]
    burstEffect(game, center, S.voodoo.deathRadius)
    for (const target of combatTargets(game)) if (targetHit(center, center, target, S.voodoo.deathRadius)) {
      hurtTarget(game, target, S.voodoo.deathDamage, 'poison')
    }
  }
  queue.length = 0
}

export function castPoisonBurst(game: GameState, enhanced: boolean, multiplier = 1) {
  const config = S.poisonBurst
  const radius = enhanced ? config.enhancedRadius : config.radius
  const base = enhanced ? config.enhancedDamage : config.damage
  const fraction = enhanced ? config.enhancedMaxHpFraction : config.maxHpFraction
  const victims = combatTargets(game).filter(target => targetHit(game.player, game.player, target, radius))
    .map(target => ({ target, layers: (target.poisonFor ?? 0) > 0 ? target.poisonLayers ?? 0 : 0 }))
  const deaths: Point[] = []
  burstEffect(game, game.player, radius)
  for (const { target, layers } of victims) {
    const percent = layers * fraction * target.maxHp * ('bossKind' in target ? config.bossFractionMultiplier : 1)
    const bossPhase = 'bossKind' in target ? target.phase : null
    hurtTarget(game, target, (base + percent) * multiplier, 'poison')
    if ('bossKind' in target && target.phase !== bossPhase) continue
    if (enhanced && layers > 0 && !target.alive) deaths.push({ x: target.x, y: target.y })
    const remaining = enhanced ? Math.max(0, layers - 1) : 0
    if (remaining > 0) target.poisonLayers = remaining
    else clearPoison(target)
  }
  resolveExplosions(game)
  // 用本次范围伤害与死亡爆炸结算后的存活目标，避免传播改变本次伤害。
  for (const from of deaths) {
    const next = nearestTarget(game, from, config.transferRange)
    if (next) { applyPoison(game, next); transferEffect(game, from, next) }
  }
}

function updatePoisonTicks(game: GameState, target: CombatTarget, dt: number) {
  const layers = target.poisonLayers ?? 0
  if (layers <= 0) return
  const duration = target.poisonFor ?? 0
  if (duration <= 0) { clearPoison(target); return }
  let next = (target.poisonTickIn ?? S.voodoo.tickInterval) - Math.min(dt, duration)
  const bossPhase = 'bossKind' in target ? target.phase : null
  while (next <= 1e-8 && target.alive) {
    const base = game.owned.includes('voodoo_enhanced') ? S.voodoo.enhancedTickDamage : S.voodoo.tickDamage
    const percent = 'bossKind' in target ? 0 : target.maxHp * S.voodoo.maxHpFraction
    hurtTarget(game, target, layers * (base + percent), 'poison', false)
    if ('bossKind' in target && target.phase !== bossPhase) return
    next += S.voodoo.tickInterval
  }
  target.poisonFor = Math.max(0, duration - dt); target.poisonTickIn = next
  if (target.poisonFor <= 1e-8) clearPoison(target)
}

function updatePlague(game: GameState, dt: number) {
  if (!game.owned.includes('plague')) return
  game.skills.plagueIn -= dt
  while (game.skills.plagueIn <= 1e-8) {
    game.skills.plagueIn += S.plague.sampleInterval
    const targets = combatTargets(game)
    const carriers = targets.filter(target => (target.poisonFor ?? 0) > 0 && (target.poisonLayers ?? 0) > 0)
      .map(target => ({ target, layers: target.poisonLayers! }))
    const additions: { source: CombatTarget; target: CombatTarget }[] = []
    for (const target of targets) {
      const layers = (target.poisonFor ?? 0) > 0 ? target.poisonLayers ?? 0 : 0
      let source: CombatTarget | null = null; let sourceLayers = layers
      if (layers < poisonLimit(game)) for (const carrier of carriers) {
        if (carrier.target === target || carrier.layers <= sourceLayers) continue
        const dx = carrier.target.x - target.x, dy = carrier.target.y - target.y
        if (dx * dx + dy * dy <= S.plague.radius * S.plague.radius) { source = carrier.target; sourceLayers = carrier.layers }
      }
      if (!source) { target.plagueExposureFor = 0; continue }
      target.plagueExposureFor = (target.plagueExposureFor ?? 0) + S.plague.sampleInterval
      if (target.plagueExposureFor + 1e-8 >= S.plague.contactFor) {
        target.plagueExposureFor = 0; additions.push({ source, target })
      }
    }
    // 同一采样使用更新前的层数，传播结果从下一采样起才成为新来源。
    for (const { source, target } of additions) {
      applyPoison(game, target); source.poisonFor = Math.max(source.poisonFor ?? 0, S.voodoo.duration)
      transferEffect(game, source, target)
    }
  }
}

function updatePoisonShots(game: GameState, dt: number) {
  if (game.owned.includes('voodoo')) {
    game.skills.voodooIn -= dt
    if (game.skills.voodooIn <= 0) {
      game.skills.voodooIn += S.voodoo.interval
      const offsets = game.owned.includes('voodoo_enhanced') ? S.voodoo.splitAngles : [0]
      const targets = nearestTargets(game, game.player, offsets.length, S.voodoo.range)
      if (targets.length && game.skills.poisonShots.length < S.voodoo.limit) {
        for (const [index, offset] of offsets.entries()) {
          if (game.skills.poisonShots.length >= S.voodoo.limit) break
          const target = targets[index % targets.length]
          const aim = targetPoint(target, game.player)
          const angle = Math.atan2(aim.y - game.player.y, aim.x - game.player.x)
          game.skills.poisonShots.push({ x: game.player.x, y: game.player.y, vx: Math.cos(angle + offset) * S.voodoo.speed, vy: Math.sin(angle + offset) * S.voodoo.speed, targetId: target.id, trackingIn: offset === 0 ? 0 : S.voodoo.splitTrackingDelay, life: S.voodoo.life, alive: true })
        }
      }
    }
  }
  if (!game.skills.poisonShots.length) return
  const targets = combatTargets(game)
  const byId = new Map(targets.map(target => [target.id, target]))
  for (const shot of game.skills.poisonShots) {
    if (!shot.alive) continue
    const current = byId.get(shot.targetId)
    let target: CombatTarget | null = current && canLockTarget(current) ? current : null
    if (!target) {
      const occupied = new Set(game.skills.poisonShots.filter(other => other !== shot && other.alive).map(other => byId.get(other.targetId)).filter((target): target is CombatTarget => !!target))
      target = nearestTarget(game, shot, S.voodoo.range, occupied) ?? nearestTarget(game, shot, S.voodoo.range)
    }
    const trackingDt = Math.max(0, dt - (shot.trackingIn ?? 0))
    shot.trackingIn = Math.max(0, (shot.trackingIn ?? 0) - dt)
    if (target && trackingDt > 0) {
      shot.targetId = target.id
      const angle = Math.atan2(shot.vy, shot.vx)
      const aim = targetPoint(target, shot)
      const desired = Math.atan2(aim.y - shot.y, aim.x - shot.x)
      const delta = Math.atan2(Math.sin(desired - angle), Math.cos(desired - angle))
      const turn = Math.max(-S.voodoo.turnSpeed * trackingDt, Math.min(S.voodoo.turnSpeed * trackingDt, delta))
      shot.vx = Math.cos(angle + turn) * S.voodoo.speed; shot.vy = Math.sin(angle + turn) * S.voodoo.speed
    }
    const previous = { x: shot.x, y: shot.y }
    shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt
    let hit: CombatTarget | null = null; let gap = Infinity
    for (const candidate of targets) {
      if (!candidate.alive || !targetHit(previous, shot, candidate, S.voodoo.collisionRadius)) continue
      const next = distance(previous, targetPoint(candidate, previous))
      if (next < gap) { hit = candidate; gap = next }
    }
    if (hit) { applyPoison(game, hit); hurtTarget(game, hit, S.voodoo.initialDamage, 'poison'); shot.alive = false }
    if (shot.life <= 0 || shot.x < -30 || shot.x > WORLD_WIDTH + 30 || shot.y < -30 || shot.y > WORLD_HEIGHT + 30) shot.alive = false
  }
  for (let i = game.skills.poisonShots.length - 1; i >= 0; i--) if (!game.skills.poisonShots[i].alive) {
    game.skills.poisonShots[i] = game.skills.poisonShots[game.skills.poisonShots.length - 1]; game.skills.poisonShots.pop()
  }
}

export function updatePoison(game: GameState, dt: number) {
  for (const target of combatTargets(game)) updatePoisonTicks(game, target, dt)
  updatePlague(game, dt)
  updatePoisonShots(game, dt)
  resolveExplosions(game)
}

export function updateHealPickups(game: GameState, dt: number) {
  for (const pickup of game.healPickups) {
    if (!pickup.alive) continue
    pickup.age += dt; pickup.life -= dt
    if (pickup.life <= 0) pickup.alive = false
    else if (segmentCircleHit(game.player.previous, game.player, pickup, game.player.radius + S.healing.radius)) {
      pickup.alive = false; healPlayer(game, game.player.maxHp * S.healing.fraction)
    }
  }
  for (let i = game.healPickups.length - 1; i >= 0; i--) if (!game.healPickups[i].alive) {
    game.healPickups[i] = game.healPickups[game.healPickups.length - 1]; game.healPickups.pop()
  }
}
