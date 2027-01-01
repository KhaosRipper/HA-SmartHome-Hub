/* ==========================================================================
   Smart Home Hub – Intelligente Kamera-Engine (camera.js)
   Automatische Erkennung: Lokales go2rtc (LAN) ↔ Home Assistant Proxy (Remote / Companion App)
   ========================================================================== */

const go2rtcState = {
  host: '',
  reachable: true,
  checked: true,
  modeOverride: localStorage.getItem('hub_cam_mode') || 'auto' // 'auto' | 'ha' | 'go2rtc'
};

function isLocalHostname(hn) {
  const h = String(hn || '').toLowerCase();
  if (!h) return true;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '[::1]' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
    h.startsWith('fe80:') ||
    h.startsWith('fd') ||
    h.endsWith('.local') ||
    h.endsWith('.lan') ||
    h.endsWith('.home') ||
    h.endsWith('.internal') ||
    h.endsWith('.fritz.box') ||
    !h.includes('.')
  );
}

function getPageLocation() {
  try {
    if (window.parent && window.parent.location && window.parent.location.hostname) {
      return window.parent.location;
    }
  } catch (_) {}
  return window.location;
}

function isMixedContentBlocked(go2Host) {
  if (!go2Host) return true;
  const loc = getPageLocation();
  const isHttps = loc.protocol === 'https:';
  const isHttpTarget = /^http:\/\//i.test(String(go2Host).trim());
  return isHttps && isHttpTarget;
}

function canUseGo2rtc() {
  if (DEMO) return false;
  const host = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
  if (!host) return false;
  if (go2rtcState.modeOverride === 'ha') return false;
  if (isMixedContentBlocked(host)) return false;
  if (go2rtcState.modeOverride === 'go2rtc') return true;
  // Im Auto-Modus synchron & deterministisch anhand der Netzwerk-URL entscheiden (kein instabiler Cross-Origin-Fetch!)
  return isLocalHostname(getPageLocation().hostname);
}

function probeGo2rtc() {
  const rawHost = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
  const prev = go2rtcState.reachable;
  const next = canUseGo2rtc();
  go2rtcState.host = rawHost;
  go2rtcState.reachable = next;
  go2rtcState.checked = true;
  if (prev !== next) {
    onCamSourceChanged();
  }
  return next;
}

function onCamSourceChanged() {
  dropHeroMedia();
  if (typeof tick === 'function') tick(true);
}

/* ---------- Verlustfreier HA-Kamera-Renderer (MJPEG Stream + Snapshot-Polling-Fallback) ---------- */

/* ---------- Smarte Kamera-Entitäts-Auflösung ---------- */
function resolveCamEntity(streamName, explicitEntity = '', fallbackEntity = '') {
  const h = getHass();
  const states = (h && h.states) || {};

  const isValidCam = id => {
    if (!id) return false;
    if (DEMO) return true;
    const s = states[id];
    return !!(s && s.state !== 'unavailable');
  };

  // 1. Explizit übergebene Entität (falls in HA verfügbar)
  if (isValidCam(explicitEntity)) return explicitEntity;
  if (isValidCam(fallbackEntity)) return fallbackEntity;

  // 2. Über Stream-Namen in CONFIG.webrtcCameras nachschlagen
  const baseStream = String(streamName || '').trim().replace(/-sub$/i, '').toLowerCase();
  if (baseStream) {
    const matchInCfg = (CONFIG.webrtcCameras || []).find(c => {
      const cs = String(c.stream || '').trim().replace(/-sub$/i, '').toLowerCase();
      const cn = String(c.name || '').trim().toLowerCase();
      return (cs && cs === baseStream) || (cn && cn === baseStream);
    });
    if (matchInCfg && isValidCam(matchInCfg.entity)) {
      return matchInCfg.entity;
    }
  }

  // 3. Intelligente Suche in allen Home Assistant camera.* Entitäten
  // (hilft auch, wenn z. B. camera.eingang_standardauflosung umbenannt wurde oder Carport keine Entität eingetragen hat)
  const searchKey = baseStream || String(explicitEntity || fallbackEntity || '')
    .replace(/^camera\./i, '')
    .replace(/_(standardauflosung|sub|main|hd|stream|fluent|clear)$/i, '')
    .toLowerCase();

  if (searchKey) {
    let partial = null;
    const exactTarget = `camera.${searchKey}`;
    for (const k in states) {
      if (!k.startsWith('camera.')) continue;
      const st = states[k];
      if (!st || st.state === 'unavailable') continue;
      const idLow = k.toLowerCase();
      if (idLow === exactTarget) return k;
      if (!partial) {
        const fnLow = String((st.attributes && st.attributes.friendly_name) || '').toLowerCase();
        if (idLow.includes(searchKey) || fnLow.includes(searchKey)) partial = k;
      }
    }
    if (partial) return partial;
  }

  // 4. Fallback auf den konfigurierten String
  return explicitEntity || fallbackEntity || '';
}

