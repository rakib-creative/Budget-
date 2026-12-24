/* net.js - keeps the app usable on 2G and weak Wi-Fi.
   Loaded before app.js. It does five things:
   1. watches the connection (offline / slow / fast) and sets <html data-net="...">
   2. wraps fetch(): a time limit until the server answers (longer on slow links), and
      quiet retries for GET requests; POST requests are never repeated
   3. low-data mode: stops decorative animations and blur, saves to the cloud in bigger batches
   4. retry back-off for the cloud save (8s, 16s, 32s ... up to 60s)
   5. a small bar that says "offline" or "slow network" so the person is never left guessing
   Low-data mode can be Auto (default), On or Off from Settings. */
(function () {
  'use strict';
  var root = document.documentElement;
  var cn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  var MODE_KEY = 'hishab.net';
  var mode = 'auto';
  try { mode = localStorage.getItem(MODE_KEY) || 'auto'; } catch (e) {}
  if (mode !== 'on' && mode !== 'off') mode = 'auto';

  var slowUntil = 0;        // measured slowness: stays "slow" until this time
  var bad = 0;              // consecutive failed or timed-out requests
  var q = 'fast';           // 'fast' | 'slow' | 'offline'
  var backoffN = 0;
  var shownSlow = false;
  var barT = 0;

  function reported() {
    if (!cn) return false;
    var t = cn.effectiveType || '';
    if (cn.saveData) return true;
    if (/(^|-)2g$/.test(t)) return true;
    if (t === '3g' && cn.downlink && cn.downlink < 1) return true;
    if (cn.rtt && cn.rtt > 1500) return true;
    if (cn.downlink && cn.downlink > 0 && cn.downlink < 0.5) return true;
    return false;
  }
  function calc() {
    if (navigator.onLine === false) return 'offline';
    if (mode === 'on') return 'slow';
    if (mode === 'off') return 'fast';
    return (reported() || Date.now() < slowUntil) ? 'slow' : 'fast';
  }
  function lang() {
    try { if (typeof S !== 'undefined' && S && S.lang) return S.lang; } catch (e) {}
    return (root.lang || 'bn').slice(0, 2);
  }
  function L(e, b) { return lang() === 'bn' ? b : e; }

  /* ---------- the little bar ---------- */
  var bar = null;
  function ensureBar() {
    if (bar || !document.body) return bar;
    bar = document.createElement('div');
    bar.id = 'netbar'; bar.className = 'netbar'; bar.hidden = true; bar.setAttribute('role', 'status');
    bar.onclick = function () { hideBar(); };
    document.body.appendChild(bar);
    return bar;
  }
  function showBar(kind, text, ms) {
    var b = ensureBar(); if (!b) return;
    clearTimeout(barT);
    b.className = 'netbar ' + kind; b.textContent = text; b.hidden = false;
    if (ms) barT = setTimeout(hideBar, ms);
  }
  function hideBar() { clearTimeout(barT); if (bar) bar.hidden = true; }

  function apply(prev) {
    root.setAttribute('data-net', q);
    root.classList.toggle('net-lite', q === 'slow');
    try { window.dispatchEvent(new CustomEvent('netchange', { detail: { q: q, prev: prev } })); } catch (e) {}
    if (q === 'offline') {
      showBar('off', L('Offline: your entries are saved on this device and sync by themselves when the internet is back.',
        'অফলাইন: আপনার এন্ট্রি এই ডিভাইসে সেভ থাকছে, ইন্টারনেট এলে নিজে নিজে সিঙ্ক হবে।'));
    } else if (prev === 'offline') {
      showBar('on', L('Back online. Syncing…', 'আবার অনলাইন। সিঙ্ক হচ্ছে…'), 2800);
    } else if (q === 'slow' && !shownSlow) {
      shownSlow = true;
      showBar('slow', L('Slow network: low-data mode is on (fewer animations, bigger batches). Tap to hide.',
        'ধীর নেটওয়ার্ক: কম-ডেটা মোড চালু (কম অ্যানিমেশন, ডেটা একসাথে সেভ)। লুকাতে চাপুন।'), 6000);
    } else if (q === 'fast' && prev === 'slow') {
      hideBar();
    }
  }
  function refresh() {
    var n = calc();
    if (n === q) return;
    var p = q; q = n; apply(p);
  }

  /* ---------- fetch with a time limit and quiet retries ---------- */
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  var SKIP = /(^|\.)(firestore\.googleapis\.com|firebaseio\.com)$/;
  var LONG = /groq\.com$|generativelanguage\.googleapis\.com$|workers\.dev$/;
  function hostOf(u) { try { return new URL(u, location.href).hostname; } catch (e) { return ''; } }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function note(ok, dt, quickAsk, mine) {
    if (ok) {
      bad = 0;
      if (quickAsk && dt > 7000) { slowUntil = Date.now() + 5 * 60 * 1000; refresh(); }
    } else if (mine && navigator.onLine !== false) {
      bad++;
      if (bad >= 2) { slowUntil = Date.now() + 5 * 60 * 1000; refresh(); }
    }
  }
  if (origFetch) {
    window.fetch = function (input, init) {
      try {
        if (typeof input !== 'string' && !(typeof URL !== 'undefined' && input instanceof URL)) return origFetch(input, init);
        init = init || {};
        if (init.signal) return origFetch(input, init);        // the caller manages its own time limit
        var url = String(input), host = hostOf(url);
        if (SKIP.test(host)) return origFetch(input, init);
        var method = String(init.method || 'GET').toUpperCase();
        var again = method === 'GET' || method === 'HEAD';
        var long = LONG.test(host), mine = host === location.hostname || /workers\.dev$/.test(host);
        var maxTries = again ? 3 : 1;
        var attempt = function (n) {
          var ctl = new AbortController(), t0 = Date.now();
          var limit = long ? (q === 'slow' ? 120000 : 90000) : (q === 'slow' ? 60000 : 25000);
          var to = setTimeout(function () { ctl.abort(); }, limit);
          var o2 = {}; for (var k in init) o2[k] = init[k]; o2.signal = ctl.signal;
          return origFetch(input, o2).then(function (r) {
            clearTimeout(to); note(true, Date.now() - t0, !long, mine); return r;
          }, function (e) {
            clearTimeout(to); note(false, 0, false, mine);
            if (again && n + 1 < maxTries && navigator.onLine !== false) {
              return wait(600 * Math.pow(2, n) + Math.floor(Math.random() * 300)).then(function () { return attempt(n + 1); });
            }
            throw e;
          });
        };
        return attempt(0);
      } catch (e) { return origFetch(input, init); }
    };
  }

  /* ---------- public helpers used by app.js ---------- */
  window.NET = {
    q: function () { return q; },
    slow: function () { return q === 'slow'; },
    offline: function () { return q === 'offline'; },
    /* wait before saving to the cloud: bigger batches on a slow link */
    delay: function (ms) { return q === 'slow' ? Math.max(ms, 3000) : ms; },
    /* wait before retrying a failed cloud save: 8s, 16s, 32s ... 60s */
    backoff: function () { var d = Math.min(60000, 8000 * Math.pow(2, backoffN)); backoffN = Math.min(backoffN + 1, 4); return d; },
    ok: function () { backoffN = 0; },
    mode: function () { return mode; },
    setMode: function (m) {
      mode = (m === 'on' || m === 'off') ? m : 'auto';
      try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
      if (mode !== 'auto') slowUntil = 0;
      shownSlow = mode === 'on' ? false : shownSlow;
      refresh();
    }
  };

  /* ---------- styles (kept here so the file works alone) ---------- */
  var st = document.createElement('style');
  st.textContent =
    '.netbar{position:fixed;left:0;right:0;top:0;z-index:99998;padding:calc(6px + env(safe-area-inset-top,0px)) 14px 6px;text-align:center;font:600 12.5px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25);cursor:pointer}' +
    '.netbar[hidden]{display:none}.netbar.off{background:#b45309}.netbar.on{background:#0f9d7a}.netbar.slow{background:#475569}' +
    /* low-data mode: no decorative motion or blur, lighter shadows */
    'html.net-lite *,html.net-lite *::before,html.net-lite *::after{animation-duration:.001s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.001s!important;transition-delay:0s!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;scroll-behavior:auto!important}' +
    'html.net-lite .sheet,html.net-lite .card{box-shadow:none!important}';
  (document.head || root).appendChild(st);

  /* ---------- events ---------- */
  window.addEventListener('online', function () { bad = 0; refresh(); });
  window.addEventListener('offline', refresh);
  if (cn && cn.addEventListener) cn.addEventListener('change', refresh);
  // first reading as soon as the page body exists
  function boot() { q = calc(); apply('fast'); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
