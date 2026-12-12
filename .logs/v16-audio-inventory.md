# 音源棚卸し
|区間|既存の再生条件|不足|
|---|---|---|
|開幕|bgm-normal。密度0.55以上で tension|面別の風、窯、搬送音|
|中盤|密度または150秒で bgm-tension。midbosswarn|90秒遷移と設置予告の専用音|
|クライマックス|tension 継続|180秒の転調、第二窯番の声|
|決戦|王がいる間 bgm-boss、bosswarn|王の半減合図|
|共通|合成 level/hurt/kill/pickup/hit/warn/split、録音 sfx-bomb。声は上記のほか clear/death/endless/levelup/revive/ult|ダッシュと再使用、再抽選・除外、分岐確定|

新曲なし。FFmpeg libvorbis q3.4 で画像ストリームを除き再圧縮。44.1kHz ステレオ f32le のデコードバイトを旧→新で比較。tension 23373000→23373000（2921625フレーム）、boss 19756800→19756800（2469600フレーム）。q1.6 は boss に非単調DTS警告が出たので不採用。聴感とブラウザの継ぎ目は未確認。
