/* CINOVA — unified movie and TV watchlist */

const TMDB_API_KEY = '2acaed747f1435a683c6ba2f74fb0ca1';
const SUPABASE_URL = 'https://krberzosbhhcgxhhuggg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_fmHUWTFYvtIH5715Xq3Ljg_FAVCIc2A';

const db = window.supabase?.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) || null;
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w500';
const TMDB_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

const $ = id => document.getElementById(id);

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[c]));

let movies = [];
let shows = [];
let user = null;
let selected = null;
let kind = 'movie';
let seasons = [];
let saved = new Set();
let genre = 'All';
let mode = 'signin';
let timer;
let searchTimer;
let searchRequest = 0;
let moviePage = 1;
let loadingMore = false;
let tmdbGenres = {};

function toast(message) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function tmdbReady() {
  return !!TMDB_API_KEY &&
    TMDB_API_KEY !== 'PASTE_YOUR_TMDB_V3_KEY_HERE';
}

async function tmdb(path, params = {}) {
  if (!tmdbReady()) throw new Error('Add your TMDB API key.');
  const url = new URL(TMDB_BASE + path);
  url.search = new URLSearchParams({
    api_key: TMDB_API_KEY,
    language: 'en-US',
    ...params
  });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`TMDB error (${response.status}).`);
  return response.json();
}

function mapTMDB(item) {
  const date = item.release_date || '';
  return {
    id: `tmdb-${item.id}`,
    tmdb_id: item.id,
    title: item.title || item.original_title || 'Untitled',
    description: item.overview || 'No description available.',
    year: date ? date.slice(0, 4) : '—',
    genre: (item.genre_ids || []).map(id => tmdbGenres[id]).filter(Boolean)[0] || 'Movie',
    rating: item.vote_average ? Number(item.vote_average).toFixed(1) : '',
    poster_url: item.poster_path ? TMDB_IMAGE + item.poster_path : '',
    backdrop_url: item.backdrop_path ? TMDB_BACKDROP + item.backdrop_path : '',
    video_url: null,
    source: 'tmdb'
  };
}

function isTMDB(item) {
  return String(item?.id || '').startsWith('tmdb-');
}

function poster(item) {
  const image = item.poster_url || item.backdrop_url;

  if (image) {
    return `background-image:linear-gradient(0deg,#000b,transparent 65%),url("${String(image).replace(/"/g,'%22')}");background-size:cover;background-position:center;`;
  }

  return `background:${item.art || 'linear-gradient(145deg,#49383b,#202329)'}`;
}
  return `background:${item.art || 'linear-gradient(145deg,#49383b,#202329)'}`;
}

function card(item, type = 'movie') {
  const title = item.title || item.name || 'Untitled';
  return `
    <article class="movie-card" data-id="${esc(item.id)}" data-kind="${type}">
      <div class="movie-poster">
        <div class="poster-art" style="${poster(item)}">
          <span class="poster-symbol">${esc(item.symbol || title[0])}</span>
          <span class="poster-title">${esc(title)}</span>
        </div>
        <span class="poster-tag">${esc(item.genre || type.toUpperCase())}</span>
        <div class="poster-hover"><span>▶</span></div>
      </div>
      <div class="movie-info">
        <h3>${esc(title)}</h3>
        <div class="movie-sub">
          <span>${esc(item.year || '—')} · ${esc(item.genre || type)}</span>
          <span>${item.rating ? '✦ ' + esc(item.rating) : ''}</span>
        </div>
      </div>
    </article>`;
}

function bind(root) {
  if (!root) return;
  root.querySelectorAll('[data-id]').forEach(el => {
    el.onclick = () => el.dataset.kind === 'movie'
      ? openMovie(el.dataset.id)
      : openShow(el.dataset.id);
  });
}

function renderMovies() {
  const grid = $('movie-grid');
  if (!grid) return;

  const query = $('search-input')?.value.toLowerCase().trim() || '';
  const results = movies.filter(m =>
    (genre === 'All' || m.genre === genre) &&
    (!query || [m.title,m.genre,m.description,m.director]
      .join(' ').toLowerCase().includes(query))
  );

  grid.innerHTML = results.map(m => card(m)).join('');
  if ($('results-count')) $('results-count').textContent = results.length + ' FILMS';
  $('empty-state')?.classList.toggle('hidden', !!results.length);
  bind(grid);
}

