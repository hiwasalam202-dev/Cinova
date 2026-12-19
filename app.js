
const TMDB_API_KEY = '2acaed747f1435a683c6ba2f74fb0ca1';

const SUPABASE_URL = 'https://krberzosbhhcgxhhuggg.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_fmHUWTFYvtIH5715Xq3Ljg_FAVCIc2A';

const db = window.supabase?.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) || null;

const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w500';
const TMDB_BACKDROP = 'https://image.tmdb.org/t/p/w1280';

const $ = id => document.getElementById(id);

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]));

const demo = [];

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
let currentSearch = '';
let tmdbGenres = {};
let loadingMore = false;

function toast(message) {
  const el = $('toast');
  if (!el) return;

  el.textContent = message;
  el.classList.add('show');

  clearTimeout(timer);
  timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function tmdbReady() {
  return TMDB_API_KEY &&
    TMDB_API_KEY !== 'PASTE_YOUR_TMDB_V3_KEY_HERE';
}

async function tmdb(path, params = {}) {
  if (!tmdbReady()) {
    throw new Error('Add your TMDB API key at the top of app.js.');
  }

  const url = new URL(TMDB_BASE + path);

  url.search = new URLSearchParams({
    api_key: TMDB_API_KEY,
    language: 'en-US',
    ...params
  });

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`TMDB request failed (${response.status}).`);
  }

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
    genre: (item.genre_ids || [])
      .map(id => tmdbGenres[id])
      .filter(Boolean)[0] || 'Movie',
    rating: item.vote_average
      ? Number(item.vote_average).toFixed(1)
      : '',
    poster_url: item.poster_path
      ? TMDB_IMAGE + item.poster_path
      : '',
    backdrop_url: item.backdrop_path
      ? TMDB_BACKDROP + item.backdrop_path
      : '',
    tagline: '',
    video_url: null,
    source: 'tmdb'
  };
}

function isTMDB(item) {
  return String(item?.id || '').startsWith('tmdb-');
}

function poster(movie) {
  if (movie.poster_url) {
    return `
      background-image:
        linear-gradient(0deg,#000b,transparent 65%),
        url("${String(movie.poster_url).replace(/"/g, '%22')}");
      background-size:cover;
      background-position:center;
    `;
  }

  return `background:${movie.art || 'linear-gradient(145deg,#49383b,#202329)'}`;
}

function card(movie, type = 'movie') {
  const title = movie.title || movie.name || 'Untitled';

  return `
    <article class="movie-card"
      data-id="${esc(movie.id)}"
      data-kind="${type}">

      <div class="movie-poster">
        <div class="poster-art" style="${poster(movie)}">
          <span class="poster-symbol">${esc(movie.symbol || title[0])}</span>
          <span class="poster-title">${esc(title)}</span>
        </div>

        <span class="poster-tag">${esc(movie.genre || type.toUpperCase())}</span>

        <div class="poster-hover">
          <span>▶</span>
        </div>
      </div>

      <div class="movie-info">
        <h3>${esc(title)}</h3>

        <div class="movie-sub">
          <span>${esc(movie.year || '—')} · ${esc(movie.genre || type)}</span>
          <span>${movie.rating ? '✦ ' + esc(movie.rating) : ''}</span>
        </div>
      </div>
    </article>
  `;
}

function bind(root) {
  if (!root) return;

  root.querySelectorAll('[data-id]').forEach(element => {
    element.onclick = () => {
      if (element.dataset.kind === 'movie') {
        openMovie(element.dataset.id);
      } else {
        openShow(element.dataset.id);
      }
    };
  });
}

function renderMovies() {
  const grid = $('movie-grid');
  if (!grid) return;

  const query = $('search-input')?.value.toLowerCase().trim() || '';

  const results = movies.filter(movie => {
    const matchesGenre = genre === 'All' || movie.genre === genre;

    const matchesSearch = !query ||
      [
        movie.title,
        movie.genre,
        movie.description,
        movie.director
      ].join(' ').toLowerCase().includes(query);

    return matchesGenre && matchesSearch;
  });

  grid.innerHTML = results.map(movie => card(movie)).join('');

  if ($('results-count')) {
    $('results-count').textContent = results.length + ' FILMS';
  }

  $('empty-state')?.classList.toggle('hidden', !!results.length);

  bind(grid);
}

