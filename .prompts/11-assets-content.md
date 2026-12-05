# Codex 指示 11 — GPT 画像生成で新規スプライトを作る (品質ループ第2回・素材編)

リポジトリの PLAN.md（v3）/ SCHEMA.md / AGENTS.md を先に読むこと。
この指示の範囲は「画像生成と assets/ への配置」だけ。index.html のコードは変更しない。

## 生成ルール（第1回 .prompts/06 と同じ）
- 画像生成は Codex の image generation 機能で1枚ずつ行う。生成に失敗したら同じ指示で
  1回だけ再試行し、それでも駄目なら正確なエラー文を報告に残す（代替生成器への切替禁止）。
- 生成された原画ファイルは Codex セッションフォルダに残し、そのコピーを
  assets/src/ に下記のファイル名で置く（原画を加工・再生成で置き換えない）。
- スプライトは背景を完全な一色 #FF00FF（マゼンタ）で生成する。

## 共通スタイルアンカー（全プロンプトに毎回含める。第1回と同一）
"Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark."

## 生成リスト（3点）
1. assets/src/enemy-boss.png — スプライト。ボス「大焦げゴーレム王」：煎餅ゴーレムの
   巨大版。より大きく威厳があり、焦げ色が濃く、金の星型の王冠（または金の帯）、
   ひび割れが多く、怒っているけど可愛い顔。既存の enemy-golem と同じキャラの
   王様版だと一目で分かること。#FF00FF 背景。
2. assets/src/enemy-crow.png — スプライト。敵「焼き海苔カラス」：黒い海苔をまとった
   カラス。体が海苔の黒、くちばしは金茶色、横向きで翼を広げて飛んでいる姿勢
   （横方向に飛ぶ敵なので横向き必須）。速そうな表情。#FF00FF 背景。
3. assets/src/item-onigiri.png — スプライト。回復アイテム「回復おにぎり」：
   三角おにぎり（白いご飯＋黒い海苔）、上に小さなセージ色の葉か梅干しの赤い点、
   ほんのり湯気。回復アイテムと分かる優しい見た目。#FF00FF 背景。

## 透過化と WebP 化（第1回 run9 と同じパイプライン）
- 第1回で確立した方法（.logs/codex-run9.log と当時の処理を参照）: マゼンタ背景を
  色距離キーイングで抜き、最大連結領域でトリミングし、デスピルして透過 PNG 化、
  ゲーム用に WebP へ変換して assets/ 直下に置く:
  assets/enemy-boss.webp / assets/enemy-crow.webp / assets/item-onigiri.webp
- 変換後の寸法は既存スプライトと同程度（長辺 256px 目安）にそろえる。
- 変換はスクリプトで行い、スクリプトと処理内容を報告に残す。原画 (assets/src/) は
  一切加工しない。

## 報告に含めること
- 各ファイルの生成元パス（セッション側の原画パス）と assets/src/ のコピー先、寸法、バイト数。
- WebP の寸法とバイト数。失敗した生成があれば、その正確なエラー。
- コードは一切変更していないことの明言。
