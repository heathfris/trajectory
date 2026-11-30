import { targetInPolygon } from './targetGeometry'
import { removeBullet } from './bullets'
import { hurtElite, hurtEnemy, hurtTarget, killEnemy } from './combat'
import type { GameState, TrailFeedback, TrailState } from './data'
import { isEliteEnemy } from './enemies'
import { BASE_TRAIL, TRAIL_CONFIG, TRAIL_FEEDBACK_CONFIG as F } from './config/player'
import { distance, pointInPolygon, polygonArea, simplifyPath, type Point } from './geometry'

const AUTO_SPACING = TRAIL_CONFIG.spacing
const AUTO_RECENT_POINTS = TRAIL_CONFIG.recentPoints
const BASE_LOOP_LENGTH = TRAIL_CONFIG.maxLength
// 处决只在扣伤害前判定；普通轨迹按旧版每帧最多采样一点。
const EXECUTE_THRESHOLD = TRAIL_CONFIG.executeThreshold

function damageLoop(game: GameState, points: Point[]) {
  let hit = false
  for (const enemy of game.enemies) {
    if (!enemy.alive || !pointInPolygon(enemy, points)) continue
    hit = true
    if (!isEliteEnemy(enemy.kind) && enemy.hp <= enemy.maxHp * EXECUTE_THRESHOLD) {
      killEnemy(game, enemy, 'trail')
      continue
    }
    hurtEnemy(game, enemy, game.trailStats.damage, 'trail')
    if (enemy.alive && game.trailStats.lightningDamage > 0) {
      hurtEnemy(game, enemy, game.trailStats.lightningDamage, 'trail')
      if (game.bolts.length < 128) game.bolts.push({ points: [game.player.x, game.player.y, enemy.x, enemy.y], life: 0.12, maxLife: 0.12, alive: true })
    }
  }
  for (const elite of game.elites) {
    if (!elite.alive || !pointInPolygon(elite, points)) continue
    hit = true
    hurtElite(game, elite, game.trailStats.damage)
    if (elite.alive && game.trailStats.lightningDamage > 0) {
      hurtElite(game, elite, game.trailStats.lightningDamage)
      if (game.bolts.length < 128) game.bolts.push({ points: [game.player.x, game.player.y, elite.x, elite.y], life: 0.12, maxLife: 0.12, alive: true })
    }
  }
  if (game.boss?.alive && targetInPolygon(game.boss, points)) {
    hit = true
    hurtTarget(game, game.boss, game.trailStats.damage, 'trail')
  }
  for (const bullet of game.bullets) {
    if (!bullet.alive || bullet.kind === 'core' || !pointInPolygon(bullet, points)) continue
    hit = true
    removeBullet(game, bullet)
  }
  return hit
}

export const TRAIL_FEEDBACK_TEXT: Record<TrailFeedback, string> = {
  slow: '合拢慢了一点，试着画快些',
  small: '圈太小，再画大一点',
  large: '圈太大，缩小一点',
  sparse: '绕着目标连贯地画',
  open: '首尾再靠近一点',
  empty: '闭环了，把怪物圈进去',
  success: '闭环成功',
}

export function clearTrail(trail: TrailState) {
  trail.points.length = 0
  trail.history.length = 0
  trail.feedback = null
}

function showFeedback(trail: TrailState, kind: TrailFeedback) {
  if (kind !== 'success') {
    if (trail.shownFeedback.has(kind)) return
    trail.shownFeedback.add(kind)
  }
  trail.feedback = { kind, until: trail.time + F.showFor }
}

function findLoopStart(points: Point[], recent: number, maxGap: number, maxLength: number, point = points[points.length - 1]) {
  let start = -1
  let closest = maxGap
  let length = 0
  let loopLength = 0
  for (let i = points.length - 2; i >= 0; i--) {
    length += distance(points[i], points[i + 1])
    if (length > maxLength) break
    if (i >= points.length - recent) continue
    const gap = distance(point, points[i])
    if (length + gap > maxLength || gap >= closest) continue
    start = i
    closest = gap
    loopLength = length + gap
  }
  return { start, gap: closest, length: loopLength }
}

function explainMiss(game: GameState, maxLength: number, stopped = false) {
  const { trail } = game
  if (trail.feedback || trail.history.length < 7) return
  const maxGap = stopped ? F.nearDistance : game.trailStats.closeDistance
  const candidate = findLoopStart(trail.history, 6, maxGap, Infinity)
  if (candidate.start < 0) return
  const area = polygonArea(trail.history.slice(candidate.start))
  if (area < 450) return
  if (candidate.gap >= game.trailStats.closeDistance) showFeedback(trail, 'open')
  else if (candidate.length > maxLength) showFeedback(trail, 'large')
  else if (area < 2_500) showFeedback(trail, 'small')
  else if (trail.time - trail.history[candidate.start].at >= game.trailStats.life) showFeedback(trail, 'slow')
  else showFeedback(trail, 'sparse')
}

export function updateAutomaticTrail(game: GameState, point: Point, dt: number) {
  const { trail } = game
  const points = trail.points
  trail.time += dt
  if (trail.feedback && trail.feedback.until <= trail.time) trail.feedback = null
  for (const sample of points) sample.life -= dt
  while (points[0]?.life <= 0) points.shift()
  const start = game.player.previous
  const moving = distance(start, point) > 0
  const practicing = game.tutorial?.step === 'trail'
  const maxLength = BASE_LOOP_LENGTH * game.trailStats.maxPoints / BASE_TRAIL.maxPoints
  if (practicing) {
    while (trail.history[0] && trail.time - trail.history[0].at > F.historyFor) trail.history.shift()
    const last = trail.history[trail.history.length - 1]
    if (moving) {
      if (!last || trail.time - last.at > F.stopFor) {
        trail.history.length = 0
        trail.history.push({ x: start.x, y: start.y, at: trail.time - dt })
      }
      const end = trail.history[trail.history.length - 1]
      if (distance(end, point) >= AUTO_SPACING) {
        trail.history.push({ x: point.x, y: point.y, at: trail.time })
        if (trail.history.length > F.historyPoints) trail.history.shift()
      }
    } else if (last && trail.time >= last.at + F.stopFor && trail.time - dt < last.at + F.stopFor) {
      explainMiss(game, maxLength, true)
    }
  }
  if (!moving) return

  if (!points.length) points.push({ x: start.x, y: start.y, life: game.trailStats.life })
  if (distance(points[points.length - 1], point) >= AUTO_SPACING) {
    points.push({ x: point.x, y: point.y, life: game.trailStats.life })
    if (points.length > game.trailStats.maxPoints) points.shift()
  }
  if (points.length >= 15 && (!game.tutorial || practicing)) {
    const closure = findLoopStart(points, AUTO_RECENT_POINTS, game.trailStats.closeDistance, maxLength, point)
    if (closure.start >= 0) {
      // 自交采用鞋带面积与 even-odd 命中规则。
      const loop = simplifyPath(points.slice(closure.start), 4)
      if (polygonArea(loop) >= 2_500) {
        const hit = damageLoop(game, loop)
        clearTrail(trail)
        points.push({ x: point.x, y: point.y, life: game.trailStats.life })
        if (practicing) showFeedback(trail, hit ? 'success' : 'empty')
        return
      }
    }
  }
  if (practicing) explainMiss(game, maxLength)
}
