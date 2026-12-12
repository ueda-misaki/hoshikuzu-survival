#!/usr/bin/env python3
import json, os, re, shutil, subprocess, sys

CODEX = "/home/hatch/workspace/tools/codex-official/node_modules/.bin/codex"
WORK = "/home/hatch/workspace/imgprobe-v16"
OUT = "/home/hatch/workspace/hoshikuzu-survival-v4/.logs/v16-art"
RAW = os.path.join(OUT, "raw")
os.makedirs(RAW, exist_ok=True)
MAP = os.path.join(OUT, "mapping.json")
mapping = json.load(open(MAP)) if os.path.exists(MAP) else {}

STYLE = ("ゲーム用スプライト原画。画風は厳密に統一すること：濃紺（#172943）の太い輪郭線、"
         "焼き菓子の釉薬のような光沢のある塗り、左上に象牙色の反射、右下に青い影、"
         "粉糖の粒と星形の貫入（ひび模様）がアクセント。背景は単色マゼンタ（#FF00FF）で全面均一に塗る。"
         "被写体は中央に大きく配置し、四辺に少し余白を残す。文字・ロゴ・署名は入れない。")
CHAR = "主人公は星形の煎餅の女の子キャラクター（金の星形ボディ、ピンクのリボンを胸に結び、白く短い手足）。"

