/*
 * 화면 — 원본 SwiftUI 앱의 Code_EditorView · MathKeypadView · MacKeypadView · Code_ExportSheet ·
 * Code_HistoryView · Code_SettingsView · Code_LayoutEditorView · Code_SymbolPickerView ·
 * Code_KeyboardPreviewView 를 옮긴 것.
 *
 * 배치
 * - 넓은 화면(PC · 태블릿): 수식 · 원문 · 키패드 · 기호 검색 · (남는 높이에) 기록.
 *   마우스/트랙패드가 있거나 물리 키보드를 쓰면 키패드가 노트북 키보드 모양이 되고 ⌥(Alt) 단축키가 먹는다.
 * - 좁은 터치 화면(휴대폰): 수식 · 원문 · 키패드. 검색 · 기록은 키패드 탭 줄 맨 앞의 탭.
 */
(function () {
  'use strict';
  var LK = window.LK;
  var settings = new LK.Settings();
  var R = null;                    // LK.Renderer — MathJax 가 준비되면 채워진다
  var IS_APPLE = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  var MOD = IS_APPLE ? { cmd: '⌘', shift: '⇧', opt: '⌥' } : { cmd: 'Ctrl+', shift: 'Shift+', opt: 'Alt+' };

  /** 단축키 표기를 기기에 맞게 (맥 ⌥ → 윈도우 Alt+). */
  function keysLabel(s) {
    if (IS_APPLE) return s;
    return s.replace(/⌘/g, 'Ctrl+').replace(/⌥/g, 'Alt+').replace(/⇧/g, 'Shift+').replace(/⌫/g, 'Backspace')
      .replace(/⏎/g, 'Enter').replace(/⇥/g, 'Tab');
  }

  // ───────────────────────────── 아이콘 (SF Symbols 대신 SVG) ─────────────────────────────

  var ICON_PATHS = {
    'delete.left': 'M9 5h11v14H9l-6-7z M12 9l5 6 M17 9l-5 6',
    'chevron.left': 'M15 5l-7 7 7 7',
    'chevron.right': 'M9 5l7 7-7 7',
    'arrow.right.to.line': 'M3 12h13 M11 7l5 5-5 5 M20 5v14',
    'arrow.left.to.line': 'M21 12H8 M13 7l-5 5 5 5 M4 5v14',
    'arrow.turn.down.right': 'M6 4v8a4 4 0 0 0 4 4h9 M15 12l4 4-4 4',
    'chevron.left.square': 'M4 4h16v16H4z M14 8l-4 4 4 4',
    'chevron.right.square': 'M4 4h16v16H4z M10 8l4 4-4 4',
    'selection.pin.in.out': 'M4 7V4h3 M17 4h3v3 M20 17v3h-3 M7 20H4v-3 M8 12h8',
    'space': 'M4 10v4h16v-4',
    'globe': 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
    'checkmark': 'M5 12l5 5 9-10',
    'doc.on.doc': 'M8 8h11v13H8z M5 16V3h11',
    'photo.on.rectangle': 'M7 7h14v12H7z M3 15V4h14 M9 17l4-4 3 3 2-2 3 3',
    'square.and.arrow.up': 'M12 3v12 M8 7l4-4 4 4 M5 11v10h14V11',
    'arrow.uturn.backward': 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
    'ellipsis.circle': 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8 12h.01 M12 12h.01 M16 12h.01',
    'magnifyingglass': 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M15.5 15.5L21 21',
    'clock': 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5l3 2',
    'xmark.circle.fill': 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M9 9l6 6 M15 9l-6 6',
    'trash': 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
    'keyboard': 'M3 6h18v12H3z M7 10h.01 M11 10h.01 M15 10h.01 M7 14h10',
    'gearshape': 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
    'plus': 'M12 5v14 M5 12h14',
    'arrow.counterclockwise': 'M4 4v6h6 M5 15a8 8 0 1 0 2-9l-3 4',
    'rectangle.bottomthird.inset.filled': 'M3 5h18v14H3z M5 13h14v4H5z',
    'text.insert': 'M4 6h10 M4 12h6 M4 18h10 M17 9v6 M14 12h6',
    'arrow.triangle.2.circlepath': 'M4 12a8 8 0 0 1 14-5l2 2 M20 4v5h-5 M20 12a8 8 0 0 1-14 5l-2-2 M4 20v-5h5'
  };
  function icon(name, cls) {
    var d = ICON_PATHS[name] || ICON_PATHS.plus;
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  }

  // ───────────────────────────── 작은 DOM 도우미 ─────────────────────────────

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function $(sel) { return document.querySelector(sel); }

  var toastTimer = null;
  function toast(message) {
    var t = $('#toast');
    t.textContent = message;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1400);
  }

  /** 길게 누르기 (터치) + 오른쪽 클릭. 길게 누른 뒤의 클릭은 삼킨다. */
  function onLongPress(el, callback) {
    var timer = null, start = null, fired = false;
    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      fired = false; start = { x: e.clientX, y: e.clientY };
      timer = setTimeout(function () { fired = true; timer = null; callback(start.x, start.y); }, 500);
    });
    function cancel(e) {
      if (!timer) return;
      if (e.type === 'pointermove' && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) return;
      clearTimeout(timer); timer = null;
    }
    el.addEventListener('pointermove', cancel);
    el.addEventListener('pointerup', cancel);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('click', function (e) { if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; } }, true);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); if (!fired) callback(e.clientX, e.clientY); });
  }

  // ───────────────────────────── 팝업 메뉴 ─────────────────────────────

  var openMenu = null;
  function closeMenu() {
    if (!openMenu) return;
    openMenu.remove(); openMenu = null;
    document.removeEventListener('pointerdown', outsideMenu, true);
  }
  function outsideMenu(e) { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }
  /** items: [{label, icon, shortcut, action, danger, disabled} | 'sep'] */
  function showMenu(x, y, items) {
    closeMenu();
    var menu = h('div', { class: 'popmenu', role: 'menu' });
    items.forEach(function (it) {
      if (it === 'sep') { menu.appendChild(h('div', { class: 'sep' })); return; }
      var b = h('button', { role: 'menuitem', class: it.danger ? 'danger' : '', disabled: !!it.disabled,
        html: (it.icon ? icon(it.icon) : '') + '<span></span>' + (it.shortcut ? '<span class="sc">' + keysLabel(it.shortcut) + '</span>' : '') });
      b.children[it.icon ? 1 : 0].textContent = it.label;
      b.addEventListener('click', function () { closeMenu(); it.action(); });
      menu.appendChild(b);
    });
    document.body.appendChild(menu);
    var r = menu.getBoundingClientRect();
    menu.style.left = Math.max(6, Math.min(x, innerWidth - r.width - 6)) + 'px';
    menu.style.top = Math.max(6, Math.min(y, innerHeight - r.height - 6)) + 'px';
    openMenu = menu;
    setTimeout(function () { document.addEventListener('pointerdown', outsideMenu, true); });
  }

  // ───────────────────────────── 클립보드 ─────────────────────────────

  var Clip = {
    text: function (text) {
      if (navigator.clipboard && window.isSecureContext) {
        return navigator.clipboard.writeText(text).catch(function () { return Clip.legacyText(text); });
      }
      return Clip.legacyText(text);
    },
    legacyText: function (text) {
      return new Promise(function (resolve, reject) {
        var ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0;opacity:0' });
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        ok ? resolve() : reject(new Error('copy failed'));
      });
    },
    /**
     * 그림만 올린다 — 글자는 같이 올리지 않는다 (받는 앱이 글자를 골라 LaTeX 이 붙지 않게).
     * Safari 는 클릭(키 입력) 처리 중에 ClipboardItem 을 '바로' 만들어야 하므로 Blob 의 Promise 를 넘긴다.
     */
    image: function (blobPromise) {
      if (!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write || !window.isSecureContext) {
        return Promise.reject(new Error('unsupported'));
      }
      try {
        return navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      } catch (e) {
        return blobPromise.then(function (blob) { return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); });
      }
    }
  };

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /** 공유 시트(휴대폰) — 안 되면 내려받기. */
  function shareOrSave(blob, name) {
    var file = null;
    try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: '수식' }).catch(function (e) {
        if (e && e.name === 'AbortError') return;
        download(blob, name);
      });
    }
    download(blob, name);
    return Promise.resolve();
  }

  // ───────────────────────────── 상태 ─────────────────────────────

  var model = null;
  var ui = {
    wide: false, keyboardShape: false, physicalSeen: false,
    searchText: '', searchHighlight: 0,
    historyFocused: false, historyHighlight: 0, historyVisible: false,
    phoneTab: null, optionHeld: false, shiftHeld: false, optionTimer: null,
    sourceFocused: false
  };
  var els = {};

  function finePointer() { return matchMedia('(any-pointer: fine)').matches && matchMedia('(any-hover: hover)').matches; }
  function decideLayout() {
    var fine = finePointer();
    var wide = fine || (innerWidth >= 700 && innerHeight >= 500);
    var style = settings.keypadStyle;
    var shape = wide && (style === 'keyboard' || (style === 'auto' && (fine || ui.physicalSeen)));
    return { wide: wide, keyboardShape: shape };
  }
  function selectionColor() { return matchMedia('(prefers-color-scheme: dark)').matches ? '#2F4C86' : '#BFD2F7'; }
  function previewFontSize() { return ui.wide ? 34 : 28; }

  // ───────────────────────────── 수식 창 (MathPreviewPane) ─────────────────────────────

  /**
   * 편집 중인 수식을 보여주는 창. 누르면 그 자리로 커서, 끌면 구간 선택.
   * opts: {caretId, fontSize(), onDoubleTap, beforePointer}
   */
  function Preview(getModel, opts) {
    this.getModel = getModel;
    this.opts = opts;
    this.scroll = h('div', { class: 'formula-scroll' });
    this.formula = h('div', { class: 'formula' });
    this.scroll.appendChild(this.formula);
    this.el = h('div', { class: 'preview' }, [this.scroll]);
    var self = this, start = null, lastTap = null;
    function point(e) {
      var svg = self.formula.querySelector('svg');
      if (!svg) return null;
      var o = LK.Renderer.origin(svg);
      return { x: e.clientX - o.x, y: e.clientY - o.y };
    }
    this.formula.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      if (opts.beforePointer) opts.beforePointer();
      start = point(e);
      if (!start) return;
      try { self.formula.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      e.preventDefault();
      self.getModel().select(start, start, opts.fontSize());
    });
    this.formula.addEventListener('pointermove', function (e) {
      if (!start) return;
      var p = point(e);
      if (p) self.getModel().select(start, p, opts.fontSize());
    });
    function end(e) {
      if (!start) return;
      var p = point(e) || start;
      self.getModel().select(start, p, opts.fontSize());
      // 두 번 톡 = 그 칸 전체 선택 (휴대폰).
      if (opts.onDoubleTap && Math.hypot(p.x - start.x, p.y - start.y) < 8) {
        var now = Date.now();
        if (lastTap && now - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) {
          opts.onDoubleTap(p); lastTap = null;
        } else lastTap = { t: now, x: p.x, y: p.y };
      }
      start = null;
    }
    this.formula.addEventListener('pointerup', end);
    this.formula.addEventListener('pointercancel', function () { start = null; });
  }
  Preview.prototype.render = function () {
    if (!R) return;
    var m = this.getModel();
    this.formula.style.fontSize = this.opts.fontSize() + 'px';
    R.renderInto(this.formula, m.displayLaTeX(this.opts.caretId), true);
    // 커서가 보이도록 가로 스크롤.
    var caret = this.formula.querySelector('#' + this.opts.caretId);
    if (caret) {
      var c = caret.getBoundingClientRect(), s = this.scroll.getBoundingClientRect();
      if (c.right > s.right - 12) this.scroll.scrollLeft += c.right - s.right + 24;
      else if (c.left < s.left + 12) this.scroll.scrollLeft -= s.left - c.left + 24;
    }
  };

  // ───────────────────────────── 키 하나 (MathKeyButton) ─────────────────────────────

  function keyFaceHTML(face, size) {
    if (face.k === 'math') return '<span class="face" style="font-size:' + size + 'px">' + (R ? R.face(face.v) : '') + '</span>';
    if (face.k === 'symbol') return '<span class="face">' + icon(face.v) + '</span>';
    return null;
  }
  function setFace(el, face, size, textSize) {
    var html = keyFaceHTML(face, size);
    if (html !== null) { el.innerHTML = html; return; }
    var span = h('span', { class: 'label', style: 'font-size:' + textSize + 'px' });
    span.textContent = face.v;
    el.innerHTML = '';
    el.appendChild(span);
  }

  /** 키 버튼. opts: {height, prominent, spaceCursorDrag, onPress(id)} */
  function keyButton(key, opts) {
    var b = h('button', { class: 'key' + (opts.prominent ? ' prominent' : ''), tabindex: '-1', title: key.name,
      'aria-label': key.name, style: 'height:' + opts.height + 'px' });
    var size = Math.min(opts.height * 0.46, 20);
    setFace(b, key.face, size, Math.min(opts.height * 0.38, 16));
    if (key.alts && key.alts.length) b.appendChild(h('span', { class: 'alt-dot' }));
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });   // 키를 눌러도 포커스를 뺏지 않는다

    if (opts.spaceCursorDrag && key.id === 'act.space') {
      spaceCursor(b, opts.onPress);
      return b;
    }
    b.addEventListener('click', function () { opts.onPress(key.id); });
    if (key.alts && key.alts.length) {
      onLongPress(b, function (x, y) {
        showMenu(x, y, key.alts.map(function (id) {
          var alt = LK.Catalog.key(id);
          return alt && { label: alt.name, action: function () { opts.onPress(alt.id); } };
        }).filter(Boolean));
      });
    } else {
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    }
    return b;
  }

  /** 공백 키 — 톡 = 공백, 꾹(0.35초) 누른 채 좌우로 끌면 14px 마다 커서 한 칸. */
  function spaceCursor(b, onPress) {
    b.classList.add('space-cursor');
    var timer = null, cursorMode = false, cancelled = false, lastX = 0, sx = 0, sy = 0, active = false;
    b.addEventListener('pointerdown', function (e) {
      active = true; cancelled = false; cursorMode = false; lastX = sx = e.clientX; sy = e.clientY;
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      b.classList.add('pressed');
      timer = setTimeout(function () {
        if (cancelled) return;
        cursorMode = true; b.classList.add('active');
        try { navigator.vibrate && navigator.vibrate(10); } catch (err) { /* 무시 */ }
      }, 350);
    });
    b.addEventListener('pointermove', function (e) {
      if (!active) return;
      if (cursorMode) {
        var dx = e.clientX - lastX;
        while (Math.abs(dx) >= 14) {
          onPress(dx > 0 ? 'act.right' : 'act.left');
          lastX += dx > 0 ? 14 : -14;
          dx = e.clientX - lastX;
        }
      } else if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) {
        cancelled = true; clearTimeout(timer);
      }
    });
    function end(e) {
      if (!active) return;
      clearTimeout(timer);
      if (e.type === 'pointerup' && !cursorMode && !cancelled) onPress('act.space');
      active = false; cursorMode = false; cancelled = false;
      b.classList.remove('pressed', 'active');
    }
    b.addEventListener('pointerup', end);
    b.addEventListener('pointercancel', end);
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ───────────────────────────── 터치 키패드 (MathKeypadView) ─────────────────────────────

  var QUICK_OPERATORS = ['o.plus', 'o.minus', 'o.times', 'r.eq'];

  /**
   * 기능 줄 + 페이지 탭 + 키 격자.
   * opts: {keyHeight, extraTabs:[{id,title,icon}], extraSelection: get/set, extraContent(id, el),
   *        reservedRows=8, swipesPages, spaceCursorDrag, fixedRows (키 격자 높이를 이 줄 수로 고정)}
   */
  function Keypad(getModel, opts) {
    this.getModel = getModel;
    this.opts = opts;
    this.el = h('div', { class: 'keypad' });
    var self = this;
    if (opts.swipesPages) {
      var start = null, swiping = false;
      this.el.addEventListener('pointerdown', function (e) {
        if (e.target.closest('.tabs') || e.target.closest('.space-cursor')) { start = null; return; }
        start = { x: e.clientX, y: e.clientY }; swiping = false;
      });
      this.el.addEventListener('pointermove', function (e) {
        if (start && Math.abs(e.clientX - start.x) > 24) swiping = true;
      });
      this.el.addEventListener('pointerup', function (e) {
        if (!start) return;
        var dx = e.clientX - start.x, dy = e.clientY - start.y;
        start = null;
        // 세로 스크롤과 헷갈리지 않게, 확실히 옆으로 민 것만.
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) self.swipe(dx < 0 ? 1 : -1);
      });
      this.el.addEventListener('click', function (e) {
        if (swiping) { e.stopPropagation(); e.preventDefault(); swiping = false; }
      }, true);
    }
  }
  Keypad.prototype.tabOrder = function () {
    var ex = (this.opts.extraTabs || []).map(function (t) { return 'extra:' + t.id; });
    return ex.concat(this.getModel().layout().pages.map(function (p) { return p.id; }));
  };
  Keypad.prototype.currentTab = function () {
    var ex = this.opts.extraSelection ? this.opts.extraSelection.get() : null;
    return ex ? 'extra:' + ex : this.getModel().currentPage().id;
  };
  Keypad.prototype.swipe = function (delta) {
    var order = this.tabOrder(), here = order.indexOf(this.currentTab()), next = here + delta;
    if (here < 0 || next < 0 || next >= order.length) return;
    this.selectTab(order[next]);
    try { navigator.vibrate && settings.hapticFeedback && navigator.vibrate(5); } catch (e) { /* 무시 */ }
  };
  Keypad.prototype.selectTab = function (tab) {
    if (tab.indexOf('extra:') === 0) {
      this.opts.extraSelection.set(tab.slice(6));
    } else {
      if (this.opts.extraSelection) this.opts.extraSelection.set(null);
      this.getModel().pageID = tab;
    }
    this.render();
  };
  Keypad.prototype.functionRowKeys = function () {
    var ids = this.getModel().layout().functionRow.slice();
    // 사칙연산 — 어느 페이지에서든 누르게 기능 줄에 늘 붙인다 (저장 배열은 건드리지 않는다).
    var extra = QUICK_OPERATORS.filter(function (id) { return ids.indexOf(id) < 0; });
    var at = ids.indexOf('act.backspace');
    Array.prototype.splice.apply(ids, [at < 0 ? ids.length : at, 0].concat(extra));
    return ids;
  };
  /** 휴대폰 배열(7열)이면 기능 줄을 두 줄로. */
  Keypad.prototype.twoRowFunction = function () { return this.getModel().layout().columns <= 7; };
  Keypad.prototype.render = function () {
    var m = this.getModel(), o = this.opts, kh = o.keyHeight, self = this;
    var press = function (id) { m.press(id); };
    var el = this.el;
    var gridScroll = el.querySelector('.grid') ? el.querySelector('.grid').scrollTop : 0;
    var tabsScroll = el.querySelector('.tabs') ? el.querySelector('.tabs').scrollLeft : 0;
    el.innerHTML = '';

    // 기능 줄. 휴대폰(7열 배열)은 두 줄로 나눈다 — 윗줄 = 지우기·이동·복사·내보내기,
    // 아랫줄 = + − × = 와 ⌫. 한 줄에 12개를 넣으면 ⌫ 가 손가락보다 작아진다 (2026-12-09 사용자 요청).
    var fnKeys = this.functionRowKeys();
    var fnRows = this.twoRowFunction()
      ? [fnKeys.filter(function (id) { return QUICK_OPERATORS.indexOf(id) < 0 && id !== 'act.backspace'; }),
         fnKeys.filter(function (id) { return QUICK_OPERATORS.indexOf(id) >= 0 || id === 'act.backspace'; })]
      : [fnKeys];
    fnRows.forEach(function (ids, rowIndex) {
      var fn = h('div', { class: 'row' });
      // 두 줄일 때 아랫줄(⌫ 가 있는 줄)은 1.3배 높이 — ⌫ 를 위아래로도 크게 (2026-12-09 사용자 요청).
      var rowH = kh * 0.85 * (fnRows.length > 1 && rowIndex === 1 ? 1.3 : 1);
      ids.forEach(function (id) {
        var key = LK.Catalog.key(id);
        if (!key) return;
        var b = keyButton(key, { height: rowH, prominent: QUICK_OPERATORS.indexOf(id) < 0,
          spaceCursorDrag: o.spaceCursorDrag, onPress: press });
        if (fnRows.length > 1 && id === 'act.backspace') b.style.flexGrow = '2';   // ⌫ 를 두 칸 폭으로
        fn.appendChild(b);
      });
      el.appendChild(fn);
    });

    // 탭 줄
    var tabs = h('div', { class: 'tabs', style: 'height:' + (kh * 0.8) + 'px' });
    var extraSel = o.extraSelection ? o.extraSelection.get() : null;
    (o.extraTabs || []).forEach(function (t) {
      var b = h('button', { class: 'tab' + (t.id === extraSel ? ' selected' : ''), style: 'height:' + (kh * 0.7) + 'px',
        html: icon(t.icon) + '<span></span>', tabindex: '-1' });
      b.lastChild.textContent = t.title;
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { self.selectTab('extra:' + t.id); });
      tabs.appendChild(b);
    });
    m.layout().pages.forEach(function (page) {
      var sel = !extraSel && page.id === m.currentPage().id;
      var b = h('button', { class: 'tab' + (sel ? ' selected' : ''), style: 'height:' + (kh * 0.7) + 'px', tabindex: '-1' });
      var ik = LK.Catalog.key(page.iconKeyID);
      if (ik) {
        var f = h('span', { class: 'tab-face' });
        if (ik.face.k === 'math') f.innerHTML = R ? R.face(ik.face.v) : '';
        else if (ik.face.k === 'symbol') f.innerHTML = icon(ik.face.v);
        else { f.textContent = ik.face.v; f.style.width = 'auto'; f.style.fontSize = '13px'; f.style.fontWeight = '500'; }
        b.appendChild(f);
      }
      b.appendChild(h('span', { text: page.title }));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { self.selectTab(page.id); });
      tabs.appendChild(b);
    });
    el.appendChild(tabs);

    // 키 격자 / 따로 붙는 탭 내용
    var reserved = (o.reservedRows || 8) * (kh + 4) + 2;
    if (extraSel) {
      var panel = h('div', { class: 'panel', style: 'height:' + reserved + 'px' });
      o.extraContent(extraSel, panel);
      el.appendChild(panel);
    } else {
      var rows = m.currentPage().rows;
      var gridH = rows.length * (kh + 4) + 2;
      var style = o.fixedRows ? 'height:' + ((o.fixedRows) * (kh + 4) + 2) + 'px' : 'max-height:' + gridH + 'px';
      if (o.maxGridHeight) style = 'height:' + Math.min(gridH, o.maxGridHeight) + 'px';
      var grid = h('div', { class: 'grid', style: style });
      rows.forEach(function (row) {
        var r = h('div', { class: 'row' });
        row.forEach(function (id) {
          var key = id && LK.Catalog.key(id);
          if (key) r.appendChild(keyButton(key, { height: kh, spaceCursorDrag: o.spaceCursorDrag, onPress: press }));
          else r.appendChild(h('div', { class: 'key blank', style: 'height:' + kh + 'px' }));
        });
        grid.appendChild(r);
      });
      el.appendChild(grid);
      grid.scrollTop = gridScroll;
    }
    var newTabs = el.querySelector('.tabs');
    newTabs.scrollLeft = tabsScroll;
    var selTab = newTabs.querySelector('.selected');
    if (selTab) {
      var tr = newTabs.getBoundingClientRect(), sr = selTab.getBoundingClientRect();
      if (sr.left < tr.left || sr.right > tr.right) newTabs.scrollLeft += sr.left - tr.left - tr.width / 2 + sr.width / 2;
    }
  };

  // ───────────────────────────── 키보드 모양 키패드 (MacKeypadView) ─────────────────────────────

  var KB = { rowOffsets: [0.5, 0.75, 1.25], units: 12.5, rowCount: 4, maxCap: 54, minCap: 16 };
  KB.unit = function (width) { return Math.max(22, width / KB.units); };
  KB.height = function (cap) { return cap * KB.rowCount + 4 * (KB.rowCount - 1) + 2; };
  KB.capHeight = function (width, maxHeight) {
    var fromWidth = Math.min(KB.unit(width) * 0.94, KB.maxCap);
    var fromHeight = (maxHeight - KB.height(0)) / KB.rowCount;
    return Math.max(KB.minCap, Math.min(fromWidth, fromHeight));
  };

  /**
   * 맥북 키보드 한 판 — 페이지 키 1줄 + 기호 3줄. 줄마다 실제 키보드처럼 밀려 있다(½ · ¾ · 1¼).
   * 수식 없는 키(⇥ ⇪ ⇧ ⏎ ⌫, 맨 아래 줄)는 그리지 않는다.
   */
  function renderKeyboardPad(container, m, width, maxHeight) {
    var u = KB.unit(width), cap = KB.capHeight(width, maxHeight);
    var page = LK.Physical.page(m.pageID) || LK.Physical.pages[0];
    container.innerHTML = '';
    container.className = 'kbpad' + (ui.optionHeld ? ' cheat' : '');
    container.style.height = (KB.height(cap) + 8) + 'px';
    var inner = h('div', { class: 'inner', style: 'width:' + (u * KB.units) + 'px' });

    var nr = h('div', { class: 'krow' });
    LK.Physical.pages.forEach(function (target, index) {
      var n = (index + 1) % 10, sel = target.id === m.pageID;
      var b = h('button', { class: 'kcap page' + (sel ? ' selected' : ''), tabindex: '-1',
        style: 'width:' + Math.max(u - 4, 10) + 'px;height:' + cap + 'px', title: target.title + '  ' + keysLabel('⌥' + n) });
      b.appendChild(h('span', { class: 'num', text: String(n) }));
      b.appendChild(h('span', { class: 'ttl', text: target.title }));
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', function () { leaveTextFields(); m.pageID = target.id; renderPad(); });
      nr.appendChild(b);
    });
    inner.appendChild(nr);

    for (var r = 0; r < 3; r++) {
      var row = h('div', { class: 'krow', style: 'padding-left:' + (u * KB.rowOffsets[r]) + 'px' });
      (page.rows[r] || []).forEach(function (slot) {
        var shownID = ui.shiftHeld && slot.shift ? slot.shift : slot.key;
        var key = LK.Catalog.key(shownID);
        var legend = slot.legend.toUpperCase();
        var help = (key ? key.name : shownID) + '  ' + keysLabel('⌥' + legend);
        if (slot.shift) { var sk = LK.Catalog.key(slot.shift); if (sk) help += '   ' + keysLabel('⌥⇧' + legend) + ' → ' + sk.name; }
        var b = h('button', { class: 'kcap', tabindex: '-1', title: help, 'aria-label': key ? key.name : shownID,
          style: 'width:' + (u - 4) + 'px;height:' + cap + 'px' });
        if (key) {
          var face = keyFaceHTML(key.face, Math.min(cap * 0.44, 19));
          if (face !== null) b.innerHTML = face;
          else b.appendChild(h('span', { class: 'label', text: key.face.v, style: 'font-size:' + Math.min(cap * 0.34, 14) + 'px' }));
        }
        b.appendChild(h('span', { class: 'legend', text: legend }));
        if (slot.shift) b.appendChild(h('span', { class: 'shiftmark' + (ui.shiftHeld ? ' on' : ''), text: '⇧' }));
        b.addEventListener('mousedown', function (e) { e.preventDefault(); });
        b.addEventListener('click', function () { leaveTextFields(); m.press(shownID); });
        row.appendChild(b);
      });
      inner.appendChild(row);
    }
    container.appendChild(inner);
    return KB.height(cap) + 8;
  }

  // ───────────────────────────── 편집 화면 ─────────────────────────────

  var preview = null, keypad = null;
  var PHONE_TABS = [{ id: 'search', title: '검색', icon: 'magnifyingglass' }, { id: 'history', title: '기록', icon: 'clock' }];

  function buildEditor() {
    var L = decideLayout();
    ui.wide = L.wide; ui.keyboardShape = L.keyboardShape;
    var slot = ui.wide ? 'appRegular' : 'appCompact';
    if (!model) {
      model = new LK.EditorModel(slot, settings);
      model.actionHandler = handleAction;
      model.caretLocator = { cursor: function (p, d, fs, rp) { return R.cursorNear(p, d, fs, rp); } };
      model.onChange = onModelChange;
    } else if (model.slot !== slot) {
      model.slot = slot;
      var l = model.layout();
      if (!l.pages.some(function (p) { return p.id === model.pageID; })) model.pageID = l.pages[0].id;
    }
    model.selectionColor = selectionColor();
    if (ui.keyboardShape && !LK.Physical.page(model.pageID)) model.pageID = LK.Physical.pages[0].id;

    var editor = $('#editor');
    editor.innerHTML = '';
    preview = new Preview(function () { return model; }, {
      caretId: 'lk-caret', fontSize: previewFontSize,
      beforePointer: function () { if (ui.wide) leaveTextFields(); },
      onDoubleTap: ui.wide ? null : function (p) {
        model.select(p, p, previewFontSize());
        model.press('act.selectAll');
      }
    });
    if (ui.wide) preview.el.style.height = '130px'; else preview.el.classList.add('flex');
    els.selMenu = buildSelectionMenu();
    preview.el.appendChild(els.selMenu);
    editor.appendChild(preview.el);
    editor.appendChild(buildSourceRow());

    if (ui.wide) {
      els.pad = h('div');
      editor.appendChild(els.pad);
      els.searchRow = buildSearchRow();
      editor.appendChild(els.searchRow);
      els.lower = h('div', { class: 'lower' });
      editor.appendChild(els.lower);
      if (ui.keyboardShape) { els.hint = buildHintBar(); editor.appendChild(els.hint); } else els.hint = null;
      keypad = null;
    } else {
      els.searchRow = null; els.lower = null; els.hint = null;
      keypad = new Keypad(function () { return model; }, {
        keyHeight: 40, extraTabs: PHONE_TABS, swipesPages: true, spaceCursorDrag: true,
        extraSelection: { get: function () { return ui.phoneTab; }, set: function (v) { ui.phoneTab = v; } },
        extraContent: phonePanel
      });
      els.pad = keypad.el;
      editor.appendChild(els.pad);
    }
    renderAll();
  }

  function renderAll() {
    renderPad();
    renderPreview();
    syncSource();
    renderLower();
    updateToolbar();
  }

  function onModelChange(what) {
    if (what === 'page') { renderPad(); return; }
    renderPreview();
    if (what !== 'cursor') { syncSource(); }
    updateToolbar();
    if (!ui.wide && ui.phoneTab) return;
  }

  function renderPreview() {
    if (!preview) return;
    preview.render();
    els.selMenu.hidden = ui.wide || !model.document.hasSelection();
  }

  /** 넓은 화면의 높이 배분 — 수식 130 · 원문 · 키패드 · 검색 · (남으면) 기록. */
  function renderPad() {
    if (!ui.wide) { keypad.render(); return; }
    var editor = $('#editor');
    var W = editor.clientWidth, H = editor.clientHeight;
    var padWidth = Math.max(W - 16, 0);
    var showingResults = !!ui.searchText;
    var chrome = 38 + 2 + 8 + 38 + (ui.keyboardShape ? 26 : 0);
    var resultsMin = 3 * 30 + 8;
    var fixed = 130 + chrome + (showingResults ? resultsMin : 0);
    var budget = H - fixed;
    var padHeight;
    if (ui.keyboardShape) {
      padHeight = renderKeyboardPad(els.pad, model, padWidth, budget);
    } else {
      // 태블릿 터치 키패드 — 8줄 높이로 고정해 페이지를 넘겨도 아래가 튀지 않게.
      var cols = Math.max(model.layout().columns, 1);
      var keyWidth = (padWidth - 4 * (cols + 1)) / cols;
      var fromWidth = Math.min(keyWidth * 0.62, 56);
      var fromHeight = (budget - (8 * 4 + 2 + 4 * 2 + 4) - 8) / (8 + 1.65);
      var kh = Math.max(30, Math.min(fromWidth, fromHeight));
      if (!keypad || keypad.opts.keyHeight !== kh) {
        keypad = new Keypad(function () { return model; }, { keyHeight: kh, fixedRows: 8 });
      }
      els.pad.className = '';
      els.pad.style.cssText = 'padding:8px 8px 0;flex:none';
      els.pad.innerHTML = '';
      els.pad.appendChild(keypad.el);
      keypad.render();
      padHeight = els.pad.offsetHeight;
    }
    var leftover = H - fixed - padHeight + (showingResults ? resultsMin : 0);
    var visible = !showingResults && leftover >= 64 && settings.history.length > 0;
    if (visible !== ui.historyVisible) {
      ui.historyVisible = visible;
      if (!visible) ui.historyFocused = false;
      renderLower();
    }
  }

  // ── 고른 구간 메뉴 (휴대폰)

  function buildSelectionMenu() {
    var menu = h('div', { class: 'sel-menu', hidden: true });
    function item(iconName, label, fn) {
      var b = h('button', { html: icon(iconName) + '<span></span>' });
      b.lastChild.textContent = label;
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });
      b.addEventListener('click', fn);
      return b;
    }
    menu.appendChild(item('delete.left', '지우기', function () { model.press('act.backspace'); }));
    menu.appendChild(h('span', { class: 'div' }));
    menu.appendChild(item('doc.on.doc', 'LaTeX', function () {
      Clip.text(model.selectionLaTeX()).then(function () { toast('고른 부분의 LaTeX 을 복사했습니다'); },
        function () { toast('복사하지 못했습니다'); });
    }));
    menu.appendChild(h('span', { class: 'div' }));
    menu.appendChild(item('photo.on.rectangle', '그림', copyFormulaImage));
    return menu;
  }

  // ── LaTeX 원문 줄 (입력란 — 여기에 직접 쓰거나 붙여 넣으면 수식이 된다)

  function buildSourceRow() {
    var input = h('input', { type: 'text', placeholder: 'LaTeX 을 직접 쓰거나 붙여 넣으세요', spellcheck: 'false',
      autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', enterkeyhint: 'done', 'aria-label': 'LaTeX 원문' });
    var read = h('button', { class: 'link-btn', text: '읽기', title: '친 LaTeX 을 수식으로 읽는다 (' + keysLabel('⏎') + ')', hidden: true });
    var copy = h('button', { class: 'link-btn', html: icon('doc.on.doc'), title: 'LaTeX 원문 복사  ' + keysLabel('⇧⌘C'), 'aria-label': 'LaTeX 원문 복사' });
    input.addEventListener('focus', function () {
      ui.sourceFocused = true; ui.historyFocused = false;
      input.value = model.outputLaTeX(); read.hidden = false;
    });
    input.addEventListener('blur', function () {
      if (ui.sourceFocused) commitSource();
      ui.sourceFocused = false; read.hidden = true;
    });
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (e.key === 'Enter') { e.preventDefault(); commitSource(); input.blur(); }
      else if (e.key === 'Escape') { e.preventDefault(); input.value = model.outputLaTeX(); ui.sourceFocused = false; input.blur(); }
    });
    read.addEventListener('mousedown', function (e) { e.preventDefault(); });
    read.addEventListener('click', function () { commitSource(); input.blur(); });
    copy.addEventListener('mousedown', function (e) { e.preventDefault(); });
    copy.addEventListener('click', copyLaTeXSource);
    els.source = input; els.sourceCopy = copy;
    return h('div', { class: 'source-row' }, [input, read, copy]);
  }

  function syncSource() {
    if (!els.source) return;
    if (document.activeElement !== els.source) els.source.value = model.outputLaTeX();
    els.sourceCopy.disabled = model.document.isEmpty();
  }

  /** 친 LaTeX 을 편집 가능한 수식으로 바꾼다. */
  function commitSource() {
    var typed = els.source.value.trim();
    if (typed === model.outputLaTeX().trim()) return;
    if (!typed) { model.replace(new LK.MathDocument()); return; }
    var doc = LK.Importer.document(typed);
    if (!doc) {
      toast('LaTeX 을 읽지 못했습니다');
      els.source.value = model.outputLaTeX();
      return;
    }
    model.replace(doc);
    els.source.value = model.outputLaTeX();
  }

  // ── 기호 검색

  function buildSearchRow() {
    var input = h('input', { type: 'text', placeholder: ui.wide ? '기호 검색 — the, frac, 세타 …   ' + keysLabel('⇥') + ' 넣기' : '기호 검색 — the, frac, 세타 …',
      spellcheck: 'false', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', enterkeyhint: 'done', 'aria-label': '기호 검색' });
    input.value = ui.searchText;
    var clear = h('button', { class: 'clear-btn', html: icon('xmark.circle.fill'), 'aria-label': '지우기', hidden: !ui.searchText });
    input.addEventListener('input', function () {
      var hadText = !!ui.searchText;
      ui.searchText = input.value; ui.searchHighlight = 0;
      clear.hidden = !ui.searchText;
      if (ui.wide && hadText !== !!ui.searchText) renderPad();
      renderResults();
    });
    input.addEventListener('focus', function () { ui.historyFocused = false; });
    input.addEventListener('keydown', function (e) {
      if (e.isComposing) return;
      if (handleSearchKey(e)) e.preventDefault();
    });
    clear.addEventListener('mousedown', function (e) { e.preventDefault(); });
    clear.addEventListener('click', function () { setSearch(''); leaveTextFields(); });
    els.search = input;
    return h('div', { class: 'search-row' }, [h('span', { html: icon('magnifyingglass') }), input, clear]);
  }

  function setSearch(text) {
    var changed = !!ui.searchText !== !!text;
    ui.searchText = text; ui.searchHighlight = 0;
    if (els.search) {
      els.search.value = text;
      var clear = els.search.parentNode && els.search.parentNode.querySelector('.clear-btn');
      if (clear) clear.hidden = !text;
    }
    if (ui.wide && changed) renderPad();
    renderResults();
  }

  function searchMatches() { return LK.Search.search(ui.searchText); }

  /** 검색창 키 — ⇥ · ⏎ 넣기, ↑↓ 고르기, Esc 비우고 수식으로. */
  function handleSearchKey(e) {
    var mods = modifiers(e);
    if (areaMoveDelta(e, mods) !== null) { moveArea(areaMoveDelta(e, mods)); return true; }
    if (mods.command || mods.control || mods.option) return false;
    var matches = searchMatches();
    switch (e.key) {
      case 'Tab': case 'Enter':
        if (!matches[ui.searchHighlight]) return e.key === 'Tab';
        insertSearchResult(matches[ui.searchHighlight]); return true;
      case 'ArrowDown':
        if (!matches.length) return false;
        ui.searchHighlight = Math.min(ui.searchHighlight + 1, matches.length - 1); renderResults(); return true;
      case 'ArrowUp':
        if (!matches.length) return false;
        ui.searchHighlight = Math.max(ui.searchHighlight - 1, 0); renderResults(); return true;
      case 'Escape':
        setSearch(''); leaveTextFields(); return true;
    }
    return false;
  }

  function insertSearchResult(key) {
    model.press(key);
    setSearch('');
    leaveTextFields();
  }

  function resultsEl() {
    var matches = searchMatches();
    if (!matches.length) return h('div', { class: 'empty-note', text: '맞는 기호가 없습니다' });
    var list = h('div', { class: 'results' });
    matches.forEach(function (key, i) {
      var row = h('button', { class: 'result' + (i === ui.searchHighlight ? ' hl' : ''), tabindex: '-1' });
      var f = h('span', { class: 'rface' });
      if (key.face.k === 'math') f.innerHTML = R.face(key.face.v);
      else if (key.face.k === 'symbol') f.innerHTML = icon(key.face.v);
      else f.textContent = key.face.v;
      row.appendChild(f);
      row.appendChild(h('span', { class: 'rname', text: key.name }));
      row.appendChild(h('span', { class: 'spacer' }));
      var cmd = LK.Search.commands(key)[0];
      row.appendChild(h('span', { class: 'rcmd', text: cmd ? '\\' + cmd : '' }));
      var sc = ui.wide && LK.Physical.shortcut(key.id);
      if (sc) row.appendChild(h('span', { class: 'chip', text: keysLabel(sc), title: '다음부터는 이 단축키로 바로 넣을 수 있습니다' }));
      row.addEventListener('mousedown', function (e) { e.preventDefault(); });
      row.addEventListener('click', function () { insertSearchResult(key); });
      list.appendChild(row);
    });
    setTimeout(function () {
      var hl = list.querySelector('.hl');
      if (hl && hl.scrollIntoView) hl.scrollIntoView({ block: 'nearest' });
    });
    return list;
  }

  function renderResults() {
    if (ui.wide) { renderLower(); return; }
    if (ui.phoneTab === 'search' && els.phoneResults) {
      els.phoneResults.innerHTML = '';
      els.phoneResults.appendChild(ui.searchText ? resultsEl()
        : h('div', { class: 'empty-note', text: '기호 이름을 쳐 보세요 — the, frac, 세타 …' }));
    }
  }

  // ── 기록

  var historyFaceCache = new Map();
  function historyFace(latex) {
    if (!historyFaceCache.has(latex)) historyFaceCache.set(latex, R.svgMarkup(latex, true) || '');
    return historyFaceCache.get(latex);
  }

  function historyMenu(record, x, y) {
    showMenu(x, y, [
      { label: '커서 자리에 넣기', icon: 'text.insert', action: function () { leaveTextFields(); model.insertFragment(LK.MathDocument.fromJSON(record.document)); } },
      { label: '이 수식으로 교체', icon: 'arrow.triangle.2.circlepath', action: function () { leaveTextFields(); model.replace(LK.MathDocument.fromJSON(record.document)); } },
      { label: 'LaTeX 복사', icon: 'doc.on.doc', action: function () { Clip.text(record.latex).then(function () { toast('LaTeX 을 복사했습니다'); }); } },
      'sep',
      { label: '삭제', icon: 'trash', danger: true, action: function () { settings.forget(record.id); afterHistoryChange(); } }
    ]);
  }

  /** 누르면 커서 자리에 끼운다 — 통째로 바꾸려면 오른쪽 클릭 / 길게 누르기. */
  function historyPaneEl() {
    var pane = h('div', { class: 'history' + (ui.historyFocused ? ' focused' : '') });
    var head = h('div', { class: 'head' });
    head.appendChild(h('b', { text: '기록' }));
    var touch = !finePointer();
    head.appendChild(h('span', { text: ui.historyFocused ? '↑↓ 고르기 · ' + keysLabel('⏎') + ' 넣기 · ' + keysLabel('⌫') + ' 삭제 · Esc 수식으로'
      : (touch ? '누르면 커서 자리에 넣기 · 길게 눌러 교체·삭제' : '누르면 커서 자리에 넣기 · 오른쪽 클릭으로 교체·삭제') }));
    pane.appendChild(head);
    var list = h('div', { class: 'list' });
    settings.history.forEach(function (record, i) {
      var item = h('button', { class: 'hitem' + (ui.historyFocused && i === ui.historyHighlight ? ' hl' : ''), title: record.latex, tabindex: '-1' });
      item.innerHTML = historyFace(record.latex);
      item.addEventListener('mousedown', function (e) { e.preventDefault(); });
      item.addEventListener('click', function () { leaveTextFields(); model.insertFragment(LK.MathDocument.fromJSON(record.document)); });
      onLongPress(item, function (x, y) { historyMenu(record, x, y); });
      list.appendChild(item);
    });
    pane.appendChild(list);
    setTimeout(function () {
      var hl = list.querySelector('.hl');
      if (hl && hl.scrollIntoView) hl.scrollIntoView({ block: 'nearest' });
    });
    return pane;
  }

  function renderLower() {
    if (!ui.wide) {
      if (ui.phoneTab && keypad) keypad.render();
      return;
    }
    if (!els.lower) return;
    els.lower.innerHTML = '';
    if (ui.searchText) els.lower.appendChild(resultsEl());
    else if (ui.historyVisible) els.lower.appendChild(historyPaneEl());
  }

  function afterHistoryChange() {
    if (ui.wide) { ui.historyHighlight = Math.min(ui.historyHighlight, Math.max(settings.history.length - 1, 0)); renderPad(); renderLower(); }
    else if (ui.phoneTab === 'history') keypad.render();
  }

  // ── 휴대폰: 검색 · 기록 탭

  function phonePanel(tab, panel) {
    if (tab === 'search') {
      panel.appendChild(buildSearchRow());
      panel.firstChild.style.margin = '2px 0 0';
      els.phoneResults = h('div', { class: 'lower' });
      panel.appendChild(els.phoneResults);
      renderResults();
    } else {
      els.phoneResults = null;
      if (!settings.history.length) {
        panel.appendChild(h('div', { class: 'empty-note', text: '기록이 없습니다\n복사 · 내보내기한 수식이 여기 남습니다' }));
      } else panel.appendChild(historyPaneEl());
    }
  }

  // ── 안내 줄 (키보드 모양일 때)

  function buildHintBar() {
    var bar = h('div', { class: 'hint-bar' });
    [['⌥ 꾹', '단축키 강조'], ['⌥1–⌥0', '페이지'], ['⌥↑↓', '칸 이동'], ['⇥', '다음 빈칸'], ['⏎ · ⌘C', '수식 복사'],
     ['⇧⌘C', 'LaTeX'], ['⌘← ⌘→', '처음·끝'], ['⌘⌫', '전체 지우기']].forEach(function (p) {
      bar.appendChild(h('span', { class: 'hint' }, [h('span', { class: 'k', text: keysLabel(p[0]) }), h('span', { class: 'w', text: p[1] })]));
    });
    return bar;
  }

  // ── 툴바

  function updateToolbar() {
    var undo = $('#undoBtn');
    undo.disabled = !model || !model.canUndo();
  }

  function openMainMenu() {
    var r = $('#menuBtn').getBoundingClientRect();
    var empty = model.document.isEmpty();
    showMenu(r.right - 240, r.bottom + 4, [
      { label: 'PNG · LaTeX 내보내기', icon: 'square.and.arrow.up', shortcut: '⇧⌘E', disabled: empty, action: openExport },
      { label: '기록', icon: 'clock', shortcut: '⌘Y', action: openHistory },
      { label: '수식 복사 (그림)', icon: 'photo.on.rectangle', shortcut: '⌘C', disabled: empty, action: copyFormulaImage },
      { label: 'LaTeX 원문 복사', icon: 'doc.on.doc', shortcut: '⇧⌘C', disabled: empty, action: copyLaTeXSource },
      'sep',
      { label: '전체 선택', icon: 'selection.pin.in.out', shortcut: '⌘A', disabled: empty, action: function () { model.press('act.selectAll'); } },
      { label: '전체 지우기', icon: 'trash', shortcut: '⌘⌫', disabled: empty, action: function () { model.press('act.clear'); } },
      'sep',
      { label: '키보드 배열 편집', icon: 'keyboard', action: openLayoutEditor },
      { label: '키보드 미리보기', icon: 'rectangle.bottomthird.inset.filled', action: openKeyboardPreview },
      { label: '설정', icon: 'gearshape', shortcut: '⌘,', action: openSettings }
    ]);
  }

  // ── 복사

  /** 아래 줄 — LaTeX 원문 (언제나 수식 전체). */
  function copyLaTeXSource() {
    if (model.document.isEmpty()) return;
    var doc = model.document.clone();
    Clip.text(model.outputLaTeX()).then(function () {
      settings.remember(doc); afterHistoryChange();
      toast('LaTeX 을 복사했습니다');
    }, function () { toast('복사하지 못했습니다'); });
  }

  /** 위쪽 — 렌더된 수식을 그림으로. 골라 둔 게 있으면 그 부분만. 글자는 올리지 않는다. */
  function copyFormulaImage() {
    if (model.document.isEmpty()) return;
    var selecting = model.document.hasSelection();
    var doc = model.document.clone();
    var blob = R.pngBlob(model.imageLaTeX(), { fontSize: settings.exportFontSize, background: settings.exportBackground });
    Clip.image(blob).then(function () {
      if (!selecting) { settings.remember(doc); afterHistoryChange(); }
      toast(selecting ? '고른 부분을 수식으로 복사했습니다' : '수식으로 복사했습니다');
    }, function () {
      // 그림 복사를 못 하는 브라우저(예: 오래된 Firefox) — 파일로 저장한다.
      blob.then(function (b) {
        if (!selecting) { settings.remember(doc); afterHistoryChange(); }
        download(b, 'equation.png');
        toast('이 브라우저는 그림 복사를 막아 PNG 파일로 저장했습니다');
      }, function () { toast('수식을 그림으로 만들지 못했습니다'); });
    });
  }

  function handleAction(action) {
    if (action === 'copy') copyLaTeXSource();
    else if (action === 'copyImage') copyFormulaImage();
    else if (action === 'export') openExport();
  }

  // ───────────────────────────── 키보드 ─────────────────────────────

  function modifiers(e) {
    return {
      shift: e.shiftKey, option: e.altKey,
      // 맥은 ⌘, 그 밖의 기기는 Ctrl 이 '명령' 키다.
      command: IS_APPLE ? e.metaKey : e.ctrlKey,
      control: IS_APPLE ? e.ctrlKey : e.metaKey
    };
  }
  function isTextField(el) {
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  }
  function anyDialogOpen() { return !!document.querySelector('dialog[open]'); }

  function areaMoveDelta(e, mods) {
    if (!ui.wide || !mods.option || mods.shift || mods.command || mods.control) return null;
    if (e.key === 'ArrowUp') return -1;
    if (e.key === 'ArrowDown') return 1;
    return null;
  }

  var AREAS = ['formula', 'source', 'search', 'history'];
  function currentArea() {
    if (document.activeElement === els.source) return 'source';
    if (document.activeElement === els.search) return 'search';
    if (ui.historyFocused) return 'history';
    return 'formula';
  }
  /** ⌥↑ ⌥↓ — 수식 → 원문 → 검색 → 기록. 기록이 보일 때만 위아래가 감긴다. */
  function moveArea(delta) {
    var areas = AREAS.filter(function (a) { return a !== 'history' || ui.historyVisible; });
    var here = areas.indexOf(currentArea());
    var next = here + delta;
    if (ui.historyVisible) next = (next + areas.length) % areas.length;
    var target = areas[Math.min(Math.max(next, 0), areas.length - 1)];
    if (target === currentArea()) return;
    leaveTextFields();
    setTimeout(function () {
      if (target === 'source') els.source.focus();
      else if (target === 'search') els.search.focus();
      else if (target === 'history') { ui.historyHighlight = 0; ui.historyFocused = true; renderLower(); }
    });
  }

  /** 입력란에서 손을 떼고 키보드를 수식으로 돌려준다 (원문을 고치던 중이면 먼저 읽는다). */
  function leaveTextFields() {
    var a = document.activeElement;
    if (a === els.source || a === els.search) a.blur();
    if (ui.historyFocused) { ui.historyFocused = false; renderLower(); }
  }

  /** 수식 쪽 키 — 기록 목록에 와 있으면 ↑↓ ⏎ ⌫ Esc 를 목록이 먹는다. */
  function handleFormulaKey(e, mods) {
    var d = areaMoveDelta(e, mods);
    if (d !== null) { moveArea(d); return true; }
    if (!ui.historyFocused) return false;
    var records = settings.history;
    var plain = !mods.shift && !mods.option && !mods.command && !mods.control;
    if (!plain || !records.length) { ui.historyFocused = false; renderLower(); return false; }
    switch (e.key) {
      case 'ArrowDown': ui.historyHighlight = Math.min(ui.historyHighlight + 1, records.length - 1); break;
      case 'ArrowUp': ui.historyHighlight = Math.max(ui.historyHighlight - 1, 0); break;
      case 'Enter':
        if (records[ui.historyHighlight]) model.insertFragment(LK.MathDocument.fromJSON(records[ui.historyHighlight].document));
        ui.historyFocused = false; break;
      case 'Backspace':
        if (records[ui.historyHighlight]) { settings.forget(records[ui.historyHighlight].id); afterHistoryChange(); }
        break;
      case 'Escape': ui.historyFocused = false; break;
      default: ui.historyFocused = false; renderLower(); return false;
    }
    renderLower();
    return true;
  }

  /** ⌘ 조합 — 메뉴 단축키. */
  function handleCommandKey(e, mods) {
    if (!mods.command || mods.option) return false;
    switch (e.code) {
      case 'KeyZ': if (mods.shift) return false; model.undo(); return true;
      case 'Backspace': model.press('act.clear'); return true;
      case 'KeyE': if (!mods.shift) return false; if (!model.document.isEmpty()) openExport(); return true;
      case 'KeyY': openHistory(); return true;
      case 'Comma': openSettings(); return true;
      case 'KeyA': if (mods.shift) return false; model.press('act.selectAll'); return true;
      case 'KeyC':
        // 화면의 글자를 골라 둔 상태면 브라우저 복사를 그대로 둔다.
        if (String(window.getSelection ? window.getSelection() : '').length) return false;
        if (mods.shift) copyLaTeXSource(); else copyFormulaImage();
        return true;
    }
    return false;
  }

  function onKeyDown(e) {
    if (!model || !R) return;
    if (openMenu) { if (e.key === 'Escape') { closeMenu(); e.preventDefault(); } return; }
    if (anyDialogOpen()) return;
    var mods = modifiers(e);

    if (e.key === 'Alt') {
      if (!ui.optionTimer && !ui.optionHeld && !isTextField(document.activeElement)) {
        ui.optionTimer = setTimeout(function () { ui.optionTimer = null; ui.optionHeld = true; if (ui.keyboardShape) renderPad(); }, 350);
      }
      e.preventDefault();
      return;
    }
    if (e.key === 'Shift') {
      if (!mods.command && !mods.control && !isTextField(document.activeElement) && !ui.shiftHeld) {
        ui.shiftHeld = true; if (ui.keyboardShape) renderPad();
      }
      return;
    }
    if (e.key === 'Meta' || e.key === 'Control' || e.key === 'CapsLock') return;

    if (isTextField(document.activeElement)) {
      // 입력란 안: ⌥↑↓ 영역 이동만 (검색창 키는 검색창이 직접 받는다).
      if (document.activeElement === els.source) {
        var d = areaMoveDelta(e, mods);
        if (d !== null) { e.preventDefault(); moveArea(d); }
      }
      return;
    }

    if (handleCommandKey(e, mods)) { e.preventDefault(); return; }
    if (handleFormulaKey(e, mods)) { e.preventDefault(); return; }
    var code = LK.KeyCode.fromDOM(e.code);
    if (code === null) return;
    var outcome = LK.Router.route(code, mods, model.pageID);
    if (outcome.k === 'pass') return;
    e.preventDefault();
    model.apply(outcome);
    // 터치 태블릿에서 물리 키보드를 쓰기 시작하면 키패드를 키보드 모양으로 (원본: GCKeyboard 감지).
    if (ui.wide && !ui.keyboardShape && !ui.physicalSeen && settings.keypadStyle === 'auto') {
      ui.physicalSeen = true; buildEditor();
    }
  }

  function onKeyUp(e) {
    if (e.key === 'Alt') {
      clearTimeout(ui.optionTimer); ui.optionTimer = null;
      if (ui.optionHeld) { ui.optionHeld = false; if (ui.keyboardShape) renderPad(); }
      e.preventDefault();   // 윈도우: Alt 를 뗄 때 브라우저 메뉴로 포커스가 가지 않게
    }
    if (e.key === 'Shift' && ui.shiftHeld) { ui.shiftHeld = false; if (ui.keyboardShape) renderPad(); }
  }

  function resetModifiers() {
    clearTimeout(ui.optionTimer); ui.optionTimer = null;
    var changed = ui.optionHeld || ui.shiftHeld;
    ui.optionHeld = false; ui.shiftHeld = false;
    if (changed && ui.keyboardShape) renderPad();
  }

  // ───────────────────────────── 시트 (dialog) ─────────────────────────────

  function sheet(title, opts) {
    opts = opts || {};
    var dlg = h('dialog', { class: 'sheet', 'aria-label': title });
    var head = h('div', { class: 'sheet-head' });
    var left = h('div', { class: 'side' });
    var close = h('button', { class: 'link-btn', text: '닫기', style: 'font-size:15px' });
    close.addEventListener('click', function () { dlg.close(); });
    left.appendChild(close);
    head.appendChild(left);
    head.appendChild(h('h2', { text: title }));
    var right = h('div', { class: 'side right' });
    if (opts.right) right.appendChild(opts.right);
    head.appendChild(right);
    var body = h('div', { class: 'sheet-body', tabindex: '-1', autofocus: true });
    dlg.appendChild(head);
    dlg.appendChild(body);
    dlg.addEventListener('close', function () {
      dlg.remove();
      if (opts.onClose) opts.onClose();
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });   // 바깥(배경) 누르면 닫기
    document.body.appendChild(dlg);
    dlg.showModal();
    return { dlg: dlg, body: body, right: right };
  }
  function section(title, children, foot) {
    var s = h('div', { class: 'section' });
    if (title) s.appendChild(h('h3', { text: title }));
    s.appendChild(h('div', { class: 'group' }, children));
    if (foot) s.appendChild(h('div', { class: 'foot', text: foot }));
    return s;
  }
  function item(label, control) {
    return h('div', { class: 'item' }, [h('span', { class: 'lbl', text: label }), control]);
  }
  function select(options, value, onChange) {
    var s = h('select');
    options.forEach(function (o) {
      var opt = h('option', { value: o[0], text: o[1] });
      if (o[0] === value) opt.selected = true;
      s.appendChild(opt);
    });
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }
  function segmented(options, value, onChange) {
    var seg = h('div', { class: 'seg' });
    options.forEach(function (o) {
      var b = h('button', { class: o[0] === value ? 'on' : '', text: o[1] });
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(seg.children, function (c) { c.classList.remove('on'); });
        b.classList.add('on'); onChange(o[0]);
      });
      seg.appendChild(b);
    });
    return seg;
  }
  function btn(iconName, label, onClick, cls) {
    var b = h('button', { class: 'btn ' + (cls || ''), html: (iconName ? icon(iconName) : '') + '<span></span>' });
    b.lastChild.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }
  function confirmSheet(message, actionLabel, onConfirm) {
    var s = sheet('확인');
    s.body.appendChild(h('p', { text: message, style: 'font-size:15px;margin:8px 4px 16px' }));
    var row = h('div', { class: 'btn-row' });
    row.appendChild(btn(null, actionLabel, function () { onConfirm(); s.dlg.close(); }, 'danger'));
    row.appendChild(btn(null, '취소', function () { s.dlg.close(); }));
    s.body.appendChild(row);
  }

  var DELIMITER_OPTIONS = LK.Delimiters.order.map(function (k) { return [k, LK.Delimiters.label[k]]; });
  var BACKGROUND_OPTIONS = [['transparent', '투명'], ['white', '흰 배경'], ['black', '검은 배경']];
  var TEXTCOLOR_OPTIONS = [['automatic', '자동'], ['black', '검정 글씨'], ['white', '흰 글씨']];

  // ── 내보내기 (Code_ExportSheet)

  function openExport() {
    if (model.document.isEmpty()) return;
    var doc = model.document.clone();
    var previewURL = null;
    var s = sheet('내보내기', { onClose: function () { if (previewURL) URL.revokeObjectURL(previewURL); } });
    var tab = 'image', textColor = 'automatic', currentBlob = null;
    var content = h('div');
    s.body.appendChild(h('div', { class: 'section' }, [segmented([['image', '이미지'], ['latex', 'LaTeX']], tab, function (v) { tab = v; draw(); })]));
    s.body.appendChild(content);

    function latex() { return doc.wrapped(settings.delimiter); }

    function draw() {
      content.innerHTML = '';
      if (tab === 'image') {
        var box = h('div', { class: 'checker' });
        content.appendChild(section('미리보기', [box]));
        var size = h('input', { type: 'range', min: '20', max: '90', step: '2', value: String(settings.exportFontSize) });
        var sizeLabel = h('span', { class: 'lbl', text: '크기  ' + settings.exportFontSize + ' pt', style: 'flex:none;min-width:84px;font-size:13px;color:var(--text2)' });
        size.addEventListener('input', function () { sizeLabel.textContent = '크기  ' + size.value + ' pt'; });
        size.addEventListener('change', function () { settings.set('exportFontSize', +size.value); render(); });
        content.appendChild(section('모양', [
          item('배경', select(BACKGROUND_OPTIONS, settings.exportBackground, function (v) { settings.set('exportBackground', v); render(); })),
          item('글자색', select(TEXTCOLOR_OPTIONS, textColor, function (v) { textColor = v; render(); })),
          h('div', { class: 'item' }, [sizeLabel, size])
        ]));
        var copyBtn = btn('doc.on.doc', '이미지 복사', function () {
          var p = R.pngBlob(doc.outputLaTeX(), opts());
          Clip.image(p).then(function () { settings.remember(doc); afterHistoryChange(); flash(copyBtn, '복사했습니다'); },
            function () { toast('이 브라우저는 그림 복사를 막습니다 — 공유 · 저장을 쓰세요'); });
        });
        var shareBtn = btn('square.and.arrow.up', '공유 · 저장', function () {
          if (currentBlob) shareOrSave(currentBlob, 'equation.png');
        });
        content.appendChild(h('div', { class: 'section' }, [h('div', { class: 'btn-row' }, [copyBtn, shareBtn]),
          h('div', { class: 'foot', text: '3배 해상도로 굽습니다. 투명 배경은 다크 모드 문서에 붙여넣을 때 좋습니다.' })]));
        var render = function () {
          R.pngBlob(doc.outputLaTeX(), opts()).then(function (b) {
            currentBlob = b;
            box.innerHTML = '';
            var img = h('img', { alt: '수식 미리보기' });
            if (previewURL) URL.revokeObjectURL(previewURL);
            previewURL = URL.createObjectURL(b);
            img.src = previewURL;
            box.appendChild(img);
          }, function (err) {
            currentBlob = null;
            box.innerHTML = '';
            box.appendChild(h('div', { class: 'err', text: err.message }));
          });
        };
        render();
      } else {
        var src = h('div', { class: 'latex-box', text: latex() });
        content.appendChild(section('원문', [src]));
        content.appendChild(section('감싸기', [item('구분자', select(DELIMITER_OPTIONS, settings.delimiter, function (v) {
          settings.set('delimiter', v); src.textContent = latex(); syncSource();
        }))]));
        var c = btn('doc.on.doc', 'LaTeX 복사', function () {
          Clip.text(latex()).then(function () { settings.remember(doc); afterHistoryChange(); flash(c, '복사했습니다'); });
        });
        var sh = btn('square.and.arrow.up', '공유', function () {
          if (navigator.share) navigator.share({ text: latex() }).catch(function () {});
          else Clip.text(latex()).then(function () { toast('공유를 지원하지 않아 복사했습니다'); });
        });
        content.appendChild(h('div', { class: 'section' }, [h('div', { class: 'btn-row' }, [c, sh]),
          h('div', { class: 'foot', text: 'ChatGPT·Claude 에 물어볼 때는 $…$ 가 가장 잘 읽힙니다.' })]));
      }
    }
    function opts() { return { fontSize: settings.exportFontSize, scale: 3, padding: 12, background: settings.exportBackground, textColor: textColor }; }
    function flash(b, text) {
      var label = b.lastChild.textContent;
      b.lastChild.textContent = text;
      setTimeout(function () { b.lastChild.textContent = label; }, 1400);
    }
    draw();
  }

  // ── 기록 (Code_HistoryView)

  function openHistory() {
    var clearAll = h('button', { class: 'link-btn', text: '전체 삭제', style: 'font-size:15px;color:var(--danger)' });
    var s = sheet('기록', { right: clearAll });
    function draw() {
      s.body.innerHTML = '';
      clearAll.disabled = !settings.history.length;
      if (!settings.history.length) {
        s.body.appendChild(h('div', { class: 'empty-note', style: 'margin-top:60px', text: '기록이 없습니다\n복사하거나 내보낸 수식이 여기 쌓입니다.' }));
        return;
      }
      var group = h('div', { class: 'group' });
      settings.history.forEach(function (record) {
        var main = h('button', { class: 'main' });
        main.appendChild(h('div', { class: 'm', html: historyFace(record.latex) }));
        main.appendChild(h('div', { class: 't', text: record.latex }));
        main.addEventListener('click', function () { model.replace(LK.MathDocument.fromJSON(record.document)); s.dlg.close(); });
        var copy = h('button', { class: 'icon-btn', html: icon('doc.on.doc'), title: 'LaTeX 복사', 'aria-label': 'LaTeX 복사' });
        copy.addEventListener('click', function () { Clip.text(record.latex).then(function () { toast('LaTeX 을 복사했습니다'); }); });
        var del = h('button', { class: 'icon-btn', html: icon('trash'), title: '삭제', 'aria-label': '삭제', style: 'color:var(--danger)' });
        del.addEventListener('click', function () { settings.forget(record.id); afterHistoryChange(); draw(); });
        group.appendChild(h('div', { class: 'hrow' }, [main, copy, del]));
      });
      s.body.appendChild(group);
    }
    clearAll.addEventListener('click', function () {
      confirmSheet('기록을 모두 지울까요?', '전체 삭제', function () { settings.clearHistory(); afterHistoryChange(); draw(); });
    });
    draw();
  }

  // ── 설정 (Code_SettingsView)

  function openSettings() {
    var s = sheet('설정', { onClose: function () { buildEditor(); } });
    s.body.appendChild(section('복사 · 삽입', [item('감싸는 방식', select(DELIMITER_OPTIONS, settings.delimiter, function (v) {
      settings.set('delimiter', v); syncSource();
    }))]));
    var haptic = h('input', { type: 'checkbox', class: 'switch' });
    haptic.checked = !!settings.hapticFeedback;
    haptic.addEventListener('change', function () { settings.set('hapticFeedback', haptic.checked); });
    s.body.appendChild(section('입력', [
      item('누를 때 진동', haptic),
      item('넓은 화면 키패드', select([['auto', '자동'], ['keyboard', '키보드 모양'], ['touch', '터치 키패드']], settings.keypadStyle, function (v) {
        settings.set('keypadStyle', v);
      }))
    ], '진동은 안드로이드 브라우저에서만 됩니다 (iPhone Safari 는 진동 기능을 웹에 열어 두지 않습니다).\n' +
       '키패드 ‘자동’: 마우스·트랙패드가 있거나 물리 키보드로 치기 시작하면 키보드 모양, 아니면 터치 키패드.'));
    s.body.appendChild(section('앱처럼 설치', [h('div', { class: 'item', style: 'display:block;font-size:13px;line-height:1.6' }, [
      document.createTextNode('iPhone · iPad (Safari): 공유 › 홈 화면에 추가'), h('br'),
      document.createTextNode('안드로이드 (Chrome): ⋮ › 홈 화면에 추가 / 앱 설치'), h('br'),
      document.createTextNode('PC (Chrome · Edge): 주소창 오른쪽의 설치 아이콘')
    ])], '설치하면 인터넷 없이도 열립니다. 웹 앱은 다른 앱 입력란에 들어가는 시스템 키보드(iOS 키보드 확장)가 될 수 없으므로, 여기서 만들어 복사해 붙여 넣으세요.'));
    var reset = btn(null, '모든 키 배열 기본값으로', function () {
      confirmSheet('모든 키 배열을 기본값으로 되돌릴까요?', '되돌리기', function () { settings.resetAllLayouts(); toast('기본값으로 되돌렸습니다'); });
    }, 'danger');
    s.body.appendChild(h('div', { class: 'section' }, [reset]));
  }

  // ── 기호 고르기 (Code_SymbolPickerView)

  function openSymbolPicker(onPick) {
    var s = sheet('기호 고르기');
    var query = '', categoryID = LK.Catalog.categories[0].id;
    var search = h('input', { type: 'search', class: 'text-input', placeholder: '이름 또는 명령어로 검색', spellcheck: 'false', autocapitalize: 'off' });
    var chips = h('div', { class: 'chips' });
    var list = h('div');
    s.body.appendChild(search);
    s.body.appendChild(chips);
    s.body.appendChild(list);
    search.addEventListener('input', function () { query = search.value.trim(); draw(); });
    function results() {
      if (!query) {
        var cat = LK.Catalog.categories.filter(function (c) { return c.id === categoryID; })[0];
        return (cat ? cat.keys : []).map(LK.Catalog.key).filter(Boolean);
      }
      var needle = query.toLowerCase();
      return LK.Catalog.all.filter(function (k) {
        return k.name.toLowerCase().indexOf(needle) >= 0 || k.id.toLowerCase().indexOf(needle) >= 0 ||
          ((k.ins.k === 'atom' || k.ins.k === 'template') && k.ins.v.toLowerCase().indexOf(needle) >= 0);
      });
    }
    function grid(title, keys) {
      var wrap = h('div', { class: 'section' });
      if (title) wrap.appendChild(h('h3', { text: title }));
      var g = h('div', { class: 'pgrid' });
      keys.forEach(function (key) {
        g.appendChild(keyButton(key, { height: 52, onPress: function (id) { onPick(id); s.dlg.close(); } }));
      });
      wrap.appendChild(g);
      return wrap;
    }
    function draw() {
      chips.hidden = !!query;
      chips.innerHTML = '';
      LK.Catalog.categories.forEach(function (c) {
        var b = h('button', { class: c.id === categoryID ? 'on' : '', text: c.title });
        b.addEventListener('click', function () { categoryID = c.id; draw(); });
        chips.appendChild(b);
      });
      list.innerHTML = '';
      if (!query && settings.recentKeyIDs.length) list.appendChild(grid('자주 쓴 것', settings.recentKeyIDs.map(LK.Catalog.key).filter(Boolean)));
      var r = results();
      list.appendChild(grid(query ? '검색 결과 ' + r.length + '개' : null, r));
    }
    draw();
  }

  // ── 키보드 배열 편집 (Code_LayoutEditorView)

  function openLayoutEditor() {
    var reset = h('button', { class: 'link-btn', html: icon('arrow.counterclockwise') + '<span> 기본값</span>', style: 'font-size:15px' });
    var s = sheet('키보드 배열', { right: reset, onClose: function () { buildEditor(); } });
    var slot = model.slot, pageID = 'main';
    var pickers = h('div', { class: 'section' });
    var gridWrap = h('div', { class: 'section' });
    var bottom = h('div', { class: 'btn-row', style: 'align-items:center' });
    s.body.appendChild(pickers);
    s.body.appendChild(gridWrap);
    s.body.appendChild(bottom);
    reset.addEventListener('click', function () {
      confirmSheet('‘' + LK.Slots.title[slot] + '’ 배열을 기본값으로 되돌릴까요?', '되돌리기', function () { settings.resetLayout(slot); draw(); });
    });
    function layout() { return settings.layout(slot); }
    function page() {
      var l = layout();
      return l.pages.filter(function (p) { return p.id === pageID; })[0] || l.pages[0];
    }
    function mutate(fn) {
      var l = JSON.parse(JSON.stringify(layout()));
      var idx = l.pages.findIndex(function (p) { return p.id === page().id; });
      if (idx < 0) return;
      fn(l.pages[idx], l);
      settings.setLayout(slot, l);
      draw();
    }
    function draw() {
      if (!layout().pages.some(function (p) { return p.id === pageID; })) pageID = layout().pages[0].id;
      pickers.innerHTML = '';
      pickers.appendChild(segmented(LK.Slots.all.map(function (x) { return [x, LK.Slots.title[x]]; }), slot, function (v) { slot = v; draw(); }));
      var pageSel = select(layout().pages.map(function (p) { return [p.id, p.title]; }), page().id, function (v) { pageID = v; draw(); });
      pageSel.style.marginTop = '8px';
      pageSel.className = 'text-input';
      pickers.appendChild(pageSel);

      gridWrap.innerHTML = '';
      var grid = h('div', { class: 'lgrid' });
      page().rows.forEach(function (row, ri) {
        var r = h('div', { class: 'row' });
        row.forEach(function (id, ci) {
          var key = id && LK.Catalog.key(id);
          var cell = h('button', { class: 'lcell' + (key ? '' : ' empty'), title: key ? key.name : '빈 자리 — 눌러서 기호 넣기' });
          if (key) {
            var f = keyFaceHTML(key.face, 18);
            if (f !== null) cell.innerHTML = f; else cell.appendChild(h('span', { class: 'label', text: key.face.v }));
          } else cell.innerHTML = icon('plus');
          cell.addEventListener('click', function () {
            openSymbolPicker(function (newID) { mutate(function (p) { if (p.rows[ri]) p.rows[ri][ci] = newID; }); });
          });
          if (key) onLongPress(cell, function (x, y) {
            showMenu(x, y, [{ label: '비우기', icon: 'trash', danger: true, action: function () { mutate(function (p) { p.rows[ri][ci] = ''; }); } }]);
          });
          r.appendChild(cell);
        });
        grid.appendChild(r);
      });
      gridWrap.appendChild(grid);

      bottom.innerHTML = '';
      bottom.appendChild(btn('plus', '줄 추가', function () {
        mutate(function (p, l) { var row = []; for (var i = 0; i < l.columns; i++) row.push(''); p.rows.push(row); });
      }));
      var rm = btn('trash', '마지막 줄 삭제', function () { mutate(function (p) { if (p.rows.length > 1) p.rows.pop(); }); });
      rm.disabled = page().rows.length <= 1;
      bottom.appendChild(rm);
      bottom.appendChild(h('span', { style: 'margin-left:auto;font-size:12px;color:var(--text2)', text: page().rows.length + '줄 × ' + layout().columns + '칸' }));
    }
    draw();
  }

  // ── 키보드 미리보기 (Code_KeyboardPreviewView + KeyboardSurfaceView)

  function openKeyboardPreview() {
    var s = sheet('키보드 미리보기');
    var slot = 'keyboardPhone';
    var kbModel = null, kbPreview = null, kbPad = null;
    var picker = segmented([['keyboardPhone', '휴대폰'], ['keyboardPad', '태블릿']], slot, function (v) { slot = v; make(); });
    s.body.appendChild(h('div', { class: 'section' }, [picker]));
    s.body.appendChild(h('div', { class: 'foot', style: 'text-align:center;margin-bottom:12px',
      text: '원본 iOS 앱의 키보드 확장 화면입니다. 웹에는 시스템 키보드가 없으므로 여기서 누르는 키는 다른 앱에 들어가지 않고, ‘확정’은 LaTeX 을 복사합니다.' }));
    var surface = h('div', { class: 'kb-surface' });
    s.body.appendChild(surface);

    function make() {
      var isPad = slot === 'keyboardPad';
      kbModel = new LK.EditorModel(slot, settings);
      kbModel.selectionColor = selectionColor();
      kbModel.caretLocator = model.caretLocator;
      var composeH = isPad ? 132 : 112, composeFont = isPad ? 26 : 24;
      var total = isPad ? Math.min(Math.max(1180 * 0.5, 420), 760) : Math.min(Math.max(850 * 0.64, 380), 640);
      surface.innerHTML = '';
      surface.style.height = total + 'px';
      var strip = h('div', { class: 'kb-strip', html: icon('square.and.arrow.up') + '<div class="t"><span></span></div>' });
      kbPreview = new Preview(function () { return kbModel; }, { caretId: 'lk-caret-kb', fontSize: function () { return composeFont; } });
      kbPreview.el.style.height = composeH + 'px';
      function keyHeight() {
        // 남는 높이에 맞춰 키를 키운다 (원본 adaptiveKeyHeight).
        var chrome = 22 + 2 + composeH + 44;
        var available = Math.max(total - chrome, 120);
        var rows = Math.max(kbModel.currentPage().rows.length, 1);
        var two = kbModel.layout().columns <= 7;   // 기능 줄이 두 줄이면 그만큼 더 뺀다
        var hgt = (available - 4 * (rows + 3 + (two ? 1 : 0))) / (rows + 1.65 + (two ? 0.85 * 1.3 : 0));
        return Math.min(Math.max(hgt, 34), (isPad ? 42 : 38) * 1.8);
      }
      kbPad = new Keypad(function () { return kbModel; }, { keyHeight: keyHeight() });
      var bottomBar = h('div', { class: 'kb-bottom' });
      var undo = h('button', { class: 'sq', html: icon('arrow.uturn.backward'), 'aria-label': '되돌리기' });
      undo.addEventListener('click', function () { kbModel.undo(); });
      var space = h('button', { class: 'space', text: '공백' });
      space.addEventListener('click', function () { kbModel.press('act.space'); });
      var commit = h('button', { class: 'commit', html: icon('checkmark') + '<span>확정</span>' });
      commit.addEventListener('click', function () {
        Clip.text(kbModel.outputLaTeX()).then(function () { toast('LaTeX 을 복사했습니다'); });
      });
      [undo, space, commit].forEach(function (b) { b.addEventListener('mousedown', function (e) { e.preventDefault(); }); });
      bottomBar.appendChild(undo); bottomBar.appendChild(space); bottomBar.appendChild(commit);
      surface.appendChild(strip);
      surface.appendChild(kbPreview.el);
      surface.appendChild(kbPad.el);
      surface.appendChild(h('div', { style: 'flex:1' }));
      surface.appendChild(bottomBar);
      function refresh(what) {
        if (what === 'page') kbPad.opts.keyHeight = keyHeight();
        kbPad.render();
        kbPreview.render();
        var empty = kbModel.document.isEmpty();
        strip.querySelector('span').textContent = empty ? '$…$' : kbModel.outputLaTeX();
        strip.style.color = empty ? 'var(--text3)' : 'var(--text2)';
        undo.disabled = !kbModel.canUndo();
        commit.disabled = empty;
      }
      kbModel.onChange = function (what) { if (what === 'page') refresh('page'); else { kbPreview.render(); refresh(); } };
      refresh('page');
    }
    make();
  }

  // ───────────────────────────── 시작 ─────────────────────────────

  function loadSampleIfRequested() {
    var q = new URLSearchParams(location.search);
    if (q.has('sample')) {
      // 가우스 법칙 (원본 -sampleFormula).
      var d = new LK.MathDocument();
      d.insertAtom('\\Phi'); d.insertTemplate('sub'); d.insertAtom('E'); d.jumpToNextSlot();
      d.insertAtom('='); d.insertTemplate('fluxint'); d.insertAtom('E'); d.jumpToNextSlot();
      d.insertAtom('A'); d.jumpToNextSlot(); d.insertAtom('=');
      d.insertTemplate('frac'); d.insertAtom('Q'); d.insertTemplate('sub'); d.insertAtom('\\text{enc}');
      d.jumpToNextSlot(); d.insertAtom('\\varepsilon_{0}');
      model.replace(d);
    }
    if (q.has('keyboardPreview')) openKeyboardPreview();
  }

  function boot(MathJax) {
    R = new LK.Renderer(MathJax);
    LK.Importer.validate = function (latex) { return R.isValid(latex); };
    $('#undoBtn').innerHTML = icon('arrow.uturn.backward');
    $('#menuBtn').innerHTML = icon('ellipsis.circle');
    $('#undoBtn').addEventListener('click', function () { model.undo(); });
    $('#menuBtn').addEventListener('click', openMainMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', resetModifiers);
    var resizeTimer = null, lastL = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var L = decideLayout();
        if (L.wide !== ui.wide || L.keyboardShape !== ui.keyboardShape) buildEditor();
        else if (ui.wide) renderPad();
        lastL = L;
      }, 80);
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      model.selectionColor = selectionColor(); renderPreview();
    });
    buildEditor();
    loadSampleIfRequested();
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 오프라인 캐시 없이도 동작한다 */ });
    }
  }

  /** 개발·테스트용으로 들여다보는 창 (화면 동작에는 쓰지 않는다). */
  window.LKApp = { boot: boot, debug: function () { return { model: model, renderer: R, ui: ui, settings: settings }; } };
})();
