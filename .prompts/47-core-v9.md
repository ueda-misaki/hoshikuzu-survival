# Codex 指示書 47 — コアシステム実装 (Issue #13、品質ループ第8回・WS-CORE)

あなたはこのリポジトリの実装者です。まず `PLAN.md` の **v9 節**（特にファイル
所有マップとインターフェース契約）と `SCHEMA.md` の **「奥義 (v9)」「メタ成長
(v9)」「エンドレス (v9)」「ボイス (v9)」「不変条件」各節** を全部読んでください。
数値は SCHEMA が正本です（本指示書と食い違う場合は SCHEMA が勝ちます）。

変更してよいファイル: `js/data.js`（v9 名前空間の追加と、メタ費用の再スケール
分のみ。**既存の名前空間の数値は1つも変えない**）、`js/simulation.js`、
新規 `js/save.js`、`js/selftest.js`、`tools/play-bot.mjs`。
**変更禁止**: js/audio.js、js/scenes/ の全ファイル、index.html、js/main.js、
PLAN.md、SCHEMA.md、tests/（統合ランが扱う）。git commit / push はしない。

描画・UI・音は後続ランが行います。本ランは sim・データ・セーブ・検証ハーネスに
集中し、Node レベルの検証（play-bot / selftest のロジック部）が通る状態にすること。

## 1. data.js（SCHEMA v9 の転記。ロジック側に数値を直書きしない）
- `ultimates`: {gauge: {max:100, chargePerDust:1.2, bossDamageCap:700},
  senbei: {name:"ドリル・ランページ", damage:90, trips:3, speedScale:1.6, radius:54},
  vacuum: {name:"真空ドラム・フィナーレ", damage:150, bossDamage:500, range:950, duration:0.7, knockback:520},
  marimba: {name:"ノートストーム", count:48, perSecond:30, damage:26, turnRate:4.5},
  orb: {name:"フォールダウン", count:20, damage:110, radius:70, duration:1.2},
  laser: {name:"ギガビーム", tickDamage:24, tickInterval:0.1, length:900, width:26, duration:1.4},
  sugar: {name:"ホワイトアウト", dps:30, slowScale:0.35, duration:3.0, tickInterval:0.5}}
- `meta`: {currency:"dust", nodes: {speed:{name:"足腰強化", max:5, per:0.03, costs:[120,220,360,540,760]},
  magnet:{name:"星屑マグネット", max:5, per:12, costs:[120,220,360,540,760]},
  hp:{name:"体力増強", max:5, per:10, costs:[150,280,450,650,900]},
  xp:{name:"星屑の目利き", max:5, per:0.04, costs:[150,280,450,650,900]},
  armor:{name:"工房エプロン", max:4, per:0.94, costs:[250,500,800,1150]},
  startLevel:{name:"見習い卒業", max:2, per:1, costs:[700,1400]},
  revive:{name:"窯の加護", max:1, per:0.5, costs:[1800], radius:180, invuln:2},
  ultRate:{name:"奥義の心得", max:4, per:0.12, costs:[180,350,550,800]}}}
  （費用は後述の経済計測で再スケールされうる初期値）
- `endless`: {spawnDecay:0.97, spawnFloor:0.12, hpGrowth:1.06, per:10,
  midbossEvery:240, midbossFirst:360, midbossHpScale:1.8,
  bossEvery:240, bossFirst:480, bossHpScale:2}
- `save`: {key:"hoshikuzu-survival-save", version:1, recordsMax:5}
- `voice`: ライン定義 {levelup:{cooldown:10}, ult:{cooldown:0},
  bosswarn:{cooldown:0}, midbosswarn:{cooldown:0}, clear:{cooldown:0},
  death:{cooldown:0}, revive:{cooldown:0}, endless:{cooldown:0}} と
  {gain:0.9, duck:0.6}（再生側は後続ラン。本ランは DATA のみ）
