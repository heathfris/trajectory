import { describe, expect, it } from 'vitest'
import { getEnemyBulletPalette } from '../src/bulletVisuals'

describe('敌方弹幕颜色', () => {
  it('普通敌方弹幕使用红色弹芯和红色外光', () => {
    expect(getEnemyBulletPalette()).toEqual({ core: 0xff4f64, glow: 0xff4f64 })
  })

  it('属性弹可以使用属性色弹芯，但始终保留红色外光', () => {
    const palette = getEnemyBulletPalette('ice')
    expect(palette.core).toBe(0x8cecff)
    expect(palette.glow).toBe(0xff4f64)
  })
})
