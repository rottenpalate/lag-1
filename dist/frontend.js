export function setup(ctx) {
  const ROOT_ID = 'ld-profiler-root';
  const STYLE_ID = 'ld-profiler-styles';
  const NUKE_STYLE_ID = 'ld-css-nuke-style';
  const MAX_LONG_TASKS = 30;

  // Prevent duplicate mounts on hot-reload
  document.getElementById(ROOT_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();
  document.getElementById(NUKE_STYLE_ID)?.remove();

  // --- State ---
  const state = {
    open: false,
    tab: 'overview', // 'overview' | 'tasks' | 'storage'
    nukeActive: false,
    fps: 60,
    minFps: 60,
    fpsHistory: [],
    domCount: 0,
    longTasks: [],
    totalLongTasks: 0,
    worstTaskMs: 0,
    lastScan: null,
    bloatReport: null,
    storageEstimate: null,
  };

  // --- Styles (zero backdrop-filter / heavy shadows) ---
  const styleEl = document.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.textContent = `
    #${ROOT_ID} {
      position: fixed;
      z-index: 2147483640;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 12px;
      line-height: 1.4;
      color: #e6e8ef;
      box-sizing: border-box;
      user-select: none;
      -webkit-user-select: none;
    }
    #${ROOT_ID} * { box-sizing: border-box; }

    #ld-pill {
      position: fixed;
      right: 12px;
      bottom: 72px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: 999px;
      background: rgba(16, 18, 24, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #e6e8ef;
      cursor: grab;
      touch-action: none;
      white-space: nowrap;
    }
    #ld-pill:active { cursor: grabbing; }
    .ld-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #34d399;
      flex-shrink: 0;
    }
    .ld-dot.warn { background: #fbbf24; }
    .ld-dot.bad { background: #f87171; }
    .ld-nuke-tag {
      padding: 1px 5px;
      border-radius: 4px;
      background: #ef4444;
      color: #fff;
      font-size: 10px;
      font-weight: 700;
      display: none;
    }
    .ld-nuke-tag.on { display: inline-block; }

    #ld-panel {
      position: fixed;
      right: 12px;
      bottom: 112px;
      width: min(350px, calc(100vw - 24px));
      max-height: 70vh;
      display: none;
      flex-direction: column;
      background: rgba(15, 17, 23, 0.97);
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 10px;
      overflow: hidden;
    }
    #ld-panel.open { display: flex; }

    .ld-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      background: rgba(255, 255, 255, 0.04);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ld-title { font-weight: 700; font-size: 12px; letter-spacing: 0.3px; }
    .ld-header-actions { display: flex; gap: 6px; }

    .ld-btn {
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #e6e8ef;
      border-radius: 6px;
      padding: 4px 8px;
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .ld-btn:hover { background: rgba(255, 255, 255, 0.15); }
    .ld-btn.danger { background: rgba(239, 68, 68, 0.22); border-color: #ef4444; color: #fecaca; }
    .ld-btn.active { background: #ef4444; border-color: #ef4444; color: #fff; font-weight: 700; }
    .ld-btn.accent { background: rgba(96, 165, 250, 0.2); border-color: #60a5fa; color: #dbeafe; }
    .ld-btn.full { width: 100%; padding: 7px 10px; text-align: center; }

    .ld-tabs {
      display: flex;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ld-tab {
      flex: 1;
      padding: 7px 4px;
      text-align: center;
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      color: #9ca3af;
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
    }
    .ld-tab.active {
      color: #fff;
      border-bottom-color: #60a5fa;
      background: rgba(96, 165, 250, 0.08);
    }

    .ld-body {
      padding: 10px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .ld-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .ld-card {
      background: rgba(255, 255, 255, 0.04);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 6px;
      padding: 6px 8px;
    }
    .ld-label { color: #9ca3af; font-size: 10px; text-transform: uppercase; }
    .ld-val { font-size: 14px; font-weight: 700; margin-top: 2px; }
    .ld-ok { color: #34d399; }
    .ld-warn { color: #fbbf24; }
    .ld-bad { color: #f87171; }
    .ld-muted { color: #9ca3af; font-size: 11px; }

    .ld-badge {
      display: inline-block;
      padding: 0 4px;
      margin-left: 4px;
      border-radius: 3px;
      font-size: 9px;
      font-weight: 700;
      background: rgba(251, 191, 36, 0.2);
      color: #fbbf24;
      border: 1px solid rgba(251, 191, 36, 0.4);
    }

    .ld-list {
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .ld-row {
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.07);
      border-radius: 5px;
      padding: 5px 7px;
      font-size: 11px;
    }
    .ld-row-top {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      align-items: center;
    }
    .ld-key {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 210px;
      color: #dbeafe;
    }
    .ld-bar-bg {
      height: 4px;
      background: rgba(255, 255, 255, 0.08);
      border-radius: 2px;
      margin-top: 4px;
      overflow: hidden;
    }
    .ld-bar-fill {
      height: 100%;
      background: #60a5fa;
    }
  `;
  document.head.appendChild(styleEl);

  // --- Root DOM ---
  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.innerHTML = `
    <div id="ld-pill" title="Tap to open Lag Doctor, drag to move">
      <span class="ld-dot" id="ld-dot"></span>
      <span id="ld-pill-text">-- FPS • -- DOM</span>
      <span class="ld-nuke-tag" id="ld-nuke-tag">CSS OFF</span>
    </div>
    <div id="ld-panel">
      <div class="ld-header">
        <span class="ld-title">LAG DOCTOR</span>
        <div class="ld-header-actions">
          <button class="ld-btn" id="ld-copy-btn">Copy Report</button>
          <button class="ld-btn" id="ld-close-btn">✕</button>
        </div>
      </div>
      <div class="ld-tabs">
        <button class="ld-tab active" data-tab="overview">Overview</button>
        <button class="ld-tab" data-tab="tasks" id="ld-tab-tasks">Freezes (0)</button>
        <button class="ld-tab" data-tab="storage">Storage</button>
      </div>
      <div class="ld-body" id="ld-body"></div>
    </div>
  `;
  document.body.appendChild(root);

  const pillEl = root.querySelector('#ld-pill');
  const dotEl = root.querySelector('#ld-dot');
  const pillTextEl = root.querySelector('#ld-pill-text');
  const nukeTagEl = root.querySelector('#ld-nuke-tag');
  const panelEl = root.querySelector('#ld-panel');
  const bodyEl = root.querySelector('#ld-body');
  const tabTasksEl = root.querySelector('#ld-tab-tasks');
  const copyBtn = root.querySelector('#ld-copy-btn');
  const closeBtn = root.querySelector('#ld-close-btn');

  // --- Helpers ---
  const fmtBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const fmtDom = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`);
  const fpsClass = (fps) => (fps >= 50 ? 'ld-ok' : fps >= 30 ? 'ld-warn' : 'ld-bad');
  const domClass = (n) => (n < 1800 ? 'ld-ok' : n < 3500 ? 'ld-warn' : 'ld-bad');

  const escapeHtml = (str) =>
    String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function describeElement(el, maxClasses = 2) {
    let label = el.tagName.toLowerCase();
    if (el.id) label += `#${el.id}`;
    if (typeof el.className === 'string' && el.className.trim()) {
      const classes = el.className.trim().split(/\s+/).slice(0, maxClasses).join('.');
      if (classes) label += `.${classes}`;
    }
    return label;
  }

  // --- Copy Drawer & Topbar Classes ---
  async function copyDrawerClasses(btn) {
    const selectors = [
      'header',
      'nav',
      'aside',
      '[role="dialog"]',
      '[class*="drawer"]',
      '[class*="sidebar"]',
      '[class*="topbar"]',
      '[class*="nav"]',
      '[class*="tab"]',
      '[class*="panel"]',
    ].join(',');

    const seen = new Set();
    const matches = [];

    document.querySelectorAll(selectors).forEach((el) => {
      if (el.id === ROOT_ID || el.closest?.(`#${ROOT_ID}`)) return;
      const rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 24) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;

      const sig = describeElement(el, 6);
      if (seen.has(sig)) return;
      seen.add(sig);

      matches.push({
        sig,
        w: Math.round(rect.width),
        h: Math.round(rect.height),
        pos: cs.position,
        pad: cs.padding,
        rad: cs.borderRadius,
        area: rect.width * rect.height,
        el,
      });
    });

    // Sort by area (largest UI shells first) and keep top 18
    matches.sort((a, b) => b.area - a.area);
    const top = matches.slice(0, 18);

    const lines = ['=== Lumiverse Drawer & Topbar Classes ==='];
    for (const m of top) {
      lines.push(`• ${m.sig} | ${m.w}x${m.h} | pos:${m.pos} | pad:${m.pad} | rad:${m.rad}`);
    }

    // Also grab classes of visible buttons/tabs inside header/nav/drawer
    const btnClasses = new Set();
    document.querySelectorAll('header button, nav button, aside button, [class*="drawer"] button').forEach((b) => {
      if (b.closest?.(`#${ROOT_ID}`)) return;
      const r = b.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) {
        btnClasses.add(`${describeElement(b, 5)} (${Math.round(r.width)}x${Math.round(r.height)})`);
      }
    });

    if (btnClasses.size > 0) {
      lines.push('\n--- Sample Buttons/Tabs ---');
      Array.from(btnClasses).slice(0, 12).forEach((s) => lines.push(`• ${s}`));
    }

    const output = lines.join('\n');
    try {
      await navigator.clipboard.writeText(output);
      btn.textContent = '✓ Copied Drawer Classes!';
      setTimeout(() => (btn.textContent = '📋 Copy Drawer & Topbar Classes'), 1800);
    } catch {
      btn.textContent = 'Copy Failed (check clipboard perms)';
      setTimeout(() => (btn.textContent = '📋 Copy Drawer & Topbar Classes'), 1800);
    }
  }

  // --- 1-Click CSS Blur/Shadow Killer ---
  function toggleCssNuke() {
    state.nukeActive = !state.nukeActive;
    const existing = document.getElementById(NUKE_STYLE_ID);

    if (state.nukeActive && !existing) {
      const nuke = document.createElement('style');
      nuke.id = NUKE_STYLE_ID;
      nuke.textContent = `
        *:not(#${ROOT_ID}):not(#${ROOT_ID} *),
        *:not(#${ROOT_ID}):not(#${ROOT_ID} *)::before,
        *:not(#${ROOT_ID}):not(#${ROOT_ID} *)::after {
          backdrop-filter: none !important;
          -webkit-backdrop-filter: none !important;
          box-shadow: none !important;
          text-shadow: none !important;
          filter: none !important;
          animation: none !important;
          transition: none !important;
        }
      `;
      document.head.appendChild(nuke);
    } else if (!state.nukeActive && existing) {
      existing.remove();
    }

    nukeTagEl.classList.toggle('on', state.nukeActive);
    renderBody();
  }

  // --- Find DOM Bloat (Top 5 Containers / Extensions) ---
  function findDomBloat() {
    const ignoredTags = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT']);
    const totalDom = document.getElementsByTagName('*').length;

    const getCandidates = (parent) =>
      Array.from(parent.children).filter(
        (el) => el.id !== ROOT_ID && !ignoredTags.has(el.tagName)
      );

    let pool = getCandidates(document.body);

    for (let depth = 0; depth < 6; depth++) {
      let expanded = false;
      const nextPool = [];

      for (const el of pool) {
        const count = el.getElementsByTagName('*').length + 1;
        const kids = getCandidates(el);
        if (kids.length > 0 && count / totalDom > 0.65) {
          nextPool.push(...kids);
          expanded = true;
        } else {
          nextPool.push(el);
        }
      }

      pool = nextPool;
      if (!expanded) break;
    }

    const ranked = pool
      .map((el) => {
        const count = el.getElementsByTagName('*').length + 1;
        const cs = getComputedStyle(el);
        const hidden =
          cs.display === 'none' ||
          cs.visibility === 'hidden' ||
          parseFloat(cs.opacity) === 0;

        return {
          label: describeElement(el),
          count,
          pct: totalDom > 0 ? (count / totalDom) * 100 : 0,
          hidden,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    state.bloatReport = {
      totalDom,
      top5: ranked,
      at: new Date().toLocaleTimeString(),
    };
    renderBody();
  }

  // --- On-Demand Heavy CSS & Asset Scan ---
  function runThemeDomScan() {
    const all = document.getElementsByTagName('*');
    let blurs = 0;
    let shadows = 0;
    let animations = 0;
    let base64Imgs = 0;
    let iframes = 0;
    let canvases = 0;

    const limit = Math.min(all.length, 2500);
    for (let i = 0; i < limit; i++) {
      const el = all[i];
      if (el.id === ROOT_ID || el.closest?.(`#${ROOT_ID}`)) continue;

      const tag = el.tagName;
      if (tag === 'IMG' && el.src?.startsWith('data:')) base64Imgs++;
      else if (tag === 'IFRAME') iframes++;
      else if (tag === 'CANVAS') canvases++;

      const cs = getComputedStyle(el);
      if (cs.backdropFilter && cs.backdropFilter !== 'none') blurs++;
      if (cs.boxShadow && cs.boxShadow !== 'none') shadows++;
      if (cs.animationName && cs.animationName !== 'none') animations++;
    }

    state.lastScan = {
      scanned: limit,
      total: all.length,
      blurs,
      shadows,
      animations,
      base64Imgs,
      iframes,
      canvases,
      at: new Date().toLocaleTimeString(),
    };
    renderBody();
  }

  // --- localStorage Breakdown ---
  function getLocalStorageBreakdown() {
    const items = [];
    let totalBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const val = localStorage.getItem(key) || '';
        const bytes = (key.length + val.length) * 2;
        totalBytes += bytes;
        items.push({ key, bytes });
      }
      items.sort((a, b) => b.bytes - a.bytes);
    } catch (err) {
      return { error: err.message, totalBytes: 0, items: [] };
    }
    return { error: null, totalBytes, items };
  }

  async function refreshStorageEstimate() {
    if (navigator.storage?.estimate) {
      try {
        state.storageEstimate = await navigator.storage.estimate();
      } catch {
        state.storageEstimate = null;
      }
    }
  }

  // --- Long-Task Observer (>50ms main-thread freezes) ---
  let longTaskObserver = null;
  const longTaskSupported =
    typeof PerformanceObserver !== 'undefined' &&
    PerformanceObserver.supportedEntryTypes?.includes('longtask');

  if (longTaskSupported) {
    try {
      longTaskObserver = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const ms = Math.round(entry.duration);
          const attr = entry.attribution?.[0];
          const source =
            attr?.containerSrc || attr?.containerId || attr?.name || entry.name || 'main-thread';

          state.totalLongTasks++;
          if (ms > state.worstTaskMs) state.worstTaskMs = ms;

          state.longTasks.unshift({
            time: new Date().toLocaleTimeString(),
            ms,
            source,
          });
          if (state.longTasks.length > MAX_LONG_TASKS) state.longTasks.pop();
        }
        tabTasksEl.textContent = `Freezes (${state.totalLongTasks})`;
        if (state.open && state.tab === 'tasks') renderBody();
      });
      longTaskObserver.observe({ entryTypes: ['longtask'] });
    } catch {
      longTaskObserver = null;
    }
  }

  // --- Lightweight FPS & DOM Monitor ---
  let rafId = null;
  let frames = 0;
  let lastFpsTick = performance.now();

  function fpsLoop(now) {
    frames++;
    const elapsed = now - lastFpsTick;
    if (elapsed >= 500) {
      const currentFps = Math.min(120, Math.round((frames * 1000) / elapsed));
      state.fps = currentFps;
      state.fpsHistory.push(currentFps);
      if (state.fpsHistory.length > 20) state.fpsHistory.shift();
      state.minFps = Math.min(...state.fpsHistory);

      frames = 0;
      lastFpsTick = now;
      updatePill();
      if (state.open && state.tab === 'overview') updateLiveOverviewValues();
    }
    rafId = requestAnimationFrame(fpsLoop);
  }
  rafId = requestAnimationFrame(fpsLoop);

  const domTimer = setInterval(() => {
    state.domCount = document.getElementsByTagName('*').length;
    updatePill();
  }, 1500);
  state.domCount = document.getElementsByTagName('*').length;

  function updatePill() {
    pillTextEl.textContent = `${state.fps} FPS • ${fmtDom(state.domCount)} DOM`;
    dotEl.className = 'ld-dot';
    if (state.fps < 30) dotEl.classList.add('bad');
    else if (state.fps < 50) dotEl.classList.add('warn');
  }

  function updateLiveOverviewValues() {
    const fpsEl = bodyEl.querySelector('#ld-stat-fps');
    const domEl = bodyEl.querySelector('#ld-stat-dom');
    if (fpsEl) {
      fpsEl.textContent = `${state.fps} (min ${state.minFps})`;
      fpsEl.className = `ld-val ${fpsClass(state.fps)}`;
    }
    if (domEl) {
      domEl.textContent = state.domCount.toLocaleString();
      domEl.className = `ld-val ${domClass(state.domCount)}`;
    }
  }

  // --- Render Panel Content ---
  function renderBody() {
    if (!state.open) return;

    if (state.tab === 'overview') {
      const mem = performance.memory
        ? `${fmtBytes(performance.memory.usedJSHeapSize)} / ${fmtBytes(performance.memory.jsHeapSizeLimit)}`
        : 'N/A (non-Chromium)';

      const idbUsage = state.storageEstimate?.usage
        ? fmtBytes(state.storageEstimate.usage)
        : 'Checking...';

      const bloat = state.bloatReport;
      const bloatHtml = bloat
        ? `
          <div class="ld-list">
            <div class="ld-muted">Top 5 DOM Containers (at ${bloat.at}):</div>
            ${bloat.top5
              .map((item) => {
                const barW = Math.max(3, Math.min(100, item.pct)).toFixed(1);
                const hiddenTag = item.hidden ? `<span class="ld-badge">HIDDEN</span>` : '';
                return `
                  <div class="ld-row">
                    <div class="ld-row-top">
                      <span class="ld-key" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}${hiddenTag}</span>
                      <strong>${item.count.toLocaleString()} (${item.pct.toFixed(0)}%)</strong>
                    </div>
                    <div class="ld-bar-bg"><div class="ld-bar-fill" style="width:${barW}%"></div></div>
                  </div>
                `;
              })
              .join('')}
          </div>
        `
        : '';

      const scan = state.lastScan;
      const scanHtml = scan
        ? `
          <div class="ld-row">
            <div class="ld-row-top"><span>backdrop-filter (blur)</span><strong class="${scan.blurs > 5 ? 'ld-bad' : 'ld-ok'}">${scan.blurs}</strong></div>
            <div class="ld-row-top"><span>box-shadow elements</span><strong class="${scan.shadows > 40 ? 'ld-warn' : 'ld-ok'}">${scan.shadows}</strong></div>
            <div class="ld-row-top"><span>active CSS animations</span><strong class="${scan.animations > 10 ? 'ld-warn' : 'ld-ok'}">${scan.animations}</strong></div>
            <div class="ld-row-top"><span>base64 imgs / iframes / canvas</span><strong>${scan.base64Imgs} / ${scan.iframes} / ${scan.canvases}</strong></div>
            <div class="ld-muted" style="margin-top:4px;">Scanned ${scan.scanned}/${scan.total} nodes at ${scan.at}</div>
          </div>
        `
        : '';

      bodyEl.innerHTML = `
        <div class="ld-grid">
          <div class="ld-card">
            <div class="ld-label">FPS (10s min)</div>
            <div class="ld-val ${fpsClass(state.fps)}" id="ld-stat-fps">${state.fps} (min ${state.minFps})</div>
          </div>
          <div class="ld-card">
            <div class="ld-label">DOM Nodes</div>
            <div class="ld-val ${domClass(state.domCount)}" id="ld-stat-dom">${state.domCount.toLocaleString()}</div>
          </div>
          <div class="ld-card">
            <div class="ld-label">JS Heap</div>
            <div class="ld-val" style="font-size:11px;">${mem}</div>
          </div>
          <div class="ld-card">
            <div class="ld-label">Browser Storage</div>
            <div class="ld-val" style="font-size:12px;">${idbUsage}</div>
          </div>
        </div>

        <button class="ld-btn full accent" id="ld-drawer-btn">📋 Copy Drawer & Topbar Classes</button>

        <button class="ld-btn full ${state.nukeActive ? 'active' : 'danger'}" id="ld-nuke-btn">
          ${state.nukeActive ? '✓ CSS Blur/Shadow Nuke ACTIVE (Tap to Restore)' : '⚡ 1-Click CSS Blur & Shadow Killer'}
        </button>

        <button class="ld-btn full" id="ld-bloat-btn">🔍 Find Bloat (Top 5 DOM Containers)</button>
        ${bloatHtml}

        <button class="ld-btn full" id="ld-scan-btn">Scan Theme & Heavy CSS Elements</button>
        ${scanHtml}
      `;

      bodyEl.querySelector('#ld-drawer-btn')?.addEventListener('click', (e) => copyDrawerClasses(e.currentTarget));
      bodyEl.querySelector('#ld-nuke-btn')?.addEventListener('click', toggleCssNuke);
      bodyEl.querySelector('#ld-bloat-btn')?.addEventListener('click', findDomBloat);
      bodyEl.querySelector('#ld-scan-btn')?.addEventListener('click', runThemeDomScan);
    } else if (state.tab === 'tasks') {
      if (!longTaskSupported) {
        bodyEl.innerHTML = `<div class="ld-muted">Long Task API is not supported in this browser (requires Chromium-based browsers like Chrome, Edge, Kiwi, or Brave).</div>`;
        return;
      }

      const rows = state.longTasks.length
        ? state.longTasks
            .map((t) => {
              const cls = t.ms >= 200 ? 'ld-bad' : t.ms >= 100 ? 'ld-warn' : 'ld-ok';
              return `
                <div class="ld-row">
                  <div class="ld-row-top">
                    <span class="${cls}" style="font-weight:700;">${t.ms} ms freeze</span>
                    <span class="ld-muted">${t.time}</span>
                  </div>
                  <div class="ld-muted" style="word-break:break-all;">src: ${escapeHtml(t.source)}</div>
                </div>
              `;
            })
            .join('')
        : `<div class="ld-muted">No main-thread freezes (>50ms) recorded yet. Scroll, type, or generate to catch spikes.</div>`;

      bodyEl.innerHTML = `
        <div class="ld-row-top">
          <span class="ld-muted">Worst: <strong>${state.worstTaskMs} ms</strong> • Total: <strong>${state.totalLongTasks}</strong></span>
          <button class="ld-btn" id="ld-clear-tasks">Clear</button>
        </div>
        <div class="ld-list">${rows}</div>
      `;

      bodyEl.querySelector('#ld-clear-tasks')?.addEventListener('click', () => {
        state.longTasks = [];
        state.totalLongTasks = 0;
        state.worstTaskMs = 0;
        tabTasksEl.textContent = 'Freezes (0)';
        renderBody();
      });
    } else if (state.tab === 'storage') {
      const ls = getLocalStorageBreakdown();
      const quotaEst = 5 * 1024 * 1024;
      const pct = Math.min(100, (ls.totalBytes / quotaEst) * 100).toFixed(1);

      const rows = ls.items
        .slice(0, 15)
        .map((item) => {
          const share = ls.totalBytes > 0 ? Math.max(2, (item.bytes / ls.totalBytes) * 100) : 0;
          return `
            <div class="ld-row">
              <div class="ld-row-top">
                <span class="ld-key" title="${escapeHtml(item.key)}">${escapeHtml(item.key)}</span>
                <strong>${fmtBytes(item.bytes)}</strong>
              </div>
              <div class="ld-bar-bg"><div class="ld-bar-fill" style="width:${share.toFixed(1)}%"></div></div>
            </div>
          `;
        })
        .join('');

      bodyEl.innerHTML = `
        <div class="ld-row-top">
          <span>localStorage: <strong class="${ls.totalBytes > 2500000 ? 'ld-bad' : 'ld-ok'}">${fmtBytes(ls.totalBytes)}</strong> (~${pct}% of 5MB)</span>
          <button class="ld-btn" id="ld-refresh-storage">Refresh</button>
        </div>
        <div class="ld-muted">Showing top ${Math.min(15, ls.items.length)} of ${ls.items.length} keys.</div>
        <div class="ld-list">${rows || '<div class="ld-muted">localStorage is empty.</div>'}</div>
      `;

      bodyEl.querySelector('#ld-refresh-storage')?.addEventListener('click', () => {
        refreshStorageEstimate().then(renderBody);
      });
    }
  }

  // --- Copy Diagnostic Report ---
  copyBtn.addEventListener('click', async () => {
    const ls = getLocalStorageBreakdown();
    const topKeys = ls.items
      .slice(0, 5)
      .map((i) => `  - ${i.key}: ${fmtBytes(i.bytes)}`)
      .join('\n');

    const bloatLines = state.bloatReport
      ? state.bloatReport.top5
          .map((b) => `  - ${b.label}: ${b.count} nodes (${b.pct.toFixed(0)}%)${b.hidden ? ' [HIDDEN]' : ''}`)
          .join('\n')
      : '';

    const report = [
      `=== Lumiverse Lag Doctor Report ===`,
      `FPS: ${state.fps} (10s min: ${state.minFps}) | CSS Nuke: ${state.nukeActive ? 'ON' : 'OFF'}`,
      `DOM Nodes: ${state.domCount}`,
      `Long Tasks (>50ms): ${state.totalLongTasks} (Worst: ${state.worstTaskMs}ms)`,
      bloatLines ? `Top 5 DOM Bloat:\n${bloatLines}` : `Top 5 DOM Bloat: not run`,
      state.lastScan
        ? `CSS Scan: ${state.lastScan.blurs} blurs, ${state.lastScan.shadows} shadows, ${state.lastScan.animations} animations, ${state.lastScan.base64Imgs} base64 imgs`
        : `CSS Scan: not run`,
      `localStorage Total: ${fmtBytes(ls.totalBytes)} (${ls.items.length} keys)`,
      topKeys ? `Top Keys:\n${topKeys}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(report);
      copyBtn.textContent = 'Copied!';
      setTimeout(() => (copyBtn.textContent = 'Copy Report'), 1500);
    } catch {
      copyBtn.textContent = 'Copy Failed';
      setTimeout(() => (copyBtn.textContent = 'Copy Report'), 1500);
    }
  });

  // --- Tabs & Panel Toggle ---
  root.querySelectorAll('.ld-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tab = btn.dataset.tab;
      root.querySelectorAll('.ld-tab').forEach((b) => b.classList.toggle('active', b === btn));
      if (state.tab === 'overview' || state.tab === 'storage') {
        refreshStorageEstimate().then(renderBody);
      } else {
        renderBody();
      }
    });
  });

  closeBtn.addEventListener('click', () => {
    state.open = false;
    panelEl.classList.remove('open');
  });

  // --- Touch & Mouse Dragging for Floating Pill ---
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  pillEl.addEventListener('pointerdown', (e) => {
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    const rect = pillEl.getBoundingClientRect();
    origLeft = rect.left;
    origTop = rect.top;
    pillEl.setPointerCapture(e.pointerId);
  });

  pillEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
    if (!moved) return;

    const maxLeft = window.innerWidth - pillEl.offsetWidth - 6;
    const maxTop = window.innerHeight - pillEl.offsetHeight - 6;
    const nextLeft = Math.max(6, Math.min(maxLeft, origLeft + dx));
    const nextTop = Math.max(6, Math.min(maxTop, origTop + dy));

    pillEl.style.left = `${nextLeft}px`;
    pillEl.style.top = `${nextTop}px`;
    pillEl.style.right = 'auto';
    pillEl.style.bottom = 'auto';
  });

  pillEl.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    try {
      pillEl.releasePointerCapture(e.pointerId);
    } catch {}

    if (!moved) {
      state.open = !state.open;
      panelEl.classList.toggle('open', state.open);
      if (state.open) {
        refreshStorageEstimate().then(renderBody);
      }
    }
  });

  refreshStorageEstimate();

  // --- Cleanup on Extension Unload ---
  return () => {
    if (rafId) cancelAnimationFrame(rafId);
    clearInterval(domTimer);
    if (longTaskObserver) longTaskObserver.disconnect();
    document.getElementById(ROOT_ID)?.remove();
    document.getElementById(STYLE_ID)?.remove();
    document.getElementById(NUKE_STYLE_ID)?.remove();
    ctx?.dom?.cleanup?.();
  };
}
