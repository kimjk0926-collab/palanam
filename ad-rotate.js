/* 팔아남 — 광고 이미지 배너 랜덤 로테이션
   - 접속·새로고침할 때마다 각 광고 슬롯([data-ad-slot]) 안의 이미지 배너(.ad-banner-card)를
     Fisher-Yates 셔플로 섞어, 맨 앞(강조) 배너와 노출 순서가 매번 달라지게 한다.
     난수는 crypto.getRandomValues(있으면) → Math.random 폴백.
   - localStorage에 직전 접속의 첫 배너 id를 기억해, 이번 접속의 첫 배너가
     직전 접속과 같지 않도록 보장한다. (localStorage를 못 쓰면 sessionStorage → 메모리)
   - 여러 슬롯(예: 상단 ad-top·중간 ad-mid)에 같은 상품 id가 동시에 노출되지 않게
     앞 슬롯에서 이미 쓴 id를 다음 슬롯에서 피한다. (현재는 슬롯별 풀이 서로 달라 기본 보장)
   - 슬롯마다 '다른 추천 보기' 버튼([data-ad-shuffle])을 눌러 즉시 새 랜덤 배너로 바꿀 수 있다.
   - JS가 꺼져 있으면 정적 HTML의 배너 3장이 그대로 보인다(폴백, 버튼은 hidden).
   - 공식 쿠팡 다이나믹 배너 위젯으로 교체할 때는 해당 슬롯(aside[data-ad-slot])을
     위젯 코드로 바꾸거나 data-ad-slot을 떼면 이 스크립트가 그 슬롯을 건드리지 않는다. */
(function (root) {
  'use strict';

  var STORAGE_PREFIX = 'palnam.ad.first.';

  function toArray(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) out.push(list[i]);
    return out;
  }

  function makeRng() {
    try {
      var c = (typeof window !== 'undefined' && window.crypto) ||
        (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
      if (c && typeof c.getRandomValues === 'function' && typeof Uint32Array !== 'undefined') {
        var buf = new Uint32Array(1);
        return function () {
          c.getRandomValues(buf);
          return buf[0] / 4294967296;
        };
      }
    } catch (e) { /* 아래 Math.random 폴백 */ }
    return Math.random;
  }

  function shuffle(list, rng) {
    var rand = typeof rng === 'function' ? rng : makeRng();
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function chooseOrder(ids, lastFirstId, rng, excludeIds) {
    if (!ids || ids.length < 2) return ids ? ids.slice() : [];
    var rand = typeof rng === 'function' ? rng : makeRng();
    var order = shuffle(ids, rand);
    var excluded = excludeIds || [];
    function blocked(id) { return id === lastFirstId || excluded.indexOf(id) >= 0; }
    if (blocked(order[0])) {
      for (var i = 1; i < order.length; i++) {
        if (!blocked(order[i])) {
          var first = order[0];
          order[0] = order[i];
          order[i] = first;
          break;
        }
      }
    }
    return order;
  }

  function cardId(card) {
    return card.getAttribute('data-ad-id') || card.getAttribute('href') || '';
  }

  function getStore() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    } catch (e) { /* 저장소 접근 불가 */ }
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) return window.sessionStorage;
    } catch (e2) { /* 저장소 접근 불가 */ }
    return null;
  }

  function rotateSlot(slot, opts) {
    opts = opts || {};
    if (!slot || typeof slot.querySelector !== 'function') return null;
    var stage = slot.querySelector('.ad-banner-stage');
    if (!stage || typeof stage.querySelectorAll !== 'function') return null;
    var cards = toArray(stage.querySelectorAll('.ad-banner-card'));
    if (cards.length < 2) return null;

    var slotName = slot.getAttribute('data-ad-slot') || 'slot';
    var key = STORAGE_PREFIX + slotName + '.v1';
    var storage = opts.storage !== undefined ? opts.storage : getStore();
    var last = null;
    try { last = storage ? storage.getItem(key) : null; } catch (e) { last = null; }

    var rng = opts.rng || makeRng();
    var byId = {};
    var ids = [];
    for (var i = 0; i < cards.length; i++) {
      var id = cardId(cards[i]);
      byId[id] = cards[i];
      ids.push(id);
    }
    var order = chooseOrder(ids, last, rng, opts.excludeIds);
    for (var k = 0; k < order.length; k++) {
      var card = byId[order[k]];
      stage.appendChild(card);
      if (card.classList) {
        card.classList.toggle('is-featured', k === 0);
        card.classList.toggle('is-secondary', k > 0);
      }
    }
    try { if (storage) storage.setItem(key, order[0]); } catch (e3) { /* ignore */ }
    if (slot.classList) slot.classList.add('is-rotated');
    slot.setAttribute('data-ad-first', order[0]);
    return order;
  }

  function bindShuffle(slot, taken) {
    if (!slot || typeof slot.querySelector !== 'function') return;
    var btn = slot.querySelector('.ad-banner-shuffle');
    if (!btn) return;
    btn.hidden = false;
    if (typeof btn.removeAttribute === 'function') btn.removeAttribute('hidden');
    if (typeof btn.addEventListener === 'function') {
      btn.addEventListener('click', function () {
        rotateSlot(slot, { excludeIds: taken });
      });
    }
  }

  function init(doc) {
    var d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d) return [];
    var slots = toArray(d.querySelectorAll('.ad-slot.ad-banner[data-ad-slot]'));
    var results = [];
    var taken = [];
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var order = rotateSlot(slot, { excludeIds: taken });
      if (!order) continue;
      results.push(order);
      // '다른 추천 보기'는 이 슬롯 이전 슬롯이 쓴 id만 피한다(자기 슬롯 id는 제외 대상 아님).
      bindShuffle(slot, taken.slice());
      for (var k = 0; k < order.length; k++) taken.push(order[k]);
    }
    return results;
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { init(); });
    } else {
      init();
    }
  }

  root.PalnamAd = {
    STORAGE_PREFIX: STORAGE_PREFIX,
    makeRng: makeRng,
    shuffle: shuffle,
    chooseOrder: chooseOrder,
    rotateSlot: rotateSlot,
    bindShuffle: bindShuffle,
    init: init
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
