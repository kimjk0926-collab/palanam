/*
 * 팔아남 — 택배비 최저가 비교 계산기
 * shipping/core.js — 순수 계산/요금표 로직 (DOM 의존 없음)
 * 브라우저: window.ParcelCore / Node·테스트: module.exports
 *
 * 요금 기준일: 2026-12-29
 * 출처(공개 공시·안내):
 *  - GS Postbox 반값택배·국내택배(https://www.gspostbox.com)
 *  - CUpost 알뜰택배(https://www.cupost.co.kr)
 *  - 우정사업본부 국내소포 요금(2025-06-01 적용, https://koreapost.go.kr)
 *  - CJ대한통운 개인택배 예약 기본운임(https://www.cjlogistics.com)
 * 점포·예약 조건, 할인·쿠폰, 도서 도선료 등에 따라 실제 결제 금액은 달라질 수 있습니다.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ParcelCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RATES_ASOF = '2026-12-29';

  var REGIONS = [
    { id: 'same', name: '동일권' },
    { id: 'other', name: '타권' },
    { id: 'jeju', name: '제주·도서산간' }
  ];

  var SHIP_TYPES = [
    { id: 'general', name: '일반택배' },
    { id: 'half', name: '반값·알뜰택배' }
  ];

  /* 서비스별 요금표. 금액 단위: 원, 무게 단위: kg, 크기: 가로+세로+높이 합(cm) */
  var SERVICES = [
    {
      id: 'gs-half',
      name: 'GS25 반값택배',
      type: 'half',
      typeName: '반값·알뜰 (점포→점포)',
      maxKg: 5,
      maxCm: 80,
      limitsText: '5kg 이하 · 세 변 합 80cm 이하',
      note: 'GS25→GS25 · 박스 포장 · 선불 · 물품가액 50만 원 이하(30만 원 초과 +500원)',
      /* [무게 상한 kg, 내륙↔내륙·제주↔제주, 제주↔내륙·내륙→도서] */
      tiers: [
        [0.5, 1900, 3600],
        [1, 2300, 4000],
        [5, 2700, 4400]
      ]
    },
    {
      id: 'cu-half',
      name: 'CU 알뜰택배',
      type: 'half',
      typeName: '반값·알뜰 (점포→점포)',
      maxKg: 5,
      maxCm: 100,
      limitsText: '5kg 이하 · 세 변 합 100cm 이하',
      note: 'CU→CU · 박스 포장 · 선불 · 물품가액 50만 원 이하 · 우도·추자도 제외',
      tiers: [
        [0.5, 1800, 3500],
        [1, 2100, 3800],
        [5, 2700, 4400]
      ]
    },
    {
      id: 'cvs-general',
      name: 'GS25·CU 편의점 일반택배',
      type: 'general',
      typeName: '일반택배 (집 앞 배송)',
      maxKg: 20,
      maxCm: 160,
      limitsText: '20kg 이하 · 세 변 합 160cm 이하',
      note: 'GS25 Postbox 공시 운임 · CU 국내택배(롯데)는 구간별 최대 300원 차이 · 착불 +300원 · 도서지역 도선료 +4,000원 별도',
      /* [무게 상한 kg, 동일권, 타권, 제주권] */
      table: [
        [0.35, 3400, 3900, 6600],
        [0.4, 3600, 4100, 6800],
        [0.45, 3700, 4200, 6900],
        [0.5, 3900, 4400, 7100],
        [0.6, 4100, 4600, 7600],
        [0.7, 4200, 4700, 7700],
        [0.8, 4300, 4800, 7800],
        [0.9, 4400, 4900, 7900],
        [1, 4500, 5000, 8000],
        [1.5, 4800, 5300, 8300],
        [2, 5100, 5600, 8600],
        [3, 5400, 5900, 8900],
        [4, 5500, 6000, 9000],
        [5, 5700, 6200, 9200],
        [7, 6700, 7700, 10700],
        [10, 7200, 8200, 10700],
        [15, 8000, 9000, 12000],
        [20, 9000, 10000, 12000]
      ]
    },
    {
      id: 'epost-counter',
      name: '우체국택배 (창구)',
      type: 'general',
      typeName: '일반택배 (창구 접수)',
      maxKg: 30,
      maxCm: 160,
      limitsText: '30kg 이하 · 세 변 합 160cm 이하(한 변 100cm)',
      note: '창구접수 등기소포 익일배달 · 동일권·타권 동일 요금 · 제주 D+2 동일 운임 · 비등기 일반소포(D+3)는 별도 저렴',
      /* [무게 상한 kg, 세 변 합 상한 cm, 요금] — 무게·크기 중 높은 단계 적용 */
      stages: [
        [3, 80, 4000],
        [5, 100, 4500],
        [7, 120, 5000],
        [10, 120, 6000],
        [15, 120, 7000],
        [20, 120, 8000],
        [25, 160, 11000],
        [30, 160, 13000]
      ]
    },
    {
      id: 'cj-visit',
      name: 'CJ대한통운 방문택배',
      type: 'general',
      typeName: '일반택배 (참고 표준)',
      maxKg: 20,
      maxCm: 160,
      limitsText: '20kg 이하 · 세 변 합 160cm 이하(최장변 100cm)',
      note: '개인 방문접수 표준운임 · 제주 운임 별도 · 도서산간 도선료 별도',
      /* [무게 상한 kg, 세 변 합 상한 cm, 일반 운임, 제주 운임] */
      tiers: [
        [2, 80, 5000, 8000],
        [5, 100, 6000, 9000],
        [10, 120, 7000, 10000],
        [15, 140, 8000, 11000],
        [20, 160, 9000, 12000]
      ]
    }
  ];

  function getService(id) {
    for (var i = 0; i < SERVICES.length; i++) {
      if (SERVICES[i].id === id) return SERVICES[i];
    }
    return null;
  }

  function findRegion(id) {
    for (var i = 0; i < REGIONS.length; i++) {
      if (REGIONS[i].id === id) return REGIONS[i];
    }
    return null;
  }

  function findShipType(id) {
    for (var i = 0; i < SHIP_TYPES.length; i++) {
      if (SHIP_TYPES[i].id === id) return SHIP_TYPES[i];
    }
    return null;
  }

  /* "1,200", " 12.5 " 같은 입력을 숫자로. 빈 값은 0, 잘못된 값은 NaN */
  function parseNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return 0;
    var s = String(value).trim();
    if (s === '') return 0;
    s = s.replace(/[\s,원]/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function groupDigits(intText) {
    return intText.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatWon(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var rounded = Math.round(n);
    var neg = rounded < 0;
    return (neg ? '-' : '') + groupDigits(String(Math.abs(rounded))) + '원';
  }

  function formatKg(kg) {
    if (typeof kg !== 'number' || !isFinite(kg)) return '—';
    if (kg < 1) return Math.round(kg * 1000) + 'g';
    var rounded = Math.round(kg * 100) / 100;
    return String(rounded) + 'kg';
  }

  function labelRangeKg(prevKg, curKg) {
    if (curKg < 1) {
      return Math.round(prevKg * 1000) + '~' + Math.round(curKg * 1000) + 'g';
    }
    return formatKg(prevKg) + '~' + formatKg(curKg);
  }

  function firstTierIndex(tiers, weightKg) {
    for (var i = 0; i < tiers.length; i++) {
      if (weightKg <= tiers[i][0] + 1e-9) return i;
    }
    return -1;
  }

  /* ── 서비스별 계산 ── */

  function evalHalf(s, weightKg, dimSum, region) {
    var reasons = [];
    if (weightKg > s.maxKg + 1e-9) reasons.push('무게 ' + s.maxKg + 'kg 초과');
    if (dimSum > s.maxCm + 1e-9) reasons.push('세 변 합 ' + s.maxCm + 'cm 초과');
    if (reasons.length) {
      return { available: false, fee: null, reason: reasons.join(' · '), detail: '' };
    }
    var idx = firstTierIndex(s.tiers, weightKg);
    if (idx < 0) return { available: false, fee: null, reason: '규격 초과', detail: '' };
    var prev = idx === 0 ? 0 : s.tiers[idx - 1][0];
    var fee = region === 'jeju' ? s.tiers[idx][2] : s.tiers[idx][1];
    var detail = labelRangeKg(prev, s.tiers[idx][0]) + ' 구간' + (region === 'jeju' ? ' · 제주·도서 운임' : '');
    return { available: true, fee: fee, reason: '', detail: detail };
  }

  function evalCvsGeneral(s, weightKg, dimSum, region) {
    var reasons = [];
    if (weightKg > s.maxKg + 1e-9) reasons.push('무게 ' + s.maxKg + 'kg 초과');
    if (dimSum > s.maxCm + 1e-9) reasons.push('세 변 합 ' + s.maxCm + 'cm 초과');
    if (reasons.length) {
      return { available: false, fee: null, reason: reasons.join(' · '), detail: '' };
    }
    var idx = firstTierIndex(s.table, weightKg);
    if (idx < 0) return { available: false, fee: null, reason: '무게 구간 초과', detail: '' };
    var col = region === 'same' ? 1 : (region === 'other' ? 2 : 3);
    var prev = idx === 0 ? 0 : s.table[idx - 1][0];
    var detail = labelRangeKg(prev, s.table[idx][0]) + ' 구간 · ' + (region === 'jeju' ? '제주권' : (region === 'same' ? '동일권' : '타권'));
    return { available: true, fee: s.table[idx][col], reason: '', detail: detail };
  }

  function evalEpost(s, weightKg, dimSum, region) {
    if (weightKg > s.maxKg + 1e-9 || dimSum > s.maxCm + 1e-9) {
      var reasons = [];
      if (weightKg > s.maxKg + 1e-9) reasons.push('무게 ' + s.maxKg + 'kg 초과');
      if (dimSum > s.maxCm + 1e-9) reasons.push('세 변 합 ' + s.maxCm + 'cm 초과');
      return { available: false, fee: null, reason: reasons.join(' · '), detail: '' };
    }
    for (var i = 0; i < s.stages.length; i++) {
      var st = s.stages[i];
      if (weightKg <= st[0] + 1e-9 && dimSum <= st[1] + 1e-9) {
        return {
          available: true,
          fee: st[2],
          reason: '',
          detail: '최대 ' + st[0] + 'kg · ' + st[1] + 'cm 구간' + (region === 'jeju' ? ' · 제주 D+2 동일 운임' : '')
        };
      }
    }
    return { available: false, fee: null, reason: '규격 초과', detail: '' };
  }

  function evalCj(s, weightKg, dimSum, region) {
    var reasons = [];
    if (weightKg > s.maxKg + 1e-9) reasons.push('무게 ' + s.maxKg + 'kg 초과');
    if (dimSum > s.maxCm + 1e-9) reasons.push('세 변 합 ' + s.maxCm + 'cm 초과');
    if (reasons.length) {
      return { available: false, fee: null, reason: reasons.join(' · '), detail: '' };
    }
    for (var i = 0; i < s.tiers.length; i++) {
      var t = s.tiers[i];
      if (weightKg <= t[0] + 1e-9 && dimSum <= t[1] + 1e-9) {
        return {
          available: true,
          fee: region === 'jeju' ? t[3] : t[2],
          reason: '',
          detail: '최대 ' + t[0] + 'kg · ' + t[1] + 'cm 구간' + (region === 'jeju' ? ' · 제주 운임' : ' · 일반 운임')
        };
      }
    }
    return { available: false, fee: null, reason: '규격 초과', detail: '' };
  }

  function evaluateService(s, weightKg, dimSum, region) {
    if (s.id === 'gs-half' || s.id === 'cu-half') return evalHalf(s, weightKg, dimSum, region);
    if (s.id === 'cvs-general') return evalCvsGeneral(s, weightKg, dimSum, region);
    if (s.id === 'epost-counter') return evalEpost(s, weightKg, dimSum, region);
    if (s.id === 'cj-visit') return evalCj(s, weightKg, dimSum, region);
    return { available: false, fee: null, reason: '알 수 없는 서비스', detail: '' };
  }

  /* ── 포장용품 추천 ── */
  function packingPlan(weightKg, dimSum) {
    var items;
    if (weightKg <= 1) items = ['bubble', 'box'];
    else if (weightKg <= 5) items = ['bubble', 'box', 'tape'];
    else items = ['box', 'tape'];

    var names = { bubble: '에어캡 뽁뽁이', box: '소형 택배 박스', tape: '박스테이프' };
    var title = items.map(function (id) { return names[id]; }).join(' + ');

    var tips = [];
    if (dimSum <= 80 && weightKg <= 5) {
      tips.push('세 변 합 80cm·5kg 이내 — GS25 반값택배·CU 알뜰택배 모두 가능');
    } else if (dimSum > 80 && dimSum <= 100 && weightKg <= 5) {
      tips.push('세 변 합 80cm 초과 — GS25 반값택배 불가, 100cm 이내면 CU 알뜰택배 가능');
    } else if (dimSum > 100) {
      tips.push('세 변 합 100cm 초과 — 반값·알뜰택배 불가, 일반택배(160cm 이내) 이용');
    }
    if (weightKg > 5) {
      tips.push('5kg 초과 — 반값·알뜰택배 불가, 일반택배 이용');
    }
    tips.push('무게는 박스·완충재·테이프까지 포함해 재세요');

    return { items: items, title: title, tip: tips.join(' / ') };
  }

  /*
   * calcShipping(raw)
   * raw: { weight, weightUnit: 'kg'|'g', dimSum, region: 'same'|'other'|'jeju',
   *        shipType: 'general'|'half' }
   * 반환: { ok, errors, input, results, lowest, recommended, savingVsCj, packing }
   */
  function calcShipping(raw) {
    raw = raw || {};
    var errors = [];

    var weightUnit = raw.weightUnit === 'g' ? 'g' : 'kg';
    var weightRaw = parseNumber(raw.weight);
    if (isNaN(weightRaw)) {
      errors.push({ field: 'weight', message: '무게에 숫자를 입력해 주세요.' });
    } else if (weightRaw <= 0) {
      errors.push({ field: 'weight', message: '무게는 0보다 커야 해요.' });
    }

    var dimSum = parseNumber(raw.dimSum);
    if (isNaN(dimSum)) {
      errors.push({ field: 'dimSum', message: '가로+세로+높이 합에 숫자를 입력해 주세요.' });
    } else if (dimSum <= 0) {
      errors.push({ field: 'dimSum', message: '세 변의 합은 0보다 커야 해요.' });
    }

    var region = findRegion(raw.region) || REGIONS[0];
    var shipType = findShipType(raw.shipType) || SHIP_TYPES[0];

    if (errors.length) {
      return {
        ok: false,
        errors: errors,
        input: null,
        results: [],
        lowest: null,
        recommended: null,
        savingVsCj: null,
        packing: null
      };
    }

    var weightKg = weightUnit === 'g' ? weightRaw / 1000 : weightRaw;
    weightKg = Math.round(weightKg * 1000) / 1000;
    var input = {
      weightKg: weightKg,
      weightRaw: weightRaw,
      weightUnit: weightUnit,
      dimSum: dimSum,
      region: region.id,
      regionName: region.name,
      shipType: shipType.id,
      shipTypeName: shipType.name
    };

    var results = [];
    for (var i = 0; i < SERVICES.length; i++) {
      var s = SERVICES[i];
      var ev = evaluateService(s, weightKg, dimSum, region.id);
      results.push({
        id: s.id,
        name: s.name,
        type: s.type,
        typeName: s.typeName,
        limitsText: s.limitsText,
        note: s.note,
        available: ev.available,
        fee: ev.fee,
        reason: ev.reason,
        detail: ev.detail,
        eligible: s.type === shipType.id,
        badgeLowest: false,
        badgeRecommended: false,
        _order: i
      });
    }

    var lowestFee = null;
    var recFee = null;
    var j;
    for (j = 0; j < results.length; j++) {
      var r = results[j];
      if (!r.available) continue;
      if (lowestFee === null || r.fee < lowestFee) lowestFee = r.fee;
      if (r.eligible && (recFee === null || r.fee < recFee)) recFee = r.fee;
    }

    var lowestIds = [];
    var recIds = [];
    var cjFee = null;
    for (j = 0; j < results.length; j++) {
      var r2 = results[j];
      if (r2.available && r2.fee === lowestFee) {
        r2.badgeLowest = true;
        lowestIds.push(r2.id);
      }
      if (r2.available && r2.eligible && r2.fee === recFee) {
        r2.badgeRecommended = true;
        recIds.push(r2.id);
      }
      if (r2.id === 'cj-visit' && r2.available) cjFee = r2.fee;
    }

    function namesOf(ids) {
      var out = [];
      for (var k = 0; k < results.length; k++) {
        for (var m = 0; m < ids.length; m++) {
          if (results[k].id === ids[m]) out.push(results[k].name);
        }
      }
      return out;
    }

    var lowest = lowestFee === null ? null : { fee: lowestFee, ids: lowestIds, names: namesOf(lowestIds) };
    var recommended = recFee === null ? null : { fee: recFee, ids: recIds, names: namesOf(recIds) };
    var savingVsCj = (lowestFee !== null && cjFee !== null) ? (cjFee - lowestFee) : null;

    /* 최저가 정렬: 이용 가능한 서비스는 요금 오름차순, 이용 불가는 뒤로 */
    results.sort(function (a, b) {
      if (a.available !== b.available) return a.available ? -1 : 1;
      if (a.available && b.available && a.fee !== b.fee) return a.fee - b.fee;
      return a._order - b._order;
    });
    for (j = 0; j < results.length; j++) delete results[j]._order;

    return {
      ok: true,
      errors: [],
      input: input,
      results: results,
      lowest: lowest,
      recommended: recommended,
      savingVsCj: savingVsCj,
      packing: packingPlan(weightKg, dimSum)
    };
  }

  function summaryText(res) {
    if (!res || !res.ok) return '';
    var inp = res.input;
    var lines = [];
    lines.push('[팔아남] 택배비 최저가 비교 · ' + formatKg(inp.weightKg) + ' · 세 변 합 ' + inp.dimSum + 'cm · ' + inp.regionName + ' · ' + inp.shipTypeName);
    if (res.lowest) lines.push('최저가: ' + res.lowest.names.join(' / ') + ' ' + formatWon(res.lowest.fee));
    if (res.recommended) lines.push(inp.shipTypeName + ' 추천: ' + res.recommended.names.join(' / ') + ' ' + formatWon(res.recommended.fee));
    for (var i = 0; i < res.results.length; i++) {
      var r = res.results[i];
      lines.push('· ' + r.name + ': ' + (r.available ? formatWon(r.fee) : '이용 불가(' + r.reason + ')'));
    }
    if (res.savingVsCj !== null && res.savingVsCj > 0) {
      lines.push('CJ 방문택배 대비 ' + formatWon(res.savingVsCj) + ' 절약');
    }
    lines.push('※ ' + RATES_ASOF + ' 기준 공시 요금 · 점포/예약 조건에 따라 달라질 수 있어요.');
    return lines.join('\n');
  }

  /* 요금 비교 바: 이용 가능한 서비스의 요금을 최고가 대비 비율로 */
  function feeSegments(res) {
    if (!res || !res.ok || !res.results) return [];
    var max = 0;
    var i;
    for (i = 0; i < res.results.length; i++) {
      if (res.results[i].available && res.results[i].fee > max) max = res.results[i].fee;
    }
    var out = [];
    for (i = 0; i < res.results.length; i++) {
      var r = res.results[i];
      if (!r.available || max <= 0) continue;
      out.push({
        id: r.id,
        label: r.name,
        value: r.fee,
        pct: Math.max(4, Math.round((r.fee / max) * 1000) / 10),
        cls: r.badgeLowest ? 'is-profit' : (r.badgeRecommended ? 'is-b1' : 'is-b5'),
        badgeLowest: !!r.badgeLowest
      });
    }
    return out;
  }

  /* 비교 메모에 붙여넣기 좋은 한 줄 요약 */
  function oneLineSummary(res) {
    if (!res || !res.ok) return '';
    var inp = res.input;
    var parts = ['[팔아남 택배비] ' + formatKg(inp.weightKg) + ' · 세 변 합 ' + inp.dimSum + 'cm · ' + inp.regionName + ' · ' + inp.shipTypeName];
    if (res.lowest) parts.push('최저 ' + res.lowest.names.join(' / ') + ' ' + formatWon(res.lowest.fee));
    else parts.push('이용 가능한 택배 없음');
    if (res.recommended) parts.push('추천 ' + res.recommended.names.join(' / ') + ' ' + formatWon(res.recommended.fee));
    if (res.savingVsCj !== null && res.savingVsCj > 0) parts.push('CJ 대비 ' + formatWon(res.savingVsCj) + ' 절약');
    parts.push(RATES_ASOF + ' 기준');
    return parts.join(' · ');
  }

  return {
    RATES_ASOF: RATES_ASOF,
    REGIONS: REGIONS,
    SHIP_TYPES: SHIP_TYPES,
    SERVICES: SERVICES,
    getService: getService,
    parseNumber: parseNumber,
    formatWon: formatWon,
    formatKg: formatKg,
    packingPlan: packingPlan,
    calcShipping: calcShipping,
    summaryText: summaryText,
    feeSegments: feeSegments,
    oneLineSummary: oneLineSummary
  };
});
