/* mfa.js - two-step verification with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 2FAS ...)
   How it works:
   - The Cloudflare Worker keeps the secret (encrypted) and checks the 6-digit codes.
   - When a code is right, the Worker writes a small "this login passed" document to Firestore.
   - The Firestore rules let a login read or write users/{uid} only when 2FA is off or that document exists.
     So the check cannot be skipped from the browser: without the code the cloud data stays closed.
   This file shows the sign-in code screen, the Settings sheet (turn on / off, recovery codes) and the helpers app.js calls. */
(function () {
  'use strict';
  var WK = 'https://secure-ai-api.rakib-me.workers.dev/';
  var gateOpen = false;

  function $id(i) { return document.getElementById(i); }
  function L(e, b) { try { return S.lang === 'bn' ? b : e; } catch (x) { return e; } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cu() { try { return firebase.auth().currentUser; } catch (e) { return null; } }
  function say(m) { try { toast(m); } catch (e) {} }
  function flag(u, v) { try { if (v === undefined) return localStorage.getItem('hishab.mfa.' + u.uid); localStorage.setItem('hishab.mfa.' + u.uid, v); } catch (e) {} }

  var SHIELD = '<svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>';

  /* ---------- talking to the Worker ---------- */
  function api(action, extra) {
    var u = cu();
    if (!u) return Promise.resolve({ error: 'login required' });
    return u.getIdToken().then(function (tk) {
      var body = { mfa: action, token: tk };
      for (var k in (extra || {})) body[k] = extra[k];
      return fetch(WK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
        return r.json().catch(function () { return { error: 'bad reply' }; }).then(function (j) { j._s = r.status; return j; });
      });
    }).catch(function () { return { error: 'network' }; });
  }
  function why(j) {
    var e = (j && j.error) || '';
    if (e === 'bad code') return L('That code is not correct. Wait for the next code in your app and try again.', 'কোডটি ঠিক নয়। অ্যাপে নতুন কোড আসা পর্যন্ত অপেক্ষা করে আবার চেষ্টা করুন।');
    if (e === 'locked' || (j && j._s === 429)) return L('Too many tries. Please wait 10 minutes.', 'অনেকবার ভুল হয়েছে। ১০ মিনিট পরে চেষ্টা করুন।');
    if (e === 'verify first') return L('Please log in again and enter your code first.', 'আগে লগআউট করে আবার লগইন করুন এবং কোড দিন।');
    if (e === 'network') return L('No internet connection. Please try again.', 'ইন্টারনেট নেই। আবার চেষ্টা করুন।');
    if (/Missing secret/.test(e)) return L('Two-step verification is not set up on the server yet.', 'সার্ভারে টু-স্টেপ ভেরিফিকেশন এখনো চালু করা হয়নি।');
    if (e === 'start again') return L('Please start again.', 'আবার শুরু করুন।');
    return L('Something went wrong. Please try again.', 'কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।');
  }

  /* ---------- styles ---------- */
  var st = document.createElement('style');
  st.textContent =
    '.mf-g{position:fixed;inset:0;z-index:100000;background:var(--bg,#0b1020);color:var(--ink,#fff);display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto}' +
    '.mf-c{width:100%;max-width:400px;text-align:center;display:flex;flex-direction:column;gap:14px}' +
    '.mf-ic{width:84px;height:84px;margin:0 auto;border-radius:26px;display:flex;align-items:center;justify-content:center;color:#fff;background:linear-gradient(135deg,var(--acc,#0a84d0),#0b5f9e);box-shadow:0 10px 26px rgba(10,132,208,.35)}' +
    '.mf-c h2{margin:6px 0 0;font-size:24px}.mf-c p{margin:0;color:var(--mut,#9aa4b2);font-size:14.5px;line-height:1.5}' +
    '.mf-in{width:100%;box-sizing:border-box;text-align:center;font:700 30px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.35em;padding:14px 10px;border-radius:16px;border:2px solid var(--line,#2a3342);background:var(--card,#141b2b);color:inherit;outline:none}' +
    '.mf-in:focus{border-color:var(--acc,#0a84d0)}.mf-in.rc{font-size:22px;letter-spacing:.12em}' +
    '.mf-er{color:var(--exp,#e5536b);font-weight:600;font-size:14px;min-height:20px}' +
    '.mf-b{border:0;border-radius:16px;padding:14px;font:700 16px system-ui,sans-serif;background:var(--acc,#0a84d0);color:#fff;cursor:pointer}.mf-b:disabled{opacity:.55}' +
    '.mf-l{border:0;background:none;color:var(--acc,#0a84d0);font:600 14.5px system-ui,sans-serif;padding:8px;cursor:pointer}' +
    '.mf-l.d{color:var(--mut,#9aa4b2)}' +
    '.mf-qr{background:#fff;border-radius:16px;padding:12px;width:216px;height:216px;margin:4px auto;box-sizing:border-box}.mf-qr svg{width:100%;height:100%;display:block}' +
    '.mf-sec{font:600 14px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;word-break:break-all;background:var(--card,#141b2b);border:1px dashed var(--line,#2a3342);border-radius:12px;padding:10px;user-select:all}' +
    '.mf-rc{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0}.mf-rc code{background:var(--card,#141b2b);border:1px solid var(--line,#2a3342);border-radius:10px;padding:9px 4px;font:700 15px ui-monospace,Menlo,Consolas,monospace;letter-spacing:.05em;user-select:all}' +
    '.mf-warn{background:rgba(229,160,0,.14);color:#e5a000;border-radius:12px;padding:10px 12px;font-size:13.5px;font-weight:600;text-align:left}' +
    '.mf-row{display:flex;gap:8px}.mf-row .mf-b{flex:1;padding:12px}.mf-b.s{background:var(--card,#141b2b);color:inherit;border:2px solid var(--line,#2a3342)}.mf-b.r{background:var(--exp,#e5536b)}' +
    '.mf-sh{padding:6px 18px 24px;display:flex;flex-direction:column;gap:14px;text-align:center}' +
    '.mf-on{display:inline-block;margin:0 auto;padding:5px 14px;border-radius:99px;font-weight:700;font-size:13px;background:rgba(15,157,122,.16);color:#0f9d7a}' +
    '.mf-on.off{background:rgba(148,163,184,.18);color:var(--mut,#9aa4b2)}' +
    '.mf-steps{text-align:left;font-size:14.5px;line-height:1.55;color:var(--mut,#9aa4b2);margin:0;padding-left:20px}';
  (document.head || document.documentElement).appendChild(st);

  /* ---------- the sign-in code screen ---------- */
  // done(): called when the code was right. cancelable: show Cancel instead of Log out (used for sensitive actions).
  function prompt(done, cancelable) {
    if (gateOpen) return;
    gateOpen = true;
    var o = document.createElement('div');
    o.id = 'mfag'; o.className = 'mf-g';
    var rc = false;
    function paint() {
      o.innerHTML = '<form class="mf-c" id="mfaf" autocomplete="off"><div class="mf-ic">' + SHIELD + '</div>' +
        '<h2>' + L('Two-step verification', 'টু-স্টেপ ভেরিফিকেশন') + '</h2>' +
        '<p>' + (rc ? L('Enter one of your recovery codes. Each code works only once.', 'আপনার একটি রিকভারি কোড লিখুন। প্রতিটি কোড একবারই চলে।')
                    : L('Open your authenticator app and enter the 6-digit code for Budget.', 'আপনার অথেনটিকেটর অ্যাপ খুলে Budget-এর ৬ সংখ্যার কোডটি লিখুন।')) + '</p>' +
        (rc ? '<input class="mf-in rc" id="mfac" maxlength="11" autocapitalize="off" spellcheck="false" placeholder="xxxxx-xxxxx">'
            : '<input class="mf-in" id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="••••••">') +
        '<div class="mf-er" id="mfae"></div><button class="mf-b" id="mfab" type="submit">' + L('Verify', 'যাচাই করুন') + '</button>' +
        '<button type="button" class="mf-l" id="mfar">' + (rc ? L('Use the authenticator code', 'অথেনটিকেটরের কোড দিন') : L('Use a recovery code', 'রিকভারি কোড ব্যবহার করুন')) + '</button>' +
        '<button type="button" class="mf-l d" id="mfax">' + (cancelable ? L('Cancel', 'বাতিল') : L('Log out', 'লগআউট')) + '</button></form>';
      var inp = $id('mfac');
      inp.focus();
      if (!rc) inp.addEventListener('input', function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); if (inp.value.length === 6) $id('mfaf').requestSubmit ? $id('mfaf').requestSubmit() : $id('mfab').click(); });
      $id('mfar').onclick = function () { rc = !rc; paint(); };
      $id('mfax').onclick = function () {
        close();
        if (cancelable) { done && done(false); } else { try { firebase.auth().signOut(); } catch (e) {} }
      };
      $id('mfaf').onsubmit = function (ev) {
        ev.preventDefault();
        var v = inp.value.trim(); if (!v) return;
        var b = $id('mfab'); b.disabled = true; $id('mfae').textContent = '';
        api('verify', { code: v }).then(function (j) {
          if (j && j.ok) {
            var u = cu(); if (u) flag(u, '1');
            close();
            if (j.via === 'recovery') say(L('Recovery code used. ' + j.left + ' left. Make new ones in Settings.', 'রিকভারি কোড ব্যবহার হয়েছে। ' + j.left + 'টি বাকি। সেটিংসে নতুন কোড বানান।'));
            done && done(true);
          } else { b.disabled = false; $id('mfae').textContent = why(j); inp.value = ''; inp.focus(); }
        });
      };
    }
    function close() { gateOpen = false; if (o.parentNode) o.parentNode.removeChild(o); }
    document.body.appendChild(o);
    paint();
  }

  /* ---------- used by app.js ---------- */
  // After sign-in: ask the code if this person has 2FA on and this login has not passed yet. cb() continues the app.
  // strict = we got here because Firestore said "permission denied": never loop, only continue when the code was accepted.
  function gate(cb, strict) {
    var u = cu();
    if (!u || gateOpen) return;
    api('status').then(function (j) {
      if (j.error) { if (!strict) cb && cb(); return; }          // cannot ask the server (offline): the Firestore rules still guard the cloud data
      flag(u, j.on ? '1' : '0');
      if (!j.on) { if (strict) say(L('Permission denied. Please log out and log in again.', 'অনুমতি নেই। লগআউট করে আবার লগইন করুন।')); else cb && cb(); return; }
      if (j.ok) { if (strict) say(L('Permission denied. Please log out and log in again.', 'অনুমতি নেই। লগআউট করে আবার লগইন করুন।')); else cb && cb(); return; }
      prompt(function (ok) { if (ok) cb && cb(); });
    });
  }
  // sensitive actions (deleting the account): resolves true when it is fine to go on
  function ensure() {
    return api('status').then(function (j) {
      if (j.error) return false;
      if (!j.on || j.ok) return true;
      return new Promise(function (res) { prompt(function (ok) { res(!!ok); }, true); });
    });
  }
  function purge() { return api('purge'); }

  /* ---------- the Settings sheet ---------- */
  function loadQR() {
    return new Promise(function (res, rej) {
      if (window.qrcode) return res();
      var s = document.createElement('script'); s.src = 'qr.js?v=1';
      s.onload = function () { window.qrcode ? res() : rej(); }; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  function qrSvg(text) {
    var q = window.qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), p = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) p += 'M' + c + ' ' + r + 'h1v1h-1z';
    return '<svg viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d="' + p + '" fill="#000"/></svg>';
  }
  function copy(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); return true; } } catch (e) {}
    try { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); document.execCommand('copy'); document.body.removeChild(a); return true; } catch (e) {}
    return false;
  }
  function download(name, text) {
    try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500); } catch (e) {}
  }

  function sheet() {
    var u = cu(), o = $id('m');
    if (!u || !o) return;
    try { back = openSet; } catch (e) {}
    o.hidden = false;
    function frame(body) {
      o.innerHTML = '<div class="sheet"><div class="sh"><button type="button" class="xb" data-a="cl" aria-label="Close">✕</button><h2>' + L('Two-step verification', 'টু-স্টেপ ভেরিফিকেশন') + '</h2><span></span></div><div class="mf-sh">' + body + '</div></div>';
    }
    function loading() { frame('<p class="emp">' + L('Loading…', 'লোড হচ্ছে…') + '</p>'); }

    function showCodes(codes, after) {
      var txt = 'Budget recovery codes (' + (u.email || '') + ')\n\n' + codes.join('\n') + '\n\nEach code works once. Keep them somewhere safe.\n';
      frame('<div class="mf-ic">' + SHIELD + '</div><h2 style="margin:0">' + L('Save your recovery codes', 'রিকভারি কোড সংরক্ষণ করুন') + '</h2>' +
        '<div class="mf-warn">' + L('If you lose your phone, these codes are the only way back into your account. They are shown only now.', 'ফোন হারালে এই কোডগুলোই অ্যাকাউন্টে ঢোকার একমাত্র উপায়। এগুলো এখনই একবারই দেখানো হচ্ছে।') + '</div>' +
        '<div class="mf-rc">' + codes.map(function (c) { return '<code>' + esc(c) + '</code>'; }).join('') + '</div>' +
        '<div class="mf-row"><button type="button" class="mf-b s" id="mfcp">' + L('Copy', 'কপি') + '</button><button type="button" class="mf-b s" id="mfdl">' + L('Download', 'ডাউনলোড') + '</button></div>' +
        '<button type="button" class="mf-b" id="mfdn">' + L('I saved them', 'আমি সেভ করেছি') + '</button>');
      $id('mfcp').onclick = function () { say(copy(txt) ? L('Copied', 'কপি হয়েছে') : L('Could not copy', 'কপি করা যায়নি')); };
      $id('mfdl').onclick = function () { download('budget-recovery-codes.txt', txt); };
      $id('mfdn').onclick = after;
    }

    function off() {
      frame('<div class="mf-ic">' + SHIELD + '</div><span class="mf-on off">' + L('Off', 'বন্ধ') + '</span>' +
        '<p>' + L('Add a second step to your login. Besides your password or Google sign-in, a 6-digit code from an authenticator app on your phone is needed. Even if someone learns your password, they cannot open your data.',
                  'লগইনে দ্বিতীয় ধাপ যোগ করুন। পাসওয়ার্ড বা গুগল লগইনের পাশাপাশি ফোনের অথেনটিকেটর অ্যাপের ৬ সংখ্যার কোড লাগবে। কেউ পাসওয়ার্ড জেনে ফেললেও আপনার ডেটা খুলতে পারবে না।') + '</p>' +
        '<ol class="mf-steps"><li>' + L('Install Google Authenticator, Microsoft Authenticator, Authy or 2FAS on your phone.', 'ফোনে Google Authenticator, Microsoft Authenticator, Authy বা 2FAS ইনস্টল করুন।') + '</li><li>' + L('Scan the QR code.', 'QR কোড স্ক্যান করুন।') + '</li><li>' + L('Type the 6-digit code to finish.', 'শেষ করতে ৬ সংখ্যার কোড লিখুন।') + '</li></ol>' +
        '<button type="button" class="mf-b" id="mfgo">' + L('Turn on', 'চালু করুন') + '</button>');
      $id('mfgo').onclick = setup;
    }

    function setup() {
      loading();
      Promise.all([api('begin'), loadQR().then(function () { return true; }, function () { return false; })]).then(function (r) {
        var j = r[0];
        if (!j || !j.secret) { say(why(j)); return off(); }
        var qr = r[1] ? qrSvg(j.uri) : '';
        frame((qr ? '<div class="mf-qr">' + qr + '</div>' : '') +
          '<p>' + (qr ? L('Scan this QR code with your authenticator app. Cannot scan? Enter this key by hand:', 'অথেনটিকেটর অ্যাপ দিয়ে এই QR কোড স্ক্যান করুন। স্ক্যান না হলে এই কী হাতে লিখুন:') : L('Enter this key in your authenticator app (time based):', 'অথেনটিকেটর অ্যাপে এই কী লিখুন (সময়ভিত্তিক):')) + '</p>' +
          '<div class="mf-sec" id="mfsc">' + esc(j.secret.replace(/(.{4})/g, '$1 ').trim()) + '</div>' +
          '<button type="button" class="mf-l" id="mfcs">' + L('Copy key', 'কী কপি') + '</button>' +
          '<input class="mf-in" id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••"><div class="mf-er" id="mfae"></div>' +
          '<button type="button" class="mf-b" id="mfok">' + L('Confirm and turn on', 'নিশ্চিত করে চালু করুন') + '</button>');
        var inp = $id('mfac');
        inp.addEventListener('input', function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); });
        $id('mfcs').onclick = function () { say(copy(j.secret) ? L('Copied', 'কপি হয়েছে') : L('Could not copy', 'কপি করা যায়নি')); };
        $id('mfok').onclick = function () {
          var v = inp.value; if (v.length !== 6) { $id('mfae').textContent = L('Enter the 6-digit code.', '৬ সংখ্যার কোড লিখুন।'); return; }
          var b = $id('mfok'); b.disabled = true; $id('mfae').textContent = '';
          api('enable', { code: v }).then(function (e) {
            if (e && e.ok) { flag(u, '1'); showCodes(e.codes || [], on0); }
            else { b.disabled = false; $id('mfae').textContent = why(e); }
          });
        };
      });
    }

    function ask(title, text, btnLabel, danger, action, ok) {
      frame('<div class="mf-ic">' + SHIELD + '</div><h2 style="margin:0">' + title + '</h2><p>' + text + '</p>' +
        '<input class="mf-in" id="mfac" inputmode="numeric" autocomplete="one-time-code" maxlength="11" placeholder="••••••"><div class="mf-er" id="mfae"></div>' +
        '<button type="button" class="mf-b' + (danger ? ' r' : '') + '" id="mfok">' + btnLabel + '</button><button type="button" class="mf-l d" id="mfbk">' + L('Back', 'পেছনে') + '</button>');
      $id('mfbk').onclick = on0;
      $id('mfok').onclick = function () {
        var v = $id('mfac').value.trim(); if (!v) return;
        var b = $id('mfok'); b.disabled = true; $id('mfae').textContent = '';
        api(action, { code: v }).then(function (j) { if (j && j.ok) ok(j); else { b.disabled = false; $id('mfae').textContent = why(j); } });
      };
    }

    function on(left) {
      frame('<div class="mf-ic">' + SHIELD + '</div><span class="mf-on">' + L('On', 'চালু') + '</span>' +
        '<p>' + L('Your account asks for a code from your authenticator app each time you log in.', 'প্রতিবার লগইনের সময় আপনার অথেনটিকেটর অ্যাপের কোড চাওয়া হবে।') + '</p>' +
        '<p><b>' + (left || 0) + '</b> ' + L('recovery codes left', 'টি রিকভারি কোড বাকি') + '</p>' +
        '<button type="button" class="mf-b s" id="mfrg">' + L('Make new recovery codes', 'নতুন রিকভারি কোড বানান') + '</button>' +
        '<button type="button" class="mf-b r" id="mfof">' + L('Turn off', 'বন্ধ করুন') + '</button>');
      $id('mfrg').onclick = function () {
        ask(L('New recovery codes', 'নতুন রিকভারি কোড'), L('Enter a code from your authenticator app. The old recovery codes will stop working.', 'অথেনটিকেটর অ্যাপের একটি কোড লিখুন। পুরোনো রিকভারি কোডগুলো আর চলবে না।'), L('Make codes', 'কোড বানান'), false, 'regen', function (j) { showCodes(j.codes || [], on0); });
      };
      $id('mfof').onclick = function () {
        ask(L('Turn off two-step verification', 'টু-স্টেপ ভেরিফিকেশন বন্ধ করুন'), L('Enter a code from your authenticator app to turn it off.', 'বন্ধ করতে অথেনটিকেটর অ্যাপের একটি কোড লিখুন।'), L('Turn off', 'বন্ধ করুন'), true, 'disable', function () { flag(u, '0'); say(L('Two-step verification is off', 'টু-স্টেপ ভেরিফিকেশন বন্ধ হয়েছে')); off(); });
      };
    }

    function on0() {
      loading();
      api('status').then(function (j) {
        if (j.error) { say(why(j)); return off(); }
        flag(u, j.on ? '1' : '0');
        if (!j.on) return off();
        if (!j.ok) { prompt(function (ok) { if (ok) on0(); else { back = null; try { A.cl(); } catch (e) {} } }, true); return; }
        on(j.left);
      });
    }
    on0();
  }

  window.MFA = {
    sheet: sheet,
    gate: gate,
    ensure: ensure,
    purge: purge,
    /* app.js: the cloud said "permission denied". Returns true when we took care of it. */
    denied: function (cb) { if (!cu() || gateOpen) return true; gate(cb, true); return true; },
    /* app.js, right after sign-in: ask for the code at once when this device knows 2FA is on */
    start: function (cb) { var u = cu(); if (u && flag(u) === '1') gate(cb); else cb && cb(); }
  };
})();
