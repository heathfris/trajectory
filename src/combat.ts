import { targetPoint } from './targetGeometry'
import { SKILL_CONFIG as S } from './config/skills'
import { ENEMY_CONFIG } from './config/enemies'
import { VISUAL_CONFIG as V } from './config/visuals'
import { grantXp } from './abilities'
import { ENEMY_STATS, type Elite, type Enemy, type GameState, type ReaperBoss } from './data'
import { hurtBoss } from './boss'
import { distance, type Point } from './geometry'
import { isWraithHidden, random } from './enemies'
import { onPoisonDeath } from './poison'

export type CombatTarget = Enemy | Elite | ReaperBoss
import { damageColor, type DamageSource } from './damageNumbers'
function feedback(game: GameState, target: CombatTarget, damage: number, source: DamageSource = 'other') {
  target.hitFor = V.feedback.targetHitFor
  if (game.damageNumbers.length < V.budgets.damageNumbers) game.damageNumbers.push({ x: target.x, y: target.y - target.radius, value: damage, color: damageColor(source), life: V.feedback.numberLife, maxLife: V.feedback.numberLife, alive: true })
  if (game.effects.length < V.budgets.effects) game.effects.push({ x: target.x, y: target.y, kind: target.alive ? 'hit' : 'kill', life: V.feedback.hitLife, maxLife: V.feedback.hitLife, alive: true })
}
export function killEnemy(game: GameState, enemy: Enemy, _source: DamageSource = 'other', _allowScatter = true) {
  if (!enemy.alive) return
  enemy.alive = false; enemy.hp = 0; game.kills++
  if (game.effects.length < V.budgets.effects) game.effects.push({ x: enemy.x, y: enemy.y, kind: 'kill', life: V.feedback.killLife, maxLife: V.feedback.killLife, alive: true })
  grantXp(game, ENEMY_STATS[enemy.kind].xp * game.stats.xpMultiplier)
  onPoisonDeath(game, enemy)
}
export function hurtEnemy(game: GameState, enemy: Enemy, damage: number, source: DamageSource = 'other', _allowScatter = true) {
  if (!enemy.alive || damage <= 0) return
  const actual = Math.min(enemy.hp, damage)
  enemy.hp -= damage
  if (enemy.hp <= 0) killEnemy(game, enemy, source)
  feedback(game, enemy, actual, source)
}
export function hurtElite(game: GameState, elite: Elite, damage: number, source: DamageSource = 'other') {
  if (!elite.alive || damage <= 0) return
  const actual = Math.min(elite.hp, damage)
  elite.hp = Math.max(0, elite.hp - damage)
  if (elite.hp <= 0) {
    elite.alive = false; game.kills++
    grantXp(game, ENEMY_CONFIG.elite.xp * game.stats.xpMultiplier)
    onPoisonDeath(game, elite)
  }
  feedback(game, elite, actual, source)
}
export function hurtTarget(game: GameState, target: CombatTarget, damage: number, source: DamageSource = 'other', directHit = true) {
  if ('bossKind' in target) hurtBoss(game, target, damage, source, directHit)
  else if ('phase' in target) hurtElite(game, target, damage, source)
  else hurtEnemy(game, target, damage, source)
}
export function combatTargets(game: GameState): CombatTarget[] {
  return [...game.enemies.filter(target => target.alive), ...game.elites.filter(target => target.alive), ...(game.boss?.alive ? [game.boss] : [])]
}
export function canLockTarget(target: CombatTarget) {
  return target.alive && (!('kind' in target) || !isWraithHidden(target))
}

export function nearestTarget(game: GameState, origin: Point, range = Infinity, excluded = new Set<CombatTarget>()) {
  let best: CombatTarget | null = null
  let gap = range
  for (const target of combatTargets(game)) {
    if (excluded.has(target) || !canLockTarget(target)) continue
    const next = distance(origin, targetPoint(target, origin))
    if (next <= gap) { best = target; gap = next }
  }
  return best
}
/** 多发追踪攻击优先分配最近的不同目标；目标不足时由调用方复用。 */
export function nearestTargets(game: GameState, origin: Point, count: number, range = Infinity, excluded = new Set<CombatTarget>()) {
  return combatTargets(game).filter(target => !excluded.has(target) && canLockTarget(target) && distance(origin, targetPoint(target, origin)) <= range)
    .sort((a, b) => distance(origin, targetPoint(a, origin)) - distance(origin, targetPoint(b, origin))).slice(0, count)
}
export function addBolt(game: GameState, from: Point, to: Point, color = V.lightning.color, width = V.lightning.width) {
  if (game.bolts.length >= V.budgets.bolts) return
  const dx = to.x - from.x, dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  const segments = Math.max(2, Math.min(V.lightning.maxSegments, Math.ceil(length / V.lightning.segmentLength)))
  const points = [from.x, from.y]
  for (let i = 1; i < segments; i++) {
    const offset = (random(game) - 0.5) * V.lightning.jitter
    points.push(from.x + dx * i / segments - dy / length * offset, from.y + dy * i / segments + dx / length * offset)
  }
  points.push(to.x, to.y)
  game.bolts.push({ points, color, width, life: V.lightning.life, maxLife: V.lightning.life, alive: true })
}
export function updateLightning(game: GameState, dt: number) {
  if (game.stats.lightningInterval <= 0) return
  game.lightningIn -= dt
  if (game.lightningIn > 0) return
  game.lightningIn += game.stats.lightningInterval * (game.skills.hasteFor > 0 ? S.worm.hasteMultiplier : 1)
  const roots = nearestTargets(game, game.player, game.stats.lightningTargets, S.lightning.range)
  if (!roots.length) return
  game.lightningVolleys++
  const red = game.owned.includes('red_lightning') && random(game) < S.lightning.redChance
  const total = red ? S.lightning.redTargets : game.stats.lightningChains + 1
  for (let strike = 0; strike < game.stats.lightningTargets; strike++) {
    const root = roots[strike % roots.length]
    const hit = new Set<CombatTarget>(roots.filter(target => target !== root))
    let current = root.alive ? root : nearestTarget(game, game.player, S.lightning.range, hit)
    let origin: Point = game.player
    for (let chain = 0; current && chain < total; chain++) {
      hit.add(current)
      const impact = targetPoint(current, origin)
      addBolt(game, origin, impact, red ? V.lightning.redColor : V.lightning.color, red ? V.lightning.redWidth : V.lightning.width)
      if (red && random(game) < S.lightning.paralysisChance) current.paralysisFor = S.lightning.paralysisFor
      hurtTarget(game, current, game.stats.lightningDamage * (red ? S.lightning.redMultiplier : 1) * (game.skills.hasteFor > 0 ? game.skills.hasteDamageMultiplier : 1), 'lightning')
      origin = impact
      current = nearestTarget(game, origin, game.stats.chainRange, hit)
    }
  }
}