function renderShows() {
  const query = $('search-input')?.value.toLowerCase().trim() || '';
  const results = shows.filter(s =>
    !query || [s.title,s.name,s.genre,s.category,s.description]
      .join(' ').toLowerCase().includes(query)
  );

  const anime = results.filter(s =>
    /anime|animation/i.test((s.genre || '') + ' ' + (s.category || ''))
  );
  const series = results.filter(s => !anime.includes(s));

  if ($('series-grid')) $('series-grid').innerHTML = series.map(s => card(s,'show')).join('');
  if ($('anime-grid')) $('anime-grid').innerHTML = anime.map(s => card(s,'show')).join('');

  $('series-empty')?.classList.toggle('hidden', !!series.length);
  $('anime-empty')?.classList.toggle('hidden', !!anime.length);

  bind($('series-grid'));
  bind($('anime-grid'));
}

function savedKey(type, id) {
  return `${type}:${id}`;
}

function getSavedItem(type, id) {
  if (type === 'movie') {
    return movies.find(m => String(m.id) === String(id) && !isTMDB(m));
  }
  return shows.find(s => String(s.id) === String(id));
}

function renderSaved() {
  const grid = $('watchlist-grid');
  if (!grid) return;

  if (!user) {
    grid.innerHTML = '<div class="signed-out-note">Sign in to keep your favourite films and shows in one place.</div>';
    return;
  }

  const items = [...saved].map(key => {
    const [type, ...parts] = key.split(':');
    return { type, id: parts.join(':') };
  }).map(x => ({
    ...x,
    item: getSavedItem(x.type, x.id)
  })).filter(x => x.item);

  grid.innerHTML = items.length
    ? items.map(x => card(x.item, x.type === 'movie' ? 'movie' : 'show')).join('')
    : '<div class="signed-out-note">Your list is ready for its first title.</div>';

  bind(grid);
}

async function loadGenres() {
  try {
    const data = await tmdb('/genre/movie/list');
    tmdbGenres = {};
    (data.genres || []).forEach(g => tmdbGenres[g.id] = g.name);
  } catch (e) {
    console.error('TMDB genres:', e);
  }
}

async function loadMovies(page = 1, append = false) {
  if (!tmdbReady()) {
    toast('Add your TMDB API key first.');
    return;
  }
  if (loadingMore) return;
  loadingMore = true;

  try {
    if (!Object.keys(tmdbGenres).length) await loadGenres();

    const data = await tmdb('/discover/movie', {
      include_adult: 'false',
      include_video: 'false',
      sort_by: 'popularity.desc',
      page: String(page)
    });

    const results = (data.results || []).map(mapTMDB);

    if (append) {
      const ids = new Set(movies.map(m => m.id));
      movies = [...movies, ...results.filter(m => !ids.has(m.id))];
    } else {
      movies = [...movies.filter(m => !isTMDB(m)), ...results];
    }

    moviePage = page;
    renderMovies();

    if (!append && results.length && $('hero-title')) {
      const featured = results[0];
      $('hero-title').innerHTML = esc(featured.title) + '<br><em>Now showing.</em>';
      if ($('hero-description')) $('hero-description').textContent = featured.description;
      const backdrop = $('hero')?.querySelector('.hero-backdrop');
      if (backdrop && featured.backdrop_url) {
        backdrop.style.backgroundImage = `url("${featured.backdrop_url}")`;
      }
    }
  } catch (e) {
    console.error('Movie catalogue:', e);
    toast(e.message || 'Could not load movies.');
  } finally {
    loadingMore = false;
  }
}

async function searchMovies(query) {
  const request = ++searchRequest;

  if (!query.trim()) {
    moviePage = 1;
    await loadMovies(1);
    return;
  }

  try {
    const data = await tmdb('/search/movie', {
      query: query.trim(),
      include_adult: 'false',
      page: '1'
    });

    if (request !== searchRequest) return;

    movies = [
      ...movies.filter(m => !isTMDB(m)),
      ...(data.results || []).map(mapTMDB)
    ];
    renderMovies();
  } catch (e) {
    console.error('Movie search:', e);
    toast('Movie search failed. Try again.');
  }
}

