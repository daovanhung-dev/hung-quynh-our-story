(() => {
  const COMPLETE_MESSAGE = 'time-post-office:game-complete';
  const UNAVAILABLE_MESSAGE = 'time-post-office:webgl-unavailable';
  const READY_MESSAGE = 'time-post-office:game-ready';
  const BRIDGE_READY_MESSAGE = 'time-post-office:bridge-ready';
  const PRELOAD_STAGE_MESSAGE = 'time-post-office:preload-stage';
  const HOST_MESSAGE = 'time-post-office:host-command';
  const ownOrigin = window.location.origin;
  const activePointers = new Map();
  const heldKeys = new Map();
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const dreamCopy = window.TIME_POST_OFFICE_DREAM_COPY;
  const zoneNames = dreamCopy.zoneNames;
  const objectives = dreamCopy.objectives;
  const prompts = new Map([...dreamCopy.prompts]
    .map(([source, translated]) => [source.replace(/[\u3000\s]+/g, ' ').trim(), translated]));
  const exactCopy = new Map([...dreamCopy.text, ...dreamCopy.letterContent]);
  const dynamicCopy = dreamCopy.dynamic;
  let lastVolume = null;
  let unavailableSent = false;
  let readySent = false;
  let gameAudioAdjusted = false;
  let lastPreloadStage = '';

  const style = document.createElement('style');
  style.textContent = `
    #time-post-office-touch-controls { position: fixed; z-index: 12; inset: auto 0 max(14px, env(safe-area-inset-bottom)); display: none; justify-content: space-between; align-items: end; padding: 0 max(14px, env(safe-area-inset-right)) 0 max(14px, env(safe-area-inset-left)); pointer-events: none; }
    #time-post-office-touch-controls[data-visible="true"] { display: flex; }
    .time-post-office-pad { display: grid; grid-template: repeat(2, 48px) / repeat(3, 48px); gap: 5px; pointer-events: auto; }
    .time-post-office-pad button, .time-post-office-actions button { display: grid; min-width: 48px; min-height: 48px; place-items: center; border: 1px solid rgba(221,196,147,.62); border-radius: 50%; background: rgba(7,10,16,.78); box-shadow: 0 4px 16px #0008; color: #f3e8d7; font: 600 1.05rem/1 system-ui,sans-serif; touch-action: none; user-select: none; -webkit-user-select: none; }
    .time-post-office-pad button:focus-visible, .time-post-office-actions button:focus-visible { outline: 3px solid #e2bf7e; outline-offset: 3px; }
    .time-post-office-pad [data-key="KeyW"] { grid-area: 1 / 2; }
    .time-post-office-pad [data-key="KeyA"] { grid-area: 2 / 1; }
    .time-post-office-pad [data-key="KeyS"] { grid-area: 2 / 2; }
    .time-post-office-pad [data-key="KeyD"] { grid-area: 2 / 3; }
    .time-post-office-actions { display: grid; grid-template-columns: repeat(2, 54px); gap: 7px; pointer-events: auto; }
    .time-post-office-actions button { min-width: 54px; min-height: 54px; border-radius: 18px; font-size: .72rem; }
    #time-post-office-touch-controls button:active { background: rgba(153,106,57,.88); transform: scale(.96); }
    .time-post-office-reward { margin-top: .35rem !important; }
    @media (pointer: coarse) { #controls { display: none !important; } }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
    }
    @media (max-width: 520px) {
      #time-post-office-touch-controls { inset-block-end: max(10px, env(safe-area-inset-bottom)); padding-inline: max(10px, env(safe-area-inset-left)); }
      .time-post-office-pad { grid-template: repeat(2, 44px) / repeat(3, 44px); gap: 4px; }
      .time-post-office-pad button { min-width: 44px; min-height: 44px; }
      .time-post-office-actions { grid-template-columns: repeat(2, 48px); gap: 5px; }
      .time-post-office-actions button { min-width: 48px; min-height: 48px; }
    }
  `;
  document.head.append(style);

  const sendToParent = (type, detail = {}) => {
    if (window.parent !== window) window.parent.postMessage({ type, ...detail }, ownOrigin);
  };

  const sendPreloadStage = (stage) => {
    if (lastPreloadStage === stage) return;
    lastPreloadStage = stage;
    sendToParent(PRELOAD_STAGE_MESSAGE, { stage });
  };

  const normalizeCopy = (value) => value.replace(/[\u3000\s]+/g, ' ').trim();
  const attributeCopy = new Map([
    ['Mảnh ký ức đã tìm thấy', 'Mảnh ký ức Quỳnh đã tìm thấy'],
    ['Lá thư đã tìm thấy', 'Lá thư Hùng gửi Quỳnh'],
    ['Cách điều khiển', 'Cách Quỳnh khám phá giấc mơ'],
    ['Menu hành trình', 'Bắt đầu giấc mơ'],
    ['Menu tạm dừng', 'Tạm nghỉ trong giấc mơ'],
    ['Menu kết thúc', 'Khép lại giấc mơ'],
    ['Màn kết thúc', 'Khép lại giấc mơ'],
    ['Trạng thái trò chơi', 'Trạng thái giấc mơ'],
    ['Tạm dừng trò chơi', 'Tạm dừng giấc mơ'],
    ['Điều khiển trò chơi', 'Điều khiển Quỳnh khám phá'],
    ['Di chuyển', 'Di chuyển trong giấc mơ'],
    ['Hành động', 'Tương tác với giấc mơ']
  ]);
  const translateCopy = (value) => {
    const normalized = normalizeCopy(value);
    if (!normalized) return null;
    const direct = exactCopy.get(normalized)
      ?? zoneNames.get(normalized)
      ?? objectives.get(normalized)
      ?? prompts.get(normalized)
      ?? attributeCopy.get(normalized);
    if (direct) return direct;
    for (const [pattern, format] of dynamicCopy) {
      const match = normalized.match(pattern);
      if (match) return format(match);
    }
    return null;
  };

  let gameRequestedActive = window.parent === window;
  let gameLoopActive = false;
  let gameRuntime = null;
  const setGameLoopActive = (active) => {
    gameRequestedActive = active;
    if (!active || document.hidden) {
      gameLoopActive = false;
      releaseAllKeys();
      return;
    }
    if (!gameRuntime || gameLoopActive) return;
    gameLoopActive = true;
    gameRuntime.animate(performance.now());
  };

  const installGameRuntime = () => {
    const game = window.__deskGame;
    if (!game?.camera || !game?.renderer || !game?.animate || !game?.updateCamera) return false;
    const updateCamera = game.updateCamera.bind(game);
    const animate = game.animate.bind(game);
    const newGame = game.newGame?.bind(game);
    const wideZoom = window.innerWidth / Math.max(window.innerHeight, 1) < .82 ? .4 : .46;
    const getIntroDuration = () => motionPreference.matches ? .85 : 4.8;
    if (newGame) {
      game.newGame = function (...args) {
        const result = newGame(...args);
        if (motionPreference.matches) this.introTimer = Math.min(this.introTimer, getIntroDuration());
        return result;
      };
    }
    game.updateCamera = function (delta) {
      updateCamera(delta);
      const approachProgress = 1 - Math.min(1, Math.max(0, this.introTimer / getIntroDuration()));
      const targetZoom = this.mode === 'menu'
        ? wideZoom
        : this.mode === 'playing' && this.introTimer > 0
          ? wideZoom + (1 - wideZoom) * approachProgress
          : 1;
      if (Math.abs(this.camera.zoom - targetZoom) > .001) {
        this.camera.zoom = targetZoom;
        this.camera.updateProjectionMatrix();
      }
    };
    game.animate = (time) => {
      if (!gameLoopActive || document.hidden) return;
      animate(time);
    };

    const maxPixelRatio = window.matchMedia('(pointer: coarse)').matches ? 1.2 : 1.5;
    game.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
    game.resize?.();
    game.updateCamera(0);
    gameRuntime = game;
    if (gameRequestedActive) setGameLoopActive(true);
    return true;
  };

  const installTimer = window.setInterval(() => {
    if (installGameRuntime()) window.clearInterval(installTimer);
  }, 16);
  window.setTimeout(() => window.clearInterval(installTimer), 15_000);

  const dispatchKey = (code, isDown) => {
    const key = code === 'Space' ? ' ' : code.startsWith('Key') ? code.slice(3).toLowerCase() : code;
    window.dispatchEvent(new KeyboardEvent(isDown ? 'keydown' : 'keyup', {
      bubbles: true,
      cancelable: true,
      code,
      key,
      repeat: false
    }));
  };

  const pressKey = (pointerId, code) => {
    activePointers.set(pointerId, code);
    const count = heldKeys.get(code) ?? 0;
    heldKeys.set(code, count + 1);
    if (count === 0) dispatchKey(code, true);
  };

  const releasePointer = (pointerId) => {
    const code = activePointers.get(pointerId);
    if (!code) return;
    activePointers.delete(pointerId);
    const count = (heldKeys.get(code) ?? 1) - 1;
    if (count <= 0) {
      heldKeys.delete(code);
      dispatchKey(code, false);
    } else {
      heldKeys.set(code, count);
    }
  };

  const releaseAllKeys = () => {
    for (const code of heldKeys.keys()) dispatchKey(code, false);
    activePointers.clear();
    heldKeys.clear();
  };

  const controls = document.createElement('div');
  controls.id = 'time-post-office-touch-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Điều khiển Quỳnh khám phá');
  controls.innerHTML = `
    <div class="time-post-office-pad" aria-label="Di chuyển">
      <button type="button" data-key="KeyW" aria-label="Quỳnh đi về phía trước">↑</button>
      <button type="button" data-key="KeyA" aria-label="Quỳnh đi sang trái">←</button>
      <button type="button" data-key="KeyS" aria-label="Quỳnh đi lùi">↓</button>
      <button type="button" data-key="KeyD" aria-label="Quỳnh đi sang phải">→</button>
    </div>
    <div class="time-post-office-actions" aria-label="Hành động">
      <button type="button" data-key="Space" aria-label="Nhảy">Nhảy</button>
      <button type="button" data-key="KeyE" aria-label="Tương tác">Dùng</button>
      <button type="button" data-key="KeyC" aria-label="Cúi và ẩn nấp">Ẩn</button>
      <button type="button" data-key="Escape" aria-label="Tạm dừng">Ⅱ</button>
    </div>
  `;
  document.body.append(controls);

  controls.querySelectorAll('button[data-key]').forEach((button) => {
    const code = button.dataset.key;
    if (!code) return;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch { /* The pointer may already be released. */ }
      pressKey(event.pointerId, code);
    });
    const release = (event) => releasePointer(event.pointerId);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  });

  const rewardButton = document.createElement('button');
  rewardButton.id = 'time-post-office-reward';
  rewardButton.type = 'button';
  rewardButton.className = 'primary time-post-office-reward';
  rewardButton.setAttribute('aria-label', 'Mở lá thư Hùng gửi Quỳnh');
  rewardButton.innerHTML = '<span class="menu-index">03</span><span class="menu-label">Đọc lá thư của Hùng</span><span class="button-arrow" aria-hidden="true">↗</span>';
  rewardButton.addEventListener('click', () => {
    if (!document.querySelector('#complete')?.classList.contains('visible')) return;
    sendToParent(COMPLETE_MESSAGE);
  });

  const getVolumeControl = () => document.querySelector('#volume');
  const setGameVolume = (value) => {
    const volume = getVolumeControl();
    if (!volume) return;
    volume.value = String(Math.max(0, Math.min(1, value)));
    volume.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const applyReducedMotion = () => {
    if (!motionPreference.matches) return;
    const shake = document.querySelector('#shake');
    if (!shake) return;
    shake.checked = false;
    shake.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const localizeGameUi = () => {
    const root = document.querySelector('#app');
    if (!root) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      if (!node.parentElement?.closest('script,style')) {
        const original = node.nodeValue ?? '';
        const translated = translateCopy(original);
        if (translated && translated !== normalizeCopy(original)) {
          const leading = original.match(/^\s*/)?.[0] ?? '';
          const trailing = original.match(/\s*$/)?.[0] ?? '';
          node.nodeValue = `${leading}${translated}${trailing}`;
        }
      }
      node = walker.nextNode();
    }

    root.querySelectorAll('[title],[aria-label],[alt],[placeholder]').forEach((element) => {
      for (const name of ['title', 'aria-label', 'alt', 'placeholder']) {
        const original = element.getAttribute(name);
        if (!original) continue;
        const translated = translateCopy(original);
        if (translated && translated !== normalizeCopy(original)) element.setAttribute(name, translated);
      }
    });
  };

  const localizeLoadingStatus = () => {
    const status = document.querySelector('#loading-status');
    if (!status) return;
    const original = status.textContent?.trim() ?? '';
    const stage = original === '正在准备光影与材质' || original === '书桌已经就绪' ? 'render' : 'assets';
    const translated = translateCopy(original);
    if (translated && translated !== original) status.textContent = translated;
    sendPreloadStage(stage);
  };

  const updateUi = () => {
    const menu = document.querySelector('#complete .menu-actions');
    if (menu && !rewardButton.isConnected) menu.prepend(rewardButton);

    const hud = document.querySelector('#hud');
    const modalOpen = ['#pause', '#item-reveal', '#complete', '#render-recovery']
      .some((selector) => document.querySelector(selector)?.classList.contains('visible'));
    controls.dataset.visible = String(Boolean(
      window.matchMedia('(pointer: coarse)').matches
      && hud
      && !hud.classList.contains('hidden')
      && !modalOpen
    ));

    if (document.querySelector('#loading.done')) {
      if (!readySent) {
        readySent = true;
        sendPreloadStage('render');
        sendToParent(READY_MESSAGE);
      }
      if (!gameAudioAdjusted) {
        setGameVolume(.22);
        gameAudioAdjusted = true;
      }
      applyReducedMotion();
    }
    if (document.querySelector('#complete.visible')) {
      const endingCopy = document.querySelector('#ending-copy');
      const localizedEnding = 'Quỳnh đã đi tới cuối giấc mơ.<br/>Hùng vẫn đang đợi em nơi ánh đèn.';
      if (endingCopy && endingCopy.innerHTML !== localizedEnding) endingCopy.innerHTML = localizedEnding;
      const journeyTime = document.querySelector('#journey-time');
      const duration = journeyTime?.textContent?.match(/(\d+)\s*分\s*(\d+)\s*秒/);
      if (journeyTime && duration) journeyTime.textContent = `Quỳnh đã khám phá giấc mơ trong ${duration[1]} phút ${duration[2]} giây`;
    }
    if (document.querySelector('#render-recovery.visible') && !unavailableSent) {
      unavailableSent = true;
      sendToParent(UNAVAILABLE_MESSAGE);
    }
  };

  const observer = new MutationObserver(updateUi);
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  const localizationObserver = new MutationObserver(localizeGameUi);
  localizationObserver.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'alt', 'placeholder']
  });
  const loadingStatus = document.querySelector('#loading-status');
  if (loadingStatus) {
    new MutationObserver(localizeLoadingStatus).observe(loadingStatus, { subtree: true, childList: true, characterData: true });
  }
  updateUi();
  localizeGameUi();
  localizeLoadingStatus();

  window.addEventListener('blur', releaseAllKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      gameLoopActive = false;
      releaseAllKeys();
    } else if (gameRequestedActive) {
      setGameLoopActive(true);
    }
  });
  motionPreference.addEventListener?.('change', applyReducedMotion);
  window.addEventListener('error', (event) => {
    const message = `${event.message ?? ''} ${event.error?.message ?? ''}`;
    if (/webgl|graphics context|creating webgl|renderer/i.test(message) && !unavailableSent) {
      unavailableSent = true;
      sendToParent(UNAVAILABLE_MESSAGE);
    }
  });
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== ownOrigin || event.data?.type !== HOST_MESSAGE) return;
    const action = event.data.action;
    if (action === 'reader-open') {
      const volume = getVolumeControl();
      if (volume) lastVolume = Number(volume.value);
      setGameVolume(0);
    } else if (action === 'reader-close') {
      setGameVolume(lastVolume ?? .22);
      lastVolume = null;
    } else if (action === 'activate') {
      setGameLoopActive(true);
    } else if (action === 'suspend') {
      setGameLoopActive(false);
    } else if (action === 'focus-reward') {
      rewardButton.focus();
    }
  });

  window.setTimeout(() => {
    applyReducedMotion();
  }, 0);
  sendToParent(BRIDGE_READY_MESSAGE);
})();
