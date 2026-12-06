# Codex 指示書 82 — GPT 独立レビュー指摘の修正 (Issue #17、品質ループ第11回)

あなたはこのリポジトリの実装者です。統合済みツリーで作業します。
**コミットしないこと。** GPT (gpt-6.2-sol) の独立レビューで実在を確認した
指摘を修正します。数値の正本は SCHEMA です。変更は下記の範囲に限ること。

## 修正1 (Major): 回収ピッチラダーが複数回収を取りこぼす
現状: collectDust は world.soundEvents (Set) に "pickup" を積むため、
1フレームに複数ジェムを回収しても音側は1回しか数えられない。
- js/simulation.js: createWorld に `pickupCount: 0` を追加し、collectDust が
  ジェムを1つ回収するたびに +1 する。
- js/scenes/GameScene.js: sound.play(world.soundEvents) の前に、
  world.pickupCount > 0 なら sound.notePickups(world.pickupCount, world.time)
  を呼び、world.pickupCount を 0 に戻す（音が無い場合も戻すこと）。
- js/audio.js: notePickups(count, worldTime) を公開する。意味論:
  前回の回収バッチから juice.pickup.ladderWindow 秒以内なら
  pickupStep = min(pickupStep + count, ladderMaxStep)、窓を超えていれば
  pickupStep = min(count - 1, ladderMaxStep)（バッチ内の2個目以降が
  段階を上げる）。playEffect の pickup 経路は従来通り pickupStep を
  使う。notePickups が無いモック等では壊れないこと。

## 修正2 (Major): シェイクのカメラ再発火（強いイベントの取りこぼし）
js/scenes/WorldView.js: 現在は world.shake が前回描画値より大きい時だけ
camera.shake を呼ぶため、同タイマーでより大きな amplitude のイベントが
来ると画面に反映されない場合がある。現在のカメラシェイクに使った
amplitude を保持し、「world.shake > 0 かつ world.shakeAmplitude が
保持値より大きい」場合も再発火するようにする。既存の発火条件は維持する。

## 修正3 (Minor): ダメージ数字の金色が CSS 色でない
- js/data.js: juice.numbers.bigColor を 0xd9a441 → "#d9a441" (文字列) にする。
- SCHEMA.md「手触り (v12)」と tests/regression.mjs の該当リテラルを同期する。

## 修正4 (Minor): charger の点滅が windupHz を読んでいない
js/scenes/WorldView.js: charger の予告点滅で `data.blinkHz ?? 8` と
なっている箇所を `data.windupHz ?? 8` にする（boss 側の blinkHz は触らない）。

## 修正5 (Minor): 心拍の定数を juice へ
- js/data.js: juice.heartbeat を追加する:
  {freq:55, firstLife:0.11, firstVolume:0.045, secondDelay:0.17,
  secondLife:0.09, secondVolume:0.032}（現行の audio.js ハードコード値）。
- js/audio.js: setLowHp の該当数値を juice.heartbeat から読む
  （フォールバックは現行値と同じ）。
- SCHEMA.md「手触り (v12)」に heartbeat の行を追記し、
  tests/regression.mjs の juice 照合に追随させる。

## 修正6 (Minor): バイブレーションの同フレーム優先順位
js/scenes/GameScene.js: consumeHaptics で "boss" と "hurt" が同時に
ある場合は boss のパターンだけを1回呼ぶ（hurt で上書きしない）。

## 修正7 (Minor): ジェムの回収判定と移動速度の不一致
js/simulation.js: collectDust で、そのステップの実効速度
（attracted なら attractedSpeed、通常は SCHEMA の補間速度）を一度だけ
計算し、回収判定 (pickupRadius + speed*dt) と移動の両方に使う。

## 修正8 (Minor/perf): spitter の反動が敵弾プールを走査している
- js/simulation.js: spitter が発射する瞬間に enemy.lastShotAt = world.time、
  enemy.lastShotVx/Vy = 弾の初速ベクトルを記録する。
- js/scenes/WorldView.js: 反動の計算を world.enemyShots の走査から
  lastShotAt/lastShotVx/lastShotVy の参照に置き換える（反動の見た目:
  発射後 0.08秒で最大2px相当、従来の計算結果と同等に保つこと）。

## 修正9 (堅牢性): save.js の Object.hasOwn
js/save.js: Object.hasOwn の使用箇所を、ローカルヘルパ
（Object.prototype.hasOwnProperty.call）経由に置き換える。
意味論は変えない。

## 回帰の追加 (tests/regression.mjs の v12 節)
- ラダー複数回収: 1ステップで3ジェム回収すると pickupCount が3に
  なり、音側の段階が3個分進む（モックで検証できる形でよい）。
- バイブレーション優先: "boss" と "hurt" が同時に積まれた場合、
  navigator.vibrate への呼び出しは boss パターンの1回だけ。
- 分裂の角度: splitgolem の子3体が等角度（120度間隔）に配置される。
- spitter の発射間隔: 2発目の発射が初発から fireInterval 後
  (±1ステップ) に来る。

## 検証（実施して報告すること）
- `node tests/regression.mjs --simulation` が全て PASS すること。
- `node --check` を変更した全 JS に通す。
- git diff のファイル一覧（許可範囲: js/data.js, js/simulation.js,
  js/scenes/GameScene.js, js/scenes/WorldView.js, js/audio.js,
  js/save.js, SCHEMA.md, tests/regression.mjs）。

## 報告に含めること
- 修正ごとの変更要約と、追加した回帰チェックの結果。
