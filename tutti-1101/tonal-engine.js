/* ===== 有調性旋律出題引擎（v.116）=====
   單旋律（之後兩聲部也用）。節奏由練習頁決定，這裡只排和聲與音高。

   作者規則（2026-12-27 定案，試聽頁第二版）：
   - 和聲以「拍」為單位：每個和絃一拍或兩拍（偶爾整小節），每小節開頭一定換和絃（不從弱拍延續到強拍）。
     進行參考四部和聲的功能進行表（T→S→D→T），另外加 iii、III、vii°；調內七和絃（V7、ii7、vii°7…）每個等級都可以出。
   - 終止：最後一個音起音的那一拍開始是主和絃，前一拍是 V（或 V7）；可以再往前一拍放 I64（I64–V–I）。
   - 難度：Lv.1 無變化音（小調升 6、7 級不算）
           Lv.2 加近系調副屬和絃（V/x、V7/x），旋律一定唱得到它的變化音
           Lv.3 再加拿坡里、增六（義法德）、借用和絃（大調借 iv、♭VI、ii°）、副屬接副屬、半音經過音／鄰音，旋律一定唱得到其中一種
     太短排不出來（例如 2/4、3/4 一小節）由練習頁改用 Lv.1。
   - 旋律：每拍第一個音（含延續過拍頭的長音、連結線）是當下和絃的和絃音；拍內一半和絃音、一半級進經過／鄰音。
     開頭不從 7 級開始；最後一音是主音，倒數第二音是 7 級（下方）或 2 級（上方）。
     跳進：進到拍頭的音最大六度、拍內最大五度；四度以上跳進之後下一步三度以內；不出增減音程跳進
           （增二度每題最多一次；拿坡里的 ♭2 下到導音的減三度可以）。
     同音重複（作者 2026-12-27）：關閉時相鄰兩個起音不可同音高（照實際音高判斷）；連結線＝同一個音，不受影響。
   - 小調：曲調小音階為主——往上經過 6、7 級到主音時都升高，往下用自然音；V 類和絃的 7 級一律升高；增二度每題最多一次。
   - 變化音一律解決：升高的音上行半音；降低的音下行；所有七和絃的七音下行級進；小調導音半音解決到主音。
   - 音域：高音譜號 C4～A5、低音譜號 E2～C4。調：24 個大小調（最多 6 個升降）。

   generate({ events, bpb, bars, clef, level, range, mode, repeat })
     events[i] = { beat: 起音落在第幾拍（從 0 起算，整題）, first: 是不是拍頭, tied: 是不是被連結線連過來（同一個音的延續）,
                   covers: [這個音延續經過的其他拍頭（不含起音那一拍）] }
     回傳 { key, keyName, pitches: [{ step, oct, acc }]（與 events 對齊）, labels: [{ beat, name }] } 或 null */