function camUrl(id, stream) {
  if (!id) return null;
  const s = S(id), tok = s && s.attributes && s.attributes.access_token;
  if (!tok) return null;
  const relPath = stream
    ? `/api/camera_proxy_stream/${id}?token=${tok}`
    : `/api/camera_proxy/${id}?token=${tok}&t=${Date.now()}`;
  const h = getHass();
  if (h && typeof h.hassUrl === 'function') {
    try { return h.hassUrl(relPath); } catch (_) {}
  }
  return relPath;
}

/* ---------- Verlustfreier HA-Kamera-Renderer (MJPEG Stream + Snapshot-Polling-Fallback) ---------- */
function startSnapshotPolling(imgEl, entityId, intervalMs = 1800) {
  let inFlight = false;
  const effInterval = (typeof getEffectivePerformanceMode === 'function' && getEffectivePerformanceMode())
    ? Math.max(intervalMs, 3000)
    : intervalMs;
  const loadNext = () => {
    if (inFlight || !imgEl || !imgEl.isConnected) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof isScreensaverActive !== 'undefined' && isScreensaverActive) return;
    const u = camUrl(entityId, false);
    if (!u) return;
    inFlight = true;
    const pre = new Image();
    pre.onload = () => { inFlight = false; if (imgEl.isConnected) imgEl.src = u; };
    pre.onerror = () => { inFlight = false; };
    pre.src = u;
  };
  loadNext();
  return setInterval(loadNext, effInterval);
}

/* ---------- Persistente Hero-Kamera & Lightbox ---------- */
const heroMediaState = { type: null, key: null, el: null, timer: null };

function dropHeroMedia() {
  clearInterval(heroMediaState.timer);
  heroMediaState.timer = null;
  if (heroMediaState.el) {
    if (heroMediaState.type === 'webrtc') heroMediaState.el.src = 'about:blank';
    else { heroMediaState.el.onerror = null; heroMediaState.el.removeAttribute('src'); }
    heroMediaState.el.remove();
  }
  heroMediaState.type = null;
  heroMediaState.key = null;
  heroMediaState.el = null;
}