ITEMS = [
 ("player", STYLE + CHAR + "笑顔で両手を広げた基本ポーズ、全身。"),
 ("player-pose2", STYLE + CHAR + "元気に片手を前へ突き出す攻撃ポーズ、全身。"),
 ("player-walk", STYLE + CHAR + "歩行アニメーションのスプライトシート。同じキャラクターの全身を横一列に等間隔で4コマ並べる。各コマは同じ大きさ・同じ縦位置で、足の動きだけが歩行の4段階に変わる。コマ同士は重ならない。"),
 ("face-normal", STYLE + CHAR + "顔だけの大きなアップ。穏やかな通常の表情（丸い目、閉じた小さな口）。リボンは下端に少し見える。"),
 ("face-happy", STYLE + CHAR + "顔だけの大きなアップ。嬉しそうな笑顔（弧を描く閉じ目、開いた口）。リボンは下端に少し見える。"),
 ("face-damage", STYLE + CHAR + "顔だけの大きなアップ。ダメージを受けた表情（><型に閉じた目、開いた小さな口、頬に汗）。リボンは下端に少し見える。"),
 ("enemy-slime", STYLE + "敵キャラクター：焦げた煎餅色（茶色）の半透明スライム。ぷるぷるした丸い体、焦げ目の斑点、単純な目と口、小さくてもシルエットが読める形。"),
 ("enemy-slime-pose2", STYLE + "敵キャラクター：焦げた煎餅色の半透明スライムが、つぶれて横に広がったポーズ（着地・圧縮状態）。焦げ目の斑点、単純な目と口。"),
 ("enemy-slime-walk", STYLE + "敵キャラクター：焦げた煎餅色の半透明スライムの歩行（移動）アニメーションシート。同じスライムを横一列に等間隔で4コマ並べる。各コマは同じ大きさ・同じ縦位置で、体の上下動と潰れ具合だけが4段階に変わる。コマ同士は重ならない。"),
 ("enemy-rice", STYLE + "敵キャラクター：白い米粒のキャラクター。縦長の米粒ボディに短い手足と怒り顔、頭に小さな海苔の帯。"),
 ("enemy-golem", STYLE + "敵キャラクター：煎餅ゴーレム。角ばった煎餅の岩のような体、太い腕、貫入のひび模様、鈍い目つき。歩行していない基本ポーズ（両足を地面につけた立ち姿）。"),
 ("enemy-golem-walk", STYLE + "敵キャラクター：煎餅ゴーレムの歩行アニメーションシート。同じゴーレムを横一列に等間隔で2コマ並べる。各コマは同じ大きさ・同じ縦位置で、左右の足と腕の前後だけが入れ替わる。コマ同士は重ならない。"),
 ("enemy-crow", STYLE + "敵キャラクター：黒いカラスが横向きに飛ぶ姿。くちばしは金色、翼を広げ、進行方向は左向き。横長の構図。"),
 ("enemy-charger", STYLE + "敵キャラクター：突進する小さな煎餅の騎士。丸い煎餅ボディに短い角兜、前傾姿勢で横向き、進行方向は左向き。横長の構図。"),
 ("enemy-spitter", STYLE + "敵キャラクター：丸い煎餅ボディに大きな筒状の口を持つ敵。口をすぼめて何かを吐き出す直前の姿、頬が膨らんでいる。"),
 ("enemy-splitgolem", STYLE + "敵キャラクター：三つに割れかけた煎餅ゴーレム。体に大きな割れ目が2本入り、3つの塊が少しずつ離れかけている。貫入のひび模様。"),
 ("enemy-midboss", STYLE + "中ボス敵キャラクター：窯番ゴーレム。大きな煎餅の体に窯のレンガ模様のエプロン、頭に小さな炎、太い腕と厳しい目つき。ゴーレムより大きく威厳のある立ち姿。"),
 ("enemy-boss", STYLE + "ボス敵キャラクター：煎餅の王ゴーレム。巨大なひび割れ煎餅ボディ、星飾りのついた金の王冠、緑の締め込みと星形の前立て、筋肉質な太い腕、威厳のある怒り顔。"),
 ("enemy-boss-walk", STYLE + "ボス敵キャラクター：煎餅の王ゴーレム（金の王冠、緑の締め込み、星形の前立て、ひび割れ煎餅ボディ）の歩行アニメーションシート。2列×2行のグリッドに同じキャラクターを4セル配置する。各セルは同じ大きさで、足と腕の動きだけが歩行の段階に変わる。セル同士は重ならない。"),
 ("prop-kiln", STYLE + "小道具：煎餅を焼く丸い窯。レンガと土の質感、丸い焼き口から橙色の炎の光、煙突つき。"),
 ("prop-lantern", STYLE + "小道具：和風の提灯。白磁色の提灯に紺の縁取り、温かい橙色の光を放つ。縦長の構図。"),
 ("prop-crates", STYLE + "小道具：木箱の積み重ね。煎餅の入った木箱が2〜3個積まれ、星の焼印が押されている。"),
 ("prop-sacks", STYLE + "小道具：米袋の積み重ね。麻袋が2〜3個積まれ、紐で結ばれている。"),
 ("prop-sign", STYLE + "小道具：木の立て看板。星形の飾りが上に付いた小さな木製看板（文字は描かない、無地の板）。"),
 ("cutin-attack", STYLE + CHAR + "必殺技カットイン用の縦長イラスト。キャラクターの上半身アップ、決めポーズで片手を突き出し、周りに星屑の光。迫力のある斜め構図。"),
 ("cutin-triumph", STYLE + CHAR + "勝利カットイン用の縦長イラスト。キャラクターの上半身アップ、両手を上げて喜び、周りに星屑と紙吹雪の光。"),
 ("fx-burst", STYLE + "エフェクト素材：星屑のバースト。金と白の小さな星が放射状に飛び散る輪。中心は空けておく。キャラクターは描かない。"),
 ("fx-levelup", STYLE + "エフェクト素材：レベルアップの光柱と上昇する星々。縦に伸びる金色の光と小さな星の輪。キャラクターは描かない。"),
 ("fx-note", STYLE + "エフェクト素材：液体金属のような光沢のある音符ひとつ。青白い金属光沢、縦長の構図。キャラクターは描かない。"),
 ("gem", STYLE + "アイテム：星屑のジェム。小さな金の星形クリスタル、釉薬の光沢と象牙色の反射。"),
 ("item-bomb", STYLE + "アイテム：丸い爆弾。濃紺の球体に導火線と星の刻印、火花が散っている。"),
 ("item-onigiri", STYLE + "アイテム：大きなおにぎり。三角の白米に海苔、頬を膨らませたような丸み。縦長の構図。"),
 ("title", "ブラウザゲームのタイトルイラスト（横長16:9、全画面ベタ塗り、背景色の指定なし）。星屑の工房を守る星形煎餅の女の子キャラクター（ピンクのリボン）が中央で笑顔、周りに仲間の煎餅たちと小さな敵（スライム、ゴーレム、カラス）、背後に窯と提灯と星空。画風：濃紺（#172943）の太い輪郭、釉薬のような光沢、左上に象牙色の反射、粉糖の粒と星形の貫入がアクセント。タイトルロゴや文字は入れない（後から合成する）。"),
 ("bg-pattern", "ゲーム背景用のシームレスなパターン素材（全面ベタ塗り、背景色の指定なし）。群青色の夜空地に、小さな星屑と粉糖の粒、かすかな星形の貫入模様が均一に散る、静かで暗めのパターン。キャラクターは描かない。"),
]

only = sys.argv[1:] or None
for name, prompt in ITEMS:
    if only and name not in only:
        continue
    if mapping.get(name):
        print("skip", name, flush=True); continue
    full = ("画像生成ツール（imagegen）を使って、次の仕様で画像を1枚だけ生成してください。\n" + prompt +
            "\n生成した画像ファイルのパスを、最終メッセージに必ずそのまま1行で明記してください。")
    try:
        r = subprocess.run([CODEX, "exec", "-m", "gpt-6.3-astra", "-C", WORK, "--skip-git-repo-check", full],
                           stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=420)
        out = r.stdout + r.stderr
    except Exception as e:
        print("FAIL", name, e, flush=True); continue
    paths = re.findall(r"/home/hatch/\.codex/generated_images/[^\s\"']+?\.png", out)
    if not paths:
        print("NOPATH", name, out[-300:], flush=True); continue
    src = paths[-1]
    dst = os.path.join(RAW, name + ".png")
    shutil.copyfile(src, dst)
    mapping[name] = {"generated": src, "raw": dst}
    json.dump(mapping, open(MAP, "w"), ensure_ascii=False, indent=1)
    print("OK", name, src, flush=True)
print("DONE")
