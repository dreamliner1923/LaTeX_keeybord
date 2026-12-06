/* 테스트 공용 — node 에서 MathJax 를 브라우저와 같은 설정으로 띄운다. */
'use strict';
const LK = require('../js/core.js');
require('../js/render.js');

let ready = null;
function mathjax() {
  if (!ready) {
    ready = require('mathjax').init({
      loader: { load: ['input/tex-full', 'output/svg'] },
      tex: { packages: { '[-]': ['noerrors', 'noundefined'] } },
      svg: { fontCache: 'local' }
    }).then((MathJax) => {
      const renderer = new LK.Renderer(MathJax);
      LK.Importer.validate = (latex) => renderer.isValid(latex);
      return renderer;
    });
  }
  return ready;
}

/** 공백을 뺀 비교용 문자열. */
const strip = (s) => s.replace(/ /g, '');

/** `a + b` 세 조각. */
function sample() {
  const d = new LK.MathDocument();
  d.insertAtom('a'); d.insertAtom('+'); d.insertAtom('b');
  return d;
}
const C = (offset, path = []) => ({ path, offset });

module.exports = { LK, mathjax, strip, sample, C };
