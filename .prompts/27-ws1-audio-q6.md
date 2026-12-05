# Codex 指示書 27 — WS1: 適応型ミュージックエンジン＋SEジッター (Issue #11、品質ループ第6回)

あなたはこのリポジトリの実装者です。まず次を全部読んでください:
- `PLAN.md` の **v7 節**（本回の正本。設計柱、所有マップ、インターフェース契約、
  事前登録の数値目標A1–A5、リスク登録簿）
- `AGENTS.md` / `SCHEMA.md` の「音 (sound)」節
- `js/audio.js`（現行実装）と `tools/audio-analyze.mjs`（計測器。使い方と出力形式）

## 所有範囲（厳守）
- 変更してよいのは **`js/audio.js` と `js/scenes/GameScene.js` だけ**。
  それ以外のファイル（tools/ を含む）は変更しない。計測器にバグらしきものを見つけたら
  直さず、報告に書くこと。
- **バランス数値は一切変更しない**（js/data.js には触らない）。git commit / push はしない。
- 作業場所はこのワークツリー（ブランチ ws1-audio）内だけ。

## 実装 1: 4層の適応型ミュージックエンジン（js/audio.js）
現行の単層アルペジオを、次の4層構造に作り替える。各層は独立した GainNode を持ち、
全て既存の music バスへ接続する。各 GainNode には帰属ラベルとして
`.label` プロパティ（'percussion' / 'bass' / 'melody' / 'sparkle'）を設定すること
（audio-analyze がバス帰属を辿るための契約）。

- **melody**: 現行のアルペジオ（MUSIC.notes、112 BPM、triangle）をそのまま担う層。
  常時 ON。既存の聞き心地を壊さない。
- **bass**: メロディのルートを担う低音層。メロディ進行からルート音を導き
  （例: 4ステップごとにそのステップの音を2オクターブ下げて長めの包絡で鳴らす）、
  sine または triangle で鳴らす。強度でゲインが変わる（calm では小さく、boss で最大）。
- **percussion**: 打楽器層。キック（sine の 120→40Hz ピッチドロップ、拍頭）と
  ハット（ノイズバーストを短く切ったもの。ノイズは AudioBuffer を一度だけ生成して
  再利用する）で構成する。**calm では完全に OFF**。強度が上がるとパターンの密度が
  上がる（ランダムではなく、強度で切り替わる決定的なステップマスクで実装すること —
  計測の再現性のため）。boss ではタム的な低音パーカッションを足してよい。
- **sparkle**: 高音の装飾層。メロディ音の +24 半音などを短い減衰で散らす。
  強度が中以上でのみ入り、boss では時折アルペジオ的な走句を足してよい。

強度インターフェース（PLAN v7 の契約）:
- `sound.setIntensity(i, bossActive)` を新設する（i は 0..1 にクランプ）。
  層ゲインは `setTargetAtTime` 相当で滑らかに追従させ、クリックノイズを出さない。
- 層の有効/無効とゲイン配分は強度の関数として定数表で定義する（マジックナンバーを
  散らさず、名前付き定数にまとめる）。目安:
  - calm (i < 0.3): melody のみ（bass はごく小さく）、percussion OFF、sparkle OFF。
  - combat (0.3 ≤ i < 0.8): bass 中、percussion 密度 中、sparkle 小。
  - intense / boss (i ≥ 0.8 または boss): bass 最大、percussion 密度 高、
    sparkle 中。boss は bass をさらに強調する。
- レイヤートグル API: `sound.setLayer(name, on)` と `sound.layerState()` を実装する
  （?demo からの操作用。off にした層は強度計算より優先して無音にする）。

音量と CPU の上限:
- music バス全体のゲインは現行の MUSIC.volume（0.11）を上限とし、層を重ねても
  SCHEMA の「ゲイン 0.15 以下」を守る。フェーズ間で統合 RMS が ±3dB 以内に
  収まるよう層ゲインを調整する（目標A4）。
- 同時発音オシレータ数（SE 込み）の上限は **24**。発音管理を一元化し、上限を
  超える新規発音は間引く（音楽の主旋律を優先する方針を定数名とコメントで明示）。

## 実装 2: SE のジッター（js/audio.js の play()）
- SE（master バスへの発音）ごとに、開始/終了周波数を **±3% 以内**、
  音量を **±15% 以内** でランダムに揺らす。同じ SE の連打が機械的に聞こえないようにする。
- ジッターは SE のみに適用し、BGM 層には適用しない。既存の gap（間引き）仕様と
  同時発音上限（voices 5）の挙動は壊さない。

## 実装 3: 強度フィード（js/scenes/GameScene.js）
- 250ms 間引きで、プレイヤー近傍（半径 320px）の生存敵数を数え、
  `i = min(1, 敵数/18)` と `bossActive = world.boss?.active` を
  `this.sound.setIntensity(i, bossActive)` に渡す。world は読取専用。
- 呼び出しは既存の `sound.play` と同じ try/catch＋recordError の流儀で守る。
  selftest モード（this.sound が null）では何もしない。

## 検証（あなた自身で行うこと）
- `node tools/audio-analyze.mjs` を実走し、**目標A1–A5 が全て満たされるまで**
  層ゲイン/マスクを調整して反復する（これが本指示の中核。数値が合わない状態で
  完了にしない）。SE ジッターは `node tools/audio-analyze.mjs --se kill` 等で確認する。
  - 注意: 計測は基本波ベースの近似であり、ノイズ（ハット）は周波数を持たない。
    ハットのエネルギーを帯域へどう配分するかは計測器の仕様に従う。もし計測器が
    ノイズ発音を記録できない等の問題があれば、直さず報告に明記すること
    （その場合はパーカッションを有音程の打楽器のみで構成する判断もあり得るが、
    その判断と理由も報告に書くこと）。
- `node --check` で両ファイルの構文確認。可能なら `node tests/regression.mjs
  --simulation` も回す（Chromium が必要な本体回帰は親側で行うので、未実施なら
  その旨を正直に書く）。
- `git diff --stat` で所有外ファイルを変更していないことを確認する。

## 完了報告の形式
- 変更ファイル一覧と、層構造・強度マッピングの定数表の説明。
- audio-analyze の **before（legacy）/ after（calm/combat/boss）の実数値** と、
  目標A1–A5 の達成判定を1つずつ。
- SE ジッターの実測（標準偏差と変動幅）。
- 未確認項目があれば正直に書くこと（推測で合格にしない）。
