# Codex 追加修正指示 (Issue #5, GPT 独立レビューの実在指摘 1 件のみ)

前提: .prompts/04 の修正（setPointerCapture の try/catch、frame の loopFailed 化）は
適用済みで、実ブラウザ回帰テスト全合格済み。今回はその差分に対する
gpt-6.2-sol の独立レビューで「実在」と確認された 1 件だけを直す。
他の変更・リデザイン・数値変更は禁止。git commit / push はしないこと。

## 指摘（実在と照合済み）
setupInput では pointerdown で `pointer` を記録してからキャプチャを試みる。
キャプチャに失敗した場合（今回の修正で通常系になった経路）、マウスのドラッグが
キャンバス外で離されると pointerup がキャンバスに届かず、`pointer` が残留する。
すると次回以降の pointerdown が `if (pointer || ...)` で拒否され、
ドラッグ扱いの残留ベクトルがキーボード移動より優先され続ける（blur まで回復しない）。
※タッチは暗黙のポインタキャプチャで pointerup がキャンバスに届くため対象外だが、
マウス経路では実在する。

## 要求する変更（index.html の setupInput のみ）
- window に pointerup と pointercancel のフォールバックリスナーを追加し、
  追跡中の pointer と同じ pointerId のイベントが window まで来たら
  `pointer = null` にする。
- 既存の canvas 側 pointerup ハンドラの動作は変えないこと:
  通常経路では canvas ハンドラが先に処理して pointer を null にするため、
  window 側は no-op になる。demo の「タップでダミー配置 (place)」が
  二重発火したり、逆に発火しなくなったりしないこと
  （window リスナーでは place を呼ばない。状態クリアだけを行う）。
- 既存の pointercancel / lostpointercapture の canvas リスナーと競合しないこと。

## 受け入れ条件
- 自分の Node 自己検証で: キャプチャ失敗 → キャンバス外 pointerup (window 経由)
  → pointer がクリアされ、次の pointerdown が受理されることを確認する。
- ?selftest / ?demo の既存検証が従来どおり合格する。
- 変更は setupInput 内のみ、最小差分。キーボード処理・SCHEMA 数値・
  sim/render 分離・固定タイムステップは変更しない。

## 報告フォーマット
- 変更した行と変更内容（変更前→変更後）
- 自分の検証結果
