# Codex 指示書 42 — 描画の密度LOD (Issue #12、品質ループ第7回)

あなたはこのリポジトリの実装者です。`PLAN.md` v8「性能予算」と
`SCHEMA.md` の v8 節が正本です。変更してよいのは `js/scenes/WorldView.js` と
`js/data.js`（presentation に LOD 閾値を追加する場合のみ）と
`tests/regression.mjs`（LOD の回帰項目を追加する場合のみ）。
git commit / push はしない。**sim (simulation.js) は変更しない。**

## 計測済みの事実（親側で切り分け済み）
- perf-profile 最大密度（ダミー150+ボス、CPU 4倍）: p95 133.3ms。
  予算は代表シナリオ p95 (83.4ms) ×1.35 = 112.6ms。
- アニメーション ON/OFF の A/B では p95 不変。sim 単体は p95 1.9ms。
  → ボトルネックは描画量。特に敵ごとの影（Graphics の楕円フィル再描画）と
  敵ごとの回転・拡縮つき描画が疑わしい。

## 実装: 密度LOD
- 生存敵数が閾値（目安 100、data.js の presentation に lodThreshold として
  定義）を超えたら、WorldView は次の間引きを有効にする:
  1. 敵の影楕円を描かない。
  2. 敵スプライトの回転（angle）とボブ拡縮をやめ、軸平行・等倍で描く
     （歩行アニメ自体は維持してよい — コスト要因ではないため）。
  3. キルバーストのパーティクルを visual.reduced と同等に抑制する。
- 閾値以下では従来の描画に完全に戻ること（見た目の通常時は不変）。
- ダミー・ボス・中ボスにも同じ規則を適用してよいが、ボス級の影は
  残してもよい（数が少ないため）。判断は報告に書くこと。

## 検証
- `node tests/regression.mjs --simulation` 全 PASS。
- LOD の発動/解除が敵数で切り替わることを確認する回帰項目を
  追加できるなら追加し、結果を報告する。実ブラウザの perf 実測は
  親側で行う。
