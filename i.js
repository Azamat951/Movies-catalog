const API_BASE = 'https://yts.mx/api/v2/list_movies.json';
const DEFAULT_LIMIT = 12;
const $ = id => document.getElementById(id);

let state = {
  page: 1,
  totalPages: 1,
  bookmarks: JSON.parse(localStorage.getItem('yts_bookmarks') || '[]') || [],
  genres: new Set()
};

function init() {
  $('searchForm').addEventListener('submit', e => {
    e.preventDefault();
    state.page = 1;
    loadMovies();
  });
  loadBookmarks();
  loadMovies();
}

function setLoading(on=true) {
  $('loading').style.display = on ? 'block' : 'none';
}
function showAlert(msg, type='info') {
  $('alertBox').innerHTML = msg ? `<div class="alert alert-${type} p-2">${msg}</div>` : '';
}

async function loadMovies() {
  setLoading(true);
  showAlert('');

  const q = $('qInput').value.trim();
  const minRating = parseFloat($('minRating').value) || 0;
  const genre = $('genreSelect').value;
  const sortBy = $('sortSelect').value;

  const params = new URLSearchParams();
  params.set('limit', DEFAULT_LIMIT);
  params.set('page', state.page);
  if (q) params.set('query_term', q);
  if (minRating) params.set('minimum_rating', Math.round(minRating));
  if (genre) params.set('genre', genre);
  if (sortBy) params.set('sort_by', sortBy);

  try {
    const res = await fetch(API_BASE + '?' + params.toString());
    const json = await res.json();
    if (json.status !== 'ok' || !json.data) {
      showAlert('API returned no results or an error.', 'warning');
      $('moviesRow').innerHTML = '';
      $('resultsCount').textContent = 'Search results: 0';
      setLoading(false);
      return;
    }

    const movies = json.data.movies || [];
    const movieCount = json.data.movie_count || 0;
    const limit = json.data.limit || DEFAULT_LIMIT;
    state.totalPages = Math.ceil(movieCount / limit) || 1;
    $('resultsCount').textContent = `Search results: ${movieCount}`;

    if (movies.length === 0) {
      $('moviesRow').innerHTML = `<div class="col-12"><div class="alert alert-light">No movies found. Try different filters.</div></div>`;
      $('pagination').innerHTML = '';
      setLoading(false);
      return;
    }

    movies.forEach(m => {
      if (Array.isArray(m.genres)) m.genres.forEach(g => state.genres.add(g));
    });
    populateGenres();
    renderMovies(movies);
    renderPagination();
    setLoading(false);
  } catch (err) {
    console.error(err);
    showAlert('Network or API error. See console for details.', 'danger');
    setLoading(false);
  }
}

function renderMovies(movies) {
  const row = $('moviesRow');
  row.innerHTML = '';
  movies.forEach(movie => {
    const col = document.createElement('div');
    col.className = 'col-md-6 col-lg-4';
    const isBookmarked = state.bookmarks.some(b => b.id === movie.id);
    col.innerHTML = `
      <div class="card movie-card h-100 shadow-sm">
        <img src="${movie.medium_cover_image}" class="card-img-top" alt="${escapeHtml(movie.title)}">
        <div class="card-body d-flex flex-column">
          <h5 class="card-title">${escapeHtml(movie.title)}</h5>
          <p class="mb-1"><small class="text-muted">${movie.year || ''}</small></p>
          <p class="mb-2">⭐ ${movie.rating || 'N/A'}</p>
          <div class="mt-auto d-flex gap-2">
            <button class="btn btn-sm btn-outline-primary" data-action="info">More info</button>
            <a class="btn btn-sm btn-outline-secondary" href="${movie.url}" target="_blank">Open page</a>
            <button class="btn btn-sm ${isBookmarked ? 'btn-danger' : 'btn-success'}" data-action="bookmark">${isBookmarked ? 'Remove' : 'Bookmark'}</button>
          </div>
        </div>
      </div>`;
    col.querySelector('[data-action="info"]').addEventListener('click', () => openDetails(movie));
    col.querySelector('[data-action="bookmark"]').addEventListener('click', (e) => toggleBookmark(movie, e.target));
    row.appendChild(col);
  });
}

