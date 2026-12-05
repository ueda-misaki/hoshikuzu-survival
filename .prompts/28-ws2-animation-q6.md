# Codex 指示書 28 — WS2: 実フレームアニメーション (Issue #11、品質ループ第6回)

あなたはこのリポジトリの実装者です。まず次を全部読んでください:
- `PLAN.md` の **v7 節**（本回の正本。所有マップ、インターフェース契約、
  シート閾値、リスク登録簿とフォールバック）
- `AGENTS.md` / `ARCHITECTURE.md`
- 過去の素材生成の指示書 `.prompts/06-assets-imagegen.md`、`.prompts/14-assets-effects.md`、
  `.prompts/20-assets-presentation.md`（スタイルアンカーとマゼンタキーイングのパイプライン）

## 所有範囲（厳守）
- 変更してよいのは **`assets/`（新規シートと `assets/src/` の原画）、
  `js/scenes/BootScene.js`、`js/scenes/WorldView.js` だけ**。
  それ以外のファイル（tools/ を含む）は変更しない。計測器のバグらしきものは直さず報告する。
- **バランス数値は一切変更しない**。git commit / push はしない。
- 作業場所はこのワークツリー（ブランチ ws2-anim）内だけ。

## 手順 1: スプライトシートの GPT 生成
既存スプライトを一貫性アンカーとして、次
...[truncated 5269 chars]