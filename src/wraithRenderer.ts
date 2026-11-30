import type { Graphics } from 'pixi.js'
import { ENEMY_BULLET_GLOW, getEnemyBulletPalette } from './bulletVisuals'
import { ENEMY_CONFIG } from './config/enemies'
import type { Bullet, Enemy } from './data'
import { isWraithHidden, WRAITH_SHOT_SIDES, wraithShotStart } from './enemies'

const MILK_WHITE = 0xf3ebdc
const PEARL_EDGE = 0xfffaf0

export function wraithHull(x: number, y: number, radius: number, phase: number) {
  const points: number[] = []
  const rotation = Math.PI / 8 + Math.sin(phase * .31) * .23
  const width = 1 + Math.sin(phase) * .12
  const height = 1 - Math.sin(phase) * .10
  for (let index = 0; index < 8; index++) {
    const angle = rotation + index * Math.PI / 4
    const edge = radius * (1 + .075 * Math.sin(phase + index * 1.56))
    points.push(x + Math.cos(angle) * edge * width, y + Math.sin(angle) * edge * height)
  }
  return points
}

export function drawWraith(world: Graphics, enemy: Enemy, time: number, alpha: number, x: number, y: number) {
  if (isWraithHidden(enemy)) return
  const radius = enemy.radius
  const phase = enemy.wraith
  const pulse = time * 2.7 + enemy.id
  const fade = phase?.phase === 'stalk' && phase.timeLeft < .35 ? .15 + .85 * phase.timeLeft / .35 : 1
  const opacity = alpha * fade
  const hull = wraithHull(x, y, radius, pulse)
  world.poly(hull).stroke({ color: MILK_WHITE, width: 7, alpha: opacity * .16 })
  world.poly(hull).fill({ color: MILK_WHITE, alpha: opacity * .55 })
    .stroke({ color: PEARL_EDGE, width: 2.1, alpha: opacity * .98 })
  world.poly([hull[0], hull[1], hull[2], hull[3], hull[4], hull[5], x + radius * .13, y - radius * .23])
    .fill({ color: 0xfffef8, alpha: opacity * .25 })
  world.moveTo(hull[10], hull[11]).lineTo(x - radius * .23, y + radius * .18).lineTo(hull[4], hull[5])
    .stroke({ color: 0xfffef8, width: .8, alpha: opacity * .56 })
  if ((enemy.hitFor ?? 0) > 0) world.circle(x, y, radius * .88).fill({ color: PEARL_EDGE, alpha: opacity * .12 })

  if (phase?.phase === 'aim') {
    const charge = 1 - phase.timeLeft / ENEMY_CONFIG.wraith.aimFor
    for (const side of WRAITH_SHOT_SIDES) {
      const origin = wraithShotStart({ x, y }, phase.angle, side)
      const dx = Math.cos(origin.angle), dy = Math.sin(origin.angle)
      world.moveTo(origin.x + dx * 12, origin.y + dy * 12)
        .lineTo(origin.x + dx * 285, origin.y + dy * 285)
        .stroke({ color: ENEMY_BULLET_GLOW, width: 1.3, alpha: opacity * (.28 + .41 * charge) })
      world.circle(origin.x, origin.y, 2.5 + charge * 3)
        .fill({ color: PEARL_EDGE, alpha: opacity * (.35 + .50 * charge) })
    }
  }
}

export function drawWraithBullet(world: Graphics, bullet: Bullet) {
  const { x, y, radius } = bullet
  const { core, glow } = getEnemyBulletPalette('wraith')
  const trail = bullet.wraithFlight?.trail
  if (trail) {
    for (let i = 0; i < trail.length; i++) {
      const from = trail[i], to = trail[i + 1] ?? bullet
      if (from.x === to.x && from.y === to.y) continue
      const progress = (i + 1) / trail.length
      world.moveTo(from.x, from.y).lineTo(to.x, to.y)
        .stroke({ color: glow, width: 3 + radius * progress, alpha: progress * .13, cap: 'round' })
      world.moveTo(from.x, from.y).lineTo(to.x, to.y)
        .stroke({ color: core, width: .8 + radius * progress * .76, alpha: progress * .70, cap: 'round' })
    }
  }
  world.circle(x, y, radius + 4).fill({ color: glow, alpha: .19 })
  world.circle(x, y, radius).stroke({ color: glow, width: 1.5, alpha: .63 })
  world.circle(x, y, radius * .80).fill(core)
  world.circle(x, y, radius * .4).fill(PEARL_EDGE)
}
