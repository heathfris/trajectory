# 七分钟战斗节奏调整实施计划

**目标：**普通敌人阶段持续 7 分钟后进入独立 Boss 战，并增强成群包围、弹幕和精英战的决策压力。

**架构：**继续使用现有状态模拟和独立波次调度。增加两种职责清晰的普通敌人、少量定向成群事件和可视化弹幕属性色；保留能力池边界，调整既有数值。

**技术栈：**TypeScript、PixiJS、Vitest。

## 约束

- `AGENTS.md` → 代码 → `PROGRESS.md` 顺序同步玩法规则。
- 图片中的属性系统、品质和遗物机制只写独立方案，不进入运行时代码。
- 7 分钟只约束普通敌人阶段；Boss 随后单独进行到胜负。
- 所有新参数均标作待试玩，不升版本号、不提交。

## 文件地图

- `src/waves.ts`：阶段时间、生成曲线、权重与成群压力事件。
- `src/data.ts`、`src/enemies.ts`：新增敌人、精英阶段和弹幕表现字段。
- `src/state.ts`、`src/boss.ts`：将 Boss 入场从 10:00 移至普通阶段 7:00。
- `src/renderer.ts`：五类小怪、弹幕红色外发光和属性色芯。
- `src/abilities.ts`、`src/actives.ts`、`src/combat.ts`：技能与经验数值。
- `tests/*.test.ts`：先写回归用例，再实现每项行为。
- `AGENTS.md`、`PROGRESS.md`、`README.md`、`HANDOFF.md`：同步已确认规则、待试玩数值和检查路径。
- `docs/design/image-notes-stat-system-proposal.md`：只保存第五项的非实现性方案。

## 步骤

1. 更新 `AGENTS.md`、本计划和设计稿；确认 7 分钟普通阶段、独立 Boss 阶段以及图片功能排除范围一致。
2. 在 `tests/waves.test.ts` 写失败测试：Boss 阶段边界、三次压力窗口、刷怪间隔节点、新敌人出现门槛、事件批量生成。
3. 实现波次、四种敌人组合和压力事件；运行 `npm test -- tests/waves.test.ts`。
4. 在 `tests/boss.test.ts` 与 `tests/game.test.ts` 写失败测试：6:50 警告、7:00 Boss 入场、普通怪继续低速生成、精英第二种弹幕、Boss 弹幕视觉字段。
5. 实现 7 分钟 Boss 入口、精英节奏与红色外发光数据；运行相关定向测试。
6. 在 `tests/abilities.test.ts`、`tests/stage2.test.ts` 写失败测试：基础雷电、间隔下限、脉冲/护盾费用、经验曲线单调性。
7. 调整已有技能及经验数值；运行相关定向测试和完整 `npm test`。
8. 同步玩家文档并写第五项独立讨论稿；复核图片设想没有进入代码。
9. 执行 `npm run build`、`git diff --check`；复核试玩 URL 和工作区差异，不提交。
