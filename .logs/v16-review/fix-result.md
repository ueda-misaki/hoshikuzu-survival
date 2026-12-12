# Ver 4.0.0 独立レビュー修正結果

2026-12-12、ブランチ `v4`。対象は `.prompts/102-v16-review-fixes.md` の7項目。未コミット。

## 検証

- **全件 PASS**。`PUPPETEER_EXECUTABLE_PATH=/tmp/v16-chromium node tests/regression.mjs` は終了コード0、最終集計 `52/52 regression checks passed`。追加した事前検証もすべて通過。Node.js v24.22.1、puppeteer-core 26.0.0、Chromium 158、file:// の Canvas で実行。
- 初回は既存の v13 タッチによる登場演出のフェード中間フレームを検出できず中断。再実行は一時ランチャーから `/opt/hatch/bin/hatch-chromium-sandbox "$@" --disable-gpu` を使用。判定条件や演出は変更せず全件を先頭から実行した。
- `?selftest` は3ステージそれぞれでシード20261205、20261206、20261207を実行。9回とも300秒完走、各112/112 PASS。

- `node tests/regression.mjs --simulation` は終了コード0、PASS出力44件。300秒完走と90、120、150、180、200、220、240秒のイベントを確認。
- Chromium 158.0.8127.123 の2タブで、別タブの `localStorage.clear()` による初期化告知の解除と、初期化ロック待機中に別タブが保存したVer 2の星屑71が残ることを確認。`?demo` の窯場で中盤から開幕に戻すと予告が消え、次回が92秒から12秒に戻った。
- `node tools/v16-performance.mjs /tmp/hoshi-v3` を実行。比較元は `git archive d4d0c5d js`。追加した v4Support は通常敵150体（支援12体を含む）と王で6,000ステップを集計し、中央値0.1324 ms、p95 0.3204 ms。描画を含まないシミュレーション単体の参考値。iPhone実機のfpsは未計測。
- `git diff --check` で問題なし。

## 変更ファイル

| ファイル | 変更内容 |
| --- | --- |
| `PLAN.md` | 保存世代の比較と旧版初期化の排他方針 |
| `.logs/v16-design.log` | 設計判断の理由 |
| `js/save.js` | 保存内容全体の照合、競合時の再読込、旧版初期化の排他と書込前後の検証 |
| `js/scenes/TitleScene.js` | 別タブでの全消去に追従し、初期化の完了を待って画面を更新 |
| `js/simulation.js` | 定期予告と中盤イベントを分離、デモ用状態初期化、通常ゴーレム専用の登場順、支援なしの走査省略 |
| `js/scenes/DemoPanel.js` | フェーズとステージの切替時に時刻依存状態を再設定 |
| `js/scenes/WorldView.js` | ステージ色・不透明度の配列を定数化し、オーラ円全体が画面外なら描画を省略 |
| `tools/v16-performance.mjs` | 支援個体を含む高密度ケース |
| `tests/regression.mjs` | 同版競合、旧版照合後の競合、全消去、窯場の周期、デモ巻き戻し、支援順の回帰検証 |
| `.prompts/102-v16-review-notes.md` | 使用した指示と検証上の注意 |
| `.logs/v16-review/fix-result.md` | 本記録 |

## 競合時の扱い

保存形式はVer 2のまま。競合を検出すると先に保存された記録を読み直し、後発の未保存分は合算しない。Web Locks に対応した環境では旧版初期化同士を直列化する。通常保存および Web Locks 非対応環境の初期化では、localStorage の照合と書込を原子的には実行できないため、最後の照合と書込の間に同時更新される場合の完全な排他は保証しない。

## 全件実行ログ

