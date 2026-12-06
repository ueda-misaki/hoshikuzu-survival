# Codex 指示書 79 — 手触りの描画/音/デモ配線 (Issue #17、品質ループ第11回・WS-UI)

あなたはこのリポジトリの実装者です。`PLAN.md` の **v12 節** と `SCHEMA.md` の
**「手触り (v12)」「敵 (v12)」** を読んでから始めてください。数値は SCHEMA が正本です。
**コミットしないこと。**

変更してよいファイル: `js/scenes/WorldView.js`, `js/scenes/UIScene.js`,
`js/scenes/GameScene.js`, `js/scenes/DemoPanel.js`, `js/scenes/BootScene.js`,
`js/scenes/TitleScene.js`, `js/audio.js`。
`js/data.js` / `js/simulation.js` / `js/save.js` は別ワークストリームが担当する。
**読むだけにして変更しないこと。** sim 側の契約は次で固定されている前提で
実装すること（無ければ自分の側だけで完結する形にし、報告に明記する）:
- `DATA.juice`（SCHEMA v12 の定数群）が存在する。
- `world.haptics` (Set) に sim が "hurt" / "boss" を積む。
- charger の敵オブジェクトは `enemy.charge = {phase, timer, dx, dy}` を持ち、
  phase は "approach" | "windup" | "dash" | "stun" | "rest"。
- 新規敵の type は "charger" | "spitter" | "splitgolem" | "minigolem" で、
  spriteName は enemy-charger / enemy-spitter / enemy-splitgolem /
  enemy-golem（minigolem）が入る。

## 1. BootScene — 新規テクスチャの登録
- 読み込み names に "enemy-charger", "enemy-spitter", "enemy-splitgolem" を
  追加する（assets/enemy-*.webp は WS-ASSETS が配置する。ファイルが無い
  場合の既存フォールバック挙動を壊さないこと）。enemy- 接頭辞の
  フラッシュ変種は既存の仕組みで自動生成される想定でよい。
- splitgolem / minigolem の色調変種が必要なら、既存の bakeSplitTint と
  同型の仕組みで "enemy-golem" から薄い焦げ色の変種を作り、WorldView の
  種別対応に使う（判断と方式を報告すること。必須ではない）。

## 2. WorldView — 新規敵と手触りの描画
- charger: charge.phase === "windup" の間、本体を 8Hz で通常テクスチャと
  "-flash" 変種の交互表示にして予告を描く（ボスの予告点滅と同じ文法）。
  dash 中は移動方向への傾き（既存の敵傾きの範囲内）を付ける。
- spitter: 発射の瞬間に軽い反動（後方へ 2px の一瞬のオフセット等、
  既存のコード変換の範囲）を持たせる。弾は既存の enemy-shot 描画を共用。
- minigolem: 既存の種別スケール方式（半径ベース）で enemy-golem を
  小さく描く。splitgolem は専用テクスチャで描く。
- 無敵時間中のプレイヤー点滅: プレイヤーの無敵残り時間が見える箇所から
  読み、juice.invulnBlink (12Hz、下限 alpha 0.35) で点滅させる。
  無敵でないときは従来表示と完全に同じにすること。
- ダメージ数字: 各数字にスケールイン（juice.numbers.popFrom → 1.0 を
  popTime 秒で）を付ける。ダメージ値が juice.numbers.bigDamage 以上の
  数字は金色 (juice.numbers.bigColor) ＋フォントサイズ
  juice.numbers.bigFontSize で描く。プール済みテキストの再利用方式を
  壊さず、スタイルの切り替えは表示中アイテム単位で行うこと。
  数字アイテムがダメージ値を持たない場合は既存フィールドから
  辿れる値を使う（無ければ報告に明記し、通常表示のままにする）。

## 3. GameScene — ハプティクスの消費
- 毎フレーム world.haptics を確認し、イベントがあれば次を全て満たす
  ときだけ navigator.vibrate(juice.vibrate[event]) を呼ぶ:
  save.settings.vibrate === true / navigator.vibrate が関数 /
  document.visibilityState === "visible"。
  呼んだ/呼ばなかったによらず haptics はそのフレームで消費（clear）する。
  例外は捕捉して recordError に記録のみ（バナーは出さない）。

## 4. audio.js — 回収ピッチラダーと心拍 SE
- 回収 SE (pickup) の再生にラダーを付ける: 直前の pickup 再生から
  juice.pickup.ladderWindow 秒以内の連続再生では、基本周波数に
  2^(段/12) を掛ける（段は最大 juice.pickup.ladderMaxStep）。
  窓を超えたら段を 0 に戻す。既存の SE ジッターと重なってもよい。
  実装は playEffect の pickup 経路に閉じること。
- 心拍 SE を追加する: `sound.setLowHp(active)` のような公開メソッドを
  用意し、active の間は presentation.vignettePeriod の周期で
  低音サイン (55Hz) の2連サンプを鳴らす。GameScene/UIScene の
  既存の低HP判定（HP 比率 < presentation.lowHp）が見える箇所から
  毎フレーム相当の頻度で setLowHp を呼ぶ配線を入れること
  （呼ぶ側は GameScene を基本とし、適切な箇所が UIScene 側なら
  そちらでもよい。判断を報告すること）。
  マスターミュート中は鳴らさない。BGM/ボイスの経路は変更しない。

## 5. DemoPanel — 新敵スポーンと手触り検証の操作
- 敵スポーンの並びに charger / spitter / splitgolem / minigolem の
  ボタンを追加する（既存の敵スポーンボタンと同じ方式・addEnemy 経由）。
- 手触り検証の操作を追加する:
  - 「被弾シミュレーション」ボタン（プレイヤーに接触ダメージ相当の
    被弾を発生させ、シェイク/フラッシュ/バイブレーションを確認できる）。
  - 「低HP化」ボタン（HP を最大の 20% にし、心拍とビネットを確認できる）。
  - トグル: シェイク ON/OFF（world 側の既存トグル方式に倣う）、
    心拍 SE ON/OFF、バイブレーション ON/OFF（save.settings.vibrate へ
    書き込み、タイトル側トグルと状態を一致させる）。
- 既存のデモ操作（武器/進化/ギミック/ボス等）を壊さないこと。

## 6. TitleScene — バイブレーション設定トグル
- ボイスボタンの並びに「バイブ ON/OFF」の小ボタンを追加し、
  save.settings = {vibrate: !current} の形で切り替える
  （セッターは部分更新に対応済みの前提。表示は現在値から描く）。
  レイアウトは既存のボタン列を崩さない範囲で調整してよい。

## 検証（このワークストリーム内で実施し、結果を報告すること）
- node --check で変更した全 JS の構文確認。
- 既存の ?demo が開けることの確認は統合フェーズで行うため、ここでは
  「契約（DATA.juice / world.haptics / enemy.charge）が data.js /
  simulation.js の現行コードに存在するか」を grep で確認し、
  無い項目は「統合待ち」として報告に明記すること（自分の側の
  コードは契約がある前提で書いてよい）。
- git diff で変更ファイルが許可範囲内だけであることを確認する。

## 報告に含めること
- 変更ファイルと各変更の要約、SCHEMA の表と実装の対応。
- 心拍の配線先の判断、splitgolem/minigolem の色調変種の判断。
- 契約が未存在だった項目の一覧（統合フェーズで照合する）。
