# 指示 17: 回帰テスト「v3: demo button rush」のレース修正（Issue #8）

## 状況（親側の実ブラウザ検証で特定済み。ゲーム本体のバグではない）
- tests/regression.mjs の全54項目中、この1項目だけ FAIL（他は全 PASS、2回連続再現）。
- 切り分け結果: ?demo で「米粒ラッシュ発火」ボタン単体では正常（バナー表示、
  ステータスに「四方から」セリフ、米粒が出現）。ボス召喚→ラッシュの順でも、
  ラッシュ発火直後の約0.4秒だけ demoSnapshot.rice が false で、その後 true になる。
- 原因: rush の result() がフィードバック表示直後に demoSnapshot.rice を
  1回だけ読むため、最初の米粒スポーン（0.25秒間隔）とのレースになっている。
  crow / boss のチェックは waitForFunction で出現を待っているのに、rush だけ
  one-shot 読みになっているのが不整合。

## 修正内容（tests/regression.mjs のみ。index.html は変更しない）
- rush の result() を、crow/boss と同じ流儀で「demoSnapshot.rice が true になるのを
  waitForFunction（タイムアウト 3秒程度）で待ってから判定する」形に変える。
- アサーションの意味は弱めないこと: バナー (#arena-rush) 表示、ステータスに
  「四方から」を含むこと、実際に米粒が出現すること、の3点は維持する。
- 他の項目には触らない。

## 報告に含めること
- 変更箇所と変更内容
- node --check の結果（実ブラウザでの再実行は親側が行う。確認済みと書かないこと）
