#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 11 (Ver 2.3.0) — gpt-6.2-sol."""
import json, subprocess, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hz-i11-integ"

def section(path, start_marker):
    text = open(f"{REPO}/{path}").read()
    idx = text.find(start_marker)
    return text[idx:] if idx >= 0 else text

plan_v12 = section("PLAN.md", "## v12")
schema_v12 = section("SCHEMA.md", "v12")
diff = subprocess.run(["git", "-C", REPO, "diff", "89a50e2", "--", "js", "index.html"],
                      capture_output=True, text=True).stdout
reg = open(f"{REPO}/tests/regression.mjs").read()
reg_v12 = reg[reg.find("v12") - 200:] if "v12" in reg else reg

prompt = f"""You are an independent code reviewer for a Phaser 3 browser game (vanilla JS, no build step). This change is "quality loop iteration 11 / Ver 2.3.0" against the shipped Ver 2.2.1 (commit 89a50e2; gameplay identical to 2.2.0 plus a voice-file swap). Review the DIFF below against the design documents.

USER REQUIREMENTS (what this version must deliver):
A. Game feel ("juice"), all constants in a new DATA.juice namespace:
- Hit-stop tiers: trash kills 0ms, elite kills 50ms, ult activation 40ms, boss/midboss kills 0 (existing slow-mo covers them). Each event fires once.
- Screen shake scaled by event (hurt 4 existing, elite kill 3, boss kill 10, kiln eruption 6 only when player within 340px of the kiln, ult 3), shared 0.15s duration, max-wins.
- Kill particle burst scaled by enemy radius class (<20px x1.0, 20-39 x1.5, >=40 x2.0 stars and speed; pool cap unchanged).
- Damage numbers: scale-in 0.6->1.0 over 0.08s; damage >= 40 shown gold 17px (display only, NO crit mechanic).
- Pickup feel: in-magnet gem speed interpolates dustSpeed->attractedSpeed by (1 - d/R); pickup SE pitch ladder +1 semitone per consecutive pickup within 1.0s, max 8 steps.
- Low-HP: heartbeat SE (two 55Hz thumps) synced to the vignette period while HP ratio < 0.3.
- Player invulnerability blink 12Hz, alpha floor 0.35.
- Ult punch: 0.25s slow-mo at 0.3 rate via the existing slow mechanism.
- navigator.vibrate on hurt [30] / boss kill [50,30,50], via a world.haptics set consumed by the scene; guards: settings.vibrate true, API exists, document visible; exceptions only logged.
B. Three new enemy types with distinct behaviours (plus a split child):
- charger: chase -> at <=340px, 0.6s stationary windup (8Hz flash telegraph) -> dash 300px/s for 0.55s toward the position captured at dash start; if obstacle slide stalls displacement (<10% of expected) the dash ends and it is stunned 0.3s; dash timeout goes straight to rest; rest 1.6s at 40% speed.
- spitter: keeps 220-300px distance (backs off / approaches / strafes with spawn-parity direction); fires every 2.4s (first 1.2s) if player within 460px: soy bullet 175px/s, radius 7, damage 9, life 3.0s, shared enemy-shot pool, blocked by obstacles, no homing.
- splitgolem: on death spawns exactly 3 minigolem at 16px equal angles (pool permitting); minigolem never splits and reuses the golem texture.
- Spawn integration is replacement rolls AFTER the existing uniform pick: slime -> charger 0.12 first, else existing split 0.18; golem -> splitgolem 0.18 first, else spitter 0.22. No new-type elites.
C. Balance guard: existing weapon/passive/enemy numbers frozen; tuning allowed only via spawn composition and new-type stats. Save format stays v1; settings gains a backward-compatible vibrate key (missing -> true at load).

APPROVED / DELIBERATE DECISIONS (do not flag as defects):
- DATA.feel.killStop/golemStop values remain in data.js for the v7 snapshot guard but are no longer referenced by the sim (design decision recorded in PLAN v12).
- The 180s elite event remains a golem; new-type elites are explicitly out of scope.
- Telemetry bands were pre-registered before implementation; tuning rounds (if any) use only spawn chances and new-type stats.

PLAN v12 (design source of truth):
```markdown
{plan_v12}
```

SCHEMA v12 (numbers source of truth):
```markdown
{schema_v12}
```

DIFF vs Ver 2.2.1 (js + index.html only):
```diff
{diff}
```

REGRESSION TESTS (v12 sections onward) — assess whether the checks actually detect what they claim:
```js
{reg_v12}
```

Answer with:
1. Verdict (approve / request changes) in one paragraph.
2. Findings, each with severity (major/minor/nit), file and line reference, why it matters, and whether it is a real defect in the code shown or speculation.
3. Specifically check: (a) FEEL-OVERLOAD AUDIT — can hit-stop + shake + slow-mo + bursts stack into mush or unreadability in a dense late-game moment (e.g. ult fired during a boss kill while kilns erupt)? Trace the worst-case combination from the code and judge whether the caps/interactions are sufficient; (b) NEW-TYPE FAIRNESS — charger telegraph readability and dash dodgeability, spitter projectile fairness (speed/damage/pool pressure combined with existing midboss shots), splitgolem child spawn safety (can children spawn inside the player or inside obstacles?); (c) SAVE COMPATIBILITY — the vibrate extension: old saves, newer-version saves, corrupt saves, partial settings updates from the two call sites (voice toggle passes only {{voice}}, vibrate toggle passes only {{vibrate}}); (d) any change to pre-existing enemy/weapon/passive numbers hidden in the diff; (e) hot-path allocations in the new enemy behaviour code at 400-enemy density; (f) any path where new code can throw and freeze the loop or show the error banner (including navigator.vibrate and the audio ladder); (g) whether the v12 regression checks would actually catch a regression in each behaviour they claim to cover."""

body = {"model": "gpt-6.2-sol",
        "messages": [{"role": "user", "content": prompt}]}
request = urllib.request.Request(
    "https://api.openai.com/v1/chat/completions",
    data=json.dumps(body).encode(),
    headers={"Content-Type": "application/json"}, method="POST")
add_surrogate_to_request(request, "custom.openai", allowed_hosts=["api.openai.com"])

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")
with urllib.request.build_opener(NoRedirect()).open(request, timeout=900) as response:
    payload = read_json_response(response)
print(payload["choices"][0]["message"]["content"])
usage = payload.get("usage", {})
print("\n--- usage:", json.dumps(usage))
