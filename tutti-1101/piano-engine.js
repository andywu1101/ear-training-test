/* ===== 鋼琴音色引擎（v.93）=====
   兩套音色並存，使用者可在選單頁的設定卡片切換：

   musyng      ── 原本的音色，走 soundfont-player，程式完全沿用舊路徑
   salamander  ── Salamander Grand Piano（Yamaha C5 真實錄音），自己解碼與排程

   ⚠ 設計原則：對呼叫端「完全相容」。
   八個發聲頁只需要把 loadPiano() 換成呼叫這裡，
   所有 pianoInst.play(midi, when, { duration, gain }) 的呼叫點都不必改。

   為什麼不把加工烘進音色檔：實測過，把取樣重新編碼一次（48 kbps）
   訊噪比只剩 28 dB，聽起來明顯模糊；不重新編碼、改在播放時即時加工，
   音質最好，檔案也最小。詳見開發者手冊。 */
(function (global) {
  'use strict';

  var LS_KEY = 'earTrainer.settings.piano';
  var DEFAULT_KIT = 'salamander';

  /* ---- Salamander 的加工參數：想調整聽感改這裡就好 ---- */
  var SAL = {
    file:      'salamander-piano-mp3.js',
    tuningA:   442.0,    // 目標標準音
    sourceA:   441.76,   // 取樣實測的 A4
    atkBoost:  10.0,     // 音頭增益 dB
    atkMs:     20,       // 音頭長度
    hiShelf:   3.0,      // 高頻提升 dB
    hiFreq:    2500,     // 高頻提升的轉折頻率
    /* 逐音正規化的目標：取樣 RMS 拉到這個值（16 bit 尺度），
       與原本音色的平均值相同，這樣兩套音色切換時音量不會跳。 */
    targetRms: 229
  };
  /* v110：C5 響度平衡。逐個取樣量響度（LUFS，接近耳朵的聽感），補到一樣響（dB，正＝加大）。
     原因：取樣是用「整段音量」正規化，高音、亮的取樣聽起來特別大聲（C5 大 7 dB、D♯7 大 9 dB…）。
     四部和聲另有作者調好的低音補償，那一頁呼叫 setC5Balance(false) 不套用。 */
  var C5_EQ = { 21: 2.9, 24: 2.0, 27: 2.1, 30: 2.7, 33: 0.9, 36: 0.1, 39: 1.7, 42: 1.5, 45: 2.2, 48: 1.9,
                51: 2.0, 54: -1.6, 57: -2.7, 60: 0.7, 63: 1.3, 66: 1.1, 69: -2.5, 72: -6.8, 75: -1.4, 78: -1.2,
                81: 0.3, 84: 0.0, 87: -3.4, 90: -1.1, 93: -4.1, 96: -3.6, 99: -8.7, 102: -5.3, 105: -4.2, 108: -4.5 };
  var c5Balance = true;
  function setC5Balance(on) { c5Balance = !!on; }
  /* 音高補償（B 版，作者選定）：G3 以下每低一個半音加 0.25 dB，最多 4 dB——手機小喇叭也聽得到低音 */
  function c5Lift(midi) { return Math.min(4, Math.max(0, 55 - midi) * 0.25); }
  var MUSYNG = { file: 'acoustic_grand_piano-mp3.js' };
  /* soundfont-player 的預設 release（實測其原始碼：attack .01 / decay .1 / sustain .9 / release .3）。
     兩套音色的音長要一致，這個值就必須相同。 */
  var RELEASE = 0.3;

  function currentKit() {
    try {
      var v = localStorage.getItem(LS_KEY);
      return (v === 'musyng' || v === 'salamander') ? v : DEFAULT_KIT;
    } catch (e) { return DEFAULT_KIT; }
  }
  function setKit(v) {
    try { localStorage.setItem(LS_KEY, v === 'musyng' ? 'musyng' : 'salamander'); } catch (e) {}
  }

  /* ---------- Salamander：自己實作的 sampler ---------- */
  function SalamanderPiano(ctx, buffers, gains) {
    this.ctx = ctx;
    this.buffers = buffers;          // midi → AudioBuffer
    this.gains = gains;              // midi → 正規化倍率
    this.keys = Object.keys(buffers).map(Number).sort(function (a, b) { return a - b; });
    this.playing = [];
  }
  SalamanderPiano.prototype._nearest = function (midi) {
    var best = this.keys[0];
    for (var i = 0; i < this.keys.length; i++) {
      if (Math.abs(this.keys[i] - midi) < Math.abs(best - midi)) best = this.keys[i];
    }
    return best;
  };
  /* 介面與 soundfont-player 相同：play(midi, when, { duration, gain }) */
  SalamanderPiano.prototype.play = function (midi, when, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var t = (when == null) ? ctx.currentTime : when;
    var dur = opts.duration || 3.3;
    /* 呼叫端傳進來的 gain 直接乘上去。
       ⚠ 取樣已經逐音正規化到「與原本音色相同的 RMS」，所以這裡不能再除以 3.5，
         否則整體會小 3.5 倍（約 10.9 dB）。 */
    var rel = (opts.gain == null ? 3.5 : opts.gain);

    var src = this._nearest(midi);
    var buf = this.buffers[src];
    if (!buf) return null;

    var node = ctx.createBufferSource();
    node.buffer = buf;
    /* 移調 ＋ 標準音校正 */
    node.playbackRate.value = Math.pow(2, (midi - src) / 12) * (SAL.tuningA / SAL.sourceA);

    var out = node;
    if (SAL.hiShelf > 0) {
      var hs = ctx.createBiquadFilter();
      hs.type = 'highshelf';
      hs.frequency.value = SAL.hiFreq;
      hs.gain.value = SAL.hiShelf;
      out.connect(hs); out = hs;
    }

    var base = (this.gains[src] || 1) * rel;
    if (c5Balance && C5_EQ[src] != null) base *= Math.pow(10, C5_EQ[src] / 20);   // v110 響度平衡
    var g = ctx.createGain();
    /* 音頭增益：起音時多給一點再滑回原本的大小，補回真實錄音較圓潤的 attack。
       ⚠ 全部用排程，不讀 gain.value——讀當下值會拿到還沒生效的舊值，
         尾端會被重設成較大的音量，聽起來像又打了一下。 */
    if (SAL.atkBoost > 0) {
      g.gain.setValueAtTime(base * Math.pow(10, SAL.atkBoost / 20), t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, base), t + SAL.atkMs / 1000);
    } else {
      g.gain.setValueAtTime(base, t);
    }
    /* ⚠ soundfont-player 的 duration 是「何時開始放掉」，不是「何時靜音」——
       它預設還會再衰減 release 0.3 秒。原本我在 duration 之內就淡完，
       每個音都短了將近 0.4 秒，旋律聽起來像跳音。這裡比照它的規格。 */
    g.gain.setValueAtTime(base, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + RELEASE);

    /* v.98.8：最後再串一個淡出用的增益，停止時只動它，不干擾上面排好的音頭與尾音 */
    var fg = ctx.createGain();
    out.connect(g); g.connect(fg); fg.connect(outputFor(ctx));
    node.__fg = fg; node.__t = t;
    markBusy(ctx, t + dur + RELEASE);
    noteEnd(ctx, t + dur + RELEASE);
    node.start(t); node.stop(t + dur + RELEASE + 0.02);

    var self = this;
    this.playing.push(node);
    node.onended = function () {
      var i = self.playing.indexOf(node);
      if (i >= 0) self.playing.splice(i, 1);
    };
    return node;
  };
  /* 停止（v.98.8）：正在響的音 0.5 秒內淡出（避免硬切的破音），還沒開始響的音立刻取消。
     fade 傳 0 ＝立刻停止（iOS 換 context 時取消凍住的音符用，見 rebind）。 */
  var STOP_FADE = 0.5;
  SalamanderPiano.prototype.stop = function (fade) {
    fade = (fade == null) ? STOP_FADE : fade;
    var now = this.ctx.currentTime;
    this.playing.forEach(function (n) {
      try {
        if (fade <= 0 || !n.__fg || n.__t > now) { n.stop(); return; }
        var p = n.__fg.gain;
        p.cancelScheduledValues(now);
        p.setValueAtTime(1, now);
        p.linearRampToValueAtTime(0, now + fade);
        n.stop(now + fade + 0.02);
      } catch (e) {}
    });
    this.playing = [];
    this.ctx.__noteEnd = 0;                 // 已經停掉，不算還沒播完（v.99.3）
    if (fade > 0) lockRelease(fade);
  };

  /* ---------- 播放鎖（v.98.8） ----------
     只要有聲音在播（題目或標準音），練習畫面上所有播放類按鈕都變灰，播完才恢復，
     讓設備一次只專心播一段。頁面排好音之後呼叫 holdUntil(ctx, 最後一個音的結束時間)，
     這裡會再加上尾音 RELEASE，鎖到聲音真的放完為止；
     用 isLocked() 判斷要不要變灰，用 onLockChange(fn) 在鎖住／解開時刷新按鈕。
     停止時（stop）改成「淡出結束才解開」。 */
  var lock = { until: 0, timer: 0, fns: [] };
  function lockNotify() { lock.fns.forEach(function (fn) { try { fn(); } catch (e) {} }); }
  function lockArm() {
    clearTimeout(lock.timer);
    var ms = lock.until - Date.now();
    if (ms > 0) lock.timer = setTimeout(lockNotify, ms + 30);
  }
  function holdUntil(ctx, endTime) {
    var sec = endTime + RELEASE - ctx.currentTime;
    var u = Date.now() + Math.max(0, sec) * 1000;
    if (u > lock.until) lock.until = u;
    lockArm(); lockNotify();
  }
  function lockRelease(fade) {
    if (!isLocked()) return;               // 本來就沒聲音：不必多鎖
    lock.until = Date.now() + fade * 1000;
    lockArm(); lockNotify();
  }
  function isLocked() { return Date.now() < lock.until; }
  function onLockChange(fn) { if (typeof fn === 'function') lock.fns.push(fn); }

  /* ---------- 長笛／低音管（v110） ----------
     音源：University of Iowa MIS（無使用限制），只在單旋律、兩聲部、音高辨認選了這個音色才載入。
     製作時已處理好：音準修到標準音高、去掉長笛低音的氣聲、持續段音量拉平、循環點做好交叉淡化。
     檔案是單聲道；殘響在播放時才加（所有管樂音共用同一個殘響，兩聲部像在同一個房間）。
     ⚠ mp3 解碼後開頭會多出一段不固定長度的空白，所以每個音開頭放一個脈衝當定位記號，
       解碼後找脈衝位置，循環點就能準確對上。 */
  var WIND = {
    file:      'winds-mp3.js',
    tune:      442 / 440,   // 取樣修在 A=440，這裡跟鋼琴一樣校正到 442
    targetRms: 229 * 1.8,   // 與鋼琴同一套正規化尺度。鋼琴有很強的音頭、之後一直衰減；實測整段旋律管樂要放大約 6.5 dB，
                            // 整體音量才比鋼琴小約 2 dB（持續音聽起來較大聲，所以略小一點）
    instDb:    { flute: 2, bassoon: 5.5 },   // 各樂器再加的音量（作者試聽選定：兩聲部低音管比長笛略突出約 1.5 dB）
    release:   0.15,        // 放掉後的淡出秒數
    revTime:   1.3,         // 殘響長度（秒）
    revWet:    0.18,        // 殘響量（相對原音）。0.35 時少數音的音量會隨殘響明顯起伏（實測最多約 4 dB）；作者試聽後選 0.18
    revLow:    5000         // 殘響高頻衰減的轉折頻率
  };
  /* ---------- 管風琴（v111）----------
     音源：VCSL「Renaissance Organ」8'（CC0），只在四部和聲、聖詠和聲選了管風琴才載入（約 1.5 MB）。
     製作時已把每個音的響度（K 加權）調成一樣，所以用檔案裡的固定 ref 換算音量，不再逐音正規化。
     錄音本身有房間殘響，不再另外加殘響。 */
  var ORGAN = {
    file:    'organ-mp3.js',
    db:      -1,       // 整體音量：實測聖詠和聲整題比鋼琴大約 2.8 dB，與長笛／低音管在單旋律的差距相同（作者已試聽認可的比例）
    release: 0.25,     // 放掉後的淡出秒數
    reverb:  false
  };
  function WindVoice(ctx, set, opt) {
    this.ctx = ctx;
    this.opt = opt || { release: WIND.release, reverb: true };
    this.set = set;                  // midi → { buf, gain, start, loopStart, loopEnd }
    this.keys = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    this.playing = [];
  }
  WindVoice.prototype._nearest = SalamanderPiano.prototype._nearest;
  WindVoice.prototype.stop = SalamanderPiano.prototype.stop;
  WindVoice.prototype.play = function (midi, when, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var t = (when == null) ? ctx.currentTime : when;
    var dur = opts.duration || 3.3;
    var src = this._nearest(midi), s = this.set[src];
    if (!s) return null;
    var node = ctx.createBufferSource();
    node.buffer = s.buf;
    node.loop = true; node.loopStart = s.loopStart; node.loopEnd = s.loopEnd;
    node.playbackRate.value = Math.pow(2, (midi - src) / 12) * WIND.tune;   // 超出音域的音：用最近的錄音移調
    var base = s.gain * (opts.gain == null ? 3.5 : opts.gain);
    var g = ctx.createGain();
    g.gain.setValueAtTime(base, t);
    g.gain.setValueAtTime(base, t + dur);
    var rel = this.opt.release;
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    var fg = ctx.createGain();
    node.connect(g); g.connect(fg);
    fg.connect(outputFor(ctx));
    if (this.opt.reverb) fg.connect(reverbOf(ctx));
    node.__fg = fg; node.__t = t;
    var end = t + dur + rel;
    markBusy(ctx, end + (this.opt.reverb ? WIND.revTime : 0));
    noteEnd(ctx, end);
    node.start(t, s.start); node.stop(end + 0.02);
    var self = this;
    this.playing.push(node);
    node.onended = function () {
      var i = self.playing.indexOf(node);
      if (i >= 0) self.playing.splice(i, 1);
    };
    return node;
  };
  /* 殘響：每個 context 一個，脈衝響應用固定種子的雜訊產生（不必另外下載檔案），每次都一樣 */
  function reverbOf(ctx) {
    if (ctx.__rev && ctx.__revOut === outputFor(ctx)) return ctx.__rev;
    var cv = ctx.createConvolver(); cv.normalize = false; cv.buffer = roomIR(ctx, WIND.revTime);
    var wg = ctx.createGain(); wg.gain.value = WIND.revWet;
    cv.connect(wg); wg.connect(outputFor(ctx));
    ctx.__rev = cv; ctx.__revOut = outputFor(ctx);
    return cv;
  }
  function roomIR(ctx, sec) {
    var sr = ctx.sampleRate, n = Math.floor(sec * sr), pre = Math.floor(0.018 * sr);
    var ir = ctx.createBuffer(2, n + pre, sr), seed = 12345;
    var rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
    var a = Math.exp(-2 * Math.PI * WIND.revLow / sr);
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c), lp1 = 0, lp2 = 0, e = 0;
      for (var i = 0; i < n; i++) {
        lp1 = lp1 * a + rnd() * (1 - a); lp2 = lp2 * a + lp1 * (1 - a);   // 兩級低通：殘響的高頻比較暗
        var v = lp2 * Math.exp(-6.9 * i / n);
        d[pre + i] = v; e += v * v;
      }
      var k = 1 / Math.sqrt(e || 1);
      for (var j = pre; j < n + pre; j++) d[j] *= k;                       // 能量正規化：殘響量只由 revWet 決定
    }
    return ir;
  }
  var windData = null, organData = null;
  async function windSource(inst) {
    if (inst === 'organ') {   // v111：管風琴另一個檔案，格式相同
      if (!organData) {
        if (!(global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.organ)) await loadScript(ORGAN.file);
        organData = (global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.organ) || null;
        if (!organData) throw new Error('管風琴音色資料不完整');
      }
      return organData;
    }
    if (!windData) {
      if (!(global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.winds)) await loadScript(WIND.file);
      windData = (global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.winds) || null;
      if (!windData) throw new Error('管樂音色資料不完整');
    }
    return windData;
  }
  /* 解碼一個音：找開頭脈衝定位，算出播放起點與循環點（秒） */
  async function decodeWind(ctx, inst, name) {
    var W = await windSource(inst);
    var buf = await ctx.decodeAudioData(dataUriToBuf(W[inst][name]));
    var x = buf.getChannelData(0), sr = buf.sampleRate, lim = Math.min(x.length, Math.floor(0.06 * sr)), mk = 0;
    for (var i = 1; i < lim; i++) if (Math.abs(x[i]) > Math.abs(x[mk])) mk = i;
    var st = mk / sr + W.gap, lp = W.loop[inst][name];
    /* 量音量時跳過記號：從音的開頭量 1.5 秒（與鋼琴的正規化同一個尺度） */
    var a = Math.floor(st * sr), b = Math.min(x.length, a + Math.floor(1.5 * sr)), s = 0;
    for (var k = a; k < b; k++) s += x[k] * x[k];
    var rms = Math.sqrt(s / Math.max(1, b - a)) || 0.0001;
    if (inst === 'organ' && W.ref) rms = W.ref;   // 管風琴：製作時已調好各音響度，用固定基準
    var db = inst === 'organ' ? ORGAN.db : ((WIND.instDb && WIND.instDb[inst]) || 0);
    return { buf: buf, gain: (WIND.targetRms / 32768) / rms * Math.pow(10, db / 20), start: st, loopStart: st + lp[0], loopEnd: st + lp[1] };
  }
  /* midis 有給：只解碼用得到的音（導出用）；沒給：整組解碼（練習頁用） */
  async function windSet(ctx, inst, midis) {
    var W = await windSource(inst), names = Object.keys(W[inst]), byMidi = {};
    names.forEach(function (n) { var m = midiOfName(n); if (m !== null) byMidi[m] = n; });
    var avail = Object.keys(byMidi).map(Number), want = avail;
    if (midis) {
      var need = {};
      midis.forEach(function (m) {
        var best = avail[0];
        avail.forEach(function (k) { if (Math.abs(k - m) < Math.abs(best - m)) best = k; });
        need[best] = 1;
      });
      want = Object.keys(need).map(Number);
    }
    var set = {};
    for (var i = 0; i < want.length; i++) {
      try { set[want[i]] = await decodeWind(ctx, inst, byMidi[want[i]]); } catch (e) {}
    }
    if (!Object.keys(set).length) throw new Error('管樂音色沒有任何取樣可用');
    return set;
  }
  /* 練習頁用：回傳 { flute, bassoon }，介面與鋼琴相同（play／stop） */
  async function loadWinds(ctx) {
    var f = await windSet(ctx, 'flute'), b = await windSet(ctx, 'bassoon');
    return { flute: new WindVoice(ctx, f), bassoon: new WindVoice(ctx, b) };
  }
  /* v111：四部和聲、聖詠和聲用：回傳一個管風琴音色（介面與鋼琴相同：play／stop；__kit＝'organ'） */
  async function loadOrgan(ctx) {
    var v = new WindVoice(ctx, await windSet(ctx, 'organ'), { release: ORGAN.release, reverb: ORGAN.reverb });
    v.__kit = 'organ';
    return v;
  }
  /* ---------- 弦樂（v118） ----------
     音源：Sonatina Symphonic Orchestra（CC Sampling Plus 1.0），選了才載入。三種音色：
       'strsec'  弦樂合奏（四部和聲、聖詠和聲）
       'strsolo' 弦樂四重奏（四部和聲、聖詠和聲）
       'strings' 小提琴／大提琴（單旋律、兩聲部、音高辨認）
     v＝聲部：0 女高（高音譜）、1 女低、2 男高、3 男低（低音譜）。數值全部是作者試聽後定案的，不要順手調。
     與其他音色不同的地方：
       1. 同一個聲部前後音相連時，前一個音和後一個音重疊 ov 秒（連弓）；所以 play 先排隊，同一輪排完再一次處理。
          相不相連要看音符的完整長度，呼叫時要給 full（duration 是縮短過的，只給其他音色用）。
       2. 一個聲部同時只有一個音：後一個音開始時，前一個音會收掉。
       3. 音量由這裡決定，不看 gain。
     欄位：rev 殘響量、revT 殘響長度、atk 起音、rel 收音、vol 整體 dB、bright 2.5 kHz 以上 dB。
       vn／va／vc：V 音量 dB、T 柔化（1.8 kHz 以上削減 dB）、D 抖音音分、R 每秒幾次、O 幾秒後開始（合奏用錄音本來的抖音，沒有 D R O）、A 起音加重 dB（v118.3）。
     bow＝相連的音略過多少秒弓頭（v118.3，獨奏）；沒有寫＝0.12，而且女低、男高從稍後的位置開始。
     flat＝每個音補到一樣大聲（旋律題）；沒有 flat＝只補柔化少掉的響度，維持作者調好的聲部比例。 */
  var STR_LEVEL = 0.7, STR_BRIGHT_HZ = 2500, STR_SOFT_HZ = 1800;
  var STR = {
    strsec: { file: 'strings-sec-mp3.js', data: 'strings_sec', sets: ['s_v1', 's_v2', 's_va', 's_vc'], grp: ['vn', 'vn', 'va', 'vc'],
      rev: 0.19, revT: 1.8, atk: 0.07, ov: 0.12, rel: 0.5, vol: -3.5, bright: -2.5,
      vn: { V: 2, T: 2 }, va: { V: 0.5 }, vc: { V: 6 } },
    /* v118.3：獨奏重新處理錄音（長音的音量與音高抖動去掉、各錄音音色統一），四重奏與旋律題同一組音色數值，只有 vol、V 不同 */
    strsolo: { file: 'strings-solo-mp3.js?v=118.3', data: 'strings_solo', sets: ['q_vn', 'q_vn', 'q_va', 'q_vc'], grp: ['vn', 'vn', 'va', 'vc'], bow: 0.09,
      rev: 0.19, revT: 0.8, atk: 0.05, ov: 0.16, rel: 0.55, vol: -2.5, bright: -3.5,
      vn: { V: 0.5, T: 8.5, A: 1, D: 5, R: 3.4, O: 0.25 }, va: { V: 0, T: 3.5, A: 0.5, D: 5, R: 3.1, O: 0.25 }, vc: { V: 4, T: 6.5, A: 0.5, D: 5, R: 3.3, O: 0.3 } },
    strings: { file: 'strings-solo-mp3.js?v=118.3', data: 'strings_solo', sets: ['q_vn', 'q_vn', 'q_vn', 'q_vc'], grp: ['vn', 'vn', 'vn', 'vc'], flat: true, bow: 0.09,
      skip: { q_vn: [79] },   // 不用 G5 那個錄音，改用相鄰的 E5、A#5
      rev: 0.19, revT: 0.8, atk: 0.05, ov: 0.16, rel: 0.55, vol: 3, bright: -3.5,
      vn: { V: 0, T: 8.5, A: 1, D: 5, R: 3.4, O: 0.25 }, vc: { V: 2.5, T: 6.5, A: 0.5, D: 5, R: 3.3, O: 0.3 } }
  };
  function isStr(t) { return Object.prototype.hasOwnProperty.call(STR, t); }
  function dbGain(x) { return Math.pow(10, x / 20); }
  function fadeCurve(f, g) { var a = new Float32Array(33); for (var i = 0; i < 33; i++) a[i] = f(i / 32 * Math.PI / 2) * g; return a; }
  function strData(tone) { return global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont[STR[tone].data]; }
  function strNearest(keys, m) { return keys.reduce(function (b, k) { return Math.abs(k - m) < Math.abs(b - m) ? k : b; }); }
  /* 解碼一種音色的取樣。events 有給：只解碼用得到的音（導出用） */
  async function strSets(ctx, tone, events) {
    var T = STR[tone];
    if (!strData(tone)) await loadScript(T.file);
    var D = strData(tone), out = {};
    if (!D) throw new Error('弦樂音色資料不完整');
    for (var v = 0; v < 4; v++) {
      var name = T.sets[v]; if (out[name]) continue;
      var no = (T.skip && T.skip[name]) || [], byMidi = {};
      Object.keys(D[name]).forEach(function (n) { var m = midiOfName(n); if (no.indexOf(m) < 0) byMidi[m] = n; });
      var keys = Object.keys(byMidi).map(Number), want = keys;
      if (events) {
        var need = {};
        events.forEach(function (e) { if (T.sets[e.v || 0] === name) need[strNearest(keys, e.midi)] = 1; });
        want = Object.keys(need).map(Number);
      }
      out[name] = {};
      for (var i = 0; i < want.length; i++) {
        var nm = byMidi[want[i]], buf = await ctx.decodeAudioData(dataUriToBuf(D[name][nm]));
        var x = buf.getChannelData(0), lim = Math.min(x.length, Math.floor(0.11 * buf.sampleRate)), mk = 0;
        for (var j = 1; j < lim; j++) if (Math.abs(x[j]) > Math.abs(x[mk])) mk = j;   // 定位脈衝
        var st = mk / buf.sampleRate + D.gap, q = D.m[name][nm];
        out[name][want[i]] = { buf: buf, start: st, ls: st + q[0], le: st + q[1], tune: WIND.tune * Math.pow(2, -q[2] / 1200) };
      }
    }
    return out;
  }
  /* 抖音曲線（每週期 12 點）→ 循環緩衝區，播放速度 1 時每秒 10 次 */
  function strVib(ctx, curve) {
    var up = 68, n = curve.length, b = ctx.createBuffer(1, n * up, 8160), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) for (var j = 0; j < up; j++) {
      var f = j / up, a = curve[(i + n - 1) % n], p = curve[i], q = curve[(i + 1) % n], r = curve[(i + 2) % n];
      d[i * up + j] = p + 0.5 * f * (q - a + f * (2 * a - 5 * p + 4 * q - r + f * (3 * (p - q) + r - a)));
    }
    return b;
  }
  function StringVoice(ctx, tone, sets) {
    this.ctx = ctx; this.tone = tone; this.sets = sets; this.T = STR[tone];
    this.playing = []; this.queue = []; this.last = []; this.turn = 0; this.lifts = {};
  }
  StringVoice.prototype.stop = function (fade) {
    this.queue = []; this.last = [];
    SalamanderPiano.prototype.stop.call(this, fade);
  };
  /* 只播某一個聲部的樂器（介面與鋼琴相同） */
  StringVoice.prototype.part = function (v) {
    var self = this;
    return { __kit: this.tone, play: function (m, w, o) { return self.play(m, w, Object.assign({}, o, { v: v })); }, stop: function (f) { self.stop(f); } };
  };
  /* 共用的輸出：明亮度 → 原音＋殘響。換 context 或換輸出時重建 */
  StringVoice.prototype._bus = function () {
    var ctx = this.ctx, out = outputFor(ctx), b = this.bus;
    if (b && b.ctx === ctx && b.out === out) return b.node;
    var g = ctx.createGain(), sh = ctx.createBiquadFilter(), cv = ctx.createConvolver(), wet = ctx.createGain();
    g.gain.value = dbGain(this.T.vol) * STR_LEVEL;
    sh.type = 'highshelf'; sh.frequency.value = STR_BRIGHT_HZ; sh.gain.value = this.T.bright;
    cv.normalize = false; cv.buffer = roomIR(ctx, this.T.revT); wet.gain.value = this.T.rev;
    g.connect(sh); sh.connect(out); sh.connect(cv); cv.connect(wet); wet.connect(out);
    this.bus = { ctx: ctx, out: out, node: g }; this.vib = null;
    return g;
  };
  /* 濾波後響度少多少 dB，就補多少（用取樣的泛音能量算） */
  StringVoice.prototype._lift = function (set, key, midi, soft) {
    var T = this.T, h = (strData(this.tone).harm[set] || {})[key], id = set + midi;
    if (!h || (!T.flat && !soft)) return 0;
    if (this.lifts[id] != null) return this.lifts[id];
    var n = h.length, f0 = 442 * Math.pow(2, (midi - 69) / 12), f = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n), ph = new Float32Array(n), all = 0, br = 0, both = 0;
    for (var i = 0; i < n; i++) f[i] = Math.min(20000, f0 * (i + 1));
    var q = this.ctx.createBiquadFilter(); q.type = 'highshelf';
    q.frequency.value = STR_SOFT_HZ; q.gain.value = -soft; q.getFrequencyResponse(f, a, ph);
    q = this.ctx.createBiquadFilter(); q.type = 'highshelf';
    q.frequency.value = STR_BRIGHT_HZ; q.gain.value = T.bright; q.getFrequencyResponse(f, b, ph);
    for (i = 0; i < n; i++) { all += h[i]; br += h[i] * b[i] * b[i]; both += h[i] * a[i] * a[i] * b[i] * b[i]; }
    var trim = ((T.trim || {})[set] || {})[key] || 0;
    return (this.lifts[id] = 10 * Math.log10((T.flat ? all : br) / both) + (T.flat ? trim : 0));
  };
  StringVoice.prototype.play = function (midi, when, opts) {
    opts = opts || {};
    var t = (when == null) ? this.ctx.currentTime : when, dur = opts.full || opts.duration || 3.3, self = this;
    this.queue.push({ midi: midi, t: t, end: t + dur, v: opts.v || 0 });
    markBusy(this.ctx, t + dur + this.T.rel * 1.4 + this.T.revT);
    noteEnd(this.ctx, t + dur + RELEASE);
    if (this.queue.length === 1) Promise.resolve().then(function () { self.flush(); });   // 同一輪排進來的音一起處理，才知道前後音
    return null;
  };
  StringVoice.prototype.flush = function () {
    var q = this.queue, self = this; this.queue = [];
    q.forEach(function (n) { n.uni = n.v === 1 && q.some(function (m) { return m.v === 0 && m.midi === n.midi && Math.abs(m.t - n.t) < 0.2; }); });
    [0, 1, 2, 3].forEach(function (v) {
      var L = q.filter(function (n) { return n.v === v; }).sort(function (a, b) { return a.t - b.t; });
      L.forEach(function (n, k) {
        var nx = L[k + 1], pv = L[k - 1];
        if (nx && nx.t < n.end) n.end = Math.max(n.t + 0.02, nx.t);   // 同一聲部一次一個音
        n.to = !!nx && nx.midi !== n.midi && nx.t - n.end < 0.03;
        n.from = !!pv && pv.to;
      });
      if (!L.length) return;
      var old = self.last[v]; self.last[v] = L[L.length - 1];
      if (old && old.end > L[0].t && old.node && self.playing.indexOf(old.node) >= 0) {   // 上一輪還在響：在新音開始時收掉
        try { old.node.__fg.gain.setTargetAtTime(0, Math.max(self.ctx.currentTime, L[0].t), 0.03); old.node.stop(Math.max(self.ctx.currentTime, L[0].t) + 0.25); } catch (e) {}
      }
      L.forEach(function (n) { self._note(n); });
    });
  };
  StringVoice.prototype._note = function (n) {
    var ctx = this.ctx, T = this.T, G = T[T.grp[n.v]], name = T.sets[n.v], set = this.sets[name], keys = Object.keys(set).map(Number);
    if (!keys.length) return;
    var key = strNearest(keys, n.midi), s = set[key], soft = G.T || 0, bus = this._bus();
    var t = Math.max(ctx.currentTime, n.t - (n.from ? T.ov / 2 : 0)), dur = n.end - n.t;
    var src = ctx.createBufferSource(), gi = ctx.createGain(), go = ctx.createGain(), fg = ctx.createGain(), vg = ctx.createGain();
    src.buffer = s.buf; src.loop = true; src.loopStart = s.ls; src.loopEnd = s.le;
    src.playbackRate.value = Math.pow(2, (n.midi - key) / 12) * s.tune;
    vg.gain.value = dbGain(G.V + this._lift(name, key, n.midi, soft));
    var atk = Math.min(n.from ? T.ov : T.atk, dur * 0.5), out, end;
    gi.gain.setValueAtTime(0, t); gi.gain.setValueCurveAtTime(fadeCurve(Math.sin, 1), t, atk);
    out = Math.max(t + atk + 0.001, n.to ? n.end - T.ov / 2 : n.end - Math.min(0.04, dur * 0.06));
    go.gain.setValueAtTime(1, out);
    if (n.to) { go.gain.setValueCurveAtTime(fadeCurve(Math.cos, 1), out, T.ov); end = out + T.ov; }
    else { go.gain.setTargetAtTime(0, out, T.rel / 5); end = out + T.rel * 1.4; }
    src.connect(gi); gi.connect(go); go.connect(fg);
    if (soft) { var sf = ctx.createBiquadFilter(); sf.type = 'highshelf'; sf.frequency.value = STR_SOFT_HZ; sf.gain.value = -soft; fg.connect(sf); sf.connect(vg); }
    else fg.connect(vg);
    if (G.A) {   // v118.3 起音加重：開頭大聲一點，約 0.1 秒內回到正常
      var ag = ctx.createGain(); vg.connect(ag); ag.connect(bus);
      ag.gain.setValueAtTime(dbGain(G.A), t); ag.gain.setTargetAtTime(1, t + atk + 0.03, 0.07);
    } else vg.connect(bus);
    if (G.D) {
      if (!this.vib) this.vib = {};
      var g = T.grp[n.v], self0 = this;
      if (!this.vib[g]) this.vib[g] = strData(this.tone).vib[g].map(function (c) { return strVib(self0.ctx, c); });
      var L = this.vib[g], lfo = ctx.createBufferSource(), env = ctx.createGain(), depth = ctx.createGain(), on = G.O * (n.from ? 0.4 : 1);
      lfo.buffer = L[this.turn++ % L.length]; lfo.loop = true; lfo.playbackRate.value = G.R / 10;
      depth.gain.value = src.playbackRate.value * Math.LN2 / 1200 * G.D;
      env.gain.setValueAtTime(0, t); env.gain.setValueAtTime(0, t + on); env.gain.linearRampToValueAtTime(1, t + on + 0.3);
      lfo.connect(env); env.connect(depth); depth.connect(src.playbackRate);
      lfo.start(t, (this.turn * 0.37) % 1); lfo.stop(end + 0.02);
    }
    /* 相連的音跳過一點弓頭；女低、男高從稍後的位置開始，避免和女高同一個取樣互相抵消 */
    var off = (n.from ? 0.12 : 0) + [0, 0.31, 0.17, 0][n.v];
    if (T.bow != null) off = (n.from ? T.bow : 0) + (n.uni ? 0.31 : 0);   // v118.3 獨奏：每個聲部都從弓頭開始，女低和女高同時同音才錯開
    src.start(t, s.start + off); src.stop(end + 0.02);
    src.__fg = fg; src.__t = t; n.node = src;
    var self = this; this.playing.push(src);
    src.onended = function () { var i = self.playing.indexOf(src); if (i >= 0) self.playing.splice(i, 1); };
  };
  /* 練習頁用：tone＝'strsec'／'strsolo'／'strings' */
  async function loadStrings(ctx, tone) {
    var v = new StringVoice(ctx, tone, await strSets(ctx, tone));
    v.__kit = tone;
    return v;
  }

  /* 練習頁的音色設定（各頁分開記）
     四部和聲、聖詠和聲：'piano'、'organ'、'strsec'、'strsolo'
     單旋律、兩聲部、音高辨認（v118.1）：高、低音譜號各自選，寫成「高音譜樂器+低音譜樂器」，例 'violin+bassoon'；兩個都是鋼琴＝'piano'。
       舊的 'winds'（長笛／低音管）、'strings'（小提琴／大提琴）讀取時自動對應。之後新增樂器：加進 CLEF_INS，選單、出考卷 maker.js 也各加一個。 */
  var TIMBRE_KEY = 'earTrainer.settings.timbre.';
  var CLEF_INS = { treble: ['piano', 'flute', 'violin'], bass: ['piano', 'bassoon', 'cello'] };
  function clefTimbre(v) {
    if (v === 'winds') v = 'flute+bassoon'; else if (v === 'strings') v = 'violin+cello';
    var a = String(v || '').split('+');
    return { treble: CLEF_INS.treble.indexOf(a[0]) >= 0 ? a[0] : 'piano', bass: CLEF_INS.bass.indexOf(a[1]) >= 0 ? a[1] : 'piano' };
  }
  function clefTimbreKey(t) { return (t.treble === 'piano' && t.bass === 'piano') ? 'piano' : t.treble + '+' + t.bass; }
  function okTimbre(v) { return (v === 'winds' || v === 'organ' || isStr(v)) ? v : clefTimbreKey(clefTimbre(v)); }
  function getTimbre(page) {
    try { return okTimbre(localStorage.getItem(TIMBRE_KEY + page)); } catch (e) { return 'piano'; }
  }
  function setTimbre(page, v) {
    try { localStorage.setItem(TIMBRE_KEY + page, okTimbre(v)); } catch (e) {}
  }

  /* ---------- 載入 ---------- */
  var NOTE = { C:0, 'C#':1, Db:1, D:2, 'D#':3, Eb:3, E:4, F:5, 'F#':6, Gb:6,
               G:7, 'G#':8, Ab:8, A:9, 'A#':10, Bb:10, B:11 };
  function midiOfName(n) {
    var m = String(n).match(/^([A-G][b#]?)(-?\d)$/);
    if (!m) return null;
    return NOTE[m[1]] + (parseInt(m[2], 10) + 1) * 12;
  }
  function dataUriToBuf(uri) {
    var b64 = String(uri).split(',')[1] || '';
    var bin = atob(b64), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  }
  function loadScript(url) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = url;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('載入失敗：' + url)); };
      document.head.appendChild(s);
    });
  }

  /* 逐音正規化：量前 1.5 秒的 RMS。
     ⚠ 必須用左右聲道平均——Salamander 是真立體聲，左右 RMS 可以差到 ±35%，
       只取單一聲道會讓每個音的音量各自偏掉。 */
  function normGain(buf) {
    var L = buf.getChannelData(0);
    var R = (buf.numberOfChannels > 1) ? buf.getChannelData(1) : L;
    var n = Math.min(L.length, Math.floor(buf.sampleRate * 1.5));
    if (!n) return 1;
    var s = 0;
    for (var i = 0; i < n; i++) { var m = (L[i] + R[i]) / 2; s += m * m; }
    var rms = Math.sqrt(s / n) || 0.0001;
    return (SAL.targetRms / 32768) / rms;
  }

  var salData = null;   // 音色資料只載入一次，切換時不必重抓
  async function buildSalamander(ctx, onProgress) {
    if (!salData) {
      await loadScript(SAL.file);
      salData = (global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.salamander_piano) || null;
      if (!salData) throw new Error('Salamander 音色資料不完整');
    }
    var names = Object.keys(salData), buffers = {}, gains = {}, done = 0;
    for (var i = 0; i < names.length; i++) {
      var mi = midiOfName(names[i]);
      if (mi === null) continue;
      try {
        var buf = await ctx.decodeAudioData(dataUriToBuf(salData[names[i]]));
        buffers[mi] = buf;
        gains[mi] = normGain(buf);
      } catch (e) {}
      done++;
      if (onProgress) onProgress(done, names.length);
    }
    if (!Object.keys(buffers).length) throw new Error('Salamander 沒有任何取樣可用');
    return new SalamanderPiano(ctx, buffers, gains);
  }

  function buildMusyng(ctx) {
    return Soundfont.instrument(ctx, 'acoustic_grand_piano', {
      destination: outputFor(ctx),
      nameToUrl: function () { return MUSYNG.file; }
    }).catch(function () {
      return Soundfont.instrument(ctx, 'acoustic_grand_piano', { destination: outputFor(ctx) });   // 本機檔失敗就退回 CDN
    });
  }

  /* ===== 媒體元素輸出（v.97.8，先在節奏頁試行）=====
     iOS 對「只走 Web Audio」的頁面，不當作正規的媒體播放：
       • 動態島的 App 圖示時有時無
       • 切到背景被收回聲音後，Web Audio 自己要不回來（實測新舊 context 時間都不動）
     正規做法是讓聲音經由真正的媒體元素播出（跟網頁上的影片、Podcast 一樣），
     並用 MediaSession 告訴 iOS 是誰在播。回來後在使用者點擊裡讓媒體元素 play()，
     是 iOS 承認的「要回聲音」的方式。

     架構：每個即時 context 一條總線（GainNode），所有聲音都接到總線。
           總線「只會」接到其中一個出口，絕不同時接兩個（否則會聽到兩層聲音）：
             direct ── ctx.destination（跟原本一樣）
             media  ── MediaStreamDestination → <audio> 元素
           一開始是 direct；媒體元素在使用者點擊裡真的播起來之後，才切到 media。
           媒體元素被拒絕播放或不支援 → 留在 direct，等於原本的行為，不會變成沒聲音。
     ⚠ 只用在即時 context。導出用的 OfflineAudioContext 沒有 createMediaStreamDestination，
       一律直接接 destination，導出結果不受影響。
     ⚠ 頁面沒有呼叫 enableMediaOutput() 的話，這整段都不會啟動，行為與原本完全相同。 */
  /* 媒體輸出總開關（v.98 新增，維持開啟）。
     v.98.6 曾關閉做實驗（想排除少數時候音高偏約 1.5 個半音、播放中按提交會破音的問題），
     實機結果：iPhone 切到背景再回來「有機率無法播放」的問題又出現了。
     ＝ 媒體輸出對恢復聲音確實有幫助（解答了手冊 19.7 的疑問），必須與換取樣率一起保留。
     ⚠ 不要再關掉它。詳見手冊第二十部。 */
  var MEDIA_OUTPUT_ON = true;
  /* v.99：只有 iPhone／iPad 走媒體元素，電腦與安卓改回直接輸出。
     原因：少數時候音高偏約 1.5 個半音（44.1k／48k 的比例），學校電腦、作者的電腦也遇過，
     共通點是都經過媒體元素轉送；而電腦與安卓本來就沒有「切回來沒聲音」的問題，不需要它。
     ⚠ iPad 的 Safari 預設自稱 Macintosh，要用「Mac＋觸控螢幕」認出來，否則 iPad 會被拿掉媒體元素。 */
  function isIOSDevice() {
    var n = global.navigator || {}, ua = n.userAgent || '';
    return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1);
  }
  /* v.99：5 秒 → 60 秒。媒體元素每次「叫醒」都有機會取樣率沒對好（推論，見手冊第二十一部），
     練習時一題接一題，60 秒內不暫停就幾乎不用重新叫醒。代價：播完後動態島多顯示最多約 60 秒。 */
  var MEDIA_IDLE_SEC = 60;        // 最後一個音結束後多久暫停媒體元素（不要一直佔著「播放中」）
  /* v.99：每個新的 context 第一次叫醒媒體元素，先讓它安靜跑 0.8 秒才放行第一個音。
     實機（iPhone）遇過：剛打開頁面的第一次播放先偏低、不到 1 秒恢復，而媒體元素的時鐘比例仍是 1.0
     → 推測是 iOS 開始出聲時底層切換取樣率的過渡，讓過渡期間只播到無聲。
     v.99.2：從「這一頁的第一次」改成「每個新 context 的第一次」——切回來換了取樣率（備用 context）
     等於換一個新的發聲裝置，第一次播放也一樣先暖機。同一個 context 閒置 60 秒後再叫醒則不等。
     頁面的 audioReady 閘門會等 mediaSettled()，
     最多等 3 秒（AUDIO_PROBE_MAX），0.8 秒在範圍內。效果待上線觀察（太少見，無法用測試證明）。 */
  var MEDIA_FIRST_WARMUP_MS = 800;
  var MEDIA_CLAIM_TIMEOUT = 1500; // 媒體元素多久沒播起來就當作失敗
  var MEDIA_MAX_FAILS = 2;        // 連續失敗幾次就整個停用，退回原本的做法
  var mediaOut = { enabled: false, meta: null, fails: 0 };

  function isRealtime(ctx) {
    return !!(ctx && typeof ctx.createMediaStreamDestination === 'function');
  }
  function enableMediaOutput(meta) {
    var C = global.AudioContext || global.webkitAudioContext;
    mediaOut.enabled = MEDIA_OUTPUT_ON && isIOSDevice() && !!(C && C.prototype && C.prototype.createMediaStreamDestination);
    mediaOut.meta = meta || null;
    return mediaOut.enabled;
  }
  /* v.99.3：離開練習頁（換頁、回選單、上一頁）時，把這一頁的媒體元素暫停。
     ⚠ 原因：iOS 會把舊頁面整個暫存（上一頁快取），連同還開著的媒體元素（v.99 起閒置 60 秒才暫停）。
       新頁面再開自己的媒體元素，iOS 同時有兩個播放器，背景重新協調時，剛出聲的那一小段音高會偏低
       （作者實測：播單旋律 → 切到兩聲部 → 按標準音 A → 馬上播題目，預備拍偏低）。
     只聽 pagehide：切到別的 App 觸發的是 visibilitychange，不會走到這裡，背景繼續播完不受影響。
     暫停後 pause 事件會把出口切回 direct；回到這一頁時，下次播放照原本的流程重新要回媒體播放。 */
  var allMO = [];
  /* v.99.5：切到背景或鎖螢幕 → 標記所有媒體元素「回來後要重新要回」（見 claimMedia 的 stale） */
  if (global.document && global.document.addEventListener) {
    global.document.addEventListener('visibilitychange', function () {
      if (global.document.hidden) allMO.forEach(function (mo) { mo.stale = true; });
    });
  }
  if (global.addEventListener) {
    global.addEventListener('pagehide', function () {
      allMO.forEach(function (mo) {
        try { if (mo.el && !mo.el.paused) mo.el.pause(); } catch (e) {}
      });
      setNowPlaying('none');
    });
  }
  /* 總線：第一次用到時建立，先接 direct */
  function busOf(ctx) {
    if (ctx.__mo) return ctx.__mo;
    var mo = { bus: ctx.createGain(), dest: null, el: null, route: 'direct',
               state: 'idle', busyUntil: 0, idleTimer: 0, warmed: false };   // warmed：這個 context 暖機過了沒（v.99.2）
    try {
      mo.dest = ctx.createMediaStreamDestination();
      mo.el = document.createElement('audio');
      mo.el.setAttribute('playsinline', '');
      mo.el.srcObject = mo.dest.stream;
      /* iOS 自己把媒體元素暫停時（例如被別的 App 搶走），出口立刻切回 direct，
         否則之後的聲音會送進一個暫停中的元素，什麼都聽不到 */
      mo.el.addEventListener('pause', function () {
        if (mo.state !== 'claiming' && mo.el.paused) routeTo(ctx, mo, 'direct');   // v.99.5：事件晚到時已重新播起來就不動
      });
    } catch (e) { mo.dest = null; mo.el = null; }
    mo.bus.connect(ctx.destination);
    ctx.__mo = mo;
    allMO.push(mo);
    return mo;
  }
  function routeTo(ctx, mo, which) {
    if (mo.route === which) return;
    try { mo.bus.disconnect(); } catch (e) {}
    /* v.99.5 正式做法：媒體元素「只佔通道」——照樣叫醒、照樣在播（讓 iOS 承認這是正在播放的 App：
       切回來要得回聲音、動態島與鎖定畫面照常顯示），但播的是沒有任何輸入的無聲串流；
       聲音本身一律直接接 destination，不經過媒體元素轉送。
       ⚠ 原因：經過媒體元素轉送時，iPhone 偶爾會「暫時放慢播放速度」補緩衝——
         實測標準音 A 之後馬上播題目，開頭偏低約 80 音分、0.3 秒後瞬間跳回（v.99.4 實驗證實，見手冊 21.7）。
       除錯模式的「實驗：經過播放器」開關可以切回舊做法對照（viaPlayer）。
       mo.route 仍叫 'media'：代表「媒體元素已要回、正在佔通道」，其他判斷照舊。 */
    mo.viaPlayer = (which === 'media' && viaPlayer());   // 給除錯面板顯示「實際」接到哪裡
    mo.bus.connect(mo.viaPlayer ? mo.dest : ctx.destination);
    mo.route = which;
  }
  /* 所有聲音的出口 */
  function outputFor(ctx) {
    if (!mediaOut.enabled || !isRealtime(ctx)) return ctx.destination;
    try { return busOf(ctx).bus; } catch (e) { return ctx.destination; }
  }
  /* v.99.3：記下這個 context 排定的最後一個音「在音訊時間上」何時結束。
     頁面切回來時用它判斷「題目被打斷、還沒播完」（見各頁 wakeAudioOnReturn）。
     與 markBusy 不同：markBusy 只給媒體元素的閒置判斷用，沒開媒體輸出時不會記。 */
  function noteEnd(ctx, endTime) {
    if (ctx && !(endTime <= ctx.__noteEnd)) ctx.__noteEnd = endTime;
  }
  function pendingAudio(ctx) {
    return !!(ctx && ctx.__noteEnd && ctx.currentTime < ctx.__noteEnd);
  }
  function markBusy(ctx, endTime) {
    var mo = ctx && ctx.__mo;
    if (mo && endTime > mo.busyUntil) mo.busyUntil = endTime;
  }
  function setNowPlaying(state) {
    try {
      var ms = navigator.mediaSession;
      if (!ms) return;
      var meta = mediaOut.meta || {};
      if (state === 'playing' && global.MediaMetadata) {
        ms.metadata = new global.MediaMetadata({
          title: meta.title || '音樂聽力練習',
          artist: meta.artist || '音樂聽力練習',
          artwork: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
        var stop = function () { try { if (meta.onStop) meta.onStop(); } catch (e) {} };
        try { ms.setActionHandler('pause', stop); } catch (e) {}
        try { ms.setActionHandler('stop', stop); } catch (e) {}
      }
      ms.playbackState = state;
    } catch (e) {}
  }
  /* 這個 context 還需要「要回媒體播放」嗎？（頁面的播放閘門用它決定要不要先處理） */
  function mediaNeedsClaim(ctx) {
    if (!mediaOut.enabled || !isRealtime(ctx)) return false;
    var mo = ctx.__mo;
    if (!mo) return true;
    if (!mo.el) return false;                       // 這台不支援媒體元素輸出，走 direct
    return mo.state !== 'claiming' && (mo.route !== 'media' || mo.el.paused || !!mo.stale);
  }
  function mediaSettled(ctx) {
    return !(ctx && ctx.__mo && ctx.__mo.state === 'claiming');
  }
  /* ⚠ 一定要在使用者點擊的「同一個呼叫堆疊」裡呼叫，iOS 才會讓媒體元素播起來 */
  function claimMedia(ctx) {
    if (!mediaOut.enabled || !isRealtime(ctx)) return;
    var mo;
    try { mo = busOf(ctx); } catch (e) { return; }
    if (!mo.el || mo.state === 'claiming') return;
    if (mo.route === 'media' && !mo.el.paused && !mo.stale) return;
    mo.state = 'claiming';
    /* v.99.5：從背景／鎖螢幕回來（stale）而媒體元素看起來還在播：先停再播，重新向 iOS 登記「正在播放」。
       媒體元素只播無聲時，iOS 鎖螢幕後可能把它從「正在播放」移除（動態島消失），但 paused 仍是 false，
       不重新要回就一直回不來。state 已是 'claiming'，pause 事件不會把出口切回 direct。 */
    mo.stale = false;
    if (!mo.el.paused) { try { mo.el.pause(); } catch (e) {} }
    var done = false;
    function ok() {
      if (done) return; done = true;
      routeTo(ctx, mo, 'media');
      setNowPlaying('playing');
      startIdleWatch(ctx, mo);
      measureWake(ctx, mo);
      var ready = function () {
        mo.state = 'ready'; mediaOut.fails = 0;
        if (mo.el.paused) routeTo(ctx, mo, 'direct');   // 暖機期間被系統暫停：改走 direct，不要送進暫停中的元素
      };
      if (mo.warmed) { ready(); return; }
      mo.warmed = true;
      setTimeout(ready, MEDIA_FIRST_WARMUP_MS);   // 暖機期間 state 維持 'claiming'，閘門會等
    }
    function fail() {
      if (done) return; done = true;
      mo.state = 'ready';
      try { mo.el.pause(); } catch (e) {}
      routeTo(ctx, mo, 'direct');
      if (++mediaOut.fails >= MEDIA_MAX_FAILS) mediaOut.enabled = false;
    }
    var p;
    try { p = mo.el.play(); } catch (e) { fail(); return; }
    if (p && p.then) p.then(ok, fail); else ok();
    setTimeout(function () { if (!done) fail(); }, MEDIA_CLAIM_TIMEOUT);
  }
  /* 閒置一陣子就暫停媒體元素，並把出口切回 direct（暫停中的媒體元素出不了聲音） */
  function startIdleWatch(ctx, mo) {
    clearInterval(mo.idleTimer);
    mo.idleTimer = setInterval(function () {
      if (ctx.state === 'closed' || !mo.el || mo.el.paused) { clearInterval(mo.idleTimer); return; }
      if (ctx.currentTime > mo.busyUntil + MEDIA_IDLE_SEC) {
        clearInterval(mo.idleTimer);
        try { mo.el.pause(); } catch (e) {}
        routeTo(ctx, mo, 'direct');
        setNowPlaying('paused');
      }
    }, 1000);
  }
  /* context 不用了：停掉它的媒體元素 */
  function releaseMedia(ctx) {
    var mo = ctx && ctx.__mo;
    if (!mo) return;
    clearInterval(mo.idleTimer);
    try { if (mo.el) { mo.el.pause(); mo.el.srcObject = null; } } catch (e) {}
  }

  /* 把已載入的音色改接到另一個 AudioContext（v.97.6）
     iOS 把 App 切到背景再回來時，舊的 context 可能「說自己在跑、其實已經斷線」，
     這時頁面會換一個在使用者手勢裡新建的 context。
     AudioBuffer 不屬於任何 context（規格明定可以跨 context 使用），
     所以 Salamander 已解碼的取樣直接沿用，不必重新解碼，幾乎不用等。
     ⚠ soundfont-player 的音色在內部綁死原本的 context，搬不過去 → 回傳 false，由頁面重新載入。 */
  function rebind(inst, ctx) {
    if (!inst || !ctx || !(inst instanceof SalamanderPiano || inst instanceof WindVoice || inst instanceof StringVoice)) return false;
    try { inst.stop(0); } catch (e) {}    // 舊 context 上凍住的音符一併取消（立刻停止，不淡出）
    inst.ctx = ctx; dbg.ctx = ctx;
    return true;
  }

  /* 對外介面：回傳的物件與 soundfont-player 的 instrument 相容。
     載入 Salamander 失敗時自動退回原本的音色，不讓使用者卡住。 */

  async function load(ctx, opts) {
    opts = opts || {};
    var want = opts.kit || currentKit();
    if (want === 'salamander') {
      try {
        var inst = await buildSalamander(ctx, opts.onProgress);
        inst.__kit = 'salamander';
        if (isRealtime(ctx)) { dbg.ctx = ctx; dbg.kit = 'Yamaha C5'; }
        return inst;
      } catch (e) {
        if (opts.onFallback) opts.onFallback(e);
      }
    }
    var m = await buildMusyng(ctx);
    m.__kit = 'musyng';
    if (isRealtime(ctx)) { dbg.ctx = ctx; dbg.kit = '標準音色'; }
    /* soundfont 音色的發聲在套件內部，這裡記下每個音的結束時間，閒置判斷才準 */
    var mPlay = m.play;
    m.play = function (midi, when, o) {
      var t = (when == null) ? ctx.currentTime : when;
      markBusy(ctx, t + ((o && o.duration) || 3.3) + RELEASE);
      noteEnd(ctx, t + ((o && o.duration) || 3.3) + RELEASE);
      return mPlay.apply(this, arguments);
    };
    /* 標準音色停止時自帶 0.3 秒 release；播放鎖等它放完才解開 */
    var mStop = m.stop;
    m.stop = function () {
      ctx.__noteEnd = 0;                    // 已經停掉，不算還沒播完（v.99.3）
      var r = mStop.apply(this, arguments);
      lockRelease(RELEASE);
      return r;
    };
    return m;
  }

  /* ---------- 導出用：把一串音符離線算成音訊 ----------
     導出不能用「邊播邊錄」（要等完整播放時間），而是用 OfflineAudioContext 重算一次。
     兩套音色都支援：AudioBuffer 可以跨 context 共用，只要取樣率相同。 */

  /* 把原本音色的 data URI 解碼成 AudioBuffer。
     只解碼這一題用得到的音，不必整組 88 個都解（導出會快很多）。 */
  var musyngData = null;
  async function musyngBuffers(ctx, midis) {
    if (!musyngData) {
      if (!(global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.acoustic_grand_piano)) {
        await loadScript(MUSYNG.file);
      }
      musyngData = global.MIDI.Soundfont.acoustic_grand_piano;
    }
    var byMidi = {};
    Object.keys(musyngData).forEach(function (n) {
      var mi = midiOfName(n);
      if (mi !== null) byMidi[mi] = musyngData[n];
    });
    var avail = Object.keys(byMidi).map(Number);
    var need = {};
    midis.forEach(function (m) {
      var best = avail[0];
      avail.forEach(function (k) { if (Math.abs(k - m) < Math.abs(best - m)) best = k; });
      need[best] = 1;
    });
    var out = {};
    var keys = Object.keys(need).map(Number);
    for (var i = 0; i < keys.length; i++) {
      try { out[keys[i]] = await ctx.decodeAudioData(dataUriToBuf(byMidi[keys[i]])); } catch (e) {}
    }
    return out;
  }

  async function salamanderBuffers(ctx, midis) {
    if (!salData) {
      await loadScript(SAL.file);
      salData = (global.MIDI && global.MIDI.Soundfont && global.MIDI.Soundfont.salamander_piano) || null;
      if (!salData) throw new Error('Salamander 音色資料不完整');
    }
    var byMidi = {};
    Object.keys(salData).forEach(function (n) {
      var mi = midiOfName(n);
      if (mi !== null) byMidi[mi] = salData[n];
    });
    var avail = Object.keys(byMidi).map(Number);
    var need = {};
    midis.forEach(function (m) {
      var best = avail[0];
      avail.forEach(function (k) { if (Math.abs(k - m) < Math.abs(best - m)) best = k; });
      need[best] = 1;
    });
    var out = {};
    var keys = Object.keys(need).map(Number);
    for (var i = 0; i < keys.length; i++) {
      try { out[keys[i]] = await ctx.decodeAudioData(dataUriToBuf(byMidi[keys[i]])); } catch (e) {}
    }
    return out;
  }

  /* events: [{ midi, time, duration, gain }]，time 與 duration 單位是秒。
     回傳算好的 AudioBuffer。音色依使用者目前的設定，加工也完全一致——
     所以導出的檔案跟他在 App 裡聽到的一模一樣。 */
  async function renderOffline(events, opts) {
    opts = opts || {};
    var kit = opts.kit || currentKit();
    var tail = 1.0;                       // 尾端留一點空間給最後一個音的 release
    if (events.some(function (e) { return e.inst === 'flute' || e.inst === 'bassoon'; })) tail += WIND.revTime;   // 管樂多留殘響尾巴
    events.forEach(function (e) { if (isStr(e.inst)) tail = Math.max(tail, 1 + STR[e.inst].revT); });
    var total = 0;
    events.forEach(function (e) {
      var end = (e.type === 'click')
        ? (e.time || 0) + 0.1
        : (e.time || 0) + (e.duration || 3.3) + RELEASE;
      if (end > total) total = end;
    });
    total += tail;

    var OfflineCtx = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    var ctx = new OfflineCtx(2, Math.ceil(44100 * total), 44100);

    /* 預備拍的節拍器是振盪器不是鋼琴音，這裡一起畫進去。
       參數與各練習頁即時播放時完全相同（三角波、重拍 1000 Hz、弱拍 700 Hz）。 */
    var clicks = events.filter(function (e) { return e.type === 'click'; });
    clicks.forEach(function (e) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = e.freq || 700;
      var t = e.time || 0;
      g.gain.setValueAtTime(e.gain == null ? 0.2 : e.gain, t);
      g.gain.exponentialRampToValueAtTime(0.01, t + 0.05);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.05);
    });

    events = events.filter(function (e) { return e.type !== 'click'; });
    /* v111：標了 inst＝'organ' 的音用管風琴 */
    var orgEv = events.filter(function (e) { return e.inst === 'organ'; });
    if (orgEv.length) {
      var ov = new WindVoice(ctx, await windSet(ctx, 'organ', orgEv.map(function (e) { return e.midi; })), { release: ORGAN.release, reverb: ORGAN.reverb });
      orgEv.forEach(function (e) { ov.play(e.midi, e.time || 0, { duration: e.duration, gain: e.gain }); });
      events = events.filter(function (e) { return e.inst !== 'organ'; });
    }
    /* v118：弦樂 */
    for (var tone in STR) {
      var strEv = events.filter(function (e) { return e.inst === tone; });
      if (!strEv.length) continue;
      var sv = new StringVoice(ctx, tone, await strSets(ctx, tone, strEv));
      strEv.forEach(function (e) { sv.play(e.midi, e.time || 0, e); });
      sv.flush();
      events = events.filter(function (e) { return e.inst !== tone; });
    }
    /* v110：標了 inst（'flute'／'bassoon'）的音用管樂音色，殘響與練習頁相同 */
    var windEv = events.filter(function (e) { return e.inst === 'flute' || e.inst === 'bassoon'; });
    if (windEv.length) {
      var voices = {};
      for (var wi = 0; wi < 2; wi++) {
        var nm = wi ? 'bassoon' : 'flute';
        var mm = windEv.filter(function (e) { return e.inst === nm; }).map(function (e) { return e.midi; });
        if (mm.length) voices[nm] = new WindVoice(ctx, await windSet(ctx, nm, mm));
      }
      windEv.forEach(function (e) { voices[e.inst].play(e.midi, e.time || 0, { duration: e.duration, gain: e.gain }); });
      events = events.filter(function (e) { return windEv.indexOf(e) < 0; });
    }
    var midis = events.map(function (e) { return e.midi; });

    if (kit === 'salamander') {
      var buffers = await salamanderBuffers(ctx, midis);
      var gains = {};
      Object.keys(buffers).forEach(function (k) { gains[k] = normGain(buffers[k]); });
      var piano = new SalamanderPiano(ctx, buffers, gains);
      events.forEach(function (e) {
        piano.play(e.midi, e.time || 0, { duration: e.duration, gain: e.gain });
      });
    } else {
      /* 原本的音色：沒有任何加工，直接排程，與 soundfont-player 的行為一致 */
      var bufs = await musyngBuffers(ctx, midis);
      var keys = Object.keys(bufs).map(Number);
      events.forEach(function (e) {
        var best = keys[0];
        keys.forEach(function (k) { if (Math.abs(k - e.midi) < Math.abs(best - e.midi)) best = k; });
        if (!bufs[best]) return;
        var src = ctx.createBufferSource();
        src.buffer = bufs[best];
        src.playbackRate.value = Math.pow(2, (e.midi - best) / 12);
        var g = ctx.createGain();
        var base = (e.gain == null ? 3.5 : e.gain);
        var t = e.time || 0, d = e.duration || 3.3;
        g.gain.setValueAtTime(base, t);
        g.gain.setValueAtTime(base, t + d);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + RELEASE);
        src.connect(g); g.connect(ctx.destination);
        src.start(t); src.stop(t + d + RELEASE + 0.02);
      });
    }
    return await ctx.startRendering();
  }

  /* ---------- 除錯模式（v.99） ----------
     開啟：練習頁網址加 ?debug=audio；關閉：?debug=off。
     主畫面 App 沒有網址列 → 選單頁連點版本號 5 下也能開關（同一個 localStorage 鍵）。
     面板只「看」，不改變任何播放行為。 */
  var DEBUG_KEY = 'earTrainer.debug.audio';
  /* v.99.5：實驗開關改成反向——預設已是「直接輸出」，開關打開才改回 v.99.4 以前的「經過播放器」做對照 */
  var EXP_VIA_KEY = 'earTrainer.debug.expViaPlayer';
  function viaPlayer() {
    try { return localStorage.getItem(DEBUG_KEY) === '1' && localStorage.getItem(EXP_VIA_KEY) === '1'; }
    catch (e) { return false; }
  }
  var dbg = { ctx: null, kit: '', wakes: 0, ratio: null, measuring: false };
  /* 媒體元素叫醒後，比對它的時鐘與 context 的時鐘各走了多少（約 0.3 秒）。
     正常＝1.000；取樣率對錯時推測會是 0.919（44.1k 當 48k）或 1.088（48k 當 44.1k）。
     ⚠ 只量、不等：不影響第一個音出來的時間。量不到（媒體元素時鐘沒動）就記成 null。 */
  function measureWake(ctx, mo) {
    dbg.wakes++; dbg.ratio = null; dbg.measuring = true;
    var e0, c0;
    try { e0 = mo.el.currentTime; c0 = ctx.currentTime; } catch (e) { dbg.measuring = false; return; }
    setTimeout(function () {
      dbg.measuring = false;
      try {
        var de = mo.el.currentTime - e0, dc = ctx.currentTime - c0;
        dbg.ratio = (de > 0 && dc > 0.1) ? de / dc : null;
      } catch (e) {}
    }, 300);
  }
  function debugOn() {
    try {
      var q = new URLSearchParams(global.location.search).get('debug');
      if (q === 'audio') localStorage.setItem(DEBUG_KEY, '1');
      else if (q === 'off') localStorage.removeItem(DEBUG_KEY);
      return localStorage.getItem(DEBUG_KEY) === '1';
    } catch (e) { return false; }
  }
  function debugText() {
    var c = dbg.ctx, mo = c && c.__mo;
    var route = (mediaOut.enabled && mo && mo.route === 'media')
      ? (mo.viaPlayer ? '經過播放器（實驗）' : '直接（播放器只佔通道）') : '直接';
    var el = !mediaOut.enabled ? '不使用' : (!mo || !mo.el) ? '未叫醒' : (mo.el.paused ? '暫停' : '播放中');
    var ratio = dbg.measuring ? '量測中…' : (dbg.ratio == null ? (dbg.wakes ? '無法量測' : '—') : dbg.ratio.toFixed(3));
    return '🔧 音訊除錯\n' +
      '裝置　　' + (isIOSDevice() ? 'iOS' : '其他') + '\n' +
      '輸出　　' + route + '\n' +
      '取樣率　' + (c ? Math.round(c.sampleRate) : '—') + '\n' +
      '狀態　　' + (c ? c.state : '—') + '\n' +
      '播放器　' + el + '\n' +
      '時鐘比例 ' + ratio + '\n' +
      '叫醒次數 ' + dbg.wakes + '\n' +
      '音色　　' + (dbg.kit || '—');
  }
  function startDebugPanel() {
    if (!debugOn() || !global.document) return;
    var show = function () {
      if (document.getElementById('audioDebugPanel')) return;
      var p = document.createElement('div'); p.id = 'audioDebugPanel';
      p.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:3000;pointer-events:none;' +
        'background:rgba(20,20,20,0.78);color:#fff;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;' +
        'padding:6px 8px;border-radius:8px;';
      var info = document.createElement('div'); info.style.whiteSpace = 'pre';
      /* v.99.4：實驗開關（面板本身不擋點擊，只有這顆按鈕可以按）。設定記住，滑掉 App 重開也維持 */
      var exp = document.createElement('button'); exp.type = 'button'; exp.id = 'audioExpDirectBtn';
      exp.style.cssText = 'pointer-events:auto;margin-top:5px;font:11px ui-monospace,Menlo,Consolas,monospace;' +
        'color:#fff;background:#555;border:1px solid #999;border-radius:6px;padding:3px 6px;';
      exp.onclick = function () {
        try {
          if (localStorage.getItem(EXP_VIA_KEY) === '1') localStorage.removeItem(EXP_VIA_KEY);
          else localStorage.setItem(EXP_VIA_KEY, '1');
        } catch (e) {}
        tick();
      };
      p.appendChild(info); p.appendChild(exp);
      document.body.appendChild(p);
      var tick = function () {
        try {
          info.textContent = debugText();
          var on = viaPlayer();
          exp.textContent = '實驗：經過播放器　' + (on ? '開' : '關');
          exp.style.background = on ? '#2f6b45' : '#555';
        } catch (e) {}
      };
      tick(); setInterval(tick, 500);
    };
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }
  startDebugPanel();

  global.PianoEngine = {
    load: load,
    rebind: rebind,
    enableMediaOutput: enableMediaOutput,
    outputFor: outputFor,
    mediaNeedsClaim: mediaNeedsClaim,
    mediaSettled: mediaSettled,
    claimMedia: claimMedia,
    releaseMedia: releaseMedia,
    renderOffline: renderOffline,
    loadWinds: loadWinds,
    loadOrgan: loadOrgan,
    loadStrings: loadStrings,
    isStrings: isStr,
    stringParams: STR,
    organParams: ORGAN,
    setC5Balance: setC5Balance,
    c5Lift: c5Lift,
    getTimbre: getTimbre,
    clefTimbre: clefTimbre,
    clefTimbreKey: clefTimbreKey,
    setTimbre: setTimbre,
    windParams: WIND,
    currentKit: currentKit,
    setKit: setKit,
    DEFAULT_KIT: DEFAULT_KIT,
    LS_KEY: LS_KEY,
    params: SAL,
    STOP_FADE: STOP_FADE,
    holdUntil: holdUntil,
    pendingAudio: pendingAudio,
    isLocked: isLocked,
    onLockChange: onLockChange
  };
})(window);
