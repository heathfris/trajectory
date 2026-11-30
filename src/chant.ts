import { SKILL_CONFIG } from './config/skills'
import { ACTIVE_SKILLS, type GameState } from './data'

export const CHANT_READY_TIME = SKILL_CONFIG.chant.readyFor

export function resetChant(game: GameState) {
  game.chant = { typed: '', matched: null, readyFor: 0 }
}

/** 玩家已拥有且咒文以 typed 为前缀的技能。typed 为空时返回全部已拥有技能。 */
export function chantCandidates(game: GameState) {
  return game.actives.filter(id => ACTIVE_SKILLS[id].chant.startsWith(game.chant.typed))
}

export function typeChantLetter(game: GameState, letter: string) {
  // 完整术式要等释放或超时，防止键盘重复输入覆盖就绪状态。
  if (game.paused || game.gameOver || game.bossDefeated || game.forceEnhanced || game.chant.matched || !game.actives.length) return
  const typed = game.chant.typed + letter.toLowerCase()
  const candidate = game.actives.find(id => ACTIVE_SKILLS[id].chant.startsWith(typed))
  if (!candidate) {
    resetChant(game)
    return
  }
  const matched = ACTIVE_SKILLS[candidate].chant === typed ? candidate : null
  game.chant = { typed, matched, readyFor: CHANT_READY_TIME }
}

export function updateChant(game: GameState, dt: number) {
  if (game.paused || game.gameOver || game.bossDefeated || !game.chant.typed) return
  game.chant.readyFor -= dt
  if (game.chant.readyFor > 1e-8) return
  resetChant(game)
}

/** 提示文本：已输入前缀 + 后续 2–3 个字母的弱化提示。 */
export function chantHint(game: GameState) {
  if (!game.chant.typed) return ''
  const prefix = game.chant.typed
  const candidate = chantCandidates(game)[0]
  const suffix = candidate ? ACTIVE_SKILLS[candidate].chant.slice(prefix.length) : ''
  return prefix + suffix.slice(0, SKILL_CONFIG.chant.hintLetters)
}
