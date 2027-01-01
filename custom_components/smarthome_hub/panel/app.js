/* ==========================================================================
   Smart Home Hub – Main Application & Event Router (app.js)
   Dynamische Spalten-Render-Engine, Quick-Edit, Detail-Popups & Init
   ========================================================================== */

/* ---------- In-Place Render-Engine (mit persistentem Hero-Stream & freiem Spalten-Layout) ---------- */
let lastRenderedView = null;

const DASH_CARD_EDITOR_TAB = {
  alerts: 'kameras',
  rooms_bento: 'raeume',
  hero: 'raeume',
  presence: 'allgemein',
  quick_routines: 'allgemein',
  devices: 'geraete',
  extra_tabs: 'geraete',
  appliances: 'geraete',
  covers: 'geraete',
  calendar: 'kalender',
  status: 'kameras',
  climate: 'klima',
  rain_timeline: 'klima',
  ventilation: 'klima',
  favorites: 'geraete',
  energy_prices: 'energie',
  metrics: 'energie',
  power_flow: 'energie',
  battery_forecast: 'energie',
  wallbox: 'energie',
  security: 'kameras',
  lights: 'geraete',
  media_hub: 'media',
  system_health: 'geraete',
  trash: 'kalender'
};

const DASH_CARD_EDITOR_SUBTAB = {
  favorites: 'favorites',
  system_health: 'system',
  appliances: 'appliances',
  lights: 'lichter',
  covers: 'covers'
};

function renderDashCardHtml(id, item = null) {
  if (item && item.isCustomWidget && item.widget) {
    return renderCustomWidget(item.widget, 'dash_' + item.id);
  }
  switch (id) {
    case 'alerts': return conditionalAlertsCard();
    case 'rooms_bento': return roomsBentoCard();
    case 'presence': return presenceCard(true);
    case 'quick_routines': return routinesCard();
    case 'devices': return devicesCard(null, 'Geräteübersicht', 'geraete');
    case 'extra_tabs': return extraDeviceTabsCards();
    case 'appliances': return appliancesCard(null, true);
    case 'covers': return coversCard();
    case 'calendar': return homeCalendarCard();
    case 'status': return rightTopStatus();
    case 'climate': return climateCard();
    case 'rain_timeline': return rainTimelineCard(null, true);
    case 'ventilation': return ventilationCard(true);
    case 'favorites': return favoritesCard();
    case 'energy_prices': return energyPricesCard(null, true);
    case 'metrics': return (CONFIG.metrics || []).map(metricCard).join('');
    case 'power_flow': return renderCustomWidget({ type: 'power_flow', title: (item && item.title) || 'Power Flow', mode: (item && item.mode) || 'auto' }, 'dash_pf');
    case 'battery_forecast': return batteryForecastCard(null, true);
    case 'wallbox': return wallboxCard(null, true);
    case 'security': return securityCard();
    case 'lights': return lightsCard();
    case 'media_hub': return typeof mediaHubCard === 'function' ? mediaHubCard(null, true, 'dash_media_hub') : '';
    case 'system_health': return systemHealthCard(true);
    case 'trash': return homeTrashCard();
    default: return '';
  }
}

function getScopeBadgeLabel(item) {
  const sc = (item && item.scope) || 'all';
  if (sc === 'all') return '🌐 ' + t('dev.all_rooms');
  if (sc === 'home') return '🏠 Home';
  if (sc === 'none') return '🚫 ' + t('qe.card_hidden');
  if (sc.startsWith('room:')) return `📍 ${sc.slice(5)}`;
  if (sc === 'custom' && Array.isArray(item.scopeRooms)) {
    return item.scopeRooms.length ? `🎯 ${item.scopeRooms.join(', ')}` : '🎯 ' + tr('Keine Räume', 'No rooms');
  }
  return '🌐 ' + t('dev.all_rooms');
}

function buildDashQuickEditBar(item, idx, total, btnColsCount = 4) {
  if (!ui.editMode) return '';
  const isGrid12 = CONFIG.dashboardLayoutMode === 'grid12';
  const colVal = String(item.col || '1');
  const scopeVal = item.scope || 'all';
  const edTab = DASH_CARD_EDITOR_TAB[item.id] || 'layout';
  const edSubTab = DASH_CARD_EDITOR_SUBTAB[item.id] || '';
  const colOpts = [...Array.from({ length: btnColsCount }, (_, i) => String(i + 1)), 'full'];

  const widthVal = String(item.width || '100');
  const widthBtns = ['100', '50', '33', '66'].map(w => {
    const lbl = w === '100' ? '1/1' : (w === '50' ? '1/2' : (w === '33' ? '1/3' : '2/3'));
    return `<button class="qe-btn ${widthVal === w ? 'on' : ''}" data-act="qeDashWidth" data-i="${idx}" data-w="${w}" title="${lbl}">${lbl}</button>`;
  }).join('');

  const spanVal = String(item.span || (item.col === 'full' ? '12' : (item.width === '50' ? '6' : (item.width === '33' ? '4' : (item.width === '66' ? '8' : (item.col === '2' ? '4' : '8'))))));
  const spanBtns = ['12', '8', '6', '4', '3'].map(s => {
    const lbl = s === '12' ? '12 (100%)' : (s === '8' ? '8 (2/3)' : (s === '6' ? '6 (1/2)' : (s === '4' ? '4 (1/3)' : '3 (1/4)')));
    return `<button class="qe-btn ${spanVal === s ? 'on' : ''}" data-act="qeDashSpan" data-i="${idx}" data-span="${s}" title="${lbl}">${s}</button>`;
  }).join('') + `
    <label class="qe-col-custom" style="padding:2px 6px">
      <span>Span:</span>
      <input type="number" min="1" max="12" class="qe-col-input" style="width:36px;padding:1px 4px" data-act="qeDashSpanInput" data-i="${idx}" value="${spanVal}">
    </label>`;

  return `<div class="qe-bar">
    <span class="qe-title">${esc(tDefault(item.label || item.id))}</span>
    <div class="qe-btns">
      <button class="qe-btn" data-act="qeDashMove" data-i="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} title="${t('qe.move_up')}">↑</button>
      <button class="qe-btn" data-act="qeDashMove" data-i="${idx}" data-dir="1" ${idx === total - 1 ? 'disabled' : ''} title="${t('qe.move_down')}">↓</button>
      ${!isGrid12 ? colOpts.map(c => `<button class="qe-btn ${colVal === c ? 'on' : ''}" data-act="qeDashCol" data-i="${idx}" data-col="${c}">${c === 'full' ? tr('Voll', 'Full') : tr('Sp.', 'Col.') + c}</button>`).join('') : ''}
      ${!isGrid12 ? `<span style="opacity:0.3">|</span>` + widthBtns : `<span style="opacity:0.3">|</span>` + spanBtns}
      <button class="qe-btn ${scopeVal !== 'all' ? 'on' : ''}" data-act="qeDashScope" data-i="${idx}">${esc(getScopeBadgeLabel(item))}</button>
      <button class="qe-btn ${item.show === false ? 'off' : ''}" data-act="qeDashVis" data-i="${idx}" title="${item.show === false ? t('qe.show') : t('qe.hide')}">${item.show === false ? '🙈' : '👁️'}</button>
      <button class="qe-btn" data-act="cfgOpenTab" data-tab="${esc(edTab)}" ${edSubTab ? `data-subtab="${esc(edSubTab)}"` : ''} title="${t('qe.open_config')}">⚙️</button>
    </div>
  </div>`;
}

function parseColRatio(ratio) {
  if (!ratio) return '';
  const r = String(ratio).trim();
  const map = {
    '70/30': '70fr 30fr',
    '65/35': '65fr 35fr',
    '60/40': '60fr 40fr',
    '50/50': '1fr 1fr',
    '40/60': '40fr 60fr',
    '30/70': '30fr 70fr',
    '25/50/25': '1fr 2fr 1fr'
  };
  return map[r] || r;
}

