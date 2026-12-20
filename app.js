/* Wanoflix TV — app.js
   Edit TMDB_KEY below with your free themoviedb.org API key (v3).
   Then host this folder on GitHub Pages and open it on your Samsung TV browser. */

const CONFIG = {
  // ⚠️ Collez ici votre clé API TMDB (gratuite) : https://www.themoviedb.org/settings/api
  TMDB_KEY: '',
  TMDB_BASE: 'https://api.themoviedb.org/3',
  IMAGE_BASE: 'https://image.tmdb.org/t/p',
  POSTER_SIZE: 'w500',
  BACKDROP_SIZE: 'w1280',
  SITE_NAME: 'Wanoflix TV',
  SITE_URL: 'https://www.wanoflix.cc',
  PAGE_SIZE: 20,
};

let state = {
  section: 'home',
  catalogKind: 'movie',
  catalogPage: 1,
  catalogQuery: '',
  detail: null,
  rows: [],          // { id, kind, title, items[] }
  focus: { section: null, index: 0, rowIndex: 0, grid: null },
  ready: false,
};

// ---------- DOM refs ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const setupScreen = $('#setup');
const shell = $('#shell');
const footer = $('#footer');
const viewport = $('#viewport');

// ---------- TMDB helpers ----------
function tmdbUrl(path, params = {}) {
  params.api_key = CONFIG.TMDB_KEY;
  params.language = params.language || 'fr-FR';
  const qs = new URLSearchParams(params).toString();
  return `${CONFIG.TMDB_BASE}${path}?${qs}`;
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

function mediaTypeLabel(kind) {
  return kind === 'tv' ? 'Série' : 'Film';
}

function yearOf(item) {
  const d = item.release_date || item.first_air_date || '';
  return d.slice(0, 4) || '';
}

function titleOf(item) {
  return item.title || item.name || '';
}

// ---------- Rendering ----------
function cardHTML(item, kind, { showBadge = true } = {}) {
  const kindLabel = kind === 'tv' ? 'SÉRIE' : 'FILM';
  const yr = yearOf(item);
  const vote = item.vote_average ? item.vote_average.toFixed(1) : '–';
  const poster = image(item.poster_path);
  const badge = showBadge ? `<span class="badge">${kindLabel}</span>` : '';
  return `
    <article class="row-card" tabindex="0" role="button" data-id="${item.id}" data-kind="${kind}">
      ${badge}
      <img src="${poster}" alt="${titleOf(item)}" loading="lazy" />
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
  return `
    <article class="grid-card" tabindex="0" role="button" data-id="${item.id}" data-kind="${kind}">
      <img src="${poster}" alt="${titleOf(item)}" loading="lazy" />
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

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s == null ? '' : String(s);
  return div.innerHTML;
}

function skeletonRow() {
  return Array.from({ length: 8 }).map(() => `
    <div class="row-card" style="pointer-events:none;opacity:0.55;border:none;background:var(--panel);">
      <div class="skeleton"></div>
    </div>
  `).join('');
}

function skeletonGrid(n = 6) {
  return Array.from({ length: n }).map(() => `
    <article class="grid-card" style="pointer-events:none;opacity:0.55;">
      <div class="skeleton" style="height:260px;"></div>
    </article>
  `).join('');
}

// ---------- Section rendering ----------
async function loadHome() {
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
      fetchTMDB('/discover/movie', { with_genres: 16, page: 1 }), // animation
    ]);

    const render = (el, items, kind) => {
      el.innerHTML = items.slice(0, 10).map((it) => cardHTML(it, kind)).join('');
    };
    render(rowsEl.trending, trending.results, 'movie');
    render(rowsEl.popularMovies, popMovies.results, 'movie');
    render(rowsEl.popularTv, popTv.results, 'tv');
    render(rowsEl.anime, animeMovies.results, 'movie');
  } catch (e) {
    console.error(e);
    Object.values(rowsEl).forEach((el) => (el.innerHTML = '<div class="empty">Impossible de charger le catalogue.</div>'));
  }

  attachRowFocus();
}

async function loadCatalog(kind, page = 1, query = '') {
  const grid = $('#catalog-grid');
  const titleEl = $('#catalog-title');
  const pager = $('#catalog-pager');
  grid.innerHTML = skeletonGrid();
  pager.innerHTML = '';

  try {
    let data;
    if (query) {
      data = await fetchTMDB('/search/multi', { query, page, include_adult: false });
      titleEl.textContent = `Résultats pour "${escapeHtml(query)}"`;
    } else {
      data = await fetchTMDB(kind === 'tv' ? '/tv/popular' : '/movie/popular', { page });
      titleEl.textContent = kind === 'tv' ? 'Séries populaires' : 'Films populaires';
    }

    const items = data.results.filter((it) => it.media_type === 'movie' || it.media_type === 'tv' || !query)
      .map((it) => ({ ...it, media_type: it.media_type || kind }));
    // if search multi, force kind from media_type
    const mapped = items.map((it) => ({ ...it, kind: it.media_type || kind }));

    grid.innerHTML = mapped.map((it) => gridCardHTML(it, it.kind)).join('');

    if (data.total_pages > 1) {
      const prev = page > 1 ? `<button class="btn" id="pg-prev" data-page="${page - 1}">&#x25c4; Précédent</button>` : '';
      const next = page < data.total_pages ? `<button class="btn" id="pg-next" data-page="${page + 1}">Suivant &#x25ba;</button>` : '';
      pager.innerHTML = prev + next;
    }
    state.catalogPage = page;
  } catch (e) {
    console.error(e);
    grid.innerHTML = '<div class="empty">Impossible de charger le catalogue.</div>';
  }

  attachGridFocus();
}

