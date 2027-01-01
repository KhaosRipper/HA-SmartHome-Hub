import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const editorSrc = fs.readFileSync('custom_components/smarthome_hub/panel/editor.js', 'utf8');
const cssSrc = fs.readFileSync('custom_components/smarthome_hub/panel/style.css', 'utf8');

// 1. CSS layout invariants preventing flex-shrink overlap during search
assert.match(cssSrc, /\.cfg-tab-content\{[^}]*flex:none/, '.cfg-tab-content must have flex:none');
assert.match(cssSrc, /details\.cfg-box\{[^}]*flex-shrink:0/, 'details.cfg-box must have flex-shrink:0');
assert.match(cssSrc, /\.cfg-search-hidden\{display:none!important\}/, '.cfg-search-hidden must hide elements');
assert.match(cssSrc, /mark\.cfg-hl\{/, 'mark.cfg-hl highlight rule must exist');

// 2. Minimal DOM harness to test applyCfgSearch / highlight / restore logic directly
class NodeBase {
  constructor(type) { this.nodeType = type; this.parentNode = null; this.childNodes = []; }
  appendChild(c) {
    if (c.nodeType === 11) { c.childNodes.slice().forEach(n => this.appendChild(n)); return c; }
    c.parentNode = this; this.childNodes.push(c); return c;
  }
  replaceChild(n, o) {
    const i = this.childNodes.indexOf(o);
    if (i < 0) return;
    if (n.nodeType === 11) {
      const kids = n.childNodes.slice();
      kids.forEach(k => { k.parentNode = this; });
      this.childNodes.splice(i, 1, ...kids);
    } else {
      n.parentNode = this;
      this.childNodes.splice(i, 1, n);
    }
    o.parentNode = null;
  }
  normalize() {
    for (let i = 0; i < this.childNodes.length - 1;) {
      const a = this.childNodes[i], b = this.childNodes[i + 1];
      if (a.nodeType === 3 && b.nodeType === 3) { a.nodeValue += b.nodeValue; this.childNodes.splice(i + 1, 1); }
      else i++;
    }
  }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map(c => c.textContent).join(''); }
  set textContent(v) { this.childNodes = v ? [new TextNode(String(v), this)] : []; }
}
class TextNode extends NodeBase {
  constructor(v, p = null) { super(3); this.nodeValue = v; this.parentNode = p; }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
}
class Frag extends NodeBase { constructor() { super(11); } }
class El extends NodeBase {
  constructor(tag, attrs = {}) {
    super(1);
    this.tagName = tag.toUpperCase();
    this.id = attrs.id || '';
    this.type = attrs.type || '';
    this.value = attrs.value || '';
    this.open = !!attrs.open;
    this.hidden = !!attrs.hidden;
    this.dataset = attrs.dataset || {};
    this.style = { display: attrs.display || '' };
    this._cls = new Set((attrs.className || '').split(/\s+/).filter(Boolean));
    this.options = attrs.options || [];
    this.selectedIndex = attrs.selectedIndex ?? 0;
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get classList() {
    const s = this._cls;
    return {
      add: c => s.add(c),
      remove: c => s.delete(c),
      contains: c => s.has(c),
      toggle: (c, f) => (f === undefined ? (s.has(c) ? s.delete(c) : s.add(c)) : (f ? s.add(c) : s.delete(c)))
    };
  }
  matches(sel) {
    return sel.split(',').some(part => {
      part = part.trim();
      if (part === 'details.cfg-box') return this.tagName === 'DETAILS' && this._cls.has('cfg-box');
      if (part === 'details.cfg-box[data-box-key]') return this.tagName === 'DETAILS' && this._cls.has('cfg-box') && !!this.dataset.boxKey;
      if (part === 'mark.cfg-hl') return this.tagName === 'MARK' && this._cls.has('cfg-hl');
      if (part.startsWith('.')) return this._cls.has(part.slice(1));
      return this.tagName === part.toUpperCase();
    });
  }
  closest(sel) {
    for (let cur = this; cur; cur = cur.parentNode) {
      if (cur.nodeType === 1 && cur.matches(sel)) return cur;
    }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 1) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

function makeEl(tag, attrs, ...kids) {
  const el = new El(tag, attrs);
  for (const k of kids) el.appendChild(typeof k === 'string' ? new TextNode(k) : k);
  return el;
}

// Build mock configurator DOM: 2 tabs, 3 boxes
const box1 = makeEl('details', { className: 'cfg-box', dataset: { boxKey: 'b1' }, open: true },
  makeEl('summary', {}, makeEl('b', {}, 'Header-Badges')),
  makeEl('div', { className: 'cfg-box-body' },
    makeEl('div', { className: 'cfg-row' },
      makeEl('select', { options: [{ textContent: 'Sonne' }, { textContent: 'Heizung / Feuer' }], selectedIndex: 0 },
        makeEl('option', {}, 'Sonne'), makeEl('option', {}, 'Heizung / Feuer'))
    )
  )
);
const inputEntity = makeEl('input', { type: 'text', value: 'sensor.heizung_wohnzimmer' });
const box2 = makeEl('details', { className: 'cfg-box', dataset: { boxKey: 'b2' }, open: false },
  makeEl('summary', {}, makeEl('b', {}, 'Raum #1: Wohnzimmer')),
  makeEl('div', { className: 'cfg-box-body' },
    makeEl('div', { className: 'cfg-row' }, makeEl('label', {}, 'Heizung Entität'), inputEntity),
    makeEl('div', { className: 'cfg-row' }, makeEl('label', {}, 'Kamera URL'), makeEl('input', { type: 'text', value: 'rtsp://cam' }))
  )
);
const tab1 = makeEl('div', { className: 'cfg-tab-content', dataset: { tab: 'allgemein' }, display: 'flex' }, box1);
const tab2 = makeEl('div', { className: 'cfg-tab-content', dataset: { tab: 'raeume' }, display: 'none' }, box2);
const countEl = makeEl('span', { id: 'cfgSearchCount', hidden: true });
const sheet = makeEl('div', { id: 'cfgsheet' }, countEl, makeEl('div', { className: 'cfg-body' }, tab1, tab2));

const doc = {
  getElementById: id => (id === 'cfgsheet' ? sheet : id === 'cfgSearchCount' ? countEl : null),
  createElement: tag => new El(tag),
  createTextNode: t => new TextNode(t),
  createDocumentFragment: () => new Frag(),
  addEventListener: () => {},
  createTreeWalker(root, _what, filter) {
    const list = [];
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) {
          if (filter.acceptNode(c) === 1) list.push(c);
        } else if (c.nodeType === 1) {
          walk(c);
        }
      }
    };
    walk(root);
    let idx = 0;
    return { nextNode: () => list[idx++] || null };
  }
};

