/**
 * Curio Wissenskompass Analytics & Visual Renderers
 * Computes reading stats and renders:
 *  - Compact Wissenskompass strip at top of Startseite
 *  - Desktop right-rail summary
 *  - Full Wissenskompass view with SVG Donut Ring & topic bar breakdown
 */

import { CATEGORIES, getCategoryById } from './categories.js';

export function computeCompassStats(readLog = [], bookmarks = []) {
  const totalCount = readLog.length;
  const totalMinutes = readLog.reduce((sum, item) => sum + (Number(item.readingMinutes) || 4), 0);

  const countsByCat = new Map();
  for (const item of readLog) {
    const id = item.categoryId || 'kultur';
    countsByCat.set(id, (countsByCat.get(id) || 0) + 1);
  }

  const distribution = CATEGORIES.map((cat) => {
    const count = countsByCat.get(cat.id) || 0;
    const percent = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
    return {
      ...cat,
      count,
      percent,
    };
  }).sort((a, b) => b.count - a.count);

  const activeCategories = distribution.filter((d) => d.count > 0);

  return {
    totalCount,
    totalMinutes,
    bookmarkCount: bookmarks.length,
    exploredCategoriesCount: activeCategories.length,
    distribution,
    activeCategories,
  };
}

function buildDonutSvg(activeCategories, size = 160, strokeWidth = 18) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  if (!activeCategories.length) {
    return `
      <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
        <circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="var(--bg-subtle)" stroke-width="${strokeWidth}"/>
      </svg>
    `;
  }

  const total = activeCategories.reduce((s, c) => s + c.count, 0);
  let offset = 0;
  const gap = activeCategories.length > 1 ? 3 : 0;

  const segments = activeCategories.map((cat) => {
    const segLen = Math.max(4, (cat.count / total) * circumference - gap);
    const dashArray = `${segLen} ${circumference - segLen}`;
    const dashOffset = -offset;
    offset += (cat.count / total) * circumference;

    return `<circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${cat.color}" stroke-width="${strokeWidth}" stroke-dasharray="${dashArray}" stroke-dashoffset="${dashOffset}" stroke-linecap="butt"/>`;
  });

  return `
    <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="var(--bg-subtle)" stroke-width="${strokeWidth}"/>
      ${segments.join('')}
    </svg>
  `;
}

