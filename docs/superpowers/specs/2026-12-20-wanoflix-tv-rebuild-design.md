# Wanoflix TV — Full Rebuild Design

Date: 2026-12-20
Status: Awaiting approval

## 1. Intent and why

Wanoflix TV is a browser streaming front-end for a Samsung TV. The owner wants a
site that feels like a real product — intentional typography, real focus states,
every control alive, no white-on-white text, no dead buttons — and that plays
video **inside the page** rather than redirecting to `wanoflix.cc`.

The current codebase grew by patching. It has dead hero buttons, a mixed-kind
trending row that requests the wrong TMDB endpoint, duplicated listeners, a
missing `favicon.png`, and a player bound to a single video host that is
unreachable from the owner's network. This document specifies a clean rebuild.

"Pro" here means: correct behaviour under a TV remote, a coherent visual system,
honest error states, and no dependency on a build pipeline.

## 2. Goals

- A 10-foot UI that is fully operable with a Samsung TV remote: D-pad, Enter/OK,
  Back, plus mouse and keyboard.
- In-app playback via a **resilient multi-source player** with visible failover
  and a guaranteed escape hatch. **Owner-confirmed: in-app playback does not
  work on the TV** — the escape hatch is therefore the primary, reliable path,
  and the in-app player is best-effort.
- **Season and episode picker** for series (in scope per owner), so any episode
  is reachable, not only S1E1.
- A coherent, accessible visual system: contrast ≥ 7:1 for text, focus states
  that never rely on colour alone, large targets, overscan-safe layout.
- A single, predictable deployment: `git push` to `main`, served by GitHub Pages.
- No build step, no dependencies, no CI.

## 3. Non-goals

- User accounts, authentication, or server-side state.
- A CMS, admin panel, or backend of any kind.
- Native app packaging.
- DRM or paid-content integration.

## 4. Anti-goals (failure even if it works)

- A player that hangs on an infinite spinner when a source is blocked.
- Focus that becomes invisible, trapped, or lost between rows.
- Text that disappears against its background on any theme.
- A "pro" look that breaks on older TV Chromium.
- Silent failures — every failure must be visible and actionable.

## 5. Constraints

- **Samsung TV browser compatibility.** Old Tizen sets run Chromium 47–63.
  Therefore: classic `<script>` files, no ES modules, no optional chaining, no
  nullish coalescing, no top-level `await`. Target ES2017 syntax and feature-
  detect anything newer.
- **No build step.** GitHub Pages serves the repo root from `main`.
- **TMDB is the only content API**, and it works (verified: HTTP 200).
- **Free video embeds are unreliable and network-blocked on some ISPs.** Verified
  from the owner's machine: `frembed.rest` TCP 443 refused; `vidsrc.*`,
  `2embed.cc`, `vidify.top`, `smashy.stream`, `embed.su` do not resolve.
  **Owner-confirmed: playback does not work on the TV either.** In-app playback
  is best-effort; `wanoflix.cc` is the dependable destination.
- **TMDB API key** is embedded client-side in `js/config.js` (unavoidable for a
  static site; it is a public read-only key).

## 6. Approaches considered

1. **Hardened vanilla, no build step — CHOSEN.** Classic scripts, design-token
   CSS, hand-written focus engine. Maximum TV compatibility, zero dependency
   rot, deploy by push.
2. **Vite + TypeScript + React.** Better DX and type safety, but adds a build
   pipeline, GitHub Actions, a larger bundle, and real risk on old TV Chromium.
   Rejected: trades reliability for developer comfort.
3. **Astro / SvelteKit static.** Excellent for content sites, overkill for a live
   TMDB app. Rejected: framework weight for no gain.

## 7. The how (decided)

### 7.1 File structure

```
/
  index.html            # single page shell; sections toggled by the router
  manifest.webmanifest
  favicon.png           # must exist (currently 404)
  icon-192.png, icon-512.png, *.svg
  404.html
  css/
    tokens.css          # design tokens (colour, type, spacing, radius, motion)
    base.css            # reset, typography, layout primitives
    components.css      # buttons, cards, chips, hero, player, modals
    screens.css         # home, catalog, search, detail, player, settings
  js/
    config.js           # CONFIG: TMDB key/base, image sizes, embed sources, storage keys
    util.js             # DOM helpers, escapeHtml, formatting, clamp, storage
    api.js              # TMDB fetch wrappers, in-memory cache, error normalisation
    state.js            # app state object + persistence (watchlist, continue, theme)
    focus.js            # spatial focus engine + focus memory + back stack
    player.js           # resilient multi-source player + failover + error panel
    ui.js               # render functions for every screen
    router.js           # hash router, section switching, back stack
    app.js              # bootstrap: wire everything, start the app
  docs/superpowers/specs/ # this document
```

