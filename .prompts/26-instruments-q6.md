# Codex 指示書 26 — 計測器4点の構築 (Issue #11、品質ループ第6回・フェーズA)

あなたはこのリポジトリの実装者です。まず次を全部読んでください:
- `PLAN.md` の **v7 節**（本回の正本。特に「計測器」「事前登録する数値目標」）
- `AGENTS.md`（作業ルール）／ `SCHEMA.md`（数値の正本）

## 今回の範囲（厳守）
- 作るのは `tools/` 以下の計測器4点だけ。**ゲーム本体のコード（js/、index.html、
  assets/）は一切変更しない**。tools/ は GitHub Pages のゲームには載せない
  （index.html から参照しない）。
- 新規 npm 依存は追加しない。ブラウザ自動化は `tests/regression.mjs` と同じ流儀
  （`puppeteer-core` を import、実行パスは環境変数 `PUPPETEER_EXECUTABLE_PATH`、
  既定 `/opt/hatch/bin/hatch-chromium-sandbox`）。
- git commit / push はしない。完了報告は末尾の形式で。

## 計測器 1: tools/audio-analyze.mjs（純 Node、Chromium 不要）
目的: 音の品質を「雰囲気」でなく数値で測る。
- `node:vm` で `js/audio.js` を読み込む。実 AudioContext の代わりに **記録用フェイク** を
  `window.AudioContext` として注入する:
  - `createOscillator()` / `createGain()` は実ノードの代わりに記録オブジェクトを返し、
    `type`、`frequency` の setValueAtTime / exponentialRampToValueAtTime、
    gain の自動化イベント、`connect()` の接続関係（どの GainNode につながったか）、
    `start(t)` / `stop(t)` を全部記録する。GainNode に `.label` が設定されていたら
    それも保持する（将来のレイヤー帰属のため）。
  - `currentTime` はツール側の仮想時計。`state` は 'running'、`resume()` は解決済み
    Promise、`destination` はダミーノード。
  - audio.js は `setInterval` で音楽スケジューラを回す。ツールはフェイクタイマーを
    提供し、仮想時計を 10ms 刻みで進めながらタイマーを手動で発火させ、決定的に再現する。
- 駆動手順: `Hoshikuzu.setupSound(recordError)` を取得 → `start(true)` →
  フェーズごとに仮想時間を 12 秒進める。
  - `sound.setIntensity` が存在すれば calm (0.15,false) / combat (0.75,false) /
    boss (0.75,true) の3フェーズを測る。存在しなければ legacy として現行ループ
    1フェーズだけを測る（現行コードが対象なので今回は legacy になる想定）。
  - フェーズ切替時は `stopMusic()` 相当で前フェーズの発音を止めてから次へ。
    できない場合はフェーズごとに vm コンテキストを作り直してよい。
- 解析（フェーズごとに集計）:
  - 各発音イベントのエネルギー近似 = ピークゲイン² × 持続時間。周波数は
    ランプの時間平均で代表させ、帯域 bass <250 / mid 250–2000 / high 2k–8k /
    sparkle >8k に配分する（基本波ベースの近似であることを出力に明記）。
  - 帯域別エネルギー比率（dB 表示も併記）、スペクトル重心（エネルギー加重平均周波数）、
    統合 RMS 近似値、同時発音オシレータ数の最大値（区間スイープで算出）、
    バス/レイヤー別の発音数（接続チェーンと `.label` から帰属）。
- SE ジッターモード (`--se <name>` オプション): `sound.play()` に該当 SE 名を含む
  Set を渡す呼び出しを、gap を空けて50回行い、master バスへ出た発音の開始周波数と
  ピークゲインの列を採取し、平均・標準偏差・最小・最大を出す。
- 出力: `--out <path>` で JSON を保存し、標準出力には人間向けサマリ（フェーズ別の
  帯域比率・重心・RMS・最大同時発音数）を印字する。終了コードは正常時 0。

## 計測器 2: tools/sheet-check.mjs（Chromium 使用）
目的: スプライトシートのフレーム一貫性を機械判定する。
- 引数: `node tools/sheet-check.mjs <画像パス> <フレーム数> [--out <path>]`
  （シートは横一列・等幅フレームを前提とする）。
- Chromium のページ内で画像を読み、canvas に描いて `getImageData` で解析する。
  フレーム毎に: alpha 閾値（例: 16）を超える画素の bbox（x/y/幅/高さ）、
  alpha 加重の重心、alpha 被覆率（不透明画素/フレーム面積）、足元位置（bbox 下端 y）。
- 判定閾値（PLAN v7 の事前登録値。ツール内の定数として PLAN の値を写し、出典コメントを付ける）:
  bbox 幅・高さのばらつき ≤ 中央値の 12%、足元上下動 ≤ フレーム高の 4%、
  重心の水平ドリフト ≤ フレーム幅の 6%、alpha 被覆率の相対変動 ≤ 25%。