function resolveGo2rtcStream(streamName, entityId = '') {
  const raw = String(streamName || '').trim();
  const cams = CONFIG.webrtcCameras || [];
  const rooms = CONFIG.rooms || [];

  if (raw) {
    // 1. Exakter Treffer (case-insensitive) in webrtcCameras oder rooms
    const exactCam = cams.find(c => String(c.stream || '').trim().toLowerCase() === raw.toLowerCase());
    if (exactCam && exactCam.stream) return String(exactCam.stream).trim();
    const exactRoom = rooms.find(r => String(r.webrtc || '').trim().toLowerCase() === raw.toLowerCase());
    if (exactRoom && exactRoom.webrtc) return String(exactRoom.webrtc).trim();

    // 2. Falls ohne "-sub" angegeben wurde, aber in webrtcCameras mit "-sub" existiert
    const subCam = cams.find(c => String(c.stream || '').trim().toLowerCase() === `${raw.toLowerCase()}-sub`);
    if (subCam && subCam.stream) return String(subCam.stream).trim();

    // 3. Ansonsten exakt den konfigurierten Stream-Namen beibehalten (niemals "-sub" abschneiden!)
    return raw;
  }

  // Falls kein Stream-Name übergeben wurde, über die Kamera-Entität in webrtcCameras oder rooms suchen
  if (entityId) {
    const entRaw = String(entityId).trim();
    const entLow = entRaw.toLowerCase();
    // Falls direkt ein go2rtc Stream-Name (z. B. "Eingang-sub") als entityId übergeben wurde:
    if (!entLow.startsWith('camera.')) {
      return resolveGo2rtcStream(entRaw, '');
    }
    const byEnt = cams.find(c => c.entity && String(c.entity).trim().toLowerCase() === entLow && c.stream);
    if (byEnt) return String(byEnt.stream).trim();
    const byRoom = rooms.find(r => r.camera && String(r.camera).trim().toLowerCase() === entLow && r.webrtc);
    if (byRoom) return String(byRoom.webrtc).trim();

    // Fuzzy-Abgleich über den Basis-Namen (z. B. camera.eingang <-> camera.eingang_standardauflosung -> Eingang-sub)
    const baseKey = entLow
      .replace(/^camera\./i, '')
      .replace(/_(standardauflosung|sub|main|hd|stream|fluent|clear)$/i, '');
    if (baseKey) {
      const fuzzyCam = cams.find(c => {
        const cs = String(c.stream || '').trim().replace(/-sub$/i, '').toLowerCase();
        const cn = String(c.name || '').trim().toLowerCase();
        const ce = String(c.entity || '').trim().toLowerCase().replace(/^camera\./i, '').replace(/_(standardauflosung|sub|main|hd|stream|fluent|clear)$/i, '');
        return (cs === baseKey || cn === baseKey || (ce && ce === baseKey)) && c.stream;
      });
      if (fuzzyCam) return String(fuzzyCam.stream).trim();
      const fuzzyRoom = rooms.find(r => {
        const rs = String(r.webrtc || '').trim().replace(/-sub$/i, '').toLowerCase();
        const re = String(r.camera || '').trim().toLowerCase().replace(/^camera\./i, '').replace(/_(standardauflosung|sub|main|hd|stream|fluent|clear)$/i, '');
        return (rs === baseKey || (re && re === baseKey)) && r.webrtc;
      });
      if (fuzzyRoom) return String(fuzzyRoom.webrtc).trim();
    }
  }
  return '';
}

