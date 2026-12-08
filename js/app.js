/**
 * Curio — Main Application Controller
 */

import { CATEGORIES, getCategoryById } from './categories.js';
import {
  computeCompassStats,
  renderCompactCompass,
  renderFullCompass,
  renderRailCompass,
} from './compass.js';
import { SpeechController } from './speech.js';
import {
  getBookmarks,
  getCachedDailyArticle,
  getReadLog,
  getRecentArticles,
  getTheme,
  isArticleRead,
  isBookmarked,
  pushRecentArticle,
  removeBookmark,
  setCachedDailyArticle,
  setTheme,
  toggleArticleRead,
  toggleBookmark,
  updateBookmarkNote,
} from './storage.js';
import {
  loadFeaturedArticleOfTheDay,
  loadRandomSubstantialArticle,
  loadTopicArticle,
} from './wikipedia.js';

const TABS = ['heute', 'entdecken', 'archiv', 'kompass'];
const THEME_META_COLORS = {
  light: '#FAF8F5',
  paper: '#F4ECD8',
  dark: '#111214',
};

const state = {
  activeTab: 'heute',
  currentArticle: null,
  isLoading: false,
  archiveQuery: '',
  archiveCategory: 'all',
  deferredInstallPrompt: null,
  loadedIds: new Set(),
};

let speech = null;

/* ==========================================================================
   DOM Helpers & Utilities
   ========================================================================== */
function $(selector) {
  return document.querySelector(selector);
}

function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatGermanDate(date = new Date()) {
  return date.toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function showToast(message) {
  const region = $('#toast-region');
  if (!region) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  region.innerHTML = '';
  region.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2400);
}

/* ==========================================================================
   Theme Management (Hell / Papier / Dunkel)
   ========================================================================== */
function applyTheme(theme) {
  const safeTheme = ['light', 'paper', 'dark'].includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', safeTheme);
  setTheme(safeTheme);

  const metaColor = $('#meta-theme-color');
  if (metaColor) metaColor.setAttribute('content', THEME_META_COLORS[safeTheme]);

  const appleStatus = $('#meta-apple-status');
  if (appleStatus) {
    appleStatus.setAttribute('content', safeTheme === 'dark' ? 'black-translucent' : 'default');
  }

  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    const active = btn.getAttribute('data-theme-set') === safeTheme;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  });
}

/* ==========================================================================
   Navigation & Touch Swipe Gestures
   ========================================================================== */
function setActiveTab(tabName, { scrollTop = true } = {}) {
  if (!TABS.includes(tabName)) tabName = 'heute';
  state.activeTab = tabName;

  document.querySelectorAll('.view').forEach((view) => {
    const isMatch = view.getAttribute('data-view') === tabName;
    view.hidden = !isMatch;
    view.classList.toggle('is-active', isMatch);
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    const isMatch = btn.getAttribute('data-tab') === tabName;
    btn.classList.toggle('is-active', isMatch);
    btn.setAttribute('aria-current', isMatch ? 'page' : 'false');
  });

  if (tabName === 'archiv') renderArchiveView();
  if (tabName === 'kompass') renderCompassWidgets();
  if (tabName === 'entdecken') renderRecentImpulses();

  if (scrollTop) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  updateReadingProgressBar();
}

