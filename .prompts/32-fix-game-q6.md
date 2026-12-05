# Codex 指示書 32 — ゲーム側の GPT レビュー対応 (Issue #11、品質ループ第6回・統合後修正B)

あなたはこのリポジトリの実装者です。`PLAN.md` の v7 節と `AGENTS.md` を前提とします。
GPT (gpt-6.2-sol) の独立レビューで実在と確認した次の3件だけを修正します。
変更してよいのは **`js/scenes/DemoPanel.js`、`js/audio.js`、`js/scenes/BootScene.js`、
`js/scenes/WorldView.js`** だけです。**バランス数値は一切変更しない**。
git commit / push はしない。作業場所はこのワークツリー（ブランチ fix-q6）内だけ。

## 修正 1 (Major): ?demo で音楽レイヤートグルを試聴できるようにする
現状: ?demo では音楽が開始されないため、第6回で追加した音楽レイヤートグルは
状態が変わるだけで何も聞こえず、検証もできない。
- DemoPanel の音楽レイヤートグル付近に **「音楽を再生」ボタン** を追加する。
  押下（ユーザージェスチャ）で `this.gameplay.sound.start(true)` を呼び、
  既存の適応音楽を開始する。再生後はボタンの表示を「音楽を停止」に切り替え、
  押下で `sound.stopMusic()` を呼ぶ（トグル式）。
- レイヤーの制御は従来通り `setLayer` / `layerState` のみを使う。
  sound が無い場合はボタン自体を無効表示にする（既存トグルと同じ流儀）。
- 通常プレイ（非デモ）の音楽開始フローは変更しない。

## 修正 2 (Minor): 音楽スケジューラの例外を audio のエラー経路に寄せる
現状: `scheduleMusic` は `setInterval` のコールバックとして `start()` の try の
外で走るため、例外が起きると audio 固有の記録経路を通らない。
- スケジューラのコールバック本体を try/catch で包み、例外は既存の
  `recordError("audio.schedule", error)` 相当の経路で記録する（バナーは出さない、
  既存のエラー方針どおり）。例外時にタイマーが回り続けて記録が溢れないよう、
  連続例外時はタイマーを止める等の妥当な配慮をし、その判断を報告に書く。

## 修正 3 (Nit): presentationFlags の初期化を1か所に統一する
現状: `Hoshikuzu.presentationFlags` の初期化が BootScene と main.js の2か所に
あり、WorldView の読み方も契約（`Hoshikuzu.presentationFlags?.anim !== false`）と
揃っていない。
- 初期化は **js/main.js の既存初期化を正** とし、BootScene 側の初期化は除去する
  （main.js は変更しない。BootScene が main.js より後に読まれる構成でも、
  フラグの「生成」は main.js だけが行うよう BootScene 側を直す）。
- WorldView のフラグ参照を契約どおり `Hoshikuzu.presentationFlags?.anim !== false`
  の形に統一する（未定義ならアニメ有効として扱う従来の意味を保つ）。
- DemoPanel のトグル（presentationFlags.anim の書き込み）の挙動は変えない。

## 検証（あなた自身で行うこと）
- 変更ファイルの `node --check` と `node tests/regression.mjs --simulation` を通す。
- Node スタブ等で可能な範囲で、デモの音楽再生ボタンの状態遷移と、
  フラグ未定義時に WorldView がアニメ有効として動くことを確認する。
  Chromium が起動できない環境では実ブラウザ確認は未確認と正直に書く。
- `git diff --stat` で所有外ファイルを変更していないことを確認する。

## 完了報告の形式
- 修正ごとの内容（特に修正2の連続例外時の判断）と、確認した範囲。
- 未確認項目があれば正直に書くこと（推測で合格にしない）。
