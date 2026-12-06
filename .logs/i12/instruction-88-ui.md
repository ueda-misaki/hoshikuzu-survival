# Codex 指示書 88 — UI演出 (Issue #18、品質ループ第12回・WS-UI)

あなたはこのリポジトリの実装者です。`.logs/i12/plan-v13.md` の **v13 節**と
`.logs/i12/schema-v13.md` の **「演出 (v13)」** を読んでから始めてください。
**コミットしないこと。**

## 所有ファイル（これ以外は変更禁止）
- `js/scenes/UIScene.js`
- `js/scenes/TitleScene.js`
- `js/scenes/DemoPanel.js`

**凍結（絶対に変更しない）**: `js/data.js`（定数は SCHEMA v13 が正本。
DATA.show は WS-FIELD が追加するので、あなたは読むだけ。統合前の単体では
DATA.show が無くても落ちないよう、参照は防御的に書くこと）、
`js/simulation.js`, `js/selftest.js`, `js/save.js`, `js/audio.js`,
`js/scenes/WorldView.js`, `js/scenes/BootScene.js`, `tests/`, `lib/`。
sim の公開状態を読むだけにし、sim への書き込みは一切しないこと。
第11回の juice 定数と挙動は不変。

## 実装内容（数値の正本は schema-v13.md の「演出 (v13)」）
### 1. 時間帯パレットの補間（UIScene.syncPhaseTint の拡張）
- 既存の tintTransition (2秒) を DATA.show.palette.blendSeconds (8秒) に
  置き換え、フェーズ境界をまたいで color（RGB 線形）と alpha を補間する。
- 現在の {name, color, alpha}（補間後）を `this.phaseTintInfo` として
  公開する（回帰テストが読む）。
- ?demo の時間帯ジャンプ用に、`gameplay.presentationOverride.palette`
  （フェーズ名 or null）を読む。非 null の間は world.time でなく
  そのフェーズを現在フェーズとして扱う（補間は即時でよい）。
- ボス生存中の脈動（+0.03 / 最終フェーズ +0.05）は従来通り維持する。

### 2. ボス登場演出（UIScene、syncRunPresentation の観測点を拡張）
- 発火: world.bossSpawnedAt / world.midbossSpawnedAt の変化（既存の
  ボイス警告と同じ観測）。1 スポーンにつき 1 回。
- 内容（通常モード、およびエンドレスの初回登場）:
  - 上下レターボックス帯（高さ = 画面高 × show.intro.letterboxRatio）が
    スライドインする。中央のプレイ領域は覆わない。
  - 名前バナー: ボス名（DATA.enemies[id].name）を bannerFontSize で
    大写し＋サブタイトル（show.intro.subtitles）を画面上部 1/3 に表示。
    表示は bannerLife 秒（登場モーション 1.5 秒と同期）。
  - 着地（enemy.entryLanded の遷移を観測）で landShake のシェイクを
    既存シェイク経路の上限の範囲で重ねる。
  - ボスHPバー: 既存バーにボス名ラベルを追加し、hpBarSlideSeconds で
    上からスライドインさせる。
- エンドレスの再登場（cycle 2 回目以降）: 軽量版。バナーは
  endlessBannerLife 秒・endlessBannerScale 倍、レターボックスなし。
- スキップ: バナー表示中のポインター/キー入力でバナーとレターボックスを
  即フェードアウトする。**入力は消費しない**（ゲーム側にも通常通り届く）。
- 表示状態を `this.bossIntro = {id, startedAt, dismissed, light}` の形で
  公開する（回帰テストが読む）。登場が終わったら null に戻す。

### 3. ランの前後（UIScene）
- **クリア**: world がクリア状態になったら、リザルト表示の前に
  clearBeatLife 秒のビートを挟む: プレイヤー位置から clearStars 個の
  星屑バースト（既存プール流用）、明るいオーバーレイを
  clearBrightenAlpha まで上げて戻す、「クリア！」バナーを出す。
  既存の clear ボイスは従来通り。入力でビートを省略してリザルトへ
  進めること。
- **ゲームオーバー**: 敗北時に gameoverBeatLife 秒、暗転オーバーレイ
  （gameoverDimAlpha まで）を挟んでからリザルトへ。入力で省略可能。
- **リザルト**: 数値は countUpSeconds でカウントアップする（既存の
  resultLife / gameRecord の progress 機構があればそれをこの秒数に
  合わせ、最終的に表示値が確定値と一致すること）。加えて:
  - ビルド要約: 所持武器（進化含む）とパッシブのアイコン列を既存
    テクスチャで表示する。
  - 工房認定スタンプ: show.stamps の条件表で判定し、円形スタンプ＋
    ラベルを押し印アニメ（拡大→着地 0.3 秒）で出す。判定結果を
    `this.resultStamp = {id, label}` として公開する（回帰テストが読む）。
    SE は既存の合成 SE の流用範囲で付ける。
- **レベルアップ画面端グロー**: レベルアップ時に画面4辺へ金色の
  グローを levelEdgeLife 秒・levelEdgeAlpha でフェードさせる。
  低HPビネット（赤）と色・形で混同しないこと。既存のレベルアップ
  リング/星/チメ（ピッチラダー）は不変。

### 4. タイトル（TitleScene）
- バージョン表記を **"Ver 2.4.0"** に更新する。
- タイトル絵（title テクスチャ）を titleBobAmplitude / titleBobPeriod で
  ゆっくり上下させる。タイトル文字は出現時に軽くスケールイン。
- きらめき: titleSparkles 個までの小さな星をタイトル絵の周囲に
  点滅させる（プール/上限つき、控えめに）。
- 遷移フェード: ゲーム開始・工房への遷移で sceneFadeSeconds の
  フェードを挟む（既存の遷移が壊れない範囲で）。

### 5. ?demo 演出テスト操作（DemoPanel）
- 時間帯ジャンプ: 5 フェーズ（morning/golden/amber/dusk/night）の
  ボタン＋「自動に戻す」ボタン。押すと gameplay.presentationOverride.palette
  を設定/解除する。
- 前後演出のプレビュー: 「クリア演出」「ゲームオーバー演出」ボタン。
  UIScene のビート再生メソッドを直接呼ぶ形でよい（world の状態は
  変えない）。メソッド名は UIScene 側と揃えること（同一指示内の
  あなたの実装同士で整合させる）。

## 検証（あなたの範囲で実行し、結果を報告に含めること）
- `node --check` で変更した全 JS の構文確認。
- DATA.show が存在しない状態（統合前）でも例外で落ちないことを
  コード上で確認し、その防御方法を報告に書く。

## 報告に含めること
- 変更ファイルと各変更の要約、公開した状態（phaseTintInfo / bossIntro /
  resultStamp）の形、デモ操作の一覧、git diff の要約。
