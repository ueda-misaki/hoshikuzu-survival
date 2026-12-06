# Codex 指示書 86 — 提灯スプライト (Issue #18、品質ループ第12回・WS-ASSETS)

あなたはこのリポジトリの実装者です。`.logs/i12/plan-v13.md` の **v13 節**と
`.logs/i12/schema-v13.md` の **「演出 (v13)」** を読んでから始めてください。
この指示の範囲は「画像生成と assets/ への配置」だけです。
**コードは一切変更しないこと。コミットしないこと。**

## 生成ルール（従来パイプラインの継承）
- 画像生成は Codex の image generation 機能で行う。失敗したら同じ指示で
  1回だけ再試行し、それでも駄目なら正確なエラー文を報告に残す
  （代替生成器への切替禁止）。
- 生成された原画は Codex セッションフォルダに残し、コピーを `assets/src/`
  に下記のファイル名で置く（原画を加工・再生成で置き換えない）。
- 背景は完全な一色 #FF00FF（マゼンタ）で生成する。

## 共通スタイルアンカー（プロンプトに毎回含める）
"Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark."
既存の小物（assets/src/prop-kiln.png など）と並べても作風が揃うこと。

## 生成リスト（1点）
1. `assets/src/prop-lantern.png` — 工房の提灯: クリーム色の丸い和紙の提灯が
   短い紐から下がっている小物。提灯の表面には星の模様（金色の小さな星が
   2〜3個）。温かい光を帯びた柔らかい色合い。文字は入れない（星の模様のみ）。
   中央に全身（提灯全体＋紐）、#FF00FF 背景。

## キーイングと出荷ファイル
原画を従来方式（Python PIL + numpy + scipy のマゼンタキーイング:
マゼンタ [250,7,249] からの距離で主体を抽出し、縁のマゼンタ汚染を
最近傍の内側色で置換、alpha を作る）で透過 PNG 化し、bbox で切り抜いて
長辺 128px 以下に縮小し、WebP (quality 85) で下記へ出すこと:
- `assets/prop-lantern.webp`

## 報告に含めること
- 生成した原画のセッションパスと、`assets/src/prop-lantern.png` /
  `assets/prop-lantern.webp` のファイルサイズ
- キーイング後の寸法と alpha の簡易チェック結果（四隅が透明であること）
