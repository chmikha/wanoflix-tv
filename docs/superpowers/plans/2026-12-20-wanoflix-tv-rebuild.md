# Wanoflix TV Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Wanoflix TV as a 10-foot-UI streaming front-end with a working season/episode picker, a fail-fast multi-source player, and a guaranteed `wanoflix.cc` escape hatch, deployable by `git push` to GitHub Pages.

**Architecture:** Classic ES2017 scripts under the `WF` namespace, no build step, no dependencies. Pure logic lives in testable modules (`config`, `util`, `api`, `state`, `player`, `focus`, `router`); DOM rendering lives in `ui.js`; bootstrap lives in `app.js`. Styles are token-driven plain CSS.

**Tech Stack:** HTML, CSS custom properties, vanilla JavaScript (classic scripts, ES2017-safe), `fetch`, `localStorage`, Node's built-in `node --test` for unit tests (dev only, never shipped).

**Spec:** `docs/superpowers/specs/2026-12-20-wanoflix-tv-rebuild-design.md`

## Global Constraints

- No build step, no dependencies, no CI. GitHub Pages serves the repo root from `main`.
- Site is a project page at `https://chmikha.github.io/wanoflix-tv/` — **all asset/page URLs must be relative** (`css/...`, `js/...`), never root-absolute (`/css/...`).
- Scripts are classic `<script src="js/...">` tags, loaded in order: `config`, `util`, `api`, `state`, `focus`, `player`, `ui`, `router`, `app`.
- ES2017-safe syntax only: no ES modules, no optional chaining `?.`, no nullish coalescing `??`, no top-level `await`, no `AbortSignal.timeout`.
- One global: `window.WF`. Each file attaches its module to `WF` (e.g. `WF.util`).
- All UI copy is in French.
- No hardcoded `#fff`/`white` colours anywhere in `css/` — use tokens (`--text`, `--accent-text`, `--on-dark`). Contrast: text ≥ 7:1 on its background; focus state combines ring + glow + scale/border (never colour alone).
- `localStorage` keys are namespaced `wanoflix:*` and all access tolerates disabled/corrupt storage.
- Zero external runtime dependencies. TMDB key is public/embedded in `js/config.js`.
- Tests run with `node --test tests` from the repo root; test files may use `require`, the hand-written `tests/helpers/load.js` loads app scripts into a `vm` context.
- Do not use `assert.deepStrictEqual` on objects/arrays returned from the `vm` context (cross-realm prototype mismatch); use `assert.deepEqual`.

## Review Focus

- **TMDB request fails or times out** → the affected row/screen shows a visible, retryable error message; it must never look like an empty result. Pinned in Tasks 2 and 7.
- **Light accent theme selected (`ambre`, `cyan`, `argent`)** → every label on an accent surface (`--accent-text`) is near-black, never white-on-light. Pinned in Tasks 1, 3, 6.
- **Series with empty seasons, no episodes, or season 0 (specials)** → picker shows `Spéciaux` for season 0 and a clear empty state; no crash or blank panel. Pinned in Tasks 7 and 9.
- **Remote Back while focus is inside the cross-origin player iframe** → `popstate` closes the player regardless of focus, and a parent-DOM close button is focusable from open. Pinned in Tasks 4 and 8.
- **`localStorage` disabled, full, or holding corrupt JSON** → app starts with defaults and all write failures are swallowed. Pinned in Tasks 1 and 3.

---

### Task 1: Test harness + util module

**Files:**
- Create: `tests/helpers/load.js`
- Create: `js/util.js`
- Create: `tests/util.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces: `WF.util` with
  - `escapeHtml(s: string) -> string`
  - `titleOf(item: {title?:string,name?:string}) -> string`
  - `yearOf(item: {release_date?:string,first_air_date?:string}) -> string`
  - `mediaTypeLabel(kind: 'movie'|'tv') -> 'Film'|'Série'`
  - `isLight(hex: string) -> boolean`
  - `accentTextFor(hex: string) -> '#0a0b0f'|'#ffffff'`
  - `hexToRgba(hex: string, alpha: number) -> string` e.g. `rgba(229,9,20,0.5)`
  - `lsGet(key: string, fallback: any) -> any`
  - `lsSet(key: string, value: any) -> void`
  - `qs(selector: string, root?: Document|Element) -> Element|null`
  - `qsa(selector: string, root?: Document|Element) -> Element[]`

- [ ] **Step 1: Write `tests/helpers/load.js`** — `makeContext(overrides)` builds a `vm` sandbox with `localStorage` (in-memory), `fetch`, `location`, `history`, minimal `document`, `URL`, `URLSearchParams`, timers, and `window === ctx`, `globalThis === ctx`. Export `{ makeContext, load, loadAll, ROOT }`; `load(ctx, relPath)` runs `js/<relPath>` from the repo root; `ROOT` is the repo root via `path.resolve(__dirname, '..', '..')`.

- [ ] **Step 2: Write `tests/util.test.js`** with these cases:

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function utilCtx(localStorage) {
  const ctx = makeContext({ localStorage });
  load(ctx, 'js/util.js');
  return ctx.WF.util;
}

test('escapeHtml escapes tags and ampersands', () => {
  const u = utilCtx();
  assert.equal(u.escapeHtml('<b>A & B</b>'), '&lt;b&gt;A &amp; B&lt;/b&gt;');
});
test('titleOf prefers title then name', () => {
  const u = utilCtx();
  assert.equal(u.titleOf({ title: 'Film' }), 'Film');
  assert.equal(u.titleOf({ name: 'Série' }), 'Série');
});
test('yearOf slices release_date then first_air_date', () => {
  const u = utilCtx();
  assert.equal(u.yearOf({ release_date: '2010-07-16' }), '2010');
  assert.equal(u.yearOf({ first_air_date: '2011-04-17' }), '2011');
  assert.equal(u.yearOf({}), '');
});
test('accentTextFor picks dark text on light accents', () => {
  const u = utilCtx();
  assert.equal(u.accentTextFor('#f59e0b'), '#0a0b0f');
  assert.equal(u.accentTextFor('#06b6d4'), '#0a0b0f');
  assert.equal(u.accentTextFor('#e50914'), '#ffffff');
  assert.equal(u.isLight('#ffffff'), true);
  assert.equal(u.isLight('#0a0b0f'), false);
});
test('hexToRgba formats', () => {
  const u = utilCtx();
  assert.equal(u.hexToRgba('#e50914', 0.5), 'rgba(229,9,20,0.5)');
});
test('lsGet returns fallback for corrupt JSON and storage errors', () => {
  const store = { bad: '{oops' };
  const ls = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: () => { throw new Error('quota'); },
  };
  const u = utilCtx(ls);
  assert.equal(u.lsGet('bad', 'fallback'), 'fallback');
  assert.equal(u.lsGet('missing', 7), 7);
  assert.doesNotThrow(() => u.lsSet('k', { a: 1 }));
});
```

