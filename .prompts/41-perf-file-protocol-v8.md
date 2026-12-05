# Codex 指示書 41 — perf-profile の file:// 音声フォールバック許容 (Issue #12)

あなたはこのリポジトリの実装者です。変更してよいのは `tools/perf-profile.mjs`
だけ。git commit / push はしない。

## 背景と問題
実測で判明: file:// で開くと audio.js の BGM fetch が失敗し、合成エンジンへ
フォールバックする（これは設計通りの挙動で、失敗はデバッグログに
audio.music / audio.sample として記録される）。しかし perf-profile の
checkErrors は記録エントリが1件でもあれば計測を中止するため、
代表シナリオの計測が "Failed to fetch" で止まってしまった。

## 修正
- checkErrors で、**対象 URL のプロトコルが file: の場合に限り**、
  type が "audio.music" または "audio.sample" で message に "Failed to fetch"
  を含むエントリを許容する（それ以外のエントリは従来通り即エラー）。
  http(s): の対象では従来通り全エントリをエラーとする。
- 許容したエントリは計測レポートの workload かコンソール出力に
  「file:// のため音声ファイル読み込みをフォールバックで代替した」旨と
  件数を残す（黙って握りつぶさない）。
- startMusic のプローブ（合成メロディの発音観測）はフォールバック時にも
  従来通り機能するはずなので、その前提でよい。もし file:// では
  プローブ側にも調整が要る場合は、最小限の調整をして理由を報告する。

## 検証
- 引数パースと構文チェック。実測は親側で行う（あなたの環境では
  Chromium が起動できないため）。
