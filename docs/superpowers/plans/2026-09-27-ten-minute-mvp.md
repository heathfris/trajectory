# TRAJECTORY 十分钟 MVP Implementation Plan

> 历史计划，已被 `2026-09-27-seven-minute-combat-redesign.md` 取代。当前执行计划以新方案为准。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify the complete 10-minute TRAJECTORY Demo, including escalating spawn pacing, three pressure peaks, an elite charger, a pure-projectile Boss encounter, run results, local settings, key combat sounds, and a repeatable performance scene.

**Architecture:** Keep rules in the existing framework-independent simulation. Add narrow `waves.ts` and `boss.ts` modules for timed encounter scheduling and Boss behavior; keep rendering in `renderer.ts`, UI assembly in `main.ts`/`index.html`, and browser persistence/audio in focused modules. Continue using the seeded `GameState.randomState` for all gameplay randomness.

**Tech Stack:** TypeScript, Vite, PixiJS 8, Vitest, browser Web Audio, `localStorage`.

## Global Constraints

- Preserve the current user-worktree changes; do not revert or stage unrelated paths.
- The arena remains fixed at 1920×1080 logical pixels with proportional letterboxing.
- Boss enters at 10:00 after a 10-second warning; the encounter targets about 90 seconds.
- Each pressure peak starts at 3:00, 6:00, and 9:00 and lasts 15 seconds.
- The first 15 seconds spawn a small number of HUNTER enemies.
- No BGM; only procedural, gameplay-readable sound effects.
- Demo ability pool remains at 28 abilities; no new ability tree or general-purpose editor.
- Update `AGENTS.md` before gameplay code and `PROGRESS.md` after implementation.
- Each task adds focused regression coverage and a manual reproduction path; run targeted Vitest and TypeScript/Vite build checks.
- Unspecified rewards and combat rates may receive explicit starting values in code only when needed for a complete run; record them as unvalidated in `PROGRESS.md`.

---

### Task 1: Record approved rules and baseline gaps

**Files:**
- Modify: `AGENTS.md`
- Modify: `docs/superpowers/specs/2026-09-27-ten-minute-mvp-design.md`
- Test: none (documentation only)

- [ ] Replace the “next step is submit proposal” phase text with the approved rules in the design document, preserving the three-stage history and clearly labeling gameplay values as first-playtest values.
- [ ] Record that the opening 15 seconds spawn HUNTER, list the approved interval schedule, 25% peak interval reduction, one charger per peak, Boss warning/entry and 40% Boss-phase spawn rate, three 30-second projectile patterns, result behavior, local settings, and 60-second performance scene.
- [ ] Keep unresolved exact enemy mixture percentages and target hardware identified as playtest decisions; do not invent values absent from the approved design.
- [ ] Review the diff and run `git diff --check -- AGENTS.md docs/superpowers/specs/2026-09-27-ten-minute-mvp-design.md`.

### Task 2: Implement the ten-minute spawn schedule

**Files:**
- Create: `src/waves.ts`
- Modify: `src/data.ts`
- Modify: `src/state.ts`
- Test: `tests/waves.test.ts`, `tests/game.test.ts`

**Interfaces:**
- `getSpawnInterval(time: number, bossActive = false, peakActive = isPeakTime(time)): number` returns the linearly interpolated interval, a 25% shorter peak interval, or the 40%-rate Boss interval.
- `getSpawnKind(game: GameState): EnemyKind` uses seeded randomness and a time-dependent bias while preserving current 55/27/18 mix at 0:15 as its starting ratio.
- `updateWaveSchedule(game: GameState, dt: number): number | null` returns the peak index (`0`, `1`, `2`) once when a pressure window starts, otherwise `null`.