Scripts load in dependency order at the end of `<body>` as classic scripts. Each
file attaches a single namespace object (e.g. `window.WF.api`) — no globals
beyond `WF`.

### 7.2 Visual system

- **Tokens** in `css/tokens.css`. Dark base `#0a0b0f`, surfaces, `--accent`,
  `--accent-text` (computed for contrast), `--text`, `--text-dim`, `--focus`.
- **Accent theming:** a fixed palette of themes. `--accent-text` is derived from
  the accent's relative luminance so light accents get near-black text and dark
  accents get white text. **No hardcoded `#fff` on an accent surface anywhere.**
- **Type scale** for 10 feet: body ≥ 20px, section titles ≥ 28px, hero title
  ≥ 44px. Line-height ≥ 1.5 for body.
- **Contrast:** text ≥ 7:1 against its actual background; small UI ≥ 10:1.
- **Overscan safety:** all content inside an inner safe area (≈ 5% inset).
- **Focus indicator** always combines at least two cues: a 4–6px ring in
  `--focus` with a glow, plus a scale (1.05–1.12) or border change. Never colour
  alone.
- **Motion:** 150–250ms ease-out; honour a global "reduce effects" toggle that
  disables glow/scale/auto-rotation.

### 7.3 Layout and screens

- **Home:** hero banner (featured title, auto-rotating with pause on focus/hover)
  followed by horizontal rows: Continuer à regarder, À la une, Films populaires,
  Séries populaires, Anime, Ma liste, Genres.
- **Catalog:** responsive poster grid with genre chips and paging.
- **Search:** input + results grid; Enter submits.
- **Detail:** backdrop, poster, title, meta, overview, actions (Regarder, + Ma
  liste, Retour), and a "Similaire" row.
- **Season & episode picker (series):** on TV detail, a "Saisons & épisodes"
  block. Season selector: horizontal chips built from the TMDB detail's
  `seasons` array (season 0 / specials included when present). Choosing a season
  loads `/tv/{id}/season/{n}` and renders an episode list — number, name, still,
  air date, overview — each with a "Regarder" action. Picking an episode opens
  the player for that season and episode. The block has its own focus context
  (season row → episode list), its own back-stack entry, and remembers the last
  selected season per series. For a series, "Regarder" opens this picker; for a
  movie it opens the player directly.
- **Player:** full-screen stage over a blurred backdrop: a parent-DOM chrome bar
  (title, source indicator, close) above the embed iframe, a loading overlay,
  and a visible error panel when all sources fail. Because in-app playback is
  confirmed not to work on the TV, a prominent **"Ouvrir sur wanoflix.cc"** action
  is always visible in the chrome — not only after failure.
- **Settings:** theme swatches, reduce-effects toggle, source override.

### 7.4 Focus engine (`js/focus.js`)

- Spatial navigation: Left/Right move within the current row or grid; Up/Down
  move to the nearest item in the adjacent row, preserving horizontal position
  where possible.
- **Focus memory:** each row and screen remembers its last focused element;
  returning to a screen restores it.
- **Back stack:** the router maintains a stack of visited screens. Back pops it.
  Back never traps the user; at the root it is a no-op.
- On every screen entry, focus lands on a sensible default (first row's first
  item, or the primary action).
- `scrollIntoView` keeps the focused element visible with `block:'nearest'`,
  `inline:'center'` inside scroll-snap rows.

### 7.5 Resilient player (`js/player.js`)

- Source chain, tried in order: `frembed.rest` → `vidsrc.to` → `2embed.cc`.
  Per-source URL templates:
  - movie: frembed `/embed/movie/{id}` · vidsrc `/embed/movie/{id}` · 2embed `/embed/{id}`
  - series: frembed `/embed/serie/{id}?sa={s}&epi={e}` · vidsrc
    `/embed/tv/{id}/{s}/{e}` · 2embed `/embedtv/{id}&s={s}&e={e}`
- **Because playback is owner-confirmed not to work on the TV, the escape hatch
  is the guaranteed path.** A prominent "Ouvrir sur wanoflix.cc" action is always
  visible in the player chrome, and on failure the error panel is the expected
  outcome, not an edge case.
- The source list lives in `js/config.js` and can be **overridden from Settings**
  (a "Source vidéo" field, persisted to `localStorage`), so the owner can add a
  working host from the TV without a redeploy. A malformed override falls back to
  the built-in list.
