# 68 — v11 テレメトリ調整（フィールド層のみ）

作業場所: このワークツリー（hz-i10-integ）。コミットはしない（差分のみ）。

## 背景（実測）
統合ビルドの play-bot（normal / 0メタ / 30ラン）で 2.1.0 帯を2点で割った:
- クリア率 100%（帯 68–92%）
- Lv10 到達 86.9s（帯 112–150s）
原因はフィールド追加分のジェム収入（噴出口）と窯の敵一掃で成長が加速したこと。**敵・武器の数値は変更禁止**。フィールド層（ギミック定数）のみで帯へ戻す。

## 変更（PLAN/SCHEMA を先に直すこと）
1. PLAN.md の v11 節に「調整記録」として1行ずつ追記：噴出口 gemCount 14→8・period 34→44s（stagger は period/3 を維持し 11→15s に再計算される形でよい）、窯 enemyDamage 150→110。理由： テレメトリ帯復帰のためフィールド層のみ調整。
2. SCHEMA.md の v11 節の該当数値を同じ値に更新。
3. js/data.js の DATA.field を同値に更新（kilns[].enemyDamage、vents[].gemCount / periodSeconds / staggerSeconds）。
4. tests/regression.mjs： 噴出ジェム数の期待値が 14 固定なら DATA 参照（DATA.field.vents[0].gemCount）に直す。窯ダメージの期待値が 150 固定なら DATA 参照に直す。
5. js/selftest.js に同種の固定値があれば DATA 参照に直す。
6. .logs/i10-tuning.md に変更理由と対象値を1〜2行で記録。

## 検証
- `node --check` 対象ファイル、`node tests/regression.mjs --simulation` 全 PASS。
- 他の定数（敵・武器・プレイヤー基礎値）には一切触れないこと。git diff で確認できる状態にする。

## 実施結果

- フィールド層だけに絞る指示は、変更前後の `DATA` の比較で指定4値のみが変わったことを確認できた。
- 例示された参照先は現行構造と異なるため、挙動テストでは既存の `DATA.field.kilnGimmick` と `DATA.field.ventGimmick` を参照した。SCHEMA との照合用スナップショットには新しい規定値を記載した。
- 指定値での play-bot（normal / 0メタ / 30ラン）はクリア率 90%（27/30）で目標帯に復帰。Lv10 到達中央値は 109.65秒で、目標帯の下限 112秒まで 2.35秒だった。
- Chromium の `?demo` は通過。`?selftest` 単独実行は 300秒でクリアし、不変条件は 109/109 PASS。全体回帰の固定期待値 107 件とは差があり、キー入力後の移動・カメラの検査も再実行で失敗した。
