# Codex 指示書 66 — ホットフィックス Ver 2.1.1 (Issue #15、P0)

あなたはこのリポジトリの実装者です。実機（iPhone、X アプリ内ブラウザ =
WKWebView）で公開中の Ver 2.1.0 を開くと、読み込み直後に赤いバナー
「エラーが発生しました。 Script error.」が出るが、その後ゲームは正常に
遊べる、という報告への対応です。

原因の構造（調整側の分析）:
- `index.html` の <head> 内ブートストラップは、diagnostics.js 読み込み前に
  発生した全ての window error（capture）でバナーを出す。実行時エラー
  （event.target === window）にも致命/非致命の区別がない。
- ゲームのスクリプトは全て同一オリジンで、その実行時エラーは実メッセージを
  持つ。"Script error." は cross-origin スクリプトのエラーが詳細を伏せられた
  形であり、WebView がページへ注入するスクリプト等の、ゲーム外のエラーで
  発生する。つまり良性の外部エラーでバナーが誤作動している。
- 一方で自前スクリプトの読み込み失敗や本当の起動失敗では、バナーを
  出す必要がある（無言の黒画面は不可）。

変更してよいファイル: `index.html`, `js/diagnostics.js`,
`js/scenes/TitleScene.js`（バージョン表記の1行のみ）。
それ以外は変更しないこと。コミットしないこと。

## 実装内容

### 1. index.html の <head> ブートストラップ書き換え
- エラーを即バナー表示せず、`window.__prebootErrors` 配列へ
  {message, filename, opaque} を記録する。opaque の定義:
  message === "Script error." かつ filename が空。
- バナーを即時表示するのは「自前 <script> の読み込み失敗」
  （event.target が HTMLScriptElement）の場合だけにする
  （従来通り src をメッセージに使う）。
- 起動ウォッチドッグを追加する: window の load 後 6 秒時点で
  `window.Hoshikuzu?.game` が存在せず、バナーがまだ隠れている場合、
  バナーを表示する。メッセージは __prebootErrors のうち opaque でない
  最初のエラーの message（無ければ「読み込みエラー」）。
- recordError が既に存在する場合は従来通り何もしない（return）。

### 2. js/diagnostics.js — preboot エラーの取り込み
- 初期化時に `window.__prebootErrors` の内容を、非致命的エントリ
  （type: "preboot"）として errors.entries に取り込む
  （件数カウンタの扱いは既存の非致命的エラーと同じ）。
  取り込み後に配列は空にする。
- それ以外の既存の挙動（致命的エラーのバナー、フレームエラーの
  扱い、?demo のデバッグログ表示）は一切変えない。

### 3. バージョン表記
- `js/scenes/TitleScene.js` の `const version = "Ver 2.1.0"` を
  `"Ver 2.1.1"` に変更する（そのファイルはこの1行だけ変更する）。

## 受け入れ基準
- 構文が正しい（node --check / HTML として妥当）。
- 不透明な実行時エラー（"Script error."）ではバナーが出ない。
- 自前スクリプトの読み込み失敗ではバナーが出る。
- ゲームが起動しない場合はウォッチドッグがバナーを出す。
- 変更ファイルと確認方法を報告すること。
