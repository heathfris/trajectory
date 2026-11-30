export { ACTIVE_SKILLS } from './config/skills'
export { BASE_STATS, BASE_TRAIL } from './config/player'
export { ENEMY_STATS } from './config/enemies'
import type { Point } from './geometry'

export const WORLD_WIDTH = 1920
export const WORLD_HEIGHT = 1080
export const MAX_ENEMIES = 500
export const MAX_BULLETS = 800

export type EnemyKind = 'WANDERER' | 'HUNTER' | 'GREEN' | 'SWARMER' | 'BRUTE' | 'BLUE_SQUARE' | 'PINK_SQUARE' | 'WRAITH'
export type BulletElement = 'lightning' | 'ice' | 'fire' | 'rock' | 'wraith' | 'reaper'
export type SpawnSide = 'left' | 'right' | 'top' | 'bottom'

export type AbilityId = 'storm_core' | 'extra_strike' | 'overload' | 'red_lightning' | 'white_worm' | 'fire_spark' | 'split_fireball' | 'strong_flame' | 'sky_fire' | 'great_fireball' | 'ice_flower' | 'ice_shards' | 'enhanced_ice_shards' | 'zero_field' | 'voodoo' | 'voodoo_enhanced' | 'voodoo_healing' | 'poison_breakthrough' | 'plague' | 'poison_burst'
export type ActiveId = 'white_worm' | 'sky_fire' | 'zero_field' | 'poison_burst'

export type ActiveSkill = {
  id: ActiveId
  name: string
  /** 专属咒文，用于吟唱前缀匹配 */
  chant: string
  /** 普通与吟唱强化共用的冷却，单位秒 */
  cooldown: number
}



export type StatusEffects = { frozenFor?: number; chilledFor?: number; paralysisFor?: number; burnFor?: number; burnIn?: number; strongBurnFor?: number; strongBurnIn?: number; hitFor?: number; knockX?: number; knockY?: number; iceTrailIn?: number; poisonLayers?: number; poisonFor?: number; poisonTickIn?: number; plagueExposureFor?: number }
export type UpgradePickup = Point & { vx: number; vy: number; age: number; alive: boolean }
export type DamageNumber = Point & { value: number; color: number; healing?: boolean; fromColor?: number; maxLife?: number; life: number; alive: boolean }
export type Fireball = Point & { vx: number; vy: number; life: number; damage: number; great?: boolean; hitIds?: number[]; alive: boolean }
export type Meteor = Point & { fallFor: number; enhanced: boolean; alive: boolean }
export type PoisonShot = Point & { vx: number; vy: number; targetId: number; trackingIn?: number; life: number; alive: boolean }
export type HealPickup = Point & { age: number; life: number; alive: boolean }
export type LightningDragon = Point & { angle: number; age: number; body: Point[]; passFor: number; lastTargetId: number | null; touchingIds: number[] }
export type SkillState = { fireAttacks: number; crystals: number; crystalIn: number; iceFieldFor: number; fireIn: number; hasteFor: number; stormFor: number; stormIn: number; dragon: LightningDragon | null; hasteDamageMultiplier: number; fieldFor: number; fireballs: Fireball[]; meteors: Meteor[]; voodooIn: number; plagueIn: number; poisonShots: PoisonShot[]; poisonExplosions: Point[] }

// 吟唱状态：把输入的字母与已拥有咒文做前缀匹配。
export type ChantState = {
  /** 当前已输入的前缀 */
  typed: string
  /** 前缀完整匹配到的技能 */
  matched: ActiveId | null
  /** 输入或就绪剩余时间 */
  readyFor: number
}

export type Player = Point & {
  previous: Point
  radius: number
  hp: number
  maxHp: number
  invulnerableFor: number
}

export type Enemy = Point & StatusEffects & {
  id: number
  kind: EnemyKind
  radius: number
  hp: number
  maxHp: number
  vx: number
  vy: number
  turnIn: number
  attackIn: number
  outsideFor: number
  slowFor?: number
  markedFor?: number
  chantFor?: number
  history?: Point[]
  moveSpeed?: number
  swarmPhase?: 'orbit' | 'dash'
  swarmFor?: number
  orbitAngle?: number
  wraith?: { phase: 'stalk' | 'veil' | 'aim'; timeLeft: number; angle: number }
  alive: boolean
}

export type ElitePhase = 'telegraph' | 'dash' | 'recover'
export type Elite = Point & StatusEffects & {
  id: number
  radius: number
  hp: number
  maxHp: number
  vx: number
  vy: number
  phase: ElitePhase
  phaseIn: number
  peakIndex: number
  charges: number
  alive: boolean
}

export type Bullet = Point & {
  iceTrailIn?: number
  damage?: number
  vx: number
  vy: number
  radius: number
  kind?: 'normal' | 'core'
  element?: BulletElement
  wraithFlight?: { side: -1 | 1; age: number; straight?: boolean; trail: Point[] }
  warningFor: number
  life: number
  alive: boolean
}

