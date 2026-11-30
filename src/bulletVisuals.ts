import type { BulletElement } from './data'

export const ENEMY_BULLET_GLOW = 0xff4f64

const ELEMENT_CORES: Record<BulletElement, number> = {
  lightning: 0x62d9ff,
  ice: 0x8cecff,
  fire: 0xffa347,
  rock: 0x9aa3ae,
  wraith: 0xf3ebdc,
  reaper: 0xd3b5ff,
}

export function getEnemyBulletPalette(element?: BulletElement) {
  return { core: element ? ELEMENT_CORES[element] : ENEMY_BULLET_GLOW, glow: ENEMY_BULLET_GLOW }
}