function escapeHtml(str = '') {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Compact Wissenskompass banner at the top of the "Heute" start page.
 */
export function renderCompactCompass(stats) {
  const miniRing = buildDonutSvg(stats.activeCategories, 64, 9);
  const impulseLabel = stats.totalCount === 1 ? '1 Impuls gelesen' : `${stats.totalCount} Impulse gelesen`;
  const timeLabel = `${stats.totalMinutes} Min. Lesezeit`;

  let barHtml = '';
  let legendHtml = '';

  if (stats.activeCategories.length === 0) {
    barHtml = `<div class="compact-compass__bar-seg" style="width:100%;background:var(--border-strong);opacity:0.45;"></div>`;
    legendHtml = `<span>Markiere unten deinen ersten Artikel als gelesen, um deinen Wissenskompass zu füllen.</span>`;
  } else {
    barHtml = stats.activeCategories
      .map(
        (c) =>
          `<div class="compact-compass__bar-seg" style="width:${Math.max(8, c.percent)}%;background:${c.color};" title="${escapeHtml(c.name)}: ${c.count}"></div>`
      )
      .join('');

    legendHtml = stats.activeCategories
      .slice(0, 3)
      .map(
        (c) => `
        <span class="compact-compass__legend-item">
          <span class="compact-compass__dot" style="background:${c.color};"></span>
          <span>${escapeHtml(c.shortName)} ${c.percent}%</span>
        </span>`
      )
      .join('');
  }

  return `
    <div class="compact-compass" role="button" tabindex="0" data-tab-jump="kompass" aria-label="Wissenskompass öffnen">
      <div class="compact-compass__ring">
        ${miniRing}
        <span class="compact-compass__ring-value">${stats.totalCount}</span>
      </div>
      <div class="compact-compass__body">
        <div class="compact-compass__top">
          <span class="compact-compass__title">Wissenskompass</span>
          <span class="compact-compass__metrics">${impulseLabel} · ${timeLabel}</span>
        </div>
        <div class="compact-compass__bars">${barHtml}</div>
        <div class="compact-compass__legend">${legendHtml}</div>
      </div>
    </div>
  `;
}

/**
 * Compact desktop right-rail Wissenskompass widget.
 */
export function renderRailCompass(stats) {
  const miniBars = stats.activeCategories.length
    ? stats.activeCategories
        .slice(0, 4)
        .map(
          (c) => `
          <div style="margin-top:9px;">
            <div class="compass-bar-row__top" style="font-size:0.78rem;margin-bottom:4px;">
              <span class="compass-bar-row__name">
                <span class="compact-compass__dot" style="background:${c.color};"></span>
                ${escapeHtml(c.shortName)}
              </span>
              <span class="compass-bar-row__count">${c.count}</span>
            </div>
            <div class="compass-bar-row__track" style="height:6px;">
              <div class="compass-bar-row__fill" style="width:${c.percent}%;background:${c.color};"></div>
            </div>
          </div>`
        )
        .join('')
    : `<p style="margin:10px 0 0;font-size:0.8rem;color:var(--text-muted);line-height:1.45;">Noch keine gelesenen Impulse. Schließe einen Artikel ab, um deine Themen-Balance zu sehen.</p>`;

  return `
    <div style="display:flex;gap:16px;align-items:baseline;">
      <div>
        <div style="font-family:var(--font-display);font-size:1.65rem;line-height:1;">${stats.totalCount}</div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">Impulse</div>
      </div>
      <div>
        <div style="font-family:var(--font-display);font-size:1.65rem;line-height:1;">${stats.totalMinutes} <span style="font-size:0.9rem;">Min.</span></div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px;">Lesezeit</div>
      </div>
    </div>
    ${miniBars}
  `;
}

/**
 * Full Wissenskompass tab view.
 */
export function renderFullCompass(stats, readLog = []) {
  const donutSvg = buildDonutSvg(stats.activeCategories, 170, 20);

  const barsHtml = stats.distribution
    .map(
      (cat) => `
      <div class="compass-bar-row">
        <div class="compass-bar-row__top">
          <span class="compass-bar-row__name">
            <span class="compact-compass__dot" style="background:${cat.color};"></span>
            <span>${escapeHtml(cat.name)}</span>
          </span>
          <span class="compass-bar-row__count">${cat.count} ${cat.count === 1 ? 'Artikel' : 'Artikel'} (${cat.percent}%)</span>
        </div>
        <div class="compass-bar-row__track">
          <div class="compass-bar-row__fill" style="width:${cat.percent}%;background:${cat.color};"></div>
        </div>
      </div>`
    )
    .join('');

  const historyHtml = readLog.length
    ? `
      <div class="section-block">
        <div class="section-block__header">
          <h2 class="section-block__title">Gelesene Impulse</h2>
          <span class="section-block__hint">${readLog.length} insgesamt</span>
        </div>
        <div class="read-history-list">
          ${readLog
            .slice(0, 15)
            .map((entry) => {
              const cat = getCategoryById(entry.categoryId);
              const dateLabel = new Date(entry.readAt).toLocaleDateString('de-DE', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              });
              return `
                <div class="read-history-item">
                  <div style="min-width:0;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                      <span class="badge badge--category" style="--cat-color:${cat.color};">
                        <span class="badge__dot"></span>${escapeHtml(cat.shortName)}
                      </span>
                      <span style="font-size:0.74rem;color:var(--text-muted);">${dateLabel} · ${entry.readingMinutes || 4} Min.</span>
                    </div>
                    <div style="font-family:var(--font-display);font-size:1.1rem;font-weight:500;">${escapeHtml(entry.title)}</div>
                  </div>
                  ${
                    entry.snapshot
                      ? `<button type="button" class="btn btn--ghost btn--sm" data-open-read-id="${escapeHtml(entry.id)}">Öffnen</button>`
                      : ''
                  }
                </div>`;
            })
            .join('')}
        </div>
      </div>`
    : `
      <div class="section-block">
        <div class="empty-state">
          <div class="empty-state__icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></svg>
          </div>
          <h3>Dein Wissenskompass wartet auf den Start</h3>
          <p>Tippe am Ende eines Beitrags auf „Artikel als gelesen markieren“, um deine Lesezeit und deine Themenverteilung sichtbar zu machen.</p>
          <button type="button" class="btn btn--primary" data-tab-jump="heute">Zum heutigen Artikel</button>
        </div>
      </div>`;

  return `
    <div class="compass-stats-grid">
      <div class="stat-card">
        <div class="stat-card__value">${stats.totalCount}</div>
        <div class="stat-card__label">Gelesene 3–5-Min.-Impulse</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__value">${stats.totalMinutes} <span style="font-size:1.05rem;">Min.</span></div>
        <div class="stat-card__label">Gesamte Lesezeit</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__value">${stats.exploredCategoriesCount}<span style="font-size:1.1rem;color:var(--text-muted);">/${CATEGORIES.length}</span></div>
        <div class="stat-card__label">Entdeckte Themengebiete</div>
      </div>
      <div class="stat-card">
        <div class="stat-card__value">${stats.bookmarkCount}</div>
        <div class="stat-card__label">Im Merk-Archiv</div>
      </div>
    </div>

    <div class="compass-visual-card">
      <div class="compass-donut">
        ${donutSvg}
        <div class="compass-donut__center">
          <span class="compass-donut__num">${stats.totalCount}</span>
          <span class="compass-donut__sub">${stats.totalCount === 1 ? 'Impuls' : 'Impulse'}</span>
        </div>
      </div>
      <div class="compass-bars">
        ${barsHtml}
      </div>
    </div>

    ${historyHtml}
  `;
}
