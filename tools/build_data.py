#!/usr/bin/env python3
"""tools/catalog.json -> js/data.js

catalog.json 은 원본 Swift 앱(LaTeXCore)의 SymbolCatalog · MathTemplates · PhysicalLayout ·
KeyboardLayout.standard 를 그대로 덤프한 것이다. 웹판은 이 표를 손으로 옮기지 않고 여기서 만든다.
"""
import json, pathlib
here = pathlib.Path(__file__).resolve().parent
data = json.loads((here / "catalog.json").read_text(encoding="utf-8"))
body = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
out = ("/* 자동 생성 — tools/build_data.py 로 다시 만든다. 손으로 고치지 말 것. */\n"
       "(function (g) {\n  var d = " + body + ";\n"
       "  if (typeof module !== 'undefined' && module.exports) module.exports = d; else g.LK_DATA = d;\n"
       "})(typeof globalThis !== 'undefined' ? globalThis : this);\n")
(here.parent / "js" / "data.js").write_text(out, encoding="utf-8")
print("js/data.js", len(out), "bytes")
