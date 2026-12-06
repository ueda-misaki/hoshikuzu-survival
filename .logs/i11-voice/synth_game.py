#!/usr/bin/env python3
"""Re-record the 8 game voice lines with AivisSpeech まお, per-line styles."""
import json, urllib.request, urllib.parse
from pathlib import Path
BASE = "http://127.0.0.1:10101"
OUT = Path.home()/"workspace/hoshikuzu-survival/.logs/i11-voice/raw"
# id, text, style_id, style_name
JOBS = [
    ("levelup",    "レベルアップ！",                        888753762, "あまあま"),
    ("ult",        "奥義発動！いくよ！",                    888753764, "からかい"),
    ("bosswarn",   "大きいのが来るよ",                      888753765, "せつなめ"),
    ("midbosswarn","窯番ゴーレムだ、気をつけて",            888753765, "せつなめ"),
    ("clear",      "やったー！工房を守り切ったね、先輩",    888753762, "あまあま"),
    ("death",      "ごめんね先輩、次は守ってみせるから",    888753765, "せつなめ"),
    ("revive",     "まだ終わってないよ！",                  888753761, "ふつー"),
    ("endless",    "エンドレス、行けるとこまで行こう、先輩", 888753762, "あまあま"),
]
def post(path, data=None, raw=False):
    req = urllib.request.Request(BASE+path, data=(json.dumps(data).encode() if data is not None else b""),
                                 headers={"Content-Type":"application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r: body = r.read()
    return body if raw else json.loads(body)
for lid, text, sid, sname in JOBS:
    q = post(f"/audio_query?text={urllib.parse.quote(text)}&speaker={sid}")
    wav = post(f"/synthesis?speaker={sid}", data=q, raw=True)
    (OUT/f"{lid}.wav").write_bytes(wav)
    print(lid, sname, len(wav), "bytes")