- 出力: フレーム毎の測定表＋各項目の PASS/FAIL＋総合判定。FAIL 時は終了コード 1。
  `--out` で JSON も保存する。PNG と WebP の両方に対応すること。

## 計測器 3: tools/perf-profile.mjs（Chromium 使用）
目的: 実機に近い負荷でのフレーム時間を測る。
- puppeteer-core で 390×844 のビューポートを開き、CDP
  `Emulation.setCPUThrottlingRate` で **CPU 4倍スロットル** をかける。
- ページ読み込み前に `evaluateOnNewDocument` で `requestAnimationFrame` を
  フックし、全フレームの時刻差分を `window.__frameTimes` に記録する仕掛けを注入する。
- ゲームの開始とボス戦区間への到達は、`tests/regression.mjs` の確立パターンを踏襲する
  （`?demo` を開き `__hoshikuzuDebug.button('demo-boss')` 相当でボスを召喚し、
  `__hoshikuzuDebug.state` で状態を監視する）。プレイヤー入力は、回帰テストの
  タッチドラッグのパターンを参考に、ボス戦の間ゆっくり円を描くよう定期的に送る。
- 計測区間: ボス出現（警告開始）から 45 秒間。その区間のフレーム時間について
  p50 / p95 / p99、>33.4ms のドロップフレーム数と比率、>50ms の数、総フレーム数を出す。
- 出力: 標準出力サマリ＋ `--out <path>` で JSON 保存。ゲームが開始できない/
  ボスに到達できない場合は、その旨を明示して終了コード 2（推測で数値を出さない）。

## 計測器 4: tools/play-bot.mjs（純 Node、Chromium 不要）
目的: 人間風ボットの自動プレイからテレメトリを取り、磨きの判断材料にする。
- `tests/regression.mjs --simulation` と同じ流儀で、`node:vm` に `js/data.js`、
  `js/diagnostics.js` のスタブ、`js/simulation.js`（必要なら `js/selftest.js`）を
  読み込み、`Hoshikuzu.createWorld` / `Hoshikuzu.simulate` / `Hoshikuzu.chooseUpgrade`
  を使って実時間なしで 300 秒ランを回す。
- ボットの移動ポリシー（固定。人間風）:
  - 基本: 吸引範囲の少し外も含め、最寄りの星屑（ジェム）の方向へ移動する。
  - 回避: 半径 140px 以内の敵について、距離の逆数で重み付けした反発ベクトルを加える
    （敵密度の高い方向から離れるカイト移動）。
  - ボス/エリートが近ければ反発を強める。端ではワールド内へ押し戻す。
  - ポリシーの定数はツール冒頭にまとめ、PLAN の記述と一致させる。
- アップグレード選択ポリシー（固定優先順位）: 進化候補 > 未所持武器 > 既存武器の
  強化 > ステータス系（速度/最大HP/吸引）。`world.choices` から該当するものを選ぶ。
- 記録（ラン毎）: 生存秒数、死亡したか、死亡時刻、**致死打を与えた敵種**
  （sim の状態から特定できる場合のみ。特定の仕組みが無ければ「不明」と記録し、
  近接していた敵種を参考値として併記してよいが、その場合は参考値であることを明記）、
  10秒ごとのレベルと HP、取得した武器と最終レベル/進化、撃破数。
- 集計（`--runs 30` 既定）: 30秒ビン別の死亡数、原因（敵種）別の死亡数、
  時刻別レベルの中央値、武器別の取得率、10秒ビン別の HP 中央値と第1/第3四分位。
- 出力: 標準出力サマリ＋ `--out <path>` で JSON 保存（ラン毎の生データも含める）。
  30ランが妥当な時間（目安 5分以内）で終わること。終わらなければステップ効率を
  見直し、その旨を報告する。

## 検証（あなた自身で行うこと）
- audio-analyze と play-bot は純 Node なので **必ず実走** させ、現行ビルドでの
  出力サマリを報告に含める（audio は legacy フェーズの数値、play-bot は30ランの集計）。
- sheet-check と perf-profile は、あなたのサンドボックスで Chromium が起動できない
  場合は無理に通そうとせず、`node --check` と、ブラウザ不要部分（引数処理・集計関数）の
  単体確認までを行い、「実ブラウザでの実走は未確認」と正直に報告する
  （実走確認は親側で行う）。起動できるなら実走結果も報告する。
- 既存ファイルを変更していないことを `git status` で確認して報告する。

## 完了報告の形式
- 作成したファイル一覧と、各ツールの使い方（コマンド例）。
- audio-analyze / play-bot の実走結果サマリ（実数値）。
- sheet-check / perf-profile の確認範囲（実走できたか、未確認か）。
- PLAN v7 の「計測器」節の各要件をどう満たしたか、満たせなかった点とその理由。
