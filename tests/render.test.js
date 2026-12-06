/* 카탈로그 전수 렌더 검사 (원본 SymbolRenderTests 대응). 실행: npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { LK, mathjax } = require('./helpers.js');

test('모든 키 표면이 MathJax 로 그려진다', async () => {
  const r = await mathjax();
  const bad = LK.Catalog.all
    .filter((k) => k.face.k === 'math')
    .filter((k) => !r.svgMarkup(k.face.v, false))
    .map((k) => k.id + ' ' + k.face.v);
  assert.deepEqual(bad, []);
});

test('모든 키를 넣은 화면용 · 출력용 LaTeX 이 그려진다', async () => {
  const r = await mathjax();
  const bad = [];
  for (const key of LK.Catalog.all) {
    if (key.ins.k !== 'atom' && key.ins.k !== 'template') continue;
    const d = new LK.MathDocument();
    d.insertAtom('x');
    if (key.ins.k === 'atom') d.insertAtom(key.ins.v); else d.insertTemplate(key.ins.v);
    if (!r.isValid(d.displayLaTeX())) bad.push('display ' + key.id + ': ' + d.displayLaTeX());
    if (!r.isValid(d.outputLaTeX())) bad.push('output ' + key.id + ': ' + d.outputLaTeX());
  }
  assert.deepEqual(bad, []);
});

test('기본 배열의 모든 키 id 가 카탈로그에 있다', () => {
  for (const slot of LK.Slots.all) {
    const l = LK.Slots.standard(slot);
    for (const id of l.functionRow.concat(...l.pages.map((p) => p.rows.flat())).concat(l.pages.map((p) => p.iconKeyID))) {
      if (id) assert.ok(LK.Catalog.key(id), slot + ': ' + id);
    }
  }
});

test('커서 막대 · 빈칸 표시가 들어간 식도 그려진다', async () => {
  const r = await mathjax();
  const d = new LK.MathDocument();
  d.insertTemplate('frac'); d.insertTemplate('sup');
  assert.ok(r.isValid(d.displayLaTeX()), d.displayLaTeX());
  assert.ok(r.isValid(d.displayLaTeX({ caretId: 'lk-probe' })));
  assert.ok(r.svgMarkup(d.displayLaTeX({ caretId: 'lk-probe' }), true).includes('id="lk-probe"'));
});