const ctx = vm.createContext({
  document: doc,
  NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 },
  t: (k, v) => (k === 'cfg.search_matches' && v ? `${v.n} Treffer` : k),
  tr: d => d,
  tDefault: s => s,
  getLang: () => 'de'
});
vm.runInContext(editorSrc + "\ncfgOpenBoxes.add('b1'); cfgTab = 'allgemein';", ctx);

// Search for "heizung": must skip unselected <option> in box1, match box2, auto-expand box2, highlight label
ctx.applyCfgSearch('heizung');
assert.equal(sheet.classList.contains('cfg-searching'), true);
assert.equal(tab1.style.display, 'none', 'non-matching tab must be display:none');
assert.equal(tab2.style.display, 'flex', 'matching tab must be display:flex');
assert.equal(box1.classList.contains('cfg-search-hidden'), true, 'unselected <option> must not match');
assert.equal(box2.classList.contains('cfg-search-hidden'), false, 'matching box must be visible');
assert.equal(box2.open, true, 'matching box must auto-expand');
assert.equal(countEl.hidden, false);
assert.equal(countEl.textContent, '1 Treffer');
assert.equal(inputEntity.value, 'sensor.heizung_wohnzimmer', 'input value must stay intact');
assert.equal(box2.querySelectorAll('mark.cfg-hl').length, 1, 'visible label match must be highlighted');
assert.equal(box2.querySelectorAll('.cfg-row')[0].classList.contains('cfg-search-hidden'), false);
assert.equal(box2.querySelectorAll('.cfg-row')[1].classList.contains('cfg-search-hidden'), true);

// Clear search: restore pre-search open state (b1 open, b2 closed), unwrap highlights, hide counter
ctx.applyCfgSearch('');
assert.equal(sheet.classList.contains('cfg-searching'), false);
assert.equal(tab1.style.display, 'flex');
assert.equal(tab2.style.display, 'none');
assert.equal(box1.open, true, 'pre-search open box must remain open');
assert.equal(box2.open, false, 'pre-search closed box must collapse back');
assert.equal(sheet.querySelectorAll('mark.cfg-hl').length, 0, 'highlights must be cleared');
assert.equal(countEl.hidden, true);

// 3. v3.4.0 & v3.5.0 Calendar Styles, Month Range Calculation, Profile Popover, Camera Popup & Version Consistency Self-Test
const configSrc = fs.readFileSync('custom_components/smarthome_hub/panel/config.js', 'utf8');
const coreSrc = fs.readFileSync('custom_components/smarthome_hub/panel/core.js', 'utf8');
const cameraSrc = fs.readFileSync('custom_components/smarthome_hub/panel/camera.js', 'utf8');
const viewsSrc = fs.readFileSync('custom_components/smarthome_hub/panel/views.js', 'utf8');
const appSrc = fs.readFileSync('custom_components/smarthome_hub/panel/app.js', 'utf8');
const indexSrc = fs.readFileSync('custom_components/smarthome_hub/panel/index.html', 'utf8');
const manifestObj = JSON.parse(fs.readFileSync('custom_components/smarthome_hub/manifest.json', 'utf8'));
const initPySrc = fs.readFileSync('custom_components/smarthome_hub/__init__.py', 'utf8');
const gitignoreSrc = fs.readFileSync('.gitignore', 'utf8');