function syncHeroMedia(r) {
  const slot = document.getElementById('hero-bg-slot'), bg = document.getElementById('hero-bg'), banner = document.getElementById('hero-banner');
  if (!slot || !bg || !banner) return;
  banner.style.setProperty('--c', r.color || '#2a2350');

  const resolvedStream = resolveGo2rtcStream(r.webrtc, r.camera);
  const useGo2 = canUseGo2rtc() && !!resolvedStream;
  const resolvedCam = resolveCamEntity(resolvedStream || r.webrtc, r.camera);
  const useHaCam = !useGo2 && !!resolvedCam && !DEMO && !!S(resolvedCam);

  const motionTriggered = r.dynamicMotion && r.motionEntity && (S(r.motionEntity) || {}).state === 'on';
  const forceLive = !r.dynamicMotion || motionTriggered;

  if (!forceLive && (resolvedCam || resolvedStream)) {
    const idleMode = r.dynamicIdleMode || 'snapshot';
    if (idleMode === 'image') {
      dropHeroMedia();
      slot.innerHTML = '';
      const idleImg = r.dynamicImage || r.image;
      bg.style.backgroundImage = idleImg ? `url('${idleImg}')` : 'none';
      return;
    } else {
      bg.style.backgroundImage = 'none';
      const snapCam = resolvedCam || resolveCamEntity(resolvedStream, '');
      const key = `dynsnap:${snapCam}`;
      if (heroMediaState.type !== 'cam' || heroMediaState.key !== key || !slot.contains(heroMediaState.el)) {
        dropHeroMedia();
        const img = document.createElement('img');
        img.alt = '';
        slot.innerHTML = '';
        slot.appendChild(img);
        heroMediaState.type = 'cam';
        heroMediaState.key = key;
        heroMediaState.el = img;
        heroMediaState.timer = startSnapshotPolling(img, snapCam, 4000);
      }
      return;
    }
  }

  if (useGo2) {
    bg.style.backgroundImage = 'none';
    const host = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
    const key = `${host}/${resolvedStream}`;
    if (heroMediaState.type !== 'webrtc' || heroMediaState.key !== key || !slot.contains(heroMediaState.el)) {
      dropHeroMedia();
      const iframe = document.createElement('iframe');
      iframe.src = `${host}/stream.html?src=${encodeURIComponent(resolvedStream)}&mode=webrtc`;
      iframe.allow = 'autoplay; fullscreen';
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.setAttribute('scrolling', 'no');
      slot.innerHTML = '';
      slot.appendChild(iframe);
      heroMediaState.type = 'webrtc';
      heroMediaState.key = key;
      heroMediaState.el = iframe;
    }
  } else if (useHaCam) {
    bg.style.backgroundImage = 'none';
    const mode = r.cameraMode || 'stream', key = `${resolvedCam}:${mode}`;
    if (heroMediaState.type !== 'cam' || heroMediaState.key !== key || !slot.contains(heroMediaState.el)) {
      dropHeroMedia();
      const img = document.createElement('img');
      img.alt = '';
      slot.innerHTML = '';
      slot.appendChild(img);
      heroMediaState.type = 'cam';
      heroMediaState.key = key;
      heroMediaState.el = img;

      const fallbackToSnapshots = () => {
        clearInterval(heroMediaState.timer);
        img.onerror = null;
        heroMediaState.timer = startSnapshotPolling(img, resolvedCam, 1800);
      };

      if (mode === 'snapshot') {
        fallbackToSnapshots();
      } else {
        const streamUrl = camUrl(resolvedCam, true);
        if (streamUrl) {
          img.onerror = fallbackToSnapshots;
          img.src = streamUrl;
        } else {
          fallbackToSnapshots();
        }
      }
    }
  } else {
    dropHeroMedia();
    slot.innerHTML = '';
    bg.style.backgroundImage = r.image ? `url('${r.image}')` : 'none';
  }
}

/* ---------- Lightbox (Vollbild-Kamera) ---------- */
const lbs = { timer: null, stream: '', entity: '', mode: 'stream', title: '', activeSource: '' };

function updateLBSwitchBtn() {
  const btn = document.getElementById('lb-switch-src');
  if (!btn) return;
  const hasBoth = !!(lbs.stream && CONFIG.go2rtcHost && !isMixedContentBlocked(CONFIG.go2rtcHost) && lbs.entity && S(lbs.entity));
  if (hasBoth) {
    btn.style.display = '';
    btn.textContent = lbs.activeSource === 'webrtc' ? tr('⇄ Auf HA-Stream wechseln', '⇄ Switch to HA stream') : tr('⇄ Auf go2rtc wechseln', '⇄ Switch to go2rtc');
  } else {
    btn.style.display = 'none';
  }
}

function openLB(id, mode, title) {
  const lb = document.getElementById('lb'), body = document.getElementById('lbbody');
  if (!lb || !body) return;
  const cap = document.getElementById('lbcap');
  if (cap) cap.textContent = title || '';
  clearInterval(lbs.timer);
  lbs.activeSource = 'ha';
  updateLBSwitchBtn();

  body.innerHTML = `<img src="" class="lb-media" alt="${esc(title || t('cam.title'))}" />`;
  const img = body.querySelector('img');
  const poll = () => {
    clearInterval(lbs.timer);
    img.onerror = null;
    lbs.timer = startSnapshotPolling(img, id, 1000);
  };
  if (mode === 'snapshot') poll();
  else {
    const u = camUrl(id, true);
    if (u) {
      img.onerror = poll;
      img.src = u;
    } else {
      poll();
    }
  }
  lb.classList.add('show');
}

