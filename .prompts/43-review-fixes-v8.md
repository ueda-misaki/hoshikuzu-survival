# Codex 指示書 43 — GPT レビュー指摘と SCHEMA 逸脱の修正 (Issue #12、品質ループ第7回)

あなたはこのリポジトリの実装者です。`PLAN.md` v8 と `SCHEMA.md` が正本です。
独立 GPT レビュー（gpt-6.2-sol）の実在指摘と、親側のスクリーンショット
レビューで見つけた表示欠陥を修正します。git commit / push はしません。

## A. SCHEMA 逸脱の是正（数値の正本は SCHEMA）
1. `js/audio.js`: PHASE_FADE を 1.2 → **2.5**（SCHEMA 音(v8)）。
2. `js/audio.js`: 緊迫フェーズの強度閾値 0.7 → **0.55**。名前付き定数
   （例: TENSION_INTENSITY）にして、150 秒の時刻条件と並べる。
3. `js/data.js`: items.bomb に **dropChance: 0.35** を追加。
   `js/simulation.js`: エリート撃破時のボムドロップを
   `world.random() < DATA.items.bomb.dropChance` のときだけにする
   （中ボスの 100% ドロップとエリートのおにぎりは従来どおり）。
4. `tools/loop-process.mjs`: Vorbis 品質 `-q:a 5` → **`-q:a 4`**。

## B. 音の実在欠陥
5. `js/audio.js` play(): イベントの処理順を **bomb → warn → その他**
   （従来の定義順）にし、重要な合図が SE 枠（5）から溢れないようにする。
6. `js/audio.js`: ファイル読み込みの保留中は無音になる欠陥の修正。
   start() 時点で合成エンジンを先に鳴らし始め、fileBuffers の準備が
   できたら合成のスケジューリングを止めてファイルエンジンへ切り替える。
   読み込みが失敗したら合成がそのまま続く（現行のフォールバック契約）。
   切り替え時に音符が二重発音したり、タイマーが残ったりしないこと。
   あわせて、ファイル未使用時（フォールバック中）は setPhase の強制
   フェーズが合成ミックスにも対応するようにする
   （normal→calm、tension→intense、boss→boss のバンドを目安に、
   既存の MIX 定義を使う）。

## C. 演出の実在欠陥
7. `js/scenes/WorldView.js`: 画面シェイクの振幅に
   `DATA.feel.shake.amplitude` の定数ではなく **`world.shakeAmplitude`**
   （ボム時は 8 が記録されている）を使う。
8. `js/simulation.js` setPhase: phase が "playing" 以外へ移るとき
   slowRemaining を一律 0 にしているが、**"upgrade" への遷移では保持**
   する（ボムのスローが同ティックのレベルアップで消える欠陥）。
   defeat/clear 等では従来どおりクリアする。
9. `js/scenes/WorldView.js`: 密度 LOD にヒステリシスを持たせる
   （有効化は生存敵数 > 100、解除は < 90）。
10. `js/scenes/WorldView.js`: ダメージ数字の表示を整数に丸める
    （`−${Math.round(item.damage)}`。sim のダメージ計算は変えない）。

## D. 計測器の実在欠陥
11. `tools/loop-process.mjs`: 候補は一時ファイルへエンコードし、
    **検証を通過した候補だけを最終パスへ公開**する。通過候補が無い
    場合は非ゼロで終了し、最終パスを変更しない。ただし
    `--waive <指標名>`（例: `--waive click`）が明示された指標は
    未達でも公開を許可し、その旨を出力に明記する（LUFS と相関は
    waive 不可とする）。公開した候補の指標を最後に印字する。
12. `tools/perf-profile.mjs`: startMusic のプローブを両エンジン対応に
    する。ファイル BGM が有効な場合はループ再生中の BufferSource の
    開始を、合成の場合は従来どおり triangle の開始を観測し、
    どちらで計測したかをレポート（workload）に記録する。
13. `tools/play-bot.mjs`: G8 の分母を「150 秒時点で生存していたラン数」
    にする（summary.midboss に到達率の分母も記録する）。Lv10 到達時刻は
    10 秒サンプルからの推定ではなく、ティック単位の正確な初回交差時刻を
    ランごとに記録して中央値を出す（summary に lv10MedianSeconds を追加）。

## E. バージョン
14. `js/scenes/TitleScene.js`: バージョン表記を **Ver 1.7.0** にする。
15. `tests/data-baseline-v7.json` を再生成する（dropChance の追加に伴う）。

## 検証（あなたの範囲で）
- `node tests/regression.mjs --simulation` 全 PASS。
- `node tools/loop-process.mjs --waive click` を実行し、3 トラックを
  q4 で再生成して公開できたこと、各トラックの指標（相関・LUFS・
  クリック比・バイト数）を報告する。SFX は再生成しない。
- `node tools/audio-analyze.mjs --files` の目標判定を報告する。
- play-bot 30 ランを再実行し（`.logs/instruments-playbot-v8-final.json`）、
  G1–G8 の要約（lv10MedianSeconds と midboss の分母を含む）を報告する。
- 音声エンジンの切り替え（項目6）は、あなたの検証用ハーネス等で
  「保留→合成が鳴る→準備完了→ファイルへ切替」「失敗→合成が続く」を
  確認できる範囲で確認し、方法と結果を報告する。
