'use strict';

(() => {
  const el = id => document.getElementById(id);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LANG_KEY = 'balance-beam.language';
  const STATE_KEY = 'balance-beam.state';
  const MAX_ANGLE = 17.5;
  const BEAM_HALF = 232;
  const FULCRUM_X = 380;
  const FULCRUM_Y = 128;

  const prefersReducedMotion = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Global error boundary ---
  window.addEventListener('error', () => {
    const bar = el('errorBar');
    if (bar) bar.hidden = false;
  });
  window.addEventListener('unhandledrejection', () => {
    const bar = el('errorBar');
    if (bar) bar.hidden = false;
  });

  // --- Safe persistence (direct calls for archive isolator compatibility) ---
  function readSavedLanguage() {
    try { return matchLanguage(localStorage.getItem(LANG_KEY)); } catch { return undefined; }
  }
  function saveLanguage(code) {
    try {
      if (code) localStorage.setItem(LANG_KEY, code);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
  }
  function readSavedState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || data.schemaVersion !== 1) return null;
      const solved = Array.isArray(data.solved)
        ? data.solved.filter(id => typeof id === 'string' && LEVELS.some(l => l.id === id))
        : [];
      const lastLevel = Number.isInteger(data.lastLevel)
        ? Math.max(0, Math.min(LEVELS.length - 1, data.lastLevel))
        : 0;
      const sound = typeof data.sound === 'boolean' ? data.sound : true;
      return { solved, lastLevel, sound };
    } catch {
      return null;
    }
  }
  // A page writes only its own change. Never copy its old set of wins back.
  function mergeProgress(data, change, completed) {
    const previous = data?.schemaVersion === 1 ? data : {};
    const solved = new Set(Array.isArray(previous.solved) ? previous.solved : []);
    if (completed != null) solved.add(completed);
    return { ...previous, schemaVersion: 1, ...change,
      solved: LEVELS.filter(level => solved.has(level.id)).map(level => level.id) };
  }

  function persistState(change, completed) {
    function commit() {
      try {
        let data;
        try { data = JSON.parse(localStorage.getItem(STATE_KEY)); } catch {}
        const next = mergeProgress(data, change, completed);
        // Clearing the record ends a generation, including delayed storage events.
        if (!navigator.locks?.request && !next.generation) {
          next.generation = Date.now().toString(36) + Math.random().toString(36);
        }
        localStorage.setItem(STATE_KEY, JSON.stringify(next));
        updateProgress(next.solved);
      } catch { /* Keep the current puzzle playable in restricted storage. */ }
    }
    if (navigator.locks?.request) navigator.locks.request(STATE_KEY, commit).catch(commit);
    else commit();
  }

  function updateProgress(ids) {
    app.solved = new Set(ids);
    if (el('levelsDialog').open) renderLevelsDialog();
  }

  window.addEventListener('storage', event => {
    if (event.key !== null && event.key !== STATE_KEY) return;
    try {
      const data = JSON.parse(localStorage.getItem(STATE_KEY));
      // Older engines without Web Locks may race another read/modify/write.
      // Reconcile only the incoming operation, never this tab's stale snapshot.
      if (!navigator.locks?.request && event.newValue && data) {
        const incoming = JSON.parse(event.newValue);
        if (!data.generation || incoming.generation !== data.generation) {
          updateProgress(mergeProgress(data, {}).solved);
          return;
        }
        const added = mergeProgress(incoming, {}).solved;
        const missing = added.filter(id => !data.solved?.includes(id));
        if (missing.length) {
          const merged = missing.reduce((row, id) => mergeProgress(row, {}, id), data);
          localStorage.setItem(STATE_KEY, JSON.stringify(merged));
          updateProgress(merged.solved);
          return;
        }
      }
      updateProgress(mergeProgress(data, {}).solved);
    } catch {}
  });

  // --- State ---
  const saved = readSavedState();
  const app = {
    langChoice: matchLanguage(new URLSearchParams(location.search).get('lang')) || readSavedLanguage(),
    mode: 'levels', // 'levels' | 'sandbox'
    sandboxPhase: 'build', // 'build' | 'solve'
    sandboxInitial: null,
    levelIndex: saved?.lastLevel ?? 0,
    solved: new Set(saved?.solved ?? []),
    sound: saved?.sound ?? true,
    hideX: true,
    targetPan: 'left', // 'left' | 'right' | 'both'
    board: { lx: 0, ln: 3, rx: 0, rn: 0, x: 0 },
    history: [],
    statusKey: '',
    statusVars: null,
    statusTone: '', // '' | 'error' | 'solved' | 'hint'
    suggested: null,
    dividePreview: 0,
    solvedBannerShown: false,
    wasBalanced: true,
    toastTimer: 0,
    hintTimer: 0
  };

  // Exported guard for site.js manual update reload safety
  const workspaces = new Map();
  let activeWorkspace = '';
  window.isWorkInProgress = () => app.history.length > 0 ||
    [...workspaces.values()].some(saved => saved.history.length > 0);

  function resumeWorkspace(key, replace = false) {
    if (key === activeWorkspace && !replace) return true;
    clearTimeout(app.hintTimer);
    if (activeWorkspace) {
      const { mode, levelIndex, sandboxPhase, sandboxInitial, hideX, targetPan,
        board, history, statusKey, statusVars, statusTone, solvedBannerShown, wasBalanced } = app;
      // Board and undo stack move together. Progress, audio and language stay global.
      workspaces.set(activeWorkspace, { mode, levelIndex, sandboxPhase, sandboxInitial,
        hideX, targetPan, board, history, statusKey, statusVars, statusTone, solvedBannerShown, wasBalanced });
    }
    activeWorkspace = key;
    const previous = workspaces.get(key);
    workspaces.delete(key);
    if (replace || !previous) return false;
    const levelIndex = app.levelIndex;
    Object.assign(app, previous, { suggested: null, dividePreview: 0 });
    if (app.mode === 'sandbox') app.levelIndex = levelIndex;
    else persistState({ lastLevel: app.levelIndex });
    setTargetTilt(0);
    render();
    return true;
  }

  // --- WebAudio synthesizer (lazy, zero silent oscillators, clean suspend/close) ---
  let audioCtx = null;
  function getAudio() {
    if (!app.sound) return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) {
      try { audioCtx = new Ctor(); } catch { return null; }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }
  function suspendAudio() {
    if (audioCtx && audioCtx.state === 'running') {
      audioCtx.suspend().catch(() => {});
    }
  }
  function closeAudio() {
    if (audioCtx) {
      const ctx = audioCtx;
      audioCtx = null;
      ctx.close().catch(() => {});
    }
  }
  function playWoodTock() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.06);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }
  function playBrassClink(val = 1) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = val >= 10 ? 540 : val >= 5 ? 640 : val >= 2 ? 760 : 880;
    for (const [mult, amp, dur] of [[1, 0.075, 0.22], [2.42, 0.03, 0.14]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * mult, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }
  function playBrassDivide(div) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = div === 4 ? [523.25, 659.25, 783.99] : div === 3 ? [493.88, 659.25] : [523.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
  function playBrassResonance() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft antique brass bell resonance (A4 + E5 + A5 warm overtones)
    for (const [freq, amp, dur] of [[440, 0.085, 1.45], [659.25, 0.04, 1.1], [880, 0.026, 0.85]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }
  function playGentleError() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.14);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  // --- Physics Engine (underdamped spring-damper) ---
  const phys = {
    angle: 0,
    vel: 0,
    target: 0,
    rafId: 0,
    lastTs: 0,
    pulsePhase: 0
  };

  function computeTargetAngle() {
    const { left, right } = computeTotals(app.board, app.board.x);
    const diff = right - left; // positive = right heavier => clockwise (+)
    if (diff === 0) return 0;
    const sign = diff > 0 ? 1 : -1;
    // Gentle non-linear curve so 1 unit visibly tips, 15+ rests near mechanical stop
    const mag = Math.min(MAX_ANGLE, Math.pow(Math.abs(diff), 0.72) * 3.8);
    return sign * mag;
  }

  function applyScaleTransform(deg) {
    el('beamGroup').setAttribute('transform', `rotate(${deg.toFixed(3)} ${FULCRUM_X} ${FULCRUM_Y})`);
    el('needleGroup').setAttribute('transform', `rotate(${deg.toFixed(3)} ${FULCRUM_X} ${FULCRUM_Y})`);
    const rad = deg * Math.PI / 180;
    const dx = Math.cos(rad) * BEAM_HALF;
    const dy = Math.sin(rad) * BEAM_HALF;
    el('leftPanGroup').setAttribute('transform', `translate(${(FULCRUM_X - dx).toFixed(2)} ${(FULCRUM_Y - dy).toFixed(2)})`);
    el('rightPanGroup').setAttribute('transform', `translate(${(FULCRUM_X + dx).toFixed(2)} ${(FULCRUM_Y + dy).toFixed(2)})`);
  }

  function stepPhysics(ts) {
    phys.rafId = 0;
    if (!phys.lastTs) phys.lastTs = ts;
    const dt = Math.min(0.04, Math.max(0.001, (ts - phys.lastTs) / 1000));
    phys.lastTs = ts;

    // Harmonic spring constants: natural feel for brass workshop balance
    const stiffness = 36;
    const damping = 5.4;
    const acc = (phys.target - phys.angle) * stiffness - phys.vel * damping;
    phys.vel += acc * dt;
    phys.angle += phys.vel * dt;
    if (phys.angle > MAX_ANGLE + 1.4) { phys.angle = MAX_ANGLE + 1.4; phys.vel *= -0.35; }
    if (phys.angle < -MAX_ANGLE - 1.4) { phys.angle = -MAX_ANGLE - 1.4; phys.vel *= -0.35; }

    applyScaleTransform(phys.angle);

    let keepGoing = Math.abs(phys.target - phys.angle) > 0.02 || Math.abs(phys.vel) > 0.02;

    if (phys.pulsePhase > 0) {
      phys.pulsePhase = Math.max(0, phys.pulsePhase - dt * 1.4);
      const t = 1 - phys.pulsePhase;
      const ring = el('pulseRing');
      ring.setAttribute('r', (10 + t * 28).toFixed(1));
      ring.setAttribute('opacity', (phys.pulsePhase * 0.72).toFixed(3));
      keepGoing = true;
    }

    if (keepGoing) {
      phys.rafId = requestAnimationFrame(stepPhysics);
    } else {
      phys.angle = phys.target;
      phys.vel = 0;
      phys.lastTs = 0;
      applyScaleTransform(phys.target);
    }
  }

  function setTargetTilt(impulse = 0) {
    phys.target = computeTargetAngle();
    if (prefersReducedMotion()) {
      if (phys.rafId) { cancelAnimationFrame(phys.rafId); phys.rafId = 0; }
      phys.angle = phys.target;
      phys.vel = 0;
      phys.pulsePhase = 0;
      el('pulseRing').setAttribute('opacity', '0');
      applyScaleTransform(phys.target);
      return;
    }
    phys.vel += impulse;
    if (!phys.rafId && document.visibilityState === 'visible') {
      phys.lastTs = 0;
      phys.rafId = requestAnimationFrame(stepPhysics);
    }
  }

  function triggerBalancePulse() {
    if (prefersReducedMotion()) return;
    phys.pulsePhase = 1;
    if (!phys.rafId && document.visibilityState === 'visible') {
      phys.lastTs = 0;
      phys.rafId = requestAnimationFrame(stepPhysics);
    }
  }

  // --- Dial Ticks Init ---
  (function buildDialTicks() {
    const ticks = el('dialTicks');
    for (let deg = -20; deg <= 20; deg += 5) {
      const rad = (deg - 90) * Math.PI / 180;
      const r1 = deg === 0 ? 46 : (deg % 10 === 0 ? 48 : 51);
      const r2 = 57;
      const line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', (FULCRUM_X + Math.cos(rad) * r1).toFixed(1));
      line.setAttribute('y1', (FULCRUM_Y + Math.sin(rad) * r1).toFixed(1));
      line.setAttribute('x2', (FULCRUM_X + Math.cos(rad) * r2).toFixed(1));
      line.setAttribute('y2', (FULCRUM_Y + Math.sin(rad) * r2).toFixed(1));
      if (deg === 0) {
        line.setAttribute('stroke', '#2f5e48');
        line.setAttribute('stroke-width', '2.2');
      }
      ticks.appendChild(line);
    }
  })();

  // --- i18n Helpers ---
  function currentLang() {
    return app.langChoice || detectLanguage(navigator.languages, navigator.language);
  }
  function tDict() {
    return messages[currentLang()] || messages.en;
  }
  function formatMsg(key, vars) {
    let text = tDict()[key] || messages.en[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll('{' + k + '}', String(v));
      }
    }
    return text;
  }
  // Safe bold-segment renderer (creates text & <strong> DOM nodes only; zero innerHTML).
  function renderBoldText(node, raw) {
    node.replaceChildren();
    const parts = String(raw || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        node.appendChild(strong);
      } else if (part) {
        node.appendChild(document.createTextNode(part));
      }
    }
  }

  function translate() {
    const code = currentLang();
    const t = tDict();
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle;
    el('appTitle').textContent = t.appTitle;
    el('version').textContent = RELEASE;
    const langSel = el('language');
    langSel.options[0].textContent = t.auto;
    langSel.value = app.langChoice || 'auto';

    el('language').setAttribute('aria-label', t.language);
    el('help').setAttribute('aria-label', t.help);
    el('close').setAttribute('aria-label', t.close);
    el('closeLevels').setAttribute('aria-label', t.close);
    el('shareBtn').setAttribute('aria-label', t.share);
    el('shareBtn').setAttribute('title', t.share);
    el('prevLevel').setAttribute('aria-label', t.prevLevel);
    el('nextLevel').setAttribute('aria-label', t.nextLevel);
    el('leftPanGroup').setAttribute('aria-label', t.panAriaLeft);
    el('rightPanGroup').setAttribute('aria-label', t.panAriaRight);
    el('addX').setAttribute('aria-label', t.mysteryX);

    for (const node of document.querySelectorAll('[data-text]')) {
      const k = node.dataset.text;
      if (t[k]) node.textContent = t[k];
    }

    renderBoldText(el('helpIntro'), t.helpIntro);
    renderBoldText(el('helpPlay'), t.helpPlay);
    renderBoldText(el('helpSandbox'), t.helpSandbox);
    renderBoldText(el('helpSound'), t.helpSound);

    const fb = el('feedback');
    if (fb) {
      const params = new URLSearchParams({ app: 'balance-beam', v: RELEASE, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    const more = el('moreApps');
    if (more) {
      more.setAttribute('aria-label', t.moreApps);
    }

    el('toggleXVis').textContent = app.hideX ? t.showX : t.hideX;
    el('soundToggle').checked = app.sound;
    render();
  }

  // --- Toast (Top Layer compatible) ---
  function showToast(text) {
    const toast = el('toast');
    toast.textContent = text;
    toast.hidden = false;
    if (typeof toast.showPopover === 'function') {
      try { toast.showPopover(); } catch {}
    }
    clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(() => {
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
      toast.hidden = true;
    }, 2000);
  }

  // --- Set Status Line ---
  function setStatus(key, vars = null, tone = '') {
    app.statusKey = key;
    app.statusVars = vars;
    app.statusTone = tone;
    const line = el('statusLine');
    line.textContent = key ? formatMsg(key, vars) : '';
    line.className = 'status-line' + (tone ? ' is-' + tone : '');
  }

  // --- SVG Item Rendering inside Pans ---
  function weightSize(val) {
    if (window.matchMedia('(max-width: 600px), (max-height: 540px)').matches) {
      if (val >= 10) return { w: 36, h: 34 };
      if (val >= 5) return { w: 32, h: 31 };
      if (val >= 2) return { w: 28, h: 28 };
      return { w: 26, h: 26 };
    }
    if (val >= 10) return { w: 30, h: 31 };
    if (val >= 5) return { w: 26, h: 27 };
    if (val >= 2) return { w: 22, h: 22 };
    return { w: 19, h: 19 };
  }

  function makeSvg(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function renderPanItems(containerId, side, xCount, numAmount, groups = 0) {
    const host = el(containerId);
    host.replaceChildren();
    const t = tDict();
    const canRemove = (app.mode === 'sandbox' && app.sandboxPhase === 'build')
      || (app.mode === 'levels' && currentLevel().kind === 'balance');

    const weights = groups > 1 && numAmount % groups === 0
      ? decomposeWeightsGrouped(numAmount, groups)
      : decomposeWeights(numAmount);

    const items = [];
    for (let i = 0; i < xCount; i++) items.push({ kind: 'x', val: 1, w: 30, h: 30 });
    for (const wv of weights) {
      const dim = weightSize(wv);
      items.push({ kind: 'num', val: wv, w: dim.w, h: dim.h });
    }
    if (!items.length) return;

    // Layout items cleanly in stacked rows seated on pan rim (y = 105)
    const maxRowWidth = 166;
    const gap = 4;
    if (groups > 1 && numAmount % groups === 0 && xCount % groups === 0) {
      const perX = xCount / groups;
      const perW = decomposeWeights(numAmount / groups);
      const groupItems = [];
      for (let gIdx = 0; gIdx < groups; gIdx++) {
        const chunk = [];
        for (let k = 0; k < perX; k++) chunk.push({ kind: 'x', val: 1, w: 28, h: 28 });
        for (const wv of perW) {
          const dim = weightSize(wv);
          chunk.push({ kind: 'num', val: wv, w: dim.w, h: dim.h });
        }
        groupItems.push(chunk);
      }
      const totalItems = groupItems.reduce((s, c) => s + c.length, 0);
      if (totalItems > 0 && totalItems <= 18) {
        const colGap = groups >= 4 ? 7 : 11;
        const gWidths = groupItems.map(c => c.reduce((s, it, i) => s + it.w + (i ? 2 : 0), 0));
        const totalSingleW = gWidths.reduce((s, w) => s + w, 0) + colGap * (groups - 1);
        const useSingleRow = totalSingleW <= 188;
        if (useSingleRow) {
          let gx = -totalSingleW / 2;
          groupItems.forEach((chunk, gIdx) => {
            const gw = gWidths[gIdx];
            const box = makeSvg('rect', {
              x: (gx - 3).toFixed(1),
              y: 66,
              width: (gw + 6).toFixed(1),
              height: 39,
              rx: 6,
              fill: 'rgba(47,94,72,0.08)',
              stroke: '#2f5e48',
              'stroke-width': 1.2,
              'stroke-dasharray': '3 2'
            });
            host.appendChild(box);
            let ix = gx;
            for (const it of chunk) {
              const g = makeSvg('g', {
                class: canRemove ? 'piece-node' : '',
                transform: `translate(${ix.toFixed(1)} ${(102 - it.h).toFixed(1)})`
              });
              if (canRemove) {
                g.setAttribute('role', 'button');
                g.setAttribute('tabindex', '0');
                g.setAttribute('aria-label', `${it.kind === 'x' ? 'x' : it.val} — ${t.removePiece}`);
                const removeHandler = ev => {
                  ev.stopPropagation();
                  removePieceFromSide(side, it.kind, it.val);
                };
                g.addEventListener('click', removeHandler);
                g.addEventListener('keydown', ev => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    removeHandler(ev);
                  }
                });
              }
              if (it.kind === 'x') {
                g.append(makeSvg('rect', { x: 0, y: 0, width: it.w, height: it.h, rx: 4, fill: 'url(#woodBlock)', stroke: '#8c6e46', 'stroke-width': 1.1 }));
                const txt = makeSvg('text', { x: it.w / 2, y: it.h / 2 + 5, 'text-anchor': 'middle', 'font-family': 'Georgia, "Times New Roman", serif', 'font-style': 'italic', 'font-weight': 700, 'font-size': 16, fill: '#2a2620' });
                txt.textContent = (!app.hideX && app.mode === 'sandbox') ? String(app.board.x) : 'x';
                g.append(txt);
              } else {
                g.append(
                  makeSvg('circle', { cx: it.w / 2, cy: -2, r: 2.8, fill: '#d6b162', stroke: '#6b4e1c', 'stroke-width': 0.7 }),
                  makeSvg('rect', { x: 0, y: 0, width: it.w, height: it.h, rx: 3, fill: 'url(#brassWeight)', stroke: '#6b4e1c', 'stroke-width': 0.9 })
                );
                const txt = makeSvg('text', { x: it.w / 2, y: it.h / 2, 'dominant-baseline': 'central', 'text-anchor': 'middle', 'font-size': it.val >= 10 ? 10.5 : 11.5, 'font-weight': 700, fill: '#2b200e' });
                txt.textContent = String(it.val);
                g.append(txt);
              }
              host.appendChild(g);
              ix += it.w + 2;
            }
            gx += gw + colGap;
          });
          return;
        }
      }
    }
    const rows = [];
    let cur = [], curW = 0;
    for (const it of items) {
      const needed = cur.length ? it.w + gap : it.w;
      if (cur.length && curW + needed > maxRowWidth) {
        rows.push({ items: cur, width: curW, maxH: Math.max(...cur.map(i => i.h)) });
        cur = [it];
        curW = it.w;
      } else {
        cur.push(it);
        curW += needed;
      }
    }
    if (cur.length) rows.push({ items: cur, width: curW, maxH: Math.max(...cur.map(i => i.h)) });

    let baseY = 104;
    for (const row of rows) {
      let x = -row.width / 2;
      for (const it of row.items) {
        const yTop = baseY - it.h;
        const g = makeSvg('g', {
          class: canRemove ? 'piece-node' : '',
          transform: `translate(${x.toFixed(1)} ${yTop.toFixed(1)})`
        });
        if (canRemove) {
          g.setAttribute('role', 'button');
          g.setAttribute('tabindex', '0');
          g.setAttribute('aria-label', `${it.kind === 'x' ? 'x' : it.val} — ${t.removePiece}`);
          const removeHandler = ev => {
            ev.stopPropagation();
            removePieceFromSide(side, it.kind, it.val);
          };
          g.addEventListener('click', removeHandler);
          g.addEventListener('keydown', ev => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              removeHandler(ev);
            }
          });
        }
        if (it.kind === 'x') {
          g.append(
            makeSvg('rect', { x: 0, y: 0, width: it.w, height: it.h, rx: 4, fill: 'url(#woodBlock)', stroke: '#8c6e46', 'stroke-width': 1.2 }),
            makeSvg('line', { x1: 4, y1: 7, x2: it.w - 4, y2: 7, stroke: '#b89566', 'stroke-opacity': 0.35, 'stroke-width': 0.8 }),
            makeSvg('line', { x1: 4, y1: it.h - 7, x2: it.w - 4, y2: it.h - 7, stroke: '#b89566', 'stroke-opacity': 0.35, 'stroke-width': 0.8 })
          );
          const txt = makeSvg('text', {
            x: it.w / 2, y: it.h / 2 + 5.5,
            'text-anchor': 'middle',
            'font-family': 'Georgia, "Times New Roman", serif',
            'font-style': 'italic',
            'font-weight': 700,
            'font-size': 17,
            fill: '#2a2620'
          });
          txt.textContent = (!app.hideX && app.mode === 'sandbox') ? String(app.board.x) : 'x';
          g.append(txt);
        } else {
          // Machined brass weight with top knob
          g.append(
            makeSvg('circle', { cx: it.w / 2, cy: -2.2, r: 3.1, fill: '#d6b162', stroke: '#6b4e1c', 'stroke-width': 0.8 }),
            makeSvg('rect', { x: 0, y: 0, width: it.w, height: it.h, rx: 3.5, fill: 'url(#brassWeight)', stroke: '#6b4e1c', 'stroke-width': 1 }),
            makeSvg('rect', { x: 2, y: 1.5, width: it.w - 4, height: 1.6, rx: 0.8, fill: '#f7e5b6', opacity: 0.55 })
          );
          const txt = makeSvg('text', {
            x: it.w / 2, y: it.h / 2, 'dominant-baseline': 'central',
            'text-anchor': 'middle',
            'font-size': it.val >= 10 ? 11.5 : 12,
            'font-weight': 700,
            fill: '#2b200e',
            style: 'font-variant-numeric:tabular-nums'
          });
          txt.textContent = String(it.val);
          g.append(txt);
        }
        host.appendChild(g);
        x += it.w + gap;
      }
      baseY -= row.maxH + 3;
    }
  }

  // --- Level & Mode Management ---
  function currentLevel() {
    return LEVELS[app.levelIndex];
  }

  function loadLevel(index, silent = false) {
    const target = Math.max(0, Math.min(LEVELS.length - 1, index));
    if (resumeWorkspace('level-' + target)) return;
    app.mode = 'levels';
    app.levelIndex = target;
    const lvl = currentLevel();
    app.board = { lx: lvl.lx, ln: lvl.ln, rx: lvl.rx, rn: lvl.rn, x: lvl.x };
    app.history = [];
    app.hideX = true;
    app.suggested = null;
    app.dividePreview = 0;
    app.solvedBannerShown = false;
    app.targetPan = lvl.ln > lvl.rn ? 'right' : 'left';
    app.wasBalanced = computeTotals(app.board, app.board.x).left === computeTotals(app.board, app.board.x).right;
    setStatus(lvl.kind === 'balance' ? 'introBalance' : 'introSolve');
    persistState({ lastLevel: app.levelIndex });
    setTargetTilt(silent ? 0 : (lvl.kind === 'balance' ? 1.5 : 0));
    render();
  }

  function enterSandbox(customState) {
    if (resumeWorkspace('sandbox', Boolean(customState))) return;
    app.mode = 'sandbox';
    if (customState) {
      app.board = { lx: customState.lx, ln: customState.ln, rx: customState.rx, rn: customState.rn, x: customState.x };
      app.sandboxPhase = 'solve';
      app.sandboxInitial = { ...app.board };
      app.hideX = true;
      setStatus('solveHintSandbox');
    } else {
      app.board = { lx: 0, ln: 0, rx: 0, rn: 0, x: 4 };
      app.sandboxPhase = 'build';
      app.sandboxInitial = null;
      app.hideX = false;
      app.targetPan = 'left';
      setStatus('buildHint');
    }
    app.history = [];
    app.suggested = null;
    app.dividePreview = 0;
    app.solvedBannerShown = false;
    app.wasBalanced = computeTotals(app.board, app.board.x).left === computeTotals(app.board, app.board.x).right;
    setTargetTilt(0);
    render();
  }

  function toggleSandboxPhase() {
    if (app.mode !== 'sandbox') return;
    if (app.sandboxPhase === 'build') {
      const totals = computeTotals(app.board, app.board.x);
      const hasUniqueX = (app.board.lx > 0 || app.board.rx > 0) && app.board.lx !== app.board.rx;
      if (totals.left !== totals.right || !hasUniqueX || totals.left === 0) {
        playGentleError();
        if (totals.left === totals.right && app.board.lx === app.board.rx && app.board.lx > 0) {
          setStatus('sameCount', { n: app.board.lx }, 'error');
        } else {
          setStatus('needBalanceToSolve', null, 'error');
        }
        return;
      }
      app.sandboxInitial = { ...app.board };
      app.sandboxPhase = 'solve';
      app.hideX = true;
      app.history = [];
      app.suggested = null;
      app.dividePreview = 0;
      app.solvedBannerShown = false;
      playWoodTock();
      setStatus('solveHintSandbox');
      checkAfterMove(true);
    } else {
      app.sandboxPhase = 'build';
      app.suggested = null;
      app.dividePreview = 0;
      app.solvedBannerShown = false;
      playWoodTock();
      setStatus('buildHint');
      render();
    }
  }

  function pushUndo() {
    app.history.push({ ...app.board });
    if (app.history.length > 60) app.history.shift();
  }

  function checkAfterMove(prevBalanced, impulse = 0) {
    const totals = computeTotals(app.board, app.board.x);
    const nowBalanced = totals.left === totals.right;
    const isLevelMode = app.mode === 'levels';
    const lvl = currentLevel();
    const solved = isLevelMode
      ? solveState(app.board, lvl.kind)
      : (app.sandboxPhase === 'solve' && solveState(app.board, 'solve'));

    setTargetTilt(impulse);

    if (!solved) {
      app.solvedBannerShown = false;
    }

    if (solved && !app.solvedBannerShown) {
      app.solvedBannerShown = true;
      if (isLevelMode) {
        app.solved.add(lvl.id);
        persistState({}, lvl.id);
      }
      playBrassResonance();
      triggerBalancePulse();
      const isFinalLevel = isLevelMode && app.levelIndex === LEVELS.length - 1;
      setStatus(isFinalLevel ? 'allSolved' : 'solvedLabel', null, 'solved');
    } else if (nowBalanced && !prevBalanced) {
      playBrassResonance();
      triggerBalancePulse();
    }
    app.wasBalanced = nowBalanced;
    render();
  }

  function addPieceToTarget(kind, val) {
    const targets = app.targetPan === 'both' ? ['left', 'right'] : [app.targetPan];
    // Bounds check
    for (const side of targets) {
      if (kind === 'x' && ((side === 'left' ? app.board.lx : app.board.rx) >= 8)) {
        playGentleError();
        setStatus('errFull', null, 'error');
        return;
      }
      if (kind === 'num' && ((side === 'left' ? app.board.ln : app.board.rn) + val > 40)) {
        playGentleError();
        setStatus('errFull', null, 'error');
        return;
      }
    }
    pushUndo();
    const prevBal = computeTotals(app.board, app.board.x).left === computeTotals(app.board, app.board.x).right;
    for (const side of targets) {
      if (kind === 'x') {
        if (side === 'left') app.board.lx += 1;
        else app.board.rx += 1;
      } else {
        if (side === 'left') app.board.ln += val;
        else app.board.rn += val;
      }
    }
    app.suggested = null;
    if (kind === 'x') playWoodTock();
    else playBrassClink(val);
    const impulse = app.targetPan === 'left' ? -1.8 : app.targetPan === 'right' ? 1.8 : 0.4;
    if (app.targetPan === 'both' && kind === 'num') setStatus('didAdd', { val });
    else setStatus('');
    checkAfterMove(prevBal, impulse);
  }

  function removePieceFromSide(side, kind, val) {
    pushUndo();
    const prevBal = computeTotals(app.board, app.board.x).left === computeTotals(app.board, app.board.x).right;
    if (kind === 'x') {
      if (side === 'left' && app.board.lx > 0) app.board.lx -= 1;
      else if (side === 'right' && app.board.rx > 0) app.board.rx -= 1;
      playWoodTock();
    } else {
      if (side === 'left') app.board.ln = Math.max(0, app.board.ln - val);
      else app.board.rn = Math.max(0, app.board.rn - val);
      playBrassClink(val);
    }
    app.suggested = null;
    const impulse = side === 'left' ? 1.5 : -1.5;
    setStatus('');
    checkAfterMove(prevBal, impulse);
  }

  function handleAxiom(op, val) {
    if (app.mode === 'levels' && currentLevel().kind === 'balance') return;
    const res = applyBothSidesOp(app.board, op, val);
    if (!res.ok) {
      playGentleError();
      setTargetTilt(res.side === 'left' ? -2.2 : res.side === 'right' ? 2.2 : 1.0);
      if (res.reason === 'leftTooLow') setStatus('errLeftLow', { have: res.have }, 'error');
      else if (res.reason === 'rightTooLow') setStatus('errRightLow', { have: res.have }, 'error');
      else if (res.reason === 'leftNoX') setStatus('errLeftNoX', null, 'error');
      else if (res.reason === 'rightNoX') setStatus('errRightNoX', null, 'error');
      else if (res.reason === 'notDivisible') setStatus('errNotDiv', { bad: res.bad, div: res.div }, 'error');
      else setStatus('errFull', null, 'error');
      return;
    }
    pushUndo();
    const prevBal = computeTotals(app.board, app.board.x).left === computeTotals(app.board, app.board.x).right;
    app.board = res.state;
    app.suggested = null;
    app.dividePreview = 0;

    if (op === 'div') {
      playBrassDivide(val);
      setStatus('didDiv', { val });
    } else if (op === 'subX') {
      playWoodTock();
      setStatus('didSubX');
    } else {
      playBrassClink(val);
      setStatus('didSub', { val });
    }
    // Gentle equilibrium bob to physically signify equal removal
    checkAfterMove(prevBal, op === 'div' ? 3.2 : 2.1);
  }

  function handleUndo() {
    if (!app.history.length) return;
    app.board = app.history.pop();
    app.suggested = null;
    app.dividePreview = 0;
    app.solvedBannerShown = false;
    playWoodTock();
    setStatus('didUndo');
    setTargetTilt(0);
    render();
  }

  function handleReset() {
    if (app.mode === 'levels') {
      const lvl = currentLevel();
      const same = app.board.lx === lvl.lx && app.board.ln === lvl.ln && app.board.rx === lvl.rx && app.board.rn === lvl.rn;
      if (!same) pushUndo();
      app.board = { lx: lvl.lx, ln: lvl.ln, rx: lvl.rx, rn: lvl.rn, x: lvl.x };
      app.suggested = null;
      app.dividePreview = 0;
      app.solvedBannerShown = false;
      app.targetPan = lvl.ln > lvl.rn ? 'right' : 'left';
      setStatus('didReset');
      setTargetTilt(0);
      render();
    } else if (app.sandboxPhase === 'solve' && app.sandboxInitial) {
      pushUndo();
      app.board = { ...app.sandboxInitial };
      app.suggested = null;
      app.dividePreview = 0;
      app.solvedBannerShown = false;
      setStatus('didReset');
      setTargetTilt(0);
      render();
    } else {
      pushUndo();
      app.board = { lx: 0, ln: 0, rx: 0, rn: 0, x: app.board.x };
      app.suggested = null;
      app.dividePreview = 0;
      app.solvedBannerShown = false;
      setStatus('didReset');
      setTargetTilt(0);
      render();
    }
    playWoodTock();
  }

  function handleHint() {
    if (app.mode === 'sandbox' && app.sandboxPhase === 'build') {
      setStatus('buildHint', null, 'hint');
      return;
    }
    const kind = app.mode === 'levels' ? currentLevel().kind : 'solve';
    const hint = suggestHint(app.board, kind);
    if (!hint) {
      if (app.mode === 'sandbox') setStatus('buildHint', null, 'hint');
      return;
    }
    app.suggested = hint;
    clearTimeout(app.hintTimer);
    app.hintTimer = setTimeout(() => { app.suggested = null; render(); }, 3200);
    const t = tDict();
    if (hint.op === 'addSide') {
      app.targetPan = hint.side;
      setStatus('hintAdd', { side: hint.side === 'left' ? t.leftPan : t.rightPan, val: hint.val }, 'hint');
    } else if (hint.op === 'subX') {
      setStatus('hintSubX', null, 'hint');
    } else if (hint.op === 'sub') {
      setStatus('hintSub', { val: hint.val }, 'hint');
    } else if (hint.op === 'div') {
      setStatus('hintDiv', { val: hint.val }, 'hint');
    }
    render();
  }

  function handleShare() {
    const t = tDict();
    let hash;
    if (app.mode === 'levels') {
      hash = buildLevelHash(app.levelIndex);
    } else {
      const shareBoard = (app.sandboxPhase === 'solve' && app.sandboxInitial) ? app.sandboxInitial : app.board;
      hash = buildPuzzleHash(shareBoard);
      if (!parsePuzzleHash(hash)) {
        playGentleError();
        setStatus('shareInvalid', null, 'error');
        showToast(t.shareInvalid);
        return;
      }
    }
    let url;
    if (location.protocol === 'file:') {
      url = 'https://peterkuo.github.io/balance-beam/' + hash;
    } else {
      const u = new URL(location.href);
      u.searchParams.delete('from');
      u.searchParams.delete('__launch');
      u.searchParams.set('lang', currentLang());
      u.hash = hash;
      url = u.toString();
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(
        () => showToast(t.copied),
        () => fallbackShare(url)
      );
    } else {
      fallbackShare(url);
    }
  }

  function copyLocally(value) {
    const box = document.createElement('textarea');
    const focus = document.activeElement;
    box.value = value;
    box.readOnly = true;
    box.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(box);
    try {
      box.select();
      return document.execCommand('copy');
    } catch { return false; }
    finally { box.remove(); focus?.focus({ preventScroll: true }); }
  }

  function fallbackShare(url) {
    const t = tDict();
    if (copyLocally(url)) return showToast(t.copied);
    if (typeof navigator.share === 'function') {
      try {
        navigator.share({ title: t.appTitle, url }).catch(() => {});
        return;
      } catch {}
    }
    showToast(t.copyFailed);
  }

  // --- Main Render ---
  function render() {
    const t = tDict();
    const isLevels = app.mode === 'levels';
    const isSandboxBuild = !isLevels && app.sandboxPhase === 'build';
    const isSandboxSolve = !isLevels && app.sandboxPhase === 'solve';
    const lvl = currentLevel();
    const isBalanceIntro = isLevels && lvl.kind === 'balance';
    const eq = formatEquation(app.board, app.board.x);
    const balanced = eq.diff === 0;
    const isSolved = isLevels
      ? solveState(app.board, lvl.kind)
      : (isSandboxSolve && solveState(app.board, 'solve'));

    // Mode tabs & meta bars
    el('modeChallenges').setAttribute('aria-selected', String(isLevels));
    el('modeSandbox').setAttribute('aria-selected', String(!isLevels));
    el('levelNav').hidden = !isLevels;
    el('sandboxMeta').hidden = isLevels;

    el('levelNum').textContent = String(app.levelIndex + 1).padStart(2, '0') + ' / ' + String(LEVELS.length).padStart(2, '0');
    el('levelStage').textContent = t['stage' + lvl.stage] || '';
    el('prevLevel').disabled = app.levelIndex <= 0;
    el('nextLevel').disabled = app.levelIndex >= LEVELS.length - 1;

    el('xValueDisplay').textContent = app.hideX && !isSolved ? '?' : String(app.board.x);
    el('xDec').disabled = app.hideX || isSandboxSolve;
    el('xInc').disabled = app.hideX || isSandboxSolve;
    el('toggleXVis').textContent = app.hideX ? t.showX : t.hideX;
    el('toggleXVis').hidden = isSolved && isSandboxSolve;
    el('toggleXVis').setAttribute('aria-pressed', String(!app.hideX));

    const phaseBtn = el('sandboxPhaseBtn');
    phaseBtn.textContent = isSandboxBuild ? t.startSolve : t.editPuzzle;
    phaseBtn.classList.toggle('is-primary-chip', isSandboxBuild);

    // Equation readout
    el('eqLeft').textContent = eq.leftText;
    el('eqOp').textContent = eq.op;
    el('eqOp').className = 'eq-op' + (balanced ? ' is-balanced' : '');
    el('eqRight').textContent = eq.rightText;
    el('equation').className = 'equation' + (isSolved ? ' is-solved' : '');
    el('scaleSvg').setAttribute('aria-label', formatMsg('scaleAria', { eq: `${eq.leftText} ${eq.op} ${eq.rightText}` }));

    // Balance indicator badge
    const badge = el('balanceBadge');
    badge.className = 'balance-badge' + (balanced ? ' is-balanced' : '');
    el('balanceText').textContent = isSolved
      ? (eq.solvedValue !== null ? `${t.solvedLabel} · x = ${eq.solvedValue}` : t.solvedLabel)
      : balanced ? t.balanced : (eq.diff > 0 ? t.leftHeavy : t.rightHeavy);

    // Zero dial visual state
    el('zeroDot').setAttribute('fill', balanced ? '#2f5e48' : '#8b6626');
    el('zeroHalo').setAttribute('opacity', balanced ? '0.18' : '0');

    // Active pan SVG highlight when placing weights
    const showPanHighlight = isBalanceIntro || isSandboxBuild;
    el('leftPanGroup').classList.toggle('is-active-pan', showPanHighlight && (app.targetPan === 'left' || app.targetPan === 'both'));
    el('rightPanGroup').classList.toggle('is-active-pan', showPanHighlight && (app.targetPan === 'right' || app.targetPan === 'both'));

    // Controls visibility
    el('placeControls').hidden = !(isBalanceIntro || isSandboxBuild);
    el('addX').hidden = isBalanceIntro;
    el('targetBoth').hidden = isBalanceIntro;
    el('axiomControls').hidden = isBalanceIntro || isSandboxBuild;

    // Dynamic division button for coefficients 5..8
    const coef = Math.max(app.board.lx, app.board.rx);
    const divDyn = el('divDynamic');
    if (coef >= 5 && coef <= 8) {
      divDyn.hidden = false;
      divDyn.dataset.val = String(coef);
      divDyn.textContent = '÷' + coef;
    } else {
      divDyn.hidden = true;
    }

    for (const [id, pan] of [['targetLeft', 'left'], ['targetRight', 'right'], ['targetBoth', 'both']]) {
      el(id).setAttribute('aria-pressed', String(app.targetPan === pan));
    }

    // Highlight suggested hint chip
    for (const btn of document.querySelectorAll('.weight-btn, .op-btn')) {
      btn.classList.remove('is-suggested');
    }
    if (app.suggested) {
      if (app.suggested.op === 'addSide') {
        const hit = el('add' + app.suggested.val);
        if (hit) hit.classList.add('is-suggested');
      } else if (app.suggested.op === 'subX') {
        el('subX').classList.add('is-suggested');
      } else if (app.suggested.op === 'sub') {
        const hit = el('sub' + app.suggested.val);
        if (hit) hit.classList.add('is-suggested');
      } else if (app.suggested.op === 'div') {
        const hit = el('div' + app.suggested.val) || (!divDyn.hidden && Number(divDyn.dataset.val) === app.suggested.val ? divDyn : null);
        if (hit) hit.classList.add('is-suggested');
      }
    }

    // Subtle visual muting for non-applicable both-sides axiom ops (kept clickable for learning!)
    for (const btn of document.querySelectorAll('.op-btn')) {
      if (btn.hidden) continue;
      const op = btn.dataset.op;
      const val = Number(btn.dataset.val);
      const valid = applyBothSidesOp(app.board, op, val).ok;
      btn.classList.toggle('is-muted', !valid);
    }

    // Render SVG pan weights (show equal dashed groups when hinting or hovering ÷d)
    const activePreview = app.dividePreview > 1 && canDivideEqually(app.board, app.dividePreview) ? app.dividePreview : 0;
    const divGroups = activePreview
      || ((app.suggested?.op === 'div' && canDivideEqually(app.board, app.suggested.val)) ? app.suggested.val : 0);
    renderPanItems('leftItems', 'left', app.board.lx, app.board.ln, divGroups);
    renderPanItems('rightItems', 'right', app.board.rx, app.board.rn, divGroups);

    // Show numeric pan totals in Balance Intro or Sandbox when x is revealed
    const showTotal = isBalanceIntro || (!isLevels && !app.hideX);
    el('leftPanTotal').textContent = showTotal ? String(eq.leftTotal) : '';
    el('rightPanTotal').textContent = showTotal ? String(eq.rightTotal) : '';

    // Status strip
    if (isSolved && isSandboxSolve) {
      el('statusLine').textContent = t.solvedLabel + ' · x = ' + app.board.x;
      el('statusLine').className = 'status-line is-solved';
    } else if (app.statusKey) {
      el('statusLine').textContent = formatMsg(app.statusKey, app.statusVars);
      el('statusLine').className = 'status-line' + (app.statusTone ? ' is-' + app.statusTone : '');
    } else {
      el('statusLine').textContent = '';
      el('statusLine').className = 'status-line';
    }

    // Undo / Next CTA (separate row so util-row never jumps)
    el('undoBtn').disabled = app.history.length === 0;
    const showNext = isLevels && isSolved;
    el('ctaRow').hidden = !showNext;
    if (showNext) {
      el('nextCta').textContent = app.levelIndex < LEVELS.length - 1 ? t.nextLevel : t.trySandbox;
    }
  }

  function renderLevelsDialog() {
    const grid = el('levelsGrid');
    grid.replaceChildren();
    const t = tDict();
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const solved = app.solved.has(lvl.id);
      btn.className = 'lvl-card' + (idx === app.levelIndex ? ' is-current' : '') + (solved ? ' is-solved' : '');
      const top = document.createElement('div');
      top.className = 'lvl-card-top';
      const num = document.createElement('span');
      num.textContent = String(idx + 1).padStart(2, '0') + ' · ' + (t['stage' + lvl.stage] || '');
      top.appendChild(num);
      if (solved) {
        const dot = document.createElement('span');
        dot.className = 'lvl-dot';
        dot.setAttribute('aria-hidden', 'true');
        top.appendChild(dot);
      }
      const eqText = document.createElement('div');
      eqText.className = 'lvl-card-eq';
      eqText.dir = 'ltr';
      const fmt = formatEquation(lvl, lvl.x);
      eqText.textContent = lvl.kind === 'balance'
        ? `${fmt.leftText} ? ${fmt.rightText}`
        : `${fmt.leftText} = ${fmt.rightText}`;
      btn.append(top, eqText);
      btn.onclick = () => {
        el('levelsDialog').close();
        loadLevel(idx);
      };
      grid.appendChild(btn);
    });
  }

  const compactLabels = window.matchMedia('(max-width: 600px), (max-height: 540px)');
  compactLabels.addEventListener?.('change', () => render());

  // --- Wire Controls ---
  const langSel = el('language');
  langSel.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    langSel.add(new Option(text.name, code));
  }
  langSel.onchange = () => {
    app.langChoice = matchLanguage(langSel.value);
    saveLanguage(app.langChoice);
    if (location.protocol !== 'file:') {
      const u = new URL(location.href);
      u.searchParams.delete('lang');
      history.replaceState(null, '', u);
    }
    translate();
  };

  el('help').onclick = () => el('helpDialog').showModal();
  el('shareBtn').onclick = handleShare;
  el('openLevels').onclick = () => {
    renderLevelsDialog();
    el('levelsDialog').showModal();
  };

  el('modeChallenges').onclick = () => loadLevel(app.levelIndex);
  el('modeSandbox').onclick = () => enterSandbox();
  el('sandboxPhaseBtn').onclick = toggleSandboxPhase;
  el('prevLevel').onclick = () => loadLevel(app.levelIndex - 1);
  el('nextLevel').onclick = () => loadLevel(app.levelIndex + 1);
  el('nextCta').onclick = () => {
    if (app.levelIndex < LEVELS.length - 1) loadLevel(app.levelIndex + 1);
    else enterSandbox();
  };

  el('targetLeft').onclick = () => { app.targetPan = 'left'; render(); };
  el('targetRight').onclick = () => { app.targetPan = 'right'; render(); };
  el('targetBoth').onclick = () => { app.targetPan = 'both'; render(); };

  // Clicking empty pan area selects that pan as target (in Balance Intro / Sandbox Build)
  for (const [id, side] of [['leftPanGroup', 'left'], ['rightPanGroup', 'right']]) {
    const pan = el(id);
    pan.addEventListener('click', () => {
      if ((app.mode === 'sandbox' && app.sandboxPhase === 'build') || (app.mode === 'levels' && currentLevel().kind === 'balance')) {
        app.targetPan = side;
        render();
      }
    });
    pan.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        if ((app.mode === 'sandbox' && app.sandboxPhase === 'build') || (app.mode === 'levels' && currentLevel().kind === 'balance')) {
          ev.preventDefault();
          app.targetPan = side;
          render();
        }
      }
    });
  }

  el('addX').onclick = () => addPieceToTarget('x', 1);
  for (const [id, val] of [['add1', 1], ['add2', 2], ['add5', 5], ['add10', 10]]) {
    el(id).onclick = () => addPieceToTarget('num', val);
  }

  for (const [id, op, val] of [
    ['sub1', 'sub', 1], ['sub2', 'sub', 2], ['sub5', 'sub', 5],
    ['subX', 'subX', 1]
  ]) {
    el(id).onclick = () => handleAxiom(op, val);
  }

  for (const id of ['div2', 'div3', 'div4', 'divDynamic']) {
    const btn = el(id);
    btn.onclick = () => handleAxiom('div', Number(btn.dataset.val));
    const showPreview = () => {
      const d = Number(btn.dataset.val);
      if (canDivideEqually(app.board, d)) {
        app.dividePreview = d;
        render();
      }
    };
    const clearPreview = () => {
      if (app.dividePreview !== 0) {
        app.dividePreview = 0;
        render();
      }
    };
    btn.addEventListener('pointerenter', showPreview);
    btn.addEventListener('focus', showPreview);
    btn.addEventListener('pointerleave', clearPreview);
    btn.addEventListener('blur', clearPreview);
  }

  el('xDec').onclick = () => {
    if (app.hideX || (app.mode === 'sandbox' && app.sandboxPhase === 'solve')) return;
    app.board.x = Math.max(1, app.board.x - 1);
    setTargetTilt(0);
    render();
  };
  el('xInc').onclick = () => {
    if (app.hideX || (app.mode === 'sandbox' && app.sandboxPhase === 'solve')) return;
    app.board.x = Math.min(20, app.board.x + 1);
    setTargetTilt(0);
    render();
  };
  el('toggleXVis').onclick = () => {
    app.hideX = !app.hideX;
    render();
  };

  el('undoBtn').onclick = handleUndo;
  el('hintBtn').onclick = handleHint;
  el('resetBtn').onclick = handleReset;
  el('reloadBtn').onclick = () => {
    el('errorBar').hidden = true;
    app.history = [];
    if (location.protocol === 'file:') {
      loadLevel(0);
    } else {
      location.assign(location.href);
    }
  };

  el('soundToggle').onchange = () => {
    app.sound = el('soundToggle').checked;
    persistState({ sound: app.sound });
    if (app.sound) playBrassClink(2);
    else suspendAudio();
  };

  // Keyboard shortcuts (`?` opens Help, `Escape` closes dialogs naturally, Ctrl/Cmd+Z undo, arrows switch levels)
  document.addEventListener('keydown', ev => {
    if (ev.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(ev.target.tagName)) return;
    if (ev.key === '?' && !el('helpDialog').open) {
      ev.preventDefault();
      el('helpDialog').showModal();
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
      ev.preventDefault();
      handleUndo();
    } else if (app.mode === 'levels' && !el('helpDialog').open && !el('levelsDialog').open && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      if (ev.key === 'ArrowLeft' && app.levelIndex > 0) {
        ev.preventDefault();
        loadLevel(app.levelIndex - 1);
      } else if (ev.key === 'ArrowRight' && app.levelIndex < LEVELS.length - 1) {
        ev.preventDefault();
        loadLevel(app.levelIndex + 1);
      }
    }
  });

  window.addEventListener('hashchange', () => {
    const parsed = parsePuzzleHash(location.hash);
    if (parsed?.mode === 'custom') enterSandbox(parsed);
    else if (parsed?.mode === 'level') loadLevel(parsed.levelIndex);
  });
  window.addEventListener('languagechange', () => { if (!app.langChoice) translate(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (phys.rafId) { cancelAnimationFrame(phys.rafId); phys.rafId = 0; }
      suspendAudio();
    } else if (Math.abs(phys.target - phys.angle) > 0.02 || Math.abs(phys.vel) > 0.02) {
      phys.lastTs = 0;
      phys.rafId = requestAnimationFrame(stepPhysics);
    }
  });
  window.addEventListener('pagehide', () => {
    if (phys.rafId) { cancelAnimationFrame(phys.rafId); phys.rafId = 0; }
    closeAudio();
  });

  // Initial load (respects deep-link hash if present)
  const initialHash = parsePuzzleHash(location.hash);
  if (initialHash?.mode === 'custom') {
    translate();
    enterSandbox(initialHash);
  } else if (initialHash?.mode === 'level') {
    translate();
    loadLevel(initialHash.levelIndex, true);
  } else {
    translate();
    loadLevel(app.levelIndex, true);
  }
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
