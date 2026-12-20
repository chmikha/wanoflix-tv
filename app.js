/* Wanoflix TV — Creative 10-foot UI for Samsung TV browsers
   Hero banner • glassmorphism • focus memory • scroll-snap rows • in-app player */

const CONFIG = {
  TMDB_KEY: 'c2e9a3d036aa918c3a86b2c6f2e61002',
  TMDB_BASE: 'https://api.themoviedb.org/3',
  IMAGE_BASE: 'https://image.tmdb.org/t/p',
  POSTER_SIZE: 'w500',
  BACKDROP_SIZE: 'w1280',
  SITE_NAME: 'Wanoflix TV',
  SITE_URL: 'https://www.wanoflix.cc',
  FREEMBED_BASE: 'https://frembed.rest',
  FREEMBED_DOMAIN_API: 'https://frembed.rest/api/domain',
  EMBED_FALLBACKS: [
    (id, kind) => `https://vidsrc.to/embed/${kind === 'tv' ? 'tv' : 'movie'}/${id}${kind === 'tv' ? '.html?s=1&e=1' : ''}`,
    (id, kind) => `https://2embed.cc/embed/${id}`,
  ],
  PAGE_SIZE: 20,
  LS_WATCHLIST: 'wanoflix:watchlist',
  LS_CONTINUE: 'wanoflix:continue',
  LS_THEME: 'wanoflix:theme',
  LS_EFFECTS: 'wanoflix:effects',
};

let state = {
  section: 'home',
  catalogKind: 'movie',
  catalogPage: 1,
  catalogQuery: '',
  catalogGenre: null,
  detail: null,
  genres: [],
  watchlist: [],
  continueWatching: [],
  heroItems: [],
  heroIndex: 0,
  heroTimer: null,
  ready: false,
  theme: 'rouge',
  effects: true,
  embedDomain: null,
  playerReturn: 'home',
};

// ---------- LocalStorage ----------
function lsGet(key, def) {
  try { return JSON.parse(localStorage.getItem(key)) || def; } catch (e) { return def; }
}
function lsSet(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
}

// ---------- Theme ----------
const THEMES = [
  { id: 'rouge', label: 'Rouge', color: '#e50914' },
  { id: 'bleu', label: 'Bleu', color: '#3b82f6' },
  { id: 'vert', label: 'Vert', color: '#22c55e' },
  { id: 'violet', label: 'Violet', color: '#8b5cf6' },
  { id: 'ambre', label: 'Ambre', color: '#f59e0b' },
  { id: 'rose', label: 'Rose', color: '#ec4899' },
  { id: 'cyan', label: 'Cyan', color: '#06b6d4' },
  { id: 'argent', label: 'Argent', color: '#94a3b8' },
];

function applyTheme(themeId) {
  const t = THEMES.find((x) => x.id === themeId) || THEMES[0];
  state.theme = t.id;
  const root = document.documentElement;
  root.style.setProperty('--accent', t.color);
  root.style.setProperty('--accent-glow', hexToRgba(t.color, 0.35));
  // Readable text color on top of the accent (dark text for light accents)
  root.style.setProperty('--accent-text', isLight(t.color) ? '#0a0b0f' : '#ffffff');
  lsSet(CONFIG.LS_THEME, t.id);
}
function isLight(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6;
}
function hexToRgba(hex, a) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function renderThemes() {
  const wrap = $('#theme-grid');
  if (!wrap) return;
  wrap.innerHTML = THEMES.map((t) => `
    <button class="theme-chip ${t.id === state.theme ? 'active' : ''}" data-theme="${t.id}" style="background:${t.color};color:${isLight(t.color) ? '#0a0b0f' : '#ffffff'}">${t.label}</button>
  `).join('');
  $$('.theme-chip').forEach((b) => {
    b.addEventListener('click', () => {
      applyTheme(b.dataset.theme);
      renderThemes();
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); }
    });
  });
}

// ---------- Data helpers ----------
function lsGetArray(key, def) { return lsGet(key, def); }

