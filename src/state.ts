import { breakCrystal, iceMovementMultiplier, leaveIceTrail, updateIce } from './ice'
import { BASE_STATS, BASE_TRAIL, WORLD_HEIGHT, WORLD_WIDTH, type GameState } from './data'
import { grantXp, xpRequirement, openUpgradeIfPending } from './abilities'
import { updateActives } from './actives'
import { updateChant } from './chant'
import { updateLightning } from './combat'
import { isWraithHidden, random, spawnEnemy, spawnEnemyGroup, updateElite, updateEnemies, updateWraithBullet } from './enemies'
import { segmentCircleHit, type Point } from './geometry'
import { clearTrail, updateAutomaticTrail } from './trail'
import { getSpawnInterval, getSpawnKind, isPeakTime, updateWaveSchedule } from './waves'
import { updateSkills } from './skills'
import { updatePickups } from './upgrades'
import { PLAYER_CONFIG, TRAINING_CONFIG } from './config/player'
import { PROGRESSION_CONFIG } from './config/progression'
import { REAPER_CONFIG } from './config/boss'
import { SKILL_CONFIG } from './config/skills'
import { ENEMY_CONFIG, ENEMY_CONTACT_DAMAGE } from './config/enemies'
import { VISUAL_CONFIG } from './config/visuals'
import { updateBoss } from './boss'
import { updateHealPickups } from './poison'
import { removeBullet } from './bullets'

// 开局限流：前 15 秒只放少量旧版基础游荡者。
export const OPENING_CALM = PROGRESSION_CONFIG.openingCalm

export function createGame(seed = Date.now()): GameState {
  const normalizedSeed = seed >>> 0
  const center = { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 }
  return {
    time: 0, initialSeed: normalizedSeed, paused: false, gameOver: false, godMode: false, noCooldown: false, forceEnhanced: false, damageFlashFor: 0, damageDirection: null,
    player: { ...center, previous: { ...center }, radius: PLAYER_CONFIG.radius, hp: PLAYER_CONFIG.hp, maxHp: PLAYER_CONFIG.hp, invulnerableFor: 0 },
    boss: null, bossSpawned: false, bossDefeated: false,
    skills: { fireAttacks: 0, crystals: 0, crystalIn: SKILL_CONFIG.iceFlower.interval, iceFieldFor: 0, fireIn: SKILL_CONFIG.fireball.interval, hasteFor: 0, stormFor: 0, stormIn: 0, dragon: null, hasteDamageMultiplier: 1, fieldFor: 0, fireballs: [], meteors: [], voodooIn: SKILL_CONFIG.voodoo.interval, plagueIn: SKILL_CONFIG.plague.sampleInterval, poisonShots: [], poisonExplosions: [] },
    healPickups: [],
    pickups: [], shockwaves: [], damageNumbers: [], upgradeDelay: 0,
    pointer: { ...center },
    tutorial: null, trail: { points: [], history: [], time: 0, feedback: null, shownFeedback: new Set() }, enemies: [], elites: [], runResult: null, bullets: [], effects: [], bolts: [], spears: [], pulses: [], shieldCharges: 0, lightningVolleys: 0, kills: 0,
    spawnIn: PROGRESSION_CONFIG.initialSpawnIn, nextPeakIndex: 0, pendingPeakSpawns: [], performanceScene: false, performanceElapsed: 0, performanceRestoreGodMode: false, performanceParticles: [], performanceReport: null, nextId: 1, randomState: normalizedSeed,
    level: 1, xp: 0, xpToNext: xpRequirement(1), owned: [], stats: { ...BASE_STATS }, trailStats: { ...BASE_TRAIL }, candidates: [],
    rerolls: PROGRESSION_CONFIG.rerolls, pendingLevelUps: 0, awaitingUpgrade: false, lightningIn: 0,
    actives: [], activeCooldowns: {}, chant: { typed: '', matched: null, readyFor: 0 },
  }
}

export function resetGame(game: GameState, seed = game.initialSeed) {
  Object.assign(game, createGame(seed))
}

export function startTutorial(game: GameState) {
  if (game.tutorial) return
  const randomState = game.randomState
  const target = spawnEnemy(game, 'WANDERER')
  game.randomState = randomState
  if (!target) return
  Object.assign(target, { x: TRAINING_CONFIG.x, y: TRAINING_CONFIG.y, vx: 0, vy: 0 })
  game.tutorial = { step: 'trail', target }
}

