/* 팔아남 — 라이트/다크 테마 토글 (전 페이지 공통)
   - 저장 키: palnam.theme ('light' | 'dark'). 저장값이 없으면 OS 설정(prefers-color-scheme)을 따른다.
   - <html data-theme="..."> 속성으로 styles.css 토큰을 전환한다(head에서 먼저 실행해 깜빡임 방지).
   - 헤더의 #themeToggle 버튼이 있으면 클릭으로 전환, 없으면(개인정보처리방침 등) 적용만 한다. */
(function () {
  'use strict';
  var KEY = 'palnam.theme';
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function stored() {
    try {
      var v = window.localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : null;
    } catch (e) { return null; }
  }
  function systemTheme() { return mq && mq.matches ? 'dark' : 'light'; }
  function effective() { return stored() || systemTheme(); }
  function apply(theme) {
    root.setAttribute('data-theme', theme);
    var btn = document.getElementById('themeToggle');
    if (btn) {
      var dark = theme === 'dark';
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
      btn.setAttribute('title', dark ? '라이트 모드로 전환' : '다크 모드로 전환');
    }
  }
  function save(theme) {
    try { window.localStorage.setItem(KEY, theme); } catch (e) { /* 저장이 막혀도 화면 전환은 동작 */ }
  }
  apply(effective());

  function bind() {
    apply(effective());
    var btn = document.getElementById('themeToggle');
    if (btn && !btn.getAttribute('data-theme-bound')) {
      btn.setAttribute('data-theme-bound', '1');
      btn.addEventListener('click', function () {
        var next = effective() === 'dark' ? 'light' : 'dark';
        save(next);
        apply(next);
      });
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', function () { if (!stored()) apply(effective()); });
  }

  window.PalnamTheme = {
    KEY: KEY,
    get: effective,
    set: function (t) { save(t); apply(t); },
    apply: apply
  };
})();
