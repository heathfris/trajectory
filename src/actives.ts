import { castIceField } from './ice'
import { SKILL_CONFIG as S } from './config/skills'
import { resetChant } from './chant'
import { ACTIVE_SKILLS, type ActiveId, type GameState, type Meteor } from './data'
import { nearestTarget } from './combat'
import { castPoisonBurst } from './poison'
import { summonDragon } from './skills'

export function equipActive(game: GameState, id: ActiveId) {
  if (!game.actives.includes(id) && game.actives.length < S.activeSlots) game.actives.push(id)
}
export function updateActives(game: GameState, dt: number) {
  if (game.paused || game.gameOver || game.bossDefeated) return
  for (const id in game.activeCooldowns) {
    const skill = id as ActiveId
    const remaining = (game.activeCooldowns[skill] ?? 0) - dt
    if (remaining > 1e-8) game.activeCooldowns[skill] = remaining
    else delete game.activeCooldowns[skill]
  }
}
export function getActiveCooldown(game: GameState, id: ActiveId) {
  return game.noCooldown ? 0 : (game.activeCooldowns[id] ?? 0)
}

export function castActive(game: GameState, id: ActiveId) {
  if (game.paused || game.gameOver || game.bossDefeated || !game.actives.includes(id) || getActiveCooldown(game, id) > 0) return false
  const target = id === 'sky_fire' ? nearestTarget(game, game.player, S.meteor.range) : null
  if (id === 'sky_fire' && game.skills.meteors.filter(meteor => meteor.alive).length >= S.meteor.limit) return false
  const ready = game.chant.matched !== null && game.chant.readyFor > 0
  const enhanced = game.forceEnhanced || (ready && game.chant.matched === id)
  const damageMultiplier = ready && !enhanced ? S.chant.genericMultiplier : 1
  if (game.chant.typed) resetChant(game)
  if (!game.noCooldown) game.activeCooldowns[id] = ACTIVE_SKILLS[id].cooldown
  if (id === 'white_worm') {
    if (enhanced) summonDragon(game)
    else {
      game.skills.hasteFor = S.worm.hasteFor
      game.skills.hasteDamageMultiplier = S.worm.damageMultiplier * damageMultiplier
      game.lightningIn = Math.min(game.lightningIn, game.stats.lightningInterval * S.worm.hasteMultiplier)
    }
  } else if (id === 'zero_field') {
    castIceField(game, enhanced)
  } else if (id === 'poison_burst') {
    castPoisonBurst(game, enhanced, damageMultiplier)
  } else if (id === 'sky_fire') {
    const point = target ?? game.player
    const meteor: Meteor & { multiplier: number } = { x: point.x, y: point.y, fallFor: S.meteor.fallFor, enhanced, alive: true, multiplier: damageMultiplier }
    game.skills.meteors.push(meteor)
  }
  return true
}