function renderShows() {
  const query = $('search-input')?.value.toLowerCase().trim() || '';

  const results = shows.filter(show =>
    !query ||
    [
      show.title,
      show.name,
      show.genre,
      show.description
    ].join(' ').toLowerCase().includes(query)
  );

  const anime = results.filter(show =>
    /anime|animation/i.test((show.genre || '') + ' ' + (show.category || ''))
  );

  const series = results.filter(show => !anime.includes(show));

  $('series-grid').innerHTML = series.map(show => card(show, 'show')).join('');
  $('anime-grid').innerHTML = anime.map(show => card(show, 'show')).join('');

  $('series-empty')?.classList.toggle('hidden', !!series.length);
  $('anime-empty')?.classList.toggle('hidden', !!anime.length);

  bind($('series-grid'));
  bind($('anime-grid'));
}

function renderSaved() {
  const results = movies.filter(movie =>
    !isTMDB(movie) && saved.has(movie.id)
  );

  $('watchlist-grid').innerHTML = user
    ? results.length
      ? results.map(movie => card(movie)).join('')
      : '<div class="signed-out-note">Your list is ready for its first film.</div>'
    : '<div class="signed-out-note">Sign in to keep your favourite films in one place.</div>';

  bind($('watchlist-grid'));
}

async function loadGenres() {
  try {
    const data = await tmdb('/genre/movie/list');

    tmdbGenres = {};

    (data.genres || []).forEach(item => {
      tmdbGenres[item.id] = item.name;
    });
  } catch (error) {
    console.error('TMDB genres:', error);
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
    if (!Object.keys(tmdbGenres).length) {
      await loadGenres();
    }

    const data = await tmdb('/discover/movie', {
      include_adult: 'false',
      include_video: 'false',
      sort_by: 'popularity.desc',
      page: String(page)
    });

    const results = (data.results || []).map(mapTMDB);

    if (append) {
      const existing = new Set(movies.map(movie => movie.id));
      movies = [
        ...movies,
        ...results.filter(movie => !existing.has(movie.id))
      ];
    } else {
      const databaseMovies = movies.filter(movie => !isTMDB(movie));
      movies = [...databaseMovies, ...results];
    }

    moviePage = page;
    renderMovies();

    if (!append && results.length && $('hero-title')) {
      const featured = results[0];

      $('hero-title').innerHTML =
        esc(featured.title) + '<br><em>Now showing.</em>';

      $('hero-description').textContent = featured.description;

      const hero = $('hero');

      if (hero && featured.backdrop_url) {
        const backdrop = hero.querySelector('.hero-backdrop');

        if (backdrop) {
          backdrop.style.backgroundImage =
            `url("${featured.backdrop_url}")`;
        }
      }
    }
  } catch (error) {
    console.error('Movie catalogue:', error);
    toast(error.message || 'Could not load movies.');
  } finally {
    loadingMore = false;
  }
}

async function searchMovies(query) {
  const request = ++searchRequest;

  if (!query.trim()) {
    currentSearch = '';
    moviePage = 1;
    await loadMovies(1);
    return;
  }

  currentSearch = query.trim();

  try {
    const data = await tmdb('/search/movie', {
      query: currentSearch,
      include_adult: 'false',
      page: '1'
    });

    if (request !== searchRequest) return;

    const results = (data.results || []).map(mapTMDB);

    const databaseMovies = movies.filter(movie =>
      !isTMDB(movie)
    );

    movies = [...databaseMovies, ...results];

    renderMovies();
  } catch (error) {
    console.error('Movie search:', error);
    toast('Movie search failed. Try again.');
  }
}

async function loadDatabaseMovies() {
  if (!db) return;

  try {
    const { data, error } = await db
      .from('movies')
      .select('*')
      .eq('published', true)
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) throw error;

    const databaseMovies = data || [];

    movies = [
      ...databaseMovies,
      ...movies.filter(movie => isTMDB(movie))
    ];

    renderMovies();

    const featured = databaseMovies.find(movie => movie.featured);

    if (featured && $('hero-title')) {
      $('hero-title').innerHTML =
        esc(featured.title) + '<br><em>Now showing.</em>';

      $('hero-description').textContent = featured.description || '';

      $('hero-explore').onclick = () => openMovie(featured.id);
    }
  } catch (error) {
    console.error('Supabase movies:', error);
    toast('Your Supabase movie catalogue could not load.');
  }
}

async function loadShows() {
  if (!db) return;

  try {
    const { data, error } = await db
      .from('tv_shows')
      .select('*')
      .eq('published', true)
      .order('created_at', { ascending: false });

    if (error) throw error;

    shows = data || [];
    renderShows();
  } catch (error) {
    console.error('Series catalogue:', error);
    toast('Series catalogue could not load. Check your TV tables and RLS.');
  }
}

