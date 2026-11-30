import { describe, expect, it } from 'vitest'
import { pointInPolygon, segmentCircleHit, simplifyPath } from '../src/geometry'

describe('轨迹几何', () => {
  it('简化近似直线并保留两端', () => {
    expect(simplifyPath([{ x: 0, y: 0 }, { x: 5, y: 0.2 }, { x: 10, y: 0 }], 0.5)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ])
  })

  it('判断点是否位于闭环多边形内', () => {
    const square = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]
    expect(pointInPolygon({ x: 50, y: 50 }, square)).toBe(true)
    expect(pointInPolygon({ x: 150, y: 50 }, square)).toBe(false)
  })

  it('扫掠线段穿过圆形时命中', () => {
    expect(segmentCircleHit({ x: 0, y: 50 }, { x: 100, y: 50 }, { x: 50, y: 50 }, 8)).toBe(true)
    expect(segmentCircleHit({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 50, y: 50 }, 8)).toBe(false)
  })
})