function setupSwipeNavigation() {
  let startX = 0;
  let startY = 0;
  let startTime = 0;
  let tracking = false;

  document.addEventListener(
    'touchstart',
    (e) => {
      if (window.innerWidth >= 768) return;
      if (e.touches.length !== 1) return;
      const target = e.target;
      if (target.closest('input, textarea, button, .filter-chips, .modal-backdrop')) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTime = Date.now();
      tracking = true;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchend',
    (e) => {
      if (!tracking) return;
      tracking = false;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const dt = Date.now() - startTime;

      // Clean horizontal swipe threshold without fighting vertical reading scroll
      if (dt > 520 || Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.8) return;

      const idx = TABS.indexOf(state.activeTab);
      if (dx < 0 && idx < TABS.length - 1) {
        setActiveTab(TABS[idx + 1]);
      } else if (dx > 0 && idx > 0) {
        setActiveTab(TABS[idx - 1]);
      }
    },
    { passive: true }
  );
}

/* ==========================================================================
   Reading Progress Bar
   ========================================================================== */
function updateReadingProgressBar() {
  const fill = $('#reading-progress-fill');
  if (!fill) return;

  if (state.activeTab !== 'heute' || !state.currentArticle) {
    fill.style.width = '0%';
    return;
  }

  const articleEl = $('#article-reader');
  if (!articleEl) {
    fill.style.width = '0%';
    return;
  }

  const rect = articleEl.getBoundingClientRect();
  const scrollable = Math.max(1, articleEl.offsetHeight - window.innerHeight * 0.65);
  const scrolled = Math.max(0, -rect.top + window.innerHeight * 0.15);
  const pct = Math.max(0, Math.min(100, (scrolled / scrollable) * 100));
  fill.style.width = `${pct.toFixed(1)}%`;
}

/* ==========================================================================
   Article Loading & Rendering
   ========================================================================== */
function renderLoadingSkeleton(label = 'Bereite Wissensartikel auf …') {
  const stage = $('#article-stage');
  if (!stage) return;
  stage.innerHTML = `
    <div class="skeleton-article" aria-busy="true">
      <div class="skel skel--pill"></div>
      <div class="skel skel--title"></div>
      <div class="skel skel--title-sm"></div>
      <div class="skel skel--hero"></div>
      <p style="font-size:0.84rem;color:var(--text-muted);margin:4px 0;">${escapeHtml(label)}</p>
      <div class="skel skel--line"></div>
      <div class="skel skel--line"></div>
      <div class="skel skel--line-short"></div>
      <div class="skel skel--line"></div>
      <div class="skel skel--line-short"></div>
    </div>
  `;
}

function getSourceBadgeText(sourceType) {
  if (sourceType === 'featured') return 'Artikel des Tages';
  if (sourceType === 'topic') return 'Themen-Impuls';
  if (sourceType === 'saved') return 'Aus deinem Merk-Archiv';
  return 'Zufalls-Impuls';
}

function renderArticle(article) {
  state.currentArticle = article;
  state.loadedIds.add(String(article.id));
  pushRecentArticle(article);

  const stage = $('#article-stage');
  if (!stage) return;

  const cat = getCategoryById(article.categoryId);
  const bookmarked = isBookmarked(article.id);
  const alreadyRead = isArticleRead(article.id);

  // Load segments into German Web Speech player
  if (speech) {
    speech.load(article.speechSegments || []);
  }

  const heroMedia = article.image?.src
    ? `
      <figure class="article-hero__figure">
        <div class="article-hero__img-wrap">
          <img src="${escapeHtml(article.image.src)}" alt="${escapeHtml(article.image.alt || article.title)}" loading="eager">
        </div>
        <figcaption class="article-hero__caption">
          <span>${escapeHtml(article.title)}</span>
          <span>Bild: Wikimedia Commons</span>
        </figcaption>
      </figure>`
    : `
      <div class="article-hero__graphic" style="--cat-color:${cat.color};" aria-hidden="true">
        <div class="article-hero__graphic-grid"></div>
        <div class="article-hero__graphic-ornament">${escapeHtml(article.title.charAt(0).toUpperCase())}</div>
        <div class="article-hero__graphic-label">
          <span class="compact-compass__dot" style="background:${cat.color};"></span>
          <span>Curio Editorial · ${escapeHtml(cat.name)}</span>
        </div>
      </div>`;

  const blocksHtml = (article.blocks || [])
    .map((block) => {
      if (block.type === 'heading') {
        const tag = block.level === 3 ? 'h3' : 'h2';
        return `<${tag} id="${escapeHtml(block.id || '')}">${escapeHtml(block.text)}</${tag}>`;
      }
      if (block.type === 'paragraph') {
        return `<p class="${block.isLead ? 'article-lead' : ''}">${escapeHtml(block.text)}</p>`;
      }
      if (block.type === 'quote') {
        return `
          <blockquote class="pull-quote">
            <span class="pull-quote__mark" aria-hidden="true">„</span>
            <p class="pull-quote__text">${escapeHtml(block.text)}</p>
          </blockquote>`;
      }
      if (block.type === 'fact') {
        const isCurious = block.kind === 'curious';
        const icon = isCurious
          ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>`
          : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>`;
        return `
          <aside class="fact-box ${isCurious ? 'fact-box--curious' : ''}" style="--cat-color:${cat.color};" aria-label="${escapeHtml(block.label)}">
            <div class="fact-box__icon">${icon}</div>
            <div class="fact-box__content">
              <span class="fact-box__label">${escapeHtml(block.label)}</span>
              <p class="fact-box__text">${escapeHtml(block.text)}</p>
            </div>
          </aside>`;
      }
      return '';
    })
    .join('');

  stage.innerHTML = `
    <article class="article" id="article-reader" style="--cat-color:${cat.color};">
      <header class="article-hero">
        <div class="article-hero__meta">
          <span class="badge badge--category" style="--cat-color:${cat.color};">
            <span class="badge__dot"></span>
            ${escapeHtml(cat.name)}
          </span>
          <span class="badge">${escapeHtml(getSourceBadgeText(article.sourceType))}</span>
          <span class="article-hero__reading-time">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${article.readingMinutes} Min. Lesezeit · ca. ${article.wordCount} Wörter
          </span>
        </div>

        <h1 class="article-hero__title">${escapeHtml(article.title)}</h1>
        ${article.subtitle ? `<p class="article-hero__subtitle">${escapeHtml(article.subtitle)}</p>` : ''}
        ${heroMedia}
      </header>

      <!-- Audio Vorlesefunktion (Web Speech API) -->
      <section class="audio-player" id="audio-player" aria-label="Vorlesefunktion">
        <div class="audio-player__row">
          <button type="button" class="audio-player__play" id="audio-play-btn" aria-label="Artikel vorlesen">
            <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
          </button>

          <div class="audio-player__info">
            <div class="audio-player__title">
              <span>Artikel anhören</span>
              <span id="audio-pct" style="font-size:0.74rem;color:var(--text-muted);font-weight:600;">0%</span>
            </div>
            <div class="audio-player__status" id="audio-status">
              ${speech?.supported ? 'Bereit zum Vorlesen (Deutsch)' : 'Vorlesefunktion wird in diesem Browser nicht unterstützt'}
            </div>
          </div>

          <div class="audio-player__controls">
            <div class="speed-pills" role="group" aria-label="Vorlesegeschwindigkeit">
              <button type="button" class="speed-pills__btn ${speech?.rate === 1.0 ? 'is-active' : ''}" data-speech-rate="1">1.0×</button>
              <button type="button" class="speed-pills__btn ${speech?.rate === 1.25 ? 'is-active' : ''}" data-speech-rate="1.25">1.25×</button>
              <button type="button" class="speed-pills__btn ${speech?.rate === 1.5 ? 'is-active' : ''}" data-speech-rate="1.5">1.5×</button>
            </div>

            <button type="button" class="btn btn--ghost btn--sm" id="top-bookmark-btn" aria-pressed="${bookmarked}">
              ${bookmarkIconSvg(bookmarked)}
              <span>${bookmarked ? 'Gemerkt' : 'Merken'}</span>
            </button>
          </div>
        </div>

        <div class="audio-player__track" aria-hidden="true">
          <div class="audio-player__fill" id="audio-progress-fill"></div>
        </div>
      </section>

      <!-- Magazine Article Body -->
      <div class="article-body">
        ${blocksHtml}
      </div>

      <!-- Kernaussage in einem Satz -->
      <section class="takeaway-card" style="--cat-color:${cat.color};" aria-label="Kernaussage in einem Satz">
        <div class="takeaway-card__eyebrow">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
          <span>Kernaussage in einem Satz</span>
        </div>
        <p class="takeaway-card__sentence">${escapeHtml(article.takeaway)}</p>
      </section>

      <!-- End-of-Article Actions -->
      <footer class="article-footer-actions">
        <div class="article-footer-actions__primary">
          <button type="button" class="btn ${alreadyRead ? 'btn--success' : 'btn--primary'}" id="mark-read-btn" aria-pressed="${alreadyRead}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            <span>${alreadyRead ? 'Als gelesen markiert' : 'Artikel als gelesen markieren'}</span>
          </button>

          <button type="button" class="btn ${bookmarked ? 'btn--secondary' : 'btn--ghost'}" id="bottom-bookmark-btn" aria-pressed="${bookmarked}">
            ${bookmarkIconSvg(bookmarked)}
            <span>${bookmarked ? 'Im Merk-Archiv' : 'Merken'}</span>
          </button>
        </div>

        <div class="article-footer-actions__meta">
          <a class="article-footer-actions__source" href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer">
            <span>Vollständiger Wikipedia-Artikel</span>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          </a>
        </div>
      </footer>
    </article>
  `;

  bindArticleEvents();
  renderDesktopRailArticle(article);
  renderRecentImpulses();
  updateReadingProgressBar();
}

function bookmarkIconSvg(filled) {
  return filled
    ? `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`;
}

function bindArticleEvents() {
  const playBtn = $('#audio-play-btn');
  if (playBtn) {
    playBtn.addEventListener('click', () => {
      if (!speech?.supported) {
        showToast('Vorlesefunktion wird in diesem Browser leider nicht unterstützt.');
        return;
      }
      speech.togglePlayPause();
    });
  }

  document.querySelectorAll('[data-speech-rate]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rate = Number(btn.getAttribute('data-speech-rate'));
      speech?.setRate(rate);
      document.querySelectorAll('[data-speech-rate]').forEach((b) => {
        b.classList.toggle('is-active', Number(b.getAttribute('data-speech-rate')) === rate);
      });
    });
  });

  const handleBookmarkClick = () => {
    if (!state.currentArticle) return;
    const { saved } = toggleBookmark(state.currentArticle);
    syncBookmarkButtons(saved);
    updateBadgesAndCompass();
    showToast(saved ? 'Im Merk-Archiv gespeichert' : 'Aus dem Merk-Archiv entfernt');
  };

  $('#top-bookmark-btn')?.addEventListener('click', handleBookmarkClick);
  $('#bottom-bookmark-btn')?.addEventListener('click', handleBookmarkClick);

  const readBtn = $('#mark-read-btn');
  readBtn?.addEventListener('click', () => {
    if (!state.currentArticle) return;
    const { read } = toggleArticleRead(state.currentArticle);
    readBtn.className = `btn ${read ? 'btn--success' : 'btn--primary'}`;
    readBtn.setAttribute('aria-pressed', String(read));
    readBtn.querySelector('span').textContent = read
      ? 'Als gelesen markiert'
      : 'Artikel als gelesen markieren';
    updateBadgesAndCompass();
    showToast(read ? 'Wissenskompass aktualisiert!' : 'Lesestatus zurückgesetzt');
  });
}

