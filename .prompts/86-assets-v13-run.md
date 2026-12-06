# 指示書 86 — 提灯スプライト

Codex の組み込み image generation に同一プロンプトを2回実行。

```text
Cute flat Japanese game illustration, thick clean outlines in dark ink brown (#3a2f2a),
soft palette: cream #f7f0e1, muted pink #d98a9e, sage green #9caf88, star gold #d9a441.
Simple bold shapes, readable when shrunk to 48 pixels. No text, no letters, no watermark.

Generate a single workshop prop sprite, matching the bold warm hand-drawn look of the existing kiln prop in the conversation. Draw a round cream Japanese washi paper lantern hanging from a short dark-brown cord connected to the lantern. Decorate the paper with three small gold stars, all printed on the lantern. Soft warm light contained within the lantern silhouette. Subtle paper ribs, restrained flat color shading, clear silhouette. Center the entire lantern and its cord with generous margins on all sides. The entire background must be one perfectly uniform opaque solid RGB (255, 0, 255) #FF00FF chroma-key field, including all four corners. No background texture, shadows, halo, gradients, scenery, or floating decorations.
```

- 効いた指示：丸いクリーム色の提灯、紐、金色の星3つ、中央配置。太い茶色の輪郭と暖色の配色は既存の窯に合わせた。
- 効かなかった指示：原画の背景を厳密に一様な #FF00FF にする。初回の左上 RGB は (242, 15, 242)、再試行では (241, 15, 242)。生成ツールは両方とも正常終了。
- 初回原画：`/home/hatch/.codex/generated_images/01a24aed-a79a-7853-96b2-5a79a63be200/exec-f88babb0-3a3c-4732-8cc9-9f3363152fdc.png`
- 採用原画：`/home/hatch/.codex/generated_images/01a24aed-a79a-7853-96b2-5a79a63be200/exec-fac435e1-128c-41b7-9803-2c3af6f1e219.png`。再試行の原画をそのままコピーし、出荷 WebP は従来の距離ベースのキーイングで作成。