export function skipTutorial(game: GameState) {
  if (!game.tutorial) return
  const paused = game.paused
  const pointer = { ...game.pointer }
  resetGame(game)
  game.paused = paused
  Object.assign(game.pointer, pointer)
  Object.assign(game.player, pointer, { previous: pointer })
}

export function movePlayer(game: GameState, point: Point) {
  game.pointer.x = Math.max(game.player.radius, Math.min(WORLD_WIDTH - game.player.radius, point.x))
  game.pointer.y = Math.max(game.player.radius, Math.min(WORLD_HEIGHT - game.player.radius, point.y))
}

// 恢复暂停时把玩家锚定到当前指针位置，避免从暂停前的位置瞬移到鼠标处，
// 也避免渲染出一条横跨全屏的尾迹直线。
export function resumeGame(game: GameState) {
  game.paused = false
  const point = { x: game.pointer.x, y: game.pointer.y }
  Object.assign(game.player, point, { previous: { ...point } })
  clearTrail(game.trail)
}

export function hurtPlayer(game: GameState, damage = PLAYER_CONFIG.defaultDamage, unavoidable = false, source?: Point) {
  if (damage <= 0 || game.bossDefeated) return
  if (game.godMode || (!unavoidable && game.player.invulnerableFor > 0) || game.gameOver) return
  if (!unavoidable && game.stats.dodgeChance > 0 && random(game) < game.stats.dodgeChance) return
  if (!unavoidable && game.shieldCharges > 0) {
    game.shieldCharges--
    game.player.invulnerableFor = PLAYER_CONFIG.shieldInvulnerableFor
    return
  }
  const blocked = breakCrystal(game)
  if (blocked) damage *= SKILL_CONFIG.iceFlower.damageMultiplier
  const actualDamage = Math.min(game.player.hp, damage)
  game.player.hp = Math.max(0, game.player.hp - damage)
  game.player.invulnerableFor = game.stats.invulnerableFor
  if (game.damageNumbers.length < VISUAL_CONFIG.budgets.damageNumbers) game.damageNumbers.push({ x: game.player.x + 20, y: game.player.y, value: actualDamage, color: VISUAL_CONFIG.numbers.player, fromColor: blocked ? VISUAL_CONFIG.numbers.ice : undefined, maxLife: VISUAL_CONFIG.feedback.playerNumberLife, life: VISUAL_CONFIG.feedback.playerNumberLife, alive: true })
  game.damageDirection = source ? Math.atan2(source.y - game.player.y, source.x - game.player.x) : null
  game.damageFlashFor = VISUAL_CONFIG.damage.duration
  if (game.effects.length < VISUAL_CONFIG.budgets.effects) game.effects.push({ x: game.player.x, y: game.player.y, kind: 'damage', life: 0.2, maxLife: 0.2, alive: true })
  if (game.player.hp <= 0) finishRun(game, 'defeat')
}

function compact<T extends { alive: boolean }>(items: T[]) {
  for (let i = items.length - 1; i >= 0; i--) if (!items[i].alive) {
    items[i] = items[items.length - 1]
    items.pop()
  }
}

function updatePickupChoice(game: GameState, dt: number, practice = false) {
  const wasPending = game.upgradeDelay > 0
  updatePickups(game, dt)
  if (!wasPending || game.upgradeDelay <= 0) return
  game.upgradeDelay = Math.max(0, game.upgradeDelay - dt)
  if (game.upgradeDelay >= 1e-6) return
  game.upgradeDelay = 0
  if (practice) {
    // 借给天火的前置只存在于这次选卡。
    game.owned.push('fire_spark')
    game.candidates = ['sky_fire']
    game.awaitingUpgrade = game.paused = true
  } else openUpgradeIfPending(game)
}

