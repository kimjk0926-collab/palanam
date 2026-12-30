/*
 * 팔아남 (Palnam) — 중고거래 실마진 계산기 · 멀티 검색
 * core.js — 순수 계산/링크/포맷 로직 (DOM 의존 없음)
 * 브라우저: window.JunggoCore / Node·테스트: module.exports
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.JunggoCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* 플랫폼 프리셋 (기본값 · 2026-12 기준 공개 안내 기준, 화면에서 수정 가능) */
  var PLATFORMS = [
    {
      id: 'daangn',
      name: '당근마켓',
      feeRate: 0,
      flatFee: 0,
      feeFreeUnder: 0,
      feeOnShipping: false,
      note: '개인 간 거래 기본 수수료 0%. (2026-12 기준)'
    },
    {
      id: 'bunjang',
      name: '번개장터',
      feeRate: 6,
      flatFee: 0,
      feeFreeUnder: 0,
      feeOnShipping: false,
      note: '일반상점 판매 수수료 6%(2025-09-17~). 번개머니 입금 시 2.5% 추가 지급(실효 3.5%).'
    },
    {
      id: 'joongna',
      name: '중고나라',
      feeRate: 2.5,
      flatFee: 0,
      feeFreeUnder: 20000,
      feeOnShipping: false,
      note: '개인 판매자 2.5%(2026-07-28~). 상품 금액 2만 원 이하 거래는 수수료 0%.'
    },
    {
      id: 'custom',
      name: '직접 입력',
      feeRate: 0,
      flatFee: 0,
      feeFreeUnder: 0,
      feeOnShipping: false,
      note: '실제 적용되는 수수료율을 직접 입력하세요.'
    }
  ];

  function getPlatform(id) {
    for (var i = 0; i < PLATFORMS.length; i++) {
      if (PLATFORMS[i].id === id) return PLATFORMS[i];
    }
    return PLATFORMS[PLATFORMS.length - 1];
  }

  /* "1,200,000원", " 12.5 " 같은 입력을 숫자로. 빈 값은 0, 잘못된 값은 NaN */
  function parseNumber(value) {
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    if (value === null || value === undefined) return 0;
    var s = String(value).trim();
    if (s === '') return 0;
    s = s.replace(/[\s,₩원]/g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }

  function clamp(n, min, max) {
    return Math.min(Math.max(n, min), max);
  }

  function groupDigits(intText) {
    return intText.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function formatWon(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var rounded = Math.round(n);
    var neg = rounded < 0;
    var s = groupDigits(String(Math.abs(rounded)));
    return (neg ? '-' : '') + s + '원';
  }

  function formatPercent(n, digits) {
    if (typeof n !== 'number' || !isFinite(n)) return '—';
    var d = typeof digits === 'number' ? digits : 1;
    return n.toFixed(d) + '%';
  }

  function roundToStep(n, step) {
    var st = step > 0 ? step : 1;
    return Math.round(n / st) * st;
  }

  /*
   * calcMargin(raw)
   * raw: { platformId, purchaseCost, salePrice, buyerShipping, sellerShipping,
   *        packagingCost, otherCost, feeRate, flatFee, feeOnShipping,
   *        feeFreeUnder, targetProfit }
   * 반환: { ok, errors, input, fee, totalRevenue, totalCost, netProfit,
   *          marginRate, roi, breakEvenPrice, targetPrice }
   */
  function calcMargin(raw) {
    raw = raw || {};
    var errors = [];
    var platformId = raw.platformId || 'custom';
    var platform = getPlatform(platformId);

    function num(field, label, opts) {
      opts = opts || {};
      var rawVal = raw[field];
      var n = parseNumber(rawVal);
      if (isNaN(n)) {
        errors.push({ field: field, message: label + '에 숫자를 입력해 주세요.' });
        return 0;
      }
      if (opts.max !== undefined && n > opts.max) {
        errors.push({ field: field, message: label + '은(는) ' + opts.max + ' 이하여야 해요.' });
        return opts.max;
      }
      if (n < (opts.min !== undefined ? opts.min : 0)) {
        errors.push({ field: field, message: label + '은(는) ' + (opts.min !== undefined ? opts.min : 0) + ' 이상이어야 해요.' });
        return 0;
      }
      return n;
    }

    var purchaseCost = num('purchaseCost', '매입가');
    var salePrice = num('salePrice', '판매가');
    var buyerShipping = num('buyerShipping', '받는 배송비');
    var sellerShipping = num('sellerShipping', '내가 내는 택배비');
    var packagingCost = num('packagingCost', '포장비');
    var otherCost = num('otherCost', '기타 비용');
    var feeRate = num('feeRate', '수수료율', { min: 0, max: 100 });
    var flatFee = num('flatFee', '정액 수수료');
    var targetProfit = num('targetProfit', '목표 이익');

    var feeOnShipping = !!raw.feeOnShipping;
    var feeFreeUnder;
    if (raw.feeFreeUnder === undefined || raw.feeFreeUnder === null || raw.feeFreeUnder === '') {
      feeFreeUnder = platform.feeFreeUnder || 0;
    } else {
      var parsedFree = parseNumber(raw.feeFreeUnder);
      feeFreeUnder = isNaN(parsedFree) ? 0 : Math.max(parsedFree, 0);
    }

    var input = {
      platformId: platformId,
      platformName: platform.name,
      purchaseCost: purchaseCost,
      salePrice: salePrice,
      buyerShipping: buyerShipping,
      sellerShipping: sellerShipping,
      packagingCost: packagingCost,
      otherCost: otherCost,
      feeRate: feeRate,
      flatFee: flatFee,
      feeOnShipping: feeOnShipping,
      feeFreeUnder: feeFreeUnder,
      targetProfit: targetProfit
    };

    if (errors.length) {
      return {
        ok: false,
        errors: errors,
        input: input,
        fee: null,
        totalRevenue: null,
        totalCost: null,
        netProfit: null,
        marginRate: null,
        roi: null,
        breakEvenPrice: null,
        targetPrice: null
      };
    }

    function feeAt(price) {
      var waived = feeFreeUnder > 0 && price <= feeFreeUnder;
      var pct = waived ? 0 : feeRate;
      var base = feeOnShipping ? price + buyerShipping : price;
      var percentFee = Math.round(base * pct / 100);
      return {
        base: base,
        percentFee: percentFee,
        flatFee: flatFee,
        total: percentFee + flatFee,
        waived: waived
      };
    }

    function netAt(price) {
      var f = feeAt(price);
      return price + buyerShipping - (f.total + purchaseCost + sellerShipping + packagingCost + otherCost);
    }

    var MAX_PRICE = 1000000000000; // 1조 원: 현실적인 중고 거래 상한(정수 정밀도 2^53 안쪽)

    function minPriceFor(target) {
      if (netAt(0) >= target) return 0;
      if (netAt(MAX_PRICE) < target) return null; // 상한까지 올려도 불가(수수료율 100% 등)
      var hi = Math.min(MAX_PRICE, Math.max(1000000, Math.round((purchaseCost + sellerShipping + packagingCost + otherCost + flatFee + target) * 2)));
      var guard = 0;
      while (netAt(hi) < target && hi < MAX_PRICE && guard < 60) {
        hi = Math.min(MAX_PRICE, hi * 2);
        guard++;
      }
      if (netAt(hi) < target) return null;
      var lo = 0;
      while (lo < hi) {
        var mid = Math.floor((lo + hi) / 2);
        if (netAt(mid) >= target) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    }

    var fee = feeAt(salePrice);
    var totalRevenue = salePrice + buyerShipping;
    var totalCost = purchaseCost + fee.total + sellerShipping + packagingCost + otherCost;
    var netProfit = totalRevenue - totalCost;
    var marginRate = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : null;
    var roi = purchaseCost > 0 ? (netProfit / purchaseCost) * 100 : null;
    var breakEvenPrice = minPriceFor(0);
    var targetPrice = targetProfit > 0 ? minPriceFor(targetProfit) : null;

    return {
      ok: true,
      errors: [],
      input: input,
      fee: fee,
      totalRevenue: totalRevenue,
      totalCost: totalCost,
      netProfit: netProfit,
      marginRate: marginRate,
      roi: roi,
      breakEvenPrice: breakEvenPrice,
      targetPrice: targetPrice
    };
  }

  /* 키워드 → 중고 3사 검색 링크 */
  function buildSearchLinks(keyword) {
    var kw = String(keyword === undefined || keyword === null ? '' : keyword)
      .trim()
      .replace(/\s+/g, ' ');
    if (!kw) return [];
    var enc = encodeURIComponent(kw);
    return [
      {
        id: 'daangn',
        name: '당근마켓',
        url: 'https://www.daangn.com/kr/search/buy-sell/?q=' + enc,
        hint: '내 동네 기준 중고거래 검색'
      },
      {
        id: 'bunjang',
        name: '번개장터',
        url: 'https://m.bunjang.co.kr/search/products?q=' + enc,
        hint: '전국 검색 (모바일웹)'
      },
      {
        id: 'joongna',
        name: '중고나라',
        url: 'https://web.joongna.com/search/' + enc,
        hint: '전국 검색 (웹)'
      }
    ];
  }

  /* 시세 메모 목록 요약 */
  function analyzePrices(prices) {
    if (!Array.isArray(prices)) return null;
    var nums = [];
    for (var i = 0; i < prices.length; i++) {
      var n = typeof prices[i] === 'number' ? prices[i] : parseNumber(prices[i]);
      if (isFinite(n) && n > 0) nums.push(n);
    }
    if (!nums.length) return null;
    nums.sort(function (a, b) { return a - b; });
    var sum = 0;
    for (var j = 0; j < nums.length; j++) sum += nums[j];
    var mid = Math.floor(nums.length / 2);
    var median = nums.length % 2 === 1 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
    return {
      count: nums.length,
      min: nums[0],
      max: nums[nums.length - 1],
      avg: sum / nums.length,
      median: median,
      medianRounded: roundToStep(median, 1000)
    };
  }

  /* 결과 복사용 텍스트 */
  function summaryText(res) {
    if (!res || !res.ok) return '';
    var inp = res.input;
    var lines = [];
    lines.push('[팔아남] 중고 실마진 계산 · ' + inp.platformName + ' (수수료 ' + inp.feeRate + '%)');
    lines.push('판매가: ' + formatWon(inp.salePrice) + (inp.buyerShipping > 0 ? ' (+ 받는 배송비 ' + formatWon(inp.buyerShipping) + ')' : ''));
    lines.push('매입가: ' + formatWon(inp.purchaseCost));
    lines.push('수수료: ' + formatWon(res.fee.total) + (res.fee.waived ? ' (면제)' : ''));
    lines.push('택배비: ' + formatWon(inp.sellerShipping) + ' / 포장비: ' + formatWon(inp.packagingCost) + ' / 기타: ' + formatWon(inp.otherCost));
    lines.push('──────────');
    lines.push('순이익: ' + formatWon(res.netProfit) + (res.marginRate !== null ? ' (' + formatPercent(res.marginRate) + ')' : ''));
    if (res.breakEvenPrice !== null) lines.push('손익분기 판매가: ' + formatWon(res.breakEvenPrice));
    if (res.targetPrice !== null) lines.push('목표 이익 ' + formatWon(inp.targetProfit) + ' 판매가: ' + formatWon(res.targetPrice));
    lines.push('※ 수수료율은 기본값이며 실제와 다를 수 있어요.');
    return lines.join('\n');
  }

  /* 비용 구성 비율(결과 패널의 경량 바 시각화용) */
  function costSegments(res) {
    if (!res || !res.ok) return [];
    var inp = res.input;
    var rows = [
      { id: 'purchase', label: '매입가', value: inp.purchaseCost, cls: 'is-b1' },
      { id: 'fee', label: '수수료', value: res.fee.total, cls: 'is-b2' },
      { id: 'shipping', label: '택배비', value: inp.sellerShipping, cls: 'is-b3' },
      { id: 'packaging', label: '포장비', value: inp.packagingCost, cls: 'is-b4' },
      { id: 'other', label: '기타', value: inp.otherCost, cls: 'is-b5' }
    ];
    var base = res.totalRevenue > 0 ? res.totalRevenue : res.totalCost;
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].value > 0) {
        out.push({
          id: rows[i].id,
          label: rows[i].label,
          value: rows[i].value,
          cls: rows[i].cls,
          pct: base > 0 ? clamp((rows[i].value / base) * 100, 0, 100) : 0
        });
      }
    }
    if (res.netProfit > 0 && base > 0) {
      out.push({
        id: 'profit',
        label: '순이익',
        value: res.netProfit,
        cls: 'is-profit',
        pct: clamp((res.netProfit / base) * 100, 0, 100)
      });
    }
    return out;
  }

  /* 판매글·비교 메모에 붙여넣기 좋은 한 줄 요약 */
  function oneLineSummary(res) {
    if (!res || !res.ok) return '';
    var inp = res.input;
    var sign = res.netProfit > 0 ? '+' : '';
    return '[팔아남] ' + inp.platformName + ' 판매 ' + formatWon(inp.salePrice) +
      (inp.buyerShipping > 0 ? '(+배송 ' + formatWon(inp.buyerShipping) + ')' : '') +
      ' · 매입 ' + formatWon(inp.purchaseCost) +
      ' → 순이익 ' + sign + formatWon(res.netProfit) +
      (res.marginRate !== null ? ' (' + formatPercent(res.marginRate) + ')' : '') +
      (res.breakEvenPrice !== null ? ' · 손익분기 ' + formatWon(res.breakEvenPrice) : '');
  }

  return {
    PLATFORMS: PLATFORMS,
    getPlatform: getPlatform,
    parseNumber: parseNumber,
    clamp: clamp,
    formatWon: formatWon,
    formatPercent: formatPercent,
    roundToStep: roundToStep,
    calcMargin: calcMargin,
    buildSearchLinks: buildSearchLinks,
    analyzePrices: analyzePrices,
    summaryText: summaryText,
    costSegments: costSegments,
    oneLineSummary: oneLineSummary
  };
});
