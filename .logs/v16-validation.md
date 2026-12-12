# Ver 4.0.0 run7 検証結果

## 遊びの比較
d4d0c5d を一時ディレクトリに git archive で展開。各版で node tools/play-bot.mjs --runs 30 --out 結果.json。工房前庭、normal、zero、20261205から30連番、従来の移動・選択方針。ボットはダッシュ、再抽選、除外を使わず進化はA。v16-evidence/v3.json と v4.json に生データ。方針と全シードの一致を検査。v4支援役走査の最適化前後で30件の runs 配列が一致。

|指標|v3|v4|
|---|---:|---:|
|300秒クリア|26/30 (86.7%)|23/30 (76.7%)|
|死亡時刻中央値|284.91秒 (4走)|281.35秒 (7走)|
|初進化中央値|191.13秒 (29走)|168.97秒 (30走)|
|王撃破|25/30|26/30|
|奥義回数中央値|4|7|

初進化が22.16秒早まり、奥義を使う機会が増えた。王撃破と生存は別で、v4は死亡7走中6走が最後の30秒に集中。比較ボットが手動回避を使わない条件での傾向。人間の実プレイ所見と難度の最終判断は保留。

## 検証範囲
- node tests/regression.mjs --simulation が300秒で正常終了。v16-evidence/simulation.log。分岐8種は比較行と実際の発射設定を検査。デモはパネルのコールバックを実行。2ポインターは入力ハンドラへの合成イベント。UIの見え方は未判定。
- node tools/v16-matrix.mjs で109項目×3シード×3面、全9走300秒。固定60Hz、1フレーム1/60秒を加速モードで供給。v16-evidence/matrix.jsonl。initial-clear は最適化前。窯場での途中死亡は kiln-before と kiln-heat-only を参照。実ブラウザの112項目のうち描画など3項目は含まない。
- node tools/v16-performance.mjs /tmp/v3 で240秒時点から150体の移動ダミー、王（計測中の生存用にHP100倍）、Lv3武器4種。30秒×各版5回、順序を交互にして初回と各冒頭5秒を除外。v16-evidence/perf.jsonl の各6000ステップは v3 中央0.099ms、p95 0.370ms、v4 中央0.108ms、p95 0.405ms。追加処理の一つである支援役の全枠走査を出現時の登録に変更。変更前は perf-before.jsonl を参照。再計測でもp95が約0.035ms長い。環境負荷による変動があり、原因別の寄与は未分離。描画・GPU・実機fpsは含まない。
- 構文検査、差分の空白検査、出荷重量の合算を実施。出荷対象は SCHEMA v16。音声は v16-audio-inventory.md。
- Chrome 160 と標準ランチャーの起動がOS権限で停止。v16-evidence/browser.log に失敗記録。実ブラウザ検証のコマンドは HOSHIKUZU_SCREENSHOTS=.logs/v16-evidence/screens PUPPETEER_EXECUTABLE_PATH=/path/to/chromium node tests/regression.mjs。既設の puppeteer-core を一時リンクして試行し、リンクは終了後に撤去。ブラウザでの合格や実測fpsは主張しない。
