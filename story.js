/* Budget: "Rafi's story" animation.
   Opens when the user taps the verified badge next to their name in the profile.
   Self-contained: injects its own CSS, needs no other file, and only reads the app language, user name and currency symbol if they exist.
   Open from code with: window.budgetStory() */
(function () {
  'use strict';
  var ROOT = null, tm = 0, idx = 0, tok = 0, raf = 0, wl = null;

  /* keep the phone screen awake while the story plays (Screen Wake Lock; silently skipped where unsupported) */
  function wake() {
    try {
      if (!ROOT || wl || !navigator.wakeLock || document.hidden) return;
      navigator.wakeLock.request('screen').then(function (l) {
        if (!ROOT) { l.release(); return; }
        wl = l; l.addEventListener('release', function () { if (wl === l) wl = null; });
      }).catch(function () {});
    } catch (e) {}
  }
  function unwake() { try { if (wl) { var l = wl; wl = null; l.release(); } } catch (e) {} }

  var bn = function () { try { return typeof S !== 'undefined' && S.lang === 'bn'; } catch (e) { return false; } };
  var L = function (e, b) { return bn() ? b : e; };
  var N = function (x) { x = String(x); return bn() ? x.replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }) : x; };
  var CUR = function () { try { return (typeof csym === 'function' ? csym() : '৳').trim() || '৳'; } catch (e) { return '৳'; } };
  /* the story is about the person who opens it: their profile name (skipping titles like Md. / Mohammad), or Rafi if there is none */
  var SKIP = /^(md|mohd|mohammad|mohammed|muhammad|mohamed|mst|mrs|mr|ms|dr|sk)\.?$/i;
  var first = function () { try { var n = (typeof pn === 'function' ? pn() : (typeof U !== 'undefined' && U && U.displayName)) || '', p = String(n).trim().split(/\s+/), k; for (k = 0; k < p.length; k++) if (p[k].length > 1 && !SKIP.test(p[k]) && p[k].indexOf('@') < 0) return p[k]; return ''; } catch (e) { return ''; } };
  /* Bangla possessive: রাকিব -> রাকিবের, রিমা -> রিমার */
  var OF = function (n) { return /[\u09BE-\u09CC\u0985-\u0994]$/.test(n) ? n + 'র' : n + 'ের'; };
  var NM = function () { return first() || L('Rafi', 'রাফি'); };
  var reduced = function () { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* ---------- styles ---------- */
  var CSS = '' +
  '.vb{cursor:pointer;-webkit-tap-highlight-color:transparent}.bd-gpn .vb{cursor:default}' +
  '#bst{position:fixed;inset:0;z-index:3000;display:flex;flex-direction:column;color:#fff;font-family:inherit;overflow:hidden;touch-action:manipulation;user-select:none;-webkit-user-select:none;transition:background .8s;background:#1e2540;opacity:0;animation:bsfi .35s forwards}' +
  '@keyframes bsfi{to{opacity:1}}' +
  '#bst[data-s="0"]{background:linear-gradient(180deg,#2b3350,#161a2e)}#bst[data-s="1"]{background:linear-gradient(180deg,#3a2f7a,#1a1740)}#bst[data-s="2"]{background:linear-gradient(180deg,#3538a8,#1b1e5a)}#bst[data-s="3"]{background:linear-gradient(180deg,#f59e5b,#6a4bd0)}#bst[data-s="4"]{background:linear-gradient(180deg,#14916f,#1b2b6b)}' +
  '.bs-top{position:relative;z-index:5;width:100%;max-width:520px;margin:0 auto;box-sizing:border-box;padding:calc(env(safe-area-inset-top,0px) + 12px) 14px 0}' +
  '.bs-pg{display:flex;gap:5px}.bs-pg i{flex:1;height:3.5px;border-radius:3px;background:rgba(255,255,255,.28);overflow:hidden;position:relative}.bs-pg i b{position:absolute;inset:0;width:0;background:#fff;border-radius:3px}.bs-pg i.dn b{width:100%}.bs-pg i.on b{animation:bspg linear forwards}' +
  '@keyframes bspg{to{width:100%}}' +
  '.bs-x{position:absolute;right:14px;top:calc(env(safe-area-inset-top,0px) + 26px);width:38px;height:38px;border-radius:50%;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:20px;line-height:1;cursor:pointer;z-index:6}' +
  '.bs-stage{position:relative;flex:1;min-height:0;width:100%;max-width:520px;margin:0 auto}' +
  '.bs-cap{position:relative;z-index:4;max-width:520px;width:100%;margin:0 auto;padding:6px 24px calc(env(safe-area-inset-bottom,0px) + 28px);text-align:center;min-height:170px}' +
  '.bs-cap h2{margin:0 0 8px;font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-.2px;animation:bsup .6s .15s both}.bs-cap p{margin:0;font-size:15.5px;line-height:1.55;opacity:.92;animation:bsup .6s .35s both}' +
  '@keyframes bsup{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}' +
  '.bs-sc{position:absolute;inset:0}.bs-sc svg{overflow:visible}' +
  /* person */
  '.bs-p{position:absolute;left:50%;bottom:6%;width:34%;max-width:150px;transform:translateX(-50%)}.bs-p svg{width:100%;height:auto;display:block}' +
  '.lg1,.lg2,.ar1,.ar2{transform-box:view-box}' +
  '.walk .lg1{transform-origin:52px 124px;animation:bslg .7s ease-in-out infinite alternate}.walk .lg2{transform-origin:68px 124px;animation:bslg .7s ease-in-out infinite alternate-reverse}' +
  '.walk .ar1{transform-origin:44px 74px;animation:bslg .7s ease-in-out infinite alternate-reverse}.walk .ar2{transform-origin:76px 74px;animation:bslg .7s ease-in-out infinite alternate}' +
  '@keyframes bslg{from{transform:rotate(-24deg)}to{transform:rotate(24deg)}}' +
  '.bob{animation:bsbob .7s ease-in-out infinite alternate}@keyframes bsbob{to{transform:translateY(-5px)}}' +
  '.m-w{display:block}.m-s{display:none}.happy .m-w{display:none}.happy .m-s{display:block}' +
  /* road */
  '.bs-rd{position:absolute;left:0;right:0;bottom:0;height:7%;background:rgba(255,255,255,.08)}.bs-rd:before{content:"";position:absolute;left:0;right:0;top:50%;height:3px;background:repeating-linear-gradient(90deg,rgba(255,255,255,.35) 0 26px,transparent 26px 56px);animation:bsrd .8s linear infinite}@keyframes bsrd{to{background-position:-56px 0}}' +
  /* chips */
  '.bs-c{position:absolute;padding:6px 11px;border-radius:99px;background:rgba(255,255,255,.95);color:#1b2233;font-size:13px;font-weight:700;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.25);animation:bspop .5s var(--d,0s) both,bsfl 3.2s calc(var(--d,0s) + .5s) ease-in-out infinite alternate}.bs-c small{font-weight:600;color:#6b7385;margin-left:5px}.bs-c.r{color:#d9435b}.bs-c.g{color:#0f9d7a}' +
  '@keyframes bspop{from{opacity:0;transform:scale(.3)}to{opacity:1;transform:none}}@keyframes bsfl{from{transform:translate(0,0) rotate(-2deg)}to{transform:translate(6px,-10px) rotate(2deg)}}' +
  '.bs-q{position:absolute;font-weight:800;font-size:26px;color:#ffd166;animation:bspop .4s var(--d,0s) both,bsfl 1.6s calc(var(--d,0s) + .4s) ease-in-out infinite alternate}' +
  '.bs-th{position:absolute;left:54%;top:7%;max-width:46%;padding:10px 14px;border-radius:18px;background:#fff;color:#1b2233;font-size:14px;font-weight:700;line-height:1.3;animation:bspop .5s 1.6s both;box-shadow:0 8px 22px rgba(0,0,0,.28)}.bs-th:after{content:"";position:absolute;left:14px;bottom:-9px;width:16px;height:16px;background:#fff;transform:rotate(45deg);border-radius:3px}' +
  /* phone */
  '.bs-ph{position:absolute;left:50%;top:3%;width:56%;max-width:250px;aspect-ratio:9/18;transform:translateX(-50%);border-radius:28px;background:#0e1020;border:5px solid #070812;box-shadow:0 18px 46px rgba(0,0,0,.45),0 0 0 2px rgba(255,255,255,.12);overflow:hidden;animation:bsph .7s both}.bs-ph:before{content:"";position:absolute;left:50%;top:6px;width:34%;height:6px;border-radius:6px;background:#070812;transform:translateX(-50%);z-index:3}' +
  '@keyframes bsph{from{opacity:0;transform:translateX(-50%) translateY(60px) scale(.9)}to{opacity:1;transform:translateX(-50%)}}' +
  '.bs-ps{position:absolute;inset:0;padding:22px 10px 10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:linear-gradient(180deg,#f4f5fa,#e6e9f5);color:#1b2233}' +
  '.bs-ic{width:62px;height:62px;border-radius:16px;box-shadow:0 8px 20px rgba(67,56,202,.5)}.bs-ic.pop{animation:bsic .8s 3.1s both}@keyframes bsic{0%{transform:scale(.4);opacity:.2}55%{transform:scale(1.22);opacity:1}100%{transform:scale(1)}}' +
  '.bs-rg{width:46px;height:46px;position:absolute}.bs-rg circle{fill:none;stroke-width:5;stroke-linecap:round}.bs-rg .a{stroke:#dfe3ec}.bs-rg .b{stroke:#4338ca;stroke-dasharray:126;stroke-dashoffset:126;transform:rotate(-90deg);transform-origin:50% 50%;opacity:0;animation:bsrg 1.6s 1.3s ease-in-out forwards}.bs-rg{opacity:0;animation:bsrgi .2s 1.25s forwards}@keyframes bsrgi{to{opacity:1}}@keyframes bsrg{to{stroke-dashoffset:0}}' +
  '.bs-ins{position:relative;width:64px;height:64px;display:grid;place-items:center;animation:bshd .3s 3s forwards}@keyframes bshd{to{opacity:0;transform:scale(.6)}}' +
  '.bs-ok{position:absolute;display:grid;place-items:center;inset:0;opacity:0;animation:bsup .4s 3s both}' +
  '.bs-lbl{font-size:11.5px;font-weight:800;color:#4338ca;opacity:0;animation:bsup .5s 3.6s both}' +
  '.bs-btn{position:absolute;padding:7px 18px;border-radius:99px;background:#4338ca;color:#fff;font-size:12px;font-weight:800;animation:bsbt 1s .3s both}@keyframes bsbt{0%{transform:scale(.8);opacity:0}15%{transform:none;opacity:1}85%{transform:scale(.94);opacity:1}100%{transform:scale(.94);opacity:0}}' +
  /* flying entries (scene 3) */
  '.bs-f{position:absolute;padding:5px 10px;border-radius:99px;background:#fff;color:#1b2233;font-size:12px;font-weight:800;box-shadow:0 6px 16px rgba(0,0,0,.25);left:50%;top:30%;margin-left:-34px;animation:bsfy 1.15s var(--d) cubic-bezier(.5,0,.3,1) both}' +
  '@keyframes bsfy{0%{opacity:0;transform:translate(var(--x),var(--y)) scale(1)}15%{opacity:1}100%{opacity:0;transform:translate(0,40px) scale(.2)}}' +
  '.bs-dn{position:relative;width:98px;height:98px}.bs-dn svg{width:100%;height:100%;transform:rotate(-90deg)}.bs-dn circle{fill:none;stroke-width:15}.bs-dn .s{stroke-dasharray:var(--l) 251.3;stroke-dashoffset:var(--o);animation:bsdn 1s var(--d) ease-out both}@keyframes bsdn{from{stroke-dasharray:0 251.3}}' +
  '.bs-dn b{position:absolute;inset:0;display:grid;place-items:center;font-size:12px;font-weight:800;color:#1b2233}' +
  '.bs-ls{width:100%;display:flex;flex-direction:column;gap:5px}.bs-li{display:flex;align-items:center;gap:6px;font-size:10.5px;font-weight:700;color:#1b2233;animation:bsup .5s var(--d) both}.bs-li i{width:8px;height:8px;border-radius:50%;background:var(--c)}.bs-li span{margin-left:auto;color:#6b7385}' +
  /* day list (scene 4) */
  '.bs-lt{position:absolute;left:5%;right:5%;top:9%;display:flex;flex-direction:column;gap:9px}.bs-rw{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.95);color:#1b2233;font-size:13.5px;font-weight:700;box-shadow:0 8px 20px rgba(0,0,0,.2);animation:bsrw .6s var(--d) both}.bs-rw small{display:block;color:#6b7385;font-weight:600;font-size:11.5px}.bs-rw em{margin-left:auto;font-style:normal;font-weight:800}.bs-rw .t{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;flex:none;background:var(--c);color:#fff}.bs-rw .ck{width:20px;height:20px;border-radius:50%;background:#0f9d7a;display:grid;place-items:center;flex:none;transform:scale(0);animation:bspop .4s calc(var(--d) + .5s) both}' +
  '@keyframes bsrw{from{opacity:0;transform:translateX(-40px)}to{opacity:1;transform:none}}' +
  '.bs-sun{position:absolute;top:2%;left:-10%;width:46px;height:46px;border-radius:50%;background:#ffe08a;box-shadow:0 0 40px 14px rgba(255,224,138,.55);animation:bssn 7s linear both}@keyframes bssn{from{left:-12%;top:22%}50%{top:-2%}to{left:104%;top:22%}}' +
  /* result (scene 5) */
  '.bs-jar{position:absolute;left:0;right:0;margin:0 auto;top:5%;width:44%;max-width:190px;animation:bspop .6s both}.bs-jar .fill{transform-origin:50% 100%;animation:bsjf 2.6s .4s ease-out both}@keyframes bsjf{from{transform:scaleY(.03)}to{transform:scaleY(1)}}' +
  '.bs-coin{position:absolute;left:50%;top:-6%;width:20px;height:20px;border-radius:50%;background:#ffd166;border:2px solid #f2b600;margin-left:var(--x);animation:bscn 1.1s var(--d) ease-in both}@keyframes bscn{0%{opacity:0;transform:translateY(0)}15%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translateY(112px)}}' +
  '.bs-st{position:absolute;left:0;right:0;top:50%;display:flex;justify-content:center;gap:10px;padding:0 14px}.bs-sb{flex:1;max-width:150px;padding:10px 8px;border-radius:16px;background:rgba(255,255,255,.14);backdrop-filter:blur(6px);text-align:center;animation:bsup .6s var(--d) both}.bs-sb b{display:block;font-size:21px;font-weight:800}.bs-sb small{font-size:11.5px;opacity:.85}' +
  '.bs-vp{position:absolute;left:0;right:0;margin:0 auto;width:max-content;top:68%;display:flex;align-items:center;gap:9px;padding:9px 14px;border-radius:99px;background:rgba(255,255,255,.16);font-size:12.5px;font-weight:700;line-height:1.3;max-width:92%;animation:bsup .6s 1.4s both}.bs-vp svg{width:26px;height:26px;flex:none;animation:bsvb 2.4s 1.8s ease-in-out infinite}@keyframes bsvb{0%,100%{transform:scale(1)}50%{transform:scale(1.22) rotate(8deg)}}' +
  '.bs-end{display:flex;gap:10px;justify-content:center;margin-top:14px;animation:bsup .6s .7s both}.bs-end button{border:0;border-radius:99px;padding:11px 22px;font:inherit;font-weight:800;font-size:14.5px;cursor:pointer}.bs-end .a{background:#fff;color:#1b2233}.bs-end .b{background:rgba(255,255,255,.18);color:#fff}' +
  /* confetti */
  '.bs-cf{position:absolute;left:50%;top:30%;width:7px;height:11px;border-radius:2px;background:var(--c);opacity:0;animation:bscf 1.6s var(--d) ease-out both}@keyframes bscf{0%{opacity:1;transform:translate(0,0) rotate(0)}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(var(--r))}}' +
  '#bst.rm *{animation-duration:.001s!important;animation-delay:0s!important;animation-iteration-count:1!important}';

  /* ---------- drawings ---------- */
  var ICON = '<svg class="bs-ic" viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="bsg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d63f5"/><stop offset="1" stop-color="#3a2fb8"/></linearGradient></defs><rect width="48" height="48" rx="12" fill="url(#bsg)"/><rect x="12" y="16" width="24" height="17" rx="4" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M12 22h24" stroke="#fff" stroke-width="2.4"/><circle cx="31" cy="28" r="1.9" fill="#fff"/></svg>';
  var CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var BADGE = '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#f2b600"><rect x="4" y="4" width="16" height="16" rx="4.5"/><rect x="4" y="4" width="16" height="16" rx="4.5" transform="rotate(45 12 12)"/></g><path d="M7.8 12.4l3 3 5.4-6" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function person(cls, extra) {
    return '<div class="bs-p ' + (cls || '') + '"' + (extra || '') + '><svg viewBox="0 0 120 200" aria-hidden="true"><g class="bob">' +
      '<g class="lg1"><rect x="46" y="118" width="13" height="64" rx="6.5" fill="#2f3a56"/><ellipse cx="54" cy="184" rx="11" ry="5.5" fill="#fff"/></g>' +
      '<g class="lg2"><rect x="61" y="118" width="13" height="64" rx="6.5" fill="#2f3a56"/><ellipse cx="69" cy="184" rx="11" ry="5.5" fill="#fff"/></g>' +
      '<g class="ar1"><rect x="31" y="70" width="12" height="46" rx="6" fill="#4f46e5"/><circle cx="37" cy="118" r="6" fill="#f1c27d"/></g>' +
      '<rect x="38" y="64" width="44" height="62" rx="17" fill="#6366f1"/>' +
      '<g class="ar2"><rect x="77" y="70" width="12" height="46" rx="6" fill="#4f46e5"/><circle cx="83" cy="118" r="6" fill="#f1c27d"/></g>' +
      '<rect x="54" y="52" width="12" height="14" rx="5" fill="#e0ad68"/>' +
      '<circle cx="60" cy="36" r="22" fill="#f1c27d"/><path d="M38 34c0-15 10-22 22-22s22 7 22 22c-6-9-14-11-22-11s-16 2-22 11z" fill="#1f2433"/>' +
      '<circle cx="52" cy="38" r="2.6" fill="#1f2433"/><circle cx="68" cy="38" r="2.6" fill="#1f2433"/>' +
      '<path class="m-w" d="M52 51c4-4 12-4 16 0" fill="none" stroke="#7a3b2e" stroke-width="2.6" stroke-linecap="round"/>' +
      '<path class="m-s" d="M51 47c4 7 14 7 18 0" fill="#fff" stroke="#7a3b2e" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path class="m-w" d="M45 29l7 2M75 29l-7 2" stroke="#1f2433" stroke-width="2.2" stroke-linecap="round"/>' +
      '</g></svg></div>';
  }
  function confetti(n, base) {
    var cs = ['#ffd166', '#ff7b8f', '#4fd1aa', '#8b8cf8', '#fff'], h = '';
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2, r = 80 + (i % 4) * 28;
      h += '<i class="bs-cf" style="--c:' + cs[i % 5] + ';--d:' + (0.05 * (i % 6)).toFixed(2) + 's;--x:' + Math.round(Math.cos(a) * r) + 'px;--y:' + Math.round(Math.sin(a) * r - 20) + 'px;--r:' + (i * 47) + 'deg"></i>';
    }
    return h;
  }

  /* ---------- scenes ---------- */
  var SC = [
    { d: 6500, t: function () { var n = NM(); return [L('Meet ' + n, 'পরিচয় করুন ' + OF(n) + ' সাথে'), L('Rickshaw, bazaar, bills, loans. Money moves all day, and ' + n + ' cannot tell where it goes.', 'রিকশা, বাজার, বিল, ধার। সারাদিন টাকা আসে-যায়, কিন্তু কোথায় যায় ' + n + ' বুঝতে পারেন না।')]; },
      h: function () {
        var c = CUR(), chips = [
          [L('Rickshaw', 'রিকশা'), c + N(30), '', '6%', '12%', '0s'], [L('Bazaar', 'বাজার'), c + N(850), 'r', '58%', '4%', '.25s'],
          [L('Rent', 'বাসা ভাড়া'), c + N('8,000'), 'r', '4%', '34%', '.5s'], [L('Tea', 'চা'), c + N(20), '', '66%', '30%', '.75s'],
          [L('Lent to a friend', 'বন্ধুকে ধার'), c + N('2,000'), 'r', '2%', '56%', '1s'], [L('Salary', 'বেতন'), '+' + c + N('25,000'), 'g', '60%', '52%', '1.25s']];
        return '<div class="bs-sc">' + chips.map(function (x) { return '<div class="bs-c ' + x[2] + '" style="left:' + x[3] + ';top:' + x[4] + ';--d:' + x[5] + '">' + x[0] + '<small>' + x[1] + '</small></div>'; }).join('') +
          '<div class="bs-q" style="left:44%;top:32%;--d:1.2s">?</div><div class="bs-q" style="left:84%;top:42%;--d:1.4s">?</div><div class="bs-q" style="left:24%;top:48%;--d:1.6s">?</div>' +
          '<div class="bs-th">' + L('Where did my money go?', 'আমার টাকা গেল কোথায়?') + '</div>' + person('walk') + '<div class="bs-rd"></div></div>';
      } },
    { d: 6200, t: function () { var n = NM(); return [L('Then, one day…', 'তারপর একদিন…'), L(n + ' installed Budget. Quick, free, and no complicated setup.', n + ' ফোনে Budget ইনস্টল করলেন। দ্রুত, ফ্রি, কোনো জটিল সেটআপ নেই।')]; },
      h: function () {
        return '<div class="bs-sc"><div class="bs-ph"><div class="bs-ps"><div class="bs-ins"><svg class="bs-rg" viewBox="0 0 46 46"><circle class="a" cx="23" cy="23" r="20"/><circle class="b" cx="23" cy="23" r="20"/></svg><div class="bs-btn">' + L('Install', 'ইনস্টল') + '</div></div>' +
          '<div class="bs-ok">' + ICON.replace('class="bs-ic"', 'class="bs-ic pop"') + '</div><div class="bs-lbl" style="position:absolute;bottom:22%">Budget</div></div></div>' + confetti(22, 3.1) + person('happy', ' style="left:16%;width:22%;bottom:0"') + '</div>';
      } },
    { d: 6800, t: function () { return [L('Every taka finds its place', 'প্রতিটি টাকা পায় তার জায়গা'), L('Entries sort into categories and wallets, so ' + NM() + ' finally sees where the money goes.', 'এন্ট্রি ক্যাটাগরি ও ওয়ালেটে গুছিয়ে যায়, তাই ' + NM() + ' অবশেষে দেখতে পান টাকা কোথায় যাচ্ছে।')]; },
      h: function () {
        var c = CUR(), fl = [['-34px', '-10px', '0s', L('Rent', 'ভাড়া')], ['120px', '-20px', '.15s', L('Tea', 'চা')], ['-110px', '60px', '.3s', L('Salary', 'বেতন')], ['110px', '90px', '.45s', L('Bazaar', 'বাজার')], ['-80px', '150px', '.6s', L('Rickshaw', 'রিকশা')], ['80px', '170px', '.75s', L('Loan', 'ধার')]];
        var seg = [[96, 0, '#6366f1'], [66, -96, '#ff7b8f'], [50, -162, '#4fd1aa'], [39.3, -212, '#ffd166']], d = '';
        seg.forEach(function (s, i) { d += '<circle class="s" cx="50" cy="50" r="40" style="--l:' + s[0] + ';--o:' + s[1] + ';--d:' + (1.5 + i * 0.25) + 's" stroke="' + s[2] + '"/>'; });
        var rows = [['#6366f1', L('Home', 'বাসা'), c + N('8,000')], ['#ff7b8f', L('Food', 'খাবার'), c + N('5,200')], ['#4fd1aa', L('Travel', 'যাতায়াত'), c + N('2,100')]];
        return '<div class="bs-sc"><div class="bs-ph"><div class="bs-ps" style="justify-content:flex-start;padding-top:26px"><div class="bs-dn"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" stroke="#e6e9f5"/>' + d + '</svg><b>' + L('May', 'মে') + '</b></div>' +
          '<div class="bs-ls">' + rows.map(function (r, i) { return '<div class="bs-li" style="--c:' + r[0] + ';--d:' + (2.3 + i * 0.25) + 's"><i></i>' + r[1] + '<span>' + r[2] + '</span></div>'; }).join('') + '</div></div></div>' +
          fl.map(function (f) { return '<div class="bs-f" style="--x:' + f[0] + ';--y:' + f[1] + ';--d:' + f[2] + '">' + f[3] + '</div>'; }).join('') + '</div>';
      } },
    { d: 6800, t: function () { return [L('Daily life, made easy', 'প্রতিদিনের জীবন সহজ'), L('Quick entries, bill reminders and auto-entries do the boring work for ' + NM() + '.', 'দ্রুত এন্ট্রি, বিলের রিমাইন্ডার আর অটো এন্ট্রি বিরক্তিকর কাজটা ' + OF(NM()) + ' হয়ে করে দেয়।')]; },
      h: function () {
        var c = CUR(), svg = function (p) { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; };
        var rows = [['#f59e0b', svg('<path d="M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 5h-2M8 3v3M12 3v3"/>'), L('Tea', 'চা'), L('8:10 am · Quick entry', 'সকাল ৮:১০ · দ্রুত এন্ট্রি'), c + N(20), '0.3s'],
          ['#6366f1', svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18"/>'), L('Rent', 'বাসা ভাড়া'), L('1st of month · Auto entry', 'মাসের ১ তারিখ · অটো এন্ট্রি'), c + N('8,000'), '1.0s'],
          ['#d9435b', svg('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 21a2 2 0 0 0 4 0"/>'), L('Mobile bill', 'মোবাইল বিল'), L('Reminder · due tomorrow', 'রিমাইন্ডার · কাল শেষ'), c + N(450), '1.7s'],
          ['#0f9d7a', svg('<path d="M4 12h12M12 6l6 6-6 6"/>'), L('Loan returned', 'ধার ফেরত'), L('Friend paid you back', 'বন্ধু ফেরত দিল'), '+' + c + N('2,000'), '2.4s']];
        return '<div class="bs-sc"><div class="bs-sun"></div><div class="bs-lt" style="top:20%">' + rows.map(function (r) {
          return '<div class="bs-rw" style="--c:' + r[0] + ';--d:' + r[5] + '"><span class="t">' + r[1] + '</span><div>' + r[2] + '<small>' + r[3] + '</small></div><em>' + r[4] + '</em><span class="ck">' + CHECK + '</span></div>';
        }).join('') + '</div>' + person('happy walk', ' style="left:14%;width:24%;bottom:2%"') + '</div>';
      } },
    { d: 0, t: function () {
        var n = NM();
        return [L(n + ' is calm now', n + ' এখন নিশ্চিন্ত'), L('Savings grow, loans are tracked, and ' + n + ' sleeps well. A calm money life starts with Budget.', 'সঞ্চয় বাড়ে, ধারের হিসাব থাকে, ' + OF(n) + ' রাতে ভালো ঘুম হয়। নিশ্চিন্ত টাকার জীবন শুরু হয় Budget দিয়ে।')];
      },
      h: function () {
        var coins = '';
        for (var i = 0; i < 7; i++) coins += '<i class="bs-coin" style="--x:' + (-26 + (i % 3) * 22) + 'px;--d:' + (0.2 + i * 0.32).toFixed(2) + 's"></i>';
        return '<div class="bs-sc"><div class="bs-jar"><svg viewBox="0 0 100 130" style="width:100%"><defs><clipPath id="bsj"><rect x="14" y="18" width="72" height="104" rx="18"/></clipPath></defs><rect x="14" y="18" width="72" height="104" rx="18" fill="rgba(255,255,255,.16)" stroke="#fff" stroke-width="3"/><g clip-path="url(#bsj)"><rect class="fill" x="14" y="26" width="72" height="96" fill="#ffd166"/></g><rect x="28" y="6" width="44" height="14" rx="5" fill="#fff"/></svg>' + coins + '</div>' +
          '<div class="bs-st"><div class="bs-sb" style="--d:.9s"><b data-to="4500" data-p="' + CUR() + '">' + CUR() + N(0) + '</b><small>' + L('saved this month', 'এ মাসে সঞ্চয়') + '</small></div><div class="bs-sb" style="--d:1.2s"><b data-to="12" data-p="">' + N(0) + '</b><small>' + L('days of tracking', 'দিনের হিসাব') + '</small></div></div>' +
          '<div class="bs-vp">' + BADGE + '<span>' + L('Signed in with Google. Your data stays in your own account.', 'Google দিয়ে সাইন-ইন। আপনার ডেটা থাকে আপনার নিজের অ্যাকাউন্টে।') + '</span></div>' +
          confetti(26, 1.8) + '</div>';
      } }
  ];

  /* ---------- player ---------- */
  function count(el, to, pre) {
    var t0 = performance.now(), my = tok, dur = 1600;
    (function f(t) { if (my !== tok) return; var p = Math.min(1, (t - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - p, 3))); el.textContent = pre + N(v.toLocaleString('en')); if (p < 1) raf = requestAnimationFrame(f); })(t0);
  }
  function go(i) {
    clearTimeout(tm); cancelAnimationFrame(raf); tok++;
    idx = Math.max(0, Math.min(SC.length - 1, i));
    var s = SC[idx], last = idx === SC.length - 1, tx = s.t();
    ROOT.setAttribute('data-s', idx);
    ROOT.querySelector('.bs-pg').innerHTML = SC.map(function (x, k) { return '<i class="' + (k < idx ? 'dn' : k === idx && s.d ? 'on' : k === idx ? 'dn' : '') + '"><b' + (k === idx && s.d ? ' style="animation-duration:' + s.d + 'ms"' : '') + '></b></i>'; }).join('');
    ROOT.querySelector('.bs-stage').innerHTML = s.h();
    ROOT.querySelector('.bs-cap').innerHTML = '<h2>' + tx[0] + '</h2><p>' + tx[1] + '</p>' + (last ? '<div class="bs-end"><button class="a" data-bs="re">' + L('Watch again', 'আবার দেখুন') + '</button><button class="b" data-bs="x">' + L('Close', 'বন্ধ করুন') + '</button></div>' : '');
    ROOT.querySelectorAll('[data-to]').forEach(function (e) { setTimeout(function () { count(e, +e.getAttribute('data-to'), e.getAttribute('data-p') || ''); }, 900); });
    if (s.d && !ROOT.hasAttribute('data-hold')) tm = setTimeout(function () { go(idx + 1); }, s.d);
  }
  function close() {
    clearTimeout(tm); cancelAnimationFrame(raf); tok++;
    if (!ROOT) return;
    unwake();
    var r = ROOT; ROOT = null; r.style.transition = 'opacity .25s'; r.style.opacity = 0; r.style.animation = 'none';
    setTimeout(function () { r.remove(); }, 260);
    document.removeEventListener('keydown', key); document.removeEventListener('visibilitychange', vis);
    document.documentElement.style.overflow = document.body.style.overflow = '';
  }
  function key(e) { if (!ROOT) return; if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(idx + 1); else if (e.key === 'ArrowLeft') go(idx - 1); }
  function vis() { if (!ROOT) return; if (document.hidden) { clearTimeout(tm); } else { wake(); go(idx); } }

  function open() {
    if (ROOT) return;
    if (!document.getElementById('bst-css')) { var st = document.createElement('style'); st.id = 'bst-css'; st.textContent = CSS; document.head.appendChild(st); }
    ROOT = document.createElement('div'); ROOT.id = 'bst'; ROOT.setAttribute('role', 'dialog'); ROOT.setAttribute('aria-modal', 'true'); ROOT.setAttribute('aria-label', L(NM() + '\'s story', OF(NM()) + ' গল্প'));
    ROOT.innerHTML = '<div class="bs-top"><div class="bs-pg"></div><button class="bs-x" data-bs="x" aria-label="' + L('Close', 'বন্ধ') + '">✕</button></div><div class="bs-stage"></div><div class="bs-cap"></div>';
    document.body.appendChild(ROOT);
    document.documentElement.style.overflow = document.body.style.overflow = 'hidden';
    ROOT.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-bs]');
      if (b) { var a = b.getAttribute('data-bs'); if (a === 'x') close(); else if (a === 're') go(0); return; }
      var w = ROOT.getBoundingClientRect().width, x = e.clientX - ROOT.getBoundingClientRect().left;
      go(x < w * 0.3 ? idx - 1 : idx + 1);
    });
    document.addEventListener('keydown', key); document.addEventListener('visibilitychange', vis);
    wake();
    go(0);
  }
  window.budgetStory = open;

  /* tapping the verified badge beside the user's name opens the story (only the profile sheet).
     A finger is bigger than the 22px icon, so a tap within 12px of the badge counts too. */
  document.addEventListener('click', function (e) {
    if (ROOT) return;
    var hit = null, list = document.querySelectorAll('svg.vb'), x = e.clientX, y = e.clientY, P = 12;
    for (var i = 0; i < list.length; i++) {
      var v = list[i];
      if (v.closest('.bd-gpn, .ac')) continue; /* only the badge in the profile sheet, not the Settings card or the badge list */
      var r = v.getBoundingClientRect();
      if (!r.width) continue;
      if (x >= r.left - P && x <= r.right + P && y >= r.top - P && y <= r.bottom + P) { hit = v; break; }
    }
    if (!hit) return;
    e.preventDefault(); e.stopPropagation(); open();
  }, true);
})();
