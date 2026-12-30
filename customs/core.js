/*
 * 팔아남 — 해외직구 관부가세·총액 계산기
 * customs/core.js — 순수 계산 로직 (DOM 의존 없음)
 * 브라우저: window.CustomsCore / Node·테스트: module.exports
 *
 * 참고 기준 (2026-12 기준 공개 안내 정리, 참고용 기본값 · 실제 고시환율·세관 품목분류에 따라 다름):
 *  - 목록통관 면세 한도: 물품가격 미화 150달러 이하(미국발은 200달러 이하) · 물품가격 = 물품대금 + 현지 세금·내륙운임
 *  - 일반통관(수입신고) 소액면세: 물품가격 미화 150달러 이하(미국발 여부 무관)
 *  - 과세 시: 과세가격(CIF = 물품가 + 국제배송비) × 관세율 = 관세, (과세가격 + 관세) × 10% = 부가세
 *  - 면세 한도 판정에는 국제배송비를 넣지 않고, 한도를 넘으면 과세가격에 국제배송비가 포함된다.
 *  - 목록통관 배제 품목 예: 의약품·한약재·건강기능식품·식품류·주류·담배·검역대상·기능성 화장품 등 → 일반통관($150)
 * 출처: 관세청 특송물품 통관 안내 · 해외 직구 통관 길라잡이(전자상거래통관과)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.CustomsCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var RATES_ASOF = '2026-12-30';
  var VAT_RATE = 10;
  var GENERAL_LIMIT_USD = 150;
  var US_LIST_LIMIT_USD = 200;
  var DEFAULT_USD_RATE = 1400;

  /* 통화별 참고 환율(원/1단위) · 현행 고시환율이 아니므로 화면에서 수정 가능 */
  var CURRENCIES = [
    { id: 'usd', code: 'USD', symbol: '$', name: '미국 달러', defaultRate: 1400 },
    { id: 'jpy', code: 'JPY', symbol: '¥', name: '일본 엔', defaultRate: 9.2 },
    { id: 'cny', code: 'CNY', symbol: '¥', name: '중국 위안', defaultRate: 195 },
    { id: 'eur', code: 'EUR', symbol: '€', name: '유로', defaultRate: 1550 },
    { id: 'krw', code: 'KRW', symbol: '₩', name: '한국 원', defaultRate: 1 }
  ];

  var COUNTRIES = [
    { id: 'us', name: '미국', listLimitUsd: US_LIST_LIMIT_USD },
    { id: 'other', name: '미국 외 국가', listLimitUsd: GENERAL_LIMIT_USD }
  ];

  var CLEARANCE_TYPES = [
    { id: 'auto', name: '자동 판별' },
    { id: 'list', name: '목록통관' },
    { id: 'general', name: '일반통관' }
  ];

  /* 인기 품목 프리셋: 대표 관세율(참고용) + 목록통관 가능 여부 */
  var CATEGORIES = [
    { id: 'electronics', name: '전자기기/태블릿', dutyRate: 0, listAllowed: true, note: '노트북·태블릿·휴대폰·카메라 등 대표 관세율 0%' },
    { id: 'apparel', name: '의류/신발', dutyRate: 13, listAllowed: true, note: '의류·신발 대표 관세율 13%' },
    { id: 'supplement', name: '영양제/건기식', dutyRate: 8, listAllowed: false, note: '건강기능식품은 목록통관 배제 → 일반통관($150) 기준' },
    { id: 'cosmetics', name: '화장품', dutyRate: 6.5, listAllowed: true, note: '일반 화장품 기준 6.5% · 기능성 화장품은 일반통관' },
    { id: 'toys', name: '완구/취미', dutyRate: 8, listAllowed: true, note: '완구·취미용품 대표 관세율 8%' },
    { id: 'other', name: '기타', dutyRate: 8, listAllowed: true, note: '일반 공산품 대표 관세율 8%' }
  ];

  function findCurrency(id) {
    for (var i = 0; i < CURRENCIES.length; i++) if (CURRENCIES[i].id === id) return CURRENCIES[i];
    return CURRENCIES[0];
  }
  function findCountry(id) {
    for (var i = 0; i < COUNTRIES.length; i++) if (COUNTRIES[i].id === id) return COUNTRIES[i];
    return COUNTRIES[1];
  }
  function findCategory(id) {
    for (var i = 0; i < CATEGORIES.length; i++) if (CATEGORIES[i].id === id) return CATEGORIES[i];
    return CATEGORIES[CATEGORIES.length - 1];
  }
  function findClearance(id) {
    for (var i = 0; i < CLEARANCE_TYPES.length; i++) if (CLEARANCE_TYPES[i].id === id) return CLEARANCE_TYPES[i];
    return CLEARANCE_TYPES[0];
  }

  function parseNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return 0;
    var s = String(value).trim();
    if (s === '') return 0;
    s = s.replace(/[\s,₩원$¥€]/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function clamp(n, min, max) { return Math.min(Math.max(n, min), max); }

  function groupDigits(intText) {
    return intText.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatWon(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var rounded = Math.round(n);
    var neg = rounded < 0;
    return (neg ? '-' : '') + groupDigits(String(Math.abs(rounded))) + '원';
  }

  function formatUsd(n, digits) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 2;
    var fixed = Math.abs(n).toFixed(d);
    var parts = fixed.split('.');
    var out = '$' + (n < 0 ? '-' : '') + groupDigits(parts[0]) + (parts[1] ? '.' + parts[1] : '');
    return out;
  }

  function formatPercent(n, digits) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 1;
    return n.toFixed(d) + '%';
  }

  function formatLocal(n, currency) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    if (!currency || currency.id === 'krw') return formatWon(n);
    var rounded = Math.round(n * 100) / 100;
    var parts = String(Math.abs(rounded)).split('.');
    return (rounded < 0 ? '-' : '') + currency.symbol + groupDigits(parts[0]) + (parts[1] ? '.' + parts[1] : '');
  }

  /*
   * calcCustoms(raw)
   * raw: { country: 'us'|'other', categoryId, clearance: 'auto'|'list'|'general',
   *        currency: 'usd'|'jpy'|'cny'|'eur'|'krw', exchangeRate, itemPrice,
   *        localShipping, intlShipping, dutyRate }
   */
  function calcCustoms(raw) {
    raw = raw || {};
    var errors = [];

    var currency = findCurrency(raw.currency);
    var country = findCountry(raw.country);
    var category = findCategory(raw.categoryId);
    var clearance = findClearance(raw.clearance);

    var exchangeRate = parseNumber(raw.exchangeRate);
    if (isNaN(exchangeRate)) {
      errors.push({ field: 'exchangeRate', message: '환율에 숫자를 입력해 주세요.' });
      exchangeRate = 0;
    } else if (exchangeRate <= 0) {
      errors.push({ field: 'exchangeRate', message: '환율은 0보다 큰 숫자여야 해요.' });
      exchangeRate = 0;
    }

    function numField(field, label, opts) {
      opts = opts || {};
      var n = parseNumber(raw[field]);
      if (isNaN(n)) {
        errors.push({ field: field, message: label + '에 숫자를 입력해 주세요.' });
        return 0;
      }
      var min = opts.min !== undefined ? opts.min : 0;
      if (n < min) {
        errors.push({ field: field, message: label + '은(는) ' + min + ' 이상이어야 해요.' });
        return min;
      }
      if (opts.max !== undefined && n > opts.max) {
        errors.push({ field: field, message: label + '은(는) ' + opts.max + ' 이하여야 해요.' });
        return opts.max;
      }
      return n;
    }

    var itemPrice = numField('itemPrice', '상품가', { min: 0 });
    var localShipping = numField('localShipping', '현지배송비', { min: 0 });
    var intlShipping = numField('intlShipping', '국제배송비', { min: 0 });
    var dutyRate = numField('dutyRate', '관세율', { min: 0, max: 100 });

    if (errors.length) {
      return {
        ok: false, errors: errors, input: null, taxSegments: [],
        itemValueKrw: null, intlKrw: null, assessmentKrw: null, dutyKrw: null,
        vatKrw: null, totalTaxKrw: null, totalKrw: null, dutyFree: null,
        limitUsd: null, limitKrw: null, itemValueUsd: null,
        remainingUsd: null, exceededUsd: null, remainingKrw: null, exceededKrw: null,
        effectiveRatePct: null
      };
    }

    /* 물품가격 = 물품대금 + 현지배송비(발송국 내 세금·내륙운임 포함) — 면세 한도 판정 기준 */
    var itemValueLocal = itemPrice + localShipping;
    var itemValueKrw = Math.round(itemValueLocal * exchangeRate);
    var intlKrw = Math.round(intlShipping * exchangeRate);
    /* 면세 한도(USD)는 국제배송비를 제외한 물품가격으로 판정 */
    var usdRate = currency.id === 'usd' ? exchangeRate : DEFAULT_USD_RATE;
    var itemValueUsd = itemValueKrw / usdRate;

    var method;
    var limitUsd;
    var forcedGeneral = false;
    var restrictedOverride = false;
    if (clearance.id === 'general') {
      method = 'general';
      limitUsd = GENERAL_LIMIT_USD;
    } else if (clearance.id === 'list') {
      if (category.listAllowed) {
        method = 'list';
        limitUsd = country.id === 'us' ? US_LIST_LIMIT_USD : GENERAL_LIMIT_USD;
      } else {
        method = 'general';
        limitUsd = GENERAL_LIMIT_USD;
        restrictedOverride = true;
      }
    } else {
      if (category.listAllowed) {
        method = 'list';
        limitUsd = country.id === 'us' ? US_LIST_LIMIT_USD : GENERAL_LIMIT_USD;
      } else {
        method = 'general';
        limitUsd = GENERAL_LIMIT_USD;
        forcedGeneral = true;
      }
    }

    var limitKrw = limitUsd * usdRate;
    var dutyFree = itemValueUsd <= limitUsd + 1e-9;

    /* 과세가격(CIF) = 물품가 + 국제배송비 (면세 한도 초과 시 전체 금액 과세) */
    var assessmentKrw = itemValueKrw + intlKrw;
    var dutyKrw = 0;
    var vatKrw = 0;
    if (!dutyFree) {
      dutyKrw = Math.round(assessmentKrw * dutyRate / 100);
      vatKrw = Math.round((assessmentKrw + dutyKrw) * VAT_RATE / 100);
    }
    var totalTaxKrw = dutyKrw + vatKrw;
    var totalKrw = assessmentKrw + totalTaxKrw;

    var remainingUsd = dutyFree ? Math.max(0, limitUsd - itemValueUsd) : 0;
    var exceededUsd = dutyFree ? 0 : Math.max(0, itemValueUsd - limitUsd);
    var remainingKrw = remainingUsd * usdRate;
    var exceededKrw = exceededUsd * usdRate;
    var effectiveRatePct = itemValueKrw > 0 ? (totalTaxKrw / itemValueKrw) * 100 : null;

    var clearanceName = method === 'list' ? '목록통관' : '일반통관';
    var reason;
    if (dutyFree) {
      if (method === 'list') reason = '목록통관 면세 한도 $' + limitUsd + ' 이내';
      else reason = '일반통관 소액면세 $' + GENERAL_LIMIT_USD + ' 이내';
    } else {
      reason = clearanceName + ' 면세 한도 $' + limitUsd + ' 초과';
    }

    return {
      ok: true,
      errors: [],
      input: {
        country: country.id,
        countryName: country.name,
        categoryId: category.id,
        categoryName: category.name,
        categoryNote: category.note,
        clearanceRequested: clearance.id,
        clearanceMethod: method,
        clearanceName: clearanceName,
        forcedGeneral: forcedGeneral,
        restrictedOverride: restrictedOverride,
        currency: currency.id,
        currencyCode: currency.code,
        currencySymbol: currency.symbol,
        currencyName: currency.name,
        exchangeRate: exchangeRate,
        usdRate: usdRate,
        itemPrice: itemPrice,
        localShipping: localShipping,
        intlShipping: intlShipping,
        dutyRate: dutyRate,
        vatRate: VAT_RATE
      },
      itemValueLocal: itemValueLocal,
      itemValueKrw: itemValueKrw,
      intlKrw: intlKrw,
      itemValueUsd: itemValueUsd,
      limitUsd: limitUsd,
      limitKrw: limitKrw,
      dutyFree: dutyFree,
      reason: reason,
      assessmentKrw: assessmentKrw,
      dutyKrw: dutyKrw,
      vatKrw: vatKrw,
      totalTaxKrw: totalTaxKrw,
      totalKrw: totalKrw,
      remainingUsd: remainingUsd,
      exceededUsd: exceededUsd,
      remainingKrw: remainingKrw,
      exceededKrw: exceededKrw,
      effectiveRatePct: effectiveRatePct
    };
  }

  /* 최종 총액 구성 비율 (경량 바 시각화용) */
  function taxSegments(res) {
    if (!res || !res.ok || !(res.totalKrw > 0)) return [];
    var base = res.totalKrw;
    var rows = [
      { id: 'item', label: '물품가', value: res.itemValueKrw, cls: 'is-b1' },
      { id: 'intl', label: '국제배송비', value: res.intlKrw, cls: 'is-b3' },
      { id: 'duty', label: '관세', value: res.dutyKrw, cls: 'is-b2' },
      { id: 'vat', label: '부가세', value: res.vatKrw, cls: 'is-b4' }
    ];
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].value > 0) {
        out.push({
          id: rows[i].id,
          label: rows[i].label,
          value: rows[i].value,
          cls: rows[i].cls,
          pct: clamp((rows[i].value / base) * 100, 0, 100)
        });
      }
    }
    return out;
  }

  function summaryText(res) {
    if (!res || !res.ok) return '';
    var inp = res.input;
    var cur = findCurrency(inp.currency);
    var lines = [];
    lines.push('[팔아남] 해외직구 관부가세·총액 계산 · ' + inp.countryName + ' · ' + inp.categoryName + ' · ' + inp.clearanceName + ' (면세 한도 $' + res.limitUsd + ')');
    lines.push('상품가: ' + formatLocal(inp.itemPrice, cur) + ' + 현지배송 ' + formatLocal(inp.localShipping, cur) + ' + 국제배송 ' + formatLocal(inp.intlShipping, cur));
    lines.push('적용 환율: 1 ' + inp.currencyCode + ' = ' + inp.exchangeRate.toLocaleString('ko-KR') + '원');
    lines.push('물품가액: ' + formatWon(res.itemValueKrw) + ' (' + formatUsd(res.itemValueUsd) + ') · 과세가격(CIF): ' + formatWon(res.assessmentKrw));
    if (res.dutyFree) {
      lines.push('결과: 면세 — ' + res.reason + ' (한도까지 ' + formatUsd(res.remainingUsd) + ' 남음)');
    } else {
      lines.push('관세(' + inp.dutyRate + '%): ' + formatWon(res.dutyKrw) + ' / 부가세(10%): ' + formatWon(res.vatKrw) + ' / 관부가세 합계: ' + formatWon(res.totalTaxKrw));
      lines.push('면세 한도 $' + res.limitUsd + ' 초과: +' + formatUsd(res.exceededUsd));
    }
    lines.push('최종 예상 총액: ' + formatWon(res.totalKrw));
    lines.push('※ 환율·관세율은 참고용 기본값이며 실제 고시환율·세관 품목분류에 따라 다를 수 있어요.');
    return lines.join('\n');
  }

  function oneLineSummary(res) {
    if (!res || !res.ok) return '';
    var inp = res.input;
    var cur = findCurrency(inp.currency);
    var head = '[팔아남 관부가세] ' + inp.countryName + ' · ' + inp.categoryName + ' · ' +
      formatLocal(inp.itemPrice, cur) + (inp.intlShipping > 0 ? '+배송 ' + formatLocal(inp.intlShipping, cur) : '');
    var body = res.dutyFree
      ? ' → 면세(' + inp.clearanceName + ' 한도 $' + res.limitUsd + ' 이내, ' + formatUsd(res.remainingUsd) + ' 남음)'
      : ' → ' + inp.clearanceName + ' 관세 ' + formatWon(res.dutyKrw) + ' + 부가세 ' + formatWon(res.vatKrw);
    return head + body + ' · 최종 ' + formatWon(res.totalKrw);
  }

  return {
    RATES_ASOF: RATES_ASOF,
    VAT_RATE: VAT_RATE,
    GENERAL_LIMIT_USD: GENERAL_LIMIT_USD,
    US_LIST_LIMIT_USD: US_LIST_LIMIT_USD,
    DEFAULT_USD_RATE: DEFAULT_USD_RATE,
    CURRENCIES: CURRENCIES,
    COUNTRIES: COUNTRIES,
    CLEARANCE_TYPES: CLEARANCE_TYPES,
    CATEGORIES: CATEGORIES,
    findCurrency: findCurrency,
    findCountry: findCountry,
    findCategory: findCategory,
    findClearance: findClearance,
    parseNumber: parseNumber,
    clamp: clamp,
    formatWon: formatWon,
    formatUsd: formatUsd,
    formatPercent: formatPercent,
    formatLocal: formatLocal,
    calcCustoms: calcCustoms,
    taxSegments: taxSegments,
    summaryText: summaryText,
    oneLineSummary: oneLineSummary
  };
});