function render() {
  const prevMain = document.querySelector('.main'), prevSide = document.querySelector('.side');
  const viewChanged = lastRenderedView !== ui.view;
  const mainScroll = (!viewChanged && prevMain) ? prevMain.scrollTop : 0;
  const sideScroll = prevSide ? prevSide.scrollTop : 0;
  lastRenderedView = ui.view;

  if (ui.view !== 'kameras') teardownCamObserver();
  if (ui.view !== 'dashboard') dropHeroMedia();
  if (typeof MediaHubWidget !== 'undefined') MediaHubWidget.detachAll();

  const rooms = CONFIG.rooms && CONFIG.rooms.length ? CONFIG.rooms : [{ name: 'Home', chips: [] }];
  if (ui.room >= rooms.length) ui.room = 0;
  const r = rooms[ui.room] || rooms[0];
  const isHome = ui.room === 0;

  if (ui.view === 'dashboard') {
    if (!document.getElementById('dash-root')) {
      document.getElementById('app').innerHTML = `
        <div id="side-wrap" style="display:contents">${sidebar()}</div>
        <main class="main" id="dash-root">
          <div id="mtabs-slot"></div>
          <div id="hp-top-slot"></div>
          <div id="dash-qe-toolbar"></div>
          <div id="dash-full-top" class="col" style="margin-bottom:16px;display:none"></div>
          <div class="grid" id="dash-grid"></div>
          <div id="hero-parking" style="display:none">
            <div id="hero-qe-wrap" class="qe-wrap">
              <div id="hero-qe-slot"></div>
              <section class="hero-banner" id="hero-banner">
                <div class="hero-bg" id="hero-bg"><div class="hero-bg-slot" id="hero-bg-slot"></div></div>
                <div class="hero-fade"></div>
                <div id="hero-overlay-slot" style="display:contents"></div>
              </section>
            </div>
          </div>
        </main>
        <div id="hp-dock-slot" style="display:contents"></div>
        ${DEMO ? '<div class="demo">DEMO-MODUS – keine Verbindung zu Home Assistant</div>' : ''}`;
    } else {
      const sideWrap = document.getElementById('side-wrap');
      const nextSide = sidebar();
      if (sideWrap && sideWrap._lastHtml !== nextSide) {
        sideWrap._lastHtml = nextSide;
        sideWrap.innerHTML = nextSide;
      }
    }

    const hpTopEl = document.getElementById('hp-top-slot');
    if (hpTopEl) {
      const nextHpTop = (typeof getEffectiveUiStyle === 'function' && getEffectiveUiStyle() === 'hauspanel') ? hauspanelTopHeader() : '';
      if (hpTopEl._lastHtml !== nextHpTop) {
        hpTopEl._lastHtml = nextHpTop;
        hpTopEl.innerHTML = nextHpTop;
      }
    }

    const mtabsEl = document.getElementById('mtabs-slot');
    const nextMtabs = mtabs();
    if (mtabsEl && mtabsEl._lastHtml !== nextMtabs) {
      mtabsEl._lastHtml = nextMtabs;
      mtabsEl.innerHTML = nextMtabs;
    }

    const isGrid12 = CONFIG.dashboardLayoutMode === 'grid12';
    const colsRaw = String(CONFIG.dashboardCols || '2-asym');
    const parsed = parseColsMode(colsRaw, 'asym', 2);
    const numCols = parsed.mode === 'cols' ? parsed.cols : 2;
    const btnColsCount = clamp(Math.max(numCols, 4), 2, 12);

    const qeToolbar = document.getElementById('dash-qe-toolbar');
    if (qeToolbar) {
      const nextToolbar = ui.editMode ? `<div class="qe-page-bar" style="gap:8px 12px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span>✏️ <b>${t('klima.mode')}:</b></span>
          <button class="chip ${!isGrid12 ? 'on' : ''}" data-act="qeDashLayoutMode" data-mode="columns">📐 ${tr('Spalten (Sub-Grid)', 'Columns (Sub-Grid)')}</button>
          <button class="chip ${isGrid12 ? 'on' : ''}" data-act="qeDashLayoutMode" data-mode="grid12">▦ ${tr('12-Spalten-Raster', '12-Column Grid')}</button>
        </div>
        ${!isGrid12 ? `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <span>${tr('Verhältnis:', 'Ratio:')}</span>
          ${[['', tr('Standard', 'Default')], ['70/30', '70/30'], ['65/35', '65/35'], ['60/40', '60/40'], ['50/50', '50/50']].map(([v, l]) =>
            `<button class="chip ${(CONFIG.dashboardColRatio || '') === v ? 'on' : ''}" data-act="qeDashColRatio" data-ratio="${v}">${l}</button>`
          ).join('')}
          <span style="opacity:0.3">|</span>
          <span>${tr('Spalten:', 'Columns:')}</span>
          <button class="chip ${parsed.mode === 'asym' && !CONFIG.dashboardColRatio ? 'on' : ''}" data-act="qeDashCols" data-cols="2-asym">2 asym</button>
          ${[1, 2, 3, 4].map(n => `<button class="chip ${parsed.mode === 'cols' && parsed.cols === n ? 'on' : ''}" data-act="qeDashCols" data-cols="${n}-col">${n}</button>`).join('')}
          <label class="qe-col-custom">
            <span>${tr('Frei:', 'Custom:')}</span>
            <input type="number" min="1" max="12" class="qe-col-input" data-act="qeDashColsInput" value="${parsed.mode === 'cols' ? parsed.cols : ''}" placeholder="1-12">
            <span>${tr('Sp.', 'Col.')}</span>
          </label>
        </div>` : `
        <div style="display:flex;align-items:center;gap:6px">
          <span class="mut sm">${tr('12-Spalten-Grid aktiv · Weise Kacheln Spalten 1–12 zu (z.B. 6 = 50%, 4 = 33%).', '12-column grid active · Assign span 1–12 to cards (e.g. 6 = 50%, 4 = 33%).')}</span>
        </div>`}
        <div style="margin-left:auto;display:flex;gap:6px">
          <button class="chip" data-act="forceReloadApp">🔄 ${tr('Neu laden', 'Reload')}</button>
          <button class="chip" data-act="cfgOpenTab" data-tab="layout">⚙️ Layout</button>
          <button class="chip on" data-act="toggleEditMode">${t('qe.done')}</button>
        </div>
      </div>` : '';
      if (qeToolbar._lastHtml !== nextToolbar) {
        qeToolbar._lastHtml = nextToolbar;
        qeToolbar.innerHTML = nextToolbar;
      }
    }

    const layout = Array.isArray(CONFIG.dashboardLayout) && CONFIG.dashboardLayout.length
      ? CONFIG.dashboardLayout
      : DEFAULT_DASHBOARD_LAYOUT();

    const heroWrap = document.getElementById('hero-qe-wrap');
    const heroParking = document.getElementById('hero-parking');
    const dashGrid = document.getElementById('dash-grid');
    const colSig = isGrid12 ? 'grid12' : `${parsed.mode}:${numCols}:${CONFIG.dashboardColRatio || ''}`;

    // Spalten-Container im Grid NUR dann neu aufbauen, wenn sich Spaltenanzahl/Modus geändert hat!
    if (dashGrid && dashGrid.dataset.colSig !== colSig) {
      if (heroWrap && heroParking && dashGrid.contains(heroWrap)) {
        heroParking.appendChild(heroWrap);
      }
      if (isGrid12) {
        dashGrid.className = 'grid dash-grid-12';
        dashGrid.style.removeProperty('--custom-cols');
        dashGrid.style.removeProperty('grid-template-columns');
        dashGrid.innerHTML = '';
      } else {
        const customRatio = parseColRatio(CONFIG.dashboardColRatio);
        if (customRatio) {
          dashGrid.className = 'grid';
          dashGrid.style.gridTemplateColumns = customRatio;
          dashGrid.style.removeProperty('--custom-cols');
        } else if (parsed.mode === 'asym') {
          dashGrid.className = 'grid';
          dashGrid.style.removeProperty('--custom-cols');
          dashGrid.style.removeProperty('grid-template-columns');
        } else {
          dashGrid.className = 'grid cols-custom';
          dashGrid.style.removeProperty('grid-template-columns');
          dashGrid.style.setProperty('--custom-cols', String(numCols));
        }
        let colsHtml = '';
        for (let c = 1; c <= numCols; c++) {
          colsHtml += `<div class="col" id="dash-col-${c}"></div>`;
        }
        dashGrid.innerHTML = colsHtml;
      }
      dashGrid.dataset.colSig = colSig;
    }

    const fullTopEl = document.getElementById('dash-full-top');
    const buckets = { full: [] };
    for (let c = 1; c <= numCols; c++) buckets[c] = [];
    const grid12Items = [];
    let heroVisible = false;
    let heroTargetKey = null;
    let roomsBentoShown = false;

    layout.forEach((item, idx) => {
      if (!item || !item.id) return;
      const inScope = isCardInRoomScope(item, r, isHome);
      if (!inScope && !ui.editMode) return;
      const isShown = item.show !== false;
      if (!isShown && !ui.editMode) return;
      if (item.id === 'rooms_bento') roomsBentoShown = true;

      let targetCol = item.col === 'full' ? 'full' : (parseInt(item.col, 10) || 1);
      if (targetCol !== 'full') targetCol = clamp(targetCol, 1, numCols);

      const qeBar = buildDashQuickEditBar(item, idx, layout.length, btnColsCount);
      const wClass = 'w-' + (item.width || '100');
      const span = clamp(parseInt(item.span, 10) || (item.col === 'full' ? 12 : (item.width === '50' ? 6 : (item.width === '33' ? 4 : (item.width === '66' ? 8 : (item.col === '2' ? 4 : 8))))), 1, 12);
      const spanStyle = `grid-column: span ${span};`;

      if (item.id === 'hero') {
        heroVisible = isShown && inScope;
        heroTargetKey = isGrid12 ? 'grid12' : targetCol;
        const heroQeSlot = document.getElementById('hero-qe-slot');
        if (heroQeSlot && heroQeSlot._lastHtml !== qeBar) {
          heroQeSlot._lastHtml = qeBar;
          heroQeSlot.innerHTML = qeBar;
        }
        if (heroWrap) {
          const nextCls = `qe-wrap ${wClass} ${(!isShown || !inScope) ? 'qe-hidden' : ''}`.trim();
          if (heroWrap.className !== nextCls) heroWrap.className = nextCls;
          if (isGrid12) heroWrap.style.gridColumn = `span ${span}`;
          else heroWrap.style.removeProperty('grid-column');
        }
        if (isGrid12) grid12Items.push('__HERO_PLACEHOLDER__');
        else buckets[targetCol].push('__HERO_PLACEHOLDER__');
      } else if (item.id === 'metrics') {
        const activeMetrics = (CONFIG.metrics || []).filter(m => m.show !== false);
        if (!activeMetrics.length && !ui.editMode) return;
        if (!activeMetrics.length) {
          const html = `<div class="qe-wrap ${wClass} ${(!isShown || !inScope) ? 'qe-hidden' : ''}" style="${isGrid12 ? spanStyle : ''}">${qeBar}<section class="card"><div class="mut sm">Keine Metriken aktiv</div></section></div>`;
          if (isGrid12) grid12Items.push(html); else buckets[targetCol].push(html);
        } else {
          activeMetrics.forEach((m, mIdx) => {
            const mHtml = metricCard(m);
            if (!mHtml) return;
            const bar = mIdx === 0 ? qeBar : (ui.editMode ? `<div class="qe-bar"><span class="qe-title">${esc(m.title || 'Metrik')}</span></div>` : '');
            const html = `<div class="qe-wrap ${wClass} ${(!isShown || !inScope) ? 'qe-hidden' : ''}" style="${isGrid12 ? spanStyle : ''}">${bar}${mHtml}</div>`;
            if (isGrid12) grid12Items.push(html); else buckets[targetCol].push(html);
          });
        }
      } else if (item.id === 'extra_tabs') {
        const extraTabs = (CONFIG.deviceTabs || []).filter(t => t.id !== 'geraete' && t.id !== 'covers');
        if (!extraTabs.length && !ui.editMode) return;
        if (!extraTabs.length) {
          const html = `<div class="qe-wrap ${wClass} ${(!isShown || !inScope) ? 'qe-hidden' : ''}" style="${isGrid12 ? spanStyle : ''}">${qeBar}<section class="card"><div class="mut sm">Keine zusätzlichen Geräte-Reiter</div></section></div>`;
          if (isGrid12) grid12Items.push(html); else buckets[targetCol].push(html);
        } else {
          extraTabs.forEach((t, tIdx) => {
            const card = devicesCard(null, t.name, t.id);
            if (!card && !ui.editMode) return;
            const bar = tIdx === 0 ? qeBar : (ui.editMode ? `<div class="qe-bar"><span class="qe-title">${esc(t.name)}</span></div>` : '');
            const html = `<div class="qe-wrap ${wClass} ${(!isShown || !inScope) ? 'qe-hidden' : ''}" style="${isGrid12 ? spanStyle : ''}">${bar}${card}</div>`;
            if (isGrid12) grid12Items.push(html); else buckets[targetCol].push(html);
          });
        }
      } else {
        const cardHtml = renderDashCardHtml(item.id, item);
        if (!cardHtml && !ui.editMode) return;
        const inner = cardHtml || `<section class="card"><div class="mut sm">${esc(item.label || item.id)} (aktuell leer / nur im Home-Tab)</div></section>`;
        const html = `<div class="qe-wrap ${wClass} ${(!isShown || !inScope) ? 'qe-hidden' : ''}" style="${isGrid12 ? spanStyle : ''}">${qeBar}${inner}</div>`;
        if (isGrid12) grid12Items.push(html); else buckets[targetCol].push(html);
      }
    });

    // In HausPanel style on Home, show per-room Bento overview automatically unless explicitly scoped to 'none'
    const hpActive = typeof getEffectiveUiStyle === 'function' && getEffectiveUiStyle() === 'hauspanel';
    const rbItem = layout.find(x => x && x.id === 'rooms_bento');
    if (hpActive && isHome && !roomsBentoShown && (!rbItem || rbItem.scope !== 'none')) {
      const rbHtml = roomsBentoCard();
      if (rbHtml) {
        if (isGrid12) grid12Items.unshift(`<div class="qe-wrap" style="grid-column: span 12;">${rbHtml}</div>`);
        else buckets.full.unshift(`<div class="qe-wrap w-100">${rbHtml}</div>`);
      }
    }

    // Falls Hero ausgeblendet ist, in hero-parking parken, bevor die Spalten geleert werden
    if (heroTargetKey === null && heroWrap && heroParking && !heroParking.contains(heroWrap)) {
      heroParking.appendChild(heroWrap);
    }

    if (isGrid12) {
      if (fullTopEl) fullTopEl.style.display = 'none';
      if (dashGrid) {
        const heroIdx = grid12Items.indexOf('__HERO_PLACEHOLDER__');
        if (heroIdx === -1) {
          if (heroWrap && dashGrid.contains(heroWrap) && heroParking) heroParking.appendChild(heroWrap);
          const joined = grid12Items.join('');
          if (dashGrid._lastHtml !== joined) { dashGrid._lastHtml = joined; dashGrid.innerHTML = joined; }
        } else {
          const beforeHtml = grid12Items.slice(0, heroIdx).join('');
          const afterHtml = grid12Items.slice(heroIdx + 1).join('');
          let beforeSlot = document.getElementById('hero-before-slot');
          let afterSlot = document.getElementById('hero-after-slot');
          const alreadyMounted = !!(heroWrap && heroWrap.parentElement === dashGrid && beforeSlot && afterSlot);
          if (!alreadyMounted) {
            if (heroWrap && heroParking && dashGrid.contains(heroWrap)) heroParking.appendChild(heroWrap);
            dashGrid._lastHtml = null;
            dashGrid.innerHTML = '<div id="hero-before-slot" style="display:contents"></div><div id="hero-mount-point"></div><div id="hero-after-slot" style="display:contents"></div>';
            const mp = document.getElementById('hero-mount-point');
            if (mp && heroWrap) mp.replaceWith(heroWrap);
            beforeSlot = document.getElementById('hero-before-slot');
            afterSlot = document.getElementById('hero-after-slot');
          }
          if (beforeSlot && beforeSlot._lastHtml !== beforeHtml) { beforeSlot._lastHtml = beforeHtml; beforeSlot.innerHTML = beforeHtml; }
          if (afterSlot && afterSlot._lastHtml !== afterHtml) { afterSlot._lastHtml = afterHtml; afterSlot.innerHTML = afterHtml; }
        }
      }
    } else {
      const mountBucket = (el, arr) => {
        if (!el) return;
        const heroIdx = arr.indexOf('__HERO_PLACEHOLDER__');
        if (heroIdx === -1) {
          if (heroWrap && el.contains(heroWrap) && heroParking) {
            heroParking.appendChild(heroWrap);
          }
          const joined = arr.join('');
          if (el._lastHtml !== joined) {
            el._lastHtml = joined;
            el.innerHTML = joined;
          }
        } else {
          const beforeHtml = arr.slice(0, heroIdx).join('');
          const afterHtml = arr.slice(heroIdx + 1).join('');
          let beforeSlot = document.getElementById('hero-before-slot');
          let afterSlot = document.getElementById('hero-after-slot');
          const alreadyMountedHere = !!(
            heroWrap &&
            heroWrap.parentElement === el &&
            beforeSlot &&
            beforeSlot.parentElement === el &&
            afterSlot &&
            afterSlot.parentElement === el
          );

          if (!alreadyMountedHere) {
            // Nur beim allerersten Laden oder wenn der Nutzer die Spalte des Hero-Banners wechselt:
            if (heroWrap && heroParking && el.contains(heroWrap)) {
              heroParking.appendChild(heroWrap);
            }
            el._lastHtml = null;
            el.innerHTML = '<div class="col-part" id="hero-before-slot"></div><div id="hero-mount-point"></div><div class="col-part" id="hero-after-slot"></div>';
            const mp = document.getElementById('hero-mount-point');
            if (mp && heroWrap) mp.replaceWith(heroWrap);
            beforeSlot = document.getElementById('hero-before-slot');
            afterSlot = document.getElementById('hero-after-slot');
          }
          // In 99.9% aller Ticks bleibt heroWrap (samt Live-Kamera-Iframe) exakt an Ort und Stelle!
          if (beforeSlot && beforeSlot._lastHtml !== beforeHtml) {
            beforeSlot._lastHtml = beforeHtml;
            beforeSlot.innerHTML = beforeHtml;
          }
          if (afterSlot && afterSlot._lastHtml !== afterHtml) {
            afterSlot._lastHtml = afterHtml;
            afterSlot.innerHTML = afterHtml;
          }
        }
      };

      if (fullTopEl) {
        fullTopEl.style.display = buckets.full.length ? 'flex' : 'none';
        mountBucket(fullTopEl, buckets.full);
      }
      for (let c = 1; c <= numCols; c++) {
        mountBucket(document.getElementById(`dash-col-${c}`), buckets[c]);
      }
    }

    if (heroVisible || ui.editMode) {
      const banner = document.getElementById('hero-banner');
      if (banner) {
        banner.dataset.name = r.name || '';
        banner.dataset.webrtc = r.webrtc || '';
        banner.dataset.cam = r.camera || '';
        banner.dataset.mode = r.cameraMode || 'stream';
        if (banner.classList) banner.classList.toggle('hero-compact', !isHome);
      }
      const overlaySlot = document.getElementById('hero-overlay-slot');
      if (overlaySlot) {
        const nextOv = heroOverlayContent();
        const nextSig = nextOv.replace(/<span id="hub-time">[^<]*<\/span>/, '');
        if (overlaySlot._lastSig !== nextSig) {
          overlaySlot._lastSig = nextSig;
          overlaySlot.innerHTML = nextOv;
          const activePill = overlaySlot.querySelector('.pills .pill.on');
          if (activePill && activePill.parentElement && activePill.parentElement.scrollWidth > activePill.parentElement.clientWidth) {
            activePill.scrollIntoView({ behavior: 'auto', inline: 'nearest', block: 'nearest' });
          }
        }
      }
      syncHeroMedia(r);
    } else {
      dropHeroMedia();
    }
  } else if (ui.view === 'kameras') {
    const camSig = `${getLang()}|${typeof getEffectiveUiStyle === 'function' ? getEffectiveUiStyle() : 'classic'}|${canUseGo2rtc()}|${go2rtcState.modeOverride}|${CONFIG.go2rtcHost || ''}|${CONFIG.camCols || 'auto'}|${ui.editMode}|${JSON.stringify(CONFIG.webrtcCameras || [])}`;
    const existingCamRoot = document.getElementById('kameras-root');
    if (existingCamRoot && existingCamRoot.dataset.camSig === camSig) {
      // Kamera-Seite ist bereits gerendert und unverändert -> laufende Kamera-Streams nicht neu laden!
      const sideWrap = document.getElementById('side-wrap');
      if (sideWrap) sideWrap.innerHTML = sidebar();
      const mtabsSlot = document.getElementById('mtabs-slot');
      if (mtabsSlot) mtabsSlot.innerHTML = mtabs();
    } else {
      document.getElementById('app').innerHTML = `
        <div id="side-wrap" style="display:contents">${sidebar()}</div>
        <main class="main" id="kameras-root" data-cam-sig="${esc(camSig)}">
          <div id="mtabs-slot">${mtabs()}</div>
          ${kamerasView()}
        </main>
        <div id="hp-dock-slot" style="display:contents"></div>
        ${DEMO ? `<div class="demo">${tr('DEMO-MODUS – keine Verbindung zu Home Assistant', 'DEMO MODE – no connection to Home Assistant')}</div>` : ''}`;
      initCamObserver();
    }
  } else {
    let pageHtml = '';
    if (ui.view === 'klima') pageHtml = klimaView();
    else if (ui.view.startsWith('page:')) pageHtml = customPageView(ui.view.slice(5));
    else pageHtml = klimaView();

    const subRoot = document.getElementById('subpage-root');
    if (subRoot && subRoot.dataset.view === ui.view) {
      const sideWrap = document.getElementById('side-wrap');
      const nextSide = sidebar();
      if (sideWrap && sideWrap._lastHtml !== nextSide) {
        sideWrap._lastHtml = nextSide;
        sideWrap.innerHTML = nextSide;
      }
      const mtabsSlot = document.getElementById('mtabs-slot');
      const nextMtabs = mtabs();
      if (mtabsSlot && mtabsSlot._lastHtml !== nextMtabs) {
        mtabsSlot._lastHtml = nextMtabs;
        mtabsSlot.innerHTML = nextMtabs;
      }
      const subContent = document.getElementById('subpage-content');
      if (subContent && subContent._lastHtml !== pageHtml) {
        // Falls auf einer eigenen Seite ein Kamera-/Iframe-Widget aktiv läuft, dieses beim Tick nicht zerstören
        const hasLiveIframe = !!subContent.querySelector('iframe') && !ui.editMode;
        if (!hasLiveIframe) {
          subContent._lastHtml = pageHtml;
          subContent.innerHTML = pageHtml;
        }
      }
    } else {
      document.getElementById('app').innerHTML = `
        <div id="side-wrap" style="display:contents">${sidebar()}</div>
        <main class="main" id="subpage-root" data-view="${esc(ui.view)}">
          <div id="mtabs-slot">${mtabs()}</div>
          <div id="subpage-content">${pageHtml}</div>
        </main>
        <div id="hp-dock-slot" style="display:contents"></div>
        ${DEMO ? `<div class="demo">${tr('DEMO-MODUS – keine Verbindung zu Home Assistant', 'DEMO MODE – no connection to Home Assistant')}</div>` : ''}`;
      const subContent = document.getElementById('subpage-content');
      if (subContent) subContent._lastHtml = pageHtml;
    }
  }

  const dockSlot = document.getElementById('hp-dock-slot');
  if (dockSlot) {
    const nextDock = (typeof getEffectiveUiStyle === 'function' && getEffectiveUiStyle() === 'hauspanel') ? hauspanelBottomDock() : '';
    if (dockSlot._lastHtml !== nextDock) {
      dockSlot._lastHtml = nextDock;
      dockSlot.innerHTML = nextDock;
    }
  }
  const newMain = document.querySelector('.main'), newSide = document.querySelector('.side');
  if (newMain) newMain.scrollTop = mainScroll;
  if (newSide) newSide.scrollTop = sideScroll;
  mountPFC();
  scheduleStickySync();
  if (typeof MediaHubWidget !== 'undefined') MediaHubWidget.mountAll();
  if (typeof runtimeTick === 'function') runtimeTick();

  // Falls ein Geräte-Detail-Modal offen ist, live aktualisieren (sofern kein Slider gezogen wird)
  if (sm.open && !isDraggingDdSlider && !document.activeElement?.classList?.contains('dd-slider')) {
    if (sm.mode === 'devDetail') renderDeviceDetailModal();
    else if (sm.mode === 'lgrpDetail') renderLightGroupModal();
  }
}

/* ---------- Sticky kurze Spalten auf Dashboard & mehrspaltigen Unterseiten ---------- */
let _stickySyncRaf = 0;
function syncStickyColumns() {
  const mainEl = document.querySelector('.main');
  if (!mainEl) return;
  const grid = document.querySelector('#dash-grid.grid:not(.dash-grid-12)') || mainEl.querySelector('.grid:not(.dash-grid-12)');
  if (!grid) return;
  const cols = Array.from(grid.children).filter(el => el.classList && el.classList.contains('col'));
  const clearAll = () => cols.forEach(c => { c.style.position = ''; c.style.top = ''; });
  if (cols.length < 2 || Math.abs(cols[0].offsetTop - cols[1].offsetTop) > 8) {
    clearAll();
    return;
  }
  const mainH = mainEl.clientHeight;
  const maxH = Math.max(...cols.map(c => c.offsetHeight));
  cols.forEach(c => {
    const h = c.offsetHeight;
    if (h > 0 && h < maxH - 60) {
      c.style.position = 'sticky';
      c.style.top = Math.min(0, mainH - h - 24) + 'px';
    } else {
      c.style.position = '';
      c.style.top = '';
    }
  });
}
function scheduleStickySync() {
  if (_stickySyncRaf) return;
  _stickySyncRaf = requestAnimationFrame(() => {
    _stickySyncRaf = 0;
    syncStickyColumns();
  });
}
window.addEventListener('resize', scheduleStickySync);

