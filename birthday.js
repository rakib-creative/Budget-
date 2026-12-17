/* Budget: birthday greeting.
   When today is the birthday saved in the user's profile, the app opens with a short animated wish (once per day).
   Self-contained: injects its own CSS and only reads S.prof.b (YYYY-MM-DD), the app language, the user and the passcode-lock state.
   Preview from the console: window.budgetBirthday(true) */
(function () {
  'use strict';
  var ROOT = null, tms = [], wl = null, shown = false;

  var bn = function () { try { return typeof S !== 'undefined' && S.lang === 'bn'; } catch (e) { return false; } };
  var L = function (e, b) { return bn() ? b : e; };
  var N = function (x) { x = String(x); return bn() ? x.replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }) : x; };
  var SKIP = /^(md|mohd|mohammad|mohammed|muhammad|mohamed|mst|mrs|mr|ms|dr|sk)\.?$/i;
  var first = function () {
    try {
      var n = (typeof pn === 'function' ? pn() : (typeof U !== 'undefined' && U && U.displayName)) || '', p = String(n).trim().split(/\s+/), k;
      for (k = 0; k < p.length; k++) if (p[k].length > 1 && !SKIP.test(p[k]) && p[k].indexOf('@') < 0) return p[k];
    } catch (e) {}
    return '';
  };
  var ord = function (n) { var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var dkey = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var leap = function (y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; };

  /* is today the saved birthday? (29 February birthdays are celebrated on 28 February in other years) */
  function today() {
    try {
      var b = typeof S !== 'undefined' && S.prof && S.prof.b; if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b)) return -1;
      var d = new Date(), y = +b.slice(0, 4), m = +b.slice(5, 7), dd = +b.slice(8, 10);
      if (m === 2 && dd === 29 && !leap(d.getFullYear())) dd = 28;
      if (d.getMonth() + 1 === m && d.getDate() === dd) return Math.max(0, d.getFullYear() - y);
    } catch (e) {}
    return -1;
  }
  var storeKey = function () { try { return 'bday_' + (typeof U !== 'undefined' && U ? U.uid : 'x'); } catch (e) { return 'bday_x'; } };

  var CSS = '' +
  '#bdy{position:fixed;inset:0;z-index:3100;display:flex;flex-direction:column;align-items:center;color:#fff;font-family:inherit;overflow:hidden;background:radial-gradient(ellipse at 50% 38%,#7b3fb8 0,#3b1f78 48%,#1b1240 100%);opacity:0;animation:bdfi .6s forwards;user-select:none;-webkit-user-select:none}' +
  '@keyframes bdfi{to{opacity:1}}#bdy.out{animation:bdfo .4s forwards}@keyframes bdfo{to{opacity:0}}' +
  '.bdy-glow{position:absolute;left:50%;top:44%;width:120vmin;height:120vmin;margin:-60vmin 0 0 -60vmin;background:conic-gradient(from 0deg,rgba(255,214,102,.0),rgba(255,214,102,.16),rgba(255,214,102,0),rgba(255,120,180,.14),rgba(255,214,102,0));border-radius:50%;animation:bdrot 14s linear infinite;pointer-events:none}@keyframes bdrot{to{transform:rotate(360deg)}}' +
  '.bdy-x{position:absolute;right:14px;top:calc(env(safe-area-inset-top,0px) + 14px);width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:20px;line-height:1;cursor:pointer;z-index:6}' +
  /* bunting */
  '.bdy-fl{position:absolute;left:0;right:0;top:0;height:64px;pointer-events:none;z-index:3}.bdy-fl svg{width:100%;height:100%;display:block;transform-origin:50% 0;animation:bdfl .9s cubic-bezier(.3,1.5,.5,1) both}@keyframes bdfl{from{transform:translateY(-70px)}}' +
  /* balloons + confetti */
  '.bdy-b{position:absolute;bottom:-140px;width:54px;height:70px;z-index:1;animation:bdbl var(--t) var(--d) ease-in infinite}.bdy-b i{display:block;width:100%;height:100%;border-radius:50% 50% 48% 48%/55% 55% 45% 45%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.65),rgba(255,255,255,0) 34%),var(--c);box-shadow:inset -6px -8px 14px rgba(0,0,0,.18)}.bdy-b:after{content:"";position:absolute;left:50%;top:100%;width:1.5px;height:60px;background:rgba(255,255,255,.55);transform:translateX(-50%)}' +
  '@keyframes bdbl{0%{transform:translate(0,0) rotate(-4deg)}25%{transform:translate(18px,-30vh) rotate(5deg)}50%{transform:translate(-14px,-62vh) rotate(-5deg)}75%{transform:translate(16px,-96vh) rotate(4deg)}100%{transform:translate(0,-140vh) rotate(0)}}' +
  '.bdy-c{position:absolute;top:-16px;width:9px;height:14px;border-radius:2px;background:var(--c);z-index:2;opacity:.95;animation:bdcf var(--t) var(--d) linear infinite}@keyframes bdcf{from{transform:translate(0,0) rotate(0)}to{transform:translate(var(--x),112vh) rotate(var(--r))}}' +
  '.bdy-p{position:absolute;left:50%;top:48%;width:9px;height:13px;border-radius:2px;background:var(--c);z-index:5;opacity:0;animation:bdpf 1.7s ease-out both}@keyframes bdpf{0%{opacity:1;transform:translate(0,0) rotate(0)}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--r))}}' +
  /* stage / cake */
  '.bdy-st{position:relative;flex:1;min-height:0;width:100%;max-width:520px;display:flex;align-items:flex-end;justify-content:center;z-index:4;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '.bdy-ck{width:min(78%,330px);margin-bottom:2%;animation:bdck 1s .5s cubic-bezier(.3,1.4,.5,1) both}.bdy-ck svg{width:100%;display:block;overflow:visible}@keyframes bdck{from{opacity:0;transform:translateY(120px) scale(.85)}}' +
  '.bdy-fm{transform-box:fill-box;transform-origin:50% 100%;animation:bdfm .22s ease-in-out infinite alternate,bdfi2 .5s var(--d) both}.bdy-fm.o{animation:bdoff .5s forwards}@keyframes bdfm{from{transform:scale(1,1) rotate(-3deg)}to{transform:scale(.92,1.1) rotate(3deg)}}@keyframes bdfi2{from{opacity:0;transform:scale(0)}}@keyframes bdoff{to{opacity:0;transform:scale(.2) translateY(-6px)}}' +
  '.bdy-sm{opacity:0;transform-box:fill-box;transform-origin:50% 100%}.o~.bdy-sm,.bdy-sm.o{animation:bdsm 1.4s forwards}@keyframes bdsm{0%{opacity:.7;transform:translateY(0) scale(.6)}100%{opacity:0;transform:translateY(-34px) scale(1.5)}}' +
  '.bdy-tip{position:absolute;left:0;right:0;top:10%;padding:0 28px;text-align:center;line-height:1.5;font-size:14.5px;opacity:.92;animation:bdup .6s 2.4s both,bdpulse 1.8s 3s ease-in-out infinite;pointer-events:none}@keyframes bdpulse{50%{opacity:.5}}' +
  /* captions */
  '.bdy-cap{position:relative;z-index:5;width:100%;max-width:520px;padding:6px 24px calc(env(safe-area-inset-bottom,0px) + 26px);text-align:center;min-height:210px}' +
  '.bdy-cap h1{margin:0 0 8px;font-size:30px;line-height:1.18;font-weight:800;letter-spacing:-.3px}.bdy-cap h1 span{display:inline-block;animation:bdlt .7s cubic-bezier(.3,1.7,.5,1) both}@keyframes bdlt{from{opacity:0;transform:translateY(30px) scale(.4) rotate(-14deg)}}' +
  '.bdy-cap h1 em{font-style:normal;color:#ffd166}.bdy-ag{display:inline-block;margin:0 0 8px;padding:5px 14px;border-radius:99px;background:rgba(255,255,255,.16);font-size:14px;font-weight:700;animation:bdup .6s both}' +
  '.bdy-wi{margin:0 auto;width:100%;max-width:420px;box-sizing:border-box;font-size:16.5px;line-height:1.6;min-height:78px}.bdy-wi:after{content:"|";opacity:.7;animation:bdbk .8s steps(1) infinite}.bdy-wi.dn:after{display:none}@keyframes bdbk{50%{opacity:0}}' +
  '.bdy-sg{margin-top:6px;font-size:13.5px;opacity:0;font-style:italic;color:#ffd9a0}.bdy-sg.on{animation:bdup .8s both}' +
  '.bdy-bt{margin-top:14px;display:flex;gap:10px;justify-content:center;opacity:0;pointer-events:none}.bdy-bt.on{opacity:1;pointer-events:auto;animation:bdup .6s both}.bdy-bt button{border:0;border-radius:99px;padding:11px 24px;font:inherit;font-weight:800;font-size:15px;cursor:pointer}.bdy-bt .a{background:#ffd166;color:#3b1f78}.bdy-bt .b{background:rgba(255,255,255,.18);color:#fff}' +
  '@keyframes bdup{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}' +
  '@media (max-height:640px){.bdy-ck{width:min(60%,250px)}.bdy-cap{min-height:190px}.bdy-cap h1{font-size:25px}}';

  var COL = ['#ff5d8f', '#ffd166', '#4fd1aa', '#5aa9ff', '#b57bff', '#ff8a4c'];
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var later = function (f, ms) { tms.push(setTimeout(f, ms)); };

  function bunting() {
    var f = '', w = 360, n = 10, i, x;
    for (i = 0; i < n; i++) { x = i * (w / n) + 6; f += '<path d="M' + x + ' ' + (6 + Math.sin(i / 1.5) * 4) + ' l' + (w / n - 12) + ' 0 l-' + (w / n - 12) / 2 + ' 28z" fill="' + COL[i % COL.length] + '"/>'; }
    return '<svg viewBox="0 0 360 44" preserveAspectRatio="none"><path d="M0 6 Q180 22 360 6" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.5"/>' + f + '</svg>';
  }
  function cake(age) {
    var cs = ['#ff5d8f', '#ffd166', '#4fd1aa'], c = '', i;
    for (i = 0; i < 3; i++) {
      var x = 112 + i * 48;
      c += '<rect x="' + x + '" y="62" width="9" height="34" rx="3" fill="' + cs[i] + '"/><path d="M' + (x + 4.5) + ' 62 q-7 -14 0 -26 q7 12 0 26z" class="bdy-fm" style="--d:' + (1.4 + i * 0.25) + 's" fill="#ffb02e"/><path d="M' + (x + 4.5) + ' 59 q-3.5 -7 0 -13 q3.5 6 0 13z" class="bdy-fm" style="--d:' + (1.5 + i * 0.25) + 's" fill="#fff3b0"/>' +
        '<circle class="bdy-sm" cx="' + (x + 4.5) + '" cy="40" r="5" fill="rgba(255,255,255,.7)"/>';
    }
    return '<svg viewBox="0 0 300 250" aria-hidden="true"><ellipse cx="150" cy="238" rx="132" ry="9" fill="rgba(0,0,0,.25)"/>' +
      '<rect x="22" y="176" width="256" height="56" rx="14" fill="#c94c7c"/><rect x="22" y="176" width="256" height="18" rx="9" fill="#ff7aa8"/>' +
      '<rect x="52" y="126" width="196" height="56" rx="13" fill="#f0a74a"/><rect x="52" y="126" width="196" height="17" rx="8" fill="#ffd166"/>' +
      '<rect x="84" y="94" width="132" height="38" rx="12" fill="#7d5bd6"/><rect x="84" y="94" width="132" height="14" rx="7" fill="#a58bff"/>' +
      '<g fill="#fff"><path d="M30 186 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 q8 16 16 0 v-6 h-224z" opacity=".9"/></g>' +
      '<g fill="#ffd166"><circle cx="70" cy="212" r="4"/><circle cx="108" cy="216" r="4"/><circle cx="150" cy="212" r="4"/><circle cx="192" cy="216" r="4"/><circle cx="230" cy="212" r="4"/></g>' +
      '<text x="150" y="162" text-anchor="middle" font-size="26" font-weight="800" fill="#fff" font-family="inherit">' + (age > 0 && age < 130 ? age : '') + '</text>' + c + '</svg>';
  }
  function balloons() {
    var h = '', i;
    for (i = 0; i < 12; i++) h += '<div class="bdy-b" style="left:' + Math.round(rnd(2, 90)) + '%;--c:' + COL[i % COL.length] + ';--t:' + rnd(9, 15).toFixed(1) + 's;--d:' + rnd(0, 6).toFixed(1) + 's"><i></i></div>';
    return h;
  }
  function rain(n) {
    var h = '', i;
    for (i = 0; i < n; i++) h += '<i class="bdy-c" style="left:' + Math.round(rnd(0, 100)) + '%;--c:' + COL[i % COL.length] + ';--t:' + rnd(5, 9).toFixed(1) + 's;--d:' + rnd(0, 7).toFixed(1) + 's;--x:' + Math.round(rnd(-60, 60)) + 'px;--r:' + Math.round(rnd(180, 720)) + 'deg"></i>';
    return h;
  }
  function burst(n) {
    var i, a, r, e;
    for (i = 0; i < n; i++) {
      a = rnd(0, Math.PI * 2); r = rnd(90, 260); e = document.createElement('i'); e.className = 'bdy-p';
      e.style.cssText = '--c:' + COL[i % COL.length] + ';--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r - 40) + 'px;--r:' + Math.round(rnd(200, 700)) + 'deg;animation-delay:' + (i % 6) * 0.03 + 's';
      ROOT.appendChild(e); (function (el) { later(function () { el.remove(); }, 2000); })(e);
    }
  }

  function wishes() {
    return [
      [L('May this year bring you calm days, smart savings and every dream you are working towards.', 'এই বছরটা আপনার জন্য শান্তির দিন, সঞ্চয়ের সাফল্য আর স্বপ্ন পূরণের হোক।')],
      [L('Wishing you good health, a happy heart and a wallet that always has room for joy.', 'সুস্বাস্থ্য, হাসিখুশি মন আর আনন্দের জন্য সবসময় জায়গা থাকা একটা ভরা মানিব্যাগ কামনা করি।')],
      [L('A new year, a new chapter. May every taka you save bring you closer to what you love.', 'নতুন বছর, নতুন অধ্যায়। আপনার জমানো প্রতিটি টাকা আপনাকে ভালোবাসার স্বপ্নের আরও কাছে নিয়ে যাক।')]
    ];
  }

  /* split into letters without breaking Bengali conjuncts and vowel signs (grapheme clusters); falls back to words */
  function pieces(t) {
    try { if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter(bn() ? 'bn' : 'en', { granularity: 'grapheme' }).segment(t), function (x) { return x.segment; }); } catch (e) {}
    return bn() ? t.split(/(\s+)/) : t.split('');
  }
  function esc(x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function wake() { try { if (navigator.wakeLock && !wl) navigator.wakeLock.request('screen').then(function (l) { if (!ROOT) l.release(); else wl = l; }).catch(function () {}); } catch (e) {} }
  function unwake() { try { if (wl) { wl.release(); wl = null; } } catch (e) {} }

  function close() {
    tms.forEach(clearTimeout); tms = []; unwake();
    if (!ROOT) return;
    var r = ROOT; ROOT = null; r.classList.add('out'); setTimeout(function () { r.remove(); }, 420);
    document.removeEventListener('keydown', key);
    document.documentElement.style.overflow = document.body.style.overflow = '';
  }
  function key(e) { if (e.key === 'Escape') close(); }

  function show(age, force) {
    if (ROOT) return;
    if (!document.getElementById('bdy-css')) { var st = document.createElement('style'); st.id = 'bdy-css'; st.textContent = CSS; document.head.appendChild(st); }
    var n = first(), w = wishes()[(new Date().getFullYear() + new Date().getDate()) % 3][0], blown = false;
    ROOT = document.createElement('div'); ROOT.id = 'bdy'; ROOT.setAttribute('role', 'dialog'); ROOT.setAttribute('aria-modal', 'true'); ROOT.setAttribute('aria-label', L('Happy birthday', 'শুভ জন্মদিন'));
    var title = L('Happy Birthday', 'শুভ জন্মদিন'), letters = pieces(n ? title + ', ' + n + '!' : title + '!').map(function (c, i) { return /^\s+$/.test(c) ? ' ' : '<span style="animation-delay:' + (0.9 + i * 0.045).toFixed(2) + 's">' + esc(c) + '</span>'; }).join('');
    ROOT.innerHTML = '<div class="bdy-glow"></div><div class="bdy-fl">' + bunting() + '</div>' + balloons() + rain(matchMedia('(prefers-reduced-motion: reduce)').matches ? 10 : 34) +
      '<button class="bdy-x" aria-label="' + L('Close', 'বন্ধ') + '">✕</button>' +
      '<div class="bdy-st" id="bdy-st"><div class="bdy-tip">' + L('Make a wish, then tap the cake to blow out the candles', 'মনে মনে একটা ইচ্ছা করুন, তারপর কেকে চাপ দিয়ে মোমবাতি নিভান') + '</div><div class="bdy-ck">' + cake(age) + '</div></div>' +
      '<div class="bdy-cap"><h1>' + letters + '</h1><div id="bdy-ag"></div><p class="bdy-wi" id="bdy-wi"></p><div class="bdy-sg" id="bdy-sg">' + L('With love, your Budget app', 'ভালোবাসায়, আপনার Budget অ্যাপ') + '</div>' +
      '<div class="bdy-bt" id="bdy-bt"><button class="a" data-b="x">' + L('Thank you', 'ধন্যবাদ') + '</button><button class="b" data-b="re">' + L('Again', 'আবার') + '</button></div></div>';
    document.body.appendChild(ROOT); document.documentElement.style.overflow = document.body.style.overflow = 'hidden'; document.addEventListener('keydown', key); wake();
    try { if (!force) localStorage.setItem(storeKey(), key2()); } catch (e) {}

    function type(el, txt, done) { var i = 0; (function t() { if (!ROOT) return; el.textContent = txt.slice(0, ++i); if (i < txt.length) later(t, 32); else { el.classList.add('dn'); done && done(); } })(); }
    function blow() {
      if (blown || !ROOT) return; blown = true;
      ROOT.querySelectorAll('.bdy-fm').forEach(function (f) { f.classList.add('o'); });
      ROOT.querySelectorAll('.bdy-sm').forEach(function (f) { f.classList.add('o'); });
      var tip = ROOT.querySelector('.bdy-tip'); if (tip) tip.remove();
      burst(70); later(function () { burst(50); }, 700);
      if (age > 0 && age < 130) ROOT.querySelector('#bdy-ag').innerHTML = '<span class="bdy-ag">' + L(ord(age) + ' birthday', N(age) + 'তম জন্মদিন') + '</span>';
      later(function () { type(ROOT.querySelector('#bdy-wi'), w, function () { ROOT.querySelector('#bdy-sg').classList.add('on'); later(function () { ROOT.querySelector('#bdy-bt').classList.add('on'); }, 500); }); }, 500);
    }
    ROOT.querySelector('#bdy-st').addEventListener('click', blow);
    ROOT.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-b]'), x = e.target.closest && e.target.closest('.bdy-x');
      if (x || (b && b.getAttribute('data-b') === 'x')) return close();
      if (b && b.getAttribute('data-b') === 're') { close(); setTimeout(function () { show(age, true); }, 450); }
    });
    later(blow, 11000); /* if nobody taps, the candles blow out by themselves */
  }
  function key2() { return dkey(new Date()); }

  /* check on start and then every few seconds: wait until the user is in, the lock screen is gone and no sheet is open */
  function check() {
    try {
      if (shown || ROOT || typeof U === 'undefined' || !U) return;
      var age = today(); if (age < 0) return;
      if (localStorage.getItem(storeKey()) === key2()) { shown = true; return; }
      var pl = document.getElementById('pl'), m = document.getElementById('m'), lo = document.getElementById('lo');
      if ((pl && !pl.hidden) || (lo && !lo.hidden) || (m && !m.hidden) || document.hidden) return;
      shown = true; show(age);
    } catch (e) {}
  }

  window.budgetBirthday = function (force) {
    var age = 0; try { age = Math.max(0, new Date().getFullYear() - (+S.prof.b.slice(0, 4))); } catch (e) {}
    show(age, !!force);
  };
  setInterval(check, 3000); setTimeout(check, 1500);
})();