- No runtime domain-resolution API is used (frembed's `/api/domain` is
  unreachable); hostnames are static in config unless overridden.
- Each attempt sets a **timeout** (≈ 6s — short, since failure is the norm). If
  the iframe does not signal load in time, advance to the next source.
- Load detection uses the iframe `load` event plus a timer; cross-origin iframes
  cannot be introspected, so "load" means the document fired `load`, not that a
  video is playing.
- If every source fails, show an **error panel**: "Lecture intégrée indisponible
  sur cette TV" with a single action, "Ouvrir sur wanoflix.cc", opening the
  title's page in a new tab (or same tab — see §8). Escape-hatch URL:
  `https://www.wanoflix.cc/film/{tmdbId}` for movies and
  `https://www.wanoflix.cc/serie/{tmdbId}` for series (verified from the live
  site's route table). If no id is available, fall back to
  `https://www.wanoflix.cc/recherche?q={title}`.
- The player always shows which source is active ("Source 1/3").
- Closing the player returns to the screen it was opened from.
- **Back out of a cross-origin iframe:** opening the player calls
  `history.pushState({player:true})`. Because keydown does not bubble out of a
  cross-origin iframe, the hardware Back key is handled via the `popstate` event,
  which fires regardless of where focus sits. A close control in the parent DOM
  sits above the frame and receives initial focus on open.

### 7.6 Data layer (`js/api.js`)

- Thin wrappers over TMDB v3: trending, popular movies, popular TV, discover by
  genre, search multi, detail, videos, similar, genre lists.
- In-memory cache keyed by URL with a short TTL (≈ 5 min) to avoid duplicate
  requests when navigating back and forth.
- All failures normalise to a typed error the UI can render as a visible,
  retryable state — never a silent empty screen.

### 7.7 State and persistence (`js/state.js`)

- `localStorage` keys namespaced `wanoflix:`.
- Persisted: watchlist, continue-watching, theme, reduce-effects, source override.
- **Continue-watching holds recency only, not playback position.** A cross-origin
  iframe cannot report where the video is, so no progress bar is drawn. The row
  is named "Reprendre" and shows the titles most recently opened or played, most
  recent first. This is deliberate: a bar that can never fill would be a visible
  lie.
- For series, the last selected season and episode are remembered per series, so
  "Reprendre" and the detail's "Regarder" reopen that episode.

### 7.8 Accessibility and remote keys

- Every interactive element is a real `<button>` or `<a>` with an accessible
  name, and is reachable by Tab and by D-pad.
- Key handling: `Enter`, ` ` (Space), `Escape`, and `Backspace`/`BrowserBack`
  treated as Back. Arrow keys drive the focus engine.
- `aria-live` region announces source changes and errors.

### 7.9 Performance

- `preconnect` to `api.themoviedb.org` and `image.tmdb.org`.
- `loading="lazy"` on offscreen images; hero image prioritised.
- Skeleton placeholders while data loads.
- No render-blocking third-party scripts. Fonts optional, with a system fallback.

### 7.10 Deployment

- GitHub Pages, source `main` / root.
- No build. `git push` is the entire deploy.
- Remove stray `deployed_*.js/css` artefacts from the working tree.
- Add the missing `favicon.png`.

### 7.11 Settings screen

- Theme swatches (accent palette), each with contrast-correct label text.
- Reduce-effects toggle (disables glow, scale, auto-rotation).
- **Source vidéo override:** text field where the owner can enter a custom embed
  base (e.g. a host reachable from their TV) or reset to the built-in list.

## 8. What is left to the builder

- Exact TMDB endpoint parameters per row and the precise genre list shown.
- The concrete type scale values, spacing rhythm, and radius tokens.
- The precise wording (French) of labels, empty states, and error messages.
- The order and count of home rows if a row is empty.
- How to visually distinguish a focused card at the row's edge (peek vs clip).
- Whether to add a "resume" affordance on continue-watching cards.
- The exact timeout value for source failover (within 6–10s).

## 9. Owner decisions (answered)

1. **Series beyond S1E1 — YES.** A season/episode picker is in scope: a new
   "Saisons & épisodes" block on TV detail, TMDB `/tv/{id}/season/{n}`, its own
   focus context and back-stack entry.
2. **Playback on the TV — confirmed DOES NOT work.** The escape hatch
   ("Ouvrir sur wanoflix.cc") is the primary, guaranteed path; the in-app
   multi-source player is best-effort and must fail fast and visibly.

## 10. Open for approval

None blocking. The design is complete and awaits the owner's approval before
implementation.