/* ---------- Lazy-Loader für den Konfigurator & Runtime-Einstellungs-Handler ---------- */
let _editorLoadPromise = null;
function ensureEditorLoaded() {
  if (typeof openCfgEditor === 'function') return Promise.resolve();
  if (_editorLoadPromise) return _editorLoadPromise;
  _editorLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `editor.js?v=${encodeURIComponent(VERSION)}`;
    s.onload = () => resolve();
    s.onerror = () => { _editorLoadPromise = null; reject(new Error('editor.js load failed')); };
    document.head.appendChild(s);
  });
  return _editorLoadPromise;
}

function closeCfgModalAndFree() {
  const m = document.getElementById('cfgmodal');
  if (m) m.classList.remove('show');
  const sh = document.getElementById('cfgsheet');
  if (sh) sh.innerHTML = '';
  if (typeof cfgDraft !== 'undefined') cfgDraft = null;
  if (typeof _cfgTabBuilders !== 'undefined') _cfgTabBuilders = null;
  if (typeof clearEntityDatalist === 'function') clearEntityDatalist();
}

let isDraggingDdSlider = false;
document.addEventListener('pointerdown', ev => {
  if (ev.target && ev.target.closest && ev.target.closest('.dd-slider')) isDraggingDdSlider = true;
}, true);
['pointerup', 'pointercancel'].forEach(evName => {
  document.addEventListener(evName, () => { isDraggingDdSlider = false; }, true);
});

document.addEventListener('change', e => {
  const t = e.target;
  const ent = t && t.dataset && t.dataset.ent;
  if (!ent) return;
  if (t.dataset.kind === 'num') call(dom(ent), 'set_value', { entity_id: ent, value: parseFloat(t.value) });
  else if (t.dataset.kind === 'sel') call(dom(ent), 'select_option', { entity_id: ent, option: t.value });
  else if (t.dataset.kind === 'dt' && t.value) {
    if (t.dataset.t === 'time') call('input_datetime', 'set_datetime', { entity_id: ent, time: t.value.length === 5 ? t.value + ':00' : t.value });
    else if (t.dataset.t === 'date') call('input_datetime', 'set_datetime', { entity_id: ent, date: t.value });
    else call('input_datetime', 'set_datetime', { entity_id: ent, datetime: t.value.replace('T', ' ') + (t.value.length === 16 ? ':00' : '') });
  }
});

/* ---------- Entitäten-Überwachung & Tick ---------- */
let ENTITIES = [];
function rebuildEntitiesList() {
  const ids = [];
  if (CONFIG.greetingEntity) ids.push(CONFIG.greetingEntity);

  (CONFIG.headerBadgeItems || []).forEach(b => {
    ids.push(b.entity1, b.entity2, b.conditionEnt);
  });

  (CONFIG.powerFlow || []).forEach(p => ids.push(p.entity));
  (CONFIG.webrtcCameras || []).forEach(c => ids.push(c.entity));
  (CONFIG.rooms || []).forEach(r => {
    ids.push(r.camera, r.climate);
    (r.chips || []).forEach(c => ids.push(c.entity));
    (r.camButtons || []).forEach(b => ids.push(b.entity));
  });
  (CONFIG.devices || []).forEach(d => ids.push(d.entity, d.power, d.energy));
  (CONFIG.covers || []).forEach(c => ids.push(c.entity));
  (CONFIG.favorites || []).forEach(f => { if (f && f.entity) ids.push(f.entity); });
  (CONFIG.alerts || []).forEach(a => { if (a && a.entity) ids.push(a.entity); });
  (CONFIG.routines || []).forEach(r => { if (r && r.entity) ids.push(r.entity); });
  if (CONFIG.presence) (CONFIG.presence.members || []).forEach(m => { if (m && m.entity) ids.push(m.entity); });
  if (CONFIG.ventilation) {
    ids.push(CONFIG.ventilation.outdoorTemp, CONFIG.ventilation.outdoorHum);
    (CONFIG.ventilation.rooms || []).forEach(r => ids.push(r.temp, r.hum));
  }
  if (CONFIG.systemHealth) {
    ids.push(CONFIG.systemHealth.cpu, CONFIG.systemHealth.ram, CONFIG.systemHealth.disk, CONFIG.systemHealth.temp);
    (CONFIG.systemHealth.containers || []).forEach(c => ids.push(c.entity));
  }
  (CONFIG.rooms || []).forEach(r => { if (r.motionEntity) ids.push(r.motionEntity); });
  if (CONFIG.climate) {
    ids.push(CONFIG.climate.entity);
    (CONFIG.climate.tiles || []).forEach(t => ids.push(t.entity));
  }
  (CONFIG.rooms || []).forEach(r => (r.climateTiles || []).forEach(t => ids.push(t.entity)));
  if (CONFIG.weather) {
    ids.push(CONFIG.weather.entity, CONFIG.weather.tempEntity, CONFIG.weather.forecastEntity, CONFIG.weather.rainEntity);
    (CONFIG.weather.items || []).forEach(it => ids.push(it.entity));
  }
  if (CONFIG.batteryForecast) {
    ids.push(
      CONFIG.batteryForecast.socEntity,
      CONFIG.batteryForecast.chargePowerEntity,
      CONFIG.batteryForecast.dischargePowerEntity,
      CONFIG.batteryForecast.housePowerEntity,
      CONFIG.batteryForecast.pvPowerEntity
    );
  }
  if (CONFIG.energyPrices) {
    ids.push(CONFIG.energyPrices.entity);
  }
  if (CONFIG.wallbox) {
    ids.push(
      CONFIG.wallbox.socEntity,
      CONFIG.wallbox.powerEntity,
      CONFIG.wallbox.statusEntity,
      CONFIG.wallbox.modeEntity
    );
  }
  if (CONFIG.appliances) {
    (CONFIG.appliances.items || []).forEach(a => {
      ids.push(a.stateEntity, a.progEntity, a.remainEntity, a.powerEntity);
    });
  }
  (CONFIG.climateRooms || []).forEach(r => {
    (r.sensors || []).forEach(x => ids.push(x.entity));
    (r.devices || []).forEach(x => ids.push(x.entity));
    if (r.boost) ids.push(r.boost.entity);
    (r.charts || []).forEach(x => ids.push(x.entity));
  });
  (CONFIG.metrics || []).forEach(m => {
    ids.push(m.entity, m.chart, m.yesterdayEntity, m.cmpEntity, m.autarkyEntity, m.gridImportEntity, m.pvEntity);
    if (m.subButtons) m.subButtons.forEach(b => (b.entities || []).forEach(e => ids.push(e.entity)));
  });
  if (CONFIG.security) {
    ids.push(CONFIG.security.lock, ...(CONFIG.security.windows || []), ...(CONFIG.security.cameras || []));
    (CONFIG.security.doors || []).forEach(d => {
      if (typeof d === 'string') ids.push(d);
      else if (d && d.entity) ids.push(d.entity);
    });
    getLocksList(CONFIG.security).forEach(l => ids.push(l.entity, l.battery));
  }
  (CONFIG.lights || []).forEach(g => ids.push(...(g.entities || [])));
  if (CONFIG.lightsMain && CONFIG.lightsMain.mode === 'custom') {
    ids.push(...(CONFIG.lightsMain.entities || []));
  }
  const collectWidgetEntities = w => {
    if (!w) return;
    if (w.type === 'buli_table') ids.push(w.entity || 'sensor.bund_scoreboard2');
    else if (w.type === 'f1_next') ids.push(w.entity || 'sensor.f1_next_race', 'sensor.f1_race_f1_next_race');
    else if (w.type === 'f1_standings') ids.push(w.entity || 'sensor.f1_driver_standings', 'sensor.f1_championship_f1_driver_standings');
    else if (w.entity) ids.push(w.entity);
    if (Array.isArray(w.entities)) ids.push(...w.entities);
    if (w.items) w.items.forEach(it => ids.push(it.entity));
  };
  (CONFIG.customPages || []).forEach(p => (p.widgets || []).forEach(collectWidgetEntities));
  (CONFIG.dashboardLayout || []).forEach(it => {
    if (it && it.isCustomWidget && it.widget) collectWidgetEntities(it.widget);
  });
  if (CONFIG.mediaHub) {
    (CONFIG.mediaHub.players || []).forEach(p => { if (p && p.entity) ids.push(p.entity); });
    if (CONFIG.mediaHub.defaultPlayer) ids.push(CONFIG.mediaHub.defaultPlayer);
    const mp = CONFIG.mediaHub.providers || {};
    if (mp.ytube_free && mp.ytube_free.entity) ids.push(mp.ytube_free.entity);
    if (mp.local_library && mp.local_library.entity) ids.push(mp.local_library.entity);
    if (mp.spotify && mp.spotify.entity) ids.push(mp.spotify.entity);
  }
  ENTITIES = [...new Set(ids.filter(Boolean))];
}

let lastSig = '';
let _tickSkipToggle = false;
function tick(force) {
  if (!force && ((typeof document !== 'undefined' && document.hidden) || (typeof isScreensaverActive !== 'undefined' && isScreensaverActive))) {
    return;
  }
  if (!force && typeof getEffectivePerformanceMode === 'function' && getEffectivePerformanceMode()) {
    _tickSkipToggle = !_tickSkipToggle;
    if (_tickSkipToggle) return;
  }
  if (DEMO && getHass()) {
    ensureHassLiveSync();
  }
  const effStyle = typeof getEffectiveUiStyle === 'function' ? getEffectiveUiStyle() : 'classic';
  if (ui.view === 'kameras') {
    const camSig = `#kameras:${getLang()}:${effStyle}:${canUseGo2rtc()}:${go2rtcState.modeOverride}:${ui.editMode}:${CONFIG.camCols}`;
    if (force || lastSig !== camSig) { lastSig = camSig; render(); }
    return;
  }
  if (coverDrag.active) return;
  const spRev = (typeof sportsHubState !== 'undefined' && sportsHubState.rev) || 0;
  const sig = ENTITIES.map(id => { const s = S(id); if (!s) return '-'; const a = s.attributes || {}; return [s.state, a.temperature, a.current_temperature, a.humidity, a.wind_speed, a.pressure, a.precipitation, a.hvac_action, a.current_position, a.fan_mode, a.preset_mode, a.percentage, a.brightness, a.color_temp_kelvin, a.volume_level, a.battery_level, a.battery].join('|'); }).join(';')
    + `#${getLang()}:${effStyle}:${ui.room}${ui.view}${ui.showAll}${ui.editMode}${ui.profileMenuOpen}${ui.seriesVer}:${spRev}:${homeCalendarState.loadedAt}:${homeCalendarState.rev}:${homeCalendarState.monthOffset}:${homeCalendarState.selectedDateKey}:${CONFIG.calendarHomeStyle}:${CONFIG.calendarPageStyle}${weatherForecastState.loadedAt}${ui.unlockArmedUntil > Date.now()}:${canUseGo2rtc()}:${go2rtcState.modeOverride}`;
  if (force || sig !== lastSig) { lastSig = sig; render(); }
  if (typeof MediaHubWidget !== 'undefined') MediaHubWidget.updateAll();
}

