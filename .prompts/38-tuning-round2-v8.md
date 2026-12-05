# Codex 指示書 38 — チューニングラウンド2 (Issue #12、品質ループ第7回)

あなたはこのリポジトリの実装者です。`SCHEMA.md` の v8 節は親側で更新済みです。
本指示は **数値の転記と再計測だけ** です。

変更してよいファイル: `js/data.js`、`tests/data-baseline-v7.json`（再生成）。
それ以外は変更しない。git commit / push はしない。

## 変更（data.js — SCHEMA の更新済みの値に合わせる）
1. difficulty.hpPoints の尾: 240 → 3.15、270 → 3.60、300 → 4.05。他は不変。
2. growth.xpStart: 5 → 4。

## 再生成と検証
1. tests/data-baseline-v7.json を再生成する（従来規則）。
2. `node tests/regression.mjs --simulation` が全 PASS すること。
3. `node tools/play-bot.mjs --runs 30 --out .logs/instruments-playbot-v8-tune2.json`
   を実行し、サマリを報告すること。
