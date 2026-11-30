import type { Graphics } from 'pixi.js'
import { reaperVolleyAngle } from './boss'
import { REAPER_CONFIG as C } from './config/boss'
import type { ReaperArea, ReaperBoss } from './data'

const danger = 0xff526f
const ivory = 0xf0f2ff
const cool = 0xa4afff
const warm = 0xf19ac6
const openingColor = 0xffcf8a

function drawArea(g: Graphics, area: ReaperArea, warning: boolean, fraction: number, color: number) {
  const progress = 1 - fraction
  if (area.shape === 'crescent') {
    g.poly(area.points).fill({ color: warning ? danger : color, alpha: warning ? .065 + progress * .10 : .27 })
      .stroke({ color: danger, width: warning ? 1.6 : 6, alpha: warning ? .65 : .43 })
    const outerCount = area.points.length / 2
    const outer = area.points[0]
    g.moveTo(outer.x, outer.y)
    for (let i = 1; i < outerCount; i++) g.lineTo(area.points[i].x, area.points[i].y)
    g.stroke({ color: warning ? danger : ivory, width: warning ? 2 : 3, alpha: warning ? .5 + progress * .4 : .93 })
    if (warning) {
      const index = Math.min(outerCount - 1, Math.floor(progress * outerCount))
      const tip = area.points[index], inside = area.points[area.points.length - 1 - index]
      g.moveTo(inside.x, inside.y).lineTo(tip.x, tip.y).stroke({ color: danger, width: 1.8, alpha: .51 })
    }
    return
  }

  if (area.shape === 'line') {
    const { start, end, width } = area
    const dx = end.x - start.x, dy = end.y - start.y
    const gap = Math.hypot(dx, dy) || 1
    const nx = -dy / gap * width / 2, ny = dx / gap * width / 2
    g.moveTo(start.x, start.y).lineTo(end.x, end.y)
      .stroke({ color: danger, width, cap: 'round', alpha: warning ? .075 + progress * .08 : .07 })
    g.moveTo(start.x + nx, start.y + ny).lineTo(end.x + nx, end.y + ny)
      .moveTo(start.x - nx, start.y - ny).lineTo(end.x - nx, end.y - ny)
      .stroke({ color: danger, width: 1.35, alpha: warning ? .61 : .24 })
    for (let t = .12; t < .96; t += .15) {
      const x = start.x + dx * t, y = start.y + dy * t
      const intensity = 1 - Math.min(1, Math.abs(t - progress) * 3)
      g.moveTo(x - nx * .27 - dx / gap * 9, y - ny * .27 - dy / gap * 9)
        .lineTo(x, y).lineTo(x + nx * .27 - dx / gap * 9, y + ny * .27 - dy / gap * 9)
        .stroke({ color: warning ? danger : color, width: 1.55, alpha: warning ? .35 + intensity * .45 : .30 })
    }
    return
  }

  const { x, y } = area.center
  const r = area.radius
  g.circle(x, y, r).fill({ color: warning ? danger : color, alpha: warning ? .075 + progress * .065 : .28 })
    .stroke({ color: danger, width: warning ? 1.75 : 5, alpha: warning ? .76 : .54 })
  if (warning) g.circle(x, y, r * fraction).stroke({ color: danger, width: 1.2, alpha: .65 })
  const span = warning ? r * .33 : r * .56
  g.poly([x, y - span, x + span, y, x, y + span, x - span, y])
    .stroke({ color: warning ? danger : ivory, width: warning ? 1.2 : 2, alpha: warning ? .58 : .90 })
  g.moveTo(x - 4, y).lineTo(x + 4, y).moveTo(x, y - 4).lineTo(x, y + 4)
    .stroke({ color: warning ? danger : ivory, width: 1.5, alpha: .78 })
}