async function loadDatabaseMovies() {
  if (!db) return;
  try {
    const { data, error } = await db.from('movies')
      .select('*')
      .eq('published', true)
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;

    const rows = data || [];
    movies = [...rows, ...movies.filter(isTMDB)];
    renderMovies();

    const featured = rows.find(m => m.featured);
    if (featured && $('hero-title')) {
      $('hero-title').innerHTML = esc(featured.title) + '<br><em>Now showing.</em>';
      $('hero-description').textContent = featured.description || '';
      $('hero-explore').onclick = () => openMovie(featured.id);
    }
  } catch (e) {
    console.error('Supabase movies:', e);
    toast('Your Supabase movie catalogue could not load.');
  }
}

async function loadShows() {
  if (!db) return;
  try {
    const { data, error } = await db.from('tv_shows')
      .select('*')
      .eq('published', true)
      .order('created_at', { ascending: false });

    if (error) throw error;
    shows = data || [];
    renderShows();
  } catch (e) {
    console.error('Series catalogue:', e);
    toast('Series catalogue could not load. Check your TV tables and RLS.');
  }
}

function showDetail(item, type) {
  selected = item;
  kind = type;

  $('detail-title').textContent = item.title || item.name || '';
  $('detail-description').textContent = item.description || 'Explore this CINOVA title.';
  $('detail-kicker').textContent = item.tagline || 'CINOVA COLLECTION';

  $('detail-meta').innerHTML = [item.year,item.genre,item.rating ? '✦ ' + item.rating : null]
    .filter(Boolean)
    .map(v => '<span>' + esc(v) + '</span>')
    .join('<span>·</span>');

  const image = item.backdrop_url || item.poster_url;
  $('detail-art').style.background = image
    ? `url("${String(image).replace(/"/g,'%22')}") center/cover`
    : item.art || 'linear-gradient(145deg,#55312f,#16191d)';

  $('detail-modal').classList.remove('hidden');
}

function updateSaveButton() {
  const button = $('save-button');
  if (!button || !selected) return;

  const key = savedKey(kind === 'movie' ? 'movie' : 'series', selected.id);
  button.textContent = saved.has(key) ? '✓ In My List' : '＋ My List';
  button.disabled = isTMDB(selected);
  button.title = isTMDB(selected)
    ? 'Only CINOVA database titles can currently be saved.'
    : '';
}

function openMovie(id) {
  const item = movies.find(m => String(m.id) === String(id));
  if (!item) return;

  showDetail(item, 'movie');
  $('episode-picker').classList.add('hidden');
  $('save-button').classList.remove('hidden');
  $('play-button').classList.remove('hidden');

  updateSaveButton();

  $('play-button').disabled = !item.video_url;
  $('play-button').textContent = item.video_url ? 'Watch film ▶' : 'Not available yet';

  $('license-note').textContent = item.video_url
    ? 'Authorized playback supplied by the rights holder.'
    : isTMDB(item)
      ? 'TMDB provides movie information only. No streaming video is included.'
      : 'A licensed video URL must be added before playback is available.';
}

async function openShow(id) {
  const item = shows.find(s => String(s.id) === String(id));
  if (!item) return;

  showDetail(item, 'show');
  $('save-button').classList.remove('hidden');
  $('play-button').classList.add('hidden');
  $('episode-picker').classList.remove('hidden');

  updateSaveButton();
  $('license-note').textContent = 'Choose a season and episode.';
  await loadSeasons(item.id);
}

async function loadSeasons(id) {
  const box = $('episode-list');
  const select = $('season-select');
  if (!box || !select || !db) return;

  box.innerHTML = '<p class="signed-out-note">Loading seasons…</p>';

  try {
    const { data, error } = await db.from('tv_seasons')
      .select('*').eq('show_id', id).order('season_number');

    if (error) throw error;
    seasons = data || [];

    if (!seasons.length) {
      box.innerHTML = '<p class="signed-out-note">No seasons have been published yet.</p>';
      return;
    }

    select.innerHTML = seasons.map((s,i) =>
      `<option value="${esc(s.id)}">Season ${esc(s.season_number ?? i+1)}</option>`
    ).join('');

    select.onchange = () => loadEpisodes(select.value);
    await loadEpisodes(select.value);
  } catch (e) {
    console.error(e);
    box.innerHTML = '<p class="signed-out-note">Could not load seasons. Check your TV tables and RLS.</p>';
  }
}

