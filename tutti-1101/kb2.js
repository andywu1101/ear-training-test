/* 鍵盤 2（時值鍵盤）共用程式 —— v.117（作者 2026-12-30）
   節奏、單旋律、兩聲部三頁共用（音聽出考卷第二階段再接）。
   作法：把一個聲部的節奏（一格一拍的節奏型 seq＋拍界連結線 tie＋每顆音的音高 pitch）轉成「時間軸」
   （以十六分音符為 1 單位：單拍子一拍 4、複拍子一拍 6），在時間軸上覆蓋寫入／刪除，再轉回最佳記譜的 seq。
   - 時間軸只有音（含三連音整拍一組），沒有音的地方＝空白。
   - 轉回 seq：整拍空白＝'placeholder'；一拍裡部分空白時，空白的部分用「灰色佔位音」補齊（記在 gray），提交時這些拍算沒填。
   - 跨拍的音：拼得出兩拍以上的節奏型（二分、附點二分、全音符、附點四分＋八分、八分＋附點四分）就照原樣，拼不出來就拆成連結線。
   - 一拍裡面的所有時值組合現有節奏型都表示得出來（單拍子 8 種、複拍子 32 種）。 */
(function (G) {
  'use strict';

  /* info：{ U, bpb, beats, compound, ALL, CONT, ORDER, multiOK, defPitch } */
  function groupsOf(id) { return id.split('-').map(g => g.split('~').map(Number)); }
  var tableCache = {};
  function compTable(info) {
    var key = info.compound ? 'c' : 's';
    if (tableCache[key]) return tableCache[key];
    var t = {};
    info.ORDER.forEach(function (id) {
      var b = info.ALL[id]; if (!b || b.isTuplet || b.hasRest || b.partial) return;
      if (!/^[0-9~-]+$/.test(id)) return;
      var gs = groupsOf(id), sum = gs.reduce(function (a, g) { return a + g.reduce(function (x, y) { return x + y; }, 0); }, 0);
      if (sum !== info.U) return;
      t[gs.map(function (g) { return g.reduce(function (x, y) { return x + y; }, 0); }).join(',')] = id;
    });
    return (tableCache[key] = t);
  }
  function inGray(gray, s, e) { return (gray || []).some(function (r) { return s >= r[0] - 1e-9 && e <= r[1] + 1e-9; }); }

  /* seq/tie/pitch → 時間軸 notes：[{ s, len, p }] 或三連音 { s, len:U, trip:[p,p,p], tieIn, tieOut } */
  function toTL(seq, tie, pitch, gray, info) {
    var notes = [], gi = 0, U = info.U, CONT = info.CONT;
    for (var i = 0; i < seq.length; i++) {
      var id = seq[i];
      if (id === CONT) continue;
      if (!id || id === 'placeholder' || !info.ALL[id]) { gi += 1; continue; }
      var b = info.ALL[id], L = b.lengths, TN = b.tieNext || [];
      if (b.isTuplet) {
        var tp = [pitch[gi], pitch[gi + 1], pitch[gi + 2]];
        notes.push({ s: i * U, len: U, trip: tp, tieIn: !!(i > 0 && tie[i - 1]), tieOut: !!tie[i] });
        gi += L.length; continue;
      }
      var p = i * U;
      for (var j = 0; j < L.length; j++) {
        var s = p, e = p + L[j];
        if (!inGray(gray, s, e)) {
          var tied = j === 0 ? !!(i > 0 && tie[i - 1]) : !!TN[j - 1], last = notes[notes.length - 1];
          if (tied && last && !last.trip && Math.abs(last.s + last.len - s) < 1e-9) last.len += L[j];
          else notes.push({ s: s, len: L[j], p: pitch[gi + j] || null });
        }
        p = e;
      }
      gi += L.length;
    }
    return notes;
  }

  /* 時間軸 → { seq, tie, pitch, gray, pieces }；pieces[gi]＝{ s, len, own（點這顆時游標要去的位置）, gap, ph } */
  function fromTL(notes, info) {
    var U = info.U, T = info.beats, bpb = info.bpb, CONT = info.CONT, tab = compTable(info);
    var seq = new Array(T), tie = new Array(T).fill(false), pitch = [], gray = [], pieces = [];
    var sorted = notes.slice().sort(function (a, b) { return a.s - b.s; });
    function noteAt(u) { for (var k = 0; k < sorted.length; k++) { var n = sorted[k]; if (n.s <= u + 1e-9 && n.s + n.len > u + 1e-9) return n; } return null; }
    function startsAt(u) { for (var k = 0; k < sorted.length; k++) if (Math.abs(sorted[k].s - u) < 1e-9) return sorted[k]; return null; }
    function dp(n) { return (n && n.p) ? n.p : info.defPitch(); }
    /* [lo, hi) 裡的片段：音（含連過來、連出去的部分）與空白；遇到三連音回傳 null */
    function segsIn(lo, hi) {
      var out = [], u = lo;
      while (u < hi - 1e-9) {
        var n = noteAt(u);
        if (n && n.trip) return null;
        if (n) { var end = Math.min(n.s + n.len, hi); out.push({ len: end - u, n: n, own: n.s }); u = end; }
        else {
          var nx = hi; sorted.forEach(function (m) { if (m.s > u + 1e-9 && m.s < nx) nx = m.s; });
          out.push({ len: nx - u, gap: true, own: u }); u = nx;
        }
      }
      return out;
    }
    for (var i = 0; i < T; ) {
      var b0 = i * U, barEnd = (Math.floor(i / bpb) + 1) * bpb;
      var first = startsAt(b0);
      /* 三連音（整拍） */
      if (first && first.trip) {
        seq[i] = '3tuplet';
        first.trip.forEach(function (p, k) { pieces.push({ s: b0 + k * U / 3, len: U / 3, own: b0 }); pitch.push(p || info.defPitch()); });
        if (first.tieIn && i > 0) tie[i - 1] = true;
        if (first.tieOut) tie[i] = true;
        i++; continue;
      }
      /* 兩拍以上的節奏型（單拍子）：看這幾拍裡的片段（連過來、連出去的音也算，連結線照記） */
      if (!info.compound) {
        var done = false;
        for (var k = 4; k >= 2 && !done; k--) {
          var mid = { 2: '8', 3: '12', 4: '16' }[k];
          if (i + k > barEnd || !info.ALL[mid] || !info.multiOK(mid, i, bpb)) continue;
          var sg = segsIn(b0, b0 + k * U);
          if (sg && sg.length === 1 && !sg[0].gap) {
            seq[i] = mid; for (var q = 1; q < k; q++) seq[i + q] = CONT;
            pieces.push({ s: b0, len: k * U, own: sg[0].own }); pitch.push(dp(sg[0].n));
            if (sg[0].n.s + sg[0].n.len > b0 + k * U + 1e-9) tie[i + k - 1] = true;
            i += k; done = true;
          }
        }
        if (done) continue;
        if (i + 2 <= barEnd) {
          var sg2 = segsIn(b0, b0 + 2 * U);
          if (sg2 && sg2.length === 2 && !sg2[0].gap && !sg2[1].gap && ((sg2[0].len === 6 && sg2[1].len === 2) || (sg2[0].len === 2 && sg2[1].len === 6))) {
            var id2 = sg2[0].len === 6 ? '6-2' : '2-6';
            if (info.ALL[id2] && info.multiOK(id2, i, bpb)) {
              seq[i] = id2; seq[i + 1] = CONT;
              pieces.push({ s: b0, len: sg2[0].len, own: sg2[0].own }); pitch.push(dp(sg2[0].n));
              pieces.push({ s: b0 + sg2[0].len, len: sg2[1].len, own: sg2[1].own }); pitch.push(dp(sg2[1].n));
              if (sg2[1].n.s + sg2[1].n.len > b0 + 2 * U + 1e-9) tie[i + 1] = true;
              i += 2; continue;
            }
          }
        }
      }
      /* 一拍：音與空白的組合 */
      var e0 = b0 + U, segs = segsIn(b0, e0) || [{ len: U, gap: true, own: b0 }];
      if (segs.every(function (x) { return x.gap; })) {
        seq[i] = 'placeholder'; pieces.push({ s: b0, len: U, own: b0, ph: true }); pitch.push(info.defPitch()); i++; continue;
      }
      var key = segs.map(function (x) { return x.len; }).join(','), id = tab[key];
      if (!id) { seq[i] = 'placeholder'; pieces.push({ s: b0, len: U, own: b0, ph: true }); pitch.push(info.defPitch()); i++; continue; }   // 不會發生（保險）
      seq[i] = id;
      var gs = groupsOf(id), pu = b0;
      segs.forEach(function (sg, k) {
        gs[k].forEach(function (L) {
          pieces.push({ s: pu, len: L, own: sg.own, gap: !!sg.gap });
          pitch.push(sg.gap ? info.defPitch() : dp(sg.n));
          if (sg.gap) gray.push([pu, pu + L]);
          pu += L;
        });
      });
      var lastSeg = segs[segs.length - 1];
      if (!lastSeg.gap && lastSeg.n.s + lastSeg.n.len > e0 + 1e-9) tie[i] = true;
      i++;
    }
    /* 三連音前面接過來的連結線（tieIn）已處理；一般音接到三連音：照三連音的 tieIn */
    return { seq: seq, tie: tie, pitch: pitch, gray: mergeRanges(gray), pieces: pieces };
  }
  function mergeRanges(r) {
    r.sort(function (a, b) { return a[0] - b[0]; }); var out = [];
    r.forEach(function (x) { var l = out[out.length - 1]; if (l && Math.abs(l[1] - x[0]) < 1e-9) l[1] = x[1]; else out.push([x[0], x[1]]); });
    return out;
  }

  /* 不重排記譜，直接照目前的 seq 算每顆音（含未填的拍、灰色空白）的位置：pieces[gi]＝{ s, len, own, gap, ph } */
  function pieceMap(seq, tie, gray, info) {
    var U = info.U, CONT = info.CONT, out = [], lastOwn = null;
    for (var i = 0; i < seq.length; i++) {
      var id = seq[i];
      if (id === CONT) continue;
      if (!id || id === 'placeholder' || !info.ALL[id]) { out.push({ s: i * U, len: U * 1, own: i * U, ph: true }); lastOwn = null; continue; }
      var b = info.ALL[id], L = b.lengths, TN = b.tieNext || [], span = b.isTuplet ? 1 : L.reduce(function (a, x) { return a + x; }, 0) / U;
      if (b.isTuplet) { for (var t = 0; t < L.length; t++) out.push({ s: i * U + t * U / L.length, len: U / L.length, own: i * U, trip: true }); lastOwn = null; continue; }
      var p = i * U;
      for (var j = 0; j < L.length; j++) {
        var s0 = p, e0 = p + L[j], g = null;
        (gray || []).forEach(function (r) { if (s0 >= r[0] - 1e-9 && e0 <= r[1] + 1e-9) g = r; });
        var tied = j === 0 ? !!(i > 0 && tie[i - 1]) : !!TN[j - 1];
        var own = g ? g[0] : ((tied && lastOwn != null) ? lastOwn : s0);
        out.push({ s: s0, len: L[j], own: own, gap: !!g });
        lastOwn = g ? null : own; p = e0;
      }
      void span;
    }
    return out;
  }

  /* 從 c 覆蓋寫入長度 d 的音（不能跨小節，由呼叫端先檢查）；蓋到的音：前段保留、後段變空白；三連音整組拿掉 */
  function write(notes, c, d) {
    var e = c + d, out = [];
    notes.forEach(function (n) {
      var ns = n.s, ne = n.s + n.len;
      if (ne <= c + 1e-9 || ns >= e - 1e-9) { out.push(n); return; }
      if (n.trip) return;
      if (ns < c - 1e-9) out.push({ s: ns, len: c - ns, p: n.p });
    });
    out.push({ s: c, len: d, p: null });
    return out.sort(function (a, b) { return a.s - b.s; });
  }
  function writeTrip(notes, c, U) {
    var e = c + U, out = [];
    notes.forEach(function (n) {
      var ns = n.s, ne = n.s + n.len;
      if (ne <= c + 1e-9 || ns >= e - 1e-9) { out.push(n); return; }
      if (!n.trip && ns < c - 1e-9) out.push({ s: ns, len: c - ns, p: n.p });
    });
    out.push({ s: c, len: U, trip: [null, null, null], tieIn: false, tieOut: false });
    return out.sort(function (a, b) { return a.s - b.s; });
  }
  /* ⌫：刪掉游標前面最近的那一顆（結束位置 ≤ c），回傳 { notes, c } */
  function back(notes, c) {
    var best = null;
    notes.forEach(function (n) { if (n.s + n.len <= c + 1e-9 && (!best || n.s > best.s)) best = n; });
    if (!best) return { notes: notes, c: c };
    return { notes: notes.filter(function (n) { return n !== best; }), c: best.s };
  }
  /* 第一個空白的位置（沒有就回傳 null） */
  function firstGap(notes, total) {
    var sorted = notes.slice().sort(function (a, b) { return a.s - b.s; }), u = 0;
    for (var k = 0; k < sorted.length; k++) { if (sorted[k].s > u + 1e-9) return u; u = Math.max(u, sorted[k].s + sorted[k].len); }
    return u < total - 1e-9 ? u : null;
  }

  /* ===== 介面 ===== */
  var CSS = '.kb2-sw{display:inline-flex;border:1px solid #cfc6b3;border-radius:999px;overflow:hidden;flex:none;vertical-align:middle}.kb2-wrap{position:relative;display:inline-flex;flex:none}' +
    '.kb2-sw button{border:0;background:#fff;padding:4px 9px;font-size:12px;font-family:inherit;color:#555;cursor:pointer;white-space:nowrap}' +
    '.kb2-sw button.on{background:#33415c;color:#fff;font-weight:700}' +
    '.kb2-sw .kb2-new{font-size:9px;font-weight:800;color:#d9822b;margin-left:3px;vertical-align:1px}.kb2-sw button.on .kb2-new{color:#ffd29a}' +
    '.kb2-pad,.rhythm-keypad.kb2-pad{display:block!important;grid-template-columns:none!important}.editor-tabs-container{gap:10px;flex-wrap:nowrap}.kb2-row{display:flex;align-items:center;justify-content:center;gap:8px;margin:0 auto 8px;flex-wrap:nowrap}' +
    '.kb2-k{width:64px;height:48px;flex:none;border:1.5px solid #ddd5c4;border-radius:10px;background:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}' +
    '.kb2-k:active{background:#f1ede4}.kb2-k.dis{opacity:.28;pointer-events:none}.kb2-k > div{width:100%;height:100%;overflow:hidden;pointer-events:none}' +
    '.kb2-tip{position:absolute;z-index:60;right:0;top:calc(100% + 9px);width:max-content;max-width:min(260px,80vw);background:#33415c;color:#fff;font-size:13px;line-height:1.5;padding:9px 12px;border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.18);text-align:left;cursor:pointer;white-space:normal}' +
    '.kb2-tip::before{content:"";position:absolute;right:22px;top:-6px;border:6px solid transparent;border-top:0;border-bottom-color:#33415c}' +
    '@media (max-width:480px){.editor-tabs .tab-btn{padding:7px 10px!important;font-size:13px!important;white-space:nowrap}.editor-tabs-container{gap:6px}}' +
    '.kb2-cur{position:absolute;width:3px;border-radius:2px;background:var(--accent,#c0392b);pointer-events:none;z-index:12}';
  function css() { if (document.getElementById('kb2css')) return; var s = document.createElement('style'); s.id = 'kb2css'; s.textContent = CSS; document.head.appendChild(s); }

  /* 切換開關：「鍵盤 1｜鍵盤 2 New!」；tipKey＝第一次出現時的提示泡泡 */
  function mountToggle(host, mode, onChange, tipKey) {
    css();
    var wrap = host.querySelector('.kb2-wrap'), sw;
    if (!wrap) {   // 外層 .kb2-wrap 放提示泡泡（開關本身有圓角裁切，泡泡不能放在裡面）
      wrap = document.createElement('div'); wrap.className = 'kb2-wrap';
      sw = document.createElement('div'); sw.className = 'kb2-sw';
      sw.innerHTML = '<button type="button" data-k="1">鍵盤 1</button><button type="button" data-k="2">鍵盤 2<span class="kb2-new">New!</span></button>';
      wrap.appendChild(sw); host.appendChild(wrap);
      sw.addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (!b) return; hideTip(wrap, tipKey); onChange(+b.dataset.k); });
    }
    sw = wrap.querySelector('.kb2-sw');
    sw.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', +b.dataset.k === mode); });
    var seen = true; try { seen = localStorage.getItem(tipKey) === '1'; } catch (e) {}
    if (!seen && !wrap.querySelector('.kb2-tip') && wrap.offsetParent) {
      var t = document.createElement('div'); t.className = 'kb2-tip';
      t.textContent = '新功能：鍵盤 2，直接點音符時值輸入節奏，可以跳著填，試試看！';
      t.onclick = function (ev) { ev.stopPropagation(); hideTip(wrap, tipKey); };
      wrap.appendChild(t);
      /* 點畫面上任何地方就關掉（點到的按鈕照樣有作用），之後不再出現 */
      setTimeout(function () { document.addEventListener('pointerdown', function () { hideTip(wrap, tipKey); }, { once: true, capture: true }); }, 0);
    }
    return wrap;
  }
  function hideTip(wrap, tipKey) { var t = wrap.querySelector('.kb2-tip'); if (t) t.remove(); try { localStorage.setItem(tipKey, '1'); } catch (e) {} }

  /* 按鈕：d＝16、8、8d、q、qd、h、hd、w、T（三連音）；值＝十六分單位 */
  var DUR = { '16': 1, '8': 2, '8d': 3, 'q': 4, 'qd': 6, 'h': 8, 'hd': 12, 'w': 16 };
  function icon(el, d) {
    var VF = G.Vex.Flow, div = document.createElement('div'); el.appendChild(div);
    var r = new VF.Renderer(div, VF.Renderer.Backends.SVG); r.resize(110, 120); var ctx = r.getContext(); ctx.scale(1.25, 1.25);
    var dot = /d$/.test(d), dur = { '16': '16', '8': '8', '8d': '8', 'q': 'q', 'qd': 'q', 'h': 'h', 'hd': 'h', 'w': 'w', 'T': '8' }[d];
    var st = new VF.Stave(5, 0, 80); st.setConfigForLines([0, 1, 2, 3, 4].map(function () { return { visible: false }; }));
    st.setBegBarType(VF.Barline.type.NONE); st.setEndBarType(VF.Barline.type.NONE); st.setContext(ctx).draw();
    var svg = div.querySelector('svg'), notes;
    if (d === 'T') notes = [0, 1, 2].map(function () { return new VF.StaveNote({ keys: ['b/4'], duration: '8', stem_direction: 1 }); });
    else { var n = new VF.StaveNote({ keys: ['a/4'], duration: dur, stem_direction: 1 }); if (dot) n.addDot(0); notes = [n]; }
    var bm = null, tp = null;
    if (d === 'T') { bm = new VF.Beam(notes); tp = new VF.Tuplet(notes, { num_notes: 3, notes_occupied: 2, bracketed: false, ratioed: false, location: 1 }); }
    var v = new VF.Voice(VF.TIME4_4).setMode(VF.Voice.Mode.SOFT).addTickables(notes); new VF.Formatter().joinVoices([v]).format([v], d === 'T' ? 50 : 20); v.draw(ctx, st);
    if (bm) { bm.setContext(ctx).draw(); tp.setContext(ctx).draw(); }
    var fit = function (tries) {
      var bb = svg.getBBox(); if (!bb.width) { if ((tries || 0) < 40) setTimeout(function () { fit((tries || 0) + 1); }, 100); return; }
      var x0 = bb.x, x1 = bb.x + bb.width, y0 = bb.y, y1 = bb.y + bb.height;
      if (d !== 'T') {   // 左右置中只看符頭、符桿、符尾（附點不算）
        var a = 1e9, b2 = -1e9; svg.querySelectorAll('.vf-notehead, .vf-stem, .vf-flag').forEach(function (e) { var rr = e.getBBox(); if (!rr.width && !rr.height) return; a = Math.min(a, rr.x); b2 = Math.max(b2, rr.x + rr.width); });
        if (b2 > a) { x0 = a; x1 = b2; }
      }
      var H = d === 'T' ? 60 : 52, W = d === 'T' ? 96 : 70, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      svg.setAttribute('viewBox', (cx - W / 2) + ' ' + (cy - H / 2) + ' ' + W + ' ' + H); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.cssText = 'width:100%;height:100%;display:block';
    };
    fit(0);
  }
  /* App：音符 4＋4，三連音單獨一排（複拍子隱藏）；onKey(d) */
  function buildPad(pad, compound, onKey) {
    css(); pad.innerHTML = ''; pad.classList.add('kb2-pad');
    var rows = [['16', '8', '8d', 'q'], ['qd', 'h', 'hd', 'w']]; if (!compound) rows.push(['T']);
    rows.forEach(function (list) {
      var r = document.createElement('div'); r.className = 'kb2-row';
      list.forEach(function (d) {
        var k = document.createElement('button'); k.type = 'button'; k.className = 'kb2-k'; k.dataset.d = d;
        k.title = { '16': '十六分音符', '8': '八分音符', '8d': '附點八分音符', 'q': '四分音符', 'qd': '附點四分音符', 'h': '二分音符', 'hd': '附點二分音符', 'w': '全音符', 'T': '八分音符三連音' }[d];
        k.onclick = function () { onKey(d); };
        r.appendChild(k); icon(k, d);
      });
      pad.appendChild(r);
    });
  }
  /* 依游標位置把放不下的按鈕變灰 */
  function refreshPad(pad, c, info, total, enabled) {
    var U = info.U, barLen = U * info.bpb, barEnd = (Math.floor(c / barLen + 1e-9) + 1) * barLen;
    if (c >= total - 1e-9) barEnd = c;
    pad.querySelectorAll('.kb2-k').forEach(function (k) {
      var d = k.dataset.d, ok;
      if (d === 'T') ok = !info.compound && Math.abs(c / U - Math.round(c / U)) < 1e-9 && c + U <= barEnd + 1e-9;
      else ok = c + DUR[d] <= barEnd + 1e-9;
      k.classList.toggle('dis', !enabled || !ok);
    });
  }

  /* 譜上：每顆音（含灰色空白、未填的拍）一個點選框；游標直線；游標所在的那一拍加框 */
  function overlay(ov, list, cur, total, U, onPick, boxSlot) {
    /* list：[{ note: VexFlow 音, info: pieces[gi] }]（照時間順序，同一個聲部） */
    var xs = list.map(function (o) { var n = o.note, st = n && n.getStave && n.getStave(); if (!st) return null; return { x: typeof n.getAbsoluteX === 'function' ? n.getAbsoluteX() : st.getX() + n.getTickContext().getX(), st: st }; });
    var curX = null, curSt = null;
    list.forEach(function (o, k) {
      var p = xs[k]; if (!p) return;
      var nxt = null; for (var q = k + 1; q < list.length; q++) if (xs[q]) { nxt = xs[q]; break; }
      var x = p.x - 8, w = (nxt && nxt.st === p.st) ? nxt.x - p.x : p.st.getX() + p.st.getWidth() - p.x + 4;
      var y = p.st.getYForLine(0) - 18, h = 86;
      var d = document.createElement('div');
      d.style.cssText = 'position:absolute;left:' + x + 'px;top:' + y + 'px;width:' + Math.max(w, 16) + 'px;height:' + h + 'px;cursor:pointer;pointer-events:auto;z-index:2;border-radius:6px';
      d.onclick = function () { onPick(o.info.own); };
      ov.appendChild(d);
      if (cur >= 0 && curX == null && Math.abs(o.info.s - cur) < 1e-9) { curX = p.x - 7; curSt = p.st; }
    });
    if (cur >= 0 && curX == null && cur >= total - 1e-9) {   // 游標在最後面（cur < 0＝不是目前的聲部，不畫）
      var lastK = -1; for (var z = xs.length - 1; z >= 0; z--) if (xs[z]) { lastK = z; break; }
      if (lastK >= 0) { curSt = xs[lastK].st; curX = curSt.getX() + curSt.getWidth() - 10; }
    }
    if (curX != null && curSt) {
      var ln = document.createElement('div'); ln.className = 'kb2-cur';
      ln.style.left = curX + 'px'; ln.style.top = (curSt.getYForLine(0) - 14) + 'px'; ln.style.height = (curSt.getYForLine(4) - curSt.getYForLine(0) + 28) + 'px';
      ov.appendChild(ln);
    }
    if (boxSlot) boxSlot();
  }


  /* ===== 接到練習頁：A＝頁面提供的存取函式 =====
     A = { voice()（目前聲部，單聲部回 '_'）, get(v) → {seq,tie,pitch}, set(v, seq, tie, pitch),
           info(), padEl(), toggleHost(), rhythmTab()（是否在節奏分頁）, slot(v, idx)（設定拍子框）,
           update(), enabled()（出考卷先不用）, hasPlayed(), storeKey, tipKey } */
  function mixin(mod, A) {
    var st = { gray: {}, cur: {}, q: null };
    var mode = 1; try { mode = localStorage.getItem(A.storeKey) === '2' ? 2 : 1; } catch (e) {}
    mod.kbState = st;
    mod.kbOn = function () { return mode === 2 && A.enabled(); };
    mod.kbMode = function () { return mode; };
    function U() { return A.info().U; }
    function total() { var i = A.info(); return i.U * i.beats; }
    mod.kbGray = function (v) { return st.gray[v] || (st.gray[v] = []); };
    mod.kbCur = function (v) { return st.cur[v] == null ? 0 : st.cur[v]; };
    mod.kbPM = function (v) { var d = A.get(v); return pieceMap(d.seq, d.tie, mod.kbGray(v), A.info()); };
    /* 換題：清掉灰色與游標 */
    mod.kbNewQ = function (qRef) { if (st.q === qRef) return; st.q = qRef; st.gray = {}; st.cur = {}; };
    /* 鍵盤 1 改了某些拍：那些拍裡的灰色空白拿掉（照鍵盤 1 的節奏） */
    mod.kbSeqChanged = function (v, oldSeq, newSeq) {
      var g = st.gray[v]; if (!g || !g.length || !oldSeq) return;
      var u = U(), bad = [];
      for (var i = 0; i < newSeq.length; i++) if (oldSeq[i] !== newSeq[i]) bad.push(i);
      if (!bad.length) return;
      st.gray[v] = g.filter(function (r) { return !bad.some(function (i) { return r[0] < (i + 1) * u - 1e-9 && r[1] > i * u + 1e-9; }); });
    };
    /* 鍵盤 1 在第 a～b-1 拍填了節奏型：這幾拍的灰色空白拿掉（填一樣的節奏型時節奏陣列沒變，要另外清） */
    mod.kbClearBeats = function (v, a, b) {
      var g = st.gray[v]; if (!g || !g.length) return; var u = U();
      st.gray[v] = g.filter(function (r) { return r[1] <= a * u + 1e-9 || r[0] >= b * u - 1e-9; });
    };
    function apply(v, fn) {
      var d = A.get(v), info = A.info();
      var notes = toTL(d.seq, d.tie, d.pitch, mod.kbGray(v), info);
      var nn = fn(notes); if (!nn) return;
      var r = fromTL(nn, info);
      st.gray[v] = r.gray;
      A.set(v, r.seq, r.tie, r.pitch);
      var c = mod.kbCur(v); A.slot(v, Math.min(info.beats - 1, Math.floor(c / info.U + 1e-9)));
      A.update();
    }
    mod.kbKey = function (d) {
      if (!A.hasPlayed()) return;
      var v = A.voice(), c = mod.kbCur(v), info = A.info(), len = d === 'T' ? info.U : DUR[d];
      var barLen = info.U * info.bpb, barEnd = (Math.floor(c / barLen + 1e-9) + 1) * barLen;
      if (c >= total() - 1e-9 || c + len > barEnd + 1e-9) return;   // 不能跨小節（按鈕灰掉之外再擋一次）
      if (d === 'T' && (info.compound || Math.abs(c / info.U - Math.round(c / info.U)) > 1e-9)) return;   // 三連音只能從拍頭、單拍子
      apply(v, function (notes) { st.cur[v] = Math.min(total(), c + len); return d === 'T' ? writeTrip(notes, c, info.U) : write(notes, c, len); });
    };
    mod.kbBack = function () {
      if (!A.hasPlayed()) return;
      var v = A.voice();
      apply(v, function (notes) { var r = back(notes, mod.kbCur(v)); if (r.notes === notes) return null; st.cur[v] = r.c; return r.notes; });
    };
    /* 鍵盤 2 的連結線：把游標前面那顆音和游標後面那顆音合併成一顆（拍子裡、跨拍、跨小節都可以；三連音不行），
       合併後照最佳記譜自動顯示（例如複拍子 4~1）。游標移到合併後的音尾巴 */
    function tiePair(notes, c) {
      var a = null, b = null;
      notes.forEach(function (n) { if (Math.abs(n.s + n.len - c) < 1e-9) a = n; if (Math.abs(n.s - c) < 1e-9) b = n; });
      if (!a || !b) return null;
      if ((a.trip && a.tieOut) || (b.trip && b.tieIn)) return null;   // 已經連起來了
      return [a, b];
    }
    mod.kbCanTie = function () {
      if (!A.hasPlayed()) return false;
      var v = A.voice(), d = A.get(v), notes = toTL(d.seq, d.tie, d.pitch, mod.kbGray(v), A.info());
      return !!tiePair(notes, mod.kbCur(v));
    };
    mod.kbTie = function () {
      if (!A.hasPlayed()) return;
      var v = A.voice(), c = mod.kbCur(v);
      apply(v, function (notes) {
        var pr = tiePair(notes, c); if (!pr) return null;
        if (pr[0].trip || pr[1].trip) {   // 三連音：不合併，只在拍界加連結線
          if (pr[0].trip) pr[0].tieOut = true; if (pr[1].trip) pr[1].tieIn = true;
          st.cur[v] = pr[1].s + pr[1].len; return notes.slice();
        }
        var m = { s: pr[0].s, len: pr[0].len + pr[1].len, p: pr[0].p };
        st.cur[v] = m.s + m.len;
        return notes.filter(function (n) { return n !== pr[0] && n !== pr[1]; }).concat([m]).sort(function (x, y) { return x.s - y.s; });
      });
    };
    mod.kbPick = function (u) {
      var v = A.voice(); st.cur[v] = u; A.slot(v, Math.min(A.info().beats - 1, Math.floor(u / U() + 1e-9))); A.update();
    };
    /* 這個聲部有灰色空白的拍（提交時算沒填） */
    mod.kbGrayBeats = function (v) {
      var u = U(), out = {}; (st.gray[v] || []).forEach(function (r) { for (var i = Math.floor(r[0] / u + 1e-9); i * u < r[1] - 1e-9; i++) out[i] = 1; });
      return Object.keys(out).map(Number);
    };
    /* 提交前：有灰色空白的拍整拍改成沒填（含跨拍節奏型的延續格） */
    mod.kbCommit = function (v) {
      var beats = mod.kbGrayBeats(v); if (!beats.length) return false;
      var d = A.get(v), seq = d.seq.slice(), tie = d.tie.slice(), CONT = A.info().CONT;
      beats.forEach(function (i) {
        var a = i; while (a > 0 && seq[a] === CONT) a--;
        var b = a + 1; while (b < seq.length && seq[b] === CONT) b++;
        for (var k = a; k < b; k++) { seq[k] = 'placeholder'; tie[k] = false; } if (a > 0) tie[a - 1] = false;
      });
      st.gray[v] = [];
      A.set(v, seq, tie, null);
      return true;
    };
    mod.kbSet = function (m) {
      mode = m; try { localStorage.setItem(A.storeKey, String(m)); } catch (e) {}
      if (m === 2) {   // 從第一個還沒填的位置開始
        var v = A.voice(), d = A.get(v), notes = toTL(d.seq, d.tie, d.pitch, mod.kbGray(v), A.info()), g = firstGap(notes, total());
        st.cur[v] = g != null ? g : Math.min(total(), mod.kbCur(v));
      }
      if (mod.renderKeypad) mod.renderKeypad();
      A.update();
    };
    /* 每次畫面更新：開關、按鈕灰掉 */
    mod.kbRefresh = function () {
      var host = A.toggleHost(); if (!host) return;
      if (!A.enabled()) { var o = host.querySelector('.kb2-wrap'); if (o) o.style.display = 'none'; return; }
      var sw = mountToggle(host, mode, function (m) { mod.kbSet(m); }, A.tipKey);
      sw.style.display = A.rhythmTab() ? '' : 'none';
      if (mod.kbOn()) refreshPad(A.padEl(), mod.kbCur(A.voice()), A.info(), total(), A.hasPlayed());
    };
    mod.kbBuildPad = function () { buildPad(A.padEl(), A.info().compound, function (d) { mod.kbKey(d); }); };
  }

  G.KB2 = { toTL: toTL, fromTL: fromTL, pieceMap: pieceMap, write: write, writeTrip: writeTrip, back: back, firstGap: firstGap, DUR: DUR,
            mixin: mixin, mountToggle: mountToggle, buildPad: buildPad, refreshPad: refreshPad, overlay: overlay, css: css };
})(window);
