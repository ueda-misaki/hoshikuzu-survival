#!/usr/bin/env python3
import json, os, re, shutil, subprocess
CODEX = "/home/hatch/workspace/tools/codex-official/node_modules/.bin/codex"
WORK = "/home/hatch/workspace/imgprobe-v16"
prompt = ("画像生成ツール（imagegen）を使って、次の仕様で画像を1枚だけ生成してください。\n"
"ゲーム用スプライト原画。画風は厳密に統一すること：濃紺（#172943）の太い輪郭線、焼き菓子の釉薬のような光沢のある塗り、左上に象牙色の反射、右下に青い影、粉糖の粒と星形の貫入（ひび模様）がアクセント。背景は単色マゼンタ（#FF00FF）で全面均一に塗る。被写体は中央に大きく配置し、四辺に少し余白を残す。文字・ロゴ・署名は入れない。"
"主人公は星形の煎餅の女の子キャラクター。顔だけの大きなアップ。表面は必ず煎餅らしい焼き色の濃淡・焦げ目・粉糖の粒・貫入のひびで質感豊かに描くこと（単色の黄色い星にしない）。穏やかな通常の表情（丸い目、小さく閉じた口）。胸元のピンクのリボンが下端に少し見える。\n"
"生成した画像ファイルのパスを、最終メッセージに必ずそのまま1行で明記してください。")
r = subprocess.run([CODEX, "exec", "-m", "gpt-6.3-astra", "-C", WORK, "--skip-git-repo-check", prompt],
                   stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=420)
out = r.stdout + r.stderr
paths = re.findall(r"/home/hatch/\.codex/generated_images/[^\s\"']+?\.png", out)
print(paths[-1] if paths else "NOPATH " + out[-300:])
if paths:
    shutil.copyfile(paths[-1], "/home/hatch/workspace/hoshikuzu-survival-v4/.logs/v16-art/raw/face-normal.png")
    print("replaced face-normal")
