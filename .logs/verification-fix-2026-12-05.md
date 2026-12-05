# Issue #5 修正検証ログ 2026-12-05（美咲・実ブラウザ: Hatch Chromium + puppeteer-core、file:// 実行）

## バグ再現（修正前）
- ユーザー iPhone アプリ内ブラウザ: 3 セッション中 2 回、プレイ中のフィールドタップで
  「エラーが発生しました。 NotFoundError: The object can not be found here.」バナー + フリーズ。
  タップなしのセッションは 74.7 秒まで正常進行。
- ローカル再現: 非アクティブ pointerId の pointerdown を #game-canvas に dispatch すると
  `NotFoundError: Failed to execute 'setPointerCapture' on 'Element': No active pointer
  with the given id is found.`（WebKit では文言が "The object can not be found here."）
  → バナー表示 → 時計が 1 秒で凍結（frame() がバナー表示中ずっと早期 return するため）。
- tests/regression.mjs 修正前: 14 項目中、合成 pointerdown の 3 項目が FAIL
  （pageerror 5 件・バナーあり・タイマー凍結）。他は全 PASS。

## 根本原因
1. setupInput の pointerdown（旧675行目）が `canvas.setPointerCapture(event.pointerId)`
   を無防備に呼ぶ。WebKit/WKWebView はタッチタップでも NotFoundError を投げる。
2. 増幅: frame() が #error 表示中ずっと早期 return し rAF を再予約しないため、
   致命的でないハンドラ例外 1 回でメインループが永久停止した。

## 修正（Codex 実施、美咲は指示と検証のみ）
- 実行メモ: 第5回は sandbox read-only で起動してしまい patch が拒否された
  （Codex はメモリ上の修正案の Node 検証まで実施）。同じ指示書のまま
  --sandbox workspace-write で再実行（第6回）して適用。安易な別案移行ではなく
  権限不足の是正＋同一指示のリトライ。
- 変更: (1) setPointerCapture を try/catch で防御。(2) frame() の停止条件を
  バナー表示から loopFailed（frame 自身の catch でのみ立つ）に変更。
  selftest 出力が「エラーなし」でエラー文を上書きしないよう updateUI に条件追加。
- GPT レビュー (gpt-6.2-sol) の実在指摘 1 件（キャプチャ失敗時の pointer 残留）を
  第7回で追加修正: window の pointerup/pointercancel フォールバックで ID 一致時に
  pointer をクリア（place は呼ばない、canvas ハンドラ優先で通常経路は no-op）。

## 修正後の実ブラウザ検証（全て file:// のローカルファイルで実施）
- tests/regression.mjs: **14 項目 ALL PASS**
  （合成 pointerdown×5 で pageerror 0・バナーなし・タイマー進行／実クリック+タップ無事／
  D 1秒 dx=163・ArrowLeft 0.7秒 dx=-112（SCHEMA 165px/s と整合）／タッチドラッグ追従／
  stale-pointer: キャプチャなしドラッグ動作・キャンバス外解放で停止・次の pointerdown 受理）
- ?selftest: 完走「生存147.2秒／撃破114体／Lv10」+ 不変条件アサーション 6 件全合格、pageerror 0。
- ?demo&selftest: 「デモ自己検証 30 件成功（全武器 × Lv 1〜5）／エラーなし」、pageerror 0。
- サイズ: index.html 50,577 バイト（300KB 以下）。外部リクエスト 0 件は従来どおり
  （単一ファイル・依存ゼロのまま）。

## キーボード移動について
- 実測で正常と確定: D 保持1秒で dx=160〜163（SCHEMA 165px/s、測定誤差内）、
  ArrowLeft 0.7秒で dx=-110〜-112（期待 -115）。修正不要として変更していない。
  iPhone 検証で「動いて見えなかった」のは短押し＋アプリ内ブラウザの
  キーボードフォーカス環境によるものと判断（根拠: 上記実測）。

## 未検証
- 先輩の iPhone 実機での実指タップ/ドラッグ（WebKit 実環境での最終確認）は未実施。
  ローカル Chromium では WebKit の例外文言そのものは再現できないが、例外の発生条件
  （非アクティブ pointerId への setPointerCapture）と凍結の連鎖は同一に再現・解消済み。