(function (G) {
  'use strict';
  var LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  var SHARPS = 'FCGDAEB', FLATS = 'BEADGCF';
  var MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10];
  var ACC = { '-2': 'bb', '-1': 'b', '0': 'n', '1': '#', '2': '##' };

  var KEYS = [
    ['C', 0, 'major', 0], ['G', 0, 'major', 1], ['D', 0, 'major', 2], ['A', 0, 'major', 3], ['E', 0, 'major', 4], ['B', 0, 'major', 5], ['F', 1, 'major', 6],
    ['F', 0, 'major', -1], ['B', -1, 'major', -2], ['E', -1, 'major', -3], ['A', -1, 'major', -4], ['D', -1, 'major', -5],
    ['A', 0, 'minor', 0], ['E', 0, 'minor', 1], ['B', 0, 'minor', 2], ['F', 1, 'minor', 3], ['C', 1, 'minor', 4], ['G', 1, 'minor', 5], ['D', 1, 'minor', 6],
    ['D', 0, 'minor', -1], ['G', 0, 'minor', -2], ['C', 0, 'minor', -3], ['F', 0, 'minor', -4], ['B', -1, 'minor', -5], ['E', -1, 'minor', -6]
  ].map(function (k) { return { L: k[0], a: k[1], mode: k[2], sig: k[3] }; });
  function keyName(k) { return k.L + (k.a > 0 ? '♯' : k.a < 0 ? '♭' : '') + (k.mode === 'major' ? ' 大調' : ' 小調'); }
  /* 調號：每個字母的升降（'n'／'#'／'b'） */
  function keyAccMap(k) {
    var m = {}; LET.forEach(function (l) { m[l] = 'n'; });
    if (!k) return m;
    if (k.sig > 0) for (var i = 0; i < k.sig; i++) m[SHARPS[i]] = '#';
    if (k.sig < 0) for (var j = 0; j < -k.sig; j++) m[FLATS[j]] = 'b';
    return m;
  }
  /* VexFlow 的調號寫法 */
  function vfKeySpec(k) {
    if (!k) return 'C';
    var t = k.L + (k.a > 0 ? '#' : k.a < 0 ? 'b' : '');
    return t + (k.mode === 'minor' ? 'm' : '');
  }
  function keyPool(range, mode) {
    var lim = range === 'all' ? 6 : parseInt(range, 10);
    return KEYS.filter(function (k) { return Math.abs(k.sig) <= lim && (mode === 'both' || k.mode === mode); });
  }
  function midiOf(p) { return 12 * (p.o + 1) + PC[p.L] + p.a; }
  var RANGE = { treble: [4 * 7 + 0, 5 * 7 + 5], bass: [2 * 7 + 2, 4 * 7 + 0] };
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function chance(p) { return Math.random() < p; }
  function norm(s) { return ((s % 12) + 12) % 12; }

  /* ---------- 和絃：tones＝[{ deg（相對主音的音級）, semi（相對主音的半音數）}]，第一個是根音 ---------- */
  var ROMAN_MAJ = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], ROMAN_MIN = ['i', 'ii°', 'III', 'iv', 'V', 'VI', 'vii°'];
  function diatonic(mode, r, sev) {
    var sc = mode === 'major' ? MAJ : MIN, t = [];
    for (var k = 0; k < (sev ? 4 : 3); k++) { var dg = (r + 2 * k) % 7; t.push({ deg: dg, semi: sc[dg] }); }
    if (mode === 'minor' && (r === 4 || r === 6)) t.forEach(function (x) { if (x.deg === 6) x.semi = 11; });   // V、vii° 用導音
    var name = (mode === 'major' ? ROMAN_MAJ : ROMAN_MIN)[r];
    if (sev) name = (mode === 'major' && r === 6) ? 'viiø7' : (mode === 'minor' && r === 1) ? 'iiø7' : name + '7';
    return { name: name, r: r, tones: t, sev: !!sev, dom: r === 4 || r === 6 };
  }
  function secondary(mode, r, sev, tgtName) {
    var sc = mode === 'major' ? MAJ : MIN, rootDeg = (r + 4) % 7, base = sc[r] + 7;
    var iv = sev ? [0, 4, 7, 10] : [0, 4, 7], t = [];
    for (var k = 0; k < iv.length; k++) t.push({ deg: (rootDeg + 2 * k) % 7, semi: base + iv[k] });
    var chrom = t.some(function (x) { var dl = norm(x.semi - sc[x.deg]); return dl !== 0 && !(mode === 'minor' && (x.deg === 5 || x.deg === 6) && dl === 1); });
    return { name: (sev ? 'V7/' : 'V/') + tgtName, r: rootDeg, tones: t, sev: !!sev, dom: true, sec: r, chrom: chrom };
  }
  function special(mode, kind) {
    var T = {
      N6: [[1, 1], [3, 5], [5, 8]], It6: [[5, 8], [0, 0], [3, 6]], Fr6: [[5, 8], [0, 0], [1, 2], [3, 6]], Ger6: [[5, 8], [0, 0], [2, 3], [3, 6]],
      iv: [[3, 5], [5, 8], [0, 0]], bVI: [[5, 8], [0, 0], [2, 3]], 'ii°': [[1, 2], [3, 5], [5, 8]], 'iiø7': [[1, 2], [3, 5], [5, 8], [0, 12]]
    }[kind];
    var name = { N6: 'N6', It6: 'It6', Fr6: 'Fr6', Ger6: 'Ger6', iv: 'iv', bVI: '♭VI', 'ii°': 'ii°', 'iiø7': 'iiø7' }[kind];
    return { name: name, r: T[0][0], tones: T.map(function (x) { return { deg: x[0], semi: x[1] }; }), sev: kind === 'iiø7',
             aug6: kind === 'It6' || kind === 'Fr6' || kind === 'Ger6', n6: kind === 'N6', borrowed: /^(iv|bVI|ii)/.test(kind) };
  }
  function I64(mode) { var c = diatonic(mode, 0, false); c.name = (mode === 'major' ? 'I' : 'i') + '64'; c.cad64 = true; return c; }

  /* 功能進行表（參考四部和聲 NEXT_MAJ／NEXT_MIN） */
  var NEXT = {
    major: { 0: [1, 3, 4, 5, 5, 2, 3], 1: [4, 4, 6], 2: [5, 3], 3: [4, 1, 0, 4, 6], 4: [0, 5, 0], 5: [1, 3, 4, 2], 6: [0] },
    minor: { 0: [1, 3, 4, 5, 3, 5, 2], 1: [4, 4, 6], 2: [3, 5], 3: [4, 1, 0, 4, 6], 4: [0, 5, 0], 5: [1, 3, 4, 3], 6: [0] }
  };
  /* 和聲節奏：一小節切成幾段（拍數） */
  var SEG = {
    1: [[1]], 2: [[1, 1], [1, 1], [2]], 3: [[1, 1, 1], [2, 1], [1, 1, 1], [1, 2], [3]],
    4: [[1, 1, 1, 1], [2, 1, 1], [1, 1, 2], [2, 2], [2, 2], [1, 1, 1, 1], [4]],
    5: [[1, 1, 1, 1, 1], [2, 1, 2], [2, 1, 1, 1], [1, 1, 1, 2], [3, 2], [2, 1, 2]]
  };

  /* total：總拍數；tail：主和絃從這一拍開始（最後一個音所在的拍頭）；soft：盡量不要在這些拍頭換和絃（長音、連結線經過）。
     終止的 V（和 I64）從 tail 前面最近一個可以換和絃的拍頭開始——倒數第二個音是長音時，V 跟著它從起音那一拍開始。 */
  function makeHarmony(mode, total, bpb, level, tail, soft) {
    var prevFree = function (b) { for (var x = b - 1; x >= 0; x--) if (!soft[x]) return x; return -1; };
    var vBeat = prevFree(tail), c64Beat = vBeat >= 0 ? prevFree(vBeat) : -1;
    var useCad64 = chance(0.3) && c64Beat >= 1;
    var cut = useCad64 ? c64Beat : vBeat;
    var segs = [];
    if (tail <= 0) segs.push({ beat: 0, len: total });
    else {
      var bars = Math.ceil(total / bpb), raw = [];
      for (var b = 0; b < bars; b++) {
        var pats = SEG[bpb] || [[bpb]], ok = pats.filter(function (p) {
          var t = 0; for (var q = 0; q < p.length - 1; q++) { t += p[q]; if (soft[b * bpb + t]) return false; } return true;
        });
        var pat = pick(ok.length ? ok : pats);
        if (pat.length === 1 && bpb === 4 && !chance(0.35)) pat = [2, 2];
        var t2 = 0; pat.forEach(function (len) { raw.push({ beat: b * bpb + t2, len: len }); t2 += len; });
      }
      raw.forEach(function (s) {
        var en = s.beat + s.len;
        if (en <= cut) segs.push(s);
        else if (s.beat < cut) segs.push({ beat: s.beat, len: cut - s.beat });
      });
      if (useCad64) segs.push({ beat: c64Beat, len: vBeat - c64Beat });
      if (vBeat >= 0) segs.push({ beat: vBeat, len: tail - vBeat });
      segs.push({ beat: tail, len: total - tail });
    }
    var n = segs.length, R = new Array(n);
    R[n - 1] = 0;
    if (n >= 2) R[n - 2] = 4;
    if (useCad64) R[n - 3] = 'c64';
    var head = 0;
    if (n >= 3 && !(useCad64 && n === 3)) { R[0] = 0; head = 1; }
    var fillEnd = useCad64 ? n - 4 : n - 3;
    for (var i = head; i <= fillEnd; i++) {
      var prev = R[i - 1], prev2 = R[i - 2];
      var cands = NEXT[mode][prev].filter(function (c) { return c !== prev && c !== prev2; });
      if (i === fillEnd) {
        var f = cands.filter(function (c) { return useCad64 ? (c === 1 || c === 3) : (NEXT[mode][c].indexOf(4) >= 0 && c !== 6); });
        if (f.length) cands = f;
      }
      if (!cands.length) cands = NEXT[mode][prev];
      R[i] = pick(cands);
    }
    if (useCad64 && fillEnd >= 0 && [1, 3].indexOf(R[fillEnd]) < 0) return null;
    if (!useCad64 && fillEnd >= 1 && NEXT[mode][R[fillEnd]].indexOf(4) < 0) return null;
    var C = R.map(function (r, i) {
      if (r === 'c64') return I64(mode);
      var sev = (r === 4 && chance(0.4)) || (r === 1 && chance(0.3)) || (r === 6 && chance(0.5));
      if (i === 0 || i === n - 1) sev = false;
      return diatonic(mode, r, sev);
    });
    var TGT = mode === 'major' ? [1, 2, 3, 4, 5] : [2, 3, 4, 5];
    var lv2 = false, lv3 = false, used = {}, lock = {};
    function canReplace(i) { return i >= 1 && i <= n - 2 && !C[i].cad64 && !used[i] && !lock[i] && i !== n - 2; }
    if (level >= 2) {
      var spots = [];
      for (var j = 1; j < n; j++) if (TGT.indexOf(R[j]) >= 0 && R[j] !== 'c64') spots.push(j);
      spots.forEach(function (j) {
        if (!canReplace(j - 1) || used[j] || !(chance(0.45) || (!lv2 && level === 2 && j === spots[spots.length - 1]))) return;
        C[j - 1] = secondary(mode, R[j], chance(0.45), C[j].name.replace(/7$/, '').replace('ø', '°'));
        used[j - 1] = 1; lock[j] = 1; if (C[j - 1].chrom) lv2 = true;
      });
      var pv = useCad64 ? n - 4 : n - 3;
      if (pv >= 1 && canReplace(pv) && (chance(0.35) || (!lv2 && level === 2))) { /* Lv.3 不強迫放 V/V，留位置給拿坡里、增六 */ C[pv] = secondary(mode, 4, chance(0.4), 'V'); used[pv] = 1; lv2 = true; }
    }
    if (level >= 3) {
      var pre = useCad64 ? n - 4 : n - 3;
      var opts = ['chain'];
      if (pre >= 1) { opts.push('N6'); opts.push('aug6'); }
      if (mode === 'major') opts.push('borrow');
      var tries = 0;
      while (!lv3 && tries++ < 6) {
        var o = pick(opts);
        var preOK = pre >= 1 && canReplace(pre) && !C[pre - 1].dom;
        if (o === 'N6' && preOK && C[pre - 1].sec !== 1) { C[pre] = special(mode, 'N6'); used[pre] = 1; lv3 = true; }
        else if (o === 'aug6' && preOK) { C[pre] = special(mode, useCad64 ? pick(['Ger6', 'It6', 'Fr6']) : pick(['It6', 'Fr6'])); used[pre] = 1; lv3 = true; }
        else if (o === 'borrow') {
          var bs = []; for (var q2 = 1; q2 < n - 2; q2++) if (canReplace(q2) && !C[q2].sec && (R[q2] === 3 || R[q2] === 1 || R[q2] === 5)) bs.push(q2);
          if (bs.length) { var qq = pick(bs); C[qq] = special(mode, R[qq] === 3 ? 'iv' : R[qq] === 5 ? 'bVI' : (C[qq].sev ? 'iiø7' : 'ii°')); used[qq] = 1; lv3 = true; }
        } else if (o === 'chain') {
          for (var z = 2; z < n - 1; z++) {
            if (C[z].sec !== undefined && canReplace(z - 1) && C[z].r !== 0) {
              C[z - 1] = secondary(mode, C[z].r, chance(0.4), (mode === 'major' ? ROMAN_MAJ : ROMAN_MIN)[C[z].r].replace('°', ''));
              C[z - 1].chain = true; C[z].chain = true; used[z - 1] = 1; lv3 = true; lv2 = true; break;
            }
          }
        }
      }
    }
    for (var y = 1; y < n; y++) if (C[y].name === C[y - 1].name) return null;
    return { segs: segs, chords: C, lv2: lv2, lv3: lv3 };
  }

  function generate(opt) {
    var ev = opt.events || [], level = opt.level || 1, bpb = opt.bpb, total = opt.bars * bpb;
    var key = opt.key || pick(keyPool(opt.range || 'all', opt.mode || 'both'));
    /* 起音群組：起音＋被連結線連過去的延續 */
    var groups = [];
    ev.forEach(function (e, i) {
      if (e.tied && groups.length) { var g = groups[groups.length - 1]; g.members.push(i); if (e.first) g.covers.push(e.beat); (e.covers || []).forEach(function (c) { g.covers.push(c); }); }
      else groups.push({ beat: e.beat, first: !!e.first, members: [i], covers: (e.covers || []).slice() });
    });
    if (!groups.length) return null;
    /* 小節線一定換和絃（跨小節的連結線，延續的音要是新和絃的和絃音），所以小節線不算 soft */
    var soft = {}; groups.forEach(function (g) { g.covers.forEach(function (c) { if (c % bpb) soft[c] = 1; }); });
    /* 主和絃從最後一個音所在的拍頭開始；最後一個音從拍子中間起音（先現音，例如連結線連到最後一拍）時，從它經過的第一個拍頭開始 */
    var lastG = groups[groups.length - 1];
    var tail = (lastG.first || !lastG.covers.length) ? lastG.beat : lastG.covers[0];
    var maxTries = opt.tries || 400;
    for (var tries = 0; tries < maxTries; tries++) {
      var H = makeHarmony(key.mode, total, bpb, level, tail, soft);
      if (!H) continue;
      if (level === 2 && !H.lv2) continue;
      var r = null;
      for (var mt = 0; mt < 12 && !r; mt++) r = melody(key, H, groups, opt.clef, level, opt.repeat !== false);
      if (!r) continue;
      if (level === 2 && r.chrom < 1) continue;
      if (level >= 3 && !r.lv3Note) continue;
      var pitches = new Array(ev.length);
      groups.forEach(function (g, gi) { var p = r.P[gi]; g.members.forEach(function (m) { pitches[m] = { step: p.L, oct: p.o, acc: ACC[String(p.a - 0)] || 'n' }; }); });
      var keyT = norm(PC[key.L] + key.a);
      var pcsAt = function (beat) { var c = H.chords[0]; for (var q = 0; q < H.segs.length; q++) if (H.segs[q].beat <= beat) c = H.chords[q];
        return { name: c.name, pcs: c.tones.map(function (t) { return norm(keyT + t.semi); }), sev: c.sev ? norm(keyT + c.tones[3].semi) : null }; };
      /* detail：給檢查程式用（每個起音群組落在哪個和絃） */
      var detail = groups.map(function (g, gi) { var p = r.P[gi], c = pcsAt(g.beat);
        return { beat: g.beat, first: g.first, covers: g.covers.map(function (b) { return { beat: b, pcs: pcsAt(b).pcs }; }), chord: c.name, pcs: c.pcs, sevpc: p.sev ? c.sev : null, cnct: !!p.cnct, members: g.members }; });
      return { key: key, keyName: keyName(key), pitches: pitches, labels: H.chords.map(function (c, i) { return { beat: H.segs[i].beat, name: c.name }; }), detail: detail, tries: tries + 1 };
    }
    return null;
  }

  function melody(key, H, groups, clef, level, repeat) {
    var sm = keyAccMap(key), tLI = LET.indexOf(key.L), mode = key.mode;
    var SA = { n: 0, '#': 1, b: -1 };
    var sc = mode === 'major' ? MAJ : MIN, lo = RANGE[clef][0], hi = RANGE[clef][1];
    var lad = [];
    for (var d = lo; d <= hi; d++) lad.push({ d: d, L: LET[d % 7], o: Math.floor(d / 7), deg: (d % 7 - tLI + 7) % 7 });
    var segAt = function (beat) { var s = 0; for (var i = 0; i < H.segs.length; i++) if (H.segs[i].beat <= beat) s = i; return s; };
    var N = groups.length;
    var chordOf = function (gi) { return H.chords[segAt(groups[gi].beat)]; };
    var degSet = function (c) { return c.tones.map(function (t) { return t.deg; }); };
    var spots = function (c) { var ds = degSet(c); return lad.map(function (p, k) { return ds.indexOf(p.deg) >= 0 ? k : -1; }).filter(function (k) { return k >= 0; }); };
    var chromDegs = function (c) { return c.tones.filter(function (t) { var dl = norm(t.semi - sc[t.deg]); return dl !== 0 && !(mode === 'minor' && (t.deg === 5 || t.deg === 6) && dl === 1); }).map(function (t) { return t.deg; }); };
    var coverOK = function (gi, k) {   // 延續經過的拍頭：也要是那一拍和絃的和絃音（音級）
      return groups[gi].covers.every(function (b) { var c = H.chords[segAt(b)]; return degSet(c).indexOf(lad[k].deg) >= 0; });
    };

    var idx = [], walk = Math.max(0, N - 2);
    for (var i = 0; i < walk; i++) {
      var g = groups[i], c = chordOf(i), prev = i ? idx[i - 1] : null, ch;
      var lastLeap = i >= 2 ? Math.abs(idx[i - 1] - idx[i - 2]) : 0, lastDir = i >= 2 ? Math.sign(idx[i - 1] - idx[i - 2]) : 0;
      var maxStep = lastLeap >= 3 ? 2 : (g.first ? 5 : 4);
      var okRep = function (k) { return repeat ? (k !== prev || chance(0.15)) : k !== prev; };
      if (i === 0) {
        var s0 = spots(c).filter(function (k) { return lad[k].deg !== 6 && k > 1 && k < lad.length - 2 && coverOK(0, k); });
        if (!s0.length) return null;
        ch = pick(s0);
      } else if (g.first || g.covers.length || chance(0.5)) {
        var s = spots(c).filter(function (k) { return Math.abs(k - prev) <= maxStep && okRep(k) && coverOK(i, k); });
        var cs = s.filter(function (k) { return chromDegs(c).indexOf(lad[k].deg) >= 0; });
        if (cs.length && chance(0.6)) s = cs;
        if (lastLeap >= 3) { var opp = s.filter(function (k) { return Math.sign(k - prev) === -lastDir; }); if (opp.length && chance(0.75)) s = opp; }
        if (!s.length) return null;
        ch = pick(s);
      } else {
        var mag = chance(0.75) ? 1 : 2; if (mag > maxStep) mag = maxStep;
        var dir = lastLeap >= 3 ? -lastDir : (chance(0.5) ? -1 : 1);
        ch = prev + dir * mag;
        if (ch < 0 || ch >= lad.length) ch = prev - dir * mag;
        if (ch < 0 || ch >= lad.length) return null;
      }
      idx.push(ch);
    }
    var tonics = lad.map(function (p, k) { return p.deg === 0 ? k : -1; }).filter(function (k) { return k >= 0; });
    var cands = [];
    tonics.forEach(function (t) {
      if (!coverOK(N - 1, t)) return;
      if (groups[N - 1].first && degSet(chordOf(N - 1)).indexOf(0) < 0) return;
      if (N === 1) { cands.push([null, t]); return; }
      [-1, 1].forEach(function (dd) {
        var pen = t + dd; if (pen < 0 || pen >= lad.length) return;
        if (walk > 0) { var pv = idx[walk - 1], pl = walk >= 2 ? Math.abs(idx[walk - 1] - idx[walk - 2]) : 0;
          if (Math.abs(pen - pv) > (pl >= 3 ? 2 : (groups[walk].first ? 5 : 4))) return;
          if (!repeat && pen === pv) return; }
        if (N === 2 && lad[pen].deg === 6) return;
        var gc = groups[N - 2];
        if ((gc.first || gc.covers.length) && degSet(chordOf(N - 2)).indexOf(lad[pen].deg) < 0) return;
        if (!coverOK(N - 2, pen)) return;
        cands.push([pen, t]);
      });
    });
    if (!cands.length) return null;
    var cc = pick(cands);
    if (N === 1) idx = [cc[1]]; else { idx.push(cc[0]); idx.push(cc[1]); }

    var P = idx.map(function (k, i) {
      var p = lad[k], c = chordOf(i), semi = sc[p.deg], chordTone = false, isSev = false;
      for (var q = 0; q < c.tones.length; q++) if (c.tones[q].deg === p.deg) { semi = norm(c.tones[q].semi); chordTone = true; isSev = c.sev && q === 3; }
      var alt = norm(semi - sc[p.deg]); if (alt > 6) alt -= 12;
      return { L: p.L, o: p.o, d: p.d, deg: p.deg, a: SA[sm[p.L]] + alt, alt: alt, ct: chordTone, sev: isSev, chord: c, gi: i };
    });
    if (mode === 'minor') {
      for (var j = 0; j < P.length; j++) { var q1 = P[j], nx = P[j + 1];
        if (q1.deg === 6 && q1.alt === 0 && nx && nx.d === q1.d + 1 && nx.alt === 0 && !q1.ct) { q1.a += 1; q1.alt = 1; } }
      for (var j2 = P.length - 1; j2 >= 0; j2--) { var q2 = P[j2], n2 = P[j2 + 1];
        if (q2.deg === 5 && q2.alt === 0 && n2 && n2.d === q2.d + 1 && n2.alt === 1) { if (q2.ct) return null; q2.a += 1; q2.alt = 1; } }
    }
    var chromNCT = false;
    if (level >= 3) {
      for (var u = 1; u + 1 < P.length; u++) {
        var A = P[u - 1], B = P[u], Cn = P[u + 1];
        if (B.ct || B.alt !== 0 || groups[u].first || groups[u].covers.length || chromNCT) continue;
        var mA = midiOf(A), mC = midiOf(Cn);
        if (B.d === A.d && Cn.d === A.d + 1 && mC - mA === 2 && chance(0.6)) { B.a += 1; B.alt = 1; B.cnct = true; chromNCT = true; }
        else if (B.d === A.d - 1 && Cn.d === A.d && mA === mC && mA - midiOf(B) === 2 && chance(0.6)) { B.a += 1; B.alt = 1; B.cnct = true; chromNCT = true; }
      }
    }
    var aug2 = 0;
    for (var w = 0; w + 1 < P.length; w++) if (isAug2(P[w], P[w + 1])) aug2++;
    if (aug2 > 1) return null;
    for (var m = 0; m < P.length; m++) {
      var a1 = P[m], b1 = P[m + 1];
      var raisedVsKey = a1.alt > 0 && !(mode === 'minor' && (a1.deg === 5 || a1.deg === 6) && a1.alt === 1);
      var lowered = a1.alt < 0;
      /* 延續經過的拍頭：實際音高要在那一拍的和絃裡 */
      var pcA = norm(midiOf(a1));
      var keyT = norm(PC[key.L] + key.a);
      for (var cv = 0; cv < groups[m].covers.length; cv++) {
        var cc2 = H.chords[segAt(groups[m].covers[cv])];
        if (!cc2.tones.some(function (t) { return norm(keyT + t.semi) === pcA; })) return null;
      }
      if (b1) {
        var ds = midiOf(b1) - midiOf(a1);
        if (!repeat && ds === 0) return null;
        if (raisedVsKey && ds !== 0 && ds !== 1) return null;
        if (lowered && ds !== 0 && !(ds < 0 && ds >= -2)) return null;   /* 降低的音下行級進（拿坡里 ♭2 下到導音的減三度也是 -2） */
        if (a1.sev && ds !== 0 && !(ds < 0 && ds >= -2)) return null;
        if (mode === 'minor' && a1.deg === 6 && a1.alt === 1 && !((b1.d === a1.d + 1 && ds === 1) || (a1.chord.dom && b1.chord === a1.chord) || (b1.deg === 5 && b1.d === a1.d - 1))) return null;
        if (mode === 'minor' && a1.deg === 5 && a1.alt === 1 && !a1.ct && !(b1.d === a1.d + 1 && b1.alt === 1)) return null;
        if (!intervalOK(a1, b1)) return null;
        var ld = Math.abs(b1.d - a1.d);
        if (ld > (groups[m + 1].first ? 5 : 4)) return null;
        if (m > 0 && Math.abs(a1.d - P[m - 1].d) >= 3 && ld > 2) return null;
      } else if (raisedVsKey || lowered) return null;
    }
    var chrom = 0, lv3Note = false;
    P.forEach(function (q) {
      var ex = mode === 'minor' && (q.deg === 5 || q.deg === 6) && q.alt === 1;
      if (q.alt !== 0 && !ex) { chrom++; if (q.cnct || q.chord.n6 || q.chord.aug6 || q.chord.borrowed || q.chord.chain) lv3Note = true; }
    });
    return { P: P, aug2: aug2, chrom: chrom, lv3Note: lv3Note };
  }

  function isAug2(a, b) { return Math.abs(b.d - a.d) === 1 && Math.abs(midiOf(b) - midiOf(a)) === 3; }
  function intervalOK(a, b) {
    var ld = Math.abs(b.d - a.d), s = Math.abs(midiOf(b) - midiOf(a));
    if (ld === 0) return s === 0;
    if (ld === 1) return s === 1 || s === 2 || s === 3;
    if (ld === 2) return s === 3 || s === 4 || (s === 2 && a.deg === 1 && b.deg === 6 && a.alt < 0);
    if (ld === 3) return s === 5;
    if (ld === 4) return s === 7;
    if (ld === 5) return s === 8 || s === 9;
    return false;
  }

  G.TonalEngine = { generate: generate, keyName: keyName, keyAccMap: keyAccMap, vfKeySpec: vfKeySpec, KEYS: KEYS };
})(window);
