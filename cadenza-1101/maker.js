/* ===== 出題工具（cadenza-1101）=====
   左邊嵌入 App 原本的練習頁（?maker=1），出題、譜例、音檔都由練習頁本人產生；
   這裡負責題目列表、預覽卡片、A4 排版、列印與 mp3 打包。 */
(function () {
  'use strict';
  var STORE = 'earTrainer.maker.paper', NOPV = 'earTrainer.maker.noPreview';

  /* 題型：第三階段起全部開放 */
  var TYPES = [
    { id: 'interval', label: '音程', page: 'interval-trainer.html', on: true },
    { id: 'chord', label: '和絃', page: 'chord-trainer.html', on: true },
    { id: 'rhythm', label: '節奏', page: 'rhythm-trainer.html', on: true },
    { id: 'melody', label: '單旋律', page: 'melody-trainer.html', on: true, isNew: true },   // v.116：有調性旋律 New!
    { id: 'twopart', label: '兩聲部', page: 'two-part-trainer.html', on: true, isNew: true },
    { id: 'pitcherr', label: '找錯音', page: 'pitch-error-trainer.html', on: true, isNew: true },   // v.116：有調性改用新出題程式、加難度
    { id: 'pitchstack', label: '音堆', page: 'pitch-stack-trainer.html', on: true },
    { id: 'fourpart', label: '四部和聲', page: 'four-part-trainer.html', on: true },
    { id: 'chorale', label: '聖詠和聲', page: 'chorale-trainer.html', on: true }   // v111
  ];
  /* 大題：預設順序（v106.8 起比照大學檔模擬考的順序與名稱）。
     v.116.20（作者 2026-12-28）：單旋律、兩聲部分調性／非調性、記憶（1 小節）、長篇（8 小節以上，不含弱起小節），調性在前；
     原本的 id（melody、memMelody、twopart、memTwopart）留給非調性，作者改過的大題名稱跟著留下。大題順序可以自己移動（paper.secOrder）。 */
  var SECTIONS = [
    { id: 'pitcherr', name: '音高的辨認' },
    { id: 'interval', name: '音程' }, { id: 'chord', name: '和絃性質判斷' },
    { id: 'rhythm', name: '節奏' }, { id: 'memRhythm', name: '記憶節奏' },
    { id: 'melodyT', name: '調性單旋律' }, { id: 'melody', name: '非調性單旋律' },
    { id: 'memMelodyT', name: '調性記憶旋律' }, { id: 'memMelody', name: '非調性記憶旋律' },
    { id: 'longMelodyT', name: '長篇調性單旋律' }, { id: 'longMelody', name: '長篇非調性單旋律' },
    { id: 'twopartT', name: '調性兩聲部' }, { id: 'twopart', name: '非調性兩聲部' },
    { id: 'memTwopartT', name: '調性記憶兩聲部' }, { id: 'memTwopart', name: '非調性記憶兩聲部' },
    { id: 'longTwopartT', name: '長篇調性兩聲部' }, { id: 'longTwopart', name: '長篇非調性兩聲部' },
    { id: 'pitchstack', name: '音堆辨認' }, { id: 'fourpart', name: '四部和聲' },
    { id: 'chorale', name: '聖詠和聲' }
  ];
  var CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];

  function $(id) { return document.getElementById(id); }
  function today() { var d = new Date(), p = function (x) { return String(x).padStart(2, '0'); }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()); }

  /* ---------- 資料 ---------- */
  var paper = load();
  function load() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    p = p || {};
    p.header = p.header || { title: '', author: '伍祐恆', date: today() };
    p.density = p.density || 'dense';
    p.sectionNames = p.sectionNames || {};
    p.sectionScores = p.sectionScores || {};
    p.items = p.items || [];
    p.items.forEach(noEdTitle);
    p.items.forEach(function (it) {   // v.116.20：沒改過的標題換成新的命名
      var na = normTitle(it.type, it.autoTitle != null ? it.autoTitle : it.title, it.snapshot);
      if (it.autoTitle == null || it.title === it.autoTitle) it.title = na;
      it.autoTitle = na;
      if (it.orig && it.orig.title) it.orig.title = normTitle(it.type, it.orig.title, it.snapshot);
    });
    return p;
  }
  /* ---------- v.116.20 小題自動命名（作者 2026-12-28）----------
     音程、和絃：程度固定的用固定名稱；自訂（含模擬考）照選了哪些：不超過 4 種全部列出，相同的後半段合併（大、小二度；大二、小三度；增、減、半減七和絃；大三、屬七和絃），
     超過 4 種寫「混合音程」「混合和絃」。單旋律、兩聲部不寫弱起；調名不留空格（G大調）。 */
  function poolName(pool, order, label, tail, mixed) {
    var ks = order.filter(function (k) { return pool.indexOf(k) >= 0; });
    if (!ks.length) return null;
    if (ks.length > 4) return mixed;
    if (ks.length === 1) return label[ks[0]];
    var rx = tail === '度' ? /^(完全|大|小|增|減)(.度)$/ : /^(大|小|增|減|屬|半減)(.和絃)$/;   // 品質＋後半段（二度、七和絃…）
    var parts = ks.map(function (k) { var m = label[k].match(rx); return m ? { q: m[1], f: m[2], full: label[k] } : { q: null, f: null, full: label[k] }; });
    if (parts.every(function (x) { return x.f && x.f === parts[0].f; })) return parts.map(function (x) { return x.q; }).join('、') + parts[0].f;
    /* 不同度數／種類：相鄰同一類的合併（大、小三、完全五度；大、小三、屬七和絃） */
    var groups = [];
    parts.forEach(function (x) { var g = groups[groups.length - 1]; if (x.f && g && g.f === x.f) g.qs.push(x.q); else groups.push({ f: x.f, qs: [x.q], full: x.full }); });
    return groups.map(function (g) {
      if (!g.f) return g.full.slice(-tail.length) === tail ? g.full.slice(0, -tail.length) : g.full;
      return g.qs.join('、') + g.f.slice(0, -tail.length);
    }).join('、') + tail;
  }
  function normTitle(type, t, snap) {   // load() 在檔案開頭就會呼叫，對照表寫在函式裡面
    var IV_LABEL = { P1: '完全一度', m2: '小二度', M2: '大二度', m3: '小三度', M3: '大三度', P4: '完全四度', A4_d5: '增四/減五', P5: '完全五度', m6: '小六度', M6: '大六度', m7: '小七度', M7: '大七度', P8: '完全八度' };
    var IV_ORDER = ['P1', 'M2', 'm2', 'M3', 'm3', 'P4', 'A4_d5', 'P5', 'M6', 'm6', 'M7', 'm7', 'P8'];   // 同度數：大在小前面（同和絃）
    var CH_LABEL = { major: '大三和絃', minor: '小三和絃', augmented: '增三和絃', diminished: '減三和絃', major7: '大七和絃', dominant7: '屬七和絃', minor7: '小七和絃', halfDim7: '半減七和絃', dim7: '減七和絃', augmented7: '增七和絃',
                     major9: '大九和絃', minor9: '小九和絃', dominant9: '屬九和絃', dominant7b9: '屬七降九和絃', halfDim9: '半減九和絃' };
    var CH_ORDER = ['major', 'minor', 'augmented', 'diminished', 'major7', 'minor7', 'dominant7', 'augmented7', 'dim7', 'halfDim7', 'major9', 'minor9', 'dominant9', 'dominant7b9', 'halfDim9'];
    var CH_LEVEL = { 1: '大、小三和絃', 2: '大、小、增、減三和絃', 3: '大、小、屬七和絃', 4: '全部七和絃', 5: '三、七和絃混合', 6: '常用九和絃' };
    if (type === 'interval' && snap && snap.pool) {
      if (snap.levelId >= 1 && snap.levelId <= 3 && snap.levelName) return snap.levelName;
      return poolName(snap.pool, IV_ORDER, IV_LABEL, '度', '混合音程') || t;
    }
    if (type === 'chord' && snap && snap.pool) {
      if (CH_LEVEL[snap.levelId]) return CH_LEVEL[snap.levelId];
      return poolName(snap.pool, CH_ORDER, CH_LABEL, '和絃', '混合和絃') || t;
    }
    t = String(t == null ? '' : t);
    if (type === 'melody' || type === 'twopart') t = t.replace(/ 弱起.*$/, '');
    return t.replace(/([A-Ga-g][♯♭#b]?) ([大小]調)/g, '$1$2');
  }
  /* v.116.12（作者 2026-12-28）：標題不再加「（已編輯）」；舊題目自動加上的去掉（作者自己改過的標題不動） */
  function noEdTitle(it) {   // load() 在檔案開頭就會呼叫，所以規則寫在函式裡面（不能用後面才指定的變數）
    var ED_RE = /（已編輯）$/;
    if (!it) return;
    if (it.autoTitle != null) {
      if (ED_RE.test(it.autoTitle)) { var same = it.title === it.autoTitle; it.autoTitle = it.autoTitle.replace(ED_RE, ''); if (same) it.title = it.autoTitle; }
    } else if (ED_RE.test(it.title || '')) it.title = it.title.replace(ED_RE, '');
    if (it.orig && ED_RE.test(it.orig.title || '')) it.orig.title = it.orig.title.replace(ED_RE, '');
  }
  function save() {
    schedulePv();
    var slim = JSON.parse(JSON.stringify(paper, function (k, v) { return (k === 'measures' || k === 'shownBreaks' || k === 'chSvg') ? undefined : v; }));
    try { localStorage.setItem(STORE, JSON.stringify(slim)); } catch (e) {}
  }
  function secName(id) { return paper.sectionNames[id] || SECTIONS.filter(function (s) { return s.id === id; })[0].name; }
  /* ---------- 配分 ---------- */
  function fmtScore(v) { return String(Math.round(v * 100) / 100); }
  function scoreText(v) { return (v == null || v === '') ? '' : '（' + fmtScore(v) + '分）'; }
  function parseScore(t) { t = String(t).trim(); if (t === '') return null; var v = parseFloat(t); return (isFinite(v) && v >= 0) ? v : null; }
  /* 大題的分數：大題有填就用大題的；沒填就用小題的加總（都沒填＝null） */
  function itemSum(secId) {
    var its = paper.items.filter(function (it) { return it.section === secId && it.score != null; });
    return its.length ? its.reduce(function (a, it) { return a + it.score; }, 0) : null;
  }
  function secTotal(secId) { var v = paper.sectionScores[secId]; return v != null ? v : itemSum(secId); }
  function paperTotal() {
    var t = null;
    ordered().forEach(function (g) { var v = secTotal(g.sec); if (v != null) t = (t || 0) + v; });
    return t;
  }
  window.__makerScoreText = scoreText;   // engrave.js 印小題配分用

  function sectionOf(type, data) {
    if (type === 'rhythm') return data.barsCount === 1 ? 'memRhythm' : 'rhythm';
    if (type === 'melody' || type === 'twopart') {   // v.116.20：小節數不含弱起小節；有調號＝調性
      var n = (data.barsCount || 0) - (data.pickup8 ? 1 : 0), base = type === 'melody' ? 'Melody' : 'Twopart';
      var id = n <= 1 ? 'mem' + base : n >= 8 ? 'long' + base : type;
      return id + (data.key ? 'T' : '');
    }
    return type;
  }
  /* v.116.20：大題順序（作者可以移動）。paper.secOrder 沒有的大題照預設順序插在前一個預設大題後面 */
  function secOrder() {
    var cur = (paper.secOrder || []).filter(function (id) { return SECTIONS.some(function (s) { return s.id === id; }); });
    SECTIONS.forEach(function (s, i) {
      if (cur.indexOf(s.id) >= 0) return;
      var at = 0;
      for (var j = i - 1; j >= 0; j--) { var k = cur.indexOf(SECTIONS[j].id); if (k >= 0) { at = k + 1; break; } }
      cur.splice(at, 0, s.id);
    });
    return cur;
  }
  function secOrderCustom() { var d = SECTIONS.map(function (s) { return s.id; }).join(','); return !!paper.secOrder && secOrder().join(',') !== d; }
  function dragSec(e, sec, id) {
    var r0 = sec.getBoundingClientRect(), dy = e.clientY - r0.top;
    var ghost = sec.cloneNode(true); ghost.classList.add('sec-ghost');
    ghost.style.cssText = 'position:fixed; left:' + r0.left + 'px; width:' + r0.width + 'px; top:' + r0.top + 'px; max-height:' + Math.min(r0.height, 160) + 'px; overflow:hidden; z-index:90; pointer-events:none;';
    document.body.appendChild(ghost); sec.classList.add('sec-src');
    var mark = document.createElement('div'); mark.className = 'sec-drop'; var at = null;
    function slots() { return [].slice.call(document.querySelectorAll('#list .sec')); }
    function move(ev) {
      ghost.style.top = (ev.clientY - dy) + 'px';
      var ss = slots(), best = 0, bd = 1e9;
      for (var k = 0; k <= ss.length; k++) {   // 第 k 個大題的上緣（k＝長度：最後一個的下緣）
        var y = k < ss.length ? ss[k].getBoundingClientRect().top : ss[ss.length - 1].getBoundingClientRect().bottom;
        var dd = Math.abs(y - ev.clientY); if (dd < bd) { bd = dd; best = k; }
      }
      at = best;
      if (best < ss.length) ss[best].parentNode.insertBefore(mark, ss[best]); else ss[ss.length - 1].parentNode.insertBefore(mark, ss[ss.length - 1].nextSibling);
      var sc = sec.closest('.right') || document.scrollingElement;
      var rr = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
      if (ev.clientY < rr.top + 40) sc.scrollTop -= 12; else if (ev.clientY > Math.min(rr.bottom, innerHeight) - 40) sc.scrollTop += 12;
    }
    function up() {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      ghost.remove(); mark.remove(); sec.classList.remove('sec-src');
      if (at == null) return;
      var used = ordered().map(function (g) { return g.sec; }), from = used.indexOf(id);
      var nu = used.slice(); nu.splice(from, 1); nu.splice(at > from ? at - 1 : at, 0, id);
      if (nu.join() === used.join()) return;
      var full = secOrder(), k = 0;   // 有題目的大題照新順序填回原本的位置
      full = full.map(function (x) { return used.indexOf(x) >= 0 ? nu[k++] : x; });
      paper.secOrder = full; save(); renderList(); renderPreview();
    }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  function moveSec(id, dir) {   // 跟上一個／下一個「有題目的」大題交換位置
    var ord = secOrder(), used = ordered().map(function (g) { return g.sec; });
    var i = used.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= used.length) return;
    var a = ord.indexOf(id), b = ord.indexOf(used[j]); ord[a] = used[j]; ord[b] = id;
    paper.secOrder = ord; save(); renderList(); renderPreview();
  }
  /* 依大題順序排好的題目，附上編號（大題每次都依題目內容重新判斷：舊考卷、模板、編輯後改了調性或小節數都會放到對的大題） */
  function ordered() {
    var out = [], n = 0;
    paper.items.forEach(function (it) { if (it.data) it.section = sectionOf(it.type, it.data); });
    secOrder().forEach(function (sid) {
      var s = { id: sid };
      var its = paper.items.filter(function (it) { return it.section === s.id; });
      if (!its.length) return;
      out.push({ sec: s.id, items: its.map(function (it) { n++; return { it: it, num: n }; }) });
    });
    return out;
  }
  var uid = function () { return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  /* ---------- 練習頁 iframe ---------- */
  var frames = {}, curTab = null;
  function frameWin(type) {
    var f = frames[type];
    return f && f.contentWindow && f.contentWindow.__maker ? f.contentWindow : null;
  }
  /* v108：練習頁用到才載入。iPhone／iPad 記憶體有限（伍線譜掃描踩過：同時開太多重的東西 Safari 整個崩潰），
     最多同時留 MAX_FRAMES 個，超過就關掉最久沒用、不是目前分頁的那個（它的設定會回到預設）。 */
  var IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var MAX_FRAMES = (IS_IOS || /Android/.test(navigator.userAgent)) ? 2 : 8;
  function evictFrames(keep) {
    var ks = Object.keys(frames);
    while (ks.length >= MAX_FRAMES) {
      var cand = ks.filter(function (k) { return k !== curTab && k !== keep; })
                   .sort(function (a, b) { return (frames[a].__usedAt || 0) - (frames[b].__usedAt || 0); })[0];
      if (!cand) break;
      var f = frames[cand];
      try { f.src = 'about:blank'; } catch (e) {}
      f.remove(); delete frames[cand];
      ks = Object.keys(frames);
    }
  }
  function ensureFrame(type) {
    if (frames[type]) { frames[type].__usedAt = Date.now(); return frames[type]; }
    evictFrames(type);
    var t = TYPES.filter(function (x) { return x.id === type; })[0];
    var f = document.createElement('iframe');
    f.src = '../tutti-1101/' + t.page + '?maker=1';
    f.addEventListener('load', function () { f.__loadedAt = Date.now(); });
    f.__usedAt = Date.now();
    $('frames').appendChild(f);
    frames[type] = f;
    return f;
  }
  function waitFrame(type) {
    ensureFrame(type);
    return new Promise(function (res, rej) {
      var t0 = Date.now();
      (function poll() {
        var w = frameWin(type), f = frames[type];
        /* ⚠ MusicXML 記錄器要等 VexFlow 載入後才掛得上（sheet-export.js 每 0.25 秒試一次），
           所以頁面載入完成後再多等一下，否則剛開的練習頁會「沒有樂譜資料」 */
        if (w && w.SheetExport && w.PianoEngine && f.__loadedAt && Date.now() - f.__loadedAt > 300 && recorderReady(w)) return res(w);
        if (Date.now() - t0 > 30000) return rej(new Error('練習頁載入逾時，請重新整理'));
        setTimeout(poll, 150);
      })();
    });
  }
  /* 記錄器掛上之後，VexFlow 的 StaveNote.draw 會被包一層（sheet-export.js 的 wrap）。
     v106.5：只等固定 0.8 秒不夠——練習頁的計時器被延後時會掛得更晚，改成確認掛好了才算 */
  function recorderReady(w) {
    try { return String(w.Vex.Flow.StaveNote.prototype.draw).indexOf('orig.apply') >= 0; } catch (e) { return false; }
  }
  function showTab(type) {
    curTab = type;
    ensureFrame(type);
    Object.keys(frames).forEach(function (k) { frames[k].classList.toggle('on', k === type); });
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === type); });
  }
  function buildTabs() {
    TYPES.forEach(function (t) {
      var b = document.createElement('button');
      b.textContent = t.label; b.dataset.t = t.id; b.disabled = !t.on;
      if (t.isNew) { var nw = document.createElement('span'); nw.className = 'tab-new'; nw.textContent = 'New!'; b.appendChild(nw); }
      if (!t.on) b.title = '之後的階段才會開放';
      b.onclick = function () { showTab(t.id); };
      $('tabs').appendChild(b);
    });
    showTab('interval');
  }

  /* 練習頁按「出題」時呼叫這裡（練習頁裡的 window.parent.__makerOffer） */
  window.__makerOffer = function (o) {
    var w = frameWin(o.type);
    var cand;
    try { cand = buildCandidate(w, o.type, o.data, o.snapshot, o.title); }
    catch (e) { alert('出題失敗：' + e.message); return; }
    if (o.edited) cand.edited = true;   // v.116：空白題目（自己打譜）
    if (HINTABLE[cand.type] && hintDef()) cand.hint = true;   // v.116.29 首音提示預設
    if (paper.noPreview) { addItem(cand); flash('已加入：' + cand.title); return; }
    openCard(cand, null);
  };
  function buildCandidate(w, type, data, snapshot, title) {
    var xml = w.__maker.musicxml(data);
    title = normTitle(type, title, snapshot);   // v.116.20
    return { id: uid(), type: type, section: sectionOf(type, data), title: title, autoTitle: title, data: data, snapshot: snapshot,
             xml: xml, answers: w.__maker.answers(data), layout: (type === 'interval' || type === 'chord') ? 'cells' : (type === 'fourpart' ? 'grand' : (type === 'pitchstack' ? 'stack' : (type === 'chorale' ? 'chorale' : 'lines'))),
             chSvg: w.__maker.paper ? w.__maker.paper(data) : undefined,   // v111 聖詠和聲：練習頁畫好的譜（作答卷／解答卷；不存進 localStorage，見 prepChorale）
             blankNotes: type === 'pitcherr',   // 找錯音：作答卷要印題目譜
             pageBreak: false, breaks: null,
             orig: EDITABLE[type] ? { data: JSON.parse(JSON.stringify(data)), title: title } : undefined };   // v.116：復原用（剛出題的樣子）
  }
  /* 新題目的自動標題：依題目內容決定標題的題型（四部和聲、找錯音）用頁面給的；其他題型由設定決定，與原本相同 */
  function autoTitleOf(w, data, it) { return (w.__maker.titleOf ? w.__maker.titleOf(data) : null) || it.autoTitle || it.title; }
  /* v111 聖詠和聲：譜例（SVG）一題約 0.4 MB，不存進 localStorage（整個網域共用 5 MB），只存題目資料；
     重新開啟、載入「我的考卷」後，用到時再請練習頁重畫一次（記在 it.chSvg，只放記憶體） */
  var chPending = null;
  function barsOf(it) { return it.data.barsCount || (it.layout === 'grand' ? it.data.bars : 0); }   // v112.13：四部和聲的小節數在 data.bars
  /* v112.12：聖詠和聲換行位置交給練習頁；沒自訂、沒選每行小節數＝null（練習頁照原本每行 3 小節） */
  function chPaperBreaks(it) { return (it.breaks || it.perLine) ? Engrave.chBreaks(it) : null; }
  function chSameBars(a, b) { var qa = a.data && a.data.q, qb = b.data && b.data.q; return !!(qa && qb && qa.bars === qb.bars && !!qa.pickup === !!qb.pickup); }
  function prepChorale() {
    var need = paper.items.filter(function (it) { return it.layout === 'chorale' && !it.chSvg; });
    if (!need.length) return Promise.resolve();
    if (chPending) return chPending;
    chPending = waitFrame('chorale').then(function (w) {
      need.forEach(function (it) { if (!it.chSvg) it.chSvg = w.__maker.paper(it.data, chPaperBreaks(it)); });
      chPending = null;
    }, function (e) { chPending = null; throw e; });
    return chPending;
  }
  window.__makerNeedChorale = function () {   // engrave.js 畫到還沒有譜的聖詠和聲時呼叫（先畫同樣高度的空白，畫好再重排）
    if (chPending) return;
    prepChorale().then(function () { renderList(); renderPreview(); }, function (e) { flash('聖詠和聲譜例載入失敗：' + e.message); });
  };
  function addItem(c) { paper.items.push(c); save(); renderList(); }

  /* ---------- 預覽卡片 ---------- */
  var card = null;   // { cand, replaceId }
  function openCard(cand, replaceId, label, fillMode) {
    card = { cand: cand, replaceId: replaceId, fillMode: !!fillMode && !!EDITABLE[cand.type], preview: false, prevFill: false };
    $('cardTitle').textContent = (label || (replaceId ? '重抽：' : '預覽：')) + cand.title;
    $('cardEdit').style.display = EDITABLE[cand.type] ? '' : 'none';
    $('cardFill').style.display = EDITABLE[cand.type] ? '' : 'none';
    $('cardHintWrap').style.display = HINTABLE[cand.type] ? '' : 'none';
    $('cardHint').checked = !!cand.hint;
    syncFillUi();
    $('cardAdd').textContent = replaceId ? '✓ 取代原題' : '＋ 加入考卷';
    $('noPreviewCard').checked = !!paper.noPreview;
    drawCardScore();
    resetCardAudio();
    $('cardMask').classList.add('on');
  }
  function drawCardScore() {
    var box = $('cardScore'); box.innerHTML = '';
    var d = Engrave.DENSITY.std, c = Object.assign({}, card.cand);
    c.measures = null;
    var el = Engrave.renderItem(c, card.preview ? 'blank' : 'key', d, { item: '', cell: 1 }, card.fillMode ? { fillEdit: toggleGiven } : null);   // 考題預覽＝作答卷的樣子
    el.querySelector('.item-title').remove();
    box.appendChild(el);
  }
  /* ===== v.116 填空設定、首音提示（作者 2026-12-27）=====
     it.given＝[上譜表, 下譜表] 題目給的拍（全曲拍號，從 0 起算）；沒有或 null＝全部要填（一般聽寫）。
     it.hint＝首音提示（單旋律、兩聲部）。兩者只影響作答卷（engrave.js），解答照常；跟著題目存、重抽與編輯譜例保留。 */
  var HINTABLE = { melody: 1, twopart: 1 };
  /* v.116.29（作者 2026-12-29）：首音提示的預設值＝最後一次選的（卡片勾選、列表開／關；單旋律、兩聲部共用），新出的題目照這個 */
  var HINT_KEY = 'earTrainer.maker.hintDefault';
  function hintDef() { try { return localStorage.getItem(HINT_KEY) === '1'; } catch (e) { return false; } }
  function setHintDef(v) { try { localStorage.setItem(HINT_KEY, v ? '1' : '0'); } catch (e) {} }
  function beatTotal(c) {
    var d = c.data || {}, bpb = d.beatsPerBar;
    if (!bpb && d.meter) { var a = parseInt(d.meter.split('/')[0], 10); bpb = d.meterType === 'compound' ? a / 3 : a; }
    return { n: (d.barsCount || 0) * (bpb || 1), bpb: bpb || 1, staves: c.type === 'twopart' ? 2 : 1 };
  }
  function givenCount(c) { return (c.given || []).reduce(function (s, a) { return s + (a ? a.length : 0); }, 0); }
  /* 要填幾拍：有音或休止符開始的拍裡，不是「題目給的」的拍數（被前面長音蓋住的拍不算） */
  function blankCount(c) {
    if (!c.given) return null;
    try {
      var ms = Engrave.parse(c.xml), tm = String(ms[0].time || '4/4').split('/'), ta = parseInt(tm[0], 10) || 4, tb = parseInt(tm[1], 10) || 4;
      var bd = (tb === 8 && ta % 3 === 0) ? 36 : 96 / tb, bpb = Math.max(1, Math.round((ta * 96 / tb) / bd)), n = 0;
      [0, 1].forEach(function (si) {
        var on = {}, g = {}; ((c.given || [])[si] || []).forEach(function (b) { g[b] = 1; });
        ms.forEach(function (m, mi) { var pos = 0; ((m.staves || [])[si] || []).forEach(function (nn) { on[mi * bpb + Math.floor(pos / bd + 1e-6)] = 1; pos += nn.div; }); });
        Object.keys(on).forEach(function (b) { if (!g[b]) n++; });
      });
      return n;
    } catch (e) { return null; }
  }
  function fillLabel(c) { var b = blankCount(c); return b == null ? '' : '要填 ' + b + ' 拍'; }
  function syncFillUi() {
    if (!card) return;
    var c = card.cand, lb = fillLabel(c);
    $('cardFill').textContent = card.fillMode ? '▦ 填空設定中…' : (lb ? '▦ 填空：' + lb : '▦ 填空設定');
    $('cardFill').classList.toggle('primary', card.fillMode);
    $('cardFillBar').classList.toggle('on', card.fillMode);
    $('cardPreview').style.display = EDITABLE[c.type] ? '' : 'none';
    $('cardRevert').style.display = EDITABLE[c.type] ? '' : 'none';
    $('cardPreview').classList.toggle('on', !!card.preview);
  }
  function toggleGiven(si, beat) {
    var c = card.cand, g = c.given ? c.given.map(function (a) { return (a || []).slice(); }) : [[], []];
    while (g.length < 2) g.push([]);
    var i = g[si].indexOf(beat);
    if (i >= 0) g[si].splice(i, 1); else { g[si].push(beat); g[si].sort(function (a, b) { return a - b; }); }
    c.given = (g[0].length || g[1].length) ? g : null;
    drawCardScore(); syncFillUi();
  }
  function quickFill(kind) {
    var c = card.cand, t = beatTotal(c), g = [[], []];
    for (var si = 0; si < t.staves; si++) {
      var all = []; for (var b = 0; b < t.n; b++) all.push(b);
      if (kind === 'show') g[si] = all;
      else if (kind === 'first') g[si] = all.filter(function (b) { return b % t.bpb === 0; });
      else if (kind === 'half') {
        var sh = all.slice(); for (var j = sh.length - 1; j > 0; j--) { var r = Math.floor(Math.random() * (j + 1)), tmp = sh[j]; sh[j] = sh[r]; sh[r] = tmp; }
        g[si] = sh.slice(0, Math.floor(all.length / 2)).sort(function (a, b) { return a - b; });   // 留一半給學生看、一半要填
      }
    }
    c.given = (g[0].length || g[1].length) ? g : null;
    drawCardScore(); syncFillUi();
  }
  $('cardFill').onclick = function () { card.fillMode = !card.fillMode; card.preview = false; drawCardScore(); syncFillUi(); };
  /* 考題預覽：切換鈕（淺藍＝平常，深色＝預覽中）；再按一下回到按之前的畫面（原本在填空設定就回到填空設定） */
  $('cardPreview').onclick = function () {
    if (!card.preview) { card.prevFill = card.fillMode; card.fillMode = false; card.preview = true; }
    else { card.preview = false; card.fillMode = !!card.prevFill; }
    drawCardScore(); syncFillUi();
  };
  /* 復原：回到剛出題、還沒編輯的樣子（譜例、填空、首音提示都還原；作者 2026-12-28） */
  $('cardRevert').onclick = function () {
    var c = card.cand;
    if (!c.edited && !c.given && !!c.hint === (HINTABLE[c.type] ? hintDef() : false)) { flash('已經是剛出題的樣子'); return; }   // v.116.29：首音提示跟預設一樣＝沒改過
    ask('復原會放棄編輯譜例、填空設定與首音提示，回到剛出題的樣子，確定嗎？', async function () {
      var n;
      try {
        if (c.edited && c.orig) {
          var w = await waitFrame(c.type);
          n = buildCandidate(w, c.type, JSON.parse(JSON.stringify(c.orig.data)), c.snapshot, c.orig.title);
          n.id = c.id; n.orig = c.orig;
        } else { n = Object.assign({}, c); n.measures = null; }
      } catch (e) { $('cardMsg').textContent = '復原失敗：' + e.message; $('cardMsg').className = 'msg err'; return; }
      n.edited = false; n.hint = HINTABLE[n.type] ? hintDef() : false; n.given = null;   // v.116.29：復原＝回到預設值
      card.cand = n; card.fillMode = false; card.preview = false; card.prevFill = false;
      $('cardTitle').textContent = '復原：' + n.title; $('cardHint').checked = !!n.hint;
      drawCardScore(); resetCardAudio(); syncFillUi();
    });
  };
  Array.prototype.forEach.call(document.querySelectorAll('#cardFillBar [data-fill]'), function (b) { b.onclick = function () { quickFill(b.dataset.fill); }; });
  $('cardHint').onchange = function (e) { card.cand.hint = e.target.checked; setHintDef(e.target.checked); if (card.preview) drawCardScore(); };
  function resetCardAudio() {
    var a = $('cardAudio'); a.pause(); a.removeAttribute('src'); a.style.display = 'none';
    $('cardPlay').style.display = ''; $('cardMsg').textContent = ''; $('cardMsg').className = 'msg';
  }
  function closeCard() { $('cardAudio').pause(); $('cardMask').classList.remove('on'); card = null; backFromEdit(); }
  /* v.116.24（作者 2026-12-29）：編輯譜例結束（加入／取代、關掉卡片、取消）後回到按「編輯譜例」前的畫面與左邊題型分頁 */
  var editReturn = null;
  function backFromEdit() {
    var r = editReturn; editReturn = null; if (!r) return;
    if (r.tab && r.tab !== curTab) showTab(r.tab);
    if (r.m) { if (isM()) setMTab(r.mtab === 'set' ? lastTab : r.mtab); }
    else if (r.view !== view) setView(r.view);
  }
  $('cardCancel').onclick = closeCard;
  $('noPreviewCard').onchange = function (e) { paper.noPreview = e.target.checked; $('noPreviewTop').checked = paper.noPreview; save(); };
  $('noPreviewTop').onchange = function (e) { paper.noPreview = e.target.checked; save(); };
  $('cardAdd').onclick = function () {
    var c = card.cand;
    if (card.replaceId) {
      var old = paper.items.filter(function (x) { return x.id === card.replaceId; })[0];
      if (old) {
        /* 標題：作者改過的保留；沒改過的換成新題目的標題（四部和聲的調號、找錯音的拍號等會跟著變） */
        c.id = old.id; c.pageBreak = old.pageBreak;
        if (old.autoTitle != null && old.title !== old.autoTitle) c.title = old.title;
        c.section = old.section;
        c.breaks = (old.breaks && (c.layout === 'chorale' ? chSameBars(old, c) : barsOf(old) === barsOf(c))) ? old.breaks : null;
        c.perLine = old.perLine || null;
        if (c.layout === 'chorale' && (c.breaks || c.perLine)) c.chSvg = null;   // v112.12：換行位置不是預設，要照新的換行重畫
        c.score = old.score != null ? old.score : null;
        if (old.data.bpm && c.data.bpm) c.data.bpm = old.data.bpm;   // 作者改過的 mp3 速度保留
        paper.items[paper.items.indexOf(old)] = c;
      }
      save(); renderList();
    } else addItem(c);
    closeCard();
  };
  $('cardRegen').onclick = function () {
    if (card.cand.edited) ask('重抽會放棄你的修改，確定嗎？', cardRegen); else cardRegen();   // v.116
  };
  async function cardRegen() {
    var c = card.cand;
    try {
      var w = await waitFrame(c.type);
      var data = await w.__maker.regen(c.snapshot);   // 聖詠和聲的 regen 回傳 Promise
      var n = buildCandidate(w, c.type, data, c.snapshot, autoTitleOf(w, data, c));
      n.hint = c.hint; n.given = c.given;   // v.116：首音提示、填空設定保留（小節數、拍號不變）
      card.cand = n; drawCardScore(); resetCardAudio(); syncFillUi();
      $('cardTitle').textContent = (card.replaceId ? '重抽：' : '預覽：') + n.title;   // v112.8：重抽後標題跟著換
    } catch (e) { $('cardMsg').textContent = '重抽失敗：' + e.message; $('cardMsg').className = 'msg err'; }
  }

  /* ===== v.116 編輯譜例（節奏、單旋律、兩聲部；作者 2026-12-27）=====
     左邊練習頁切到作答畫面載入這一題，用作答介面修改；完成後重新產生譜例、音檔，回到預覽卡片（列表上的題目＝「取代原題」）。
     標題：維持原本的自動標題（v.116.12 起不加「（已編輯）」）；作者改過的標題保留。 */
  var EDITABLE = { rhythm: 1, melody: 1, twopart: 1 };
  /* 編輯譜例時，焦點在外框（例如剛按完「✎ 編輯譜例」）收到的鍵盤操作轉給編輯中的練習頁（↑↓←→、音名、Ctrl／⌘＋↑↓） */
  var editWin = null;
  document.addEventListener('keydown', function (e) {
    if (!editWin) return;
    try {
      if (!editWin.document.body.classList.contains('maker-editing')) { editWin = null; return; }
      if (editWin.__maker && editWin.__maker.key && editWin.__maker.key(e)) e.preventDefault();
    } catch (er) { editWin = null; }
  });
  async function startEdit(c, replaceId) {
    var w;
    try { w = await waitFrame(c.type); } catch (e) { alert(e.message); return; }
    if (!w.__maker.edit) { alert('這個題型還不能編輯'); return; }
    if (card) closeCard();
    editReturn = { m: isM(), mtab: mtab, view: view, tab: curTab };   // v.116.24
    if (isM()) setMTab('make'); else if (view !== 'edit') setView('edit');
    showTab(c.type);
    flash('在左邊修改，改好按「✔ 完成編輯」');
    editWin = w;
    w.__maker.edit(c.data, function (data) {
      editWin = null;
      var auto = String(c.autoTitle || c.title).replace(/（已編輯）$/, '');
      var n;
      try { n = buildCandidate(w, c.type, data, c.snapshot, auto); } catch (e) { alert('編輯失敗：' + e.message); return; }
      n.edited = true; n.hint = c.hint; n.given = c.given;
      n.orig = c.orig || { data: JSON.parse(JSON.stringify(c.data)), title: c.autoTitle || c.title };   // 復原回到最早出題的樣子
      if (c.autoTitle != null && c.title !== c.autoTitle) n.title = c.title;   // 作者改過的標題保留
      if (c.id && !replaceId) n.id = c.id;
      openCard(n, replaceId, '編輯：');
    }, function () { editWin = null; if (!replaceId || c.id !== replaceId) openCard(c, replaceId); else backFromEdit(); });
  }

  /* ===== 音聽出考卷的更新日誌（v.116 起獨立；v.116.12 改成比照 App：由舊到新、打開時捲到最下面，作者 2026-12-28）=====
     版本標題用工具版號（v1～v7 是上線前的內部版本，從 v8 正式登場開始；v10 涵蓋 App v.110～v.115）。
     按「出題工具 vN」打開；版本更新後第一次進入會自動跳出一次（記在 earTrainer.maker.logSeen）。
     新增：在最下面加一筆，並把 MAKER_LOG_VER 與 index.html 兩處「出題工具 vN」一起改。 */
  var MAKER_LOG_VER = 'v13';
  var MAKER_LOG = [
    { v: 'v8', items: [
      '全新登場！贊助者專屬工具「音聽出考卷」：音程、和絃、節奏、單旋律、兩聲部、找錯音、音堆、四部和聲一鍵出考卷',
      '作答卷與解答同一個版面，可匯出 PDF 與 mp3，可套用模板（考大學檔、考高中檔、自訂模板）並設定配分',
      '支援手機操作，可加入主畫面當作 App 使用'
    ] },
    { v: 'v9', items: ['新增四部和聲「和聲作業」模式，作答卷僅顯示第一個和絃與數字低音'] },
    { v: 'v10', items: [
      '新增「我的考卷」：存檔、複製、改名，並可匯入、匯出檔案',
      '單旋律、兩聲部、找錯音每題可選擇鋼琴或長笛／低音管音色',
      '新增聖詠和聲題',
      '四部和聲、聖詠和聲每題可選擇鋼琴或管風琴音色',
      '新增譜例影片匯出功能，播放時有跟隨游標標示當下的拍點位置',
      '聖詠和聲新增「和聲作業」作答卷樣式',
      '電腦版預覽考卷時，右邊的考卷設定與題目列表會保留，並新增縮放功能（符合寬度、整頁、自訂比例）',
      '四部和聲、聖詠和聲可自訂換行；匯出的檔名使用考卷標題',
      '新增喇叭喚醒功能，可選擇開啟，避免使用藍牙喇叭閒置時進入待機狀態，而導致題目播放不完整'
    ] },
    { v: 'v11', items: [
      '新增「編輯譜例」與「空白題目」，可修改題目或自己打譜',
      '編輯譜例可輸入休止符、附點二分音符、全音符，並支援電腦鍵盤操作與浮動鍵盤',
      '新增「填空」與「首音提示」',
      '長題目最多 64 小節，並加入樂句反覆與轉調',
      '新增弱起拍',
      '考卷最佳化排版功能',
      '新增更新日誌與使用教學'
    ] },
    { v: 'v12', items: [
      '新增全新的節奏輸入法，可輸入音符與休止符，隨時與原版切換使用',
      '兩聲部新增難易度',
      '手機版編輯譜例版面最佳化',
      '電腦版浮動鍵盤預設加高'
    ] },
    { v: 'v13', items: [
      '新增弦樂音色：四部和聲、聖詠和聲可選弦樂合奏、弦樂四重奏；單旋律、兩聲部、音高辨認新增小提琴、大提琴，高音譜號與低音譜號可各自選擇樂器'
    ] }
  ];
  function showMakerLog() {
    var esc = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    $('logBody').innerHTML = MAKER_LOG.map(function (g) {
      return '<div class="mlog-item"><div class="mlog-ver">' + esc(g.v) + '</div><ul>' + g.items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    }).join('');
    $('logCur').textContent = '目前版本 出題工具 ' + MAKER_LOG_VER;
    $('logMask').classList.add('on');
    $('logBody').scrollTop = $('logBody').scrollHeight;   // 最新的在最下面
    try { localStorage.setItem('earTrainer.maker.logSeen', MAKER_LOG_VER); } catch (e) {}
  }
  $('logClose').onclick = function () { $('logMask').classList.remove('on'); };
  $('logMask').addEventListener('click', function (e) { if (e.target === $('logMask')) $('logMask').classList.remove('on'); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-log]'), function (b) { b.onclick = showMakerLog; });
  /* ===== v.116.27 使用教學（作者 2026-12-29）：? 按鈕（電腦版匯出旁、手機版 ⚙️ 旁），4 頁、每頁兩類，翻頁（按鈕、小圓點、左右滑動、← →） ===== */
  var HELP = [
    [['快速開始', ['左邊選題型、調好設定，按「➕ 出題」，看完預覽卡片按「加入考卷」', '勾選「出題後直接加入」可跳過預覽卡片']],
     ['題目列表', ['拖 ≡ 調整小題順序（同一大題內）', '大題標題的 ≡ 或 ▲▼ 移動整個大題', '大題、小題名稱可直接修改，並可填配分', '🔄 重抽、🗑 刪除']]],
    [['編輯譜例與空白題目', ['節奏、單旋律、兩聲部可按「✎ 編輯譜例」修改，或用「📝 空白題目」自己打譜', '先在「1. 編輯節奏」填節奏，再到「2. 編輯音高」改音高', '節奏可切換原版鍵盤或全新的節奏輸入法', '電腦鍵盤：← → 選音、↑ ↓ 半音、C～B 輸入音名、Ctrl／⌘＋↑ ↓ 換八度', '浮動鍵盤可拖曳、調整大小', '節奏填滿就能完成；「↺ 復原」回到剛出題的樣子']],
     ['填空與首音提示', ['「▦ 填空設定」逐拍選擇給學生看、要學生填的部分', '「首音提示」把第一個音以虛線符頭印在作答卷上', '「考題預覽」先看作答卷的樣子']]],
    [['分頁與排版', ['「標準／濃縮／更緊」調整整份的大小與間距', '拖動換頁線改換頁位置；「＋ 在這裡換頁」新增換頁；「↺ 復原」回到自動', '預覽時每頁上方的「− ＋ ↺」微調這頁的間距', '放不下時會提示還差幾 mm']],
     ['預覽與匯出', ['「預覽作答卷／預覽解答」切換，可縮放', '「📤 匯出」：PDF、列印、mp3、譜例影片、考卷檔；檔名用考卷標題']]],
    [['模板與我的考卷', ['「📋 套用模板」：考大學檔、考高中檔，或自訂模板', '「📁 我的考卷」：存檔、另存新考卷、複製、改名、匯入／匯出檔案']],
     ['其他', ['每題可選擇音色', '「喇叭喚醒」（小耳朵）避免藍牙喇叭待機，吃掉題目開頭', '點「出題工具 v13」查看更新日誌']]]
  ];
  var helpAt = 0;
  function helpShow(i) {
    var esc = function (t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
    helpAt = Math.max(0, Math.min(HELP.length - 1, i));
    $('helpPg').textContent = (helpAt + 1) + '／' + HELP.length;
    $('helpBody').innerHTML = HELP[helpAt].map(function (c) { return '<h4>' + esc(c[0]) + '</h4><ul>' + c[1].map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>'; }).join('');
    $('helpBody').scrollTop = 0;
    $('helpPrev').classList.toggle('hid', helpAt === 0);
    $('helpNext').textContent = helpAt === HELP.length - 1 ? '完成' : '下一頁 ›';
    $('helpDots').innerHTML = HELP.map(function (x, k) { return '<i class="' + (k === helpAt ? 'on' : '') + '" data-k="' + k + '" title="第 ' + (k + 1) + ' 頁"></i>'; }).join('');
  }
  function helpClose() { $('helpMask').classList.remove('on'); }
  $('btnHelp').onclick = function () { helpShow(0); $('helpMask').classList.add('on'); };
  $('helpPrev').onclick = function () { helpShow(helpAt - 1); };
  $('helpNext').onclick = function () { if (helpAt === HELP.length - 1) helpClose(); else helpShow(helpAt + 1); };
  $('helpDots').onclick = function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (k != null) helpShow(+k); };
  $('helpClose').onclick = helpClose;
  $('helpMask').addEventListener('click', function (e) { if (e.target === $('helpMask')) helpClose(); });
  document.addEventListener('keydown', function (e) {
    if (!$('helpMask').classList.contains('on')) return;
    if (e.key === 'ArrowLeft') { helpShow(helpAt - 1); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { helpShow(helpAt + 1); e.preventDefault(); }
    else if (e.key === 'Escape') helpClose();
  });
  (function () {   // 手機左右滑動
    var x0 = null, y0 = null, box = $('helpBody');
    box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    box.addEventListener('touchend', function (e) {
      if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) helpShow(helpAt + (dx < 0 ? 1 : -1));
    }, { passive: true });
  })();
  window.__makerMaybeLog = function () {
    var seen = null; try { seen = localStorage.getItem('earTrainer.maker.logSeen'); } catch (e) {}
    if (seen !== MAKER_LOG_VER) setTimeout(showMakerLog, 400);
  };

  /* ===== v.116 浮動鍵盤（電腦版編輯譜例，作者 2026-12-28）=====
     練習頁開始編輯時呼叫 __makerKeys.open(練習頁 window)：把練習頁下方的鍵盤區（分頁、節奏鍵／音高鍵）和 ⌒、⌫ 複製到外框的浮動視窗，
     可以在整個畫面上拖動（標題列）、右下角拖曳調整大小、縮成一條；位置與大小記在 localStorage。
     視窗裡的按鈕是「鏡像」：點下去照同樣的位置找到練習頁裡真正的按鈕按它；練習頁的鍵盤一有變化（灰掉、切分頁、標示）就重新複製。
     練習頁那邊加上 body.maker-floatkeys：原本的鍵盤移到畫面外、譜例區佔滿高度。手機版（body.m）不浮動，維持上下分層。 */
  var KEYS_BOX = 'earTrainer.maker.keysBox';
  var kw = { el: null, host: null, root: null, w: null, obs: null, srcs: [], css: '', t: null };
  function kwBuild() {
    if (kw.el) return;
    var el = document.createElement('div'); el.id = 'keysWin'; el.className = 'keys-win';
    el.innerHTML = '<div class="kw-head" id="kwHead"><span class="kw-title">⌨ 鍵盤</span><span class="kw-tip">拖曳這裡移動・右下角調整大小</span>' +
      '<button type="button" class="kw-btn" id="kwMin" title="縮小／展開">－</button></div><div class="kw-body" id="kwBody"></div>';
    document.body.appendChild(el);
    kw.el = el; kw.host = el.querySelector('#kwBody'); kw.root = kw.host.attachShadow({ mode: 'open' });
    /* 拖動 */
    var head = el.querySelector('#kwHead'), drag = null;
    head.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.kw-btn')) return;
      var r = el.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; head.setPointerCapture(e.pointerId); e.preventDefault();
    });
    head.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var x = Math.max(0, Math.min(window.innerWidth - 80, e.clientX - drag.dx)), y = Math.max(0, Math.min(window.innerHeight - 36, e.clientY - drag.dy));
      el.style.left = x + 'px'; el.style.top = y + 'px';
    });
    head.addEventListener('pointerup', function () { if (drag) { drag = null; kwSave(); } });
    el.querySelector('#kwMin').onclick = function () { el.classList.toggle('min'); this.textContent = el.classList.contains('min') ? '＋' : '－'; kwSave(); };
    if (window.ResizeObserver) new ResizeObserver(function () { if (kw.w && !el.classList.contains('min')) kwSave(); }).observe(el);
    /* 鏡像按鈕的點擊 → 練習頁的同一個按鈕 */
    kw.root.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var tgt = e.composedPath()[0];
      for (var i = 0; i < kw.srcs.length; i++) {
        var m = kw.srcs[i].mirror; if (!m || !m.contains(tgt)) continue;
        var path = [], n = tgt;
        while (n && n !== m) { path.unshift(Array.prototype.indexOf.call(n.parentNode.children, n)); n = n.parentNode; }
        /* 照同樣的位置找到練習頁裡的元素；點到按鈕裡的節奏圖（SVG）時往上找到真正的按鈕再按（SVG 元素不能 .click()） */
        var s = kw.srcs[i].src;
        for (var q = 0; q < path.length; q++) { var nx = s.children[path[q]]; if (!nx) break; s = nx; }
        while (s && s !== kw.srcs[i].src.parentNode && typeof s.click !== 'function') s = s.parentNode;
        if (s && typeof s.click === 'function') s.click();
        return;
      }
    }, true);
  }
  function kwSave() {
    if (!kw.el) return;
    var r = kw.el.getBoundingClientRect();
    try { localStorage.setItem(KEYS_BOX, JSON.stringify({ x: r.left, y: r.top, w: kw.el.classList.contains('min') ? (kwBoxLoad() || {}).w : r.width, h: kw.el.classList.contains('min') ? (kwBoxLoad() || {}).h : r.height, min: kw.el.classList.contains('min') })); } catch (e) {}
  }
  function kwBoxLoad() { try { return JSON.parse(localStorage.getItem(KEYS_BOX) || 'null'); } catch (e) { return null; } }
  function kwPlace(w) {
    var b = kwBoxLoad(), el = kw.el, W = (b && b.w) || 560, H = (b && b.h) || 500;   // v12：預設加高（鍵盤 2 的休止符兩排不被切到）
    var x, y;
    if (b && b.x != null) { x = b.x; y = b.y; }
    else {   // 第一次：放在左邊出題區的右下角
      var fr = w.frameElement ? w.frameElement.getBoundingClientRect() : { right: window.innerWidth / 2, bottom: window.innerHeight };
      x = fr.right - W - 16; y = fr.bottom - H - 16;
    }
    W = Math.min(W, window.innerWidth - 20); H = Math.min(H, window.innerHeight - 20);
    x = Math.max(0, Math.min(window.innerWidth - W - 4, x)); y = Math.max(0, Math.min(window.innerHeight - H - 4, y));   // 整個視窗都在畫面內
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.width = W + 'px'; el.style.height = H + 'px';
    el.classList.remove('min'); el.querySelector('#kwMin').textContent = '－';   // 每次開始編輯都展開（縮成一條只在這次編輯中有效）
  }
  function kwCss(w) {
    var out = [];
    Array.prototype.forEach.call(w.document.styleSheets, function (sh) {
      try { Array.prototype.forEach.call(sh.cssRules, function (r) { out.push(r.cssText); }); } catch (e) {}
    });
    var bs = w.getComputedStyle(w.document.body);
    return out.join('\n').replace(/:root\b/g, ':host') +
      '\n:host{display:block;font-family:' + bs.fontFamily + ';color:' + bs.color + ';font-size:' + bs.fontSize + '}' +
      '\n.practice-bottom-scroll{overflow:visible!important;padding:6px 4px 10px!important;background:transparent!important;flex:none!important}' +
      '\n.kw-acts{display:flex;gap:8px;justify-content:center;margin:2px 0 8px}.kw-acts:empty{display:none}';
  }
  function kwRender() {
    if (!kw.w) return;
    var scroll = kw.host.scrollTop;
    kw.root.innerHTML = '';
    var st = document.createElement('style'); st.textContent = kw.css; kw.root.appendChild(st);
    var acts = document.createElement('div'); acts.className = 'kw-acts'; kw.root.appendChild(acts);
    kw.srcs.forEach(function (o) {
      var c = document.importNode(o.src, true);
      [c].concat(Array.prototype.slice.call(c.querySelectorAll('*'))).forEach(function (n) {
        Array.prototype.slice.call(n.attributes).forEach(function (a) { if (/^on/i.test(a.name)) n.removeAttribute(a.name); });
      });
      o.mirror = c;
      (o.act ? acts : kw.root).appendChild(c);
    });
    kw.host.scrollTop = scroll;
    kwGrow();
  }
  /* v12：切到鍵盤 2 時，視窗矮到切掉按鈕就自動長高一次（不超出畫面；這次編輯只長一次，之後使用者自己調整的大小照舊） */
  function kwGrow() {   // 等練習頁的鍵盤排好（鍵盤 1 的單顆列藏起來）再量
    if (kw.growT || kw.grown) return;
    kw.growT = setTimeout(function () { kw.growT = null; kwGrowNow(); }, 300);
  }
  function kwGrowNow() {
    var el = kw.el; if (!el || !kw.w || kw.grown || el.classList.contains('min') || !kw.root.querySelector('.kb2-pad')) return;
    kw.grown = true;
    var need = kw.host.scrollHeight - kw.host.clientHeight; if (need <= 2) return;
    var r = el.getBoundingClientRect(), H = Math.min(window.innerHeight - 8, r.height + need + 12);
    var y = Math.max(4, Math.min(r.top, window.innerHeight - H - 4));
    el.style.height = H + 'px'; el.style.top = y + 'px';
    kwSave();
  }
  function kwSchedule() { if (kw.t) return; kw.t = setTimeout(function () { kw.t = null; kwRender(); }, 25); }
  window.__makerKeys = {
    open: function (w) {
      editWin = w;
      if (isM()) return;
      kwBuild();
      kw.w = w;
      w.document.body.classList.add('maker-floatkeys');
      var d = w.document;
      kw.srcs = [];
      ['-tieBtn', '-backspaceBtn'].forEach(function (suf) { var b = d.querySelector('[id$="' + suf + '"]'); if (b) kw.srcs.push({ src: b, act: true }); });
      var main = d.querySelector('.practice-bottom-scroll'); if (main) kw.srcs.push({ src: main, act: false });
      kw.css = kwCss(w);
      if (kw.obs) kw.obs.disconnect();
      kw.obs = new MutationObserver(kwSchedule);
      kw.srcs.forEach(function (o) { kw.obs.observe(o.src, { subtree: true, childList: true, attributes: true, characterData: true }); });
      kwPlace(w);
      kw.grown = false;
      kw.el.style.display = 'flex';
      kwRender();
    },
    close: function (w) {
      if (kw.w && kw.w === w) {
        if (kw.obs) kw.obs.disconnect(); kw.obs = null;
        try { w.document.body.classList.remove('maker-floatkeys'); } catch (e) {}
        kw.w = null; kw.srcs = []; if (kw.root) kw.root.innerHTML = '';
        if (kw.el) kw.el.style.display = 'none';
      }
      if (editWin === w) editWin = null;
    }
  };
  $('cardEdit').onclick = function () { var c = card.cand, r = card.replaceId; startEdit(c, r); };
  $('cardPlay').onclick = async function () {
    var c = card.cand;
    $('cardMsg').textContent = '產生聲音中…';
    try {
      var w = await waitFrame(c.type);
      var buf = await w.PianoEngine.renderOffline(w.__maker.events(c.data));
      if (!card || card.cand !== c) return;
      var a = $('cardAudio'); a.src = URL.createObjectURL(wavBlob(buf));
      a.style.display = ''; $('cardPlay').style.display = 'none'; $('cardMsg').textContent = '';
      a.play().catch(function () {});
    } catch (e) { $('cardMsg').textContent = '聲音產生失敗：' + e.message; $('cardMsg').className = 'msg err'; }
  };
  /* v118.1：旋律類音色 → [高音譜樂器, 低音譜樂器]；舊考卷的 winds、strings 自動對應 */
  function clefParts(v) {
    if (v === 'winds') v = 'flute+bassoon'; else if (v === 'strings') v = 'violin+cello';
    var a = String(v || 'piano').split('+'); return [a[0] || 'piano', a[1] || 'piano'];
  }
  function wavBlob(buf) {
    var ch = Math.min(2, buf.numberOfChannels), n = buf.length, sr = buf.sampleRate;
    var dv = new DataView(new ArrayBuffer(44 + n * ch * 2));
    function s(o, t) { for (var i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); }
    s(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true);
    dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); s(36, 'data'); dv.setUint32(40, n * ch * 2, true);
    var data = []; for (var c = 0; c < ch; c++) data.push(buf.getChannelData(c));
    var o = 44;
    for (var i = 0; i < n; i++) for (c = 0; c < ch; c++) { var v = Math.max(-1, Math.min(1, data[c][i])); dv.setInt16(o, v < 0 ? v * 32768 : v * 32767, true); o += 2; }
    return new Blob([dv.buffer], { type: 'audio/wav' });
  }

  /* ---------- 確認框、處理中 ---------- */
  function ask(text, ok) {
    $('confirmText').textContent = text; $('confirmMask').classList.add('on');
    $('confirmOk').onclick = function () { $('confirmMask').classList.remove('on'); ok(); };
    $('confirmNo').onclick = function () { $('confirmMask').classList.remove('on'); };
  }
  function busy(msg) { if (msg == null) { $('busyMask').classList.remove('on'); return; } $('busyMsg').textContent = msg; $('busyMask').classList.add('on'); }
  var flashTimer = null;
  function flash(t) {
    var el = $('flash');
    if (!el) { el = document.createElement('div'); el.id = 'flash'; el.style.cssText = 'position:fixed;left:50%;bottom:' + (document.body.classList.contains('m') ? 84 : 26) + 'px;transform:translateX(-50%);background:#262420;color:#fff;padding:9px 16px;border-radius:20px;font-size:13.5px;z-index:60;'; document.body.appendChild(el); }
    el.textContent = t; el.style.display = '';
    clearTimeout(flashTimer); flashTimer = setTimeout(function () { el.style.display = 'none'; }, 1600);
  }

  /* ---------- 題目列表 ---------- */
  var autoBreakIds = {}, midBreaks = {};
  function grp(label, el, after, rowName) {
    var g = document.createElement('label'); g.className = 'it-grp'; g.dataset.row = rowName;
    g.appendChild(document.createTextNode(label)); g.appendChild(el); if (after) g.appendChild(document.createTextNode(after));
    return g;
  }
  /* v110.2：重畫列表時記住捲動位置（清空的那一瞬間高度歸零，瀏覽器會把捲動拉回頂端） */
  function renderList() {
    var keep = [], e = $('list');
    while (e) { if (e.scrollHeight > e.clientHeight && e.scrollTop) keep.push([e, e.scrollTop]); e = e.parentElement; }
    var wy = window.scrollY || 0, minH = $('list').offsetHeight;
    $('list').style.minHeight = minH + 'px';   // 先撐住高度，重畫時不塌陷
    try { renderListRaw(); } finally {
      $('list').style.minHeight = '';
      keep.forEach(function (p) { p[0].scrollTop = p[1]; });
      if (wy && (window.scrollY || 0) !== wy) window.scrollTo(0, wy);
    }
  }
  function renderListRaw() {
    var box = $('list'); box.innerHTML = '';
    var groups = ordered();
    var tot = paperTotal(); $('totalScore').textContent = tot == null ? '' : '總分：' + fmtScore(tot) + ' 分';
    $('mNavList').textContent = '列表' + (paper.items.length ? '（' + paper.items.length + '）' : '');
    if (!groups.length) {
      box.innerHTML = '<div class="empty">' + (window.matchMedia('(max-width: 899px)').matches ? '在「出題」頁選擇題型' : '左邊選擇題型') + '、設定好之後按「➕ 出題」，題目就會依類型自動放進大題。<br>大題名稱、小題標題都可以直接點來修改；拖曳 ≡ 可以在同一個大題裡調整順序。</div>';
      return;
    }
    var starts = pageStarts();
    $('btnPbReset').style.display = paper.items.some(function (x) { return x.pageBreak; }) ? '' : 'none';
    $('btnSecReset').style.display = secOrderCustom() ? '' : 'none';   // v.116.20
    groups.forEach(function (g, gi) {
      if (gi) box.appendChild(pageGap(g.items[0].it, starts));
      var sec = document.createElement('div'); sec.className = 'sec';
      var hn = document.createElement('div'); hn.className = 'sec-name';
      sec.dataset.sec = g.sec;
      /* v.116.21：按住 ≡ 拖動整個大題（小題跟著走） */
      var sg = document.createElement('span'); sg.className = 'grip sec-grip'; sg.textContent = '≡'; sg.title = '拖曳整個大題調整順序';
      sg.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); dragSec(e, sec, g.sec); });
      hn.appendChild(sg);
      hn.insertAdjacentHTML('beforeend', '<span>' + CN[gi] + '、</span>');
      var inp = document.createElement('input'); inp.value = secName(g.sec);
      inp.onchange = function () { paper.sectionNames[g.sec] = inp.value.trim() || SECTIONS.filter(function (s) { return s.id === g.sec; })[0].name; save(); renderList(); };
      hn.appendChild(inp);
      /* v.116.20：整個大題上下移動（小題跟著走） */
      var mv = document.createElement('span'); mv.className = 'sec-mv';
      var up = btn('▲', '整個大題往上移', function () { moveSec(g.sec, -1); }), dn = btn('▼', '整個大題往下移', function () { moveSec(g.sec, 1); });
      up.disabled = gi === 0; dn.disabled = gi === groups.length - 1;
      mv.appendChild(up); mv.appendChild(dn); hn.appendChild(mv);
      var sc = document.createElement('label'); sc.className = 'sc-in'; sc.title = '大題配分（空白＝不印）';
      sc.innerHTML = '<span>配分</span>';
      var si = document.createElement('input'); si.type = 'text'; si.inputMode = 'decimal';
      si.value = paper.sectionScores[g.sec] != null ? fmtScore(paper.sectionScores[g.sec]) : '';
      si.onchange = function () { var v = parseScore(si.value); if (v == null) delete paper.sectionScores[g.sec]; else paper.sectionScores[g.sec] = v; save(); renderList(); };
      sc.appendChild(si); sc.appendChild(document.createTextNode('分')); hn.appendChild(sc);
      sec.appendChild(hn);
      var ss = paper.sectionScores[g.sec], is = itemSum(g.sec);
      if (ss != null && is != null && Math.abs(ss - is) > 1e-9) {
        var wn = document.createElement('div'); wn.className = 'sc-warn';
        wn.textContent = '⚠ 小題配分合計 ' + fmtScore(is) + ' 分，與大題配分 ' + fmtScore(ss) + ' 分不同';
        sec.appendChild(wn);
      }
      g.items.forEach(function (o) {
        var it = o.it, row = document.createElement('div'); row.className = 'it'; row.draggable = false;
        row.dataset.id = it.id; row.dataset.sec = it.section;
        var grip = document.createElement('span'); grip.className = 'grip'; grip.textContent = '≡'; grip.title = '拖曳調整順序';
        var num = document.createElement('span'); num.className = 'it-num'; num.textContent = o.num + '.';
        var ti = document.createElement('input'); ti.value = it.title; ti.title = it.title;   // 太長時滑過去看全文
        ti.onchange = function () { it.title = ti.value.trim() || it.title; ti.value = it.title; save(); };
        var info = document.createElement('span'); info.className = 'it-info';
        info.textContent = it.layout === 'cells' ? (it.data.questions.length + ' 格') : ((it.layout === 'grand' || it.layout === 'chorale') ? (it.answers && it.answers.key ? it.answers.key.replace('：', '') : '') : '');
        var rg = btn('🔄', '重抽', function () { if (it.edited) ask('重抽會放棄你的修改，確定嗎？', function () { regenItem(it); }); else regenItem(it); });   // v.116
        var ed = EDITABLE[it.type] ? btn('✎', '編輯譜例', function () { startEdit(it, it.id); }) : null;
        /* v.116 填空設定：開預覽卡片直接進填空設定（按「✓ 取代原題」才存） */
        var fl = EDITABLE[it.type] ? btn('▦', it.given ? '填空設定（' + fillLabel(it) + '）' : '填空設定', function () {
          var c = Object.assign({}, it); c.measures = null; c.given = it.given ? JSON.parse(JSON.stringify(it.given)) : it.given;
          openCard(c, it.id, '填空：', true);
        }) : null;
        if (fl && it.given) fl.classList.add('on');
        var del = btn('🗑', '刪除', function () { ask('刪除第 ' + o.num + ' 題「' + it.title + '」？', function () { paper.items.splice(paper.items.indexOf(it), 1); save(); renderList(); }); });
        var extra = [];
        /* 每行小節數（節奏、單旋律）：自動／1～4；點過小節線就是「自訂」 */
        if (it.layout === 'lines' && it.data.barsCount > 1) {
          var pl = document.createElement('select'); pl.className = 'it-sel'; pl.title = '每行小節數';
          pl.innerHTML = '<option value="auto">自動</option>' + [1, 2, 3, 4].map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('') +
                         '<option value="custom" disabled>自訂</option>';
          pl.value = it.breaks ? 'custom' : (it.perLine ? String(it.perLine) : 'auto');
          pl.onchange = function () { it.breaks = null; it.perLine = pl.value === 'auto' ? null : parseInt(pl.value, 10); save(); renderList(); renderPreview(); };
          extra.push(grp('每行小節數', pl, null, 'r2'));
        }
        /* v112.13：四部和聲每行小節數：自動（10 小節以內一行、12 小節 6＋6）／4、5、6、8、10；點過小節線就是「自訂」 */
        if (it.layout === 'grand') {
          var gpl = document.createElement('select'); gpl.className = 'it-sel'; gpl.title = '每行小節數';
          gpl.innerHTML = '<option value="auto">自動</option>' + [4, 5, 6, 8, 10].map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('') +
                          '<option value="custom" disabled>自訂</option>';
          gpl.value = it.breaks ? 'custom' : (it.perLine ? String(it.perLine) : 'auto');
          gpl.onchange = function () { it.breaks = null; it.perLine = gpl.value === 'auto' ? null : parseInt(gpl.value, 10); save(); renderList(); renderPreview(); };
          extra.push(grp('每行小節數', gpl, null, 'r2'));
        }
        /* v112.12：聖詠和聲每行小節數：自動（3）／2～4；點過小節線就是「自訂」 */
        if (it.layout === 'chorale') {
          var cpl = document.createElement('select'); cpl.className = 'it-sel'; cpl.title = '每行小節數';
          cpl.innerHTML = '<option value="auto">自動</option>' + [2, 3, 4].map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('') +
                          '<option value="custom" disabled>自訂</option>';
          cpl.value = it.breaks ? 'custom' : (it.perLine ? String(it.perLine) : 'auto');
          cpl.onchange = function () { it.breaks = null; it.perLine = cpl.value === 'auto' ? null : parseInt(cpl.value, 10); it.chSvg = null; save(); renderList(); renderPreview(); };
          extra.push(grp('每行小節數', cpl, null, 'r2'));
        }
        /* mp3 速度（節奏、單旋律、四部和聲）：只影響音檔與預覽播放，譜例不變 */
        if (it.data.bpm) {
          var sp = document.createElement('label'); sp.className = 'it-bpm'; sp.title = 'mp3 速度（只影響音檔，譜例不變）';
          var sym = (it.data.meterType === 'compound') ? '♪' : '♩';
          sp.innerHTML = '<span>播放速度 ' + sym + '=</span>'; sp.dataset.row = 'r2';
          var bi = document.createElement('input'); bi.type = 'number'; bi.min = 40; bi.max = 160; bi.step = 1; bi.value = it.data.bpm;
          bi.onchange = function () { var v = Math.max(40, Math.min(160, parseInt(bi.value, 10) || it.data.bpm)); bi.value = v; it.data.bpm = v; save(); };
          sp.appendChild(bi); extra.push(sp);
        }
        /* v109.1：四部和聲的作答卷樣式（已出好的題目也能切換；只改作答卷顯示，和絃、音檔、解答不變；存模板時一起記住） */
        if (it.type === 'fourpart') {
          var hs = document.createElement('span'); hs.className = 'seg it-seg'; hs.title = '作答卷樣式';
          [['0', '聽寫'], ['1', '和聲作業']].forEach(function (o2) {
            var hb = document.createElement('button'); hb.type = 'button'; hb.textContent = o2[1];
            var on = (o2[0] === '1') === !!it.data.hw; if (on) hb.classList.add('on');
            hb.onclick = function () {
              var v = o2[0] === '1'; if (!!it.data.hw === v) return;
              it.data.hw = v; it.snapshot = Object.assign({}, it.snapshot || {}, { hw: v });
              save(); renderList(); renderPreview();
            };
            hs.appendChild(hb);
          });
          hs.dataset.row = 'r3'; extra.push(hs);
        }
        /* v112.6：聖詠和聲的作答卷樣式（聽寫｜和聲作業）；和聲作業再選掛留提示（保留｜留空）。只改作答卷，和絃、音檔、解答不變 */
        if (it.type === 'chorale') {
          var setHw = function (v) {
            if ((it.data.hw || false) === v) return;
            var tBase = String(it.autoTitle || '').replace(/（和聲作業[^）]*）$/, '');
            var suf = v === 'keep' ? '（和聲作業）' : v === 'blank' ? '（和聲作業，含掛留）' : '';
            if (it.autoTitle != null && it.title === it.autoTitle) it.title = tBase + suf;   // 沒改過標題才跟著換
            if (it.autoTitle != null) it.autoTitle = tBase + suf;
            it.data.hw = v; it.snapshot = Object.assign({}, it.snapshot || {}, { hw: v });
            it.chSvg = null;   // 作答卷要重畫
            save(); renderList(); renderPreview();
          };
          var cs = document.createElement('span'); cs.className = 'seg it-seg'; cs.title = '作答卷樣式';
          [[false, '聽寫'], ['keep', '和聲作業']].forEach(function (o2) {
            var cb = document.createElement('button'); cb.type = 'button'; cb.textContent = o2[1];
            if (!!it.data.hw === !!o2[0]) cb.classList.add('on');
            cb.onclick = function () { setHw(o2[0] ? (it.data.hw || 'keep') : false); };
            cs.appendChild(cb);
          });
          cs.dataset.row = 'r3'; extra.push(cs);
          if (it.data.hw) {
            var ss = document.createElement('span'); ss.className = 'seg it-seg'; ss.title = '掛留提示';
            var sl = document.createElement('span'); sl.textContent = '掛留提示'; sl.style.cssText = 'font-size:12px; margin-right:4px; color:#555;'; ss.appendChild(sl);
            [['keep', '保留'], ['blank', '留空']].forEach(function (o2) {
              var sb = document.createElement('button'); sb.type = 'button'; sb.textContent = o2[1];
              if (it.data.hw === o2[0]) sb.classList.add('on');
              sb.onclick = function () { setHw(o2[0]); };
              ss.appendChild(sb);
            });
            ss.dataset.row = 'r3'; extra.push(ss);
          }
        }
        /* v110.1：單旋律、兩聲部、找錯音的音色（每一題自己記；沒有記的舊題目＝鋼琴）。只影響播放與 mp3，譜例不變；存模板時一起記住 */
        /* v111：四部和聲、聖詠和聲的音色（鋼琴／管風琴），做法相同 */
        /* v118.1：旋律類依譜號選（兩聲部兩顆，高、低音譜號各自選）；音色寫法同 piano-engine.js 的 clefTimbre（高音譜樂器+低音譜樂器）。第三欄＝分類；之後新增樂器加在這裡 */
        var CLEF_T = { treble: [['piano', '鋼琴'], ['flute', '長笛', '管樂器'], ['violin', '小提琴', '弦樂器']], bass: [['piano', '鋼琴'], ['bassoon', '低音管', '管樂器'], ['cello', '大提琴', '弦樂器']] };
        var HARM_T = [['piano', '鋼琴'], ['organ', '管風琴'], ['strsec', '弦樂合奏', '弦樂器'], ['strsolo', '弦樂四重奏', '弦樂器']];
        /* v118.2：譜號圖（VexFlow 的譜號字形，不靠手機字型） */
        var CLEF_SVG = { treble: '<svg style="margin-left:3px" viewBox="4.50 30.43 25.48 65.09" width="9.4" height="24" aria-hidden="true"><path fill="currentColor" d="M5 71M18.28 80.2C19.12 80.2,20.08 80.12,20.81 79.97C21.19 79.9,21.27 79.87,21.35 80.3C21.78 82.76,22.34 85.93,22.34 87.65C22.34 93.05,18.69 93.71,16.53 93.71C14.55 93.71,13.62 93.13,13.62 92.64C13.62 92.39,13.95 92.29,14.78 92.01C15.92 91.68,17.22 90.72,17.22 88.59C17.22 86.59,15.95 84.86,13.72 84.86C11.29 84.86,9.82 86.81,9.82 89.07C9.82 91.43,11.23 95.03,16.76 95.03C19.19 95.03,23.93 93.91,23.93 87.73C23.93 85.62,23.27 82.18,22.89 79.9C22.82 79.46,22.84 79.52,23.35 79.29C27.05 77.82,29.48 74.73,29.48 70.59C29.48 65.93,26.06 61.8,20.69 61.8C19.75 61.8,19.75 61.8,19.62 61.14L18.71 55.84C18.66 55.41,18.71 55.39,18.94 55.16C22.89 51.49,25.88 46.85,25.88 41.25C25.88 38.08,25 34.94,23.5 32.76C22.94 31.94,22.01 30.93,21.6 30.93C21.09 30.93,19.95 31.87,19.24 32.68C16.53 35.67,15.64 40.23,15.64 44.03C15.64 46.14,15.92 48.52,16.18 50.02C16.25 50.45,16.28 50.52,15.85 50.9C10.58 55.24,5 60.46,5 67.83C5 74.17,9.33 80.2,18.28 80.2M7.91 70.27C7.91 68.11,8.29 65.22,11.31 61.8C13.52 59.37,15.19 58,16.89 56.63C17.27 56.33,17.34 56.38,17.42 56.76L18.18 61.45C18.28 62.13,18.28 62.1,17.62 62.31C14.43 63.4,12.32 66.29,12.32 69.4C12.32 72.67,14.05 75,16.53 75.87C16.84 75.97,17.27 76.07,17.52 76.07C17.8 76.07,17.95 75.89,17.95 75.66C17.95 75.41,17.67 75.31,17.42 75.21C15.87 74.55,14.78 72.98,14.78 71.3C14.78 69.2,16.2 67.65,18.43 67.02C19.02 66.87,19.09 66.92,19.17 67.33L20.99 78.2C21.07 78.6,21.02 78.6,20.49 78.7C19.9 78.81,19.17 78.88,18.43 78.88C12.05 78.88,7.91 75.33,7.91 70.27M22.16 36.58C23.35 36.58,24.34 37.57,24.34 39.57C24.34 43.63,20.87 46.92,18 49.43C17.75 49.66,17.6 49.61,17.52 49.13C17.37 48.19,17.29 46.95,17.29 45.78C17.29 40.08,19.93 36.58,22.16 36.58M21.09 66.74C24.06 67,26.49 69.48,26.49 72.67C26.49 74.98,25.1 76.83,23.07 77.87C22.64 78.07,22.56 78.07,22.49 77.64L20.69 67.25C20.61 66.79,20.66 66.69,21.09 66.74"/></svg>',
                         bass: '<svg style="margin-left:3px" viewBox="4.34 40.31 23.86 30.74" width="10.9" height="14" aria-hidden="true"><path fill="currentColor" d="M5 49.5M5.28 70.56C5.44 70.56,5.62 70.51,5.83 70.4C13.99 66.41,22.63 60.51,22.63 50.42C22.63 44.66,19.1 40.81,13.36 40.81C7.58 40.81,5 45.03,5 48.21C5 50.86,6.38 53.14,9.08 53.14C11.17 53.14,12.6 51.69,12.6 49.64C12.6 47.52,11.04 46.18,9.42 46.18C8.53 46.18,8.18 46.41,7.76 46.41C7.33 46.41,7.21 46.16,7.21 45.81C7.21 44.5,9.22 42.06,12.6 42.06C16.11 42.06,17.65 45.51,17.65 50.72C17.65 59.98,13.06 65.17,5.32 69.57C5.02 69.73,4.84 69.91,4.84 70.17C4.84 70.37,4.98 70.56,5.28 70.56M25.87 47.17C26.89 47.17,27.69 46.39,27.69 45.35C27.69 44.32,26.89 43.53,25.87 43.53C24.84 43.53,24.05 44.32,24.05 45.35C24.05 46.39,24.84 47.17,25.87 47.17M25.9 55.44C26.93 55.44,27.69 54.68,27.69 53.65C27.69 52.61,26.93 51.85,25.9 51.85C24.88 51.85,24.1 52.61,24.1 53.65C24.1 54.68,24.88 55.44,25.9 55.44"/></svg>' };
        var insSel = (it.type === 'twopart') ? [['treble', '高音譜', CLEF_SVG.treble], ['bass', '低音譜', CLEF_SVG.bass]] : (it.type === 'melody' || it.type === 'pitcherr') ? [[it.data.clef === 'bass' ? 'bass' : 'treble', '樂器']]
                   : (it.type === 'fourpart' || it.type === 'chorale') ? [[null, '樂器']] : [];
        /* v.116 首音提示（單旋律、兩聲部；只影響作答卷） */
        if (HINTABLE[it.type]) {
          var hs = document.createElement('span'); hs.className = 'seg it-seg'; hs.title = '首音提示（作答卷第一個音畫虛線符頭）';
          var hl = document.createElement('span'); hl.textContent = '首音提示'; hl.style.cssText = 'font-size:12px; margin-right:4px; color:#555;'; hs.appendChild(hl);
          [[true, '開'], [false, '關']].forEach(function (o2) {
            var hb = document.createElement('button'); hb.type = 'button'; hb.textContent = o2[1];
            if (!!it.hint === o2[0]) hb.classList.add('on');
            hb.onclick = function () { if (!!it.hint === o2[0]) return; it.hint = o2[0]; setHintDef(o2[0]); save(); renderList(); };
            hs.appendChild(hb);
          });
          hs.dataset.row = 'r3'; extra.push(hs);
        }
        /* v112.6：樂器是一顆按鈕「樂器：鋼琴 ▾」，點下去用系統內建的列表選。四部和聲、聖詠和聲的樂器放到下一行（前面有作答卷樣式） */
        insSel.forEach(function (sp) {
          var clef = sp[0], list = clef ? CLEF_T[clef] : HARM_T, ci = clef === 'bass' ? 1 : 0;
          var curT = function () {
            var v = it.data.timbre; if (clef) v = clefParts(v)[ci];
            return list.some(function (o3) { return o3[0] === v; }) ? v : 'piano';
          };
          var nameT = function (v) { return list.filter(function (o3) { return o3[0] === v; })[0][1]; };
          var ts = document.createElement('label'); ts.className = 'it-ins'; ts.title = '樂器（只影響播放與 mp3）';
          var tl = document.createElement('span'), tn = document.createTextNode('');
          tl.style.cssText = 'display:inline-flex; align-items:center;';
          tl.innerHTML = sp[1] + (sp[2] || ''); tl.appendChild(tn); tn.data = '：' + nameT(curT()) + ' ▾';
          var tsel = document.createElement('select');
          list.forEach(function (o2) {
            var op = document.createElement('option'); op.value = o2[0]; op.textContent = o2[1];
            var box = tsel, last = tsel.lastElementChild;
            if (o2[2]) {
              if (last && last.label === o2[2]) box = last;
              else { box = document.createElement('optgroup'); box.label = o2[2]; tsel.appendChild(box); }
            }
            box.appendChild(op);
          });
          tsel.value = curT();
          tsel.onchange = function () {
            var v = tsel.value; if (v === curT()) return;
            stopPlayer();
            var nv = v;
            if (clef) { var pt = clefParts(it.data.timbre); pt[ci] = v; nv = (pt[0] === 'piano' && pt[1] === 'piano') ? 'piano' : pt.join('+'); }
            it.data.timbre = nv; it.snapshot = Object.assign({}, it.snapshot || {}, { timbre: nv });
            save();   // 只換按鈕文字，不重畫列表（不會跳回頂端）
            tn.data = '：' + nameT(v) + ' ▾';
          };
          ts.appendChild(tl); ts.appendChild(tsel);
          if (!clef) { var brk = document.createElement('span'); brk.className = 'it-brk'; brk.dataset.row = 'r3'; extra.push(brk); }
          ts.dataset.row = 'r3'; extra.push(ts);
        });
        /* 小題配分：空白＝不印 */
        var isc = document.createElement('label'); isc.className = 'it-sc'; isc.title = '小題配分（空白＝不印）';
        var ii = document.createElement('input'); ii.type = 'text'; ii.inputMode = 'decimal'; ii.value = it.score != null ? fmtScore(it.score) : '';
        ii.onchange = function () { it.score = parseScore(ii.value); save(); renderList(); };
        isc.appendChild(document.createTextNode('配分')); isc.appendChild(ii); isc.appendChild(document.createTextNode('分')); isc.dataset.row = 'r3'; extra.push(isc);
        /* v110.2 卡片排版：第 1 行題號與名稱；設定（手機分兩行：每行小節數＋播放速度／音色或作答卷樣式＋配分；電腦合成一行）；最後一行 🔄 🗑。
           ▲▼ 拿掉（手機用 ≡ 拖曳） */
        var r1 = document.createElement('div'); r1.className = 'it-r1';
        [grip, num, ti, info].forEach(function (x) { r1.appendChild(x); });
        var set = document.createElement('div'); set.className = 'it-set';
        var r2 = document.createElement('div'), r3 = document.createElement('div'); r2.className = 'it-r2'; r3.className = 'it-r3';
        extra.forEach(function (x) { (x.dataset.row === 'r2' ? r2 : r3).appendChild(x); });
        if (r2.children.length) set.appendChild(r2);
        set.appendChild(r3);
        var acts = document.createElement('div'); acts.className = 'it-acts'; if (ed) acts.appendChild(ed); if (fl) acts.appendChild(fl); acts.appendChild(rg); acts.appendChild(del);
        [r1, set, acts].forEach(function (x) { row.appendChild(x); });
        grip.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse') return; e.preventDefault(); touchDrag(e, row, it, grip); });
        grip.onmousedown = function () { row.draggable = true; };
        row.ondragstart = function (e) { dragId = it.id; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
        row.ondragend = function () { row.draggable = false; row.classList.remove('dragging'); clearDrop(); dragId = null; };
        row.ondragover = function (e) {
          var src = byId(dragId); if (!src || src.section !== it.section || src === it) return;
          e.preventDefault(); clearDrop();
          var r = row.getBoundingClientRect(); row.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
        };
        row.ondrop = function (e) {
          e.preventDefault(); var src = byId(dragId); if (!src || src === it) return;
          var before = row.classList.contains('drop-before');
          paper.items.splice(paper.items.indexOf(src), 1);
          paper.items.splice(paper.items.indexOf(it) + (before ? 0 : 1), 0, src);
          save(); renderList();
        };
        if (o !== g.items[0]) sec.appendChild(pageGap(it, starts));
        sec.appendChild(row);
      });
      box.appendChild(sec);
    });
  }
  var dragId = null;
  function moveItem(it, dir) {
    var arr = paper.items, same = arr.filter(function (x) { return x.section === it.section; });
    var i = same.indexOf(it), j = i + dir; if (j < 0 || j >= same.length) return;
    var a = arr.indexOf(it), b = arr.indexOf(same[j]); arr[a] = same[j]; arr[b] = it;
    save(); renderList();
  }
  /* 手指拖曳 ≡（HTML 的拖放在手機上不能用）：只能在同一大題內；靠近列表上下緣自動捲動 */
  function touchDrag(e, row, it, grip) {
    var box = document.querySelector('.right'), target = null, before = false;
    try { grip.setPointerCapture(e.pointerId); } catch (x) {}
    row.classList.add('dragging');
    function mv(ev) {
      clearDrop(); target = null;
      var el = document.elementFromPoint(ev.clientX, ev.clientY), r = el && el.closest('.it');
      if (r && r !== row && r.dataset.sec === it.section) {
        var rc = r.getBoundingClientRect(); before = ev.clientY < rc.top + rc.height / 2;
        r.classList.add(before ? 'drop-before' : 'drop-after'); target = r;
      }
      var br = box.getBoundingClientRect();
      if (ev.clientY < br.top + 50) box.scrollTop -= 12; else if (ev.clientY > br.bottom - 50) box.scrollTop += 12;
    }
    function upH() {
      grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', upH); grip.removeEventListener('pointercancel', upH);
      row.classList.remove('dragging'); clearDrop();
      if (target) {
        var t = byId(target.dataset.id);
        paper.items.splice(paper.items.indexOf(it), 1);
        paper.items.splice(paper.items.indexOf(t) + (before ? 0 : 1), 0, it);
        save(); renderList();
      }
    }
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', upH); grip.addEventListener('pointercancel', upH);
  }
  function byId(id) { return paper.items.filter(function (x) { return x.id === id; })[0]; }
  function clearDrop() { document.querySelectorAll('.drop-before,.drop-after').forEach(function (x) { x.classList.remove('drop-before', 'drop-after'); }); }
  function btn(t, title, fn) { var b = document.createElement('button'); b.className = 'ib'; b.textContent = t; b.title = title; b.onclick = fn; return b; }
  async function regenItem(it) {
    busy('重抽中…');
    try {
      var w = await waitFrame(it.type);
      var data = await w.__maker.regen(it.snapshot);
      var c = buildCandidate(w, it.type, data, it.snapshot, autoTitleOf(w, data, it));
      c.hint = it.hint; c.given = it.given;   // v.116
      busy(null); openCard(c, it.id);
    } catch (e) { busy(null); alert('重抽失敗：' + e.message); }
  }
  $('btnSecReset').onclick = function () { delete paper.secOrder; save(); renderList(); renderPreview(); flash('大題順序已回到預設'); };
  $('btnPbReset').onclick = function () {
    paper.items.forEach(function (x) { x.pageBreak = false; delete x.pageGap; }); delete paper.page1Gap; save(); renderList(); renderPreview(); flash('換頁已全部回到自動');
  };
  $('btnClear').onclick = function () {
    if (!paper.items.length) return;
    ask('清空整份考卷的題目？（標題與設定會保留）', function () { paper.items = []; delete paper.savedId; save(); renderList(); });
  };

  /* ---------- A4 排版與分頁 ---------- */
  /* ---------- v109.3 換頁線（題目列表）----------
     每個換頁的位置（自動、手動）在兩題之間畫一條虛線「第 N 頁」；拖動線＝把換頁移到別的兩題之間（變成手動，存在 it.pageBreak），
     手動的線可以「↺ 復原」回自動；兩題之間的空隙可以「＋ 在這裡換頁」。分頁以作答卷的排版計算。 */
  var shortFor = {};
  function pageStarts() {
    var out = {};
    if (!paper.items.length) return out;
    var keep = autoBreakIds, keepM = midBreaks; buildPages('blank', false); var auto = autoBreakIds, mid = midBreaks; autoBreakIds = keep; midBreaks = keepM;
    var n = 1;
    ordered().forEach(function (g) { g.items.forEach(function (o) {
      if (o.num > 1 && (auto[o.it.id] || o.it.pageBreak)) out[o.it.id] = { page: ++n, manual: !!o.it.pageBreak };
      n += mid[o.it.id] || 0;
    }); });
    return out;
  }
  function pageGap(it, starts) {
    var gap = document.createElement('div'); gap.className = 'pg-gap'; gap.dataset.id = it.id;
    var st = starts[it.id];
    if (st) {
      var ln = document.createElement('div'); ln.className = 'pg-line' + (st.manual ? ' manual' : '');
      ln.title = '拖動這條線，可以把換頁移到別的兩題之間';
      ln.innerHTML = '<span class="pg-lab">第 ' + st.page + ' 頁' + (st.manual ? '' : '（自動）') + '</span>';
      if (st.manual) {
        var rv = document.createElement('button'); rv.type = 'button'; rv.className = 'pg-rv'; rv.textContent = '↺ 復原'; rv.title = '回到自動換頁';
        rv.onclick = function (e) { e.stopPropagation(); it.pageBreak = false; delete it.pageGap; save(); renderList(); renderPreview(); };
        rv.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
        ln.appendChild(rv);
      }
      ln.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); dragLine(e, ln, it); });
      gap.appendChild(ln);
    } else {
      var add = document.createElement('button'); add.type = 'button'; add.className = 'pg-add'; add.textContent = '＋ 在這裡換頁';
      add.onclick = function () { it.pageBreak = true; save(); renderList(); renderPreview(); };
      gap.appendChild(add);
    }
    return gap;
  }
  function dragLine(e, ln, it) {
    var ghost = ln.cloneNode(true); ghost.classList.add('pg-ghost');
    var r0 = ln.getBoundingClientRect();
    ghost.style.cssText = 'position:fixed; left:' + r0.left + 'px; width:' + r0.width + 'px; top:' + r0.top + 'px; z-index:90; pointer-events:none;';
    document.body.appendChild(ghost); ln.classList.add('pg-src');
    var dy = e.clientY - r0.top, target = null;
    function nearest(y) {
      var best = null, bd = 1e9;
      document.querySelectorAll('#list .pg-gap').forEach(function (g) { var r = g.getBoundingClientRect(), c = r.top + r.height / 2, dd = Math.abs(c - y); if (dd < bd) { bd = dd; best = g; } });
      return best;
    }
    function move(ev) {
      ghost.style.top = (ev.clientY - dy) + 'px';
      var g = nearest(ev.clientY);
      document.querySelectorAll('#list .pg-gap.drop').forEach(function (x) { x.classList.remove('drop'); });
      if (g) g.classList.add('drop'); target = g;
      /* 拖到列表上下緣時自動捲動 */
      var sc = ln.closest('.right') || document.scrollingElement;
      var rr = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
      if (ev.clientY < rr.top + 40) sc.scrollTop -= 12; else if (ev.clientY > Math.min(rr.bottom, innerHeight) - 40) sc.scrollTop += 12;
    }
    function up() {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      ghost.remove(); ln.classList.remove('pg-src');
      var to = target ? byId(target.dataset.id) : null;
      if (to && to !== it) {
        var was = it.pageBreak, wasG = it.pageGap, toWas = to.pageBreak;
        it.pageBreak = false; to.pageBreak = true; if (it.pageGap != null) { to.pageGap = it.pageGap; delete it.pageGap; }
        /* v.116.21（作者 2026-12-28）：拖到放不下的位置（間距縮到 0 還擠不進）＝取消，線回原位 */
        var keepA = autoBreakIds, keepM = midBreaks; buildPages('blank', false); autoBreakIds = keepA; midBreaks = keepM;
        if (shortFor[to.id]) {
          var mm = shortFor[to.id];
          to.pageBreak = toWas; it.pageBreak = was; if (wasG != null) { it.pageGap = wasG; delete to.pageGap; }
          renderList(); flash('放不下：間距縮到最小還差 ' + mm + ' mm');
          return;
        }
        save(); renderList(); renderPreview();
      }   // v.116.20：這頁的間距微調跟著線走
      else renderList();
    }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  }
  function buildPages(mode, interactive) {
    var d = Engrave.DENSITY[paper.density] || Engrave.DENSITY.dense;
    var MM = Engrave.MM, cw = Engrave.contentPx(d);
    var innerH = (297 - d.mTop - d.mBot) * MM;
    /* 先在畫面外把每個區塊排出來量高度 */
    var meas = document.createElement('div');
    meas.style.cssText = 'position:absolute; left:-10000px; top:0; width:' + cw + 'px; font-family:var(--paper-font);';
    document.body.appendChild(meas);
    var blocks = [];
    var head = document.createElement('div'); head.className = 'head';
    head.style.fontSize = d.head + 'px';
    head.innerHTML = '<span class="ht"></span><span class="au"></span>';
    head.querySelector('.ht').textContent = (paper.header.title || '') + ' ' + (mode === 'key' ? '解答' : '作答卷');
    head.querySelector('.au').textContent = paper.header.author || '';
    head.style.marginBottom = '22px';
    blocks.push({ el: head });
    ordered().forEach(function (g, gi) {
      var st = document.createElement('div'); st.className = 'sec-title';
      st.style.fontSize = d.sec + 'px'; st.textContent = CN[gi] + '、' + secName(g.sec) + scoreText(paper.sectionScores[g.sec]);
      st.style.marginTop = (gi ? d.secGap : 0) + 'px'; st.style.marginBottom = '2px';
      blocks.push({ el: st, keepNext: true, sec: true, adj: gi > 0 });   // adj：題與題之間（v.116.20 每頁可調）
      var playable = interactive && mode === 'key';   // 預覽解答：每題標題後面有播放鈕（列印不會出現）
      if (g.sec === 'pitchstack') {
        /* 音堆：一律大譜表接成一行三格，每格一題、只印題號；⤓ 的題目從新的一行（新的一頁）開始 */
        var rows = [];
        g.items.forEach(function (o) {
          var last = rows[rows.length - 1];
          if (!last || last.length >= Engrave.STACK_PER_ROW || o.it.pageBreak) rows.push([o]); else last.push(o);
        });
        rows.forEach(function (row, ri) {
          var rel = Engrave.renderStackRow(row.map(function (o) { return o.it; }), row.map(function (o) { return o.num; }), mode, d);
          if (playable) row.forEach(function (o, i) { addPlayControls(rel.__numEls[i], o.it); });
          rel.style.marginTop = (ri ? d.itemGap : 2) + 'px';
          blocks.push({ el: rel, item: row[0].it, firstInSec: ri === 0, adj: ri > 0 });
        });
        return;
      }
      g.items.forEach(function (o, ii) {
        var it = o.it;
        var el = Engrave.renderItem(it, mode, d, { item: o.num, cell: 1 }, interactive ? {
          interactive: true,
          onBreak: function (bar) { toggleBreak(it, bar); }
        } : null);
        if (playable) addPlayControls(el.querySelector('.item-title'), it);
        el.style.marginTop = (ii ? d.itemGap : 2) + 'px';
        blocks.push({ el: el, item: it, firstInSec: ii === 0, adj: ii > 0 });
      });
    });
    blocks.forEach(function (b) { meas.appendChild(b.el); });
    var measure = function (b) { var cs = getComputedStyle(b.el); b.h = b.el.offsetHeight + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom); b.mt = parseFloat(cs.marginTop); };
    blocks.forEach(measure);
    /* v.116：一題比一頁還高（例如 64 小節的兩聲部）→ 從行與行之間換頁：標題跟著第一行，後面每一行各自是一塊（cont） */
    blocks = blocks.reduce(function (out, b) {
      var sys = b.item ? Array.prototype.filter.call(b.el.children, function (c) { return c.classList.contains('sys'); }) : [];
      if (!(b.item && b.h > innerH && sys.length > 1)) { out.push(b); return out; }
      out.push(b);
      sys.slice(1).forEach(function (sy) {
        var w = document.createElement('div'); w.className = 'item item-cont';
        w.appendChild(sy); meas.appendChild(w);
        var nb = { el: w, item: b.item, cont: true }; out.push(nb);
      });
      measure(b);
      return out;
    }, []);
    blocks.forEach(function (b) { if (b.cont) measure(b); });
    /* 分頁：同一題不跨頁；大題標題跟著第一題走；⤓ 強制換頁 */
    var pages = [[]], used = 0, meta = [{ forced: true }];
    midBreaks = {};
    blocks.forEach(function (b, i) {
      var cur = pages[pages.length - 1];
      var forced = b.item && b.item.pageBreak && !b.firstInSec && !b.cont;
      var forcedSec = b.sec && blocks[i + 1] && blocks[i + 1].item && blocks[i + 1].item.pageBreak;
      var need = b.h + (b.keepNext && blocks[i + 1] ? blocks[i + 1].h : 0);
      var top = !cur.length ? b.mt : 0;   // 頁首的上邊距不算
      if (cur.length && (forced || forcedSec || used + need - top > innerH)) {
        var it = null;
        if (!forced && !forcedSec && !b.cont) it = b.item || (blocks[i + 1] && blocks[i + 1].item);
        if (b.cont) midBreaks[b.item.id] = (midBreaks[b.item.id] || 0) + 1;   // 一題中間換頁（列表的頁碼要算進去）
        pages.push([]); cur = pages[pages.length - 1]; used = 0;
        meta.push({ forced: forced || forcedSec, cont: !!b.cont, autoId: it ? it.id : null, id: (b.item || (blocks[i + 1] && blocks[i + 1].item) || {}).id });
      }
      cur.push(b); used += (cur.length === 1 ? b.h - b.mt : b.h);
    });
    /* v.116.20（作者 2026-12-28）每頁間距：
       1) 你拖換頁線讓一頁多放了題目（自動換出來的頁，下一頁是手動換頁）：題與題之間的間距縮到 0 放得下，就併回上一頁；放不下就照常換頁，上一頁顯示還差幾 mm。
       2) 每頁剩下的空間平均加到題與題之間（每個最多 +15 mm；最後一頁靠上）；放不下（擠進來的）就平均縮小。
       3) 每頁可以手動 −／＋（1 mm），記在該頁第一題（it.pageGap；第 1 頁記在 paper.page1Gap），拖換頁線時跟著線走。 */
    var MAXADD = 15 * MM;
    shortFor = {};
    function pageH(pg, zero) { return pg.reduce(function (a, b, k) { return a + (k === 0 ? b.h - b.mt : (zero && b.adj ? b.h - b.mt : b.h)); }, 0); }
    for (var pi = 1; pi < pages.length; pi++) {
      var nx = meta[pi + 1];
      if (meta[pi].forced || meta[pi].cont || !nx || !nx.forced || meta[pi - 1].cont) continue;
      var both = pages[pi - 1].concat(pages[pi]);
      var zh = pageH(both, true);
      if (zh <= innerH + 0.5) { pages.splice(pi - 1, 2, both); meta.splice(pi, 1); pi--; }
      else { meta[pi - 1].short = Math.ceil((zh - innerH) / MM); if (nx.id) shortFor[nx.id] = meta[pi - 1].short; }   // shortFor：這條手動線前面那頁擠不下（拖線時用）
    }
    autoBreakIds = {};
    meta.forEach(function (m) { if (m.autoId) autoBreakIds[m.autoId] = true; });
    var keyOf = function (pi) { var pg = pages[pi], b0 = pg[0]; if (pi === 0) return paper; if (b0.cont) return null; return b0.item || (pg[1] && pg[1].item) || null; };
    if (mode === 'blank') {   // 不是某一頁第一題的微調清掉（頁的第一題換了＝回到自動）
      var keys = pages.map(function (pg, pi) { return keyOf(pi); });
      paper.items.forEach(function (it) { if (it.pageGap != null && keys.indexOf(it) < 0) delete it.pageGap; });
    }
    var gapInfo = pages.map(function (pg, pi) {
      var gs = pg.filter(function (b, k) { return k > 0 && b.adj; }).map(function (b) { return b.mt; });
      var n = gs.length, mx = n ? Math.max.apply(null, gs) : 0, sumG = gs.reduce(function (a, g) { return a + g; }, 0);
      var free = innerH - pageH(pg, false);
      var tot = function (dl) { return gs.reduce(function (a, g) { return a + Math.max(0, g + dl); }, 0); };
      var solve = function (target) { var lo = -mx, hi = 0; for (var k = 0; k < 40; k++) { var md = (lo + hi) / 2; if (tot(md) > target) hi = md; else lo = md; } return lo; };
      var auto = !n ? 0 : free >= 0 ? (pi === pages.length - 1 ? 0 : Math.min(MAXADD, free / n)) : solve(sumG + free);
      var dmax = !n ? 0 : free >= 0 ? free / n : auto;
      var key = keyOf(pi), u = key ? (key === paper ? paper.page1Gap : key.pageGap) || 0 : 0;
      var dl = Math.max(-mx, Math.min(dmax, auto + u * MM));
      pg.forEach(function (b, k) { if (k > 0 && b.adj) b.el.style.marginTop = Math.max(0, b.mt + dl) + 'px'; });
      return { n: n, key: key, u: u, canDn: n > 0 && dl - MM >= -mx - 0.01, canUp: n > 0 && dl + MM <= dmax + 0.01, short: meta[pi].short };
    });
    meas.remove();
    return pages.map(function (pg, pi) {
      var page = document.createElement('div'); page.className = 'page';
      var inn = document.createElement('div'); inn.className = 'page-in';
      inn.style.left = d.mSide + 'mm'; inn.style.top = d.mTop + 'mm'; inn.style.width = cw + 'px';
      pg.forEach(function (b, k) {
        if (k === 0) b.el.style.marginTop = '0px';
        inn.appendChild(b.el);
        if (interactive && b.item && autoBreakIds[b.item.id] && pi > 0 && pg[0] === b) {
          var n = document.createElement('div'); n.className = 'auto-break'; n.textContent = '上一頁放不下，自動換頁';
          b.el.style.position = 'relative'; b.el.appendChild(n);
        }
      });
      page.appendChild(inn);
      if (!interactive) return page;
      var gi = gapInfo[pi], wrap = document.createElement('div'); wrap.className = 'pg-wrap';
      var bar = document.createElement('div'); bar.className = 'pg-bar';
      if (gi.short) { var sh = document.createElement('span'); sh.className = 'pg-short'; sh.textContent = '這頁放不下：間距縮到最小還差 ' + gi.short + ' mm，已自動換頁'; bar.appendChild(sh); }
      if (gi.key && gi.n) {
        var lab = document.createElement('span'); lab.className = 'pg-st'; lab.textContent = gi.u ? '間距 ' + (gi.u > 0 ? '+' : '−') + Math.abs(gi.u) + ' mm' : '自動';
        var setU = function (v) { if (gi.key === paper) { if (v) paper.page1Gap = v; else delete paper.page1Gap; } else { if (v) gi.key.pageGap = v; else delete gi.key.pageGap; } save(); renderPreview(); };
        var mk = function (t, ti, on, fn) { var x = document.createElement('button'); x.type = 'button'; x.className = 'pg-b'; x.textContent = t; x.title = ti; x.disabled = !on; x.onclick = fn; return x; };
        bar.appendChild(document.createTextNode('第 ' + (pi + 1) + ' 頁　'));
        bar.appendChild(mk('−', '這一頁的題目間距縮小 1 mm', gi.canDn, function () { setU(gi.u - 1); }));
        bar.appendChild(lab);
        bar.appendChild(mk('＋', '這一頁的題目間距加大 1 mm', gi.canUp, function () { setU(gi.u + 1); }));
        bar.appendChild(mk('↺', '這一頁的間距回到自動', !!gi.u, function () { setU(0); }));
      }
      wrap.appendChild(bar); wrap.appendChild(page);
      return wrap;
    });
  }
  /* ---------- v114 喇叭喚醒（作者）：小耳朵開啟時，背景播 1Hz、1% 的正弦波（聽不到），讓藍牙喇叭不進入待機；
     預覽解答的播放鈕播題目時暫停、播完恢復；開關與暫停都 0.05 秒淡入淡出。預設關閉、不記住狀態。
     只用網頁即時的聲音輸出，mp3／影片匯出用的是離線算圖，不會錄進去。 ---------- */
  var wake = { ctx: null, g: null, on: false, held: false, offT: null };
  function wakeApply() {
    if (!wake.g) return;
    var t = wake.ctx.currentTime, gn = wake.g.gain;
    gn.cancelScheduledValues(t); gn.setValueAtTime(gn.value, t);
    gn.linearRampToValueAtTime(wake.on && !wake.held ? 0.01 : 0, t + 0.05);
  }
  function wakeHold(h) { if (wake.held === h) return; wake.held = h; wakeApply(); }
  $('pvWake').onclick = function () {
    var btn = this;
    wake.on = !wake.on; clearTimeout(wake.offT);
    if (wake.on) {
      if (!wake.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { wake.on = false; flash('這個瀏覽器不支援喇叭喚醒'); return; }
        wake.ctx = new AC(); wake.g = wake.ctx.createGain(); wake.g.gain.value = 0; wake.g.connect(wake.ctx.destination);
        var o = wake.ctx.createOscillator(); o.frequency.value = 1; o.connect(wake.g); o.start();
      }
      if (wake.ctx.state === 'suspended') wake.ctx.resume();
    } else if (wake.ctx) {
      wake.offT = setTimeout(function () { if (!wake.on) wake.ctx.suspend(); }, 120);   // 淡出後暫停，不占資源
    }
    wakeApply();
    btn.classList.toggle('on', wake.on); btn.setAttribute('aria-pressed', String(wake.on));
    btn.title = '喇叭喚醒：保持喇叭運作，避免題目開頭被吃掉（目前' + (wake.on ? '開啟' : '關閉') + '）';
  };

  /* ---------- 預覽解答的播放鈕＋速度拉桿（只在螢幕上）---------- */
  var player = { audio: null, id: null, btn: null };
  function stopPlayer() {
    if (player.audio) { player.audio.pause(); URL.revokeObjectURL(player.audio.src); }
    wakeHold(false);   // v114：題目停止／播完，喚醒訊號恢復
    if (player.btn) player.btn.textContent = '▶';
    player.audio = null; player.id = null; player.btn = null;
  }
  function addPlayControls(titleEl, it) {
    if (!titleEl) return;
    var wrap = document.createElement('span'); wrap.className = 'pv-ctl';
    var b = document.createElement('button'); b.className = 'pv-play'; b.textContent = (player.id === it.id) ? '■' : '▶'; b.title = '播放這一題（與 mp3 相同）';
    if (player.id === it.id) player.btn = b;
    b.onclick = async function () {
      if (player.id === it.id) { stopPlayer(); return; }
      stopPlayer();
      player.id = it.id; player.btn = b; b.textContent = '⏳';
      try {
        var w = await waitFrame(it.type);
        var buf = await w.PianoEngine.renderOffline(w.__maker.events(it.data));
        if (player.id !== it.id) return;   // 等待中按了別題
        var a = new Audio(URL.createObjectURL(wavBlob(buf)));
        player.audio = a; b.textContent = '■';
        a.onended = function () { if (player.audio === a) stopPlayer(); };
        a.onplaying = function () { if (player.audio === a) wakeHold(true); };   // v114：開始出聲時喚醒訊號暫停
        a.play().catch(function () { stopPlayer(); });
      } catch (e) { stopPlayer(); flash('播放失敗：' + e.message); }
    };
    wrap.appendChild(b);
    if (it.data.bpm) {
      /* 速度拉桿：與列表的速度欄、匯出的 mp3 連動 */
      var sym = (it.data.meterType === 'compound') ? '♪' : '♩';
      var lab = document.createElement('span'); lab.className = 'pv-bpm'; lab.textContent = sym + '=' + it.data.bpm;
      var r = document.createElement('input'); r.type = 'range'; r.min = 40; r.max = 160; r.step = 1; r.value = it.data.bpm; r.className = 'pv-range';
      r.oninput = function () { lab.textContent = sym + '=' + r.value; };
      r.onchange = function () { it.data.bpm = parseInt(r.value, 10); save(); if (player.id === it.id) stopPlayer(); };
      wrap.appendChild(r); wrap.appendChild(lab);
    }
    titleEl.appendChild(wrap);
  }

  function toggleBreak(it, bar) {
    if (it.layout === 'chorale') {   // v112.12：聖詠和聲（每行最多 4 小節，作者）
      var nF = (it.chSvg && it.chSvg.blank && it.chSvg.blank[0] && it.chSvg.blank[0].nFull) || it.data.q.bars;
      var cb = Engrave.chBreaks(it), ci = cb.indexOf(bar);
      if (ci >= 0) cb.splice(ci, 1); else cb.push(bar);
      cb.sort(function (a, b) { return a - b; });
      var pts = [0].concat(cb, [nF]);
      for (var pi = 0; pi + 1 < pts.length; pi++) if (pts[pi + 1] - pts[pi] > 4) { flash('聖詠和聲每行最多 4 小節'); return; }
      it.breaks = cb; it.chSvg = null;
      save(); renderList(); renderPreview();
      return;
    }
    var n = barsOf(it) || (it.measures ? it.measures.length : 0);
    var br = (it.breaks || it.shownBreaks || Engrave.defaultBreaks(n, 4)).slice();
    var i = br.indexOf(bar);
    if (i >= 0) br.splice(i, 1); else br.push(bar);
    br.sort(function (a, b) { return a - b; });
    if (it.layout === 'grand') {   // v112.13：四部和聲每行最多 10 小節（同預設）
      var gp = [0].concat(br, [n]);
      for (var gi = 0; gi + 1 < gp.length; gi++) if (gp[gi + 1] - gp[gi] > 10) { flash('四部和聲每行最多 10 小節'); return; }
    }
    it.breaks = br;
    save(); renderList(); renderPreview();   // v112.13：右邊列表的「每行小節數」要跟著變成「自訂」
  }

  var view = 'edit';
  function setView(v) {
    stopPlayer();
    view = v;
    document.body.classList.toggle('pvon', v !== 'edit');
    document.querySelectorAll('#viewSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); });
    $('mainView').classList.toggle('off', v !== 'edit');
    $('pvView').classList.toggle('on', v !== 'edit');
    if (v !== 'edit') { pvMode = v; document.querySelectorAll('#mPvSeg button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); }); }
    if (v === 'edit') renderList(); else renderPreview();
  }
  /* v112.9 電腦版：右邊列表還在，任何修改（存檔）之後都重畫考卷；直接呼叫 renderPreview 的會取消這次排程 */
  var pvTimer = 0;
  function schedulePv() {
    if (!view || view === 'edit' || isM()) return;
    clearTimeout(pvTimer); pvTimer = setTimeout(renderPreview, 250);
  }
  function renderPreview() {
    clearTimeout(pvTimer);
    if (view === 'edit') return;
    var box = $('pvPages'), y = $('pvView').scrollTop, x = $('pvView').scrollLeft;
    box.innerHTML = '';
    if (!paper.items.length) { box.innerHTML = '<div class="empty">還沒有題目。</div>'; return; }
    buildPages(view, true).forEach(function (p) { box.appendChild(p); });
    applyPvZoom(true);
    $('pvView').scrollTop = y; $('pvView').scrollLeft = x;
  }
  document.querySelectorAll('#viewSeg button').forEach(function (b) { b.onclick = function () { setView(b.dataset.v); }; });

  /* ---------- 列印成 PDF ---------- */
  async function doPrint(mode) {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    try { await prepChorale(); } catch (e) { flash('聖詠和聲譜例載入失敗：' + e.message); return; }
    var area = $('printArea'); area.innerHTML = '';
    buildPages(mode, false).forEach(function (p) { area.appendChild(p); });
    var old = document.title;
    document.title = outName(mode === 'key' ? '解答' : '作答卷');
    var restore = function () { document.title = old; area.innerHTML = ''; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore);
    setTimeout(function () { window.print(); }, 50);
  }
  /* 第一次列印時提醒 Chrome 的設定（之後不再出現） */
  var TIP = 'earTrainer.maker.printTip';
  function printWithTip(mode) {
    var seen = false; try { seen = localStorage.getItem(TIP) === '1'; } catch (e) {}
    if (seen) { doPrint(mode); return; }
    ask('列印視窗請這樣設定：目的地選「另存為 PDF」、邊界選「無」、取消勾選「頁首和頁尾」。檔名會自動帶入。（這個提醒只出現一次）', function () {
      try { localStorage.setItem(TIP, '1'); } catch (e) {}
      doPrint(mode);
    });
  }
  $('btnPrintBlank').onclick = function () { printWithTip('blank'); };
  $('btnPrintKey').onclick = function () { printWithTip('key'); };

  /* ---------- mp3 打包 ---------- */
  function safeName(s) { return String(s).trim().replace(/\s+/g, '_').replace(/[\/\\:*?"<>|]/g, ''); }
  $('btnMp3').onclick = async function () {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    var list = []; ordered().forEach(function (g) { g.items.forEach(function (o) { list.push({ it: o.it, num: o.num, sec: secName(g.sec) }); }); });
    var files = [], zipWin = null;
    try {
      for (var i = 0; i < list.length; i++) {
        var o = list[i], label = '第 ' + (i + 1) + '／' + list.length + ' 題';
        busy(label + '：產生聲音…');
        var w = await waitFrame(o.it.type); zipWin = w;   // v108：用最後一個（前面的練習頁可能已被關掉）
        var buf = await w.PianoEngine.renderOffline(w.__maker.events(o.it.data));
        var blob = await w.AudioExport.encodeMp3(buf, function (p) { busy(label + '：編碼中 ' + Math.round(p * 100) + '%'); });
        files.push({ name: o.num + '_' + safeName(o.sec) + '_' + safeName(o.it.title) + '.mp3', u8: new Uint8Array(await blob.arrayBuffer()) });
      }
      busy('打包中…');
      var zip = zipWin.ExportMenu.makeZip(files, new Date());
      files = null;
      busy(null);
      deliver(zip, outName('音檔') + '.zip', 'zip', list.length + ' 個 mp3');
    } catch (e) { busy(null); alert('mp3 產生失敗：' + e.message); }
  };

  /* ---------- 譜例影片打包（v111）----------
     每一題一支 mp4：解答譜例（與 PDF 解答同一套畫法）＋與 mp3 相同的聲音；直式或橫式自動判斷。
     製作影片的程式在 ../tutti-1101/video-export.js（贊助者版共用），第一次用到才載入。 */
  function ensureVideoExport() {
    if (window.VideoExport) return Promise.resolve();
    window.VIDEO_EXPORT_BASE = '../tutti-1101/';
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = '../tutti-1101/video-export.js';
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('影片模組載入失敗')); };
      document.head.appendChild(s);
    });
  }
  /* v.112.3：一格一題的大題（音程、和絃）——游標停在正在播的那一格。
     格子中心用考卷畫譜時記下的位置（sys.__meta.cells），換算成影片用的「單位」（VexFlow 單位，圖片像素＝單位 × us） */
  function cellsFollow(box, el, cv, d, ev) {
    var sysEls = Array.prototype.filter.call(el.querySelectorAll('.sys'), function (s) { return s.__meta && s.__meta.cells && s.__meta.cells.length; });
    var cr = cv.__crop; if (!cr || !sysEls.length) return null;
    var k = d.k, us = k * cr.sc, base = box.getBoundingClientRect(), score = [];
    sysEls.forEach(function (sys) {
      var svg = sys.querySelector('svg'); if (!svg) return;
      var r = svg.getBoundingClientRect();
      var offX = ((r.left - base.left) * cr.sc - cr.x0) / us, offY = ((r.top - base.top) * cr.sc - cr.y0) / us;
      var hU = r.height / k, cells = sys.__meta.cells;
      cells.forEach(function (c) {
        score.push({ headX: offX + c.centre, x0: offX + cells[0].x0, x1: offX + cells[cells.length - 1].x1, y0: offY, y1: offY + hU });
      });
    });
    if (score.length < 2) return null;
    var f = VideoExport.followFromScore(score, ev);
    return f ? { follow: f, us: us } : null;
  }
  async function itemCanvas(o, ev) {
    var d = Engrave.DENSITY[paper.density] || Engrave.DENSITY.dense, cw = Engrave.contentPx(d);
    var box = document.createElement('div');
    box.style.cssText = 'position:fixed; left:-30000px; top:0; box-sizing:content-box; width:' + cw + 'px; padding:40px; background:#fff; color:#000; font-family:var(--paper-font); pointer-events:none;';
    var el = o.it.type === 'pitchstack'
      ? Engrave.renderStackRow([o.it], [o.num], 'key', d)
      : Engrave.renderItem(o.it, 'key', d, { item: o.num, cell: 1 }, null);
    el.style.marginTop = '0px';
    box.appendChild(el); document.body.appendChild(box);
    try {
      await new Promise(function (r) { setTimeout(r, 60); });
      var cv = await MakerPdf.elementCanvas(box, 3);
      if (ev && o.it.layout === 'cells') {
        var cf = null; try { cf = cellsFollow(box, el, cv, d, ev); } catch (e) { cf = null; }
        if (cf) { cv.__follow = cf.follow; cv.__us = cf.us; }
      }
      return cv;
    }
    finally { box.remove(); }
  }
  /* v.112.3：節奏、單旋律、兩聲部、找錯音、四部和聲、聖詠和聲——請練習頁照「下載譜例」的畫法畫正解譜，游標逐拍跟隨 */
  var SHEET_TYPES = { rhythm: 1, melody: 1, twopart: 1, fourpart: 1, pitcherr: 1, chorale: 1 };
  $('btnVideo').onclick = async function () {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    stopPlayer();
    var list = []; ordered().forEach(function (g) { g.items.forEach(function (o) { list.push({ it: o.it, num: o.num, sec: secName(g.sec) }); }); });
    var files = [], zipWin = null;
    try {
      busy('譜例影片：準備中…');
      await ensureVideoExport();
      if (!(await VideoExport.supported())) { busy(null); alert(VideoExport.NO_SUPPORT); return; }
      await prepChorale();
      for (var i = 0; i < list.length; i++) {
        var o = list[i], label = '第 ' + (i + 1) + '／' + list.length + ' 題';
        busy(label + '：產生聲音…');
        var w = await waitFrame(o.it.type); zipWin = w;
        var ev = w.__maker.events(o.it.data);
        var buf = await w.PianoEngine.renderOffline(ev);
        busy(label + '：畫譜例…');
        var cv = null, follow = null, us = 1, title = null;
        if (SHEET_TYPES[o.it.type] && w.__maker.sheet) {
          try { cv = await w.__maker.sheet(o.it.data); } catch (e) { cv = null; }
          if (cv) {
            follow = cv.__follow || VideoExport.followFromScore(cv.__score, ev);
            us = (cv.__layout && cv.__layout.scale) || 1;
            title = o.num + '. ' + o.it.title + (window.__makerScoreText ? window.__makerScoreText(o.it.score) : '');
          }
        }
        if (!cv) { cv = await itemCanvas(o, ev); follow = cv.__follow || null; us = cv.__us || 1; }
        var blob = await VideoExport.make(cv, buf, { orient: 'auto', follow: follow, unitScale: us, title: title,
          onProgress: function (p) { busy(label + '：製作影片 ' + Math.round(p * 100) + '%'); } });
        cv.width = 0; cv.height = 0;
        files.push({ name: o.num + '_' + safeName(o.sec) + '_' + safeName(o.it.title) + '.mp4', u8: new Uint8Array(await blob.arrayBuffer()) });
      }
      busy('打包中…');
      var zip = zipWin.ExportMenu.makeZip(files, new Date());
      files = null;
      busy(null);
      deliver(zip, outName('影片') + '.zip', 'video', list.length + ' 支影片');
    } catch (e) { busy(null); alert('譜例影片產生失敗：' + (e && e.message || e)); }
  };

  /* ---------- 模板（v106.8）----------
     內建：大學檔、高中檔，直接讀 App 的 exam-common.js（EXAM.PRESETS），每次套用重新隨機（拍號、譜號…）；
     自訂：存每一題的設定快照、標題、配分、換行、換頁、速度，以及大題名稱與配分；套用時重新出題。 */
  var TPL_STORE = 'earTrainer.maker.templates';
  var BUILTIN = [{ id: 'standard', name: '考大學檔' }, { id: 'highschool', name: '考高中檔' }];
  var EXAM_TYPE = { pitcherr1: 'pitcherr', pitcherr2: 'pitcherr', interval: 'interval', chord: 'chord',
                    rhythm1: 'rhythm', rhythm2: 'rhythm', rhythm3: 'rhythm', melody1: 'melody', melody2: 'melody',
                    twopart: 'twopart', fourpart: 'fourpart' };
  function loadTpls() { try { return JSON.parse(localStorage.getItem(TPL_STORE) || '[]'); } catch (e) { return []; } }
  function saveTpls(a) { try { localStorage.setItem(TPL_STORE, JSON.stringify(a)); return true; } catch (e) { alert('模板儲存失敗：' + e.message); return false; } }

  function renderTplMenu() {
    var m = $('tplMenu'); m.innerHTML = '';
    function row(label, tag, onPick, onDel) {
      var r = document.createElement('div'); r.className = 'tpl-row';
      var b = document.createElement('button'); b.className = 'tpl-pick';
      if (tag) { var t = document.createElement('span'); t.className = 'tpl-tag'; t.textContent = tag; b.appendChild(t); }
      b.appendChild(document.createTextNode(label)); b.onclick = function () { closeTplMenu(); onPick(); };
      r.appendChild(b);
      if (onDel) { var d = document.createElement('button'); d.className = 'tpl-del'; d.textContent = '🗑'; d.title = '刪除這個模板'; d.onclick = function (e) { e.stopPropagation(); closeTplMenu(); onDel(); }; r.appendChild(d); }
      m.appendChild(r);
    }
    BUILTIN.forEach(function (b) { row(b.name, '內建', function () { confirmApply(b.name, function () { applyBuiltin(b.id); }); }); });
    var list = loadTpls();
    if (list.length) {
      m.appendChild(Object.assign(document.createElement('div'), { className: 'tpl-sep' }));
      list.forEach(function (t) {
        row(t.name, '', function () { confirmApply(t.name, function () { applyCustom(t); }); },
            function () { ask('刪除模板「' + t.name + '」？', function () { saveTpls(loadTpls().filter(function (x) { return x.name !== t.name; })); flash('已刪除模板'); }); });
      });
    }
    m.appendChild(Object.assign(document.createElement('div'), { className: 'tpl-sep' }));
    row('＋ 把目前考卷存成新模板', '', openSaveTpl);
  }
  function closeTplMenu() { $('tplMenu').classList.remove('on'); $('exMenu').classList.remove('on'); $('mExMenu').classList.remove('on'); }
  $('btnTpl').onclick = function (e) {
    e.stopPropagation();
    if ($('tplMenu').classList.contains('on')) { closeTplMenu(); return; }
    closeTplMenu(); renderTplMenu(); $('tplMenu').classList.add('on');
  };
  /* v108：電腦版「📤 匯出 ▾」（PDF、列印、mp3） */
  $('btnExport').onclick = function (e) {
    e.stopPropagation();
    var on = $('exMenu').classList.contains('on'); closeTplMenu(); if (!on) $('exMenu').classList.add('on');
  };
  $('exMenu').addEventListener('click', function (e) { if (e.target.closest('button')) closeTplMenu(); });
  document.addEventListener('click', function (e) { if (!e.target.closest('.tpl-wrap')) closeTplMenu(); });

  function confirmApply(name, fn) {
    if (!paper.items.length) { fn(); return; }
    ask('套用「' + name + '」會清空目前考卷的 ' + paper.items.length + ' 題，確定嗎？', fn);
  }
  /* 依序出題；全部成功才換掉目前的考卷（中途失敗不會動到原本的題目） */
  async function runTemplate(name, jobs, secNames, secScores, secOrd) {
    stopPlayer();
    var out = [];
    try {
      for (var i = 0; i < jobs.length; i++) {
        busy('套用「' + name + '」：出題中 ' + (i + 1) + '／' + jobs.length);
        out.push(await jobs[i]());
      }
    } catch (e) { busy(null); alert('套用模板失敗：' + e.message + '\n原本的考卷沒有變動。'); return; }
    paper.items = out; paper.sectionNames = secNames; paper.sectionScores = secScores;
    if (secOrd) paper.secOrder = secOrd; else delete paper.secOrder;   // v.116.20 大題順序跟著模板
    delete paper.savedId;   // v110：套用模板＝新的考卷，不再對應「我的考卷」裡的那一張
    save(); busy(null); setView('edit'); flash('✓ 已套用「' + name + '」，共 ' + out.length + ' 題');
  }
  /* 找錯音偶爾會出題失敗（頁面本來就會重抽），這裡最多試 8 次 */
  async function regenTry(w, snap) {
    var err;
    for (var k = 0; k < 8; k++) { try { return await w.__maker.regen(snap); } catch (e) { err = e; } }
    throw err;
  }
  async function applyBuiltin(id) {
    busy('準備模板…');
    var w0;
    try { w0 = await waitFrame('interval'); } catch (e) { busy(null); alert(e.message); return; }
    var P = w0.EXAM && w0.EXAM.PRESETS && w0.EXAM.PRESETS[id];
    if (!P) { busy(null); alert('讀不到 App 的模擬考設定'); return; }
    var cfg = P.buildConfig();
    var jobs = P.queue.map(function (key) {
      return async function () {
        var type = EXAM_TYPE[key];
        if (!type) throw new Error('不認得的段落：' + key);
        var w = await waitFrame(type);
        var fe = w.__maker.fromExam(cfg[key] || {});
        var data = await regenTry(w, fe.snapshot);
        var title = fe.title || w.__maker.titleOf(data);
        return buildCandidate(w, type, data, fe.snapshot, title);
      };
    });
    var name = BUILTIN.filter(function (b) { return b.id === id; })[0].name;
    runTemplate(name, jobs, {}, {});
  }
  async function applyCustom(t) {
    var jobs = t.items.map(function (s) {
      return async function () {
        var w = await waitFrame(s.type);
        var data = await regenTry(w, s.snapshot);
        if (s.bpm && data.bpm) data.bpm = s.bpm;
        var auto = (w.__maker.titleOf ? w.__maker.titleOf(data) : null) || s.autoTitle || '';
        var c = buildCandidate(w, s.type, data, s.snapshot, auto);
        if (s.title) c.title = s.title.replace(/（已編輯）$/, '');   // 作者改過的標題照存的（自動標題用新的命名）
        c.pageBreak = !!s.pageBreak; c.breaks = s.breaks || null; c.perLine = s.perLine || null;
        c.score = s.score != null ? s.score : null;
        if (s.hint) c.hint = true;   // v.116：首音提示跟著模板（填空內容不跟：題目重新出）
        return c;
      };
    });
    runTemplate(t.name, jobs, JSON.parse(JSON.stringify(t.sectionNames || {})), JSON.parse(JSON.stringify(t.sectionScores || {})), t.secOrder || null);
  }

  function openSaveTpl() {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    $('nameInput').value = ''; $('nameMask').classList.add('on');
    setTimeout(function () { $('nameInput').focus(); }, 30);
  }
  $('nameNo').onclick = function () { $('nameMask').classList.remove('on'); };
  $('nameInput').onkeydown = function (e) { if (e.key === 'Enter') $('nameOk').click(); };
  $('nameOk').onclick = function () {
    var name = $('nameInput').value.trim();
    if (!name) { $('nameInput').focus(); return; }
    if (BUILTIN.some(function (b) { return b.name === name; })) { alert('「' + name + '」是內建模板的名稱，請換一個名稱'); return; }
    $('nameMask').classList.remove('on');
    /* 依目前列表的順序存（大題順序固定，大題內照列表） */
    var items = [];
    ordered().forEach(function (g) { g.items.forEach(function (o) {
      var it = o.it;
      /* 標題沒改過（＝自動標題）就不存死：四部和聲的調、找錯音的拍號等，重新出題後要跟著新題目 */
      var edited = it.autoTitle != null && it.title !== it.autoTitle;
      items.push({ type: it.type, section: it.section, snapshot: it.snapshot, title: edited ? it.title : null, autoTitle: it.autoTitle || it.title, pageBreak: !!it.pageBreak,
                   breaks: it.breaks || null, perLine: it.perLine || null, bpm: it.data.bpm || null, score: it.score != null ? it.score : null, hint: !!it.hint });
    }); });
    var tpl = { name: name, savedAt: Date.now(), items: items,
                sectionNames: JSON.parse(JSON.stringify(paper.sectionNames)), sectionScores: JSON.parse(JSON.stringify(paper.sectionScores)),
                secOrder: paper.secOrder ? secOrder() : null };
    var list = loadTpls(), idx = -1;
    list.forEach(function (x, i) { if (x.name === name) idx = i; });
    function doSave() {
      if (idx >= 0) list[idx] = tpl; else list.push(tpl);
      if (saveTpls(list)) flash('✓ 已存成模板「' + name + '」（' + items.length + ' 題）');
    }
    if (idx >= 0) ask('已經有「' + name + '」這個模板，要覆蓋嗎？', doSave); else doSave();
  };

  /* ---------- 交付檔案（v108）----------
     電腦、Android：直接下載。iPhone／iPad：要由使用者按一下才能下載或分享（非同步做完之後瀏覽器不讓程式自己開），
     PDF 走下載（會開系統的 PDF 預覽，右上角分享才有 LINE；伍線譜掃描實測 navigator.share 分享 PDF 時 LINE 不會出現），
     壓縮檔走分享面板（可「儲存到檔案」）。 */
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 300000);
  }
  function deliver(blob, name, kind, desc) {
    if (!IS_IOS) { download(blob, name); flash('✓ 已下載 ' + (desc || name)); return; }
    $('dlTitle').textContent = kind === 'pdf' ? 'PDF 已完成' : (kind === 'json' ? '考卷檔已完成' : (kind === 'video' ? '影片壓縮檔已完成' : 'mp3 壓縮檔已完成'));
    $('dlText').textContent = name + '（' + (blob.size / 1048576).toFixed(1) + ' MB）。' +
      (kind === 'pdf' ? '按「開啟」會打開 PDF，從右上角的分享鈕可以存到「檔案」或傳 LINE。' : '按「分享／儲存」後選「儲存到檔案」，或傳給 LINE 等 App。');
    $('dlBtn').textContent = kind === 'pdf' ? '開啟' : '分享／儲存';
    $('dlMask').classList.add('on');
    $('dlBtn').onclick = async function () {
      if (kind !== 'pdf') {
        var file = new File([blob], name, { type: blob.type || 'application/zip' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file] }); $('dlMask').classList.remove('on'); }
          catch (e) { if (e && e.name !== 'AbortError') download(blob, name); }
          return;
        }
      }
      download(blob, name); $('dlMask').classList.remove('on');
    };
    $('dlNo').onclick = function () { $('dlMask').classList.remove('on'); };
  }

  /* ---------- 匯出 PDF（v108，600dpi 圖片 PDF；細節見 pdf-export.js）---------- */
  async function exportPdf(mode) {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    stopPlayer();
    busy('匯出 PDF：準備中…');
    try { await prepChorale(); } catch (e) { busy(null); alert('聖詠和聲譜例載入失敗：' + e.message); return; }
    var area = document.createElement('div');
    area.style.cssText = 'position:fixed; left:-30000px; top:0; pointer-events:none;';
    document.body.appendChild(area);
    var name = outName(mode === 'key' ? '解答' : '作答卷');
    try {
      var pages = buildPages(mode, false);
      pages.forEach(function (p) { area.appendChild(p); });
      await new Promise(function (r) { setTimeout(r, 60); });
      var blob = await MakerPdf.exportPages(pages, { dpi: 600, gray: mode !== 'key', title: name,
        onProgress: function (p, n, s, S) { busy('匯出 PDF：第 ' + (p + 1) + '／' + n + ' 頁　' + Math.round(s / S * 100) + '%'); } });
      area.remove(); busy(null);
      deliver(blob, name + '.pdf', 'pdf');
    } catch (e) { area.remove(); busy(null); alert('PDF 匯出失敗：' + (e && e.message || e) + (IS_IOS ? '\n（可能是記憶體不足：請關掉其他 App 後再試一次）' : '')); }
  }
  $('btnPdfBlank').onclick = function () { exportPdf('blank'); };
  $('btnPdfKey').onclick = function () { exportPdf('key'); };
  /* v108.5：手機預覽頁「📤 匯出 ▾」：和設定頁一樣的三個選項 */
  $('btnExportM').onclick = function (e) {
    e.stopPropagation();
    var on = $('mExMenu').classList.contains('on'); closeTplMenu(); if (!on) $('mExMenu').classList.add('on');
  };
  $('mExMenu').addEventListener('click', function (e) { if (e.target.closest('button')) closeTplMenu(); });
  $('mxPdfBlank').onclick = function () { exportPdf('blank'); };
  $('mxPdfKey').onclick = function () { exportPdf('key'); };
  $('mxMp3').onclick = function () { $('btnMp3').click(); };
  $('mxVideo').onclick = function () { $('btnVideo').click(); };
  /* v.116.29（作者 2026-12-29）：匯出選單直接下載目前這份考卷的考卷檔（格式同「我的考卷」的單張匯出，可用「我的考卷」匯入讀回） */
  $('btnJson').onclick = $('mxJson').onclick = function () {
    $('exMenu').classList.remove('on'); $('mExMenu').classList.remove('on');
    if (!paper.items.length) { flash('考卷還沒有題目'); return; }
    var r = curRec(), name = (r && r.name) || String(paper.header.title || '').trim() || ('考卷 ' + (paper.header.date || today()));
    deliver(jsonBlob({ format: 'cadenza-paper', ver: 1, name: name, savedAt: Date.now(), paper: slimPaper(paper) }), '考卷_' + safeFile(name) + '.json', 'json', '考卷「' + name + '」');
  };

  /* ---------- 手機版（v108，寬度小於 900px）---------- */
  var mq = window.matchMedia('(max-width: 899px)'), mtab = 'make', pvMode = 'blank', pvZoom = 1;
  function isM() { return mq.matches; }
  /* 考卷設定卡片：電腦版在右邊列表最上面，手機版在「設定與匯出」頁 */
  function applyMode() {
    var m = isM();
    document.body.classList.toggle('m', m);
    closeTplMenu();
    /* v112.9：電腦版把預覽放進左欄（右邊列表留著），手機版放回原處 */
    if (m) $('mainView').parentNode.insertBefore($('pvView'), $('mainView').nextSibling);
    else $('mainView').insertBefore($('pvView'), $('pvZoom'));
    if (m) { $('setSlotM').appendChild($('setCard')); setMTab(mtab === 'set' ? 'make' : mtab); }
    else {
      $('setSlotD').appendChild($('setCard'));
      delete document.body.dataset.mtab;
      $('pvPages').style.zoom = '';
      if (view !== 'edit') renderPreview();
      applySplit();
    }
  }
  var lastTab = 'make';
  function setMTab(t) {
    if (t !== 'set') lastTab = t;
    mtab = t; document.body.dataset.mtab = t;
    document.querySelectorAll('#mNav button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
    if (t === 'set') return;
    if (t === 'pv') setView(pvMode); else if (view !== 'edit') setView('edit');
  }
  document.querySelectorAll('#mNav button').forEach(function (b) { b.onclick = function () { setMTab(b.dataset.t); }; });
  document.querySelectorAll('#mPvSeg button').forEach(function (b) { b.onclick = function () { setView(b.dataset.v); }; });
  /* 手機「⋯」：整頁的「設定與匯出」（← 返回回到原本的分頁） */
  $('btnMore').onclick = function (e) { e.stopPropagation(); closeTplMenu(); setMTab('set'); };
  $('mSetBack').onclick = function () { setMTab(lastTab); };
  $('btnClearM').onclick = function () { $('btnClear').click(); };
  /* v108.5：回到封面（左上角 ‹ 返回、設定頁按鈕）；題目都還在，按「開始出題」回來 */
  function goCover() { closeTplMenu(); if (mtab === 'set') setMTab(lastTab); if (window.showCover) showCover(); }
  $('brandHome').onclick = goCover;
  $('brandHome').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goCover(); } };
  $('btnCoverM').onclick = goCover;
  $('mPdfBlank').onclick = function () { exportPdf('blank'); };
  $('mPdfKey').onclick = function () { exportPdf('key'); };
  $('mMp3').onclick = function () { $('btnMp3').click(); };
  $('mVideo').onclick = function () { $('btnVideo').click(); };

  /* ---------- 電腦版：左右分隔（v108）----------
     拖曳調整右邊列表的寬度，記在瀏覽器；雙擊恢復預設。左邊至少 420、右邊至少 480 */
  var SPLIT_KEY = 'earTrainer.maker.split', RW_DEF = 680, RW_MIN = 480, LW_MIN = 420;
  function splitMax() { return $('mainView').clientWidth - 32 - 16 - LW_MIN; }
  function applySplit(w) {
    if (w == null) { try { w = parseFloat(localStorage.getItem(SPLIT_KEY)) || RW_DEF; } catch (e) { w = RW_DEF; } }
    w = Math.max(RW_MIN, Math.min(w, Math.max(RW_MIN, splitMax())));
    $('mainView').style.setProperty('--rw', w + 'px');
    return w;
  }
  (function () {
    var sp = $('split'), drag = null;
    sp.addEventListener('pointerdown', function (e) {
      e.preventDefault(); sp.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, w: $('mainView').querySelector('.right').getBoundingClientRect().width };
      sp.classList.add('drag'); document.body.classList.add('splitting');
    });
    sp.addEventListener('pointermove', function (e) { if (drag) drag.cur = applySplit(drag.w - (e.clientX - drag.x)); });
    function end() {
      if (!drag) return;
      if (drag.cur) { try { localStorage.setItem(SPLIT_KEY, String(drag.cur)); } catch (e) {} }
      drag = null; sp.classList.remove('drag'); document.body.classList.remove('splitting');
    }
    sp.addEventListener('pointerup', end); sp.addEventListener('pointercancel', end);
    sp.addEventListener('dblclick', function () { try { localStorage.removeItem(SPLIT_KEY); } catch (e) {} applySplit(RW_DEF); });
    window.addEventListener('resize', function () { if (!isM()) applySplit(); });
  })();
  /* 預覽：A4 縮到螢幕寬（CSS zoom 會重新排版，放大後仍清楚）；兩指縮放 1～4 倍 */
  var PAGE_PX = 210 / 25.4 * 96;
  function applyPvZoom(keep) {
    if (!isM()) { applyDeskZoom(keep); return; }
    var fit = Math.max(0.2, ($('pvView').clientWidth - 16) / PAGE_PX);
    var eff = fit * pvZoom;
    $('pvPages').style.zoom = eff.toFixed(4);
    $('pvPages').style.setProperty('--pgi', (1 / eff).toFixed(4)); $('pvPages').style.setProperty('--pgz', eff.toFixed(4));   // v.116.20 每頁工具列不跟著縮放
    $('pvPages').style.setProperty('--bhw', Math.max(16, Math.min(60, 34 / eff)).toFixed(1) + 'px');   // 小節線的點擊框在螢幕上約 34px 寬
  }
  /* v112.9 電腦版預覽縮放：符合寬度、整頁、固定比例；－／＋ 跳到上一個／下一個固定比例；Ctrl＋滾輪同 －／＋ */
  var PZ_KEY = 'earTrainer.maker.pvZoom', PZ_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2], PAGE_H = 297 / 25.4 * 96;
  var pzMode = (function () { try { return localStorage.getItem(PZ_KEY) || 'fw'; } catch (e) { return 'fw'; } })(), pzCur = 1;
  function deskZoomVal() {
    var pv = $('pvView'), w = (pv.clientWidth - 24) / PAGE_PX;
    if (pzMode === 'fw') return w;
    if (pzMode === 'fp') {   // 扣掉上方說明文字與留白，第一頁從頭到尾都看得到
      var top = $('pvPages').getBoundingClientRect().top - pv.getBoundingClientRect().top + pv.scrollTop;
      return Math.min(w, (pv.clientHeight - top - 14) / PAGE_H);
    }
    return parseFloat(pzMode) || 1;
  }
  function applyDeskZoom(keep, anchor) {
    var pv = $('pvView'), pg = $('pvPages');
    if (view === 'edit') { pg.style.zoom = ''; return; }
    var z = Math.max(0.1, deskZoomVal()), old = pzCur;
    pzCur = z;
    pg.style.zoom = z.toFixed(4);
    pg.style.setProperty('--pgi', (1 / z).toFixed(4)); pg.style.setProperty('--pgz', z.toFixed(4));
    pg.style.setProperty('--bhd', Math.max(12, Math.min(30, 12 / z)).toFixed(1) + 'px');   // 小節線點擊框在螢幕上至少約 12px 寬
    $('pzLab').textContent = Math.round(z * 100) + '%';
    $('pzSel').value = pzMode;
    if (!keep && old && Math.abs(old - z) > 1e-4) {   // 比例變了：以游標（或畫面中央）為準維持位置
      var f = z / old, ax = anchor ? anchor.x : pv.clientWidth / 2, ay = anchor ? anchor.y : pv.clientHeight / 2;
      pv.scrollTop = (pv.scrollTop + ay) * f - ay;
      pv.scrollLeft = (pv.scrollLeft + ax) * f - ax;
    }
  }
  function setPz(m, anchor) {
    pzMode = String(m);
    try { localStorage.setItem(PZ_KEY, pzMode); } catch (e) {}
    applyDeskZoom(false, anchor);
  }
  function stepPz(dir, anchor) {
    var c = pzCur, n = null;
    if (dir > 0) { for (var i = 0; i < PZ_STEPS.length; i++) if (PZ_STEPS[i] > c + 0.005) { n = PZ_STEPS[i]; break; } }
    else { for (var j = PZ_STEPS.length - 1; j >= 0; j--) if (PZ_STEPS[j] < c - 0.005) { n = PZ_STEPS[j]; break; } }
    if (n != null) setPz(n, anchor);
  }
  $('pzSel').onchange = function () { setPz($('pzSel').value); };
  $('pzIn').onclick = function () { stepPz(1); };
  $('pzOut').onclick = function () { stepPz(-1); };
  (function () {
    var pv = $('pvView'), acc = 0;
    pv.addEventListener('wheel', function (e) {
      if (!e.ctrlKey || isM() || view === 'edit') return;
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) < 60) return;   // 滑鼠一格約 100；觸控板開合是很多小量，累積到門檻才跳一級
      var r = pv.getBoundingClientRect();
      stepPz(acc < 0 ? 1 : -1, { x: e.clientX - r.left, y: e.clientY - r.top });
      acc = 0;
    }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(function () {
      if (!isM() && view !== 'edit' && (pzMode === 'fw' || pzMode === 'fp')) applyDeskZoom(true);
    }).observe(pv);
  })();
  (function () {
    var pv = $('pvView'), pinch = null;
    function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
    pv.addEventListener('touchstart', function (e) {
      if (!isM() || e.touches.length !== 2) return;
      var r = pv.getBoundingClientRect();
      pinch = { d0: dist(e.touches), z0: pvZoom, cx: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, cy: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top };
      pinch.px = (pv.scrollLeft + pinch.cx) / pvZoom; pinch.py = (pv.scrollTop + pinch.cy) / pvZoom;
    }, { passive: true });
    pv.addEventListener('touchmove', function (e) {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      var z = Math.max(1, Math.min(4, pinch.z0 * dist(e.touches) / pinch.d0));
      if (Math.abs(z - pvZoom) < 0.01) return;
      pvZoom = z; applyPvZoom();
      pv.scrollLeft = pinch.px * z - pinch.cx; pv.scrollTop = pinch.py * z - pinch.cy;
    }, { passive: false });
    pv.addEventListener('touchend', function (e) { if (e.touches.length < 2) pinch = null; });
    window.addEventListener('resize', function () { if (view !== 'edit') applyPvZoom(); });
  })();

  /* ---------- 加入主畫面 ---------- */
  var installEvt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
  $('btnA2hs').onclick = function () {
    var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    var ipad = IS_IOS && !/iPhone|iPod/.test(navigator.userAgent), html;
    if (standalone) html = '<p class="msg">你已經是從主畫面打開的「音聽出考卷」了。</p>';
    else if (IS_IOS) html = '<ol class="a2-steps"><li>請用 <b>Safari</b> 打開這個網址</li><li>點' + (ipad ? '右上角' : '下方') + '的分享鈕（方框加向上箭頭）</li>' +
                            '<li>選「加入主畫面」</li><li>名稱是「音聽出考卷」，按「新增」</li></ol>' +
                            '<p class="msg" style="margin-top:8px;">從主畫面打開的資料和 Safari 裡的是分開的：之前在 Safari 存的考卷、模板，主畫面那邊看不到。刪除主畫面圖示也會刪掉裡面的考卷與模板。</p>';
    else html = installEvt ? '<p class="msg">按下「安裝」，就會出現在主畫面。</p>'
                           : '<ol class="a2-steps"><li>請用 <b>Chrome</b> 打開這個網址</li><li>點右上角的 ⋮</li><li>選「加到主畫面」或「安裝應用程式」</li></ol>';
    $('a2Body').innerHTML = html;
    $('a2Install').style.display = (!standalone && !IS_IOS && installEvt) ? '' : 'none';
    $('a2Mask').classList.add('on');
  };
  $('a2Install').onclick = async function () {
    if (!installEvt) return;
    installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {}
    installEvt = null; $('a2Mask').classList.remove('on');
  };
  $('a2No').onclick = function () { $('a2Mask').classList.remove('on'); };

  /* ---------- 我的考卷（v110）----------
     存在瀏覽器的資料庫（IndexedDB），不佔 localStorage（同網址的 App、伍線譜掃描共用那 5 MB）。最多 50 張，一張約 80 KB。
     每筆：{ id, name, savedAt, count, paper }。paper 與 localStorage 的工作考卷同格式（不含 measures，會從 xml 重算）。
     目前考卷記住它是從哪一張開啟／存的（paper.savedId），可以直接覆蓋儲存。
     檔案：單張 { format:'cadenza-paper' }、全部 { format:'cadenza-backup', papers, templates }。mp3 不放進檔案：匯出時由題目資料重新產生。 */
  var PDB = { name: 'earTrainer.maker', store: 'papers', cap: 50 };
  function pdbOpen() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('這個瀏覽器不支援資料庫')); return; }
      var r = indexedDB.open(PDB.name, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(PDB.store, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function pdbTx(mode, fn) {
    return pdbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(PDB.store, mode), out, req = fn(t.objectStore(PDB.store));
        if (req) req.onsuccess = function () { out = req.result; };
        t.oncomplete = function () { db.close(); res(out); };
        t.onerror = t.onabort = function () { db.close(); rej(t.error || new Error('資料庫寫入失敗')); };
      });
    });
  }
  function pAll() { return pdbTx('readonly', function (st) { return st.getAll(); }).then(function (a) { return (a || []).sort(function (x, y) { return y.savedAt - x.savedAt; }); }); }
  function pPut(rec) { return pdbTx('readwrite', function (st) { return st.put(rec); }); }
  function pDel(id) { return pdbTx('readwrite', function (st) { return st.delete(id); }); }
  function newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function slimPaper(p) {
    var o = JSON.parse(JSON.stringify(p, function (k, v) { return (k === 'measures' || k === 'shownBreaks' || k === 'chSvg') ? undefined : v; }));
    delete o.savedId; delete o.savedName;
    return o;
  }
  function uniqueName(name, taken) {
    if (taken.indexOf(name) < 0) return name;
    for (var n = 2; ; n++) { var c = name + '(' + n + ')'; if (taken.indexOf(c) < 0) return c; }
  }
  function fmtTime(ms) { var d = new Date(ms), p = function (x) { return String(x).padStart(2, '0'); }; return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  /* v112.10（作者）：匯出檔名＝標題_作答卷（有填標題就不加日期）；沒有標題＝聽寫課堂練習_作答卷_日期。斜線換成 - */
  function outName(kind) {
    var t = String(paper.header.title || '').trim();
    if (!t) return '聽寫課堂練習_' + kind + '_' + (paper.header.date || today());
    t = t.replace(/[\\/]/g, '-').replace(/[:*?"<>|]/g, '_').replace(/\s+/g, ' ').slice(0, 80);
    return t + '_' + kind;
  }
  function safeFile(s) { return String(s).replace(/[\\/:*?"<>|]/g, '_').slice(0, 60) || '考卷'; }
  var pList = [];
  function curRec() { return pList.filter(function (r) { return r.id === paper.savedId; })[0] || null; }
  /* 目前考卷跟存檔的內容不同（或沒存過）＝開別張時要提醒 */
  function paperDirty() {
    if (!paper.items.length) return false;
    var r = curRec(); if (!r) return true;
    return JSON.stringify(slimPaper(paper)) !== JSON.stringify(r.paper);
  }
  function askName(title, def, ok) {
    $('promptTitle').textContent = title; $('promptInput').value = def || ''; $('promptMask').classList.add('on');
    setTimeout(function () { $('promptInput').focus(); $('promptInput').select(); }, 30);
    $('promptOk').onclick = function () {
      var v = $('promptInput').value.trim(); if (!v) { $('promptInput').focus(); return; }
      $('promptMask').classList.remove('on'); ok(v);
    };
    $('promptNo').onclick = function () { $('promptMask').classList.remove('on'); };
  }
  $('promptInput').onkeydown = function (e) { if (e.key === 'Enter') $('promptOk').click(); };
  function persistOnce() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} }

  function renderPapers() {
    var box = $('ppList'); box.innerHTML = '';
    $('ppCount').textContent = '已存 ' + pList.length + '／' + PDB.cap + ' 張';
    var r0 = curRec();
    $('ppSave').textContent = r0 ? '💾 儲存（覆蓋「' + r0.name + '」）' : '💾 儲存目前考卷';
    $('ppSaveAs').style.display = r0 ? '' : 'none';
    if (!pList.length) { box.innerHTML = '<div class="pp-empty">還沒有存任何考卷</div>'; return; }
    pList.forEach(function (r) {
      var row = document.createElement('div'); row.className = 'pp-row' + (r.id === paper.savedId ? ' cur' : '');
      var info = document.createElement('div'); info.className = 'pp-info';
      var nm = document.createElement('div'); nm.className = 'pp-name'; nm.textContent = r.name + (r.id === paper.savedId ? '（目前）' : '');
      var mt = document.createElement('div'); mt.className = 'pp-meta'; mt.textContent = r.count + ' 題 · ' + fmtTime(r.savedAt);
      info.appendChild(nm); info.appendChild(mt); row.appendChild(info);
      var acts = document.createElement('div'); acts.className = 'pp-acts';
      [['開啟', 'pp-open', openRec], ['✏️ 改名', '', renameRec], ['⧉ 複製', '', dupRec], ['📤 匯出', '', exportRec], ['🗑', '', delRec]].forEach(function (a) {
        var b = document.createElement('button'); b.type = 'button'; b.textContent = a[0]; if (a[1]) b.className = a[1];
        b.onclick = function () { a[2](r); }; acts.appendChild(b);
      });
      row.appendChild(acts); box.appendChild(row);
    });
  }
  function refreshPapers() { return pAll().then(function (a) { pList = a; renderPapers(); }).catch(function (e) { alert('讀取我的考卷失敗：' + e.message); }); }
  function openPapers() { closeTplMenu(); $('papersMask').classList.add('on'); refreshPapers(); }
  $('btnPapers').onclick = openPapers;
  $('mPapers').onclick = openPapers;
  $('ppClose').onclick = function () { $('papersMask').classList.remove('on'); };

  function saveNew(name) {
    if (pList.length >= PDB.cap) { alert('已經存了 ' + PDB.cap + ' 張考卷，請先刪除不需要的考卷。'); return; }
    var rec = { id: newId(), name: uniqueName(name, pList.map(function (r) { return r.name; })), savedAt: Date.now(), count: paper.items.length, paper: slimPaper(paper) };
    pPut(rec).then(function () { paper.savedId = rec.id; save(); persistOnce(); flash('已儲存「' + rec.name + '」'); return refreshPapers(); })
      .catch(function (e) { alert('儲存失敗：' + e.message); });
  }
  $('ppSave').onclick = function () {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    var r = curRec();
    if (r) {
      var rec = { id: r.id, name: r.name, savedAt: Date.now(), count: paper.items.length, paper: slimPaper(paper) };
      pPut(rec).then(function () { flash('已儲存「' + r.name + '」'); return refreshPapers(); }).catch(function (e) { alert('儲存失敗：' + e.message); });
      return;
    }
    askName('儲存目前考卷', paper.header.title || ('考卷 ' + (paper.header.date || today())), saveNew);
  };
  $('ppSaveAs').onclick = function () {
    if (!paper.items.length) { flash('還沒有題目'); return; }
    var r = curRec(); askName('另存新考卷', r ? r.name : (paper.header.title || '考卷'), saveNew);
  };
  /* 開啟：換掉目前考卷（工作考卷照舊存在 localStorage，重新整理也還在） */
  function useRec(r) {
    stopPlayer();
    var p = JSON.parse(JSON.stringify(r.paper));
    localStorage.setItem(STORE, JSON.stringify(p));
    paper = load(); paper.savedId = r.id; save();
    bindHeader(); renderList(); if (view !== 'edit') renderPreview();
    $('papersMask').classList.remove('on');
    if (isM() && mtab === 'set') setMTab('list');   // 手機：從設定頁開的，開完回到列表看題目
    flash('已開啟「' + r.name + '」');
  }
  function openRec(r) {
    if (r.id === paper.savedId && !paperDirty()) { $('papersMask').classList.remove('on'); return; }
    if (paperDirty()) ask('開啟「' + r.name + '」會取代目前的考卷，目前的考卷還沒儲存，確定嗎？', function () { useRec(r); });
    else useRec(r);
  }
  function renameRec(r) {
    askName('改名', r.name, function (v) {
      if (v === r.name) return;
      r.name = uniqueName(v, pList.filter(function (x) { return x !== r; }).map(function (x) { return x.name; }));
      pPut(r).then(refreshPapers).catch(function (e) { alert('改名失敗：' + e.message); });
    });
  }
  function dupRec(r) {
    if (pList.length >= PDB.cap) { alert('已經存了 ' + PDB.cap + ' 張考卷，請先刪除不需要的考卷。'); return; }
    var c = { id: newId(), name: uniqueName(r.name, pList.map(function (x) { return x.name; })), savedAt: Date.now(), count: r.count, paper: JSON.parse(JSON.stringify(r.paper)) };
    pPut(c).then(function () { flash('已複製成「' + c.name + '」'); return refreshPapers(); }).catch(function (e) { alert('複製失敗：' + e.message); });
  }
  function delRec(r) {
    ask('刪除考卷「' + r.name + '」？刪除後無法復原。', function () {
      pDel(r.id).then(function () { if (paper.savedId === r.id) { delete paper.savedId; save(); } return refreshPapers(); })
        .catch(function (e) { alert('刪除失敗：' + e.message); });
    });
  }
  function jsonBlob(o) { return new Blob([JSON.stringify(o)], { type: 'application/json' }); }
  function exportRec(r) {
    deliver(jsonBlob({ format: 'cadenza-paper', ver: 1, name: r.name, savedAt: r.savedAt, paper: r.paper }), '考卷_' + safeFile(r.name) + '.json', 'json', '考卷「' + r.name + '」');
  }
  $('ppExportAll').onclick = function () {
    var tpls = loadTpls();
    if (!pList.length && !tpls.length) { flash('還沒有存任何考卷或模板'); return; }
    deliver(jsonBlob({ format: 'cadenza-backup', ver: 1, exportedAt: Date.now(), papers: pList, templates: tpls }),
            '音聽出考卷備份_' + today() + '.json', 'json', pList.length + ' 張考卷、' + tpls.length + ' 個模板');
  };
  $('ppImport').onclick = function () { $('ppFile').value = ''; $('ppFile').click(); };
  $('ppFile').onchange = async function () {
    var f = this.files && this.files[0]; if (!f) return;
    var o; try { o = JSON.parse(await f.text()); } catch (e) { alert('這個檔案不是音聽出考卷的考卷檔。'); return; }
    var papers = [], tpls = [];
    if (o && o.format === 'cadenza-paper' && o.paper) papers = [{ name: o.name || '匯入的考卷', savedAt: o.savedAt, paper: o.paper }];
    else if (o && o.format === 'cadenza-backup') { papers = o.papers || []; tpls = o.templates || []; }
    else { alert('這個檔案不是音聽出考卷的考卷檔。'); return; }
    var names = pList.map(function (r) { return r.name; }), room = PDB.cap - pList.length, added = 0, skipped = 0;
    try {
      for (var i = 0; i < papers.length; i++) {
        var p = papers[i];
        if (!p || !p.paper || !Array.isArray(p.paper.items)) continue;
        if (added >= room) { skipped++; continue; }
        var nm = uniqueName(String(p.name || '匯入的考卷'), names); names.push(nm);   // 名稱重複：兩份都保留，新的加 (2)
        await pPut({ id: newId(), name: nm, savedAt: p.savedAt || Date.now(), count: p.paper.items.length, paper: p.paper });
        added++;
      }
    } catch (e) { alert('匯入失敗：' + e.message); }
    var tAdded = 0;
    if (tpls.length) {
      var cur = loadTpls(), tn = cur.map(function (t) { return t.name; }).concat(BUILTIN.map(function (b) { return b.name; }));
      tpls.forEach(function (t) { if (!t || !t.name) return; var c = JSON.parse(JSON.stringify(t)); c.name = uniqueName(t.name, tn); tn.push(c.name); cur.push(c); tAdded++; });
      if (!saveTpls(cur)) tAdded = 0;
    }
    if (added) persistOnce();
    await refreshPapers();
    alert('已匯入 ' + added + ' 張考卷' + (tpls.length ? '、' + tAdded + ' 個模板' : '') + '。' +
          (skipped ? '\n還有 ' + skipped + ' 張因為已滿 ' + PDB.cap + ' 張沒有匯入，請先刪除不需要的考卷再匯入一次。' : ''));
  };

  /* ---------- 上方欄位 ---------- */
  function bindHeader() {
    [['hdTitle', 'title'], ['hdAuthor', 'author'], ['hdDate', 'date']].forEach(function (p) {
      var el = $(p[0]); el.value = paper.header[p[1]] || '';
      el.oninput = function () { paper.header[p[1]] = el.value; save(); };
      el.onchange = function () { renderList(); renderPreview(); };   // v.116.21：標題換行會影響分頁
    });
    /* v109：間距按鈕在預覽頁（電腦版頁首、手機預覽列各一組，同步） */
    document.querySelectorAll('.density-seg button').forEach(function (b) {
      b.classList.toggle('on', b.dataset.d === paper.density);
      b.onclick = function () { paper.density = b.dataset.d; save(); document.querySelectorAll('.density-seg button').forEach(function (x) { x.classList.toggle('on', x.dataset.d === paper.density); }); renderList(); renderPreview(); };   // v.116.21：列表換頁線一起重算
    });
    $('noPreviewTop').checked = !!paper.noPreview;
  }

  bindHeader(); buildTabs(); renderList();
  /* v.116.21：網路字型載入完成後高度會變，列表換頁線與預覽重新排一次 */
  if (document.fonts) {
    var relay = function () { if (!paper.items.length) return; renderList(); if (view !== 'edit') renderPreview(); };
    if (document.fonts.ready) document.fonts.ready.then(relay);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', relay);
  }
  applyMode(); mq.addEventListener ? mq.addEventListener('change', applyMode) : mq.addListener(applyMode);
  window.__makerApp = { get paper() { return paper; }, loadTpls: loadTpls, buildPages: buildPages, ordered: ordered, waitFrame: waitFrame, renderList: renderList, setView: setView, save: save };
})();
