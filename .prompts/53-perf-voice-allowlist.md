# Codex 指示書 53 — perf-profile の音声フォールバック許可リストに voice を追加 (Issue #13、品質ループ第8回・修正ラン3)

あなたはこのリポジトリの実装者です。変更してよいファイルは `tools/perf-profile.mjs` のみ。
PLAN.md / SCHEMA.md は変更しない。git commit / push はしない。

## 症状
調整側が `node tools/perf-profile.mjs`（file://）を実行すると、ワークロード
準備の "start music with a field tap" で失敗する。原因は checkErrors の
allowAudioFallback フィルタが `audio.music` / `audio.sample` の
"Failed to fetch" だけを許容し、v9 で追加された `audio.voice.*` の
読み込み失敗（file:// では設計上想定済みのフォールバックで、記録のみが
仕様）が素通りして致命扱いになること。

## 修正
- checkErrors のフィルタに、type が `audio.voice` で始まり message が
  "Failed to fetch" を含むエントリも許容対象に加える（既存2種と同じ扱い）。
  それ以外のエラーは従来通り致命として扱う（緩めすぎない）。
- 修正後、代表シナリオを1回実行して、ワークロード準備を通過することだけ
  確認する（Chromium が起動できない環境なら、その旨を報告に明記する。
  その場合は node --check と差分の提示で代替する）。

## 完了報告
- 変更箇所と、確認結果（または未確認の理由）を簡潔に。