async function loadEpisodes(id) {
  const box = $('episode-list');
  if (!box || !db) return;
  box.innerHTML = '';

  try {
    const { data, error } = await db.from('tv_episodes')
      .select('*')
      .eq('season_id', id)
      .eq('published', true)
      .order('episode_number');

    if (error) throw error;

    const episodes = data || [];
    if (!episodes.length) {
      box.innerHTML = '<p class="signed-out-note">No episodes in this season yet.</p>';
      return;
    }

    box.innerHTML = episodes.map((ep,i) => `
      <button class="episode-row" data-ep="${esc(ep.id)}">
        <span class="episode-number">${String(ep.episode_number ?? i+1).padStart(2,'0')}</span>
        <span class="episode-copy">
          <b>${esc(ep.title || 'Episode ' + (i+1))}</b>
          <small>${esc(ep.description || '')}</small>
        </span>
        <span class="episode-play">${ep.video_url ? '▶' : '+'}</span>
      </button>
    `).join('');

    box.querySelectorAll('[data-ep]').forEach(button => {
      button.onclick = () => {
        const ep = episodes.find(x => String(x.id) === button.dataset.ep);
        play(ep, `${selected.title || selected.name} · ${ep.title}`);
      };
    });
  } catch (e) {
    console.error(e);
    box.innerHTML = '<p class="signed-out-note">Could not load episodes. Check your TV tables and RLS.</p>';
  }
}

function play(item, caption) {
  if (!item?.video_url) {
    toast('No authorized video has been added for this title.');
    return;
  }

  const video = $('film-player');
  video.src = item.video_url;
  $('player-caption').textContent = 'CINOVA · ' + caption;
  $('detail-modal').classList.add('hidden');
  $('player-modal').classList.remove('hidden');
  video.play().catch(() => toast('Press play to start.'));
}

/* UPDATED WATCHLIST FUNCTIONS */

async function loadSaved() {
  if (!user || !db) {
    saved.clear();
    renderSaved();
    return;
  }

  const { data, error } = await db.from('watchlist')
    .select('content_type,content_id')
    .eq('user_id', user.id);

  if (error) {
    console.error('Watchlist:', error);
    toast('Could not load My List: ' + error.message);
    renderSaved();
    return;
  }

  saved = new Set((data || []).map(row =>
    savedKey(row.content_type, row.content_id)
  ));

  renderSaved();
  if (selected) updateSaveButton();
}

async function toggleSave() {
  if (!selected) return;

  if (isTMDB(selected)) {
    toast('Only titles added to your CINOVA database can be saved right now.');
    return;
  }

  if (!user) {
    $('detail-modal').classList.add('hidden');
    openAuth('signin');
    return;
  }

  const type = kind === 'movie' ? 'movie' : 'series';
  const id = selected.id;
  const key = savedKey(type, id);
  const exists = saved.has(key);

  const result = exists
    ? await db.from('watchlist').delete()
        .eq('user_id', user.id)
        .eq('content_type', type)
        .eq('content_id', id)
    : await db.from('watchlist').insert({
        user_id: user.id,
        content_type: type,
        content_id: id
      });

  if (result.error) {
    toast(result.error.message);
    return;
  }

  if (exists) saved.delete(key);
  else saved.add(key);

  updateSaveButton();
  renderSaved();
  toast(exists ? 'Removed from My List.' : 'Added to My List.');
}

function openAuth(value = 'signin') {
  mode = value;
  $('auth-modal').classList.remove('hidden');
  $('auth-form').classList.toggle('hidden', !!user);
  $('signout-button').classList.toggle('hidden', !user);

  $('auth-title').innerHTML = user
    ? 'You are <em>signed in.</em>'
    : value === 'signup'
      ? 'Join the <em>story.</em>'
      : 'Welcome <em>back.</em>';

  $('auth-subtitle').textContent = user
    ? user.email
    : 'Sign in to pick up where you left off.';

  $('auth-switch').innerHTML = value === 'signup'
    ? 'Already have an account? <button id="switch-auth">Sign in</button>'
    : 'New to CINOVA? <button id="switch-auth">Create an account</button>';

  const button = $('switch-auth');
  if (button) button.onclick = () =>
    openAuth(mode === 'signup' ? 'signin' : 'signup');
}