function showDetail(movie, type) {
  selected = movie;
  kind = type;

  $('detail-title').textContent = movie.title || movie.name || '';
  $('detail-description').textContent =
    movie.description || 'Explore this CINOVA title.';

  $('detail-kicker').textContent =
    movie.tagline || 'CINOVA COLLECTION';

  $('detail-meta').innerHTML = [
    movie.year,
    movie.genre,
    movie.rating ? '✦ ' + movie.rating : null
  ].filter(Boolean).map(value =>
    '<span>' + esc(value) + '</span>'
  ).join('<span>·</span>');

  const image = movie.backdrop_url || movie.poster_url;

  $('detail-art').style.background = image
    ? `url("${String(image).replace(/"/g, '%22')}") center/cover`
    : movie.art || 'linear-gradient(145deg,#55312f,#16191d)';

  $('detail-modal').classList.remove('hidden');
}

function openMovie(id) {
  const movie = movies.find(item => String(item.id) === String(id));

  if (!movie) return;

  showDetail(movie, 'movie');

  $('episode-picker').classList.add('hidden');
  $('save-button').classList.remove('hidden');
  $('play-button').classList.remove('hidden');

  const databaseMovie = !isTMDB(movie);

  $('save-button').textContent = saved.has(movie.id)
    ? '✓ In My List'
    : '＋ My List';

  $('save-button').disabled = !databaseMovie;

  $('play-button').disabled = !movie.video_url;

  $('play-button').textContent = movie.video_url
    ? 'Watch film ▶'
    : 'Not available yet';

  $('license-note').textContent = movie.video_url
    ? 'Authorized playback supplied by the rights holder.'
    : databaseMovie
      ? 'A licensed video URL must be added before playback is available.'
      : 'TMDB provides movie information only. No streaming video is included.';
}

async function openShow(id) {
  const show = shows.find(item => String(item.id) === String(id));

  if (!show) return;

  showDetail(show, 'show');

  $('save-button').classList.add('hidden');
  $('play-button').classList.add('hidden');

  $('license-note').textContent = 'Choose a season and episode.';
  $('episode-picker').classList.remove('hidden');

  await loadSeasons(show.id);
}

async function loadSeasons(id) {
  const box = $('episode-list');
  const select = $('season-select');

  box.innerHTML = '<p class="signed-out-note">Loading seasons…</p>';

  try {
    const { data, error } = await db
      .from('tv_seasons')
      .select('*')
      .eq('show_id', id)
      .order('season_number');

    if (error) throw error;

    seasons = data || [];

    if (!seasons.length) {
      box.innerHTML =
        '<p class="signed-out-note">No seasons have been published yet.</p>';
      return;
    }

    select.innerHTML = seasons.map((season, index) => `
      <option value="${esc(season.id)}">
        Season ${esc(season.season_number ?? index + 1)}
      </option>
    `).join('');

    select.onchange = () => loadEpisodes(select.value);

    await loadEpisodes(select.value);
  } catch (error) {
    console.error(error);

    box.innerHTML =
      '<p class="signed-out-note">Could not load seasons. Check your TV tables and RLS.</p>';
  }
}

