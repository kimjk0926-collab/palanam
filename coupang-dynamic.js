/* 팔아남 — 쿠팡 파트너스 공식 다이나믹 배너 (id=1074569 · trackingCode=AF1566073)
   - 공식 엔진 https://ads-partners.coupang.com/g.js 를 불러 window.PartnersCoupang.G 로
     고객 관심 기반 추천 carousel(680×140) 위젯을 렌더링한다.
   - 파라미터는 티스토리 공개 페이지(kimjk0926.tistory.com)에 삽입된 공식 위젯 코드에서
     확인한 값 그대로 사용한다(추측 금지):
       id: 1074569, template: 'carousel', trackingCode: 'AF1566073',
       width: String(dynW) — 컨테이너 폭에 맞춘 300~680, height: '140', tsource: '',
       container: 슬롯 요소, onDisplayed, onClicked
   - 슬롯([data-coupang-dynamic])은 광고가 실제로 표시(onDisplayed 또는 iframe 생성)되기
     전까지 hidden 상태로 두어, 광고 차단·오프라인일 때 빈 공간이 남지 않게 한다.
   - 위젯 iframe이 컨테이너보다 넓으면 transform: scale()로 줄여 360px 모바일에서도
     페이지 가로 넘침이 0px가 되게 한다.
   - JS가 꺼져 있으면 슬롯은 hidden 그대로 남는다(이미지 배너 6종·랜덤 로테이션은
     ad-rotate.js가 그대로 처리하고 계산기 기능에는 영향이 없다). */
