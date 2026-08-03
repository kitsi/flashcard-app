# Flashcards Study App

A single-page, no-build-tools Flashcards app: create decks, add cards,
study with a flip/shuffle/keyboard-driven study mode, search within a
deck, and persist everything to LocalStorage.

## Run it

No build step. Open `index.html` directly in a browser, or serve the
folder statically (recommended, since some browsers restrict
LocalStorage on the `file://` origin):

```bash
cd flashcards-app
python -m http.server 8080
# then open http://localhost:8080
```

## Files

- `index.html` — page structure/markup.
- `styles.css` — CSS variables, responsive grid layout, dark mode, flip animation.
- `storage.js` — versioned LocalStorage read/write with safe fallbacks.
- `app.js` — state, rendering, deck/card CRUD, study mode, modals, import/export.

## Features

- Multiple decks, each with front/back cards.
- Create/edit/delete decks and cards (accessible modals: focus trap,
  Esc to close, focus returns to the opener).
- Study mode: flip (click/Space/Enter), previous/next, shuffle.
- Case-insensitive search within the active deck (debounced 300ms),
  with a live match count; clearing search restores the full set.
- LocalStorage persistence (decks, cards, last active deck), with
  version checking and a safe-parse fallback to defaults.
- Responsive layout (sidebar collapses above the main area on narrow
  screens) and `prefers-color-scheme` dark mode.
- Keyboard shortcuts: `Space` flip, `←`/`→` navigate, `Esc` closes dialogs.
- Stretch: JSON export/import of all decks and cards.

## Reflection

- **Where AI saved time:** Scaffolding the accessible modal (focus
  trap, Esc-to-close, return-focus-to-opener) and the 3D CSS flip
  animation went from a blank file to a working first draft in
  minutes instead of the usual trial-and-error with `backface-visibility`
  and `transform-style`.
- **A bug I found and fixed:** The generated CSS set `display: flex`
  unconditionally on `.modal-overlay`, `.empty-state`, and
  `.card-stage`. Because those rules have the same specificity as the
  browser's built-in `[hidden] { display: none }` rule and come later
  in the cascade, every element using the `hidden` attribute rendered
  visible on page load — a "New Card" modal was open by default. I
  caught it by screenshotting the freshly loaded page. Fixed with one
  rule: `[hidden] { display: none !important; }`.
- **A snippet I refactored for clarity:** The first draft of the study
  logic mixed "which cards match the search" with "which card index
  am I on" in one function, which made the flip state desync when
  switching decks mid-search. I split it into `buildOrderFromCards()`
  (pure filter, no side effects) and `resetOrderForActiveDeck()`
  (owns index/flip reset), so navigation, search, and shuffle all go
  through the same order array instead of drifting independently.
- **An accessibility improvement:** Added `aria-live="polite"` to the
  search match-count element so screen reader users hear "1 of 2
  match" as they type, instead of only sighted users seeing the
  count update silently.
- **What changed my prompts:** Asking for a feature in isolation (“add
  a flip animation”) produced code that didn't reset state on
  navigation. Explicitly naming the failure mode in the prompt (“…and
  reset the flip state when moving to another card”) reliably
  produced correct code on the first pass instead of needing a
  follow-up fix.