function updateTutorial(game: GameState, dt: number) {
  const tutorial = game.tutorial!
  game.player.previous = { x: game.player.x, y: game.player.y }
  Object.assign(game.player, game.pointer)
  updateAutomaticTrail(game, game.player, dt)
  decayCombatEffects(game, dt)
  if (tutorial.step === 'trail') {
    if (tutorial.target.alive) return
    compact(game.enemies)
    grantXp(game, game.xpToNext - game.xp)
    const pickup = game.pickups[0]
    pickup.x = TRAINING_CONFIG.x + 255
    pickup.y = TRAINING_CONFIG.y + 65
    game.tutorial = { step: 'pickup' }
    return
  }
  if (tutorial.step === 'pickup') {
    if (!game.actives.includes('sky_fire')) {
      updatePickupChoice(game, dt, true)
      return
    }
    game.owned = game.owned.filter(id => id !== 'fire_spark')
    const { x, y } = TRAINING_CONFIG
    for (const offset of [0, -320, 320]) {
      const target = spawnEnemy(game, 'WANDERER')!
      Object.assign(target, { x: x + offset, y: y + (offset === 0 ? 0 : 110), radius: 17, vx: 0, vy: 0, hp: 480, maxHp: 480 })
    }
    game.tutorial = { step: 'normal' }
    return
  }
  const meteor = game.skills.meteors.find(item => item.alive)
  updateSkills(game, dt)
  updateChant(game, dt)
  updateActives(game, dt)
  if (!meteor || meteor.alive) return
  if (tutorial.step === 'normal' && !meteor.enhanced) game.tutorial = { step: 'chant' }
  else if (tutorial.step === 'chant' && meteor.enhanced) game.tutorial = { step: 'complete' }
}

function decayCombatEffects(game: GameState, dt: number) {
  for (const effect of game.effects) {
    effect.life -= dt
    if (effect.life <= 0) effect.alive = false
  }
  for (const pulse of game.pulses) {
    pulse.life -= dt
    if (pulse.life <= 0) pulse.alive = false
  }
  for (const number of game.damageNumbers) { number.life -= dt; if (number.life <= 0) number.alive = false }
  compact(game.effects)
  compact(game.pulses)
  compact(game.damageNumbers)
}