function inWatchlist(id, kind) {
  return state.watchlist.some((i) => i.id === id && i.kind === kind);
}
function toggleWatchlist(item) {
  const exists = inWatchlist(item.id, item.kind);
  if (exists) {
    state.watchlist = state.watchlist.filter((i) => !(i.id === item.id && i.kind === item.kind));
  } else {
    state.watchlist.push({ id: item.id, kind: item.kind, title: titleOf(item), posterPath: item.poster_path, year: yearOf(item) });
  }
  lsSet(CONFIG.LS_WATCHLIST, state.watchlist);
  return !exists;
}
function addContinue(id, kind, title, posterPath, progress = 0) {
  const now = Date.now();
  state.continueWatching = state.continueWatching.filter((i) => !(i.id === id && i.kind === kind));
  state.continueWatching.unshift({ id, kind, title, posterPath, year: yearOf({release_date: '', first_air_date: ''}), ts: now, progress });
  lsSet(CONFIG.LS_CONTINUE, state.continueWatching);
}
function setContinueProgress(id, kind, progress) {
  const item = state.continueWatching.find((i) => i.id === id && i.kind === kind);
  if (item) { item.progress = progress; item.ts = Date.now(); lsSet(CONFIG.LS_CONTINUE, state.continueWatching); }
}

function loadPersisted() {
  state.watchlist = lsGetArray(CONFIG.LS_WATCHLIST, []);
  state.continueWatching = lsGetArray(CONFIG.LS_CONTINUE, []);
  const savedTheme = lsGet(CONFIG.LS_THEME, 'rouge');
  if (THEMES.some((t) => t.id === savedTheme)) applyTheme(savedTheme);
  state.effects = lsGet(CONFIG.LS_EFFECTS, true);
}

// ---------- DOM refs ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const setupScreen = $('#setup');
const shell = $('#shell');
const footer = $('#footer');
const viewport = $('#viewport');

// ---------- TMDB ----------
function tmdbUrl(path, params = {}) {
  params.api_key = CONFIG.TMDB_KEY;
  params.language = params.language || 'fr-FR';
  return `${CONFIG.TMDB_BASE}${path}?${new URLSearchParams(params).toString()}`;
}
async function fetchTMDB(path, params = {}) {
  const res = await fetch(tmdbUrl(path, params), { cache: 'no-store' });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}
function image(path, size = CONFIG.POSTER_SIZE) {
  if (!path) return 'https://via.placeholder.com/500x750?text=Image+indisponible';
  return `${CONFIG.IMAGE_BASE}/${size}${path}`;
}
function backdrop(path) {
  return image(path, CONFIG.BACKDROP_SIZE);
}
function mediaTypeLabel(kind) { return kind === 'tv' ? 'Série' : 'Film'; }
function yearOf(item) {
  const d = item.release_date || item.first_air_date || '';
  return d.slice(0, 4) || '';
}
function titleOf(item) { return item.title || item.name || ''; }
function escapeHtml(s) {
  const div = document.createElement('div'); div.textContent = s == null ? '' : String(s);
  return div.innerHTML;
}

// ---------- Embed domain ----------
async function resolveEmbedDomain() {
  try {
    const res = await fetch(CONFIG.FREEMBED_DOMAIN_API, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const data = await res.json();
      if (data.domain) { state.embedDomain = data.domain; lsSet('wanoflix:embedDomain', data.domain); return; }
    }
  } catch (e) { /* ignore */ }
  state.embedDomain = lsGet('wanoflix:embedDomain', 'frembed.rest');
}
function embedUrl(id, kind) {
  const base = state.embedDomain || 'frembed.rest';
  if (kind === 'tv') return `https://${base}/embed/serie/${id}?sa=1&epi=1`;
  return `https://${base}/embed/movie/${id}`;
}

