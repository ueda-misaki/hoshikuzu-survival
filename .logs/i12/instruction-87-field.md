# Codex 指示書 87 — フィールド演出 (Issue #18、品質ループ第12回・WS-FIELD)

あなたはこのリポジトリの実装者です。`.logs/i12/plan-v13.md` の **v13 節**と
`.logs/i12/schema-v13.md` の **「演出 (v13)」** を読んでから始めてください。
**コミットしないこと。**

## 所有ファイル（これ以外は変更禁止）
- `js/data.js` — `DATA.show` 名前空間の追加と `presentation.tintPhases` の
  v13 テーブルへの置き換えのみ。**他の既存エントリは1バイトも変えないこと**
  （v7 差分ガードで機械検証される）。
- `js/scenes/WorldView.js`
- `js/scenes/BootScene.js` — `prop-lantern` テクスチャの登録のみ。

**凍結（絶対に変更しない）**: `js/simulation.js`, `js/selftest.js`,
`js/save.js`, `js/audio.js`, `js/scenes/UIScene.js`, `js/scenes/TitleScene.js`,
`js/scenes/DemoPanel.js`, `tests/`, `lib/`。
sim の公開状態を読むだけにし、sim への書き込みは一切しないこと。

## 実装内容
### 1. DATA.show（数値の正本は schema-v13.md の「演出 (v13)」、値を逐語で入れる）
- `show.intro` / `show.palette`（blendSeconds のみ。フェーズ表は
  presentation.tintPhases 側）/ `show.props` / `show.bookend` / `show.stamps`
  を schema の表どおりに追加する。
- `presentation.tintPhases` を v13 テーブルに置き換える:
  [{until:60,name:"morning",color:0x000000,alpha:0},
   {until:120,name:"golden",color:0xd9a441,alpha:0.05},
   {until:200,name:"amber",color:0xc96a2e,alpha:0.08},
   {until:260,name:"dusk",color:0x6a3560,alpha:0.12},
   {until:Infinity→従来形式に合わせる（最終段の表現は既存コードの流儀で）,
    name:"night",color:0x1d1440,alpha:0.17}]
  既存の参照コード（UIScene.syncPhaseTint）が壊れない形にすること。
  ボス脈動の参照（finalPhaseFrom 等）も壊さないこと。
- `show.props.lanternPositions`: フィールド四隅寄りの4点。障害物・噴出口
  （DATA.field）から 140px 以上、スポーン中心 (1300,1300) から 500px 以上
  離す。具体座標を選んで data.js に固定値で入れる。

### 2. WorldView — 小物と空気（全て装飾、sim 非干渉、プール/上限つき）
- **窯の煙**: DATA.field の kiln 障害物の位置から、smokeInterval ごとに
  煙を1つ出す。同時上限 smokeCap、寿命 smokeLife、上昇 smokeRise で
  拡大しながらフェードする。テクスチャは既存の glow-dot 等の流用か、
  コード生成の柔らかい円でよい（新規アセットは作らない）。
- **提灯**: lanternPositions に prop-lantern スプライトを置く（テクスチャが
  無ければ描画をスキップして落ちないこと）。支点を上端にして
  rotation = sin(経過/lanternPeriod×2π) × lanternSway で揺らす。
  背後に glow-dot を加算で敷き、alpha は時間帯フェーズの alpha に比例
  （lanternGlowMax を上限）させる。時間帯の現在値は UIScene と同じ
  tintPhases 判定を WorldView 側で再計算してよい（world.time のみから決まる）。
- **星屑の漂い**: motes 個の小さな光点（glow-dot 流用、moteSize）を
  ワールドに配置し、moteDrift で漂わせる（風＋sin 揺れ、端で回り込む）。
  カメラに対する視差 moteParallax は、漂いレイヤーをカメラスクロールの
  0.5 倍で追随させる形で表現する（実装方式は任せるが、見た目に奥行きが
  出ること。難しければ world 固定＋漂いのみでもよい、その場合は報告に明記）。
- **着地リング**: ボス/中ボス（world.boss / world.midboss）の
  entryLanded が false→true に変わった瞬間を WorldView が検出し、
  着地位置に landRingStars 個の星を landRingSpeed で放射する
  （既存のバーストプールを流用し、上限は増やさない）。シェイクは
  UIScene 側の担当なのでここでは触らない。
- **劣化連動**: 既存の密度 LOD が有効な間と、適応品質ガバナーが
  reduced の間は、煙と漂いの新規発生を止める（提灯の揺れは残す）。
  既存の LOD/ガバナー判定の読み取り方法に従うこと。

### 3. BootScene
- `prop-lantern` を他の prop と同じ方式でテクスチャ登録する。

## 検証（あなたの範囲で実行し、結果を報告に含めること）
- `node --check` で変更した全 JS の構文確認。
- data.js の差分が「show 追加＋tintPhases 置き換え」だけであることを
  `git diff` で自己確認し、報告に diff の要約を書く。
- 実ブラウザ確認は統合ランで行うため不要だが、起動を壊す変更があれば
  その旨を正直に報告すること。

## 報告に含めること
- 変更ファイルと各変更の要約、選んだ lanternPositions の座標と根拠
  （障害物からの距離）、視差の実装方式、git diff の要約。
