# Codex 指示書 58 — コアシステム実装 (Issue #14、品質ループ第9回・WS-CORE)

あなたはこのリポジトリの実装者です。まず `PLAN.md` の **v10 節**（特にファイル
所有マップとインターフェース契約）と `SCHEMA.md` の **「パッシブ (v10)」
「新武器 (v10)」「極みと星屑共鳴 (v10)」「シナジー (v10)」「星屑噴水 (v10)」**
各節を全部読んでください。数値は SCHEMA が正本です（食い違う場合は SCHEMA が勝つ）。

変更してよいファイル: `js/data.js`, `js/simulation.js`, `js/selftest.js`,
`tools/play-bot.mjs`, `tests/regression.mjs`（v10 の節の追加のみ）。
それ以外のファイル（特に `js/scenes/*`, `js/save.js`, `js/audio.js`,
`tools/perf-profile.mjs`）は変更しないこと。

## 実装内容

### 1. js/data.js — v10 名前空間の追加
- SCHEMA (v10) の数値をそのまま転記する: `passives`（slots: 4,
  offerWeight: 2、各パッシブの name/max/per 等）、`kiwami`（6種）、
  `endlessGrowth`（dustPerStep: 50, mightPerStep: 0.01）、`synergies`（5種、
  名前と効果文を含む）、`fountains`（elite 40 / midboss 150 / boss 400、
  内訳デノミ付き）。
- `weapons` に arare と okaki を **末尾に追加** する（既存6種のキー順序と
  値は一切変えない）。`evolutions` と `ultimates` にも arare/okaki を追加する。
- `presentation` に `fountain: {life: 0.7, rise: 260}` を追加する。
- 旧名前空間（difficulty/enemies/events/items/player/growth/limits 等）の
  値は1つも変えないこと。

### 2. js/simulation.js — パッシブ制
- 旧 `growthChoices`（speed/hp/magnet の単発カード）を提示プールから廃止する
  （パッシブ制への置き換え。PLAN v10 の設計判断）。
- `world.passives`（Map: id → level）を追加する。レベルアップ候補に
  パッシブを加える: 所持枠 4種（未所持は4種所持後は候補に入らない、
  所持済みは最大Lvまで候補に入る）、重みは各種 offerWeight 分のコピー。
  進化の保証枠（1枠目）は従来通り維持する。
- 選択肢 id はパッシブ id そのもの（might/speed/armor/magnet/hp/xp）とし、
  `chooseUpgrade` でレベルを上げ、即時効果（hp の最大HP増と回復）を適用する。
- 実効ステータスの合成（順序は SCHEMA 通り: 基礎 → メタ mods → パッシブ
  → 極み → 共鳴）:
  - ダメージ倍率: 全てのプレイヤー起源ダメージ（通常武器・進化・奥義を
    含む）に一元的に掛ける。ダメージ適用のチョークポイントで適用し、
    奥義のボス級上限（bossDamageCap）は倍率適用後の値で判定する。
  - 移動速度・吸引半径・最大HP は再計算関数にまとめ、パッシブ/極みの
    取得時に再計算する（最大HP が増えた分は現在HPも同量回復する。
    減ることはない）。
  - 被接触ダメージ: hurtPlayer で armor パッシブ倍率を掛ける。
  - XP: gainXp の倍率に xp パッシブと極みを合成する（xpCarry の扱いは維持）。

### 3. js/simulation.js — 新武器2種
- あられミサイル: 誘導弾。弾プール（shots）を使い、誘導フラグ付きの弾として
  実装する。対象は発射時点の最寄りの敵、対象が死んだら再ロックする。
  発射数・旋回・寿命は SCHEMA 通り。進化で爆風（半径 46、50%）が付く。
- おかき衛星: 周回シールド。オーブとは別の状態として実装し、接触ダメージ
  （再ヒット間隔 0.35秒）と敵弾ブロック（触れた敵弾を消す）を持つ。
- 両武器とも既存の武器レベル倍率（×1.25/Lv）と進化条件（Lv5 → 進化候補）
  に従う。奥義は v9 の共有ゲージ＋取得順ラウンドロビンに合流させる
  （ultimates の表の通り実装し、ボス級上限の対象に含める）。

### 4. js/simulation.js — 極みと星屑共鳴
- `world.kiwami`（Map: id → count）を追加する。提示ルールは SCHEMA 通り:
  通常モードは候補プールが尽きた時だけ3択全てが極み、エンドレスは
  プレイヤーレベル 20 以上で3択の1枠が極み（6種ローテーション）。
  選択肢 id は `kiwami-<id>`。
