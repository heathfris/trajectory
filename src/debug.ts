import { ABILITY_BY_ID, hasAbilityPrerequisites, rollCandidates } from './abilities'
import { PLAYER_CONFIG } from './config/player'
import { SKILL_CONFIG } from './config/skills'
import { ACTIVE_SKILLS, BASE_STATS, BASE_TRAIL, type AbilityId, type GameState } from './data'
import { combatTargets } from './combat'
import { chantCandidates, resetChant } from './chant'
import { clearPoison, poisonLimit } from './poison'

function refreshCandidates(game: GameState) {
  if (!game.awaitingUpgrade) return
  rollCandidates(game)
  if (!game.candidates.length) {
    game.awaitingUpgrade = false
    game.pendingLevelUps = 0
  }
}

export function grantDebugAbility(game: GameState, id: AbilityId): boolean {
  const ability = ABILITY_BY_ID.get(id)
  if (!ability || game.owned.includes(id)) return false
  ability.apply(game)
  game.owned.push(id)
  if (game.awaitingUpgrade && game.candidates.includes(id)) refreshCandidates(game)
  return true
}

export function removeDebugAbility(game: GameState, id: AbilityId): boolean {
  const index = game.owned.indexOf(id)
  if (index < 0) return false
  game.owned.splice(index, 1)
  // Removing a legacy prerequisite also removes upgrades which can no longer function.
  let changed = true
  while (changed) {
    changed = false
    game.owned = game.owned.filter(owned => {
      if (hasAbilityPrerequisites(game, owned)) return true
      changed = true
      return false
    })
  }
  game.actives = game.actives.filter(active => game.owned.includes(active))
  if (game.chant.typed && !chantCandidates(game).length) resetChant(game)
  const missingHp = game.player.maxHp - game.player.hp
  game.stats = { ...BASE_STATS }
  game.trailStats = { ...BASE_TRAIL }
  game.player.maxHp = PLAYER_CONFIG.hp
  for (const owned of game.owned) if (!(owned in ACTIVE_SKILLS)) ABILITY_BY_ID.get(owned)!.apply(game)
  game.player.hp = Math.max(0, game.player.maxHp - missingHp)
  if (!game.owned.includes('white_worm')) { game.skills.hasteFor = 0; game.skills.stormFor = 0; game.skills.stormIn = 0; game.skills.dragon = null }
  if (!game.owned.includes('fire_spark')) game.skills.fireballs.length = 0
  if (!game.owned.includes('sky_fire')) { game.skills.meteors.length = 0; game.skills.fieldFor = 0 }
  if (!game.owned.includes('ice_flower')) { game.skills.crystals = 0; game.skills.crystalIn = SKILL_CONFIG.iceFlower.interval }
  if (!game.owned.includes('zero_field')) game.skills.iceFieldFor = 0
  if (!game.owned.includes('great_fireball')) game.skills.fireAttacks = 0
  for (const target of combatTargets(game)) {
    if (!game.owned.includes('voodoo')) clearPoison(target)
    else target.poisonLayers = Math.min(target.poisonLayers ?? 0, poisonLimit(game))
    if (!game.owned.includes('plague')) target.plagueExposureFor = 0
  }
  if (!game.owned.includes('voodoo')) { game.skills.poisonShots.length = 0; game.skills.poisonExplosions.length = 0 }
  if (!game.owned.includes('voodoo_healing')) game.healPickups.length = 0
  refreshCandidates(game)
  return true
}

export function setDebugEnhanced(game: GameState, enabled: boolean) {
  game.forceEnhanced = enabled
  if (enabled) resetChant(game)
}
