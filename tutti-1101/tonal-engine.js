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

  /* total：總拍數；tail：主和絃從這個位置開始（以拍為單位，可以是小數：最後一拍裡面換和絃時＝最後一個音的位置）；
     soft：盡量不要在這些拍頭換和絃（長音、連結線經過）。
     終止的 V（和 I64）從 tail 前面最近一個可以換和絃的拍頭開始——倒數第二個音是長音時，V 跟著它從起音那一拍開始。 */
  /* half＝半終止（v.116 長題目的中間句，作者 2026-12-28）：最後一段是 V（不加七音），前一段是下屬（ii、IV，可換成 V/V、拿坡里、增六），不用終止六四 */
  /* pickup（v.116 弱起，作者 2026-12-28）：第 0 小節是弱起小節（前面空的部分沒有音）。弱起拍用屬和絃或主和絃（隨機），第一小節第一拍一定是主和絃：
     V＝第 0 小節一整段 V、第一小節第一段 I；I＝主和絃從弱起一直延續到第一小節第一段。 */
  /* afterTonic（v.116 曲式）：這一段接在主和絃後面（反覆句照抄的前兩小節結束在 I），第一個和絃不用主和絃 */
  function makeHarmony(mode, total, bpb, level, tail, soft, half, pickup, afterTonic) {
    var prevFree = function (b) { for (var x = Math.ceil(b - 1e-9) - 1; x >= 0; x--) if (!soft[x]) return x; return -1; };
    var vBeat = prevFree(tail), c64Beat = vBeat >= 0 ? prevFree(vBeat) : -1;
    var useCad64 = !half && chance(0.3) && c64Beat >= 1, pkV = false;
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
      if (pickup && bars >= 2) {
        raw = raw.filter(function (s) { return s.beat >= bpb; });
        pkV = chance(0.5);
        if (pkV) raw.unshift({ beat: 0, len: bpb });
        else if (raw.length) raw[0] = { beat: 0, len: raw[0].len + bpb };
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
    R[n - 1] = half ? 4 : 0;
    if (n >= 2) R[n - 2] = half ? pick([1, 3]) : 4;
    var toEnd = half ? R[n - 2] : 4;   // 填到最後要能接到的和絃
    if (useCad64) R[n - 3] = 'c64';
    var head = 0;
    if (pkV) { if (n < 4 || (useCad64 && n < 5)) return null; R[0] = 4; R[1] = 0; head = 2; }   // 弱起拍 V → 第一小節 I
    else if (n >= 3 && !(useCad64 && n === 3) && !afterTonic) { R[0] = 0; head = 1; }
    var fillEnd = useCad64 ? n - 4 : n - 3;
    for (var i = head; i <= fillEnd; i++) {
      var prev = i ? R[i - 1] : 0, prev2 = R[i - 2];
      var cands = NEXT[mode][prev].filter(function (c) { return c !== prev && c !== prev2; });
      if (i === fillEnd) {
        var f = cands.filter(function (c) { return useCad64 ? (c === 1 || c === 3) : (NEXT[mode][c].indexOf(toEnd) >= 0 && c !== 6 && c !== toEnd); });
        if (f.length) cands = f;
      }
      if (!cands.length) cands = NEXT[mode][prev];
      R[i] = pick(cands);
    }
    if (useCad64 && fillEnd >= 0 && [1, 3].indexOf(R[fillEnd]) < 0) return null;
    if (!useCad64 && fillEnd >= 1 && NEXT[mode][R[fillEnd]].indexOf(toEnd) < 0) return null;
    var C = R.map(function (r, i) {
      if (r === 'c64') return I64(mode);
      var sev = (r === 4 && chance(0.4)) || (r === 1 && chance(0.3)) || (r === 6 && chance(0.5));
      if (i === 0 || i === n - 1) sev = false;
      return diatonic(mode, r, sev);
    });
    var TGT = mode === 'major' ? [1, 2, 3, 4, 5] : [2, 3, 4, 5];
    var lv2 = false, lv3 = false, used = {}, lock = {};
    if (pkV) lock[1] = 1;   // 第一小節第一拍的主和絃不換成副屬
    function canReplace(i) { return i >= 1 && i <= n - 2 && !C[i].cad64 && !used[i] && !lock[i] && (half || i !== n - 2); }
    if (level >= 2) {
      var spots = [];
      for (var j = 1; j < n; j++) if (TGT.indexOf(R[j]) >= 0 && R[j] !== 'c64') spots.push(j);
      spots.forEach(function (j) {
        if (!canReplace(j - 1) || used[j] || !(chance(0.45) || (!lv2 && level === 2 && j === spots[spots.length - 1]))) return;
        C[j - 1] = secondary(mode, R[j], chance(0.45), C[j].name.replace(/7$/, '').replace('ø', '°'));
        used[j - 1] = 1; lock[j] = 1; if (C[j - 1].chrom) lv2 = true;
      });
      var pv = half ? n - 2 : (useCad64 ? n - 4 : n - 3);
      if (pv >= 1 && canReplace(pv) && (chance(0.35) || (!lv2 && level === 2))) { /* Lv.3 不強迫放 V/V，留位置給拿坡里、增六 */ C[pv] = secondary(mode, 4, chance(0.4), 'V'); used[pv] = 1; lv2 = true; }
    }
    if (level >= 3) {
      var pre = half ? n - 2 : (useCad64 ? n - 4 : n - 3);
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

  var EPS = 1e-6;
  function isInt(x) { return Math.abs(x - Math.round(x)) < EPS; }
  /* 起音群組：起音＋被連結線連過去的延續。events[i] = { pos, end, tied }（以拍為單位）。
     first＝在拍頭起音；covers＝延續經過的拍頭（不含起音那一拍）。 */
  function buildGroups(ev) {
    var groups = [];
    ev.forEach(function (e, i) {
      if (e.tied && groups.length) { var g = groups[groups.length - 1]; g.members.push(i); g.end = e.end; }
      else groups.push({ pos: e.pos, end: e.end, members: [i] });
    });
    groups.forEach(function (g) {
      g.beat = Math.floor(g.pos + EPS); g.first = isInt(g.pos); g.covers = [];
      for (var b = Math.floor(g.pos + EPS) + 1; b < g.end - EPS; b++) g.covers.push(b);
    });
    return groups;
  }
  function softOf(lists, bpb) {
    var soft = {};
    lists.forEach(function (gs) { gs.forEach(function (g) { g.covers.forEach(function (c) { if (c % bpb) soft[c] = 1; }); }); });
    return soft;
  }
  /* 主和絃從哪裡開始（作者 2026-12-27）：
     - 最後一個音在拍頭，或從前面連過來（先現音）→ 從它所在／經過的拍頭開始（V–I 在最後兩拍）
     - 最後一個音在最後一拍中間起音 → 可以「最後一拍裡面換和絃」：前半 V、從最後一個音開始 I。
       最後一拍剛好兩個起音（倒數第二音在拍頭）或倒數第二音是連過來的長音 → 一定這樣寫；三個起音以上 → 隨機一半。
       兩聲部時，低音也要在同一個位置起音才可以。 */
  function decideTail(groups, bassGroups) {
    var lastG = groups[groups.length - 1];
    if (lastG.first || lastG.covers.length) return { tail: lastG.first ? lastG.beat : lastG.covers[0], split: false };
    var p = lastG.pos, hb = lastG.beat;
    var inBeat = groups.filter(function (g) { return g.pos >= hb - EPS; });
    var headAttacked = inBeat.length && isInt(inBeat[0].pos);
    var must = !headAttacked || inBeat.length === 2;
    var bassOK = !bassGroups || bassGroups.some(function (g) { return Math.abs(g.pos - p) < EPS; });
    if (must) return bassOK ? { tail: p, split: true } : null;
    if (bassOK && chance(0.5)) return { tail: p, split: true };
    return { tail: hb, split: false };
  }

  function harmonyInfo(key, H) {
    var keyT = norm(PC[key.L] + key.a);
    var starts = H.segs.map(function (s) { return s.beat; });
    return {
      keyT: keyT,
      segAt: function (x) { var s = 0; for (var i = 0; i < starts.length; i++) if (starts[i] <= x + EPS) s = i; return s; },
      isStart: function (x) { return starts.some(function (b) { return Math.abs(b - x) < EPS; }); },
      isHead: function (x) { return isInt(x) || starts.some(function (b) { return Math.abs(b - x) < EPS; }); },
      pcs: function (c) { return c.tones.map(function (t) { return norm(keyT + t.semi); }); }
    };
  }

  function tryGenerate(key, H, groups, clef, level, repeat, cp, aug2Base, deadline, ext) {
    var r = null;
    for (var mt = 0; mt < 12 && !r && Date.now() < (deadline || Infinity); mt++) r = melody(key, H, groups, clef, level, repeat, cp, aug2Base || 0, ext);
    return r;
  }

  function generate(opt) {
    if (opt.bars - (opt.pickup ? 1 : 0) >= LONG_BARS && !opt.noPhrase) return generateLong(opt, false);
    var ev = opt.events || [], level = opt.level || 1, bpb = opt.bpb, total = opt.bars * bpb;
    var key = opt.key || pick(keyPool(opt.range || 'all', opt.mode || 'both'));
    var groups = buildGroups(ev);
    if (!groups.length) return null;
    /* 小節線一定換和絃（跨小節的連結線，延續的音要是新和絃的和絃音），所以小節線不算 soft */
    var soft = softOf([groups], bpb);
    var maxTries = opt.tries || 400, deadline = opt.deadline || Infinity;
    for (var tries = 0; tries < maxTries && Date.now() < deadline; tries++) {
      var TL = decideTail(groups, null);
      var H = makeHarmony(key.mode, total, bpb, level, TL.tail, soft, false, !!opt.pickup);
      if (!H) continue;
      if (level === 2 && !H.lv2) continue;
      var r = tryGenerate(key, H, groups, opt.clef, level, opt.repeat !== false, null, 0);
      if (!r) continue;
      if (level === 2 && r.chrom < 1) continue;
      if (level >= 3 && !r.lv3Note) continue;
      return pack(key, H, [{ groups: groups, r: r, n: ev.length }], tries, TL.split, function (out) { return { pitches: out[0].pitches, detail: out[0].detail }; });
    }
    return null;
  }

  /* 兩聲部：先排和聲，再排低音，最後排上方旋律（逐音檢查和低音的對位） */
  function generate2(opt) {
    if (opt.bars - (opt.pickup ? 1 : 0) >= LONG_BARS && !opt.noPhrase) return generateLong(opt, true);
    var level = opt.level || 1, bpb = opt.bpb, total = opt.bars * bpb;
    var key = opt.key || pick(keyPool(opt.range || 'all', opt.mode || 'both'));
    var gT = buildGroups(opt.top || []), gB = buildGroups(opt.bottom || []);
    if (!gT.length || !gB.length) return null;
    var soft = softOf([gT, gB], bpb);
    var maxTries = opt.tries || 300, repeat = opt.repeat !== false, deadline = opt.deadline || Infinity;
    for (var tries = 0; tries < maxTries && Date.now() < deadline; tries++) {
      var TL = decideTail(gT, gB);
      if (!TL) return null;
      /* 低音的最後一個音要在主和絃裡起音（或從 V 延續就排不出來，交給重抽） */
      var H = makeHarmony(key.mode, total, bpb, level, TL.tail, soft, false, !!opt.pickup);
      if (!H) continue;
      if (level === 2 && !H.lv2) continue;
      for (var bt = 0; bt < 6 && Date.now() < deadline; bt++) {
        var B = bassLine(key, H, gB, level, repeat);
        if (!B) continue;
        var cp = counterpoint(key, H, gT, gB, B.P, opt.diff);
        var r = tryGenerate(key, H, gT, 'treble', level, repeat, cp, B.aug2, deadline);
        if (!r) continue;
        if (level === 2 && r.chrom + B.chrom < 1) continue;
        if (level >= 3 && !(r.lv3Note || B.lv3Note)) continue;
        return pack(key, H, [{ groups: gT, r: r, n: opt.top.length }, { groups: gB, r: B, n: opt.bottom.length }], tries, TL.split, function (out) {
          return { top: out[0].pitches, bottom: out[1].pitches, detail: { top: out[0].detail, bottom: out[1].detail } };
        });
      }
    }
    return null;
  }


  /* ===== 長題目：一句一句出（v.116 第三批第 3 步，作者 2026-12-28）=====
     8 小節以上：每 4 小節一句，不足 4 小節的部分併進最後一句（10＝4＋6）；同一個調。
     中間的句子半終止（結束在 V），最後一句照原本的正格終止（含最後一拍裡的 V–I）。
     每一句各自排和聲、旋律（兩聲部：低音再上方），句子第一個音要能接上一句最後一個音：
     音程、變化音／導音／七音的去向、跳進後級進（兩聲部另查跨句的平行、隱伏五八度與交錯關係）。
     句子之間不可以有連結線（練習頁出節奏時避開）。動機、曲式、轉調留到第 5 步。 */
  var LONG_BARS = 8;
  function phrasePlan(bars) { var n = Math.floor(bars / 4), out = []; for (var i = 0; i < n - 1; i++) out.push(4); out.push(bars - 4 * (n - 1)); return out; }
  function joinOK(pa, pb, mode, keyT, prevLeap, isBass) {
    var ld = Math.abs(pb.d - pa.d), ds = midiOf(pb) - midiOf(pa);
    if (pa.kt != null && ds === 0 && norm(midiOf(pa)) === norm(pa.kt + 11)) return false;   // 上一段的導音
    if (isBass) { if (!(intervalOK(pa, pb) || (ld === 7 && Math.abs(ds) === 12))) return false; }
    else { if (!intervalOK(pa, pb) || ld > 4) return false; }
    /* prevLeap＝上一句最後一步（有號的音級差）：三度以上跳進之後，上方級進（二度內）、低音級進或往回走 */
    if (Math.abs(prevLeap || 0) >= 3) { var mv = pb.d - pa.d; if (isBass ? !(ld <= 1 || Math.sign(mv) === -Math.sign(prevLeap)) : ld > 2) return false; }
    return tendOK(pa, pb, mode, keyT);
  }
  /* 跨句的兩聲部進行（同 counterpoint 的 pair） */
  function crossPair(t1, b1, t2, b2) {
    var I = function (p) { var m = midiOf(p); return { m: m, d: p.d, L: p.L, a: p.a }; };
    t1 = I(t1); b1 = I(b1); t2 = I(t2); b2 = I(b2);
    var perf = function (t, b) { var df = t.m - b.m, lv = ((t.d - b.d) % 7 + 7) % 7, s = ((df % 12) + 12) % 12; return (lv === 0 && s === 0) ? 8 : (lv === 4 && s === 7) ? 5 : 0; };
    if (t1.L === b2.L && t1.a !== b2.a) return false;
    if (b1.L === t2.L && b1.a !== t2.a) return false;
    if (t1.m === t2.m || b1.m === b2.m) return true;
    var p1 = perf(t1, b1), p2 = perf(t2, b2);
    if (p2 && p1 === p2) return false;
    if (p2 && Math.sign(t2.m - t1.m) === Math.sign(b2.m - b1.m) && Math.abs(t2.m - t1.m) > 2) return false;
    var lv1 = ((t1.d - b1.d) % 7 + 7) % 7;
    if (p2 === 5 && lv1 === 4 && ((t1.m - b1.m) % 12) === 6) return false;
    return true;
  }
  /* 跨句是跳進（三度以上）時，句子的第二個音：上方要級進（二度以內）；低音要級進或往回走 */
  function afterJoin(pa, P, isBass) {
    if (P.length < 2) return true;
    var pm = P[0].d - pa.d, mv = P[1].d - P[0].d;
    if (Math.abs(pm) < 3) return true;
    return isBass ? (Math.abs(mv) <= 1 || Math.sign(mv) === -Math.sign(pm)) : Math.abs(mv) <= 2;
  }
  /* kt＝這一段的主音（v.116 曲式：下一段換調時，上一段的導音照它自己的調檢查——不可以同音重複） */
  function endOf(r, kt) { var P = r.P, n = P.length, p = P[n - 1]; if (kt != null) p = Object.assign({}, p, { kt: kt }); return { p: p, leap: n >= 2 ? P[n - 1].d - P[n - 2].d : 0 }; }
  function halfTail(gs) { var g = gs[gs.length - 1]; return g.first ? g.beat : (g.covers.length ? g.covers[0] : g.beat); }
  /* 一句（tries 次）：回傳 { res（pack 的結果）, end（每個聲部最後一個音）} */
  function phraseOnce(two, key, sub, bars, last, prev, opt, deadline, pickup, pre, nextChk) {
    var level = opt.level || 1, bpb = opt.bpb, total = bars * bpb, repeat = opt.repeat !== false;
    var gs = sub.map(buildGroups);
    if (gs.some(function (g) { return !g.length; })) return null;
    var soft = softOf(gs, bpb), TRIES = 16;
    for (var tries = 0; tries < TRIES && Date.now() < deadline; tries++) {
      var strict = tries < TRIES * 0.5;   // 難度要求：先照規定，排不出來後半放寬
      var TL = last ? decideTail(gs[0], two ? gs[1] : null) : { tail: two ? Math.max(halfTail(gs[0]), halfTail(gs[1])) : halfTail(gs[0]), split: false };
      if (!TL) return null;
      var H = makeHarmony(key.mode, total, bpb, level, TL.tail, soft, !last, !!pickup, !!pre && /^(I|i)7?$/.test(pre.lastChord));
      if (!H) continue;
      if (pre && H.chords[0].name === pre.lastChord) continue;   // 反覆句：接在照抄的前兩小節後面，不可以同一個和絃
      if (strict && level === 2 && !H.lv2) continue;
      var extT = { half: !last, prev: prev ? prev[0].p : null, prevLeap: prev ? prev[0].leap : false };
      if (!two) {
        var r = tryGenerate(key, H, gs[0], opt.clef, level, repeat, null, pre ? pre.aug2 : 0, deadline, extT);
        if (!r) continue;
        if (strict && level === 2 && r.chrom < 1) continue;
        if (strict && level >= 3 && !r.lv3Note) continue;
        if (prev && !(joinOK(prev[0].p, r.P[0], key.mode, harmonyInfo(key, H).keyT, prev[0].leap, false) && afterJoin(prev[0].p, r.P, false))) continue;
        var kt1 = harmonyInfo(key, H).keyT;
        if (nextChk && strict && !nextChk([endOf(r, kt1)], [r.P], gs)) continue;   // 下一句是反覆句：結尾要接得上它照抄的開頭
        return { res: pack(key, H, [{ groups: gs[0], r: r, n: sub[0].length }], tries, TL.split, function (out) { return { pitches: out[0].pitches, detail: out[0].detail }; }), end: [endOf(r, kt1)], P: [r.P], gs: gs };
      }
      var extB = { half: !last, prev: prev ? prev[1].p : null, prevLeap: prev ? prev[1].leap : false };
      for (var bt = 0; bt < 6 && Date.now() < deadline; bt++) {
        var B = bassLine(key, H, gs[1], level, repeat, extB);
        if (!B) continue;
        if (pre && pre.aug2 && B.aug2) continue;   // 一句裡最多一個增二度（前兩小節已經有）
        var keyT = harmonyInfo(key, H).keyT;
        if (prev && !(joinOK(prev[1].p, B.P[0], key.mode, keyT, prev[1].leap, true) && afterJoin(prev[1].p, B.P, true))) continue;
        var cp = counterpoint(key, H, gs[0], gs[1], B.P, opt.diff);
        var r2 = tryGenerate(key, H, gs[0], 'treble', level, repeat, cp, B.aug2 + (pre ? pre.aug2 : 0), deadline, extT);
        if (!r2) continue;
        if (strict && level === 2 && r2.chrom + B.chrom < 1) continue;
        if (strict && level >= 3 && !(r2.lv3Note || B.lv3Note)) continue;
        if (prev && !(joinOK(prev[0].p, r2.P[0], key.mode, keyT, prev[0].leap, false) && afterJoin(prev[0].p, r2.P, false) && crossPair(prev[0].p, prev[1].p, r2.P[0], B.P[0]))) continue;
        if (nextChk && strict && !nextChk([endOf(r2, keyT), endOf(B, keyT)], [r2.P, B.P], gs)) continue;
        return { res: pack(key, H, [{ groups: gs[0], r: r2, n: sub[0].length }, { groups: gs[1], r: B, n: sub[1].length }], tries, TL.split, function (out) {
          return { top: out[0].pitches, bottom: out[1].pitches, detail: { top: out[0].detail, bottom: out[1].detail } };
        }), end: [endOf(r2, keyT), endOf(B, keyT)], P: [r2.P, B.P], gs: gs };
      }
    }
    return null;
  }
  /* ===== 曲式（v.116 第三批第 5 步，作者 2026-12-28）=====
     句子的角色：A＝新的句子；R＝反覆（前兩小節照抄來源句的節奏與音，後面重新寫）。
     2 句 a a′；3 句 a b a′；4 句 a a′ b a′ 或 a b a′ b′；5 句以上 a a′ ＋中間（新句、成對的 c c′）＋最後回到 a′。
     終止：A 半終止；不在最後的 R 正格終止（樂段）；最後一句一定回到原調正格終止。
     轉調：不在最後、也不是別句來源的句子（第 1 句除外）一半機率轉到近系調（大調→屬調、關係小調；小調→關係大調、屬小調），
     在新調正格終止；連續兩句轉調時留在同一個調；最後一句一定回原調。反覆句轉調時前兩小節仍是原調（照抄），後面在新調終止。
     需要練習頁的 opt.copyRhythm(來源拍, 目的拍, 拍數)：把節奏（含連結線）照抄過去並回傳新的整條 events；沒有就全部當新句子。 */
  function formPlan(P, canCopy) {
    var F = [];
    for (var i = 0; i < P; i++) F.push({ kind: 'A', src: -1 });
    if (!canCopy || P < 2) return F;
    var R = function (i, src) { F[i] = { kind: 'R', src: src }; };
    if (P === 2) R(1, 0);
    else if (P === 3) R(2, 0);
    else if (P === 4) { if (chance(0.5)) { R(1, 0); R(3, 0); } else { R(2, 0); R(3, 1); } }
    else {
      R(1, 0); R(P - 1, 0);
      var i = 2, M = P - 3;
      if (M % 2) i++;                 // 單獨的新句子
      for (; i + 1 <= P - 2; i += 2) R(i + 1, i);   // 成對 c c′
    }
    return F;
  }
  function relatedKey(key) {
    var LI = LET.indexOf(key.L), tpc = norm(PC[key.L] + key.a);
    var cand = key.mode === 'major' ? [[4, 7, 'major'], [5, 9, 'minor']] : [[2, 3, 'major'], [4, 7, 'minor']];
    var out = [];
    cand.forEach(function (c) {
      var L = LET[(LI + c[0]) % 7], pc = norm(tpc + c[1]);
      KEYS.forEach(function (k) { if (k.L === L && k.mode === c[2] && norm(PC[k.L] + k.a) === pc) out.push(k); });
    });
    return out.length ? pick(out) : null;
  }
  /* opt.reroll(q, startBeat, bars)：某一句排不出來時，請練習頁重抽那一句（反覆句只重抽後半）的節奏，回傳新的整條 events（兩聲部 { top, bottom }）；
     結果的 res.rerolled＝true 表示節奏改過，練習頁要用改過的節奏（它自己記著）。 */
  function generateLong(opt, two) {
    var bpb = opt.bpb, plan = opt.pickup ? phrasePlan(opt.bars - 1) : phrasePlan(opt.bars);
    if (opt.pickup) plan[0] += 1;   // 弱起：第一句多含弱起小節
    var key = opt.key || pick(keyPool(opt.range || 'all', opt.mode || 'both'));
    var deadline = Math.min(opt.deadline || Infinity, Date.now() + 25000);
    var lists = two ? [opt.top || [], opt.bottom || []] : [opt.events || []];
    var F = formPlan(plan.length, !!opt.copyRhythm && !opt.noForm), isSrc = {};
    F.forEach(function (f) { if (f.kind === 'R') isSrc[f.src] = 1; });
    F.forEach(function (f, i) {
      var lastQ = i === F.length - 1;
      f.key = key; f.cad = (lastQ || f.kind === 'R') ? 'pac' : 'half';
      if (!lastQ && i > 0 && !isSrc[i] && !(f.kind === 'R' && f.src === 0 && F.length <= 3) && chance(0.5)) {
        var k2 = F[i - 1].key !== key ? F[i - 1].key : relatedKey(key); if (k2) { f.key = k2; f.cad = 'pac'; }   // 連續兩句轉調：留在同一個調
      }
    });
    /* 切句：每句的音（位置改成從句首算）；句首的音不可以是連結線的延續 */
    var makeCuts = function (lists) {
      var cuts = [], b0 = 0;
      for (var p = 0; p < plan.length; p++) {
        var s0 = b0 * bpb, e0 = (b0 + plan[p]) * bpb, sub = [], offs = [];
        for (var v = 0; v < lists.length; v++) {
          var L = [], off = -1;
          lists[v].forEach(function (e, i) { if (e.pos >= s0 - EPS && e.pos < e0 - EPS) { if (off < 0) off = i; L.push({ pos: e.pos - s0, end: e.end - s0, tied: e.tied }); } });
          if (!L.length || (p > 0 && L[0].tied)) return null;
          L[0] = Object.assign({}, L[0], { tied: false });
          sub.push(L); offs.push(off);
        }
        cuts.push({ sub: sub, offs: offs, start: s0, bars: plan[p] });
        b0 += plan[p];
      }
      return cuts;
    };
    var cuts = makeCuts(lists);
    if (!cuts) return null;
    var srcOff = function (q) { return (F[q].src === 0 && opt.pickup) ? 1 : 0; };   // 弱起：來源從第一個完整小節抄
    /* 反覆句的前兩小節：照抄來源句的音（每個起音群組對到來源同一個位置的音）。回傳 { units, end, P } 或 null */
    var prefixOf = function (q) {
      var src = parts[F[q].src], so = srcOff(q) * bpb, lim = 2 * bpb, sc = cuts[F[q].src], dc = cuts[q];
      var res = { pitches: [], detail: [], labels: [], segs: [], tries: 0, split: false }, Ps = [], subs = [], offs = [], aug2 = 0;
      var sres = src.res, keyS = src.unitKey;
      for (var v = 0; v < dc.sub.length; v++) {
        var dEv = dc.sub[v].filter(function (e) { return e.pos < lim - EPS; });
        var sEvIdx = [], sAll = sc.sub[v];
        sAll.forEach(function (e, i) { if (e.pos >= so - EPS && e.pos < so + lim - EPS) sEvIdx.push(i); });
        if (dEv.length !== sEvIdx.length || !dEv.length) return null;
        for (var j = 0; j < dEv.length; j++) if (Math.abs(dEv[j].pos - (sAll[sEvIdx[j]].pos - so)) > EPS || (j > 0 && !!dEv[j].tied !== !!sAll[sEvIdx[j]].tied)) return null;
        var sP = src.P[v], sG = src.gs[v], gOf = function (ei) { for (var g = 0; g < sG.length; g++) if (sG[g].members.indexOf(ei) >= 0) return g; return -1; };
        var dG = buildGroups(dEv), P = dG.map(function (g) { return sP[gOf(sEvIdx[g.members[0]])]; });
        if (P.some(function (x) { return !x; })) return null;
        for (var w = 0; w + 1 < P.length; w++) if (isAug2(P[w], P[w + 1])) aug2++;
        var sPit = two ? (v ? sres.bottom : sres.top) : sres.pitches;
        var pit = dEv.map(function (e, j) { return Object.assign({}, sPit[sEvIdx[j]]); });
        var sDet = two ? (v ? sres.detail.bottom : sres.detail.top) : sres.detail;
        var det = dG.map(function (g, gi) { var y = Object.assign({}, sDet[gOf(sEvIdx[g.members[0]])]);
          y.pos = g.pos; y.end = g.end; y.beat = g.beat; y.members = g.members; y.covers = (y.covers || []).map(function (c) { return { beat: c.beat - so, pcs: c.pcs }; }).filter(function (c) { return c.beat < lim - EPS; }); return y; });
        if (two) { if (v) { res.bottom = pit; res.detail.bottom = det; } else { res.top = pit; res.detail = { top: det }; } }
        else { res.pitches = pit; res.detail = det; }
        Ps.push(P); subs.push(dEv); offs.push(dc.offs[v]);
      }
      if (two) res.detail.bottom = res.detail.bottom || [];
      sres.segs.forEach(function (g) { if (g.end > so + EPS && g.start < so + lim - EPS) { var y = Object.assign({}, g); y.start = Math.max(0, y.start - so); y.end = Math.min(y.end - so, lim); res.segs.push(y); } });
      res.labels = res.segs.map(function (g) { return { beat: g.start, name: g.name }; });   // 來源的和絃從前面延續過來時，切齊在開頭
      if (!res.segs.length || res.segs[0].start > EPS) return null;   // 第一拍要有和絃（來源在這裡有換和絃）
      return { res: res, P: Ps, end: Ps.map(function (P) { return endOf({ P: P }, norm(PC[keyS.L] + keyS.a)); }), aug2: aug2, lastChord: res.segs[res.segs.length - 1].name, unitKey: keyS, offs: offs, subs: subs };
    };
    /* 後半：從第 2 小節開始的音（位置從後半開頭算）；開頭不可以是連結線的延續 */
    var suffixSub = function (q) {
      var lim = 2 * bpb, out = [], offs = [];
      for (var v = 0; v < cuts[q].sub.length; v++) {
        var L = [], first = -1;
        cuts[q].sub[v].forEach(function (e, i) { if (e.pos >= lim - EPS) { if (first < 0) first = i; L.push({ pos: e.pos - lim, end: e.end - lim, tied: e.tied }); } });
        if (!L.length || L[0].tied) return null;
        out.push(L); offs.push(cuts[q].offs[v] + first);
      }
      return { sub: out, offs: offs };
    };
    /* 來源句（P、gs）在 so 位置開始的頭兩個起音群組的音：第一個是蓋到 so 的那一個 */
    var headOf = function (P, gs, so) {
      var g0 = -1; for (var g = 0; g < gs.length; g++) if (gs[g].pos <= so + EPS) g0 = g;
      if (g0 < 0) return null;
      return P.slice(g0, g0 + 2);
    };
    var nextChkFor = function (q) {   // 第 q 句排好後，下一句是反覆句時檢查接不接得上（來源已經排好，或來源就是第 q 句）
      var n = q + 1; if (n >= F.length || F[n].kind !== 'R') return null;
      var src = F[n].src, so = srcOff(n) * bpb;
      return function (end, Ps, gs) {
        var heads = [];
        for (var v = 0; v < end.length; v++) {
          var h = src === q ? headOf(Ps[v], gs[v], so) : (parts[src] && parts[src].P ? headOf(parts[src].P[v], parts[src].gs[v], so) : null);
          if (!h) return true;   // 算不出來就交給後面
          heads.push(h);
        }
        for (var w = 0; w < end.length; w++) if (!(joinOK(end[w].p, heads[w][0], key.mode, norm(PC[key.L] + key.a), end[w].leap, w === 1) && afterJoin(end[w].p, heads[w], w === 1))) return false;
        return end.length < 2 || crossPair(end[0].p, end[1].p, heads[0][0], heads[1][0]);
      };
    };
    var joinPre = function (prev, pf, k) {
      var keyT = norm(PC[k.L] + k.a);
      for (var v = 0; v < pf.P.length; v++) if (!(joinOK(prev[v].p, pf.P[v][0], k.mode, keyT, prev[v].leap, v === 1) && afterJoin(prev[v].p, pf.P[v], v === 1))) return false;
      return pf.P.length < 2 || crossPair(prev[0].p, prev[1].p, pf.P[0][0], pf.P[1][0]);
    };
    /* 一句排不出來：先重抽這一句的節奏；還是不行就退回上一句重排（上一句的結尾換了，這一句才接得上） */
    var tries = 0, rerolled = false, parts = [], q = 0, fails = {}, copied = {};
    while (q < cuts.length && Date.now() < deadline) {
      var prev = q ? parts[q - 1].end : null, got = null, f = F[q], lastQ = q === cuts.length - 1;
      var toA = function (x) { var g = F[x]; g.kind = 'A'; if (g.key === key && x < cuts.length - 1) g.cad = 'half'; };
      if (f.kind === 'R') {
        if (copied[q] !== parts[f.src]) {   // 來源（重）排過 → 重新照抄節奏
          var nl0 = opt.copyRhythm(cuts[f.src].start + srcOff(q) * bpb, cuts[q].start, 2 * bpb);
          var nc0 = nl0 ? makeCuts(two ? [nl0.top, nl0.bottom] : [nl0]) : null;
          if (!nc0) { f.kind = 'A'; if (f.key === key && !lastQ) f.cad = 'half'; continue; }
          cuts = nc0; rerolled = true; copied[q] = parts[f.src];
        }
        var pf = prefixOf(q);
        if (!pf) { f.kind = 'A'; if (f.key === key && !lastQ) f.cad = 'half'; continue; }
        if (prev && !joinPre(prev, pf, key)) { toA(q); continue; }   // 上一句的結尾接不上照抄的開頭：這一句改成新句子
        var sfx = null;
        for (var a2 = 0; a2 < 4 && !sfx && Date.now() < deadline; a2++) {
          var ss = suffixSub(q);
          if (ss) sfx = phraseOnce(two, f.key, ss.sub, cuts[q].bars - 2, f.cad === 'pac', pf.end, opt, deadline, false, pf, nextChkFor(q));
          if (!sfx && opt.reroll && a2 % 2 === 1) {
            var nl2 = opt.reroll(q, cuts[q].start + 2 * bpb, cuts[q].bars - 2);
            var nc2 = nl2 ? makeCuts(two ? [nl2.top, nl2.bottom] : [nl2]) : null;
            if (nc2) { cuts = nc2; rerolled = true; }
          }
          if (!opt.reroll && a2 >= 2) break;
        }
        if (sfx) {
          var ss2 = suffixSub(q);
          tries += sfx.res.tries;
          parts[q] = { units: [{ res: pf.res, start: cuts[q].start, offs: pf.offs, key: pf.unitKey, bars: 2, cad: null },
                               { res: sfx.res, start: cuts[q].start + 2 * bpb, offs: ss2.offs, key: f.key, bars: cuts[q].bars - 2, cad: f.cad }],
                       end: sfx.end, P: null, gs: null, unitKey: f.key, res: null };
          parts.length = q + 1; q++; continue;
        }
        toA(q); continue;   // 後半排不出來（前兩小節是固定的，退回上一句也沒用）：這一句改成新句子
      }
      for (var a = 0; a < 8 && !got && Date.now() < deadline; a++) {
        got = phraseOnce(two, f.key, cuts[q].sub, cuts[q].bars, f.cad === 'pac', prev, opt, deadline, q === 0 && !!opt.pickup, null, nextChkFor(q));
        if (!got && opt.reroll && a % 2 === 1) {   // 同一個節奏試兩次都不行 → 重抽這一句的節奏
          var nl = opt.reroll(q, cuts[q].start, cuts[q].bars);
          var nc = nl ? makeCuts(two ? [nl.top, nl.bottom] : [nl]) : null;
          if (nc) { cuts = nc; rerolled = true; }
        }
        if (!opt.reroll && a >= 2) break;
      }
      if (got) {
        tries += got.res.tries;
        got.unitKey = f.key;
        got.units = [{ res: got.res, start: cuts[q].start, offs: cuts[q].offs, key: f.key, bars: cuts[q].bars, cad: f.cad, pk: q === 0 && !!opt.pickup }];
        parts[q] = got; parts.length = q + 1; q++; continue;
      }
      fails[q] = (fails[q] || 0) + 1;
      if (G.__longDebug) G.__longDebug.push(q);
      q = Math.max(0, q - 1); parts.length = q;
    }
    if (q >= cuts.length) {
      var res = mergeParts(parts, cuts, two, key, tries); res.rerolled = rerolled;
      res.phrases = cuts.map(function (c, i) { return { start: c.start, bars: c.bars, form: F[i].kind, src: F[i].src, key: F[i].key, cad: F[i].cad }; });
      return res;
    }
    return null;
  }
  /* 把每一段（unit：一句，或反覆句的前兩小節／後半）的結果接起來：位置加回段首、members 加回音的序號 */
  function mergeParts(parts, cuts, two, key, tries) {
    var shiftDet = function (d, s0, off) { return d.map(function (x) { var y = Object.assign({}, x);
      y.pos += s0; y.end += s0; y.beat += s0; y.covers = x.covers.map(function (c) { return { beat: c.beat + s0, pcs: c.pcs }; });
      y.members = x.members.map(function (m) { return m + off; }); return y; }); };
    var units = []; parts.forEach(function (pt) { units = units.concat(pt.units); });
    var res = { key: key, keyName: keyName(key), tries: tries, split: units[units.length - 1].res.split, labels: [], segs: [],
      units: units.map(function (u) { return { start: u.start, bars: u.bars, key: u.key, cad: u.cad, pk: !!u.pk }; }) };
    if (two) { res.top = []; res.bottom = []; res.detail = { top: [], bottom: [] }; } else { res.pitches = []; res.detail = []; }
    units.forEach(function (u) {
      var r = u.res, s0 = u.start;
      if (two) {
        res.top = res.top.concat(r.top); res.bottom = res.bottom.concat(r.bottom);
        res.detail.top = res.detail.top.concat(shiftDet(r.detail.top, s0, u.offs[0]));
        res.detail.bottom = res.detail.bottom.concat(shiftDet(r.detail.bottom, s0, u.offs[1]));
      } else { res.pitches = res.pitches.concat(r.pitches); res.detail = res.detail.concat(shiftDet(r.detail, s0, u.offs[0])); }
      r.labels.forEach(function (l) { res.labels.push({ beat: l.beat + s0, name: l.name }); });
      r.segs.forEach(function (g) { var y = Object.assign({}, g); y.start += s0; y.end += s0; res.segs.push(y); });
    });
    return res;
  }

  function pack(key, H, voices, tries, split, shape) {
    var HI = harmonyInfo(key, H);
    var out = voices.map(function (v) {
      var pitches = new Array(v.n);
      v.groups.forEach(function (g, gi) { var p = v.r.P[gi]; g.members.forEach(function (m) { pitches[m] = { step: p.L, oct: p.o, acc: ACC[String(p.a - 0)] || 'n' }; }); });
      var detail = v.groups.map(function (g, gi) { var p = v.r.P[gi], c = H.chords[HI.segAt(g.pos)];
        return { pos: g.pos, end: g.end, beat: g.beat, first: HI.isHead(g.pos), covers: g.covers.map(function (b) { return { beat: b, pcs: HI.pcs(H.chords[HI.segAt(b)]) }; }),
                 chord: c.name, pcs: HI.pcs(c), sevpc: p.sev ? norm(HI.keyT + c.tones[3].semi) : null, cnct: !!p.cnct, members: g.members }; });
      return { pitches: pitches, detail: detail };
    });
    var res = shape(out);
    res.key = key; res.keyName = keyName(key); res.tries = tries + 1; res.split = split;
    res.labels = H.chords.map(function (c, i) { return { beat: H.segs[i].beat, name: c.name }; });
    res.segs = H.chords.map(function (c, i) { return { start: H.segs[i].beat, end: H.segs[i].beat + H.segs[i].len, name: c.name, pcs: HI.pcs(c),
      sevpc: c.sev ? norm(HI.keyT + c.tones[3].semi) : null, cad64: !!c.cad64 }; });
    return res;
  }

  /* 音級 k 在和絃 c 裡的拼法（和絃音照和絃，其他照音階） */
  function spell(key, lad, k, c) {
    var sm = keyAccMap(key), sc = key.mode === 'major' ? MAJ : MIN, SA = { n: 0, '#': 1, b: -1 };
    var p = lad[k], semi = sc[p.deg], chordTone = false, isSev = false;
    for (var q = 0; q < c.tones.length; q++) if (c.tones[q].deg === p.deg) { semi = norm(c.tones[q].semi); chordTone = true; isSev = c.sev && q === 3; }
    var alt = norm(semi - sc[p.deg]); if (alt > 6) alt -= 12;
    return { L: p.L, o: p.o, d: p.d, deg: p.deg, a: SA[sm[p.L]] + alt, alt: alt, ct: chordTone, sev: isSev, chord: c };
  }
  function ladder(key, clef) {
    var tLI = LET.indexOf(key.L), lo = RANGE[clef][0], hi = RANGE[clef][1], lad = [];
    for (var d = lo; d <= hi; d++) lad.push({ d: d, L: LET[d % 7], o: Math.floor(d / 7), deg: (d % 7 - tLI + 7) % 7 });
    return lad;
  }

  /* ext（長題目的一句，v.116）：half＝這一句半終止（最後一個音是 V 的 5 級或 2 級音，前面照一般走法）；
     prev＝上一句最後一個音（拼好的音），prevLeap＝上一句最後是不是跳進（三度以上）→ 這一句第一個音要能接上 */
  function melody(key, H, groups, clef, level, repeat, cp, aug2Base, ext) {
    var mode = key.mode, sc = mode === 'major' ? MAJ : MIN;
    var lad = ladder(key, clef), HI = harmonyInfo(key, H);
    var N = groups.length;
    var chordOf = function (gi) { return H.chords[HI.segAt(groups[gi].pos)]; };
    var hd = groups.map(function (g) { return HI.isHead(g.pos); });
    var degSet = function (c) { return c.tones.map(function (t) { return t.deg; }); };
    var spots = function (c) { var ds = degSet(c); return lad.map(function (p, k) { return ds.indexOf(p.deg) >= 0 ? k : -1; }).filter(function (k) { return k >= 0; }); };
    var chromDegs = function (c) { return c.tones.filter(function (t) { var dl = norm(t.semi - sc[t.deg]); return dl !== 0 && !(mode === 'minor' && (t.deg === 5 || t.deg === 6) && dl === 1); }).map(function (t) { return t.deg; }); };
    var coverOK = function (gi, k) {   // 延續經過的拍頭：也要是那一拍和絃的和絃音（音級）
      return groups[gi].covers.every(function (b) { var c = H.chords[HI.segAt(b)]; return degSet(c).indexOf(lad[k].deg) >= 0; });
    };
    var prov = function (gi, k) { return spell(key, lad, k, chordOf(gi)); };
    /* 和前一個音之間：沒有增減音程跳進、變化音／七音解決、小調導音（整條最後還會再檢查一次） */
    var pairOK = function (gi, k, prevK) {
      if (prevK == null) return true;
      var pa = prov(gi - 1, prevK), pb = prov(gi, k);
      if (!intervalOK(pa, pb)) return false;
      return tendOK(pa, pb, mode, HI.keyT);
    };
    var cpOK = function (gi, k, prevK) { return pairOK(gi, k, prevK) && (!cp || cp.ok(gi, prov(gi, k), prevK == null ? null : prov(gi - 1, prevK))); };

    var walk = Math.max(0, N - 2);
    var shuffle = function (arr) { for (var i = arr.length - 1; i > 0; i--) { var j = rnd(i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
    /* 第 i 個音的候選（依偏好排序）；排不下去就往回退（深度優先，有次數上限） */
    var candList = function (i, idx) {
      var g = groups[i], c = chordOf(i), prev = i ? idx[i - 1] : null;
      if (i === 0) return shuffle(spots(c).filter(function (k) { return lad[k].deg !== 6 && k > 1 && k < lad.length - 2 && coverOK(0, k) && cpOK(0, k, null) && (!ext || !ext.prev || joinOK(ext.prev, prov(0, k), mode, HI.keyT, ext.prevLeap, false)); }));
      var lastLeap = i >= 2 ? Math.abs(idx[i - 1] - idx[i - 2]) : 0, lastDir = i >= 2 ? Math.sign(idx[i - 1] - idx[i - 2]) : 0;
      if (i === 1 && ext && ext.prev) { var jd = lad[idx[0]].d - ext.prev.d; lastLeap = Math.abs(jd); lastDir = Math.sign(jd); }   // 跨句的跳進
      var maxStep = lastLeap >= 3 ? 2 : (g.first ? 5 : 4);
      var A = shuffle(spots(c).filter(function (k) { return Math.abs(k - prev) <= maxStep && (repeat || k !== prev) && coverOK(i, k) && cpOK(i, k, prev); }));
      var chromFirst = chance(0.6), oppFirst = lastLeap >= 3 && chance(0.75), cd = chromDegs(c);
      var score = function (k) { var v = 0; if (k === prev) v -= 10; if (chromFirst && cd.indexOf(lad[k].deg) >= 0) v += 2; if (oppFirst && Math.sign(k - prev) === -lastDir) v += 1; return v; };
      A.sort(function (x, y) { return score(y) - score(x); });
      if (hd[i] || g.covers.length) return A;
      var mag = chance(0.75) ? 1 : 2; if (mag > maxStep) mag = maxStep;
      var dir = lastLeap >= 3 ? -lastDir : (chance(0.5) ? -1 : 1);
      var Bs = [prev + dir * mag, prev - dir * mag, prev + dir * (3 - mag), prev - dir * (3 - mag)].filter(function (k, q, arr) {
        return arr.indexOf(k) === q && k >= 0 && k < lad.length && Math.abs(k - prev) <= maxStep && cpOK(i, k, prev); });
      return chance(0.5) ? A.concat(Bs.filter(function (k) { return A.indexOf(k) < 0; })) : Bs.concat(A.filter(function (k) { return Bs.indexOf(k) < 0; }));
    };
    var tonics = lad.map(function (p, k) { return p.deg === 0 ? k : -1; }).filter(function (k) { return k >= 0; });
    var cadence = function (idx) {
      var cands = [];
      tonics.forEach(function (t) {
        if (!coverOK(N - 1, t)) return;
        if (hd[N - 1] && degSet(chordOf(N - 1)).indexOf(0) < 0) return;
        if (N === 1) { if (cpOK(0, t, null)) cands.push([null, t]); return; }
        [-1, 1].forEach(function (dd) {
          var pen = t + dd; if (pen < 0 || pen >= lad.length) return;
          var pv = walk > 0 ? idx[walk - 1] : null;
          if (walk > 0) { var pl = walk >= 2 ? Math.abs(idx[walk - 1] - idx[walk - 2]) : 0;
            if (Math.abs(pen - pv) > (pl >= 3 ? 2 : (groups[walk].first ? 5 : 4))) return;
            if (!repeat && pen === pv) return; }
          if (N === 2 && lad[pen].deg === 6) return;
          if (hd[N - 2] && degSet(chordOf(N - 2)).indexOf(lad[pen].deg) < 0) return;   /* 從拍子中間連過來的長音：看它經過的拍頭（coverOK） */
          if (!coverOK(N - 2, pen)) return;
          if (!cpOK(N - 2, pen, pv) || !cpOK(N - 1, t, pen)) return;
          cands.push([pen, t]);
        });
      });
      return cands;
    };
    var half = !!(ext && ext.half) && N >= 2;
    if (half) {
      walk = N - 1;
      cadence = function (idx) {   // 半終止：最後一個音
        var prev = idx[N - 2], pl = N >= 3 ? Math.abs(idx[N - 2] - idx[N - 3]) : 0, ms = pl >= 3 ? 2 : (groups[N - 1].first ? 5 : 4);
        return lad.map(function (p, k) { return k; }).filter(function (k) {
          return (lad[k].deg === 4 || lad[k].deg === 1) && (!hd[N - 1] || degSet(chordOf(N - 1)).indexOf(lad[k].deg) >= 0) && coverOK(N - 1, k)
            && Math.abs(k - prev) <= ms && (repeat || k !== prev) && cpOK(N - 1, k, prev);
        }).map(function (k) { return [k]; });
      };
    }
    var idx = [], stack = [], budget = cp ? 600 : 150, done = null;
    if (walk === 0) { var c0 = cadence([]); if (c0.length) done = c0; }
    else {
      stack.push(candList(0, idx));
      while (stack.length && budget-- > 0) {
        var top = stack[stack.length - 1];
        if (!top.length) { stack.pop(); idx.pop(); continue; }
        var k = top.shift(); idx[stack.length - 1] = k; idx.length = stack.length;
        if (stack.length === walk) { var cs = cadence(idx); if (cs.length) { done = cs; break; } idx.pop(); continue; }
        stack.push(candList(stack.length, idx));
      }
    }
    if (!done) return null;
    var cc = pick(done);
    if (half) { idx = idx.slice(0, walk); idx.push(cc[0]); }
    else if (N === 1) idx = [cc[1]]; else { idx = idx.slice(0, walk); idx.push(cc[0]); idx.push(cc[1]); }
    var r = finishLine(key, H, HI, groups, lad, idx, level, repeat, false, aug2Base);
    if (!r) return null;
    if (cp && !cp.all(r.P)) return null;
    return r;
  }

  /* 拼音、小調曲調音階、半音和聲外音（上方 Lv.3），再整條檢查 */
  function finishLine(key, H, HI, groups, lad, idx, level, repeat, isBass, aug2Base) {
    var mode = key.mode;
    var P = idx.map(function (k, i) { var p = spell(key, lad, k, H.chords[HI.segAt(groups[i].pos)]); p.gi = i; p.pos = groups[i].pos; p.end = groups[i].end; return p; });
    if (mode === 'minor') {
      for (var j = 0; j < P.length; j++) { var q1 = P[j], nx = P[j + 1];
        if (q1.deg === 6 && q1.alt === 0 && nx && nx.d === q1.d + 1 && nx.alt === 0 && !q1.ct) { q1.a += 1; q1.alt = 1; } }
      for (var j2 = P.length - 1; j2 >= 0; j2--) { var q2 = P[j2], n2 = P[j2 + 1];
        if (q2.deg === 5 && q2.alt === 0 && n2 && n2.d === q2.d + 1 && n2.alt === 1) { if (q2.ct) return null; q2.a += 1; q2.alt = 1; } }
    }
    var chromNCT = false;
    if (level >= 3 && !isBass) {
      for (var u = 1; u + 1 < P.length; u++) {
        var A = P[u - 1], B = P[u], Cn = P[u + 1];
        if (B.ct || B.alt !== 0 || HI.isHead(groups[u].pos) || groups[u].covers.length || chromNCT) continue;
        var mA = midiOf(A), mC = midiOf(Cn);
        if (B.d === A.d && Cn.d === A.d + 1 && mC - mA === 2 && chance(0.6)) { B.a += 1; B.alt = 1; B.cnct = true; chromNCT = true; }
        else if (B.d === A.d - 1 && Cn.d === A.d && mA === mC && mA - midiOf(B) === 2 && chance(0.6)) { B.a += 1; B.alt = 1; B.cnct = true; chromNCT = true; }
      }
    }
    var aug2 = aug2Base || 0;
    for (var w = 0; w + 1 < P.length; w++) if (isAug2(P[w], P[w + 1])) aug2++;
    if (aug2 > 1) return null;
    for (var m = 0; m < P.length; m++) {
      var a1 = P[m], b1 = P[m + 1];
      var raisedVsKey = a1.alt > 0 && !(mode === 'minor' && (a1.deg === 5 || a1.deg === 6) && a1.alt === 1);
      var lowered = a1.alt < 0;
      /* 延續經過的拍頭：實際音高要在那一拍的和絃裡 */
      var pcA = norm(midiOf(a1));
      for (var cv = 0; cv < groups[m].covers.length; cv++) {
        if (HI.pcs(H.chords[HI.segAt(groups[m].covers[cv])]).indexOf(pcA) < 0) return null;
      }
      if (b1) {
        var ds = midiOf(b1) - midiOf(a1);
        if (!repeat && ds === 0) return null;
        if (!tendOK(a1, b1, mode, HI.keyT)) return null;
        if (mode === 'minor' && a1.deg === 5 && a1.alt === 1 && !a1.ct && !(b1.d === a1.d + 1 && b1.alt === 1)) return null;
        var ld = Math.abs(b1.d - a1.d), mv = b1.d - a1.d;
        if (isBass) {
          /* 低音：最大八度；四度以上跳進之後往回走或級進 */
          if (!(intervalOK(a1, b1) || (ld === 7 && Math.abs(ds) === 12))) return null;
          if (m > 0) { var pm = a1.d - P[m - 1].d; if (Math.abs(pm) >= 3 && !(ld <= 1 || Math.sign(mv) === -Math.sign(pm))) return null; }
        } else {
          if (!intervalOK(a1, b1)) return null;
          if (ld > (groups[m + 1].first ? 5 : 4)) return null;
          if (m > 0 && Math.abs(a1.d - P[m - 1].d) >= 3 && ld > 2) return null;
        }
      } else if (raisedVsKey || lowered) return null;
    }
    var chrom = 0, lv3Note = false;
    P.forEach(function (q) {
      var ex = mode === 'minor' && (q.deg === 5 || q.deg === 6) && q.alt === 1;
      if (q.alt !== 0 && !ex) { chrom++; if (q.cnct || q.chord.n6 || q.chord.aug6 || q.chord.borrowed || q.chord.chain) lv3Note = true; }
    });
    return { P: P, aug2: aug2, chrom: chrom, lv3Note: lv3Note };
  }

  /* ===== 低音（作者 2026-12-27）=====
     換和絃的拍頭以根音為主、也有第一轉位；六四和絃三種用法：終止 I64、經過（I–V64–I6、反過來）、持續（I–IV64–I）。
     七和絃只用原位、第一轉位（七音不在低音）；減三和絃（vii°、ii°）只用第一轉位；拿坡里用三音、增六用 ♭6。
     拍子中間以和絃音為主，偶爾調內經過音、鄰音（比上方少）。跳進最大八度，四度以上跳進後往回走或級進。
     倒數第二個和絃 V 可以原位或 V6；最後一個音 1 或 3。 */
  function bassLine(key, H, groups, level, repeat, ext) {
    var mode = key.mode, lad = ladder(key, 'bass'), HI = harmonyInfo(key, H), C = H.chords, n = C.length;
    var N = groups.length;
    var rootDeg = function (c) { return c.tones[0].deg; }, thirdDeg = function (c) { return c.tones[1].deg; };
    /* 每個和絃段的低音可用音級，與六四和絃套組 */
    var allowed = C.map(function (c) {
      if (c.cad64) return [4];
      if (c.aug6) return [c.tones[0].deg];
      if (c.n6) return [thirdDeg(c)];
      var dimTriad = !c.sev && norm(c.tones[2].semi - c.tones[0].semi) === 6;
      if (dimTriad) return [thirdDeg(c)];
      return [rootDeg(c), thirdDeg(c)];
    });
    var six4 = {};   // 段 → 'pass' | 'pedal'
    for (var i = 1; i + 1 <= n - 3 + 1 && i + 1 < n - 1; i++) {
      var A = C[i - 1], X = C[i], Bc = C[i + 1];
      var tonic = function (c) { return !c.sec && !c.borrowed && !c.cad64 && c.r === 0 && !c.sev && !c.n6 && !c.aug6; };
      if (!tonic(A) || !tonic(Bc) || X.sev || X.sec !== undefined || X.borrowed) continue;
      if (X.r === 4 && chance(0.5)) { six4[i] = 'pass'; allowed[i] = [(X.r + 4) % 7]; }
      else if (X.r === 3 && repeat && chance(0.5)) { six4[i] = 'pedal'; allowed[i] = [0]; }
    }
    var degSet = function (c) { return c.tones.map(function (t) { return t.deg; }); };
    var chordAt = function (x) { return C[HI.segAt(x)]; };
    /* 這個群組占到的拍頭（起音拍頭、換和絃點、延續經過的拍頭）各自的可用音級交集 */
    var headAllowed = function (g) {
      var hs = []; if (HI.isHead(g.pos)) hs.push(g.pos); g.covers.forEach(function (b) { hs.push(b); });
      if (!hs.length) return null;
      var set = null;
      hs.forEach(function (x) { var a = allowed[HI.segAt(x)]; set = set ? set.filter(function (d) { return a.indexOf(d) >= 0; }) : a.slice(); });
      return set;
    };
    var weight = function (k, prev, g) {
      var w = 1, mv = prev == null ? 0 : Math.abs(k - prev);
      if (prev != null) w = mv === 0 ? 0.6 : mv === 1 ? 1.2 : mv <= 4 ? 2.2 : mv === 7 ? 0.8 : 0.6;
      var c = chordAt(g.pos);
      if (HI.isStart(g.pos) && lad[k].deg === rootDeg(c)) w *= 2.2;
      return w;
    };
    var wpick = function (arr, wf) { var tot = 0, ws = arr.map(function (x) { var v = wf(x); tot += v; return v; }); var r = Math.random() * tot;
      for (var i = 0; i < arr.length; i++) { r -= ws[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };
    var sp = function (gi, k) { return spell(key, lad, k, C[HI.segAt(groups[gi].pos)]); };
    /* 和前一個音之間的檢查（音程、跳進後、變化音解決），排候選時就先擋掉 */
    var stepOK = function (gi, k, idx) {
      if (gi === 0) return true;
      var pk = idx[gi - 1], pa = sp(gi - 1, pk), pb = sp(gi, k), ds = midiOf(pb) - midiOf(pa), ld = Math.abs(pb.d - pa.d), mv = pb.d - pa.d;
      if (!(intervalOK(pa, pb) || (ld === 7 && Math.abs(ds) === 12))) return false;
      if (!repeat && ds === 0) return false;
      var pm = gi >= 2 ? pk - idx[gi - 2] : (gi === 1 && ext && ext.prev ? pa.d - ext.prev.d : 0);   // 跨句的跳進也算
      if (Math.abs(pm) >= 3 && !(ld <= 1 || Math.sign(mv) === -Math.sign(pm))) return false;
      return tendOK(pa, pb, mode, HI.keyT);
    };
    var candList = function (gi, idx, pend) {
      var g = groups[gi], prev = gi ? idx[gi - 1] : null, ha = headAllowed(g), si = HI.segAt(g.pos), c = C[si], all = lad.map(function (p, k) { return k; });
      var pool;
      if (gi === 0) { var sd = (ha && ha.indexOf(0) < 0 && ha.indexOf(2) < 0) ? [ha[0]] : [0, 2];   // 弱起拍是 V：從 V 的根音開始
        pool = all.filter(function (k) { return sd.indexOf(lad[k].deg) >= 0 && k <= 9 && (!ha || ha.indexOf(lad[k].deg) >= 0); }); }
      else if (ha) pool = all.filter(function (k) { return ha.indexOf(lad[k].deg) >= 0; });
      else {
        var ct = all.filter(function (k) { return degSet(c).indexOf(lad[k].deg) >= 0; });
        var st = [prev - 1, prev + 1].filter(function (k) { return k >= 0 && k < lad.length && ct.indexOf(k) < 0; });
        pool = chance(0.75) ? ct.concat(st) : st.concat(ct);
      }
      var s4 = (gi > 0 && HI.isStart(g.pos)) ? six4[si] : null;
      var cand = pool.filter(function (k) {
        if (gi > 0 && Math.abs(k - prev) > 7) return false;
        if (s4 === 'pass' && !(Math.abs(k - prev) === 1 && (lad[prev].deg === 0 || lad[prev].deg === 2))) return false;
        if (s4 === 'pedal' && !(k === prev && lad[prev].deg === 0)) return false;
        if (pend && (pend.t === 'pass' ? (k - prev !== pend.dir) : k !== prev)) return false;
        if (gi === N - 1 && (ext && ext.half ? lad[k].deg !== 4 : (lad[k].deg !== 0 && lad[k].deg !== 2))) return false;   // 最後一個音：1 或 3（半終止＝5）
        if (gi === 0 && ext && ext.prev && !joinOK(ext.prev, sp(0, k), mode, HI.keyT, ext.prevLeap, true)) return false;
        return stepOK(gi, k, idx);
      });
      /* 依偏好抽出順序（加權不放回） */
      var out = [], ws = cand.map(function (k) { return weight(k, prev, g) * (gi === 0 && lad[k].deg === 2 ? 0.4 : 1); });
      while (cand.length) {
        var tot = ws.reduce(function (x, y) { return x + y; }, 0), r = Math.random() * tot, q = 0;
        for (; q < cand.length - 1; q++) { r -= ws[q]; if (r <= 0) break; }
        out.push(cand[q]); cand.splice(q, 1); ws.splice(q, 1);
      }
      return { list: out, s4: s4 };
    };
    var idx = [], stack = [], pends = [], budget = 500, ok = false;
    var pendAfter = function (gi, k, idx) {   // 選了第 gi 個音之後，下一個音要怎麼走（六四和絃）
      var g = groups[gi], si = HI.segAt(g.pos), s4 = (gi > 0 && HI.isStart(g.pos)) ? six4[si] : null;
      return s4 ? { t: s4, dir: s4 === 'pass' ? k - idx[gi - 1] : 0 } : null;
    };
    stack.push(candList(0, idx, null).list); pends.push(null);
    while (stack.length && budget-- > 0) {
      var topL = stack[stack.length - 1];
      if (!topL.length) { stack.pop(); pends.pop(); idx.length = stack.length; continue; }
      var gi = stack.length - 1, k = topL.shift(); idx[gi] = k; idx.length = gi + 1;
      if (gi === N - 1) { ok = true; break; }
      var pd = pendAfter(gi, k, idx);
      stack.push(candList(gi + 1, idx, pd).list); pends.push(pd);
    }
    if (!ok) return null;
    return finishLine(key, H, HI, groups, lad, idx, level, repeat, true, 0);
  }

  /* ===== 兩聲部對位檢查（作者 2026-12-27）=====
     不交錯、距離最多兩個八度；拍頭只出協和音程（三、六、五、八度，終止 I64 可以四度，不出同度）；
     兩聲部不同時是非和絃音；導音、變化音、七音不重複；不出同時或前後的交錯關係（F 對 F♯）；
     兩聲部都動時不出平行五、八度，不出隱伏五、八度（上方跳進），不出減五度接完全五度。 */
  function counterpoint(key, H, gT, gB, BP, diff) {
    var HI = harmonyInfo(key, H), ltpc = norm(HI.keyT + 11);
    var bAt = function (x) { for (var i = BP.length - 1; i >= 0; i--) if (BP[i].pos <= x + EPS) return BP[i]; return BP[0]; };
    var bPos = BP.map(function (b) { return b.pos; });
    var info = function (p) { var m = midiOf(p); return { m: m, d: p.d, L: p.L, a: p.a, pc: norm(m), alt: p.alt, deg: p.deg }; };
    var tend = function (q, c) {
      if (q.pc === ltpc) return true;
      if (q.alt !== 0 && !(key.mode === 'minor' && q.deg === 5 && q.alt === 1)) return true;
      return c.sev && norm(HI.keyT + c.tones[3].semi) === q.pc;
    };
    var perf = function (t, b) { var df = t.m - b.m, lv = ((t.d - b.d) % 7 + 7) % 7, s = df % 12; return (lv === 0 && s === 0) ? 8 : (lv === 4 && s === 7) ? 5 : 0; };
    var vert = function (t, b, x) {
      var df = t.m - b.m; if (df <= 0 || df > 24) return false;
      /* v.117 兩聲部難易度（作者 2026-12-30）：初級＝至少相距八度、每個時間點都協和（不用終止六四的四度）；中級＝至少相距五度 */
      if (diff === 1 && df < 12) return false;
      if (diff === 2 && df < 7) return false;
      var c = H.chords[HI.segAt(x)], pcs = HI.pcs(c);
      if (diff === 1) {
        var lv1 = ((t.d - b.d) % 7 + 7) % 7, s1 = df % 12;
        if (!((lv1 === 2 && (s1 === 3 || s1 === 4)) || (lv1 === 5 && (s1 === 8 || s1 === 9)) || (lv1 === 0 && s1 === 0) || (lv1 === 4 && s1 === 7))) return false;
      }
      if (HI.isHead(x)) {
        var lv = ((t.d - b.d) % 7 + 7) % 7, s = df % 12;
        var ok = (lv === 2 && (s === 3 || s === 4)) || (lv === 5 && (s === 8 || s === 9)) || (lv === 0 && s === 0) || (lv === 4 && s === 7) || (lv === 3 && s === 5 && c.cad64);
        if (!ok) return false;
      }
      if (pcs.indexOf(t.pc) < 0 && pcs.indexOf(b.pc) < 0) return false;
      if (t.pc === b.pc && (tend(t, c) || tend(b, c))) return false;
      if (t.L === b.L && t.a !== b.a) return false;
      return true;
    };
    var pair = function (t1, b1, t2, b2) {
      if (t1.L === b2.L && t1.a !== b2.a) return false;
      if (b1.L === t2.L && b1.a !== t2.a) return false;
      if (t1.m === t2.m || b1.m === b2.m) return true;
      var p1 = perf(t1, b1), p2 = perf(t2, b2);
      if (p2 && p1 === p2) return false;
      if (p2 && Math.sign(t2.m - t1.m) === Math.sign(b2.m - b1.m) && Math.abs(t2.m - t1.m) > 2) return false;
      var lv1 = ((t1.d - b1.d) % 7 + 7) % 7;
      if (p2 === 5 && lv1 === 4 && (t1.m - b1.m) % 12 === 6) return false;
      return true;
    };
    var check = function (gi, tp, prevTp) {
      var g = gT[gi], t = info(tp);
      var xs = [g.pos];
      bPos.forEach(function (x) { if (x > g.pos + EPS && x < g.end - EPS) xs.push(x); });
      for (var h = Math.floor(g.pos + EPS) + 1; h < g.end - EPS; h++) xs.push(h);
      H.segs.forEach(function (s) { if (s.beat > g.pos + EPS && s.beat < g.end - EPS) xs.push(s.beat); });
      for (var i = 0; i < xs.length; i++) if (!vert(t, info(bAt(xs[i])), xs[i])) return false;
      if (prevTp) {
        var pg = gT[gi - 1], px = pg.pos;
        bPos.forEach(function (x) { if (x > px + EPS && x < g.pos - EPS) px = Math.max(px, x); });
        if (!pair(info(prevTp), info(bAt(px)), t, info(bAt(g.pos)))) return false;
      }
      return true;
    };
    return {
      ok: function (gi, tp, prevTp) { return check(gi, tp, prevTp); },
      all: function (P) { for (var i = 0; i < P.length; i++) if (!check(i, P[i], i ? P[i - 1] : null)) return false; return true; }
    };
  }

  /* 變化音、導音、七音的去向（作者 2026-12-27：導音不要一直重複——下一個音不可以再唱同一個音，一定馬上解決；連結線是同一個音不算）
     - 升高的變化音（含副屬和絃的導音、半音經過／鄰音；小調升 6、7 級除外）：上行半音
     - 調的導音（大調 7 級、小調升高的 7 級）：不可以同音重複；小調導音另外只能上行半音到主音、同一個屬和絃裡跳到別的和絃音、或往下級進到 6 級
     - 降低的變化音、七和絃的七音：下行級進（拿坡里 ♭2 到導音的減三度也是 -2） */
  function tendOK(pa, pb, mode, tonicPc) {
    var ds = midiOf(pb) - midiOf(pa);
    var exM = mode === 'minor' && (pa.deg === 5 || pa.deg === 6) && pa.alt === 1;
    if (pa.alt > 0 && !exM && ds !== 1) return false;
    if (pa.deg === 6 && norm(midiOf(pa)) === norm(tonicPc + 11) && ds === 0) return false;
    if (pa.alt < 0 && !(ds < 0 && ds >= -2)) return false;
    if (pa.sev && !(ds < 0 && ds >= -2)) return false;
    if (mode === 'minor' && pa.deg === 6 && pa.alt === 1 && !((pb.d === pa.d + 1 && ds === 1) || (pa.chord.dom && pb.chord === pa.chord) || (pb.deg === 5 && pb.d === pa.d - 1))) return false;
    return true;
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

  G.TonalEngine = { generate: generate, generate2: generate2, keyName: keyName, keyAccMap: keyAccMap, vfKeySpec: vfKeySpec, KEYS: KEYS };
})(window);
