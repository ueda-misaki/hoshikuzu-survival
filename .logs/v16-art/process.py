#!/usr/bin/env python3
"""生成原画 → ゲーム用 WebP 変換。
単枚: マゼンタ抜き→トリム→既存 webp と同寸にリサイズ。
シート: マゼンタ抜き→コマ検出→各コマをセルに収めて再構成。
title/bg-pattern: ベタ塗りのままリサイズ。"""
import os
import numpy as np
from PIL import Image

ROOT = "/home/hatch/workspace/hoshikuzu-survival-v4"
RAW = os.path.join(ROOT, ".logs/v16-art/raw")
SHEETS = {"player-walk": (4, 1), "enemy-slime-walk": (4, 1), "enemy-golem-walk": (2, 1), "enemy-boss-walk": (2, 2)}
FULL = {"title", "bg-pattern"}

def key_magenta(im):
    a = np.asarray(im.convert("RGB")).astype(np.int32)
    dist = np.abs(a[:, :, 0] - 255) + np.abs(a[:, :, 1]) + np.abs(a[:, :, 2] - 255)
    alpha = np.clip((dist - 60) * 4, 0, 255).astype(np.uint8)
    # マゼンタの色移り除去: 透明寄りの画素は色を落とす
    rgb = a.copy()
    weak = alpha < 255
    rgb[weak] = (rgb[weak] * (alpha[weak, None] / 255.0)).astype(np.int32)
    out = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), alpha])
    return Image.fromarray(out, "RGBA")

def trim(im):
    bbox = im.getchannel("A").getbbox()
    return im.crop(bbox) if bbox else im

def fit(im, size):
    return im.resize(size, Image.LANCZOS)

def split_frames(im, cols, rows):
    """内容のある帯からコマを切り出す。失敗時は等分。"""
    alpha = np.asarray(im.getchannel("A"))
    frames = []
    if rows == 1:
        colhas = alpha.max(axis=0) > 10
        groups, start = [], None
        for i, v in enumerate(colhas):
            if v and start is None: start = i
            if not v and start is not None: groups.append((start, i)); start = None
        if start is not None: groups.append((start, len(colhas)))
        groups = [g for g in groups if g[1] - g[0] > 20]
        if len(groups) == cols:
            for (x0, x1) in groups:
                frames.append(trim(im.crop((x0, 0, x1, im.height))))
            return frames
    # 等分フォールバック
    w, h = im.width // cols, im.height // rows
    for r in range(rows):
        for c in range(cols):
            frames.append(trim(im.crop((c * w, r * h, (c + 1) * w, (r + 1) * h))))
    return frames

report = []
for name in sorted(os.listdir(RAW)):
    if not name.endswith(".png"): continue
    base = name[:-4]
    raw = Image.open(os.path.join(RAW, name))
    old_path = os.path.join(ROOT, "assets", base + ".webp")
    old = Image.open(old_path)
    ow, oh = old.size
    if base in FULL:
        out = raw.convert("RGB").resize((ow, oh), Image.LANCZOS)
        out.save(old_path, "WEBP", quality=88)
    elif base in SHEETS:
        cols, rows = SHEETS[base]
        keyed = key_magenta(raw)
        frames = split_frames(keyed, cols, rows)
        cw, ch = ow // cols, oh // rows
        canvas = Image.new("RGBA", (ow, oh))
        for i, fr in enumerate(frames[:cols * rows]):
            cell = Image.new("RGBA", (cw, ch))
            scaled = fr.copy()
            scaled.thumbnail((cw, ch), Image.LANCZOS)
            cell.paste(scaled, ((cw - scaled.width) // 2, (ch - scaled.height) // 2), scaled)
            canvas.paste(cell, ((i % cols) * cw, (i // cols) * ch))
        canvas.save(old_path, "WEBP", quality=90)
        report.append(f"{base}: sheet {cols}x{rows} frames={len(frames)}")
    else:
        keyed = trim(key_magenta(raw))
        fit(keyed, (ow, oh)).save(old_path, "WEBP", quality=90)
    # 原画を assets/src へ
    raw.save(os.path.join(ROOT, "assets/src", base + ".png"))
    report.append(f"{base}: -> {ow}x{oh}, {os.path.getsize(old_path)} bytes")
print("\n".join(report))