function drawVolleyWarning(g: Graphics, boss: ReaperBoss, tier: 0 | 1, progress: number) {
  for (let round = 0; round < C.volley.rounds[tier]; round++) {
    const near = round === 0 ? 58 : 87
    const far = near + 31 + progress * 55
    for (let i = 0; i < C.volley.count[tier]; i++) {
      const angle = reaperVolleyAngle(boss, i, round)
      const dx = Math.cos(angle), dy = Math.sin(angle)
      g.moveTo(boss.x + dx * near, boss.y + dy * near).lineTo(boss.x + dx * far, boss.y + dy * far)
        .stroke({ color: danger, width: round === 0 ? 1.6 : 1.1, alpha: (round === 0 ? .36 : .17) + progress * .34 })
    }
  }
}

function drawDashWake(g: Graphics, boss: ReaperBoss, progress: number, color: number) {
  const lanes = boss.areas
  const lane = lanes[Math.min(lanes.length - 1, Math.floor(progress * lanes.length))]
  if (lane?.shape !== 'line') return
  const dx = boss.x - lane.start.x, dy = boss.y - lane.start.y
  const length = Math.hypot(dx, dy)
  if (length < 1) return
  const trailLength = Math.min(length, 144)
  const ux = dx / length, uy = dy / length
  const x = boss.x - ux * trailLength, y = boss.y - uy * trailLength
  g.moveTo(x, y).lineTo(boss.x, boss.y).stroke({ color, width: 24, alpha: .11, cap: 'round' })
  g.moveTo(x, y).lineTo(boss.x, boss.y).stroke({ color, width: 1.8, alpha: .73 })
  g.moveTo(x - uy * 12, y + ux * 12).lineTo(boss.x - uy * 6, boss.y + ux * 6)
    .moveTo(x + uy * 12, y - ux * 12).lineTo(boss.x + uy * 6, boss.y - ux * 6)
    .stroke({ color, width: 1.15, alpha: .35 })
}

type Outline = readonly number[]
const cloak = [-22, -44, 7, -58, 31, -44, 51, -10, 37, 18, 45, 48, 58, 77, 26, 61, 7, 86, -12, 67, -49, 77, -40, 43, -47, 9, -43, -15]
const mantleLeft = [-22, -44, -43, -15, -47, 9, -40, 43, -49, 77, -25, 63, -13, 24, -31, 12, -14, -21]
const mantleRight = [31, -44, 51, -10, 37, 18, 45, 48, 58, 77, 26, 61, 24, 35, 28, 4, 14, -14]
const hood = [-4, -86, 14, -76, 29, -58, 36, -25, 17, -6, -6, -10, -25, -24, -26, -53]
const face = [0, -68, 15, -55, 21, -31, 8, -15, -11, -26, -16, -46]
const forehead = [0, -78, 13, -70, 20, -47, 14, -55, 0, -68, -15, -46, -21, -49]

function drawPolygon(g: Graphics, x: number, y: number, outline: Outline) {
  const points: number[] = []
  for (let i = 0; i < outline.length; i += 2) points.push(x + outline[i], y + outline[i + 1])
  return g.poly(points)
}

