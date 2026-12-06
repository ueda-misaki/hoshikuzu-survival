# 71 — v11 微調整4（フィールド層のみ、敵・武器・パッシブ数値は変更禁止）

作業場所: このワークツリー（hz-i10-integ）。コミットはしない。

## 背景（play-bot 通常・0メタ・30ラン、シード固定、現行値=噴出口56秒/窯85）
- クリア率 96.67%（帯 68〜92% ✗）のみ帯外。他は全て帯内（Lv10 114.92s は下限112に近く余裕が小さい）。
- 2.1.0 実測（クリア76.7% / Lv10 128.6s）と比べ、ギミック収入でビルドの立ち上がりが速く、窯の無料キルも生存を助けている。収入と窯キルをもう一段だけ絞る。Lv10 が 112 を割らないよう変化量は中程度に留める。

## 変更（js/data.js の field 定数のみ）
- 噴出口 ventGimmick: period 56→64（offsetPerIndex 16・gemCount 8 は不変）
- 窯 kilnGimmick: enemyBaseDamage 85→55（playerDamage 25・周期・予告は不変）

## 同期する記録・テスト
- SCHEMA.md v11 節の該当数値を同値に更新。
- PLAN.md v11「調整記録」に4回目の行を追記。
- tests/regression.mjs の v11 スキーマスナップショットを同値に更新。
- .logs/i10-tuning.md に追記。

## 検証
- `node --check` 対象ファイル、`node tests/regression.mjs --simulation` 全 PASS。
- `node tools/play-bot.mjs --profile zero --mode normal --runs 30` を実行し、T0 全項目と星屑中央値 M'' を報告する。
- git diff が上記ファイルのみであること。