function runtimeTick() {
  if (typeof document !== 'undefined' && document.hidden) return;
  if (typeof isScreensaverActive !== 'undefined' && isScreensaverActive) return;
  const nowMs = Date.now();
  document.querySelectorAll('.rt').forEach(el => { el.textContent = fmtDur(nowMs - +el.dataset.since); });

  document.querySelectorAll('.f1-timer').forEach(el => {
    const diff = +el.dataset.target - nowMs;
    if (diff <= 0) { el.textContent = t('sports.live'); return; }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    el.textContent = `T-${d}d ${pad(h)}h ${pad(m)}m`;
  });

  if (CONFIG.showDateTime) {
    const now = new Date(nowMs);
    const tz = CONFIG.dateTimeTimeZone || 'Europe/Berlin';
    const loc = getLang() === 'en' ? 'en-US' : (CONFIG.dateTimeLocale || 'de-DE');
    const dEl = document.getElementById('hub-date');
    const tEl = document.getElementById('hub-time');
    if (dEl) dEl.textContent = fmtDT(now, loc, { timeZone: tz, weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
    if (tEl) tEl.textContent = fmtDT(now, loc, { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  const hpDateEl = document.getElementById('hp-side-date');
  const hpTimeEl = document.getElementById('hp-side-time');
  if (hpDateEl || hpTimeEl) {
    const now = new Date(nowMs);
    const tz = CONFIG.dateTimeTimeZone || 'Europe/Berlin';
    const loc = getLang() === 'en' ? 'en-US' : (CONFIG.dateTimeLocale || 'de-DE');
    if (hpDateEl) hpDateEl.textContent = fmtDT(now, loc, { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' });
    if (hpTimeEl) hpTimeEl.textContent = fmtDT(now, loc, { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  }
}

/* ---------- Rolladen Drag ---------- */
function updateCoverDrag(ev, final = false) {
  const bar = coverDrag.el; if (!bar) return;
  const rect = bar.getBoundingClientRect(); if (!rect.width) return;
  const exact = clamp(((ev.clientX - rect.left) / rect.width) * 100, 0, 100), pos = Math.round(exact);
  const fill = bar.querySelector('.cover-bar-fill'); if (fill) fill.style.width = exact + '%';
  const label = bar.closest('.cover-row')?.querySelector('.dv small'); if (label) label.textContent = pos + ' %';
  const now = Date.now();
  if (pos !== coverDrag.lastSentPos && (final || now - coverDrag.lastSentAt >= 140)) {
    call('cover', 'set_cover_position', { entity_id: coverDrag.entity, position: pos }, false);
    coverDrag.lastSentPos = pos; coverDrag.lastSentAt = now;
  }
}
document.addEventListener('pointerdown', ev => {
  const bar = ev.target.closest('.cover-bar[data-act="cPos"]');
  if (!bar || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
  ev.preventDefault();
  Object.assign(coverDrag, { active: true, el: bar, entity: bar.dataset.e, pointerId: ev.pointerId, lastSentAt: 0, lastSentPos: null });
  bar.classList.add('dragging');
  try { bar.setPointerCapture(ev.pointerId); } catch (_) {}
  updateCoverDrag(ev, true);
});
document.addEventListener('pointermove', ev => { if (coverDrag.active && ev.pointerId === coverDrag.pointerId) { ev.preventDefault(); updateCoverDrag(ev, false); } });
function finishCoverDrag(ev) {
  if (!coverDrag.active || (ev.pointerId != null && ev.pointerId !== coverDrag.pointerId)) return;
  if (ev.clientX != null) updateCoverDrag(ev, true);
  if (coverDrag.el) coverDrag.el.classList.remove('dragging');
  coverDrag.active = false;
  setTimeout(() => tick(true), 350);
}
document.addEventListener('pointerup', finishCoverDrag);
document.addEventListener('pointercancel', finishCoverDrag);

/* ---------- Live-Slider im Geräte-Detail-Popup ---------- */
let ddSliderTimer = null;
document.addEventListener('input', ev => {
  const el = ev.target;
  if (!el || !el.dataset || !el.dataset.act) return;
  const act = el.dataset.act;

  if (el.dataset && el.dataset.kind === 'num') {
    const lab = document.querySelector(`.sv[data-v="${el.dataset.ent}"]`);
    if (lab) lab.textContent = `${fmt(parseFloat(el.value), 2)} ${el.dataset.unit || ''}`;
    return;
  }
  if (act === 'ddLightBri') {
    const v = parseInt(el.value, 10) || 0;
    const lbl = document.getElementById('dd-bri-lbl');
    if (lbl) lbl.textContent = v + '%';
    clearTimeout(ddSliderTimer);
    ddSliderTimer = setTimeout(() => {
      if (v <= 0) call('light', 'turn_off', { entity_id: el.dataset.e });
      else call('light', 'turn_on', { entity_id: el.dataset.e, brightness_pct: v });
    }, 120);
  } else if (act === 'ddLightCt') {
    const k = parseInt(el.value, 10) || 3000;
    const lbl = document.getElementById('dd-ct-lbl');
    if (lbl) lbl.textContent = k + ' K';
    clearTimeout(ddSliderTimer);
    ddSliderTimer = setTimeout(() => {
      call('light', 'turn_on', { entity_id: el.dataset.e, color_temp_kelvin: k });
    }, 120);
  } else if (act === 'ddLightColorPick') {
    const rgb = hexToRgb(el.value);
    clearTimeout(ddSliderTimer);
    ddSliderTimer = setTimeout(() => {
      call('light', 'turn_on', { entity_id: el.dataset.e, rgb_color: rgb });
    }, 120);
  } else if (act === 'ddGrpBri') {
    const v = parseInt(el.value, 10) || 0;
    const lbl = document.getElementById('dd-grp-bri-lbl');
    if (lbl) lbl.textContent = v + '%';
    const g = (CONFIG.lights || [])[+el.dataset.i];
    if (g && g.entities) {
      const targetEnts = getGroupToggleEntities(g);
      const ents = targetEnts.length ? targetEnts : g.entities;
      clearTimeout(ddSliderTimer);
      ddSliderTimer = setTimeout(() => {
        if (v <= 0) call('light', 'turn_off', { entity_id: ents });
        else call('light', 'turn_on', { entity_id: ents, brightness_pct: v });
      }, 140);
    }
  } else if (act === 'ddMediaVol') {
    const v = parseInt(el.value, 10) || 0;
    const lbl = document.getElementById('dd-vol-lbl');
    if (lbl) lbl.textContent = v + '%';
    clearTimeout(ddSliderTimer);
    ddSliderTimer = setTimeout(() => {
      call('media_player', 'volume_set', { entity_id: el.dataset.e, volume_level: v / 100 });
    }, 120);
  } else if (act === 'ddCoverPos') {
    const v = parseInt(el.value, 10) || 0;
    const lbl = document.getElementById('dd-cov-lbl');
    if (lbl) lbl.textContent = v + '%';
    clearTimeout(ddSliderTimer);
    ddSliderTimer = setTimeout(() => {
      call('cover', 'set_cover_position', { entity_id: el.dataset.e, position: v });
    }, 150);
  } else if (act === 'ddClimTemp') {
    const v = parseFloat(el.value) || 21;
    const lbl = document.getElementById('dd-clim-lbl');
    if (lbl) lbl.textContent = fmt(v, 1) + ' °C';
    clearTimeout(ddSliderTimer);
    ddSliderTimer = setTimeout(() => {
      call('climate', 'set_temperature', { entity_id: el.dataset.e, temperature: v });
    }, 150);
  } else if (act === 'qeDashSpanInput') {
    const item = CONFIG.dashboardLayout[+el.dataset.i];
    if (item) {
      item.span = clamp(parseInt(el.value, 10) || 12, 1, 12);
      saveConfigToServer(CONFIG);
      tick(true);
    }
  } else if (act === 'qeDashColsInput') {
    const n = clamp(parseInt(el.value, 10) || 0, 1, 12);
    if (n >= 1) {
      CONFIG.dashboardCols = `${n}-col`;
      saveConfigToServer(CONFIG);
      tick(true);
    }
  } else if (act === 'qePageColsInput') {
    const n = clamp(parseInt(el.value, 10) || 0, 1, 12);
    const pg = (CONFIG.customPages || [])[+el.dataset.pi];
    if (pg && n >= 1) {
      pg.layout = `${n}col`;
      saveConfigToServer(CONFIG);
      tick(true);
    }
  } else if (act === 'qeKlimaColsInput') {
    const n = clamp(parseInt(el.value, 10) || 0, 1, 12);
    if (n >= 1) {
      CONFIG.klimaCols = String(n);
      saveConfigToServer(CONFIG);
      tick(true);
    }
  } else if (act === 'qeCamColsInput') {
    const n = clamp(parseInt(el.value, 10) || 0, 1, 12);
    if (n >= 1) {
      CONFIG.camCols = String(n);
      saveConfigToServer(CONFIG);
      tick(true);
    }
  }
});

/* ---------- Long-Press & Rechtsklick für Lichter-Kacheln ---------- */
let lgrpHoldTimer = null;
let lgrpLongPressed = false;
let lgrpStartX = 0;
let lgrpStartY = 0;

document.addEventListener('pointerdown', ev => {
  if (ev.target.closest('.tile-dots-btn')) return;
  const tile = ev.target.closest('.tile-light[data-act="lgrp"]');
  if (!tile) return;
  if (ev.button != null && ev.button !== 0) return;
  lgrpLongPressed = false;
  lgrpStartX = ev.clientX;
  lgrpStartY = ev.clientY;
  const idx = +tile.dataset.i;
  clearTimeout(lgrpHoldTimer);
  lgrpHoldTimer = setTimeout(() => {
    lgrpLongPressed = true;
    try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {}
    openLightGroupModal(idx);
  }, 450);
});

document.addEventListener('pointermove', ev => {
  if (!lgrpHoldTimer) return;
  if (Math.hypot(ev.clientX - lgrpStartX, ev.clientY - lgrpStartY) > 10) {
    clearTimeout(lgrpHoldTimer);
    lgrpHoldTimer = null;
  }
});

['pointerup', 'pointercancel', 'pointerleave'].forEach(evName => {
  document.addEventListener(evName, () => {
    if (lgrpHoldTimer) {
      clearTimeout(lgrpHoldTimer);
      lgrpHoldTimer = null;
    }
  });
});

document.addEventListener('contextmenu', ev => {
  const tile = ev.target.closest('.tile-light[data-act="lgrp"]');
  if (!tile) return;
  ev.preventDefault();
  clearTimeout(lgrpHoldTimer);
  lgrpHoldTimer = null;
  lgrpLongPressed = false;
  openLightGroupModal(+tile.dataset.i);
});

/* ---------- Klick-Steuerung ---------- */
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && ui.profileMenuOpen) {
    ui.profileMenuOpen = false;
    tick(true);
  }
});

document.addEventListener('click', ev => {
  if (ui.profileMenuOpen && !ev.target.closest('.me-wrap')) {
    ui.profileMenuOpen = false;
    tick(true);
  }
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act;
  if (act === 'toggleProfileMenu') {
    ui.profileMenuOpen = !ui.profileMenuOpen;
    tick(true);
    return;
  }
  if (ui.profileMenuOpen && el.closest('.me-popover')) {
    ui.profileMenuOpen = false;
  }
  if (act === 'lgrp' && el.classList.contains('tile-light') && lgrpLongPressed) {
    lgrpLongPressed = false;
    return;
  }
  if (act === 'noop' || act === 'cPos') return;
  if (act === 'lbClose') { closeLB(); return; }
  if (act === 'lbFullscreen') { toggleLBFullscreen(); return; }
  if (act === 'lbSwitchSource') { switchLBSource(); return; }
  if (act === 'pinClose') { document.getElementById('pinmodal').classList.remove('show'); return; }
  if (act === 'pinkey') { handlePinKey(el.dataset.k); return; }

  /* ---------- PHASE 4: QUICK-EDIT MODUS (Live auf dem Dashboard & Unterseiten) ---------- */
  if (act === 'toggleEditMode') {
    if (!ui.editMode) {
      requirePin('editor', () => {
        ui.editMode = true;
        toast('Quick-Edit aktiv – verschiebe Karten & Spalten direkt per Klick!');
        tick(true);
      }, 'Quick-Edit entsperren');
    } else {
      ui.editMode = false;
      saveConfigToServer(CONFIG);
      tick(true);
    }
    return;
  }
  if (act === 'cfgOpenTab') {
    const tab = el.dataset.tab || 'allgemein', sub = el.dataset.subtab || null;
    ensureEditorLoaded().then(() => openCfgEditor(tab, sub)).catch(() => toast('Konfigurator konnte nicht geladen werden'));
    return;
  }
  if (act === 'qeDashCols') {
    CONFIG.dashboardCols = el.dataset.cols || '2-asym';
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeDashMove') {
    moveItem(CONFIG.dashboardLayout, +el.dataset.i, +el.dataset.dir);
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeDashCol') {
    const item = CONFIG.dashboardLayout[+el.dataset.i];
    if (item) {
      item.col = el.dataset.col === 'full' ? 'full' : (parseInt(el.dataset.col, 10) || 1);
      saveConfigToServer(CONFIG);
      tick(true);
    }
    return;
  }
  if (act === 'qeDashWidth') {
    const item = CONFIG.dashboardLayout[+el.dataset.i];
    if (item) {
      item.width = el.dataset.w || '100';
      saveConfigToServer(CONFIG);
      tick(true);
    }
    return;
  }
  if (act === 'qeDashSpan') {
    const item = CONFIG.dashboardLayout[+el.dataset.i];
    if (item) {
      item.span = clamp(parseInt(el.dataset.span, 10) || 12, 1, 12);
      saveConfigToServer(CONFIG);
      tick(true);
    }
    return;
  }
  if (act === 'qeDashLayoutMode') {
    CONFIG.dashboardLayoutMode = el.dataset.mode || 'columns';
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeDashColRatio') {
    CONFIG.dashboardColRatio = el.dataset.ratio || '';
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'forceReloadApp') {
    forceReloadApp(false);
    return;
  }
  if (act === 'qeDashScope') {
    const item = CONFIG.dashboardLayout[+el.dataset.i];
    if (item) {
      const rooms = CONFIG.rooms && CONFIG.rooms.length ? CONFIG.rooms : [{ name: 'Home' }];
      const curRoom = rooms[ui.room] || rooms[0];
      const curRoomScope = (ui.room > 0 && curRoom && curRoom.name) ? `room:${curRoom.name}` : null;
      if (item.scope === 'all') {
        item.scope = 'home';
      } else if (item.scope === 'home' && curRoomScope) {
        item.scope = curRoomScope;
      } else {
        item.scope = 'all';
      }
      saveConfigToServer(CONFIG);
      tick(true);
    }
    return;
  }
  if (act === 'cfgScopeRoomToggle') {
    const cardId = el.dataset.card;
    const roomName = el.dataset.room;
    const item = (cfgDraft && cfgDraft.dashboardLayout || []).find(x => x && x.id === cardId);
    if (item && roomName) {
      if (!Array.isArray(item.scopeRooms)) item.scopeRooms = ['Home'];
      const idx = item.scopeRooms.indexOf(roomName);
      if (idx >= 0) item.scopeRooms.splice(idx, 1);
      else item.scopeRooms.push(roomName);
      item.scope = 'custom';
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgBellPageToggle') {
    if (!cfgDraft) return;
    if (!cfgDraft.bellPopup) cfgDraft.bellPopup = { show: true, behavior: 'popup', pageFilter: 'selected', allowedPages: [] };
    if (!Array.isArray(cfgDraft.bellPopup.allowedPages)) cfgDraft.bellPopup.allowedPages = [];
    const pgKey = el.dataset.page;
    if (pgKey) {
      const idx = cfgDraft.bellPopup.allowedPages.indexOf(pgKey);
      if (idx >= 0) cfgDraft.bellPopup.allowedPages.splice(idx, 1);
      else cfgDraft.bellPopup.allowedPages.push(pgKey);
      cfgDraft.bellPopup.pageFilter = 'selected';
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgTogglePageWidget') {
    const pi = +el.dataset.pi;
    const wType = el.dataset.wtype;
    const wTitle = el.dataset.wtitle || '';
    const pg = cfgDraft && cfgDraft.customPages && cfgDraft.customPages[pi];
    if (pg && wType) {
      if (!Array.isArray(pg.widgets)) pg.widgets = [];
      const existingIdx = pg.widgets.findIndex(w => w && w.type === wType);
      if (existingIdx >= 0) {
        pg.widgets.splice(existingIdx, 1);
        toast(`„${wTitle || wType}“ von Unterseite „${pg.label}“ entfernt`);
      } else {
        pg.widgets.push({ type: wType, title: wTitle, col: 'auto', show: true });
        toast(`„${wTitle || wType}“ zu Unterseite „${pg.label}“ hinzugefügt`);
      }
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgAddDashWidget') {
    if (!cfgDraft || !Array.isArray(cfgDraft.dashboardLayout)) return;
    const newId = 'cw_' + Date.now();
    cfgDraft.dashboardLayout.push({
      id: newId,
      isCustomWidget: true,
      label: '🧩 Eigenes Widget (Power Flow)',
      col: 2,
      width: '100',
      span: 6,
      show: true,
      scope: 'home',
      cfgTab: 'layout',
      widget: { type: 'power_flow', title: 'Power Flow', mode: 'auto', show: true }
    });
    renderCfgModal(true);
    toast('Neues Startseiten-Widget am Ende der Liste hinzugefügt');
    return;
  }
  if (act === 'cfgDelDashWidget') {
    if (!cfgDraft || !Array.isArray(cfgDraft.dashboardLayout)) return;
    cfgDraft.dashboardLayout.splice(+el.dataset.i, 1);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgAddDashWStatItem') {
    const item = cfgDraft && cfgDraft.dashboardLayout && cfgDraft.dashboardLayout[+el.dataset.i];
    if (item && item.widget) {
      if (!Array.isArray(item.widget.items)) item.widget.items = [];
      item.widget.items.push({ name: 'Kurve', entity: '', attr: '', color: '#a99bff' });
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgDelDashWStatItem') {
    const item = cfgDraft && cfgDraft.dashboardLayout && cfgDraft.dashboardLayout[+el.dataset.i];
    if (item && item.widget && Array.isArray(item.widget.items)) {
      item.widget.items.splice(+el.dataset.si, 1);
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgGenRoomPage') {
    if (!cfgDraft) return;
    let rName = el.dataset.room || '';
    if (!rName || rName === '__prompt__') {
      const entered = prompt('Für welchen Raum soll eine eigene Menü-Unterseite erstellt werden? (z. B. Büro, Wohnzimmer, Werkstatt):', 'Büro');
      if (!entered || !entered.trim()) return;
      rName = entered.trim();
    }
    if (!Array.isArray(cfgDraft.rooms)) cfgDraft.rooms = [];
    let roomObj = cfgDraft.rooms.find(r => r && r.name && r.name.toLowerCase() === rName.toLowerCase());
    if (!roomObj) {
      roomObj = { name: rName, image: '', color: '#2a2350', showLiveBadge: true, camButtons: [], chips: [] };
      cfgDraft.rooms.push(roomObj);
    }
    if (!Array.isArray(cfgDraft.customPages)) cfgDraft.customPages = [];
    const pageId = 'room_' + safeId(rName).toLowerCase();
    let page = cfgDraft.customPages.find(p => p && (p.id === pageId || (p.label && p.label.toLowerCase() === rName.toLowerCase())));
    const defaultWidgets = [
      { type: 'devices', title: `Geräte · ${rName}`, room: rName, entity: rName, col: '1', show: true },
      { type: 'lights', title: `Lichter · ${rName}`, room: rName, entity: rName, col: '1', show: true },
      { type: 'covers', title: `Rolläden · ${rName}`, room: rName, entity: rName, col: '1', show: true },
      { type: 'climate_room', title: `Raumklima · ${rName}`, room: rName, entity: rName, col: '2', show: true },
      { type: 'ventilation', title: `Lüftung · ${rName}`, room: rName, entity: rName, col: '2', show: true }
    ];
    if (roomObj.camera || roomObj.webrtc) {
      defaultWidgets.push({ type: 'camera', title: `Kamera · ${rName}`, entity: roomObj.camera || '', stream: roomObj.webrtc || '', col: '2', show: true });
    }
    if (!page) {
      page = {
        id: pageId,
        label: rName,
        icon: 'home',
        eyebrow: 'Raum-Dashboard',
        title: rName,
        intro: `Alle Geräte, Lichter, Rolläden und Klimadaten für ${rName} auf einen Blick.`,
        layout: '2col-asym',
        widgets: defaultWidgets
      };
      cfgDraft.customPages.push(page);
      toast(`✨ Raum-Unterseite „${rName}“ inkl. 5 Raum-Widgets erstellt!`);
    } else {
      if (!Array.isArray(page.widgets)) page.widgets = [];
      defaultWidgets.forEach(dw => {
        if (!page.widgets.some(w => w && w.type === dw.type)) {
          page.widgets.push(dw);
        }
      });
      toast(`✨ Raum-Unterseite „${rName}“ aktualisiert & geöffnet!`);
    }
    cfgTab = 'kalender';
    if (typeof cfgOpenBoxes !== 'undefined') cfgOpenBoxes.add(`page_${page.id}`);
    renderCfgModal(false);
    return;
  }
  if (act === 'cfgPinCurrentAsDeviceStart') {
    const rooms = (CONFIG && CONFIG.rooms) || [{ name: 'Home' }];
    const curRoomName = (rooms[ui.room] && rooms[ui.room].name) || 'Home';
    saveDeviceProfile({
      startView: ui.view || 'dashboard',
      startRoom: (ui.view === 'dashboard') ? curRoomName : ''
    });
    renderCfgModal(true);
    toast(`📌 Aktuelle Ansicht (${ui.view === 'dashboard' ? 'Raum: ' + curRoomName : ui.view}) als Startansicht für dieses Gerät gespeichert`);
    return;
  }
  if (act === 'cfgResetDeviceProfile') {
    saveDeviceProfile({
      deviceName: '',
      startView: '',
      startRoom: '',
      returnToStartMins: 0,
      kioskOverride: 'global',
      screensaverOverride: 'global',
      performanceOverride: 'global',
      uiStyleOverride: 'global'
    });
    renderCfgModal(true);
    toast('Endgeräte-Profil auf globale Standardwerte zurückgesetzt');
    return;
  }
  if (act === 'cfgItemLocToggle' || act === 'cfgItemLocOnly') {
    if (!cfgDraft) return;
    const kind = el.dataset.kind;
    const idx = +el.dataset.i;
    const loc = el.dataset.loc;
    let targetItem = null;
    let cardId = null;
    let widgetType = null;
    let widgetTitle = '';
    if (kind === 'dev') {
      targetItem = (cfgDraft.devices || [])[idx];
      cardId = (targetItem && targetItem.tab && targetItem.tab !== 'geraete') ? 'extra_tabs' : 'devices';
      widgetType = 'devices';
      widgetTitle = 'Geräte';
    } else if (kind === 'cov') {
      targetItem = (cfgDraft.covers || [])[idx];
      cardId = 'covers';
      widgetType = 'covers';
      widgetTitle = 'Rolläden';
    } else if (kind === 'light') {
      targetItem = (cfgDraft.lights || [])[idx];
      cardId = 'lights';
      widgetType = 'lights';
      widgetTitle = 'Lichter';
    } else if (kind === 'fav') {
      targetItem = (cfgDraft.favorites || [])[idx];
      cardId = 'favorites';
      widgetType = 'favorites';
      widgetTitle = 'Schnellauswahl';
    } else if (kind === 'app') {
      targetItem = (cfgDraft.appliances && cfgDraft.appliances.items || [])[idx];
      cardId = 'appliances';
      widgetType = 'appliances';
      widgetTitle = 'Haushaltsgeräte';
    }
    if (!targetItem || !loc) return;

    let arr = normalizeItemShowOn(targetItem, 'Home').filter(x => x !== 'none');
    if (loc === 'all') {
      arr = ['all'];
    } else if (act === 'cfgItemLocOnly') {
      arr = [loc];
    } else {
      arr = arr.filter(x => x !== 'all');
      const existingIdx = arr.findIndex(x => String(x).toLowerCase() === String(loc).toLowerCase());
      if (existingIdx >= 0) {
        arr.splice(existingIdx, 1);
      } else {
        arr.push(loc);
      }
      if (!arr.length) arr = ['none'];
    }
    targetItem.showOn = arr;
    targetItem.room = arr.includes('all') ? '' : (arr.find(x => !x.startsWith('page:') && x !== 'none') || '');

    // Falls einem Raum-Tab außer Home zugewiesen: sicherstellen, dass die übergeordnete Kachel im Layout in Raum-Tabs erlaubt ist
    if (cardId && !loc.startsWith('page:') && loc !== 'Home' && loc !== 'none') {
      const dlItem = (cfgDraft.dashboardLayout || []).find(x => x && x.id === cardId);
      if (dlItem && dlItem.scope === 'home') {
        dlItem.scope = 'all';
      }
    }

    // Falls einer eigenen Unterseite (page:...) zugewiesen: sicherstellen, dass das passende Widget auf dieser Unterseite liegt
    if (widgetType && loc.startsWith('page:') && arr.some(x => x.toLowerCase() === loc.toLowerCase())) {
      const pid = loc.slice(5);
      const pg = (cfgDraft.customPages || []).find(p => p && p.id === pid);
      if (pg) {
        if (!Array.isArray(pg.widgets)) pg.widgets = [];
        if (!pg.widgets.some(w => w && w.type === widgetType)) {
          pg.widgets.push({ type: widgetType, title: widgetTitle, col: 'auto', show: true });
          toast(`Kachel „${widgetTitle}“ automatisch auf Unterseite „${pg.label}“ aktiviert`);
        }
      }
    }

    renderCfgModal(true);
    return;
  }
  if (act === 'qeDashVis') {
    const item = CONFIG.dashboardLayout[+el.dataset.i];
    if (item) {
      item.show = item.show === false ? true : false;
      saveConfigToServer(CONFIG);
      tick(true);
    }
    return;
  }
  if (act === 'qeSetKlimaCols') {
    CONFIG.klimaCols = el.dataset.cols || 'auto';
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeKlimaMove') {
    moveItem(CONFIG.climateRooms, +el.dataset.i, +el.dataset.dir);
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeKlimaVis') {
    const r = CONFIG.climateRooms[+el.dataset.i];
    if (r) { r.show = r.show === false ? true : false; saveConfigToServer(CONFIG); tick(true); }
    return;
  }
  if (act === 'qeSetCamCols') {
    CONFIG.camCols = el.dataset.cols || 'auto';
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeCamMove') {
    moveItem(CONFIG.webrtcCameras, +el.dataset.i, +el.dataset.dir);
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'qeCamVis') {
    const cam = CONFIG.webrtcCameras[+el.dataset.i];
    if (cam) { cam.show = cam.show === false ? true : false; saveConfigToServer(CONFIG); tick(true); }
    return;
  }
  if (act === 'qePageLayout') {
    const pg = (CONFIG.customPages || [])[+el.dataset.pi];
    if (pg) { pg.layout = el.dataset.layout || 'grid'; saveConfigToServer(CONFIG); tick(true); }
    return;
  }
  if (act === 'qeWidgetMove') {
    const pg = (CONFIG.customPages || [])[+el.dataset.pi];
    if (pg && pg.widgets) { moveItem(pg.widgets, +el.dataset.wi, +el.dataset.dir); saveConfigToServer(CONFIG); tick(true); }
    return;
  }
  if (act === 'qeWidgetCol') {
    const w = (CONFIG.customPages || [])[+el.dataset.pi]?.widgets?.[+el.dataset.wi];
    if (w) { w.col = el.dataset.col || 'auto'; saveConfigToServer(CONFIG); tick(true); }
    return;
  }
  if (act === 'qeWidgetVis') {
    const w = (CONFIG.customPages || [])[+el.dataset.pi]?.widgets?.[+el.dataset.wi];
    if (w) { w.show = w.show === false ? true : false; saveConfigToServer(CONFIG); tick(true); }
    return;
  }

  /* ---------- PHASE 3: SMART DEVICE & LIGHT GROUP DETAIL POPUPS ---------- */
  if (act === 'devDetail') {
    openDeviceDetailModal(el.dataset.e, el.dataset.name || '');
    return;
  }
  if (act === 'lgrpDetail') {
    openLightGroupModal(+el.dataset.i);
    return;
  }
  if (act === 'ddToggle') {
    toggleDevice(el.dataset.e);
    setTimeout(() => {
      if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal();
      else if (sm.open && sm.mode === 'lgrpDetail') renderLightGroupModal();
      tick(true);
    }, 250);
    return;
  }
  if (act === 'ddLightBriBtn') {
    const v = parseInt(el.dataset.v, 10) || 50;
    call('light', 'turn_on', { entity_id: el.dataset.e, brightness_pct: v });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddLightCtBtn') {
    const k = parseInt(el.dataset.v, 10) || 3000;
    call('light', 'turn_on', { entity_id: el.dataset.e, color_temp_kelvin: k });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddLightRgbSwatch') {
    const rgb = (el.dataset.rgb || '255,200,120').split(',').map(Number);
    call('light', 'turn_on', { entity_id: el.dataset.e, rgb_color: rgb });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddLightEffect') {
    call('light', 'turn_on', { entity_id: el.dataset.e, effect: el.dataset.v });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddGrpBriBtn') {
    const g = (CONFIG.lights || [])[+el.dataset.i];
    const v = parseInt(el.dataset.v, 10) || 50;
    if (g && g.entities) {
      const targetEnts = getGroupToggleEntities(g);
      const ents = targetEnts.length ? targetEnts : g.entities;
      call('light', 'turn_on', { entity_id: ents, brightness_pct: v });
      setTimeout(() => { if (sm.open && sm.mode === 'lgrpDetail') renderLightGroupModal(); tick(true); }, 250);
    }
    return;
  }
  if (act === 'ddGrpRgbSwatch') {
    const g = (CONFIG.lights || [])[+el.dataset.i];
    const rgb = (el.dataset.rgb || '255,200,120').split(',').map(Number);
    if (g && g.entities) {
      const targetEnts = getGroupToggleEntities(g);
      const ents = targetEnts.length ? targetEnts : g.entities;
      call('light', 'turn_on', { entity_id: ents, rgb_color: rgb });
      setTimeout(() => { if (sm.open && sm.mode === 'lgrpDetail') renderLightGroupModal(); tick(true); }, 250);
    }
    return;
  }
  if (act === 'ddToggleExclGrp' || act === 'ddToggleExclMain') {
    const g = (CONFIG.lights || [])[+el.dataset.i];
    const ent = el.dataset.e;
    if (g && ent) {
      const key = act === 'ddToggleExclGrp' ? 'excludeGroup' : 'excludeMain';
      if (!Array.isArray(g[key])) g[key] = [];
      const pos = g[key].indexOf(ent);
      if (pos >= 0) g[key].splice(pos, 1);
      else g[key].push(ent);
      saveConfigToServer(CONFIG);
      if (sm.open && sm.mode === 'lgrpDetail') renderLightGroupModal();
      tick(true);
    }
    return;
  }
  if (act === 'ddMediaPower') {
    const st = S(el.dataset.e)?.state;
    call('media_player', (st && st !== 'off' && st !== 'standby') ? 'turn_off' : 'turn_on', { entity_id: el.dataset.e });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddMediaCmd') {
    call('media_player', el.dataset.cmd, { entity_id: el.dataset.e });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddMediaMute') {
    call('media_player', 'volume_mute', { entity_id: el.dataset.e, is_volume_muted: el.dataset.mute === '1' });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddMediaVolBtn') {
    const v = parseInt(el.dataset.v, 10) || 30;
    call('media_player', 'volume_set', { entity_id: el.dataset.e, volume_level: v / 100 });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'ddMediaSource') {
    call('media_player', 'select_source', { entity_id: el.dataset.e, source: el.dataset.v });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'cov') {
    call('cover', el.dataset.fn, { entity_id: el.dataset.e });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'covPos') {
    call('cover', 'set_cover_position', { entity_id: el.dataset.e, position: parseInt(el.dataset.pos, 10) || 0 });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'kStep') {
    const e = el.dataset.e, s = S(e);
    if (s) {
      const a = s.attributes || {}, cur = a.temperature ?? a.current_temperature ?? 21;
      const nv = clamp(cur + parseFloat(el.dataset.d || '0.5'), a.min_temp ?? 5, a.max_temp ?? 35);
      call('climate', 'set_temperature', { entity_id: e, temperature: nv });
      setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    }
    return;
  }
  if (act === 'kMode') {
    call('climate', 'set_hvac_mode', { entity_id: el.dataset.e, hvac_mode: el.dataset.m });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'kPreset') {
    call('climate', 'set_preset_mode', { entity_id: el.dataset.e, preset_mode: el.dataset.p });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }
  if (act === 'kFan') {
    call('climate', 'set_fan_mode', { entity_id: el.dataset.e, fan_mode: el.dataset.f });
    setTimeout(() => { if (sm.open && sm.mode === 'devDetail') renderDeviceDetailModal(); tick(true); }, 250);
    return;
  }

  /* ---------- KONFIGURATOR-AKTIONEN ---------- */
  if (act === 'cfgOpen') {
    ensureEditorLoaded().then(() => openCfgEditor()).catch(() => toast('Konfigurator konnte nicht geladen werden'));
    return;
  }
  if (act === 'cfgSetDefaultPanel') { setHubAsDefaultPanel(); return; }
  if (act === 'cfgClose') { closeCfgModalAndFree(); return; }
  if (act === 'cfgtab') { cfgTab = el.dataset.tab; renderCfgModal(false); return; }
  if (act === 'cfgDevTab') { cfgDevSubTab = el.dataset.id; renderCfgModal(false); return; }
  if (act === 'cfgMoveDevTab') { moveItem(cfgDraft.deviceTabs, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddDevTab') {
    const name = prompt('Name des neuen Reiters (z. B. Lichter, Steckdosen):', 'Lichter');
    if (name && name.trim()) {
      const id = 'tab_' + Date.now();
      cfgDraft.deviceTabs.push({ id, name: name.trim() });
      cfgDevSubTab = id;
      renderCfgModal(true);
    }
    return;
  }

  /* Design-Presets & Layout-Sortierung im Editor */
  if (act === 'cfgThemePreset') {
    const key = el.dataset.preset;
    const p = THEME_PRESETS && THEME_PRESETS[key];
    if (p) {
      cfgDraft.theme = {
        ...(cfgDraft.theme || {}),
        preset: key,
        bg: p.bg, acc: p.acc, acc2: p.acc2, ok: p.ok, warn: p.warn, cool: p.cool,
        radius: p.radius || (cfgDraft.theme && cfgDraft.theme.radius) || '22px'
      };
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgQuickAcc') {
    if (!cfgDraft.theme) cfgDraft.theme = {};
    cfgDraft.theme.acc = el.dataset.color;
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMoveDL') {
    moveItem(cfgDraft.dashboardLayout, +el.dataset.i, +el.dataset.dir);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgResetDL') {
    cfgDraft.dashboardLayout = DEFAULT_DASHBOARD_LAYOUT();
    cfgDraft.dashboardCols = '2-asym';
    renderCfgModal(true);
    toast('Standard-Layout wiederhergestellt');
    return;
  }

  /* Visueller Multi-Entitäts Chip-Picker (Add / Remove) */
  if (act === 'cfgChipAdd' || act === 'cfgChipDel') {
    const grp = el.dataset.grp;
    const p = el.dataset.p || '';
    let targetArr = null;
    if (grp === 'lightGrp') {
      const g = cfgDraft.lights[+p];
      if (g) { if (!Array.isArray(g.entities)) g.entities = []; targetArr = g.entities; }
    } else if (grp === 'lightsMain') {
      if (!cfgDraft.lightsMain) cfgDraft.lightsMain = { mode: 'custom', group: 0, entities: [] };
      if (!Array.isArray(cfgDraft.lightsMain.entities)) cfgDraft.lightsMain.entities = [];
      targetArr = cfgDraft.lightsMain.entities;
    } else if (grp === 'secWin') {
      if (!Array.isArray(cfgDraft.security.windows)) cfgDraft.security.windows = [];
      targetArr = cfgDraft.security.windows;
    } else if (grp === 'calFam') {
      if (!cfgDraft.calendars) cfgDraft.calendars = { familyEntities: [], trashEntities: [] };
      if (!Array.isArray(cfgDraft.calendars.familyEntities)) cfgDraft.calendars.familyEntities = [];
      targetArr = cfgDraft.calendars.familyEntities;
    } else if (grp === 'calTrash') {
      if (!cfgDraft.calendars) cfgDraft.calendars = { familyEntities: [], trashEntities: [] };
      if (!Array.isArray(cfgDraft.calendars.trashEntities)) cfgDraft.calendars.trashEntities = [];
      targetArr = cfgDraft.calendars.trashEntities;
    } else if (grp === 'wBuli') {
      const [pi, wi] = p.split('_').map(Number);
      const w = cfgDraft.customPages?.[pi]?.widgets?.[wi];
      if (w) {
        if (!Array.isArray(w.entities)) w.entities = w.entity ? [w.entity] : [];
        targetArr = w.entities;
      }
    }

    if (targetArr) {
      if (act === 'cfgChipAdd') {
        const inp = document.getElementById(el.dataset.in);
        const val = inp ? inp.value.trim() : '';
        if (val && !targetArr.includes(val)) {
          targetArr.push(val);
          renderCfgModal(true);
        }
      } else {
        const removed = targetArr.splice(+el.dataset.ci, 1)[0];
        if (grp === 'lightGrp' && removed && cfgDraft.lights[+p]) {
          const g = cfgDraft.lights[+p];
          if (Array.isArray(g.excludeGroup)) g.excludeGroup = g.excludeGroup.filter(x => x !== removed);
          if (Array.isArray(g.excludeMain)) g.excludeMain = g.excludeMain.filter(x => x !== removed);
        }
        renderCfgModal(true);
      }
    }
    return;
  }
  if (act === 'cfgLightExclGrp' || act === 'cfgLightExclMain') {
    const g = cfgDraft && cfgDraft.lights && cfgDraft.lights[+el.dataset.p];
    const ent = el.dataset.e;
    if (g && ent) {
      const key = act === 'cfgLightExclGrp' ? 'excludeGroup' : 'excludeMain';
      if (!Array.isArray(g[key])) g[key] = [];
      const pos = g[key].indexOf(ent);
      if (pos >= 0) g[key].splice(pos, 1);
      else g[key].push(ent);
      renderCfgModal(true);
    }
    return;
  }

  /* Header Badges */
  if (act === 'cfgAddHB') {
    if (!Array.isArray(cfgDraft.headerBadgeItems)) cfgDraft.headerBadgeItems = [];
    cfgDraft.headerBadgeItems.push({ type: 'entity', title: 'Neues Badge', icon: 'plug', format: '[W1]', colorLogic: 'default:blue' });
    renderCfgModal(true); return;
  }
  if (act === 'cfgDelHB') { cfgDraft.headerBadgeItems.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveHB') { moveItem(cfgDraft.headerBadgeItems, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  if (act === 'cfgDelDevTab') {
    const id = el.dataset.id;
    cfgDraft.deviceTabs = (cfgDraft.deviceTabs || []).filter(t => t.id !== id);
    cfgDraft.devices = (cfgDraft.devices || []).filter(d => (d.tab || 'geraete') !== id);
    cfgDevSubTab = 'geraete';
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgSave') {
    const draftToSave = cfgDraft;
    closeCfgModalAndFree();
    if (draftToSave) saveConfigToServer(draftToSave);
    return;
  }

  /* Wetter-Detailfelder hinzufügen / löschen / sortieren */
  if (act === 'cfgAddCT') {
    const arr = getTileArr(el.dataset.s);
    if (arr) { arr.push({ type: 'custom', show: true, label: 'Neu', entity: '', attr: '', icon: 'thermo', decimals: 1 }); renderCfgModal(true); }
    return;
  }
  if (act === 'cfgDelCT') { const arr = getTileArr(el.dataset.s); if (arr) arr.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveCT') { const arr = getTileArr(el.dataset.s); if (arr) moveItem(arr, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgRoomTilesOwn') {
    cfgDraft.rooms[+el.dataset.ri].climateTiles = JSON.parse(JSON.stringify((cfgDraft.climate && cfgDraft.climate.tiles) || DEFAULT_CLIMATE_TILES()));
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgRoomTilesReset') { delete cfgDraft.rooms[+el.dataset.ri].climateTiles; renderCfgModal(true); return; }
  if (act === 'cfgAddWItem') {
    if (!Array.isArray(cfgDraft.weather.items)) cfgDraft.weather.items = [];
    cfgDraft.weather.items.push({ label: 'Neuer Wert', entity: '', attr: '', unit: '', icon: 'drop', decimals: 1 });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelWItem') { cfgDraft.weather.items.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveWItem') { moveItem(cfgDraft.weather.items, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Räume, Kamera-Buttons & Raum-Chips (Badges) */
  if (act === 'cfgAddRoom') {
    cfgDraft.rooms.push({ name: 'Neuer Raum', image: '', color: '#2a2350', showLiveBadge: true, camButtons: [], chips: [] });
    if (typeof cfgOpenBoxes !== 'undefined') cfgOpenBoxes.add(`room_${cfgDraft.rooms.length - 1}`);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelRoom') { cfgDraft.rooms.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveRoom') { moveItem(cfgDraft.rooms, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddChip') {
    const ri = +el.dataset.ri;
    if (!Array.isArray(cfgDraft.rooms[ri].chips)) cfgDraft.rooms[ri].chips = [];
    cfgDraft.rooms[ri].chips.push({ icon: 'thermo', entity: '', unit: '°C', decimals: 1, cls: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelChip') { cfgDraft.rooms[+el.dataset.ri].chips.splice(+el.dataset.ci, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveChip') { moveItem(cfgDraft.rooms[+el.dataset.ri].chips, +el.dataset.ci, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddCamBtn') {
    const ri = +el.dataset.ri;
    if (!Array.isArray(cfgDraft.rooms[ri].camButtons)) cfgDraft.rooms[ri].camButtons = [];
    cfgDraft.rooms[ri].camButtons.push({ name: 'Vergrößern', icon: 'expand', stream: '', entity: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelCamBtn') { cfgDraft.rooms[+el.dataset.ri].camButtons.splice(+el.dataset.bi, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveCamBtn') { moveItem(cfgDraft.rooms[+el.dataset.ri].camButtons, +el.dataset.bi, +el.dataset.dir); renderCfgModal(true); return; }

  /* Geräte & Rolläden + Sortierung */
  if (act === 'cfgAddLight') {
    if (!Array.isArray(cfgDraft.lights)) cfgDraft.lights = [];
    cfgDraft.lights.push({ name: 'Neue Gruppe', entities: [], mainSync: true, showOn: ['Home'] });
    renderCfgModal(true); return;
  }
  if (act === 'cfgDelLight') { cfgDraft.lights.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveLight') { moveItem(cfgDraft.lights, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddDev') { cfgDraft.devices.push({ name: 'Neues Element', room: 'Home', showOn: ['Home'], entity: '', tab: el.dataset.tab || 'geraete' }); renderCfgModal(true); return; }
  if (act === 'cfgDelDev') { cfgDraft.devices.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveDevInTab') {
    const tabId = el.dataset.tab || 'geraete';
    const pos = +el.dataset.pos, dir = +el.dataset.dir;
    const indices = cfgDraft.devices.map((d, idx) => ((d.tab || 'geraete') === tabId ? idx : -1)).filter(idx => idx !== -1);
    const targetPos = pos + dir;
    if (targetPos >= 0 && targetPos < indices.length) {
      const idxA = indices[pos], idxB = indices[targetPos];
      const tmp = cfgDraft.devices[idxA];
      cfgDraft.devices[idxA] = cfgDraft.devices[idxB];
      cfgDraft.devices[idxB] = tmp;
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgAddCov') { cfgDraft.covers.push({ name: 'Rolladen', entity: '', showOn: ['Home'] }); renderCfgModal(true); return; }
  if (act === 'cfgDelCov') { cfgDraft.covers.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveCov') { moveItem(cfgDraft.covers, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Favoriten / Schnellauswahl */
  if (act === 'cfgAddFav') {
    if (!Array.isArray(cfgDraft.favorites)) cfgDraft.favorites = [];
    cfgDraft.favorites.push({ name: '', entity: '', icon: '', showOn: ['Home'] });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelFav') {
    cfgDraft.favorites.splice(+el.dataset.i, 1);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMoveFav') {
    moveItem(cfgDraft.favorites, +el.dataset.i, +el.dataset.dir);
    renderCfgModal(true);
    return;
  }

  /* Haushaltsgeräte */
  if (act === 'cfgAddAppliance') {
    if (!cfgDraft.appliances) cfgDraft.appliances = { show: true, items: [] };
    if (!Array.isArray(cfgDraft.appliances.items)) cfgDraft.appliances.items = [];
    cfgDraft.appliances.show = true;
    cfgDraft.appliances.items.push({ name: 'Neues Gerät', icon: 'washing', stateEntity: '', progEntity: '', remainEntity: '', powerEntity: '', showOn: ['Home'] });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelAppliance') {
    if (cfgDraft.appliances && cfgDraft.appliances.items) {
      cfgDraft.appliances.items.splice(+el.dataset.i, 1);
      renderCfgModal(true);
    }
    return;
  }
  if (act === 'cfgMoveAppliance') {
    if (cfgDraft.appliances && cfgDraft.appliances.items) {
      moveItem(cfgDraft.appliances.items, +el.dataset.i, +el.dataset.dir);
      renderCfgModal(true);
    }
    return;
  }

  /* Zusätzliche Türen */
  if (act === 'cfgAddSecDoor') {
    if (!Array.isArray(cfgDraft.security.doors)) cfgDraft.security.doors = [];
    cfgDraft.security.doors.push({ name: 'Tür', entity: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelSecDoor') {
    if (cfgDraft.security && cfgDraft.security.doors) {
      cfgDraft.security.doors.splice(+el.dataset.i, 1);
      renderCfgModal(true);
    }
    return;
  }

  /* Szenen & Routinen */
  if (act === 'cfgAddRoutine') {
    if (!Array.isArray(cfgDraft.routines)) cfgDraft.routines = [];
    cfgDraft.routines.push({ name: 'Neue Routine', entity: '', icon: 'scenes', color: 'acc' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelRoutine') { cfgDraft.routines.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveRoutine') { moveItem(cfgDraft.routines, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Familien-Präsenz */
  if (act === 'cfgAddPresence') {
    if (!cfgDraft.presence) cfgDraft.presence = { show: true, members: [] };
    if (!Array.isArray(cfgDraft.presence.members)) cfgDraft.presence.members = [];
    cfgDraft.presence.members.push({ name: 'Person', entity: '', avatar: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelPresence') { cfgDraft.presence.members.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMovePresence') { moveItem(cfgDraft.presence.members, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Smarte Lüftung */
  if (act === 'cfgAddVentRoom') {
    if (!cfgDraft.ventilation) cfgDraft.ventilation = { show: true, outdoorTemp: '', outdoorHum: '', rooms: [] };
    if (!Array.isArray(cfgDraft.ventilation.rooms)) cfgDraft.ventilation.rooms = [];
    cfgDraft.ventilation.rooms.push({ name: 'Raum', temp: '', hum: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelVentRoom') { cfgDraft.ventilation.rooms.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveVentRoom') { moveItem(cfgDraft.ventilation.rooms, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Warn-Karten (Alerts) */
  if (act === 'cfgAddAlert') {
    if (!Array.isArray(cfgDraft.alerts)) cfgDraft.alerts = [];
    cfgDraft.alerts.push({ title: 'Neue Warnung', message: '', entity: '', op: '==', val: 'on', icon: 'shield', color: 'danger', show: true });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelAlert') { cfgDraft.alerts.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveAlert') { moveItem(cfgDraft.alerts, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Docker / Server Container */
  if (act === 'cfgAddContainer') {
    if (!cfgDraft.systemHealth) cfgDraft.systemHealth = { show: true, containers: [] };
    if (!Array.isArray(cfgDraft.systemHealth.containers)) cfgDraft.systemHealth.containers = [];
    cfgDraft.systemHealth.containers.push({ name: 'Container', entity: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelContainer') { cfgDraft.systemHealth.containers.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveContainer') { moveItem(cfgDraft.systemHealth.containers, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Metriken (Energie / Wasser / Eigene Kacheln) + SubButtons + PowerFlow */
  if (act === 'cfgAddMetric') {
    if (!Array.isArray(cfgDraft.metrics)) cfgDraft.metrics = [];
    cfgDraft.metrics.push({ id: 'm_' + Date.now(), title: 'Neue Metrik', entity: '', unit: 'kWh', decimals: 1, chart: '', chartUnit: 'W', mode: 'avg', subButtons: [] });
    if (typeof cfgOpenBoxes !== 'undefined') cfgOpenBoxes.add(`metric_${cfgDraft.metrics.length - 1}`);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelMetric') { cfgDraft.metrics.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveMetric') { moveItem(cfgDraft.metrics, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddSubBtn') {
    const mi = +el.dataset.mi;
    if (!Array.isArray(cfgDraft.metrics[mi].subButtons)) cfgDraft.metrics[mi].subButtons = [];
    cfgDraft.metrics[mi].subButtons.push({ id: 'sb_' + Date.now(), name: 'Details', icon: 'sun', color: 'warn', entities: [] });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelSubBtn') { cfgDraft.metrics[+el.dataset.mi].subButtons.splice(+el.dataset.sbi, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveSubBtn') { moveItem(cfgDraft.metrics[+el.dataset.mi].subButtons, +el.dataset.sbi, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddSubBtnEnt') {
    const sb = cfgDraft.metrics[+el.dataset.mi].subButtons[+el.dataset.sbi];
    if (!Array.isArray(sb.entities)) sb.entities = [];
    sb.entities.push({ name: 'Sensor', entity: '', unit: 'W', chart: true });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelSubBtnEnt') {
    cfgDraft.metrics[+el.dataset.mi].subButtons[+el.dataset.sbi].entities.splice(+el.dataset.ei, 1);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgAddPF') {
    if (!Array.isArray(cfgDraft.powerFlow)) cfgDraft.powerFlow = [];
    cfgDraft.powerFlow.push({ label: 'Sensor', entity: '', unit: 'W', icon: 'bolt' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelPF') {
    cfgDraft.powerFlow.splice(+el.dataset.i, 1);
    renderCfgModal(true);
    return;
  }

  /* Türschlösser & Kameras */
  if (act === 'cfgAddLock') {
    if (!Array.isArray(cfgDraft.security.locks)) cfgDraft.security.locks = [];
    cfgDraft.security.locks.push({ name: 'Neues Schloss', entity: '', battery: '', batPos: 'pill', batStyle: 'badge' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelLock') {
    cfgDraft.security.locks.splice(+el.dataset.i, 1);
    cfgDraft.security.lock = cfgDraft.security.locks[0] ? cfgDraft.security.locks[0].entity : '';
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMoveLock') {
    moveItem(cfgDraft.security.locks, +el.dataset.i, +el.dataset.dir);
    cfgDraft.security.lock = cfgDraft.security.locks[0] ? cfgDraft.security.locks[0].entity : '';
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgAddCam') { cfgDraft.webrtcCameras.push({ name: 'Kamera', entity: '', stream: '', show: true }); renderCfgModal(true); return; }
  if (act === 'cfgDelCam') { cfgDraft.webrtcCameras.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveCam') { moveItem(cfgDraft.webrtcCameras, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }

  /* Klima-Räume + Unterelemente & Eigene Seiten + Sortierung */
  if (act === 'cfgAddCRoom') {
    cfgDraft.climateRooms.push({ name: 'Raum', icon: 'radiator', show: true, sensors: [], devices: [], charts: [] });
    if (typeof cfgOpenBoxes !== 'undefined') cfgOpenBoxes.add(`climate_room_${cfgDraft.climateRooms.length - 1}`);
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelCRoom') { cfgDraft.climateRooms.splice(+el.dataset.i, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveCRoom') { moveItem(cfgDraft.climateRooms, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddCRDev') {
    const cr = cfgDraft.climateRooms[+el.dataset.ri];
    if (!Array.isArray(cr.devices)) cr.devices = [];
    cr.devices.push({ name: 'Heizung', entity: '', icon: 'radiator', toggle: false, readonly: false });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelCRDev') { cfgDraft.climateRooms[+el.dataset.ri].devices.splice(+el.dataset.di, 1); renderCfgModal(true); return; }
  if (act === 'cfgAddCRSens') {
    const cr = cfgDraft.climateRooms[+el.dataset.ri];
    if (!Array.isArray(cr.sensors)) cr.sensors = [];
    cr.sensors.push({ icon: 'thermo', entity: '', attr: '', unit: '°C', decimals: 1 });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelCRSens') { cfgDraft.climateRooms[+el.dataset.ri].sensors.splice(+el.dataset.si, 1); renderCfgModal(true); return; }
  if (act === 'cfgAddCRChart') {
    const cr = cfgDraft.climateRooms[+el.dataset.ri];
    if (!Array.isArray(cr.charts)) cr.charts = [];
    cr.charts.push({ title: 'Temperaturverlauf', entity: '', attr: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelCRChart') { cfgDraft.climateRooms[+el.dataset.ri].charts.splice(+el.dataset.ci, 1); renderCfgModal(true); return; }
  if (act === 'cfgAddCRHelper') {
    const cr = cfgDraft.climateRooms[+el.dataset.ri];
    if (!cr.settings || !cr.settings.groups || !cr.settings.groups[0]) {
      cr.settings = { title: `${cr.name} Einstellungen`, groups: [{ title: 'Einstellungen', items: [] }] };
    }
    cr.settings.groups[0].items.push({ name: 'Einstellung', entity: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelCRHelper') {
    cfgDraft.climateRooms[+el.dataset.ri].settings.groups[0].items.splice(+el.dataset.hi, 1);
    renderCfgModal(true);
    return;
  }

  if (act === 'cfgAddPage') {
    const newId = 'p_' + Date.now();
    cfgDraft.customPages.push({ id: newId, label: 'Neue Seite', icon: 'chart', title: 'Neue Seite', layout: 'grid', widgets: [] });
    if (typeof cfgOpenBoxes !== 'undefined') cfgOpenBoxes.add(`page_${newId}`);
    renderCfgModal(true);
    setTimeout(() => {
      const body = document.querySelector('#cfgsheet .cfg-body');
      if (body) body.scrollTop = body.scrollHeight;
    }, 50);
    return;
  }
  if (act === 'cfgDelPage') { cfgDraft.customPages.splice(+el.dataset.pi, 1); renderCfgModal(true); return; }
  if (act === 'cfgMovePage') { moveItem(cfgDraft.customPages, +el.dataset.pi, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddWidget') {
    const pi = +el.dataset.pi;
    const page = cfgDraft.customPages[pi];
    if (typeof cfgOpenBoxes !== 'undefined') cfgOpenBoxes.add(`page_${page.id || pi}`);
    page.widgets.push({ type: 'entity_info', title: 'Kachel', entity: '', col: 'auto', show: true });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelWidget') { cfgDraft.customPages[+el.dataset.pi].widgets.splice(+el.dataset.wi, 1); renderCfgModal(true); return; }
  if (act === 'cfgMoveWidget') { moveItem(cfgDraft.customPages[+el.dataset.pi].widgets, +el.dataset.wi, +el.dataset.dir); renderCfgModal(true); return; }
  if (act === 'cfgAddWStatItem') {
    const w = cfgDraft.customPages[+el.dataset.pi].widgets[+el.dataset.wi];
    if (!Array.isArray(w.items)) w.items = [];
    w.items.push({ name: 'Kurve', entity: '', attr: '', color: '#a99bff' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgDelWStatItem') {
    cfgDraft.customPages[+el.dataset.pi].widgets[+el.dataset.wi].items.splice(+el.dataset.si, 1);
    renderCfgModal(true);
    return;
  }

  /* Media Hub Konfigurator-Aktionen */
  if (act === 'cfgMhAddPlayer') {
    if (!cfgDraft.mediaHub) cfgDraft.mediaHub = DEFAULT_MEDIA_HUB_CONFIG();
    cfgDraft.mediaHub.players.push({ entity: '', name: '' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMhQuickAddPlayer') {
    if (!cfgDraft.mediaHub) cfgDraft.mediaHub = DEFAULT_MEDIA_HUB_CONFIG();
    const eid = el.dataset.entity;
    const name = el.dataset.name || '';
    const idx = cfgDraft.mediaHub.players.findIndex(p => p.entity === eid);
    if (idx >= 0) cfgDraft.mediaHub.players.splice(idx, 1);
    else cfgDraft.mediaHub.players.push({ entity: eid, name });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMhDelPlayer') { if (cfgDraft.mediaHub) { cfgDraft.mediaHub.players.splice(+el.dataset.i, 1); renderCfgModal(true); } return; }
  if (act === 'cfgMhMovePlayer') { if (cfgDraft.mediaHub) { moveItem(cfgDraft.mediaHub.players, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); } return; }
  if (act === 'cfgMhAddPreset') {
    if (!cfgDraft.mediaHub) cfgDraft.mediaHub = DEFAULT_MEDIA_HUB_CONFIG();
    cfgDraft.mediaHub.multiroom.presets.push({ name: 'Gruppe', master: (cfgDraft.mediaHub.players[0] && cfgDraft.mediaHub.players[0].entity) || '', members: [] });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMhDelPreset') { if (cfgDraft.mediaHub && cfgDraft.mediaHub.multiroom) { cfgDraft.mediaHub.multiroom.presets.splice(+el.dataset.i, 1); renderCfgModal(true); } return; }
  if (act === 'cfgMhAddRadioFav') {
    if (!cfgDraft.mediaHub) cfgDraft.mediaHub = DEFAULT_MEDIA_HUB_CONFIG();
    cfgDraft.mediaHub.radioFavorites.push({ name: 'Radio', contentId: '', icon: '📻' });
    renderCfgModal(true);
    return;
  }
  if (act === 'cfgMhDelRadioFav') { if (cfgDraft.mediaHub) { cfgDraft.mediaHub.radioFavorites.splice(+el.dataset.i, 1); renderCfgModal(true); } return; }
  if (act === 'cfgMhMoveRadioFav') { if (cfgDraft.mediaHub) { moveItem(cfgDraft.mediaHub.radioFavorites, +el.dataset.i, +el.dataset.dir); renderCfgModal(true); } return; }

  if (act === 'cfgAutoDiscover') { autoDiscoverFromHA(); return; }
  if (act === 'cfgLoadTimoPreset') {
    (async () => {
      try {
        const preset = (typeof TIMO_PRESET_CONFIG !== 'undefined')
          ? JSON.parse(JSON.stringify(TIMO_PRESET_CONFIG))
          : await fetch(`timo_preset.json?v=${encodeURIComponent(VERSION)}`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
        cfgDraft = ensureConfigDefaults(preset);
        renderCfgModal(false);
        toast('Timo-Preset in den Editor geladen');
      } catch (e) {
        toast('Preset konnte nicht geladen werden');
      }
    })();
    return;
  }
  if (act === 'cfgLoadEmpty') { cfgDraft = ensureConfigDefaults(JSON.parse(JSON.stringify(EMPTY_CONFIG))); renderCfgModal(false); toast('Leeres Gerüst geladen'); return; }
  if (act === 'cfgApplyJson') {
    try { cfgDraft = ensureConfigDefaults(JSON.parse(document.getElementById('cfg-json-area').value)); renderCfgModal(true); toast('JSON übernommen'); }
    catch (e) { toast('Ungültiges JSON-Format'); }
    return;
  }
  if (act === 'cfgDownloadJson') {
    const blob = new Blob([JSON.stringify(cfgDraft, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'smarthome_hub_backup.json'; a.click();
    return;
  }

  /* Kiosk & Systemlinks mit PIN */
  if (act === 'toggleKiosk') {
    if (CONFIG.kioskMode) {
      requirePin('kioskExit', () => { CONFIG.kioskMode = false; applyKioskMode(false); toast('HA-Seitenleiste eingeblendet'); }, 'Kiosk-Modus verlassen');
    } else {
      CONFIG.kioskMode = true; applyKioskMode(true); toast('Vollbild / Kiosk-Modus aktiv');
    }
    return;
  }
  if (act === 'sysnav') {
    requirePin('systemLinks', () => navigate(el.dataset.path), 'Systembereich entsperren');
    return;
  }

  /* Smarte Kamera-Steuerung (Zuhause go2rtc / Unterwegs HA-Stream) */
  if (act === 'camBig') {
    const hr = el.closest('.hero-banner');
    const curRoom = (CONFIG.rooms || [])[ui.room] || (CONFIG.rooms || [])[0] || {};
    const roomName = (hr && hr.dataset.name) || curRoom.name || 'Kamera';
    const btnStream = el.dataset.webrtc || (hr && hr.dataset.webrtc) || curRoom.webrtc || '';
    const btnCam = el.dataset.cam || '';
    const roomCam = (hr && hr.dataset.cam) || curRoom.camera || '';
    const camMode = (hr && hr.dataset.mode) || curRoom.cameraMode || 'stream';
    const title = (el.dataset.title && el.dataset.title !== 'Vergrößern')
      ? `${roomName} · ${el.dataset.title}`
      : roomName;
    openSmartCamLB(btnStream, btnCam, roomCam, camMode, title);
    return;
  }
  if (act === 'camCardBig') {
    openSmartCamLB(el.dataset.webrtc || '', el.dataset.cam || '', '', 'stream', el.dataset.title || 'Kamera');
    return;
  }
  if (act === 'camMode') {
    go2rtcState.modeOverride = el.dataset.mode || 'auto';
    localStorage.setItem('hub_cam_mode', go2rtcState.modeOverride);
    if (go2rtcState.modeOverride === 'auto') probeGo2rtc(true);
    onCamSourceChanged();
    return;
  }

  /* Universal Sport-Center (Google-Style) Aktionen */
  if (act === 'sportsTab') {
    const st = getSportsUiState(el.dataset.wkey || 'sh_default');
    st.tab = el.dataset.tab || 'overview';
    tick(true);
    return;
  }
  if (act === 'sportsCompFilter') {
    const st = getSportsUiState(el.dataset.wkey || 'sh_default');
    st.compFilter = el.dataset.comp || 'all';
    tick(true);
    return;
  }
  if (act === 'sportsSubTab') {
    const st = getSportsUiState(el.dataset.wkey || 'sh_default');
    st.matchSubTab = el.dataset.sub || 'upcoming';
    tick(true);
    return;
  }
  if (act === 'sportsRefresh') {
    toast('Sportdaten werden aktualisiert…');
    refreshAllSportsHubs(true);
    return;
  }
  if (act === 'sportsOpenExt') {
    openSportsExternalUrl(el.dataset.url || '');
    return;
  }
  if (act === 'sportsMatchDetail') {
    openSportsMatchModal(el.dataset.sport, el.dataset.league, el.dataset.event, el.dataset.home, el.dataset.away, el.dataset.date);
    return;
  }
  if (act === 'sportsModalTab') {
    sportsHubState.modal.tab = el.dataset.tab || 'events';
    renderSportsMatchModal();
    return;
  }
  if (act === 'sportsSearchBtn') {
    const pi = +el.dataset.pi, wi = +el.dataset.wi;
    const inp = document.getElementById(`sp-search-${pi}-${wi}`);
    if (inp && inp.value.trim()) {
      searchSportsTeamsInEditor(inp.value.trim(), pi, wi);
    } else {
      toast('Bitte Vereins- oder Liganamen eingeben');
    }
    return;
  }
  if (act === 'sportsPickResult') {
    const pi = +el.dataset.pi, wi = +el.dataset.wi;
    const w = cfgDraft.customPages[pi] && cfgDraft.customPages[pi].widgets[wi];
    if (w) {
      w.sport = el.dataset.sport || 'soccer';
      w.league = el.dataset.league || 'ger.1';
      w.teamId = el.dataset.tid || '';
      w.teamName = el.dataset.tname || '';
      w.teamLogo = el.dataset.tlogo || '';
      w.title = el.dataset.tname || w.title || 'Sport-Center';
      renderCfgModal(true);
      toast(`Ausgewählt: ${w.teamName}`);
    }
    return;
  }

  if (act === 'wfcOpen') { openWeatherModal(); return; }
  if (act === 'calQuickStyle') {
    const ctx = el.dataset.ctx === 'page' ? 'page' : 'home';
    const nextStyle = normalizeCalendarStyle(el.dataset.style, ctx === 'page' ? 'apple' : 'agenda');
    if (!CONFIG.calendars) CONFIG.calendars = { familyEntities: [], trashEntities: [] };
    if (ctx === 'page') {
      CONFIG.calendarPageStyle = nextStyle;
      CONFIG.calendars.calendarPageStyle = nextStyle;
      // Falls das aktuelle Unterseiten-Widget ein explizites style-Attribut hat, synchronisieren
      if (ui.view && ui.view.startsWith('page:')) {
        const pg = (CONFIG.customPages || []).find(p => p && p.id === ui.view.slice(5));
        if (pg && Array.isArray(pg.widgets)) {
          pg.widgets.forEach(w => { if (w && w.type === 'calendar' && w.style) w.style = nextStyle; });
        }
      }
    } else {
      CONFIG.calendarHomeStyle = nextStyle;
      CONFIG.calendars.calendarHomeStyle = nextStyle;
    }
    homeCalendarState.rev++;
    if (nextStyle === 'apple' || nextStyle === 'month') {
      ensureCalendarMonthLoaded(homeCalendarState.monthOffset, false);
    }
    saveConfigToServer(CONFIG);
    tick(true);
    return;
  }
  if (act === 'calMonthNav') {
    const dir = parseInt(el.dataset.dir, 10) || 0;
    homeCalendarState.monthOffset = (Number(homeCalendarState.monthOffset) || 0) + dir;
    const mRange = getCalendarMonthRange(homeCalendarState.monthOffset);
    homeCalendarState.selectedDateKey = toLocalDateKey(mRange.firstDay);
    homeCalendarState.rev++;
    ensureCalendarMonthLoaded(homeCalendarState.monthOffset, false);
    tick(true);
    return;
  }
  if (act === 'calMonthToday') {
    homeCalendarState.monthOffset = 0;
    homeCalendarState.selectedDateKey = toLocalDateKey(new Date());
    homeCalendarState.rev++;
    ensureCalendarMonthLoaded(0, false);
    tick(true);
    return;
  }
  if (act === 'calSelectDay') {
    if (el.dataset.date) {
      homeCalendarState.selectedDateKey = el.dataset.date;
      homeCalendarState.rev++;
      tick(true);
    }
    return;
  }
  if (act === 'wfcOpenDay') { weatherForecastState.selectedDay = +el.dataset.i; openWeatherModal(); return; }
  if (act === 'wfcTab') { weatherForecastState.tab = el.dataset.tab; renderWeatherModal(); return; }
  if (act === 'wfcDay') { weatherForecastState.selectedDay = +el.dataset.i; renderWeatherModal(); return; }
  if (act === 'smOpen') { openSM(+el.dataset.i); return; }
  if (act === 'energymodal') { openEnergyModal(el.dataset.mid, el.dataset.bid); return; }
  if (act === 'ctile') {
    const c = activeClimate();
    if (c) runClimateTile((c.tiles || [])[+el.dataset.i], c);
    return;
  }
  if (act === 'chartScrubClick') {
    if (scrubMoved) { scrubMoved = false; return; }
    const parentModal = el.closest('[data-act="chartModal"]');
    if (parentModal) openChartModal(parentModal);
    return;
  }
  if (act === 'chartModal') {
    if (scrubMoved) { scrubMoved = false; return; }
    openChartModal(el);
    return;
  }
  if (act === 'chartRange') {
    sm.range = el.dataset.r === '7d' ? '7d' : '24h';
    renderChartModal();
    loadChartRange();
    return;
  }
  if (act === 'smClose') { closeSM(); return; }
  if (act === 'smTog') { call('homeassistant', 'toggle', { entity_id: el.dataset.e }); setTimeout(() => { if (sm.open && sm.mode === 'room') renderSM(); }, 700); return; }
  if (act === 'nav') {
    if (el.dataset.view) {
      ui.view = el.dataset.view;
      localStorage.setItem('hub_view', ui.view);
      tick(true);
      if (ui.view.startsWith('page:')) refreshCustomPageSeries();
      else if (ui.view === 'klima') refreshSeries();
    }
    return;
  }
  if (act === 'cUp') { call('cover', 'open_cover', { entity_id: el.dataset.e }); return; }
  if (act === 'cStop') { call('cover', 'stop_cover', { entity_id: el.dataset.e }); return; }
  if (act === 'cDown') { call('cover', 'close_cover', { entity_id: el.dataset.e }); return; }
  if (act === 'kstep') {
    const e = el.dataset.e, s = S(e);
    if (s) {
      const a = s.attributes || {}, step = a.target_temp_step || 0.5, cur = a.temperature ?? a.current_temperature ?? 20;
      const nv = clamp(Math.round((cur + (+el.dataset.d) * step) / step) * step, a.min_temp ?? 5, a.max_temp ?? 35);
      call('climate', 'set_temperature', { entity_id: e, temperature: nv });
    }
    return;
  }
  if (act === 'ktog') { const s = S(el.dataset.e); call('climate', s && s.state === 'off' ? 'turn_on' : 'turn_off', { entity_id: el.dataset.e }); return; }
  if (act === 'kboost') { call('homeassistant', 'toggle', { entity_id: el.dataset.e }); return; }
  if (act === 'kpre') {
    const e = el.dataset.e, p = el.dataset.p, s = S(e), a = (s && s.attributes) || {}, modes = a.preset_modes || [];
    const offMode = modes.includes('none') ? 'none' : (modes.find(x => x !== p) || 'none');
    call('climate', 'set_preset_mode', { entity_id: e, preset_mode: a.preset_mode === p ? offMode : p });
    return;
  }
  if (act === 'hpBackHome') {
    ui.room = 0;
    tick(true);
    return;
  }
  if (act === 'hpRoomToggleLights') {
    if (ev.stopPropagation) ev.stopPropagation();
    const rObj = (CONFIG.rooms || [])[+el.dataset.i];
    if (rObj && typeof getRoomBentoData === 'function') {
      const bd = getRoomBentoData(rObj, +el.dataset.i);
      const targets = bd.lightEntities.length ? bd.lightEntities : bd.devEntities;
      if (targets.length) {
        const turnOff = bd.lightsTotal > 0 ? bd.lightsOn > 0 : bd.devsOn > 0;
        call('homeassistant', turnOff ? 'turn_off' : 'turn_on', { entity_id: targets });
      }
    }
    return;
  }
  if (act === 'hpRoomToggleCovers') {
    if (ev.stopPropagation) ev.stopPropagation();
    const rObj = (CONFIG.rooms || [])[+el.dataset.i];
    if (rObj && typeof getRoomBentoData === 'function') {
      const bd = getRoomBentoData(rObj, +el.dataset.i);
      if (bd.coverEntities.length) {
        call('cover', bd.coversOpen > 0 ? 'close_cover' : 'open_cover', { entity_id: bd.coverEntities });
      }
    }
    return;
  }
  if (act === 'room') { ui.room = +el.dataset.i; }
  else if (act === 'all') ui.showAll = !ui.showAll;
  else if (act === 'dev') toggleDevice(el.dataset.e);
  else if (act === 'tmin' || act === 'tplus') {
    const c = activeClimate();
    const cs = c && c.entity ? S(c.entity) : null;
    if (c && cs) {
      const a = cs.attributes || {};
      const step = c.step || a.target_temp_step || 0.5;
      const cur = a.temperature ?? a.current_temperature ?? 21;
      const min = c.min ?? a.min_temp ?? 16;
      const max = c.max ?? a.max_temp ?? 30;
      const nv = clamp(Math.round((cur + (act === 'tplus' ? step : -step)) / step) * step, min, max);
      call('climate', 'set_temperature', { entity_id: c.entity, temperature: nv });
    }
  }
  else if (act === 'lockEntity') {
    call('lock', 'lock', { entity_id: el.dataset.e });
  }
  else if (act === 'unlockEntity' || (act === 'doorEntity' && (S(el.dataset.e) || {}).state === 'locked')) {
    const lockEnt = el.dataset.e;
    const lockName = el.dataset.name || 'Tür';
    const pin = String(CONFIG.pinCode || '').trim();
    const pinNeeded = !!(pin && (CONFIG.pinProtect || {}).doorUnlock);

    const doUnlock = () => {
      ui.unlockArmedEntity = null;
      ui.unlockArmedUntil = 0;
      call('lock', 'unlock', { entity_id: lockEnt });
    };

    if (pinNeeded) {
      requirePin('doorUnlock', doUnlock, `${lockName} entriegeln`);
    } else {
      if (ui.unlockArmedEntity === lockEnt && ui.unlockArmedUntil > Date.now()) {
        doUnlock();
      } else {
        ui.unlockArmedEntity = lockEnt;
        ui.unlockArmedUntil = Date.now() + 4000;
        toast(`Nochmal tippen zum Entriegeln (${lockName})`);
        setTimeout(() => tick(true), 4100);
      }
    }
  }
  else if (act === 'doorEntity') {
    call('lock', 'lock', { entity_id: el.dataset.e });
  }
  else if (act === 'lgrpMain') {
    const rawEnts = el.dataset.ents ? el.dataset.ents.split(',').filter(Boolean) : [];
    const ents = rawEnts.length ? rawEnts : getMainLightEntities();
    if (ents.length) {
      const on = groupInfo({ entities: ents }).on;
      call('homeassistant', on ? 'turn_off' : 'turn_on', { entity_id: ents });
    }
  }
  else if (act === 'lgrp') {
    const g = CONFIG.lights[+el.dataset.i];
    if (g) {
      const gi = groupInfo(g);
      if (gi.toggleEnts.length) {
        call('homeassistant', gi.toggleOn ? 'turn_off' : 'turn_on', { entity_id: gi.toggleEnts });
      }
      setTimeout(() => { if (sm.open && sm.mode === 'lgrpDetail') renderLightGroupModal(); tick(true); }, 250);
    }
  }
  else if (act === 'favTileClick') {
    const ent = el.dataset.e;
    if (ent) {
      const dm = dom(ent);
      const s = S(ent);
      if (dm === 'cover') {
        const pos = s && s.attributes && s.attributes.current_position != null ? s.attributes.current_position : null;
        const isOpen = s && !['closed', 'unavailable', 'unknown'].includes(s.state) && (pos == null || pos > 0);
        call('cover', isOpen ? 'close_cover' : 'open_cover', { entity_id: ent });
      } else if (dm === 'scene') {
        call('scene', 'turn_on', { entity_id: ent });
        toast(`Szene aktiviert: ${el.dataset.name || ent}`);
      } else if (dm === 'script') {
        call('script', 'turn_on', { entity_id: ent });
        toast(`Skript gestartet: ${el.dataset.name || ent}`);
      } else if (dm === 'lock') {
        const locked = !s || s.state === 'locked';
        if (locked) requirePin('doorUnlock', () => call('lock', 'unlock', { entity_id: ent }), `${el.dataset.name || 'Tür'} entriegeln`);
        else call('lock', 'lock', { entity_id: ent });
      } else {
        call('homeassistant', 'toggle', { entity_id: ent });
      }
      setTimeout(() => tick(true), 250);
    }
  }
  else if (act === 'routineClick') {
    const ent = el.dataset.e;
    if (ent) {
      const dm = dom(ent);
      if (dm === 'scene') call('scene', 'turn_on', { entity_id: ent });
      else if (dm === 'script') call('script', 'turn_on', { entity_id: ent });
      else call('homeassistant', 'turn_on', { entity_id: ent });
      toast(t('rout.started', { name: el.dataset.name || ent }));
      setTimeout(() => tick(true), 300);
    }
  }
  else if (act === 'callService') {
    const ent = el.dataset.e;
    const srv = el.dataset.srv || 'toggle';
    const dm = dom(ent) || 'homeassistant';
    call(dm, srv, { entity_id: ent });
    setTimeout(() => tick(true), 300);
  }
  tick(true);
});

/* ---------- Event-gesteuertes Kamera-Popup (Klingel / Bewegung, Seiten-Filter & Nachlaufzeit) ---------- */
let activeBellPopup = null;
let bellPopupTimeout = null;
let bellHoldTimeout = null;
let lastBellTriggerState = null;

function isBellPopupAllowedOnCurrentPage(cfg = CONFIG.bellPopup || {}) {
  const filter = cfg.pageFilter || 'all';
  if (filter === 'all') return true;
  const allowed = Array.isArray(cfg.allowedPages) ? cfg.allowedPages : [];
  if (!allowed.length) return false;
  const curView = (typeof ui !== 'undefined' && ui.view) || 'dashboard';
  if (allowed.includes(curView)) return true;
  if (curView === 'dashboard') {
    const rooms = (CONFIG && CONFIG.rooms && CONFIG.rooms.length) ? CONFIG.rooms : [{ name: 'Home' }];
    const curRoom = rooms[ui.room] || rooms[0];
    const rName = (curRoom && curRoom.name) || 'Home';
    if (allowed.includes(`room:${rName}`) || allowed.includes(rName)) return true;
    if (ui.room === 0 && allowed.includes('home')) return true;
  }
  return false;
}

function clearBellHoldTimer() {
  if (bellHoldTimeout) {
    clearTimeout(bellHoldTimeout);
    bellHoldTimeout = null;
  }
}

function scheduleBellHoldClose(holdSec) {
  clearBellHoldTimer();
  const ms = Math.max(0, Number(holdSec ?? 10)) * 1000;
  const cdEl = document.getElementById('bell-hold-badge');
  if (cdEl) {
    cdEl.style.display = 'inline-flex';
    cdEl.textContent = ms > 0 ? t('cam.hold_badge', { s: Math.round(ms / 1000) }) : '…';
  }
  if (ms <= 0) {
    window.closeBellPopup();
  } else {
    bellHoldTimeout = setTimeout(() => {
      bellHoldTimeout = null;
      window.closeBellPopup();
    }, ms);
  }
}

function checkBellPopupTrigger() {
  const cfg = CONFIG.bellPopup || {};
  const behavior = cfg.behavior !== undefined ? cfg.behavior : (cfg.show === false ? 'none' : 'popup');
  if (behavior === 'none' || cfg.show === false || !cfg.triggerEntity || (!cfg.cameraEntity && !cfg.webrtc)) {
    lastBellTriggerState = null;
    clearBellHoldTimer();
    return;
  }
  const curState = (S(cfg.triggerEntity) || {}).state || null;
  const prevState = lastBellTriggerState;
  const becameOn = curState === 'on' && prevState !== 'on';
  const becameOff = curState !== 'on' && prevState === 'on';
  lastBellTriggerState = curState;

  if (curState === 'on') {
    if (bellHoldTimeout) {
      clearBellHoldTimer();
      const cdEl = document.getElementById('bell-hold-badge');
      if (cdEl) cdEl.style.display = 'none';
    }
    if (becameOn && !ui.editMode && !isScreensaverActive && !activeBellPopup) {
      if (isBellPopupAllowedOnCurrentPage(cfg)) {
        showBellPopup(cfg.cameraEntity, tDefault(cfg.title || t('cam.doorbell')), cfg.webrtc || '');
      }
    }
  } else if (becameOff && activeBellPopup) {
    const holdSec = cfg.triggerHoldSeconds != null ? Number(cfg.triggerHoldSeconds) : 10;
    scheduleBellHoldClose(holdSec);
  }
}

let bellSnapshotTimer = null;
function showBellPopup(cameraEntity, title, explicitStream = '') {
  if (activeBellPopup) return;
  activeBellPopup = true;
  clearBellHoldTimer();
  if (bellSnapshotTimer) { clearInterval(bellSnapshotTimer); bellSnapshotTimer = null; }
  
  let pEl = document.getElementById('bell-popup');
  if (!pEl) {
    pEl = document.createElement('div');
    pEl.id = 'bell-popup';
    pEl.className = 'bell-popup-overlay';
    document.body.appendChild(pEl);
  }
  
  const rawCam = String(cameraEntity || '').trim();
  const isRawStream = rawCam && !rawCam.toLowerCase().startsWith('camera.');
  const streamHint = String(explicitStream || (isRawStream ? rawCam : '')).trim();
  const entityHint = isRawStream ? '' : rawCam;

  const resolvedStream = resolveGo2rtcStream(streamHint, entityHint || rawCam);
  const resolvedEnt = resolveCamEntity(resolvedStream || streamHint, entityHint);
  const useGo2 = canUseGo2rtc() && !!resolvedStream;
  const host = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
  const streamUrl = resolvedEnt ? camUrl(resolvedEnt, true) : null;
  const snapUrl = resolvedEnt ? camUrl(resolvedEnt, false) : null;
  
  const mediaHtml = useGo2
    ? `<iframe src="${esc(`${host}/stream.html?src=${encodeURIComponent(resolvedStream)}&mode=webrtc`)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`
    : ((streamUrl || snapUrl)
      ? `<img id="bell-popup-img" src="${esc(streamUrl || snapUrl)}" alt="Camera">`
      : `<div class="cam-placeholder">${ic('camera', 40)}<span>${t('cam.unavailable')}</span></div>`);
      
  pEl.innerHTML = `
    <div class="bell-popup-content">
      <div class="bell-popup-hdr">
        <h2><span>${ic('bell', 24)}</span> ${esc(tDefault(title))} <small id="bell-hold-badge" class="pill" style="display:none;font-size:11px;margin-left:8px"></small></h2>
        <button class="bell-popup-close" onclick="closeBellPopup()">✕</button>
      </div>
      <div class="bell-popup-cam">
        ${mediaHtml}
      </div>
    </div>
  `;

  if (!useGo2 && resolvedEnt && typeof startSnapshotPolling === 'function') {
    const imgEl = pEl.querySelector('#bell-popup-img');
    if (imgEl) {
      if (streamUrl) {
        imgEl.onerror = () => {
          imgEl.onerror = null;
          clearInterval(bellSnapshotTimer);
          bellSnapshotTimer = startSnapshotPolling(imgEl, resolvedEnt, 1500);
        };
      } else {
        bellSnapshotTimer = startSnapshotPolling(imgEl, resolvedEnt, 1500);
      }
    }
  }
  
  pEl.style.display = 'flex';
  setTimeout(() => {
    pEl.style.opacity = '1';
    const contentEl = pEl.querySelector('.bell-popup-content');
    if (contentEl) contentEl.style.transform = 'scale(1)';
  }, 10);
  
  if (bellPopupTimeout) { clearTimeout(bellPopupTimeout); bellPopupTimeout = null; }
  const curTriggerState = (S(CONFIG.bellPopup?.triggerEntity) || {}).state || null;
  if (curTriggerState !== 'on') {
    const holdSec = CONFIG.bellPopup?.triggerHoldSeconds != null ? Number(CONFIG.bellPopup.triggerHoldSeconds) : 10;
    scheduleBellHoldClose(holdSec);
  }
}

window.closeBellPopup = function() {
  if (!activeBellPopup) return;
  activeBellPopup = false;
  if (bellPopupTimeout) { clearTimeout(bellPopupTimeout); bellPopupTimeout = null; }
  if (bellSnapshotTimer) { clearInterval(bellSnapshotTimer); bellSnapshotTimer = null; }
  clearBellHoldTimer();
  const pEl = document.getElementById('bell-popup');
  if (pEl) {
    pEl.style.opacity = '0';
    const contentEl = pEl.querySelector('.bell-popup-content');
    if (contentEl) contentEl.style.transform = 'scale(0.95)';
    setTimeout(() => {
      if (!activeBellPopup) {
        pEl.style.display = 'none';
        pEl.innerHTML = ''; // iframe stoppen
      }
    }, 300);
  }
};

/* ---------- Inaktivitäts-, Auto-Rückkehr- & Screensaver-Logik ---------- */
let idleTimer = null;
let idleReturnTimer = null;
let isScreensaverActive = false;
let _lastIdleResetAt = 0;
let _lastSsSig = '';

function setPowerFlowAnimationsPaused(paused) {
  try {
    document.querySelectorAll('.pf-card svg, svg.pf-svg').forEach(svg => {
      if (paused && typeof svg.pauseAnimations === 'function') svg.pauseAnimations();
      else if (!paused && typeof svg.unpauseAnimations === 'function') svg.unpauseAnimations();
    });
  } catch (e) {}
}

function resetIdleTimer(ev) {
  const now = Date.now();
  if (!isScreensaverActive && ev && ev.type === 'pointermove' && now - _lastIdleResetAt < 1000) {
    return;
  }
  _lastIdleResetAt = now;

  if (isScreensaverActive) {
    isScreensaverActive = false;
    _lastSsSig = '';
    const ssEl = document.getElementById('screensaver');
    if (ssEl) {
      ssEl.style.opacity = '0';
      setTimeout(() => { if (!isScreensaverActive) ssEl.style.display = 'none'; }, 500);
    }
    setPowerFlowAnimationsPaused(false);
    if (ui.view === 'kameras' && typeof initCamObserver === 'function') initCamObserver();
    tick(true);
  }
  
  if (idleTimer) clearTimeout(idleTimer);
  if (idleReturnTimer) clearTimeout(idleReturnTimer);

  const cfg = CONFIG.screensaver || {};
  const showSS = typeof getEffectiveScreensaverShow === 'function' ? getEffectiveScreensaverShow() : (cfg.show !== false);
  if (showSS && cfg.timeoutMins > 0 && !ui.editMode) {
    idleTimer = setTimeout(() => {
      activateScreensaver();
    }, cfg.timeoutMins * 60000);
  }

  const prof = typeof getDeviceProfile === 'function' ? getDeviceProfile() : null;
  if (prof && prof.returnToStartMins > 0 && !ui.editMode) {
    idleReturnTimer = setTimeout(() => {
      const cfgModal = document.getElementById('cfgmodal');
      if (cfgModal && cfgModal.classList.contains('show')) return;
      if (typeof applyDeviceStartView === 'function') applyDeviceStartView(true);
    }, prof.returnToStartMins * 60000);
  }
}

function activateScreensaver() {
  if (ui.editMode || sm.open) return;
  isScreensaverActive = true;
  _lastSsSig = '';
  if (typeof dropHeroMedia === 'function') dropHeroMedia();
  if (typeof teardownCamObserver === 'function') teardownCamObserver();
  setPowerFlowAnimationsPaused(true);
  let ssEl = document.getElementById('screensaver');
  if (!ssEl) {
    ssEl = document.createElement('div');
    ssEl.id = 'screensaver';
    document.body.appendChild(ssEl);
  }
  
  updateScreensaverContent();
  ssEl.style.display = 'flex';
  // Kurzer Timeout für CSS Transition
  setTimeout(() => { if (isScreensaverActive) ssEl.style.opacity = '1'; }, 10);
}

function updateScreensaverContent() {
  if (!isScreensaverActive) return;
  const ssEl = document.getElementById('screensaver');
  if (!ssEl) return;
  
  const now = new Date();
  const timeStr = fmtDT(now, getLocale(), { hour: '2-digit', minute: '2-digit' });
  const dateStr = fmtDT(now, getLocale(), { weekday: 'long', day: '2-digit', month: 'long' });
  
  let wIcon = '🌤️';
  let tempStr = '–';
  if (CONFIG.weather && CONFIG.weather.entity) {
    const ws = S(CONFIG.weather.entity);
    if (ws) {
      wIcon = WEATHER_SYMBOLS[ws.state] || '🌤️';
      if (CONFIG.weather.tempEntity) {
        const ts = S(CONFIG.weather.tempEntity);
        if (ts && !isNaN(ts.state)) tempStr = fmt(ts.state, 1) + '°C';
      } else if (ws.attributes && ws.attributes.temperature != null) {
        tempStr = fmt(ws.attributes.temperature, 1) + '°C';
      }
    }
  }
  
  const openInfo = getOpenWindowsAndDoors(CONFIG.ventilation?.openWarnMinutes || 10);
  const openCount = openInfo.openItems.length;
  const sig = `${timeStr}|${dateStr}|${wIcon}|${tempStr}|${openCount}`;
  if (sig === _lastSsSig) return;
  _lastSsSig = sig;

  const alertsHtml = openCount
    ? `<div class="ss-alerts"><div class="ss-alert warn">⚠️ ${t('status.windows_open', { n: openCount })}</div></div>`
    : '';
  
  ssEl.innerHTML = `
    <div class="ss-clock">${timeStr}</div>
    <div class="ss-date">${dateStr}</div>
    <div class="ss-weather">${wIcon} ${tempStr}</div>
    ${alertsHtml}
  `;
}

// Event-Listener für Idle-Tracking (nur auf document level)
['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(evName => {
  document.addEventListener(evName, resetIdleTimer, { passive: true });
});

/* ---------- Initialisierung ---------- */
(async function init() {
  if (typeof initVisibleViewportSync === 'function') initVisibleViewportSync();
  try {
    await loadConfigFromServer();
  } catch (e) {
    console.warn('loadConfigFromServer error:', e);
  }
  try {
    rebuildEntitiesList();
  } catch (e) {
    console.warn('rebuildEntitiesList error:', e);
  }
  render();
  probeGo2rtc(true);
  refreshSeries();
  refreshWeatherForecast(true);
  refreshHomeCalendars(true);
  resetIdleTimer();
  if (typeof refreshAllSportsHubs === 'function') refreshAllSportsHubs(false);
  setInterval(tick, 1500);
  setInterval(updatePFC, 1500);
  setInterval(() => {
    checkBellPopupTrigger();
    if (document.hidden) return;
    if (isScreensaverActive) updateScreensaverContent();
    else runtimeTick();
  }, 1000);
  setInterval(() => { if (!document.hidden && !isScreensaverActive) refreshSeries(); }, 5 * 60 * 1000);
  setInterval(() => { if (!document.hidden && !isScreensaverActive) refreshMetricCompare(); }, 60 * 1000);
  setInterval(() => { if (!document.hidden && !isScreensaverActive) refreshWeatherForecast(true); }, 30 * 60 * 1000);
  setInterval(() => { if (!document.hidden && !isScreensaverActive && typeof refreshAllSportsHubs === 'function') refreshAllSportsHubs(false); }, 2 * 60 * 1000);
  setInterval(checkRemoteConfigUpdate, 120 * 1000);
  document.addEventListener('visibilitychange', () => {
    setPowerFlowAnimationsPaused(document.hidden || isScreensaverActive);
    if (!document.hidden) {
      checkRemoteConfigUpdate();
      if (!isScreensaverActive) tick(true);
    }
  });
  window.addEventListener('focus', () => { if (!document.hidden) checkRemoteConfigUpdate(); });
})();