export type ReaperAttack = 'scythe' | 'volley' | 'dash' | 'sigils'
export type ReaperArea =
  | { shape: 'crescent'; points: Point[] }
  | { shape: 'line'; start: Point; end: Point; width: number }
  | { shape: 'circle'; center: Point; radius: number }
type ReaperEmber = Extract<ReaperArea, { shape: 'circle' }>
export type ReaperBoss = Point & StatusEffects & {
  bossKind: 'reaper'
  id: number
  radius: number
  hp: number
  maxHp: number
  alive: boolean
  phase: 1 | 2
  mode: 'idle' | 'transform' | 'warning' | 'strike' | 'recover' | 'dying'
  attack: ReaperAttack | null
  timer: number
  duration: number
  attackIndex: number
  age: number
  aim: number
  damage: number
  hitPlayer: boolean
  opening: boolean
  volleyFired: number
  areas: ReaperArea[]
  embers: ReaperEmber[]
  embersFor: number
}

export type Tutorial =
  | { step: 'trail'; target: Enemy }
  | { step: 'pickup' | 'normal' | 'chant' | 'complete' }

export type TrailPoint = Point & { life: number }

export type TrailFeedback = 'slow' | 'small' | 'large' | 'sparse' | 'open' | 'empty' | 'success'

export type TrailState = {
  history: (Point & { at: number })[]
  time: number
  feedback: { kind: TrailFeedback; until: number } | null
  shownFeedback: Set<Exclude<TrailFeedback, 'success'>>
  points: TrailPoint[]
}

export type CombatEffect = Point & {
  kind: 'hit' | 'kill' | 'damage' | 'ice-break' | 'ice-shards' | 'ice-trail' | 'poison-burst' | 'poison-transfer' | 'bullet-clear'
  color?: number
  angle?: number
  spread?: number
  radius?: number
  life: number
  maxLife: number
  alive: boolean
}

export type Bolt = {
  color?: number
  width?: number
  points: number[]
  life: number
  maxLife: number
  alive: boolean
}

// 审判雷枪：普通版自动命中附近生命值最高的敌人；吟唱版从天上贯穿整条纵列。
export type Spear = {
  x: number
  y: number
  vertical: boolean
  life: number
  maxLife: number
  alive: boolean
}

export type Pulse = Point & { color?: number; radius: number; life: number; maxLife: number; alive: boolean }
export type PerformanceParticle = Point & { vx: number; vy: number; radius: number }
export type PerformanceReport = { durationSeconds: number; averageFps: number; slowFramePercent: number; frames: number }

export type CombatStats = {
  lightningInterval: number
  lightningDamage: number
  lightningChains: number
  chainRange: number
  lightningTargets: number
  firstHitMultiplier: number
  chainGrowth: number
  lightningCritChance: number
  splashDamage: number
  periodicStorm: boolean
  killHealChance: number
  xpMultiplier: number
  invulnerableFor: number
  dodgeChance: number
}



export type TrailStats = { life: number; maxPoints: number; closeDistance: number; damage: number; lightningDamage: number }


export type GameState = {
  boss: ReaperBoss | null
  bossSpawned: boolean
  bossDefeated: boolean
  skills: SkillState
  healPickups: HealPickup[]
  pickups: UpgradePickup[]
  damageNumbers: DamageNumber[]
  upgradeDelay: number
  shockwaves: (Point & { radius: number; affected: number[]; alive: boolean })[]
  time: number
  initialSeed: number
  paused: boolean
  gameOver: boolean
  godMode: boolean
  noCooldown: boolean
  forceEnhanced: boolean
  damageFlashFor: number
  damageDirection: number | null
  player: Player
  pointer: Point
  tutorial: Tutorial | null
  trail: TrailState
  enemies: Enemy[]
  elites: Elite[]
  runResult: 'victory' | 'defeat' | null
  bullets: Bullet[]
  effects: CombatEffect[]
  bolts: Bolt[]
  spears: Spear[]
  pulses: Pulse[]
  shieldCharges: number
  lightningVolleys: number
  kills: number
  spawnIn: number
  nextPeakIndex: number
  pendingPeakSpawns: number[]
  performanceScene: boolean
  performanceElapsed: number
  performanceRestoreGodMode: boolean
  performanceParticles: PerformanceParticle[]
  performanceReport: PerformanceReport | null
  nextId: number
  randomState: number
  level: number
  xp: number
  xpToNext: number
  owned: AbilityId[]
  stats: CombatStats
  trailStats: TrailStats
  candidates: AbilityId[]
  rerolls: number
  pendingLevelUps: number
  awaitingUpgrade: boolean
  lightningIn: number
  /** 已拥有的主动技能，按获得顺序占用键位 1–4 */
  actives: ActiveId[]
  activeCooldowns: Partial<Record<ActiveId, number>>
  chant: ChantState
}
