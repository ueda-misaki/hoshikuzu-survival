# Codex 指示書 92 — HP小数バグ修正 (Issue #19、品質ループ第13回・P0)

あなたはこのリポジトリの実装者です。リポジトリ root の `PLAN.md` の **v14 節**
（特に「0. HP 小数バグ」）と `SCHEMA.md` の **「アニメーション/演出 (v14)」** 冒頭
（HP 表示の正本）を読んでから始めてください。**コミットしないこと。**

作業ディレクトリはこの worktree (hz-i13-bug) です。

## 所有ファイル（これ以外は変更禁止）
- `js/simulation.js`（表示ヘルパーの追加と export のみ。数式は一切変えない）
- `js/scenes/UIScene.js`（HP 数値描画の経由化のみ）

**凍結**: `js/data.js`, `js/selftest.js`, `js/save.js`, `js/audio.js`, 他の scenes,
`tests/`, `tools/`。特に simulation.js の `applyArmor` / `hurtPlayer` /
`collectHeals` / 復活処理の**数式・数値は1文字も変えない**こと。

## 根本原因（確定済み — 再調査不要）
- `applyArmor` が `damage × mods.armorMul × passives.armor.per^Lv` を返すため
  被ダメージが小数になり、`player.hp` が小数化する。復活 `maxHp × per` も同様。
- UIScene の HP テキストが `player.hp` を無加工で文字列化していたため画面に出た。

## 実装内容
1. `js/simulation.js` に表示専用ヘルパーを追加し、`Hoshikuzu` の export に加える:
   - `playerHpDisplay(world)` → `Math.ceil(world.player.hp)`（hp<=0 のときは 0）
   - `playerMaxHpDisplay(world)` → `Math.round(world.player.maxHp)`
     （maxHp は設計上常に整数。round は防御）
   - この2関数以外、simulation.js の既存コードは変更しないこと。
2. `js/scenes/UIScene.js` で、プレイヤー可視の HP 数値描画を全て上記ヘルパー
   経由に変える:
   - HP テキスト（現 `` `HP ${player.hp}/${player.maxHp}` ``）→ ヘルパー使用。
   - ビルド詳細パネル等に HP/maxHp の数値表示があれば同様に経由させる
     （grep で `player.hp` / `player.maxHp` の描画箇所を全て洗うこと）。
   - HP バーの**比率**計算（displayHp の lerp 追従）は従来通り float でよい
     （バーは数値表示ではない）。ゴーストバーは本回の対象外（指示書94）。
3. 報告: 変更した描画箇所の一覧と、simulation.js の diff が「ヘルパー追加＋
   export 追加」のみであることを diff で示すこと。

## 受け入れ条件
- `?selftest` が従来通り全 PASS（この worktree 単体で確認できる範囲）。
- HP テキストが常に `HP <整数>/<整数>` 形式になる。
- 数式変更ゼロ。
