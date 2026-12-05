# Codex 指示書 33 — play-bot テレメトリ拡張 (Issue #12、品質ループ第7回・計測器先行)

あなたはこのリポジトリの実装者です。`PLAN.md` と `AGENTS.md` を前提とします。
本指示は **計測器（tools/play-bot.mjs）の拡張のみ** です。ゲーム本体
（js/ 配下、tests/、data.js、simulation.js）は **一切変更しない**。
変更してよいのは `tools/play-bot.mjs` だけ。git commit / push はしない。

## 背景
第7回はエスカレーション曲線の再設計であり、曲線の良し悪しを数値で判定するために
play-bot のテレメトリを先に拡張する。現行 play-bot はレベル/HP/死亡分布/武器取得率
しか出さない。以下を追加する。

## 追加する計測（ラン毎サンプルは既存の10秒間隔サンプルに相乗りする）
1. **生存敵数**: 各サンプル時刻の `world.enemies.used`（ボス含む全敵）。
2. **ウィンドウ DPS**: 累積 `world.damage` のサンプル間差分 / 10秒。
   初回サンプル（0秒）は DPS なし（null）。
3. **累積撃破数**: 各サンプル時刻の `world.kills`。
4. **進化イベント**: ラン中に各武器の `evolved` が false→true へ遷移した時刻を
   検出する（アップグレード選択直後に enabled の状態を走査すればよい）。
   ラン結果に `firstEvolutionAt`（最初の進化時刻、なければ null）と
   `evolutionCount`（ラン終了時点の進化済み武器数）を追加する。
5. **ボス到達/撃破**: `bossReached`（world.bossSpawnedAt が非 null になったか）、
   `bossKilled`（world.bossDefeated）、`bossKillSeconds`（撃破時刻 − ボス出現時刻、
   撃破した場合のみ。出現時刻は ticks から出す既存の時刻系に合わせる）。

## サマリへの追加（既存フィールドは壊さない・後方互換を保つ）
- progression の各サンプル行に `enemyMedian`（生存敵数の中央値）、
  `dpsMedian`（ウィンドウ DPS の中央値、null は除外）、`killsMedian` を追加。
- トップレベルに次を追加:
  - `evolution`: { firstEvolutionMedian（進化したランのみで中央値、該当なしは null),
    twoOrMoreRate（進化2つ以上で終えたランの割合）, meanCount }
  - `boss`: { reachedRate, killRateAmongReached, killSecondsMedian }
- 死亡分布・レベル/HP 四分位・武器取得率など既存の集計はそのまま維持する。

## 検証（あなたの側で実施し、結果を報告すること）
- `node tools/play-bot.mjs --runs 30 --out .logs/instruments-playbot-v8-baseline.json`
  を実行し、エラーなく完走すること。新フィールドが JSON に含まれ、値が妥当
  （例: 敵数が負でない、DPS が 0 以上、進化時刻が 0〜300 の範囲）であることを
  目視確認して報告に含める。
- 既存フィールドの値が拡張前と矛盾しないこと（シード固定のため、死亡分布と
  レベル中央値は従来ベースライン .logs/instruments-playbot-baseline.json と
  一致するはず。一致しない場合は理由を切り分けて報告する）。

## 禁止
- js/・tests/・PLAN.md・SCHEMA.md の変更。ポリシー（POLICY 定数）の変更。
- 計測のために sim の挙動へ手を入れること（読み取り専用で計測する）。