// ---------- Rendering ----------
function cardHTML(item, kind, { showBadge = true } = {}) {
  const kindLabel = kind === 'tv' ? 'SÉRIE' : 'FILM';
  const yr = yearOf(item);
  const vote = item.vote_average ? item.vote_average.toFixed(1) : '–';
  const poster = image(item.poster_path);
  const badge = showBadge ? `<span class="badge">${kindLabel}</span>` : '';
  const rating = item.vote_average ? `<span class="card-rating">★ ${item.vote_average.toFixed(1)}</span>` : '';
  return `
    <article class="row-card" tabindex="0" role="button" data-id="${item.id}" data-kind="${kind}">
      ${badge}
      <img src="${poster}" alt="${titleOf(item)}" loading="lazy" />
      ${rating}
      <div class="title-overlay">
        <div class="name">${escapeHtml(titleOf(item))}</div>
        <div class="year">${yr} &bull; ${vote}</div>
      </div>
    </article>
  `;
}

function gridCardHTML(item, kind) {
  const kindLabel = kind === 'tv' ? 'SÉRIE' : 'FILM';
  const yr = yearOf(item);
  const poster = image(item.poster_path);
  const rating = item.vote_average ? `<span class="card-rating">★ ${item.vote_average.toFixed(1)}</span>` : '';
  return `
    <article class="grid-card" tabindex="0" role="button" data-id="${item.id}" data-kind="${kind}">
      <img src="${poster}" alt="${titleOf(item)}" loading="lazy" />
      ${rating}
      <div class="info">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <span class="badge" style="font-size:12px;padding:4px 8px;">${kindLabel}</span>
        </div>
        <div class="name">${escapeHtml(titleOf(item))}</div>
        <div class="year">${yr}</div>
      </div>
    </article>
  `;
}

function skeletonRow() {
  return Array.from({ length: 7 }).map(() => `
    <div class="row-card" style="pointer-events:none;opacity:0.55;border:none;background:var(--panel);">
      <div class="skeleton"></div>
    </div>
  `).join('');
}
function skeletonGrid(n = 6) {
  return Array.from({ length: n }).map(() => `
    <article class="grid-card" style="pointer-events:none;opacity:0.55;">
      <div class="skeleton" style="height:300px;"></div>
    </article>
  `).join('');
}
function sectionHeader(title, { extra = '' } = {}) {
  return `
    <div class="section-header-row">
      <h2 class="section-title">${escapeHtml(title)}</h2>
      ${extra}
    </div>
  `;
}

// ---------- Genres ----------
async function loadGenres() {
  try {
    const [movieGenres, tvGenres] = await Promise.all([
      fetchTMDB('/genre/movie/list'),
      fetchTMDB('/genre/tv/list'),
    ]);
    const seen = new Set();
    state.genres = [...movieGenres.genres, ...tvGenres.genres].filter((g) => {
      if (seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
    renderGenreChips();
  } catch (e) { console.error('genres', e); }
}

function renderGenreChips() {
  const container = $('#genre-chips');
  if (!container) return;
  const top = state.genres.slice(0, 10);
  container.innerHTML = top.map((g) => `
    <button class="genre-chip" data-genre="${g.id}" tabindex="0">${escapeHtml(g.name)}</button>
  `).join('');
  $$('.genre-chip').forEach((b) => {
    b.addEventListener('click', () => {
      state.catalogGenre = parseInt(b.dataset.genre, 10);
      state.catalogQuery = '';
      showSection('catalog');
      loadCatalog(state.catalogKind, 1, '', state.catalogGenre);
    });
    b.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); }
    });
  });
}

// ---------- Hero ----------
async function loadHero() {
  try {
    const data = await fetchTMDB('/trending/all/week', { page: 1 });
    state.heroItems = data.results.filter((it) => it.media_type === 'movie' || it.media_type === 'tv')
      .slice(0, 10)
      .map((it) => ({ ...it, kind: it.media_type || 'movie' }));
    renderHero();
    startHeroTimer();
  } catch (e) {
    console.error('hero', e);
  }
}

