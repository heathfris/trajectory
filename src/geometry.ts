export type Point = { x: number; y: number }

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function distanceToSegment(point: Point, start: Point, end: Point) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const lengthSquared = dx * dx + dy * dy
  if (!lengthSquared) return distance(point, start)
  const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
  return distance(point, { x: start.x + dx * t, y: start.y + dy * t })
}

export function simplifyPath(points: Point[], tolerance = 4): Point[] {
  if (points.length <= 2) return points.slice()
  let index = 0
  let furthest = 0
  for (let i = 1; i < points.length - 1; i++) {
    const gap = distanceToSegment(points[i], points[0], points[points.length - 1])
    if (gap > furthest) {
      index = i
      furthest = gap
    }
  }
  if (furthest <= tolerance) return [points[0], points[points.length - 1]]
  const left = simplifyPath(points.slice(0, index + 1), tolerance)
  const right = simplifyPath(points.slice(index), tolerance)
  return left.slice(0, -1).concat(right)
}

export function polygonArea(points: Point[]) {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length]
    area += points[i].x * next.y - next.x * points[i].y
  }
  return Math.abs(area) / 2
}

export function pointInPolygon(point: Point, polygon: Point[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if ((a.y > point.y) !== (b.y > point.y) && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export const segmentCircleHit = (start: Point, end: Point, center: Point, radius: number) =>
  distanceToSegment(center, start, end) <= radius
