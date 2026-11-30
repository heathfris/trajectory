import { drawReaperBoss } from './reaperRenderer'
import { drawWraith, drawWraithBullet } from './wraithRenderer'
import { TRAINING_CONFIG } from './config/player'
import { TRAIL_FEEDBACK_TEXT } from './trail'
import { Container, Graphics, Text } from 'pixi.js'
import { chantHint } from './chant'
import { getActiveCooldown } from './actives'
import { ACTIVE_SKILLS, WORLD_HEIGHT, WORLD_WIDTH, type Enemy, type GameState, type StatusEffects } from './data'
import { createBattleSprites } from './battleSprites'
import { getEnemyBulletPalette } from './bulletVisuals'
import { VISUAL_CONFIG } from './config/visuals'
import { REAPER_CONFIG } from './config/boss'
import { PROGRESSION_CONFIG } from './config/progression'
import { SKILL_CONFIG } from './config/skills'
import { ENEMY_CONFIG } from './config/enemies'

const C = { cyan: 0x5cecff, magenta: 0xff4da6, green: 0x72ff8c, ink: 0x000000, pale: 0xcdeef3, danger: 0xff4f64, gold: 0xe8dca5 }

export function createRenderer(stage: Container, _getShake = () => 0.5) {
  const background = new Graphics()
  background.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill(C.ink)
  // 固定散列不消耗战斗随机序列；几何与战斗状态分开。
  const scatter = (index: number) => {
    const value = Math.sin(index * 127.1 + 311.7) * 43758.5453
    return value - Math.floor(value)
  }
  const sky = new Container()
  const starGraphics = new Graphics()
  sky.addChild(starGraphics)
  const stars = Array.from({ length: VISUAL_CONFIG.stars.count }, (_, i) => ({ x: scatter(i * 3 + 1) * WORLD_WIDTH, y: scatter(i * 3 + 2) * WORLD_HEIGHT, radius: .45 + scatter(i * 3 + 3) * 1.25, phase: scatter(i + 500) * Math.PI * 2, color: [0xd3e5ff, 0x9bbce3, 0xe2d7ba][i % 3] }))
  const constellations = [
    [[.10, .18], [.13, .20], [.16, .16], [.18, .22]],
    [[.36, .13], [.39, .16], [.42, .12]],
    [[.71, .20], [.73, .16], [.77, .19], [.79, .15]],
    [[.20, .70], [.24, .74], [.25, .69], [.28, .72]],
    [[.56, .79], [.59, .75], [.62, .78]],
    [[.84, .67], [.87, .71], [.90, .68], [.92, .74]],
  ]
  const constellationGraphics = constellations.slice(0, VISUAL_CONFIG.stars.constellationCount).map((points, index) => {
    const x = points.reduce((sum, point) => sum + point[0], 0) / points.length * WORLD_WIDTH
    const y = points.reduce((sum, point) => sum + point[1], 0) / points.length * WORLD_HEIGHT
    const shape = new Graphics()
    shape.moveTo(points[0][0] * WORLD_WIDTH - x, points[0][1] * WORLD_HEIGHT - y)
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0] * WORLD_WIDTH - x, points[i][1] * WORLD_HEIGHT - y)
    shape.stroke({ color: 0x8daacd, width: .8, alpha: VISUAL_CONFIG.stars.lineAlpha })
    for (const [px, py] of points) shape.circle(px * WORLD_WIDTH - x, py * WORLD_HEIGHT - y, 1.6).fill({ color: 0xd0e2ff, alpha: VISUAL_CONFIG.stars.alpha })
    sky.addChild(shape)
    return { shape, x, y, phase: index * 1.7 }
  })
  const meteors = new Graphics()
  sky.addChild(meteors)
  let starSample = -1
  const updateSky = (time: number) => {
    const sample = Math.floor(time / VISUAL_CONFIG.stars.updateInterval)
    if (sample !== starSample) {
      starSample = sample; starGraphics.clear()
      for (const star of stars) {
        const alpha = VISUAL_CONFIG.stars.alpha * (.55 + .45 * Math.sin(time * (.4 + star.radius * .2) + star.phase) ** 2)
        const x = star.x + Math.sin(time * .025 + star.phase) * 2, y = star.y + Math.cos(time * .02 + star.phase) * 1.5
        starGraphics.circle(x, y, star.radius).fill({ color: star.color, alpha })
        if (star.radius > 1.45) starGraphics.moveTo(x - 3, y).lineTo(x + 3, y).moveTo(x, y - 3).lineTo(x, y + 3).stroke({ color: star.color, width: .5, alpha: alpha * .3 })
      }
    }
    for (const item of constellationGraphics) {
      item.shape.position.set(item.x + Math.sin(time * .018 + item.phase) * VISUAL_CONFIG.stars.drift, item.y + Math.cos(time * .014 + item.phase) * VISUAL_CONFIG.stars.drift)
      item.shape.rotation = time * VISUAL_CONFIG.stars.rotationSpeed * (item.phase % 2 < 1 ? 1 : -.7)
      item.shape.alpha = .8 + Math.sin(time * .15 + item.phase) * .2
    }
    meteors.clear()
    for (let stream = 0; stream < 2; stream++) {
      const clock = time + stream * 5.3
      const cycle = Math.floor(clock / VISUAL_CONFIG.stars.meteorInterval)
      const age = clock % VISUAL_CONFIG.stars.meteorInterval
      if (time < 5 || age > VISUAL_CONFIG.stars.meteorFor) continue
      const progress = age / VISUAL_CONFIG.stars.meteorFor
      const x = (0.08 + scatter(cycle * 7 + stream * 29 + 400) * .62) * WORLD_WIDTH + progress * 340
      const y = (0.08 + scatter(cycle * 9 + stream * 17 + 401) * .48) * WORLD_HEIGHT + progress * 160
      const alpha = Math.sin(progress * Math.PI) * .55
      meteors.moveTo(x - 115, y - 54).lineTo(x, y).stroke({ color: 0xa5c4e6, width: 1.1, alpha })
      meteors.moveTo(x - 36, y - 17).lineTo(x, y).stroke({ color: 0xe2efff, width: 1, alpha })
      meteors.circle(x, y, 1.5).fill({ color: 0xe2efff, alpha })
    }
  }
  const floor = new Graphics()
  const enemyEffects = new Graphics()
  const foreground = new Graphics()
  const sprites = createBattleSprites()
  let world = floor
  const numbers = new Container()
  const numberPool: Text[] = []
  const label = new Text({ text: '', style: { fontFamily: 'Consolas, monospace', fontSize: 14, fill: C.pale, letterSpacing: 1.5 } })
  const message = new Text({ text: '', anchor: 0.5, style: { fontFamily: 'Consolas, monospace', fontSize: 30, fill: C.pale, align: 'center', letterSpacing: 4 } })
  const nextHint = new Text({ text: '', style: { fontFamily: 'Consolas, monospace', fontSize: 18, fill: C.gold } })
  const restHint = new Text({ text: '', style: { fontFamily: 'Consolas, monospace', fontSize: 18, fill: 0x4d7a8a } })
  const activeLabels = Array.from({ length: 4 }, () => new Text({ text: '', style: { fontFamily: 'Microsoft YaHei UI, Consolas, sans-serif', fontSize: 15, lineHeight: 21, fill: C.pale } }))
  for (const text of activeLabels) text.visible = false
  nextHint.visible = restHint.visible = false
  message.position.set(WORLD_WIDTH / 2, WORLD_HEIGHT / 2)
  const timer = new Text({ text: '', anchor: .5, style: { fontFamily: 'Consolas, monospace', fontSize: 22, fill: 0xdde4ef, letterSpacing: 3 } })
  const levelBadge = new Text({ text: '', anchor: { x: .5, y: 1 }, style: { fontFamily: 'Consolas, monospace', fontSize: 19, fill: 0xc8f0ff } })
  levelBadge.position.set(WORLD_WIDTH / 2, WORLD_HEIGHT - 34)
  timer.position.set(WORLD_WIDTH / 2, 50)
  const bossLabel = new Text({ text: '', anchor: .5, style: { fontFamily: 'Microsoft YaHei', fontSize: 16, fill: 0xe3d8ff } })
  bossLabel.position.set(WORLD_WIDTH / 2, 95)
  const trailHint = new Text({ text: '', anchor: .5, style: { fontFamily: 'Microsoft YaHei UI', fontSize: 20, fill: 0xc9e6ff, stroke: { color: 0x05070b, width: 4 } } })
  stage.addChild(background, sky, sprites.particleLayer, floor, sprites.enemyLayer, enemyEffects, sprites.bulletLayer, foreground, numbers, label, timer, levelBadge, bossLabel, trailHint, message, nextHint, restHint, ...activeLabels)
  label.position.set(38, 16)

  // PixiJS 的 Text 每次赋值都会重栅格化并重传纹理，所以只在实际变化时写入。
  let shownLabel = ''
  let shownMessage = ''
  let displayXp = 0
  let previousTime = 0
  let previousGame: GameState | null = null

  const polygon = (x: number, y: number, radius: number, sides: number, angle: number) => {
    world.moveTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
    for (let i = 1; i < sides; i++) world.lineTo(x + Math.cos(angle + i * Math.PI * 2 / sides) * radius, y + Math.sin(angle + i * Math.PI * 2 / sides) * radius)
    world.closePath()
    return world
  }
  let statusBudget = 0
  const drawStatus = (target: StatusEffects, x: number, y: number, radius: number) => {
    const burning = (target.burnFor ?? 0) > 0
    const strong = (target.strongBurnFor ?? 0) > 0
    const paralyzed = (target.paralysisFor ?? 0) > 0
    const hit = (target.hitFor ?? 0) > 0
    const frozen = (target.frozenFor ?? 0) > 0
    const chilled = (target.chilledFor ?? 0) > 0
    const poisonLayers = (target.poisonFor ?? 0) > 0 ? target.poisonLayers ?? 0 : 0
    if (poisonLayers > 0) {
      world.circle(x, y, radius + .5).fill({ color: VISUAL_CONFIG.poison.color, alpha: Math.min(.3, poisonLayers * VISUAL_CONFIG.poison.tintPerLayer) })
      world.circle(x, y, radius + 1).stroke({ color: VISUAL_CONFIG.poison.edge, width: .7, alpha: .12 + poisonLayers * .035 })
    }
    if (!frozen && !chilled && previousGame && previousGame.skills.iceFieldFor > 0 && Math.hypot(x - previousGame.player.x, y - previousGame.player.y) <= SKILL_CONFIG.iceField.radius) {
      polygon(x, y, radius + 2, 6, Math.PI / 6).stroke({ color: VISUAL_CONFIG.ice.color, width: .8, alpha: .5 })
    }
    if (frozen || chilled) {
      const iceRadius = radius + (frozen ? 6 : 3)
      polygon(x, y, iceRadius, 6, -Math.PI / 6).fill({ color: VISUAL_CONFIG.ice.color, alpha: frozen ? .17 : .05 }).stroke({ color: VISUAL_CONFIG.ice.color, width: frozen ? 1.6 : .8, alpha: frozen ? .8 : .35 })
      if (frozen) {
        world.moveTo(x - iceRadius * .5, y - iceRadius * .5).lineTo(x + iceRadius * .15, y).lineTo(x - iceRadius * .25, y + iceRadius * .6).stroke({ color: VISUAL_CONFIG.ice.color, width: 1, alpha: .6 })
        world.moveTo(x + iceRadius * .15, y).lineTo(x + iceRadius * .6, y - iceRadius * .2).stroke({ color: VISUAL_CONFIG.ice.color, width: 1, alpha: .6 })
      }
    }
    // 冻结轮廓覆盖全部目标，复杂命中/火焰仍使用原状态预算。
    if ((!burning && !strong && !paralyzed && !hit && !frozen && !chilled) || statusBudget >= 95) return
    statusBudget++
    if (hit) world.circle(x, y, radius + 2).fill({ color: 0xffedbe, alpha: Math.min(.7, (target.hitFor ?? 0) * 5) })
    if (paralyzed) {
      polygon(x, y, radius + 5, 6, visualTime * 2).stroke({ color: 0x549cff, width: 2, alpha: .8 })
      world.moveTo(x - radius, y).lineTo(x - radius * .25, y - radius * .5).lineTo(x + radius * .15, y + radius * .3).lineTo(x + radius, y - radius * .2).stroke({ color: 0x90cfff, width: 1.5, alpha: .8 })
    }
    if (burning || strong) {
      const color = strong ? 0xff3422 : 0xff9026
      const count = strong ? 6 : 3
      world.circle(x, y, radius + (strong ? 10 : 5)).fill({ color, alpha: strong ? .13 : .07 })
      for (let i = 0; i < count; i++) {
        const phase = (visualTime * (strong ? 1.5 : 1) + i / count + x * .001) % 1
        const fx = x + Math.sin(i * 2.4 + visualTime * 4) * (radius + 3)
        const fy = y + radius * .4 - phase * (radius + (strong ? 23 : 13))
        polygon(fx, fy, (strong ? 4 : 2.5) * (1 - phase) + 1, 3, -Math.PI / 2).fill({ color, alpha: 1 - phase })
        if (strong) world.circle(fx, fy + 2, 1.3).fill({ color: 0xffcf62, alpha: 1 - phase })
      }
    }
  }
  const drawEnemy = (enemy: Enemy, alpha: number, x: number, y: number) => {
    if (enemy.kind === 'WRAITH') {
      drawWraith(world, enemy, visualTime, alpha, x, y)
      return
    }
    const r = enemy.radius
    const color = enemy.slowFor && enemy.slowFor > 0 ? 0x80baff : enemy.kind === 'WANDERER' ? 0x00dcff : enemy.kind === 'HUNTER' ? 0xff0080 : enemy.kind === 'GREEN' ? 0x00ff50 : enemy.kind === 'BLUE_SQUARE' ? 0x4080ff : 0xff96c8
    const pulse = .75 + Math.sin(x * .01 + visualTime * 5) * .25
    if (enemy.kind === 'BLUE_SQUARE' || enemy.kind === 'PINK_SQUARE') {
      if (enemy.history) for (let i = 0; i < enemy.history.length; i += 2) {
        const point = enemy.history[i]
        world.circle(point.x, point.y, 2).fill({ color, alpha: alpha * .35 * i / enemy.history.length })
      }
      world.rect(x - r - 4, y - r - 4, r * 2 + 8, r * 2 + 8).fill({ color, alpha: alpha * .035 * pulse })
      world.rect(x - r, y - r, r * 2, r * 2).fill({ color, alpha: alpha * .25 * pulse }).stroke({ color, width: 1.8, alpha: alpha * .85 })
      world.rect(x - r * .35, y - r * .35, r * .7, r * .7).fill({ color: 0xffffff, alpha: alpha * .7 })
      if (enemy.chantFor !== undefined && enemy.chantFor <= 0) {
        world.circle(x, y, r + 7 + Math.sin(visualTime * 12) * 3).stroke({ color, width: 2, alpha: .7 })
      }
    } else if (enemy.kind === 'SWARMER') {
      const yellow = enemy.swarmPhase === 'dash' ? 0xffb920 : 0xffe65c
      world.circle(x, y, r * .7).fill({ color: yellow, alpha: alpha * .8 })
      world.circle(x, y, r + 2.5).stroke({ color: yellow, width: 1.2, alpha: alpha * .8 })
    } else if (enemy.kind === 'BRUTE') {
      polygon(x, y, r + 4, 6, Math.PI / 6).stroke({ color: 0xadb7c5, width: 1.5, alpha: alpha * .75 })
      polygon(x, y, r * .8, 6, Math.PI / 6).fill({ color: 0x8b95a3, alpha: alpha * .75 })
    } else {
      sprites.enemy(x, y, r, color, alpha, pulse)
    }
    drawStatus(enemy, x, y, r)
  }
  let visualTime = 0

  const drawElite = (game: GameState, elite: GameState['elites'][number]) => {
    const color = 0xffa347
    if (elite.phase === 'telegraph') {
      const angle = Math.atan2(elite.vy, elite.vx)
      const alpha = 0.4 + 0.5 * (1 - elite.phaseIn / 0.8)
      world.moveTo(elite.x, elite.y).lineTo(elite.x + Math.cos(angle) * 520, elite.y + Math.sin(angle) * 520)
        .stroke({ color, width: 9, alpha: alpha * 0.25 })
      world.moveTo(elite.x, elite.y).lineTo(elite.x + Math.cos(angle) * 520, elite.y + Math.sin(angle) * 520)
        .stroke({ color: C.gold, width: 2, alpha })
    }
    const r = elite.radius
    world.poly([elite.x, elite.y - r, elite.x + r, elite.y, elite.x, elite.y + r, elite.x - r, elite.y])
      .fill({ color, alpha: elite.phase === 'dash' ? 0.8 : 0.3 }).stroke({ color, width: 3 })
    world.rect(elite.x - 24, elite.y - r - 10, 48, 4).fill(0x21151a)
    world.rect(elite.x - 24, elite.y - r - 10, 48 * Math.max(0, elite.hp / elite.maxHp), 4).fill(color)
    drawStatus(elite, elite.x, elite.y, r)
  }

  const drawTrailStroke = (sx: number, sy: number, cx: number, cy: number, ex: number, ey: number, alpha: number, enhanced = false) => {
    const glow = enhanced ? 0xffdc50 : 0x8cb4ff
    const width = 1 + alpha * 3
    world.moveTo(sx, sy).quadraticCurveTo(cx, cy, ex, ey).stroke({ color: glow, width: width + 14, alpha: alpha * .05 })
    world.moveTo(sx, sy).quadraticCurveTo(cx, cy, ex, ey).stroke({ color: enhanced ? 0xffcc55 : 0xaacfff, width: width + 6, alpha: alpha * .18 })
    world.moveTo(sx, sy).quadraticCurveTo(cx, cy, ex, ey).stroke({ color: 0xf2faff, width, alpha: alpha * .8 })
  }

  return (game: GameState) => {
    floor.clear()
    enemyEffects.clear()
    foreground.clear()
    sprites.begin()
    world = floor
    statusBudget = 0
    visualTime = game.tutorial ? game.trail.time : game.time
    updateSky(visualTime)
    const frameTime = previousGame === game ? Math.max(0, Math.min(.1, visualTime - previousTime)) : 0
    if (previousGame !== game || visualTime < previousTime) displayXp = game.xp
    previousGame = game
    previousTime = visualTime
    displayXp += (game.xp - displayXp) * Math.min(frameTime * 8, 1)
    const damageStrength = Math.min(1, game.damageFlashFor / VISUAL_CONFIG.damage.duration)
    world.rect(8, 8, WORLD_WIDTH - 16, WORLD_HEIGHT - 16).stroke({ color: 0x28566c, width: 2, alpha: .08 })
    for (const particle of game.performanceParticles) sprites.particle(particle.x, particle.y, particle.radius)
    for (const pickup of game.pickups) if (pickup.alive) {
      const alpha = Math.min(1, pickup.age * 5)
      const pulse = 1 + Math.sin(visualTime * 5 + pickup.x) * .15
      world.circle(pickup.x, pickup.y, 17 * pulse).fill({ color: 0xffd700, alpha: .08 * alpha })
      polygon(pickup.x, pickup.y, 8 * pulse, 3, -Math.PI / 2).fill({ color: 0xffd700, alpha: .35 * alpha }).stroke({ color: 0xffe45a, width: 2, alpha })
      polygon(pickup.x, pickup.y, 3, 3, -Math.PI / 2).fill({ color: 0xfff4a0, alpha })
      if (pickup.age < .4) world.circle(pickup.x, pickup.y, 35 * pickup.age / .4).stroke({ color: 0xffd700, width: 2, alpha: 1 - pickup.age / .4 })
    }
    for (const pickup of game.healPickups) if (pickup.alive) {
      const x = pickup.x, y = pickup.y + Math.sin(visualTime * 3 + pickup.x * .01) * 3
      const alpha = Math.min(1, pickup.age * 5, pickup.life / 2)
      const pulse = 1 + Math.sin(visualTime * 4 + pickup.x) * .08
      world.circle(x, y, 16 * pulse).fill({ color: 0x72ff8c, alpha: alpha * .065 })
      world.poly([x - 8, y - 4, x - 5, y - 7, x - 2, y - 7, x, y - 4, x + 2, y - 7, x + 5, y - 7, x + 8, y - 4, x + 8, y, x, y + 8, x - 8, y])
        .fill({ color: 0x48b975, alpha: alpha * .7 }).stroke({ color: 0x94f2b6, width: 1, alpha: alpha * .85 })
      world.moveTo(x - 5, y - 3).lineTo(x - 3, y - 5).stroke({ color: 0xc9ffe0, width: 1, alpha: alpha * .65 })
    }
    for (const wave of game.shockwaves) if (wave.alive) {
      const alpha = Math.max(0, 1 - wave.radius / PROGRESSION_CONFIG.shockwave.radius)
      world.circle(wave.x, wave.y, wave.radius).stroke({ color: 0xffd700, width: 12, alpha: alpha * .12 })
      world.circle(wave.x, wave.y, wave.radius).stroke({ color: 0xffdf60, width: 3, alpha })
      world.circle(wave.x, wave.y, wave.radius * .88).stroke({ color: 0xffe998, width: 1, alpha: alpha * .5 })
    }
    if (game.skills.fieldFor > 0) {
      const alpha = Math.min(1, game.skills.fieldFor * 3)
      world.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill({ color: 0xff3d16, alpha: .07 * alpha })
      for (let i = 0; i < 64; i++) {
        const x = (i * 193.7 + Math.sin(visualTime * 2 + i) * 12 + WORLD_WIDTH) % WORLD_WIDTH
        const y = (i * 139.3 - visualTime * 100 + WORLD_HEIGHT * 100) % WORLD_HEIGHT
        world.moveTo(x, y + 8).lineTo(x + Math.sin(i) * 3, y - 5).stroke({ color: i % 3 ? 0xff7426 : 0xffda6b, width: 2, alpha: alpha * (.25 + i % 4 * .12) })
      }
    }
    if (game.skills.iceFieldFor > 0) {
      const alpha = Math.min(1, game.skills.iceFieldFor * 2)
      const { x, y } = game.player
      const radius = SKILL_CONFIG.iceField.radius
      world.circle(x, y, radius).fill({ color: VISUAL_CONFIG.ice.color, alpha: .026 * alpha }).stroke({ color: VISUAL_CONFIG.ice.color, width: 1, alpha: .24 * alpha })
      for (let i = 0; i <= 96; i++) {
        const angle = i * Math.PI / 48
        const r = radius * (.87 + .13 * Math.cos(angle * 6))
        const fx = x + Math.cos(angle) * r, fy = y + Math.sin(angle) * r
        if (i === 0) world.moveTo(fx, fy)
        else world.lineTo(fx, fy)
      }
      world.closePath().stroke({ color: VISUAL_CONFIG.ice.color, width: 1.2, alpha: .24 * alpha })
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3
        polygon(x + Math.cos(angle) * radius * .94, y + Math.sin(angle) * radius * .94, 4, 4, angle).fill({ color: VISUAL_CONFIG.ice.color, alpha: .4 * alpha })
      }
    }
    for (const meteor of game.skills.meteors) if (meteor.alive) {
      world.circle(meteor.x, meteor.y, SKILL_CONFIG.meteor.radius).stroke({ color: 0xff541f, width: 1, alpha: .25 })
      const y = meteor.y - Math.max(0, meteor.fallFor) * WORLD_HEIGHT * 2
      world.moveTo(meteor.x, y - 100).lineTo(meteor.x, y).stroke({ color: 0xff3c16, width: 26, alpha: .18 })
      world.moveTo(meteor.x, y - 60).lineTo(meteor.x, y).stroke({ color: 0xffa030, width: 13, alpha: .5 })
      world.circle(meteor.x, y, 23).fill({ color: 0xff3810, alpha: .16 })
      world.circle(meteor.x, y, 14).fill(0xff7520)
      world.circle(meteor.x, y, 6).fill(0xffdf83)
    }
    for (const fireball of game.skills.fireballs) if (fireball.alive) {
      const scale = fireball.great ? VISUAL_CONFIG.greatFireball.scale : 1
      const speed = Math.max(1, Math.hypot(fireball.vx, fireball.vy))
      const nx = -fireball.vy / speed, ny = fireball.vx / speed
      const tailTime = VISUAL_CONFIG.fireball.trailLength * scale / speed
      const segments = VISUAL_CONFIG.fireball.trailSegments
      for (let i = 0; i < segments; i++) {
        const near = i / segments, far = (i + 1) / segments
        const nearSway = i === 0 ? 0 : Math.sin(visualTime * 15 + (i - 1) * 1.8 + fireball.x * .01) * near * 2
        const sway = Math.sin(visualTime * 15 + i * 1.8 + fireball.x * .01) * far * 2
        const sx = fireball.x - fireball.vx * tailTime * near + nx * nearSway
        const sy = fireball.y - fireball.vy * tailTime * near + ny * nearSway
        const ex = fireball.x - fireball.vx * tailTime * far + nx * sway
        const ey = fireball.y - fireball.vy * tailTime * far + ny * sway
        const fade = 1 - near
        world.moveTo(sx, sy).lineTo(ex, ey).stroke({ color: 0xff4b16, width: (2 + fade * 9) * scale, alpha: fade * .13 })
        world.moveTo(sx, sy).lineTo(ex, ey).stroke({ color: 0xff8f27, width: (.6 + fade * 4) * scale, alpha: fade * .5 })
        world.moveTo(sx, sy).lineTo(ex, ey).stroke({ color: 0xffe29b, width: (.3 + fade * 1.8) * scale, alpha: fade * .65 })
      }
      for (let i = 0; i < VISUAL_CONFIG.fireball.emberCount; i++) {
        const age = (visualTime * 2 + i / VISUAL_CONFIG.fireball.emberCount + fireball.x * .001) % 1
        const offset = Math.sin(i * 2.4 + visualTime * 6) * (3 + age * 5)
        world.circle(fireball.x - fireball.vx * tailTime * age + nx * offset, fireball.y - fireball.vy * tailTime * age + ny * offset, .6 + (1 - age) * .7).fill({ color: 0xffbb57, alpha: (1 - age) * .55 })
      }
      world.circle(fireball.x, fireball.y, VISUAL_CONFIG.fireball.glowRadius * scale).fill({ color: 0xff4010, alpha: .1 })
      world.circle(fireball.x, fireball.y, VISUAL_CONFIG.fireball.coreRadius * 1.43 * scale).fill({ color: 0xff6920, alpha: .24 })
      world.circle(fireball.x, fireball.y, VISUAL_CONFIG.fireball.coreRadius * scale).fill(0xff9830)
      world.circle(fireball.x, fireball.y, VISUAL_CONFIG.fireball.coreRadius * .43 * scale).fill(0xfff0dd)
    }
    for (const shot of game.skills.poisonShots) if (shot.alive) {
      const radius = 7 + Math.sin(visualTime * 8 + shot.x * .03) * .6
      const speed = Math.max(1, Math.hypot(shot.vx, shot.vy))
      for (let i = 1; i <= 3; i++) {
        const x = shot.x - shot.vx / speed * i * 7, y = shot.y - shot.vy / speed * i * 7
        world.circle(x, y, 3 - i * .5).fill({ color: VISUAL_CONFIG.poison.edge, alpha: .28 - i * .055 })
      }
      world.circle(shot.x, shot.y, radius + 4).fill({ color: VISUAL_CONFIG.poison.edge, alpha: .06 })
      world.ellipse(shot.x, shot.y, radius, radius * .92).fill({ color: VISUAL_CONFIG.poison.color, alpha: .88 }).stroke({ color: VISUAL_CONFIG.poison.edge, width: 1, alpha: .75 })
      world.circle(shot.x + 1, shot.y + 1, radius * .55).fill({ color: 0x419268, alpha: .38 })
      world.moveTo(shot.x - 1 - radius * .62, shot.y - 1).arc(shot.x - 1, shot.y - 1, radius * .62, Math.PI, Math.PI * 1.5).stroke({ color: 0xb2dac0, width: 1, alpha: .65 })
      world.circle(shot.x + radius * .2, shot.y + radius * .3, 1).fill({ color: 0x8dc2a0, alpha: .5 })
    }
    if (game.tutorial?.step === 'trail') {
      const { x, y } = game.tutorial.target
      const radius = TRAINING_CONFIG.guideRadius
      for (let i = 0; i < 24; i++) {
        const angle = i * Math.PI / 12
        world.moveTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
          .arc(x, y, radius, angle, angle + .14).stroke({ color: 0xa4defc, width: 1.75, alpha: .36 })
      }
      world.circle(x, y, 11).stroke({ color: 0xa4defc, width: 1, alpha: .5 })
      const guideProgress = game.trail.time % 2.4 / .42
      if (guideProgress < 1) {
        const angle = guideProgress * Math.PI * 2 - Math.PI / 2
        const tipX = x + Math.cos(angle) * radius, tipY = y + Math.sin(angle) * radius
        const tail = angle - .42
        world.moveTo(x + Math.cos(tail) * radius, y + Math.sin(tail) * radius)
          .arc(x, y, radius, tail, angle).stroke({ color: 0xa4defc, width: 2, alpha: .6 })
        world.circle(tipX, tipY, 4).fill({ color: 0xe6f7ff, alpha: .9 })
      }
    }
    world = enemyEffects
    for (const enemy of game.enemies) {
      if (!enemy.alive) continue
      const outside = enemy.x < 0 || enemy.x > WORLD_WIDTH || enemy.y < 0 || enemy.y > WORLD_HEIGHT
      if (outside) drawEnemy(enemy, .35, Math.max(20, Math.min(WORLD_WIDTH - 20, enemy.x)), Math.max(20, Math.min(WORLD_HEIGHT - 20, enemy.y)))
      else drawEnemy(enemy, 1, enemy.x, enemy.y)
      if (enemy.kind === 'PINK_SQUARE' && enemy.chantFor !== undefined && enemy.chantFor <= 0) {
        const progress = Math.min(1, -enemy.chantFor / ENEMY_CONFIG.pink.chant)
        world.moveTo(enemy.x, enemy.y).lineTo(game.player.x, game.player.y).stroke({ color: 0xff96c8, width: 1, alpha: .25 + progress * .35 })
        world.circle(game.player.x, game.player.y, game.player.radius + 5).fill({ color: 0xff96c8, alpha: .06 + progress * .24 })
        world.circle(game.player.x, game.player.y, game.player.radius + 11).fill({ color: 0xff96c8, alpha: progress * .07 })
        world.moveTo(enemy.x, enemy.y - enemy.radius - 10)
          .arc(enemy.x, enemy.y, enemy.radius + 10, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2).stroke({ color: 0xffc6df, width: 2, alpha: .8 })
      }
    }
    for (const elite of game.elites) if (elite.alive) drawElite(game, elite)
    const boss = game.boss
    bossLabel.visible = !!boss && !game.gameOver
    if (boss && bossLabel.visible) {
      if (boss.alive || boss.mode === 'dying') drawReaperBoss(world, boss, visualTime)
      if (boss.alive) drawStatus(boss, boss.x, boss.y, boss.radius)
      const name = boss.mode === 'dying'
        ? '死神已击败'
        : `死神 · ${boss.phase === 1 ? '一阶段' : '二阶段'}  ${Math.ceil(boss.hp)} / ${boss.maxHp}${boss.opening ? '  ·  破绽' : boss.mode === 'transform' ? '  ·  蜕变' : ''}`
      if (bossLabel.text !== name) bossLabel.text = name
    }
    world = foreground
    for (const bullet of game.bullets) {
      if (!bullet.alive) continue
      const palette = getEnemyBulletPalette(bullet.element)
      if (bullet.element === 'wraith' && bullet.warningFor <= 0) {
        drawWraithBullet(world, bullet)
        continue
      }
      if (bullet.warningFor > 0) {
        const radius = 7 + bullet.warningFor * 16
        world.circle(bullet.x, bullet.y, radius).stroke({ color: palette.glow, width: 4, alpha: .3 })
        world.circle(bullet.x, bullet.y, radius).stroke({ color: palette.core, width: bullet.kind === 'core' ? 3 : 2, alpha: .9 })
        world.moveTo(bullet.x, bullet.y).lineTo(bullet.x + bullet.vx * .25, bullet.y + bullet.vy * .25).stroke({ color: palette.core, width: 1, alpha: .75 })
      } else {
        const extent = bullet.radius + 4
        if (bullet.x + extent < 0 || bullet.x - extent > WORLD_WIDTH || bullet.y + extent < 0 || bullet.y - extent > WORLD_HEIGHT) continue
        sprites.bullet(bullet.x, bullet.y, bullet.radius, palette.core)
        if (game.skills.iceFieldFor > 0 && Math.hypot(bullet.x - game.player.x, bullet.y - game.player.y) <= SKILL_CONFIG.iceField.radius) {
          world.circle(bullet.x, bullet.y, bullet.radius + .5).stroke({ color: VISUAL_CONFIG.ice.color, width: .8, alpha: .75 })
        }
      }
    }
    sprites.end()
    const enhancedTrail = false
    const points = game.trail.points
    for (let i = 1; i < points.length; i++) {
      const previous = points[i - 1]
      const current = points[i]
      const before = points[i - 2]
      const sx = before ? (before.x + previous.x) / 2 : previous.x
      const sy = before ? (before.y + previous.y) / 2 : previous.y
      const fade = Math.min(previous.life, current.life) / game.trailStats.life
      drawTrailStroke(sx, sy, previous.x, previous.y, (previous.x + current.x) / 2, (previous.y + current.y) / 2, fade * i / (points.length - 1), enhancedTrail)
    }
    if (points.length) {
      const last = points[points.length - 1]
      const before = points[points.length - 2]
      drawTrailStroke(before ? (before.x + last.x) / 2 : last.x, before ? (before.y + last.y) / 2 : last.y, last.x, last.y, game.player.x, game.player.y, last.life / game.trailStats.life, enhancedTrail)
    }
    for (const effect of game.effects) {
      const alpha = effect.life / effect.maxLife
      const progress = 1 - alpha
      if (effect.kind === 'hit') world.circle(effect.x, effect.y, 6 + progress * 12).stroke({ color: C.pale, width: 2, alpha })
      else if (effect.kind === 'bullet-clear') {
        const radius = effect.radius ?? 3, color = effect.color ?? C.pale
        world.circle(effect.x, effect.y, radius * alpha).fill({ color: C.pale, alpha: alpha * .7 })
        world.circle(effect.x, effect.y, radius + progress * 9).stroke({ color, width: 1, alpha: alpha * .55 })
        for (let i = 0; i < 3; i++) {
          const angle = i * Math.PI * 2 / 3 + effect.x * .1
          const dx = Math.cos(angle), dy = Math.sin(angle), gap = radius + progress * 11
          world.moveTo(effect.x + dx * gap, effect.y + dy * gap).lineTo(effect.x + dx * (gap + alpha * 4), effect.y + dy * (gap + alpha * 4)).stroke({ color, width: 1.2, alpha })
        }
      }
      else if (effect.kind === 'ice-trail') {
        const angle = effect.angle ?? 0, length = effect.radius ?? 8
        const dx = Math.cos(angle) * length, dy = Math.sin(angle) * length
        world.moveTo(effect.x, effect.y).lineTo(effect.x - dx * .5 - Math.sin(angle) * 2, effect.y - dy * .5 + Math.cos(angle) * 2).lineTo(effect.x - dx, effect.y - dy).stroke({ color: VISUAL_CONFIG.ice.color, width: .9, alpha: alpha * .65 })
        world.moveTo(effect.x - dx * .45, effect.y - dy * .45).lineTo(effect.x - dx * .6 + Math.sin(angle) * 3, effect.y - dy * .6 - Math.cos(angle) * 3).stroke({ color: VISUAL_CONFIG.ice.color, width: .7, alpha: alpha * .4 })
      }
      else if (effect.kind === 'poison-burst') {
        const radius = (effect.radius ?? SKILL_CONFIG.voodoo.deathRadius) * Math.sqrt(progress)
        world.circle(effect.x, effect.y, radius).fill({ color: VISUAL_CONFIG.poison.color, alpha: alpha * .08 }).stroke({ color: VISUAL_CONFIG.poison.edge, width: 2, alpha: alpha * .6 })
        for (let i = 0; i < 6; i++) {
          const angle = i * Math.PI / 3 + effect.x
          world.circle(effect.x + Math.cos(angle) * radius * .8, effect.y + Math.sin(angle) * radius * .8, 2 * alpha + .5).fill({ color: VISUAL_CONFIG.poison.edge, alpha: alpha * .4 })
        }
      }
      else if (effect.kind === 'poison-transfer') {
        const angle = effect.angle ?? 0, range = effect.radius ?? 0
        const x = effect.x + Math.cos(angle) * range, y = effect.y + Math.sin(angle) * range
        world.moveTo(effect.x, effect.y).quadraticCurveTo((effect.x + x) / 2 - Math.sin(angle) * 12, (effect.y + y) / 2 + Math.cos(angle) * 12, x, y).stroke({ color: VISUAL_CONFIG.poison.edge, width: 1, alpha: alpha * .45 })
        world.circle(effect.x + (x - effect.x) * progress, effect.y + (y - effect.y) * progress, 1.5).fill({ color: 0xa4d6b2, alpha })
      }
      else if (effect.kind === 'ice-break' || effect.kind === 'ice-shards') {
        const shattering = effect.kind === 'ice-break'
        const count = shattering ? 8 : 11
        const spread = shattering ? Math.PI * 2 : effect.spread ?? SKILL_CONFIG.iceShards.angle
        const angle = effect.angle ?? 0
        const range = effect.radius ?? (shattering ? 38 : SKILL_CONFIG.iceShards.range)
        for (let i = 0; i < count; i++) {
          const a = shattering ? i * spread / count : angle - spread / 2 + i * spread / (count - 1)
          const distance = (shattering ? 5 : 12) + progress * range * (.65 + scatter(i + 43) * .35)
          const x = effect.x + Math.cos(a) * distance, y = effect.y + Math.sin(a) * distance
          polygon(x, y, (shattering ? 3 : 4) * alpha + 1, 3, a).fill({ color: VISUAL_CONFIG.ice.color, alpha: alpha * .85 })
          if (!shattering) world.moveTo(x - Math.cos(a) * 12, y - Math.sin(a) * 12).lineTo(x, y).stroke({ color: VISUAL_CONFIG.ice.color, width: 1, alpha: alpha * .4 })
        }
      }
      else if (effect.kind === 'kill') {
        const radius = 8 + progress * 24
        world.circle(effect.x, effect.y, radius).stroke({ color: C.cyan, width: 2, alpha })
        for (let i = 0; i < 6; i++) {
          const angle = i * Math.PI / 3 + effect.x
          world.circle(effect.x + Math.cos(angle) * radius, effect.y + Math.sin(angle) * radius, 1 + alpha).fill({ color: i % 2 ? C.pale : C.cyan, alpha })
        }
      }
    }
    for (const bolt of game.bolts) {
      if (!bolt.alive) continue
      const alpha = bolt.life / bolt.maxLife
      const color = bolt.color ?? 0xffd700
      const width = bolt.width ?? 2
      for (let i = 2; i < bolt.points.length; i += 2) {
        const sx = bolt.points[i - 2], sy = bolt.points[i - 1], ex = bolt.points[i], ey = bolt.points[i + 1]
        world.moveTo(sx, sy).lineTo(ex, ey).stroke({ color, width: width + 12, alpha: alpha * .09 })
        world.moveTo(sx, sy).lineTo(ex, ey).stroke({ color, width: width + 5, alpha: alpha * .25 })
        world.moveTo(sx, sy).lineTo(ex, ey).stroke({ color, width, alpha })
        if (i % 6 === 0) {
          const dx = ex - sx, dy = ey - sy
          const length = Math.max(1, Math.hypot(dx, dy))
          const sign = i % 12 ? 1 : -1
          world.moveTo(ex, ey).lineTo(ex + dx * .15 - dy / length * 7 * sign, ey + dy * .15 + dx / length * 7 * sign).lineTo(ex + dx * .2 - dy / length * 14 * sign, ey + dy * .2 + dx / length * 14 * sign).stroke({ color, width: Math.max(1, width * .5), alpha: alpha * .6 })
        }
      }
    }
    for (const spear of game.spears) {
      const alpha = spear.life / spear.maxLife
      const progress = 1 - alpha
      if (spear.vertical) {
        // 吟唱强化版：贯穿整条纵列的雷柱，外加全屏白光与骤亮。
        world.rect(spear.x - 96, 0, 192, WORLD_HEIGHT).fill({ color: C.gold, alpha: alpha * .3 })
        world.rect(spear.x - 96, 0, 192, WORLD_HEIGHT).stroke({ color: C.gold, width: 4, alpha })
        world.moveTo(spear.x, 0).lineTo(spear.x, WORLD_HEIGHT).stroke({ color: C.pale, width: 26, alpha: alpha * .35 })
        world.moveTo(spear.x, 0).lineTo(spear.x, WORLD_HEIGHT).stroke({ color: C.pale, width: 8, alpha })
        world.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT).fill({ color: C.pale, alpha: alpha * .12 })
      } else {
        // 普通版：从天而降的雷枪，命中点爆开。
        const dropY = spear.y * progress
        world.moveTo(spear.x, dropY).lineTo(spear.x, spear.y).stroke({ color: C.pale, width: 12, alpha: alpha * .5 })
        world.moveTo(spear.x, dropY).lineTo(spear.x, spear.y).stroke({ color: C.pale, width: 4, alpha })
        world.circle(spear.x, spear.y, 30 + progress * 70).stroke({ color: C.gold, width: 5, alpha })
        world.circle(spear.x, spear.y, 18 + progress * 40).stroke({ color: C.pale, width: 3, alpha: alpha * .9 })
        for (let i = 0; i < 6; i++) {
          const angle = i * Math.PI / 3 + progress
          const inner = 24 + progress * 30
          world.moveTo(spear.x + Math.cos(angle) * inner, spear.y + Math.sin(angle) * inner)
            .lineTo(spear.x + Math.cos(angle) * (inner + 34), spear.y + Math.sin(angle) * (inner + 34))
            .stroke({ color: C.pale, width: 3, alpha: alpha * .9 })
        }
      }
    }
    for (const pulse of game.pulses) {
      const progress = 1 - pulse.life / pulse.maxLife
      world.circle(pulse.x, pulse.y, pulse.radius * progress).stroke({ color: pulse.color ?? C.cyan, width: 7, alpha: (1 - progress) * (pulse.color ? .3 : 1) })
      world.circle(pulse.x, pulse.y, pulse.radius * progress * 0.7).stroke({ color: pulse.color ?? C.pale, width: 2, alpha: 1 - progress })
    }

    const player = game.player
    const flash = player.invulnerableFor > 0 && Math.floor(player.invulnerableFor * 18) % 2 === 0
    const px = player.x
    const py = player.y
    const cursorAlpha = flash ? .7 : 1
    for (let i = 0; i < Math.min(3, game.skills.crystals); i++) {
      const angle = visualTime * 1.5 + i * Math.PI * 2 / 3 - Math.PI / 2
      const x = px + Math.cos(angle) * VISUAL_CONFIG.ice.orbitRadius
      const y = py + Math.sin(angle) * VISUAL_CONFIG.ice.orbitRadius
      polygon(x, y, VISUAL_CONFIG.ice.crystalRadius, 4, angle).fill({ color: VISUAL_CONFIG.ice.color, alpha: .23 }).stroke({ color: VISUAL_CONFIG.ice.color, width: 1, alpha: .9 })
      world.moveTo(x - Math.cos(angle) * 3, y - Math.sin(angle) * 3).lineTo(x + Math.cos(angle) * 3, y + Math.sin(angle) * 3).stroke({ color: VISUAL_CONFIG.ice.color, width: 1, alpha: .8 })
    }
    const dragon = game.skills.dragon
    if (dragon && game.skills.stormFor > 0) {
      const fade = Math.min(1, game.skills.stormFor / .45)
      const body = dragon.body
      for (let i = body.length - 1; i > 0; i--) {
        const from = body[i], to = body[i - 1]
        const angle = Math.atan2(to.y - from.y, to.x - from.x)
        const jitter = Math.sin(visualTime * 23 + i * 2.1) * 3
        const mx = (from.x + to.x) / 2 - Math.sin(angle) * jitter, my = (from.y + to.y) / 2 + Math.cos(angle) * jitter
        const thickness = 1 + (1 - i / body.length) * 6
        for (let layer = 0; layer < 3; layer++) {
          world.moveTo(from.x + (mx - from.x) * .12, from.y + (my - from.y) * .12).lineTo(mx, my).lineTo(to.x + (mx - to.x) * .12, to.y + (my - to.y) * .12).stroke({ color: layer === 2 ? 0xd9f5ff : VISUAL_CONFIG.worm.color, width: layer === 0 ? thickness + 10 : layer === 1 ? thickness : Math.max(.7, thickness * .3), alpha: (layer === 0 ? .08 : layer === 1 ? .75 : .9) * fade })
        }
      }
      const ca = Math.cos(dragon.angle), sa = Math.sin(dragon.angle)
      const headPoint = (x: number, y: number) => ({ x: dragon.x + x * ca - y * sa, y: dragon.y + x * sa + y * ca })
      world.circle(dragon.x, dragon.y, 12).fill({ color: 0xd9f5ff, alpha: .08 * fade })
      world.ellipse(dragon.x, dragon.y, 7, 6).fill({ color: 0xf4fbff, alpha: fade })
      for (const sign of [-1, 1]) {
        const eye = headPoint(2, sign * 2.7)
        world.circle(eye.x, eye.y, 1.3).fill({ color: 0x173a54, alpha: fade })
      }
    }
    if (game.skills.stormFor > 0) {
      const fade = Math.min(1, game.skills.stormFor / .4)
      for (let arc = 0; arc < 3; arc++) {
        for (let layer = 0; layer < 2; layer++) {
          for (let step = 0; step <= 6; step++) {
            const angle = visualTime * 3.5 + arc * Math.PI * 2 / 3 + step * .18
            const radius = VISUAL_CONFIG.worm.orbitRadius + Math.sin(visualTime * 19 + step * 2.3 + arc) * 2.8
            const x = px + Math.cos(angle) * radius, y = py + Math.sin(angle) * radius
            if (step === 0) world.moveTo(x, y)
            else world.lineTo(x, y)
          }
          world.stroke({ color: layer ? 0xccecff : VISUAL_CONFIG.worm.color, width: layer ? 1 : 4, alpha: (layer ? .8 : .18) * fade })
        }
      }
    }
    polygon(px, py, 8, 3, -Math.PI / 2).stroke({ color: 0x96b4ff, width: 5, alpha: cursorAlpha * .08 })
    polygon(px, py, 6, 3, -Math.PI / 2).stroke({ color: 0xc8dcff, width: 1, alpha: cursorAlpha * .85 })
    if (game.shieldCharges > 0) world.circle(px, py, 20 + game.shieldCharges * 2).stroke({ color: C.gold, width: 2, alpha: .9 })
    world.circle(px, py, 1.2).fill({ color: 0xffffff, alpha: cursorAlpha })

    if (damageStrength > 0) {
      const direction = game.damageDirection ?? Math.PI / 2
      const span = VISUAL_CONFIG.damage.arcRadians * (game.damageDirection === null ? 1 / 3 : .5)
      // 射线与三角轮廓相交，只将来袭方向的一小段身体边缘泛红。
      for (let i = 0; i <= 8; i++) {
        const angle = direction - span + i * span / 4
        const side = Math.floor((angle + Math.PI / 2 + Math.PI * 2) / (Math.PI * 2 / 3))
        const normal = -Math.PI / 2 + (side + .5) * Math.PI * 2 / 3
        const radius = 3 / Math.cos(angle - normal)
        const x = px + Math.cos(angle) * radius, y = py + Math.sin(angle) * radius
        if (i === 0) world.moveTo(x, y)
        else world.lineTo(x, y)
      }
      world.stroke({ color: VISUAL_CONFIG.numbers.player, width: VISUAL_CONFIG.damage.width, alpha: damageStrength * (game.damageDirection === null ? VISUAL_CONFIG.damage.weakAlpha : .8) })
    }
    let numberCount = 0
    for (const number of game.damageNumbers) {
      if (!number.alive || numberCount >= VISUAL_CONFIG.budgets.damageNumbers) continue
      let text = numberPool[numberCount]
      if (!text) {
        text = new Text({ text: '', anchor: .5, style: { fontFamily: 'Consolas, monospace', fontSize: VISUAL_CONFIG.numbers.fontSize, fontWeight: 'bold', fill: VISUAL_CONFIG.numbers.lightning, stroke: { color: 0x080808, width: 2 } } })
        numberPool.push(text)
        numbers.addChild(text)
      }
      const value = `${number.healing ? '+' : ''}${Math.round(number.value * 10) / 10}`
      if (text.text !== value) text.text = value
      const maxLife = number.maxLife ?? .8
      let color = number.color
      if (number.fromColor !== undefined) {
        const transition = Math.min(1, Math.max(0, (maxLife - number.life) / VISUAL_CONFIG.numbers.transitionFor))
        const channel = (shift: number) => Math.round(((number.fromColor! >> shift) & 255) * (1 - transition) + ((number.color >> shift) & 255) * transition)
        color = channel(16) * 65536 + channel(8) * 256 + channel(0)
      }
      if (text.style.fill !== color) text.style.fill = color
      text.position.set(number.x, number.y - (1 - number.life / maxLife) * 30)
      text.alpha = Math.min(1, Math.max(0, number.life / .25))
      text.visible = true
      numberCount++
    }
    for (let i = numberCount; i < numberPool.length; i++) numberPool[i].visible = false
    if (boss?.alive) {
      const color = boss.opening ? 0xddf5ff : boss.phase === 1 ? 0xb6a4ef : 0xff8ca5
      world.rect(WORLD_WIDTH / 2 - 220, 73, 440, 4).fill({ color, alpha: .18 })
      world.rect(WORLD_WIDTH / 2 - 220, 73, 440 * boss.hp / boss.maxHp, 4).fill(color)
    }
    const reaction = game.trail.feedback
    trailHint.visible = !!reaction && !game.paused && !game.gameOver
    if (reaction && trailHint.visible) {
      const text = TRAIL_FEEDBACK_TEXT[reaction.kind]
      if (trailHint.text !== text) trailHint.text = text
      trailHint.alpha = Math.min(1, (reaction.until - game.trail.time) * 4)
      trailHint.position.set(Math.max(142, Math.min(WORLD_WIDTH - 142, px)), py > 76 ? py - 32 : py + 38)
    }
    const lifeDots = 15
    const lifeStart = WORLD_WIDTH / 2 - (lifeDots - 1) * 6
    for (let i = 0; i < lifeDots; i++) {
      const fill = Math.max(0, Math.min(1, player.hp / player.maxHp * lifeDots - i))
      world.circle(lifeStart + i * 12, 22, 3).fill(0x35131c)
      if (fill > 0) world.circle(lifeStart + i * 12, 22, 3).fill({ color: C.danger, alpha: fill })
    }
    const remaining = Math.max(0, Math.ceil(REAPER_CONFIG.arrival - game.time))
    const timerText = `${Math.floor(remaining / 60).toString().padStart(2, '0')}:${(remaining % 60).toString().padStart(2, '0')}`
    timer.visible = !game.tutorial && !game.bossSpawned
    if (timer.text !== timerText) timer.text = timerText
    // 沿用旧版底部白蓝细线、柔光亮核与进度头点。
    const xpMargin = 48, xpY = WORLD_HEIGHT - 24
    const xpBarWidth = WORLD_WIDTH - xpMargin * 2
    const xpProgress = Math.max(0, Math.min(1, displayXp / game.xpToNext))
    const xpEnd = xpMargin + xpBarWidth * xpProgress
    world.moveTo(xpMargin, xpY).lineTo(WORLD_WIDTH - xpMargin, xpY).stroke({ color: 0xb4dcff, width: .8, alpha: .15 })
    if (xpEnd - xpMargin > .5) {
      world.moveTo(xpMargin, xpY).lineTo(xpEnd, xpY).stroke({ color: 0xb4e6ff, width: 5, alpha: .2 })
      world.moveTo(xpMargin, xpY).lineTo(xpEnd, xpY).stroke({ color: 0xdcf5ff, width: 1.2, alpha: .85 })
      world.circle(xpEnd, xpY, 5).fill({ color: 0xc8e6ff, alpha: .08 })
      world.circle(xpEnd, xpY, 2.2).fill({ color: 0xdcf5ff, alpha: .95 })
    }
    const levelText = `LV ${game.level}`
    if (levelBadge.text !== levelText) levelBadge.text = levelText
    for (const text of activeLabels) text.visible = false
    for (let i = 0; i < game.actives.length; i++) {
      const id = game.actives[i]
      const skill = ACTIVE_SKILLS[id]
      const remaining = getActiveCooldown(game, id)
      const chantReady = game.chant.matched === id && game.chant.readyFor > 0
      const ready = remaining <= 0
      const cardWidth = 116, gap = 8
      const x = WORLD_WIDTH - xpMargin - (game.actives.length - i) * (cardWidth + gap) + gap
      const y = WORLD_HEIGHT - 92
      const color = chantReady || game.forceEnhanced ? C.gold : C.pale
      world.roundRect(x, y, cardWidth, 49, 5).fill(ready ? 0x102733 : 0x0b141d)
        .stroke({ color, width: 1, alpha: ready ? .85 : .35 })
      world.rect(x + 5, y + 44, cardWidth - 10, 2).fill({ color, alpha: .15 })
      world.rect(x + 5, y + 44, (cardWidth - 10) * Math.max(0, 1 - remaining / skill.cooldown), 2)
        .fill({ color, alpha: ready ? .85 : .55 })
      const card = activeLabels[i]
      const status = ready ? (chantReady ? '吟唱就绪' : '可施放') : `${Math.ceil(remaining)} 秒`
      const text = `${i + 1}  ${skill.name}\n${status}`
      card.visible = true
      if (card.text !== text) card.text = text
      if (card.style.fill !== color) card.style.fill = color
      card.position.set(x + 10, y + 3)
    }
    // 吟唱提示显示在玩家下方：已输入前缀正常显示，后续 2–3 个字母弱化。
    const hint = chantHint(game)
    nextHint.visible = restHint.visible = hint.length > 0
    if (hint) {
      nextHint.text = game.chant.typed
      restHint.text = hint.slice(game.chant.typed.length)
      const startX = px - 34
      nextHint.position.set(startX, py + 28)
      restHint.position.set(startX + nextHint.width, py + 28)
    }

    const nextLabel = `LV ${game.level}   T+${game.time.toFixed(1)}   KILLS ${game.kills}${game.shieldCharges ? `   SHIELD ${game.shieldCharges}` : ''}${game.godMode ? '   GOD MODE' : ''}`
    if (nextLabel !== shownLabel) label.text = shownLabel = nextLabel
    const nextMessage = game.runResult === 'victory' ? 'SIGNAL STABILIZED\n按 R 再战' : game.runResult === 'defeat' ? 'SIGNAL LOST\n按 R 重新开始' : ''
    if (nextMessage !== shownMessage) message.text = shownMessage = nextMessage
  }
}
