import { ABILITY_DEFINITIONS, LIGHTNING_PASSIVES, SKILL_CONFIG } from './config/skills'
import { PROGRESSION_CONFIG as P } from './config/progression'
import { equipActive } from './actives'
import { WORLD_HEIGHT, WORLD_WIDTH, type AbilityId, type GameState } from './data'
import { random } from './enemies'
import { distance } from './geometry'

export type Ability = {
  id: AbilityId; name: string; detail: string
  group: 'lightning' | 'common' | 'trail' | 'active'
  system?: 'lightning' | 'fire' | 'ice' | 'voodoo'
  available?: (game: GameState) => boolean
  apply: (game: GameState) => void
}
export function hasAbilityPrerequisites(game: GameState, id: AbilityId) {
  const definition = ABILITY_DEFINITIONS.find(item => item.id === id)
  if (!definition) return false
  return (!definition.requires || definition.requires.every(item => game.owned.includes(item)))
    && (!definition.minimumLightningPassives || LIGHTNING_PASSIVES.filter(item => game.owned.includes(item)).length >= definition.minimumLightningPassives)
}
const APPLY: Record<AbilityId, (game: GameState) => void> = {
  storm_core: game => { game.stats.lightningInterval = SKILL_CONFIG.lightning.interval },
  extra_strike: game => { game.stats.lightningTargets += SKILL_CONFIG.lightning.extraStrikes },
  overload: game => { game.stats.lightningDamage *= SKILL_CONFIG.lightning.overloadMultiplier; game.stats.lightningChains = SKILL_CONFIG.lightning.overloadChains },
  great_fireball: game => { game.skills.fireAttacks = 0 },
  ice_flower: () => {}, ice_shards: () => {}, enhanced_ice_shards: () => {}, zero_field: game => equipActive(game, 'zero_field'),
  red_lightning: () => {}, white_worm: game => equipActive(game, 'white_worm'),
  fire_spark: () => {}, split_fireball: () => {}, strong_flame: () => {}, sky_fire: game => equipActive(game, 'sky_fire'),
  voodoo: () => {}, voodoo_enhanced: () => {}, voodoo_healing: () => {}, poison_breakthrough: () => {}, plague: () => {}, poison_burst: game => equipActive(game, 'poison_burst'),
}
export const ABILITIES: Ability[] = ABILITY_DEFINITIONS.map(definition => ({ ...definition, apply: APPLY[definition.id] }))
export const ABILITY_BY_ID = new Map(ABILITIES.map(ability => [ability.id, ability]))
export function rollCandidates(game: GameState) {
  const pool = ABILITIES.filter(ability => !game.owned.includes(ability.id) && hasAbilityPrerequisites(game, ability.id))
  const picked: AbilityId[] = []
  while (pool.length && picked.length < P.candidates) {
    const weight = (ability: Ability) => 1 + game.owned.filter(id => ABILITY_BY_ID.get(id)?.system === ability.system).length * P.systemWeightBonus
    let ticket = random(game) * pool.reduce((sum, ability) => sum + weight(ability), 0)
    let index = pool.length - 1
    for (let i = 0; i < pool.length; i++) if ((ticket -= weight(pool[i])) < 0) { index = i; break }
    picked.push(pool.splice(index, 1)[0].id)
  }
  game.candidates = picked
}
export function rerollCandidates(game: GameState) {
  if (!game.awaitingUpgrade || game.rerolls <= 0) return
  game.rerolls--; rollCandidates(game)
}
export function pickAbility(game: GameState, ability: Ability) {
  if (!game.awaitingUpgrade || !game.candidates.includes(ability.id) || game.owned.includes(ability.id) || !hasAbilityPrerequisites(game, ability.id)) return
  ability.apply(game); game.owned.push(ability.id)
  game.awaitingUpgrade = false; game.candidates = []
  game.pendingLevelUps = Math.max(0, game.pendingLevelUps - 1)
  game.paused = false
  if (game.pendingLevelUps > 0) openUpgradeIfPending(game)
}
export function xpRequirement(level: number) { return Math.floor(P.xp.base + level * P.xp.perLevel + level * level * P.xp.quadratic) }
export function grantXp(game: GameState, amount: number) {
  game.xp += amount
  while (game.xp >= game.xpToNext) {
    game.xp -= game.xpToNext; game.level++; game.xpToNext = xpRequirement(game.level)
    let point = { x: P.pickup.radius + random(game) * (WORLD_WIDTH - P.pickup.radius * 2), y: P.pickup.radius + random(game) * (WORLD_HEIGHT - P.pickup.radius * 2) }
    for (let i = 0; i < P.pickup.spawnAttempts && distance(point, game.player) < P.pickup.minimumSpawnDistance; i++) point = { x: P.pickup.radius + random(game) * (WORLD_WIDTH - P.pickup.radius * 2), y: P.pickup.radius + random(game) * (WORLD_HEIGHT - P.pickup.radius * 2) }
    if (distance(point, game.player) < P.pickup.minimumSpawnDistance) point = { x: game.player.x < WORLD_WIDTH / 2 ? WORLD_WIDTH - P.pickup.radius : P.pickup.radius, y: game.player.y < WORLD_HEIGHT / 2 ? WORLD_HEIGHT - P.pickup.radius : P.pickup.radius }
    game.pickups.push({ ...point, vx: 0, vy: 0, age: 0, alive: true })
  }
}
export function openUpgradeIfPending(game: GameState) {
  if (game.awaitingUpgrade || game.pendingLevelUps <= 0 || game.gameOver) return
  rollCandidates(game)
  if (!game.candidates.length) { game.pendingLevelUps = 0; return }
  game.awaitingUpgrade = true; game.paused = true
}