function openLBWebRtc(stream, title) {
  const lb = document.getElementById('lb'), body = document.getElementById('lbbody');
  if (!lb || !body) return;
  const cap = document.getElementById('lbcap');
  if (cap) cap.textContent = title || '';
  clearInterval(lbs.timer);
  lbs.activeSource = 'webrtc';
  updateLBSwitchBtn();

  const exactStream = resolveGo2rtcStream(stream, lbs.entity);
  const host = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
  const srcUrl = `${host}/stream.html?src=${encodeURIComponent(exactStream)}&mode=webrtc`;
  body.innerHTML = `<iframe src="${esc(srcUrl)}" class="lb-media lb-iframe" allow="autoplay; fullscreen" allowfullscreen scrolling="no"></iframe>`;
  lb.classList.add('show');
}

function openSmartCamLB(stream, entity, fallbackEntity, mode, title) {
  const resolvedEnt = resolveCamEntity(stream, entity, fallbackEntity);
  const resolvedStream = resolveGo2rtcStream(stream, resolvedEnt);

  lbs.stream = resolvedStream;
  lbs.entity = resolvedEnt;
  lbs.mode = mode || 'stream';
  lbs.title = title || tr('Kamera', 'Camera');

  if (canUseGo2rtc() && resolvedStream) {
    openLBWebRtc(resolvedStream, lbs.title);
    return;
  }
  if (resolvedEnt && S(resolvedEnt)) {
    openLB(resolvedEnt, lbs.mode, lbs.title);
    return;
  }
  if (resolvedStream && CONFIG.go2rtcHost && !isMixedContentBlocked(CONFIG.go2rtcHost)) {
    openLBWebRtc(resolvedStream, lbs.title);
    return;
  }
  toast(t('cam.unavailable'));
}

function switchLBSource() {
  if (lbs.activeSource === 'webrtc' && lbs.entity && S(lbs.entity)) {
    openLB(lbs.entity, lbs.mode, lbs.title);
  } else if (lbs.stream && CONFIG.go2rtcHost) {
    openLBWebRtc(lbs.stream, lbs.title);
  }
}

function toggleLBFullscreen() {
  const lb = document.getElementById('lb');
  if (!lb) return;
  lb.classList.toggle('lb-full');
  try {
    const fsDoc = document;
    const parentDoc = (window.parent && window.parent.document) || null;
    if (fsDoc.fullscreenElement || (parentDoc && parentDoc.fullscreenElement)) {
      if (fsDoc.exitFullscreen) fsDoc.exitFullscreen().catch(() => {});
      else if (parentDoc && parentDoc.exitFullscreen) parentDoc.exitFullscreen().catch(() => {});
    } else {
      if (lb.requestFullscreen) {
        lb.requestFullscreen().catch(() => {
          if (parentDoc && parentDoc.documentElement && parentDoc.documentElement.requestFullscreen) {
            parentDoc.documentElement.requestFullscreen().catch(() => {});
          }
        });
      } else if (lb.webkitRequestFullscreen) {
        lb.webkitRequestFullscreen();
      }
    }
  } catch (_) {}
}

function closeLB() {
  clearInterval(lbs.timer);
  lbs.timer = null;
  const lb = document.getElementById('lb');
  if (lb) {
    lb.classList.remove('show', 'lb-full');
  }
  const body = document.getElementById('lbbody');
  if (body) body.innerHTML = '';
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  } catch (_) {}
}

/* ---------- Kamera-Grid-Ansicht (IntersectionObserver + Auto-Fallback) ---------- */
let camObserver = null;
const camCardTimers = new WeakMap();
const camWrapPeers = new WeakMap();
// Reset only on reload; prevents repeated failed CORS/404 WebRTC POSTs across 6+ camera tiles
let go2rtcNativeWebrtcBlocked = false;

function clearCamWrapTimer(wrap) {
  const t = camCardTimers.get(wrap);
  if (t) {
    clearInterval(t);
    camCardTimers.delete(wrap);
  }
}

