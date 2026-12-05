#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 6 — gpt-6.2-sol.
Covers: merged parallel workstreams (adaptive audio / sprite-sheet animation /
telemetry-driven polish) + the four measurement instruments. Asks for code
quality & maintainability judgements in addition to defects."""
import json, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hoshikuzu-survival"
def read(p):
    with open(REPO + "/" + p) as f: return f.read()

files = ["js/audio.js", "js/scenes/GameScene.js", "js/scenes/BootScene.js",
         "js/scenes/WorldView.js", "js/scenes/UIScene.js", "js/scenes/DemoPanel.js",
         "js/scenes/TitleScene.js", "js/main.js", "index.html",
         "tools/audio-analyze.mjs", "tools/sheet-check.mjs",
         "tools/perf-profile.mjs", "tools/play-bot.mjs"]
bundle = ""
for p in files:
    bundle += f"\n\n===== FILE: {p} =====\n" + read(p)
plan = read("PLAN.md")
# PLAN.md is long; keep only the v7 section for the review
plan_v7 = plan[plan.index("## v7 変更"):]
schema = read("SCHEMA.md")

prompt = f"""You are an independent senior game engineer reviewing iteration 6 of a Phaser 3.90 browser game (vendored Phaser, not in scope). This iteration was built by three parallel workstreams with disjoint file ownership, plus four measurement tools built first. Judge BOTH correctness AND code quality/maintainability — this review explicitly asks for engineering-quality findings, not only bugs.

WHAT CHANGED (context):
- WS1 audio (js/audio.js, js/scenes/GameScene.js): the single-layer arpeggio BGM became a 4-layer adaptive engine (melody/bass/percussion/sparkle gain layers under the existing music bus). GameScene feeds intensity every 250ms: i = min(1, enemiesWithin320px/18) plus boss flag, via sound.setIntensity(i, boss). Layer gains follow pre-registered bands (calm <0.3: melody only; combat; intense/boss). SE playback got pitch jitter ±3% and velocity jitter ±15%. Global oscillator cap 24 (SE sub-cap 5 preserved, 1 slot reserved for melody). Layer gain nodes carry a `.label` property so the analyzer can attribute voices. Demo toggles use sound.setLayer(name,on)/layerState().
- WS2 animation (assets sheets, js/scenes/BootScene.js, js/scenes/WorldView.js): GPT-generated sprite sheets (player walk 4f @128px, slime waddle 4f, golem stomp 2f) registered as Phaser sprite sheets + animations (player 8fps, slime 6fps, golem 3fps). Toggle: Hoshikuzu.presentationFlags?.anim !== false; when off, legacy single textures + pose swaps return. Player pose2 attack swap preserved. Sheets passed a mechanical consistency checker (bbox/centroid/foot/coverage thresholds).
- WS3 polish (js/scenes/UIScene.js, DemoPanel.js, TitleScene.js, index.html, js/main.js): boss charge telegraph clarity driven by play-bot telemetry (deaths clustered 270-300s): screen-edge red band on the boss side + "突進！" text + boss-bar red blink while world.time is in [boss.dashStart - DATA.enemies.boss.warning, boss.dashStart), all synced to the boss blinkHz; minimap got a frame, "マップ" label, brighter translucent panel, larger dots (player gold w/ white ring, boss red 5px blinking during telegraph); letterbox bands repainted (body pattern matched to the 320px in-game tile + inset shadow frame on canvas); title screen shows a constant "Ver 1.6.0"; DemoPanel gained 4 music-layer toggles + 1 animation toggle wired only through the contract APIs; main.js initialises Hoshikuzu.presentationFlags ??= {{anim:true}}.
- Instruments (tools/, NOT shipped in the game page): audio-analyze.mjs (loads js/audio.js in a Node vm with a recording fake AudioContext + manual timers; reports per-phase band energies from fundamental-only approximation, spectral centroid, RMS proxy, max polyphony; SE jitter stats mode), sheet-check.mjs (Chromium canvas alpha analysis per frame vs thresholds), perf-profile.mjs (Chromium, 390x844, 4x CPU throttle, rAF frame-time percentiles over a 45s boss segment driven via ?demo), play-bot.mjs (Node vm over js/simulation.js, fixed gem-seek/kite policy + fixed upgrade priority, 30 runs of telemetry: deaths by time bin, level/HP curves, weapon pick rates; death cause recorded as unknown because the sim does not retain the killer).

HARD CONSTRAINTS / APPROVED DECISIONS (do not flag as defects):
- NO balance/difficulty numbers changed vs v4: js/data.js, js/simulation.js, js/selftest.js, js/diagnostics.js and tests/ were frozen this iteration (not in the bundle; the regression suite deep-compares data against a v4 snapshot and passes). Audio/animation/presentation constants are presentation-only.
- Phaser is vendored; audio uses the custom Web Audio module, NOT Phaser Sound (deliberate, carried over).
- The audio analyzer's fundamental-only energy approximation is a documented, accepted limitation (noise hats are not captured as band energy; this is disclosed in reports).
- Frame-time environment is a throttled VM Chromium; absolute ms values are environment-relative.

PLAN v7 (design pillars, ownership map, interface contracts, pre-registered targets, risk register):
```markdown
{plan_v7}
```

SCHEMA.md (numbers source of truth — spot-check that new code does not duplicate schema numbers as magic numbers):
```markdown
{schema}
```

FULL CHANGED FILE SET:
{bundle}

Answer with:
1. Verdict summary.
2. Findings, each with severity (major/minor/nit), file and line number(s), why it matters, and whether it is a real defect in the code shown or speculation.
3. Specifically check: (a) WS1 — the scheduler: lookahead/interval logic with layered steps, gain smoothing (clicks?), the intensity band mapping vs the PLAN contract, layer toggle precedence over intensity, oscillator-cap accounting (can notes leak past stopMusic/mute? does the cap starve melody?), jitter applied only to SE, GameScene's 250ms feed (cost of counting enemies, error handling, null-sound paths); (b) WS2 — spritesheet registration correctness (frame dimensions vs the actual sheets: player/slime 512x128 = 4x128px frames, golem 256x128 = 2x128px), animation fallback when presentationFlags.anim is false or a sheet texture is missing, interplay with the existing pose2/hit-flash/elite-tint/dissolve code (can animation fight the tint or texture swaps?), per-frame allocations in WorldView hot paths; (c) WS3 — telegraph window math ([dashStart-warning, dashStart)) and cleanup when the boss dies/leaves mid-telegraph, dashEdge positioning for all four sides, minimap update cost and dot correctness, demo toggle wiring (does it call only the contract APIs? does it break when sound is null?), the version constant, letterbox CSS (scroll lock preserved?); (d) instruments — do the tools measure what they claim? fake-AudioContext fidelity (does it model exponentialRamp/setTargetAtTime/currentTime honestly?), timer pumping determinism, sheet-check slicing math and threshold application, perf-profile's frame recording (does the rAF hook itself distort timings? is the boss segment really reached?), play-bot policy fidelity vs its documentation and telemetry aggregation correctness (medians/quartiles, death-bin edges at exactly 300s); (e) CODE QUALITY — dead code left behind by any workstream, duplicated constants / magic numbers that duplicate SCHEMA values instead of referencing them, naming consistency with the codebase, functions doing too much, anything that will make the next iteration harder; (f) integration seams — the three workstreams only met through the PLAN contracts: are the contracts actually honoured on both sides (setIntensity/setLayer/layerState signatures, presentationFlags read pattern, .label on layer gains)?"""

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
