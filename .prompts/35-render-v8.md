# Codex 指示書 35 — v8 の描画 (Issue #12、品質ループ第7回・ランB)

あなたはこのリポジトリの実装者です。`PLAN.md` の v8 節と `SCHEMA.md` の v8 節を
前提とします。ランA（指示書34）で sim 側は実装済みです。本ランは **描画と素材** です。

変更してよいファイル: `assets/`（新規スプライト＋ `assets/src/` 原画）、
`js/scenes/BootScene.js`、`js/scenes/WorldView.js`、`js/scenes/UIScene.js`。
**変更禁止**: js/data.js、js/simulation.js、js/audio.js、js/selftest.js、
js/scenes/GameScene.js、js/scenes/DemoPanel.js、index.html、js/main.js、
PLAN.md、SCHEMA.md。バランス数値は一切変更しない。git commit / push はしない。

## 1. 新規スプライトの GPT 生成（既存パイプラインを踏襲）
既存スプライトと同じ流儀（第1回以降の style アンカー＋マゼンタキーイング、
原画は assets/src/、ゲーム用は WebP）で2点を作る。生成前に assets/src/ の
既存原画と過去の生成手順（.logs/quality-loop-2.md 等）を確認し、画風を揃えること。
- **enemy-midboss**（窯番ゴーレム）: 腹に窯の扉（中が橙に光る）を持つ大きな
  焦げ石ゴーレム。ボス（大焦げゴーレム王）とは別個体と分かるシルエット
  （王冠ではなく窯の煙突/扉で区別）。表示サイズは DATA の midboss.size に合わせる。
- **item-bomb**（窯の大爆発）: 星型の黒い窯ボム。火花の出た導火線つき。
  小さく表示しても読める単純な形。
- 別人化/崩壊したら再生成は最大2回。それでもダメなら enemy-midboss は
  enemy-boss でも enemy-golem でもなく **enemy-golem の拡大＋色調** で
  BootScene 登録し、item-bomb はコード描画テクスチャに落とす。
  どちらの場合も判断と理由を報告に必ず書く。

## 2. BootScene
- enemy-midboss / item-bomb テクスチャを登録する（フォールバック含む）。
- 敵弾用の小さな放射グラデーション テクスチャ "enemy-shot" を
  Graphics.generateTexture で作る（コード描画でよい）。

## 3. WorldView
- **種別プレゼンテーション対応**: split は enemy-slime を 1.3倍＋焦げ色寄りの
  tint、mini は 0.55倍で描く（sim の spriteName はどちらも enemy-slime。
  スケール/色調は enemy.type で引く対応表を WorldView 側に置く。数値判断は
  SCHEMA v8 の記述に従う）。既存の elite tint / 被弾フラッシュ / アニメーションと
  喧嘩しないこと（フラッシュ時は従来通り白が優先される既存規則を壊さない）。
- **中ボス**: enemy-midboss テクスチャで描く。予告中
  （enemy.burstWarnUntil > world.time）はボスの突進予告と同じ流儀で
  点滅＋発光（本体の下に加算の円）を見せる。登場時の降下は sim が位置を
  動かすので描画は追随するだけでよい。
- **敵弾**: world.enemyShots の各弾を enemy-shot テクスチャで描く
  （橙のグロー＋時間でちらつくスケール）。プール連動の既存パターンに従い、
  ホットパスで新規オブジェクトを確保しない。
- **ボムアイテム**: world.bombs を item-bomb で描く。回復おにぎりと同じ
  流儀の上下動＋残り3秒で点滅。拾われた瞬間の見た目は次項の起爆 FX が担う。
- **ボム起爆 FX**: world.visual.bombLife > 0 の間、(bombX, bombY) から
  items.bomb.radius まで広がるリング＋白フラッシュを描く（0.5秒）。
  エフェクトはプール/使い回しの Graphics で行い、毎フレーム確保しない。

## 4. UIScene
- **中ボス HP バー**: ボスのバーと同じ部品・流儀で、名前「窯番ゴーレム」を
  併記して表示する。表示条件は「中ボスが登場完了後〜撃破まで」。ボスが
  生存中はボスバーを優先し、中ボスバーは隠す。ゴースト（遅延追従）も
  ボスと同じ仕様で付ける。
- **背景色調シフト**: DATA.presentation.tintPhases に従い、全面オーバーレイ
  （scrollFactor 0、入力をブロックしない、HUD より下の depth）で色調を
  補間する。フェーズ境界では 2秒かけて滑らかに移る。ボス生存中は alpha に
  +0.03 の脈動（周期はボスの呼吸スケールに合わせる）を加える。
- **イベント警告の表示**: 既存の米粒ラッシュのバナーの仕組みを調べ、同じ
  流儀で追加する:
  - lines: world.linesWarnAt が立っている間（発火まで）、出現辺
    （world.linesSide）に矢印インジケータ＋バナー。カラスの警告
    インジケータの流儀を流用してよい。
  - ring: world.ringWarnAt が立っている間、バナー。
  - midboss: 登場フェーズの間、バナー「窯番ゴーレム あらわる！」。
  バナーの文言は sim の lines テーブルと二重にならないよう、表示の役割分担を
  報告に書く（セリフは sim、警告バナーは UI、のように）。

## 検証（あなたの側で実施し報告すること）
- 起動してタイトル→プレイ開始までエラーが出ないこと（あなたの環境で
  Chromium が使えない場合は Node ハーネスの範囲で確認し、その旨を明記）。
- 生成した原画と WebP のファイル一覧・サイズ・MD5。
- フォールバックを使った場合はその判断と理由。

## 禁止
- sim/data/audio の変更。新規の外部リクエスト。総重量は 8MB 上限（PLAN v8）
  を意識し、WebP のサイズを報告すること。