function drawScythe(g: Graphics, boss: ReaperBoss, x: number, y: number, color: number, fraction: number) {
  const swinging = boss.attack === 'scythe'
  let angle = -.09 + Math.sin(boss.aim) * .09
  if (boss.mode === 'warning' && swinging) angle -= (1 - fraction) * .35
  if (boss.mode === 'strike' && swinging) angle += (1 - fraction) * .88 - .35
  if (boss.opening) angle += .27
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const px = (dx: number, dy: number) => x + dx * cos - dy * sin
  const py = (dx: number, dy: number) => y + dx * sin + dy * cos

  const bottom = { x: px(-32, 70), y: py(-32, 70) }
  const top = { x: px(19, -75), y: py(19, -75) }
  g.moveTo(bottom.x, bottom.y).lineTo(top.x, top.y).stroke({ color, width: 7, alpha: .14 })
  g.moveTo(bottom.x, bottom.y).lineTo(top.x, top.y).stroke({ color: ivory, width: 1.85, alpha: .71 })
  g.moveTo(px(-16, 35), py(-16, 35)).lineTo(px(-8, 12), py(-8, 12))
    .moveTo(px(2, -17), py(2, -17)).lineTo(px(13, -49), py(13, -49))
    .stroke({ color, width: 3.8, alpha: .87 })
  g.moveTo(px(12, -66), py(12, -66))
    .quadraticCurveTo(px(47, -102), py(47, -102), px(89, -88), py(89, -88))
    .lineTo(px(124, -65), py(124, -65))
    .quadraticCurveTo(px(67, -81), py(67, -81), px(37, -42), py(37, -42))
    .lineTo(px(16, -33), py(16, -33)).lineTo(px(25, -55), py(25, -55))
    .closePath().fill({ color: boss.phase === 2 ? 0x332138 : 0x282b4a, alpha: .94 })
    .stroke({ color, width: 1.55, alpha: .91 })
  const bladeRim = () => g.moveTo(px(17, -70), py(17, -70))
    .quadraticCurveTo(px(61, -103), py(61, -103), px(124, -65), py(124, -65))
  bladeRim().stroke({ color, width: 9, alpha: .10 })
  bladeRim().stroke({ color: ivory, width: 1.65, alpha: .92 })
  g.moveTo(px(29, -57), py(29, -57))
    .quadraticCurveTo(px(57, -78), py(57, -78), px(87, -77), py(87, -77))
    .stroke({ color, width: 1.2, alpha: .62 })
  if (boss.phase === 2) {
    g.moveTo(px(30, -89), py(30, -89))
      .quadraticCurveTo(px(68, -110), py(68, -110), px(106, -89), py(106, -89))
      .moveTo(px(116, -83), py(116, -83)).lineTo(px(131, -72), py(131, -72))
      .stroke({ color, width: 1.65, alpha: .86 })
  }
}

function drawRemnant(g: Graphics, boss: ReaperBoss, fraction: number) {
  const { x, y } = boss
  const progress = 1 - fraction
  const flash = Math.max(0, 1 - progress * 5)
  if (flash > 0) {
    g.circle(x, y - 16, 11 + 40 * (1 - flash)).fill({ color: ivory, alpha: flash * .40 })
    g.circle(x, y, 47 + 32 * (1 - flash)).stroke({ color: warm, width: 3, alpha: flash * .86 })
  }
  const shock = 65 + progress * 184
  g.circle(x, y, shock).stroke({ color: warm, width: 1.8, alpha: fraction * .62 })
  g.circle(x, y, shock * .83).stroke({ color: ivory, width: .9, alpha: fraction * .31 })
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8 + Math.sin(i * 31) * .20
    const spread = 29 + progress * (88 + i % 5 * 18)
    const cx = x + Math.cos(angle) * spread, cy = y + Math.sin(angle) * spread
    const twirl = angle + progress
    const dx = Math.cos(twirl) * (6 + i % 4 * 2), dy = Math.sin(twirl) * (6 + i % 4 * 2)
    g.poly([cx - dx, cy - dy, cx + dy * .34, cy - dx * .34, cx + dx, cy + dy])
      .fill({ color: i % 3 === 0 ? ivory : warm, alpha: fraction * .84 })
  }
}

function drawEmbers(g: Graphics, boss: ReaperBoss, phaseTime: number) {
  const fade = Math.min(1, boss.embersFor * 4)
  for (const { center: { x, y }, radius } of boss.embers) {
    g.circle(x, y, radius).fill({ color: danger, alpha: .11 * fade })
      .stroke({ color: danger, width: 1.7, alpha: .76 * fade })
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * .4 + phaseTime * .45
      const dx = Math.cos(angle) * radius, dy = Math.sin(angle) * radius
      g.moveTo(x + dx * .52, y + dy * .52)
        .lineTo(x + dx * .83, y + dy * .83)
        .stroke({ color: warm, width: 1.35, alpha: .52 * fade })
    }
  }
}

function drawPhaseSeal(g: Graphics, x: number, y: number, phaseTime: number, progress: number) {
  const expansion = progress * 42
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + phaseTime * .24
    const inner = 108 + expansion, outer = inner + 17
    g.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner)
      .lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer)
      .stroke({ color: danger, width: 1.8, alpha: .38 + progress * .34 })
  }
}

