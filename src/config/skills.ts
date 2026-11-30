import type { AbilityId, ActiveId, ActiveSkill } from '../data'
import { PROGRESSION_CONFIG } from './progression'

/** 技能参数：伤害点数、时间秒、距离逻辑像素；概率0–1，倍率1.2即120%。 */
export const SKILL_CONFIG = {
  lightning: { interval: 1, damage: 8, chains: 2, range: 300, chainRange: 250, extraStrikes: 1, overloadMultiplier: 1.2, overloadChains: 3,
    redChance: 0.1, redMultiplier: 1.5, redTargets: 6, paralysisChance: 0.8, paralysisFor: 0.7 },
  worm: { hasteFor: 8, hasteMultiplier: 0.1, damageMultiplier: 0.3, stormFor: 15, stormInterval: 0.35, stormDamageMultiplier: 1, stormBranches: 3, stormChainTargets: 3 },
  dragon: { range: 450, leash: 600, speed: 650, turnSpeed: 9, passFor: .25, collisionRadius: 10, collisionDamage: 20, followRadius: 80, segments: 14, spacing: 11 },
  fireball: { damage: 18, interval: 1.2, range: 500, speed: 400, life: 7, collisionRadius: 7, limit: 128, boundaryMargin: 30,
    splitAngles: [-0.3, 0, 0.3], strongMultiplier: 1.2 },
  greatFireball: { normalAttacks: 3, damageMultiplier: 1.2, speedMultiplier: 1.5, collisionRadius: 16 },
  iceFlower: { interval: 3, maxCrystals: 3, damageMultiplier: 0.5 },
  iceShards: { range: 140, angle: Math.PI * 40 / 180, damage: 17, enhancedAngle: Math.PI * 80 / 180, enhancedDamage: 26, waveRadius: PROGRESSION_CONFIG.shockwave.radius / 2, waveKnockback: 350 },
  iceField: { radius: 180, duration: 10, enemySpeedMultiplier: 0.8, bulletSpeedMultiplier: 0.7, freezeEnemyFor: 7, freezeEliteFor: 3, chilledFor: 5 },
  voodoo: { interval: 1, initialDamage: 4, tickDamage: 3, enhancedTickDamage: 4, maxHpFraction: 0.01, tickInterval: 1,
    duration: 5, maxLayers: 3, breakthroughLayers: 5, slowPerLayer: 0.1, healingSlowPerLayer: 0.15, slowMaxLayers: 3,
    range: 500, speed: 320, turnSpeed: 6, collisionRadius: 6, life: 4, limit: 96, splitAngles: [-0.6, 0, 0.6], splitTrackingDelay: 0.22, deathRadius: 55, deathDamage: 10 },
  poisonBurst: { radius: 220, enhancedRadius: 360, damage: 14, enhancedDamage: 22, maxHpFraction: 0.05, enhancedMaxHpFraction: 0.09, bossFractionMultiplier: 0.5, transferRange: 300 },
  plague: { radius: 80, contactFor: 3, sampleInterval: 0.2 },
  healing: { chance: 0.05, fraction: 0.1, life: 20, radius: 14, limit: 32 },
  burn: { duration: 3, interval: 1, damageFraction: 0.2 },
  strongBurn: { duration: 7, interval: 0.7, maxHpFraction: 0.02, fireDamageFraction: 0.05 },
  meteor: { range: 500, radius: 180, damageMultiplier: 3, fallFor: 0.6, fieldFor: 1, limit: 16 },
  chant: { readyFor: 6, genericMultiplier: 1.2, hintLetters: 3 }, activeSlots: 4,
}
export const ACTIVE_SKILLS: Record<ActiveId, ActiveSkill> = {
  white_worm: { id: 'white_worm', name: '迅雷', chant: 'thor', cooldown: 10 },
  sky_fire: { id: 'sky_fire', name: '天火', chant: 'burn', cooldown: 3 },
  zero_field: { id: 'zero_field', name: '冰域', chant: 'asd', cooldown: 8 },
  poison_burst: { id: 'poison_burst', name: '毒爆', chant: 'veno', cooldown: 3 },
}
export type AbilityDefinition = {
  id: AbilityId; name: string; detail: string; group: 'lightning' | 'common' | 'trail' | 'active'; system: 'lightning' | 'fire' | 'ice' | 'voodoo'
  requires?: AbilityId[]
  /** 至少拥有被动池中的多少项，含基础雷击。 */
  minimumLightningPassives?: number
}
export const LIGHTNING_PASSIVES: AbilityId[] = ['storm_core', 'extra_strike', 'overload', 'red_lightning']
/** 当前候选池的唯一入口；删除一行即可将该能力移出升级候选池。 */
const S = SKILL_CONFIG
export const ABILITY_DEFINITIONS: AbilityDefinition[] = [
  { id: 'storm_core', name: '雷击', group: 'lightning', system: 'lightning',
    detail: `每${S.lightning.interval}秒落雷，造成${S.lightning.damage}伤害，再跳向${S.lightning.chains}个敌人。` },
  { id: 'extra_strike', name: '双雷', group: 'lightning', system: 'lightning', requires: ['storm_core'],
    detail: `每轮多落${S.lightning.extraStrikes}道雷，优先打不同敌人。` },
  { id: 'overload', name: '过载', group: 'lightning', system: 'lightning', requires: ['storm_core'],
    detail: `雷击伤害×${S.lightning.overloadMultiplier}，每道最多命中${S.lightning.overloadChains + 1}个敌人。` },
  { id: 'red_lightning', name: '红雷', group: 'lightning', system: 'lightning', requires: ['storm_core'],
    detail: `每轮${S.lightning.redChance * 100}%几率改用红雷，伤害×${S.lightning.redMultiplier}，最多命中${S.lightning.redTargets}个敌人。每次命中有${S.lightning.paralysisChance * 100}%几率麻痹${S.lightning.paralysisFor}秒。` },
  { id: 'white_worm', name: ACTIVE_SKILLS.white_worm.name, group: 'active', system: 'lightning', minimumLightningPassives: 3,
    detail: `施放时使雷击加快到${1 / S.worm.hasteMultiplier}倍，每击${S.worm.damageMultiplier * 100}%伤害，持续${S.worm.hasteFor}秒。吟唱 ${ACTIVE_SKILLS.white_worm.chant} 可召唤雷龙追击${S.worm.stormFor}秒。共用 ${ACTIVE_SKILLS.white_worm.cooldown} 秒冷却。` },
  { id: 'fire_spark', name: '火球', group: 'common', system: 'fire',
    detail: `每${S.fireball.interval}秒发射火球，命中造成${S.fireball.damage}伤害。` },
  { id: 'split_fireball', name: '三重火球', group: 'common', system: 'fire', requires: ['fire_spark'],
    detail: `每轮向${S.fireball.splitAngles.length}个方向各发一颗火球。` },
  { id: 'strong_flame', name: '灼烧', group: 'common', system: 'fire', requires: ['fire_spark'],
    detail: `火球伤害×${S.fireball.strongMultiplier}。命中后灼烧${S.burn.duration}秒，每秒造成${S.burn.damageFraction * 100}%火球伤害。` },
  { id: 'sky_fire', name: ACTIVE_SKILLS.sky_fire.name, group: 'active', system: 'fire', requires: ['fire_spark'],
    detail: `召来陨火，范围内造成${S.meteor.damageMultiplier}倍火球伤害。吟唱 ${ACTIVE_SKILLS.sky_fire.chant} 可点燃全场，强灼烧持续${S.strongBurn.duration}秒。共用 ${ACTIVE_SKILLS.sky_fire.cooldown} 秒冷却。` },
  { id: 'great_fireball', name: '穿透火球', group: 'common', system: 'fire', requires: ['fire_spark'],
    detail: `每${S.greatFireball.normalAttacks + 1}轮发射一次穿透火球，伤害×${S.greatFireball.damageMultiplier}，速度×${S.greatFireball.speedMultiplier}。` },
  { id: 'ice_flower', name: '冰盾', group: 'common', system: 'ice',
    detail: `每${S.iceFlower.interval}秒生成一颗冰晶，最多存${S.iceFlower.maxCrystals}颗。受击耗一颗，减伤${Math.round((1 - S.iceFlower.damageMultiplier) * 100)}%。` },
  { id: 'ice_shards', name: '碎冰', group: 'common', system: 'ice', requires: ['ice_flower'],
    detail: `冰晶破裂时向附近敌人喷出冰片，扇形内造成${S.iceShards.damage}伤害。` },
  { id: 'enhanced_ice_shards', name: '冰波', group: 'common', system: 'ice', requires: ['ice_flower'],
    detail: `冰晶破裂时发出冰波，击退敌人并清除普通弹丸。冰片扇形变宽，伤害变为${S.iceShards.enhancedDamage}。` },
  { id: 'zero_field', name: ACTIVE_SKILLS.zero_field.name, group: 'active', system: 'ice', requires: ['ice_flower'],
    detail: `冰域跟随你${S.iceField.duration}秒，减速敌人与弹丸。吟唱 ${ACTIVE_SKILLS.zero_field.chant} 可清除全屏弹丸，小怪冻结${S.iceField.freezeEnemyFor}秒、精英${S.iceField.freezeEliteFor}秒。共用 ${ACTIVE_SKILLS.zero_field.cooldown} 秒冷却。` },
  { id: 'voodoo', name: '巫毒', group: 'common', system: 'voodoo',
    detail: `每${S.voodoo.interval}秒发射追踪毒弹，叠加中毒和减速，持续${S.voodoo.duration}秒，最多${S.voodoo.maxLayers}层。每层每秒造成${S.voodoo.tickDamage}伤害，另扣${S.voodoo.maxHpFraction * 100}%目标最大生命，首领免疫后者。` },
  { id: 'voodoo_enhanced', name: '散毒', group: 'common', system: 'voodoo', requires: ['voodoo'],
    detail: `每轮发射${S.voodoo.splitAngles.length}枚追踪毒弹。固定毒伤升至每层每秒${S.voodoo.enhancedTickDamage}点。中毒敌人死亡时爆炸，造成${S.voodoo.deathDamage}伤害。` },
  { id: 'voodoo_healing', name: '治疗', group: 'common', system: 'voodoo', requires: ['voodoo'],
    detail: `击杀有${S.healing.chance * 100}%几率掉落爱心，拾取回复${S.healing.fraction * 100}%最大生命。每层中毒的减速升到${S.voodoo.healingSlowPerLayer * 100}%。` },
  { id: 'poison_breakthrough', name: '叠毒', group: 'common', system: 'voodoo', requires: ['voodoo'],
    detail: `中毒上限升至${S.voodoo.breakthroughLayers}层，毒伤随层数提高。减速最多叠${S.voodoo.slowMaxLayers}层。` },
  { id: 'plague', name: '瘟疫', group: 'common', system: 'voodoo', requires: ['voodoo'],
    detail: `敌人贴近中毒层数更高的同伴${S.plague.contactFor}秒，叠一层毒并刷新双方的中毒时间。` },
  { id: 'poison_burst', name: ACTIVE_SKILLS.poison_burst.name, group: 'active', system: 'voodoo', requires: ['voodoo'],
    detail: `对周围敌人造成随毒层提高的伤害，清空毒层。吟唱 ${ACTIVE_SKILLS.poison_burst.chant} 后范围更大、伤害更高，只减一层，击杀中毒敌人会传毒。共用 ${ACTIVE_SKILLS.poison_burst.cooldown} 秒冷却。` },
]
