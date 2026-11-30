import type { GameState } from './data'
import { VISUAL_CONFIG as V } from './config/visuals'

export function healPlayer(game: GameState, amount: number) {
  if (game.gameOver || amount <= 0) return
  const actual = Math.min(game.player.maxHp - game.player.hp, amount)
  if (actual <= 0) return
  game.player.hp += actual
  if (game.damageNumbers.length < V.budgets.damageNumbers) game.damageNumbers.push({ x: game.player.x - 20, y: game.player.y - 18, value: actual, healing: true, color: 0x72ff8c, life: V.feedback.playerNumberLife, maxLife: V.feedback.playerNumberLife, alive: true })
}