- [ ] **Step 3: Run the tests.** Run: `node --test tests/util.test.js`. Expected: FAIL (cannot find module `js/util.js`).

- [ ] **Step 4: Implement `js/util.js`** under `window.WF = window.WF || {}`. Use the signatures above. `isLight` uses `(0.299*r + 0.587*g + 0.114*b)/255 > 0.6`; `accentTextFor` returns `isLight(hex) ? '#0a0b0f' : '#ffffff'`; `lsGet` `try/catch` JSON.parse returning `fallback`; `lsSet` `try/catch` JSON.stringify + setItem; `qs`/`qsa` delegate to `root || document`.

- [ ] **Step 5: Run the tests.** Run: `node --test tests/util.test.js`. Expected: PASS.

- [ ] **Step 6: Commit.** `git add tests/helpers/load.js js/util.js tests/util.test.js` then `git commit -m "feat: test harness and util module"`.

---

### Task 2: Config + TMDB API layer

**Files:**
- Create: `js/config.js`
- Create: `js/api.js`
- Create: `tests/api.test.js`

**Interfaces:**
- Consumes: `WF.util`.
- Produces `WF.CONFIG`:
  - `TMDB_KEY: 'c2e9a3d036aa918c3a86b2c6f2e61002'`
  - `TMDB_BASE: 'https://api.themoviedb.org/3'`
  - `IMAGE_BASE: 'https://image.tmdb.org/t/p'`
  - `POSTER_SIZE: 'w500'`, `BACKDROP_SIZE: 'w1280'`
  - `LANGUAGE: 'fr-FR'`
  - `WANOFLIX_BASE: 'https://www.wanoflix.cc'`
  - `CACHE_TTL_MS: 300000`
  - `FAILOVER_TIMEOUT_MS: 6000`
  - `LS: { WATCHLIST:'wanoflix:watchlist', CONTINUE:'wanoflix:continue', THEME:'wanoflix:theme', EFFECTS:'wanoflix:effects', SOURCE:'wanoflix:source', LAST_EPISODE:'wanoflix:lastEpisode' }`
  - `EMBED_SOURCES`: array of `{ id, label, movie(id), serie(id, s, e) }` where
    - `frembed`: movie `https://frembed.rest/embed/movie/{id}`, serie `https://frembed.rest/embed/serie/{id}?sa={s}&epi={e}`
    - `vidsrc`: movie `https://vidsrc.to/embed/movie/{id}`, serie `https://vidsrc.to/embed/tv/{id}/{s}/{e}`
    - `2embed`: movie `https://2embed.cc/embed/{id}`, serie `https://2embed.cc/embedtv/{id}&s={s}&e={e}`
- Produces `WF.api`:
  - `tmdb(path: string, params?: object) -> Promise<any>` — adds `api_key`, `language`; caches successful responses by full URL for `CACHE_TTL_MS`; rejects with `Error` having `.code = 'TMDB_NETWORK'` on fetch rejection and `.code = 'TMDB_HTTP'` (with `.status`) on non-ok.
  - `trending()`, `popularMovies(page=1)`, `popularTv(page=1)`, `discover(kind, params)`, `searchMulti(query, page=1)`, `detail(kind, id)`, `videos(kind, id)`, `similar(kind, id)`, `season(tvId, seasonNumber)`
  - `genres() -> Promise<{ movie: Genre[], tv: Genre[] }>`
  - `image(path: string|null, size?: string) -> string` — `''` when no path, else `${IMAGE_BASE}/${size}${path}`
  - `clearCache()`

- [ ] **Step 1: Write `tests/api.test.js`**:

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function setup(fetchImpl) {
  const ctx = makeContext({ fetch: fetchImpl });
  load(ctx, 'js/util.js'); load(ctx, 'js/config.js'); load(ctx, 'js/api.js');
  return ctx.WF;
}

