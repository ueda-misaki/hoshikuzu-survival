# 指示20の画像生成記録

Codex 組み込み imagegen を素材ごとに1回使用した。全件 `transparent_background: false`。プレイヤーとスライムの第2ポーズにはそれぞれの既存原画を参照させた。美咲の通常顔には両方の既存原画を画風の参照として渡し、被弾・歓喜顔には生成した通常顔を渡した。

## player-pose2

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Draw the exact same character as the reference design, in the exact same illustration style. Preserve the five-point gold rice-cracker body, toasted markings, cream mittens and feet, dark outline, and identical muted pink ribbon with two tails. Pose 2: furrow the eyebrows into a determined expression, and bring one mitten up and the other inward in a ready-to-swing stance. Match the reference body scale and center. Do not introduce a new prop.

One centered sprite on an entirely uniform opaque pure magenta (#FF00FF) background. No background texture, shadows, border, or secondary elements. Keep all parts inside the canvas.
```

## enemy-slime-pose2

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Draw the exact same character as the reference design, in the exact same illustration style. Pose 2: squash the burnt brown blob to about 70 percent of its original height, spreading it sideways while keeping the face design, frown, pink cheeks, cream highlights, sage patches, gold cracks, and cream crown with sage band and gold star. Retain the baseline and visual center.

One centered sprite on an entirely uniform opaque pure magenta (#FF00FF) background. No background texture, shadows, border, or secondary elements. Keep all parts inside the canvas.
```

## fx-note

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Draw one bold single eighth note with a rounded head, upright stem, and one flag. Warm star gold with a small muted pink accent. Render as a clear silhouette for a tiny marimba projectile trail. No character, sparkles, or other marks.

One centered sprite on an entirely uniform opaque pure magenta (#FF00FF) background. No background texture, shadows, border, or secondary elements. Keep all parts inside the canvas.
```

## face-normal

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Draw Misaki, a young adult woman, as a chibi face icon with a short black bob, large dark brown eyes, a small beauty mark below the left corner of her mouth (viewer left), and a calm smile. Include only the shoulders of her camisole dress with a subdued floral print. Center the large face for a circular HUD crop. Use the supplied player and slime art as style references, matching their exact illustration style while creating this separate human character.

One centered sprite on an entirely uniform opaque pure magenta (#FF00FF) background. No background texture, shadows, border, or secondary elements. Keep all parts inside the canvas.
```

## face-damage

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Draw the exact same Misaki character as the face reference design in the exact same illustration style as the reference sprites. Match the framing, short black bob, beauty mark below the left corner of her mouth (viewer left), and muted floral camisole shoulders. Change only the expression to eyes squeezed shut and a downturned mouth in a wince. Center the large face for a circular HUD crop.

One centered sprite on an entirely uniform opaque pure magenta (#FF00FF) background. No background texture, shadows, border, or secondary elements. Keep all parts inside the canvas.
```

## face-happy

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Draw the exact same Misaki character as the face reference design in the exact same illustration style as the reference sprites. Match the framing, short black bob, beauty mark below the left corner of her mouth (viewer left), and muted floral camisole shoulders. Change only the expression to joy with narrow smiling eyes, a broad grin, and stronger muted pink blush. Center the large face for a circular HUD crop.

One centered sprite on an entirely uniform opaque pure magenta (#FF00FF) background. No background texture, shadows, border, or secondary elements. Keep all parts inside the canvas.
```

## 指示の反映と検証

参照画像のリボン、焼き目、王冠、顔立ちの維持と、表情変更の指示が反映された。スライムの全高は元絵の約77%で、約70%の指定より縦に厚みが残った。再生成は行わなかった。背景は不透明なマゼンタになったが、完全一様な #FF00FF にはならなかったため、外周RGBの中央値をキー色に用いた。RGB距離40以下を透明、125以上を不透明とし、その間を線形補間した。半透明縁のRGBは最寄りの不透明前景色で置き換えた。連結成分の面積による除去は行っていない。ポーズ・音符は外接矩形で切り出し、表情は元の正方形の構図を維持した。可逆 WebP を使い、40,000バイト以内になるまで寸法を縮めた。

明暗両背景で長辺48pxと92pxを目視した。マゼンタの縁残りや別人化は見当たらず、ポーズと3表情を区別でき、音符の旗・符幹・符頭が読めた。ほくろと花柄は48pxでは細部が目立ちにくい。
