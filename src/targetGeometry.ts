import type { Enemy, Elite, ReaperBoss } from './data'
import { distanceToSegment, pointInPolygon, segmentCircleHit, type Point } from './geometry'

type Target = Enemy | Elite | ReaperBoss

export function segmentGap(a: Point, b: Point, c: Point, d: Point) {
  const cross = (u: Point, v: Point, w: Point) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x)
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b))
}

export function targetPoint(target: Target, _origin: Point): Point { return target }

export function targetHit(a: Point, b: Point, target: Target, padding: number) {
  return segmentCircleHit(a, b, target, target.radius + padding)
}

export function targetInPolygon(target: Target, points: Point[]) {
  return pointInPolygon(target, points)
}
