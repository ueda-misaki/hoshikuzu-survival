# Codex 指示書 64 — コアシステム実装 (Issue #15、品質ループ第10回・WS-CORE)

あなたはこのリポジトリの実装者です。まず `PLAN.md` の **v11 節**（特にファイル
所有マップとインターフェース契約）と `SCHEMA.md` の **「フィールド (v11)」
「アップグレード表示 (v11)」** の各節を全部読んでください。数値は SCHEMA が
正本です（食い違う場合は SCHEMA が勝ちます）。

変更してよいファイル: `js/data.js`, `js/simulation.js`, `js/selftest.js`,
`js/main.js`（診断フックへの公開追加のみ）, `tools/play-bot.mjs`
（スタック解消の追加のみ）。
それ以外のファイル（特に `js/scenes/*`, `js/save.js`, `js/audio.js`,
`tests/regression.mjs`, `tools/perf-profile.mjs`）は変更しないこと。
コミットしないこと。

## 実装内容

### 1. js/data.js — field 名前空間の追加
- SCHEMA「フィールド (v11)」の数値をそのまま転記する: `field.obstacles`
  （表の全22件。sign は w/h を持たず decorative: true）、`field.crate`
  （hp: 30, gems: 3, gemValue: 1, onigiriChance: 0.10）、
  `field.kilnGimmick`（period: 40, offsetPerIndex: 13, telegraph: 2.0,
  radius: 160, enemyBaseDamage: 150, playerDamage: 25, knockback: 260,
  crateDamage: 150）、`field.vents`（3件の id/x/y）、
  `field.ventGimmick`（period: 34, offsetPerIndex: 11, telegraph: 1.5,
  eruptDuration: 1.2, gemCount: 14, spreadRadius: 100）。
- 旧名前空間の値は1つも変えないこと。`field` は末尾に追加する。

### 2. js/simulation.js — フィールド状態と衝突
- ラン開始時に `world.field` を作る: `obstacles`（DATA の実体コピー。
  crate は hp と alive を持つ）、`kilns`（kiln の obstacle id →
  {phase, t}）、`vents`（vent id → {phase, t, spawned}）。
- ギミックの位相遷移（固定ステップで進行）:
  - 窯: 初回 idle の長さ = period + index×offsetPerIndex − telegraph、
    2回目以降の idle = period − telegraph。idle 終了 → telegraph
    （telegraph 秒）→ erupt（そのステップで効果適用）→ idle。
  - 噴出口: 初回 idle = period + index×offsetPerIndex − telegraph、
    以降は period − telegraph − eruptDuration。telegraph →
    erupt（eruptDuration 秒の間、gemCount 個を均等に分けてスポーン。
    着地点は中心から spreadRadius 以内に決定的乱数で散らす）→ idle。
- 衝突: 固体（kiln/table/sack）と alive な crate に対し、円×AABB の
  最小押し出し解決を行う関数を実装し、プレイヤーと地上の敵全て
  （ボス/中ボス/エリート含む）の移動後に適用する。カラス
  （enemies.crow）は適用しない。障害物は既存の空間グリッド
  （セル 96px）に静的に登録して候補を絞ること（全数走査しない）。
  敵のスポーン位置が障害物内部なら最も近い外側へ押し出してから開始する。
- 木箱へのダメージと遮蔽（SCHEMA の表が正本）:
  - marimba の音符・arare のミサイル: 固体に当たると消滅、crate に
    当たると crate にダメージして消滅（arare は進化時その場で爆風）。
  - laser: レイに沿って最も近い障害物で止める。crate が最初なら
    crate にダメージ。
  - sugar: 自機→敵の線分が固体/alive crate を横切る敵には当てない。
    扇＋範囲内の crate には通常チックでダメージ。
  - senbei / vacuum / orb / okaki / 奥義（基礎武器準拠）: 遮蔽されない。
    ただし範囲・周回・ブーメランの当たり判定内に crate があれば
    crate にもダメージする。
  - 敵弾: 固体/alive crate に当たると消滅する（crate へのダメージなし）。
  - crate の HP が 0 → alive=false、その場にジェム（値1）×3 を落とし、
    10% で回復おにぎりを落とす（決定的乱数の流儀に従う）。
