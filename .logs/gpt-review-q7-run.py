#!/usr/bin/env python3
"""Independent GPT review of quality-loop iteration 7 — gpt-6.2-sol.
Covers: escalation curve redesign (sim), Suno file-BGM engine + SE layering,
mid-boss/bomb/events rendering, density LOD, and the new instruments
(loop-process, extended play-bot, perf-profile --density). Asks for a
design-doc-vs-implementation audit plus code quality judgements."""
import json, sys, urllib.request
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

REPO = "/home/hatch/workspace/hoshikuzu-survival"
def read(p):
    with open(REPO + "/" + p) as f: return f.read()

files = ["js/data.js", "js/simulation.js", "js/audio.js",
         "js/scenes/BootScene.js", "js/scenes/WorldView.js", "js/scenes/UIScene.js",
         "js/scenes/DemoPanel.js", "js/scenes/GameScene.js", "js/selftest.js",
         "tools/loop-process.mjs", "tools/play-bot.mjs", "tools/perf-profile.mjs"]
bundle = ""
for p in files:
    bundle += f"\n\n===== FILE: {p} =====\n" + read(p)
plan = read("PLAN.md")
plan_v8 = plan[plan.index("## v8 変更"):]
schema = read("SCHEMA.md")

prompt = f"""You are an independent senior game engineer reviewing iteration 7 of a Phaser 3.90 browser game (vendored Phaser, not in scope). Judge BOTH correctness AND code quality/maintainability, AND audit the implementation against the design doc (PLAN v8 + SCHEMA below).

WHAT CHANGED (context):
- ESCALATION REDESIGN (js/data.js, js/simulation.js): the 300s difficulty is now two control-point curves (spawn interval 1.35s->0.25s, enemy HP x1.0->x4.05), enemy cap 300->400, XP pacing accelerated (xpPerLevel 4->2, xpStart 5->4, upgrade focus weights for near-complete weapons). New content: timed events (90s rush / 120s rush-lines / 150s MID-BOSS "kiln keeper" with a radial projectile burst on a 7s cycle with 1.2s telegraph / 180s elite / 200s encirclement ring / 240s boss), a splitter slime (22% of slime spawns from 100s, splits into 3 minis), enemy projectile pool, a screen-clearing BOMB item (drops from mid-boss 100% and elites 35%, 25s life, touch to detonate: 9999-equivalent damage to normal enemies in r=560, capped 300 to boss-class, gems attracted, brief slow if enabled), level-up full-field gem magnet, combo-scaled kill bursts (presentation only). A play-bot (fixed policy, 30 seeded runs) validated pre-registered telemetry targets G1-G8: 7 of 8 met; G1 (bot clear rate 35-65%) missed at 80% because the competent bot snowballs — accepted and documented, tuning stopped at the pre-registered 3 rounds.
- AUDIO (js/audio.js, tools/loop-process.mjs): the synth BGM is replaced by three Suno-generated loop tracks (normal/tension/boss) processed by tools/loop-process.mjs (correlation-based loop-point search, 3s crossfade, loudnorm -16 LUFS, Vorbis q4). audio.js loads them via fetch+decodeAudioData, plays the phase-appropriate track with 2.5s gain crossfades; phase = forced (demo) ?? automatic (boss active -> boss; t>=150 or intensity>=0.55 -> tension; else normal). On any load failure it falls back to the previous 4-layer synth engine. SE gained layered definitions (tone+noise+sub per effect) and the bomb uses a generated sample layered over the synth. GameScene emits a "warn" sound event at the mid-boss telegraph edge. DemoPanel gained BGM on/off + 4 music-phase preview buttons.
- RENDERING (BootScene/WorldView/UIScene): new sprites (mid-boss, bomb item) with procedural fallbacks, enemy-shot rendering, split/mini scale+tint variants, mid-boss HP bar reuse, background dusk tint phases (4 phases over 300s, alpha <= 0.16), event warning banners reuse, density LOD in WorldView (alive enemies > DATA.presentation.lodThreshold=100: enemy shadows off, no rotation/bob-scale on enemies, kill-burst particles suppressed).
- INSTRUMENTS: play-bot gained enemy/DPS/evolution/boss/mid-boss telemetry; perf-profile gained a --density scenario (150 dummies + boss, 30s window) — representative p95 unchanged at 83.4ms (4x CPU throttle VM), density p95 133.3 -> 116.7ms after the LOD (budget was rep x1.35 = 112.6ms; narrowly missed, documented).

HARD CONSTRAINTS / APPROVED DECISIONS (do not flag as defects):
- Controls, 300s length, weapon identities and SCHEMA base stats as curve start are fixed; the curve layer itself was deliberately redesigned this iteration (balance freeze lifted by the user for this layer only).
- Phaser is vendored; audio uses the custom Web Audio module, NOT Phaser Sound (deliberate).
- fetch() fails on file:// by design of the test environment; the synth fallback + debug-log entries on file:// are intended behaviour (production is https).
- The loop-seam click metric (max/median sample-delta ratio < 3) missed on all tracks (3.0-8.6) but a percentile diagnostic showed each seam within the track's own ordinary transient distribution (normal seam at the 1.6th percentile); the metric was judged mis-calibrated for dense material. You may challenge this judgement if you disagree.
- Frame-time absolute values are environment-relative (throttled VM Chromium).

PLAN v8 (design pillars, curve table, pre-registered telemetry targets G1-G8, audio targets, risk register):
```markdown
{plan_v8}
```

SCHEMA.md (numbers source of truth — spot-check that code does not duplicate schema numbers as magic numbers):
```markdown
{schema}
```

FULL CHANGED FILE SET:
{bundle}

Answer with:
1. Verdict summary.
2. Findings, each with severity (major/minor/nit), file and line number(s), why it matters, and whether it is a real defect in the code shown or speculation.
3. Specifically check: (a) CURVE/SIM — control-point interpolation correctness (monotonic? endpoints?), event scheduling edges (pause/level-up crossing an event time, mid-boss coexisting with the 180s elite and 200s ring), splitter recursion safety (can minis split? can split exceed the enemy cap?), bomb edge cases (detonation during level-up pause, bomb vs boss at 1HP, gem magnet + bomb attract interaction, enemyOrder snapshot semantics), enemy-shot pool exhaustion behaviour, mid-boss burst telegraph timing vs SCHEMA (7s cycle / 1.2s warn / 12 shots), growth pacing (focus weights effect on the choice pool, evolution availability); (b) AUDIO — file-engine state machine (track start/stop leaks across phase flips, mute/stopMusic during a pending fetch, decode failure mid-load, the synth fallback switch-over while fileLoad is pending), crossfade gain math (clicks? double-start?), SE layering voice accounting vs the 24-voice cap, bomb sample + synth double-trigger, warn event dedup (GameScene edge detection vs multiple warnings same frame), loop-process correctness (correlation search validity, crossfade construction — does the produced file actually loop seamlessly?, loudnorm two-pass usage, SFX trim rule); (c) RENDERING — tint overlay lifecycle (scene restart leaks? depth vs HUD), LOD threshold hysteresis (flicker at the boundary?), mid-boss bar sharing with the boss bar when both are alive, enemy-shot rendering pooling, fallback texture registration when a sprite file is missing; (d) INSTRUMENTS — play-bot telemetry correctness (DPS sampling windows, evolution detection, mid-boss reached/killed attribution), perf-profile --density fidelity (does the direct addDummy shortcut change what is measured vs real play?), loop-process as a build tool (idempotence, failure reporting); (e) DESIGN AUDIT — does the shipped data.js match the PLAN v8 curve table and SCHEMA v8 numbers exactly? Does the phase-switch rule in code match SCHEMA 音(v8)? Are the bomb/event numbers in code the SCHEMA ones?; (f) CODE QUALITY — dead code, duplicated constants vs SCHEMA, naming, functions doing too much, anything that makes iteration 8 harder."""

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