async function loadDetail(id, kind) {
  try {
    const [detail, videos] = await Promise.all([
      fetchTMDB(kind === 'tv' ? `/tv/${id}` : `/movie/${id}`),
      fetchTMDB(kind === 'tv' ? `/tv/${id}/videos` : `/movie/${id}/videos`),
    ]);

    state.detail = { ...detail, kind };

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

    // Find official trailer
    const trailer = (videos.results || []).find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    const playBtn = $('#btn-play');
    if (trailer) {
      playBtn.textContent = '&#x25b6; Voir la bande-annonce';
      playBtn.onclick = () => {
        window.open(`https://www.youtube.com/watch?v=${trailer.key}`, '_blank');
      };
    } else {
      playBtn.textContent = '&#x25b6; Regarder sur Wanoflix';
      playBtn.onclick = () => {
        const q = encodeURIComponent(titleOf(detail));
        window.open(`${CONFIG.SITE_URL}/recherche?q=${q}`, '_blank');
      };
    }

    showSection('detail');
  } catch (e) {
    console.error(e);
    alert('Impossible de charger les détails.');
  }
}

function showSection(id) {
  $$('.screen').forEach((s) => s.classList.add('hidden'));
  $(`#${id}`).classList.remove('hidden');
  state.section = id;
  if (id === 'home') shell.classList.remove('hidden');
  else shell.classList.add('hidden');
  if (id === 'detail') footer.classList.add('hidden');
  else footer.classList.remove('hidden');
  window.scrollTo(0, 0);
  restoreFocus();
}

// ---------- Focus management (TV remote) ----------
const focusables = []; // { el, section, kind }

function registerFocus(el, section, kind) {
  focusables.push({ el, section, kind });
  el.addEventListener('keydown', onCardKey);
}

function clearFocus() {
  focusables.forEach((f) => f.el.classList.remove('tv-focus'));
  focusables.length = 0;
}

function setFocus(el) {
  clearFocus();
  if (!el) return;
  el.classList.add('tv-focus');
  el.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
}

function onCardKey(e) {
  if (e.key === 'Enter' || e.key === ' ' || e.key === 'OK') {
    e.preventDefault();
    const id = e.currentTarget.dataset.id;
    const kind = e.currentTarget.dataset.kind;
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
    moveFocus(e.key);
  }
}

function moveFocus(dir) {
  const current = focusables.find((f) => f.el.classList.contains('tv-focus'));
  if (!current) {
    const first = focusables[0];
    if (first) setFocus(first.el);
    return;
  }
  const idx = focusables.indexOf(current);
  let next = null;

  if (dir === 'ArrowRight') next = focusables[idx + 1];
  if (dir === 'ArrowLeft') next = focusables[idx - 1];
  if (dir === 'ArrowDown') next = focusables[Math.min(idx + 1, focusables.length - 1)];
  if (dir === 'ArrowUp') next = focusables[Math.max(idx - 1, 0)];

  // Wrap horizontally within same logical row is handled by flat list; acceptable for TV.
  if (!next) {
    if (dir === 'ArrowRight' || dir === 'ArrowDown') next = focusables[0];
    if (dir === 'ArrowLeft' || dir === 'ArrowUp') next = focusables[focusables.length - 1];
  }
  if (next) setFocus(next.el);
}

function attachRowFocus() {
  $$('#viewport .row-card').forEach((el) => registerFocus(el, 'home', el.dataset.kind));
}

function attachGridFocus() {
  $$('#viewport .grid-card').forEach((el) => registerFocus(el, state.section, el.dataset.kind));
}

function restoreFocus() {
  // re-register after render
  if (state.section === 'home') attachRowFocus();
  else if (state.section === 'catalog' || state.section === 'search') attachGridFocus();
}

// ---------- Router / nav ----------
function renderNav() {
  $$('.nav-item').forEach((a) => {
    a.classList.toggle('active', a.dataset.section === state.section);
  });
}

function navigate(hash) {
  const h = (hash || location.hash).replace('#', '');
  const [route, id, kind] = h.split('/');

  shell.classList.remove('hidden');
  footer.classList.remove('hidden');

  if (!h || h === 'home') { showSection('home'); renderNav(); return; }
  if (h === 'films') { state.catalogKind = 'movie'; state.catalogQuery = ''; showSection('catalog'); loadCatalog('movie', 1); renderNav(); return; }
  if (h === 'series') { state.catalogKind = 'tv'; state.catalogQuery = ''; showSection('catalog'); loadCatalog('tv', 1); renderNav(); return; }
  if (h === 'anime') { state.catalogKind = 'movie'; state.catalogQuery = ''; showSection('catalog'); loadCatalog('movie', 1); renderNav(); return; } // anime row uses animation genre on home; here fall back to popular movies
  if (h === 'search') { showSection('search'); $('#search-input').focus(); renderNav(); return; }
  if (route === 'detail' && id) { loadDetail(id, kind || 'movie'); return; }

  showSection('home'); renderNav();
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

  window.addEventListener('hashchange', () => navigate(location.hash));
  navigate(location.hash || '#home');

  // Search
  $('#btn-search').onclick = () => {
    const q = $('#search-input').value.trim();
    if (!q) return;
    state.section = 'search';
    showSection('search');
    loadCatalog('movie', 1, q);
  };
  $('#search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); $('#btn-search').click(); }
  });

  $('#btn-detail-back').onclick = () => showSection('home');
  $('#btn-home').onclick = () => { location.hash = '#home'; };
}

init();
