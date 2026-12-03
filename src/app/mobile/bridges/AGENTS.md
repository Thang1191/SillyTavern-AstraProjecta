## Purpose

- Own the mobile-only visual and motion bridge into a third-party extension's own iframe.
- `characterLibraryBridge.ts` is the only bridge here: it restyles
  [SillyTavern-CharacterLibrary](https://github.com/Sillyanonymous/SillyTavern-CharacterLibrary)
  in AstraProjecta's design language and gives its sheets Astra-grade motion, without editing a
  single file of the extension.

## Bridge Contract

Recorded here per [../AGENTS.md](../AGENTS.md) ("SillyTavern Touchpoints").

- **Source contract.** Astra owns the launcher (`.charlib-launcher-item[data-action="library"]`) and
  the host nodes `#charlib-embedded-container` / `#charlib-embedded-iframe`. Everything below the
  iframe is provider-owned: `html.cl-mobile`, `#charModal` (`.modal-overlay` > `.modal-glass`),
  `#chatPreviewModal`, provider previews (`.modal-overlay` > `.modal-glass.browse-char-modal`), the
  online search sheet (`#mobileOnlineSearchOverlay`), and the tab strips
  (`.mobile-bottom-nav-tab`, `.tab-nav` / `.tab-btn`).
- **Target host.** The iframe document itself: one injected `<style id="astra-charlib-theme">` plus
  class and node injection. Nothing is reparented out of the iframe.
- **Restore path on teardown.** Remove the injected style element, disconnect every observer,
  un-wrap `closeModal` / `maybeCloseModal` (both carry `__astraWrapped`), and drop injected classes,
  ghost nodes, and inline overrides.
- **Lifecycle trigger.** Attach when the launcher opens the pane, re-`sync` on iframe load, `dispose`
  when the pane closes. A `MutationObserver` drives everything after that; there is no polling.
- **Fallback.** If the container or iframe is missing, the bridge mounts nothing and returns.
- **No-op condition.** Every install step is conditional on the node it targets; missing nodes are
  skipped individually rather than aborting the whole theme.
- **Cleanup guarantees.** Observers are disconnected in `dispose`; exit timers live in a `WeakMap`
  and are cleared on re-open; `.astra-cl-exit-ghost` nodes are removed within 420 ms and immediately
  on a re-open.

## Motion Invariants

These are the rules that took several shipped regressions to find. Break them and the sheet either
snaps, or the whole library lags.

- **Never write a class unconditionally from inside a `class` MutationObserver.** Blink queues a
  MutationRecord for `attributeName="class"` even when `classList.remove()` names classes that are
  not present. An unguarded remove in the callback re-enters the same callback and starves the main
  thread — the symptom is a card tap that either does nothing or lags the device to death. Track the
  real state (`openState` WeakMap keyed on the overlay) and only write when it disagrees.
- **The exit must be ungated when the entry is.** Entry is a CSS keyframe with no reduced-motion
  gate, so gating the JS exit on `prefers-reduced-motion` makes phones that report `reduce` snap
  closed every time.
- **Never touch the app's `hidden` class during an exit.** Un-hiding and re-hiding on a timer races
  the app's own state and leaves an invisible full-screen overlay eating every tap. `astra-cl-closing`
  forces the sheet back on screen for the length of the animation instead; `hidden` stays exactly as
  the app set it.
- **Animate a snapshot, not the live sheet.** `closeModal()` empties the sheet synchronously, so a
  clone (the ghost) pinned to the live `getBoundingClientRect()` is the only thing there is to
  animate.
- **The ghost must shed `modal-glass` and its ids.** The sheet's geometry rules are id-scoped and
  out-rank anything the bridge sets, and the id-scoped `.modal-controls` rule blanks the mirrored
  chrome. Strip ids, drop `modal-glass`, and re-home the close control outside `.modal-controls`.
- **Layout scope is `body.astra-projecta-mobile-layout` (top frame) and `html.cl-mobile` (iframe).**
  No bridge rule may leak outside those two scopes.
- **No backticks inside the CSS template literal, including in comments.** A backtick opens a nested
  template and the build fails with `TS1005` while `dist` keeps the previous bundle — the change
  looks shipped and does nothing.
- **Mirror the online search sheet separately.** It has no close button and is dismissed by scrim
  tap, submit, or Back, so it needs its own exit: the panel slides up while the scrim carries the
  only fade. Fading both halves the perceived duration and reads as a snap.

## Verification

- Drive the real extension inside Luker at 430×932 @2×; the harness recipe is `.charlib-launcher-item`
  → poll for `.char-card` → `.click()`, and the iframe must be foregrounded (`Page.bringToFront`)
  before the launcher is polled or the page never boots.
- To inspect a mid-flight exit, click the close control, `await` one `requestAnimationFrame`, then
  pause the ghost's animations and set `currentTime`. A synchronous read lands before the
  MutationObserver has run its microtask and shows the pre-exit state.
