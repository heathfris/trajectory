import { describe, expect, it } from 'vitest'
import { createGame, updateGame } from '../src/state'
import { castActive, updateActives } from '../src/actives'
import { ACTIVE_SKILLS } from '../src/config/skills'
import { grantDebugAbility, removeDebugAbility } from '../src/debug'
import { updateSkills } from '../src/skills'
import type { Enemy } from '../src/data'
const enemy = (id: number, x: number): Enemy => ({id, kind:'WANDERER', x, y:540, radius:5, hp:1000, maxHp:1000, vx:0,vy:0,turnIn:99,attackIn:99,outsideFor:0,alive:true})
const arena = () => { const g=createGame(1); grantDebugAbility(g,'storm_core');grantDebugAbility(g,'white_worm');g.forceEnhanced=true;g.spawnIn=Infinity;return g }
describe('强化小白虫召唤雷龙', () => {
  it('召唤一条有长度的雷龙，追击范围内敌人并从龙头放电', () => {
    const g=arena();g.enemies=[enemy(1,1300)];castActive(g,'white_worm')
    expect(g.skills.dragon?.body.length).toBe(14);expect(g.activeCooldowns.white_worm).toBe(ACTIVE_SKILLS.white_worm.cooldown)
    const start=g.skills.dragon!.x
    for(let i=0;i<12;i++)updateSkills(g,.05)
    expect(g.skills.dragon!.x).toBeGreaterThan(start+100)
    expect(g.enemies[0].hp).toBeLessThan(1000)
    expect(g.bolts.every(b=>b.points[1]>=0)).toBe(true)
  })
  it('无敌人时跟随玩家；远处敌人不追，快速移位后回到玩家附近', () => {
    const g=arena();g.enemies=[enemy(1,1850)];castActive(g,'white_worm');g.player.x=200
    for(let i=0;i<20;i++)updateSkills(g,.05)
    expect(Math.hypot(g.skills.dragon!.x-g.player.x,g.skills.dragon!.y-g.player.y)).toBeLessThan(450)
    expect(g.enemies[0].hp).toBe(1000)
  })
  it('冷却中重复释放不会刷新雷龙，暂停冻结，到期和移除结束召唤', () => {
    const g=arena();castActive(g,'white_worm');const dragon=g.skills.dragon
    updateSkills(g,1);expect(castActive(g,'white_worm')).toBe(false);expect(g.skills.dragon).toBe(dragon);expect(g.skills.stormFor).toBe(14)
    g.paused=true;const before=JSON.stringify(dragon);updateGame(g,.05);expect(JSON.stringify(dragon)).toBe(before)
    g.paused=false;updateSkills(g,14);expect(g.skills.dragon).toBeNull()
    updateActives(g,ACTIVE_SKILLS.white_worm.cooldown)
    expect(castActive(g,'white_worm')).toBe(true);expect(g.skills.dragon).not.toBeNull()
    removeDebugAbility(g,'white_worm');expect(g.skills.dragon).toBeNull()
  })
  it('龙头穿过单个敌人后继续向前并折返，不停在敌人中心', () => {
    const g=arena();g.enemies=[enemy(1,1200)];castActive(g,'white_worm');g.skills.stormIn=Infinity
    let beyond=false, returned=false
    for(let i=0;i<140;i++) { updateSkills(g,.025); if(g.skills.dragon!.x>1250)beyond=true; if(beyond&&g.skills.dragon!.x<1170)returned=true }
    expect(beyond).toBe(true);expect(returned).toBe(true)
    expect(g.enemies[0].hp).toBeLessThanOrEqual(960)
    expect((1000-g.enemies[0].hp)%20).toBe(0)
  })
  it('龙头扫掠碰撞每次穿过造成20，不会每帧重复扣血，身体不伤敌', () => {
    const g=arena();g.enemies=[enemy(1,1080)];castActive(g,'white_worm');g.skills.stormIn=Infinity
    updateSkills(g,.1);expect(g.enemies[0].hp).toBe(980)
    updateSkills(g,.01);expect(g.enemies[0].hp).toBe(980)
    expect(g.enemies[0].burnFor ?? 0).toBe(0)
  })
})
