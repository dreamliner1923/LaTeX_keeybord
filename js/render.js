/*
 * 렌더링 — MathJax(SVG) 로 수식을 그리고, 키 표면을 캐시하고, 누른 자리 → 커서 자리를 찾고,
 * 수식을 PNG 로 굽는다. (원본: MathView · KeyFaceCache · MathCaretLocator · MathImageRenderer)
 *
 * 원본은 SwiftMath 1.7.3 이 모르는 명령(\iint, \overrightarrow, \operatorname …)을 화면용으로
 * 바꿔 그렸지만 MathJax 는 그 명령들을 직접 알기 때문에 치환이 필요 없다.
 */
(function (g) {
  'use strict';
  var LK = g.LK || require('./core.js');

  /** 원본과 같은 한도: 자리가 이보다 많으면 맨 바깥 줄만 잰다 (자리마다 한 번씩 그리기 때문). */
  var MAX_CARET_CANDIDATES = 48;

  /**
   * 붙여 넣은 LaTeX 의 \href{javascript:…} 가 누르면 실행되는 링크가 되지 않게 한다.
   * 글꼴 참조(`#MJX-…`)와 http(s) 링크만 남기고, 나머지 href · 이벤트 속성은 지운다.
   * (MathJax 의 ui/safe 확장은 tex2svg 경로의 출력에는 적용되지 않아 직접 거른다 — 2026-12 실측.)
   */
  function sanitize(markup) {
    return markup
      .replace(/\s(?:xlink:)?href\s*=\s*"(?!#|https?:\/\/)[^"]*"/gi, '')
      .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '');
  }

  function Renderer(MathJax) {
    this.MJ = MathJax;
    this.adaptor = MathJax.startup.adaptor;
    this.faceCache = new Map();
    this.caretCache = { key: null, spots: null };
  }
  var R = Renderer.prototype;

  /** MathJax 컨테이너(mjx-container). 문법 오류면 null. */
  R.container = function (latex, display) {
    var node;
    try {
      this.MJ.texReset && this.MJ.texReset();
      node = this.MJ.tex2svg(LK.rewriteForDisplay(latex), { display: display !== false });
    } catch (e) { return null; }
    var html = this.adaptor.outerHTML(node);
    if (html.indexOf('data-mml-node="merror"') >= 0 || html.indexOf('<merror') >= 0) return null;
    return node;
  };

  /** 문법 검사 (LaTeX 읽어 들이기에 쓴다). */
  R.isValid = function (latex) { return this.container(latex, true) !== null; };

  /** SVG 마크업 문자열. 문법 오류면 null. */
  R.svgMarkup = function (latex, display) {
    var node = this.container(latex, display);
    if (!node) return null;
    var svg = this.adaptor.firstChild(node);
    return svg ? sanitize(this.adaptor.outerHTML(svg)) : null;
  };

  /** 키 표면 — 같은 LaTeX 은 한 번만 조판한다 (원본 KeyFaceCache). */
  R.face = function (latex) {
    if (this.faceCache.has(latex)) return this.faceCache.get(latex);
    var markup = this.svgMarkup(latex, false) || this.svgMarkup('\\text{' + latex.replace(/[{}\\]/g, '') + '}', false) || '';
    this.faceCache.set(latex, markup);
    return markup;
  };

  // ───────────────────────────── 브라우저 전용 ─────────────────────────────

  /** 수식을 el 안에 그린다 (블록 수식). 실패하면 원문을 글자로 보여 준다. */
  R.renderInto = function (el, latex, display) {
    var markup = this.svgMarkup(latex, display);
    if (markup) { el.innerHTML = markup; return true; }
    el.textContent = latex;
    return false;
  };

  /**
   * 누른 자리 → 커서 자리. 원본처럼 '후보 자리마다 커서를 둔 그림'을 그려 커서 위치를 잰다.
   * 원본은 파란 픽셀을 찾았지만, 여기선 커서에 \cssId 를 달아 SVG 좌표를 직접 읽는다.
   * 한 번 재면 문서가 바뀔 때까지 캐시한다.
   */
  R.caretSpots = function (doc, fontSize) {
    var key = JSON.stringify(doc.root) + '|' + fontSize;
    if (this.caretCache.key === key) return this.caretCache.spots;
    var all = doc.allPositions();
    var candidates = all.length > MAX_CARET_CANDIDATES
      ? all.filter(function (p) { return p.path.length === 0; }) : all;

    var host = document.createElement('div');
    host.className = 'lk-measure';
    host.style.fontSize = fontSize + 'px';
    document.body.appendChild(host);
    var self = this, boxes = [];
    candidates.forEach(function (c) {
      var probe = doc.clone();
      probe.anchor = null;
      probe.cursor = LK.cloneCursor(c);
      var box = document.createElement('div');
      box.className = 'lk-measure-item';
      var markup = self.svgMarkup(probe.displayLaTeX({ caretId: 'lk-probe' }), true);
      box.innerHTML = markup || '';
      host.appendChild(box);
      boxes.push(box);
    });
    var spots = [];
    boxes.forEach(function (box, i) {
      var svg = box.querySelector('svg');
      var caret = box.querySelector('#lk-probe');
      if (!svg || !caret) return;
      var o = Renderer.origin(svg), r = caret.getBoundingClientRect();
      spots.push({ cursor: candidates[i], x: r.left + r.width / 2 - o.x, y: r.top + r.height / 2 - o.y });
    });
    host.remove();
    this.caretCache = { key: key, spots: spots };
    return spots;
  };

  /**
   * 수식 좌표의 원점 = SVG 왼쪽 끝 · 기준선(baseline). 화면 좌표(px).
   * SVG 의 위쪽 끝은 기준으로 쓰지 않는다 — 커서가 분자·첨자로 옮겨 가면 SVG 높이가 바뀌고,
   * 세로 가운데 정렬이라 위쪽 끝이 움직여서 '누른 점'이 끌린 것처럼 보인다.
   * MathJax SVG 의 viewBox 에서 y=0 이 기준선이다.
   */
  Renderer.origin = function (svg) {
    var rect = svg.getBoundingClientRect();
    var vb = (svg.getAttribute('viewBox') || '0 0 1 1').split(/[\s,]+/).map(Number);
    var scale = vb[3] ? rect.height / vb[3] : 0;
    return { x: rect.left, y: rect.top + (-vb[1]) * scale };
  };

  /** point 는 Renderer.origin 기준 좌표(px). restrictPath 가 있으면 그 줄 안에서만. */
  R.cursorNear = function (point, doc, fontSize, restrictPath) {
    var spots = this.caretSpots(doc, fontSize), best = null, bestD = Infinity;
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i];
      if (restrictPath && !LK.pathEq(s.cursor.path, restrictPath)) continue;
      var d = Math.hypot(s.x - point.x, (s.y - point.y) * 1.4);   // 세로 차이를 조금 더 무겁게
      if (d < bestD) { bestD = d; best = s.cursor; }
    }
    return best;
  };

  /**
   * 수식 → PNG Blob. 글자 크기 × 배율로 구워 확대해도 깨지지 않게 한다.
   * opts: {fontSize, scale=3, padding=12, background:'transparent'|'white'|'black', textColor:'automatic'|'black'|'white'}
   */
  R.pngBlob = function (latex, opts) {
    var self = this;
    opts = Object.assign({ fontSize: 40, scale: 3, padding: 12, background: 'transparent', textColor: 'automatic' }, opts || {});
    return new Promise(function (resolve, reject) {
      var markup = self.svgMarkup(latex, true);
      if (!markup) { reject(new Error('수식을 해석하지 못했습니다')); return; }
      var doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
      var svg = doc.documentElement;
      var vb = (svg.getAttribute('viewBox') || '0 0 1000 1000').split(/[\s,]+/).map(Number);
      // MathJax SVG 의 viewBox 단위는 1em = 1000.
      var w = vb[2] / 1000 * opts.fontSize, h = vb[3] / 1000 * opts.fontSize;
      var color = opts.textColor === 'black' ? '#000000' : opts.textColor === 'white' ? '#ffffff'
        : (opts.background === 'black' ? '#ffffff' : '#000000');
      svg.setAttribute('width', String(w * opts.scale));
      svg.setAttribute('height', String(h * opts.scale));
      svg.setAttribute('color', color);
      svg.setAttribute('style', 'color:' + color);
      if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      var text = new XMLSerializer().serializeToString(svg);
      var img = new Image();
      img.onload = function () {
        var pad = opts.padding * opts.scale;
        var canvas = document.createElement('canvas');
        canvas.width = Math.ceil(w * opts.scale + pad * 2);
        canvas.height = Math.ceil(h * opts.scale + pad * 2);
        var ctx = canvas.getContext('2d');
        if (opts.background !== 'transparent') {
          ctx.fillStyle = opts.background === 'black' ? '#000000' : '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, pad, pad, w * opts.scale, h * opts.scale);
        canvas.toBlob(function (blob) { blob ? resolve(blob) : reject(new Error('이미지를 만들지 못했습니다')); }, 'image/png');
      };
      img.onerror = function () { reject(new Error('이미지를 만들지 못했습니다')); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    });
  };

  LK.Renderer = Renderer;
  LK.MAX_CARET_CANDIDATES = MAX_CARET_CANDIDATES;
  if (typeof module !== 'undefined' && module.exports) module.exports = Renderer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