function renderPagination() {
  const ul = $('pagination');
  ul.innerHTML = '';
  const maxPages = state.totalPages || 1;
  const current = state.page || 1;
  const createPageItem = (p, label = null, active=false) => {
    const li = document.createElement('li');
    li.className = 'page-item' + (active ? ' active' : '');
    li.innerHTML = `<a class="page-link" href="#">${label || p}</a>`;
    li.addEventListener('click', (e)=>{ e.preventDefault(); if (p===current) return; state.page = p; loadMovies(); });
    return li;
  };
  const prev = document.createElement('li');
  prev.className = 'page-item' + (current <=1 ? ' disabled' : '');
  prev.innerHTML = `<a class="page-link" href="#">Prev</a>`;
  prev.addEventListener('click',(e)=>{ e.preventDefault(); if (current>1){ state.page = current-1; loadMovies(); } });
  ul.appendChild(prev);
  const start = Math.max(1, current - 3);
  const end = Math.min(maxPages, current + 3);
  for (let p = start; p <= end; p++) ul.appendChild(createPageItem(p, null, p===current));
  const next = document.createElement('li');
  next.className = 'page-item' + (current >= maxPages ? ' disabled' : '');
  next.innerHTML = `<a class="page-link" href="#">Next</a>`;
  next.addEventListener('click',(e)=>{ e.preventDefault(); if (current<maxPages){ state.page = current+1; loadMovies(); } });
  ul.appendChild(next);
}

function escapeHtml(text) {
  return (text+"")
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function openDetails(movie) {
  const modal = new bootstrap.Modal($('movieModal'));
  $('modalTitle').textContent = movie.title;
  $('modalImage').src = movie.large_cover_image || movie.medium_cover_image || '';
  $('modalYear').textContent = movie.year || '—';
  $('modalRating').textContent = movie.rating || '—';
  $('modalGenres').textContent = (movie.genres || []).join(', ') || '—';
  $('modalDesc').textContent = movie.description_full || movie.summary || 'No description';
  $('ytsPage').href = movie.url || '#';
  const trailerBox = $('modalTrailer');
  trailerBox.innerHTML = '';
  if (movie.yt_trailer_code || movie.youtube_trailer_code) {
    const code = movie.yt_trailer_code || movie.youtube_trailer_code;
    trailerBox.innerHTML = `<div class="ratio ratio-16x9"><iframe src="https://www.youtube.com/embed/${code}" title="trailer" allowfullscreen></iframe></div>`;
  }
  modal.show();
}

function loadBookmarks() {
  const list = $('bookmarks');
  list.innerHTML = '';
  const bm = state.bookmarks || [];
  if (!bm.length) return;
  bm.forEach(item => {
    const li = document.createElement('li');
    li.className = 'list-group-item';
    li.innerHTML = `<span>${escapeHtml(item.title)} <small class="text-muted">(${item.year||''})</small></span>
      <div>
        <a class="btn btn-sm btn-outline-secondary me-1" href="${item.url}" target="_blank">Open</a>
        <button class="btn btn-sm btn-danger">Remove</button>
      </div>`;
    li.querySelector('button').addEventListener('click', ()=>{ removeBookmark(item.id); });
    list.appendChild(li);
  });
}

function toggleBookmark(movie, btnEl) {
  const idx = state.bookmarks.findIndex(b => b.id === movie.id);
  if (idx === -1) {
    state.bookmarks.push({ id: movie.id, title: movie.title, year: movie.year, url: movie.url, medium_cover_image: movie.medium_cover_image });
    btnEl.classList.remove('btn-success'); btnEl.classList.add('btn-danger'); btnEl.textContent = 'Remove';
  } else {
    state.bookmarks.splice(idx,1);
    btnEl.classList.remove('btn-danger'); btnEl.classList.add('btn-success'); btnEl.textContent = 'Bookmark';
  }
  saveBookmarks();
  loadBookmarks();
}
function removeBookmark(id) {
  state.bookmarks = state.bookmarks.filter(b => b.id !== id);
  saveBookmarks();
  loadBookmarks();
  loadMovies();
}
function saveBookmarks() {
  localStorage.setItem('yts_bookmarks', JSON.stringify(state.bookmarks));
}
function populateGenres() {
  const select = $('genreSelect');
  const selected = select.value;
  const currentOpts = new Set(Array.from(select.options).map(o=>o.value));
  state.genres.forEach(g => { if (!currentOpts.has(g)) {
    const opt = document.createElement('option'); opt.value = g; opt.textContent = g; select.appendChild(opt);
  }});
  select.value = selected;
}
init();