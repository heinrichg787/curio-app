/**
 * Curio LocalStorage Persistence Layer
 * Stores theme, bookmarks (with notes), read history (for Wissenskompass),
 * daily article cache, and recent impulses strictly on-device.
 */

const KEYS = {
  THEME: 'curio_theme',
  BOOKMARKS: 'curio_bookmarks_v1',
  READ_LOG: 'curio_read_log_v1',
  DAILY_CACHE: 'curio_daily_cache_v1',
  RECENT: 'curio_recent_v1',
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Handle storage quota gracefully by trimming old recent items
    if (key !== KEYS.RECENT) {
      try {
        localStorage.removeItem(KEYS.RECENT);
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTheme() {
  const val = localStorage.getItem(KEYS.THEME) || 'light';
  return ['light', 'paper', 'dark'].includes(val) ? val : 'light';
}

export function setTheme(theme) {
  localStorage.setItem(KEYS.THEME, theme);
}

/* --- Bookmarks (Merk-Archiv) --- */
export function getBookmarks() {
  const list = readJSON(KEYS.BOOKMARKS, []);
  return Array.isArray(list) ? list : [];
}

export function isBookmarked(articleId) {
  return getBookmarks().some((b) => String(b.id) === String(articleId));
}

export function toggleBookmark(article) {
  const list = getBookmarks();
  const idx = list.findIndex((b) => String(b.id) === String(article.id));
  if (idx >= 0) {
    list.splice(idx, 1);
    writeJSON(KEYS.BOOKMARKS, list);
    return { saved: false, bookmarks: list };
  }

  const entry = {
    id: article.id,
    title: article.title,
    subtitle: article.subtitle || '',
    categoryId: article.categoryId,
    takeaway: article.takeaway,
    readingMinutes: article.readingMinutes,
    wordCount: article.wordCount,
    url: article.url,
    savedAt: new Date().toISOString(),
    note: '',
    snapshot: article,
  };
  list.unshift(entry);
  writeJSON(KEYS.BOOKMARKS, list);
  return { saved: true, bookmarks: list };
}

export function updateBookmarkNote(articleId, note) {
  const list = getBookmarks();
  const item = list.find((b) => String(b.id) === String(articleId));
  if (!item) return false;
  item.note = note;
  item.noteUpdatedAt = new Date().toISOString();
  return writeJSON(KEYS.BOOKMARKS, list);
}

export function removeBookmark(articleId) {
  const list = getBookmarks().filter((b) => String(b.id) !== String(articleId));
  writeJSON(KEYS.BOOKMARKS, list);
  return list;
}

/* --- Read Log (Wissenskompass) --- */
export function getReadLog() {
  const list = readJSON(KEYS.READ_LOG, []);
  return Array.isArray(list) ? list : [];
}

export function isArticleRead(articleId) {
  return getReadLog().some((r) => String(r.id) === String(articleId));
}

export function toggleArticleRead(article) {
  const list = getReadLog();
  const idx = list.findIndex((r) => String(r.id) === String(article.id));
  if (idx >= 0) {
    list.splice(idx, 1);
    writeJSON(KEYS.READ_LOG, list);
    return { read: false, readLog: list };
  }

  list.unshift({
    id: article.id,
    title: article.title,
    categoryId: article.categoryId,
    readingMinutes: article.readingMinutes || 4,
    takeaway: article.takeaway,
    readAt: new Date().toISOString(),
    snapshot: article,
  });
  writeJSON(KEYS.READ_LOG, list);
  return { read: true, readLog: list };
}

/* --- Daily Featured Cache --- */
export function getCachedDailyArticle() {
  const cached = readJSON(KEYS.DAILY_CACHE, null);
  if (!cached || cached.dateKey !== getTodayKey()) return null;
  return cached.article || null;
}

export function setCachedDailyArticle(article) {
  writeJSON(KEYS.DAILY_CACHE, {
    dateKey: getTodayKey(),
    article,
  });
}

/* --- Recent Impulses --- */
export function getRecentArticles() {
  const list = readJSON(KEYS.RECENT, []);
  return Array.isArray(list) ? list : [];
}

export function pushRecentArticle(article) {
  const list = getRecentArticles().filter((a) => String(a.id) !== String(article.id));
  list.unshift(article);
  writeJSON(KEYS.RECENT, list.slice(0, 8));
}