- 窯の噴火の効果適用: 中心 = 窯の中心、半径 160。
  敵には 150 × その時点の敵HP曲線倍率（通常は difficulty.hpPoints の
  補間、エンドレスではエンドレス側の敵HP倍率）のダメージと
  ノックバック 260（外向き）。プレイヤーには 25 ダメージを通常の
  被弾経路（装甲系の軽減と無敵時間を含む）で適用する。
  範囲内の alive crate には crateDamage のダメージ。

### 3. js/simulation.js — 記述 API（表示の単一情報源）
- `describeWeapon(world, weaponId)` → {damage, dps}。damage は実効
  ダメージ（レベル倍率・進化・シナジー・倍率系を全て適用した実値）、
  dps は SCHEMA「アップグレード表示 (v11)」の定義で算出する
  単体相手の理論値。
- `describeOffer(world, offer)` → {kind, id, title, rows, note}。
  offer は既存のレベルアップ候補オブジェクトをそのまま受け取る。
  rows は {label, now, next} の表示文字列の配列:
  - 武器取得: ダメージ（Lv1 実効値）、DPS 約、方式1行は note に。
  - 武器強化: ダメージ now→next、DPS 約 now→next。
  - 進化: SCHEMA の進化表にある主要数値の変化（ダメージ/発射数/
    範囲など、変化する項目だけ）。
  - パッシブ: 実効合計 now→next と増分。単位はステータスに従う
    （吸引は px、火力・XP は %、被ダメは %、速度は %、HP は数値）。
  - 極み: 累積倍率または合計値の now→next。
  - そのカードでシナジーが完成する場合: note に
    「シナジー発動: （名前）— （効果文）」を入れる。
- `effectiveStats(world)` → SCHEMA の契約通りの構造体
  （mightPct, speedPx, speedPct, damageTakenPct, magnetPx, maxHp,
  xpPct, ultRatePct, resonancePct, weapons[]）。
  weapons[] の各要素は {id, level, evolved, damage, dps} で
  describeWeapon と同じ算出を使う。
- 数値の算出式は、ゲームプレイ側が実際に適用している式と必ず
  一致させること（検証で実ダメージと照合される）。
- `js/main.js` の `window.__hoshikuzuDebug` に、既存の公開を壊さずに
  describeOffer / describeWeapon / effectiveStats と world.field の
  スナップショット取得を追加する。

### 4. js/selftest.js — v11 不変条件の追加
既存のパターンに従い、以下を検証する項目を追加する:
- プレイヤーと地上の敵が固体障害物/alive crate の AABB 内部に
  入らない（スクリプト化した移動シナリオで確認）。
- 窯は telegraph を経るまでダメージを与えず、噴火ダメージは
  半径 160 の内側だけに適用される。
- 噴出口は1回の噴出でちょうど 14 個のジェムを出す。
- crate は HP>0 の間ブロックし、破壊時にジェム×3 を出す。
- describeOffer / effectiveStats の値が実効値と一致する
  （既知のパッシブ構成で期待値を手計算と照合）。

### 5. tools/play-bot.mjs — スタック解消のみ
- 方針（優先リスト・シード・集計）は一切変えない。
- 追加: プレイヤー位置の履歴を見て、移動しようとしているのに
  1.0秒間で 6px 未満しか動いていない場合、0.5秒間だけ希望方向に
  対して垂直（接線）方向へ移動する。ファイル冒頭コメントに
  「v11: 障害物スタック解消を追加（ボット側のバグ修正）」と記録する。

## 受け入れ基準
- `node --check` が全変更ファイルで通る。
- ?selftest（Node 側の実行経路がある場合はそれも）で v11 の
  新規不変条件を含む全項目が PASS する。
- 既存の挙動（曲線・武器・パッシブ等の数値）は一切変えていない。
- 変更ファイルと、各受け入れ基準をどう満たしたかを報告すること。
