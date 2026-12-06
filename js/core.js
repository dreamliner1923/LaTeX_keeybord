/*
 * LaTeX 수식 키보드 — 웹판 핵심 엔진 (화면과 무관한 부분).
 *
 * 원본 Swift 패키지(LaTeXCore)의 MathNode · MathTemplate · MathDocument · LaTeXSerializer ·
 * LaTeXImporter · SymbolSearch · HardwareKeyRouter · LaTeXSettings · MathEditorModel 을 옮겼다.
 * DOM 을 쓰지 않으므로 node 로 그대로 테스트할 수 있다 (tests/core.test.js).
 */
(function (g) {
  'use strict';

  var DATA = g.LK_DATA || (typeof require !== 'undefined' ? require('./data.js') : null);
  if (!DATA) throw new Error('data.js 가 먼저 로드되어야 합니다');

  // ───────────────────────────── 구조(템플릿) ─────────────────────────────

  /** id → {id, pattern, face, slots} */
  var Templates = { all: DATA.templates, byID: {} };
  DATA.templates.forEach(function (t) { Templates.byID[t.id] = t; });

  /** 빈칸이 모두 빈 구조 노드를 만든다. 노드: 원자 = 문자열, 구조 = {id, slots:[[...]]} */
  Templates.make = function (id) {
    var t = Templates.byID[id];
    if (!t) return null;
    var slots = [];
    for (var i = 0; i < t.slots; i++) slots.push([]);
    return { id: id, slots: slots };
  };

  function isGroup(node) { return node !== null && typeof node === 'object'; }

  // ───────────────────────────── 키 카탈로그 ─────────────────────────────

  var Catalog = { all: DATA.keys, byID: {}, categories: DATA.categories };
  DATA.keys.forEach(function (k) { Catalog.byID[k.id] = k; });
  Catalog.key = function (id) { return Catalog.byID[id] || null; };

  // ───────────────────────────── 커서 · 경로 ─────────────────────────────

  function pathEq(a, b) {
    if (a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i].node !== b[i].node || a[i].slot !== b[i].slot) return false;
    }
    return true;
  }
  function cursorEq(a, b) { return a.offset === b.offset && pathEq(a.path, b.path); }
  function cloneCursor(c) {
    return { path: c.path.map(function (s) { return { node: s.node, slot: s.slot }; }), offset: c.offset };
  }
  function cloneNodes(nodes) { return JSON.parse(JSON.stringify(nodes)); }

  // ───────────────────────────── 구분자 ─────────────────────────────

  var Delimiters = {
    order: ['dollar', 'doubleDollar', 'paren', 'bracket', 'none'],
    label: { dollar: '$…$', doubleDollar: '$$…$$', paren: '\\(…\\)', bracket: '\\[…\\]', none: '없음' },
    wrap: function (kind, body) {
      var t = String(body).trim();
      switch (kind) {
        case 'doubleDollar': return '$$' + t + '$$';
        case 'paren': return '\\(' + t + '\\)';
        case 'bracket': return '\\[' + t + '\\]';
        case 'none': return t;
        default: return '$' + t + '$';
      }
    }
  };

  // ───────────────────────────── 직렬화 ─────────────────────────────

  /** 커서 막대. MathJax 의 \color 는 스위치라 중괄호로 가둔다. */
  var CARET_COLOR = '#3B82F6';
  function caretTeX(inner, id) {
    var body = '{\\color{' + CARET_COLOR + '}{' + inner + '}}';
    return id ? '{\\cssId{' + id + '}{' + body + '}}' : body;
  }

  var TEXT_MODE_DISPLAY = { textm: '\\mathrm{%0}', texttt: '\\mathtt{%0}' };

  /**
   * 렌더러(MathJax)만 다르게 읽는 명령을 화면용으로 바꾼다. 복사·삽입되는 LaTeX 은 바꾸지 않는다.
   * - `\mod` : MathJax 에서는 인자를 하나 받는다 (`\mod{p}`). 식 끝에 혼자 있으면 그리지 못하므로
   *   인자 없는 `\bmod` 로 그린다. (`\models` 는 건드리지 않게 뒤에 글자가 오면 제외.)
   */
  function rewriteForDisplay(latex) {
    return String(latex).replace(/\\mod(?![A-Za-z])/g, '\\bmod ');
  }

  /** `%0`, `%1` … 을 한 번만 훑으며 치환한다 (끼워 넣은 본문 속 `\%` 를 다시 보지 않는다). */
  function substitute(pattern, bodies) {
    var out = '';
    for (var i = 0; i < pattern.length; i++) {
      var ch = pattern[i];
      var next = pattern[i + 1];
      if (ch === '%' && next !== undefined && /[0-9]/.test(next) && +next < bodies.length) {
        var body = bodies[+next];
        // `\sqrt[%0]` 처럼 대괄호 인자 안이면, 내용 속 `]`(선택 칠하기 \bbox[색], 대괄호 구조 …)가
        // 인자를 일찍 닫지 않게 중괄호로 감싼다. LaTeX 에서도 이렇게 써야 맞다.
        if (pattern[i - 1] === '[' && /[\[\]]/.test(body)) body = '{' + body + '}';
        out += body;
        i++;
      } else {
        out += ch;
      }
    }
    return out;
  }

  /**
   * mode: 'display' (빈칸 \square, 커서 막대, 선택 칠하기) | 'output' (빈칸은 비움).
   * opts: { caret: cursor|null, caretId: string|null, selection: {path, lo, hi, color}|null }
   */
  function serialize(nodes, mode, opts) {
    opts = opts || {};
    return render(nodes, mode,
      mode === 'display' ? opts.caret || null : null,
      mode === 'display' ? opts.selection || null : null,
      opts.caretId || null, []);
  }

  function render(nodes, mode, cursor, selection, caretId, path) {
    var caretOffset = (cursor && pathEq(cursor.path, path)) ? cursor.offset : null;
    var hl = (selection && pathEq(selection.path, path)) ? selection : null;

    if (nodes.length === 0) {
      if (mode !== 'display') return '';
      return caretOffset !== null ? caretTeX('\\square', caretId) : '\\square';
    }
    var out = '';
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      // 선택 구간은 통째로 \bbox[색] 안에 넣는다 (MathJax 는 \colorbox 인자를 글자로 읽는다).
      if (hl && i === hl.lo) out += '\\bbox[' + hl.color + ']{';
      if (caretOffset === i) out += caretTeX('|', caretId);
      if (isGroup(node)) {
        var t = Templates.byID[node.id];
        if (!t) continue;
        var bodies = node.slots.map(function (slot, s) {
          return render(slot, mode, cursor, selection, caretId, path.concat([{ node: i, slot: s }]));
        });
        // \text{} · \texttt{} 안은 글자 모드라 빈칸(\square)·커서 같은 명령을 못 넣는다.
        // 화면에서 그런 게 들어 있을 때만 수식 글꼴로 바꿔 그린다. 복사되는 LaTeX 은 그대로.
        var pattern = t.pattern;
        if (mode === 'display' && TEXT_MODE_DISPLAY[node.id] && bodies.some(function (b) { return b.indexOf('\\') >= 0; })) {
          pattern = TEXT_MODE_DISPLAY[node.id];
        }
        out += substitute(pattern, bodies);
      } else {
        out += node;
      }
      out += ' ';
      // 칠한 구간을 닫는다. 커서가 바로 여기면 상자 '밖'에 찍힌다 — 안에서도 찍으면 막대가 둘이 된다.
      if (hl && i + 1 === hl.hi) out += '}';
    }
    if (caretOffset === nodes.length) out += caretTeX('|', caretId);
    return out;
  }

  // ───────────────────────────── 문서 ─────────────────────────────

  /** 편집 중인 수식 하나. 트리 + 커서 (+ 선택의 고정 끝). */
  function MathDocument(root, cursor) {
    this.root = root || [];
    this.cursor = cursor || { path: [], offset: 0 };
    /** 선택은 한 줄(같은 path) 안에서만 된다. 기록에 저장하지 않는다. */
    this.anchor = null;
  }

  MathDocument.fromJSON = function (obj) {
    if (!obj || !Array.isArray(obj.root)) return new MathDocument();
    var d = new MathDocument(cloneNodes(obj.root), obj.cursor ? cloneCursor(obj.cursor) : { path: [], offset: 0 });
    d.clampCursor();
    return d;
  };

  var D = MathDocument.prototype;

  D.toJSON = function () { return { root: this.root, cursor: this.cursor }; };
  D.clone = function () {
    var d = new MathDocument(cloneNodes(this.root), cloneCursor(this.cursor));
    d.anchor = this.anchor ? cloneCursor(this.anchor) : null;
    return d;
  };
  D.isEmpty = function () { return this.root.length === 0; };

  /** path 가 가리키는 리스트(실제 배열). 경로가 깨져 있으면 null. */
  D.listAt = function (path) {
    var list = this.root;
    for (var i = 0; i < path.length; i++) {
      var step = path[i];
      var node = list[step.node];
      if (!isGroup(node) || !node.slots[step.slot]) return null;
      list = node.slots[step.slot];
    }
    return list;
  };
  D.currentList = function () { return this.listAt(this.cursor.path) || []; };

  // ── 선택

  D.selectedRange = function () {
    var a = this.anchor;
    if (!a || !pathEq(a.path, this.cursor.path)) return null;
    var lo = Math.min(a.offset, this.cursor.offset), hi = Math.max(a.offset, this.cursor.offset);
    return lo < hi ? { lo: lo, hi: hi } : null;
  };
  D.hasSelection = function () { return this.selectedRange() !== null; };
  D.clearSelection = function () { this.anchor = null; };
  D.setSelection = function (anchor, focus) {
    if (!pathEq(anchor.path, focus.path)) return;
    this.anchor = cloneCursor(anchor);
    this.cursor = cloneCursor(focus);
  };
  /** 커서가 있는 줄 전체를 고른다. */
  D.selectAll = function () {
    var n = this.currentList().length;
    if (n === 0) return;
    this.anchor = { path: cloneCursor(this.cursor).path, offset: 0 };
    this.cursor = { path: cloneCursor(this.cursor).path, offset: n };
  };
  /** ⇧← ⇧→ — 같은 줄 안에서만 늘어난다. */
  D.extendSelection = function (delta) {
    if (!this.anchor || !pathEq(this.anchor.path, this.cursor.path)) this.anchor = cloneCursor(this.cursor);
    var target = this.cursor.offset + delta;
    if (target < 0 || target > this.currentList().length) return;
    this.cursor.offset = target;
  };
  /** ⇧⌘← ⇧⌘→ — 지금 칸의 끝까지. */
  D.extendSelectionToEdge = function (forward) {
    if (!this.anchor || !pathEq(this.anchor.path, this.cursor.path)) this.anchor = cloneCursor(this.cursor);
    this.cursor.offset = forward ? this.currentList().length : 0;
  };
  D.selectedNodes = function () {
    var r = this.selectedRange();
    if (!r) return [];
    var list = this.currentList();
    if (r.hi > list.length) return [];
    return cloneNodes(list.slice(r.lo, r.hi));
  };
  D.selectedLaTeX = function () { return new MathDocument(this.selectedNodes()).outputLaTeX(); };
  D.deleteSelection = function () {
    var r = this.selectedRange();
    if (!r) return;
    var list = this.listAt(this.cursor.path);
    if (list && r.hi <= list.length) list.splice(r.lo, r.hi - r.lo);
    this.cursor.offset = r.lo;
    this.anchor = null;
    this.clampCursor();
  };

  // ── 출력

  /** 화면용 LaTeX (빈칸 \square, 커서 막대, 선택 칠하기). */
  D.displayLaTeX = function (opts) {
    opts = opts || {};
    var showCaret = opts.showCaret !== false;
    var r = opts.selectionColor ? this.selectedRange() : null;
    return serialize(this.root, 'display', {
      caret: showCaret ? this.cursor : null,
      caretId: opts.caretId || null,
      selection: r ? { path: this.cursor.path, lo: r.lo, hi: r.hi, color: opts.selectionColor } : null
    });
  };

  /** 복사·삽입용 LaTeX (구분자 없음). */
  D.outputLaTeX = function () {
    var text = serialize(this.root, 'output');
    // 직렬화기가 토큰마다 공백을 넣으므로 (`\alpha b` 가 `\alphab` 이 되지 않게) 붙어야 자연스러운 자리만 되돌린다.
    [[' }', '}'], [' _', '_'], [' ^', '^'], [' )', ')'], [' ]', ']']].forEach(function (p) {
      while (text.indexOf(p[0]) >= 0) text = text.split(p[0]).join(p[1]);
    });
    while (text.indexOf('  ') >= 0) text = text.split('  ').join(' ');
    return text.replace(/^[ \t]+|[ \t]+$/g, '');
  };
  D.wrapped = function (delimiter) { return Delimiters.wrap(delimiter, this.outputLaTeX()); };

  // ── 편집

  D.insert = function (node) {
    // 고른 채로 뭔가를 넣으면 그 자리를 갈아 끼운다.
    if (this.hasSelection()) this.deleteSelection();
    var list = this.listAt(this.cursor.path);
    if (!list) { this.clampCursor(); list = this.currentList(); }
    var at = Math.min(this.cursor.offset, list.length);
    list.splice(at, 0, node);
    var t = isGroup(node) ? Templates.byID[node.id] : null;
    if (t && t.slots > 0) {
      // 새 구조의 첫 빈칸 안으로 들어간다.
      this.cursor.path.push({ node: at, slot: 0 });
      this.cursor.offset = 0;
    } else {
      this.cursor.offset = at + 1;
    }
    this.clampCursor();
  };

  /** 다른 수식(기록 등)의 조각을 커서 자리에 끼운다. 커서는 끼운 것 뒤로. */
  D.insertContents = function (nodes) {
    if (!nodes.length) return;
    if (this.hasSelection()) this.deleteSelection();
    var list = this.listAt(this.cursor.path) || [];
    var at = Math.min(this.cursor.offset, list.length);
    Array.prototype.splice.apply(list, [at, 0].concat(cloneNodes(nodes)));
    this.cursor.offset = at + nodes.length;
    this.clampCursor();
  };

  D.insertAtom = function (latex) { this.insert(latex); };
  D.insertTemplate = function (id) {
    var node = Templates.make(id);
    if (node) this.insert(node);
  };

  D.backspace = function () {
    if (this.hasSelection()) { this.deleteSelection(); return; }
    var c = this.cursor;
    if (c.offset > 0) {
      var list = this.listAt(c.path);
      if (list) {
        var index = Math.min(c.offset, list.length) - 1;
        if (index >= 0) list.splice(index, 1);
      }
      c.offset -= 1;
    } else if (c.path.length) {
      // 빈칸 맨 앞에서 지우면 한 단계 밖으로. 감싸던 구조가 완전히 비었으면 구조째 지운다.
      var last = c.path[c.path.length - 1];
      var parentPath = c.path.slice(0, -1);
      var parent = this.listAt(parentPath) || [];
      var owner = parent[last.node];
      var allEmpty = isGroup(owner) && owner.slots.every(function (s) { return s.length === 0; });
      c.path.pop();
      c.offset = last.node;
      if (allEmpty) {
        var list2 = this.listAt(c.path);
        if (list2 && last.node < list2.length) list2.splice(last.node, 1);
      }
    }
    this.clampCursor();
  };

  D.clear = function () {
    this.root = [];
    this.cursor = { path: [], offset: 0 };
    this.anchor = null;
  };

  // ── 커서 이동

  /** 문서 순서대로 놓인 모든 커서 자리. */
  D.allPositions = function () { return positions(this.root, []); };
  function positions(nodes, path) {
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      out.push({ path: path, offset: i });
      var node = nodes[i];
      if (isGroup(node)) {
        for (var s = 0; s < node.slots.length; s++) {
          out = out.concat(positions(node.slots[s], path.concat([{ node: i, slot: s }])));
        }
      }
    }
    out.push({ path: path, offset: nodes.length });
    return out;
  }
  function indexOfCursor(list, c) {
    for (var i = 0; i < list.length; i++) if (cursorEq(list[i], c)) return i;
    return -1;
  }

  D.moveLeft = function () { this.clearSelection(); this.step(-1); };
  D.moveRight = function () { this.clearSelection(); this.step(1); };
  D.step = function (delta) {
    var ps = this.allPositions();
    var i = indexOfCursor(ps, this.cursor);
    if (i < 0) { this.cursor = cloneCursor(ps[ps.length - 1] || { path: [], offset: 0 }); return; }
    var t = i + delta;
    if (t < 0 || t >= ps.length) return;
    this.cursor = cloneCursor(ps[t]);
  };

  D.emptySlotPositions = function () {
    var self = this;
    return this.allPositions().filter(function (p) {
      if (!p.path.length || p.offset !== 0) return false;
      var l = self.listAt(p.path);
      return !l || l.length === 0;
    });
  };

  /** 다음 빈칸으로. 없으면 한 칸 오른쪽. */
  D.jumpToNextSlot = function () {
    this.clearSelection();
    var ps = this.allPositions(), empties = this.emptySlotPositions();
    var here = indexOfCursor(ps, this.cursor);
    if (!empties.length || here < 0) { this.moveRight(); return; }
    var ordered = empties.map(function (e) { return indexOfCursor(ps, e); })
      .filter(function (x) { return x >= 0; }).sort(function (a, b) { return a - b; });
    var next = ordered.filter(function (x) { return x > here; })[0];
    this.cursor = cloneCursor(ps[next !== undefined ? next : ordered[0]]);
  };
  D.jumpToPreviousSlot = function () {
    this.clearSelection();
    var ps = this.allPositions(), empties = this.emptySlotPositions();
    var here = indexOfCursor(ps, this.cursor);
    if (!empties.length || here < 0) { this.moveLeft(); return; }
    var ordered = empties.map(function (e) { return indexOfCursor(ps, e); })
      .filter(function (x) { return x >= 0; }).sort(function (a, b) { return a - b; });
    var before = ordered.filter(function (x) { return x < here; });
    this.cursor = cloneCursor(ps[before.length ? before[before.length - 1] : ordered[ordered.length - 1]]);
  };

  /** 감싸고 있는 구조 바로 뒤로 (닫는 괄호를 쳤을 때). 맨 바깥이면 한 칸 오른쪽. */
  D.exitGroup = function () {
    this.clearSelection();
    if (!this.cursor.path.length) { this.moveRight(); return; }
    var last = this.cursor.path.pop();
    this.cursor.offset = last.node + 1;
    this.clampCursor();
  };
  D.moveToStart = function () { this.clearSelection(); this.cursor = { path: [], offset: 0 }; };
  D.moveToEnd = function () { this.clearSelection(); this.cursor = { path: [], offset: this.root.length }; };

  /** 편집 뒤 커서가 사라진 자리를 가리키면 가장 가까운 유효 자리로. */
  D.clampCursor = function () {
    var ps = this.allPositions();
    if (indexOfCursor(ps, this.cursor) < 0) this.cursor = cloneCursor(ps[ps.length - 1] || { path: [], offset: 0 });
  };

  // ───────────────────────────── LaTeX 읽어 들이기 ─────────────────────────────

  var Importer = {
    oneArgument: {
      vec: 'vec', hat: 'hat', bar: 'bar', dot: 'dotacc', ddot: 'ddotacc', tilde: 'tilde',
      overline: 'overline', underline: 'underline', overrightarrow: 'overrarrow',
      mathbf: 'mathbf', mathrm: 'mathrm', mathit: 'mathit', mathbb: 'mathbb',
      mathcal: 'mathcal', mathfrak: 'mathfrak', mathsf: 'mathsf', texttt: 'texttt'
    },
    twoArguments: { frac: 'frac', binom: 'binom' },
    rawArgument: { text: 'textm', operatorname: 'operatorname' },
    fences: {
      '(': [')', 'paren'], '[': [']', 'bracket'], '\\{': ['\\}', 'brace'], '|': ['|', 'abs'],
      '\\|': ['\\|', 'norm'], '\\langle': ['\\rangle', 'angleb'],
      '\\lfloor': ['\\rfloor', 'floor'], '\\lceil': ['\\rceil', 'ceil']
    },
    /** 문법 검사기. 화면 쪽(render.js)이 MathJax 로 채운다. 없으면 모두 통과. */
    validate: null
  };

  /** `$…$`, `$$…$$`, `\(…\)`, `\[…\]` 를 벗긴다. */
  Importer.stripDelimiters = function (raw) {
    var text = String(raw).trim();
    var pairs = [['$$', '$$'], ['\\(', '\\)'], ['\\[', '\\]'], ['$', '$']];
    for (var i = 0; i < pairs.length; i++) {
      var o = pairs[i][0], c = pairs[i][1];
      if (text.length >= o.length + c.length && text.indexOf(o) === 0 &&
          text.slice(text.length - c.length) === c) {
        return text.slice(o.length, text.length - c.length);
      }
    }
    return text;
  };

  /** 읽기에 실패하면 null. 실패 = 렌더러가 파싱하지 못하는 문자열. */
  Importer.document = function (raw) {
    var body = Importer.stripDelimiters(raw).trim();
    if (!body) return new MathDocument();
    var p = new Parser(body);
    var doc = new MathDocument(p.parseList(null));
    // 문법 검사는 '읽은 결과를 화면에 그린 식'으로 한다. 그래야 인자가 덜 찬 `\frac{1}` 처럼
    // 빈칸이 남는 식은 받아 주고(빈칸은 \square 로 그려진다), 없는 명령은 거절한다.
    if (Importer.validate && !Importer.validate(doc.displayLaTeX({ showCaret: false }))) return null;
    doc.moveToEnd();
    return doc;
  };

  function isLetter(ch) { return ch !== undefined && /\p{L}/u.test(ch); }

  function Parser(text) { this.src = Array.from(text); this.i = 0; }
  var P = Parser.prototype;
  P.peek = function () { return this.src[this.i]; };
  P.done = function () { return this.i >= this.src.length; };
  P.skipSpaces = function () {
    while (!this.done() && /[ \n\t]/.test(this.peek())) this.i++;
  };
  P.parseList = function (stop) {
    var nodes = [];
    for (;;) {
      this.skipSpaces();
      var c = this.peek();
      if (c === undefined) break;
      if (stop !== null && c === stop) break;
      if (c === '}') { this.i++; continue; }          // 짝 없는 닫는 중괄호는 버린다
      if (c === '{') {                                // 그냥 묶음 — 내용을 펼친다
        this.i++;
        nodes = nodes.concat(this.parseList('}'));
        if (this.peek() === '}') this.i++;
        continue;
      }
      if (c === '_' || c === '^') { nodes.push(this.parseScript(c)); continue; }
      if (c === '\\') { var n = this.parseCommand(); if (n !== null) nodes.push(n); continue; }
      this.i++;
      nodes.push(c);
    }
    return nodes;
  };
  /** `_{…}` `^{…}` — 붙어 있으면 위·아래첨자 하나로 합친다. */
  P.parseScript = function (marker) {
    this.i++;
    var first = this.parseArgument();
    this.skipSpaces();
    var other = marker === '_' ? '^' : '_';
    if (this.peek() === other) {
      this.i++;
      var second = this.parseArgument();
      var sub = marker === '_' ? first : second, sup = marker === '_' ? second : first;
      return { id: 'subsup', slots: [sub, sup] };
    }
    return { id: marker === '_' ? 'sub' : 'sup', slots: [first] };
  };
  P.parseArgument = function () {
    this.skipSpaces();
    var c = this.peek();
    if (c === undefined) return [];
    if (c === '{') {
      this.i++;
      var inner = this.parseList('}');
      if (this.peek() === '}') this.i++;
      return inner;
    }
    if (c === '\\') { var n = this.parseCommand(); return n === null ? [] : [n]; }
    this.i++;
    return [c];
  };
  P.parseRawArgument = function () {
    this.skipSpaces();
    if (this.peek() !== '{') return '';
    this.i++;
    var depth = 1, out = '';
    while (!this.done()) {
      var c = this.peek();
      this.i++;
      if (c === '{') depth++;
      if (c === '}') { depth--; if (depth === 0) break; }
      out += c;
    }
    return out;
  };
  P.parseCommand = function () {
    this.i++;                                          // 백슬래시
    var first = this.peek();
    if (first === undefined) return '\\';
    if (!isLetter(first)) { this.i++; return '\\' + first; }   // `\,` `\%` `\{`
    var name = '';
    while (isLetter(this.peek())) { name += this.peek(); this.i++; }

    if (name === 'begin') return this.consumeEnvironment();
    if (name === 'left') return this.parseFence();
    if (name === 'right') { this.readFenceToken(); return null; }   // 짝 없는 \right 는 버린다
    if (name === 'sqrt') {
      this.skipSpaces();
      if (this.peek() === '[') {
        this.i++;
        var degree = this.parseList(']');
        if (this.peek() === ']') this.i++;
        return { id: 'nthroot', slots: [degree, this.parseArgument()] };
      }
      return { id: 'sqrt', slots: [this.parseArgument()] };
    }
    if (Importer.twoArguments[name]) {
      var a = this.parseArgument();
      return { id: Importer.twoArguments[name], slots: [a, this.parseArgument()] };
    }
    if (Importer.oneArgument[name]) return { id: Importer.oneArgument[name], slots: [this.parseArgument()] };
    if (Importer.rawArgument[name]) return { id: Importer.rawArgument[name], slots: [[this.parseRawArgument()]] };
    return '\\' + name;
  };
  /** `\begin{env} … \end{env}` 를 통째로 한 조각으로. */
  P.consumeEnvironment = function () {
    var name = this.parseRawArgument();
    var opening = Array.from('\\begin{' + name + '}');
    var closing = Array.from('\\end{' + name + '}');
    var body = '', depth = 0;
    while (!this.done()) {
      // 같은 이름의 환경이 안에 또 있으면 짝을 세어 바깥 것의 \end 에서 끝낸다.
      if (this.matches(opening)) {
        depth++;
        body += opening.join('');
        this.i += opening.length;
        continue;
      }
      if (this.matches(closing)) {
        this.i += closing.length;
        if (depth === 0) break;
        depth--;
        body += closing.join('');
        continue;
      }
      body += this.src[this.i];
      this.i++;
    }
    return '\\begin{' + name + '}' + body + '\\end{' + name + '}';
  };
  P.matches = function (pattern) {
    if (this.i + pattern.length > this.src.length) return false;
    for (var k = 0; k < pattern.length; k++) if (this.src[this.i + k] !== pattern[k]) return false;
    return true;
  };
  P.parseFence = function () {
    var open = this.readFenceToken();
    var inner = this.parseUntilMatchingRight();
    var close = this.readFenceToken();
    var fence = Importer.fences[open];
    if (fence && fence[0] === close) return { id: fence[1], slots: [inner] };
    // 여는 쪽만 아는 경우(\left( … \right.)도 그 구조로. 둘 다 모르면 소괄호로 — 내용은 잃지 않는다.
    return { id: fence ? fence[1] : 'paren', slots: [inner] };
  };
  P.readFenceToken = function () {
    this.skipSpaces();
    var c = this.peek();
    if (c === undefined) return '';
    this.i++;
    if (c !== '\\') return c;
    var next = this.peek();
    if (next === undefined) return '\\';
    if (!isLetter(next)) { this.i++; return '\\' + next; }
    var name = '';
    while (isLetter(this.peek())) { name += this.peek(); this.i++; }
    return '\\' + name;
  };
  P.parseUntilMatchingRight = function () {
    var nodes = [];
    var right = Array.from('\\right');
    while (!this.done()) {
      this.skipSpaces();
      if (this.matches(right)) { this.i += right.length; return nodes; }
      var c = this.peek();
      if (c === undefined) break;
      if (c === '}') { this.i++; continue; }
      if (c === '{') {
        this.i++;
        nodes = nodes.concat(this.parseList('}'));
        if (this.peek() === '}') this.i++;
        continue;
      }
      if (c === '_' || c === '^') { nodes.push(this.parseScript(c)); continue; }
      if (c === '\\') { var n = this.parseCommand(); if (n !== null) nodes.push(n); continue; }
      this.i++;
      nodes.push(c);
    }
    return nodes;
  };

  // ───────────────────────────── 기호 검색 ─────────────────────────────

  var Search = { excludedPrefixes: ['l.', 'u.', 'n.', 'act.', 'page.'] };

  /** 키가 넣는 LaTeX 안의 명령 이름들. */
  Search.commands = function (key) {
    var latex;
    if (key.ins.k === 'atom') latex = key.ins.v;
    else if (key.ins.k === 'template') latex = (Templates.byID[key.ins.v] || {}).pattern || '';
    else return [];
    var out = [], current = '', inCommand = false;
    Array.from(latex).forEach(function (ch) {
      if (ch === '\\') {
        if (current) out.push(current);
        current = ''; inCommand = true;
      } else if (inCommand && /^[A-Za-z]$/.test(ch)) {
        current += ch;
      } else {
        if (current) out.push(current);
        current = ''; inCommand = false;
      }
    });
    if (current) out.push(current);
    var skip = ['left', 'right', 'begin', 'end', 'square', 'mathrm', 'text'];
    return out.filter(function (w) { return skip.indexOf(w) < 0; });
  };

  function idTail(id) { var p = id.split('.'); return p[p.length - 1]; }
  function len(s) { return Array.from(s).length; }
  function lt(a, b) { return a[0] !== b[0] ? a[0] < b[0] : a[1] < b[1]; }

  function score(key, query) {
    var lowered = query.toLowerCase();
    var best = null;
    function consider(s, l) { var c = [s, l]; if (!best || lt(c, best)) best = c; }
    Search.commands(key).concat([idTail(key.id)]).forEach(function (word) {
      var w = word.toLowerCase();
      if (word === query) consider(0, len(word));
      else if (w === lowered) consider(1, len(word));
      else if (word.indexOf(query) === 0) consider(2, len(word));
      else if (w.indexOf(lowered) === 0) consider(3, len(word));
      else if (w.indexOf(lowered) >= 0) consider(5, len(word));
    });
    var name = key.name.toLowerCase();
    if (name.indexOf(lowered) === 0) consider(4, len(name));
    else if (name.indexOf(lowered) >= 0) consider(6, len(name));
    return best;
  }

  /** `the` 까지만 쳐도 θ 가 나온다. 명령 이름 · 키 id 뒷부분 · 한글 이름으로 찾는다. */
  Search.search = function (raw, limit) {
    limit = limit || 30;
    var query = String(raw).trim().replace(/^\\+|\\+$/g, '');
    if (!query) return [];
    var scored = [];
    Catalog.all.forEach(function (key, order) {
      if (Search.excludedPrefixes.some(function (p) { return key.id.indexOf(p) === 0; })) return;
      var s = score(key, query);
      if (s) scored.push({ s: s[0], l: s[1], o: order, key: key });
    });
    scored.sort(function (a, b) { return a.s - b.s || a.l - b.l || a.o - b.o; });
    // 같은 것을 넣는 키가 여럿이면 하나만.
    var seen = {}, out = [];
    for (var i = 0; i < scored.length && out.length < limit; i++) {
      var k = scored[i].key, sig = k.ins.k + '\u0000' + k.ins.v;
      if (seen[sig]) continue;
      seen[sig] = true;
      out.push(k);
    }
    return out;
  };

  // ───────────────────────────── 물리 키보드 ─────────────────────────────

  /**
   * 맥 가상 키 코드 (kVK_ANSI_*). 원본 표와 같은 번호를 쓰려고 그대로 둔다.
   * 브라우저에서는 KeyboardEvent.code(자리 기준)를 이 번호로 바꾼다 —
   * 한글 입력 상태에서도 '그 자리의 키'는 같은 code 를 보낸다.
   */
  var KeyCode = {
    a: 0x00, s: 0x01, d: 0x02, f: 0x03, h: 0x04, g: 0x05, z: 0x06, x: 0x07, c: 0x08, v: 0x09,
    b: 0x0B, q: 0x0C, w: 0x0D, e: 0x0E, r: 0x0F, y: 0x10, t: 0x11,
    one: 0x12, two: 0x13, three: 0x14, four: 0x15, six: 0x16, five: 0x17, equal: 0x18,
    nine: 0x19, seven: 0x1A, minus: 0x1B, eight: 0x1C, zero: 0x1D, rightBracket: 0x1E,
    o: 0x1F, u: 0x20, leftBracket: 0x21, i: 0x22, p: 0x23, ret: 0x24, l: 0x25, j: 0x26,
    quote: 0x27, k: 0x28, semicolon: 0x29, backslash: 0x2A, comma: 0x2B, slash: 0x2C,
    n: 0x2D, m: 0x2E, period: 0x2F, tab: 0x30, space: 0x31, grave: 0x32, del: 0x33,
    escape: 0x35, forwardDelete: 0x75, left: 0x7B, right: 0x7C, down: 0x7D, up: 0x7E
  };
  KeyCode.numberRow = [KeyCode.one, KeyCode.two, KeyCode.three, KeyCode.four, KeyCode.five,
    KeyCode.six, KeyCode.seven, KeyCode.eight, KeyCode.nine, KeyCode.zero];
  KeyCode.plain = {};
  Object.keys(DATA.plainCharacters).forEach(function (k) { KeyCode.plain[+k] = DATA.plainCharacters[k]; });

  /** KeyboardEvent.code → 맥 키 코드. */
  KeyCode.fromDOM = (function () {
    var m = {
      Enter: KeyCode.ret, NumpadEnter: KeyCode.ret, Tab: KeyCode.tab, Space: KeyCode.space,
      Backspace: KeyCode.del, Escape: KeyCode.escape, Delete: KeyCode.forwardDelete,
      ArrowLeft: KeyCode.left, ArrowRight: KeyCode.right, ArrowUp: KeyCode.up, ArrowDown: KeyCode.down,
      Minus: KeyCode.minus, Equal: KeyCode.equal, BracketLeft: KeyCode.leftBracket,
      BracketRight: KeyCode.rightBracket, Semicolon: KeyCode.semicolon, Quote: KeyCode.quote,
      Comma: KeyCode.comma, Period: KeyCode.period, Slash: KeyCode.slash,
      Backslash: KeyCode.backslash, Backquote: KeyCode.grave, IntlBackslash: KeyCode.grave
    };
    'abcdefghijklmnopqrstuvwxyz'.split('').forEach(function (ch) { m['Key' + ch.toUpperCase()] = KeyCode[ch]; });
    var digits = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
    digits.forEach(function (name, d) { m['Digit' + d] = KeyCode[name]; });
    return function (code) { return Object.prototype.hasOwnProperty.call(m, code) ? m[code] : null; };
  })();
  KeyCode.legend = function (code, shifted) {
    var p = KeyCode.plain[code];
    return p ? (shifted ? p[1] : p[0]) : '';
  };

  /** 맥 물리 배열 (⌥ 레이어). 화면 배치와 단축키가 이 표 하나에서 나온다. */
  var Physical = { pages: DATA.physical };
  Physical.page = function (id) {
    for (var i = 0; i < Physical.pages.length; i++) if (Physical.pages[i].id === id) return Physical.pages[i];
    return null;
  };
  Physical.slot = function (page, code) {
    for (var r = 0; r < page.rows.length; r++)
      for (var c = 0; c < page.rows[r].length; c++)
        if (page.rows[r][c].code === code) return page.rows[r][c];
    return null;
  };
  /** 이 기호를 넣는 단축키 (`⌥4 ⌥H`). 검색 결과 옆에 보여 손에 익게 한다. */
  Physical.shortcut = function (keyID) {
    for (var i = 0; i < Physical.pages.length; i++) {
      var page = Physical.pages[i];
      for (var r = 0; r < page.rows.length; r++) {
        for (var c = 0; c < page.rows[r].length; c++) {
          var s = page.rows[r][c], key = s.legend.toUpperCase(), n = (i + 1) % 10;
          if (s.key === keyID) return '⌥' + n + ' ⌥' + key;
          if (s.shift === keyID) return '⌥' + n + ' ⌥⇧' + key;
        }
      }
    }
    return null;
  };

  /**
   * 물리 키 하나 → 편집기가 할 일.
   * 결과: {k:'key'|'literal'|'template'|'action'|'page'|'pass', v}
   * mods: {shift, option, command, control}
   */
  var Router = {
    autoTemplates: { '^': 'sup', '_': 'sub', '/': 'frac', '(': 'paren', '[': 'bracket', '{': 'brace', '|': 'abs' },
    closers: { ')': 1, ']': 1, '}': 1 },
    literalRewrites: { '%': '\\%', '*': '\\ast', '~': '\\sim' },
    rejected: { '$': 1, '&': 1, '#': 1, '\\': 1, '"': 1, '`': 1, '@': 1 }
  };
  var PASS = { k: 'pass' };
  Router.route = function (code, mods, pageID) {
    // ⌘← ⌘→ = 맨 앞/맨 뒤, ⇧ 가 붙으면 거기까지 선택.
    if (mods.command && !mods.control && !mods.option && (code === KeyCode.left || code === KeyCode.right)) {
      var fwd = code === KeyCode.right;
      if (mods.shift) return { k: 'action', v: fwd ? 'extendToEnd' : 'extendToStart' };
      return { k: 'action', v: fwd ? 'end' : 'home' };
    }
    // ⌘ · ⌃ 가 끼면 메뉴·브라우저 단축키다. 먹으면 안 된다.
    if (mods.command || mods.control) return PASS;
    if (mods.option) return optionLayer(code, !!mods.shift, pageID);
    return baseLayer(code, !!mods.shift);
  };
  function optionLayer(code, shift, pageID) {
    var idx = KeyCode.numberRow.indexOf(code);
    if (idx >= 0) {
      var target = Physical.pages[idx];
      return target ? { k: 'page', v: target.id } : PASS;
    }
    var page = Physical.page(pageID) || Physical.pages[0];
    var slot = page && Physical.slot(page, code);
    if (!slot) return PASS;
    if (shift && slot.shift) return { k: 'key', v: slot.shift };
    return { k: 'key', v: slot.key };
  }
  function baseLayer(code, shift) {
    switch (code) {
      case KeyCode.left: return { k: 'action', v: shift ? 'extendLeft' : 'left' };
      case KeyCode.right: return { k: 'action', v: shift ? 'extendRight' : 'right' };
      case KeyCode.up: return { k: 'action', v: 'prevSlot' };
      case KeyCode.down: return { k: 'action', v: 'nextSlot' };
      case KeyCode.del: return { k: 'action', v: 'backspace' };
      case KeyCode.tab: return { k: 'action', v: shift ? 'prevSlot' : 'nextSlot' };
      case KeyCode.space: return { k: 'action', v: 'space' };
      case KeyCode.ret: return { k: 'action', v: 'copyImage' };
      case KeyCode.escape: case KeyCode.forwardDelete: return PASS;
    }
    var pair = KeyCode.plain[code];
    if (!pair) return PASS;
    var ch = shift ? pair[1] : pair[0];
    if (Router.rejected[ch]) return PASS;
    if (Router.closers[ch]) return { k: 'action', v: 'exitGroup' };
    if (Router.autoTemplates[ch]) return { k: 'template', v: Router.autoTemplates[ch] };
    if (Router.literalRewrites[ch]) return { k: 'literal', v: Router.literalRewrites[ch] };
    return { k: 'literal', v: ch };
  }

  // ───────────────────────────── 배열 · 설정 ─────────────────────────────

  var Slots = {
    all: ['appCompact', 'appRegular', 'keyboardPhone', 'keyboardPad'],
    title: { appCompact: '앱 · 휴대폰', appRegular: '앱 · 태블릿/PC', keyboardPhone: '키보드 · 휴대폰', keyboardPad: '키보드 · 태블릿' },
    standard: function (slot) { return JSON.parse(JSON.stringify(DATA.layouts[slot])); }
  };

  /** 저장소. 브라우저에선 localStorage, node 에선 메모리. */
  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }
  function safeStore() {
    try {
      var s = g.localStorage;
      s.setItem('lk.__probe', '1'); s.removeItem('lk.__probe');
      return s;
    } catch (e) { return memoryStore(); }
  }

  /**
   * 기본 배열을 바꿀 때마다 버전을 올리고, 그때 바뀐 슬롯을 적는다.
   * 저장된 번호보다 뒤 버전에서 바뀐 슬롯만 되돌린다 — 손수 고친 다른 배열을 날리지 않게.
   */
  var CURRENT_LAYOUT_VERSION = 3;
  var SLOTS_CHANGED = { 2: ['appCompact', 'keyboardPhone'], 3: ['appRegular', 'keyboardPad'] };

  function Settings(store) {
    this.store = store || safeStore();
    var s = this.store;
    function read(key, fallback) {
      try { var v = s.getItem('lk.' + key); return v === null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    }
    var layouts = read('layouts', {}) || {};
    var saved = read('layoutVersion', 0) || 0;
    if (saved !== CURRENT_LAYOUT_VERSION) {
      Object.keys(SLOTS_CHANGED).forEach(function (v) {
        if (+v > saved) SLOTS_CHANGED[v].forEach(function (slot) { delete layouts[slot]; });
      });
      s.setItem('lk.layoutVersion', JSON.stringify(CURRENT_LAYOUT_VERSION));
    }
    Slots.all.forEach(function (slot) { if (!layouts[slot]) layouts[slot] = Slots.standard(slot); });
    this.layouts = layouts;
    this.delimiter = read('delimiter', 'dollar');
    if (Delimiters.order.indexOf(this.delimiter) < 0) this.delimiter = 'dollar';
    this.recentKeyIDs = read('recents', []) || [];
    this.history = read('formulas', []) || [];
    this.hapticFeedback = read('haptics', true);
    this.exportFontSize = read('exportFontSize', 40);
    this.exportBackground = read('exportBackground', 'transparent');
    /** 웹판 전용: 넓은 화면 키패드 모양 — 'auto' | 'keyboard' | 'touch'. */
    this.keypadStyle = read('keypadStyle', 'auto');
    this.save('layouts');
  }
  var S = Settings.prototype;
  var STORE_KEY = { layouts: 'layouts', delimiter: 'delimiter', recentKeyIDs: 'recents', history: 'formulas',
    hapticFeedback: 'haptics', exportFontSize: 'exportFontSize', exportBackground: 'exportBackground',
    keypadStyle: 'keypadStyle' };
  S.save = function (prop) {
    try { this.store.setItem('lk.' + STORE_KEY[prop], JSON.stringify(this[prop])); } catch (e) { /* 용량 초과 등 */ }
  };
  S.set = function (prop, value) { this[prop] = value; this.save(prop); };
  S.layout = function (slot) { return this.layouts[slot] || Slots.standard(slot); };
  S.setLayout = function (slot, layout) { this.layouts[slot] = layout; this.save('layouts'); };
  S.resetLayout = function (slot) { this.layouts[slot] = Slots.standard(slot); this.save('layouts'); };
  S.resetAllLayouts = function () {
    var self = this;
    Slots.all.forEach(function (slot) { self.layouts[slot] = Slots.standard(slot); });
    this.save('layouts');
  };
  S.noteUsage = function (keyID) {
    if (!keyID || !Catalog.key(keyID)) return;
    var list = this.recentKeyIDs.filter(function (k) { return k !== keyID; });
    list.unshift(keyID);
    this.set('recentKeyIDs', list.slice(0, 40));
  };
  S.remember = function (doc) {
    var latex = doc.outputLaTeX();
    if (!latex) return;
    var list = this.history.filter(function (r) { return r.latex !== latex; });
    list.unshift({ id: newID(), latex: latex, document: doc.toJSON(), createdAt: new Date().toISOString() });
    this.set('history', JSON.parse(JSON.stringify(list.slice(0, 60))));
  };
  S.forget = function (id) { this.set('history', this.history.filter(function (r) { return r.id !== id; })); };
  S.clearHistory = function () { this.set('history', []); };

  function newID() {
    if (g.crypto && g.crypto.randomUUID) return g.crypto.randomUUID();
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  // ───────────────────────────── 편집 모델 ─────────────────────────────

  /**
   * 수식 편집 상태 + 키 입력 처리. 화면은 onChange 로 다시 그린다.
   * actionHandler(action) — 복사 · 그림 복사 · 내보내기 · 확정처럼 화면이 할 일.
   */
  function EditorModel(slot, settings) {
    this.slot = slot;
    this.settings = settings;
    this.document = new MathDocument();
    this.undoStack = [];
    this.selectionColor = '#9CB8F0';
    var first = this.layout().pages[0];
    this.pageID = first ? first.id : 'main';
    this.actionHandler = null;
    this.onChange = null;          // 문서 · 페이지 · 선택이 바뀌었을 때
    this.caretLocator = null;      // 화면 쪽이 채운다: {cursor(point, doc, fontSize, restrictPath)}
  }
  var M = EditorModel.prototype;

  M.layout = function () { return this.settings.layout(this.slot); };
  M.currentPage = function () {
    var l = this.layout(), id = this.pageID;
    for (var i = 0; i < l.pages.length; i++) if (l.pages[i].id === id) return l.pages[i];
    return l.pages[0] || { id: 'main', title: '', iconKeyID: '', rows: [] };
  };
  M.displayLaTeX = function (caretId) {
    return this.document.displayLaTeX({ selectionColor: this.selectionColor, caretId: caretId });
  };
  M.outputLaTeX = function () { return this.document.wrapped(this.settings.delimiter); };
  /** 골라 둔 부분만의 LaTeX (구분자로 감싼다). 고른 게 없으면 전체. */
  M.selectionLaTeX = function () {
    return this.document.hasSelection()
      ? Delimiters.wrap(this.settings.delimiter, this.document.selectedLaTeX()) : this.outputLaTeX();
  };
  /** 그림으로 구울 LaTeX — 골라 둔 게 있으면 그 부분만. */
  M.imageLaTeX = function () {
    return this.document.hasSelection() ? this.document.selectedLaTeX() : this.document.outputLaTeX();
  };

  M.changed = function (what) { if (this.onChange) this.onChange(what || 'doc'); };

  M.press = function (keyOrID) {
    var key = typeof keyOrID === 'string' ? Catalog.key(keyOrID) : keyOrID;
    if (!key) return;
    switch (key.ins.k) {
      case 'atom':
        this.pushUndo(); this.document.insertAtom(key.ins.v);
        this.settings.noteUsage(key.id); this.haptic(); this.changed(); break;
      case 'template':
        this.pushUndo(); this.document.insertTemplate(key.ins.v);
        this.settings.noteUsage(key.id); this.haptic(); this.changed(); break;
      case 'page':
        this.pageID = key.ins.v; this.haptic(); this.changed('page'); break;
      case 'action':
        this.perform(key.ins.v); break;
    }
  };

  M.perform = function (action) {
    var d = this.document;
    switch (action) {
      case 'backspace': this.pushUndo(); d.backspace(); this.haptic(); break;
      case 'clear': this.pushUndo(); d.clear(); this.haptic(); break;
      case 'left': d.moveLeft(); break;
      case 'right': d.moveRight(); break;
      case 'nextSlot': d.jumpToNextSlot(); break;
      case 'prevSlot': d.jumpToPreviousSlot(); break;
      case 'exitGroup': d.exitGroup(); break;
      case 'extendLeft': d.extendSelection(-1); break;
      case 'extendRight': d.extendSelection(1); break;
      case 'selectAll': d.selectAll(); break;
      case 'home': d.moveToStart(); break;
      case 'end': d.moveToEnd(); break;
      case 'extendToStart': d.extendSelectionToEdge(false); break;
      case 'extendToEnd': d.extendSelectionToEdge(true); break;
      case 'space': this.pushUndo(); d.insertAtom('\\ '); break;
      case 'thinSpace': this.pushUndo(); d.insertAtom('\\,'); break;
      case 'undo': this.undo(); return;
      case 'globe': case 'commit': case 'copy': case 'copyImage': case 'export':
        if (this.actionHandler) this.actionHandler(action);
        return;
      default: return;
    }
    this.changed();
  };

  /** 기록에 남은 수식을 커서 자리에 끼운다 (갈아 끼우지 않는다). */
  M.insertFragment = function (doc) {
    if (!doc || doc.isEmpty()) return;
    this.pushUndo();
    this.document.insertContents(doc.root);
    this.haptic();
    this.changed();
  };
  /** 라틴 글자·숫자처럼 카탈로그를 거치지 않고 그대로 넣는 입력. */
  M.insertLiteral = function (latex) {
    if (!latex) return;
    this.pushUndo(); this.document.insertAtom(latex); this.haptic(); this.changed();
  };
  /** 물리 키 입력의 결과를 실행한다. 처리했으면 true. */
  M.apply = function (outcome) {
    switch (outcome.k) {
      case 'key': this.press(outcome.v); return true;
      case 'literal': this.insertLiteral(outcome.v); return true;
      case 'template':
        this.pushUndo(); this.document.insertTemplate(outcome.v); this.haptic(); this.changed(); return true;
      case 'action': this.perform(outcome.v); return true;
      case 'page': this.pageID = outcome.v; this.changed('page'); return true;
      default: return false;
    }
  };

  /** 누른 지점에서 가장 가까운 자리로 커서를 옮긴다. 분수 · 첨자 안으로도 들어간다. */
  M.placeCursor = function (point, fontSize) {
    if (!this.caretLocator) return;
    var c = this.caretLocator.cursor(point, this.document, fontSize, null);
    if (!c) return;
    this.document.clearSelection();
    this.document.cursor = cloneCursor(c);
    this.changed('cursor');
  };
  /** 수식 위를 끌어서 구간을 고른다. 끝점은 시작점과 같은 줄 안에서만 찾는다. */
  M.select = function (start, end, fontSize) {
    if (Math.hypot(end.x - start.x, end.y - start.y) < 5) { this.placeCursor(end, fontSize); return; }
    if (!this.caretLocator) return;
    var anchor = this.caretLocator.cursor(start, this.document, fontSize, null);
    if (!anchor) return;
    var focus = this.caretLocator.cursor(end, this.document, fontSize, anchor.path);
    if (!focus) return;
    this.document.setSelection(anchor, focus);
    this.changed('cursor');
  };

  M.canUndo = function () { return this.undoStack.length > 0; };
  M.pushUndo = function () {
    this.undoStack.push(this.document.clone());
    if (this.undoStack.length > 60) this.undoStack.shift();
  };
  M.undo = function () {
    var prev = this.undoStack.pop();
    if (!prev) return;
    this.document = prev;
    this.haptic();
    this.changed();
  };
  M.replace = function (doc) {
    this.pushUndo();
    this.document = doc;
    this.changed();
  };
  /** 진동. 안드로이드 브라우저만 지원한다 (iOS Safari 에는 Vibration API 가 없다). */
  M.haptic = function () {
    if (!this.settings.hapticFeedback) return;
    try { if (g.navigator && g.navigator.vibrate) g.navigator.vibrate(8); } catch (e) { /* 무시 */ }
  };

  // ───────────────────────────── 내보내기 ─────────────────────────────

  g.LK = {
    DATA: DATA, Templates: Templates, Catalog: Catalog, Delimiters: Delimiters,
    MathDocument: MathDocument, serialize: serialize, substitute: substitute, rewriteForDisplay: rewriteForDisplay,
    Importer: Importer, Search: Search, KeyCode: KeyCode, Physical: Physical, Router: Router,
    Slots: Slots, Settings: Settings, memoryStore: memoryStore, EditorModel: EditorModel,
    pathEq: pathEq, cursorEq: cursorEq, cloneCursor: cloneCursor, CARET_COLOR: CARET_COLOR
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.LK;
})(typeof globalThis !== 'undefined' ? globalThis : this);
