# Architecture

revigrid is a lockpicking game disguised as a glyph-alignment grid. Shift columns until the selection row matches the target sequence, then turn the key.

## Layers

| Layer   | Path        | Responsibility                                                                                    |
| ------- | ----------- | ------------------------------------------------------------------------------------------------- |
| Data    | `src/game/data.ts`       | All tunables: glyph sets, palette, hands, ranks, costs, timings. Balance changes go here. |
| Rules   | `src/game/rules.ts`      | Pure functions: lock generation, hand evaluation, settlement.                         |
| State   | `src/game/store.ts`      | legend-state observables: persisted `meta$`, per-lock `round$`, view-only `ui$`.     |
| Control | `src/game/controller.ts` | The phase × intent transition table. Handles all player-initiated writes.       |
| FX      | `src/fx/`                | Director maps game events to imperative motion, procedural audio, and particles.   |
| UI      | `src/ui/`                | React renders structure only. It doesn't render per frame.                        |

The controller emits typed `GameEvent`s on `bus`. Presentation subscribes and never mutates game state. The only exception is `ui$.display`: the lagging wallet readout, always `meta − in-flight rewards`, which reward flyers release as they land so it can never overshoot.

The browser API (`src/game/global.ts`) uses accessors for the fixed language, device, and state fields. State branches use path-based proxies: an accessor alone cannot intercept `state.round.offsets[0] = 1`. Reads resolve against the existing stores; writes notify them without polling or mirroring state. External round edits refresh the imperative lock view without replaying deal effects or changing the normal input animation path.

## Phase machine

`boot → dealing → play ⇄ paused → turning → results ⇄ shop → dealing …`

Each phase lists the intents it accepts in `transitions` (`controller.ts`). Any intent a phase doesn't list is ignored. `any` is the fallback.

Inventory (`I` or `Tab`) also opens during dealing, play, or pause. It hides the lock and freezes the clock. Closing restores play (or the prior pause) unless a purchase, extension, or confirmed wipe requires a fresh deal. Browsing from results still returns to the ticket unless the save was wiped.

The clock starts when the deal finishes or on the first steering input during it, whichever comes first, so acting during the deal is never free. Pausing hides the lock (the clock is halted, so a visible lock would be free planning time). With `window.game.autoPause` enabled, a deal that finishes while the window is unfocused opens play paused. A lock still live when the page goes away is forfeited on reload: the streak breaks as it would on a jam.

## Visual truth vs. logical truth

The logical column offsets change as soon as a key is pressed. The visible "set" and "armed" states change only when a strip comes to rest (`lock-view.ts`, `SNAP`). That way pin chimes, highlights, the armed glow, and the hand readout (`restRow$`) land on the ratchet impact instead of on the keypress. A turn is checked against logical state, so a turn pressed during the last ratchet still counts.

## Visual language

Everything lives on one machine (`ui/machine.tsx`), and the lock is the metaphor for each part. Each column has a pin tumbler that snaps to the shear line when the column is set. The selection row is a single slot cut across the whole reel bay, and the reel ends are visible as hatched housing. Turning rotates a keyhole plate. Results print out as a ticket. All of this sits on a light, hairline-bordered, pastel base, with depth coming from hard offset shadows and recessed panels instead of rounded corners.

Every key hint that maps to a single intent is also an `Action` button (`ui/hud.tsx`), so the whole loop is playable by pointer and touch. Actions dispatch on `pointerdown` and never take focus, so keyboard input can't trigger them twice.

On phones, targets and columns form a centered group with matching track widths. Spare space stays at the sides rather than between columns. The reel bay takes the height left by the controls. Square glyphs have a small gap between rows, with room for three complete glyphs at either end of the reel in portrait. In the landscape side-by-side layout, the available reel height determines the spacing: short bays allow two complete glyphs during an end bump, rising to three as more height becomes available.

The header language selector is independent of the game save and phase machine. Tab reaches it on the start screen; Shift+Tab allows backward focus navigation during play. Arrow keys navigate its options, Enter selects, and Escape dismisses without changing the language or triggering a game action.

## Audio

All sound is synthesized on the fly with raw Web Audio: filtered noise bursts, modal bell partials, and pitch-dropped thumps. There are no samples. Impact sounds are scheduled at `press + animation duration − output latency`, so each click lands on the frame where the motion stops. Columns have their own pentatonic pitch and stereo position.

## Performance acceptance

A change that touches the runtime path is accepted only if all of these hold:

1. **Idle is free.** `requestAnimationFrame` callbacks per second must be 0 on the boot, results, and shop screens when no particles or tweens are alive. The single ticker in `motion.ts` sleeps when it has no tasks.
2. **Input doesn't reconcile.** Shifting and cursor moves cause zero DOM child mutations inside `.lock`. They only write `transform` and attributes. Measure this with a `MutationObserver` on `.lock` during rapid input.
3. **Compositor-only motion.** Looping CSS animations may only change `transform` or `opacity`. Glow pulses fade in a pseudo-element that already has its shadow; they never animate `box-shadow`. Per-frame writes are limited to `transform` and canvas drawing. The live clock is the only per-frame text change. It's written only when its string changes, and it sits in a `contain: strict` box. Baseline during play: about 0.06 ms of layout and 0.2 ms of style recalculation per frame, measured with CDP `Performance.getMetrics`.
4. **Bounded allocation.** Particles use fixed struct-of-arrays pools (`MAX`), and audio nodes are released after each voice stops.
5. **Verify in a real trace.** Record a Chrome Performance trace of about 10 seconds of rapid play. It must have no long tasks over 50 ms, and no layout or style recalculation per frame outside of deal, turn, and overlay transitions.

Functional tests passing and clean console logs are not enough to accept a change.