async function loadEpisodes(id) {
  const box = $('episode-list');
  box.innerHTML = '';

  try {
    const { data, error } = await db
      .from('tv_episodes')
      .select('*')
      .eq('season_id', id)
      .eq('published', true)
      .order('episode_number');

    if (error) throw error;

    const episodes = data || [];

    if (!episodes.length) {
      box.innerHTML =
        '<p class="signed-out-note">No episodes in this season yet.</p>';
      return;
    }

    box.innerHTML = episodes.map((episode, index) => `
      <button class="episode-row" data-ep="${esc(episode.id)}">
        <span class="episode-number">
          ${String(episode.episode_number ?? index + 1).padStart(2, '0')}
        </span>

        <span class="episode-copy">
          <b>${esc(episode.title || 'Episode ' + (index + 1))}</b>
          <small>${esc(episode.description || '')}</small>
        </span>

        <span class="episode-play">
          ${episode.video_url ? '▶' : '+'}
        </span>
      </button>
    `).join('');

    box.querySelectorAll('[data-ep]').forEach(button => {
      button.onclick = () => {
        const episode = episodes.find(item =>
          String(item.id) === button.dataset.ep
        );

        play(
          episode,
          `${selected.title || selected.name} · ${button.querySelector('b').textContent}`
        );
      };
    });
  } catch (error) {
    console.error(error);

    box.innerHTML =
      '<p class="signed-out-note">Could not load episodes. Check your TV tables and RLS.</p>';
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

async function loadSaved() {
  if (!user || !db) {
    renderSaved();
    return;
  }

  const { data, error } = await db
    .from('watchlist')
    .select('movie_id')
    .eq('user_id', user.id);

  if (!error) {
    saved = new Set((data || []).map(item => item.movie_id));
  }

  renderSaved();
}

async function toggleSave() {
  if (!selected || kind !== 'movie') return;

  if (isTMDB(selected)) {
    toast('Only titles added to your CINOVA database can be saved.');
    return;
  }

  if (!user) {
    $('detail-modal').classList.add('hidden');
    openAuth('signin');
    return;
  }

  const id = selected.id;

  if (saved.has(id)) {
    const { error } = await db
      .from('watchlist')
      .delete()
      .eq('user_id', user.id)
      .eq('movie_id', id);

    if (error) {
      toast(error.message);
      return;
    }

    saved.delete(id);
  } else {
    const { error } = await db
      .from('watchlist')
      .insert({
        user_id: user.id,
        movie_id: id
      });

    if (error) {
      toast(error.message);
      return;
    }

    saved.add(id);
  }

  $('save-button').textContent = saved.has(id)
    ? '✓ In My List'
    : '＋ My List';

  renderSaved();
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

  if (button) {
    button.onclick = () =>
      openAuth(mode === 'signup' ? 'signin' : 'signup');
  }
}

function setUser(value) {
  user = value;

  $('account-label').textContent = value
    ? value.email?.split('@')[0] || 'Account'
    : 'Sign in';

  $('avatar').textContent = value
    ? value.email?.[0].toUpperCase() || 'U'
    : 'G';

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
    $('auth-message').textContent =
      'Check your email to confirm your account.';
    return;
  }

  setUser(result.data.user);
  await loadSaved();

  $('auth-modal').classList.add('hidden');
}

async function close(id) {
  $(id).classList.add('hidden');

  if (id === 'player-modal') {
    const video = $('film-player');

    video.pause();
    video.removeAttribute('src');
    video.load();
  }
}

function setupSearch() {
  $('search-input').oninput = () => {
    renderShows();

    clearTimeout(searchTimer);

    const query = $('search-input').value.trim();

    if (!query) {
      searchMovies('');
      return;
    }

    searchTimer = setTimeout(() => {
      searchMovies(query);
    }, 450);
  };
}

function init() {
  $('year').textContent = new Date().getFullYear();

  renderMovies();
  renderShows();

  setupSearch();

  $('genre-filters').onclick = event => {
    const button = event.target.closest('[data-genre]');

    if (!button) return;

    genre = button.dataset.genre;

    document.querySelectorAll('.filter-chip').forEach(item => {
      item.classList.toggle('selected', item === button);
    });

    renderMovies();
  };

  $('clear-filters').onclick = () => {
    $('search-input').value = '';
    genre = 'All';

    document.querySelectorAll('.filter-chip').forEach(item => {
      item.classList.toggle('selected', item.dataset.genre === 'All');
    });

    renderMovies();
    renderShows();
    searchMovies('');
  };

  $('view-all').onclick = () => {
    genre = 'All';
    $('search-input').value = '';

    renderMovies();
    searchMovies('');
  };

  $('search-toggle').onclick = () => {
    $('search-wrap').scrollIntoView({ behavior: 'smooth' });
    $('search-input').focus();
  };

  $('hero-explore').onclick = () =>
    $('movies-section').scrollIntoView({ behavior: 'smooth' });

  $('hero-info').onclick = () =>
    toast('CINOVA plays only content you have permission to stream.');

  $('auth-open').onclick = () => openAuth();
  $('band-signup').onclick = () => openAuth('signup');

  $('save-button').onclick = toggleSave;

  $('play-button').onclick = () =>
    play(selected, selected?.title || 'CINOVA');

  $('auth-form').onsubmit = authSubmit;

  $('signout-button').onclick = async () => {
    await db.auth.signOut();

    setUser(null);
    saved.clear();

    $('auth-modal').classList.add('hidden');
  };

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
      document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach(modal => {
        close(modal.id);
      });
    }
  });

  if (db) {
    db.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || null);
      loadSaved();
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
