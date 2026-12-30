/* 팔아남 — 택배비 최저가 비교 계산기 (shipping/app.js)
   계산은 shipping/core.js(ParcelCore)에 위임하고, 여기서는 DOM만 다룹니다. */
(function () {
  'use strict';

  var C = window.ParcelCore;
  if (!C) return;

  var STORE = { inputs: 'palnam.ship.v1' };

  var DEFAULTS = {
    weight: '1',
    weightUnit: 'kg',
    dimSum: '60',
    region: 'other',
    shipType: 'general'
  };

  var EMPTY_TEXT = '무게와 박스 크기를 입력하면\n최저가 택배가 바로 계산됩니다.';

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
      weight: $('weight').value,
      weightUnit: getRadioValue('weightUnit', 'kg'),
      dimSum: $('dimSum').value,
      region: getRadioValue('region', 'other'),
      shipType: getRadioValue('shipType', 'general')
    };
  }

  function clearErrors() {
    var fields = ['weight', 'dimSum'];
    for (var i = 0; i < fields.length; i++) {
      var errEl = $(fields[i] + 'Err');
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
      var inputEl = $(fields[i]);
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
    var bars = $('feeBars');
    if (bars) bars.hidden = true;
  }

  function clearChildren(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  /* 택배사별 요금 비교 바 (순수 CSS, DOM API로만 생성) */
  function renderFeeBars(res) {
    var box = $('feeBars');
    if (!box) return;
    clearChildren(box);
    var segs = C.feeSegments(res);
    if (!segs.length) { box.hidden = true; return; }
    box.hidden = false;

    var title = document.createElement('p');
    title.className = 'bars-title';
    title.textContent = '요금 비교 (최고가 대비)';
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

  function renderSummary(res) {
    var inp = res.input;
    $('resultEmpty').hidden = true;
    $('resultBody').hidden = false;

    var box = $('lowestBox');
    if (res.lowest) {
      $('lowestLabel').textContent = '최저가';
      $('lowestName').textContent = res.lowest.names.join(' / ');
      $('lowestFee').textContent = C.formatWon(res.lowest.fee);
      box.classList.remove('is-none');
    } else {
      $('lowestLabel').textContent = '이용 가능한 택배 없음';
      $('lowestName').textContent = '규격 확인 필요';
      $('lowestFee').textContent = '—';
      box.classList.add('is-none');
    }

    $('savingVsCj').textContent = res.savingVsCj === null ? '—' : C.formatWon(res.savingVsCj);
    $('bdInput').textContent = C.formatKg(inp.weightKg) + ' · 세 변 합 ' + inp.dimSum + 'cm';
    $('bdRegion').textContent = inp.regionName;
    $('bdType').textContent = inp.shipTypeName;
    $('bdRecommended').textContent = res.recommended
      ? res.recommended.names.join(' / ') + ' ' + C.formatWon(res.recommended.fee)
      : '이용 가능 없음';
  }

  function makeCell(className) {
    var td = document.createElement('td');
    if (className) td.className = className;
    return td;
  }

  function renderRows(res) {
    var tbody = $('shipRows');
    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);

    for (var i = 0; i < res.results.length; i++) {
      (function (r) {
        var tr = document.createElement('tr');
        tr.className = 'ship-row' +
          (r.available ? '' : ' is-unavailable') +
          (r.badgeLowest ? ' is-lowest' : '') +
          (r.eligible ? '' : ' is-outside');

        /* 서비스 */
        var tdName = makeCell('ship-service');
        var name = document.createElement('strong');
        name.textContent = r.name;
        var type = document.createElement('span');
        type.className = 'ship-kind';
        type.textContent = r.typeName;
        tdName.appendChild(name);
        tdName.appendChild(type);
        if (r.badgeLowest || r.badgeRecommended) {
          var badges = document.createElement('span');
          badges.className = 'ship-badges';
          if (r.badgeLowest) {
            var b1 = document.createElement('span');
            b1.className = 'badge badge-lowest';
            b1.textContent = '최저가';
            badges.appendChild(b1);
          }
          if (r.badgeRecommended) {
            var b2 = document.createElement('span');
            b2.className = 'badge badge-rec';
            b2.textContent = '추천';
            badges.appendChild(b2);
          }
          tdName.appendChild(badges);
        }

        /* 요금 */
        var tdFee = makeCell('ship-fee');
        if (r.available) {
          var fee = document.createElement('strong');
          fee.textContent = C.formatWon(r.fee);
          var detail = document.createElement('span');
          detail.className = 'ship-detail';
          detail.textContent = r.detail;
          tdFee.appendChild(fee);
          tdFee.appendChild(detail);
        } else {
          var no = document.createElement('strong');
          no.className = 'ship-no';
          no.textContent = '이용 불가';
          var reason = document.createElement('span');
          reason.className = 'ship-detail';
          reason.textContent = r.reason;
          tdFee.appendChild(no);
          tdFee.appendChild(reason);
        }

        /* 제한 */
        var tdLimit = makeCell('ship-limit');
        tdLimit.textContent = r.limitsText;

        /* 조건 */
        var tdNote = makeCell('ship-note');
        tdNote.textContent = r.note;

        tr.appendChild(tdName);
        tr.appendChild(tdFee);
        tr.appendChild(tdLimit);
        tr.appendChild(tdNote);
        tbody.appendChild(tr);
      })(res.results[i]);
    }
  }

  function renderPacking(plan) {
    if (!plan) return;
    $('packingPlanTitle').textContent = plan.title;
    $('packingPlanTip').textContent = plan.tip;
    var ids = ['bubble', 'box', 'tape'];
    for (var i = 0; i < ids.length; i++) {
      var on = plan.items.indexOf(ids[i]) >= 0;
      var tag = $('packTag-' + ids[i]);
      if (tag) tag.hidden = !on;
      var link = $('pack-' + ids[i]);
      if (link) {
        if (on) link.classList.add('is-recommended');
        else link.classList.remove('is-recommended');
      }
    }
  }

  function update() {
    clearErrors();
    var raw = collectInputs();
    var unitLabel = $('weightUnitLabel');
    if (unitLabel) unitLabel.textContent = raw.weightUnit === 'g' ? 'g' : 'kg';
    var res = C.calcShipping(raw);

    if (!res.ok) {
      showErrors(res.errors);
      state.lastCalc = null;
      setEmptyResult('입력값을 확인해 주세요.');
      return;
    }

    state.lastCalc = res;
    renderSummary(res);
    renderRows(res);
    renderPacking(res.packing);
    renderFeeBars(res);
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
    $('weight').value = data.weight;
    $('dimSum').value = data.dimSum;
    setRadioValue('weightUnit', data.weightUnit);
    setRadioValue('region', data.region);
    setRadioValue('shipType', data.shipType);
    update();
  }

  function resetShip() {
    restoreInputs(DEFAULTS);
    persistInputs();
    showToast('입력을 초기화했어요');
  }

  function bindEvents() {
    $('shipForm').addEventListener('submit', function (ev) { ev.preventDefault(); });

    var names = ['weightUnit', 'region', 'shipType'];
    for (var n = 0; n < names.length; n++) {
      var radios = document.querySelectorAll('input[name="' + names[n] + '"]');
      for (var i = 0; i < radios.length; i++) {
        radios[i].addEventListener('change', function () { update(); persistInputs(); });
      }
    }

    $('weight').addEventListener('input', function () { update(); persistInputs(); });
    $('dimSum').addEventListener('input', function () { update(); persistInputs(); });

    $('resetShip').addEventListener('click', resetShip);

    $('copyResult').addEventListener('click', function () {
      if (!state.lastCalc || !state.lastCalc.ok) { showToast('복사할 결과가 없어요'); return; }
      copyText(C.summaryText(state.lastCalc)).then(function (ok) {
        showToast(ok ? '비교 결과를 복사했어요' : '복사가 되지 않았어요');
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
