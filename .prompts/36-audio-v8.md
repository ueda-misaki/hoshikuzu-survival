# Codex 指示書 36 — Suno BGM 統合＋SE 強化 (Issue #12、品質ループ第7回・ランC)

あなたはこのリポジトリの実装者です。`PLAN.md` の v8 節と `SCHEMA.md` の
「音 (v8)」節が正本です。BGM の選定は親側で計測により完了しています
（.logs/suno/EVALUATION.md を読むこと）。

変更してよいファイル: `tools/loop-process.mjs`（新規）、
`tools/audio-analyze.mjs`、`js/audio.js`、`js/scenes/GameScene.js`、
`js/scenes/DemoPanel.js`（音楽フェーズ試聴ボタンの追加のみ）、
`assets/audio/`（生成物）。例外として **`js/simulation.js` の1点だけ**:
分裂スライムの撃破分岐で `world.soundEvents.add("split")` を追加する
（それ以外の sim 変更は禁止）。
**変更禁止**: js/data.js、js/selftest.js、WorldView/UIScene/BootScene、
index.html、js/main.js、PLAN.md、SCHEMA.md。git commit / push はしない。

## 1. tools/loop-process.mjs — ループ加工ツール（新規）
入力は assets/src/audio/ の Suno 原曲 MP3。ffmpeg は /usr/bin/ffmpeg を使う。
- BGM 3点（bgm-normal-source / bgm-tension-source / bgm-boss-source）:
  1. ffmpeg で f32le モノラル 22050Hz にデコードし、0.5秒窓の帯域ベクトル＋
     RMS 包絡を作る。
  2. ループ区間を探索する: 開始 ∈ [5, 60] 秒・長さ ∈ [40, 80] 秒（刻み 0.25秒）
     で、区間の頭 4秒と尾 4秒の帯域ベクトル列の相関が最大になる組を選ぶ。
  3. ffmpeg で区間を切り出し、尾 3秒と頭 3秒をクロスフェードして継ぎ目を
     作り（ループ再生で頭に戻る前提の加工）、loudnorm で -16 LUFS に
     正規化し、libvorbis q5 で assets/audio/bgm-{normal,tension,boss}.ogg に出す。
  4. 検証値を印字する: 選んだ開始/長さ、継ぎ目相関（目標 ≥ 0.5）、
     クリック比（継ぎ目 ±50ms の最大サンプル差分 ÷ 全体の中央値、目標 < 3）、
     出力 LUFS（目標 -16±1）、出力バイト数。
  目標未達なら探索範囲（開始/長さ）を広げて再試行し、それでも未達なら
  未達のまま印字して報告する（黙って通さない）。
- SFX 1点（sfx-bomb-source.mp3 → assets/audio/sfx-bomb.ogg）:
  ピーク位置を検出し、[ピーク-0.35秒, ピーク+1.6秒] を切り出して
  頭 10ms フェードイン・尾 0.4秒フェードアウト、-14 LUFS 正規化、Vorbis q5。

## 2. js/audio.js — ファイル BGM エンジン＋SE 強化
- **ファイル BGM**: start() の流れの中で assets/audio/bgm-*.ogg を
  fetch（相対パス）＋ decodeAudioData し、3つのバッファを保持する。
  再生は AudioBufferSourceNode の loop=true、フェーズごとに専用 GainNode、
  切替は 1.2秒クロスフェード。BGM 全体の音量は既存の music バスと
  MUSIC.volume の意味論を維持する。
- **フェーズ判定**: setIntensity(i, bossActive, timeSeconds) に第3引数を追加
  （旧シグネチャの呼び出しでも壊れない）。フェーズは boss（bossActive）>
  tension（timeSeconds ≥ 150 または i ≥ 0.7）> normal。
  setPhase(name|null) で強制指定（?demo 試聴用。null で自動に戻る）、
  phaseState() で現在フェーズを返す。
- **フォールバック**: fetch/decode のいずれかが失敗したら既存の合成 BGM
  エンジンを従来通り使う（レイヤー適応も従来通り）。失敗は recordError で
  記録のみ（バナーは出さない）。合成コードは削除しない。
- **SE の重ね強化**: SOUND_EFFECTS の各エントリが任意で noise 層
  （バンドパス付きノイズバースト）と sub 層（低域サイン）を持てる形にし、
  kill / hurt / level に SCHEMA「音 (v8)」の方針で層を足す。同時発音の
  上限会計（MAX_SOURCES / MAX_EFFECT_VOICES）は層のソースも数える。
- **新規 SE**: bomb（ノイズ 0.7秒の低域スイープ＋サブ 120→30Hz の落下。
  加えて assets/audio/sfx-bomb.ogg のサンプル層を、デコードできていれば
  併せて鳴らす）、warn（880Hz 矩形 0.07秒 ×2、間隔 0.12秒）、
  split（サイン 300→500Hz、0.06秒）。いずれも既存のジッターと上限の対象。
- ミュート/停止の意味論（toggle / stopMusic）はファイル BGM でも維持する
  （ミュートで全て止まり、復帰で現在のフェーズが再開する）。

## 3. js/scenes/GameScene.js
- setIntensity の呼び出しに world.time を第3引数として渡す。
- 中ボスの予告開始エッジ（enemy.burstWarnUntil が未来にセットされた瞬間）を
  検出し、そのフレームだけ world.soundEvents に "warn" を追加する
  （ボスの突進予告では鳴らさない — 中ボス専用とする。既存の予告表示は壊さない）。

## 4. js/scenes/DemoPanel.js — 音楽フェーズ試聴
- 既存の「音楽を再生」ボタンの流儀で、フェーズ試聴ボタン
  「音楽:通常」「音楽:後半」「音楽:ボス」「音楽:自動」を追加する。
  sound.setPhase() のみを使い、音楽が未開始なら開始も行う
  （ユーザージェスチャ内なので自動再生規制に触れない）。

## 5. tools/audio-analyze.mjs — ファイル計測の追加
- `--files` モードを追加: assets/audio/bgm-*.ogg を ffmpeg で解析し、
  トラックごとに統合 LUFS（loudnorm の測定値）、帯域比率、重心、
  オンセット密度（/分）を出す。
- PLAN v8 の音の事前登録目標（各トラック LUFS -16±2、後半とボスの
  高帯域比率が通常 +5pt 以上、後半のオンセット密度が通常 +10% 以上）の
  PASS/FAIL を自動判定して印字する。従来の合成計測モードは壊さない。

## 検証（あなたの側で実施し報告すること）
- `node tools/loop-process.mjs` の全出力（3トラック＋SFX の検証値）。
- `node tools/audio-analyze.mjs --files` の出力と目標判定。
- audio.js の変更が既存の ?demo レイヤートグル/ミュート契約を壊して
  いないことの確認（あなたの環境で可能な範囲。ブラウザ必須の確認は
  申し送りとして明記する）。

## 禁止
- SCHEMA に無い音量/フェーズ閾数の発明（閾値は SCHEMA「音 (v8)」と本指示書が正）。
- 合成エンジンの削除。外部リクエストの追加（音声は同一オリジン相対パスのみ）。