function renderHero() {
  const item = state.heroItems[state.heroIndex];
  if (!item) return;
  $('#hero-bg').style.backgroundImage = `url(${backdrop(item.backdrop_path)})`;
  $('#hero-glow').style.backgroundImage = `radial-gradient(600px 400px at 80% 30%, ${hexToRgba(getComputedStyle(document.documentElement).getPropertyValue('--accent') || '#e50914', 0.25)}, transparent 60%)`;
  $('#hero-kind').textContent = mediaTypeLabel(item.kind);
  $('#hero-year').textContent = yearOf(item);
  $('#hero-rating').textContent = item.vote_average ? `${item.vote_average.toFixed(1)} / 10` : '–';
  $('#hero-title').textContent = titleOf(item);
  $('#hero-overview').textContent = item.overview || '';
  $$('.hero-dot').forEach((d, i) => {
    d.classList.toggle('active', i === state.heroIndex);
  });
}

function nextHero() {
  state.heroIndex = (state.heroIndex + 1) % state.heroItems.length;
  renderHero();
}
function prevHero() {
  state.heroIndex = (state.heroIndex - 1 + state.heroItems.length) % state.heroItems.length;
  renderHero();
}
function startHeroTimer() {
  if (state.heroTimer) clearInterval(state.heroTimer);
  state.heroTimer = setInterval(nextHero, 7000);
}
function stopHeroTimer() {
  if (state.heroTimer) { clearInterval(state.heroTimer); state.heroTimer = null; }
}

// ---------- Section rendering ----------
async function loadHome() {
  const watchlistEl = $('#row-watchlist');
  const continueEl = $('#row-continue');
  watchlistEl.innerHTML = skeletonRow();
  continueEl.innerHTML = skeletonRow();

  const rowsEl = {
    trending: $('#row-trending'),
    popularMovies: $('#row-popular-movies'),
    popularTv: $('#row-popular-tv'),
    anime: $('#row-anime'),
  };
  Object.values(rowsEl).forEach((el) => (el.innerHTML = skeletonRow()));

  try {
    const [trending, popMovies, popTv, animeMovies] = await Promise.all([
      fetchTMDB('/trending/all/week'),
      fetchTMDB('/movie/popular', { page: 1 }),
      fetchTMDB('/tv/popular', { page: 1 }),
      fetchTMDB('/discover/movie', { with_genres: 16, page: 1 }),
    ]);

    const render = (el, items, kind) => {
      el.innerHTML = items.slice(0, 10).map((it) => cardHTML(it, it.media_type || kind)).join('');
    };
    render(rowsEl.trending, trending.results.filter((it) => it.media_type === 'movie' || it.media_type === 'tv'), 'movie');
    render(rowsEl.popularMovies, popMovies.results, 'movie');
    render(rowsEl.popularTv, popTv.results, 'tv');
    render(rowsEl.anime, animeMovies.results, 'movie');
  } catch (e) {
    console.error(e);
    Object.values(rowsEl).forEach((el) => (el.innerHTML = '<div class="empty">Impossible de charger le catalogue.</div>'));
  }

  if (state.watchlist.length) {
    watchlistEl.innerHTML = state.watchlist.slice(0, 10).map((it) => cardHTML(it, it.kind, { showBadge: false })).join('');
  } else {
    watchlistEl.innerHTML = '<div class="empty">Votre liste est vide.</div>';
  }
  if (state.continueWatching.length) {
    continueEl.innerHTML = state.continueWatching.slice(0, 10).map((it) => cardHTML(it, it.kind, { showBadge: false })).join('');
  } else {
    continueEl.innerHTML = '<div class="empty">Reprenez un contenu ici.</div>';
  }

  attachRowFocus();
  renderGenreChips();
  renderHero();
}

