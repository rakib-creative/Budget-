/* support.js - "Contact the owner" chat, push notifications and background reminders.
   Chat messages live in Firebase (support/{uid}). Push goes through Firebase Cloud Messaging; the Cloudflare Worker sends it.
   Nothing here touches your budget data: reminders carry only a time and a general sentence. */
(function () {
  'use strict';
  /* >>> PASTE your Web Push public key (VAPID) between the quotes. Firebase Console > Project settings > Cloud Messaging > Web Push certificates <<< */
  var VAPID = 'BBzkKP2NFpQWJASuwm_CF3eSi6rt4WEF5afIhCGRNMUShDO5bskFGC873qwEIlp7LwVscf9Cs0QzPinW7J4kj-8';
  var WK = 'https://secure-ai-api.rakib-me.workers.dev/';
  var MSG_JS = 'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js';

  var SUP = {}, W = window;
  var L = function (e, b) { try { return S.lang === 'bn' ? b : e; } catch (x) { return e; } };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $id = function (i) { return document.getElementById(i); };
  var log = function (k, e) { try { W.GD && GD.log(k, e); } catch (x) {} };
  var uid = '', conv = null, convUnsub = null, msgUnsub = null, lastSend = 0, remT = null;
  var KT = function () { return 'hishab.push.' + uid; };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  var fmt = function (t) { try { var d = new Date(t), n = new Date(); var tm = d.toLocaleTimeString(S.lang === 'bn' ? 'bn-BD' : 'en-GB', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? tm : d.toLocaleDateString(S.lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short' }) + ' ' + tm; } catch (e) { return ''; } };
  var d0 = function (t) { var x = new Date(t); x.setHours(0, 0, 0, 0); return +x; };
  var cu = function () { try { return firebase.auth().currentUser; } catch (e) { return null; } };
  var toastS = function (m) { try { toast(m); } catch (e) {} };

  /* ---------- who is signed in ---------- */
  function start(u) {
    if (!u || !u.emailVerified) return stop();
    if (uid === u.uid) return;
    stop(); uid = u.uid;
    try {
      convUnsub = db.doc('support/' + uid).onSnapshot(function (s) {
        conv = s.exists ? s.data() : null;
        try { W.__nbadge && W.__nbadge(); } catch (e) {}
        var b = $id('sp-bell'); if (b) b.hidden = !(conv && conv.unreadUser > 0);
      }, function (e) { log('support', e); });
    } catch (e) { log('support', e); }
    setTimeout(function () { refreshToken(); syncRem(); }, 4000);
    try {
      if (/[?&]support=1/.test(location.search)) { history.replaceState(null, '', location.pathname); setTimeout(open, 1800); }
    } catch (e) {}
  }
  function stop() {
    try { convUnsub && convUnsub(); } catch (e) {} try { msgUnsub && msgUnsub(); } catch (e) {}
    convUnsub = msgUnsub = null; conv = null; uid = '';
  }
  SUP.stop = stop;
  SUP.unread = function () { return conv && conv.unreadUser > 0 ? conv.unreadUser : 0; };
  /* a line for the 🔔 notifications list */
  W.supNots = function (n, P, LL) {
    if (conv && conv.unreadUser > 0 && conv.lastAt) P('sup:' + conv.lastAt, 'info', '💬', LL('You have a reply from the app owner. Tap to read it.', 'অ্যাপের মালিকের উত্তর এসেছে। পড়তে চাপুন।'), 'sup');
  };

  /* ---------- the chat ---------- */
  function bubble(m) {
    var me = m.from === 'u';
    return '<div class="sp-m ' + (me ? 'me' : 'ow') + '"><div class="sp-b">' + esc(m.text).replace(/\n/g, '<br>') + '</div><small>' + (me ? '' : L('Owner', 'মালিক') + ' · ') + esc(fmt(m.at)) + '</small></div>';
  }
  function open() {
    var u = cu();
    if (!u || !u.emailVerified) { toastS(L('Please log in first.', 'আগে লগইন করুন।')); return; }
    if (!uid) start(u);
    var o = $id('m'); if (!o) return;
    try { back = openSet; } catch (e) {}
    o.hidden = false;
    var pushHint = SUP.isOn() ? '' : '<button type="button" class="sp-hint" id="sp-push">🔔 ' + L('Get a notification when the owner replies', 'মালিক উত্তর দিলে নোটিফিকেশন পান') + '</button>';
    o.innerHTML = '<div class="sheet full"><div class="sh fh"><button type="button" class="xb" data-a="cl" aria-label="Close">✕</button><h2>💬 ' + L('Contact the owner', 'মালিকের সাথে চ্যাট') + '</h2><span></span></div>' +
      '<div class="sp-w">' + pushHint + '<div class="sp-l" id="sp-l"><p class="emp">' + L('Loading…', 'লোড হচ্ছে…') + '</p></div>' +
      '<form class="sp-f" id="sp-f"><textarea id="sp-t" rows="1" maxlength="1000" placeholder="' + esc(L('Write a message…', 'মেসেজ লিখুন…')) + '"></textarea><button type="submit" class="p" id="sp-s" aria-label="Send">➤</button></form>' +
      '<p class="fnote">' + L('Text only. The owner replies when available. Please do not share passwords or secret codes.', 'শুধু টেক্সট। মালিক সুযোগ পেলে উত্তর দেবেন। পাসওয়ার্ড বা সিক্রেট কোড কখনো পাঠাবেন না।') + ' ' + L('Messages older than 30 days disappear from your chat.', '৩০ দিনের পুরোনো মেসেজ আপনার চ্যাট থেকে মুছে যায়।') + '</p></div></div>';
    var ph = $id('sp-push'); if (ph) ph.onclick = function () { SUP.toggle(true).then(function () { open(); }); };
    var ta = $id('sp-t');
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 700) { e.preventDefault(); $id('sp-f').requestSubmit(); } });
    $id('sp-f').onsubmit = function (e) { e.preventDefault(); send(); };
    try { msgUnsub && msgUnsub(); } catch (e) {}
    var cut30 = Date.now() - 30 * 864e5; /* the user sees only the last 30 days; the owner keeps the full history */
    msgUnsub = db.collection('support/' + uid + '/msgs').where('at', '>=', cut30).orderBy('at').limitToLast(150).onSnapshot(function (s) {
      var l = $id('sp-l');
      if (!l) { try { msgUnsub && msgUnsub(); } catch (e) {} msgUnsub = null; return; }
      var a = [], now30 = Date.now() - 30 * 864e5; s.forEach(function (d) { var m = d.data(); if (m && m.at >= now30) a.push(m); });
      l.innerHTML = a.length ? a.map(bubble).join('') : '<p class="emp">' + L('Say hello. Your message goes straight to the app owner.', 'হ্যালো বলুন। আপনার মেসেজ সরাসরি অ্যাপের মালিকের কাছে যাবে।') + '</p>';
      l.scrollTop = l.scrollHeight;
      if (conv && conv.unreadUser > 0) { db.doc('support/' + uid).set({ unreadUser: 0 }, { merge: true }).catch(function (e) { log('support', e); }); }
    }, function (e) { log('support', e); var l = $id('sp-l'); if (l) l.innerHTML = '<p class="emp">' + L('Could not load the chat. Check your internet and try again.', 'চ্যাট লোড হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।') + '</p>'; });
  }
  async function send() {
    var ta = $id('sp-t'), txt = (ta.value || '').trim();
    if (!txt || txt.length > 1000) return;
    if (Date.now() - lastSend < 1200) return;
    var btn = $id('sp-s'); lastSend = Date.now(); btn.disabled = true;
    try {
      var u = cu(), now = Date.now();
      await db.collection('support/' + uid + '/msgs').add({ from: 'u', text: txt, at: now });
      await db.doc('support/' + uid).set({
        name: ((u.displayName || '') + ' <' + (u.email || '') + '>').slice(0, 100), last: txt.slice(0, 80), lastAt: now,
        unreadAdmin: firebase.firestore.FieldValue.increment(1), status: 'open'
      }, { merge: true });
      ta.value = ''; ta.style.height = 'auto';
      u.getIdToken().then(function (t) { return fetch(WK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ push: 'toAdmin', token: t }) }); }).catch(function (e) { log('support', e); });
    } catch (e) {
      log('support', e);
      toastS(L('Message not sent. Check your internet and try again.', 'মেসেজ যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।'));
    }
    btn.disabled = false;
  }
  SUP.open = open;

  /* ---------- push on this device ---------- */
  SUP.isOn = function () { try { return !!uid && !!lsGet(KT()) && Notification.permission === 'granted'; } catch (e) { return false; } };
  function supported() { return 'serviceWorker' in navigator && 'PushManager' in W && 'Notification' in W; }
  function loadMsg() {
    return new Promise(function (ok, no) {
      if (W.firebase && firebase.messaging) return ok();
      var s = document.createElement('script'); s.src = MSG_JS; s.onload = function () { ok(); }; s.onerror = function () { no(new Error('messaging script')); };
      document.head.appendChild(s);
    });
  }
  async function getTok() {
    await loadMsg();
    var reg = await navigator.serviceWorker.ready;
    return firebase.messaging().getToken({ vapidKey: VAPID, serviceWorkerRegistration: reg });
  }
  async function saveTok(tok) {
    var ref = db.doc('push/' + uid), s = await ref.get(), old = (s.exists && s.data().tokens) || [];
    var list = old.filter(function (t) { return t !== tok; }); list.push(tok);
    await ref.set({ tokens: list.slice(-5), at: Date.now() }, { merge: true });
  }
  SUP.toggle = async function (on) {
    if (!uid) { toastS(L('Please log in first.', 'আগে লগইন করুন।')); return false; }
    if (on) {
      if (!supported()) { toastS(L('This browser cannot show push notifications. On iPhone, add the app to the Home Screen first.', 'এই ব্রাউজারে পুশ নোটিফিকেশন চলে না। iPhone হলে আগে অ্যাপটি হোম স্ক্রিনে যোগ করুন।')); return false; }
      if (/PASTE_YOUR/.test(VAPID)) { toastS(L('Push is not set up yet (missing key).', 'পুশ এখনো সেট আপ হয়নি (কী নেই)।')); return false; }
      var perm = Notification.permission;
      if (perm === 'default') perm = await Notification.requestPermission();
      if (perm !== 'granted') { toastS(L('Notifications are blocked. Allow them in your browser settings for this site.', 'নোটিফিকেশন বন্ধ করা আছে। ব্রাউজারের সেটিংসে এই সাইটের জন্য চালু করুন।')); return false; }
      try {
        var tok = await getTok(); if (!tok) throw new Error('no token');
        await saveTok(tok); lsSet(KT(), tok); syncRem();
        toastS('✓ ' + L('Push notifications are On on this device', 'এই ডিভাইসে পুশ নোটিফিকেশন চালু হয়েছে'));
        return true;
      } catch (e) { log('push', e); toastS(L('Could not turn on push. Try again later.', 'পুশ চালু করা যায়নি। পরে আবার চেষ্টা করুন।')); return false; }
    }
    try {
      var t = lsGet(KT());
      if (t) {
        var ref = db.doc('push/' + uid), s = await ref.get(), list = ((s.exists && s.data().tokens) || []).filter(function (x) { return x !== t; });
        await ref.set({ tokens: list, at: Date.now() }, { merge: true });
        if (!list.length) await db.doc('reminders/' + uid).delete().catch(function () {});
        try { await loadMsg(); await firebase.messaging().deleteToken(); } catch (e) {}
      }
    } catch (e) { log('push', e); }
    lsSet(KT(), null); toastS(L('Push notifications are Off on this device', 'এই ডিভাইসে পুশ নোটিফিকেশন বন্ধ হয়েছে'));
    return false;
  };
  async function refreshToken() {
    try {
      if (!SUP.isOn() || /PASTE_YOUR/.test(VAPID)) return;
      var tok = await getTok();
      if (tok && tok !== lsGet(KT())) { await saveTok(tok); lsSet(KT(), tok); }
    } catch (e) { log('push', e); }
  }

  /* ---------- reminders for when the app is closed (times and general words only) ---------- */
  function items() {
    var n = (S && S.nt) || {}, out = [], now = Date.now();
    if (n.on === false) return out;
    var T = function (e, b) { return S.lang === 'bn' ? b : e; };
    if (n.rem !== false) {
      var p = String(n.time || '20:00').split(':'), h = +p[0] || 20, mi = +p[1] || 0;
      var spent = (S.recs || []).some(function (r) { return r.t === 'e' && !r.lk && !r.sv && r.ts >= d0(now); });
      for (var i = 0; i < 14; i++) {
        var t = new Date(); t.setDate(t.getDate() + i); t.setHours(h, mi, 0, 0);
        if (+t <= now + 60000 || (i === 0 && spent)) continue;
        out.push({ at: +t, title: 'Budget', body: T('Have you added today’s expenses?', 'আজকের খরচ যোগ করেছেন?'), tag: 'rem' });
      }
    }
    if (n.loan !== false && S.loanOn) {
      (S.loans || []).forEach(function (l) {
        try {
          if (!l.due || (W.__lcalc && W.__lcalc(l).settled)) return;
          var t = d0(l.due) + 9 * 36e5;
          if (t > now + 60000 && t < now + 14 * 864e5) out.push({ at: t, title: 'Budget', body: T('A loan is due today.', 'আজ একটি লোনের মেয়াদ শেষ।'), tag: 'loan' });
        } catch (e) {}
      });
    }
    (S.rm || []).forEach(function (r) {
      try {
        if (!r.on || !isFinite(r.d)) return;
        var q = String(r.h || '09:00').split(':'), t = d0(r.d) + ((+q[0] || 0) * 60 + (+q[1] || 0)) * 6e4;
        if (t > now + 60000 && t < now + 14 * 864e5) out.push({ at: t, title: 'Budget', body: T('You have a reminder.', 'আপনার একটি রিমাইন্ডার আছে।'), tag: 'rm' });
      } catch (e) {}
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out.slice(0, 40);
  }
  async function syncRem() {
    try {
      if (!SUP.isOn()) return;
      var it = items();
      await db.doc('reminders/' + uid).set({ next: it.length ? it[0].at : 9e15, list: JSON.stringify(it), at: Date.now() });
    } catch (e) { log('reminders', e); }
  }
  SUP.sync = syncRem;
  document.addEventListener('visibilitychange', function () { if (document.hidden) { clearTimeout(remT); remT = setTimeout(syncRem, 300); } });

  /* ---------- a tap on a push while the app is open ---------- */
  try { navigator.serviceWorker && navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.sup) open(); }); } catch (e) {}

  /* ---------- look ---------- */
  var st = document.createElement('style');
  st.textContent = '.sp-w{display:flex;flex-direction:column;height:calc(100dvh - 96px);min-height:320px}.sp-l{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:8px 2px}' +
    '.sp-m{display:flex;flex-direction:column;max-width:82%}.sp-m.me{align-self:flex-end;align-items:flex-end}.sp-m.ow{align-self:flex-start}' +
    '.sp-b{padding:9px 13px;border-radius:18px;line-height:1.4;word-break:break-word;font-size:15px}.me .sp-b{background:var(--acc);color:var(--on,#fff);border-bottom-right-radius:6px}.ow .sp-b{background:var(--card,#fff);border:1px solid var(--bd,rgba(0,0,0,.1));border-bottom-left-radius:6px}' +
    '.sp-m small{font-size:11px;color:var(--mut);margin:2px 6px 0}' +
    '.sp-f{display:flex;gap:8px;align-items:flex-end;padding:8px 0 2px}.sp-f textarea{flex:1;resize:none;border-radius:18px;padding:10px 14px;border:1px solid var(--bd,rgba(0,0,0,.15));background:var(--card,#fff);color:inherit;font:inherit;max-height:120px}' +
    '.sp-f button{flex:none;width:44px;height:44px;border-radius:50%;padding:0;font-size:18px}.sp-hint{border:0;border-radius:12px;padding:9px 12px;margin-bottom:6px;background:color-mix(in srgb,var(--acc) 12%,var(--card,#fff));color:var(--acc);font:inherit;font-weight:600;text-align:left}';
  document.head.appendChild(st);

  W.SUP = SUP;
  /* follow the login */
  (function wait(n) {
    try { firebase.auth().onAuthStateChanged(function (u) { start(u); }); }
    catch (e) { if (n < 40) setTimeout(function () { wait(n + 1); }, 250); }
  })(0);
})();
