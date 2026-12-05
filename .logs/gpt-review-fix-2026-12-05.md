# GPT 独立レビュー (Issue #5 修正差分) — 2026-12-05, gpt-6.2-sol, 4,556 tokens

対象: 04 修正の git diff + setupInput / showError / startGame frame 周辺コード。
（レビュアーには根本原因・承認済みスコープ・対象外範囲を明示して渡した）

## 評決（要約）
修正は報告された例外とループ永久停止に対処している。ただしキャプチャなし
フォールバックが不完全、との指摘 1 件 (Major)。

## 指摘と照合結果
- **Major (実在 → Codex へ差し戻し済み)**: キャプチャ失敗時、マウスドラッグを
  キャンバス外で離すと pointerup が canvas に届かず `pointer` が残留し、
  次回 pointerdown が拒否され、残留ドラッグベクトルがキーボード移動に優先し続ける。
  - 照合: 実コードで正しい。タッチは暗黙キャプチャで pointerup が届くため対象外だが、
    マウス経路では実在。→ .prompts/05 で window の pointerup/pointercancel
    フォールバック（ID 一致時に pointer をクリア、place は呼ばない）を追加。
    実ブラウザの stale-pointer プローブで修正を確認（解放後に移動停止・次の
    pointerdown 受理・エラーなし）。
- **(b) demo ループのバナー停止**: レビュアーは抜粋外で未確認とした。
  美咲が実ファイルで照合: demo の frame は #error を一切参照しておらず
  （grep で確認できるのは showError 定義と game 側のみ）、同型の停止条件は存在しない。
  → バンドル不足由来であり欠陥ではない。
- **(c) selftest 中の frame 例外**: catch で loopFailed を立て showError が
  「エラーあり：…」を書く — 正常とレビュアーも判定。実ブラウザでも従来どおり動作。
- **(d) updateUI の `byId("error").hidden` 条件**: エラーを隠すのではなく、
  バナー表示中に「エラーなし」で上書きするのを防ぐもの — 正常と判定。
- バンドル不足由来の欠陥指摘: 上記 (b) の未確認 1 件のみ（実ファイルで否定済み）。
