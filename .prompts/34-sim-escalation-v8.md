# Codex 指示書 34 — エスカレーション曲線＋新コンテンツの sim 実装 (Issue #12、品質ループ第7回・ランA)

あなたはこのリポジトリの実装者です。まず `PLAN.md` の **v8 節** と `SCHEMA.md` の
**「エスカレーション曲線 (v8)」「中ボス/波状イベント/ボム/分裂 (v8)」「音 (v8)」
「不変条件 (v8 で追加)」** を全部読んでください。数値はそちらが正本です
（本指示書に数値を再掲したら、食い違う場合は SCHEMA が勝ちます）。

変更してよいファイル: `js/data.js`、`js/simulation.js`、`js/selftest.js`、
`js/scenes/DemoPanel.js`、`tools/play-bot.mjs`、`tests/regression.mjs`、
新規 `tests/data-baseline-v7.json`。
**変更禁止**: js/audio.js、js/scenes/（DemoPanel 以外）、index.html、js/main.js、
PLAN.md、SCHEMA.md。git commit / push はしない。

描画側（スプライト登録・中ボスHPバー・色調シフト・敵弾の描画）は次のランで
行う。本ランは sim とデータと検証ハーネスに集中し、描画が未対応でも
Node レベルの検証（play-bot / selftest のロジック部）が通る状態にすること。
スプライト名は midboss → "enemy-midboss"、bomb アイテム → "item-bomb" として
sim に記録する（テクスチャ登録は次ラン）。

## 1. data.js（SCHEMA v8 の転記。ロジック側に数値を直書きしない）
- difficulty: spawnStart/spawnSlope/hpScaleSeconds を廃止し、
  spawnPoints / hpPoints（SCHEMA の制御点表そのまま）と spawnMin を入れる。
- limits.enemies = 400、limits.enemyShots = 96 を追加。
- growth.xpPerLevel = 2、growth.focusWeights = {3:2, 4:3} を追加。
- enemies に midboss / split / mini を追加（SCHEMA の表通り。midboss には
  burstEvery / burstWarning / burstCount / shotSpeed / shotRadius / shotDamage /
  shotLife / entry も持たせる）。
- events に lines / ring を追加（SCHEMA 通り）。
- items = {bomb: {...SCHEMA 通り, capacity: 8}} を追加。
- simulation.attractedSpeed = 520 を追加。
- presentation.comboFx = {capCombo:60, fastCombo:30, fastScale:1.25} と
  presentation.tintPhases（SCHEMA 通り）を追加（tintPhases は次ランが使う）。

## 2. simulation.js
### 曲線
- 制御点を線形補間する内部ヘルパを作り、スポーン間隔と敵HP倍率を差し替える。
  テスト用に `spawnIntervalAt(time)` と `hpScaleAt(time)` をエクスポートする。
  addEnemy の HP 計算は hpScaleAt(world.time) を使う（ボス/中ボスは固定 HP）。
  simulate の次スポーン計算も spawnIntervalAt を使う（下限 spawnMin）。
### スポーン抽選
- 通常抽選で slime が選ばれた場合、時刻 ≥ split.unlock かつ random < split.chance
  なら split に置換する。spawnEnemy の reserved 計算に中ボス未出現分を加える。
### 中ボス
- createWorld に midboss / midbossSpawnedAt / midbossDefeated と、
  敵弾プール enemyShots（limits.enemyShots）、ボムプール bombs
  （items.bomb.capacity）を追加する。
- spawnMidboss(world): spawnBoss と対称に、ビュー上端から登場（entry 秒は無敵、
  strike は bossEntering と同じ扱いで中ボスも弾く）。world.midboss をセットし、
  speak(world,"midboss") を呼ぶ。lines テーブルに midboss / lines / ring の
  セリフを各1つ以上追加する（後輩口調、PLAN の世界観に合わせる）。
- simulate のスケジュールに midboss（150秒）/ lines / ring の発火を追加する
  （rush/elite/boss と同じ流儀。lines は warning 秒前に linesWarnAt を立て、
  ring も同様に ringWarnAt を立てる。render が読むフィールドとして残す）。
- 中ボスの更新: 追尾、burstEvery ごとに予告（enemy.burstWarnUntil を立てる）
  → burstAt に焦げ玉を burstCount 発、等角度＋ランダムな位相で放射する。
  登場中は撃たない。敵弾の更新（直進、寿命、ワールド端＋余白で消滅、
  プレイヤー接触時は通常の接触ダメージと同じ経路 — 無敵時間の尊重、被弾演出
  フィールド、敗北遷移 — を通し、命中した弾は消える）。
- 中ボスの死亡（strike の撃破分岐）: midbossDefeated を立て、world.midboss を
  解放し、ボム1個（addBomb）と大ジェム（星屑25、サイズはエリート大ジェムと
  同じ）を落とす。エリートの死亡でもボム1個を（おにぎり位置から +dropOffset
  ずらして）落とす。