function clearCamWrapPeer(wrap) {
  const p = camWrapPeers.get(wrap);
  if (!p) return;
  camWrapPeers.delete(wrap);
  if (p.timer) clearTimeout(p.timer);
  try { p.abortCtrl.abort(); } catch (_) {}
  try { p.pc.close(); } catch (_) {}
}

function clearCamWrapMedia(wrap) {
  clearCamWrapTimer(wrap);
  clearCamWrapPeer(wrap);
  const vid = wrap.querySelector('video');
  if (vid) {
    try { vid.pause(); } catch (_) {}
    vid.srcObject = null;
  }
  const ifr = wrap.querySelector('iframe');
  if (ifr) ifr.src = 'about:blank';
  const img = wrap.querySelector('img');
  if (img) { img.onerror = null; img.removeAttribute('src'); }
}

function mountCamIframe(wrap, streamUrl, badge) {
  if (!wrap || !wrap.isConnected) return;
  clearCamWrapTimer(wrap);
  clearCamWrapPeer(wrap);
  const iframe = document.createElement('iframe');
  iframe.src = streamUrl;
  iframe.allow = 'autoplay; fullscreen';
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('scrolling', 'no');
  wrap.innerHTML = '';
  wrap.appendChild(iframe);
  if (badge) { badge.className = 'cam-badge live'; badge.textContent = '● LIVE (RTC)'; }
}