export function updateGame(game: GameState, dt: number) {
  if (game.paused || game.gameOver) return
  dt = Math.min(dt, 0.05)
  if (game.tutorial) {
    updateTutorial(game, dt)
    return
  }
  if (game.bossDefeated && !game.performanceScene) {
    updateBoss(game, dt, () => false)
    decayCombatEffects(game, dt)
    if ((game.boss?.timer ?? 0) <= 1e-8) finishRun(game, 'victory')
    return
  }
  const performanceFrame = game.performanceScene
  game.time += dt
  if (game.performanceScene) {
    game.performanceElapsed += dt
    for (const particle of game.performanceParticles) {
      particle.x += particle.vx * dt
      particle.y += particle.vy * dt
      if (particle.x < 0) particle.x += WORLD_WIDTH
      else if (particle.x >= WORLD_WIDTH) particle.x -= WORLD_WIDTH
      if (particle.y < 0) particle.y += WORLD_HEIGHT
      else if (particle.y >= WORLD_HEIGHT) particle.y -= WORLD_HEIGHT
    }
    if (game.performanceElapsed >= 60) {
      game.performanceElapsed = 60
      game.performanceScene = false
      game.paused = true
      game.godMode = game.performanceRestoreGodMode
    }
  }
  if (game.gameOver) return
  game.player.invulnerableFor = Math.max(0, game.player.invulnerableFor - dt)
  game.damageFlashFor = Math.max(0, game.damageFlashFor - dt)
  decayCombatEffects(game, dt)
  game.player.previous = { x: game.player.x, y: game.player.y }
  Object.assign(game.player, game.pointer)
  updateIce(game, dt)
  updateAutomaticTrail(game, game.player, dt)
  if (game.bossDefeated) return
  updatePickupChoice(game, dt)
  if (game.paused) return

  if (!performanceFrame && !game.bossSpawned && game.time + 1e-8 < REAPER_CONFIG.arrival) {
    game.pendingPeakSpawns.push(...updateWaveSchedule(game))
    for (const _peakIndex of game.pendingPeakSpawns) {
      spawnEnemyGroup(game, 'BLUE_SQUARE', PROGRESSION_CONFIG.spawn.peakBlueSquares)
    }
    game.pendingPeakSpawns.length = 0
    game.spawnIn -= dt
    if (game.spawnIn <= 0) {
      const peak = isPeakTime(game.time)
      const count = (peak ? PROGRESSION_CONFIG.spawn.peakBatch : PROGRESSION_CONFIG.spawn.normalBatch) + (random(game) < (peak ? PROGRESSION_CONFIG.spawn.peakExtraChance : PROGRESSION_CONFIG.spawn.normalExtraChance) ? 1 : 0)
      let swarmSpawned = false
      for (let i = 0; i < count; i++) {
        const kind = getSpawnKind(game, game.time, swarmSpawned)
        spawnEnemy(game, kind)
        if (kind === 'SWARMER') swarmSpawned = true
      }
      game.spawnIn += getSpawnInterval(game.time, peak, game.level, game.enemies.length)
    }
  }
  updateEnemies(game, dt, (damage, unavoidable) => hurtPlayer(game, damage, unavoidable))
  if (game.gameOver) return
  for (const elite of game.elites) {
    if (!elite.alive) continue
    const previous = { x: elite.x, y: elite.y }
    updateElite(game, elite, dt)
    const relativeStart = { x: game.player.previous.x - previous.x, y: game.player.previous.y - previous.y }
    const relativeEnd = { x: game.player.x - elite.x, y: game.player.y - elite.y }
    if (segmentCircleHit(relativeStart, relativeEnd, { x: 0, y: 0 }, game.player.radius + elite.radius)) hurtPlayer(game, PLAYER_CONFIG.eliteContactDamage * ((elite.paralysisFor ?? 0) > 0 ? PLAYER_CONFIG.paralysisContactMultiplier : 1), false, elite)
  }
  updateLightning(game, dt)
  if (game.bossDefeated) return
  updateSkills(game, dt)
  if (game.bossDefeated) return
  if (!performanceFrame) updateBoss(game, dt, (damage, source) => {
    const before = game.player.hp
    hurtPlayer(game, damage, false, source)
    return game.player.hp < before
  })
  if (game.gameOver) return
  updateChant(game, dt)
  updateActives(game, dt)
  for (const bolt of game.bolts) {
    bolt.life -= dt
    if (bolt.life <= 0) bolt.alive = false
  }

  for (const enemy of game.enemies) if (enemy.alive && !isWraithHidden(enemy) && segmentCircleHit(game.player.previous, game.player, enemy, game.player.radius + enemy.radius)) {
    const base = enemy.kind === 'SWARMER' && enemy.swarmPhase === 'dash' ? ENEMY_CONFIG.swarm.dashDamage : ENEMY_CONTACT_DAMAGE[enemy.kind]
    const damage = (enemy.paralysisFor ?? 0) > 0 ? base * PLAYER_CONFIG.paralysisContactMultiplier : base
    const beforeHp = game.player.hp
    hurtPlayer(game, damage, false, enemy)
    if (game.player.hp < beforeHp) {
      const gap = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y) || 1
      enemy.knockX = (enemy.x - game.player.x) / gap * PLAYER_CONFIG.contactKnockback || PLAYER_CONFIG.contactKnockback
      enemy.knockY = (enemy.y - game.player.y) / gap * PLAYER_CONFIG.contactKnockback
      enemy.hitFor = 0.2
    }
  }
  for (const bullet of game.bullets) {
    if (!bullet.alive) continue
    if (bullet.warningFor > 0) bullet.warningFor -= dt
    else {
      const previous = { x: bullet.x, y: bullet.y }
      if (bullet.element === 'wraith') updateWraithBullet(bullet, game.player, dt)
      const speed = iceMovementMultiplier(game, bullet, true)
      bullet.x += bullet.vx * dt * speed
      bullet.y += bullet.vy * dt * speed
      leaveIceTrail(game, bullet, previous, dt)
      bullet.life -= dt
      const playerStart = bullet.element === 'wraith'
        ? { x: game.player.previous.x + bullet.x - previous.x, y: game.player.previous.y + bullet.y - previous.y }
        : game.player.previous
      if (segmentCircleHit(playerStart, game.player, bullet, game.player.radius + bullet.radius)) {
        hurtPlayer(game, bullet.damage ?? ENEMY_CONFIG.bullet.damage, false, (bullet.vx || bullet.vy) ? { x: game.player.x - bullet.vx, y: game.player.y - bullet.vy } : bullet)
        removeBullet(game, bullet)
      }
      if (bullet.life <= 0 || bullet.x < -100 || bullet.x > WORLD_WIDTH + 100 || bullet.y < -100 || bullet.y > WORLD_HEIGHT + 100) bullet.alive = false
    }
  }
  compact(game.enemies)
  compact(game.elites)
  compact(game.bullets)
  compact(game.bolts)
  compact(game.spears)
  if (!performanceFrame) updateHealPickups(game, dt)
  if (game.performanceScene) while (game.enemies.length < 500) spawnEnemy(game, game.enemies.length % 2 === 0 ? 'WANDERER' : 'HUNTER')
}

export function finishRun(game: GameState, result: 'victory' | 'defeat') {
  if (game.runResult) return
  game.runResult = result; game.gameOver = true
}
