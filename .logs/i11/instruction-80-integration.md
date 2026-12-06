# Codex 指示書 80 — 統合と回帰拡張 (Issue #17、品質ループ第11回・統合)

あなたはこのリポジトリの実装者です。この作業ツリーには WS-ASSETS（指示書77:
新規敵スプライト3種）、WS-CORE（指示書78: juice/新規敵の行動/セーブ拡張）、
WS-UI（指示書79: 描画/音/デモ配線）がマージ済みです。`PLAN.md` の **v12 節** と
`SCHEMA.md` の **「手触り (v12)」「敵 (v12)」** を読んでから始めてください。
数値は SCHEMA が正本です。**コミットしないこと。**

変更してよいファイル: `tests/regression.mjs`, `SCHEMA.md`（下記1の明記のみ）,
`js/scenes/TitleScene.js`（バージョン表記のみ）, `CHANGELOG.md`、および
統合で見つかった契約不一致を直すために必要な最小限のファイル
（変更した場合は理由を報告すること）。

## 1. SCHEMA の明記 (charger の突進終了条件)
WS-CORE の提案を採用する。SCHEMA「charger の行動」の突進の終了の行を、
「時間切れ → そのまま rest へ」「障害物で実変位が止まった場合 → スタン
0.3秒 → rest へ」と2条件に分けて明記する。実装がこれと食い違う場合は
実装側を SCHEMA に合わせること（数値の変更はない）。

## 2. tests/regression.mjs — 差分ガードの追随
- v7 差分ガードの除外リスト（冒頭の分割定義）に `juice` を追加する。
- enemies は weapons と同じ方式で、新規4種 (charger/spitter/splitgolem/
  minigolem) を比較前に取り除き、旧分のゼロドリフトを維持する。
  新規4種の値は v12 節で SCHEMA の表どおりに個別 assert する。
- selftest の不変条件の固定件数があれば実数に追随させる
  （WS-CORE 報告では 109 → 112）。

## 3. tests/regression.mjs — v12 節の追加（全て実ブラウザ or 既存の
検証基盤で機械判定できる形で書くこと）
1. ヒットストップ階層: 通常敵（slime）の撃破で world.hitStop が増えない。
   エリート撃破で hitStop が juice.hitStop.elite (±1ステップ) になる。
   奥義発動で juice.hitStop.ult になる。各イベントで発火は1回だけ
   （連続フレームで再加算されない）。
2. シェイク: エリート撃破で shakeAmplitude が juice.shake.eliteKill、
   ボス撃破で juice.shake.bossKill になる。
3. バイブレーションのガード: navigator.vibrate をスタブして記録し、
   settings.vibrate=false では呼ばれない、true では被弾で [30] が
   渡る、document が hidden のときは呼ばれない。
4. charger: ダミーまたは実スポーンで、windup の間は dash 速度に
   ならない、dash の方向が固定される、障害物（table 等）に向けて
   ダッシュさせると AABB を越えずに止まる（スタンに入る）。
5. splitgolem: 撃破で minigolem がちょうど3体生まれる。
   minigolem の撃破では何も生まれない。
6. spitter: 静止したプレイヤー相手に一定時間後の距離が 200〜320px の
   帯に収まる。spitter の弾を障害物のある方向へ撃たせ、弾が障害物を
   越えない（障害物で消える）。
7. ジェム加速: 吸引半径内で、中心に近いジェムの速度が遠いジェムより
   大きい（SCHEMA の補間式の単調性）。
8. セーブ互換: settings が {voice:false} のみの v1 JSON を読み込むと
   vibrate=true が補われ voice=false が保持される。vibrate=false の
   保存→再読込で欠落しない。新バージョン/破損の従来ケースも従来通り。
9. タイトル表記が "Ver 2.3.0" であること（下記4と連動）。

## 4. バージョンと CHANGELOG
- TitleScene のバージョン表記を "Ver 2.3.0" にする。
- CHANGELOG.md の先頭に Ver 2.3.0 の節を追加する（プレイヤー向けの
  言葉で: 敵3種の追加と、手触りの改善 — ヒットストップ/シェイク/
  拾い心地/心拍/バイブレーション）。

## 検証（実施して結果を報告すること）
- `node --check` を変更した全 JS に通す。
- `node tests/regression.mjs --simulation` を通す。
- 実ブラウザ回帰 (node tests/regression.mjs) を試みる。Chromium の
  起動ポリシーで失敗する場合は、その正確なエラー文を報告に残す
  （統合後の全体確認は調整側が行う）。
- git diff で変更ファイルを確認する。

## 報告に含めること
- 変更ファイルと各変更の要約。
- v12 節の各チェックの実装方法と、実行できた範囲の結果。
- 契約不一致があれば内容と、どちらに合わせて直したか。
