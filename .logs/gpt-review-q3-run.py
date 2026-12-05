#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 3 (evolutions + fx + presentation) — gpt-6.2-sol."""
import json, subprocess, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hoshikuzu-survival"
src = open(REPO + "/index.html").read()
schema = open(REPO + "/SCHEMA.md").read()
diff_stat = subprocess.run(["git", "-C", REPO, "diff", "--stat"],
                           capture_output=True, text=True).stdout
reg = open(REPO + "/tests/regression.mjs").read()

prompt = f"""You are an independent code reviewer for a single-file HTML5 canvas game (vanilla JS, no build). This change is "quality loop iteration 3: weapon evolutions + effect sprites + boss-intro/crow presentation fixes". Review the FULL game file below against the design documents.

APPROVED SCOPE (deliberate decisions — do not flag as defects):
- Add: one evolution per weapon (6 total), offered in level-up choices when the weapon is Lv5; if any evolution is available, at least one of the 3 choices is guaranteed to be an evolution. Evolved weapons get no further upgrade offers. ?demo can equip evolutions directly.
- Add: GPT-generated effect sprites (fx-burst on kills, pooled, cap 40, 0.3s; fx-levelup on level-up, 0.6s) with code-drawn fallbacks that must not throw (no unconditional roundRect — iOS 15 lesson from iteration 1). Evolution badges in the upgrade panel are deliberately code-drawn, not sprites.
- Change: boss entry at 240s — warning banner text 「警告：大焦げゴーレム王が近づいている！」 for 1.5s while the boss descends from the top edge invulnerable (no contact damage, no charge/summon timers); the boss HP bar appears only after entry completes.
- Change: crow spawns get a 0.5s edge warning indicator at the entry lane before the crow exists; crow sprite gets a subtle drop shadow.
- HARD CONSTRAINT: NO pre-existing global balance numbers may change (spawn interval formula, enemy HP/scaling, XP curve, boss HP 2400, base weapon stats and the x1.25 level multiplier). New numbers exist only in the SCHEMA v4 sections.
- Implementation decisions already approved: vacuum evolution's second wave is fixed at the cast position; twin laser beams have slightly offset origins so both are visible when converging on one target; the level-up effect advances on the render clock so it plays while the upgrade overlay pauses the sim; the regression test's demo-rush check was changed to wait for the rice spawn (it was a test-side race, not a game change).

DESIGN SOURCE OF TRUTH — SCHEMA.md (numbers and invariants):
```markdown
{schema}
```

GIT DIFF STAT (what changed vs the previously reviewed version):
```
{diff_stat}
```

FULL index.html AFTER the change:
```html
{src}
```

REGRESSION TEST FILE (tests/regression.mjs) AFTER the change — assess whether the v4 checks actually detect the behaviours they claim (evolution damage per weapon, vacuum second wave, laser convergence, sugar slow, evolution offer/exclusion, boss entry invulnerability + bar timing, crow warning, balance-unchanged guard):
```js
{reg}
```

Answer with:
1. Verdict summary.
2. Findings, each with severity (major/minor/nit), exact line number(s) in index.html, why it matters, and whether it is a real defect in the code shown or speculation.
3. Specifically check: (a) every SCHEMA v4 evolution number (names, damage 34/26/19/25/48/11, drill size x1.8 + pierce + return x1.35, vacuum range 150 + second wave 60% at 0.25s, marimba +2 projectiles + homing 3.5 rad/s, orb 6 count + range 84, laser two beams + converge on single target, sugar cone 90deg + range 120 + 30% slow for 1s that does NOT apply to the boss's charge speed) matches DATA and code; (b) the v4 invariants (evolution only from Lv5, once per weapon, at least one evolution guaranteed among the 3 choices when available, boss invulnerable + no HP bar during the 1.5s entry, crow does not exist during its 0.5s warning); (c) no pre-existing SCHEMA numbers changed anywhere (weapons, enemies, difficulty, growth); (d) hot-path allocations in sim/render introduced by the new code (pierce hit-sets, second waves, bursts); (e) any path where the new code can throw and freeze the loop or show the error banner, including sprite-load failure paths; (f) pools respected (bursts cap 40, enemies 300, shots cap) under evolution weapons; (g) level-up pause / sim freeze still intact, including during boss entry and crow warnings."""

body = {"model": "gpt-6.2-sol",
        "messages": [{"role": "user", "content": prompt}]}
req = urllib.request.Request("https://api.openai.com/v1/chat/completions",
                             data=json.dumps(body).encode(), method="POST")
req.add_header("Content-Type", "application/json")
add_surrogate_to_request(req, "custom.openai", allowed_hosts=["api.openai.com"])

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")
with urllib.request.build_opener(NoRedirect()).open(req, timeout=600) as resp:
    data = read_json_response(resp)
print(data["choices"][0]["message"]["content"])
print("\n=== USAGE ===")
print(json.dumps(data.get("usage", {})))
