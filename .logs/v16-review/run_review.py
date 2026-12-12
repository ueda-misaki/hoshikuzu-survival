#!/usr/bin/env python3
import json, sys
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
sys.path.insert(0, "/home/hatch/workspace/custom-connectors/custom.openai/bin")
import importlib.util
spec = importlib.util.spec_from_file_location("oai", "/home/hatch/workspace/custom-connectors/custom.openai/bin/openai_api.py")
oai = importlib.util.module_from_spec(spec); spec.loader.exec_module(oai)

diff = open("/home/hatch/workspace/hoshikuzu-survival-v4/.logs/v16-review/diff.patch", encoding="utf-8").read()

prompt = f"""あなたは独立レビュアーです。ブラウザゲーム「星屑サバイバル」Ver 4.0.0（Phaser 3、ビルド不要、相対パス、外部リクエストゼロ、セーブは localStorage）の変更差分をレビューしてください。実装は別モデルが行いました。あなたはコードを変更せず、実在する欠陥と設計上の問題だけを指摘してください。

## レビュー対象
- 対象: f63cf07..e9d232b の差分のうち、index.html、js/ 配下全ファイル（data.js, save.js, simulation.js, scenes/DemoPanel.js, GameScene.js, TitleScene.js, UIScene.js, WorkshopLight.js, WorldView.js）、tests/regression.mjs、tools/v16-matrix.mjs、tools/v16-performance.mjs、PLAN.md、SCHEMA.md、CHANGELOG.md、V4_ART_DIRECTION.md、README.md の差分（下記に全文添付）。
- 対象外: assets/audio のバイナリ2件（BGM再圧縮のみ、PCM長一致は検証済み）、.logs/ 配下の証拠・台帳ファイル。これらが手元に無いことを欠陥として指摘しないでください。

## 観点
1. 凍結条件: 固定タイムステップの維持、sim（simulation.js）と render（scenes）の分離が崩れていないか。
2. フェーズ遷移（0/90/180/240秒境界）とダッシュ（2本指・ポインター保持）の実装妥当性。
3. 分岐進化（全8武器A/B）・共鳴の数値と UI 表示の整合。
4. 旧セーブ初期化フロー（確認するまで書き込みを止める）の安全性：データ消失・上書き競合・別タブ経路。
5. 攻撃予告の可読性（白の下線＋朱の二重線、粒子・閃光より前に描画）。
6. iPhone Safari 性能リスク（毎フレーム計算、走査、割当て）。
7. その他、実在する欠陥（根拠となるファイル・箇所を必ず示すこと）。

## 承認済み事項（誤検知しないこと）
- 出荷総量 4.93MB は予算（目安5MB以内／上限8MB）内であり問題ではない。
- テレメトリ30走のクリア 23/30（v3 は 26/30）は「難化」として記録済みで、バランス判断は保留中の未判断事項。数値の事実確認はよいが、欠陥として扱わないこと。
- 旧セーブのリセット前提は仕様として確定済み（確認フロー付き初期化）。

## 出力形式
指摘ごとに: [重大度 major/minor/nit] [観点番号] ファイル:箇所 — 問題の説明と根拠。実在が疑わしいものは「未実証」と明記。問題が無い観点は「問題なし」と明記。最後に総合判定（合格／条件付き合格／不合格）。

## 差分
```diff
{diff}
```"""

out = oai.call("POST", "/v1/chat/completions", {
    "model": "gpt-6.2-sol",
    "messages": [{"role": "user", "content": prompt}],
})
print(json.dumps({"usage": out.get("usage")}, ensure_ascii=False))
open("/home/hatch/workspace/hoshikuzu-survival-v4/.logs/v16-review/review-sol.md", "w", encoding="utf-8").write(out["choices"][0]["message"]["content"])
print("saved")
