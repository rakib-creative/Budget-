/* AI Brain: lets the AI chat "learn" the user.
   - It studies the user's own data on the device (habits, rhythm, recurring bills, budget behaviour, unusual spending).
   - It remembers short notes the user tells it ("remember ...") and short facts the AI picks up in chat.
   - Everything it learned is turned into a small text block that app.js adds to the AI request, so answers sound like they know the user.
   Off by default (S.brainOn). Nothing is sent anywhere by this file itself; it only prepares text. */
(function () {
  'use strict';
  var DAY = 864e5, MAXN = 25;
  var bn = function () { return typeof S !== 'undefined' && S && S.lang === 'bn'; };
  var L = function (e, b) { return bn() ? b : e; };
  var esc_ = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var on = function () { return typeof S !== 'undefined' && !!S && S.brainOn === true; };
  var mem = function () {
    if (!S.brain || typeof S.brain !== 'object') S.brain = {};
    var b = S.brain;
    if (!Array.isArray(b.notes)) b.notes = [];
    if (!b.topics || typeof b.topics !== 'object') b.topics = {};
    b.asks = b.asks | 0; b.chars = b.chars | 0; b.since = b.since || Date.now();
    return b;
  };
  var save = function () { try { sv(); } catch (e) {} };
  var nameOf = function (o) {
    if (!o) return '?';
    var n = o.name; if (n && typeof n === 'object') return n[S.lang] || n.en || n.bn || '?';
    return String(n || '?');
  };
  var catName = function (id) { var c = (S.cats || []).find(function (x) { return x.id === id; }); return c ? nameOf(c) : '?'; };
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  var med = function (a) { if (!a.length) return 0; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  var sum = function (a) { return a.reduce(function (t, x) { return t + x; }, 0); };
  var fmt = function (n) { return Math.round(n).toLocaleString('en-US'); };
  var mKey = function (ts) { var d = new Date(ts); return d.getFullYear() * 12 + d.getMonth(); };
  var isSp = function (r) { return r && r.t === 'e' && !r.sv && !r.lk && r.amt > 0; };
  var isIn = function (r) { return r && r.t === 'i' && !r.sv && !r.lk && r.amt > 0; };
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /* ---- 1. study the data (pure, runs on the device) ---- */
  function study() {
    var now = Date.now(), recs = (S.recs || []).filter(function (r) { return r && r.ts && r.amt > 0 && r.ts <= now + DAY; });
    var ex = recs.filter(isSp), inc = recs.filter(isIn);
    var P = { n: recs.length, lines: [] };
    if (ex.length + inc.length < 6) { P.thin = true; return P; }
    var first = Math.min.apply(null, recs.map(function (r) { return r.ts; }));
    P.days = Math.max(1, Math.round((now - first) / DAY));
    var cm = mKey(now), mo = {};
    recs.forEach(function (r) {
      if (!isSp(r) && !isIn(r)) return;
      var k = mKey(r.ts), o = mo[k] || (mo[k] = { e: 0, i: 0, c: {}, n: 0 });
      o.n++; if (r.t === 'e') { o.e += r.amt; o.c[r.cat] = (o.c[r.cat] || 0) + r.amt; } else o.i += r.amt;
    });
    var done = Object.keys(mo).map(Number).filter(function (k) { return k < cm; }).sort(function (a, b) { return b - a; }).slice(0, 6);
    P.months = done.length;
    if (done.length) {
      var me = done.map(function (k) { return mo[k].e; }).filter(function (x) { return x > 0; });
      var mi = done.map(function (k) { return mo[k].i; }).filter(function (x) { return x > 0; });
      P.mExp = med(me); P.mInc = med(mi);
      var sr = done.filter(function (k) { return mo[k].i > 0; }).map(function (k) { return (mo[k].i - mo[k].e) / mo[k].i; });
      if (sr.length) P.saveRate = med(sr);
      if (P.mExp) P.lines.push(L('Typical month: spends about ', 'সাধারণ মাসে খরচ প্রায় ') + fmt(P.mExp) + (P.mInc ? L(', earns about ', ', আয় প্রায় ') + fmt(P.mInc) : '') + (P.saveRate != null ? L(', keeps about ', ', জমে প্রায় ') + Math.round(P.saveRate * 100) + '%' : '') + '.');
    }
    /* weekday rhythm and where in the month the money goes (last 90 days) */
    var w90 = ex.filter(function (r) { return r.ts > now - 90 * DAY; });
    if (w90.length >= 8) {
      var wd = [0, 0, 0, 0, 0, 0, 0], ph = [0, 0, 0], tot = 0;
      w90.forEach(function (r) { var d = new Date(r.ts); wd[d.getDay()] += r.amt; var dm = d.getDate(); ph[dm <= 10 ? 0 : dm <= 20 ? 1 : 2] += r.amt; tot += r.amt; });
      var mx = wd.indexOf(Math.max.apply(null, wd));
      P.peakDay = WD[mx];
      P.lines.push(L('Spends the most on ', 'সবচেয়ে বেশি খরচ করেন ') + WD[mx] + L('s', '-এ') + '.');
      var pi = ph.indexOf(Math.max.apply(null, ph)), share = Math.round(ph[pi] / tot * 100);
      if (share >= 42) P.lines.push(L('About ' + share + '% of spending falls in the ' + ['first', 'middle', 'last'][pi] + ' third of the month.', 'খরচের প্রায় ' + share + '% মাসের ' + ['প্রথম', 'মাঝের', 'শেষ'][pi] + ' ভাগে হয়।'));
    }
    /* pay day */
    var big = inc.filter(function (r) { return r.amt >= (P.mInc || 0) * 0.3; });
    if (big.length >= 3) {
      var cnt = {}; big.forEach(function (r) { var d = new Date(r.ts).getDate(); cnt[d] = (cnt[d] || 0) + 1; });
      var best = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; })[0];
      if (cnt[best] >= 3) { P.payDay = +best; P.lines.push(L('Main income usually arrives around day ' + best + ' of the month.', 'প্রধান আয় সাধারণত মাসের ' + best + ' তারিখের কাছাকাছি আসে।')); }
    }
    /* category habits: typical monthly spend, this month vs typical, direction */
    var cats = {}; done.forEach(function (k) { Object.keys(mo[k].c).forEach(function (c) { (cats[c] || (cats[c] = [])).push(mo[k].c[c]); }); });
    var rows = Object.keys(cats).map(function (c) {
      var arr = cats[c], t = med(arr), cur = (mo[cm] && mo[cm].c[c]) || 0, newer = sum(arr.slice(0, 3)) / Math.min(3, arr.length), older = arr.length > 3 ? sum(arr.slice(3)) / (arr.length - 3) : 0;
      return { c: c, t: t, cur: cur, dir: older > 0 ? (newer - older) / older : 0, n: arr.length };
    }).filter(function (x) { return x.t > 0; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 6);
    P.cats = rows;
    if (rows.length) P.lines.push(L('Usual monthly spend by category: ', 'ক্যাটাগরিতে মাসিক সাধারণ খরচ: ') + rows.map(function (x) {
      var tr = x.n >= 4 && Math.abs(x.dir) >= 0.15 ? (x.dir > 0 ? L(' (rising)', ' (বাড়ছে)') : L(' (falling)', ' (কমছে)')) : '';
      return catName(x.c) + ' ~' + fmt(x.t) + tr;
    }).join(', ') + '.');
    /* budget behaviour over the last 3 complete months */
    var bud = [];
    (S.cats || []).forEach(function (c) {
      var b = +(S.b || {})[c.id]; if (!(b > 0) || c.type !== 'e') return;
      var over = 0, seen = 0; done.slice(0, 3).forEach(function (k) { if (mo[k].c[c.id] != null) { seen++; if (mo[k].c[c.id] > b) over++; } });
      if (seen >= 2 && over) bud.push(catName(c.id) + ' ' + over + '/' + seen);
    });
    if (bud.length) P.lines.push(L('Went over budget in recent months: ', 'সাম্প্রতিক মাসে বাজেটের বেশি খরচ: ') + bud.slice(0, 4).join(', ') + '.');
    /* likely recurring payments */
    var groups = {};
    ex.filter(function (r) { return r.ts > now - 200 * DAY; }).forEach(function (r) {
      var key = (String(r.note || '').trim().toLowerCase().slice(0, 30)) || ('#' + r.cat);
      (groups[key] || (groups[key] = [])).push(r);
    });
    var rec = [];
    Object.keys(groups).forEach(function (k) {
      var g = groups[k].sort(function (a, b) { return a.ts - b.ts; }); if (g.length < 3) return;
      var a = med(g.map(function (r) { return r.amt; }));
      if (g.some(function (r) { return Math.abs(r.amt - a) > a * 0.12; })) return;
      var gaps = []; for (var i = 1; i < g.length; i++) gaps.push((g[i].ts - g[i - 1].ts) / DAY);
      var gm = med(gaps), ev = gm >= 26 && gm <= 35 ? 'month' : gm >= 6 && gm <= 8 ? 'week' : null; if (!ev) return;
      var last = g[g.length - 1].ts, nx = last + (ev === 'month' ? 30 : 7) * DAY;
      rec.push({ label: g[0].note ? String(g[0].note).trim().slice(0, 30) : catName(g[0].cat), amt: a, ev: ev, last: last, next: nx });
    });
    rec.sort(function (a, b) { return b.amt - a.amt; });
    P.recurring = rec.slice(0, 5);
    if (P.recurring.length) P.lines.push(L('Likely repeating payments: ', 'সম্ভাব্য নিয়মিত খরচ: ') + P.recurring.map(function (x) {
      return x.label + ' ~' + fmt(x.amt) + '/' + x.ev + (x.next > now && x.next < now + 14 * DAY ? L(' (due soon)', ' (শিগগির)') : '');
    }).join(', ') + '.');
    /* unusual spending in the last 30 days */
    var odd = [];
    ex.filter(function (r) { return r.ts > now - 30 * DAY; }).forEach(function (r) {
      var same = ex.filter(function (x) { return x.cat === r.cat && x.ts < now - 30 * DAY; }).map(function (x) { return x.amt; });
      if (same.length >= 4) { var m = med(same); if (m > 0 && r.amt >= m * 3 && r.amt >= 200) odd.push({ r: r, m: m }); }
    });
    odd.sort(function (a, b) { return b.r.amt - a.r.amt; });
    P.odd = odd.slice(0, 3);
    if (P.odd.length) P.lines.push(L('Unusually large recently: ', 'সম্প্রতি অস্বাভাবিক বড় খরচ: ') + P.odd.map(function (x) { return catName(x.r.cat) + ' ' + fmt(x.r.amt) + L(' (usual ~', ' (সাধারণত ~') + fmt(x.m) + ')'; }).join(', ') + '.');
    /* this month so far versus a typical month */
    if (P.mExp && mo[cm]) {
      var day = new Date(now).getDate(), dim = new Date(new Date(now).getFullYear(), new Date(now).getMonth() + 1, 0).getDate();
      P.paceProj = mo[cm].e / Math.max(1, day) * dim; P.paceVs = P.paceProj / P.mExp - 1;
      if (day >= 5 && Math.abs(P.paceVs) >= 0.12) P.lines.push(L('This month is on pace to spend about ' + Math.round(Math.abs(P.paceVs) * 100) + '% ' + (P.paceVs > 0 ? 'more' : 'less') + ' than a typical month.', 'এই মাসে গতিতে চললে সাধারণ মাসের চেয়ে প্রায় ' + Math.round(Math.abs(P.paceVs) * 100) + '% ' + (P.paceVs > 0 ? 'বেশি' : 'কম') + ' খরচ হবে।'));
    }
    return P;
  }

  /* ---- 2. what the user cares about (learned from chat) ---- */
  var TOP = [
    ['cutting spending', /cut|reduce|save money|spend less|কমা|কমাতে|সাশ্রয|খরচ কম|komao|komate/i],
    ['budgets', /budget|বাজেট/i],
    ['trends and comparison', /trend|compare|comparison|last month|previous|তুলনা|ট্রেন্ড|গত মাস/i],
    ['income', /income|salary|earn|আয়|বেতন|ইনকাম/i],
    ['savings goals', /saving|goal|জমা|সঞ্চয়|লক্ষ্য|সেভিং/i],
    ['loans and debt', /loan|debt|borrow|লোন|ধার|ঋণ/i],
    ['forecast', /forecast|predict|next month|projection|ভবিষ্যৎ|পরের মাস|আন্দাজ/i],
    ['unusual spending', /unusual|odd|why|কেন|অস্বাভাবিক/i]
  ];
  var CMD = /^\s*(?:remember|note|মনে রাখো|মনে রেখো|মনে রাখুন|mone rakho|mone rekho|mone rakhbe)\s*[:,\-–]?\s*(.{3,})$/i;
  function addNote(text, src) {
    text = String(text || '').replace(/\s+/g, ' ').replace(/[\[\]{}<>]/g, '').trim().slice(0, 200);
    if (text.length < 3) return false;
    var b = mem(), low = text.toLowerCase();
    if (b.notes.some(function (n) { var o = n.t.toLowerCase(); return o === low || o.indexOf(low) >= 0 || low.indexOf(o) >= 0; })) return false;
    b.notes.push({ t: text, at: Date.now(), s: src === 'user' ? 'u' : 'a' });
    while (b.notes.length > MAXN) b.notes.shift();
    save(); return true;
  }
  function delNote(i) { var b = mem(); b.notes.splice(i, 1); save(); }
  function reset() { S.brain = { notes: [], topics: {}, asks: 0, chars: 0, since: Date.now() }; save(); }

  /* called with the user's question before it is sent: handles "remember ..." and counts topics */
  function before(q) {
    if (!on()) return;
    try {
      var b = mem(), m = CMD.exec(String(q || ''));
      if (m) addNote(m[1], 'user');
      b.asks++; b.chars += String(q || '').length;
      TOP.forEach(function (t) { if (t[1].test(q)) b.topics[t[0]] = (b.topics[t[0]] || 0) + 1; });
      save();
    } catch (e) {}
  }
  /* called with the AI's answer: pulls out [[learn: ...]] lines (and hides them from the user) */
  var LRN = /\s*\[\[\s*learn\s*:\s*([\s\S]*?)\]\]\s*/gi, LRN_OPEN = /\s*\[\[\s*learn[\s\S]*$/i;
  function clean(a) { return String(a || '').replace(LRN, '\n').replace(LRN_OPEN, '').trim(); }
  function observe(q, a) {
    try {
      if (on()) { var m, re = new RegExp(LRN.source, 'gi'); while ((m = re.exec(String(a || '')))) addNote(m[1], 'ai'); }
    } catch (e) {}
    return clean(a);
  }

  /* ---- 3. the text block added to every AI request ---- */
  function context() {
    if (!on()) return '';
    var P = {}, b = mem();
    try { P = study(); } catch (e) { P = { lines: [] }; }
    var out = [];
    if (P.thin) out.push('- Not enough records yet to see habits (' + (P.n || 0) + ' records). Be encouraging and suggest recording more.');
    else out = out.concat(P.lines.map(function (x) { return '- ' + x; }));
    var tp = Object.keys(b.topics).sort(function (x, y) { return b.topics[y] - b.topics[x]; }).slice(0, 3).filter(function (k) { return b.topics[k] >= 2; });
    if (tp.length) out.push('- The user keeps coming back to: ' + tp.join(', ') + '.');
    if (b.asks >= 5) { var av = b.chars / b.asks; out.push('- Their questions are usually ' + (av < 40 ? 'short, so keep answers brief.' : av > 120 ? 'detailed, so fuller answers are welcome.' : 'medium length.')); }
    b.notes.forEach(function (n) { out.push('- The user told you: ' + n.t); });
    return '\n\nWHAT YOU HAVE LEARNED ABOUT THIS USER (their private profile, built from their own data and past chats on their device)\n' +
      'Use it to personalise: refer to their habits naturally ("you usually...", "that is more than your normal ...") and tailor advice to their pattern. The USER DATA above stays the source of truth for exact numbers; if they disagree, trust USER DATA. Never say "brain", "profile" or "I learned"; just sound like a friend who knows them well.\n' +
      (out.length ? out.join('\n') : '- Nothing learned yet.');
  }
  function rules() {
    if (!on()) return '';
    return '\n\nLEARNING RULE\nIf the user tells you a lasting personal money fact or preference (for example their salary day, rent, a savings goal, who they support, how they like answers), end your reply with one final line in exactly this form: [[learn: short fact in at most 15 words]]. Add it only when the user clearly stated something new; never for guesses, and never for things already in the learned list or that the user just asked you to remember. Otherwise add nothing. Do not mention this line.';
  }

  /* ---- 4. the "what it learned" page (Settings > AI Brain) ---- */
  function sheet() {
    var o = document.getElementById('m'); if (!o) return;
    try { back = openSet; cs = sheet; } catch (e) {}
    o.hidden = false;
    var b = mem(), P = {}; try { P = study(); } catch (e) { P = { lines: [] }; }
    var notes = b.notes.map(function (n, i) {
      return '<div class="br-n"><span>' + esc_(n.t) + '<small>' + (n.s === 'u' ? L('you told me', 'আপনি বলেছেন') : L('picked up in chat', 'চ্যাট থেকে শেখা')) + '</small></span><button type="button" data-d="' + i + '" aria-label="Delete">🗑️</button></div>';
    }).join('');
    var tp = Object.keys(b.topics).sort(function (x, y) { return b.topics[y] - b.topics[x]; }).slice(0, 4).map(function (k) { return k + ' (' + b.topics[k] + ')'; }).join(', ');
    o.innerHTML = '<div class="sheet"><div class="sh"><h2>🧠 ' + L('AI Brain', 'AI ব্রেইন') + '</h2><button class="xb" data-a="cl" aria-label="Close">✕</button></div>' +
      '<p style="color:var(--mut);font-size:14px">' + (on() ? L('The AI chat is learning from your data and chats. This is what it knows right now. It stays on your device and account; it only reaches the AI when you ask a question.', 'AI চ্যাট আপনার ডেটা ও চ্যাট থেকে শিখছে। এখন যা জানে তা নিচে। এটি আপনার ডিভাইস ও অ্যাকাউন্টে থাকে; প্রশ্ন করলে তবেই AI-তে যায়।') : L('The AI Brain is off. Turn it on in Settings > Features to let the AI learn from your data and chats.', 'AI ব্রেইন বন্ধ আছে। AI-কে আপনার ডেটা ও চ্যাট থেকে শেখাতে সেটিংস > ফিচার থেকে চালু করুন।')) + '</p>' +
      '<h4 style="margin:12px 0 6px">' + L('What it noticed in your data', 'আপনার ডেটায় যা লক্ষ্য করেছে') + '</h4>' +
      (P.thin ? '<p>' + L('Add a few more records and it will start to see your habits.', 'আরও কিছু রেকর্ড যোগ করলে আপনার অভ্যাস বুঝতে শুরু করবে।') + '</p>' : '<ul class="br-l">' + (P.lines.length ? P.lines.map(function (x) { return '<li>' + esc_(x) + '</li>'; }).join('') : '<li>' + L('Nothing clear yet.', 'এখনো স্পষ্ট কিছু নেই।') + '</li>') + '</ul>') +
      (tp ? '<p style="font-size:14px"><b>' + L('You often ask about', 'আপনি প্রায়ই জিজ্ঞাসা করেন') + ':</b> ' + esc_(tp) + '</p>' : '') +
      '<h4 style="margin:12px 0 6px">' + L('Things to remember about you', 'আপনার সম্পর্কে মনে রাখার বিষয়') + '</h4>' +
      (notes || '<p style="color:var(--mut);font-size:14px">' + L('Nothing yet. Tell the AI “remember my salary comes on the 5th”, or add a note here.', 'এখনো কিছু নেই। AI-কে বলুন “মনে রাখো আমার বেতন ৫ তারিখে আসে”, অথবা এখানে নোট যোগ করুন।') + '</p>') +
      '<div class="br-add"><input id="brin" maxlength="200" placeholder="' + L('Add something for the AI to remember', 'AI-এর জন্য মনে রাখার কিছু লিখুন') + '"><button type="button" class="p" id="bradd">' + L('Add', 'যোগ') + '</button></div>' +
      '<div class="row"><button type="button" class="dng" id="brrs">' + L('Forget everything it learned', 'শেখা সব ভুলিয়ে দিন') + '</button></div></div>';
    o.querySelectorAll('[data-d]').forEach(function (b2) { b2.onclick = function () { delNote(+b2.dataset.d); sheet(); }; });
    var add = function () { var i = document.getElementById('brin'); if (addNote(i.value, 'user')) sheet(); else if (i.value.trim().length >= 3) { try { toast(L('Already remembered', 'এটা আগেই মনে আছে')); } catch (e) {} } };
    document.getElementById('bradd').onclick = add;
    document.getElementById('brin').onkeydown = function (e) { if (e.key === 'Enter') add(); };
    document.getElementById('brrs').onclick = function () { if (!confirm(L('Forget the notes and chat habits the AI Brain has stored? Your records are not touched.', 'AI ব্রেইনের জমা করা নোট ও চ্যাটের অভ্যাস মুছে ফেলবেন? আপনার রেকর্ড অক্ষত থাকবে।'))) return; reset(); sheet(); try { toast('✓ ' + L('Forgotten', 'ভুলে গেছে')); } catch (e) {} };
  }

  window.BudgetBrain = { on: on, study: study, context: context, rules: rules, before: before, observe: observe, clean: clean, addNote: addNote, delNote: delNote, reset: reset, sheet: sheet };
  var st = document.createElement('style');
  st.textContent = '.br-l{margin:0;padding-left:18px;font-size:14px;line-height:1.55}.br-n{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;margin-bottom:6px;border:1px solid var(--line);border-radius:12px;font-size:14px}.br-n small{display:block;color:var(--mut);font-size:11.5px}.br-n button{background:none;border:0;font-size:16px;cursor:pointer;min-width:36px;min-height:36px}.br-add{display:flex;gap:8px;margin:8px 0}.br-add input{flex:1;min-width:0}.br-add .p{padding:0 16px;border:0;border-radius:12px;background:var(--acc);color:#fff;font:inherit;font-weight:800;cursor:pointer}';
  document.head.appendChild(st);
})();
