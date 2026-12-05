# Codex 指示 09 — 回帰テストのバナー文言アサーション修正 (品質ループ第1回)

tests/regression.mjs の「non-fatal handler error」ケースで1件だけ FAIL になる:
 banner には「エラーが発生しました。 Script error.」と表示され、注入した
 Error のメッセージ文字列が含まれないため `banner.includes(message)` が落ちる。
 これは dispatchEvent のリスナー内で throw した例外が window.onerror に
 汎用文言で届くためで、ゲーム本体の欠陥ではない（時計が進み続ける本体の
 アサーションは PASS している）。

修正: エラーの注入方法を、イベントリスナー内 throw から
 `setTimeout(() => { throw new Error(message); })` 形式に変え、window.onerror に
 実際のメッセージが届くようにする。アサーション自体 (banner.includes(message) と
 時計進行の確認) は弱めない。ゲーム本体 index.html は変更しない。

変更後に、自分のハーネスで確認できる範囲 (テストの構文・該当ケースの意図) を報告する。
実ブラウザでの再実行は親側で行う。コミット・push はしない。