async function loadCatalog(kind, page = 1, query = '', genre = null) {
  const grid = $('#catalog-grid');
  const titleEl = $('#catalog-title');
  const pager = $('#catalog-pager');
  const chipsWrap = $('#catalog-chips');
  grid.innerHTML = skeletonGrid();
  pager.innerHTML = '';
  chipsWrap.innerHTML = '';

  try {
    let data, title;
    if (query) {
      data = await fetchTMDB('/search/multi', { query, page, include_adult: false });
      title = `Résultats pour "${escapeHtml(query)}"`;
    } else if (genre) {
      const g = state.genres.find((x) => x.id === genre);
      title = `Genre : ${escapeHtml(g ? g.name : '')}`;
      data = await fetchTMDB(kind === 'tv' ? '/discover/tv' : '/discover/movie', { page, with_genres: genre });
    } else {
      data = await fetchTMDB(kind === 'tv' ? '/tv/popular' : '/movie/popular', { page });
      title = kind === 'tv' ? 'Séries populaires' : 'Films populaires';
    }

    const items = data.results.filter((it) => it.media_type === 'movie' || it.media_type === 'tv' || !query)
      .map((it) => ({ ...it, kind: it.media_type || kind }));

    grid.innerHTML = items.map((it) => gridCardHTML(it, it.kind)).join('');

    if (!query && !genre) {
      const relevant = state.genres.slice(0, 8);
      chipsWrap.innerHTML = relevant.map((g) => `
        <button class="genre-chip small-chip" data-genre="${g.id}" tabindex="0">${escapeHtml(g.name)}</button>
      `).join('');
      $$('.genre-chip').forEach((b) => {
        b.addEventListener('click', () => {
          state.catalogGenre = parseInt(b.dataset.genre, 10);
          state.catalogQuery = '';
          loadCatalog(kind, 1, '', state.catalogGenre);
        });
        b.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); }
        });
      });
      const allBtn = document.createElement('button');
      allBtn.className = 'genre-chip small-chip active';
      allBtn.textContent = 'Tous';
      allBtn.tabIndex = 0;
      allBtn.addEventListener('click', () => {
        state.catalogGenre = null;
        state.catalogQuery = '';
        loadCatalog(kind, 1);
      });
      chipsWrap.prepend(allBtn);
    }

    if (data.total_pages > 1) {
      const prev = page > 1 ? `<button class="btn" id="pg-prev" data-page="${page - 1}">‹ Précédent</button>` : '';
      const next = page < data.total_pages ? `<button class="btn" id="pg-next" data-page="${page + 1}">Suivant ›</button>` : '';
      pager.innerHTML = prev + next;
      $$('#pg-prev, #pg-next').forEach((b) => {
        b.addEventListener('click', () => {
          const np = parseInt(b.dataset.page, 10);
          loadCatalog(kind, np, query, genre);
        });
      });
    }
    state.catalogPage = page;
    state.catalogKind = kind;
    state.catalogQuery = query;
    state.catalogGenre = genre;
  } catch (e) {
    console.error(e);
    grid.innerHTML = '<div class="empty">Impossible de charger le catalogue.</div>';
  }

  attachGridFocus();
}

