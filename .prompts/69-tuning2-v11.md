# 69 — v11 微調整2 + 回帰の件数追随

作業場所: このワークツリー（hz-i10-integ）。コミットはしない。

## 1. テレメトリ微調整（フィールド層のみ、敵・武器は変更禁止）
調整1回目後の play-bot（normal/0メタ/30ラン）: クリア率 90%（帯 68–92% ✓）だが Lv10 到達中央値 109.65s が帯下限 112s に 2.35s 不足。噴出口の収入をもう少しだけ絞る。
- js/data.js: DATA.field.ventGimmick の period 44→48、offsetPerIndex 15→16（gemCount 8 は不変）。
- SCHEMA.md v11 節の該当数値を同値に更新。
- PLAN.md v11 の調整記録に2行目を追記（理由： Lv10 中央値を帯内へ）。
- tests/regression.mjs の v11 スキーマスナップショット（ventGimmick の deepEqual）を同値に更新。
- .logs/i10-tuning.md に追記。

## 2. 回帰の selftest 件数追随
実ブラウザ回帰で唯一の失敗が件数の固定値ずれ（期待107 / 実際109、selftest 自体は 109/109 PASS で完走）。
- tests/regression.mjs の `assert.equal(s.selftest.length,107)` と `/107\/107 PASS/` を 109 に更新する。件数チェック自体は残すこと（削除しない）。

## 検証
- `node --check` 対象ファイル、`node tests/regression.mjs --simulation` 全 PASS。
- `node tools/play-bot.mjs --profile zero --mode normal --runs 30` を実行し、クリア率と Lv10 中央値を報告する。
- git diff が上記ファイルのみであること。
