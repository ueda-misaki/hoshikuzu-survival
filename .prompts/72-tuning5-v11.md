# 72 — v11 微調整5（フィールド層のみ、敵・武器・パッシブ数値は変更禁止）

作業場所: このワークツリー（hz-i10-integ）。コミットはしない。

## 背景（play-bot 通常・0メタ・30ラン、シード固定）
- 調整4（噴出口64秒/窯55）: クリア率 93.33%（帯 68〜92% ✗・1ラン差）、ボス撃破率 56.67%（帯 64〜90% ✗）、他は全て帯内、M''=1,479 で経済帯も帯内。
- 窯ダメージ 85→55 のカットがボス撃破率を大きく下げた（窯がボス戦の実質的な支援火力だった）。窯は 85 に戻し、噴出口64秒の収入カットだけでクリア率の収まりを見る。

## 変更（js/data.js の field 定数のみ）
- 窯 kilnGimmick: enemyBaseDamage 55→85（噴出口 period 64・その他は不変）

## 同期する記録・テスト
- SCHEMA.md v11 節の該当数値を同値に更新。
- PLAN.md v11「調整記録」に5回目の行を追記。
- tests/regression.mjs の v11 スキーマスナップショットを同値に更新。
- .logs/i10-tuning.md に追記。

## 検証
- `node --check` 対象ファイル、`node tests/regression.mjs --simulation` 全 PASS。
- `node tools/play-bot.mjs --profile zero --mode normal --runs 30` を実行し、T0 全項目と星屑中央値 M'' を報告する。
- git diff が上記ファイルのみであること。