- `presentation` への追加: cutin {life:0.8, widthRatio:0.35}、
  glow {gemSize:34, ultSize:220, alpha:0.55}、bossAnim {frameRate:5}。
  tintPhases の最終段の置き換え（SCHEMA「演出 (v9)」通り:
  {until:270, color:0x46284e, alpha:0.12} と {until:Infinity(表現は大きな数値で),
  color:0x2a0f2e, alpha:0.16}）も presentation の変更として許可する
  （これは演出定数であり、凍結対象のバランス数値ではない）。
  最終フェーズのボス脈動 +0.05 は UIScene 側の後続ランが tintPhases の値から
  判定できるよう、presentation.finalPhaseFrom = 270 を追加する。

## 2. js/save.js（新規）— セーブモジュール
- `window.HoshikuzuSave` を公開する（Node の vm でも読み込めるよう、
  window/globalThis への代入と localStorage の遅延参照にし、ストレージは
  `HoshikuzuSave._storage` として差し替え可能にする）。
- API: load() / data（現在値）/ save() / earn(result) / buy(nodeId) /
  resetAll() / mods() / recordEndless(rec) / settings の読み書き。
- 仕様は SCHEMA「メタ成長 (v9)」のセーブ節そのまま: 形の検証、破損時は
  退避キー `hoshikuzu-survival-save-corrupt-<unix秒>` に生データを残して
  初期化、version 移行ガード（移行関数の表を持ち、未知の新 version は
  壊さず読み取り専用扱いにして上書きしない）。
- earn(result): result = {dust, cleared, died, time, endlessRecord?} を受け、
  dust 加算（1回のランにつき呼び出し側が1回だけ呼ぶ契約。二重加算の
  ガードとして earn は呼び出しごとに加算する素直な実装でよい）、
  stats 更新、cleared なら endless.unlocked = true、endlessRecord が
  あれば recordEndless で挿入する。
- mods(): SCHEMA の契約通り {speedMul, magnetAdd, hpAdd, xpMul, armorMul,
  startLevel, revive, ultRateMul} を返す。全レベル0で完全中立。
- buy(): dust 不足/最大レベルでは false を返し、何も変えない。成功時は
  費用を引いてレベルを上げ、即 save() する。

## 3. simulation.js — createGame の拡張と新システム
- `createGame(width, height, random, lineCounts, options)` とし、
  options = {mode:'normal'|'endless', mods} を受ける（省略時は従来通り
  normal・完全中立）。createWorld にも mods/mode を伝播させる。
  world に次を追加: mode, mods（解決済みの数値）, xpCarry, dustCollected,
  reviveUsed, reviveAt（最後の復活時刻、無ければ null）,
  ult {charge:0, max:100, firedCount:0, lastFired:null, active:null,
  robin:0, capUsed:0, pendingNotes:0, noteTimer:0, starfalls:[]},
  endless {bossCycle:0, midbossCycle:0}, draftPending。
- プレイヤー初期値への mods 適用: 最大HP = player.hp + hpAdd（現在HPも同値）、
  速度基礎 = player.speed × speedMul、吸引 = player.magnet + magnetAdd。
  ラン内アップグレードとの合成順は SCHEMA 通り（基礎＋メタ → ラン内倍率）。
  既存コードのプレイヤー速度/吸引の参照方法を確認し、基礎値を world 側に
  保持して合成すること（DATA を書き換えない）。
- XP: ジェム回収と溢れ自動回収の両経路で、値 × xpMul ＋ xpCarry の
  整数部を world.xp に加え、端数を xpCarry に残す共通ヘルパ gainXp を作る。
  両経路とも world.dustCollected に **元の値**（倍率なし）を加算する。
- 被ダメージ: hurtPlayer のダメージに armorMul を掛ける。
- 復活: hurtPlayer で HP が 0 以下になる時、mods.revive かつ未使用なら
  死亡させず HP = 最大HP × revive.per（0.5）、reviveUsed = true、
  reviveAt = world.time、無敵時間を invuln（2秒）に設定し、半径 180 の
  敵へノックバック（既存のノックバック機構を使う）、敵弾プールを全て
  解除する。phase は playing のまま。
- 開始ドラフト: mods.startLevel > 0 の場合、createGame 直後の world は
  phase "upgrade" で choices が生成済み、draftPending = startLevel とする。
  chooseUpgrade の完了時に draftPending > 0 なら再度 choices を生成して
  "upgrade" を続け、0 になったら phase "playing" に移る（時刻は 0 のまま、
  スポーンは phase が playing でない間は進まない既存の仕組みを使う）。
  進化候補の最低1枠保証など既存の候補規則はドラフトでも同一に適用する。