async function loadDetail(id, kind) {
  try {
    const [detail, videos, similar] = await Promise.all([
      fetchTMDB(kind === 'tv' ? `/tv/${id}` : `/movie/${id}`),
      fetchTMDB(kind === 'tv' ? `/tv/${id}/videos` : `/movie/${id}/videos`),
      fetchTMDB(kind === 'tv' ? `/tv/${id}/similar` : `/movie/${id}/similar`, { page: 1 }),
    ]);

    state.detail = { ...detail, kind };
    addContinue(id, kind, titleOf(detail), detail.poster_path);

    $('#detail-title').textContent = titleOf(detail);
    $('#detail-meta').innerHTML = `
      <span>${mediaTypeLabel(kind)}</span>
      <span>${yearOf(detail)}</span>
      ${detail.vote_average ? `<span>${detail.vote_average.toFixed(1)} / 10</span>` : ''}
      ${detail.original_language ? `<span>${detail.original_language.toUpperCase()}</span>` : ''}
    `;
    $('#detail-overview').textContent = detail.overview || 'Aucune description disponible.';
    $('#detail-poster').src = image(detail.poster_path);
    $('#detail-poster').alt = titleOf(detail);
    $('#detail-backdrop').src = backdrop(detail.backdrop_path);
    $('#player-backdrop').style.backgroundImage = `url(${backdrop(detail.backdrop_path)})`;

    const watchBtn = $('#btn-watchlist');
    watchBtn.textContent = inWatchlist(id, kind) ? '✓ Dans ma liste' : '+ Ma liste';
    watchBtn.classList.toggle('active', inWatchlist(id, kind));
    watchBtn.onclick = () => {
      const now = toggleWatchlist({ id, kind, title: titleOf(detail), posterPath: detail.poster_path });
      watchBtn.textContent = now ? '✓ Dans ma liste' : '+ Ma liste';
      watchBtn.classList.toggle('active', now);
      if (state.section === 'home') loadHome();
    };

    const trailer = (videos.results || []).find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    const playBtn = $('#btn-play');
    if (trailer) {
      playBtn.textContent = '▶ Bande-annonce';
      playBtn.onclick = () => {
        openPlayer(`https://www.youtube.com/watch?v=${trailer.key}`, titleOf(detail), yearOf(detail), detail.backdrop_path, 'youtube');
      };
    } else {
      playBtn.textContent = '▶ Regarder';
      playBtn.onclick = () => {
        openPlayer(embedUrl(id, kind), titleOf(detail), yearOf(detail), detail.backdrop_path, 'embed');
      };
    }

    const simGrid = $('#detail-similar');
    const simItems = (similar.results || [])
      .filter((it) => it.media_type === 'movie' || it.media_type === 'tv')
      .map((it) => ({ ...it, kind: it.media_type || kind }))
      .slice(0, 8);
    if (simItems.length) {
      simGrid.innerHTML = simItems.map((it) => gridCardHTML(it, it.kind)).join('');
      $('#detail-similar-wrap').classList.remove('hidden');
      attachGridFocus();
    } else {
      $('#detail-similar-wrap').classList.add('hidden');
    }

    showSection('detail');
  } catch (e) {
    console.error(e);
    alert('Impossible de charger les détails.');
  }
}

// ---------- In-app player ----------
function openPlayer(src, title, year, backdropPath, type) {
  // Ouvrir dans un nouvel onglet : plus fiable sur navigateur TV que l'iframe
  // (les lecteurs externes bloquent souvent l'intégration en iframe)
  window.open(src, '_blank');
  showSection(state.playerReturn || 'home');
}

function closePlayer() {
  const dest = state.playerReturn || 'detail';
  showSection(dest === 'player' ? 'home' : dest);
}

