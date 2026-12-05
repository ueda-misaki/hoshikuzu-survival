#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 4 (presentation + defect A/B) — gpt-6.2-sol."""
import json, subprocess, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hoshikuzu-survival"
src = open(REPO + "/index.html").read()
schema = open(REPO + "/SCHEMA.md").read()
diff_stat = subprocess.run(["git", "-C", REPO, "diff", "--stat"],
                           capture_output=True, text=True).stdout
reg = open(REPO + "/tests/regression.mjs").read()

prompt = f"""You are an independent code reviewer for a single-file HTML5 canvas game (vanilla JS, no build). This change is "quality loop iteration 4: flashier presentation (animation/juice/UI) + two real-device defect fixes". Review the FULL game file below against the design documents.

CONTEXT — the two defects come from a real iPhone playtest:
- Defect A: a script-error banner appeared at the top of the screen during play; the game continued. Root policy flaw: window 'error'/'unhandledrejection' listeners showed the banner for ANY error.
- Defect B: text selection triggered accidentally while drag-moving on iPhone.

APPROVED SCOPE (deliberate decisions — do not flag as defects):
- Error policy change: the visible #error banner is shown ONLY on main-loop failure (frame() catch setting loopFailed) and on boot failure (initial catch, game never starts). All other errors/rejections are recorded in a debug log (timestamp + type + message, last 20 entries + total counter) viewable in ?demo, never overlaid during play. A diagnostics hook `__hoshikuzuDebug` is exposed ONLY when the URL has ?diagnostics; it allows reading the log and injecting a failure into the next frame (test-only). The old regression check "non-fatal handler error shows banner" was deliberately FLIPPED to assert the banner stays hidden.
- Defect B fix: user-select:none + -webkit-user-select:none + -webkit-touch-callout:none across UI, touch-action:none on the arena, selection cleared on pointerdown. Buttons/upgrade choices must remain tappable.
- Presentation additions (constants ONLY in a new DATA.presentation namespace): player/slime 2nd-pose sprite alternation, enemy spawn pop, death dissolve, player dash tilt + footstep star trail (pool 120), combo counter (2s window, HUD display + score display ONLY — must not affect damage/spawn/XP), level-up flash ring + rising stars, low-HP (<30%) red vignette pulse, boss HP ghost bar (0.5s lag), slow-motion on elite/boss kill (0.3s real time at 0.3 time scale applied to INPUT time accumulation; sim step stays fixed 1/60), weapon trails (boomerang ghosts, laser charge glow — first shot stays instant because charge reads the existing next-fire time, marimba note sprites), HUD polish (smooth HP display value + damage flash, animated XP bar with glow at >=90%, last-30s "あと○秒" urgency clock), result screen (count-up, rank stamp by outcome, outcome-specific Misaki line), Misaki face icon in HUD (normal/damage 0.6s/happy 1.2s, hidden if sprite fails to load).
- ?demo toggles: combo display, slow-motion, effects amount (normal/reduced). Debug log panel lives in ?demo.
- HARD CONSTRAINT: NO pre-existing balance/difficulty numbers may change (spawn formula, enemy HP/scaling, XP curve, boss HP 2400, weapon/evolution stats, player/growth numbers). The regression suite contains a diff-guard asserting the old DATA values verbatim.

DESIGN SOURCE OF TRUTH — SCHEMA.md (see the 演出 (v5) section and invariants):
```markdown
{schema}
```

GIT DIFF STAT vs the previously reviewed version:
```
{diff_stat}
```

FULL index.html AFTER the change:
```html
{src}
```

REGRESSION TEST FILE (tests/regression.mjs) AFTER the change — assess whether the v5 checks actually detect what they claim (non-fatal error/rejection -> no banner + timer advances + log counter grows; genuine frame failure -> banner + timer stops; selection styles + drag clears selection + upgrade tap still works; combo builds and times out; balance diff-guard integrity; presentation namespace isolation):
```js
{reg}
```

Answer with:
1. Verdict summary.
2. Findings, each with severity (major/minor/nit), exact line number(s) in index.html, why it matters, and whether it is a real defect in the code shown or speculation.
3. Specifically check: (a) every path that can show #error — enumerate them and confirm only loop-failure/boot paths remain; any leftover showError callers reachable during normal play; (b) the debug log cannot grow unboundedly and cannot throw (e.g. circular reason objects in unhandledrejection stringification); (c) __hoshikuzuDebug is truly gated behind ?diagnostics and its fail-injection cannot be triggered in normal play; (d) combo state never influences simulate() numbers (damage, spawn, XP, kills) — trace its data flow; (e) slow-motion: accumulator/time-scale math preserves the fixed 1/60 step, the 300s clear transition still fires, hitstop budget interaction, and no path where slow-mo stacks or never ends; (f) Defect B: CSS actually covers the elements the user drags over (canvas, arena, overlay, HUD), selection-clear placement, and whether any preventDefault can break button/choice clicks or the mute button; (g) hot-path allocations introduced by trails/ghosts/notes/vignette (gradient creation per frame?) and pool caps respected; (h) sprite-load failure fallbacks for the 6 new assets (pose2 x2, fx-note, face x3) never throw (roundRect capability check included); (i) HP display smoothing cannot desync from real HP in a misleading way (e.g. showing >0 when dead, or lagging through the game-over transition); (j) no pre-existing SCHEMA numbers changed in DATA (cross-check the diff-guard list against DATA in the file)."""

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
