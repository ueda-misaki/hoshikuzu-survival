# 指示 11 の画像生成記録

Codex 組み込み imagegen を各素材に1回使用。出力の背景設定は `transparent_background: false`。ボスの参照画像は `assets/src/enemy-golem.png`。

## enemy-boss

Create the Great Charred Golem King game boss sprite, the royal version of the reference rice cracker golem. Match its frontal pose, square-domed toasted rice cracker body, oversized segmented fists, stubby feet, dark nori sash with sage tie and star clasp, and iconic half-lidded expression. Make him much more imposing, with a darker toasted amber body, more cracks, an angry but cute face and a clearly visible golden star-tipped crown. One centered, full silhouette sprite with ample margin on a perfectly uniform, opaque, solid pure chroma-key magenta (#FF00FF) background. No floor, cast shadow, gradient, added effects, frame or other objects. Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a), soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441. Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

## enemy-crow

Create a Roasted Nori Crow enemy game sprite. Strict side profile facing right, golden-brown beak, black charcoal nori-wrapped body, wings spread mid-flight, swept-back tail, quick determined expression. Keep the wide horizontal silhouette in a single cohesive shape, with dark olive highlights that suggest toasted seaweed. One centered, full silhouette sprite with ample margin on a perfectly uniform, opaque, solid pure chroma-key magenta (#FF00FF) background. No floor, cast shadow, gradient, added effects, frame or other objects. Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a), soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441. Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

## item-onigiri

Create a Healing Onigiri game item sprite. One gently rounded triangular white rice ball with a black nori wrap, a tiny sage-green leaf on top and a small cream wisp of steam curling close above the top. Warm gentle simple appearance, bold ink outline and very legible silhouette. One centered, full silhouette sprite with ample margin on a perfectly uniform, opaque, solid pure chroma-key magenta (#FF00FF) background. No floor, cast shadow, gradient, added effects, frame or other objects. Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a), soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441. Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

## 生成と変換の結果

ボスの参照画像、カラスの横向き、葉と湯気の指定は出力に反映された。背景はマゼンタだったが、画素値は厳密な一色の #FF00FF ではなかった。色距離キーで除去した。前回のマスク処理ではボスの腕と胴の隙間のマゼンタが残り、独立した湯気が消えた。穴埋めを外し、おにぎりに限って湯気の連結領域も保持した。

## 使用した変換スクリプト

リポジトリルートから実行し、セッション側の原画パスをボス、カラス、おにぎりの順に渡す。

```python
from pathlib import Path
from shutil import copyfile
from sys import argv

import numpy as np
from PIL import Image
from scipy import ndimage

for name, source in zip(("enemy-boss", "enemy-crow", "item-onigiri"), argv[1:], strict=True):
    original = Path("assets/src") / f"{name}.png"
    copyfile(source, original)
    with Image.open(original) as image:
        print(original, image.size, original.stat().st_size, flush=True)
        rgb = np.array(image.convert("RGB"), dtype=np.float32)

    distance = np.linalg.norm(rgb - [250, 7, 249], axis=2)
    labels, _ = ndimage.label(distance > 52)
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    main = counts.argmax()
    subject = labels == main
    if name == "item-onigiri":
        # The steam is a separate shape above the rice ball.
        counts[main] = 0
        subject |= labels == counts.argmax()
    core = ndimage.binary_erosion(subject, iterations=2)
    edge = ndimage.binary_dilation(subject, iterations=2) & ~core & (distance > 28)
    alpha = core.astype(float)
    alpha[edge] = np.clip((distance[edge] - 28) / 100, 0, 1)

    # Replace magenta-contaminated edges with the nearest clean interior color.
    y, x = ndimage.distance_transform_edt(~core, return_distances=False, return_indices=True)
    rgb[edge] = rgb[y[edge], x[edge]]
    rgba = Image.fromarray(np.dstack([rgb, alpha * 255]).astype("uint8"))
    rgba = rgba.crop(rgba.getbbox())
    rgba.thumbnail((256, 256), Image.Resampling.LANCZOS)
    png = Path("/tmp") / f"hoshikuzu-v3-{name}.png"
    rgba.save(png)
    output = Path("assets") / f"{name}.webp"
    with Image.open(png) as transparent:
        transparent.save(output, quality=85, method=6)
    print(output, rgba.size, output.stat().st_size, flush=True)
```