export function drawReaperBoss(g: Graphics, boss: ReaperBoss, time: number) {
  const warning = boss.mode === 'warning'
  const strike = boss.mode === 'strike'
  const fraction = boss.duration > 0 ? boss.timer / boss.duration : 0
  const progress = 1 - fraction
  const tier = boss.phase === 1 ? 0 : 1
  const transform = boss.mode === 'transform'
  const opening = boss.opening
  const color = opening ? openingColor : tier ? warm : cool

  if (boss.mode === 'dying') {
    drawRemnant(g, boss, fraction)
    return
  }
  if (boss.embersFor > 0) drawEmbers(g, boss, time)
  if (warning || strike) {
    for (const area of boss.areas) drawArea(g, area, warning, fraction, color)
  }
  if (warning && boss.attack === 'volley') drawVolleyWarning(g, boss, tier, progress)
  if (strike && boss.attack === 'dash') drawDashWake(g, boss, progress, color)

  const x = boss.x, y = boss.y + Math.sin(time * 2.7) * 2.5 + (opening ? 6 : 0)
  const contact = boss.mode === 'idle' || warning
  if (tier && (transform || warning || strike)) drawPhaseSeal(g, x, boss.y, time, progress)
  g.circle(boss.x, boss.y, boss.radius + 3)
    .stroke({ color: contact ? danger : color, width: 1.2, alpha: contact ? .54 : .24 })
  if (opening || transform) {
    const r = boss.radius + 10 + progress * (transform ? 43 : 9)
    g.circle(x, boss.y, r).stroke({ color, width: 7, alpha: .10 })
    g.circle(x, boss.y, r).stroke({ color, width: 1.8, alpha: .69 })
  }

  // 深色裁面抬出轮廓，脸部留黑，仅保留面罩中间的光。
  const flashing = (boss.hitFor ?? 0) > 0
  drawPolygon(g, x, y, cloak).fill({ color: tier ? 0x1d0e26 : 0x14162a, alpha: .97 })
    .stroke({ color, width: 7, alpha: .08 })
  drawPolygon(g, x, y, cloak).stroke({ color, width: 1.45, alpha: .74 })
  drawPolygon(g, x, y, mantleLeft).fill({ color: tier ? 0x30192f : 0x1d2340, alpha: .92 })
    .stroke({ color, width: 1, alpha: .22 })
  drawPolygon(g, x, y, mantleRight).fill({ color: tier ? 0x351d35 : 0x24294a, alpha: .92 })
    .stroke({ color, width: 1, alpha: .27 })
  g.moveTo(x - 22, y + 16).lineTo(x - 13, y + 36).lineTo(x - 27, y + 64)
    .moveTo(x + 14, y + 21).lineTo(x + 13, y + 51).lineTo(x + 7, y + 78)
    .stroke({ color, width: 1.25, alpha: .38 })

  drawPolygon(g, x, y, hood).fill({ color: flashing ? 0x34304d : tier ? 0x221426 : 0x1b2037, alpha: .99 })
    .stroke({ color, width: 1.65, alpha: .83 })
  drawPolygon(g, x, y, face).fill(0x04050c).stroke({ color, width: 1.2, alpha: .35 })
  drawPolygon(g, x, y, forehead).fill({ color, alpha: .24 })
  const maskFracture = () => g.moveTo(x + 4, y - 57).lineTo(x - 1, y - 45).lineTo(x + 4, y - 40).lineTo(x + 1, y - 29)
  maskFracture().stroke({ color, width: 7, alpha: .23 })
  maskFracture().stroke({ color: ivory, width: 1.9, alpha: .96 })
  if (tier) {
    g.moveTo(x - 22, y - 57).lineTo(x - 9, y - 47).lineTo(x - 14, y - 31)
      .moveTo(x + 20, y + 12).lineTo(x + 27, y + 29).lineTo(x + 18, y + 42)
      .stroke({ color, width: 1.45, alpha: .75 })
  }

  drawScythe(g, boss, x + 52, y + 3, color, fraction)
}
