/* 팔아남 — 해외직구 관부가세·총액 계산기 (customs/app.js)
   계산은 customs/core.js(CustomsCore)에 위임하고, 여기서는 DOM만 다룹니다. */
(function () {
  'use strict';

  var C = window.CustomsCore;
  if (!C) return;

  var STORE = { inputs: 'palnam.customs.v1' };

  var DEFAULTS = {
    country: 'us',
    clearance: 'auto',
    categoryId: 'electronics',
    currency: 'usd',
    exchangeRate: '1400',
    itemPrice: '199',
    localShipping: '0',
    intlShipping: '20',
    dutyRate: '0'
  };

  var NUM_FIELDS = ['exchangeRate', 'itemPrice', 'localShipping', 'intlShipping', 'dutyRate'];
  var EMPTY_TEXT = '상품가와 배송비를 입력하면\n예상 관부가세와 최종 총액이 바로 계산됩니다.';

  var state = { inputs: null, lastCalc: null };
  var toastTimer = null;

  function $(id) { return document.getElementById(id); }

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      var val = JSON.parse(raw);
      return val === null || val === undefined ? fallback : val;
    } catch (e) { return fallback; }
  }

  function writeJSON(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 무시 */ }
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
    } catch (e) { return false; }
  }

  function getRadioValue(name, fallback) {
    var radios = document.querySelectorAll('input[name="' + name + '"]');
    for (var i = 0; i < radios.length; i++) {
      if (radios[i].checked) return radios[i].value;
    }
    return fallback;
  }

  function setRadioValue(name, value) {
    var radios = document.querySelectorAll('input[name="' + name + '"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].checked = radios[i].value === value;
    }
  }

  function collectInputs() {
    return {
      country: getRadioValue('country', 'us'),
      clearance: getRadioValue('clearance', 'auto'),
      categoryId: getRadioValue('category', 'electronics'),
      currency: getRadioValue('currency', 'usd'),
      exchangeRate: $('exchangeRate').value,
      itemPrice: $('itemPrice').value,
      localShipping: $('localShipping').value,
      intlShipping: $('intlShipping').value,
      dutyRate: $('dutyRate').value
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
    var bars = $('customsBars');
    if (bars) bars.hidden = true;
  }

  function updateLabels() {
    var currencyId = getRadioValue('currency', 'usd');
    var cur = C.findCurrency(currencyId);
    if ($('rateUnit')) $('rateUnit').textContent = '원 / 1 ' + cur.code;
    if ($('priceUnit')) $('priceUnit').textContent = cur.code;
    if ($('localUnit')) $('localUnit').textContent = cur.code;
    if ($('intlUnit')) $('intlUnit').textContent = cur.code;
    if ($('rateHint')) {
      $('rateHint').textContent = cur.id === 'usd'
        ? '면세 한도 판정에도 같은 환율을 사용해요.'
        : '면세 한도($150/$200) 환산은 참고 환율 $1 = ' + C.DEFAULT_USD_RATE.toLocaleString('ko-KR') + '원 기준이에요.';
    }
    var catId = getRadioValue('category', 'electronics');
    var cat = C.findCategory(catId);
    if ($('categoryNote')) {
      $('categoryNote').textContent = cat.name + ' · 관세 ' + cat.dutyRate + '% · ' + cat.note;
    }
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function renderBars(res) {
    var box = $('customsBars');
    if (!box) return;
    clearChildren(box);
    var segs = C.taxSegments(res);
    if (!segs.length) { box.hidden = true; return; }
    box.hidden = false;

    var title = document.createElement('p');
    title.className = 'bars-title';
    title.textContent = '최종 총액 구성 비율';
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
    var cur = C.findCurrency(inp.currency);
    $('resultEmpty').hidden = true;
    $('resultBody').hidden = false;

    var box = $('totalBox');
    if (res.dutyFree) {
      box.classList.add('is-free');
      $('totalLabel').textContent = '면세 — 예상 관부가세 0원 · 최종 예상 총액';
    } else {
      box.classList.remove('is-free');
      $('totalLabel').textContent = '최종 예상 총액 (관부가세 포함)';
    }
    $('totalKrw').textContent = C.formatWon(res.totalKrw);
    popValue($('totalKrw'));
    $('totalTaxKrw').textContent = C.formatWon(res.totalTaxKrw);
    $('effectiveRate').textContent = res.dutyFree ? '면세 (0%)' : C.formatPercent(res.effectiveRatePct, 1);
    $('clearanceBadge').textContent = inp.clearanceName + ' · 면세 한도 $' + res.limitUsd + ' · ' + (res.dutyFree ? '면세' : '과세');

    $('bdInput').textContent = C.formatLocal(inp.itemPrice, cur) + ' + 현지 ' + C.formatLocal(inp.localShipping, cur) + ' + 국제 ' + C.formatLocal(inp.intlShipping, cur);
    $('bdItem').textContent = C.formatWon(res.itemValueKrw) + ' (' + C.formatLocal(res.itemValueLocal, cur) + ')';
    $('bdIntl').textContent = C.formatWon(res.intlKrw);
    $('bdAssessment').textContent = C.formatWon(res.assessmentKrw);
    $('bdDuty').textContent = C.formatWon(res.dutyKrw);
    $('dutyDetail').textContent = res.dutyFree ? '면세 — 관세 0원' : inp.dutyRate + '% × 과세가격';
    $('bdVat').textContent = C.formatWon(res.vatKrw);
    $('vatDetail').textContent = res.dutyFree ? '면세 — 부가세 0원' : '(과세가격 + 관세) × 10%';
    $('bdTotalTax').textContent = C.formatWon(res.totalTaxKrw);
    $('bdTotal').textContent = C.formatWon(res.totalKrw);

    $('limitText').textContent = '물품가액 ' + C.formatUsd(res.itemValueUsd) + ' · 면세 한도 $' + res.limitUsd + ' (약 ' + C.formatWon(res.limitKrw) + ')';
    var status = $('limitStatus');
    if (res.dutyFree) {
      status.textContent = '면세 한도까지 ' + C.formatUsd(res.remainingUsd) + ' 남았어요';
      status.classList.remove('is-over');
    } else {
      status.textContent = '면세 한도 $' + res.limitUsd + ' 초과 +' + C.formatUsd(res.exceededUsd) + ' (약 ' + C.formatWon(res.exceededKrw) + ')';
      status.classList.add('is-over');
    }

    var note = $('methodNote');
    if (note) {
      var noteText = '';
      if (inp.forcedGeneral || inp.restrictedOverride) {
        noteText = '이 품목은 목록통관 배제 품목(예: 건강기능식품·식품·의약품 등)이라 일반통관 기준 $150을 적용했어요.';
      } else if (inp.clearanceMethod === 'general' && inp.country === 'us') {
        noteText = '일반통관 소액면세는 미국발이어도 $150 기준이에요.';
      }
      note.textContent = noteText;
      note.hidden = !noteText;
    }

    renderBars(res);
  }

  function update() {
    clearErrors();
    var raw = collectInputs();
    updateLabels();
    var res = C.calcCustoms(raw);

    if (!res.ok) {
      showErrors(res.errors);
      state.lastCalc = null;
      setEmptyResult('입력값을 확인해 주세요.');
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
    setRadioValue('country', data.country);
    setRadioValue('clearance', data.clearance);
    setRadioValue('category', data.categoryId);
    setRadioValue('currency', data.currency);
    $('exchangeRate').value = data.exchangeRate;
    $('itemPrice').value = data.itemPrice;
    $('localShipping').value = data.localShipping;
    $('intlShipping').value = data.intlShipping;
    $('dutyRate').value = data.dutyRate;
    updateLabels();
    update();
  }

  function resetCustoms() {
    restoreInputs(DEFAULTS);
    persistInputs();
    showToast('입력을 초기화했어요');
  }

  function bindEvents() {
    $('customsForm').addEventListener('submit', function (ev) { ev.preventDefault(); });

    var names = ['country', 'clearance', 'category', 'currency'];
    for (var n = 0; n < names.length; n++) {
      (function (name) {
        var radios = document.querySelectorAll('input[name="' + name + '"]');
        for (var i = 0; i < radios.length; i++) {
          radios[i].addEventListener('change', function () {
            if (name === 'category') {
              var cat = C.findCategory(getRadioValue('category', 'electronics'));
              $('dutyRate').value = String(cat.dutyRate);
            } else if (name === 'currency') {
              var cur = C.findCurrency(getRadioValue('currency', 'usd'));
              $('exchangeRate').value = String(cur.defaultRate);
            }
            update();
            persistInputs();
          });
        }
      })(names[n]);
    }

    for (var f = 0; f < NUM_FIELDS.length; f++) {
      (function (field) {
        var el = $(field);
        if (el) el.addEventListener('input', function () { update(); persistInputs(); });
      })(NUM_FIELDS[f]);
    }

    $('resetCustoms').addEventListener('click', resetCustoms);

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
  }

  function init() {
    var saved = readJSON(STORE.inputs, null);
    state.inputs = saved || DEFAULTS;
    restoreInputs(state.inputs);
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
