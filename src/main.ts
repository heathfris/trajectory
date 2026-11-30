import { removeBullet } from './bullets'
import { getActiveCooldown } from './actives'
import { Application } from 'pixi.js'
import { bindCodex } from './codex'
import { ABILITIES, ABILITY_BY_ID, pickAbility, rerollCandidates } from './abilities'
import { ACTIVE_SKILLS, type EnemyKind } from './data'
import { grantDebugAbility, removeDebugAbility, setDebugEnhanced } from './debug'
import { spawnEnemy } from './enemies'
import { ENEMY_NAMES } from './config/enemies'
import { spawnReaperBoss } from './boss'
import { bindInput } from './input'
import { createRenderer } from './renderer'
import { createGame, movePlayer, resetGame, resumeGame, skipTutorial, startTutorial, updateGame } from './state'
import { playSfx, setSfxPaused, setSfxVolume, unlockAudio } from './audio'
import { loadSettings, saveSettings } from './settings'
import { startPerformanceScene, summarizeFrameTimes } from './performance'

async function startGame() {
  const mount = document.querySelector<HTMLElement>('#game')!
  const seed = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('seed')) || 260616 : Date.now()
  const game = createGame(seed)
  game.paused = true
  const app = new Application()
  await app.init({ width: 1920, height: 1080, backgroundColor: 0x000000, antialias: true, resolution: 1 })
  mount.appendChild(app.canvas)

  const pauseOverlay = document.querySelector<HTMLElement>('#pause-overlay')!
  const pauseContext = document.querySelector<HTMLElement>('#pause-context')!
  const titleOverlay = document.querySelector<HTMLElement>('#title-overlay')!
  const startButton = document.querySelector<HTMLButtonElement>('#start-button')!
  const codexOverlay = document.querySelector<HTMLElement>('#codex-overlay')!
  const codexClose = document.querySelector<HTMLButtonElement>('#codex-close')!
  const resumeButton = document.querySelector<HTMLButtonElement>('#resume-button')!
  const tutorialTip = document.querySelector<HTMLElement>('#tutorial-tip')!
  const tutorialSkip = document.querySelector<HTMLButtonElement>('#tutorial-skip')!
  const tutorialStep = document.querySelector<HTMLElement>('#tutorial-step')!
  const tutorialInstruction = document.querySelector<HTMLElement>('#tutorial-instruction')!
  const tutorialDetail = document.querySelector<HTMLElement>('#tutorial-detail')!
  const tutorialKeys = document.querySelector<HTMLElement>('#tutorial-keys')!
  const tutorialDone = document.querySelector<HTMLButtonElement>('#tutorial-done')!
  const tutorialExitUpgrade = document.querySelector<HTMLButtonElement>('#tutorial-exit-upgrade')!
  const upgradeHeading = document.querySelector<HTMLElement>('#upgrade-heading')!
  const upgradeOverlay = document.querySelector<HTMLElement>('#upgrade-overlay')!
  const upgradeCards = document.querySelector<HTMLElement>('#upgrade-cards')!
  const rerollButton = document.querySelector<HTMLButtonElement>('#reroll-button')!
  const resultOverlay = document.querySelector<HTMLElement>('#result-overlay')!
  const resultTitle = document.querySelector<HTMLElement>('#result-title')!
  const resultStats = document.querySelector<HTMLElement>('#result-stats')!
  const settingsOverlay = document.querySelector<HTMLElement>('#settings-overlay')!
  const settingsClose = document.querySelector<HTMLButtonElement>('#settings-close')!
  const volumeInput = document.querySelector<HTMLInputElement>('#setting-volume')!
  const shakeInput = document.querySelector<HTMLInputElement>('#setting-shake')!
  const fullscreenInput = document.querySelector<HTMLInputElement>('#setting-fullscreen')!
  const performanceOverlay = document.querySelector<HTMLElement>('#performance-overlay')!
  const performanceStats = document.querySelector<HTMLElement>('#performance-stats')!
  function closePerformanceReport() {
    performanceOverlay.hidden = true
    syncOverlays()
  }
  document.querySelector<HTMLElement>('#performance-close')!.addEventListener('click', closePerformanceReport)
  const settings = loadSettings()
  const persistSettings = () => saveSettings(settings)
  setSfxVolume(settings.sfxVolume)
  volumeInput.value = String(settings.sfxVolume)
  shakeInput.value = String(settings.shake)
  fullscreenInput.checked = settings.fullscreen
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void document.documentElement.requestFullscreen().catch(() => {})
  }
  window.addEventListener('pointerdown', () => { void unlockAudio() }, { once: true })
  window.addEventListener('keydown', () => { void unlockAudio() }, { once: true })
  volumeInput.addEventListener('input', () => { settings.sfxVolume = volumeInput.valueAsNumber; setSfxVolume(settings.sfxVolume); persistSettings() })
  shakeInput.addEventListener('input', () => { settings.shake = shakeInput.valueAsNumber; persistSettings() })
  fullscreenInput.addEventListener('change', () => { if (fullscreenInput.checked !== !!document.fullscreenElement) toggleFullscreen() })
  document.addEventListener('fullscreenchange', () => { settings.fullscreen = !!document.fullscreenElement; fullscreenInput.checked = settings.fullscreen; persistSettings() })

  let debugOpen = false
  let atTitle = true
  let hasStarted = false
  let codexReady = false
  let childMenu: 'codex' | 'settings' | null = null
  let titleOpener: HTMLButtonElement | null = null
  let toggleDebug = () => {}
  bindInput(app.canvas, game, {
    onToggleFullscreen: toggleFullscreen,
    onToggleDebug: () => toggleDebug(),
    isDebugOpen: () => debugOpen,
    onMenuKey: handleMenuKey,
    onRestart: () => loadScene('run'),
  })
  document.addEventListener('click', event => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button[data-menu-action]')
    if (!button) return
    switch (button.dataset.menuAction) {
      case 'start': loadScene(hasStarted ? 'run' : 'practice'); break
      case 'practice': loadScene('practice'); break
      case 'restart': loadScene('run'); break
      case 'title': loadScene('title'); break
      case 'resume': resumeGame(game); syncOverlays(); break
      case 'codex': case 'settings': openChildMenu(button.dataset.menuAction, button); break
      case 'back': closeChildMenu(); break
    }
  })
  for (const button of [tutorialSkip, tutorialDone, tutorialExitUpgrade]) {
    button.addEventListener('click', () => {
      skipTutorial(game)
      resumeGame(game)
    })
  }
  upgradeCards.addEventListener('click', event => {
    const id = (event.target as HTMLElement).closest('button')?.dataset.ability
    const ability = id && ABILITY_BY_ID.get(id as never)
    if (ability) pickAbility(game, ability)
  })
  rerollButton.addEventListener('click', () => rerollCandidates(game))

  const render = createRenderer(app.stage, () => settings.shake)
  // 记录每种遮罩的上一次可见状态，只在变化时写入 DOM，避免每帧触发布局。
  const overlayState = { title: true, pause: false, upgrade: false, result: false, tutorial: false }
  const practiceSpell = ACTIVE_SKILLS.sky_fire.chant!
  const practiceKeys = [...practiceSpell].map(letter => {
    const key = document.createElement('kbd')
    key.textContent = letter.toUpperCase()
    tutorialKeys.appendChild(key)
    return key
  })
  const lessons = {
    trail: ['1 / 4 · 闭环攻击', '移动鼠标，绕游荡者画一圈。', '让尾迹首尾相接，不用按鼠标键。'],
    pickup: ['2 / 4 · 升级三角', '移动到金色三角的位置，穿过它。', '三角靠近时会逃，快速追上它就能选技能。'],
    normal: ['3 / 4 · 普通天火', '按 1 释放普通天火。', '陨火只打落点附近，观察两侧目标。'],
    chant: ['4 / 4 · 吟唱天火', '依次输入下方字母，再按 1。', '强化天火会点燃全场，包括两侧目标。'],
    complete: ['练习完成', '强化天火已点燃全场。', '正式对局从空构筑开始。'],
  }
  let shownLesson = ''
  function syncTutorial() {
    const step = game.tutorial?.step
    if (!step) return
    const [title, instruction, description] = lessons[step]
    const cooldown = Math.ceil(getActiveCooldown(game, 'sky_fire'))
    const keys = step === 'chant' ? game.chant.typed : ''
    const falling = game.skills.meteors.some(meteor => meteor.alive)
    const signature = `${step}:${keys}:${cooldown}:${falling}`
    if (signature === shownLesson) return
    shownLesson = signature
    tutorialTip.dataset.step = step
    tutorialStep.textContent = title
    tutorialInstruction.textContent = falling ? (step === 'chant' ? '看吟唱天火点燃全场。' : '看陨火落在哪里。')
      : step === 'chant' && keys === practiceSpell ? (cooldown ? `吟唱完成，冷却还剩 ${cooldown} 秒。` : '吟唱完成，按 1 释放。')
      : step === 'chant' && cooldown ? `等 ${cooldown} 秒冷却结束，再输入这些字母。` : instruction
    tutorialDetail.textContent = description
    tutorialKeys.hidden = step !== 'chant' || falling
    for (const [i, key] of practiceKeys.entries()) key.classList.toggle('entered', i < keys.length)
    tutorialDone.hidden = step !== 'complete'
  }

  function syncOverlays() {
    const upgradeVisible = game.awaitingUpgrade && !debugOpen
    const menusAvailable = !childMenu && !debugOpen && performanceOverlay.hidden
    const titleVisible = atTitle && menusAvailable
    const pauseVisible = !atTitle && menusAvailable && game.paused && !game.awaitingUpgrade && !game.gameOver
    const resultVisible = game.gameOver && !atTitle && menusAvailable
    const tutorialVisible = !!game.tutorial && !atTitle && !game.paused && menusAvailable
    if (titleVisible !== overlayState.title) {
      overlayState.title = titleVisible
      titleOverlay.hidden = !titleVisible
    }
    if (tutorialVisible !== overlayState.tutorial) {
      overlayState.tutorial = tutorialVisible
      tutorialTip.hidden = tutorialSkip.hidden = !tutorialVisible
    }
    if (tutorialVisible) syncTutorial()
    if (pauseVisible !== overlayState.pause) {
      overlayState.pause = pauseVisible
      pauseOverlay.hidden = !pauseVisible
      if (pauseVisible) {
        pauseContext.textContent = game.tutorial ? '操作练习' : `已存活 ${formatElapsed(game.time)} · 等级 ${game.level}`
        resumeButton.focus({ preventScroll: true })
      }
    }
    if (upgradeVisible !== overlayState.upgrade) {
      overlayState.upgrade = upgradeVisible
      upgradeOverlay.hidden = !upgradeVisible
    }
    if (resultVisible !== overlayState.result) {
      overlayState.result = resultVisible
      resultOverlay.hidden = !resultVisible
      if (resultVisible) {
        resultTitle.textContent = game.runResult === 'victory' ? '通关' : '挑战失败'
        const skills = game.owned.map(id => ABILITY_BY_ID.get(id)?.name).filter(Boolean).join(' · ') || '无'
        resultStats.textContent = `存活时间  ${formatElapsed(game.time)}\n等级      ${game.level}\n击杀      ${game.kills}\n能力构筑  ${skills}`
        document.querySelector<HTMLButtonElement>('#result-restart')!.focus({ preventScroll: true })
      }
    }
    if (!upgradeVisible) return
    rerollButton.hidden = !!game.tutorial
    tutorialExitUpgrade.hidden = !game.tutorial
    upgradeHeading.textContent = game.tutorial ? '选择练习技能' : '选择技能'
    const signature = game.candidates.join()
    if (upgradeCards.dataset.signature === signature) return
    upgradeCards.dataset.signature = signature
    upgradeCards.innerHTML = game.candidates.map(id => {
      const ability = ABILITY_BY_ID.get(id)!
      return `<button type="button" data-ability="${ability.id}"><strong>${ability.name}</strong><span>${ability.detail}</span></button>`
    }).join('')
    rerollButton.disabled = game.rerolls <= 0
    rerollButton.textContent = game.rerolls > 0 ? `刷新 [${game.rerolls} 次]` : '刷新已用尽'
  }

  function formatElapsed(seconds: number) {
    return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
  }

  function openChildMenu(next: 'codex' | 'settings', button: HTMLButtonElement) {
    childMenu = next
    if (atTitle) titleOpener = button
    if (next === 'codex') {
      if (!codexReady) {
        bindCodex(codexOverlay)
        codexReady = true
      }
      codexOverlay.hidden = false
      codexClose.focus({ preventScroll: true })
    } else {
      settingsOverlay.hidden = false
      settingsClose.focus({ preventScroll: true })
    }
    syncOverlays()
  }

  function closeChildMenu() {
    childMenu = null
    codexOverlay.hidden = settingsOverlay.hidden = true
    syncOverlays()
    if (atTitle) titleOpener?.focus({ preventScroll: true })
    titleOpener = null
  }

  function handleMenuKey(event: KeyboardEvent) {
    if (childMenu || !performanceOverlay.hidden) {
      if (event.code === 'Escape' && !event.repeat) {
        event.preventDefault()
        if (childMenu) closeChildMenu()
        else closePerformanceReport()
      }
      return true
    }
    if (!atTitle || debugOpen || event.code === 'Digit0' || event.code === 'Numpad0') return false
    if (event.code === 'Space' && !event.repeat && !(event.target as Element | null)?.closest?.('button')) {
      event.preventDefault()
      loadScene(hasStarted ? 'run' : 'practice')
    }
    return true
  }

  function loadScene(destination: 'run' | 'practice' | 'title') {
    const { x, y } = game.pointer
    resetGame(game)
    movePlayer(game, { x, y })
    performanceWasActive = false
    performanceFrames = []
    performanceOverlay.hidden = true
    codexOverlay.hidden = settingsOverlay.hidden = true
    childMenu = titleOpener = null
    lastHp = game.player.hp
    lastKills = 0
    lastKillAt = -100
    lastSimulationTime = 0
    elitePhases.clear()
    atTitle = destination === 'title'
    if (atTitle) game.paused = true
    else {
      hasStarted = true
      if (destination === 'practice') startTutorial(game)
      resumeGame(game)
    }
    syncOverlays()
    if (atTitle) startButton.focus({ preventScroll: true })
  }

  let lastHp = game.player.hp
  let lastKills = game.kills
  let lastKillAt = -100
  let lastSimulationTime = game.time
  const elitePhases = new Map<number, string>()
  let performanceWasActive = false
  let performanceFrames: number[] = []
  app.ticker.add(ticker => {
    if (game.time < lastSimulationTime) {
      lastHp = game.player.hp
      lastKills = game.kills
      lastKillAt = -100
      elitePhases.clear()
    }
    const samplePerformance = game.performanceScene && !game.paused
    if (samplePerformance) {
      if (!performanceWasActive) performanceFrames = []
      performanceWasActive = true
      performanceFrames.push(ticker.deltaMS)
    }
    updateGame(game, ticker.deltaMS / 1000)
    if (performanceWasActive && !game.performanceScene) {
      const report = summarizeFrameTimes(performanceFrames)
      resetGame(game, game.initialSeed)
      game.performanceReport = report
      game.paused = true
      const windowSize = `${app.canvas.clientWidth}×${app.canvas.clientHeight}`
      performanceStats.textContent = `场景  500 活体敌人 + 1000 粒子\n采样  ${report.durationSeconds.toFixed(1)} 秒 / ${report.frames} 帧\n平均  ${report.averageFps.toFixed(1)} FPS\n慢帧  ${report.slowFramePercent.toFixed(1)}%（>16.7ms）\n窗口  ${windowSize}\n浏览器  ${navigator.userAgent}`
      performanceOverlay.hidden = false
      performanceWasActive = false
    }
    setSfxPaused(game.paused || game.gameOver)
    if (game.player.hp < lastHp) playSfx('hurt')
    if (game.kills > lastKills) {
      const rapid = game.time - lastKillAt < 1.1 || game.kills - lastKills >= 3
      playSfx(rapid ? 'streak' : 'kill')
      lastKillAt = game.time
    }
    for (const elite of game.elites) {
      if (elite.phase === 'dash' && elitePhases.get(elite.id) === 'telegraph') playSfx('elite-charge')
      elitePhases.set(elite.id, elite.phase)
    }
    lastHp = game.player.hp
    lastKills = game.kills
    lastSimulationTime = game.time
    app.canvas.style.cursor = game.paused || game.gameOver ? 'auto' : 'none'
    syncOverlays()
    render(game)
  })

  for (const button of titleOverlay.querySelectorAll<HTMLButtonElement>('button')) button.disabled = false

  if (import.meta.env.DEV) {
    ;(window as unknown as { __trajectory: typeof game }).__trajectory = game
    const tools = document.createElement('aside')
    tools.id = 'dev-tools'
    tools.dataset.ui = ''
    tools.hidden = true
    tools.innerHTML = `
    <section role="dialog" aria-label="开发控制面板">
      <header><strong>CONTROL PANEL</strong><span>SEED ${seed} · <span id="fps">-- FPS</span></span><button data-close="1" aria-label="关闭控制面板">×</button></header>
      <div class="dev-group"><h2>战斗开关</h2><div class="dev-actions">
        <button data-toggle="godMode" aria-pressed="false">无敌：关</button>
        <button data-toggle="noCooldown" aria-pressed="false" title="主动技能可以连续施放">无冷却：关</button>
        <button data-toggle="forceEnhanced" aria-pressed="false" title="开启后按原技能键位释放吟唱强化版">免吟唱强化：关</button>
      </div></div>
      <div class="dev-group"><h2>自动与被动能力</h2><div class="dev-abilities">${ABILITIES.filter(ability => ability.group !== 'active').map(ability => `<button data-ability="${ability.id}" title="${ability.detail}">${ability.name}</button>`).join('')}</div></div>
      <div class="dev-group"><h2>主动技能 · 按键 1–4</h2><div class="dev-abilities">${ABILITIES.filter(ability => ability.group === 'active').map(ability => `<button class="dev-active" data-ability="${ability.id}" title="${ability.detail}"><span class="dev-active-name">${ability.name}</span><small>专属咒语：${ACTIVE_SKILLS[ability.id as keyof typeof ACTIVE_SKILLS].chant}</small></button>`).join('')}</div></div>
      <div class="dev-group"><h2>生成敌人</h2><div class="dev-actions">
        ${Object.entries(ENEMY_NAMES).map(([id, name]) => `<button data-kind="${id}">${name}</button>`).join('')}
        <button data-reaper="1">死神</button>
        <button data-pressure="1">500 敌人</button><button data-benchmark="1">60秒性能场景</button><button data-clear="1">清场</button>
      </div></div>
      <div class="dev-group"><h2>时间</h2><div class="dev-actions"><button data-skip="60">+60 秒</button><span id="dev-time"></span></div></div>
      <footer>按 0 关闭面板，再按 Space 继续游戏</footer>
    </section>`
    document.body.appendChild(tools)
    const syncTools = () => {
      for (const [key, label] of [['godMode', '无敌'], ['noCooldown', '无冷却'], ['forceEnhanced', '免吟唱强化']] as const) {
        const button = tools.querySelector<HTMLButtonElement>(`[data-toggle="${key}"]`)!
        button.textContent = `${label}：${game[key] ? '开' : '关'}`
        button.setAttribute('aria-pressed', String(game[key]))
      }
      for (const button of tools.querySelectorAll<HTMLButtonElement>('[data-ability]')) {
        const ability = ABILITY_BY_ID.get(button.dataset.ability as never)!
        const owned = game.owned.includes(ability.id)
        const slot = ability.group === 'active' ? game.actives.indexOf(ability.id as (typeof game.actives)[number]) : -1
        const label = `${owned ? '失去' : '获得'} ${ability.name}${ability.group === 'active' ? ` · ${slot >= 0 ? `[${slot + 1}]` : '待分配键位'}` : ''}`
        if (ability.group === 'active') button.querySelector<HTMLElement>('.dev-active-name')!.textContent = label
        else button.textContent = label
        button.setAttribute('aria-pressed', String(owned))
      }
      tools.querySelector<HTMLElement>('#dev-time')!.textContent = `当前 ${game.time.toFixed(0)} 秒`
    }
    toggleDebug = () => {
      debugOpen = !debugOpen
      tools.hidden = !debugOpen
      if (debugOpen) { game.paused = true; syncTools() }
      syncOverlays()
    }
    tools.addEventListener('click', event => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button')
      if (!button) return
      if (!button.dataset.close) { atTitle = false; skipTutorial(game) }
      const kind = button.dataset.kind as EnemyKind | undefined
      if (button.dataset.close) toggleDebug()
      else if (button.dataset.toggle === 'godMode') game.godMode = !game.godMode
      else if (button.dataset.toggle === 'noCooldown') game.noCooldown = !game.noCooldown
      else if (button.dataset.toggle === 'forceEnhanced') setDebugEnhanced(game, !game.forceEnhanced)
      else if (button.dataset.ability) {
        const id = button.dataset.ability as never
        if (game.owned.includes(id)) removeDebugAbility(game, id)
        else grantDebugAbility(game, id)
      }
      else if (kind) spawnEnemy(game, kind)
      else if (button.dataset.reaper) {
        game.boss = null
        game.bossSpawned = game.bossDefeated = false
        for (const bullet of game.bullets) if (bullet.element === 'reaper') removeBullet(game, bullet)
        spawnReaperBoss(game)
      }
      else if (button.dataset.pressure) for (let i = 0; i < 500; i++) spawnEnemy(game, i % 3 === 0 ? 'WANDERER' : i % 3 === 1 ? 'HUNTER' : 'GREEN')
      else if (button.dataset.benchmark) { startPerformanceScene(game); debugOpen = false; tools.hidden = true; syncOverlays() }
      else if (button.dataset.clear) { game.enemies.length = 0; game.elites.length = 0; for (const bullet of game.bullets) removeBullet(game, bullet); game.bullets.length = 0; game.skills.fireballs.length = 0; game.skills.hasteFor = 0; game.skills.stormFor = 0; game.skills.dragon = null; game.skills.meteors.length = 0; game.skills.poisonShots.length = 0; game.skills.poisonExplosions.length = 0; game.healPickups.length = 0; game.shockwaves.length = 0 }
      else if (button.dataset.skip) game.time += Number(button.dataset.skip)
      syncTools()
    })

    const fps = tools.querySelector<HTMLElement>('#fps')!
    let fpsIn = 0
    app.ticker.add(ticker => {
      fpsIn -= ticker.deltaMS / 1000
      if (debugOpen && fpsIn <= 0) { fpsIn = 0.25; fps.textContent = `${Math.round(ticker.FPS)} FPS` }
    })
  }
}

// Pixi 的延迟分包会引用入口模块，初始化必须等入口完成后才能加载。
void startGame().catch(error => console.error('游戏初始化失败', error))
