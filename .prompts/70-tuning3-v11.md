# 70 — v11 微調整3（フィールド層のみ、敵・武器・パッシブ数値は変更禁止）

作業場所: このワークツリー（hz-i10-integ）。コミットはしない。

## 背景（play-bot 通常・0メタ・30ラン、シード固定、現行値=噴出口48秒/窯110）
- クリア率 96.67%（帯 68〜92% ✗）、Lv10到達中央値 110.59s（帯 112〜150s ✗、1.41s不足）
- 他は全て帯内: 死亡中央値 290.7s / 240秒敵数 75.5 / ボス撃破率 80% / 撃破時間 43.7s / 初進化 193.3s
- 噴出口の小幅カット（44→48）では Lv10 が +0.94s しか動かず、クリア率はシード感度で逆に上がった。今回は窯の対敵ダメージ（無料キル源）も含めて一段大きく絞る。

## 変更（js/data.js の field 定数のみ）
- 噴出口 ventGimmick: period 48→56（offsetPerIndex 16 は不変、gemCount 8 は不変）
- 窯 kilnGimmick: 対敵基礎ダメージ 110→85（プレイヤーへのダメージ・予告時間・周期は不変）

## 同期する記録・テスト
- SCHEMA.md v11 節の該当数値を同値に更新。
- PLAN.md v11「調整記録」に3回目の行を追記（理由: クリア率とLv10の同時帯外、窯の無料キルと噴出口収入を一段絞る）。
- tests/regression.mjs の v11 スキーマスナップショット（ventGimmick / kiln 定数の deepEqual 等）を同値に更新。
- .logs/i10-tuning.md に追記。

## 検証
- `node --check` 対象ファイル、`node tests/regression.mjs --simulation` 全 PASS。
- `node tools/play-bot.mjs --profile zero --mode normal --runs 30` を実行し、T0 全項目（クリア率/死亡中央値/240秒敵数/ボス撃破率/撃破時間/Lv10/初進化）と星屑中央値 M'' を報告する。
- git diff が上記ファイルのみであること。