```text
PASS v7 balance snapshot
PASS v13 show constants and five named tint phases
PASS v10 schema snapshot
PASS v11 field schema snapshot and east crate clearance
PASS v12 enemy schema and feedback constants
PASS v12 hit-stop tiers, single-fire events and kill shakes
PASS v12 charger windup, fixed dash heading, timeout and table stun
PASS v12 splitgolem children are spaced 120 degrees apart
PASS v12 splitgolem spawns three children and minigolem does not split
PASS v12 spitter spacing and enemy projectile cover
PASS v12 spitter second shot follows fireInterval within one step
PASS v12 gem speed grows toward the center of the pickup radius
PASS v12 three gems collected in one step advance the pickup pitch ladder
PASS v16 old save confirmation, stale tabs and blocked writes
PASS v16 same-version stale result preserves dust and endless record
PASS v16 reset detects competing v2 after comparison and after write
PASS v16 settings compatibility, future version and corrupt backup
PASS v12 vibration on damage follows settings and page visibility
PASS v12 simultaneous boss and hurt vibrate once with the boss pattern
PASS title scene emits the Ver 4.0.0 label
PASS v16 title reloads pending reset on other-tab clear
PASS v12 demo event callbacks spawn all four enemies and preview damage
PASS v16 demo-only evolution returns to play
PASS v16 demo phase rewind restores heat, rush and dock flow
PASS v16 demo branch B, stage switches, phase, dash and boss controls
PASS v16 kiln midgame warning preserves periodic schedule
PASS v16 chapters, dash, kiln escape, flow reversal, both guards and king barrage
PASS v16 support aura and removal
PASS v16 limited redraw/exclusion, all starters and eight branch comparisons and casts
PASS v16 two pointer IDs, retained drag, map clearance and Enter exclusion guard
PASS WorkshopLight fallback and working post-pipeline setup
PASS startup banner appears when data.js returns 404
PASS FIT, filled margins, scroll lock, zero external requests and mobile HUD
PASS keyboard after mute, camera follow, touch drag, rotation and world clamp
PASS pointer capture failures, selected text removal, pause and real touch choice
PASS nonfatal error/rejection ring buffer keeps playing; frame failure stops and shows banner
PASS demo fires every weapon and evolution and shows control/log states
PASS demo encounters: boss warning/descent/bar, rush, elite, crow and pickup
PASS v8 demo buttons reach the simulation and bomb pickup detonates
PASS enemy density LOD uses separate entry and release thresholds
PASS defeat result and retry retain the Phaser pools
PASS v12 demo spawns the new enemies and previews damage feedback
PASS title version and renderer
PASS v13 normal boss intros show the correct names and fire once per spawn
PASS v13 touch dismisses and fades the intro while moving the player
PASS v13 endless second cycle uses the lightweight boss intro
PASS v13 demo palette jumps, auto mode and boundary interpolation
PASS v13 boss tint stays within dusk and night caps
PASS v13 title keyboard selects and starts unlocked endless mode
PASS v13 result count-up settles and awards master, keeper and shokunin stamps
PASS v14 SCHEMA animation, build aura, HUD and show constants
PASS v14 integer HP after armored hits, healing and revive in normal
PASS v14 integer HP after armored hits, healing and revive in endless
PASS v14 HP ghost bounds, convergence and green heal flash
PASS v14 revive resets HP bars and clears the heal flash
PASS v14 player tilt, enemy bob, flinch and death squash
PASS v14 evolution banner and synergy flash fire once
PASS v14 build aura and icons render between decals and weapons
PASS v14 build orbit and field rings pause at quality 3 and reduced motion
PASS v14 demo presets, orbit icons, gold frames and build-panel level pips
PASS v9 save defaults, earn, purchase limits, corrupt backup and reset
PASS v9 meta, workshop, draft pause, revive and one result per run
PASS v9 demo ultimate, cut-in, voice controls, meta and endless boss cycles
PASS v11 diagnostic stats, upgrade card text and practice dummy damage agree
PASS v11 obstacle collision, enemy detour and three-gem crate drop in Chromium
PASS v11 demo touch drag from canvas center moves the player
PASS v11 minimap hides a destroyed crate
PASS v11 build details pause and resume simulation
PASS v11 demo minimap and field buttons show obstacles, kiln eruption and configured gems per vent
PASS v11 startup banner ignores opaque preboot errors and reports missing Phaser
PASS v16 stage selection, dash, phase events, evolution and exclusion
PASS v16 legacy confirmation blocks keyboard start and saves
PASS ?selftest stage 0 seed 20261205 finishes and reports 112/112 PASS
PASS ?selftest stage 0 seed 20261206 finishes and reports 112/112 PASS
PASS ?selftest stage 0 seed 20261207 finishes and reports 112/112 PASS
PASS ?selftest stage 1 seed 20261205 finishes and reports 112/112 PASS
PASS ?selftest stage 1 seed 20261206 finishes and reports 112/112 PASS
PASS ?selftest stage 1 seed 20261207 finishes and reports 112/112 PASS
PASS ?selftest stage 2 seed 20261205 finishes and reports 112/112 PASS
PASS ?selftest stage 2 seed 20261206 finishes and reports 112/112 PASS
PASS ?selftest stage 2 seed 20261207 finishes and reports 112/112 PASS
52/52 regression checks passed
```