// ---------- Focus management ----------
function clearFocus() {
  $$('.tv-focus').forEach((el) => el.classList.remove('tv-focus'));
}
function setFocus(el) {
  clearFocus();
  if (!el) return;
  el.classList.add('tv-focus');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
}
function findCardEl(id, kind) {
  return document.querySelector(`.row-card[data-id="${id}"][data-kind="${kind}"], .grid-card[data-id="${id}"][data-kind="${kind}"]`);
}
function onCardKey(e) {
  const card = e.currentTarget;
  const id = card.dataset.id;
  const kind = card.dataset.kind;

  if (e.key === 'Enter' || e.key === ' ' || e.key === 'OK') {
    e.preventDefault();
    if (state.section === 'detail') return;
    loadDetail(id, kind);
    return;
  }
  if (e.key === 'Back' || e.key === 'Escape') {
    e.preventDefault();
    if (state.section === 'detail') { showSection('home'); return; }
    if (state.section === 'catalog' || state.section === 'search') { showSection('home'); return; }
    return;
  }
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault();
    moveFocus(card, e.key);
    return;
  }
}
function getRowCards(card) {
  const row = card.closest('.row') || card.closest('.grid') || card.closest('#detail-similar');
  if (!row) return [card];
  return Array.from(row.querySelectorAll('.row-card, .grid-card'));
}
function moveFocus(card, dir) {
  const rowCards = getRowCards(card);
  const idx = rowCards.indexOf(card);

  if (dir === 'ArrowRight') {
    const next = rowCards[idx + 1] || rowCards[0];
    if (next) setFocus(next);
    return;
  }
  if (dir === 'ArrowLeft') {
    const prev = rowCards[idx - 1] || rowCards[rowCards.length - 1];
    if (prev) setFocus(prev);
    return;
  }

  const allRows = [];
  $$('.row, .grid, #detail-similar').forEach((r) => {
    const cards = Array.from(r.querySelectorAll('.row-card, .grid-card'));
    if (cards.length) allRows.push({ row: r, cards });
  });
  const currentRow = allRows.find((r) => r.cards.includes(card));
  if (!currentRow) return;
  const rowIdx = allRows.indexOf(currentRow);
  const targetRowIdx = dir === 'ArrowDown' ? rowIdx + 1 : rowIdx - 1;
  if (targetRowIdx < 0 || targetRowIdx >= allRows.length) return;
  const targetRow = allRows[targetRowIdx];
  const targetIdx = Math.min(idx, targetRow.cards.length - 1);
  setFocus(targetRow.cards[targetIdx]);
}
function focusCard(el) {
  const id = el.dataset.id;
  const kind = el.dataset.kind;
  if (state.section === 'detail') return;
  loadDetail(id, kind);
}
function attachRowFocus() {
  $$('.row-card').forEach((el) => {
    if (el.dataset.bound === '1') return;
    el.dataset.bound = '1';
    el.addEventListener('keydown', onCardKey);
    el.addEventListener('click', () => focusCard(el));
  });
}
function attachGridFocus() {
  $$('.grid-card').forEach((el) => {
    if (el.dataset.bound === '1') return;
    el.dataset.bound = '1';
    el.addEventListener('keydown', onCardKey);
    el.addEventListener('click', () => focusCard(el));
  });
}
function restoreFocus() {
  if (state.section === 'home') attachRowFocus();
  else if (state.section === 'catalog' || state.section === 'search') attachGridFocus();
}

// ---------- Router / nav ----------
function renderNav() {
  $$('.nav-item').forEach((a) => {
    a.classList.toggle('active', a.dataset.section === state.section);
    a.onclick = (e) => {
      e.preventDefault();
      navigate('#' + a.dataset.section);
    };
  });
}

function navigate(hash) {
  const h = (hash || location.hash).replace('#', '');
  const [route, id, kind] = h.split('/');

  shell.classList.remove('hidden');
  footer.classList.remove('hidden');

  if (!h || h === 'home') { showSection('home'); renderNav(); return; }
  if (h === 'films') { state.catalogKind = 'movie'; state.catalogQuery = ''; state.catalogGenre = null; showSection('catalog'); loadCatalog('movie', 1); renderNav(); return; }
  if (h === 'series') { state.catalogKind = 'tv'; state.catalogQuery = ''; state.catalogGenre = null; showSection('catalog'); loadCatalog('tv', 1); renderNav(); return; }
  if (h === 'anime') { state.catalogKind = 'movie'; state.catalogQuery = ''; state.catalogGenre = 16; showSection('catalog'); loadCatalog('movie', 1, '', 16); renderNav(); return; }
  if (h === 'search') { showSection('search'); $('#search-input').focus(); renderNav(); return; }
  if (route === 'detail' && id) { loadDetail(id, kind || 'movie'); return; }

  showSection('home'); renderNav();
}

function showSection(id) {
  $$('.screen').forEach((s) => s.classList.add('hidden'));
  $(`#${id}`).classList.remove('hidden');
  state.section = id;
  shell.classList.remove('hidden');
  footer.classList.remove('hidden');
  if (id === 'detail' || id === 'player') {
    shell.classList.add('hidden');
    footer.classList.add('hidden');
  }
  window.scrollTo(0, 0);
  restoreFocus();
}

// ---------- Settings ----------
function toggleEffects() {
  state.effects = !state.effects;
  lsSet(CONFIG.LS_EFFECTS, state.effects);
  document.documentElement.classList.toggle('no-effects', !state.effects);
  const btn = $('#btn-toggle-effects');
  if (btn) btn.textContent = state.effects ? 'Activés' : 'Désactivés';
}

