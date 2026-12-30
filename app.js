/* 팔아남 — 화면 조작 (app.js)
   모든 계산은 core.js(JunggoCore)로 위임하고, 여기서는 DOM만 다룹니다. */
(function () {
  'use strict';

  var C = window.JunggoCore;
  if (!C) return;

  var STORE = {
    inputs: 'palnam.calc.v1',
    history: 'palnam.history.v1',
    memos: 'palnam.memos.v1',
    keyword: 'palnam.keyword.v1'
  };

  var DEFAULTS = {
    platformId: 'daangn',
    salePrice: '',
    purchaseCost: '',
    buyerShipping: '0',
    sellerShipping: '3000',
    packagingCost: '1000',
    otherCost: '0',
    feeRate: '0',
    flatFee: '0',
    feeOnShipping: false,
    targetProfit: '30000'
  };

  var NUM_FIELDS = ['salePrice', 'purchaseCost', 'feeRate', 'flatFee', 'buyerShipping', 'sellerShipping', 'packagingCost', 'otherCost', 'targetProfit'];
  var EMPTY_TEXT = '판매가와 매입가를 입력하면\n실마진이 바로 계산됩니다.';

  var state = {
    inputs: null,
    memos: [],
    history: [],
    lastCalc: null,
    lastLinks: []
  };
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      var val = JSON.parse(raw);
      return val === null || val === undefined ? fallback : val;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* 저장 공간이 막혀도 계산은 그대로 동작 */ }
  }

  function formatDate(ts) {
    try {
      var d = new Date(ts);
      var mm = String(d.getMonth() + 1).padStart(2, '0');
      var dd = String(d.getDate()).padStart(2, '0');
      var hh = String(d.getHours()).padStart(2, '0');
      var mi = String(d.getMinutes()).padStart(2, '0');
      return mm + '/' + dd + ' ' + hh + ':' + mi;
    } catch (e) {
      return '';
    }
  }

  function makeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function showToast(message) {
    var el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.hidden = true; }, 2000);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  /* ────────── 계산기 ────────── */

  function getPlatformId() {
    var radios = document.querySelectorAll('input[name="platform"]');
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].checked) return radios[i].value;
    }
    return 'daangn';
  }

  function setPlatformRadio(id) {
    var input = $('pf-' + id) || $('pf-daangn');
    if (input) input.checked = true;
  }

  function applyPlatformPreset(id) {
    var p = C.getPlatform(id);
    $('feeRate').value = String(p.feeRate);
    $('flatFee').value = String(p.flatFee);
    $('feeOnShipping').checked = !!p.feeOnShipping;
  }

  function updatePlatformNote(id) {
    $('platformNote').textContent = C.getPlatform(id).note;
  }

  function collectInputs() {
    var targetProfit = $('targetProfit').value;
    if (isNaN(C.parseNumber(targetProfit))) targetProfit = '0';
    return {
      platformId: getPlatformId(),
      salePrice: $('salePrice').value,
      purchaseCost: $('purchaseCost').value,
      feeRate: $('feeRate').value,
      flatFee: $('flatFee').value,
      buyerShipping: $('buyerShipping').value,
      sellerShipping: $('sellerShipping').value,
      packagingCost: $('packagingCost').value,
      otherCost: $('otherCost').value,
      feeOnShipping: $('feeOnShipping').checked,
      targetProfit: targetProfit
    };
  }

  function clearErrors() {
    for (var i = 0; i < NUM_FIELDS.length; i++) {
      var f = NUM_FIELDS[i];
      var errEl = $(f + 'Err');
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
      var inputEl = $(f);
      if (inputEl) inputEl.classList.remove('invalid');
    }
  }

  function showErrors(errors) {
    for (var i = 0; i < errors.length; i++) {
      var e = errors[i];
      var errEl = $(e.field + 'Err');
      if (errEl) { errEl.hidden = false; errEl.textContent = e.message; }
      var inputEl = $(e.field);
      if (inputEl) inputEl.classList.add('invalid');
    }
  }

  function setEmptyResult(text) {
    $('resultEmpty').textContent = text;
    $('resultEmpty').hidden = false;
    $('resultBody').hidden = true;
    var bars = $('costBars');
    if (bars) bars.hidden = true;
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  /* 비용·수익 구성 비율 바 (순수 CSS, DOM API로만 생성) */
  function renderBars(res) {
    var box = $('costBars');
    if (!box) return;
    clearChildren(box);
    var segs = C.costSegments(res);
    if (!segs.length) { box.hidden = true; return; }
    box.hidden = false;

    var title = document.createElement('p');
    title.className = 'bars-title';
    title.textContent = '구성 비율';
    box.appendChild(title);

    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      var row = document.createElement('div');
      row.className = 'bar-row';
      row.setAttribute('data-seg', seg.id);

      var label = document.createElement('span');
      label.className = 'bar-label';
      label.textContent = seg.label;

      var track = document.createElement('span');
      track.className = 'bar-track';
      var fill = document.createElement('span');
      fill.className = 'bar-fill ' + seg.cls;
      fill.style.width = Math.max(0, Math.min(100, seg.pct)).toFixed(1) + '%';
      track.appendChild(fill);

      var val = document.createElement('span');
      val.className = 'bar-value';
      val.textContent = C.formatWon(seg.value);

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(val);
      box.appendChild(row);
    }
  }

  function popValue(el) {
    if (!el || !el.classList) return;
    el.classList.remove('is-pop');
    el.classList.add('is-pop');
    window.setTimeout(function () { el.classList.remove('is-pop'); }, 320);
  }

  function renderResult(res) {
    var inp = res.input;
    $('resultEmpty').hidden = true;
    $('resultBody').hidden = false;

    var net = res.netProfit;
    $('netProfit').textContent = (net > 0 ? '+' : '') + C.formatWon(net);
    var box = $('netBox');
    if (net < 0) box.classList.add('is-loss'); else box.classList.remove('is-loss');
    popValue($('netProfit'));

    $('marginRate').textContent = res.marginRate === null ? '—' : C.formatPercent(res.marginRate);
    $('roi').textContent = res.roi === null ? '—' : C.formatPercent(res.roi);
    if ($('netBadge')) $('netBadge').textContent = inp.platformName + ' 수수료 ' + inp.feeRate + '%';

    $('bdRevenue').textContent = C.formatWon(res.totalRevenue);
    $('bdFee').textContent = C.formatWon(res.fee.total);
    $('bdPurchase').textContent = C.formatWon(inp.purchaseCost);
    $('bdShipping').textContent = C.formatWon(inp.sellerShipping);
    $('bdPackaging').textContent = C.formatWon(inp.packagingCost);
    $('bdOther').textContent = C.formatWon(inp.otherCost);
    $('bdCost').textContent = C.formatWon(res.totalCost);

    var feeDetail;
    if (res.fee.waived) {
      feeDetail = inp.feeFreeUnder.toLocaleString('ko-KR') + '원 이하 — 수수료 면제';
    } else {
      feeDetail = inp.feeRate + '%' + (inp.feeOnShipping ? ' × (판매가+배송비)' : ' × 판매가') + (inp.flatFee > 0 ? ' + 정액 ' + C.formatWon(inp.flatFee) : '');
    }
    $('feeDetail').textContent = feeDetail;

    $('breakEven').textContent = res.breakEvenPrice === null ? '—' : C.formatWon(res.breakEvenPrice);
    $('targetPrice').textContent = res.targetPrice === null ? '—' : C.formatWon(res.targetPrice);

    renderBars(res);
  }

  function updateCalc() {
    clearErrors();
    var raw = collectInputs();
    var res = C.calcMargin(raw);

    if (!res.ok) {
      showErrors(res.errors);
      state.lastCalc = null;
      setEmptyResult('입력값을 확인해 주세요.');
      return;
    }

    var inp = res.input;
    var hasAny = inp.salePrice > 0 || inp.purchaseCost > 0;
    if (!hasAny) {
      state.lastCalc = null;
      setEmptyResult(EMPTY_TEXT);
      return;
    }

    state.lastCalc = res;
    renderResult(res);
  }

  function persistInputs() {
    state.inputs = collectInputs();
    writeJSON(STORE.inputs, state.inputs);
  }

  function restoreInputs(inputs) {
    var data = {};
    var keys = Object.keys(DEFAULTS);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      data[k] = inputs && inputs[k] !== undefined && inputs[k] !== null ? inputs[k] : DEFAULTS[k];
    }
    setPlatformRadio(data.platformId);
    updatePlatformNote(data.platformId);
    $('salePrice').value = data.salePrice;
    $('purchaseCost').value = data.purchaseCost;
    $('feeRate').value = data.feeRate;
    $('flatFee').value = data.flatFee;
    $('buyerShipping').value = data.buyerShipping;
    $('sellerShipping').value = data.sellerShipping;
    $('packagingCost').value = data.packagingCost;
    $('otherCost').value = data.otherCost;
    $('feeOnShipping').checked = !!data.feeOnShipping;
    $('targetProfit').value = data.targetProfit;
    updateCalc();
  }

  function resetCalc() {
    restoreInputs(DEFAULTS);
    updatePlatformNote('daangn');
    persistInputs();
    showToast('입력을 초기화했어요');
  }

  /* ────────── 최근 계산 ────────── */

  function renderHistory() {
    var list = $('historyList');
    while (list.firstChild) list.removeChild(list.firstChild);

    var items = state.history || [];
    $('historyEmpty').hidden = items.length > 0;
    $('clearHistory').hidden = items.length === 0;

    for (var i = 0; i < items.length; i++) {
      (function (item) {
        var li = document.createElement('li');
        li.className = 'history-item';

        var main = document.createElement('div');
        main.className = 'history-main';

        var profit = document.createElement('span');
        profit.className = 'history-profit ' + (item.netProfit < 0 ? 'is-loss' : 'is-gain');
        profit.textContent = (item.netProfit > 0 ? '+' : '') + C.formatWon(item.netProfit) +
          (item.marginRate === null ? '' : ' · ' + C.formatPercent(item.marginRate));

        var sub = document.createElement('span');
        sub.className = 'history-sub';
        sub.textContent = item.platformName + ' · 판매 ' + C.formatWon(item.salePrice) + ' · 매입 ' + C.formatWon(item.purchaseCost) + ' · ' + formatDate(item.ts);

        main.appendChild(profit);
        main.appendChild(sub);

        var actions = document.createElement('div');
        actions.className = 'history-actions';

        var loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'btn-icon';
        loadBtn.setAttribute('data-action', 'load-history');
        loadBtn.setAttribute('data-id', item.id);
        loadBtn.textContent = '불러오기';

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-icon';
        delBtn.setAttribute('data-action', 'delete-history');
        delBtn.setAttribute('data-id', item.id);
        delBtn.textContent = '삭제';

        actions.appendChild(loadBtn);
        actions.appendChild(delBtn);

        li.appendChild(main);
        li.appendChild(actions);
        list.appendChild(li);
      })(items[i]);
    }
  }

  function saveHistory() {
    if (!state.lastCalc || !state.lastCalc.ok) {
      showToast('계산 결과가 있을 때 저장할 수 있어요');
      return;
    }
    var res = state.lastCalc;
    var inp = res.input;
    state.history.unshift({
      id: makeId(),
      ts: Date.now(),
      platformId: inp.platformId,
      platformName: inp.platformName,
      salePrice: inp.salePrice,
      purchaseCost: inp.purchaseCost,
      netProfit: res.netProfit,
      marginRate: res.marginRate,
      inputs: collectInputs()
    });
    if (state.history.length > 20) state.history = state.history.slice(0, 20);
    writeJSON(STORE.history, state.history);
    renderHistory();
    showToast('계산을 저장했어요 (최대 20개)');
  }

  function findById(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  /* ────────── 시세 메모 ────────── */

  function renderMemos() {
    var list = $('memoList');
    while (list.firstChild) list.removeChild(list.firstChild);

    var memos = state.memos || [];
    $('memoEmpty').hidden = memos.length > 0;
    $('clearMemos').hidden = memos.length === 0;

    for (var i = 0; i < memos.length; i++) {
      (function (memo) {
        var li = document.createElement('li');
        li.className = 'memo-item';

        var main = document.createElement('div');
        main.className = 'memo-main';

        var price = document.createElement('span');
        price.className = 'memo-price';
        price.textContent = C.formatWon(memo.price);

        var sub = document.createElement('span');
        sub.className = 'memo-sub';
        var parts = [];
        if (memo.keyword) parts.push(memo.keyword);
        if (memo.note) parts.push(memo.note);
        parts.push(formatDate(memo.ts));
        sub.textContent = parts.join(' · ');

        main.appendChild(price);
        main.appendChild(sub);

        var actions = document.createElement('div');
        actions.className = 'memo-actions';

        var useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'btn-icon';
        useBtn.setAttribute('data-action', 'use-memo');
        useBtn.setAttribute('data-id', memo.id);
        useBtn.textContent = '판매가로';

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-icon';
        delBtn.setAttribute('data-action', 'delete-memo');
        delBtn.setAttribute('data-id', memo.id);
        delBtn.textContent = '삭제';

        actions.appendChild(useBtn);
        actions.appendChild(delBtn);

        li.appendChild(main);
        li.appendChild(actions);
        list.appendChild(li);
      })(memos[i]);
    }

    var stats = C.analyzePrices(memos.map(function (m) { return m.price; }));
    var statsBox = $('memoStats');
    if (!stats) {
      statsBox.hidden = true;
      return;
    }
    statsBox.hidden = false;
    $('statMin').textContent = C.formatWon(stats.min);
    $('statMedian').textContent = C.formatWon(stats.medianRounded);
    $('statAvg').textContent = C.formatWon(Math.round(stats.avg / 1000) * 1000);
    $('statMax').textContent = C.formatWon(stats.max);
  }

  function addMemoFromForm(ev) {
    if (ev) ev.preventDefault();
    var errEl = $('memoError');
    errEl.hidden = true;
    errEl.textContent = '';

    var price = C.parseNumber($('memoPrice').value);
    if (isNaN(price) || price <= 0) {
      errEl.hidden = false;
      errEl.textContent = '본 가격을 0보다 큰 숫자로 입력해 주세요.';
      $('memoPrice').classList.add('invalid');
      return;
    }
    $('memoPrice').classList.remove('invalid');

    var keyword = $('memoKeyword').value.trim();
    var note = $('memoNote').value.trim();
    state.memos.unshift({
      id: makeId(),
      ts: Date.now(),
      keyword: keyword,
      price: price,
      note: note
    });
    if (state.memos.length > 50) state.memos = state.memos.slice(0, 50);
    writeJSON(STORE.memos, state.memos);
    $('memoPrice').value = '';
    $('memoNote').value = '';
    renderMemos();
    showToast('시세 메모를 추가했어요');
  }

  /* ────────── 멀티 검색 ────────── */

  function renderLinks(links) {
    var list = $('linkList');
    while (list.firstChild) list.removeChild(list.firstChild);

    for (var i = 0; i < links.length; i++) {
      (function (link) {
        var li = document.createElement('li');
        li.className = 'link-item';

        var info = document.createElement('div');
        info.className = 'link-info';

        var name = document.createElement('strong');
        name.textContent = link.name;

        var hint = document.createElement('span');
        hint.className = 'link-hint';
        hint.textContent = link.hint;

        var url = document.createElement('code');
        url.className = 'link-url';
        url.textContent = link.url;

        info.appendChild(name);
        info.appendChild(hint);
        info.appendChild(url);

        var actions = document.createElement('div');
        actions.className = 'link-actions';

        var open = document.createElement('a');
        open.className = 'btn btn-primary btn-sm';
        open.href = link.url;
        open.target = '_blank';
        open.rel = 'noopener noreferrer';
        open.textContent = '열기';

        var copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-ghost btn-sm';
        copyBtn.setAttribute('data-action', 'copy-link');
        copyBtn.setAttribute('data-url', link.url);
        copyBtn.textContent = '복사';

        actions.appendChild(open);
        actions.appendChild(copyBtn);

        li.appendChild(info);
        li.appendChild(actions);
        list.appendChild(li);
      })(links[i]);
    }
  }

  function buildLinks() {
    var kw = $('keyword').value;
    var links = C.buildSearchLinks(kw);
    state.lastLinks = links;
    writeJSON(STORE.keyword, kw.trim());

    if (!links.length) {
      $('linkResults').hidden = true;
      $('linkEmpty').hidden = false;
      $('linkEmpty').textContent = '키워드를 입력해 주세요.';
      return;
    }
    $('linkEmpty').hidden = true;
    $('linkResults').hidden = false;
    $('linkEmpty').textContent = '키워드를 입력하면 3개 사이트 링크가 여기에 만들어집니다.';
    renderLinks(links);
  }

  /* ────────── 이벤트 연결 ────────── */

  function bindEvents() {
    $('calcForm').addEventListener('submit', function (ev) { ev.preventDefault(); });

    var inputs = $('calcForm').querySelectorAll('input');
    for (var i = 0; i < inputs.length; i++) {
      var el = inputs[i];
      if (el.type === 'radio') {
        el.addEventListener('change', function () {
          var id = getPlatformId();
          applyPlatformPreset(id);
          updatePlatformNote(id);
          updateCalc();
          persistInputs();
        });
      } else if (el.type === 'checkbox') {
        el.addEventListener('change', function () { updateCalc(); persistInputs(); });
      } else {
        el.addEventListener('input', function () { updateCalc(); persistInputs(); });
      }
    }

    var targetEl = $('targetProfit');
    if (targetEl) {
      targetEl.addEventListener('input', function () { updateCalc(); persistInputs(); });
    }

    $('resetCalc').addEventListener('click', resetCalc);

    $('copyResult').addEventListener('click', function () {
      if (!state.lastCalc || !state.lastCalc.ok) { showToast('복사할 결과가 없어요'); return; }
      copyText(C.summaryText(state.lastCalc)).then(function (ok) {
        showToast(ok ? '계산 결과를 복사했어요' : '복사가 되지 않았어요');
      });
    });

    if ($('copyOneLine')) {
      $('copyOneLine').addEventListener('click', function () {
        if (!state.lastCalc || !state.lastCalc.ok) { showToast('복사할 결과가 없어요'); return; }
        copyText(C.oneLineSummary(state.lastCalc)).then(function (ok) {
          showToast(ok ? '한 줄 요약을 복사했어요' : '복사가 되지 않았어요');
        });
      });
    }

    $('saveHistory').addEventListener('click', saveHistory);

    $('historyList').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var id = btn.getAttribute('data-id');
      if (action === 'load-history') {
        var item = findById(state.history, id);
        if (!item) return;
        restoreInputs(item.inputs);
        persistInputs();
        showToast('저장한 계산을 불러왔어요');
        var calcEl = $('calc');
        if (calcEl && calcEl.scrollIntoView) calcEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (action === 'delete-history') {
        state.history = state.history.filter(function (h) { return h.id !== id; });
        writeJSON(STORE.history, state.history);
        renderHistory();
      }
    });

    $('clearHistory').addEventListener('click', function () {
      state.history = [];
      writeJSON(STORE.history, state.history);
      renderHistory();
      showToast('계산 기록을 지웠어요');
    });

    $('memoForm').addEventListener('submit', addMemoFromForm);

    $('memoList').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-action]') : null;
      if (!btn) return;
      var action = btn.getAttribute('data-action');
      var id = btn.getAttribute('data-id');
      if (action === 'use-memo') {
        var memo = findById(state.memos, id);
        if (!memo) return;
        $('salePrice').value = String(memo.price);
        updateCalc();
        persistInputs();
        showToast('판매가에 넣었어요');
        var calcEl = $('calc');
        if (calcEl && calcEl.scrollIntoView) calcEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (action === 'delete-memo') {
        state.memos = state.memos.filter(function (m) { return m.id !== id; });
        writeJSON(STORE.memos, state.memos);
        renderMemos();
      }
    });

    $('clearMemos').addEventListener('click', function () {
      state.memos = [];
      writeJSON(STORE.memos, state.memos);
      renderMemos();
      showToast('메모를 지웠어요');
    });

    $('searchForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      buildLinks();
    });

    $('linkList').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-action="copy-link"]') : null;
      if (!btn) return;
      var url = btn.getAttribute('data-url');
      if (!url) return;
      copyText(url).then(function (ok) {
        showToast(ok ? '링크를 복사했어요' : '복사가 되지 않았어요');
      });
    });

    $('copyAllLinks').addEventListener('click', function () {
      if (!state.lastLinks.length) return;
      var text = state.lastLinks.map(function (l) { return l.name + ': ' + l.url; }).join('\n');
      copyText(text).then(function (ok) {
        showToast(ok ? '링크 3개를 복사했어요' : '복사가 되지 않았어요');
      });
    });
  }

  function init() {
    var savedInputs = readJSON(STORE.inputs, null);
    state.inputs = savedInputs || DEFAULTS;
    state.memos = readJSON(STORE.memos, []);
    if (!Array.isArray(state.memos)) state.memos = [];
    state.history = readJSON(STORE.history, []);
    if (!Array.isArray(state.history)) state.history = [];
    var savedKeyword = readJSON(STORE.keyword, '');
    if (typeof savedKeyword === 'string') $('keyword').value = savedKeyword;

    restoreInputs(state.inputs);
    if (savedInputs) persistInputs();

    bindEvents();
    renderMemos();
    renderHistory();
    if ($('keyword').value.trim()) buildLinks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