- [ ] Test the opening HUNTER-only 2-second cadence and interval values at 0s, 15s, 3m, 6m, 9m, and 10m.
- [ ] Test that pressure windows are active only over `[180,195)`, `[360,375)`, and `[540,555)`, reduce the interval by 25%, then restore it.
- [ ] Test that seeded enemy selection is repeatable and the enemy mix shifts toward HUNTER/GREEN after the opening; use mix endpoints of 55/27/18 at 0:15, 50/30/20 at 3:00, 40/35/25 at 6:00, and 35/35/30 at 9:00 for WANDERER/HUNTER/GREEN respectively, linearly interpolating between them. GREEN additionally requires 60 seconds and level 3. These values are implementation starting points, not independently approved balance targets.
- [ ] Replace inline spawn interval/roll logic in `state.ts` with the scheduler; retain `MAX_ENEMIES` enforcement through `spawnEnemy`.
- [ ] Run `npx vitest run tests/waves.test.ts tests/game.test.ts` and `npm run build`.

### Task 3: Add the elite charger encounter

**Files:**
- Modify: `src/data.ts`
- Modify: `src/enemies.ts`
- Modify: `src/state.ts`
- Modify: `src/renderer.ts`
- Modify: `src/trail.ts`
- Test: `tests/waves.test.ts`, `tests/game.test.ts`

**Interfaces:**
- Extend enemy types with an elite charger state: health, phase (`telegraph | dash | recover`), phase timer, locked dash vector, and peak index.
- `spawnElite(game: GameState, peakIndex: number): Elite` creates exactly one elite for that peak at HP 500/800/1100.
- `updateElite(game: GameState, dt: number): void` repeats the approved 0.8-second telegraph, 0.45-second dash, and 1.4-second recovery sequence.

- [ ] Test each peak's elite HP and phase durations, locked direction, recovery, player collision, trail damage without execute, and defeat reward (10 XP, unvalidated).
- [ ] Keep elite out of the ordinary-enemy mix and ordinary `MAX_ENEMIES` array; use the same sweep collision rule as player movement.
- [ ] Render a distinct silhouette and clear directional telegraph; make ordinary enemy geometry alpha-reduced around the elite telegraph only if needed after visual check.
- [ ] Run focused tests and `npm run build`.

### Task 4: Add Boss warning, projectile patterns, and victory/defeat lifecycle

**Files:**
- Create: `src/boss.ts`
- Modify: `src/data.ts`
- Modify: `src/state.ts`
- Modify: `src/combat.ts`
- Modify: `src/trail.ts`
- Modify: `src/renderer.ts`
- Modify: `src/input.ts`
- Modify: `src/main.ts`
- Modify: `index.html`
- Test: `tests/boss.test.ts`, `tests/game.test.ts`, `tests/input.test.ts`

**Interfaces:**
- `updateBossEncounter(game: GameState, dt: number): void` enters warning at 590s, spawns the Boss at 600s, loops patterns 1–3 in 30-second phases, and gradually shortens attack intervals during each 90-second cycle.
- Boss projectile kind is explicit (`normal | core`); normal projectiles are trail-clearable, core projectiles are not and carry a telegraph timer.
- `finishRun(game: GameState, result: 'victory' | 'defeat'): void` freezes simulation and stores result statistics.
- `resetGame(game: GameState, seed?: number): void` resets gameplay in process, preserving the existing initial seed policy.

- [ ] Test warning/entry timestamps, lower spawn rate after Boss entry, fixed pattern ordering/repeat, deterministic projectile placement, core warning and non-clearability, and Boss immunity to trail execution.
- [ ] Test Boss death and player death both stop time advancement; test `R` resets in-process without page reload.
- [ ] Implement 3 projectile patterns: player-aimed fan, radial ring with a gap, and crossed lanes; ordinary bullets retain current pool cap, core bullets get the configured warning.
- [ ] Implement Boss health as an initial tunable value selected to target a 90-second battle in manual play; document it as unvalidated in `PROGRESS.md` until a full run is played.
- [ ] Render 9:50 warning, Boss silhouette/health, core bullet styling, and result overlay with elapsed time, level, kills, and owned skills.
- [ ] Run focused tests and `npm run build`.

