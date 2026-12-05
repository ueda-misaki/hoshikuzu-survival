# Codex 指示書 29 — tools/perf-profile.mjs の入力駆動の修正 (Issue #11)

あなたはこのリポジトリの実装者です。`PLAN.md` の v7 節と `AGENTS.md` を前提とします。

## 問題（親側の実走で確認済み）
`node tools/perf-profile.mjs` が現行ビルドで
`Profiling failed: Circular touch drag did not move the player` となり計測できない。
同じビルド・同じ Chromium 環境で `tests/regression.mjs` の実タッチドラッグ
（touchStart → touchMove → 位置変化の確認）は PASS しているので、ゲーム側ではなく
**perf-profile 側の移動検証方法の問題**である。

## 原因の見立て（実ファイルで裏を取ること）
現行の検証は「円を描くドラッグを完了した後」に `world.movingPlayer` フラグを見ている。
円軌道は始点に戻るうえ、フラグはタッチ終了や向きの変化で落ち得るため、実際に
動いていても失敗判定になり得る。回帰テストは「タッチ継続中にプレイヤー座標が
変わったか」で判定している。

## 修正内容（tools/perf-profile.mjs のみ。他ファイルは触らない）
- 移動の検証を回帰テスト方式に改める:
  `__hoshikuzuDebug.state.player` の座標をドラッグ開始前に記録し、
  `touchStart`（中心）→ 一定方向へ `touchMove`（例: 左へ 90px）した**タッチ継続中**に
  座標が有意に（例: 10px 以上）変化したことを確認してから、ボス戦区間の
  継続入力（ゆっくりした往復や円運動でよい）に移る。
- 検証に使う閾値や手順はツール内の定数にまとめ、コメントで根拠（回帰テスト方式）を書く。
- それ以外の仕様（390×844、CPU 4倍スロットル、?demo からのボス召喚、
  警告開始から45秒の計測窓、p50/p95/p99 とドロップフレーム集計、--out の JSON、
  開始できない場合は理由を明示して終了コード 2）は変更しない。

## 検証（あなた自身で行うこと）
- 修正後に `node tools/perf-profile.mjs --out /tmp/perf-check.json` を**実走**し、
  標準出力のサマリ（p50/p95/p99、ドロップ数と比率、総フレーム数）の実数値を
  報告に含める。Chromium があなたの環境で起動できない場合は、その旨と
  `node --check` の結果を正直に報告する（推測で数値を出さない）。
- `git status` で tools/perf-profile.mjs 以外を変更していないことを確認する。

## 完了報告の形式
- 原因の確定内容（見立てが正しかったか、違えば実際に何だったか）。
- 変更点と、実走結果の実数値（または未確認である旨）。
