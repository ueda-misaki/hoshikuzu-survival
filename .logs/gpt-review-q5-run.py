#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 5 (Phaser 3 migration) — gpt-6.2-sol."""
import json, subprocess, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hoshikuzu-survival"
def read(p):
    with open(REPO + "/" + p) as f: return f.read()

files = ["index.html", "js/data.js", "js/audio.js", "js/simulation.js",
         "js/diagnostics.js", "js/selftest.js", "js/main.js",
         "js/scenes/BootScene.js", "js/scenes/TitleScene.js", "js/scenes/GameScene.js",
         "js/scenes/UIScene.js", "js/scenes/WorldView.js", "js/scenes/DemoPanel.js",
         "tests/regression.mjs"]
bundle = ""
for p in files:
    bundle += f"\n\n===== FILE: {p} =====\n" + read(p)
arch = read("ARCHITECTURE.md")
schema = read("SCHEMA.md")

prompt = f"""You are an independent code reviewer for a browser game that was just migrated from vanilla Canvas 2D (single HTML file) to **Phaser 3.90.0** (vendored locally, not in scope — do not ask for it). Review the FULL new file set below against the architecture document.

CONTEXT — why this migration exists (user's real-device verdict on v4, in Japanese, paraphrased): "It's better, but overall still mediocre. I feel the limits of plain HTML/Canvas. Migrate to a web game framework, with effects that cover the whole screen and a real HUD. Gameplay only happens in the center of the screen and the rest looks like a normal homepage, and scrolling sometimes triggers by accident."

APPROVED DESIGN DECISIONS (do not flag as defects; they are deliberate):
- Phaser 3.90.0 vendored at lib/phaser.min.js, loaded via plain script tags with a global namespace (chosen so file:// and GitHub Pages both work). Zero external requests.
- Audio: the existing Web Audio synth module was ported as js/audio.js; Phaser Sound is NOT used. Mute behaviour and the earlier keyboard-focus fix carry over.
- World 2600x2600, camera follow with lerp + bounds, design resolution 720x1280 with Scale FIT + autoCenter; letterbox areas are painted with the game's background pattern (not page background).
- Spawn logic adapted: enemies spawn on a ring around the CAMERA view, clamped into the world (spawn intervals/counts/stats unchanged).
- HARD CONSTRAINT: no balance/difficulty numbers changed vs v4 (spawn formula, enemy HP/scaling, XP curve, boss HP 2400, weapon/evolution stats, player/growth). js/data.js separates structural constants under a WORLD key; the regression suite deep-compares the rest against tests/data-baseline-v4.json.
- Error policy carried over: visible banner ONLY on main-loop failure / boot failure; all other errors and unhandled rejections go to a ring-buffer debug log (20 entries + counter) viewable in ?demo; __hoshikuzuDebug hook exists for regression tests.
- ?demo (in-Phaser debug UI) and ?selftest (autoplay + invariant assertions) carried over.

ARCHITECTURE.md (source of truth for structure):
```markdown
{arch}
```

SCHEMA.md (numbers source of truth — long; use it to spot-check data.js values you can see):
```markdown
{schema}
```

FULL FILE SET (index.html, all js/, tests/regression.mjs):
{bundle}

Answer with:
1. Verdict summary.
2. Findings, each with severity (major/minor/nit), the file and line number(s), why it matters, and whether it is a real defect in the code shown or speculation.
3. Specifically check: (a) scene lifecycle — are scenes/listeners/tweens/emitters created on start and properly shut down on restart (retry from result, title->game->result->game loops), any duplicate event listeners or leaked emitters after multiple restarts; (b) particle/pool budgets — emitters and groups have caps, no per-frame allocations in update hot paths; (c) resize/orientation — Scale Manager config and any manual resize handlers, HUD anchoring on both 390x844 and 1280x800, letterbox painting; (d) iOS Safari — audio unlock path (AudioContext resume on first pointer), any Phaser features used that iOS 15 Safari lacks (roundRect, ctx.filter, etc.) in game code paths, pointer capture assumptions; (e) the sim/render split — fixed 1/60 timestep preserved including slow-motion and level-up pause, camera clamping vs world clamp consistency, spawn ring math near world edges (can enemies spawn inside the camera view near edges? is that acceptable per the design note?); (f) error policy — enumerate every path that can show the banner and confirm only loop/boot failures remain; the debug log ring buffer cannot throw on weird rejection reasons (circular objects); (g) balance freeze — spot-check js/data.js numbers against SCHEMA.md and the regression diff-guard (does the guard actually cover all balance fields, or can some drift silently?); (h) port completeness — anything from the v4 feature list in the context (weapons+evolutions, boss intro/charge/summons, events, heal item, combo, hitstop, slow-mo, damage numbers, low-HP vignette, face icon states, result rank/count-up/lines, pose2/pop/dissolve/trails) that appears missing or behaviourally different in the new code; (i) the regression tests actually detect what they claim (scroll lock, camera follow, minimap, HUD presence, no-overlay on nonfatal errors)."""

body = {"model": "gpt-6.2-sol",
        "messages": [{"role": "user", "content": prompt}]}
req = urllib.request.Request("https://api.openai.com/v1/chat/completions",
                             data=json.dumps(body).encode(), method="POST")
req.add_header("Content-Type", "application/json")
add_surrogate_to_request(req, "custom.openai", allowed_hosts=["api.openai.com"])

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")
with urllib.request.build_opener(NoRedirect()).open(req, timeout=900) as resp:
    data = read_json_response(resp)
print(data["choices"][0]["message"]["content"])
print("\n=== USAGE ===")
print(json.dumps(data.get("usage", {})))