- 奥義:
  - 撃破時（撃破クレジットの経路）: 進化所持が1つ以上ある場合に限り
    ult.charge += 敵の星屑値 × chargePerDust × ultRateMul（上限 100 で
    クランプ）。敵の星屑値は dropDust と同じ規則（エリートは events.elite.dust）。
  - 発動: simulate のステップ末尾で charge >= 100 なら発動する。
    対象は所持進化の取得順（world.enabled の挿入順）から ult.robin で
    ラウンドロビンに選び、robin を進める。charge = 0、firedCount++、
    lastFired = {weapon, at: world.time}、capUsed = 0 にし、武器別の効果を
    適用する。効果の時間管理が必要なものは ult.active = {weapon, t:0,
    duration} を持つ。
  - ボス級（boss/midboss/elite）への奥義ダメージは ultDamage ヘルパを通し、
    capUsed と bossDamageCap で 1発動あたりの合計を制限する（真空奥義の
    ボス固定 500 もこのヘルパを通す）。
  - 武器別効果（SCHEMA「奥義 (v9)」の数値通り）:
    - senbei: 専用ショット（kind "ultdrill"、半径 54、ダメージ 90、貫通、
      弾速 ×1.6、帰還を trips=3 回繰り返して消える）を updateShots に追加。
      既存 senbei ショットの往復機構を拡張し、通常弾の挙動は変えない。
    - vacuum: 即時に半径 950 内の全敵へ適用（通常敵は damage 150＋
      外向きノックバック 520、ボス級は ultDamage で 500）。active は
      描画用に duration 0.7 を残す。
    - marimba: ult.pendingNotes = 48 をセットし、simulate で
      perSecond=30 の間隔で誘導音符（既存 marimba の誘導弾の仕組み、
      turnRate 4.5、damage 26）を発射する。
    - orb: 発動時点の生存敵から最大 20 体をランダムに選び（world.random を
      使う）、ult.starfalls に {x, y, at: time + i×(duration/20)} を積む。
      simulate で到達したものから半径 70 内の敵へ damage 110（ボス級は
      ultDamage）を適用する。
    - laser: active の間（1.4秒）、自機を中心に角度が 2π/1.4秒 で回転する
      ビームを持ち、tickInterval ごとに、ビーム上（長さ 900、幅 26 の
      矩形近似で判定）にいる敵へ tickDamage を与える（ボス級は ultDamage）。
      ビーム角度は ult.active に保持し render が読める形にする
      （active.angle を毎ステップ更新）。
    - sugar: active の間（3.0秒）、全敵の移動速度に slowScale を掛け
      （既存の鈍足機構があれば合成し、上書きしない）、tickInterval ごとに
      全生存敵へ dps × tickInterval のダメージを与える（ボス級は ultDamage）。
  - 奥義で倒した敵は通常の撃破経路（burst/星屑/コンボ）を通すこと。
- エンドレス:
  - spawnIntervalAt / hpScaleAt は従来通り（〜300秒）エクスポートを維持し、
    追加で endlessSpawnIntervalAt(t) / endlessHpScaleAt(t) をエクスポート
    する（SCHEMA「エンドレス (v9)」の式）。simulate のスポーン/HP計算は
    world.mode で分岐し、エンドレスでは新式を使う。
  - クリア遷移: mode が normal の時だけ 300秒で clear にする。エンドレスでは
    300秒到達時に world.endlessPassed300 = true を立てて継続する
    （バナー/ボイスは後続ラン）。
  - 周期ボス: エンドレスで時刻が midbossFirst + midbossEvery×index /
    bossFirst + bossEvery×index に達したら、通常の spawnMidboss/spawnBoss を
    HP 倍率つきで呼ぶ。HP 倍率は spawn 関数に options で渡せるよう拡張し
    （既存呼び出しの挙動は不変）、倍率は DATA.endless の式で計算する。
    world.endless の周期カウンタを進める。同時に同種が生存中なら次周期まで
    ずらす（重ねて出さない）。
  - 通常モードの出現（150秒中ボス/240秒ボス）は両モード共通で従来通り。

