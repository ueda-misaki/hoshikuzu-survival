# Codex 修正指示 (Issue #5): プレイ中のフィールドタップで NotFoundError → フリーズ

作業前に PLAN.md / SCHEMA.md / AGENTS.md を読むこと。本指示はバグ修正のみ。
リデザイン・新機能・数値変更は禁止。git commit / push はしないこと。

## 再現済みの不具合（証拠つき）
ユーザーの iPhone アプリ内ブラウザで 3 セッション中 2 回再現（2026-12-05）:
プレイ中にゲームフィールドをタップ/クリックすると、ピンクのバナー
「エラーが発生しました。 NotFoundError: The object can not be found here.」
が表示され、その秒でゲームがフリーズする（タイマー停止、10秒待っても進行なし）。
フィールドに触れなかったセッションは 74.7 秒まで正常に進行した。

ローカル Chromium でも再現済み（tests/regression.mjs、修正前は 3 件 FAIL）:
- 非アクティブな pointerId の pointerdown を #game-canvas に dispatch すると、
  全て `NotFoundError: Failed to execute 'setPointerCapture' on 'Element':
  No active pointer with the given id is found.` が発生し、バナーが表示され、
  時計が 1 秒で凍結する。
- 実マウスクリック/実タッチ（Chromium）では例外なし — Chromium 実機検証で
  見逃されたのはこのため。WebKit/WKWebView は実タッチでも同じ例外を投げる
  （メッセージ文言が 'The object can not be found here.' になる）。

## 根本原因（特定済み。推測で直さないこと）
1. 直接原因: index.html の setupInput 内 pointerdown ハンドラ（675行目付近）が
   `canvas.setPointerCapture(event.pointerId)` を無防備に呼んでいる。
   setPointerCapture は、対象 pointer がアクティブでない場合に NotFoundError を
   投げる仕様であり、WebKit/WKWebView ではタッチタップでも投げる。
2. 増幅要因: startGame の frame() が冒頭で
   `if (!byId("error").hidden) return;` とし、requestAnimationFrame を
   再予約せずに終了する。window の error リスナーはあらゆるエラーで
   バナーを表示するため、致命的でないハンドラ例外 1 回でメインループが
   永久停止し「フリーズ」になる。

## 要求する変更（index.html のみ）
1. **ポインタキャプチャの防御**: setPointerCapture の呼び出しを try/catch で
   包み、失敗してもドラッグ入力がそのまま継続できるようにする。
   （キャプチャは拡張機能であり、取れなくても pointermove/up の処理は
   従来どおり動くこと。pointer の状態管理は変えない。）
   他に setPointerCapture / releasePointerCapture の呼び出しがあれば同様に防御する。
2. **ループを致命的でないエラーで止めない**: frame() の停止条件を
   「バナーが表示されていること」から「frame() 自身の try/catch が
   例外を捕捉したこと」に変える。具体的には、frame 内 catch でのみ立つ
   致命フラグ（例: loopFailed）を導入し、早期 return はそのフラグのときだけにする。
   - showError の表示動作そのものは変えない。
   - ?selftest のエラー報告は維持すること: showError が selftest 出力へ
     「エラーあり：…」を書き込む既存ロジックを壊さない。selftest 中に
     frame 自身が例外を投げた場合は、従来どおり停止してエラー表示されること。
   - demo 側の frame ループにも同型の早期 return がある場合は同じ方針で揃える
     （ただし demo の動作仕様は変えない）。
3. キーボード移動は実測で正常だった（D 1秒保持 dx=160、SCHEMA 165px/s と整合、
   ArrowLeft 0.7秒 dx=-111）。**変更しないこと。**

## 受け入れ条件（自分の Node 自己検証でも確認して報告すること）
- tests/regression.mjs の観点（合成 pointerdown 繰り返し → pageerror なし・
  バナーなし・タイマー進行／実クリック・タップ無事／D・ArrowLeft の移動量／
  タッチドラッグ追従）を壊さない。
- 既存の ?selftest（完走＋不変条件アサーション6件）と ?demo（全6武器の
  SCHEMA ダメージ一致）が従来どおり合格する。
- 単一 HTML・依存ゼロ・外部リクエストゼロ・300KB 以下を維持。
- 変更は index.html の該当箇所のみ。差分は最小限に。

## 報告フォーマット
- 変更した行と変更内容（変更前→変更後）
- 自分の検証結果（何を実行し、何が合格したか）
- 触っていないこと（キーボード処理、SCHEMA 数値、sim/render 分離）の明言