(function (root) {
  'use strict';

  var COUPANG_DYNAMIC = {
    id: 1074569,
    template: 'carousel',
    trackingCode: 'AF1566073',
    height: 140,
    maxWidth: 680,
    minWidth: 300,
    tsource: '',
    scriptUrl: 'https://ads-partners.coupang.com/g.js',
    slotSelector: '[data-coupang-dynamic]',
    containerSelector: '[data-coupang-dynamic-container]'
  };

  // 컨테이너 폭에 맞춘 위젯 폭(300~680). 폭을 잴 수 없으면 뷰포트 폭에서 좌우 여백 28px를 뺀다.
  function computeWidth(containerWidth, viewportWidth) {
    var cw = Math.floor(Number(containerWidth) || 0);
    if (!cw && viewportWidth) cw = Math.max(0, Math.floor(Number(viewportWidth) || 0) - 28);
    if (!cw) cw = COUPANG_DYNAMIC.maxWidth;
    if (cw < COUPANG_DYNAMIC.minWidth) return COUPANG_DYNAMIC.minWidth;
    if (cw > COUPANG_DYNAMIC.maxWidth) return COUPANG_DYNAMIC.maxWidth;
    return cw;
  }

  function track(ev, payload) {
    try {
      root.__palnamDynEvents = root.__palnamDynEvents || [];
      root.__palnamDynEvents.push({ event: ev, payload: payload, ts: Date.now() });
    } catch (e) { /* 이벤트 기록 실패는 무시 */ }
  }

  // 위젯 iframe이 컨테이너보다 넓으면 비율을 유지한 채 줄여 가로 넘침을 막는다. 줄인 배율을 반환.
  function fitIframe(wrapEl, containerEl) {
    if (!containerEl || typeof containerEl.querySelector !== 'function') return 0;
    var ifr = containerEl.querySelector('iframe');
    if (!ifr) return 0;
    var cw = Math.floor(Number(containerEl.clientWidth) || (wrapEl ? Number(wrapEl.clientWidth) : 0) || 0);
    var iw = parseInt(ifr.getAttribute('width') || String(COUPANG_DYNAMIC.maxWidth), 10) || COUPANG_DYNAMIC.maxWidth;
    var ih = parseInt(ifr.getAttribute('height') || String(COUPANG_DYNAMIC.height), 10) || COUPANG_DYNAMIC.height;
    if (!ifr.style) return 0;
    if (cw > 0 && iw > cw) {
      var scale = cw / iw;
      containerEl.style.width = cw + 'px';
      containerEl.style.height = Math.ceil(ih * scale) + 'px';
      containerEl.style.overflow = 'hidden';
      ifr.style.transformOrigin = 'top left';
      ifr.style.transform = 'scale(' + scale.toFixed(4) + ')';
      ifr.style.display = 'block';
      return scale;
    }
    containerEl.style.height = ih + 'px';
    ifr.style.transform = '';
    return 1;
  }

  // 공식 위젯(PartnersCoupang.G)에 넘기는 설정을 그대로 만든다.
  function buildConfig(containerEl, wrapEl, opts) {
    opts = opts || {};
    var dynW = computeWidth(opts.containerWidth, opts.viewportWidth);
    var slotName = (wrapEl && typeof wrapEl.getAttribute === 'function' && wrapEl.getAttribute('data-coupang-dynamic-slot')) || 'dynamic';
    var cfg = {
      id: COUPANG_DYNAMIC.id,
      template: COUPANG_DYNAMIC.template,
      trackingCode: COUPANG_DYNAMIC.trackingCode,
      width: String(dynW),
      height: String(COUPANG_DYNAMIC.height),
      tsource: COUPANG_DYNAMIC.tsource,
      container: containerEl,
      onDisplayed: function () {
        if (wrapEl && typeof wrapEl.setAttribute === 'function') wrapEl.setAttribute('data-ad-state', 'displayed');
        fitIframe(wrapEl, containerEl);
        if (typeof opts.onFit === 'function') opts.onFit(dynW);
        track('coupang_dynamic_ad_impression', { ad_id: String(COUPANG_DYNAMIC.id), ad_slot: slotName, width: dynW });
      },
      onClicked: function () {
        if (wrapEl && typeof wrapEl.setAttribute === 'function') wrapEl.setAttribute('data-ad-clicked', '1');
        track('coupang_dynamic_ad_click', { ad_id: String(COUPANG_DYNAMIC.id), ad_slot: slotName, width: dynW });
      }
    };
    return cfg;
  }

  // 슬롯 1개를 공식 위젯으로 렌더링한다. 이미 마운트됐거나 공식 엔진이 없으면 null.
  function mountWrap(wrapEl, opts) {
    opts = opts || {};
    if (!wrapEl || typeof wrapEl.getAttribute !== 'function') return null;
    if (wrapEl.getAttribute('data-ad-mounted') === '1') return null;
    var containerEl = opts.containerEl || (typeof wrapEl.querySelector === 'function' ? wrapEl.querySelector(COUPANG_DYNAMIC.containerSelector) : null);
    if (!containerEl) return null;
    var ns = opts.partners || root.PartnersCoupang;
    if (!ns || typeof ns.G !== 'function') return null;

    // 광고가 없을 때 빈 상자를 남기지 않도록, 표시 전에는 hidden이다가 마운트 직후 폭을 재도록 잠깐 보이게 한다.
    wrapEl.hidden = false;
    if (typeof wrapEl.removeAttribute === 'function') wrapEl.removeAttribute('hidden');
    if (typeof wrapEl.setAttribute === 'function') {
      wrapEl.setAttribute('data-ad-mounted', '1');
      wrapEl.setAttribute('data-ad-state', 'loading');
    }
    var cw = Number(containerEl.clientWidth) || Number(wrapEl.clientWidth) || 0;
    var cfg = buildConfig(containerEl, wrapEl, {
      containerWidth: cw,
      viewportWidth: opts.viewportWidth || Number(root.innerWidth) || 0,
      onFit: opts.onFit
    });
    try {
      new ns.G(cfg);
    } catch (e) {
      wrapEl.hidden = true;
      if (typeof wrapEl.setAttribute === 'function') {
        wrapEl.setAttribute('hidden', '');
        wrapEl.setAttribute('data-ad-state', 'error');
      }
      return null;
    }

    function fit() { fitIframe(wrapEl, containerEl); }
    if (opts.autoTimers !== false && typeof setTimeout === 'function') {
      setTimeout(fit, 400);
      setTimeout(fit, 1200);
      setTimeout(fit, 2500);
      if (typeof root.addEventListener === 'function') root.addEventListener('resize', fit);
      var waited = 0;
      var iv = setInterval(function () {
        waited += 500;
        var hasFrame = typeof containerEl.querySelector === 'function' && !!containerEl.querySelector('iframe');
        if (wrapEl.getAttribute('data-ad-state') === 'displayed' || hasFrame) {
          clearInterval(iv);
          if (typeof wrapEl.setAttribute === 'function') wrapEl.setAttribute('data-ad-state', 'displayed');
          fit();
        } else if (waited >= 8000) {
          clearInterval(iv);
          wrapEl.hidden = true;
          if (typeof wrapEl.setAttribute === 'function') {
            wrapEl.setAttribute('hidden', '');
            wrapEl.setAttribute('data-ad-state', 'empty');
          }
        }
      }, 500);
    }
    return cfg;
  }

  function ensureScript(doc, cb) {
    if (root.PartnersCoupang && typeof root.PartnersCoupang.G === 'function') { cb(true); return; }
    if (!doc || typeof doc.createElement !== 'function') { cb(false); return; }
    var existing = typeof doc.querySelector === 'function' ? doc.querySelector('script[data-coupang-g-js]') : null;
    if (existing) {
      if (existing.getAttribute && existing.getAttribute('data-loaded') === '1') { cb(true); return; }
      if (typeof existing.addEventListener === 'function') {
        existing.addEventListener('load', function () { cb(true); });
        existing.addEventListener('error', function () { cb(false); });
      }
      return;
    }
    var s = doc.createElement('script');
    s.src = COUPANG_DYNAMIC.scriptUrl;
    s.async = true;
    if (typeof s.setAttribute === 'function') s.setAttribute('data-coupang-g-js', '');
    s.addEventListener('load', function () { if (typeof s.setAttribute === 'function') s.setAttribute('data-loaded', '1'); cb(true); });
    s.addEventListener('error', function () { cb(false); });
    var host = doc.head || doc.body || doc.documentElement;
    if (host && typeof host.appendChild === 'function') host.appendChild(s);
  }

  function mountAll(doc, opts) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return [];
    var wraps = doc.querySelectorAll(COUPANG_DYNAMIC.slotSelector);
    var configs = [];
    for (var i = 0; i < wraps.length; i++) {
      var cfg = mountWrap(wraps[i], opts);
      if (cfg) configs.push(cfg);
    }
    return configs;
  }

  function init(doc, win) {
    var d = doc || (typeof document !== 'undefined' ? document : null);
    var w = win || (typeof window !== 'undefined' ? window : null);
    if (!d) return [];
    var opts = { viewportWidth: w && w.innerWidth ? w.innerWidth : 0 };
    if (root.PartnersCoupang && typeof root.PartnersCoupang.G === 'function') {
      return mountAll(d, opts);
    }
    var done = false;
    function tryMount(scriptOk) {
      if (done) return;
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        if (root.PartnersCoupang && typeof root.PartnersCoupang.G === 'function') {
          done = true;
          clearInterval(iv);
          mountAll(d, opts);
        } else if (tries >= 50 || (!scriptOk && tries >= 1)) {
          done = true;
          clearInterval(iv);
        }
      }, 200);
    }
    ensureScript(d, tryMount);
    return [];
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { init(); });
    } else {
      init();
    }
  }

  root.PalnamDyn = {
    COUPANG_DYNAMIC: COUPANG_DYNAMIC,
    computeWidth: computeWidth,
    buildConfig: buildConfig,
    fitIframe: fitIframe,
    mountWrap: mountWrap,
    mountAll: mountAll,
    ensureScript: ensureScript,
    init: init
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
