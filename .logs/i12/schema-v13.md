# SCHEMA v13 追記ドラフト（PLAN v13 と同時に SCHEMA.md へ追記する正本テキスト）

## 演出 (v13) — 品質ループ第12回で追加（この節が演出総仕上げの正本）

新規名前空間 `DATA.show` を追加する。演出のみで、sim の判定・数値には
一切影響しない。`js/simulation.js` は本回凍結（変更禁止）。
`presentation.tintPhases` は v13 の時間帯テーブルに置き換える（v9 節の
最終グレード指定は本節が継承・置換する。ボス生存中の脈動 +0.03 /
最終フェーズ +0.05 は維持）。

### ボス登場 (show.intro)
| 項目 | 値 | 備考 |
|---|---|---|
| bannerLife | 1.5 秒 | 既存の登場モーション (v4.bossEntry = 1.5 秒) と同期。sim は止めない |
| bannerFadeIn / bannerFadeOut | 0.2 / 0.3 秒 | 名前バナーのフェード |
| bannerFontSize | 54 px | ボス名の大写し（電話幅 720 基準） |
| bannerSubFontSize | 22 px | サブタイトル |
| letterboxRatio | 0.085 | 上下帯の高さ = 画面高 × 0.085。中央のプレイ領域は覆わない |
| landShake | 6 px | 着地 (entryLanded) 時のシェイク。既存シェイク経路に重ねる |
| landRingStars | 14 個 | 着地時の星屑リング（既存バーストプール流用、上限不変） |
| landRingSpeed | 190 px/s | リングの初速 |
| endlessBannerLife | 0.9 秒 | エンドレス再登場の軽量版 |
| endlessLetterbox | false | エンドレスではレターボックスなし |
| endlessBannerScale | 0.8 | 軽量版のバナー縮小率 |
| hpBarSlideSeconds | 0.35 秒 | ボスHPバーのスライドイン |
| subtitles.midboss | 「工房の窯を守る番人」 | 窯番ゴーレムのサブタイトル |
| subtitles.boss | 「焦げの王、工房に迫る」 | 大焦げゴーレム王のサブタイトル |

- 発火条件: world.bossSpawnedAt / world.midbossSpawnedAt の変化（ボイス警告と
  同じ観測点）。1 スポーンにつき 1 回だけ。
- スキップ: バナー表示中のポインター入力またはキー入力で、バナーと
  レターボックスだけを即フェードアウトする（sim・登場モーションは不変）。
  入力はゲーム側にも通常通り届く（入力を奪わない）。
- ボスHPバー: 既存バーにボス名ラベルを追加し、登場時に上からスライドイン
  させる。バー自体の数値表示は従来通り。

### 時間帯 (show.palette) — presentation.tintPhases の v13 テーブル
| until | name | color | alpha |  mood |
|---|---|---|---|---|
| 60 | morning | 0x000000 | 0 | 朝（無色） |
| 120 | golden | 0xd9a441 | 0.05 | 金色の昼下がり |
| 200 | amber | 0xc96a2e | 0.08 | 琥珀の夕方 |
| 260 | dusk | 0x6a3560 | 0.12 | 宵の紫 |
| Infinity | night | 0x1d1440 | 0.17 | 夜工房（藍） |

- blendSeconds = 8（フェーズ境界の前後で色・alpha を線形補間する。
  既存の tintTransition 2 秒は本値に置き換える）。
- エンドレスでも最終段 (night) を維持する（v9 の指定を継承）。
- 可読性上限: どのフェーズでも alpha は表の値以下。敵・弾・予告の
  テレグラフ（charger の点滅、窯噴火の予告、spitter の弾）は全フェーズで
  読めることをスクショで担保する（ゲート項目）。

### 小物と空気 (show.props)
| 項目 | 値 | 備考 |
|---|---|---|
| smokeInterval | 0.9 秒 | 窯 (kiln 障害物) ごとの煙の発生間隔 |
| smokeLife | 2.4 秒 | 煙1つの寿命（上昇＋拡大＋フェード） |
| smokeCap | 24 個 | 煙の同時上限（プール） |
| smokeRise | 46 px/s | 上昇速度 |
| motes | 26 個 | 星屑の漂いの同時数 |
| moteSize | 3〜6 px | glow-dot 流用、加算ブレンド |
| moteDrift | 7 px/s | 漂いの基本速度（風＋sin 揺れ） |
| moteParallax | 0.5 | カメラスクロールに対する視差係数 |
| lanternSway | 0.07 rad | 提灯の揺れ振幅 |
| lanternPeriod | 3.4 秒 | 揺れの周期 |
| lanternGlowMax | 0.5 | night フェーズでの提灯グロー alpha 上限（時間帯 alpha に比例） |
| lanternPositions | フィールド四隅寄り 4 点 | 障害物・噴出口から 140px 以上離し、スポーン中心 (1300,1300) から 500px 以上離す。座標は data.js に固定値で持つ |

- 煙・漂い・提灯は全て装飾（衝突なし、sim 非干渉）。
- 密度 LOD 有効時とガバナーの reduced 時は、煙と漂いを止める
  （提灯の揺れは残す）。既存の適応品質ガバナーの段階に連動させる。

### ランの前後 (show.bookend)
| 項目 | 値 | 備考 |
|---|---|---|
| titleBobAmplitude | 6 px | タイトル絵の上下動 |
| titleBobPeriod | 3.2 秒 | |
| titleSparkles | 10 個 | タイトルのきらめき上限 |
| sceneFadeSeconds | 0.25 秒 | シーン遷移のフェード |
| clearBeatLife | 1.6 秒 | クリア演出の長さ（この間リザルトを遅らせる） |
| clearStars | 42 個 | クリア時の星屑バースト（既存プール流用） |
| clearBrightenAlpha | 0.32 | 工房が明るくなるオーバーレイの最大 alpha |
| clearBanner | 「クリア！」 | 既存の clear ボイスと同時に表示 |
| gameoverBeatLife | 1.4 秒 | ゲームオーバーの沈み込み |
| gameoverDimAlpha | 0.55 | 暗転オーバーレイの最大 alpha（彩度落とし相当の見え方） |
| countUpSeconds | 0.9 秒 | リザルト数値のカウントアップ |
| levelEdgeLife | 0.45 秒 | レベルアップ画面端グロー |
| levelEdgeAlpha | 0.45 | 金色。低HPビネット（赤・内側グラデ）とは色と形で区別する |

### 工房認定スタンプ (show.stamps) — リザルト演出のみ、判定は world の確定値から
| id | ラベル | 条件（上から優先） |
|---|---|---|
| master | 窯元マイスター | クリア かつ 最終ボス撃破 |
| keeper | 窯守り | 最終ボス撃破（クリア未達） または クリア |
| shokunin | 工房職人 | 中ボス撃破 または Lv12 到達 |
| minarai | 新人見習い | 上記以外 |

- スタンプはリザルトに円形＋ラベルで押し印アニメ（拡大→着地、0.3 秒）で出す。
  SE は既存の合成 SE の範囲で付ける（新規音源なし）。
- リザルトには所持武器＋進化とパッシブのアイコン列（ビルド要約）を出す。
  アイコンは既存テクスチャを流用する。
