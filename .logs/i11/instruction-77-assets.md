# Codex 指示書 77 — 新規敵スプライト3種 (Issue #17、品質ループ第11回・WS-ASSETS)

あなたはこのリポジトリの実装者です。`PLAN.md` の **v12 節** と `SCHEMA.md` の
**「敵 (v12)」** を読んでから始めてください。この指示の範囲は「画像生成と
assets/ への配置」だけです。**コードは一切変更しないこと。コミットしないこと。**

## 生成ルール（従来パイプラインの継承）
- 画像生成は Codex の image generation 機能で1枚ずつ行う。失敗したら同じ指示で
  1回だけ再試行し、それでも駄目なら正確なエラー文を報告に残す（代替生成器への切替禁止）。
- 生成された原画は Codex セッションフォルダに残し、コピーを `assets/src/` に
  下記のファイル名で置く（原画を加工・再生成で置き換えない）。
- 背景は完全な一色 #FF00FF（マゼンタ）で生成する。

## 共通スタイルアンカー（全プロンプトに毎回含める）
"Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark."
既存の敵（assets/src/enemy-slime.png / enemy-golem.png）と並べても作風が
揃うこと。既存スプライトを参照できる場合は作風アンカーとして使うこと。

## 生成リスト（3点）
1. `assets/src/enemy-charger.png` — 堅焼きダッシュ: 丸くて硬そうな堅焼き煎餅の
   キャラクター。焦げ茶色の円盤状の体、決意の怒り顔、横向きのスピード感のある
   ポーズ（少し前傾）、頭にセージ色のハチマキ。中央に全身、#FF00FF 背景。
2. `assets/src/enemy-spitter.png` — 醤油だれ壺: 濃い茶色の醤油だれが入った
   丸い陶器の壺のキャラクター。口を大きく開けて弾を吐く直前の顔、
   壺の口から醤油色の弾が少し見える。小さな手足つき。中央に全身、#FF00FF 背景。
3. `assets/src/enemy-splitgolem.png` — 三つ割りゴーレム: 四角い煎餅ゴーレムの
   体に大きく3本の割れ目（ひび）が入り、今にも3つに割れそうな姿。
   既存の煎餅ゴーレムと同系統だが、ひび割れと少し小柄なシルエットで区別できる
   こと。中央に全身、#FF00FF 背景。

## キーイングと出荷ファイル
原画を従来方式（Python PIL + numpy + scipy のマゼンタキーイング:
マゼンタ [250,7,249] からの距離で主体を抽出し、縁のマゼンタ汚染を
最近傍の内側色で置換、alpha を作る）で透過 PNG 化し、bbox で切り抜いて
長辺 256px 以下に縮小し、WebP (quality 85) で下記へ出すこと:
- `assets/enemy-charger.webp`
- `assets/enemy-spitter.webp`
- `assets/enemy-splitgolem.webp`
キーイングのスクリプトは作業用に書いてよいが、リポジトリには残さない
（/tmp に置く）。寸法とバイト数を報告すること。

## 簡易チェック（単枚スプライト用）
- 各出荷 webp について: 透過が効いている（四隅 alpha=0）、主体の alpha
  被覆率が極端でない、寸法が報告通り — を機械的に確認して数値を報告する。

## 報告に含めること
- 各ファイルの生成元パス（セッション側の原画パス）と配置先、寸法、バイト数。
- 失敗した生成があれば、その正確なエラー。
- コードは一切変更していないことの明言。
