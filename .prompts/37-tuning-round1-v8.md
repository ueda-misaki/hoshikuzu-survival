# Codex 指示書 37 — チューニングラウンド1 (Issue #12、品質ループ第7回)

あなたはこのリポジトリの実装者です。`SCHEMA.md` の「エスカレーション曲線 (v8)」
は親側で更新済みです。本指示は **数値の転記と再計測だけ** です。

変更してよいファイル: `js/data.js`、`tests/data-baseline-v7.json`（再生成）。
それ以外は変更しない。git commit / push はしない。

## 変更（data.js — SCHEMA の更新済みの値に合わせる）
1. difficulty.spawnPoints の尾: 210 → 0.48、240 → 0.38、270 → 0.29、300 → 0.25。
   他の制御点と spawnMin は不変。
2. growth.focusWeights: {3: 3, 4: 4}。

## 再生成と検証
1. tests/data-baseline-v7.json を新しい data.js から再生成する
   （生成方法はランAで作った手順と同じ。presentation を除く従来規則）。
2. `node tests/regression.mjs --simulation` が全 PASS すること。
3. `node tools/play-bot.mjs --runs 30 --out .logs/instruments-playbot-v8-tune1.json`
   を実行し、サマリ（クリア率、敵数中央値 60/240/270、DPS、レベル、
   進化、ボス、中ボス）を報告すること。
