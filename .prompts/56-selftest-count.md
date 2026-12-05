# Codex 指示書 56 — 回帰テストの selftest 期待件数を実数に合わせる (Issue #13)

変更してよいファイルは `tests/regression.mjs` のみ。他は変更しない。
git commit / push はしない。

## 内容
ラン55で js/selftest.js の検証が2件増え、ブラウザ selftest の合格件数が
75 → 77 になった。tests/regression.mjs 内で selftest の期待件数を
ハードコードしている箇所（77 !== 75 で落ちている assert）を 77 に更新する。
アサーションの意味は変えない（件数の追随のみ）。

## 完了報告
- 変更箇所を1行で。
