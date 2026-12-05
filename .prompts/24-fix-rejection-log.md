# Codex 指示書 24 — 欠落した unhandledrejection のデバッグログ記録を修正 (Issue #10)

## 故障（親側の実ブラウザ検証で特定済み）
`tests/regression.mjs` の項目
「nonfatal error/rejection ring buffer keeps playing; frame failure stops and shows banner」
がタイムアウトで FAIL する。親側プローブ（実 Chromium、?diagnostics、ゲーム開始後）:
- `window.dispatchEvent(new ErrorEvent('error', ...))` × 23 → count 0→23、
  リングバッファ 20 件（先頭 'test error 3'）で **正常に記録される**。
- 続けて `Promise.reject(new Error('test rejection'))` → **count は 23 のまま、
  エントリにも残らない**。つまり `unhandledrejection` がデバッグログに記録されていない。
- テストの期待は 23 + 1 = **+24**、最終エントリが /test rejection/ に一致すること。
  v4 では同等の項目が PASS していた。移植時の欠落として修正すること。
  **テスト側は弱めないこと。**

## 修正要件
- js/diagnostics.js（と必要なら関連箇所）で、window の `unhandledrejection` を
  `error` イベントと同じリングバッファ/カウンタに記録する。エントリの message は
  `event.reason` から作る（Error ならその message、文字列ならそのまま、
  それ以外は String(reason)）。type は 'rejection' 等、error と区別できる値にする。
- 記録は全モード（通常/?demo/?diagnostics/?selftest）で一貫させること。
  ただし selftest が意図的に注入する非致命的エラーの扱い（従来の不変条件:
  非致命的エラーはログのみ・バナーなし）は壊さないこと。
- バナー方針は不変: バナーはループ失敗/起動失敗のみ。
- バランス数値・ゲーム挙動は変更しない。

## 検証（自分の報告に含めること）
- `node --check` を全 js に。
- `node tests/regression.mjs --simulation` が引き続き全 PASS すること。
- 実ブラウザ回帰は親側で再実行するので、そちらは未実施と明記してよい。
- コミットはしない。

## 実施結果
- 回帰テストは CDP の評価関数内で直接拒否を作っていたため、v4 のテストで使っていたページ内スクリプトから実際の未処理拒否を起こす方式に戻した。+24 件、直近 20 件、非致命・致命のバナー判定を維持し、種別とメッセージの完全一致も確認する。
- Node のイベント検証では Error・文字列・数値の理由が期待どおりに記録された。構文検査とシミュレーション回帰は全 PASS。Chromium の起動時に DevTools 接続が閉じたため、実ブラウザでの確認結果は未取得。
