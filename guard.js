/* guard.js - data safety and error handling for Budget.
   Goals: your records must never be lost silently.
   1. Keeps restore points (copies of your data on this device) before anything replaces it.
   2. Asks before an upload/download that would shrink your data a lot, and never uploads an empty
      or default copy before the cloud copy has been read.
   3. Tells you when saving to the cloud keeps failing (the data stays safe on the phone).
   4. Records errors (no personal data) so a problem can be investigated.
   5. Settings > Data safety: sync status, restore points, backup download, error log.
   Loaded before app.js; it only touches app variables inside functions, at call time. */
(function () {
  'use strict';
  var GD = {}, W = window;
  var L = function (e, b) { try { return S.lang === 'bn' ? b : e; } catch (x) { return e; } };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  var uid = function () { try { return U && U.uid ? U.uid : ''; } catch (e) { return ''; } };
  var KB = function () { return 'hishab.bk.' + uid(); };
  var KC = function () { return 'hishab.cnt.' + uid(); };
  var KS = function () { return 'hishab.sync.' + uid(); };
  var KE = 'hishab.errlog';
  var MAX_BK = 4, MAX_SIZE = 1500000, EVERY = 6 * 3600 * 1000;
  var esc_ = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var count = function (o) { try { return (o && o.recs && o.recs.length) || 0; } catch (e) { return 0; } };
  var parse = function (str) { try { var o = JSON.parse(str); return o && o.cats ? o : null; } catch (e) { return null; } };
  var fmtT = function (t) { try { return new Date(t).toLocaleString(S.lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

  /* ---------- error log (message, file name and line only; nothing you typed) ---------- */
  var errs = function () { try { return JSON.parse(lsGet(KE) || '[]') || []; } catch (e) { return []; } };
  var lastMsg = '', lastAt = 0;
  function logErr(kind, msg, where) {
    try {
      msg = String(msg || '').slice(0, 200);
      if (!msg || /ResizeObserver|Script error\.?$|extension|chrome-extension|moz-extension/i.test(msg + ' ' + (where || ''))) return;
      var now = Date.now();
      if (msg === lastMsg && now - lastAt < 5000) return;
      lastMsg = msg; lastAt = now;
      var a = errs(); a.push({ t: now, k: kind, m: msg, w: String(where || '').slice(0, 80) });
      lsSet(KE, JSON.stringify(a.slice(-40)));
    } catch (e) {}
  }
  GD.log = function (kind, e) { logErr(kind, e && (e.code ? e.code + ' ' : '') + (e && e.message || e), ''); };
  W.addEventListener('error', function (ev) {
    var f = String(ev.filename || '').split('/').pop().split('?')[0];
    logErr('js', ev.message, f ? f + ':' + (ev.lineno || 0) : '');
  });
  W.addEventListener('unhandledrejection', function (ev) {
    var r = ev.reason; logErr('promise', r && (r.code ? r.code + ' ' : '') + (r && r.message || r), '');
  });

  /* ---------- restore points ---------- */
  var bks = function () { try { return JSON.parse(lsGet(KB()) || '[]') || []; } catch (e) { return []; } };
  function backup(reason, str) {
    try {
      if (!uid()) return false;
      if (!str) str = JSON.stringify(S);
      if (str.length > MAX_SIZE) return false;
      var o = parse(str); if (!o) return false;
      var a = bks();
      if (a.length && a[a.length - 1].s === str) return true;
      a.push({ t: Date.now(), r: reason, n: count(o), s: str });
      /* keep the newest few, but always keep the one with the most entries so the best copy is never pushed out */
      while (a.length > MAX_BK) {
        var best = 0; a.forEach(function (x, i) { if (x.n > a[best].n) best = i; });
        var drop = best === 0 ? 1 : 0; a.splice(drop, 1);
      }
      var tries = 0;
      while (!lsSet(KB(), JSON.stringify(a)) && a.length > 1 && tries++ < 4) { var b2 = 0; a.forEach(function (x, i) { if (x.n > a[b2].n) b2 = i; }); a.splice(b2 === 0 ? 1 : 0, 1); }
      return true;
    } catch (e) { return false; }
  }
  GD.backup = backup;

  /* damaged local data: keep the raw text instead of letting it be replaced silently */
  function scanCorrupt() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!/^hishab\.v1(\.|$)/.test(k)) continue;
        var raw = lsGet(k);
        if (raw && !parse(raw)) {
          lsSet('hishab.corrupt.' + k.replace(/[^a-z0-9.]/gi, '') + '.' + Date.now(), raw.slice(0, MAX_SIZE));
          logErr('data', 'unreadable local data kept aside', k.slice(0, 20));
        }
      }
    } catch (e) {}
  }
  scanCorrupt();

  /* ---------- the cloud copy is about to replace this device's data ---------- */
  GD.okReplace = function (str, n) {
    try {
      var mine = typeof S !== 'undefined' ? S : null, mc = count(mine), nc = count(n);
      if (mc) backup('before-cloud');
      if (mc >= 5 && nc < mc * 0.5) {
        backup('cloud-copy', str);
        logErr('data', 'cloud copy has fewer entries (' + nc + ' vs ' + mc + ')', '');
        var keep = confirm(L('The cloud copy has only ' + nc + ' entries, but this device has ' + mc + '.\n\nOK = keep this device\'s data and upload it (recommended)\nCancel = use the cloud copy (this device\'s copy is saved as a restore point)',
          'ক্লাউডের কপিতে মাত্র ' + nc + 'টি এন্ট্রি, কিন্তু এই ডিভাইসে ' + mc + 'টি আছে।\n\nOK = এই ডিভাইসের ডেটা রাখুন ও আপলোড করুন (প্রস্তাবিত)\nCancel = ক্লাউডের কপি ব্যবহার করুন (এই ডিভাইসের কপি রিস্টোর পয়েন্টে সেভ থাকবে)'));
        if (keep) { try { push(); } catch (e) {} return false; }
      }
      return true;
    } catch (e) { return true; }
  };

  /* ---------- about to upload ---------- */
  var holdT = null;
  GD.okPush = function (snap) {
    try {
      if (!uid()) return true;
      var o = parse(snap), n = count(o), good = +lsGet(KC()) || 0;
      /* the cloud copy has not been read yet in this session and this device has no unsent changes of its own: wait */
      var unsent = !!lsGet('hishab.dirty.' + uid());
      if (typeof first !== 'undefined' && first && !unsent && n === 0) {
        clearTimeout(holdT); holdT = setTimeout(function () { try { dirty = true; flush(); } catch (e) {} }, 4000);
        return false;
      }
      if (good >= 5 && n < good * 0.4 && !GD._allow) {
        var a = bks(), best = null; a.forEach(function (x) { if (!best || x.n > best.n) best = x; });
        logErr('data', 'upload would shrink entries from ' + good + ' to ' + n, '');
        var yes = confirm(L('Your entries dropped from ' + good + ' to ' + n + '. Save this to the cloud?\n\nOK = yes, I deleted them on purpose\nCancel = no, bring the previous data back',
          'আপনার এন্ট্রি ' + good + ' থেকে কমে ' + n + ' হয়েছে। এটা ক্লাউডে সেভ করবেন?\n\nOK = হ্যাঁ, আমি ইচ্ছা করেই মুছেছি\nCancel = না, আগের ডেটা ফিরিয়ে আনুন'));
        if (!yes) {
          if (best && best.n >= good * 0.8) { restore(best.t, true); toast(L('Previous data restored', 'আগের ডেটা ফিরিয়ে আনা হয়েছে')); }
          else { try { dirty = false; } catch (e) {} toast(L('Not uploaded. See Settings > Data safety to restore.', 'আপলোড হয়নি। ফেরাতে সেটিংস > ডেটা সুরক্ষা দেখুন।')); }
          return false;
        }
      }
      GD._pending = n;
      return true;
    } catch (e) { return true; }
  };

  /* ---------- cloud save result ---------- */
  var fails = 0, lastErr = '';
  var banner = function (on) {
    var b = document.getElementById('gd-bn');
    if (!on) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'gd-bn'; b.setAttribute('role', 'status');
      b.innerHTML = '<span id="gd-bt"></span><button type="button" id="gd-bb"></button>';
      document.body.appendChild(b);
      b.querySelector('button').onclick = function () { sheet(); };
    }
    b.querySelector('#gd-bt').textContent = L('Could not save to the cloud. Your data is safe on this device. Retrying…', 'ক্লাউডে সেভ হচ্ছে না। আপনার ডেটা এই ডিভাইসে নিরাপদ আছে। আবার চেষ্টা চলছে…');
    b.querySelector('#gd-bb').textContent = L('Details', 'বিস্তারিত');
  };
  GD.ok = function (snap) {
    try {
      fails = 0; lastErr = ''; banner(false);
      lsSet(KS(), String(Date.now()));
      var o = parse(snap || JSON.stringify(S)), n = count(o);
      if (n >= 0) lsSet(KC(), String(n));
      GD._allow = false;
      var a = bks(), last = a.length ? a[a.length - 1].t : 0;
      if (Date.now() - last > EVERY && n) backup('auto', snap);
    } catch (e) {}
  };
  GD.seen = function (o) { lsSet(KC(), String(count(o))); lsSet(KS(), String(Date.now())); };
  GD.fail = function (e) {
    try {
      fails++; lastErr = (e && (e.code || e.message)) || 'error';
      logErr('sync', lastErr, '');
      if (fails >= 3) banner(true);
    } catch (x) {}
  };
  GD.lsFail = function (e) {
    logErr('storage', e && (e.name || e.message) || 'localStorage write failed', '');
    try { toast(L('This device is out of storage space, so changes may not be kept. Free some space.', 'এই ডিভাইসের স্টোরেজ ভরে গেছে, তাই পরিবর্তন সেভ নাও হতে পারে। কিছু জায়গা খালি করুন।')); } catch (x) {}
  };

  /* leaving the page: send unsent changes now; coming back online: retry */
  document.addEventListener('visibilitychange', function () { try { if (document.hidden && dirty && U && !U._off) flush(); } catch (e) {} });
  W.addEventListener('pagehide', function () { try { if (dirty && U && !U._off) flush(); } catch (e) {} });
  W.addEventListener('online', function () { try { if (dirty && U && !U._off) flush(); } catch (e) {} });

  /* ---------- restore ---------- */
  function restore(t, quiet) {
    try {
      var a = bks(), it = null; a.forEach(function (x) { if (x.t === t) it = x; });
      var o = it && parse(it.s); if (!o) return false;
      backup('before-restore');
      S = typeof cleanO === 'function' ? cleanO(o) : o;
      GD._allow = true;
      sv(); try { R(); } catch (e) {}
      if (!quiet) { try { toast('✓ ' + L('Restored', 'ফেরত আনা হয়েছে')); } catch (e) {} }
      return true;
    } catch (e) { return false; }
  }
  GD.restore = restore;

  function download() {
    try {
      var blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'budget-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { logErr('backup', e && e.message, ''); }
  }

  /* ---------- Settings > Data safety ---------- */
  function sheet() {
    var o = document.getElementById('m'); if (!o) return;
    try { back = openSet; cs = sheet; } catch (e) {}
    o.hidden = false;
    var sy = +lsGet(KS()) || 0, n = count(S), a = bks().slice().reverse(), er = errs().slice(-8).reverse();
    var pend = false; try { pend = !!dirty; } catch (e) {}
    var rows = a.map(function (x) {
      var why = { auto: L('Automatic', 'স্বয়ংক্রিয়'), 'before-cloud': L('Before cloud update', 'ক্লাউড আপডেটের আগে'), 'cloud-copy': L('Cloud copy', 'ক্লাউডের কপি'), 'before-restore': L('Before a restore', 'ফেরানোর আগে'), manual: L('Saved by you', 'আপনার সেভ করা') }[x.r] || x.r;
      return '<div class="gd-r"><span><b>' + esc_(fmtT(x.t)) + '</b><small>' + esc_(why) + ' · ' + x.n + ' ' + L('entries', 'এন্ট্রি') + '</small></span><button type="button" class="g" data-gt="' + x.t + '">' + L('Restore', 'ফেরান') + '</button></div>';
    }).join('');
    var log = er.map(function (x) { return '<li><small>' + esc_(fmtT(x.t)) + '</small> ' + esc_(x.k) + ': ' + esc_(x.m) + (x.w ? ' <small>(' + esc_(x.w) + ')</small>' : '') + '</li>'; }).join('');
    o.innerHTML = '<div class="sheet"><div class="sh"><h2>🛡️ ' + L('Data safety', 'ডেটা সুরক্ষা') + '</h2><button class="xb" data-a="cl" aria-label="Close">✕</button></div>' +
      '<div class="gd-st ' + (fails >= 3 ? 'bad' : pend ? 'wait' : 'good') + '"><b>' + (fails >= 3 ? L('Not saving to the cloud', 'ক্লাউডে সেভ হচ্ছে না') : pend ? L('Waiting to save…', 'সেভের অপেক্ষায়…') : L('Saved to the cloud', 'ক্লাউডে সেভ আছে')) + '</b>' +
      '<small>' + L('Last cloud save: ', 'শেষ ক্লাউড সেভ: ') + (sy ? esc_(fmtT(sy)) : L('not yet on this device', 'এই ডিভাইসে এখনো হয়নি')) + ' · ' + n + ' ' + L('entries here', 'এন্ট্রি এখানে') + (fails >= 3 && lastErr ? ' · ' + esc_(lastErr) : '') + '</small></div>' +
      '<p style="color:var(--mut);font-size:14px">' + L('Before anything replaces your data on this device, a restore point is saved here. Nothing is deleted without a copy.', 'এই ডিভাইসের ডেটা বদলানোর আগে এখানে একটি রিস্টোর পয়েন্ট সেভ হয়। কপি ছাড়া কিছু মুছে যায় না।') + '</p>' +
      '<div class="row"><button type="button" class="p" id="gdnow">' + L('Save a restore point now', 'এখনই রিস্টোর পয়েন্ট সেভ করুন') + '</button><button type="button" class="g" id="gddl">' + L('Download backup', 'ব্যাকআপ ডাউনলোড') + '</button></div>' +
      '<h4 style="margin:14px 0 6px">' + L('Restore points on this device', 'এই ডিভাইসের রিস্টোর পয়েন্ট') + '</h4>' +
      (rows || '<p style="color:var(--mut);font-size:14px">' + L('None yet. One is made automatically every few hours and before the cloud copy replaces your data.', 'এখনো নেই। কয়েক ঘণ্টা পরপর এবং ক্লাউডের কপি বসানোর আগে নিজে থেকে তৈরি হয়।') + '</p>') +
      '<h4 style="margin:14px 0 6px">' + L('Recent problems', 'সাম্প্রতিক সমস্যা') + '</h4>' +
      (log ? '<ul class="gd-l">' + log + '</ul><div class="row"><button type="button" class="g" id="gdcp">' + L('Copy log', 'লগ কপি') + '</button><button type="button" class="g" id="gdcl">' + L('Clear log', 'লগ মুছুন') + '</button></div>' : '<p style="color:var(--mut);font-size:14px">' + L('No problems recorded.', 'কোনো সমস্যা রেকর্ড হয়নি।') + '</p>') + '</div>';
    o.querySelectorAll('[data-gt]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm(L('Restore this copy? Your current data is saved as a restore point first.', 'এই কপি ফেরাবেন? আপনার বর্তমান ডেটা আগে রিস্টোর পয়েন্ট হিসেবে সেভ হবে।'))) return;
        restore(+b.dataset.gt); sheet();
      };
    });
    document.getElementById('gdnow').onclick = function () { backup('manual'); toast('✓ ' + L('Saved', 'সেভ হয়েছে')); sheet(); };
    document.getElementById('gddl').onclick = download;
    var cp = document.getElementById('gdcp'); if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(errs().map(function (x) { return new Date(x.t).toISOString() + ' ' + x.k + ' ' + x.m + ' ' + x.w; }).join('\n')); toast('✓ ' + L('Copied', 'কপি হয়েছে')); } catch (e) {} };
    var cl = document.getElementById('gdcl'); if (cl) cl.onclick = function () { lsSet(KE, '[]'); sheet(); };
  }
  GD.sheet = sheet;

  /* ---------- look ---------- */
  var st = document.createElement('style');
  st.textContent = '#gd-bn{position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:900;display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:14px;background:#7a2e0e;color:#fff;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.3)}#gd-bn button{flex:none;border:0;border-radius:10px;padding:6px 12px;background:rgba(255,255,255,.2);color:#fff;font:inherit;font-weight:600}' +
    '.gd-st{padding:12px 14px;border-radius:14px;margin:6px 0 10px;border:1px solid var(--bd,rgba(0,0,0,.1))}.gd-st b{display:block}.gd-st small{display:block;color:var(--mut);margin-top:2px}.gd-st.good{background:color-mix(in srgb,#1a9a55 10%,var(--card,#fff))}.gd-st.wait{background:color-mix(in srgb,#d99a00 12%,var(--card,#fff))}.gd-st.bad{background:color-mix(in srgb,#d33 12%,var(--card,#fff))}' +
    '.gd-r{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--bd,rgba(0,0,0,.08))}.gd-r small{display:block;color:var(--mut)}.gd-l{margin:0 0 8px;padding-left:18px;font-size:13px;word-break:break-word}';
  document.head.appendChild(st);

  W.GD = GD;
})();
