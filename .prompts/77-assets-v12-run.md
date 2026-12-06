# 指示書 77 — v12 新規敵スプライト生成記録

Codex 内蔵 imagegen で各1回生成。共通参照は `assets/src/enemy-slime.png` と `assets/src/enemy-golem.png`。

## 堅焼きダッシュ

> Use case: stylized-concept. Create one new single-frame Japanese game enemy sprite. Use both attached sprites as style references only, including their bold outlines and compact proportions. Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a), soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441. Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark. Center the full character with clear margin on every edge. Entire background must be one perfectly flat solid RGB #FF00FF, with no shadows, gradient, texture or scenery. Subject: Katayaki Dash, an anthropomorphic hard round Japanese rice cracker with a dark toasted-brown disk-shaped body, a determined angry face, a sage-green hachimaki, and tiny limbs in a side-facing running pose with a slight forward lean. Show momentum through its stance and trailing headband ends. No separate speed marks.

## 醤油だれ壺

> Use case: stylized-concept. Create one new single-frame Japanese game enemy sprite. Use both attached sprites as style references only, including their bold outlines and compact proportions. Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a), soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441. Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark. Center the full character with clear margin on every edge. Entire background must be one perfectly flat solid RGB #FF00FF, with no shadows, gradient, texture or scenery. Subject: Soy Sauce Jar, a round ceramic jar character filled with deep brown soy glaze. Its broad open mouth doubles as the jar opening, expressive squint and about to spit, with a small glossy dark soy-sauce projectile visibly peeking out from the mouth and attached to the silhouette. Tiny hands and feet. Simple warm cream and brown glazed pottery with restrained sage accents.

## 三つ割りゴーレム

> Use case: stylized-concept. Create one new single-frame Japanese game enemy sprite. Use both attached sprites as style references only, including their bold outlines and compact proportions. Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a), soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441. Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark. Center the full character with clear margin on every edge. Entire background must be one perfectly flat solid RGB #FF00FF, with no shadows, gradient, texture or scenery. Subject: Three-Split Golem, a small square golden toasted rice-cracker golem from the same family as reference image 2, with a more compact squat silhouette, short stubby arms and legs, and a small sage sash. Three large distinct jagged dark cracks cut into its square body and make the body look about to split into three chunks. Keep the whole character intact and its simple frowning face legible. No scattered fragments.

太い茶色の輪郭とセージ色の装飾が3枚に反映された。ハチマキと走る姿勢、口元の弾、胴の3方向の亀裂を目視確認した。完全な一色 #FF00FF の指定は原画に厳密には反映されず、上端60行の RGB 中央値は順に (252, 4, 250)、(251, 5, 251)、(252, 7, 249) だった。原画はそのままコピーし、既存の距離ベースのキーイングで透過した。
