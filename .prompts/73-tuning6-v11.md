# 73 — v11 微調整6（フィールド層のみ、敵・武器・パッシブ数値は変更禁止）

作業場所: このワークツリー（hz-i10-integ）。コミットはしない。

## 背景（play-bot 通常・0メタ・30ラン、シード固定）
- 調整3（噴出口56/窯85）: クリア率 96.67% のみ帯外、他6項目は全て帯内（ボス撃破率80%）。
- 調整4・5（噴出口64）: 収入減でボス撃破率が 56.67% / 50.00% と帯外に転落。ボス帯外の主因は噴出口64の収入減と特定した（窯ダメージ量ではない）。
- 方針: 噴出口は56に戻し、クリア率には PLAN v11 が第一の調整レバーとして定める「レイアウト密度」で対処する。中央の作業台が敵の収束を遅らせて生存を助けているため、中央レーンを開ける。

## 変更（js/data.js の field のみ）
- 噴出口 ventGimmick: period 64→56（offsetPerIndex 16・gemCount 8 は不変）
- 障害物レイアウト: table2（1580,1010）と table3（1010,1620）を削除する（table1/table4 の対角ペアは残す）。他の障害物・窯・噴出口の位置は不変。
- 窯 kilnGimmick は enemyBaseDamage 85 のまま不変。

## 同期する記録・テスト
- SCHEMA.md v11 節: 噴出口数値と障害物レイアウト（台は2台）を同値に更新。
- PLAN.md v11「調整記録」に6回目の行を追記（理由: ボス帯外の主因は収入減、クリア率はレイアウト密度で対処）。
- tests/regression.mjs の v11 スキーマスナップショット（障害物構成・ventGimmick）を同値に更新。
- .logs/i10-tuning.md に追記。

## 検証
- `node --check` 対象ファイル、`node tests/regression.mjs --simulation` 全 PASS。
- `node tools/play-bot.mjs --profile zero --mode normal --runs 30` を実行し、T0 全項目と星屑中央値 M'' を報告する。
- git diff が上記ファイルのみであること。
