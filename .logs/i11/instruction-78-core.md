# Codex 指示書 78 — 手触り基盤＋新規敵の行動 (Issue #17、品質ループ第11回・WS-CORE)

あなたはこのリポジトリの実装者です。`PLAN.md` の **v12 節** と `SCHEMA.md` の
**「手触り (v12)」「敵 (v12)」** を読んでから始めてください。数値は SCHEMA が正本です。
**コミットしないこと。**

変更してよいファイル: `js/data.js`, `js/simulation.js`, `js/save.js`, `js/selftest.js`。
それ以外は変更しないこと（回帰テストと UI は別ワークストリームが担当する。
契約を変えたくなったら変更せず、報告に「契約変更の提案」として書くこと）。

## 1. js/data.js — juice 名前空間と新規敵の追加
- `DATA.juice` を SCHEMA「手触り (v12)」の表どおりに追加する:
  hitStop {elite:0.05, ult:0.04}、shake {eliteKill:3, bossKill:10, kiln:6,
  kilnRange:340, ult:3}、burstScale（半径の閾値 20/40 と倍率 1.0/1.5/2.0）、
  numbers {bigDamage:40, bigFontSize:17, bigColor:0xd9a441, popFrom:0.6,
  popTime:0.08}、pickup {ladderWindow:1.0, ladderMaxStep:8}、
  ultPunch {slowLife:0.25, slowRate:0.3}、invulnBlink {hz:12, minAlpha:0.35}、
  vibrate {hurt:[30], boss:[50,30,50]}。
  （heartbeat は presentation.vignettePeriod/lowHp を参照するので juice に
  数値を持たない。）
- `DATA.enemies` に SCHEMA「敵 (v12)」の表どおり charger / spitter /
  splitgolem / minigolem を追加する（行動パラメータも表の値で同オブジェクトに置く）。
- 既存の DATA の値は一切変更しないこと（feel.killStop/golemStop も残置する。
  v7 差分ガードの対象のため）。

## 2. js/simulation.js — ヒットストップ階層とシェイク/ハプティクス
- 撃破時のヒットストップ（現行: 全撃破に feel.killStop、ゴーレム/ボスに
  feel.golemStop を加算する箇所）を juice 階層に置き換える:
  エリート撃破 → juice.hitStop.elite を加算。それ以外（通常敵・ゴーレム・
  ボス・中ボス・ダミー含む）は加算しない。クランプは従来通り feel.maxStop。
  hitStopEnabled (?demo トグル) の意味論は維持する。
- 奥義の発動が確定する箇所で: juice.hitStop.ult を同じ規則で加算し、
  shakeWorld(world, juice.shake.ult) を呼び、奥義パンチとして
  visual.slowRemaining を juice.ultPunch.slowLife 以上にし、スロー倍率の
  適用は既存 slowRate の仕組みに juice.ultPunch.slowRate を使えるよう
  既存実装と矛盾しない形で組み込むこと（既存のボス撃破スローを壊さない。
  実装方法は既存コードの読みに委ねるが、結果として「発動直後 0.25秒は
  0.3倍速」が観測できること）。
- シェイクの追加発火: エリート撃破 → shakeWorld(juice.shake.eliteKill)、
  ボス撃破 → shakeWorld(juice.shake.bossKill)。窯の噴火がダメージ適用まで
  進んだ箇所で、プレイヤーが窯中心から juice.shake.kilnRange 以内なら
  shakeWorld(juice.shake.kiln)。
- `world.haptics` (Set) を createWorld で初期化する。hurtPlayer の実際に
  ダメージが入った経路で "hurt" を、ボス撃破の確定箇所で "boss" を積む。
  中ボス撃破では積まない。

## 3. js/simulation.js — 撃破バーストのサイズ別スケール
- burst() の星数（feel.stars の min/max から決まる箇所）を、敵の半径で
  juice.burstScale の倍率（<20px: ×1.0 / 20〜39px: ×1.5 / ≥40px: ×2.0、
  端数切り捨て）を掛けて決める。星の初速にも同じ倍率を掛ける。
  プール上限 (feel.stars.capacity) は変えない。

## 4. js/simulation.js — ジェム吸引の加速カーブ
- 吸引半径内の通常ジェムの移動速度を SCHEMA の式
  speed = dustSpeed + (attractedSpeed − dustSpeed) × (1 − d/R)
  （d = プレイヤーまでの距離、R = 実効吸引半径）に変える。
  attracted フラグのジェムは従来通り attractedSpeed 固定。
  回収判定・XP・星屑の数値は変えない。

