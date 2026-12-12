# v16 新規アート生成 記録（2026-12-12）

- 経路: 公式 Codex 0.177.3 の imagegen、モデル指定 `-m gpt-6.3-astra`（Codex exec セッション）。生成原画とパスの対応は mapping.json、生成ドライバは gen_driver.py、変換は process.py。
- 画風アンカー: V4_ART_DIRECTION.md（濃紺 #172943 の太い輪郭、釉薬の光、左上に象牙反射・右下に青影、粉糖と星形貫入）。全34点を目視確認し、アンカー一致を確認。face-normal は初回生成が単色寄りで質感が不足したため1回だけ再生成して差し替えた。
- 差し替え範囲（34点）: プレイヤー（player / player-walk 4コマ / player-pose2）、表情3点、敵11種（slime・slime-walk 4コマ・slime-pose2・rice・golem・golem-walk 2コマ・crow・charger・spitter・splitgolem・midboss・boss・boss-walk 2x2）、小道具5点、カットイン2点、FX3点、gem、アイテム2点、title、bg-pattern。原画は assets/src/、ゲーム用は既存と同寸の透過 WebP に変換。
- 差し替え対象外: アイコン16点（icon-*.webp）。理由: icon-strip からの機械切り出し素材で、生成シートの整列誤差が UI の判読性を直接損なうリスクが高く、今回の刷新効果（画面の主役であるキャラ・敵・小道具）に対して割に合わないため現行維持とした。
- 予告可読性: 予告は描画コード側（白＋朱の二重線、深度16）で担保されており、素材差し替えの影響を受けない。差し替え後のブラウザ回帰でも予告関連の検査を含む 52/52 が通過。
- 重量: 差し替えで増えた分（title・カットイン等）は WebP 品質調整で吸収し、出荷総量 4,999,996 バイト（目安5MB以内・上限8MB）。
- 検証: 差し替え後に tests/regression.mjs を再実行し 52/52 PASS（ログ regression-after-art2.log、スクリーンショット screens/）。タイトル・ゲーム・ボス・ステージ画面を目視し、マゼンタ残りや表示崩れなし。