- 星屑共鳴: エンドレスでのみ、`world.resonanceSteps =
  floor(world.dustCollected / 50)` を維持し、ダメージ倍率に
  (1 + 0.01 × steps) を合成する。通常モードでは常に steps = 0。

### 5. js/simulation.js — シナジー
- `world.synergies`（Set）と `world.synergyEvents`（発動 id の配列キュー、
  render が消費する）を追加する。発動判定は進化/パッシブ取得の直後に行い、
  条件は SCHEMA の表通り（進化済み × 対パッシブ Lv5）。
- 5種の効果を表通り実装する。ironWall の接触無効化は
  `world.guardReadyAt` で管理し、発動時に render が読める
  `world.guardFlashAt` を記録する。bigSuction の星屑引き寄せは
  真空ドラムのパルス発動時に、アクティブな星屑全てを自機方向へ
  最大 120px（自機を超えない）移動させる。

### 6. js/simulation.js — 星屑噴水とジェムの XP 分離
- ジェムに `xpValue` を持たせる（省略時は value と同じ）。回収時は
  XP に xpValue、通貨（dustCollected）に value を数えるよう
  gainXp の経路を分離する（xpCarry の端数処理は xpValue 側で維持）。
- エリート/中ボス/ボスの撃破ドロップを SCHEMA「星屑噴水 (v10)」の
  合計・内訳に置き換える。噴水ジェムは xpValue = 1 で落とし、
  `world.fxEvents` に {type: 'fountain', x, y, total} を積む
  （render が消費するキュー。soundEvents と同じ流儀）。
- ボス撃破時は追加でボムを落とす。ただし場のボムピックアップ数が
  items.bomb.capacity 以上なら回復おにぎりを落とす。
- 星屑プールの上限（limits.dust）に達した場合は既存の合算方式に従う。

### 7. js/selftest.js — 不変条件の追加
以下を検証する不変条件を追加し、総件数を報告する:
- パッシブ取得で実効ステータスが SCHEMA 通りに変わる（might のダメージ
  倍率、armor の被ダメ倍率、magnet の半径）。
- スロット規則: 5種目の未所持パッシブが候補に現れない。
- シナジー: 条件を満たした瞬間に発動し、満たさない間は効果がない
  （drillFlame の投射数で確認）。
- 極み: プール枯渇時に3択が全て極みになる。エンドレス Lv20+ で
  1枠が極みになる。
- 共鳴: エンドレスで dustCollected 50 ごとに steps が増え、通常モードでは
  増えない。
- 噴水: エリート/中ボス/ボスの撃破で落ちたジェムの value 合計が
  40/150/400 に一致し、xpValue 合計がジェム個数に一致する。
- 新武器: あられ/おかきが発射・命中・進化・奥義発動まで通る。
  おかき衛星が敵弾を消す。
- 既存の不変条件は全て維持する（件数の減少は認めない）。

### 8. tools/play-bot.mjs — 方針の末尾追加と記録拡張
- `upgradePriorities` の **末尾に** "arare", "okaki", "might", "armor",
  "xp" を追加する（既存の順序は変えない。PLAN v10 に明示した拡張）。
- ラン記録に所持パッシブ（world.passives の写し）を追加し、サマリに
  パッシブ取得率と所持種数の中央値を追加する。新武器の取得率は
  既存の weaponAcquisition に自動で含まれることを確認する。

### 9. tests/regression.mjs — 差分ガードの v10 対応
- DATA の分割で新名前空間（passives/kiwami/endlessGrowth/synergies/
  fountains）を除外側に追加する。weapons/evolutions については
  比較用クローンから arare/okaki のキーだけを除き、残りは従来通り
  v7 ベースラインと深さ比較する（旧数値のゼロドリフトを守る）。
- 新名前空間の主要数値（パッシブ効果量、噴水合計、共鳴の段定義、
  シナジー条件）が SCHEMA 通りであることのアサーションを追加する。
- ブラウザ節は変更しない（WS-UI が別途足す）。

## 禁止事項
- 数値・仕様を SCHEMA から変えない。変える必要が出たら実装を止め、
  報告に理由を書くこと（PLAN.md/SCHEMA.md の書き換えはしない）。
- git commit / push はしない。
- 固定タイムステップと sim/render 分離を崩さない。決定性（同一シードで
  同一の進行）を壊す変更をしない。

## 完了報告の形式
変更ファイル一覧と、受け入れ項目（パッシブ/新武器/極み/共鳴/シナジー/
噴水/selftest/play-bot/差分ガード）ごとに「どう実装し、自分でどう確認
したか」を報告すること。`node tools/play-bot.mjs` のスモーク（数ラン）と
selftest の Node 実行結果は必ず含める。確認していない項目は「未確認」と
正直に書くこと。