## 5. js/simulation.js — 新規敵のスポーンと行動
- spawnEnemy の置換ロールに SCHEMA の順序で追加する:
  slime → charger (chance) を先に判定し、外れたら既存 split 判定。
  golem → splitgolem (chance)、外れたら spitter (chance)。
  enemyIds の均等抽選そのものは変えない。イベント等の直接スポーンには
  適用しない。
- addEnemy で種別ごとの行動状態を初期化する（charger: phase="approach",
  timer=0, dx/dy=0。spitter: fireTimer=初回 1.2秒、strafeSign=スポーン順の
  偶奇で ±1 — 決定性のため world のスポーン通し番号を使うこと）。
- 敵の移動更新に charger の状態機械を組み込む:
  approach: 通常追尾。プレイヤーとの距離 ≤ range かつ rest が明けたら
  windup へ。windup (0.6秒): 移動しない。終了時にプレイヤー位置への
  方向を固定して dash へ。dash (300px/s, 0.55秒): 方向固定で移動し、
  障害物のスライド解決でそのステップの実変位が想定の 10% 未満なら
  dash を終えて stun (0.3秒) へ。時間切れでも rest へ。
  stun: 移動しない。rest (1.6秒): 通常速度 ×0.4 で追尾し、明けたら approach。
  固定タイムステップと決定性（同一シード一致）を壊さないこと。
- spitter の移動: SCHEMA の距離維持（<220 で離れる、>300 で詰める、
  その間は移動方向に直交する strafeSign 方向へ横移動）。速度は
  enemies.spitter.speed。発射: fireTimer が 0 になりプレイヤーとの
  距離 ≤ 460 なら、敵弾プール (world.enemyShots) から1発を
  発射時点のプレイヤー位置方向へ出す（中ボスの放射と同じ生成経路・
  フィールドを使い、速度/半径/ダメージ/寿命は enemies.spitter の値）。
  fireTimer は発射可否によらず fireInterval で巻き戻す。
- splitgolem の撃破: killEnemy の split 分岐と同型で、minigolem を
  childCount (3) 体、撃破位置から childOffset (16px) の等角度に
  出現させる（hasSpawnRoom を尊重）。minigolem は分裂しない。
- 新規敵も既存の時刻HPスケール・接触ダメージ・星屑ドロップの通常経路を
  通すこと。エリート化はしない。
- `enemySpriteNames` に charger: "enemy-charger"、spitter: "enemy-spitter"、
  splitgolem: "enemy-splitgolem"、minigolem: "enemy-golem" を追加する
  （minigolem は既存ゴーレムテクスチャの流用。表示側の縮小は UI 側が
  半径から行う既存方式に従う）。

## 6. js/save.js — settings.vibrate の後方互換追加
- defaults の settings を {voice:true, vibrate:true} にする。
- valid(): settings.voice が boolean である従来条件は維持し、vibrate は
  「存在すれば boolean」を条件に加える（欠けた旧セーブを通すため）。
- load() の正規化: 検証を通ったデータについて、settings.vibrate が
  boolean でなければ true を補う。新バージョン readOnly 経路
  (readOnlyView) でも同じ正規化が効くこと。version は 1 のまま。
- settings セッター: 部分オブジェクトを受け付け、voice / vibrate の
  うち boolean で渡されたキーだけを更新して他方を保持する
  （現行の `save.settings = {voice: ...}` という呼び出しを壊さない）。
- mods()/earn()/buy() 等の他 API は変更しない。

## 7. js/selftest.js — v12 不変条件の追加
- 自動プレイ中に次を検査し、既存の不変条件リストへ追加する:
  (a) world.hitStop が feel.maxStop を超えない。
  (b) charger / spitter / splitgolem が各 unlock 時刻より前に存在しない。
  (c) 旧来の不変条件（障害物非侵入など）が新規敵にも適用される形に
  なっていることを確認し、対象外なら対象に含める。
- selftest の件数固定を参照している箇所があれば追随させる。

## 検証（このワークストリーム内で実施し、結果を報告すること）
- Node で data.js + simulation.js + save.js を読み、次を機械確認する:
  旧形式セーブ JSON（settings が {voice:false} のみ）→ load で
  vibrate=true が補われ voice=false が保持される。vibrate:false の
  保存往復で欠落しない。
- play-bot を通常0メタで 5 ランだけ回し、例外なく完走すること
  （帯の判定は統合フェーズで行う。ここでは完走確認のみ）。
- git diff で変更ファイルが許可範囲内だけであることを確認する。

## 報告に含めること
- 変更ファイルと各変更の要約、SCHEMA の表と実装の対応。
- 上記検証の実測結果（コマンドと出力の要点）。
- 契約変更の提案があれば、その内容と理由（勝手に変えないこと）。
