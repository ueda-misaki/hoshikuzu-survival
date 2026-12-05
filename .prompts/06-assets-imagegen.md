# Codex 指示 06 — GPT 画像生成でスプライト素材を作る (品質ループ第1回・素材編)

リポジトリの PLAN.md（v2）/ SCHEMA.md / AGENTS.md を先に読むこと。
この指示の範囲は「画像生成と assets/ への配置」だけ。index.html のコードは変更しない。

## 生成ルール
- 画像生成は Codex の image generation 機能で1枚ずつ行う。生成に失敗したら同じ指示で
  1回だけ再試行し、それでも駄目なら正確なエラー文を報告に残す（代替生成器への切替禁止）。
- 生成された原画ファイルは Codex セッションフォルダに残し、そのコピーを
  assets/src/ に下記のファイル名で置く（原画を加工・再生成で置き換えない）。
- スプライト類は背景を完全な一色 #FF00FF（マゼンタ）で生成する。タイトル絵と背景は例外。

## 共通スタイルアンカー（全プロンプトに毎回含める）
"Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark."

## 生成リスト（6点）
1. assets/src/player.png — スプライト。星型の煎餅マスコット：金茶色の星型せんべいの体、
   笑顔、小さい腕、くすみピンクのリボン。中央に全身、#FF00FF 背景。
2. assets/src/enemy-slime.png — スプライト。焦げスライム：濃茶色の丸いスライム、
   少し焦げた頭頂、不機嫌だけど可愛い顔。#FF00FF 背景。
3. assets/src/enemy-golem.png — スプライト。煎餅ゴーレム：四角い煎餅の巨体、
   ひび割れた表面、海苔の帯、鈍重な顔。#FF00FF 背景。
4. assets/src/enemy-rice.png — スプライト。すばしっこい米粒：小さな白い米粒キャラ、
   頭にセージ色のハチマキ、元気な顔。#FF00FF 背景。
5. assets/src/gem.png — スプライト。小さな金の星の宝石（経験値ジェム）、
   キラキラした星型。#FF00FF 背景。
6. assets/src/title.png — タイトル絵（横長）。星煎餅マスコットが日本の煎餅工房を守る
   温かい場面。クリーム色の背景、敵たちが遠くに小さく近づく。文字は入れない。
7. assets/src/bg-pattern.png — 背景パターン。小さな花と星の控えめな繰り返し模様、
   クリーム地にごく薄いピンク/セージ。低コントラストでゲームの邪魔をしないもの。

## 報告に含めること
- 各ファイルの生成元パス（セッション側の原画パス）と assets/src/ のコピー先、寸法、バイト数。
- 失敗した生成があれば、その正確なエラー。
- コードは一切変更していないことの明言。