function syncBookmarkButtons(saved) {
  const topBtn = $('#top-bookmark-btn');
  if (topBtn) {
    topBtn.setAttribute('aria-pressed', String(saved));
    topBtn.innerHTML = `${bookmarkIconSvg(saved)}<span>${saved ? 'Gemerkt' : 'Merken'}</span>`;
  }
  const bottomBtn = $('#bottom-bookmark-btn');
  if (bottomBtn) {
    bottomBtn.className = `btn ${saved ? 'btn--secondary' : 'btn--ghost'}`;
    bottomBtn.setAttribute('aria-pressed', String(saved));
    bottomBtn.innerHTML = `${bookmarkIconSvg(saved)}<span>${saved ? 'Im Merk-Archiv' : 'Merken'}</span>`;
  }
}

function updateAudioUI(info) {
  const playBtn = $('#audio-play-btn');
  const statusEl = $('#audio-status');
  const pctEl = $('#audio-pct');
  const fillEl = $('#audio-progress-fill');
  if (!playBtn || !statusEl || !pctEl || !fillEl) return;

  if (!info.supported) {
    playBtn.disabled = true;
    statusEl.textContent = 'Web Speech API nicht verfügbar';
    return;
  }

  const isPlaying = info.state === 'playing';
  playBtn.setAttribute('aria-label', isPlaying ? 'Vorlesen pausieren' : 'Artikel vorlesen');
  playBtn.innerHTML = isPlaying
    ? `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;

  pctEl.textContent = `${info.progress}%`;
  fillEl.style.width = `${info.progress}%`;

  if (info.finished) {
    statusEl.textContent = 'Vollständig vorgelesen · Erneut starten';
  } else if (isPlaying) {
    statusEl.textContent = `Liest vor (${info.rate.toFixed(2).replace(/\.00$/, '.0')}×) · Abschnitt ${Math.min(info.currentIndex + 1, info.totalSegments)}/${info.totalSegments}`;
  } else if (info.state === 'paused') {
    statusEl.textContent = `Pausiert bei ${info.progress}%`;
  } else {
    statusEl.textContent = `Bereit zum Vorlesen · ${info.voiceName}`;
  }
}

function renderDesktopRailArticle(article) {
  const slot = $('#rail-article-meta');
  if (!slot || !article) return;
  const cat = getCategoryById(article.categoryId);

  const tocHtml = article.toc?.length
    ? `
      <ul class="rail-toc">
        ${article.toc
          .slice(0, 6)
          .map((item) => `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`)
          .join('')}
      </ul>`
    : `<p style="margin:10px 0 0;font-size:0.8rem;color:var(--text-muted);">Kompakter Wissensimpuls ohne Unterkapitel.</p>`;

  slot.innerHTML = `
    <div style="font-family:var(--font-display);font-size:1.08rem;font-weight:500;line-height:1.25;margin-bottom:6px;">
      ${escapeHtml(article.title)}
    </div>
    <div style="font-size:0.76rem;color:var(--text-muted);display:flex;align-items:center;gap:6px;">
      <span class="compact-compass__dot" style="background:${cat.color};"></span>
      <span>${escapeHtml(cat.shortName)} · ${article.readingMinutes} Min.</span>
    </div>
    ${tocHtml}
  `;
}

/* ==========================================================================
   Data Loaders (Featured, Random Impulse, Topic Impulse)
   ========================================================================== */
async function loadTodayFeatured({ forceRefresh = false } = {}) {
  if (state.isLoading) return;
  speech?.stop();

  const cached = !forceRefresh ? getCachedDailyArticle() : null;
  if (cached) {
    setActiveTab('heute');
    renderArticle(cached);
    return;
  }

  state.isLoading = true;
  setButtonsBusy(true);
  setActiveTab('heute');
  renderLoadingSkeleton('Lade heutigen Artikel des Tages aus der deutschen Wikipedia …');

  try {
    const article = await loadFeaturedArticleOfTheDay();
    setCachedDailyArticle(article);
    renderArticle(article);
  } catch {
    showToast('Artikel konnte nicht geladen werden.');
  } finally {
    state.isLoading = false;
    setButtonsBusy(false);
  }
}

async function loadRandomImpulse() {
  if (state.isLoading) return;
  speech?.stop();

  state.isLoading = true;
  setButtonsBusy(true);
  setActiveTab('heute');
  renderLoadingSkeleton('Suche einen substanziellen Zufalls-Impuls (mind. 400 Wörter) …');

  try {
    const article = await loadRandomSubstantialArticle(state.loadedIds);
    renderArticle(article);
    showToast(`Neuer Impuls: ${article.title}`);
  } catch {
    showToast('Zufalls-Impuls konnte gerade nicht geladen werden.');
  } finally {
    state.isLoading = false;
    setButtonsBusy(false);
  }
}

async function loadCategoryImpulse(categoryId) {
  if (state.isLoading) return;
  speech?.stop();

  const cat = getCategoryById(categoryId);
  state.isLoading = true;
  setButtonsBusy(true);
  setActiveTab('heute');
  renderLoadingSkeleton(`Lade Wissensimpuls aus „${cat.name}“ …`);

  try {
    const article = await loadTopicArticle(categoryId, state.loadedIds);
    renderArticle(article);
  } catch {
    showToast('Themen-Impuls konnte nicht geladen werden.');
  } finally {
    state.isLoading = false;
    setButtonsBusy(false);
  }
}

function setButtonsBusy(busy) {
  ['#btn-random-impulse', '#sidebar-random-btn', '#discover-random-btn', '#btn-load-featured'].forEach(
    (sel) => {
      const el = $(sel);
      if (el) el.disabled = busy;
    }
  );
}

/* ==========================================================================
   Entdecken View
   ========================================================================== */
function renderDiscoverTopics() {
  const grid = $('#discover-topics-grid');
  if (!grid) return;

  grid.innerHTML = CATEGORIES.map(
    (cat) => `
    <button type="button" class="topic-card" style="--cat-color:${cat.color};" data-topic-id="${cat.id}">
      <span class="topic-card__icon">${cat.icon}</span>
      <span class="topic-card__name">${escapeHtml(cat.name)}</span>
      <span class="topic-card__desc">${escapeHtml(cat.description)}</span>
    </button>`
  ).join('');

  grid.querySelectorAll('[data-topic-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      loadCategoryImpulse(btn.getAttribute('data-topic-id'));
    });
  });
}

function renderRecentImpulses() {
  const section = $('#recent-impulses-section');
  const list = $('#recent-impulses-list');
  if (!section || !list) return;

  const recents = getRecentArticles();
  if (!recents.length) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  list.innerHTML = recents
    .map((art) => {
      const cat = getCategoryById(art.categoryId);
      return `
        <button type="button" class="recent-item" data-recent-id="${escapeHtml(art.id)}">
          <div style="min-width:0;">
            <div class="recent-item__title">${escapeHtml(art.title)}</div>
            <div class="recent-item__meta">${escapeHtml(cat.name)} · ${art.readingMinutes} Min. Lesezeit</div>
          </div>
          <span class="badge">Lesen &rarr;</span>
        </button>`;
    })
    .join('');

  list.querySelectorAll('[data-recent-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-recent-id');
      const found = getRecentArticles().find((a) => String(a.id) === String(id));
      if (found) {
        setActiveTab('heute');
        renderArticle(found);
      }
    });
  });
}

/* ==========================================================================
   Merk-Archiv View (Search, Category Filter, Inline Personal Notes)
   ========================================================================== */
function renderArchiveView() {
  const bookmarks = getBookmarks();
  const filtersEl = $('#archive-category-filters');
  const containerEl = $('#archive-list-container');
  if (!filtersEl || !containerEl) return;

  // Build category filter chips
  const activeCatIds = new Set(bookmarks.map((b) => b.categoryId));
  const chips = [
    { id: 'all', label: `Alle (${bookmarks.length})` },
    ...CATEGORIES.filter((c) => activeCatIds.has(c.id)).map((c) => ({
      id: c.id,
      label: `${c.shortName} (${bookmarks.filter((b) => b.categoryId === c.id).length})`,
    })),
  ];

  if (state.archiveCategory !== 'all' && !activeCatIds.has(state.archiveCategory)) {
    state.archiveCategory = 'all';
  }

  filtersEl.innerHTML = chips
    .map(
      (chip) => `
      <button type="button" class="chip ${state.archiveCategory === chip.id ? 'is-active' : ''}" data-archive-cat="${chip.id}">
        ${escapeHtml(chip.label)}
      </button>`
    )
    .join('');

  filtersEl.querySelectorAll('[data-archive-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.archiveCategory = btn.getAttribute('data-archive-cat');
      renderArchiveView();
    });
  });

  // Filter bookmarks by query & category
  const q = state.archiveQuery.trim().toLowerCase();
  const filtered = bookmarks.filter((item) => {
    if (state.archiveCategory !== 'all' && item.categoryId !== state.archiveCategory) {
      return false;
    }
    if (!q) return true;
    const cat = getCategoryById(item.categoryId);
    const haystack = `${item.title} ${item.takeaway} ${item.note || ''} ${cat.name}`.toLowerCase();
    return haystack.includes(q);
  });

  if (!bookmarks.length) {
    containerEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-state__icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>
        </div>
        <h3>Noch keine Artikel gemerkt</h3>
        <p>Tippe in einem Beitrag auf „Merken“, um ihn inklusive Kernaussage, Kategorie und deinen eigenen Notizen dauerhaft lokal zu speichern.</p>
        <button type="button" class="btn btn--primary" data-tab-jump="heute">Heutigen Artikel lesen</button>
      </div>`;
    bindTabJumpButtons(containerEl);
    return;
  }

  if (!filtered.length) {
    containerEl.innerHTML = `
      <div class="empty-state">
        <h3>Keine Treffer im Merk-Archiv</h3>
        <p>Für deine aktuelle Suche oder den gewählten Filter wurden keine gemerkten Artikel gefunden.</p>
      </div>`;
    return;
  }

  containerEl.innerHTML = `
    <div class="archive-grid">
      ${filtered
        .map((item) => {
          const cat = getCategoryById(item.categoryId);
          const savedDate = new Date(item.savedAt).toLocaleDateString('de-DE', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
          });
          return `
            <article class="archive-card" style="--cat-color:${cat.color};" data-archive-id="${escapeHtml(item.id)}">
              <div class="archive-card__head">
                <span class="badge badge--category" style="--cat-color:${cat.color};">
                  <span class="badge__dot"></span>
                  ${escapeHtml(cat.name)}
                </span>
                <span class="archive-card__date">Gemerkt am ${savedDate} · ${item.readingMinutes || 4} Min.</span>
              </div>

              <h2 class="archive-card__title">${escapeHtml(item.title)}</h2>
              <p class="archive-card__takeaway">${escapeHtml(item.takeaway)}</p>

              <div class="archive-card__note-wrap">
                <label class="archive-card__note-label" for="note-${escapeHtml(item.id)}">
                  <span>Eigene Notiz</span>
                  <span class="archive-card__note-saved" data-note-status="${escapeHtml(item.id)}" hidden>Gespeichert ✓</span>
                </label>
                <textarea
                  class="archive-card__note"
                  id="note-${escapeHtml(item.id)}"
                  data-note-input="${escapeHtml(item.id)}"
                  placeholder="Kurzer Gedanke, Zitat oder Verknüpfung zu diesem Artikel …"
                >${escapeHtml(item.note || '')}</textarea>
              </div>

              <div class="archive-card__actions">
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  <button type="button" class="btn btn--primary btn--sm" data-open-saved="${escapeHtml(item.id)}">
                    Artikel lesen
                  </button>
                  <button type="button" class="btn btn--secondary btn--sm" data-save-note="${escapeHtml(item.id)}">
                    Notiz speichern
                  </button>
                </div>
                <button type="button" class="btn btn--ghost btn--sm" data-delete-saved="${escapeHtml(item.id)}">
                  Entfernen
                </button>
              </div>
            </article>`;
        })
        .join('')}
    </div>
  `;

  // Bind note auto-save & actions
  containerEl.querySelectorAll('[data-note-input]').forEach((textarea) => {
    let timer = null;
    const id = textarea.getAttribute('data-note-input');
    const saveNow = () => {
      updateBookmarkNote(id, textarea.value);
      const badge = containerEl.querySelector(`[data-note-status="${CSS.escape(id)}"]`);
      if (badge) {
        badge.hidden = false;
        setTimeout(() => (badge.hidden = true), 1800);
      }
    };
    textarea.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(saveNow, 500);
    });
    textarea.addEventListener('blur', saveNow);
  });

  containerEl.querySelectorAll('[data-save-note]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-save-note');
      const textarea = containerEl.querySelector(`[data-note-input="${CSS.escape(id)}"]`);
      if (textarea) {
        updateBookmarkNote(id, textarea.value);
        showToast('Notiz gespeichert');
      }
    });
  });

  containerEl.querySelectorAll('[data-open-saved]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-open-saved');
      const found = getBookmarks().find((b) => String(b.id) === String(id));
      if (found?.snapshot) {
        setActiveTab('heute');
        renderArticle({ ...found.snapshot, sourceType: 'saved' });
      }
    });
  });

  containerEl.querySelectorAll('[data-delete-saved]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-saved');
      removeBookmark(id);
      if (state.currentArticle && String(state.currentArticle.id) === String(id)) {
        syncBookmarkButtons(false);
      }
      updateBadgesAndCompass();
      renderArchiveView();
      showToast('Aus dem Merk-Archiv entfernt');
    });
  });
}

