# v15 GPT独立レビュー修正指示（Ver 3.0.0 仕上げ）

repo の `AGENTS.md` を必読。設計正本は PLAN.md（v15節）、数値正本は SCHEMA.md（v15節）。
GPT gpt-6.2-sol の独立レビューで実在と確認された指摘への修正のみ行う。コミットはしない。

## 修正A（major）: WebGL ポストパイプライン失敗時のフォールバックを WorkshopLight に追加
現状 `js/scenes/WorkshopLight.js` の constructor は `addPostPipeline` / `camera.setPostPipeline` / `camera.getPostPipeline` の成功を無条件に前提し、返ってきた grade へ即座にプロパティを書く。パイプライン生成が例外・null返し等で失敗すると例外が伝播してゲームが起動できない恐れがあり、また `sync()` は `camera.hasPostPipeline` を品質フラグだけで決めるため、実際には grade が効いていないのに UIScene の従来ティントと WorldView の従来フラッシュ（`camera.hasPostPipeline` を参照）が抑制されてしまう。

要件:
- constructor はパイプライン登録まわりで絶対に例外を外へ漏らさない（try/catch、返却 grade の存在確認。getPostPipeline が配列を返す Phaser の仕様差も吸収すること）。
- grade が使えない状態では `camera.hasPostPipeline` が true にならないこと。これにより UIScene.syncPhaseTint の従来ティントと WorldView の従来フラッシュが自動的に維持される。
- grade が正常な WebGL では従来どおりの挙動（時間帯 grade、pulse、framing、光源、影）を変えない。
- `DATA.graphics` の値、ゲームプレイ数値、固定ステップ、セーブ形式には一切触れない。

## 修正B（minor）: sync() の非アクティブ時の無駄な毎フレーム処理
`sync()` は grade が非アクティブ（品質段・reduced・プレビュー無効）でも daylight 計算や光源/影ループを毎フレーム回している。非アクティブへ遷移した時点で光源/影を隠し、以降はアクティブに戻るまで早期 return する等、視覚結果を変えずに処理を省くこと。アクティブ時の影の三角関数計算もフレーム内で共通化できるなら行う（必須ではない）。

## 修正C（minor）: DemoPanel「発光粒子を試す」のフィードバック文言
Canvas または grade 非アクティブ時はカメラの光演出は表示されないのに、現状フィードバックは「発光粒子とカメラの光」と表示する。実際に表示される内容と文言が一致するよう、`view.camera.hasPostPipeline` 等の実状態に応じて文言を出し分けること。

## 修正D（minor）: 回帰テストにフォールバックの失敗注入ケースを追加
`tests/regression.mjs` に、パイプライン登録が失敗するスタブ（addPostPipeline が throw、または getPostPipeline が null を返す）で WorkshopLight を構築しても例外が出ず、`camera.hasPostPipeline` が falsy になることを確認するチェックと、正常スタブで grade が有効になるチェックを追加する。既存の検証（特に data-baseline の数値ガード）の意味を変えないこと。

## 変更してよいファイル
`js/scenes/WorkshopLight.js`、`js/scenes/DemoPanel.js`、`tests/regression.mjs` のみ。どうしても必要な場合のみ `js/scenes/WorldView.js` / `js/scenes/UIScene.js` の最小変更可（その場合は理由を報告）。

## 検証（証拠つき報告）
- `node tests/regression.mjs` を実行し全 PASS（件数つき）。
- `git diff --stat` と、DATA.graphics・ゲーム数値に変更がないことの確認結果。
- 変更ファイル一覧と各修正の実装概要。
