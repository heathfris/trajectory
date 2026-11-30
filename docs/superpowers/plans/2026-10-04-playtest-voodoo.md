# 试玩调整与巫毒实现计划

用户已于2026-10-04批准方案及修订，当前工作区执行，不提交或推送。

**Goal:** 完成可试玩的领域反馈、尺寸/预警/刷怪调整、六项巫毒能力及动态星空。

**Architecture:** 复用现有配置、伤害/死亡入口、主动/吟唱与调试面板；中毒模拟放入 `src/poison.ts`，渲染保持只读，不新增依赖或通用状态框架。

**Tech Stack:** TypeScript、Vite、PixiJS、Vitest。

## 全局约束

- 七分钟普通阶段，首领五分钟登场；四主动按获得顺序绑定1–4。
- 中毒每层每秒基础3（强化4）＋1%最大生命，Boss免疫持续百分比；减速每层10%（治疗15%），最多3层，跨来源取较强者。
- 普通毒爆14＋每层5%，清零；强化22＋每层9%，减一层；Boss百分比减半。中毒上限3→5，强化死亡传染一层。
- 瘟疫距离80、接触3秒传播一层，不能超过来源层数；成功传播刷新双方5秒中毒，离开有效来源重置接触。
- 尊重已有未提交内容，所有新增效果受预算约束，不能因为视觉满预算而漏算规则。

## 执行步骤

- [x] 1. 行为回归先行：新增 `tests/playtest-adjustments.test.ts` 与 `tests/poison.test.ts`，通过现有 `castActive` / `updateSkills` / `updateGame` 入口复现领域、寄生、叠毒、消层、Boss差异与传播。运行 `npm test -- tests/playtest-adjustments.test.ts tests/poison.test.ts --maxWorkers=2`，确认旧实现按预期失败。
- [x] 2. 实现模拟：修改 `src/config/`、`data.ts`、`state.ts`、`abilities.ts`、`actives.ts`、`skills.ts`、`ice.ts`、`waves.ts`、`enemies.ts`、`combat.ts`、`boss.ts`、`debug.ts`；新增 `poison.ts`。死亡钩子只运行一次，小爆炸排队结算；瘟疫用0.2秒采样累计连续接触，按同一采样前的层数传播。运行上述回归，确认变绿并补齐死亡/预算/暂停/移除边界。
- [x] 3. 实现绘制：修改 `renderer.ts`、`main.ts`、`index.html`、`damageNumbers.ts`，加入受减速对象的冰痕、追踪药液、中毒染色、毒爆/传播、爱心和独立星空动画。运行 `npm run build` 验证类型/构建；浏览器检查1280×720及键盘事件的普通/强化路径。
- [x] 4. 验证与交付：运行 `npm test -- --maxWorkers=2`，修复与新规则冲突的旧断言，更新 README / 配置说明 / HANDOFF / PROGRESS / 文档索引；浏览器核对关键场景与60秒性能采样，记录实测边界。运行 `git diff --check`，保留所有更改供用户试玩。

本轮执行已完成，验收证据与性能未达标的具体边界统一见[PROGRESS](../../../PROGRESS.md)。完整正常构筑试玩与稳定帧率优化仍在项目下一步中。
