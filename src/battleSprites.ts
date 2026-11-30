import { CanvasSource, Container, Sprite, Texture } from 'pixi.js'
import { ENEMY_BULLET_GLOW } from './bulletVisuals'

function spritePool() {
  const layer = new Container<Sprite>()
  let used = 0
  let visible = 0

  return {
    layer,
    begin() { used = 0 },
    put(texture: Texture, x: number, y: number, alpha: number, scale = 1) {
      let sprite = layer.children[used]
      if (!sprite) {
        sprite = new Sprite({ texture, anchor: .5 })
        layer.addChild(sprite)
      } else if (sprite.texture !== texture) {
        sprite.texture = texture
      }
      if (used >= visible) sprite.visible = true
      sprite.position.set(x, y)
      sprite.alpha = alpha
      if (sprite.scale.x !== scale) sprite.scale.set(scale)
      used++
    },
    end() {
      for (let i = used; i < visible; i++) layer.children[i].visible = false
      visible = used
    },
  }
}

type Painter = (radius: number, color: number, opacity: number, strokeWidth?: number) => void

function bake(extent: number, draw: (circle: Painter) => void) {
  const resolution = 2
  const canvas = document.createElement('canvas')
  const size = Math.ceil(extent * 2 * resolution)
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  context.translate(size / 2, size / 2)
  context.scale(resolution, resolution)
  draw((radius, color, opacity, strokeWidth) => {
    const css = `#${color.toString(16).padStart(6, '0')}`
    context.globalAlpha = opacity
    context.beginPath()
    context.arc(0, 0, radius, 0, Math.PI * 2)
    if (strokeWidth) {
      context.strokeStyle = css
      context.lineWidth = strokeWidth
      context.stroke()
    } else {
      context.fillStyle = css
      context.fill()
    }
  })
  return new Texture({ source: new CanvasSource({ resource: canvas, resolution }) })
}

function byColorAndRadius<T>(create: (color: number, radius: number) => T) {
  const colors = new Map<number, Map<number, T>>()
  return (color: number, radius: number) => {
    let radii = colors.get(color)
    if (!radii) { radii = new Map(); colors.set(color, radii) }
    let value = radii.get(radius)
    if (!value) { value = create(color, radius); radii.set(radius, value) }
    return value
  }
}

export function createBattleSprites() {
  const particles = spritePool()
  const enemies = spritePool()
  const bullets = spritePool()
  const pools = [particles, enemies, bullets]
  // 动态属性只更新位置和透明度，圆形图案按颜色与半径生成一次。
  const dot = bake(3, circle => circle(2, 0x5cecff, 1))
  const enemyTextures = byColorAndRadius((color, r) => ({
    glow: bake(r * 2.5 + 2, circle => {
      circle(r * 2.5, color, .025)
      circle(r * 1.7, color, .07)
      circle(r + 2.5, color, .7, 1.2)
    }),
    core: bake(r + 1, circle => {
      circle(r * .7, color, .65)
      circle(r * .3, 0xffffff, .9)
    }),
  }))
  const bulletTexture = byColorAndRadius((color, r) => bake(r + 5, circle => {
    circle(r + 4, ENEMY_BULLET_GLOW, .22)
    circle(r + 1, ENEMY_BULLET_GLOW, .8, 3)
    circle(r, color, .95)
  }))

  return {
    particleLayer: particles.layer,
    enemyLayer: enemies.layer,
    bulletLayer: bullets.layer,
    begin() { for (const pool of pools) pool.begin() },
    end() { for (const pool of pools) pool.end() },
    particle(x: number, y: number, radius: number) { particles.put(dot, x, y, .55, radius / 2) },
    enemy(x: number, y: number, radius: number, color: number, alpha: number, pulse: number) {
      const { glow, core } = enemyTextures(color, radius)
      enemies.put(glow, x, y, alpha * pulse)
      enemies.put(core, x, y, alpha)
    },
    bullet(x: number, y: number, radius: number, color: number) {
      bullets.put(bulletTexture(color, radius), x, y, 1)
    },
  }
}
