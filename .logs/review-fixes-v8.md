指示書43に従い、SCHEMA の数値を指示書に揃え、音声開始と演出の欠陥、計測値と公開手順の不整合を修正する。

- simulation 回帰は全 PASS（64 assertions、300 秒完走を含む）。
- play-bot 30ランの結果は instruments-playbot-v8-final.json。クリアは24/30で G1 未達、G2–G8 は達成。Lv10 中央値 129.60 秒、150 秒生存は30ラン。
- Web Audio ハーネスは全 PASS。描画スタブで LOD の 100→101→100→90→89 体、ボム振幅 8px、14.8 の「−15」表示を確認。perf-profile のプローブはファイル・合成ともにスタブで PASS。
- ブラウザ検証は Chromium の起動時に unshare が拒否され中断。実ブラウザの demo / selftest と perf-profile のフレーム計測は未確認。

公開した BGM の指標

Published q4 bgm-normal attempt=2 start=60.00s length=39.75s correlation=0.9462 click=3.082 LUFS=-16.05 bytes=636361 WAIVED click
Published q4 bgm-tension attempt=1 start=14.75s length=69.25s correlation=0.9308 click=8.396 LUFS=-16.10 bytes=1015033 WAIVED click
Published q4 bgm-boss attempt=1 start=5.00s length=59.00s correlation=0.7888 click=6.191 LUFS=-16.11 bytes=846734 WAIVED click

audio-analyze の目標判定

PASS normal -16.05 LUFS (target -16 ±2)
PASS tension -16.10 LUFS (target -16 ±2)
PASS boss -16.11 LUFS (target -16 ±2)
PASS tension high vs normal 7.94 pt (target ≥ +5 pt)
PASS boss high vs normal 8.85 pt (target ≥ +5 pt)
PASS tension onsets vs normal 16.62% (target ≥ +10%)