// Version consistency across manifest.json, __init__.py, core.js, and index.html
assert.equal(manifestObj.version, '3.9.3', 'manifest.json version must be 3.9.3');
assert.match(initPySrc, /VERSION\s*=\s*"3\.9\.3"/, '__init__.py VERSION must be 3.9.3');
assert.match(coreSrc, /const VERSION\s*=\s*'3\.9\.3'/, 'core.js VERSION must be 3.9.3');
assert.doesNotMatch(indexSrc, /\?v=(3\.[345678]\.|3\.9\.[012])/, 'index.html must not contain old version query params');
const vMatches = indexSrc.match(/\?v=3\.9\.3/g) || [];
assert.equal(vMatches.length, 11, 'All 11 eager assets in index.html must use ?v=3.9.3');
assert.doesNotMatch(indexSrc, /src="editor\.js/, 'editor.js must be lazy-loaded, not eager in index.html');
assert.match(appSrc, /function ensureEditorLoaded\(/, 'app.js must provide ensureEditorLoaded()');
assert.match(cssSrc, /html\.perf-mode\s+\.card/, 'style.css must define html.perf-mode rules');
assert.match(cssSrc, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'style.css must honor prefers-reduced-motion');
assert.match(cssSrc, /html\.style-hauspanel\s+\.side\.hp-side/, 'style.css must define html.style-hauspanel sidebar rules');
assert.match(cssSrc, /\.hp-room-tile\.active/, 'style.css must define .hp-room-tile.active rules');

// Container-query & overflow invariants for side-by-side Calendar (Apple) and Rolläden cards
assert.match(cssSrc, /\.cal-card\s*\{[^}]*container-type:\s*inline-size;[^}]*overflow:\s*hidden/s, '.cal-card must establish inline-size container and clip overflow');
assert.match(cssSrc, /@container\s*\(max-width:\s*560px\)\s*\{\s*\.cal-apple-split\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/s, 'Apple calendar split must stack via container query when card is narrow');
assert.match(cssSrc, /\.covers-card\{[^}]*container-type:inline-size;[^}]*overflow:hidden/, '.covers-card must establish inline-size container and clip overflow');
assert.match(cssSrc, /@container\s*\(max-width:\s*520px\)\s*\{[\s\S]*?\.covers-card \.cover-row\s*\{/, '.covers-card .cover-row must switch to compact 2-row layout in narrow cards');
assert.match(cssSrc, /\.cover-row \.dv small\{[^}]*white-space:nowrap/, '.cover-row percentage must stay on one line');
assert.match(gitignoreSrc, /graphify-out\//, '.gitignore must ignore graphify-out/');

// Execute config.js + core.js + views.js in sandbox to test calendar, profile popover & camera popup logic
const listeners = {};
let activeTimers = [];
let mockStates = {};
const mockBellEl = {
  style: { display: 'none', opacity: '0' },
  innerHTML: '',
  querySelector: () => ({ style: { transform: '' } })
};
const mockHoldBadge = { style: { display: 'none' }, textContent: '' };

const calSandbox = vm.createContext({
  window: {
    parent: { document: { querySelector: () => null }, customElements: { get: () => null } },
    location: { href: 'http://localhost/' },
    addEventListener: () => {}
  },
  document: {
    documentElement: { style: { setProperty: () => {}, removeProperty: () => {} } },
    body: { appendChild: () => {} },
    getElementById: id => (id === 'bell-popup' ? mockBellEl : id === 'bell-hold-badge' ? mockHoldBadge : { innerHTML: '', style: {}, dataset: {}, classList: { add: () => {}, remove: () => {}, contains: () => false }, appendChild: () => {}, contains: () => false }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => {
      if (!listeners[ev]) listeners[ev] = [];
      listeners[ev].push(fn);
    }
  },
  localStorage: { getItem: () => null, setItem: () => {} },
  navigator: {},
  CustomEvent: class {},
  setTimeout: (fn, ms) => {
    const t = { fn, ms, cleared: false };
    activeTimers.push(t);
    return t;
  },
  clearTimeout: t => { if (t) t.cleared = true; },
  setInterval: () => 1,
  clearInterval: () => {},
  probeGo2rtc: () => false,
  canUseGo2rtc: () => false,
  resolveGo2rtcStream: () => '',
  resolveCamEntity: (_, e) => e || 'camera.eingang',
  camUrl: () => '/api/camera_proxy_stream/camera.eingang',
  teardownCamObserver: () => {},
  dropHeroMedia: () => {},
  syncHeroMedia: () => {},
  mountPFC: () => {},
  updatePFC: () => {},
  refreshSeries: () => {},
  refreshMetricCompare: () => {},
  refreshWeatherForecast: () => {},
  weatherForecastState: { loadedAt: 0, days: [], hourly: [] },
  go2rtcState: { modeOverride: 'auto' },
  sm: { open: false },
  Date, Math, Number, String, Array, Object, Set, Map, JSON, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, console
});
vm.runInContext(
  configSrc + '\n' + coreSrc + '\n' + cameraSrc + '\n' + viewsSrc + '\n' +
  appSrc.replace(/\(async function init\(\)[\s\S]*$/, '') +
  '\nthis.CONFIG = CONFIG; this.ui = ui; this.homeCalendarState = homeCalendarState; this._configDigest = _configDigest; this._syncSignedUploadUrls = _syncSignedUploadUrls; this.calcVisibleViewportRect = calcVisibleViewportRect; this.syncVisibleViewport = syncVisibleViewport; S = id => mockStates[id]; render = () => {};',
  calSandbox
);
calSandbox.mockStates = mockStates;

// Test signed upload URL digest stability & in-place signature refresh
const cfgA = { rooms: [{ image: '/api/smarthome_hub/uploads/a_room.png?authSig=sig1' }, { image: 'https://example.com/x.png?v=1' }] };
const cfgB = { rooms: [{ image: '/api/smarthome_hub/uploads/a_room.png?authSig=sig2' }, { image: 'https://example.com/x.png?v=2' }] };
const cfgC = { rooms: [{ image: '/api/smarthome_hub/uploads/a_room.png?authSig=sig2' }, { image: 'https://example.com/x.png?v=1' }] };
assert.equal(calSandbox._configDigest(cfgA), calSandbox._configDigest(cfgC), '_configDigest must ignore authSig changes on upload URLs');
assert.notEqual(calSandbox._configDigest(cfgA), calSandbox._configDigest(cfgB), '_configDigest must detect non-upload URL query changes');
assert.equal(calSandbox._syncSignedUploadUrls(cfgA, cfgB), true, '_syncSignedUploadUrls must report update when upload signature changes');
assert.equal(cfgA.rooms[0].image, '/api/smarthome_hub/uploads/a_room.png?authSig=sig2', 'Upload URL signature must be updated in place');
assert.equal(cfgA.rooms[1].image, 'https://example.com/x.png?v=1', 'Non-upload URL must remain untouched');
assert.equal(calSandbox._syncSignedUploadUrls(cfgA, cfgB), false, 'Repeated sync with identical upload signatures must return false');

// Test default & backward-compatible config migration for calendarHomeStyle & calendarPageStyle
const migratedDefault = calSandbox.ensureConfigDefaults(JSON.parse(JSON.stringify({})));
assert.equal(migratedDefault.calendarHomeStyle, 'agenda', 'default calendarHomeStyle must be agenda');
assert.equal(migratedDefault.calendarPageStyle, 'apple', 'default calendarPageStyle must be apple');

const migratedLegacy = calSandbox.ensureConfigDefaults({ calendarStyle: 'board', calendars: {} });
assert.equal(migratedLegacy.calendarHomeStyle, 'board', 'legacy calendarStyle must migrate to calendarHomeStyle');
assert.equal(migratedLegacy.calendarPageStyle, 'board', 'legacy calendarStyle must migrate to calendarPageStyle');

// Test month range calculation (Monday start, 35/42 grid cells, prev/next month offset)
const refNov2026 = new Date(2026, 10, 15); // Nov 2026 (Nov 1 2026 is Sunday -> startWeekday = 6)
const novRange = calSandbox.getCalendarMonthRange(0, refNov2026);
assert.equal(novRange.monthKey, '2026-11');
assert.equal(novRange.startWeekday, 6, 'Nov 1 2026 (Sunday) must have Monday-based weekday index 6');
assert.equal(novRange.cellCount, 42, 'Nov 2026 (6 + 30 = 36) needs 42 grid cells');
assert.equal((novRange.gridStart.getDay() + 6) % 7, 0, 'gridStart must always be a Monday');

const decRange = calSandbox.getCalendarMonthRange(1, refNov2026);
assert.equal(decRange.monthKey, '2026-12');
const octRange = calSandbox.getCalendarMonthRange(-1, refNov2026);
assert.equal(octRange.monthKey, '2026-10');

// Test rendering all 6 calendar styles & quick switcher presence
calSandbox.CONFIG.calendars.familyEntities = ['calendar.familie'];
const stylesToTest = ['list', 'agenda', 'google', 'apple', 'board', 'month'];
for (const st of stylesToTest) {
  calSandbox.CONFIG.calendarHomeStyle = st;
  const htmlHome = calSandbox.homeCalendarCard(7, null, 'home');
  assert.ok(htmlHome.includes(`data-cal-style="${st}"`), `homeCalendarCard must render style ${st}`);
  assert.ok(htmlHome.includes('data-act="calQuickStyle"'), `style ${st} must include quick view switcher`);
}

calSandbox.CONFIG.calendarHomeStyle = 'agenda';
calSandbox.CONFIG.calendarPageStyle = 'apple';
const homeRender = calSandbox.homeCalendarCard(7, null, 'home');
const pageRender = calSandbox.homeCalendarCard(14, null, 'page');
assert.ok(homeRender.includes('data-cal-style="agenda"'), 'Home widget must use calendarHomeStyle (agenda)');
assert.ok(pageRender.includes('data-cal-style="apple"'), 'Calendar page must use calendarPageStyle (apple)');

calSandbox.CONFIG.covers = [{ name: 'Rolladen WC', entity: 'cover.wc' }];
const coversHtml = calSandbox.coversCard();
assert.ok(coversHtml.includes('<section class="card covers-card">'), 'coversCard must render .covers-card container');

// Modernized Speicher-Prognose (compact, no duplicate stats, reserve marker, usable kWh)
calSandbox.CONFIG.batteryForecast = {
  show: true,
  capacityKwh: 10,
  minSoC: 5,
  maxSoC: 100,
  socEntity: 'sensor.bat_soc',
  chargePowerEntity: 'sensor.bat_chg',
  dischargePowerEntity: 'sensor.bat_dis',
  housePowerEntity: 'sensor.house_pwr',
  pvPowerEntity: 'sensor.pv_pwr'
};
mockStates['sensor.bat_soc'] = { state: '45' };
mockStates['sensor.bat_chg'] = { state: '0' };
mockStates['sensor.bat_dis'] = { state: '650' };
mockStates['sensor.house_pwr'] = { state: '650' };
mockStates['sensor.pv_pwr'] = { state: '320' };
const bfHtml = calSandbox.batteryForecastCard();
assert.ok(bfHtml.includes('class="bf-main discharging"'), 'batteryForecastCard must render compact .bf-main hero');
assert.ok(bfHtml.includes('class="bf-bar-min" style="left:5%"'), 'batteryForecastCard must render Min-Reserve marker');
assert.ok(bfHtml.includes('class="bf-meta-strip"'), 'batteryForecastCard must render compact 1-row meta strip');
assert.ok(bfHtml.includes('4,0 kWh') || bfHtml.includes('4.0 kWh') || bfHtml.includes('4 kWh'), 'batteryForecastCard must display usable kWh');
assert.ok(!bfHtml.includes('bf-stats-row'), 'batteryForecastCard must not render redundant 3-box bf-stats-row');

// 4. v3.5.0 Self-Test: Profile Popover Menu (Toggle, Action & Outside-Click / Escape)
calSandbox.ui.profileMenuOpen = false;
const sideClosedHtml = calSandbox.sidebar();
assert.ok(sideClosedHtml.includes('class="me-popover "'), 'Popover must be closed initially');
assert.ok(sideClosedHtml.includes('data-act="toggleProfileMenu"'), 'Profile tile must trigger toggleProfileMenu');

const clickHandlers = listeners.click || [];
const keyHandlers = listeners.keydown || [];

// Click profile button -> opens popover
clickHandlers.forEach(fn => fn({
  target: {
    dataset: { act: 'toggleProfileMenu' },
    closest: sel => (sel === '[data-act]' ? { dataset: { act: 'toggleProfileMenu' }, closest: () => null } : sel === '.me-wrap' ? {} : null)
  }
}));
assert.equal(calSandbox.ui.profileMenuOpen, true, 'Clicking profile tile must open popover');
const sideOpenHtml = calSandbox.sidebar();
assert.ok(sideOpenHtml.includes('class="me-popover open"'), 'Popover must have .open class when open');

// Click outside .me-wrap -> closes popover
clickHandlers.forEach(fn => fn({
  target: {
    dataset: {},
    closest: () => null
  }
}));
assert.equal(calSandbox.ui.profileMenuOpen, false, 'Clicking outside .me-wrap must close popover');

// Open again and press Escape -> closes popover
calSandbox.ui.profileMenuOpen = true;
keyHandlers.forEach(fn => fn({ key: 'Escape' }));
assert.equal(calSandbox.ui.profileMenuOpen, false, 'Pressing Escape must close popover');

// 5. v3.5.0 Self-Test: Camera Popup (Behavior, Page Filter & Hold-Time / Nachlaufzeit)
const legacyBell = calSandbox.ensureConfigDefaults({ bellPopup: { show: true, triggerEntity: 'binary_sensor.klingel', cameraEntity: 'camera.eingang' } }).bellPopup;
assert.equal(legacyBell.behavior, 'popup', 'Legacy bellPopup.show=true must migrate to behavior=popup');
assert.equal(legacyBell.pageFilter, 'all', 'Default pageFilter must be all');
assert.equal(legacyBell.triggerHoldSeconds, 10, 'Default triggerHoldSeconds must be 10');

// Configure camera popup with page filter 'selected' (only 'kameras' & 'room:Wohnzimmer') and 12s hold time
calSandbox.CONFIG.rooms = [{ name: 'Home' }, { name: 'Wohnzimmer' }];
calSandbox.CONFIG.bellPopup = {
  show: true,
  behavior: 'popup',
  pageFilter: 'selected',
  allowedPages: ['kameras', 'room:Wohnzimmer'],
  triggerHoldSeconds: 12,
  triggerEntity: 'binary_sensor.bewegung',
  cameraEntity: 'camera.eingang',
  title: 'Bewegung erkannt'
};

// Case A: Disallowed page (dashboard + room 0 'Home') -> must NOT open popup when sensor turns 'on'
calSandbox.ui.view = 'dashboard';
calSandbox.ui.room = 0;
mockStates['binary_sensor.bewegung'] = { state: 'off' };
calSandbox.checkBellPopupTrigger();
mockStates['binary_sensor.bewegung'] = { state: 'on' };
calSandbox.checkBellPopupTrigger();
assert.equal(mockBellEl.style.display, 'none', 'Popup must not open on disallowed page');

// Case B: Allowed page ('kameras') -> sensor turns 'off' then 'on' -> popup opens and stays open while 'on'
calSandbox.ui.view = 'kameras';
mockStates['binary_sensor.bewegung'] = { state: 'off' };
calSandbox.checkBellPopupTrigger();
activeTimers = [];
mockStates['binary_sensor.bewegung'] = { state: 'on' };
calSandbox.checkBellPopupTrigger();
assert.equal(mockBellEl.style.display, 'flex', 'Popup must open on allowed page when sensor turns on');
const holdTimersWhileOn = activeTimers.filter(t => t.ms === 12000 && !t.cleared);
assert.equal(holdTimersWhileOn.length, 0, 'No hold timer may run while sensor remains on');

// Case C: Sensor switches from 'on' to 'off' -> 12s hold timer starts
mockStates['binary_sensor.bewegung'] = { state: 'off' };
calSandbox.checkBellPopupTrigger();
const holdTimer = activeTimers.find(t => t.ms === 12000 && !t.cleared);
assert.ok(holdTimer, '12s hold timer must start when sensor switches from on to off');
assert.equal(mockBellEl.style.display, 'flex', 'Popup must remain open during hold time');

// Case D: Sensor switches back to 'on' during hold time -> hold timer is cancelled, popup stays open
mockStates['binary_sensor.bewegung'] = { state: 'on' };
calSandbox.checkBellPopupTrigger();
assert.equal(holdTimer.cleared, true, 'Re-triggering on during hold time must cancel the hold timer');
assert.equal(mockBellEl.style.display, 'flex', 'Popup must stay open after re-trigger');

// Case E: Sensor switches to 'off' again and hold timer expires -> popup closes
mockStates['binary_sensor.bewegung'] = { state: 'off' };
calSandbox.checkBellPopupTrigger();
const finalHoldTimer = activeTimers.find(t => t.ms === 12000 && !t.cleared);
assert.ok(finalHoldTimer, 'New hold timer must start on second off transition');
finalHoldTimer.fn();
// Execute 300ms fade-out timer
activeTimers.filter(t => t.ms === 300 && !t.cleared).forEach(t => t.fn());
assert.equal(mockBellEl.style.display, 'none', 'Popup must close after hold time expires');

// Case F: resolveGo2rtcStream resolves room camera & fuzzy entity names + raw stream names in bellPopup
calSandbox.CONFIG.rooms = [
  { name: 'Home', camera: 'camera.eingang_standardauflosung', webrtc: 'Eingang-sub' }
];
calSandbox.CONFIG.webrtcCameras = [
  { name: 'Eingang', entity: 'camera.eingang', stream: 'Eingang-sub' }
];
assert.equal(calSandbox.resolveGo2rtcStream('', 'camera.eingang_standardauflosung'), 'Eingang-sub', 'Must resolve go2rtc stream from room.camera -> room.webrtc');
assert.equal(calSandbox.resolveGo2rtcStream('', 'Eingang-sub'), 'Eingang-sub', 'Must resolve raw stream name passed as entityId');
assert.equal(calSandbox.resolveGo2rtcStream('Eingang-sub', 'camera.eingang_standardauflosung'), 'Eingang-sub', 'Must resolve explicit stream name');

// 6. i18n (DE/EN) Self-Test: Key Parity, Static t(key) Coverage, Auto-Detection & Manual Override
vm.runInContext('this.I18N = I18N; this.t = t; this.getLang = getLang; this.tDefault = tDefault;', calSandbox);
const deDict = calSandbox.I18N.de;
const enDict = calSandbox.I18N.en;
assert.ok(deDict && enDict, 'I18N.de and I18N.en must exist');

const deKeys = Object.keys(deDict);
const enKeys = Object.keys(enDict);
const missingInEn = deKeys.filter(k => !(k in enDict));
const missingInDe = enKeys.filter(k => !(k in deDict));
assert.deepEqual(missingInEn, [], `No key may be missing in I18N.en (missing: ${missingInEn.join(', ')})`);
assert.deepEqual(missingInDe, [], `No key may be missing in I18N.de (missing: ${missingInDe.join(', ')})`);

for (const k of deKeys) {
  assert.equal(typeof deDict[k], 'string', `I18N.de["${k}"] must be a string`);
  assert.equal(typeof enDict[k], 'string', `I18N.en["${k}"] must be a string`);
  assert.ok(!deDict[k].includes('undefined'), `I18N.de["${k}"] must not contain "undefined"`);
  assert.ok(!enDict[k].includes('undefined'), `I18N.en["${k}"] must not contain "undefined"`);
}

// Scan all panel/*.js files for t('...') calls and verify every referenced key exists in both de and en
const panelFiles = ['core.js', 'views.js', 'editor.js', 'app.js', 'camera.js', 'charts.js', 'sports.js', 'media_hub_adapters.js', 'media_hub.js'];
for (const file of panelFiles) {
  const src = fs.readFileSync(`custom_components/smarthome_hub/panel/${file}`, 'utf8');
  const matches = src.matchAll(/\bt\(\s*'([a-z0-9_]+(?:\.[a-z0-9_-]+)+)'\s*[,)]/gi);
  for (const m of matches) {
    const key = m[1];
    assert.ok(key in deDict, `Key "${key}" used in ${file} must exist in I18N.de`);
    assert.ok(key in enDict, `Key "${key}" used in ${file} must exist in I18N.en`);
  }
}

// Verify language auto-detection (hass.language) and manual CONFIG.language override
calSandbox.CONFIG.language = 'auto';
assert.equal(calSandbox.getLang(), 'de', 'Default fallback without hass/navigator language must be de');

calSandbox.CONFIG.language = 'en';
assert.equal(calSandbox.getLang(), 'en', 'Manual CONFIG.language="en" must activate English');
assert.equal(calSandbox.t('cal.no_events'), 'No events');
assert.equal(calSandbox.t('weather.title'), 'Weather');
assert.equal(calSandbox.t('cfg.search_matches', { n: 5 }), '5 matches');

// Render views in English and ensure no 'undefined' text appears and custom names stay intact
calSandbox.CONFIG.rooms = [{ name: 'Home' }, { name: 'Wohnzimmer' }];
for (const st of stylesToTest) {
  calSandbox.CONFIG.calendarHomeStyle = st;
  const enCalHtml = calSandbox.homeCalendarCard(7, null, 'home');
  assert.ok(!enCalHtml.includes('undefined'), `English calendar view (${st}) must not contain undefined`);
}
const enSideHtml = calSandbox.sidebar();
assert.ok(enSideHtml.includes('Quick-Edit'), 'English sidebar must show Quick-Edit');
assert.ok(enSideHtml.includes('Dashboard Configurator'), 'English sidebar must show Dashboard Configurator');
assert.ok(!enSideHtml.includes('undefined'), 'English sidebar must not contain undefined');

const enHeroHtml = calSandbox.heroOverlayContent();
assert.ok(enHeroHtml.includes('Wohnzimmer'), 'Custom user room name "Wohnzimmer" must remain untouched in English mode');
assert.ok(!enHeroHtml.includes('undefined'), 'English hero banner must not contain undefined');

calSandbox.CONFIG.language = 'de';
assert.equal(calSandbox.getLang(), 'de', 'Manual CONFIG.language="de" must activate German');
assert.equal(calSandbox.t('cal.no_events'), 'Keine Termine');

// 7. Visible-Viewport Popup Centering (Tall Lovelace Iframe & Scroll Container Clipping)
assert.match(cssSrc, /\.modal\{[^}]*--vp-top[^}]*--vp-bottom/, '.modal must use --vp-top and --vp-bottom padding');
assert.match(cssSrc, /\.sheet\{[^}]*--vp-h/, '.sheet must constrain max-height using --vp-h');
assert.match(cssSrc, /\.cfg-sheet\{[^}]*--vp-w[^}]*--vp-h/, '.cfg-sheet must size using --vp-w and --vp-h');
assert.match(cssSrc, /\.lb-topbar\s*\{[^}]*top:\s*var\(--vp-top,\s*0px\)/s, '.lb-topbar must anchor to --vp-top');
assert.match(cssSrc, /#screensaver\s*\{[^}]*--vp-top[^}]*--vp-bottom/s, '#screensaver must pad to visible viewport');
assert.match(cssSrc, /\.bell-popup-overlay\s*\{[^}]*--vp-top[^}]*--vp-bottom/s, '.bell-popup-overlay must pad to visible viewport');
assert.match(cssSrc, /\.toast\{[^}]*--vp-left[^}]*--vp-bottom/, '.toast must position relative to --vp-left and --vp-bottom');

const viewClip = [{ top: 56, bottom: 920, left: 0, right: 1920, clipY: true, clipX: true }];
const vpTop = { ...calSandbox.calcVisibleViewportRect(1903, 1903, { left: 0, top: 56, right: 1903, bottom: 1959, width: 1903, height: 1903 }, 1920, 920, viewClip) };
assert.deepEqual(vpTop, { top: 0, right: 0, bottom: 1039, left: 0, width: 1903, height: 864 }, 'Tall iframe at scroll top must anchor popup to visible top 864px');

const vpMid = { ...calSandbox.calcVisibleViewportRect(1903, 1903, { left: 0, top: -444, right: 1903, bottom: 1459, width: 1903, height: 1903 }, 1920, 920, viewClip) };
assert.deepEqual(vpMid, { top: 500, right: 0, bottom: 539, left: 0, width: 1903, height: 864 }, 'Tall iframe scrolled 500px must shift visible window to 500..1364');

const vpBot = { ...calSandbox.calcVisibleViewportRect(1903, 1903, { left: 0, top: -983, right: 1903, bottom: 920, width: 1903, height: 1903 }, 1920, 920, viewClip) };
assert.deepEqual(vpBot, { top: 1039, right: 0, bottom: 0, left: 0, width: 1903, height: 864 }, 'Tall iframe scrolled to bottom must anchor popup to visible bottom 864px');

const vpPanel = { ...calSandbox.calcVisibleViewportRect(1920, 864, { left: 0, top: 56, right: 1920, bottom: 920, width: 1920, height: 864 }, 1920, 920, viewClip) };
assert.deepEqual(vpPanel, { top: 0, right: 0, bottom: 0, left: 0, width: 1920, height: 864 }, 'Full-viewport panel_iframe must have zero insets');

const vpFallback = { ...calSandbox.calcVisibleViewportRect(1280, 720, null, 0, 0, []) };
assert.deepEqual(vpFallback, { top: 0, right: 0, bottom: 0, left: 0, width: 1280, height: 720 }, 'Null frameRect must fall back to full iframe dimensions');

// 8. v3.8.0 Self-Test: Performance Mode, timo_preset.json, EMPTY_CONFIG, getBadgeValue & energyPricesCard
const timoPresetObj = JSON.parse(fs.readFileSync('custom_components/smarthome_hub/panel/timo_preset.json', 'utf8'));
assert.ok(Array.isArray(timoPresetObj.rooms) && timoPresetObj.rooms.length > 0, 'timo_preset.json must contain rooms');
assert.equal(calSandbox.ensureConfigDefaults({}).theme.performanceMode, false, 'theme.performanceMode must default to false');
vm.runInContext('this.EMPTY_CONFIG = EMPTY_CONFIG; this.getEffectivePerformanceMode = getEffectivePerformanceMode; this.saveDeviceProfile = saveDeviceProfile; this.applyTheme = applyTheme; this.getBadgeValue = getBadgeValue;', calSandbox);
assert.deepEqual([...calSandbox.EMPTY_CONFIG.headerBadgeItems], [], 'EMPTY_CONFIG.headerBadgeItems must be empty for fresh installs');

const perfStore = {};
const origLocalStorage = calSandbox.localStorage;
vm.runInContext('this._testDocClasses = new Set(); document.documentElement.classList = { toggle: (c, f) => (f ? this._testDocClasses.add(c) : this._testDocClasses.delete(c)), contains: c => this._testDocClasses.has(c) };', calSandbox);
origLocalStorage.getItem = k => perfStore[k] || null;
origLocalStorage.setItem = (k, v) => { perfStore[k] = String(v); };

calSandbox.CONFIG.theme.performanceMode = false;
calSandbox.saveDeviceProfile({ performanceOverride: 'global' });
assert.equal(calSandbox.getEffectivePerformanceMode(), false, 'global=false -> perf off');
calSandbox.CONFIG.theme.performanceMode = true;
calSandbox.applyTheme();
assert.equal(calSandbox.getEffectivePerformanceMode(), true, 'global=true -> perf on');
assert.equal(calSandbox._testDocClasses.has('perf-mode'), true, 'applyTheme must add html.perf-mode');
calSandbox.saveDeviceProfile({ performanceOverride: 'off' });
assert.equal(calSandbox.getEffectivePerformanceMode(), false, 'device override=off beats global=true');
assert.equal(calSandbox._testDocClasses.has('perf-mode'), false, 'saveDeviceProfile must remove html.perf-mode');
calSandbox.CONFIG.theme.performanceMode = false;
calSandbox.saveDeviceProfile({ performanceOverride: 'on' });
assert.equal(calSandbox.getEffectivePerformanceMode(), true, 'device override=on beats global=false');
assert.equal(calSandbox._testDocClasses.has('perf-mode'), true, 'saveDeviceProfile must add html.perf-mode');
calSandbox.saveDeviceProfile({ performanceOverride: 'global' });

mockStates['sensor.zero_val'] = { state: '0', attributes: {} };
mockStates['sensor.text_dur'] = { state: '3m 20s', attributes: {} };
assert.equal(calSandbox.getBadgeValue('sensor.zero_val'), '0', 'getBadgeValue must format 0 cleanly');
assert.equal(calSandbox.getBadgeValue('sensor.text_dur'), '3m 20s', 'getBadgeValue must not mangle text durations');

const nowEp = new Date();
const epYear = nowEp.getFullYear();
const epMo = String(nowEp.getMonth() + 1).padStart(2, '0');
const epDa = String(nowEp.getDate()).padStart(2, '0');
const epPrices = Array.from({ length: 24 }, (_, h) => ({
  starts_at: `${epYear}-${epMo}-${epDa}T${String(h).padStart(2, '0')}:00:00+05:30`,
  total: 0.25
}));
calSandbox.CONFIG.energyPrices = { show: true, entity: 'sensor.ep_test', priceUnit: 'EUR', cheapThreshold: 20, expensiveThreshold: 32 };
mockStates['sensor.ep_test'] = { state: '0.25', attributes: { today: epPrices, raw_today: epPrices } };
const epHtml = calSandbox.energyPricesCard(null, true);
assert.ok(epHtml.includes('class="ep-bar"'), 'energyPricesCard must render bars for non-UTC timezone offsets');

// 9. v3.9.0 Self-Test: HausPanel UI Style (in User Colors) & Per-Room Bento Grid
vm.runInContext('this.getEffectiveUiStyle = getEffectiveUiStyle; this.roomsBentoCard = roomsBentoCard; this.hauspanelTopHeader = hauspanelTopHeader; this.hauspanelBottomDock = hauspanelBottomDock; this.getRoomBentoData = getRoomBentoData;', calSandbox);
assert.equal(calSandbox.ensureConfigDefaults({}).theme.uiStyle, 'classic', 'theme.uiStyle must default to classic');
calSandbox.CONFIG.theme.uiStyle = 'classic';
calSandbox.saveDeviceProfile({ uiStyleOverride: 'global' });
assert.equal(calSandbox.getEffectiveUiStyle(), 'classic');
assert.equal(calSandbox._testDocClasses.has('style-hauspanel'), false);

calSandbox.CONFIG.theme.uiStyle = 'hauspanel';
calSandbox.applyTheme();
assert.equal(calSandbox.getEffectiveUiStyle(), 'hauspanel');
assert.equal(calSandbox._testDocClasses.has('style-hauspanel'), true, 'applyTheme must add html.style-hauspanel');

calSandbox.saveDeviceProfile({ uiStyleOverride: 'classic' });
assert.equal(calSandbox.getEffectiveUiStyle(), 'classic', 'device override classic must beat global hauspanel');
assert.equal(calSandbox._testDocClasses.has('style-hauspanel'), false);

calSandbox.saveDeviceProfile({ uiStyleOverride: 'hauspanel' });
assert.equal(calSandbox.getEffectiveUiStyle(), 'hauspanel', 'device override hauspanel must activate style');
assert.equal(calSandbox._testDocClasses.has('style-hauspanel'), true);

calSandbox.CONFIG.rooms = [
  { name: 'Home' },
  { name: 'Wohnzimmer', climate: 'climate.wz' },
  { name: 'Küche' }
];
calSandbox.CONFIG.lights = [
  { name: 'Wohnzimmer', entities: ['light.wz_1', 'light.wz_2'], showOn: ['Wohnzimmer'] }
];
calSandbox.CONFIG.covers = [
  { name: 'Rolladen Wohnzimmer', entity: 'cover.wz', showOn: ['Wohnzimmer'] }
];
calSandbox.CONFIG.routines = [
  { name: 'Abend', entity: 'scene.abend', icon: 'moon' }
];
mockStates['light.wz_1'] = { state: 'on', attributes: {} };
mockStates['light.wz_2'] = { state: 'off', attributes: {} };
mockStates['cover.wz'] = { state: 'open', attributes: { current_position: 70 } };
mockStates['climate.wz'] = { state: 'heat', attributes: { current_temperature: 21.5, hvac_action: 'heating' } };

const bd = calSandbox.getRoomBentoData(calSandbox.CONFIG.rooms[1], 1);
assert.equal(bd.lightsOn, 1);
assert.equal(bd.lightsTotal, 2);
assert.equal(bd.coversOpen, 1);
assert.equal(bd.avgCoverPos, 70);
assert.equal(bd.temp, 21.5);
assert.equal(bd.isActive, true);

for (const lang of ['de', 'en']) {
  calSandbox.CONFIG.language = lang;
  const rbHtml = calSandbox.roomsBentoCard();
  assert.ok(rbHtml.includes('hp-room-tile active'), `roomsBentoCard (${lang}) must render active room tile`);
  assert.ok(rbHtml.includes('hpRoomToggleLights') && rbHtml.includes('hpRoomToggleCovers'), `roomsBentoCard (${lang}) must render quick toggle buttons`);
  assert.ok(rbHtml.includes('21'), `roomsBentoCard (${lang}) must show live room temp`);
  assert.ok(!rbHtml.includes('undefined'), `roomsBentoCard (${lang}) must not contain undefined`);

  const hpTop = calSandbox.hauspanelTopHeader();
  assert.ok(hpTop.includes('hp-status-pill'), `hauspanelTopHeader (${lang}) must render status pills`);
  assert.ok(!hpTop.includes('undefined'), `hauspanelTopHeader (${lang}) must not contain undefined`);

  const hpDock = calSandbox.hauspanelBottomDock();
  assert.ok(hpDock.includes('hp-dock-btn'), `hauspanelBottomDock (${lang}) must render dock buttons`);
  assert.ok(!hpDock.includes('undefined'), `hauspanelBottomDock (${lang}) must not contain undefined`);

  const hpSide = calSandbox.sidebar();
  assert.ok(hpSide.includes('hp-side') && hpSide.includes('hp-clock-time') && hpSide.includes('Abend'), `sidebar (${lang}) in hauspanel mode must render clock & scenes`);
  assert.ok(!hpSide.includes('undefined'), `sidebar (${lang}) in hauspanel mode must not contain undefined`);
}

calSandbox.CONFIG.language = 'de';
calSandbox.CONFIG.theme.uiStyle = 'classic';
calSandbox.saveDeviceProfile({ uiStyleOverride: 'global' });

// 10. v3.9.1 Self-Test: Chart Bounds/Labels, Trash Label, Calendar Scroll/Title, Dynamic Device Columns
const chartsSrc = fs.readFileSync('custom_components/smarthome_hub/panel/charts.js', 'utf8');
vm.runInContext(chartsSrc + '\nthis.spark = spark; this.wasteType = wasteType; this.devicesCard = devicesCard;', calSandbox);

const flatZeroSvg = calSandbox.spark([0, 0, 0, 0, 0], 't_zero', { fit: true, W: 320, H: 65 });
assert.ok(!flatZeroSvg.includes('>-0'), 'flat-zero spark() must not render negative Y ticks');
const posSvg = calSandbox.spark(Array.from({ length: 289 }, (_, i) => 10 + (i % 50) * 5), 't_pos', { fit: true, W: 320, H: 65 });
assert.ok(!posSvg.includes('>-'), 'non-negative fit spark() must clamp Y lo >= 0');
const xMatches = [...posSvg.matchAll(/<text x="([\d.]+)" y="\d+" text-anchor="middle"/g)].map(m => parseFloat(m[1]));
for (let i = 1; i < xMatches.length; i++) {
  assert.ok(xMatches[i] - xMatches[i - 1] >= 35, `X-axis labels must stay separated (${xMatches[i - 1]} vs ${xMatches[i]})`);
}

assert.notEqual(calSandbox.wasteType('Schließtag der Deponien und Wertstoffhöfe').label, calSandbox.t('trash.yellow'), 'Deponie closure day must not be tagged as Gelber Sack');
assert.equal(calSandbox.wasteType('Gelber Sack').label, calSandbox.t('trash.yellow'), 'Gelber Sack must keep yellow label');

calSandbox.CONFIG.calendarHomeStyle = 'agenda';
assert.ok(calSandbox.homeCalendarCard(7, null, 'home').includes('cal-home-scroll'), 'Home agenda calendar must have cal-home-scroll');
calSandbox.CONFIG.calendarPageStyle = 'apple';
const applePageHtml = calSandbox.homeCalendarCard(14, 'Familienkalender · 14 Tage', 'page');
assert.ok(!applePageHtml.includes('· 14 Tage'), 'Apple calendar page must strip "· 14 Tage" from title');

calSandbox.CONFIG.devices = [{ name: 'Licht A', entity: 'light.a', showOn: ['Home'] }];
const devNoPwrHtml = calSandbox.devicesCard(null, 'Geräteübersicht', 'geraete');
assert.ok(devNoPwrHtml.includes('tr-compact'), 'devicesCard must use tr-compact when no power/energy entities exist');
assert.ok(!devNoPwrHtml.includes('>Leistung<') && !devNoPwrHtml.includes('>Heute<'), 'devicesCard must hide empty Leistung/Heute columns');

// 11. v3.9.2 Self-Test: Tablet Pills, Masonry cols-custom, Sticky Columns, F1 2-Col Standings, Native WebRTC Video, Calendar Switcher
assert.match(cssSrc, /@media\s*\(max-width:\s*760px\)\s*\{\s*\.hero-banner\s+\.pills\{flex-wrap:nowrap/, 'hero-banner .pills nowrap must apply only <= 760px');
assert.match(appSrc, /activePill\.scrollIntoView\(/, 'app.js must scroll active room pill into view when overflowing');
assert.match(cssSrc, /\.kgrid\.cols-custom\{column-count:var\(--custom-cols,3\)\}/, 'style.css must enable masonry for .kgrid.cols-custom');
assert.match(viewsSrc, /parsed\.cols === 2 \? 'kgrid cols-custom cols-2'/, 'klimaView must emit cols-2 class for 2-column masonry cap');
assert.match(appSrc, /function syncStickyColumns\(/, 'app.js must define syncStickyColumns()');
assert.match(cssSrc, /\.f1-driver-grid\{display:grid;grid-auto-flow:column/, 'style.css must define 2-column F1 standings grid');
assert.match(viewsSrc, /f1-driver-grid" style="--f1-half:/, 'f1StandingsCard must render f1-driver-grid with --f1-half');
assert.match(cssSrc, /\.cam-wrap iframe,\.cam-wrap img,\.cam-wrap video\{/, 'style.css must size native camera <video> inside .cam-wrap');
assert.match(cameraSrc, /function mountGo2rtcNativeVideo\(/, 'camera.js must provide mountGo2rtcNativeVideo()');
assert.match(cameraSrc, /function mountCamIframe\(/, 'camera.js must keep mountCamIframe() fallback');
assert.match(cameraSrc, /data-stream="\$\{esc\(resolvedStream\)\}"/, 'kamerasView must include data-stream on .cam-wrap');
assert.match(cssSrc, /@container\s*\(max-width:\s*440px\)\s*\{\s*\.cal-switcher/, 'style.css must keep .cal-switcher on one row inside narrow cards');

// 12. v3.9.3 Self-Test: Tablet Energy + Lights Compact Fit, editor.js widgetTypeOptgroupsHtml scope fix
assert.match(viewsSrc, /<section class="card weather-card">/, 'weatherCard must carry weather-card class');
assert.match(viewsSrc, /<section class="card metric-card">/, 'metricCard must carry metric-card class');
assert.match(viewsSrc, /<section class="card tiles-card lights-card">/, 'lightsCard must carry lights-card class');
assert.match(viewsSrc, /<div class="mv-info">/, 'metricCard must restore side-by-side .mv-info layout');
assert.match(cssSrc, /\.tiles-card:not\(\.lights-card\) \.tiles\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/, '2-col container wrap must spare .lights-card');
assert.match(cssSrc, /@media \(max-height: 860px\) and \(min-width: 900px\)\{/, 'style.css must define compact tablet-height media query');
assert.match(editorSrc, /^function widgetTypeOptgroupsHtml\(/m, 'widgetTypeOptgroupsHtml must live at module scope so _buildKalender/search never throw ReferenceError');
assert.equal((viewsSrc.match(/class="card weather-card"/g) || []).length, 1, 'Only weatherCard should carry weather-card class');

console.log('test_editor_search, v3.4.0, v3.5.0, v3.8.0, v3.9.0, v3.9.1, v3.9.2, v3.9.3 & i18n self-tests: ALL PASSED');
