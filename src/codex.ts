import { REAPER_CONFIG as reaper } from './config/boss'
import { ENEMY_CONFIG as enemy, ENEMY_CONTACT_DAMAGE, ENEMY_NAMES, ENEMY_STATS } from './config/enemies'
import { PROGRESSION_CONFIG as progression } from './config/progression'
import { ABILITY_DEFINITIONS } from './config/skills'
import type { EnemyKind } from './data'

type Entry = {
  name: string
  accent: string
  shape: string
  meta: string
  detail: string
  moves?: string[]
}
type Category = 'skills' | 'enemies' | 'boss'

const systems = {
  lightning: { name: '雷电', accent: '#f6d88a', shape: 'diamond' },
  fire: { name: '火焰', accent: '#fca180', shape: 'triangle' },
  ice: { name: '寒冰', accent: '#a6d8ff', shape: 'hexagon' },
  voodoo: { name: '巫毒', accent: '#93d1ab', shape: 'circle' },
}
const abilityNames = new Map(ABILITY_DEFINITIONS.map(ability => [ability.id, ability.name]))
const automatic = new Set(['storm_core', 'fire_spark', 'ice_flower', 'voodoo'])
const skills: Entry[] = ABILITY_DEFINITIONS.map(ability => {
  const system = systems[ability.system]
  const kind = ability.group === 'active' ? '主动' : (automatic.has(ability.id) ? '自动' : '被动')
  const prerequisite = ability.minimumLightningPassives
    ? `需 ${ability.minimumLightningPassives} 项雷电被动`
    : ability.requires?.map(id => abilityNames.get(id)).join('、')
  return {
    name: ability.name,
    accent: system.accent,
    shape: system.shape,
    meta: [system.name, kind, prerequisite && (ability.minimumLightningPassives ? prerequisite : `需 ${prerequisite}`)].filter(Boolean).join(' · '),
    detail: ability.detail,
  }
})

const enemyEntries: Record<EnemyKind, Omit<Entry, 'name' | 'meta'> & { level: number }> = {
  WANDERER: { level: 1, accent: '#7bd8f3', shape: 'circle', detail: '在场内游荡，靠近时造成接触伤害。' },
  HUNTER: { level: progression.spawn.hunterLevel, accent: '#e7a2bb', shape: 'circle', detail: '直接追向玩家，适合引到一起后用闭环击杀。' },
  GREEN: { level: progression.spawn.greenLevel, accent: '#90c99b', shape: 'circle', detail: `游走时定期瞄准并射击，弹丸造成 ${enemy.bullet.damage} 点伤害。` },
  BLUE_SQUARE: { level: progression.spawn.blueLevel, accent: '#83b2fc', shape: 'diamond', detail: '带蓝色残影快速直追，也会成群出现在兽潮里。' },
  PINK_SQUARE: { level: progression.spawn.pinkLevel, accent: '#eeaacd', shape: 'diamond', detail: `在场内靠近玩家后吟唱 ${enemy.pink.chant} 秒，随后造成 ${enemy.pink.damage} 点不可闪避伤害。` },
  SWARMER: { level: enemy.swarm.level, accent: '#efd885', shape: 'circle', detail: `${enemy.swarm.groupMin}–${enemy.swarm.groupMax} 只成群绕行，随后锁定当时的位置冲刺，冲刺接触伤害 ${enemy.swarm.dashDamage} 点。` },
  BRUTE: { level: enemy.statue.level, accent: '#c2c8d4', shape: 'hexagon', detail: `缓慢追击，每秒恢复 ${enemy.statue.regen} 生命，每 ${enemy.statue.interval} 秒投出 ${enemy.statue.rockDamage} 伤害的岩石。` },
  WRAITH: { level: enemy.wraith.level, accent: '#f0e6d5', shape: 'octagon', detail: `隐身移动后现形，放出两颗乳白色追踪弹，每颗伤害 ${enemy.wraith.shotDamage} 点。` },
}
const enemies: Entry[] = (Object.keys(ENEMY_NAMES) as EnemyKind[]).map(kind => {
  const { level, ...entry } = enemyEntries[kind]
  const stats = ENEMY_STATS[kind]
  return {
    ...entry,
    name: ENEMY_NAMES[kind],
    meta: `${level} 级出现 · ${stats.hp} 生命 · ${ENEMY_CONTACT_DAMAGE[kind]} 接触伤害 · ${stats.xp} 经验`,
  }
})

const boss: Entry[] = [{
  name: '死神',
  accent: '#c8b4ff',
  shape: 'blade',
  meta: `开战 ${reaper.arrival / 60} 分钟后登场 · 两阶段`,
  detail: `第一阶段 ${reaper.phaseOne.hp.toLocaleString('zh-CN')} 生命，第二阶段 ${reaper.phaseTwo.hp.toLocaleString('zh-CN')} 生命。出招后的破绽可用直接攻击触发，一阶段额外伤害 ${reaper.phaseOne.openingFraction * 100}%、二阶段 ${reaper.phaseTwo.openingFraction * 100}%。`,
  moves: [
    `镰斩 · 红色扇形预警，一阶段 ${reaper.scythe.damage[0]} 伤害，二阶段分为两道。`,
    `扇弹 · 一阶段 ${reaper.volley.count[0]} 发，二阶段错开打出 ${reaper.volley.rounds[1]} 轮、每轮 ${reaper.volley.count[1]} 发。`,
    '冲锋 · 沿预警走廊突进，二阶段增加回冲。',
    `印记 · 在玩家附近布置爆点，二阶段余烬持续 ${reaper.sigils.emberFor} 秒。`,
  ],
}]
const entries: Record<Category, Entry[]> = { skills, enemies, boss }

function card(entry: Entry) {
  const article = document.createElement('article')
  article.className = 'codex-entry'
  article.style.setProperty('--accent', entry.accent)
  const header = document.createElement('header')
  const mark = document.createElement('span')
  mark.className = 'codex-mark'
  mark.dataset.shape = entry.shape
  mark.setAttribute('aria-hidden', 'true')
  const heading = document.createElement('h2')
  heading.textContent = entry.name
  header.append(mark, heading)
  const meta = document.createElement('p')
  meta.className = 'codex-meta'
  meta.textContent = entry.meta
  const detail = document.createElement('p')
  detail.textContent = entry.detail
  article.append(header, meta, detail)
  if (entry.moves) {
    const list = document.createElement('ul')
    for (const move of entry.moves) {
      const item = document.createElement('li')
      item.textContent = move
      list.appendChild(item)
    }
    article.appendChild(list)
  }
  return article
}

export function bindCodex(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>('.codex-grid')!
  const tabs = root.querySelectorAll<HTMLButtonElement>('button[data-category]')
  const select = (category: Category) => {
    if (list.dataset.category === category) return
    list.dataset.category = category
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.category === category))
    list.replaceChildren(...entries[category].map(card))
    list.scrollTop = 0
  }
  for (const tab of tabs) {
    const category = tab.dataset.category as Category
    tab.querySelector('span')!.textContent = String(entries[category].length)
    tab.addEventListener('click', () => select(category))
  }
  select('skills')
}