function setUser(value) {
  user = value;

  if ($('account-label')) {
    $('account-label').textContent = value
      ? value.email?.split('@')[0] || 'Account'
      : 'Sign in';
  }

  if ($('avatar')) {
    $('avatar').textContent = value
      ? value.email?.[0].toUpperCase() || 'U'
      : 'G';
  }

  if (!value) saved.clear();
  renderSaved();
}

async function authSubmit(event) {
  event.preventDefault();

  if (!db) {
    $('auth-message').textContent = 'Supabase is not connected.';
    return;
  }

  const email = $('auth-email').value.trim();
  const password = $('auth-password').value;

  const result = mode === 'signup'
    ? await db.auth.signUp({ email, password })
    : await db.auth.signInWithPassword({ email, password });

  if (result.error) {
    $('auth-message').textContent = result.error.message;
    return;
  }

  if (mode === 'signup' && !result.data.session) {
    $('auth-message').textContent = 'Check your email to confirm your account.';
    return;
  }

  setUser(result.data.user);
  await loadSaved();
  $('auth-modal').classList.add('hidden');
}

function close(id) {
  $(id)?.classList.add('hidden');

  if (id === 'player-modal') {
    const video = $('film-player');
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

function setupSearch() {
  const input = $('search-input');
  if (!input) return;

  input.oninput = () => {
    renderShows();
    clearTimeout(searchTimer);

    const q = input.value.trim();

    if (!q) {
      searchMovies('');
      renderMovies();
      return;
    }

    searchTimer = setTimeout(() => searchMovies(q), 450);
  };
}

function init() {
  if ($('year')) $('year').textContent = new Date().getFullYear();

  renderMovies();
  renderShows();
  setupSearch();

  if ($('genre-filters')) {
    $('genre-filters').onclick = event => {
      const button = event.target.closest('[data-genre]');
      if (!button) return;

      genre = button.dataset.genre;
      document.querySelectorAll('.filter-chip').forEach(el =>
        el.classList.toggle('selected', el === button)
      );
      renderMovies();
    };
  }

  if ($('clear-filters')) {
    $('clear-filters').onclick = () => {
      $('search-input').value = '';
      genre = 'All';

      document.querySelectorAll('.filter-chip').forEach(el =>
        el.classList.toggle('selected', el.dataset.genre === 'All')
      );

      renderMovies();
      renderShows();
      searchMovies('');
    };
  }

  if ($('view-all')) {
    $('view-all').onclick = () => {
      genre = 'All';
      $('search-input').value = '';
      renderMovies();
      searchMovies('');
    };
  }

  if ($('search-toggle')) {
    $('search-toggle').onclick = () => {
      $('search-wrap').scrollIntoView({ behavior: 'smooth' });
      $('search-input').focus();
    };
  }

  if ($('hero-explore')) {
    $('hero-explore').onclick = () =>
      $('movies-section').scrollIntoView({ behavior: 'smooth' });
  }

  if ($('hero-info')) {
    $('hero-info').onclick = () =>
      toast('CINOVA plays only content you have permission to stream.');
  }

  if ($('auth-open')) $('auth-open').onclick = () => openAuth();
  if ($('band-signup')) $('band-signup').onclick = () => openAuth('signup');
  if ($('save-button')) $('save-button').onclick = toggleSave;

  if ($('play-button')) {
    $('play-button').onclick = () =>
      play(selected, selected?.title || 'CINOVA');
  }

  if ($('auth-form')) $('auth-form').onsubmit = authSubmit;

  if ($('signout-button')) {
    $('signout-button').onclick = async () => {
      await db.auth.signOut();
      setUser(null);
      $('auth-modal').classList.add('hidden');
    };
  }

  document.querySelectorAll('[data-close]').forEach(button => {
    button.onclick = () => close(button.dataset.close);
  });

  document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.onclick = event => {
      if (event.target === modal) close(modal.id);
    };
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not(.hidden)')
        .forEach(modal => close(modal.id));
    }
  });

  if (db) {
    db.auth.getSession().then(async ({ data }) => {
      setUser(data.session?.user || null);
      await loadSaved();
    });

    db.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
      loadSaved();
    });
  }

  if (tmdbReady()) {
    loadMovies(1);
    loadDatabaseMovies();
  } else {
    toast('Add your TMDB API key to activate the catalogue.');
  }

  loadShows();
}

document.addEventListener('DOMContentLoaded', init);
