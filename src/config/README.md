# 数值与内容编辑

这里的TypeScript配置由游戏直接读取。设计意图见 [AGENTS](../../AGENTS.md)，实现/验收状态见 [PROGRESS](../../PROGRESS.md)。本文件只解释在哪里改、怎样改。

## 找到数据

| 文件 | 主要内容 |
| --- | --- |
| [player.ts](player.ts) | 玩家生命/无敌/击退；基础尾迹、闭环反馈、开局训练目标 |
| [enemies.ts](enemies.ts) | 敌人名称/生命/速度/经验/接触伤害；蜂群、石像、术士、幽魄与敌弹 |
| [boss.ts](boss.ts) | 死神登场、两阶段生命、招式、破绽与击败后延时 |
| [skills.ts](skills.ts) | 能力池/前置/描述，主动冷却/咒文，技能与吟唱参数 |
| [progression.ts](progression.ts) | 经验、候选/刷新、波次、三角、回血/冲击波 |
| [visuals.ts](visuals.ts) | 颜色/字号/尺寸/特效预算、星空、受伤数字过渡与合并 |

时间为秒，距离为1920×1080逻辑像素，速度为逻辑像素/秒。概率/比例用0–1，倍率1.2表示×1.2，角度为弧度，颜色为 `0xRRGGBB`。

容易误读的字段：

- `REAPER_CONFIG.phaseOne.hp`取石像生命的 100 倍。`phaseOne`、`phaseTwo`分别设追击速度、破绽恢复时间和额外伤害比例，招式数组按一/二阶段索引。`defeatFor`为二阶段归零后的结算延时，`sigils.emberFor`为二阶段印记结束后余烬时长。
- `TRAIL_FEEDBACK_CONFIG`中的历史采样只在开局练习用于归因提示，闭环伤害仍使用 `TRAIL_CONFIG` 和 `BASE_TRAIL`。
- `ENEMY_CONFIG.wraith`分别控制现形、隐身、预警、双弹展开及每秒转向上限。

- `lightning.chains`只数首次命中后的连锁；`BASE_STATS.lightningInterval=0`表示尚未获得雷击。
- `ENEMY_NAMES`改中文显示名，不改技能索敌使用的ID。除石像外，`ENEMY_STATS.speed`还有初速扰动；接触伤害单列在 `ENEMY_CONTACT_DAMAGE`，术士爆炸另在 `ENEMY_CONFIG.pink.damage`。
- `worm.hasteFor`/`hasteMultiplier`/`damageMultiplier`控制普通迅雷；`stormFor`/`stormInterval`/`stormDamageMultiplier`控制强化雷龙持续时间与放电，两种计时独立；`stormBranches`控制龙头直接放电的分支数，`stormChainTargets`含每条分支的首目标，不另设主目标。
- `dragon.range`以玩家为索敌中心；`leash`限制龙头离玩家的距离，`speed`/`turnSpeed`控制穿行和转弯，`passFor`是穿过后继续直飞的时间；`collisionRadius`/`collisionDamage`控制龙头扫掠伤害。`segments`/`spacing`控制固定长度身体，不做身体碰撞伤害。
- `voodoo.splitAngles`控制三发初始方向，`splitTrackingDelay`是侧弹开始追踪前的散开时间；普通弹立即追踪。多发按`nearestTargets`分配不同目标，不足时循环复用。
- `VISUAL_CONFIG.bulletClear.life`控制非自然弹幕移除反馈时间，共享特效预算；自然到期/出界无反馈。
- `greatFireball.normalAttacks`表示穿透火球前的普通攻击轮数。
- `iceShards.waveRadius`取黄色冲击波半径的一半。
- `iceField.enemySpeedMultiplier`与`bulletSpeedMultiplier`分别控制领域内敌人和弹丸速度；离域恢复，和中毒减速共存取较强者。
- `voodoo.tickDamage`/`enhancedTickDamage`是每层基础持续伤害，`maxHpFraction`是每层额外最大生命比例；Boss只承受基础部分。`maxLayers`/`breakthroughLayers`控制中毒上限，减速另用`slowMaxLayers`封顶。
- `poisonBurst.maxHpFraction`/`enhancedMaxHpFraction`按施放前的中毒层数相乘，Boss再乘`bossFractionMultiplier`；普通清层、强化减一层的行为在`src/poison.ts`。
- `plague.contactFor`是连续靠近有效来源的传播间隔，`radius`是中心距离；每次只加一层、不超过来源层数，成功后刷新双方中毒时长。
- `healing.chance`按每次确认死亡掷一次，`fraction`按玩家最大生命回复，`limit`只限制场上爱心数量。
- `ENEMY_CONFIG.green`按等级分段控制猎人概率与场上上限；`swarm`控制整组概率、组大小，模拟保证每个自然批次最多一组。
- `VISUAL_CONFIG`尺寸只改变显示；碰撞半径仍由战斗配置决定。吟唱参数在 `SKILL_CONFIG.chant`，主动冷却直接读取 `ACTIVE_SKILLS`。

## 修改、移出、恢复与新增

| 操作 | 步骤 |
| --- | --- |
| 改数值 | 改对应配置，例如 `SKILL_CONFIG.fireball.damage`；火球/天火/灼烧计算读取同一值，常见候选描述也引用它 |
| 改名字/前置 | 被动名字在 `ABILITY_DEFINITIONS`。`requires`是指定前置，`minimumLightningPassives`是雷电被动数量要求。主动卡直接读取 `ACTIVE_SKILLS` 的名称、咒文和冷却 |
| 移出候选 | 删除/注释 `ABILITY_DEFINITIONS`条目，同时处理依赖它的前置；这只移出候选/调试列表，不自动删除行为代码 |
| 恢复已有能力 | 放回原ID及元数据条目，原行为仍由 `abilities.ts`的 `APPLY`与战斗模块提供 |
| 新增能力 | 在 `data.ts`加ID、配置加条目、`abilities.ts`接入获得效果；独特行为在对应模块实现，主动还需 `ActiveId`/`ACTIVE_SKILLS`/`actives.ts`分派，演出在 `renderer.ts`接入 |
| 彻底删除能力 | 处理所有前置，再移除ID、元数据、APPLY、主动定义及专属行为；不要只删类型 |
| 新增敌人 | 加类型、数据、行为、生成与绘制；仅加配置行不会自动产生新行为 |

配置尚未覆盖的细节：敌人转向/组队间距在 `src/enemies.ts`，基础自然池概率阈值在 `src/waves.ts`，猎人/蜂群/石像概率与等级在 `ENEMY_CONFIG`。

## 修改后确认

先更新设计规则，再改配置/代码，最后同步PROGRESS的实现状态。Vite会重载，但要重开对局评估初始值和倍率；不要用已获得技能的旧状态判断。

运行相关检查与构建（命令见 [HANDOFF](../../HANDOFF.md#1-开始工作)），再按 `0` 授予能力/生成目标试玩。新独特行为需回归与复现场景；配置不是自动生成技能的通用编辑器。

2026-09-29已将桌面 `TRAJECTORY_当前数值_中文版_2026-09-29.xlsx` 的36项修改同步到配置，原Excel未改动。新增怪物、首领、遗物及2026-10-04的巫毒/试玩调整尚不在该Excel中；下一轮需要以当前配置重新导出，避免用旧表覆盖本轮新规则。