### 波状イベント
- startLines(world): 出現辺（0〜3 のランダム、全波共通）を決め、
  linesNextWave / linesWavesLeft を初期化する。simulate 内で波ごとに
  spawnLineWave(world): ビューの該当辺の外側に米粒を spacing 間隔で
  perWave 体並べて出現させる（world.view が無い場合はワールド外周の辺で代用）。
- startRing(world): プレイヤー中心・半径 radius の円周上にスライムを
  count 体、等間隔で出現させる。SCHEMA のクランプ規則を守る。
- どちらも Hoshikuzu へエクスポートし、DemoPanel から呼べるようにする。
### ボム
- addBomb(world, x, y) / collectBombs（寿命と接触取得）/ 起爆処理:
  SCHEMA「窯の大爆発」の効果を、通常敵は **strike の撃破経路を通して**
  倒すこと（撃破数・星屑・コンボ・サウンドが通常経路に乗る）。
  ボス/中ボス/エリートは strike で bossDamage のダメージ（登場中は strike 側の
  無敵規則で 0 になるのが正）。起爆時に場の全ジェムへ attracted を立て、
  visual.slowRemaining に items.bomb.slowLife を（slowEnabled の場合のみ）、
  world.shake に既存より大きい揺れ、render 用に visual.bombLife = 0.5 と
  visual.bombX/bombY をセットし、soundEvents に "bomb" を追加する。
### 分裂
- strike の撃破分岐で type === "split" なら、撃破位置から ±14px（プレイヤー
  方向と直交）に mini を最大2体 addEnemy する（プールが満杯なら生まれない）。
### 成長
- checkLevel の候補構築を SCHEMA の重み付け仕様に差し替える。抽選で選ばれた
  id の複製は候補から全て除去する（3択に同一 id が二重に出ない）。
  進化候補の最低1枠保証は維持する。
- レベルアップ成立時、場の全アクティブジェムに attracted = true を立てる。
  collectDust は attracted なジェムを距離無制限・attractedSpeed で吸引する。
  dropDust は再利用時に attracted = false に戻す。
### 撃破エフェクトの育ち（演出のみ）
- burst() の星数を world.visual.combo に応じて SCHEMA comboFx 通りに
  スケールする。fastCombo 以上では星の初速に fastScale を掛ける。

## 3. selftest.js — v8 不変条件の追加
既存の不変条件に加え、SCHEMA「不変条件 (v8 で追加)」を検証する:
- 加速プレイで中ボスが 145〜155 の窓に最大1体、lines が 115〜125、
  ring が 195〜205 の窓に各1回発火すること。
- 制御された検証（createGame で世界を作り直接操作してよい）:
  ボム起爆で通常敵が死にボスが死なないこと、分裂で mini が最大2体、
  レベルアップ後にジェムが attracted になること、3択に重複 id が出ないこと
  （複数回のレベルアップで走査）、spawnIntervalAt/hpScaleAt が制御点と一致し
  間隔が下限を下回らないこと、敵弾プールが上限を超えないこと。

## 4. DemoPanel.js — 新ボタン（既存の encounter 系ボタンの流儀で）
- 「中ボス召喚」(H.spawnMidboss)、「ラッシュライン」(H.startLines)、
  「包囲リング」(H.startRing)、「ボム設置」(プレイヤーの近くに H.addBomb)。
  既存ボタンの配置/グループ作法に合わせ、通常プレイには影響させない。

## 5. tools/play-bot.mjs — 中ボステレメトリ
- ラン結果に midbossReached / midbossKilled を追加し、サマリに
  boss と同形式の midboss ブロック {reachedRate, killRateAmongReached} を追加する。
  既存フィールドとポリシーは変更しない。

## 6. tests/regression.mjs と新スナップショット
- バランス差分ガードの参照先を tests/data-baseline-v7.json に切り替え、
  新しい data.js から（presentation 名前空間を除く従来と同じ規則で）生成する。
  v4 スナップショットファイルは残す。
- 曲線（制御点の値と補間の単調性）、中ボス/イベント/ボム/分裂/重み付けの
  ロジック検証を、既存テストの流儀（Node ハーネス部分）に無理のない範囲で
  追加する。ブラウザ必須の項目は理由を報告に書いて申し送りにしてよい
  （検証は親側で実ブラウザ実施する）。

## 検証（あなたの側で実施し報告すること）
- `node tools/play-bot.mjs --runs 30 --out .logs/instruments-playbot-v8-after-a.json`
  が完走し、新フィールド（midboss ブロック含む）が出ること。
- selftest のロジック検証を Node で回せる範囲で実行し結果を示すこと。
- 変更ファイルの一覧と、各仕様項目がどのコードで満たされたかの対応表。

## 禁止
- SCHEMA v8 に無い数値の発明。武器基礎値・ボス HP 2400・操作・300秒の変更。
- 描画ファイル（WorldView/UIScene/BootScene/GameScene）と audio.js の変更。
