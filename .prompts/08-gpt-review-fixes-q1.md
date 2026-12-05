# Codex 指示 08 — GPT 独立レビュー指摘の修正 (品質ループ第1回)

gpt-6.2-sol の独立レビューで実在を確認した指摘のみを直す。範囲外の変更はしない。
PLAN.md / SCHEMA.md は正本のまま（数値変更なし）。

1. index.html 敵ゴーレムの図形フォールバック (render 内、roundRect 使用箇所):
`ctx.roundRect()` を無条件で呼んでいる。iOS Safari 15.x 等では roundRect が無く、
WebP 読み込み失敗時に TypeError → frame の catch で loopFailed → ゲーム停止になる。
roundRect が無い環境では rect() 等の旧 API で同じ見た目になるようガードする。
他の roundRect 使用箇所があれば同様にガードする。
2. drawSprite のフラッシュ経路: 呼び出し毎に scratch canvas の
width/height を再設定して白シルエットを作り直している。スプライト毎に
白シルエットを1回だけ作ってキャッシュし、フラッシュ中はそれを描く。
render のプレイヤーフォールバックで毎フレーム作られる [-5,5] 配列も定数へ hoist する。
3. dropDust のプール満杯時の自動回収: 経験値は加算されるのに
拾得音が鳴らない。collectDust と同じ拾得サウンドイベントをキューする
（selftest 等の無音環境で壊れないこと）。
4. tests/regression.mjs に、frame() の外で起きた非致命的エラーで
エラーバナーが表示されても時計が進み続けることを確認するケースを追加する
（Issue #5 のフリーズ再発を検出できるように）。
5. tests/regression.mjs の bestGoldMedianX: 金ピクセルが見つからない
サンプル (median が null) のまま位置を比較して通ってしまう。サンプルが有効な
場合のみ比較し、無効ならその項目を FAIL として理由を表示する。

修正後に自分の検証ハーネスで?selftest が従来通り完走すること（生存189.8秒/撃破163/
Lv8、不変条件6件合格が期待値）と、デモ30件チェックが通ることを確認し、結果を報告する。
コミット・push はしない。
