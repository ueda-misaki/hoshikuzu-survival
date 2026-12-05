#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 9 (Ver 2.1.0) — gpt-6.2-sol.
Focus: dust economy, synergy triggers, save migration, endless growth channels,
spec-vs-implementation divergence for PLAN/SCHEMA v10."""
import json, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hoshikuzu-survival"
def read(p):
    with open(REPO + "/" + p) as f: return f.read()

files = ["js/data.js", "js/simulation.js", "js/save.js",
         "js/scenes/UIScene.js", "js/scenes/WorldView.js"]
bundle = ""
for p in files:
    bundle += f"\n\n===== FILE: {p} =====\n" + read(p)
plan = read("PLAN.md")
plan_v10 = plan[plan.index("## v10 変更"):]
schema = read("SCHEMA.md")
schema_v10 = schema[schema.index("## パッシブ (v10)"):]

prompt = f"""You are an independent senior game engineer reviewing iteration 9 (Ver 2.1.0) of a Phaser 3 browser survival game. Audit the implementation against the design doc (PLAN v10 + SCHEMA v10 below) and judge code quality. Be specific: cite file/line-level evidence for every finding, and classify each as DEFECT (must fix), RISK (should fix), or NOTE.

WHAT CHANGED (context):
- Build HUD: icon+level panel for weapons/passives (UIScene), GPT-generated icon set.
- Passives: 6 stat passives (might/speed/armor/magnet/hp/xp), max Lv5, 4 distinct passive slots, offerWeight 2, replacing the old one-shot growth choices.
- Two new weapons: homing missiles (arare) and orbiting shield satellites (okaki), each with evolution + ultimate.
- Endless growth: repeatable "kiwami" stat cards after the normal pool is exhausted (and 1 of 3 slots in endless at Lv>=20), plus endless-only dust resonance (+1% damage per 50 dust collected in the run).
- Synergies: 5 weapon x passive pairs; trigger = weapon evolved AND paired passive at Lv5; permanent per run; banner + build-panel highlight.
- Dust fountains: elite 40 / midboss 150 / boss 400 total dust split into many gems; fountain gems count XP as 1 per gem but full value as currency; boss also guarantees a bomb drop (heal onigiri if bomb pickups are at capacity).
- Performance: spatial grid for collision candidate narrowing (must preserve exact judgement results and pool-slot order), adaptive quality governor (frame-time EMA, presentation only), damage-number pooling/merging.

MEASURED RESULTS (play-bot, 30 seeded runs each, fixed policy):
- Normal 0-meta: clear 76.7% (pre-registered band 68-92), death median 268.4s (>=265), Lv10 at 128.6s (112-150), first evolution 172.7s (148-198), boss kill rate 75.9% (64-90), boss kill time 42.3s (34-58), enemies@240 median 71.5 (68-95). Dust median M' = 1443.5 (Ver 2.0.0: 914).
- Workshop economy: full-tree cost 17,929 dust = 12.42 x M'; pre-registered band [12 x M', 20 x M'] — no cost rescale was applied.
- Endless 0-meta: survival median 844.1s (2.0.0 baseline 563.75s; target >=648.3), DPS median @600s 6,399 (baseline 3,322; target >=3,156), DPS @900s 22,166 > DPS @600s; 7/30 runs reached the 900s cap alive (baseline 0/30).
- Normal max-meta: clear 100% (pre-registered ceiling 97% — missed, same structural miss as Ver 2.0.0; boss kill time 35.2s >= 20s floor OK).

AUDIT QUESTIONS (answer each explicitly):
1. ECONOMY: Is the fountain XP=1-per-gem / currency=full-value split implemented consistently everywhere dust is earned (kills, fountains, ult gauge charge, resonance steps, save.earn)? Does the 12.42x tree ratio reasoning hold? Any dust leak or double-count?
2. SYNERGIES: Does each of the 5 synergy implementations match its SCHEMA v10 definition exactly (trigger, effect magnitude, edge cases like re-triggering, interaction with ultimates)? Is the activation truly permanent and one-time-signalled?
3. SAVE MIGRATION: The save format stayed v1 (passives/kiwami are in-run only; workshop costs live in DATA). Verify a Ver 2.0.0 save loads cleanly under 2.1.0 code paths, and that no code assumes fields a 2.0 save lacks.
4. ENDLESS GROWTH: Do kiwami cards + resonance actually keep player power growing without breaking normal mode (resonance steps must be 0 in normal)? Any overflow/runaway (e.g. resonance steps unbounded vs enemy scaling)?
5. DIVERGENCE: Any place where code contradicts PLAN v10 / SCHEMA v10 numbers or rules (multiplier composition order: base x meta x passive might x kiwami might x resonance; boss-class ult cap 700 judged after multipliers)?
6. GRID DETERMINISM: Does the spatial grid preserve the pre-change judgement semantics and ordering? Any case where a candidate could be missed (cell boundaries, large radii, moving entities)?

HARD CONSTRAINTS / APPROVED DECISIONS (do not flag as defects):
- Phaser is vendored; audio uses a custom Web Audio module, not Phaser Sound.
- Frame-time absolute values are environment-relative (throttled VM Chromium).
- The midboss no longer drops a bomb (v8 behaviour); SCHEMA v10 deliberately gives the bomb guarantee to the 240s boss only.
- Max-meta clear rate above the ceiling is a known, documented structural property of the maxed workshop, not a tuning target this iteration.
- Bot policy is a measurement instrument, not gameplay.

PLAN v10:
```markdown
{plan_v10}
```

SCHEMA v10 sections:
```markdown
{schema_v10}
```

CODE:
{bundle}
"""

body = {"model": "gpt-6.2-sol", "messages": [{"role": "user", "content": prompt}],
        "max_completion_tokens": 12000}
req = urllib.request.Request("https://api.openai.com/v1/chat/completions",
                             data=json.dumps(body).encode(),
                             headers={"Content-Type": "application/json"}, method="POST")
add_surrogate_to_request(req, "custom.openai", allowed_hosts=["api.openai.com"])
with urllib.request.urlopen(req, timeout=900) as resp:
    data = read_json_response(resp)
text = data["choices"][0]["message"]["content"]
with open(REPO + "/.logs/i9/gpt-review-i9.md", "w") as f:
    f.write(text + "\n\n---\nusage: " + json.dumps(data.get("usage", {})) + "\n")
print(text[:4000])
print("\n... [full review saved to .logs/i9/gpt-review-i9.md]")
