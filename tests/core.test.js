/* 원본 Swift 테스트(SelectionTests · LaTeXImporterTests · SymbolSearchAndEditTests ·
 * PhysicalLayoutTests 일부)를 옮긴 것. 실행: npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { LK, mathjax, strip, sample, C } = require('./helpers.js');

const range = (d) => { const r = d.selectedRange(); return r ? [r.lo, r.hi] : null; };

test.before(async () => { await mathjax(); });

// ── 선택

test('고정 끝과 커서 사이가 선택 구간이다 (거꾸로 끌어도 같다)', () => {
  const d = sample();
  d.setSelection(C(0), C(2)); assert.deepEqual(range(d), [0, 2]);
  d.setSelection(C(2), C(0)); assert.deepEqual(range(d), [0, 2]);
});

test('길이가 0이면 선택이 아니다', () => {
  const d = sample(); d.setSelection(C(1), C(1));
  assert.equal(d.selectedRange(), null); assert.equal(d.hasSelection(), false);
});

test('줄이 다르면 선택되지 않는다', () => {
  const d = new LK.MathDocument();
  d.insertTemplate('frac'); d.insertAtom('a');
  assert.ok(d.cursor.path.length > 0);
  d.setSelection(LK.cloneCursor(d.cursor), C(1));
  assert.equal(d.selectedRange(), null);
});

test('Shift + 방향키는 같은 줄 안에서만 늘어난다', () => {
  const d = sample(); d.moveToEnd();
  d.extendSelection(-1); assert.deepEqual(range(d), [2, 3]);
  d.extendSelection(-1); assert.deepEqual(range(d), [1, 3]);
  d.extendSelection(-1); d.extendSelection(-1);
  assert.deepEqual(range(d), [0, 3]); assert.equal(d.cursor.offset, 0);
});

test('전체 선택 · 지우기 · 갈아 끼우기 · 이동하면 풀림', () => {
  let d = sample(); d.selectAll();
  assert.deepEqual(range(d), [0, 3]); assert.equal(strip(d.selectedLaTeX()), 'a+b');
  d = sample(); d.setSelection(C(1), C(3)); d.deleteSelection();
  assert.equal(strip(d.wrapped('none')), 'a'); assert.equal(d.cursor.offset, 1); assert.ok(!d.hasSelection());
  d = sample(); d.selectAll(); d.backspace(); assert.ok(d.isEmpty());
  d = sample(); d.setSelection(C(0), C(2)); d.insertAtom('x');
  assert.equal(strip(d.wrapped('none')), 'xb'); assert.ok(!d.hasSelection());
  d = sample(); d.selectAll(); d.moveLeft(); assert.ok(!d.hasSelection());
  d.selectAll(); d.jumpToNextSlot(); assert.ok(!d.hasSelection());
  d = sample(); d.setSelection(C(1), C(3)); assert.equal(strip(d.selectedLaTeX()), '+b');
});

test('선택 칠하기가 그려지고, 출력에는 섞이지 않는다', async () => {
  const r = await mathjax();
  const d = sample(); d.setSelection(C(0), C(2));
  const latex = d.displayLaTeX({ selectionColor: '#BFD2F7' });
  assert.ok(latex.includes('\\bbox[#BFD2F7]{'), latex);
  assert.ok(r.isValid(latex), latex);
  assert.ok(!d.displayLaTeX().includes('bbox'));
  assert.ok(!d.wrapped('none').includes('bbox'));
});

test('커서 막대는 어디에 있든 딱 한 번만 그려진다', async () => {
  const r = await mathjax();
  for (const [a, f] of [[0, 2], [1, 3], [0, 3]]) {
    const d = sample(); d.setSelection(C(a), C(f));
    const latex = d.displayLaTeX({ selectionColor: '#BFD2F7' });
    assert.equal(latex.split('\\color{#3B82F6}{|}').length - 1, 1, latex);
    assert.ok(r.isValid(latex));
  }
});

test('선택 구간은 기록(JSON)에 저장되지 않는다', () => {
  const d = sample(); d.selectAll();
  const back = LK.MathDocument.fromJSON(JSON.parse(JSON.stringify(d.toJSON())));
  assert.deepEqual(back.root, d.root); assert.ok(!back.hasSelection());
});

// ── 키 라우팅

const R = (code, mods = {}) => LK.Router.route(code, mods, 'main');
const K = LK.KeyCode;

test('⏎ 는 그림 복사, ⇧방향키는 선택, ⌘방향키는 처음·끝', () => {
  assert.deepEqual(R(K.ret), { k: 'action', v: 'copyImage' });
  assert.deepEqual(R(K.left, { shift: true }), { k: 'action', v: 'extendLeft' });
  assert.deepEqual(R(K.right, { shift: true }), { k: 'action', v: 'extendRight' });
  assert.deepEqual(R(K.left), { k: 'action', v: 'left' });
  assert.deepEqual(R(K.left, { command: true }), { k: 'action', v: 'home' });
  assert.deepEqual(R(K.right, { command: true }), { k: 'action', v: 'end' });
  assert.deepEqual(R(K.left, { command: true, shift: true }), { k: 'action', v: 'extendToStart' });
  assert.deepEqual(R(K.right, { command: true, shift: true }), { k: 'action', v: 'extendToEnd' });
});

test('그냥 친 ^ _ / ( | 는 구조, 닫는 괄호는 밖으로, ⌘·⌃ 조합은 건드리지 않는다', () => {
  assert.deepEqual(R(K.six, { shift: true }), { k: 'template', v: 'sup' });
  assert.deepEqual(R(K.minus, { shift: true }), { k: 'template', v: 'sub' });
  assert.deepEqual(R(K.slash), { k: 'template', v: 'frac' });
  assert.deepEqual(R(K.nine, { shift: true }), { k: 'template', v: 'paren' });
  assert.deepEqual(R(K.backslash, { shift: true }), { k: 'template', v: 'abs' });
  assert.deepEqual(R(K.zero, { shift: true }), { k: 'action', v: 'exitGroup' });
  assert.deepEqual(R(K.five, { shift: true }), { k: 'literal', v: '\\%' });
  assert.deepEqual(R(K.x), { k: 'literal', v: 'x' });
  assert.deepEqual(R(K.c, { command: true }), { k: 'pass' });
  assert.deepEqual(R(K.q, { control: true }), { k: 'pass' });
  assert.deepEqual(R(K.four, { shift: true }), { k: 'pass' });   // $
});

test('⌥ 숫자는 페이지, ⌥ 글쇠는 그 자리 기호, ⌥⇧ 는 큰 짝', () => {
  LK.Physical.pages.forEach((page, i) => {
    assert.deepEqual(LK.Router.route(K.numberRow[i], { option: true }, 'main'), { k: 'page', v: page.id });
    page.rows.flat().forEach((slot) => {
      assert.deepEqual(LK.Router.route(slot.code, { option: true }, page.id), { k: 'key', v: slot.key });
      if (slot.shift) assert.deepEqual(LK.Router.route(slot.code, { option: true, shift: true }, page.id), { k: 'key', v: slot.shift });
    });
  });
  assert.deepEqual(LK.Router.route(K.d, { option: true, shift: true }, 'greek'), { k: 'key', v: 'G.Delta' });
});

test('물리 배열의 모든 기호가 카탈로그에 있고, 한 페이지는 최대 33자리', () => {
  for (const page of LK.Physical.pages) {
    assert.ok(page.rows.flat().length <= 33);
    for (const s of page.rows.flat()) {
      assert.ok(LK.Catalog.key(s.key), s.key);
      if (s.shift) assert.ok(LK.Catalog.key(s.shift), s.shift);
    }
  }
  assert.equal(LK.Physical.shortcut('G.Delta'), '⌥4 ⌥⇧D');
});

test('KeyboardEvent.code → 키 코드 (한글 입력 중에도 자리 기준)', () => {
  assert.equal(K.fromDOM('KeyQ'), K.q);
  assert.equal(K.fromDOM('Digit0'), K.zero);
  assert.equal(K.fromDOM('BracketLeft'), K.leftBracket);
  assert.equal(K.fromDOM('ArrowUp'), K.up);
  assert.equal(K.fromDOM('F5'), null);
});

// ── 읽어 들이기

test('앱이 뱉은 LaTeX 을 다시 읽으면 그대로 나온다 (왕복)', () => {
  const samples = [
    '\\Phi_{E}=\\oint \\vec{E}\\cdot d\\vec{A}=\\frac{Q}{\\varepsilon_{0}}',
    '\\frac{1}{4\\pi\\varepsilon_{0}}\\frac{q}{r^{2}}',
    '\\int_{0}^{\\infty}e^{-x^{2}}dx=\\frac{\\sqrt{\\pi}}{2}',
    '\\nabla\\times\\vec{B}=\\mu_{0}\\vec{J}',
    '\\left(x+1\\right)\\left[y-2\\right]',
    '\\sqrt[3]{x}+\\left|y\\right|',
    '\\lim_{x \\to 0}\\frac{\\sin x}{x}=1',
  ];
  for (const s of samples) {
    const d = LK.Importer.document(s);
    assert.ok(d, '읽지 못함: ' + s);
    assert.equal(strip(d.wrapped('none')), strip(s));
  }
});

test('구조는 편집 가능한 빈칸 구조로 복원된다', () => {
  const id = (s, pick = 'first') => { const r = LK.Importer.document(s).root; return (pick === 'first' ? r[0] : r[r.length - 1]).id; };
  const d = LK.Importer.document('\\frac{a}{b}');
  assert.equal(d.root.length, 1); assert.equal(d.root[0].id, 'frac'); assert.equal(d.root[0].slots.length, 2);
  assert.equal(id('x_{i}^{2}', 'last'), 'subsup');
  assert.equal(id('x^{2}_{i}', 'last'), 'subsup');
  assert.equal(id('x^{2}', 'last'), 'sup');
  assert.equal(id('\\left(x\\right)'), 'paren');
  assert.equal(id('\\left|x\\right|'), 'abs');
  assert.equal(id('\\sqrt[3]{x}'), 'nthroot');
  assert.equal(id('\\vec{E}'), 'vec');
});

test('읽어 들인 구조의 빈칸에 이어 넣기 · 구분자 벗기기 · 빈 입력', () => {
  const d = LK.Importer.document('\\frac{a}{}');
  d.jumpToNextSlot(); d.insertAtom('b');
  assert.equal(strip(d.wrapped('none')), '\\frac{a}{b}');
  for (const s of ['$x+1$', '$$x+1$$', '\\(x+1\\)', '\\[x+1\\]', 'x+1']) assert.equal(LK.Importer.stripDelimiters(s), 'x+1');
  assert.ok(LK.Importer.document('').isEmpty());
  assert.ok(LK.Importer.document('   ').isEmpty());
});

test('정식 명령은 받고, 없는 명령은 거절한다', () => {
  assert.ok(LK.Importer.document('\\iint_{S}\\vec{E}\\cdot d\\vec{A}'));
  assert.ok(LK.Importer.document('\\overrightarrow{AB}'));
  assert.ok(LK.Importer.document('\\varnothing'));
  assert.equal(LK.Importer.document('\\notacommand'), null);
  assert.equal(LK.Importer.document('\\frac{1}{\\bogus}'), null);
});

test('인자가 덜 찬 식은 빈칸을 남긴 채 받는다', () => {
  const frac = LK.Importer.document('\\frac{1}');
  assert.equal(frac.root[0].id, 'frac'); assert.ok(frac.emptySlotPositions().length > 0);
  const sup = LK.Importer.document('x^');
  assert.equal(sup.root[sup.root.length - 1].id, 'sup'); assert.ok(sup.emptySlotPositions().length > 0);
});

test('행렬 같은 환경은 덩어리 하나로 들어온다', () => {
  const latex = '\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix}';
  const d = LK.Importer.document(latex);
  assert.equal(d.root.length, 1); assert.equal(d.root[0], latex);
});

// ── 검색 · 편집

test('세 글자만 쳐도 세타 — 대문자는 대문자, 백슬래시 허용, 한글 이름', () => {
  assert.equal(LK.Search.search('the')[0].id, 'g.theta');
  assert.equal(LK.Search.search('The')[0].id, 'G.Theta');
  assert.equal(LK.Search.search('\\the')[0].id, 'g.theta');
  assert.ok(LK.Search.search('세타').some((k) => k.id === 'g.theta'));
  assert.ok(LK.Search.search('frac').some((k) => k.ins.k === 'template' && k.ins.v === 'frac'));
  const ids = LK.Search.search('a', 200).map((k) => k.id);
  assert.ok(!ids.includes('l.a'));
  assert.ok(!ids.some((id) => id.startsWith('act.') || id.startsWith('page.')));
});

test('⌘← 는 분수 안에서도 수식 맨 앞으로, ⇧⌘→ 는 지금 칸 끝까지만', () => {
  const m = new LK.EditorModel('appRegular', new LK.Settings(LK.memoryStore()));
  m.apply({ k: 'literal', v: 'a' }); m.apply({ k: 'template', v: 'frac' }); m.apply({ k: 'literal', v: 'b' });
  assert.ok(m.document.cursor.path.length > 0);
  m.apply({ k: 'action', v: 'home' }); assert.deepEqual(m.document.cursor, C(0));
  m.apply({ k: 'action', v: 'end' }); assert.deepEqual(m.document.cursor, C(2));
  const d = sample(); d.cursor = C(1);
  d.extendSelectionToEdge(true); assert.deepEqual(range(d), [1, 3]);
  d.extendSelectionToEdge(false); assert.deepEqual(range(d), [0, 1]);
});

test('기록은 커서 자리에 끼워지고, 고른 구간은 갈아 끼운다', () => {
  const d = new LK.MathDocument(); d.insertAtom('a'); d.insertAtom('b'); d.cursor = C(1);
  d.insertContents(['x', 'y']);
  assert.deepEqual(d.root, ['a', 'x', 'y', 'b']); assert.equal(d.cursor.offset, 3);
  d.setSelection(C(0), C(1)); d.insertContents(['z']);
  assert.equal(d.root[0], 'z'); assert.equal(d.root.length, 4);
});

test('빈 구조 앞에서 지우면 구조째, 다음 빈칸 건너뛰기', () => {
  const d = new LK.MathDocument();
  d.insertTemplate('frac'); d.backspace();
  assert.ok(d.isEmpty());
  d.insertTemplate('frac'); d.insertAtom('1'); d.jumpToNextSlot();
  assert.deepEqual(d.cursor, C(0, [{ node: 0, slot: 1 }]));
});

test('되돌리기 60단계 · 설정 저장 · 배열 버전 리셋', () => {
  const store = LK.memoryStore();
  const s = new LK.Settings(store);
  const m = new LK.EditorModel('appCompact', s);
  for (let i = 0; i < 70; i++) m.press('n.1');
  assert.equal(m.undoStack.length, 60);
  s.set('delimiter', 'paren');
  s.remember(m.document);
  const again = new LK.Settings(store);
  assert.equal(again.delimiter, 'paren');
  assert.equal(again.history.length, 1);
  assert.equal(again.recentKeyIDs[0], 'n.1');
  // 옛 버전으로 저장된 배열은 바뀐 슬롯만 되돌린다.
  const old = LK.memoryStore();
  old.setItem('lk.layoutVersion', '2');
  const custom = { appCompact: { columns: 7, functionRow: [], pages: [] }, appRegular: { columns: 10, functionRow: [], pages: [] } };
  old.setItem('lk.layouts', JSON.stringify(custom));
  const migrated = new LK.Settings(old);
  assert.equal(migrated.layouts.appCompact.pages.length, 0);       // v2 이후 안 바뀜 → 유지
  assert.ok(migrated.layouts.appRegular.pages.length > 0);          // v3 에서 바뀜 → 기본값
});

test('n제곱근 지수 안의 선택 · 대괄호가 인자를 일찍 닫지 않는다', async () => {
  const r = await mathjax();
  const d = LK.Importer.document('\\sqrt[3]{x}');
  const ps = d.allPositions();
  for (const a of ps) for (const f of ps) {
    if (!LK.pathEq(a.path, f.path)) continue;
    d.setSelection(a, f);
    const l = d.displayLaTeX({ selectionColor: '#BFD2F7', caretId: 'c' });
    assert.ok(r.isValid(l), l);
  }
  const e = new LK.MathDocument();
  e.insertTemplate('nthroot'); e.insertTemplate('bracket'); e.insertAtom('n');
  assert.equal(strip(e.outputLaTeX()), '\\sqrt[{\\left[n\\right]}]{}');
  assert.ok(r.isValid(e.outputLaTeX()));
});

test('같은 이름 환경이 중첩돼도 바깥 \\end 까지 한 덩어리', () => {
  const latex = '\\begin{matrix}\\begin{matrix}a\\end{matrix} & b\\end{matrix}+c';
  const d = LK.Importer.document(latex);
  assert.ok(d, '읽지 못함');
  assert.equal(d.root[0], '\\begin{matrix}\\begin{matrix}a\\end{matrix} & b\\end{matrix}');
  assert.equal(d.root.length, 3);
});

test('위험한 링크(\\href{javascript:…})는 걸러지고 글꼴 참조는 남는다', async () => {
  const r = await mathjax();
  const svg = r.svgMarkup('\\href{javascript:alert(1)}{x}', true) || '';
  assert.ok(!/javascript:/i.test(svg), svg.slice(0, 300));
  assert.ok(/href="#MJX-/.test(r.svgMarkup('x^{2}', true)) || /<path/.test(r.svgMarkup('x^{2}', true)));
});
