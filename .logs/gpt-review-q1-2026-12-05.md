Static review of the supplied files; I did not run the browser tests. I found one crash path and four minor findings.

## 1. Correctness bugs

No separate gameplay correctness defects found. The asset fallback crash is covered in category 6. Hitstop consumes the pause budget before the next fixed simulation step, clamps stacked pauses to 90 ms, and continues rendering.

## 2. SCHEMA number mismatches

None found in the weapon, enemy, player, growth, feel, or audio values.

## 3. Issue #5 and SCHEMA invariants

- **Minor — `tests/regression.mjs`, sections 1–2: the suite cannot catch a return of the error-banner freeze.** Both tests check that the banner stays hidden before checking that the clock advances. If `frame()` were changed back to returning whenever `#error` is visible, these tests could still pass. Add a case that raises a nonfatal error outside `frame()`, verifies that the banner is visible, and then checks that the clock still advances.
- **Minor — `tests/regression.mjs`, `bestGoldMedianX()` and sections 3–5: movement checks can pass without detecting the player.** The helper returns `median: null` when no pixels match, and the assertions subtract those values without checking them. For example, a valid baseline of `240` followed by a missing post-drag sample yields `null - 240 === -240`, passing the left-drag check. Two missing samples also pass the off-canvas-release stillness check. Require valid samples before comparing positions, or measure player coordinates directly.

The implementation still guards `setPointerCapture`, stops the game loop only on frame-internal failure, and restores canvas focus when mute is clicked during play. I found no violation of the listed SCHEMA invariants.

## 4. Performance

- **Minor — `index.html`, `drawSprite()` and `render()`: the flash path rebuilds the same sprite on every draw.** For every flashing enemy, `drawSprite()` writes both scratch-canvas dimensions—even when unchanged—resetting its drawing state, then redraws and composites the white silhouette. Multiple flashing enemies repeat that work each frame, including during hitstop. Cache one white silhouette per loaded enemy sprite. The render loop also creates a fresh `[-5,5]` array on every player-fallback frame; hoist it as was done for `ENEMY_EYE_OFFSETS`.

The entity and effect pools are bounded.

## 5. Audio

- **Minor — `index.html`, `dropDust()`: overflow auto-collection omits the pickup sound.** When the 500-slot dust pool is full, `dropDust()` credits the oldest gem’s XP and replaces it without queuing `"pickup"`. Only `collectDust()` queues that event, so a collection that SCHEMA explicitly treats as a pickup is silent.

No autoplay, mute, or unbounded simultaneous-voice defect found.

## 6. Asset loading fallback

- **Major — `index.html`, `render()` golem fallback: a missing WebP can stop the game on iOS Safari 15.x.** When `enemy-golem.webp` fails to load, `drawSprite()` returns `false` and the fallback calls `ctx.roundRect()` unconditionally. WebP and Canvas 2D are supported on iOS Safari 15.x, but `roundRect()` is not. The resulting `TypeError` reaches `startGame.frame()`’s catch, sets `loopFailed`, and stops the loop. Use `rect()` when `roundRect` is unavailable, or build the rounded path with older Canvas APIs.