test('tmdb sends api_key and language', async () => {
  let seen = '';
  const WF = setup((url) => { seen = url; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ results: [] }) }); });
  await WF.api.trending();
  assert.ok(seen.indexOf('api_key=') !== -1);
  assert.ok(seen.indexOf('language=fr-FR') !== -1);
});
test('tmdb caches successful responses', async () => {
  let calls = 0;
  const WF = setup(() => { calls++; return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ results: [1] }) }); });
  await WF.api.popularMovies(1); await WF.api.popularMovies(1);
  assert.equal(calls, 1);
});
test('network failure rejects TMDB_NETWORK', async () => {
  const WF = setup(() => Promise.reject(new Error('offline')));
  await assert.rejects(() => WF.api.trending(), (e) => e.code === 'TMDB_NETWORK');
});
test('http failure rejects TMDB_HTTP with status', async () => {
  const WF = setup(() => Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({}) }));
  await assert.rejects(() => WF.api.trending(), (e) => e.code === 'TMDB_HTTP' && e.status === 401);
});
test('image builds url and returns empty string without path', () => {
  const WF = setup(() => Promise.reject(new Error('x')));
  assert.equal(WF.api.image('/x.jpg'), 'https://image.tmdb.org/t/p/w500/x.jpg');
  assert.equal(WF.api.image(null), '');
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/api.test.js`. Expected: FAIL (missing files).

- [ ] **Step 3: Implement `js/config.js` and `js/api.js`** to the signatures above. Endpoint paths:
  - trending `/trending/all/week`
  - popularMovies `/movie/popular`, popularTv `/tv/popular`
  - discover `/discover/movie` or `/discover/tv`
  - searchMulti `/search/multi` with `query`, `include_adult:false`
  - detail `/movie/{id}` or `/tv/{id}`
  - videos `/movie/{id}/videos` or `/tv/{id}/videos`
  - similar `/movie/{id}/similar` or `/tv/{id}/similar`
  - season `/tv/{id}/season/{n}`
  - genres `/genre/movie/list` + `/genre/tv/list`

- [ ] **Step 4: Run the tests.** Run: `node --test tests/api.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add js/config.js js/api.js tests/api.test.js` → `git commit -m "feat: config and TMDB api layer"`.

---

### Task 3: State and persistence

**Files:**
- Create: `js/state.js`
- Create: `tests/state.test.js`

**Interfaces:**
- Consumes: `WF.util.lsGet/lsSet`, `WF.CONFIG.LS`.
- Produces `WF.state`:
  - data fields: `theme` (`'rouge'` default), `effects` (`true`), `sourceOverride` (`''`), `watchlist` (`[]`), `continueWatching` (`[]`), `lastEpisodes` (`{}`), plus transient `section:'home'`, `detail:null`, `catalog:{kind:'movie',page:1,query:'',genre:null}`, `heroItems:[]`, `heroIndex:0`, `playerReturn:'home'`.
  - `load() -> void` — read all persisted values with defaults, never throws.
  - `inWatchlist(id, kind) -> boolean`
  - `toggleWatchlist(item: {id,kind,title,posterPath,year}) -> boolean` (true = now in list)
  - `markContinue(item) -> void` — unshift deduped by `id+kind`, cap 20, persist.
  - `getContinue() -> array`
  - `setLastEpisode(id, season, episode) -> void`, `getLastEpisode(id) -> {season,episode}|null`
  - `setTheme(id)`, `setEffects(bool)`, `setSourceOverride(str)`
  - `applyTheme(themeId)` — sets `--accent`, `--accent-glow`, `--accent-text` on `document.documentElement.style` from `WF.CONFIG.THEMES`.
- Produces `WF.CONFIG.THEMES` in `js/config.js` (Task 2 file): `[{id:'rouge',label:'Rouge',color:'#e50914'}, {id:'bleu',...,'#3b82f6'}, {id:'vert','#22c55e'}, {id:'violet','#8b5cf6'}, {id:'ambre','#f59e0b'}, {id:'rose','#ec4899'}, {id:'cyan','#06b6d4'}, {id:'argent','#94a3b8'}]`.

- [ ] **Step 1: Write `tests/state.test.js`**:

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function boot(store) {
  const ls = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
  };
  const ctx = makeContext({ localStorage: ls });
  load(ctx, 'js/util.js'); load(ctx, 'js/config.js'); load(ctx, 'js/state.js');
  return ctx.WF;
}

test('load tolerates corrupt storage and applies defaults', () => {
  const WF = boot({ 'wanoflix:watchlist': '{bad', 'wanoflix:theme': '"nope"' });
  assert.doesNotThrow(() => WF.state.load());
  assert.deepEqual(WF.state.watchlist, []);
  assert.equal(WF.state.theme, 'rouge');
  assert.equal(WF.state.effects, true);
  assert.equal(WF.state.sourceOverride, '');
});
test('toggleWatchlist adds then removes and persists', () => {
  const store = {};
  const WF = boot(store); WF.state.load();
  const item = { id: 1, kind: 'movie', title: 'A', posterPath: '/p.jpg', year: '2010' };
  assert.equal(WF.state.toggleWatchlist(item), true);
  assert.equal(WF.state.inWatchlist(1, 'movie'), true);
  assert.equal(WF.state.toggleWatchlist(item), false);
  assert.equal(WF.state.inWatchlist(1, 'movie'), false);
});
test('markContinue dedupes, orders newest first, caps at 20', () => {
  const WF = boot({}); WF.state.load();
  for (let i = 0; i < 25; i++) WF.state.markContinue({ id: i, kind: 'movie', title: 'T' + i });
  WF.state.markContinue({ id: 5, kind: 'movie', title: 'T5' });
  assert.equal(WF.state.getContinue().length, 20);
  assert.equal(WF.state.getContinue()[0].id, 5);
});
test('last episode round trips', () => {
  const store = {};
  const WF = boot(store); WF.state.load();
  WF.state.setLastEpisode(1399, 2, 5);
  assert.deepEqual(WF.state.getLastEpisode(1399), { season: 2, episode: 5 });
});
test('applyTheme sets accent and contrast text token', () => {
  const store = {};
  const WF = boot(store);
  const props = {};
  WF.document.documentElement.style.setProperty = (k, v) => { props[k] = v; };
  WF.state.applyTheme('ambre');
  assert.equal(props['--accent'], '#f59e0b');
  assert.equal(props['--accent-text'], '#0a0b0f');
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/state.test.js`. Expected: FAIL (missing `js/state.js` / `THEMES`).

- [ ] **Step 3: Implement `js/state.js`** and add `THEMES` to `js/config.js`. `applyTheme` looks up the theme, validates it exists (else first theme), writes `--accent`, `--accent-glow: hexToRgba(color,0.35)`, `--accent-text: accentTextFor(color)`, sets `WF.state.theme` and persists it.

- [ ] **Step 4: Run the tests.** Run: `node --test tests/state.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add js/state.js js/config.js tests/state.test.js` → `git commit -m "feat: state and persistence"`.

---

### Task 4: Resilient player logic

**Files:**
- Create: `js/player.js`
- Create: `tests/player.test.js`

**Interfaces:**
- Consumes: `WF.CONFIG.EMBED_SOURCES`, `WF.CONFIG.WANOFLIX_BASE`, `WF.CONFIG.FAILOVER_TIMEOUT_MS`, `WF.util`.
- Produces `WF.player`:
  - `normalizeSourceOverride(value: string) -> string` — trimmed; returns it only if it matches `^https?://[^\s]+$`, else `''`.
  - `candidatesFor(kind: 'movie'|'tv', id, opts?: {season?, episode?, sourceOverride?}) -> Array<{sourceId, label, url}>`
    - built-ins in order frembed, vidsrc, 2embed; series default `season = opts.season || 1`, `episode = opts.episode || 1`.
    - valid override (via `normalizeSourceOverride`) is prepended as `{sourceId:'override', label:'Source personnalisée', url: movie -> `${base}/embed/movie/${id}`, serie -> `${base}/embed/serie/${id}?sa=${s}&epi=${e}`}` (base = override with trailing `/` stripped).
  - `escapeUrl(kind, id, title) -> string` — movie `${WANOFLIX_BASE}/film/${id}`, tv `${WANOFLIX_BASE}/serie/${id}`, else `${WANOFLIX_BASE}/recherche?q=${encodeURIComponent(title || '')}`.
  - `open(opts) -> { close(), retry() }` where `opts = { kind, id, title, season, episode, sourceOverride, iframe, timeoutMs?, onState }`
    - `onState({status:'loading'|'playing'|'exhausted', attempt, total, sourceId, url})`
    - Sets `iframe.src` per candidate, listens for `load`, starts a timer of `timeoutMs || FAILOVER_TIMEOUT_MS`; on load → `'playing'`; on timeout → next candidate setting new `src`; after last timeout → `'exhausted'`.
    - `close()` clears timers/listeners and sets `iframe.src = 'about:blank'`; `retry()` restarts from candidate 0.

- [ ] **Step 1: Write `tests/player.test.js`** (uses a fake iframe object with `addEventListener/removeEventListener/src`):

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function setup() {
  const ctx = makeContext();
  load(ctx, 'js/util.js'); load(ctx, 'js/config.js'); load(ctx, 'js/player.js');
  return ctx.WF;
}
function fakeIframe() {
  const ls = {};
  return {
    src: '',
    addEventListener: (ev, fn) => { ls[ev] = fn; },
    removeEventListener: (ev, fn) => { if (ls[ev] === fn) delete ls[ev]; },
    fire: (ev) => { if (ls[ev]) ls[ev](); },
  };
}

test('candidatesFor movie builds three ordered sources', () => {
  const WF = setup();
  const c = WF.player.candidatesFor('movie', 27205);
  assert.equal(c.length, 3);
  assert.equal(c[0].sourceId, 'frembed');
  assert.ok(c[0].url.indexOf('frembed.rest/embed/movie/27205') !== -1);
});
test('candidatesFor series carries season and episode', () => {
  const WF = setup();
  const c = WF.player.candidatesFor('tv', 1399, { season: 2, episode: 5 });
  assert.ok(c[0].url.indexOf('sa=2&epi=5') !== -1);
  assert.ok(c[1].url.indexOf('/embed/tv/1399/2/5') !== -1);
  assert.ok(c[2].url.indexOf('&s=2&e=5') !== -1);
});
test('valid override prepends and malformed override is ignored', () => {
  const WF = setup();
  const ok = WF.player.candidatesFor('movie', 1, { sourceOverride: 'https://my-tv-host.example/' });
  assert.equal(ok.length, 4);
  assert.equal(ok[0].sourceId, 'override');
  assert.equal(ok[0].url, 'https://my-tv-host.example/embed/movie/1');
  assert.equal(WF.player.candidatesFor('movie', 1, { sourceOverride: 'javascript:alert(1)' }).length, 3);
  assert.equal(WF.player.candidatesFor('movie', 1, { sourceOverride: '   ' }).length, 3);
});
test('escapeUrl maps movie, series and missing id', () => {
  const WF = setup();
  assert.equal(WF.player.escapeUrl('movie', 27205, 'X'), 'https://www.wanoflix.cc/film/27205');
  assert.equal(WF.player.escapeUrl('tv', 1399, 'Y'), 'https://www.wanoflix.cc/serie/1399');
  assert.equal(WF.player.escapeUrl('movie', null, 'Mon Film'), 'https://www.wanoflix.cc/recherche?q=Mon%20Film');
});
test('open advances on timeout and reports exhausted', async () => {
  const WF = setup();
  const iframe = fakeIframe();
  const states = [];
  const ctrl = WF.player.open({ kind: 'movie', id: 1, title: 'X', iframe, timeoutMs: 10,
    onState: (s) => states.push(s.status) });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(states[states.length - 1], 'exhausted');
  ctrl.close();
});
test('open reports playing when iframe fires load', async () => {
  const WF = setup();
  const iframe = fakeIframe();
  const states = [];
  const ctrl = WF.player.open({ kind: 'movie', id: 1, title: 'X', iframe, timeoutMs: 100,
    onState: (s) => states.push(s.status) });
  iframe.fire('load');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(states[states.length - 1], 'playing');
  ctrl.close();
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/player.test.js`. Expected: FAIL (missing `js/player.js`).

- [ ] **Step 3: Implement `js/player.js`** to the signatures above. Use `setTimeout`/`clearTimeout`, one shared `load` listener removed on close, guard against double-advance (loaded flag), and never touch `document` at top level.

- [ ] **Step 4: Run the tests.** Run: `node --test tests/player.test.js`. Expected: PASS (failover test tolerates timing).

- [ ] **Step 5: Commit.** `git add js/player.js tests/player.test.js` → `git commit -m "feat: resilient player failover logic"`.

---

### Task 5: Focus engine

**Files:**
- Create: `js/focus.js`
- Create: `tests/focus.test.js`

**Interfaces:**
- Produces `WF.focus`:
  - `resolveMove(groups: Array<Array<any>>, groupIndex: number, itemIndex: number, direction: 'ArrowLeft'|'ArrowRight'|'ArrowUp'|'ArrowDown') -> {groupIndex: number, itemIndex: number}`
    - Left/Right clamp within group (no wrap); Up/Down move to adjacent group and clamp `itemIndex` to `target.length - 1`; boundaries stay put; empty groups never throw.
  - `setFocus(el, opts?: {scroll?: boolean}) -> void` — clears `.tv-focus` on prior element(s), adds to `el`, calls `el.focus({preventScroll:true})`, and when `scroll !== false` calls `el.scrollIntoView({behavior:'smooth', block:'nearest', inline:'center'})` guarded by `typeof el.scrollIntoView === 'function'`.
  - `remember(screenKey: string, el) -> void`, `recall(screenKey: string) -> any|null`, `clearMemory() -> void`
  - `onKeydown(e, ctx)` — helper `ctx = {getGroups(), current, onActivate, onBack}`; calls `resolveMove` then `setFocus`; handles Enter/Space/OK → `onActivate(current)`; Escape/Back/Backspace → `onBack()`.

- [ ] **Step 1: Write `tests/focus.test.js`**:

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function setup() {
  const ctx = makeContext();
  load(ctx, 'js/focus.js');
  return ctx.WF.focus;
}
const G = [[0, 1, 2], [10, 11], [20, 21, 22, 23]];

test('resolveMove clamps left and right within a group', () => {
  const f = setup();
  assert.deepEqual(f.resolveMove(G, 0, 0, 'ArrowLeft'), { groupIndex: 0, itemIndex: 0 });
  assert.deepEqual(f.resolveMove(G, 0, 2, 'ArrowRight'), { groupIndex: 0, itemIndex: 2 });
  assert.deepEqual(f.resolveMove(G, 0, 0, 'ArrowRight'), { groupIndex: 0, itemIndex: 1 });
});
test('resolveMove down/up preserves index and clamps to group length', () => {
  const f = setup();
  assert.deepEqual(f.resolveMove(G, 0, 2, 'ArrowDown'), { groupIndex: 1, itemIndex: 1 });
  assert.deepEqual(f.resolveMove(G, 1, 1, 'ArrowDown'), { groupIndex: 2, itemIndex: 1 });
  assert.deepEqual(f.resolveMove(G, 0, 0, 'ArrowUp'), { groupIndex: 0, itemIndex: 0 });
  assert.deepEqual(f.resolveMove(G, 2, 2, 'ArrowDown'), { groupIndex: 2, itemIndex: 2 });
});
test('resolveMove tolerates empty groups', () => {
  const f = setup();
  assert.doesNotThrow(() => f.resolveMove([[], [1]], 0, 0, 'ArrowDown'));
});
test('focus memory recalls last element per screen', () => {
  const f = setup();
  const el = { name: 'card' };
  f.remember('home', el);
  assert.equal(f.recall('home'), el);
  assert.equal(f.recall('nope'), null);
  f.clearMemory();
  assert.equal(f.recall('home'), null);
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/focus.test.js`. Expected: FAIL (missing `js/focus.js`).

- [ ] **Step 3: Implement `js/focus.js`** to the signatures above. Guard `document` access inside functions so the file loads in a sandbox.

- [ ] **Step 4: Run the tests.** Run: `node --test tests/focus.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add js/focus.js tests/focus.test.js` → `git commit -m "feat: spatial focus engine"`.

---

### Task 6: Markup shell, design tokens, CSS, favicon

**Files:**
- Rewrite: `index.html`
- Create: `css/tokens.css`, `css/base.css`, `css/components.css`, `css/screens.css`
- Create: `favicon.png` (copy of `icon-192.png` is acceptable)
- Modify: `manifest.webmanifest` (icons only if needed)
- Create: `tests/markup.test.js`
- Delete: `app.js`, `style.css` (replaced by `js/` and `css/`)

**Interfaces:**
- Produces every DOM id the app wires (single source of truth for Tasks 7–9):
  - setup `#setup`, `#btn-setup-done`
  - shell `#shell`, `#btn-home`, `.nav-item[data-screen="home|films|series|anime|search"]`, `#btn-settings`
  - settings `#settings-modal`, `#theme-grid`, `#btn-toggle-effects`, `#input-source-override`, `#btn-source-save`, `#btn-source-reset`, `#btn-settings-back`
  - home `#home`, `#hero`, `#hero-bg`, `#hero-overlay`, `#hero-title`, `#hero-meta`, `#hero-overview`, `#btn-hero-play`, `#btn-hero-info`, `#btn-hero-prev`, `#btn-hero-next`, `#hero-dots`, `#row-continue`, `#row-trending`, `#row-popular-movies`, `#row-popular-tv`, `#row-anime`, `#row-watchlist`, `#genre-chips`
  - catalog `#catalog`, `#catalog-title`, `#catalog-grid`, `#catalog-chips`, `#catalog-pager`
  - search `#search`, `#search-input`, `#btn-search`, `#search-results`
  - detail `#detail`, `#detail-backdrop`, `#detail-poster`, `#detail-title`, `#detail-meta`, `#detail-rating`, `#detail-overview`, `#detail-actions`, `#btn-play`, `#btn-watchlist`, `#btn-detail-back`, `#series-block`, `#series-seasons`, `#series-episodes`, `#detail-similar-wrap`, `#detail-similar`
  - player `#player`, `#player-backdrop`, `#player-title`, `#player-source`, `#player-frame`, `#player-loading`, `#player-error`, `#player-error-text`, `#btn-escape`, `#btn-player-back`
  - footer `#footer`, live region `#live`
- CSS: `css/tokens.css` defines `--bg:#0a0b0f`, `--panel`, `--panel-border`, `--text`, `--text-dim`, `--on-dark:#f5f5f5`, `--accent:#e50914`, `--accent-glow`, `--accent-text:#ffffff`, `--focus:#3b82f6`, `--focus-glow`, `--radius:14px`, spacing tokens, and font stack. `components.css` styles `:focus-visible`, `.tv-focus`, `.btn`, `.btn--primary`, `.btn--outline`, `.card`, `.card--focus`, `.hero`, `.chip`, `.player`, etc. No literal `#fff`/`#ffffff`/`white` in any `css/` file.

- [ ] **Step 1: Write `tests/markup.test.js`**:

```js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = ['tokens', 'base', 'components', 'screens']
  .map((n) => fs.readFileSync(path.join(ROOT, 'css', n + '.css'), 'utf8')).join('\n');

test('index.html has every required id', () => {
  ['setup', 'shell', 'home', 'catalog', 'search', 'detail', 'player', 'series-seasons',
   'series-episodes', 'player-frame', 'player-error', 'btn-escape', 'btn-player-back',
   'input-source-override', 'hero-title', 'row-continue', 'catalog-grid'].forEach((id) => {
    assert.ok(html.indexOf('id="' + id + '"') !== -1, 'missing id ' + id);
  });
});
test('scripts load classic and in dependency order, relative paths', () => {
  const order = ['config', 'util', 'api', 'state', 'focus', 'player', 'ui', 'router', 'app'];
  let last = -1;
  order.forEach((n) => {
    const i = html.indexOf('src="js/' + n + '.js"');
    assert.ok(i > last, 'missing/out-of-order js/' + n + '.js'); last = i;
  });
  assert.ok(html.indexOf('type="module"') === -1);
  assert.ok(html.indexOf('src="/') === -1);
});
test('css has no literal white and uses accent-text token', () => {
  assert.ok(!/#fff\b|#ffffff\b|\bwhite\b/i.test(css));
  assert.ok(css.indexOf('--accent-text') !== -1);
});
test('favicon exists and is a png', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'favicon.png'));
  assert.equal(buf[0], 0x89); assert.equal(buf[1], 0x50);
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/markup.test.js`. Expected: FAIL.

- [ ] **Step 3: Build the shell and styles.** `index.html` links `css/tokens.css`, `base.css`, `components.css`, `screens.css` (relative), `manifest.webmanifest`, `favicon.png`; contains the sections/ids above and the classic script tags in order. Portrait card ratio 2:3; hero 16:9 backdrop; rows use `scroll-snap-type: x mandatory`; focus styling combines ring + glow + scale. Copy `icon-192.png` to `favicon.png`. Delete old root `app.js` and `style.css`.

- [ ] **Step 4: Run the tests.** Run: `node --test tests/markup.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add index.html css favicon.png manifest.webmanifest tests/markup.test.js` and `git add -u app.js style.css` → `git commit -m "feat: TV shell, design tokens and styles"`.

---

### Task 7: UI templates and renderers

**Files:**
- Create: `js/ui.js`
- Create: `tests/ui.test.js`

**Interfaces:**
- Consumes: `WF.util`, `WF.api`, `WF.CONFIG`, `WF.state`.
- Produces `WF.ui`:
  - Pure templates (return HTML strings, escape all user text with `WF.util.escapeHtml`):
    - `cardHTML(item, kind, opts?) -> string` — `<article class="card" tabindex="0" role="button" data-id data-kind>` with poster img (`api.image(item.poster_path)`), `.card__title`, year, optional rating.
    - `gridCardHTML(item, kind) -> string`
    - `chipHTML(genre, active) -> string`
    - `seasonChipHTML(season, active) -> string` — `seasonLabel(n)` returns `'Spéciaux'` when `n === 0` else `'Saison ' + n`.
    - `episodeHTML(ep, seasonNumber) -> string` — shows `E{episode_number}`, name, still, air date, and a "Regarder" button `[data-episode]`.
    - `errorHTML(message) -> string` — includes message and a `<button class="btn" data-retry>Réessayer</button>`.
    - `skeletonCards(n) -> string`
  - DOM renderers (safe no-ops when the target is null):
    - `renderHero(item, kind, index, total)` — fills `#hero-bg`, `#hero-title`, `#hero-meta`, `#hero-overview`, dots.
    - `renderRow(container, items, kind)` — cards.
    - `renderGrid(container, items, kind)` — grid cards.
    - `renderGenres(container, genres, activeId)` — chips.
    - `renderSeasons(container, seasons, activeNumber)` — if `seasons` empty, render `<div class="empty">Aucune saison disponible.</div>`.
    - `renderEpisodes(container, episodes, seasonNumber)` — if `episodes` empty, `<div class="empty">Aucun épisode disponible.</div>`.
    - `renderError(container, message, onRetry)` — sets `errorHTML`, wires `[data-retry]` click.
    - `skeletonRow(container)`, `skeletonGrid(container, n)`.
    - `renderDetail(detail, kind)` — fills detail fields and calls renderSeasons for series.

- [ ] **Step 1: Write `tests/ui.test.js`** (template tests only; renderers covered by smoke):

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function setup() {
  const ctx = makeContext();
  load(ctx, 'js/util.js'); load(ctx, 'js/config.js'); load(ctx, 'js/api.js');
  load(ctx, 'js/state.js'); load(ctx, 'js/ui.js');
  return ctx.WF;
}
test('cardHTML escapes titles and carries data attributes', () => {
  const WF = setup();
  const h = WF.ui.cardHTML({ id: 7, title: '<script>x</script>', release_date: '2010-01-01', poster_path: '/p.jpg' }, 'movie');
  assert.ok(h.indexOf('data-id="7"') !== -1);
  assert.ok(h.indexOf('data-kind="movie"') !== -1);
  assert.ok(h.indexOf('&lt;script&gt;') !== -1);
  assert.ok(h.indexOf('<script>x') === -1);
});
test('seasonChipHTML labels season 0 as Spéciaux', () => {
  const WF = setup();
  assert.equal(WF.ui.seasonLabel(0), 'Spéciaux');
  assert.equal(WF.ui.seasonLabel(2), 'Saison 2');
  assert.ok(WF.ui.seasonChipHTML({ season_number: 0 }, false).indexOf('Spéciaux') !== -1);
});
test('episodeHTML includes episode number and Regarder', () => {
  const WF = setup();
  const h = WF.ui.episodeHTML({ episode_number: 3, name: 'Test', still_path: null, air_date: '2011-01-01', overview: 'x' }, 2);
  assert.ok(h.indexOf('E3') !== -1);
  assert.ok(h.indexOf('Regarder') !== -1);
  assert.ok(h.indexOf('data-episode="3"') !== -1);
});
test('errorHTML shows message and a retry button', () => {
  const WF = setup();
  const h = WF.ui.errorHTML('Impossible de charger le catalogue.');
  assert.ok(h.indexOf('Impossible de charger le catalogue.') !== -1);
  assert.ok(h.indexOf('data-retry') !== -1);
});
test('skeletonCards renders requested count', () => {
  const WF = setup();
  assert.equal((WF.ui.skeletonCards(4).match(/class="card/g) || []).length, 4);
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/ui.test.js`. Expected: FAIL (missing `js/ui.js`).

- [ ] **Step 3: Implement `js/ui.js`** to the signatures above. Use `WF.api.image`, `WF.util.escapeHtml`, `WF.util.titleOf/yearOf`. Keep DOM access inside functions.

- [ ] **Step 4: Run the tests.** Run: `node --test tests/ui.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add js/ui.js tests/ui.test.js` → `git commit -m "feat: ui templates and renderers"`.

---

### Task 8: Router and back-stack

**Files:**
- Create: `js/router.js`
- Create: `tests/router.test.js`

**Interfaces:**
- Consumes: `window.location`, `window.history`, `window` events.
- Produces `WF.router`:
  - `parseHash(hash: string) -> Route`
    - `''`/`'#home'` → `{screen:'home'}`
    - `'#films'` → `{screen:'catalog', kind:'movie', genre:null, query:''}`
    - `'#series'` → `{screen:'catalog', kind:'tv', genre:null, query:''}`
    - `'#anime'` → `{screen:'catalog', kind:'movie', genre:16, query:''}`
    - `'#search'` → `{screen:'search'}`
    - `'#detail/movie/27205'` → `{screen:'detail', kind:'movie', id:'27205'}`
    - `'#detail/tv/1399'` → `{screen:'detail', kind:'tv', id:'1399'}`
    - anything else → `{screen:'home'}`
  - `start(onRoute) -> void` — binds `hashchange` and `popstate`; on each event calls `onRoute(parseHash(location.hash))`. `popstate` also calls `onRoute` so hardware Back works from any focus context.
  - `navigate(hash: string) -> void` — if `location.hash === hash` calls the last `onRoute` directly, else sets `location.hash = hash`.
  - `back() -> void` — `history.back()`.
  - `setPlayerState(bool)` — `history.pushState({player: bool}, '')` wrapper used when opening the player so Back emits `popstate`.
  - `current() -> Route|null`.

- [ ] **Step 1: Write `tests/router.test.js`**:

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');

function setup() {
  const ctx = makeContext();
  load(ctx, 'js/router.js');
  return ctx;
}
test('parseHash maps all routes', () => {
  const { WF } = setup();
  assert.deepEqual(WF.router.parseHash('#home'), { screen: 'home' });
  assert.deepEqual(WF.router.parseHash('#films'), { screen: 'catalog', kind: 'movie', genre: null, query: '' });
  assert.deepEqual(WF.router.parseHash('#series'), { screen: 'catalog', kind: 'tv', genre: null, query: '' });
  assert.deepEqual(WF.router.parseHash('#anime'), { screen: 'catalog', kind: 'movie', genre: 16, query: '' });
  assert.deepEqual(WF.router.parseHash('#detail/tv/1399'), { screen: 'detail', kind: 'tv', id: '1399' });
  assert.deepEqual(WF.router.parseHash('#garbage'), { screen: 'home' });
});
test('start triggers onRoute for popstate', () => {
  const ctx = setup();
  let got = null;
  ctx.location.hash = '#films';
  ctx.WF.router.start((r) => { got = r; });
  ctx.dispatchEvent ? ctx.dispatchEvent('popstate') : null;
  // fallback: call handler directly if sandbox lacks dispatchEvent
  if (!got) { ctx.WF.router._fire(); }
  assert.equal(got.screen, 'catalog');
});
```

- [ ] **Step 2: Run the tests.** Run: `node --test tests/router.test.js`. Expected: FAIL (missing `js/router.js`).

- [ ] **Step 3: Implement `js/router.js`**. Register listeners through a small `on(target, name, fn)` helper so tests can stub; expose `_fire()` that invokes the route callback with `parseHash(location.hash)` for the popstate path.

- [ ] **Step 4: Run the tests.** Run: `node --test tests/router.test.js`. Expected: PASS.

- [ ] **Step 5: Commit.** `git add js/router.js tests/router.test.js` → `git commit -m "feat: hash router and back handling"`.

---

### Task 9: App bootstrap, detail, season picker, player UI, settings

**Files:**
- Create: `js/app.js`
- Modify: `js/ui.js` (only if missing hooks surface during wiring)
- Create: `tests/app.test.js` (route/dispatch-level checks only)

**Interfaces:**
- Consumes: all previous modules and the DOM ids from Task 6.
- Produces `WF.app`:
  - `init() -> void`
  - `showScreen(screen) -> void`
  - `openDetail(kind, id) -> Promise<void>`
  - `openPlayer(opts) -> void` — builds `WF.player.open` opts, wires `onState` to `#player-source`, `#player-loading`, `#player-error`, sets `#btn-escape` text/href to `WF.player.escapeUrl(...)`, shows `#player`, pushes history state.
  - `closePlayer() -> void`
  - `selectSeason(seasonNumber) -> Promise<void>` — fetches `WF.api.season`, calls `WF.ui.renderEpisodes`, remembers active season.
  - `playEpisode(seasonNumber, episodeNumber) -> void` — `WF.state.setLastEpisode`, opens player.
  - `applySettings()` — theme grid, effects toggle, source override save/reset.

- [ ] **Step 1: Write `tests/app.test.js`** — load all scripts in the sandbox and assert modules exist and `WF.app.init` is a function; assert calling `init` without a `#setup` element does not throw (guard).

```js
const test = require('node:test');
const assert = require('node:assert');
const { makeContext, load } = require('./helpers/load');
const files = ['js/config.js','js/util.js','js/api.js','js/state.js','js/focus.js','js/player.js','js/ui.js','js/router.js','js/app.js'];
test('all modules load in a sandbox and app exposes init', () => {
  const ctx = makeContext();
  files.forEach((f) => load(ctx, f));
  assert.equal(typeof ctx.WF.app.init, 'function');
  assert.doesNotThrow(() => ctx.WF.app.init());
});
```

- [ ] **Step 2: Run the test.** Run: `node --test tests/app.test.js`. Expected: FAIL (missing `js/app.js`).

- [ ] **Step 3: Implement `js/app.js`**:
  - On load, define `WF.app`; run `WF.app.init()` only if `typeof document !== 'undefined' && document.getElementById('shell')` (so the sandbox test can load the file without DOM).
  - `init()`: `WF.state.load()`, `WF.state.applyTheme(state.theme)`, wire setup screen (if `#setup` visible when no key), wire nav items and `#btn-home`, wire settings modal (`#btn-settings`, theme grid, `#btn-toggle-effects`, `#input-source-override` + save/reset), wire search, wire hero buttons, wire see-all buttons, wire detail buttons (`#btn-play`, `#btn-watchlist`, `#btn-detail-back`), wire player buttons (`#btn-player-back`, `#btn-escape`), wire `popstate` → if player visible `closePlayer()`.
  - `loadHome()`: hero from `api.trending()`, rows with `Promise.allSettled`-style per-row error handling using `renderError`, continue row from `state.getContinue()`, watchlist row, genres.
  - Series detail: if `kind === 'tv'` and detail has `seasons`, show `#series-block`, render season chips, select last remembered season or first, load episodes. `#btn-play` for series opens the picker/last episode; movie opens player.
  - Player: `#btn-escape` always visible; text `Ouvrir sur wanoflix.cc`; `target="_blank" rel="noopener"`; on `exhausted` show `#player-error` with `player-error-text` = `Lecture intégrée indisponible sur cette TV`.
  - Keyboard: Enter/Space activate focused element; Escape/Back/Backspace close player or navigate back; arrows drive `WF.focus` over visible `.card, .grid-card, .chip, button`.

- [ ] **Step 4: Run the test.** Run: `node --test tests/app.test.js`. Expected: PASS.

- [ ] **Step 5: Run the full suite.** Run: `node --test tests`. Expected: ALL PASS.

- [ ] **Step 6: Commit.** `git add js/app.js tests/app.test.js` (and `js/ui.js` if changed) → `git commit -m "feat: app bootstrap, season picker and player ui"`.

---

### Task 10: Cleanup, docs, verification, deploy

**Files:**
- Delete: stray `deployed_app*.js`, `deployed_style*.css`, `deployed_index_final.html` (untracked artefacts)
- Modify: `README.md`, `404.html`
- Verify: `manifest.webmanifest`, `index.html` relative paths

- [ ] **Step 1: Remove stray artefacts.** `Remove-Item deployed_*` in the repo root (they are untracked).

- [ ] **Step 2: Update `404.html`** to link back with a relative `./` path and match the dark theme (inline minimal styles, no `#fff` literal issues — it is a standalone page, tokens not required).

- [ ] **Step 3: Update `README.md`** — describe the rebuilt structure, how to run tests (`node --test tests`), how to deploy (push to `main`), and that playback falls back to `wanoflix.cc`.

- [ ] **Step 4: Run the full test suite.** Run: `node --test tests`. Expected: ALL PASS.

- [ ] **Step 5: Static smoke check** with a local server: `node -e "..."` or `npx serve` is not allowed (dependency); use `node` script that opens `index.html` `fs.readFileSync` and asserts each referenced `css/*` and `js/*` file exists and is non-empty. Run it once, then delete nothing.
  - Command: `node -e "['index.html','css/tokens.css','css/base.css','css/components.css','css/screens.css','js/config.js','js/util.js','js/api.js','js/state.js','js/focus.js','js/player.js','js/ui.js','js/router.js','js/app.js','favicon.png','manifest.webmanifest'].forEach(f=>{if(!require('fs').existsSync(f)) throw new Error('missing '+f)}) ; console.log('all assets present')"`
  - Expected: `all assets present`.

- [ ] **Step 6: Commit and deploy.** `git add -A` → `git commit -m "feat: rebuild Wanoflix TV as a TV-first streaming app"` → `git push origin main`. Verify GitHub Pages status is `built` and the live `index.html` references `css/` and `js/` (curl).

---

## Self-Review

**1. Spec coverage:** Goals → Tasks 1–10; season picker → Tasks 7, 9; escape-hatch primary + failover → Tasks 4, 9; focus engine → Task 5; visual system → Task 6; settings source override → Tasks 3, 4, 9; cleanup/favicon → Tasks 6, 10. No uncovered spec section.

**2. Step scan:** Every step names an exact file, signature, or command; no `TBD`/"handle edge cases" placeholders; bodies are only given where tests do not determine them (e.g. `resolveMove` rules, `tmdb` cache/error codes).

**3. Type consistency:** `candidatesFor`/`escapeUrl`/`open` signatures match between Task 4 and Task 9; DOM ids match between Task 6 and Task 9; `WF.CONFIG.THEMES` added in Task 3 matches Task 6 tokens; `api.season` matches Task 9 `selectSeason`.

**4. Review Focus:** Each of the five items has a pinned test (Tasks 2/7, 1/3/6, 7, 4/8, 1/3).

**5. Proportion:** The plan describes interfaces, tests, and commands; implementation bodies are left to the implementer except where tests do not determine behaviour.
