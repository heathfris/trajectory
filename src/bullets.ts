import type { Bullet, GameState } from './data'
import { getEnemyBulletPalette } from './bulletVisuals'
import { VISUAL_CONFIG as V } from './config/visuals'

/** 战斗内清除/命中共用；寿命结束与出界直接退场，不播放消散。 */
export function removeBullet(game: GameState, bullet: Bullet) {
  if (!bullet.alive) return
  bullet.alive = false
  if (game.effects.length >= V.budgets.effects) return
  game.effects.push({ x: bullet.x, y: bullet.y, kind: 'bullet-clear', radius: bullet.radius, color: getEnemyBulletPalette(bullet.element).core, life: V.bulletClear.life, maxLife: V.bulletClear.life, alive: true })
}