/* ==========================================================================
   Wissenskompass & Badge Synchronization
   ========================================================================== */
function renderCompassWidgets() {
  const readLog = getReadLog();
  const bookmarks = getBookmarks();
  const stats = computeCompassStats(readLog, bookmarks);

  const compactSlot = $('#compact-compass-slot');
  if (compactSlot) {
    compactSlot.innerHTML = renderCompactCompass(stats);
    bindTabJumpButtons(compactSlot);
  }

  const railSlot = $('#rail-compass-summary');
  if (railSlot) {
    railSlot.innerHTML = renderRailCompass(stats);
  }

  const fullSlot = $('#full-compass-slot');
  if (fullSlot) {
    fullSlot.innerHTML = renderFullCompass(stats, readLog);
    bindTabJumpButtons(fullSlot);
    fullSlot.querySelectorAll('[data-open-read-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-open-read-id');
        const found = getReadLog().find((r) => String(r.id) === String(id));
        if (found?.snapshot) {
          setActiveTab('heute');
          renderArticle(found.snapshot);
        }
      });
    });
  }
}

function updateBadgesAndCompass() {
  const count = getBookmarks().length;
  const sidebarBadge = $('#sidebar-archive-count');
  if (sidebarBadge) sidebarBadge.textContent = String(count);

  const mobileBadge = $('#mobile-archive-badge');
  if (mobileBadge) {
    mobileBadge.textContent = String(count);
    mobileBadge.hidden = count === 0;
  }

  renderCompassWidgets();
}

