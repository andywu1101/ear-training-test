/* 鍵盤 2（時值鍵盤）共用程式 —— v.117（作者 2026-12-30）
   節奏、單旋律、兩聲部三頁共用（App 作答與音聽出考卷的編輯譜例、空白題目）。
   作法：把一個聲部的節奏（一格一拍的節奏型 seq＋拍界連結線 tie＋每顆音的音高 pitch）轉成「時間軸」
   （以十六分音符為 1 單位：單拍子一拍 4、複拍子一拍 6），在時間軸上覆蓋寫入／刪除，再轉回最佳記譜的 seq。
   - 時間軸只有音（含三連音整拍一組），沒有音的地方＝空白。
   - 轉回 seq：整拍空白＝'placeholder'；一拍裡部分空白時，空白的部分用「灰色佔位音」補齊（記在 gray），提交時這些拍算沒填。
   - 跨拍的音：拼得出兩拍以上的節奏型（二分、附點二分、全音符、附點四分＋八分、八分＋附點四分）就照原樣，拼不出來就拆成連結線。
   - 一拍裡面的所有時值組合現有節奏型都表示得出來（單拍子 8 種、複拍子 32 種）。
   第二階段（v117.5，音聽出考卷）：
   - 連結線（v.118）：作答者自己連的音各自保留、照寫的樣子記譜（拍內寫成 '2~1-1'、'6~2'）；只有跨拍自動拆開的長音算同一顆。
   - 休止符：時間軸上的 { s, len, rest:true }。相鄰的休止符記譜時合在一起，每拍各自寫（不用連結線）；單拍子整段兩拍以上照二分、附點二分、全休止（全休止只有 4/4 第 1 拍）。
     有休止符的拍用 'r2-2' 這種寫法（每顆音符、休止符都只能是單一時值；放不下就不寫入）。
   - 弱起：'void'（整拍空）與 '_2-2' 這種不完整拍的空的部分＝voids，游標不能進去、不能寫入，轉回時照原樣保留。 */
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
  /* 連結線（v.118）：作答者自己連的兩顆音各自保留（前一顆 tieOut、後一顆 tieIn），照寫的樣子記譜；
     程式自動拆開的長音（例如後半拍的四分音符）仍是同一顆，拆開的位置記在 auto（單位位置）。
     fixTies：前後兩顆相鄰、都不是休止符、兩邊旗標都有，連結線才成立 */
  function fixTies(notes) {
    var s = notes.slice().sort(function (a, b) { return a.s - b.s; });
    for (var k = 0; k < s.length; k++) {
      var a = s[k - 1], n = s[k], ok = !!(a && a.tieOut && n.tieIn && !a.rest && !n.rest && Math.abs(a.s + a.len - n.s) < 1e-9);
      if (a) a.tieOut = ok; n.tieIn = ok;
    }
    if (s.length) s[s.length - 1].tieOut = false;
    return s;
  }
  function inAuto(auto, u) { return (auto || []).some(function (x) { return Math.abs(x - u) < 1e-9; }); }
  function inGray(gray, s, e) { return (gray || []).some(function (r) { return s >= r[0] - 1e-9 && e <= r[1] + 1e-9; }); }

  /* 依時間順序走過 seq 的每個符號：cb({ k:'note'|'rest'|'ph'|'trip', s, len, gi, j, tied }) */
  function walk(seq, tie, info, cb) {
    var gi = 0, U = info.U, CONT = info.CONT;
    for (var i = 0; i < seq.length; i++) {
      var id = seq[i];
      if (id === CONT) continue;
      var b = id && info.ALL[id];
      if (b && b.isVoid) continue;
      if (!id || id === 'placeholder' || !b) { cb({ k: 'ph', s: i * U, len: U, gi: gi, i: i }); gi += 1; continue; }
      var L = b.lengths, TN = b.tieNext || [];
      if (b.isTuplet) { cb({ k: 'trip', s: i * U, len: U, gi: gi, i: i, tieIn: !!(i > 0 && tie[i - 1]), tieOut: !!tie[i] }); gi += L.length; continue; }
      var p = i * U + (b.lead || 0);
      if (b.syms) {   // 有休止符的拍
        var j = 0;
        b.syms.forEach(function (sy, q) {
          if (sy.rest) cb({ k: 'rest', s: p, len: sy.len, i: i });
          else { cb({ k: 'note', s: p, len: sy.len, gi: gi + j, i: i, tied: q === 0 ? !!(i > 0 && tie[i - 1]) : (j > 0 && !!TN[j - 1]) }); j++; }
          p += sy.len;
        });
        gi += L.length; continue;
      }
      for (var j2 = 0; j2 < L.length; j2++) {
        cb({ k: 'note', s: p, len: L[j2], gi: gi + j2, i: i, tied: j2 === 0 ? !!(i > 0 && tie[i - 1]) && !b.lead : !!TN[j2 - 1] });
        p += L[j2];
      }
      gi += L.length;
    }
  }
  /* 弱起的空的部分（游標不能進去）：[[s, e], …] */
  function voidsOf(seq, info) {
    var U = info.U, out = [];
    for (var i = 0; i < seq.length; i++) {
      var b = seq[i] && info.ALL[seq[i]]; if (!b) continue;
      if (b.isVoid) out.push([i * U, (i + 1) * U]);
      else if (b.partial) { if (b.lead) out.push([i * U, i * U + b.lead]); if (b.trail) out.push([(i + 1) * U - b.trail, (i + 1) * U]); }
    }
    return mergeRanges(out);
  }
  /* seq/tie/pitch → 時間軸 notes：[{ s, len, p }]、休止符 { s, len, rest:true }、三連音 { s, len:U, trip:[p,p,p], tieIn, tieOut } */
  function toTL(seq, tie, pitch, gray, info, auto) {
    var notes = [];
    walk(seq, tie, info, function (o) {
      if (o.k === 'ph') return;
      if (o.k === 'trip') { notes.push({ s: o.s, len: o.len, trip: [pitch[o.gi], pitch[o.gi + 1], pitch[o.gi + 2]], tieIn: o.tieIn, tieOut: o.tieOut }); return; }
      if (o.k === 'rest') { notes.push({ s: o.s, len: o.len, rest: true }); return; }
      if (inGray(gray, o.s, o.s + o.len)) return;
      var last = notes[notes.length - 1];
      if (o.tied && inAuto(auto, o.s) && last && !last.trip && !last.rest && Math.abs(last.s + last.len - o.s) < 1e-9) last.len += o.len;
      else notes.push({ s: o.s, len: o.len, p: pitch[o.gi] || null, tieIn: !!o.tied, tieOut: false });
    });
    notes.forEach(function (n, k) { if (n.tieIn && k) notes[k - 1].tieOut = true; });
    return fixTies(notes);
  }

  /* 時間軸 → { seq, tie, pitch, gray, pieces }；pieces[gi]＝{ s, len, own（點這顆時游標要去的位置）, gap, ph }。
     voids＝弱起的空的部分（照原樣保留）。記不出來（例如有休止符的拍裡出現 5 個十六分長的音）回傳 null */
  function fromTL(notes, info, voids) {
    var U = info.U, T = info.beats, bpb = info.bpb, CONT = info.CONT, tab = compTable(info);
    var seq = new Array(T), tie = new Array(T).fill(false), pitch = [], gray = [], pieces = [];
    var sorted = fixTies(notes);
    voids = voids || [];
    var DRAW = info.compound ? { 1: 1, 2: 1, 3: 1, 4: 1, 6: 1 } : { 1: 1, 2: 1, 3: 1, 4: 1 };
    function noteAt(u) { for (var k = 0; k < sorted.length; k++) { var n = sorted[k]; if (n.s <= u + 1e-9 && n.s + n.len > u + 1e-9) return n; } return null; }
    function startsAt(u) { for (var k = 0; k < sorted.length; k++) if (Math.abs(sorted[k].s - u) < 1e-9) return sorted[k]; return null; }
    function voidIn(lo, hi) { return voids.some(function (r) { return r[0] < hi - 1e-9 && r[1] > lo + 1e-9; }); }
    function voidLen(lo, hi) { var t = 0; voids.forEach(function (r) { t += Math.max(0, Math.min(hi, r[1]) - Math.max(lo, r[0])); }); return t; }
    function dp(n) { return (n && n.p) ? n.p : info.defPitch(); }
    /* [lo, hi) 裡的片段：音（含連過來、連出去的部分）、休止（相鄰的合在一起）與空白；遇到三連音回傳 null */
    function segsIn(lo, hi) {
      var out = [], u = lo;
      while (u < hi - 1e-9) {
        var n = noteAt(u);
        if (n && n.trip) return null;
        if (n && n.rest) {
          var e = n.s + n.len, m;
          while (e < hi - 1e-9 && (m = startsAt(e)) && m.rest) e = m.s + m.len;
          e = Math.min(e, hi); out.push({ len: e - u, rest: true, own: u }); u = e; continue;
        }
        if (n) { var end = Math.min(n.s + n.len, hi); out.push({ len: end - u, n: n, own: n.s }); u = end; }
        else {
          var nx = hi; sorted.forEach(function (q) { if (q.s > u + 1e-9 && q.s < nx) nx = q.s; });
          out.push({ len: nx - u, gap: true, own: u }); u = nx;
        }
      }
      return out;
    }
    function ph(i, b0) { seq[i] = 'placeholder'; pieces.push({ s: b0, len: U, own: b0, ph: true }); pitch.push(info.defPitch()); }
    /* 休止符拆成畫得出來的時值（5＝拍頭 4+1、其他 1+4） */
    function restToks(len, off) { if (DRAW[len]) return ['r' + len]; if (len === 5) return off === 0 ? ['r4', 'r1'] : ['r1', 'r4']; return null; }
    function grayToks(len) { var out = []; while (len > 0) { var t = len >= 4 ? 4 : (len >= 2 ? 2 : 1); if (info.compound && len === 6) t = 6; out.push(t); len -= t; } return out; }
    for (var i = 0; i < T; ) {
      var b0 = i * U, barEnd = (Math.floor(i / bpb) + 1) * bpb, e0 = b0 + U;
      /* 弱起：整拍空 */
      if (voidLen(b0, e0) >= U - 1e-9) { seq[i] = 'void'; i++; continue; }
      var first = startsAt(b0);
      /* 三連音（整拍） */
      if (first && first.trip && !voidIn(b0, e0)) {
        seq[i] = '3tuplet';
        first.trip.forEach(function (p, k) { pieces.push({ s: b0 + k * U / 3, len: U / 3, own: b0, trip: true }); pitch.push(p || info.defPitch()); });
        if (first.tieIn && i > 0) tie[i - 1] = true;
        if (first.tieOut) tie[i] = true;
        i++; continue;
      }
      /* 兩拍以上的節奏型（單拍子）：看這幾拍裡的片段（連過來、連出去的音也算，連結線照記） */
      if (!info.compound) {
        var done = false;
        for (var k = 4; k >= 2 && !done; k--) {
          if (i + k > barEnd || voidIn(b0, b0 + k * U)) continue;
          var sg = segsIn(b0, b0 + k * U);
          if (!sg || sg.length !== 1 || sg[0].gap) continue;
          if (sg[0].rest) {   // 二分、附點二分、全休止（全休止只有 4/4 第 1 拍）
            var rid = { 2: 'r8', 3: 'r12', 4: 'r16' }[k];
            if (!info.rests || !info.multiOK(rid, i, bpb) || (k === 4 && !(bpb === 4 && i % bpb === 0))) continue;
            seq[i] = rid; for (var q0 = 1; q0 < k; q0++) seq[i + q0] = CONT;
            i += k; done = true; continue;
          }
          var mid = { 2: '8', 3: '12', 4: '16' }[k];
          if (!info.ALL[mid] || !info.multiOK(mid, i, bpb)) continue;
          seq[i] = mid; for (var q = 1; q < k; q++) seq[i + q] = CONT;
          pieces.push({ s: b0, len: k * U, own: sg[0].own }); pitch.push(dp(sg[0].n));
          if (sg[0].n.s + sg[0].n.len > b0 + k * U + 1e-9) tie[i + k - 1] = true;
          i += k; done = true;
        }
        if (done) continue;
        if (i + 2 <= barEnd && !voidIn(b0, b0 + 2 * U)) {
          var sg2 = segsIn(b0, b0 + 2 * U);
          if (sg2 && sg2.length === 2 && sg2[0].n && sg2[1].n && ((sg2[0].len === 6 && sg2[1].len === 2) || (sg2[0].len === 2 && sg2[1].len === 6))) {
            var id2 = (sg2[0].len === 6 ? '6-2' : '2-6').replace('-', sg2[1].n.tieIn ? '~' : '-');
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
      /* 一拍：音、休止與空白的組合（弱起的不完整拍：前後空的部分照原樣） */
      var lead = 0, trail = 0;
      voids.forEach(function (r) {
        if (r[0] <= b0 + 1e-9 && r[1] > b0 + 1e-9) lead = Math.min(U, r[1] - b0);
        else if (r[0] > b0 + 1e-9 && r[0] < e0 - 1e-9 && r[1] >= e0 - 1e-9) trail = e0 - r[0];
      });
      var lo = b0 + lead, hi = e0 - trail;
      var segs = segsIn(lo, hi) || [{ len: hi - lo, gap: true, own: lo }];
      var partial = lead > 0 || trail > 0, hasRest = segs.some(function (x) { return x.rest; });
      if (!partial && segs.every(function (x) { return x.gap; })) { ph(i, b0); i++; continue; }
      var lastSeg = segs[segs.length - 1];
      if (!partial && !hasRest) {
        var key = segs.map(function (x) { return x.len; }).join(','), id = tab[key];
        if (!id) return null;
        var gs = groupsOf(id), pu = b0;
        if (segs.some(function (x, k) { return k && x.n && x.n.tieIn; })) {   // 自己連的拍內連結線（沒有的話照原本的節奏型）
          id = gs.map(function (g, k) { return (k ? (segs[k].n && segs[k].n.tieIn ? '~' : '-') : '') + g.join('~'); }).join('');
          if (!info.ALL[id]) return null;
        }
        seq[i] = id;
        segs.forEach(function (sg, k) {
          gs[k].forEach(function (L) {
            pieces.push({ s: pu, len: L, own: sg.own, gap: !!sg.gap });
            pitch.push(sg.gap ? info.defPitch() : dp(sg.n));
            if (sg.gap) gray.push([pu, pu + L]);
            pu += L;
          });
        });
      } else {
        /* 有休止符或不完整拍：每個符號只能是單一時值 */
        var toks = [], pos = lo;
        if (lead) toks.push('_' + lead);
        for (var z = 0; z < segs.length; z++) {
          var sgz = segs[z];
          if (sgz.rest) { var rt = restToks(sgz.len, pos - b0); if (!rt) return null; toks = toks.concat(rt); }
          else if (sgz.gap) {
            grayToks(sgz.len).forEach(function (L) { toks.push(String(L)); pieces.push({ s: pos, len: L, own: sgz.own, gap: true }); pitch.push(info.defPitch()); gray.push([pos, pos + L]); pos += L; });
            continue;
          } else {
            if (!DRAW[sgz.len]) return null;
            toks.push((z && sgz.n.tieIn ? '~' : '') + sgz.len); pieces.push({ s: pos, len: sgz.len, own: sgz.own }); pitch.push(dp(sgz.n));
          }
          pos += sgz.len;
        }
        if (trail) toks.push('_' + trail);
        var pid = toks.join('-').replace(/-~/g, '~');
        if (!info.ALL[pid]) return null;
        seq[i] = pid;
      }
      if (!trail && lastSeg.n && lastSeg.n.s + lastSeg.n.len > e0 + 1e-9) tie[i] = true;
      i++;
    }
    sorted.forEach(function (n) { var b = n.s / U; if (n.tieIn && Math.abs(b - Math.round(b)) < 1e-9 && b > 0.5) tie[Math.round(b) - 1] = true; });   // 自己連的跨拍連結線
    var auto = pieces.filter(function (x) { return !x.gap && !x.ph && !x.trip && x.s > x.own + 1e-9; }).map(function (x) { return x.s; });
    return { seq: seq, tie: tie, pitch: pitch, gray: mergeRanges(gray), pieces: pieces, auto: auto };
  }
  function mergeRanges(r) {
    r.sort(function (a, b) { return a[0] - b[0]; }); var out = [];
    r.forEach(function (x) { var l = out[out.length - 1]; if (l && Math.abs(l[1] - x[0]) < 1e-9) l[1] = x[1]; else out.push([x[0], x[1]]); });
    return out;
  }

  /* 不重排記譜，直接照目前的 seq 算每顆音（含未填的拍、灰色空白）的位置：pieces[gi]＝{ s, len, own, gap, ph }（休止符不在裡面，見 restList） */
  function pieceMap(seq, tie, gray, info, auto) {
    var out = [], lastOwn = null;
    walk(seq, tie, info, function (o) {
      if (o.k === 'ph') { out.push({ s: o.s, len: o.len, own: o.s, ph: true }); lastOwn = null; return; }
      if (o.k === 'trip') { for (var t = 0; t < 3; t++) out.push({ s: o.s + t * o.len / 3, len: o.len / 3, own: o.s, trip: true }); lastOwn = null; return; }
      if (o.k === 'rest') { lastOwn = null; return; }
      var g = null; (gray || []).forEach(function (r) { if (o.s >= r[0] - 1e-9 && o.s + o.len <= r[1] + 1e-9) g = r; });
      var own = g ? g[0] : ((o.tied && lastOwn != null && inAuto(auto, o.s)) ? lastOwn : o.s);
      out.push({ s: o.s, len: o.len, own: own, gap: !!g });
      lastOwn = g ? null : own;
    });
    return out;
  }
  /* 休止符的位置（照時間順序；畫譜時跟休止符的 VexFlow 音一一對應，給點選框用） */
  function restList(seq, tie, info) {
    var out = []; walk(seq, tie, info, function (o) { if (o.k === 'rest') out.push({ s: o.s, len: o.len, own: o.s, rest: true }); }); return out;
  }

  /* 從 c 覆蓋寫入長度 d 的音（不能跨小節，由呼叫端先檢查）；蓋到的音：前段保留、後段變空白；三連音整組拿掉 */
  function write(notes, c, d, rest) {
    var e = c + d, out = [];
    notes.forEach(function (n) {
      var ns = n.s, ne = n.s + n.len;
      if (ne <= c + 1e-9 || ns >= e - 1e-9) { out.push(n); return; }
      if (n.trip) return;
      if (ns < c - 1e-9) out.push(n.rest ? { s: ns, len: c - ns, rest: true } : { s: ns, len: c - ns, p: n.p, tieIn: n.tieIn });
    });
    out.push(rest ? { s: c, len: d, rest: true } : { s: c, len: d, p: null });
    return out.sort(function (a, b) { return a.s - b.s; });
  }
  function writeTrip(notes, c, U) {
    var e = c + U, out = [];
    notes.forEach(function (n) {
      var ns = n.s, ne = n.s + n.len;
      if (ne <= c + 1e-9 || ns >= e - 1e-9) { out.push(n); return; }
      if (!n.trip && ns < c - 1e-9) out.push(n.rest ? { s: ns, len: c - ns, rest: true } : { s: ns, len: c - ns, p: n.p, tieIn: n.tieIn });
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
  function firstGap(notes, total, voids) {
    var sorted = notes.concat((voids || []).map(function (r) { return { s: r[0], len: r[1] - r[0] }; })).sort(function (a, b) { return a.s - b.s; }), u = 0;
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
    '.kb2-cur{position:absolute;width:3px;border-radius:2px;background:var(--accent,#c0392b);pointer-events:none;z-index:12}' +
    /* 出考卷（v117.5）：休止符兩排；手機版連結線、退格放在鍵盤最後一排；編輯列一行；譜例區最高約畫面 35% */
    '.kb2-rgap{height:6px}.kb2-acts{display:none}.kb2-act{width:136px;height:48px;flex:none;border:1.5px solid #ddd5c4;border-radius:10px;background:#fff;font-size:15px;font-family:inherit;color:#33415c;cursor:pointer}.kb2-act:disabled{opacity:.35}' +
    'body.maker-editing:not(.maker-floatkeys) .kb2-acts{display:flex}' +
    'body.maker-editing:not(.maker-floatkeys).kb2-on .unified-action-row:has([id$=-tieBtn]){display:none!important}' +
    '.mk-lm{display:none}body.kb2-on #mkUnitRow{display:none!important}' +
    'body.maker-editing:not(.maker-floatkeys) #mkEditBar{flex-wrap:wrap;gap:6px;padding:6px}body.maker-editing:not(.maker-floatkeys) .mk-edit-title{display:none}' +
    'body.maker-editing:not(.maker-floatkeys) #mkEditMsg{order:9;flex:1 1 100%;min-width:0}body.maker-editing:not(.maker-floatkeys) #mkEditMsg:empty{display:none}' +
    'body.maker-editing:not(.maker-floatkeys) #mkEditBar > button{flex:1 1 0;min-width:0;padding:8px 2px;white-space:nowrap;margin:0}' +
    'body.maker-editing:not(.maker-floatkeys) .mk-ld{display:none}body.maker-editing:not(.maker-floatkeys) .mk-lm{display:inline}' +
    'body.maker-editing:not(.maker-floatkeys) #staffContainerOuter{max-height:var(--mk-sh,35vh)!important}' +
    'body.maker-editing:not(.maker-floatkeys) .kb2-k,body.maker-editing:not(.maker-floatkeys) .kb2-act{height:44px}body.maker-editing:not(.maker-floatkeys) .kb2-row{margin-bottom:6px}body.maker-editing:not(.maker-floatkeys) .kb2-rgap{height:4px}' +
    'body.maker-editing:not(.maker-floatkeys).kb2-on .practice-bottom-scroll{padding-top:8px!important;padding-bottom:8px!important}';
  function css() { if (document.getElementById('kb2css')) return; var s = document.createElement('style'); s.id = 'kb2css'; s.textContent = CSS; document.head.appendChild(s); }

  /* 切換開關：「鍵盤 1｜鍵盤 2 New!」；tipKey＝第一次出現時的提示泡泡 */
  function mountToggle(host, mode, onChange, tipKey, tipText) {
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
      t.textContent = tipText || '新功能：鍵盤 2，直接點音符時值輸入節奏，可以跳著填，試試看！';
      t.onclick = function (ev) { ev.stopPropagation(); hideTip(wrap, tipKey); };
      wrap.appendChild(t);
      /* 點畫面上任何地方就關掉（點到的按鈕照樣有作用），之後不再出現 */
      setTimeout(function () {   // 出考卷電腦版的浮動鍵盤是「鏡像」，點下去只會在練習頁觸發 click，所以 click 也算
        var h = function () { hideTip(wrap, tipKey); document.removeEventListener('pointerdown', h, true); document.removeEventListener('click', h, true); };
        document.addEventListener('pointerdown', h, true); document.addEventListener('click', h, true);
      }, 0);
    }
    return wrap;
  }
  function hideTip(wrap, tipKey) { var t = wrap.querySelector('.kb2-tip'); if (t) t.remove(); try { localStorage.setItem(tipKey, '1'); } catch (e) {} }

  /* 按鈕：d＝16、8、8d、q、qd、h、hd、w、T（三連音）；值＝十六分單位 */
  var DUR = { '16': 1, '8': 2, '8d': 3, 'q': 4, 'qd': 6, 'h': 8, 'hd': 12, 'w': 16 };
  /* 休止符按鈕：'R16'、'R8'…（出考卷） */
  function durOf(d) { return d === 'T' ? 0 : DUR[d.charAt(0) === 'R' ? d.slice(1) : d]; }
  function icon(el, d) {
    var VF = G.Vex.Flow, div = document.createElement('div'); el.appendChild(div);
    var r = new VF.Renderer(div, VF.Renderer.Backends.SVG); r.resize(110, 120); var ctx = r.getContext(); ctx.scale(1.25, 1.25);
    var rest = d.charAt(0) === 'R', dd = rest ? d.slice(1) : d;
    var dot = /d$/.test(dd), dur = { '16': '16', '8': '8', '8d': '8', 'q': 'q', 'qd': 'q', 'h': 'h', 'hd': 'h', 'w': 'w', 'T': '8' }[dd];
    var st = new VF.Stave(5, 0, 80); st.setConfigForLines([0, 1, 2, 3, 4].map(function () { return { visible: false }; }));
    st.setBegBarType(VF.Barline.type.NONE); st.setEndBarType(VF.Barline.type.NONE); st.setContext(ctx).draw();
    var svg = div.querySelector('svg'), notes;
    if (d === 'T') notes = [0, 1, 2].map(function () { return new VF.StaveNote({ keys: ['b/4'], duration: '8', stem_direction: 1 }); });
    else if (rest) { var rn = new VF.StaveNote({ keys: [dd === 'w' ? 'd/5' : 'b/4'], duration: dur + 'r' }); if (dot) rn.addDot(0); notes = [rn]; }
    else { var n = new VF.StaveNote({ keys: ['a/4'], duration: dur, stem_direction: 1 }); if (dot) n.addDot(0); notes = [n]; }
    var bm = null, tp = null;
    if (d === 'T') { bm = new VF.Beam(notes); tp = new VF.Tuplet(notes, { num_notes: 3, notes_occupied: 2, bracketed: false, ratioed: false, location: 1 }); }
    var v = new VF.Voice(VF.TIME4_4).setMode(VF.Voice.Mode.SOFT).addTickables(notes); new VF.Formatter().joinVoices([v]).format([v], d === 'T' ? 50 : 20); v.draw(ctx, st);
    if (bm) { bm.setContext(ctx).draw(); tp.setContext(ctx).draw(); }
    if (rest && (dd === 'w' || dd === 'h' || dd === 'hd')) {   // 全休止、二分、附點二分休止：留一條短線
      var lx = notes[0].getAbsoluteX(), ly = st.getYForLine(dd === 'w' ? 1 : 2);
      ctx.fillRect(lx - 4, ly - 0.6, 20, 1.2);
    }
    var fit = function (tries) {
      var bb = svg.getBBox(); if (!bb.width) { if ((tries || 0) < 40) setTimeout(function () { fit((tries || 0) + 1); }, 100); return; }
      var x0 = bb.x, x1 = bb.x + bb.width, y0 = bb.y, y1 = bb.y + bb.height;
      if (d !== 'T') {   // 左右置中只看符頭、符桿、符尾（附點不算）
        var a = 1e9, b2 = -1e9; svg.querySelectorAll(rest ? '.vf-notehead, rect' : '.vf-notehead, .vf-stem, .vf-flag').forEach(function (e) { var rr = e.getBBox(); if (!rr.width && !rr.height) return; a = Math.min(a, rr.x); b2 = Math.max(b2, rr.x + rr.width); });
        if (b2 > a) { x0 = a; x1 = b2; }
      }
      var H = d === 'T' ? 60 : 52, W = d === 'T' ? 96 : 70, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      svg.setAttribute('viewBox', (cx - W / 2) + ' ' + (cy - H / 2) + ' ' + W + ' ' + H); svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.cssText = 'width:100%;height:100%;display:block';
    };
    fit(0);
  }
  var TITLES = { '16': '十六分音符', '8': '八分音符', '8d': '附點八分音符', 'q': '四分音符', 'qd': '附點四分音符', 'h': '二分音符', 'hd': '附點二分音符', 'w': '全音符', 'T': '八分音符三連音',
    'R16': '十六分休止符', 'R8': '八分休止符', 'R8d': '附點八分休止符', 'Rq': '四分休止符', 'Rqd': '附點四分休止符', 'Rh': '二分休止符', 'Rhd': '附點二分休止符', 'Rw': '全休止符' };
  /* App：音符 4＋4，三連音單獨一排（複拍子隱藏）；onKey(d)。
     出考卷（opt.rests）：音符第一排 4 顆、第二排 4 顆＋三連音；休止符兩排各 4 顆；opt.acts＝手機版最後一排的連結線、退格 */
  function buildPad(pad, compound, onKey, opt) {
    css(); pad.innerHTML = ''; pad.classList.add('kb2-pad'); opt = opt || {};
    var rows = opt.rests ? [['16', '8', '8d', 'q'], ['qd', 'h', 'hd', 'w'].concat(compound ? [] : ['T']), null, ['R16', 'R8', 'R8d', 'Rq'], ['Rqd', 'Rh', 'Rhd', 'Rw']]
                         : [['16', '8', '8d', 'q'], ['qd', 'h', 'hd', 'w']];
    if (!opt.rests && !compound) rows.push(['T']);
    rows.forEach(function (list) {
      var r = document.createElement('div');
      if (!list) { r.className = 'kb2-rgap'; pad.appendChild(r); return; }
      r.className = 'kb2-row';
      list.forEach(function (d) {
        var k = document.createElement('button'); k.type = 'button'; k.className = 'kb2-k'; k.dataset.d = d;
        k.title = TITLES[d];
        k.onclick = function () { onKey(d); };
        r.appendChild(k); icon(k, d);
      });
      pad.appendChild(r);
    });
    if (opt.acts) {
      var ra = document.createElement('div'); ra.className = 'kb2-row kb2-acts';
      [['tie', '⌒ 連結線'], ['back', '⌫ 退格']].forEach(function (x) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'kb2-act'; b.dataset.a = x[0]; b.textContent = x[1];
        b.onclick = function () { var t = opt.acts(x[0]); if (t && !t.disabled) t.click(); };
        ra.appendChild(b);
      });
      pad.appendChild(ra);
    }
  }
  /* 依游標位置把放不下的按鈕變灰（不能跨小節、不能進到弱起的空的部分） */
  function limitAt(c, info, total, voids) {
    var barLen = info.U * info.bpb, barEnd = (Math.floor(c / barLen + 1e-9) + 1) * barLen;
    if (c >= total - 1e-9) return c;
    (voids || []).forEach(function (r) { if (r[0] <= c + 1e-9 && r[1] > c + 1e-9) barEnd = c; else if (r[0] > c + 1e-9 && r[0] < barEnd) barEnd = r[0]; });
    return barEnd;
  }
  function keyOK(d, c, info, total, voids) {
    var U = info.U, lim = limitAt(c, info, total, voids), barLen = U * info.bpb, atBeat = Math.abs(c / U - Math.round(c / U)) < 1e-9;
    if (d === 'T') return !info.compound && atBeat && c + U <= lim + 1e-9;
    if (d === 'Rqd' && info.compound) return false;   // 附點四分休止只在單拍子
    if (d === 'Rw') return !info.compound && info.bpb === 4 && Math.abs(c / barLen - Math.round(c / barLen)) < 1e-9 && c + barLen <= lim + 1e-9;   // 全休止：4/4 第 1 拍（整小節）
    return c + durOf(d) <= lim + 1e-9;
  }
  function refreshPad(pad, c, info, total, enabled, voids, acts) {
    pad.querySelectorAll('.kb2-k').forEach(function (k) { k.classList.toggle('dis', !enabled || !keyOK(k.dataset.d, c, info, total, voids)); });
    if (acts) pad.querySelectorAll('.kb2-act').forEach(function (b) {
      var t = acts(b.dataset.a); if (!t) return;
      b.disabled = !!t.disabled || !enabled; if (b.dataset.a === 'tie') b.textContent = t.textContent; b.style.visibility = t.style.display === 'none' ? 'hidden' : '';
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
    if (cur >= 0 && curX == null && cur < total - 1e-9) {   // 游標在一個符號中間（例如合併成二分休止符的中間）：照比例畫
      list.forEach(function (o, k) {
        var p = xs[k]; if (!p || curX != null || !(o.info.s < cur - 1e-9 && o.info.s + o.info.len > cur + 1e-9)) return;
        var nxt = null; for (var q = k + 1; q < list.length; q++) if (xs[q]) { nxt = xs[q]; break; }
        var x1 = (nxt && nxt.st === p.st) ? nxt.x : p.st.getX() + p.st.getWidth() - 6;
        curX = p.x - 7 + (x1 - p.x) * (cur - o.info.s) / o.info.len; curSt = p.st;
      });
    }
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
           update(), enabled(), hasPlayed(), storeKey, tipKey,
           出考卷另外：maker()（編輯譜例中）, acts(a)（'tie'／'back' 的真正按鈕）, msg(text)（編輯列提示）, tipText } */
  /* 出考卷編輯中（v117.5）：手機版編輯列的短字、譜例區高度（約畫面 35%）、選取框捲到看得到 */
  function makerView() {
    [['mkEditDone', '✔ 完成<span class="mk-ld">編輯</span>']].forEach(function (x) {
      var b = document.getElementById(x[0]); if (b && !b.__kbLab) { b.__kbLab = 1; b.innerHTML = x[1]; }
    });
    document.documentElement.style.setProperty('--mk-sh', Math.round(window.innerHeight * 0.35) + 'px');
    setTimeout(function () {
      var box = document.getElementById('staffContainerOuter'); if (!box || box.scrollHeight <= box.clientHeight + 2) return;
      var t = box.querySelector('.kb2-cur') || Array.prototype.filter.call(box.querySelectorAll('[id*="-slot-"]'), function (e) { return /accent/.test(e.style.border); })[0];
      if (!t) return;
      var br = box.getBoundingClientRect(), r = t.getBoundingClientRect();
      if (r.top < br.top + 4) box.scrollTop += r.top - br.top - 8;
      else if (r.bottom > br.bottom - 4) box.scrollTop += r.bottom - br.bottom + 8;
    }, 30);
  }
  function mixin(mod, A) {
    var st = { gray: {}, cur: {}, auto: {}, lt: {}, q: null };   // auto＝自動拆開的位置、lt＝剛剛連（或取消）的那條連結線的位置
    var mode = 1; try { mode = localStorage.getItem(A.storeKey) === '2' ? 2 : 1; } catch (e) {}
    mod.kbState = st;
    mod.kbOn = function () { return mode === 2 && A.enabled(); };
    mod.kbMode = function () { return mode; };
    function U() { return A.info().U; }
    function total() { var i = A.info(); return i.U * i.beats; }
    mod.kbGray = function (v) { return st.gray[v] || (st.gray[v] = []); };
    function voids(v) { return voidsOf(A.get(v).seq, A.info()); }
    /* 游標不在弱起的空的部分（在裡面就移到空的部分後面） */
    mod.kbCur = function (v) {
      var c = st.cur[v] == null ? 0 : st.cur[v];
      voids(v).forEach(function (r) { if (r[0] <= c + 1e-9 && r[1] > c + 1e-9 && r[1] < total() - 1e-9) c = r[1]; });
      return c;
    };
    mod.kbPM = function (v) { var d = A.get(v); return pieceMap(d.seq, d.tie, mod.kbGray(v), A.info(), st.auto[v]); };
    function tl(v) { var d = A.get(v); return toTL(d.seq, d.tie, d.pitch, mod.kbGray(v), A.info(), st.auto[v]); }
    /* 換題：清掉灰色與游標 */
    mod.kbNewQ = function (qRef) { if (st.q === qRef) return; st.q = qRef; st.gray = {}; st.cur = {}; st.auto = {}; st.lt = {}; };
    /* 鍵盤 1 改了某些拍：那些拍裡的灰色空白拿掉（照鍵盤 1 的節奏） */
    mod.kbSeqChanged = function (v, oldSeq, newSeq) {
      if (!oldSeq) return;
      var u = U(), bad = [];
      for (var i = 0; i < newSeq.length; i++) if (oldSeq[i] !== newSeq[i]) bad.push(i);
      if (!bad.length) return;
      delete st.lt[v]; if (st.auto[v]) st.auto[v] = st.auto[v].filter(function (x) { return !bad.some(function (i) { return x >= i * u - 1e-9 && x <= (i + 1) * u + 1e-9; }); });
      var g = st.gray[v]; if (!g || !g.length) return;
      st.gray[v] = g.filter(function (r) { return !bad.some(function (i) { return r[0] < (i + 1) * u - 1e-9 && r[1] > i * u + 1e-9; }); });
    };
    /* 鍵盤 1 在第 a～b-1 拍填了節奏型：這幾拍的灰色空白拿掉（填一樣的節奏型時節奏陣列沒變，要另外清） */
    mod.kbClearBeats = function (v, a, b) {
      var g = st.gray[v]; if (!g || !g.length) return; var u = U();
      st.gray[v] = g.filter(function (r) { return r[1] <= a * u + 1e-9 || r[0] >= b * u - 1e-9; });
    };
    function apply(v, fn, lt) {
      var d = A.get(v), info = A.info();
      var notes = tl(v), oc = st.cur[v];
      var nn = fn(notes); if (!nn) return false;
      var r = fromTL(nn, info, voidsOf(d.seq, info));
      if (!r) { st.cur[v] = oc; if (A.msg) A.msg('這樣記不出來（有休止符或弱起的拍裡，每顆音只能是單一時值）'); A.update(); return false; }
      if (A.msg) A.msg('');
      st.gray[v] = r.gray; st.auto[v] = r.auto; if (lt == null) delete st.lt[v]; else st.lt[v] = lt;
      A.set(v, r.seq, r.tie, r.pitch);
      var c = mod.kbCur(v); A.slot(v, Math.min(info.beats - 1, Math.floor(c / info.U + 1e-9)));
      A.update(); return true;
    }
    mod.kbKey = function (d) {
      if (!A.hasPlayed()) return;
      var v = A.voice(), c = mod.kbCur(v), info = A.info(), len = d === 'T' ? info.U : durOf(d), rest = d.charAt(0) === 'R';
      if (rest && !info.rests) return;
      if (c >= total() - 1e-9 || !keyOK(d, c, info, total(), voids(v))) return;   // 不能跨小節、三連音只能從拍頭（按鈕灰掉之外再擋一次）
      apply(v, function (notes) { st.cur[v] = Math.min(total(), c + len); return d === 'T' ? writeTrip(notes, c, info.U) : write(notes, c, len, rest); });
    };
    mod.kbBack = function () {
      if (!A.hasPlayed()) return;
      var v = A.voice();
      apply(v, function (notes) { var r = back(notes, mod.kbCur(v)); if (r.notes === notes) return null; st.cur[v] = r.c; return r.notes; });
    };
    /* 鍵盤 2 的連結線（v.118，作者 2027-01-03）：跟鍵盤 1 一樣，把選中的音（從游標開始的那顆）連到下一顆；已經連起來就取消。
       拍子裡、跨拍、跨小節、三連音都可以；照寫的樣子記譜，不合併。連好後游標跳到後面那顆的尾巴，
       這時再按一次＝取消剛剛那條（st.lt），直到輸入、退格或點選別的音 */
    function tiePair(notes, v) {
      var c = mod.kbCur(v), lt = st.lt[v], a = null, b = null, at = lt;
      if (lt == null) { notes.forEach(function (n) { if (Math.abs(n.s - c) < 1e-9) a = n; }); if (!a) return null; at = a.s + a.len; }
      notes.forEach(function (n) { if (Math.abs(n.s + n.len - at) < 1e-9) a = n; if (Math.abs(n.s - at) < 1e-9) b = n; });
      if (!a || !b || a.rest || b.rest) return null;
      return [a, b];
    }
    mod.kbCanTie = function () { return !!A.hasPlayed() && !!tiePair(tl(A.voice()), A.voice()); };
    mod.kbTied = function () { var pr = tiePair(tl(A.voice()), A.voice()); return !!(pr && pr[1].tieIn); };
    mod.kbTie = function () {
      if (!A.hasPlayed()) return;
      var v = A.voice(), pr0 = tiePair(tl(v), v); if (!pr0) return;
      var on = !pr0[1].tieIn;
      apply(v, function (notes) {
        var pr = tiePair(notes, v), a = pr[0], b = pr[1];
        a.tieOut = b.tieIn = on;
        if (on) {   // 後面連著的音跟著前面那顆的音高
          var p = a.trip ? a.trip[2] : a.p;
          for (var k = notes.indexOf(b); k < notes.length && notes[k].tieIn; k++) {
            var n = notes[k], q = p ? Object.assign({}, p) : null;
            if (n.trip) { n.trip[0] = q; break; }
            n.p = q;
          }
          st.cur[v] = b.s + b.len;
        }
        return notes;
      }, (on || st.lt[v] != null) ? pr0[1].s : null);
    };
    mod.kbPick = function (u) {
      var v = A.voice(); st.cur[v] = u; st.lt = {}; A.slot(v, Math.min(A.info().beats - 1, Math.floor(u / U() + 1e-9))); A.update();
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
      st.lt = {};
      if (m === 2) {   // 從第一個還沒填的位置開始
        var v = A.voice(), d = A.get(v), notes = tl(v), g = firstGap(notes, total(), voids(v));
        st.cur[v] = g != null ? g : Math.min(total(), mod.kbCur(v));
      }
      if (mod.renderKeypad) mod.renderKeypad();
      A.update();
    };
    /* 每次畫面更新：開關、按鈕灰掉 */
    mod.kbRefresh = function () {
      var host = A.toggleHost(); if (!host) return;
      if (!A.enabled()) { var o = host.querySelector('.kb2-wrap'); if (o) o.style.display = 'none'; return; }
      var sw = mountToggle(host, mode, function (m) { mod.kbSet(m); }, A.tipKey, A.tipText);
      sw.style.display = A.rhythmTab() ? '' : 'none';
      document.body.classList.toggle('kb2-on', mod.kbOn());
      var av = A.voice();   // 鍵盤 1 取消過的連結線：不再算自動拆開
      if (st.auto[av] && st.auto[av].length) { var ties = []; walk(A.get(av).seq, A.get(av).tie, A.info(), function (o) { if (o.k === 'note' && o.tied) ties.push(o.s); }); st.auto[av] = st.auto[av].filter(function (x) { return inAuto(ties, x); }); }
      var ur = document.getElementById('mkUnitRow'); if (ur) ur.style.display = mod.kbOn() ? 'none' : '';   // 出考卷鍵盤 1 的單顆音符、休止符列（浮動鍵盤是複製的，要用行內樣式）
      if (mod.kbOn()) refreshPad(A.padEl(), mod.kbCur(A.voice()), A.info(), total(), A.hasPlayed(), voids(A.voice()), A.acts);
      if (A.maker && A.maker()) makerView();
    };
    mod.kbBuildPad = function () { buildPad(A.padEl(), A.info().compound, function (d) { mod.kbKey(d); }, { rests: !!A.info().rests, acts: A.acts }); };
  }

  G.KB2 = { toTL: toTL, fromTL: fromTL, pieceMap: pieceMap, restList: restList, voidsOf: voidsOf, keyOK: keyOK, write: write, writeTrip: writeTrip, back: back, firstGap: firstGap, DUR: DUR,
            mixin: mixin, mountToggle: mountToggle, buildPad: buildPad, refreshPad: refreshPad, overlay: overlay, css: css };
})(window);