### Task 5: Add sound effects and saved settings

**Files:**
- Create: `src/audio.ts`
- Create: `src/settings.ts`
- Modify: `src/main.ts`
- Modify: `src/renderer.ts`
- Modify: `index.html`
- Test: `tests/settings.test.ts`, `tests/audio.test.ts`

**Interfaces:**
- Settings schema: `{ sfxVolume: number; shake: number; fullscreen: boolean }`, clamped to `[0,1]` and persisted under a versioned `trajectory.settings` key.
- `playSfx(kind: 'hurt' | 'kill' | 'streak' | 'elite-charge' | 'boss-entry' | 'judgment'): void` generates short Web Audio tones/noise and enforces a maximum of 8 overlapping voices.

- [ ] Test setting defaults, clamping, load from valid JSON, and fallback from invalid stored JSON.
- [ ] Add menu controls for SFX volume, screen shake, and fullscreen; save changes locally and do not auto-request fullscreen on startup.
- [ ] Replace hard-coded shake strength with the saved setting; trigger SFX at the listed gameplay events and keep sound generation suspended until user interaction permits browser audio.
- [ ] Run focused tests and `npm run build`; manually verify reload persistence and volume 0 silence.

### Task 6: Build a repeatable 60-second performance scenario

**Files:**
- Modify: `src/data.ts`
- Modify: `src/debug.ts`
- Modify: `src/main.ts`
- Modify: `src/state.ts`
- Modify: `src/renderer.ts`
- Test: `tests/debug.test.ts`, `tests/performance-scene.test.ts`

**Interfaces:**
- `startPerformanceScene(game: GameState): void` clears active entities, creates exactly 500 living enemies and 1,000 lightweight projectiles/particles, disables ordinary spawning, and starts a 60-second benchmark timer.
- Benchmark HUD records canvas resolution, elapsed sample duration, mean FPS, and percentage of frames over 16.7ms; expose results after 60 seconds.

- [ ] Test exact initial entity counts, repeatable reset from the same seed, active-spawn suppression, and benchmark completion after 60 simulated seconds; separately measure 60 seconds of real browser frame samples.
- [ ] Add one developer-panel action to restart the scene; keep it development-only.
- [ ] Make the scene sustain 500 enemies plus approximately 1,000 render/update objects by pooling/reusing objects already supported by the project; do not make the ordinary gameplay bullet cap silently unbounded.
- [ ] Run focused tests and `npm run build`; run the 60-second scenario manually in Windows Chrome/Edge at 1280×720 and 1920×1080 and record machine/browser and frame metrics.

### Task 7: Sync current progress and close acceptance gaps

**Files:**
- Modify: `PROGRESS.md`
- Modify: `HANDOFF.md`
- Modify: `README.md`
- Modify: `docs/superpowers/specs/2026-09-27-ten-minute-mvp-design.md`
- Test: all existing and new automated checks

- [ ] Mark implementation status and measured values separately from unvalidated first-playtest parameters.
- [ ] Add a manual full-run checklist from new game through Boss victory/defeat, settings reload, restart, and the 60-second benchmark.
- [ ] Run `npm test`, `npm run build`, and `git diff --check`; review all changed paths.
- [ ] Run a full manual 10-minute playthrough; confirm natural level 20–25, three readable peaks, about 90-second Boss fight, both result paths, and restart.
- [ ] Do not mark the ten-minute Demo accepted or change version to `1.0.0` until full playthrough and target-machine performance data are recorded.

## Plan self-review

- All approved design sections map to Tasks 2–7; rules/document order is Task 1.
- Implementation keeps simulation independent of PixiJS and uses the existing seeded random state.
- User-approved spawn interval, peak duration, elite HP/timings, Boss warning/phase duration, settings fields, and benchmark load are represented explicitly.
- The exact enemy-mix interpolation and target hardware are intentionally still playtest decisions, not invented design commitments.
