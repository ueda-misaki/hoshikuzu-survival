#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 13 (Ver 2.5.0) — gpt-6.2-sol."""
import json, subprocess, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hz-i13-integ"
BASE = "83d780d"  # shipped Ver 2.4.0

def section(path, start_marker):
    text = open(f"{REPO}/{path}").read()
    idx = text.find(start_marker)
    return text[idx:] if idx >= 0 else text

plan_v14 = section("PLAN.md", "## v14")
schema_v14 = section("SCHEMA.md", "## アニメーション/演出 (v14)")
diff = subprocess.run(["git", "-C", REPO, "diff", BASE, "--", "js", "index.html"],
                      capture_output=True, text=True).stdout
reg = open(f"{REPO}/tests/regression.mjs").read()
reg_v14 = reg[reg.find("v14") - 200:] if "v14" in reg else reg

prompt = f"""You are an independent code reviewer for a Phaser 3 browser game (vanilla JS, no build step). This change is "quality loop iteration 13 / Ver 2.5.0" against the shipped Ver 2.4.0 (commit {BASE}). Review the DIFF below against the design documents.

USER REQUIREMENTS:
0. BUG FIX (P0): player HP sometimes displayed as a non-integer. Root cause (established): applyArmor returns damage * armorMul * armor.per^level (fractional), so player.hp becomes fractional; the HUD printed player.hp raw. DECISION: keep the sim float (balance must be preserved EXACTLY) and guarantee integer display via playerHpDisplay = Math.max(0, Math.ceil(hp)) and playerMaxHpDisplay = Math.round(maxHp), routed through every player-visible HP number. Audit: (a) trace every place a player-visible HP number is rendered and confirm it goes through the helpers or is intrinsically integer; (b) confirm no sim formula changed (the simulation.js diff should be ONLY the two helpers + exports); (c) judge the ceil choice (alive player never sees 0).
1. Sprite animation: player tilt/bob/hurt-squash/blink/hair-sway (procedural substitutes allowed where the sprite has no separate eye/hair layers — blink is a brief vertical scale, hair sway a slight whole-sprite rotation; judge whether these substitutes are acceptable or misleading), per-type enemy locomotion cycles, hurt flinch (render offset only), death squash-fade, boss idle menace. All render-side only; sim positions/timing must not change.
2. Graphics: per-weapon colour/silhouette identity (SCHEMA weaponColors), evolution gold shift + ring flash, ult field shockwave ring, floor variation + fading decals (cap 40, under enemies/telegraphs), XP gem glint.
3. HUD: HP damage ghost bar (white, follows at 1.6/s) + heal flash, XP shine in last 15%, boss bar phase ticks at 25%, passive level pips, damage-number typography unification (700 weight, 3px #3a2410 outline; the juice gold/17px tier for >=40 must survive), minimap clarity, build panel transitions.
4. Presentation: evolution banner once per evolution (1.1s, non-blocking), synergy discovery flash once per synergy (0.5s), first-time gimmick callouts once per gimmick type per run (kiln eruption, stardust vent; 2.2s), results build-icon reveal order (0.09s/item).
5. Build manifestation (Brotato-inspired, user-added): owned weapons (except the okaki satellite, which already orbits physically) float as small icons orbiting the player (20px, radius 46px, 0.11Hz, alpha <=0.9, no glow), evolved = gold frame, level pips under icons matching the build panel; passives tint a ground ring + up to 8 particles. At max density icon alpha drops to 0.75. Governor tiers thin effects but icons are never removed.

APPROVED / DELIBERATE DECISIONS (do not flag as defects):
- Sim stays float internally; only display is integer-guaranteed (see 0).
- Gameplay numbers are frozen: the regression harness excludes the new presentation namespaces (anim, hud, and the v14 additions to show) from the v7 balance snapshot, following the same pattern as earlier iterations (juice, show). Audit that the exclusion does not also hide a balance table.
- Save format v1 frozen; js/save.js unchanged.
- Deterministic play-bot telemetry T0 (30 runs, 0-meta normal) after this change is IDENTICAL to iteration 12 on every metric (clear 86.7%, death median 284.9s, Lv10 114.7s, boss kill 83.3%/44.25s, first evolution 191.1s, enemies@240 = 68) — treat sim non-interference as measured, and focus your audit on render/HUD correctness, legibility, and restraint.
- The play judgement that matters (animation feel on a real phone) is reserved for the user; do not demand it.

SPECIFIC AUDITS REQUESTED:
- Legibility: can buildAura icons, decals, evolution/synergy banners, or callouts obscure or be confused with telegraphs (charger wind-up flash, kiln eruption ring, spitter aim) or with real weapon projectiles/satellites? Check draw order and alpha/size caps in the diff.
- Animation overload: count simultaneous motion systems around the player at max density + full build; is there a real risk of visual mush? Are governor tiers actually wired to the quality governor's state?
- Ghost bar: can the ghost value exceed maxHp, go below current HP, or desync on revive/heal/full-HP?
- Regression blind spots: the v14 checks verify animation states via rendered sprite transforms (no dedicated accessors) and graphics calls for frames/pips. Judge what could pass while broken.

PLAN v14 (design source of truth):
```markdown
{plan_v14}
```

SCHEMA v14 (numbers source of truth):
```markdown
{schema_v14}
```

REGRESSION v14 section (excerpt):
```js
{reg_v14[:12000]}
```

DIFF vs Ver 2.4.0 (js + index.html):
```diff
{diff}
```

Return: a verdict (Approve / Request changes), a findings table (severity, file/line, finding, whether it is real from the code shown), and short audit sections for legibility, animation overload, ghost bar, and regression blind spots. Be concrete; do not invent files you were not shown — say "not in the supplied diff" where relevant."""

body = {
    "model": "gpt-6.2-sol",
    "messages": [{"role": "user", "content": prompt}],
}
req = urllib.request.Request(
    "https://api.openai.com/v1/chat/completions",
    data=json.dumps(body).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
add_surrogate_to_request(req, "custom.openai", allowed_hosts=["api.openai.com"])
resp = read_json_response(urllib.request.urlopen(req))
choice = resp["choices"][0]["message"]["content"]
usage = resp.get("usage", {})
open("/home/hatch/workspace/hoshikuzu-survival/.logs/i13/gpt-review-i13.md", "w").write(choice)
print("usage:", usage)
print(choice[:600])
