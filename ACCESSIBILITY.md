# Accessibility checklist (v0.5)

Checked on 2026-12-24 against the viewer at milestone 0.5 with headless Chromium, `tools/render-test.js` and axe-core 4 (`@axe-core/playwright`, rule sets wcag2a, wcag2aa, wcag21aa, best-practice). "Passes" below means the automated check passed or the behaviour was exercised by the test; a 3D canvas has limits that no checklist removes, and they are listed at the end.

| Item | Status | How it is met |
|---|---|---|
| Automated scan, light theme | 0 violations, 49 rules passed | axe on the desktop page after loading |
| Automated scan, dark theme | 0 violations, 47 rules passed | axe with `prefers-color-scheme: dark` |
| Automated scan, phone layout | 0 violations, 45 rules passed | axe at 390 px wide |
| Automated scan, sources page | 0 violations, 35 rules passed | axe on `sources.html` |
| Notes readable without colour | Passes | Verification keys are letters (P, F, U) in badges with a title, and the sources page spells each out; the MeSH link names the descriptor |
| Share link | Passes | "Copy link to this view" is a button; the result is announced in a status region and, if the clipboard is unavailable, the link is shown as text |
| Keyboard: every control reachable and operable | Passes | Native buttons, checkboxes, sliders and a select; region chips and the cut-plane group are buttons with `aria-pressed` and `role="radio"` plus `aria-checked`; Tab from the canvas lands on the first layer checkbox |
| Keyboard: the model itself | Passes | The canvas is focusable (`role="application"`, instructions in its label). Arrow keys orbit, Shift speeds up, `+` and `-` zoom, Enter selects the structure under the centre, Backspace clears |
| Keyboard: search and list | Passes | `/` focuses search from anywhere outside a text field; arrows move through results (`aria-activedescendant`), Enter selects and flies to the structure, Escape clears |
| Keyboard: tours | Passes | Escape stops a tour; the tour button reports state with `aria-pressed` |
| Skip link | Passes | "Skip to controls" is the first focusable element and becomes visible on focus |
| Focus visible | Passes | 2 to 3 px gold outline on every focusable element, including the canvas |
| Names for controls | Passes | Sliders sit inside labels; per-system opacity sliders carry `aria-label`; the peel slider reports its state with `aria-valuetext`; panels are landmarks with `aria-label` |
| Status changes announced | Passes | The structure count is a `role="status"` live region; tour captions and the compare hint are live regions; decorative labels and the hover tooltip are `aria-hidden` |
| Colour is not the only cue | Passes | Every structure is named in the list, the panel and the pinned label; systems are listed by name with a swatch that is hidden from assistive technology |
| Contrast | Passes | Panel text #263b48 on white 11.6:1 and muted text #586773 5.3:1; dark theme #d5dde2 on #0f1b22 13.7:1 and #9aa8b1 7.3:1; active chips #18262f on #e9c877 10.0:1; captions #18262f on #f3e7c8 12.5:1 (WCAG 2.x relative-luminance formula) |
| Motion | Passes | `prefers-reduced-motion: reduce` makes camera moves instant and shortens tour holds; nothing autoplays |
| Reflow and zoom | Passes | Single-column layout under 860 px, no horizontal scrolling at 390 px; text in rem |
| Headings and landmarks | Passes | One `h1`, `h2` per panel section, `header`, `main`, `aside` landmarks, footer attribution |

## Limits

- The rendered model is a canvas. A screen reader gets the structure list, the information panel and the live status, not the picture. The list with search is the equivalent path to every structure, and the panel gives its name, systems, region, measured size and synonyms.
- Hover tooltips exist only for pointer users; keyboard users get the same name through Enter on the canvas or the list.
- The caption during a tour is a live region, so a screen reader hears each stop; the camera motion itself has no non-visual equivalent.
- Contrast figures are for the interface, not for the 3D rendering, whose colours are tissue conventions.

Re-run the checks:

```bash
python3 -m http.server 8765 --directory viewer &
NODE_PATH=/path/to/node_modules THREE_DIR=vendor/three node tools/render-test.js
```
