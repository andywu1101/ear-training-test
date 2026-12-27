/* ===== 設定記憶（v.116）=====
   每個練習頁的設定頁：設定一改就存，下次打開自動恢復上次的設定。
   - 記在 localStorage：App 練習用 earTrainer.settings.<頁>，音聽出考卷（?maker=1）另外用 earTrainer.maker.settings.<頁>，互不影響。
   - 模擬測驗（?exam=1）與考卷回顧（?paper=）不讀也不存（照考試規定出題）。
   - 恢復的方法是「代替使用者按一次原本的按鈕」，畫面上連帶的變化（例如連結線能不能開、♩／♪）都照原本的程式走。
   - 自動處理：設定頁裡有 id 的 .switch-btns（按鈕組）、.level-tabs（難度分頁）、select、數字欄、拉桿、有 id 的勾選框、有 name 的單選。
     音色不在這裡記（PianoEngine 本來就會記）。頁面自己的狀態（節奏型勾選、自訂項目）由 extra.get／extra.set 處理。
   用法：SettingsMemory.init({ page: 'melody', root: 'pageMelSettings', extra: { get: fn, set: fn } }) */
(function () {
  'use strict';
  var q = location.search || '';
  var EXAM = /[?&]exam=1\b/.test(q) || /[?&]paper=/.test(q);
  var MAKER = /[?&]maker=1\b/.test(q);

  function skipSwitch(id) { return /timbre/i.test(id); }
  function fire(el, type) { try { el.dispatchEvent(new Event(type, { bubbles: true })); } catch (e) {} }
  function ds(b) { var o = {}; for (var k in b.dataset) o[k] = b.dataset[k]; return JSON.stringify(o); }

  /* 依畫面順序列出要記的控制項（順序很重要：例如拍號要先於連結線） */
  function controls(root) {
    var sel = '.switch-btns[id], .level-tabs[id], select[id], input[type=number][id], input[type=range][id], input[type=checkbox][id], input[type=radio][name]';
    return Array.prototype.filter.call(root.querySelectorAll(sel), function (el) {
      if (el.matches('.switch-btns') && skipSwitch(el.id)) return false;
      return true;
    });
  }
  function keyOf(el) {
    if (el.matches('.switch-btns')) return 'sw:' + el.id;
    if (el.matches('.level-tabs')) return 'tab:' + el.id;
    if (el.type === 'radio') return 'rad:' + el.name;
    return 'in:' + el.id;
  }

  function capture(root, extra) {
    var s = { v: 1, c: {} };
    controls(root).forEach(function (el) {
      var k = keyOf(el);
      if (el.matches('.switch-btns')) {
        var a = el.querySelector('button.active'); if (a) s.c[k] = ds(a);
      } else if (el.matches('.level-tabs')) {
        var t = el.querySelector('button.active'); if (t) s.c[k] = t.textContent.trim();
      } else if (el.type === 'radio') {
        if (el.checked) s.c[k] = el.value;
      } else if (el.type === 'checkbox') {
        s.c[k] = !!el.checked;
      } else {
        s.c[k] = el.value;
      }
    });
    if (extra && extra.get) { try { s.x = extra.get(); } catch (e) {} }
    return s;
  }

  function restore(root, s, extra) {
    var c = s.c || {}, doneRadio = {};
    controls(root).forEach(function (el) {
      var k = keyOf(el);
      if (!(k in c)) return;
      var v = c[k];
      try {
        if (el.matches('.switch-btns')) {
          var btn = Array.prototype.filter.call(el.querySelectorAll('button'), function (b) { return ds(b) === v; })[0];
          if (btn && !btn.classList.contains('active') && !btn.disabled) btn.click();
        } else if (el.matches('.level-tabs')) {
          var tb = Array.prototype.filter.call(el.querySelectorAll('button'), function (b) { return b.textContent.trim() === v; })[0];
          if (tb && !tb.classList.contains('active')) tb.click();
        } else if (el.type === 'radio') {
          if (doneRadio[el.name]) return; doneRadio[el.name] = 1;
          var r = root.querySelector('input[type=radio][name="' + el.name + '"][value="' + v + '"]');
          if (r && !r.checked) { r.checked = true; fire(r, 'change'); }
        } else if (el.type === 'checkbox') {
          if (el.checked !== !!v && !el.disabled) { el.checked = !!v; fire(el, 'change'); }
        } else if (el.tagName === 'SELECT') {
          var has = Array.prototype.some.call(el.options, function (o) { return o.value === v; });
          if (has && el.value !== v) { el.value = v; fire(el, 'change'); }
        } else {
          var n = parseFloat(v);
          if (!isFinite(n)) return;
          if (el.min !== '' && n < parseFloat(el.min)) n = parseFloat(el.min);
          if (el.max !== '' && n > parseFloat(el.max)) n = parseFloat(el.max);
          if (String(el.value) !== String(n)) { el.value = n; fire(el, 'input'); fire(el, 'change'); }
        }
      } catch (e) {}
    });
    if (extra && extra.set && s.x != null) { try { extra.set(s.x); } catch (e) {} }
  }

  window.SettingsMemory = {
    init: function (opt) {
      if (EXAM || !opt || !opt.page) return;
      var root = typeof opt.root === 'string' ? document.getElementById(opt.root) : opt.root;
      if (!root) return;
      var KEY = (MAKER ? 'earTrainer.maker.settings.' : 'earTrainer.settings.') + opt.page;
      var ready = false, timer = null;
      function save() {
        if (!ready) return;
        try { localStorage.setItem(KEY, JSON.stringify(capture(root, opt.extra))); } catch (e) {}
      }
      function later() { save(); clearTimeout(timer); timer = setTimeout(save, 0); }   // 馬上存一次；事件處理完的連帶變化再補存一次
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
      if (saved && saved.c) restore(root, saved, opt.extra);
      ready = true;
      ['click', 'change', 'input'].forEach(function (t) { root.addEventListener(t, later); });
      window.addEventListener('pagehide', save);
    }
  };
})();