## 4. selftest.js — 不変条件の追加
既存の不変条件に加え、次を検証して結果に含める:
- 奥義: 進化未所持ではゲージが増えない／進化所持で撃破を重ねると
  ゲージが増え、100 で発動して 0 に戻る／ラウンドロビン順／ボス級への
  奥義ダメージが 1発動 700 以下。
- メタ中立性: mods 全0の createGame が従来の初期値（HP/速度/吸引）と
  完全一致する。
- XP 倍率: xpMul 2.0 のモックで gainXp の端数保持が正しい。
- 復活: revive ありで致死ダメージを受けても phase が playing で、
  HP が 50% になり、2回目は死亡する。
- ドラフト: startLevel 2 で開始直後は phase "upgrade"・時刻 0、
  2回選ぶと playing になる。
- エンドレス: endlessSpawnIntervalAt(400) / endlessHpScaleAt(600) が
  SCHEMA の式と一致する／エンドレスで 300秒を超えても clear にならない／
  周期ボスが 360/480 に出現し HP 倍率が式通り。
- セーブは save.js の単体検証を selftest ではなく play-bot 側か
  別途 Node で行い、結果を報告に含める（ブラウザ selftest に localStorage
  検証を混ぜない）。

## 5. tools/play-bot.mjs — プロファイルと計測の拡張
- 引数: --profile zero|max（既定 zero）、--mode normal|endless
  （既定 normal）、--runs N（既定 30）、--max-seconds S（エンドレス用、
  既定 900）。zero は mods 全0、max は全ノード最大レベルの mods を
  save.js の mods() と同じ形で組み立てる（save.js を読み込んで
  ノード定義から生成するのが望ましい。二重定義にしない）。
- ボットはドラフト（開始時 upgrade）も従来ポリシーで解決する。
- 計測の追加: ランごとの dustCollected、奥義発動回数、初回奥義時刻。
  エンドレスでは生存時間、到達レベル、撃破数、プロセスのヒープ使用量を
  300/450/600/750/900秒時点でサンプルする。
- 出力 JSON に summary として: dustMedian（= M）、ultsPerRunMedian、
  firstUltMedian、（エンドレス時）survivalMedian、heapSamples を追加する。
  既存の summary 項目（クリア率、死亡中央値、敵数、DPS、レベル、進化、
  ボス/中ボス）は壊さない。

## 6. 経済の実測と再スケール（本ランの最後に実施）
- play-bot zero プロファイル 30ランを回し、M（dustCollected 中央値）を得る。
- PLAN v9 の Teconomy 帯（総額 [12M, 20M]、全ノード初回 ≤ 0.5M、
  各レベル [0.3M, 2.5M]）に収まるよう、全費用に単一係数を掛けて
  data.js の costs を更新する（係数は1回だけ。帯に入っている場合は
  係数 1 で変更しない）。係数と M を報告に明記する。
- あわせて zero プロファイルの結果が PLAN v9 の T0 帯（1.7.0 再現）に入るか、
  max プロファイルが Tmax の天井/床を守るかも報告する（帯外があれば
  数値を正直に書き、曲線側は絶対に直さない — 守るのは新規側の調整だけ）。

## 完了報告の形式
- 変更ファイル一覧と、各仕様項目をどう満たしたか。
- play-bot の実行結果（zero/max の summary 主要値、M と費用係数、
  T0/Tmax 帯との照合結果）。
- selftest 追加分の結果、save.js 単体検証の結果。
- 未確認の項目は「未確認」と正直に書くこと（推測で合格にしない）。

## 実装時の検証メモ

- 「SCHEMA 優先」の指定を適用。真空ドラムの命中判定は 0.7 秒の拡大に同期し、Node で発動直後と拡大終了時を検証した。
- 旧名前空間だけを比較する差分検証と、v9 の状態・効果を検証する Node のアサーションが通過した。旧回帰ランナーのスナップショット比較は追加名前空間を別途許可する必要がある。
- 保存と移行ガードの検証では注入ストレージが機能した。実ブラウザの起動は環境ポリシーで止まった。
