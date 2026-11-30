/** 成长与波次：时间秒、距离逻辑像素、速度逻辑像素/秒。 */
export const PROGRESSION_CONFIG = {
  xp: { base: 60, perLevel: 15, quadratic: 1.5 },
  candidates: 3, systemWeightBonus: 0.2, rerolls: 3,
  openingCalm: 15, initialSpawnIn: 0.4,
  peakTimes: [60, 123, 186, 249, 312], peakDuration: 3,
  spawn: { minimumInterval: 0.2, baseInterval: 0.5, perLevelReduction: 0.04, openingInterval: 0.9,
    crowdedCount: 100, crowdedInterval: 1.5, saturatedCount: 140, saturatedInterval: 3,
    peakInterval: 0.08, normalBatch: 1, peakBatch: 4,
    normalExtraChance: 0.3, peakExtraChance: 0.8, peakBlueSquares: 8,
    hunterLevel: 2, greenLevel: 3, blueLevel: 6, pinkLevel: 10 },
  pickup: { radius: 8, minimumSpawnDistance: 200, spawnAttempts: 32, approachSpeed: 50, fleeDistance: 130, fleeSpeed: 150,
    fleeSmoothing: 4, approachSmoothing: 3, healFraction: 0.2, choiceDelay: 0.35 },
  shockwave: { limit: 32, initialRadius: 10, radius: 280, speed: 320, clearRadiusFraction: 0.9, knockback: 350, additionalKnockback: 150, hitFor: 0.15 },
}
