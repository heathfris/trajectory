/** 演出独立于碰撞和伤害；颜色为0xRRGGBB，时间秒，尺寸逻辑像素。 */
export const VISUAL_CONFIG = {
  budgets: { effects: 256, damageNumbers: 256, bolts: 256, pulses: 256 },
  lightning: { color: 0xffe16a, width: 1.8, redColor: 0xff3344, redWidth: 2.8, life: 0.16, segmentLength: 35, maxSegments: 12, jitter: 22 },
  worm: { color: 0x4daaff, width: 3, orbitRadius: 25, orbitWidth: 1 },
  bulletClear: { life: 0.22 },
  fireball: { coreRadius: 7, glowRadius: 16, trailLength: 34, trailSegments: 6, emberCount: 3 },
  stars: { count: 155, constellationCount: 6, alpha: 0.42, lineAlpha: 0.20, updateInterval: 0.1, rotationSpeed: 0.003, drift: 8, meteorInterval: 11, meteorFor: 1.3 },
  damage: { duration: 0.18, color: 0xff405a, arcRadians: 1.2, width: 1.5, weakAlpha: 0.32 },
  feedback: { targetHitFor: 0.12, hitLife: 0.18, killLife: 0.32, numberLife: 0.65, playerNumberLife: 0.8 },
  numbers: { fontSize: 12, fire: 0xff7028, lightning: 0xfff1b3, player: 0x9b2437, ice: 0xc5efff, poison: 0x75c882, transitionFor: 0.28 },
  greatFireball: { scale: 2.4 },
  ice: { color: 0xc5efff, crystalRadius: 5, orbitRadius: 25 },
  iceTrail: { life: 0.35, interval: 0.08, limit: 128 },
  poison: { color: 0x215b37, edge: 0x66b87e, tintPerLayer: 0.06, burstFor: 0.4, transferFor: 0.35 },
  meteor: { pulseLife: 0.4 },
}