function mountGo2rtcNativeVideo(wrap, host, streamName, fallbackUrl, badge) {
  if (go2rtcNativeWebrtcBlocked || typeof RTCPeerConnection === 'undefined' || !host || !streamName) {
    mountCamIframe(wrap, fallbackUrl, badge);
    return;
  }
  clearCamWrapTimer(wrap);
  clearCamWrapPeer(wrap);
  const pc = new RTCPeerConnection({ iceServers: [] });
  const abortCtrl = new AbortController();
  const video = document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  video.muted = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  wrap.innerHTML = '';
  wrap.appendChild(video);
  if (badge) { badge.className = 'cam-badge live'; badge.textContent = '● LIVE (RTC)'; }

  const fallback = (blockNative) => {
    if (abortCtrl.signal.aborted || !wrap.isConnected) return;
    if (blockNative) go2rtcNativeWebrtcBlocked = true;
    clearCamWrapPeer(wrap);
    mountCamIframe(wrap, fallbackUrl, badge);
  };

  const timer = setTimeout(() => fallback(false), 4500);
  const peerState = { pc, abortCtrl, timer };
  camWrapPeers.set(wrap, peerState);

  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.addTransceiver('audio', { direction: 'recvonly' });
  pc.ontrack = (ev) => {
    if (abortCtrl.signal.aborted || !wrap.isConnected) return;
    if (ev.streams && ev.streams[0] && video.srcObject !== ev.streams[0]) {
      video.srcObject = ev.streams[0];
      video.play().catch(() => {});
    }
    if (peerState.timer) { clearTimeout(peerState.timer); peerState.timer = null; }
  };

  (async () => {
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (pc.iceGatheringState !== 'complete') {
        await new Promise((resolve) => {
          const done = () => {
            clearTimeout(gatherTimer);
            pc.removeEventListener('icegatheringstatechange', onState);
            resolve();
          };
          const onState = () => { if (pc.iceGatheringState === 'complete') done(); };
          const gatherTimer = setTimeout(done, 600);
          pc.addEventListener('icegatheringstatechange', onState);
        });
      }
      if (abortCtrl.signal.aborted || !wrap.isConnected) return;
      const res = await fetch(`${host}/api/webrtc?src=${encodeURIComponent(streamName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/sdp' },
        body: pc.localDescription ? pc.localDescription.sdp : offer.sdp,
        signal: abortCtrl.signal
      });
      if (!res.ok) {
        fallback(res.status === 403 || res.status === 404);
        return;
      }
      const answerSdp = await res.text();
      if (abortCtrl.signal.aborted || !wrap.isConnected) return;
      await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
    } catch (err) {
      if (abortCtrl.signal.aborted || !wrap.isConnected) return;
      fallback(err && (err.name === 'TypeError' || err.name === 'SecurityError'));
    }
  })();
}

function teardownCamObserver() {
  if (camObserver) {
    camObserver.disconnect();
    camObserver = null;
  }
  document.querySelectorAll('.cam-wrap').forEach(clearCamWrapMedia);
}

function initCamObserver() {
  teardownCamObserver();
  const rootEl = document.querySelector('.main');
  camObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const wrap = entry.target;
      const streamUrl = wrap.dataset.src;
      const camEntity = wrap.dataset.entity;
      const badge = wrap.closest('.cam-card')?.querySelector('.cam-badge');

      if (entry.isIntersecting) {
        if (streamUrl && canUseGo2rtc()) {
          if (!wrap.querySelector('iframe, video')) {
            const host = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
            mountGo2rtcNativeVideo(wrap, host, wrap.dataset.stream || '', streamUrl, badge);
          }
        } else if (camEntity) {
          if (!wrap.querySelector('img')) {
            clearCamWrapTimer(wrap);
            const img = document.createElement('img');
            img.alt = '';
            wrap.innerHTML = '';
            wrap.appendChild(img);
            const fallbackPoll = () => {
              clearCamWrapTimer(wrap);
              img.onerror = null;
              const t = startSnapshotPolling(img, camEntity, 1800);
              camCardTimers.set(wrap, t);
            };
            const u = camUrl(camEntity, true);
            if (u) {
              img.onerror = fallbackPoll;
              img.src = u;
            } else {
              fallbackPoll();
            }
            if (badge) { badge.className = 'cam-badge live'; badge.textContent = '● LIVE (HA)'; }
          }
        } else {
          wrap.innerHTML = `<div class="cam-placeholder">${ic('camera', 26)}<span>${t('cam.unavailable')}</span></div>`;
          if (badge) { badge.className = 'cam-badge standby'; badge.textContent = 'OFFLINE'; }
        }
      } else {
        clearCamWrapMedia(wrap);
        wrap.innerHTML = `<div class="cam-placeholder">${ic('camera', 26)}<span>${t('cam.paused')}</span></div>`;
        if (badge) { badge.className = 'cam-badge standby'; badge.textContent = 'STANDBY'; }
      }
    });
  }, { root: rootEl, threshold: 0.15 });
  document.querySelectorAll('.cam-wrap').forEach(el => camObserver.observe(el));
}

function kamerasView() {
  const useGo2 = canUseGo2rtc();
  const host = String(CONFIG.go2rtcHost || '').trim().replace(/\/+$/, '');
  const modeLabel = useGo2 ? tr('go2rtc (Lokales Netzwerk)', 'go2rtc (Local Network)') : 'Home Assistant Proxy (Companion App / Remote)';
  const colsRaw = String(CONFIG.camCols || 'auto');
  const parsed = parseColsMode(colsRaw, 'auto', 2);
  const colCls = parsed.mode === 'cols' ? 'cols-custom' : '';
  const colStyle = parsed.mode === 'cols' ? `style="--custom-cols:${parsed.cols}"` : '';

  const visibleCams = (CONFIG.webrtcCameras || []).map((c, i) => ({ c, i })).filter(({ c }) => c && (c.show !== false || ui.editMode));
  const cards = visibleCams.map(({ c, i }) => {
    const resolvedStream = resolveGo2rtcStream(c.stream, c.entity);
    const resolvedEntity = resolveCamEntity(resolvedStream || c.stream, c.entity);
    const srcUrl = (useGo2 && host && resolvedStream)
      ? `${host}/stream.html?src=${encodeURIComponent(resolvedStream)}&mode=webrtc`
      : '';
    const camName = c.name || tr('Kamera', 'Camera');
    const qeBar = ui.editMode ? `<div class="qe-bar">
      <span class="qe-title">📹 ${esc(camName)}</span>
      <div class="qe-btns">
        <button class="qe-btn" data-act="qeCamMove" data-i="${i}" data-dir="-1" title="${t('qe.move_up')}">↑</button>
        <button class="qe-btn" data-act="qeCamMove" data-i="${i}" data-dir="1" title="${t('qe.move_down')}">↓</button>
        <button class="qe-btn ${c.show === false ? 'off' : ''}" data-act="qeCamVis" data-i="${i}">${c.show === false ? '🙈 ' + t('qe.card_hidden') : '👁️ ' + t('qe.card_visible')}</button>
        <button class="qe-btn" data-act="cfgOpenTab" data-tab="sec" title="${t('qe.open_config')}">⚙️</button>
      </div>
    </div>` : '';
    return `<div class="qe-wrap ${c.show === false ? 'qe-hidden' : ''}">${qeBar}<section class="cam-card" style="cursor:pointer" data-act="camCardBig" data-webrtc="${esc(resolvedStream)}" data-cam="${esc(resolvedEntity)}" data-title="${esc(camName)}">
      <div class="cam-hdr">
        <span>${esc(c.name)}</span>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="cam-badge standby">STANDBY</span>
          <button type="button" class="expand" data-act="camCardBig" data-webrtc="${esc(resolvedStream)}" data-cam="${esc(resolvedEntity)}" data-title="${esc(camName)}" title="${t('cam.fullscreen')}">${ic('expand', 14)} ${t('cam.fullscreen')}</button>
        </div>
      </div>
      <div class="cam-wrap" data-src="${esc(srcUrl)}" data-stream="${esc(resolvedStream)}" data-entity="${esc(resolvedEntity)}">
        <div class="cam-placeholder">${ic('camera', 26)}<span>${t('cam.connecting')}</span></div>
      </div>
    </section></div>`;
  }).join('');

  const topToolbar = ui.editMode ? `<div class="qe-page-bar">
    <span>📐 <b>${tr('Kamera-Spalten:', 'Camera Columns:')}</b></span>
    <button class="chip ${parsed.mode === 'auto' ? 'on' : ''}" data-act="qeSetCamCols" data-cols="auto">${tr('Automatisch', 'Automatic')}</button>
    ${[1, 2, 3, 4].map(n => `<button class="chip ${parsed.mode === 'cols' && parsed.cols === n ? 'on' : ''}" data-act="qeSetCamCols" data-cols="${n}">${n} ${n === 1 ? tr('Spalte', 'Column') : tr('Spalten', 'Columns')}</button>`).join('')}
    <label class="qe-col-custom"><span>${tr('Frei:', 'Custom:')}</span><input type="number" min="1" max="12" class="qe-col-input" data-act="qeCamColsInput" value="${parsed.mode === 'cols' ? parsed.cols : ''}" placeholder="1-12"><span>${tr('Sp.', 'Col.')}</span></label>
  </div>` : '';

  return `<div class="ktop" style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
    <div>
      <div class="hi">${t('sec.title')}</div>
      <div class="name">${t('cam.title')}</div>
      <div class="greet">${tr('Aktiver Modus:', 'Active mode:')} <strong style="color:var(--acc2)">${esc(modeLabel)}</strong> · ${tr('Antippen einer Kamera öffnet Vollbild.', 'Tap a camera to open fullscreen.')}</div>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      <button class="pill ${go2rtcState.modeOverride === 'auto' ? 'on' : ''}" data-act="camMode" data-mode="auto">⚡ Auto (LAN / App)</button>
      <button class="pill ${go2rtcState.modeOverride === 'ha' ? 'on' : ''}" data-act="camMode" data-mode="ha">🌐 ${tr('Immer HA-Stream', 'Always HA Stream')}</button>
      ${CONFIG.go2rtcHost ? `<button class="pill ${go2rtcState.modeOverride === 'go2rtc' ? 'on' : ''}" data-act="camMode" data-mode="go2rtc">🏠 ${tr('Immer go2rtc', 'Always go2rtc')}</button>` : ''}
    </div>
  </div>
  ${topToolbar}
  <div class="cam-grid ${colCls}" ${colStyle}>${cards || `<div class="mut">${tr('Keine Kameras konfiguriert.', 'No cameras configured.')}</div>`}</div>`;
}