function bindTabJumpButtons(root = document) {
  root.querySelectorAll('[data-tab-jump]').forEach((el) => {
    const go = () => setActiveTab(el.getAttribute('data-tab-jump'));
    el.addEventListener('click', go);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        go();
      }
    });
  });
}

/* ==========================================================================
   PWA Service Worker & Install Modal
   ========================================================================== */
function setupPWA() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    const nativeWrap = $('#native-install-wrap');
    if (nativeWrap) nativeWrap.hidden = false;
  });

  const modal = $('#install-modal');
  const openModal = () => {
    if (modal) modal.hidden = false;
  };
  const closeModal = () => {
    if (modal) modal.hidden = true;
  };

  $('#mobile-install-btn')?.addEventListener('click', openModal);
  $('#sidebar-install-btn')?.addEventListener('click', openModal);
  $('#install-modal-close')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  $('#native-install-trigger')?.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    $('#native-install-wrap').hidden = true;
    closeModal();
  });
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */
function init() {
  // 1. Apply saved theme
  applyTheme(getTheme());

  // 2. Edition date label
  const dateLabel = $('#edition-date-label');
  if (dateLabel) dateLabel.textContent = formatGermanDate();

  // 3. Speech controller
  speech = new SpeechController(updateAudioUI);

  // 4. Bind global theme controls
  document.querySelectorAll('[data-theme-set]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.getAttribute('data-theme-set');
      applyTheme(t);
      const names = { light: 'Heller Modus', paper: 'Papier-Modus', dark: 'Dunkler Modus' };
      showToast(names[t] || 'Farb-Modus gewechselt');
    });
  });

  // 5. Navigation tabs
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-tab')));
  });
  bindTabJumpButtons(document);

  // Brand click -> Heute
  $('#mobile-brand-btn')?.addEventListener('click', () => setActiveTab('heute'));
  $('#desktop-brand-btn')?.addEventListener('click', () => setActiveTab('heute'));

  // 6. Featured & Random Impulse buttons
  $('#btn-load-featured')?.addEventListener('click', () => loadTodayFeatured());
  $('#discover-featured-btn')?.addEventListener('click', () => loadTodayFeatured());
  $('#btn-random-impulse')?.addEventListener('click', () => loadRandomImpulse());
  $('#sidebar-random-btn')?.addEventListener('click', () => loadRandomImpulse());
  $('#discover-random-btn')?.addEventListener('click', () => loadRandomImpulse());

  // 7. Archive live search
  const searchInput = $('#archive-search-input');
  const clearBtn = $('#archive-search-clear');
  searchInput?.addEventListener('input', () => {
    state.archiveQuery = searchInput.value;
    if (clearBtn) clearBtn.hidden = !state.archiveQuery;
    renderArchiveView();
  });
  clearBtn?.addEventListener('click', () => {
    if (searchInput) searchInput.value = '';
    state.archiveQuery = '';
    clearBtn.hidden = true;
    renderArchiveView();
  });

  // 8. Scroll listener for top reading progress bar
  window.addEventListener('scroll', updateReadingProgressBar, { passive: true });
  window.addEventListener('resize', updateReadingProgressBar, { passive: true });

  // 9. Touch swipe gestures on mobile
  setupSwipeNavigation();

  // 10. Render initial static & local widgets
  renderDiscoverTopics();
  updateBadgesAndCompass();
  setupPWA();

  // 11. Respect URL hash shortcuts (#entdecken, #archiv, #kompass)
  const initialHash = location.hash.replace('#', '');
  if (TABS.includes(initialHash) && initialHash !== 'heute') {
    setActiveTab(initialHash);
  }

  // 12. Load Today's Featured Article automatically
  loadTodayFeatured();
}

document.addEventListener('DOMContentLoaded', init);