function openSettings() { showSection('settings-modal'); }
function closeSettings() { showSection('home'); }

// ---------- Hero / See-all wiring ----------
function heroCurrent() { return state.heroItems[state.heroIndex]; }

function wireHeroControls() {
  const play = $('#btn-hero-play');
  const info = $('#btn-hero-info');
  const prev = $('#btn-hero-prev');
  const next = $('#btn-hero-next');

  if (play) play.onclick = () => {
    const it = heroCurrent();
    if (!it) return;
    openPlayer(embedUrl(it.id, it.kind), titleOf(it), yearOf(it), it.backdrop_path, 'embed');
  };
  if (info) info.onclick = () => {
    const it = heroCurrent();
    if (it) loadDetail(it.id, it.kind);
  };
  if (prev) prev.onclick = () => { prevHero(); startHeroTimer(); };
  if (next) next.onclick = () => { nextHero(); startHeroTimer(); };
}

function wireSeeAll() {
  const targets = {
    'see-trending': '#films',
    'see-popular-movies': '#films',
    'see-popular-tv': '#series',
  };
  Object.keys(targets).forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.onclick = () => {
      const hash = targets[id];
      if (location.hash === hash) navigate(hash);
      else location.hash = hash;
    };
  });
}

// ---------- Init ----------
async function init() {
  if (!CONFIG.TMDB_KEY) {
    setupScreen.classList.remove('hidden');
    shell.classList.add('hidden');
    footer.classList.add('hidden');
    $('#btn-setup-done').onclick = () => {
      const key = prompt('Collez votre clé API TMDB ici (sera stockée uniquement dans cette session) :');
      if (key) { CONFIG.TMDB_KEY = key; location.reload(); }
    };
    return;
  }

  setupScreen.classList.add('hidden');
  shell.classList.remove('hidden');
  footer.classList.remove('hidden');
  state.ready = true;

  loadPersisted();
  await Promise.all([loadGenres(), resolveEmbedDomain()]);

  window.addEventListener('hashchange', () => navigate(location.hash));
  navigate(location.hash || '#home');

  // Search
  $('#btn-search').onclick = () => {
    const q = $('#search-input').value.trim();
    if (!q) return;
    showSection('search');
    loadCatalog('movie', 1, q);
  };
  $('#search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('#btn-search').click(); }
  });

  $('#btn-detail-back').onclick = () => showSection('home');
  $('#btn-player-back').onclick = closePlayer;
  $('#btn-home').onclick = () => { location.hash = '#home'; };

  // Settings
  const btnSettings = $('#btn-settings');
  const btnSettingsBack = $('#btn-settings-back');
  const btnToggleEffects = $('#btn-toggle-effects');
  if (btnSettings) btnSettings.onclick = openSettings;
  if (btnSettingsBack) btnSettingsBack.onclick = closeSettings;
  if (btnToggleEffects) {
    btnToggleEffects.textContent = state.effects ? 'Activés' : 'Désactivés';
    btnToggleEffects.onclick = toggleEffects;
  }
  renderThemes();
  wireHeroControls();
  wireSeeAll();

  // Hero hover pause
  const hero = $('#hero');
  if (hero) {
    hero.addEventListener('mouseenter', stopHeroTimer);
    hero.addEventListener('mouseleave', startHeroTimer);
    hero.addEventListener('focusin', stopHeroTimer);
    hero.addEventListener('focusout', startHeroTimer);
  }

  // TV remote Back/Escape closes player or goes back
  window.addEventListener('keydown', (e) => {
    if (state.section === 'player' && (e.key === 'Back' || e.key === 'Escape')) {
      e.preventDefault(); closePlayer(); return;
    }
    if ((e.key === 'Back' || e.key === 'Escape') && state.section === 'settings-modal') {
      e.preventDefault(); closeSettings(); return;
    }
  });
}

init();
