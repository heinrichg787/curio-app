/**
 * Curio Editorial Magazine Formatter
 * Transforms raw German Wikipedia plaintext into a polished 3-5 minute
 * magazine feature (550-850 words) with structured subheadings, 1-2 pull-quotes,
 * 1-2 Kurz-Fakt / Wusstest-du-schon boxes, and a crisp 1-sentence Kernaussage.
 */

import { classifyArticle } from './categories.js';

const SKIP_SECTIONS = new Set([
  'siehe auch',
  'literatur',
  'weblinks',
  'einzelnachweise',
  'quellen',
  'anmerkungen',
  'normdaten',
  'belege',
  'fußnoten',
  'filmografie',
  'diskografie',
  'bibliografie',
  'werke',
  'schriften',
  'veröffentlichungen',
  'auszeichnungen und ehrungen',
  'ehrungen',
  'mitglieder',
  'liste',
  'tabellen',
  'bildergalerie',
  'galerie',
]);

const FACT_SIGNALS = [
  /\b(1[0-9]{3}|20[0-2][0-9])\b/,
  /\b(erste|erster|erstes|größte|größter|älteste|ältestes|längste|höchste|tiefste|einzige|weltweit|rekord|unesco|nobelpreis|millionen|milliarden|kilometer|meter|prozent|jahrhundert|entdeckt|erfunden|gegründet|benannt)\b/i,
];

function countWords(text) {
  if (!text) return 0;
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

function cleanLine(text) {
  return text
    .replace(/\[\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits German prose into sentences while preserving common German abbreviations.
 */
export function splitSentences(text) {
  if (!text) return [];
  const placeholder = '__DOT__';
  const protectedText = text.replace(
    /\b(z\.B|d\.h|u\.a|bzw|ca|usw|vgl|Nr|Dr|Prof|St|Chr|Jh|Mio|Mrd|Abb|S|Bd|Hrsg|ggf|inkl|zzgl|etwa|geb|gest|lat|griech|engl|franz|ital|dt)\./gi,
    `$1${placeholder}`
  ).replace(/(\b\d{1,2})\.(?=\s+(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jahrhundert|Jh))/gi, `$1${placeholder}`);

  return protectedText
    .split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„"‚'])/)
    .map((s) => s.replaceAll(placeholder, '.').trim())
    .filter((s) => s.length > 12);
}

/**
 * Parses Wikipedia `explaintext=1&exsectionformat=wiki` into clean sections.
 */
function parseWikiSections(extract) {
  const lines = extract.split(/\r?\n/);
  const sections = [{ heading: null, level: 2, paragraphs: [] }];
  let current = sections[0];
  let skipping = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headingMatch = line.match(/^(={2,4})\s*(.+?)\s*\1$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const heading = headingMatch[2].trim();
      const lower = heading.toLowerCase();

      if (level === 2 && (SKIP_SECTIONS.has(lower) || [...SKIP_SECTIONS].some((s) => lower.startsWith(s)))) {
        skipping = true;
        continue;
      }
      if (level === 2) {
        skipping = false;
      }
      if (skipping) continue;

      current = { heading, level: Math.min(level, 3), paragraphs: [] };
      sections.push(current);
      continue;
    }

    if (skipping) continue;

    const cleaned = cleanLine(line);
    // Filter out tiny list stubs, coordinates, or bare labels
    if (cleaned.length < 48) continue;
    if (/^(Koordinaten|Karte|Bild|Datei):/i.test(cleaned)) continue;

    current.paragraphs.push(cleaned);
  }

  return sections.filter((s, idx) => idx === 0 || s.paragraphs.length > 0);
}

/**
 * Strips heavy encyclopedic parentheticals (pronunciation, IPA, birth/death details)
 * for a sleek magazine-style single-sentence takeaway.
 */
function buildTakeaway(leadParagraph, title, description) {
  const sentences = splitSentences(leadParagraph || '');
  let candidate = sentences[0] || '';

  // Remove nested or long parenthetical blocks like "(IPA..., * 1844; † 1900)"
  candidate = candidate
    .replace(/\s*\([^()]{12,180}\)/g, '')
    .replace(/\s*\([^()]{6,120}\)/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (countWords(candidate) < 8 && sentences[1]) {
    candidate = `${candidate} ${sentences[1]}`.trim();
  }

  if (countWords(candidate) > 34) {
    const cut = candidate.slice(0, 210);
    const lastComma = cut.lastIndexOf(',');
    const lastSpace = cut.lastIndexOf(' ');
    candidate = `${cut.slice(0, lastComma > 120 ? lastComma : lastSpace).replace(/[,;:\-–]+$/, '')}.`;
  }

  if (!candidate || countWords(candidate) < 6) {
    return description
      ? `${title}: ${description.charAt(0).toUpperCase()}${description.slice(1).replace(/\.$/, '')}.`
      : `${title} ist ein faszinierendes Thema aus der deutschsprachigen Wissenswelt.`;
  }

  if (!/[.!?]$/.test(candidate)) candidate += '.';
  return candidate;
}

/**
 * Selects 1-2 compelling pull-quotes from the curated prose.
 */
function extractPullQuotes(paragraphs, usedSet) {
  const candidates = [];

  for (let i = 1; i < paragraphs.length; i++) {
    const sentences = splitSentences(paragraphs[i]);
    for (const s of sentences) {
      const wc = countWords(s);
      if (wc < 13 || wc > 28) continue;
      if (usedSet.has(s)) continue;
      if (/[()[\]{}]/.test(s)) continue;
      if (/^(Siehe|Vgl\.|Beispiel|Hinweis|Abbildung)/i.test(s)) continue;

      let score = 0;
      if (wc >= 16 && wc <= 24) score += 3;
      if (/bedeut|einfluss|prägte|wandel|entdeck|erstaun|einzig|revolution|symbol|gilt als|wurde zum|verändert|zeigt|ermöglicht/i.test(s)) {
        score += 4;
      }
      if (!/\d{4}.*\d{4}/.test(s)) score += 2; // avoid date-stuffed dry listings
      if (s.includes('„') || s.includes('–') || s.includes(':')) score += 1;

      candidates.push({ text: s, score, paragraphIndex: i });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const chosen = [];
  for (const item of candidates) {
    if (chosen.length >= 2) break;
    // Keep quotes spaced apart in the article
    if (chosen.some((c) => Math.abs(c.paragraphIndex - item.paragraphIndex) < 2)) continue;
    chosen.push(item);
    usedSet.add(item.text);
  }

  // Fallback if article was short and strict filters skipped everything
  if (chosen.length === 0 && paragraphs.length > 1) {
    const fallbackSentences = splitSentences(paragraphs.slice(1).join(' '))
      .filter((s) => countWords(s) >= 10 && countWords(s) <= 32 && !usedSet.has(s));
    if (fallbackSentences[0]) {
      chosen.push({ text: fallbackSentences[0], score: 1, paragraphIndex: 1 });
      usedSet.add(fallbackSentences[0]);
    }
  }

  return chosen;
}

/**
 * Selects 1-2 crisp factual highlights ("Kurz-Fakt" / "Wusstest du schon?").
 * Searches the ENTIRE article (including sections trimmed out of the main 550-850w flow)
 * so fact boxes add genuine bonus knowledge without feeling repetitive!
 */
function extractFactBoxes(allParagraphs, curatedParagraphs, usedSet) {
  const curatedSet = new Set(curatedParagraphs);
  const candidates = [];

  for (const para of allParagraphs) {
    const isBonusSection = !curatedSet.has(para);
    const sentences = splitSentences(para);
    for (const s of sentences) {
      const wc = countWords(s);
      if (wc < 11 || wc > 34) continue;
      if (usedSet.has(s)) continue;
      if (/^(Siehe|Vgl\.|In dieser|Dieser Abschnitt)/i.test(s)) continue;

      let score = isBonusSection ? 4 : 1;
      if (FACT_SIGNALS[0].test(s)) score += 3;
      if (FACT_SIGNALS[1].test(s)) score += 4;
      if (/\d+\s*(%|Prozent|Meter|Kilometer|Jahre|Tonnen|Grad|Millionen|Milliarden)/i.test(s)) score += 3;
      if (/\(/.test(s)) score -= 1;

      if (score >= 4) {
        candidates.push({ text: s, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const labels = [
    { kind: 'fact', label: 'Kurz-Fakt' },
    { kind: 'curious', label: 'Wusstest du schon?' },
  ];

  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= 2) break;
    // Avoid near-duplicate wording
    const prefix = cand.text.slice(0, 28).toLowerCase();
    if (chosen.some((c) => c.text.slice(0, 28).toLowerCase() === prefix)) continue;

    const meta = labels[chosen.length];
    chosen.push({
      kind: meta.kind,
      label: meta.label,
      text: cand.text,
    });
    usedSet.add(cand.text);
  }

  // Ensure at least 1 fact box even for narrative articles
  if (chosen.length === 0 && allParagraphs.length > 0) {
    const sentences = splitSentences(allParagraphs[Math.min(1, allParagraphs.length - 1)]);
    const fallback = sentences.find((s) => !usedSet.has(s) && countWords(s) >= 10) || sentences[0];
    if (fallback) {
      chosen.push({ kind: 'fact', label: 'Kurz-Fakt', text: fallback });
      usedSet.add(fallback);
    }
  }

  return chosen;
}

/**
 * Counts usable prose words in a raw Wikipedia extract (used to filter >= 400 word articles).
 */
export function countCleanWords(extract) {
  const sections = parseWikiSections(extract || '');
  let total = 0;
  for (const s of sections) {
    for (const p of s.paragraphs) total += countWords(p);
  }
  return total;
}

/**
 * Builds the complete Curio Magazine Article model ready for rendering & TTS.
 */
export function formatMagazineArticle(raw) {
  const {
    id,
    title,
    description = '',
    extract = '',
    categories = [],
    image = null,
    url = '',
    sourceType = 'featured',
  } = raw;

  const sections = parseWikiSections(extract);
  const allParagraphs = sections.flatMap((s) => s.paragraphs);

  // Target ideal reading length: 550–850 words (sweet spot ~720 words = ~4 min)
  const TARGET_MIN = 580;
  const TARGET_IDEAL = 760;
  const TARGET_MAX = 850;

  const selectedBlocks = [];
  const curatedParagraphs = [];
  let currentWords = 0;
  let headingCounter = 0;

  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const sec = sections[sIdx];
    if (currentWords >= TARGET_IDEAL && sIdx > 0) break;

    const sectionParagraphs = [];
    for (const para of sec.paragraphs) {
      const pWords = countWords(para);

      if (currentWords + pWords <= TARGET_MAX) {
        sectionParagraphs.push(para);
        curatedParagraphs.push(para);
        currentWords += pWords;
      } else if (currentWords < TARGET_MIN) {
        // Trim cleanly at sentence boundary to land neatly inside 550–850 words
        const sentences = splitSentences(para);
        const partial = [];
        for (const sent of sentences) {
          const sw = countWords(sent);
          if (currentWords + sw > TARGET_MAX && currentWords >= TARGET_MIN) break;
          partial.push(sent);
          currentWords += sw;
          if (currentWords >= TARGET_IDEAL) break;
        }
        if (partial.length > 0) {
          const joined = partial.join(' ');
          sectionParagraphs.push(joined);
          curatedParagraphs.push(joined);
        }
        break;
      } else {
        break;
      }
    }

    if (sectionParagraphs.length > 0) {
      if (sec.heading) {
        headingCounter += 1;
        selectedBlocks.push({
          type: 'heading',
          level: sec.level,
          text: sec.heading,
          id: `sec-${headingCounter}`,
        });
      }
      for (const p of sectionParagraphs) {
        selectedBlocks.push({ type: 'paragraph', text: p });
      }
    }
  }

  // Build takeaway, pull-quotes, and fact boxes
  const leadParagraph = curatedParagraphs[0] || allParagraphs[0] || '';
  const takeaway = buildTakeaway(leadParagraph, title, description);
  const usedSentences = new Set([takeaway]);

  const pullQuotes = extractPullQuotes(curatedParagraphs, usedSentences);
  const factBoxes = extractFactBoxes(allParagraphs, curatedParagraphs, usedSentences);

  // Interleave magazine elements (pull-quotes & fact boxes) gracefully into the reading flow
  const blocks = [];
  const paragraphIndices = selectedBlocks
    .map((b, i) => (b.type === 'paragraph' ? i : -1))
    .filter((i) => i >= 0);

  const insertions = new Map();
  const totalParas = paragraphIndices.length;

  // Place Fact Box 1 after ~25-30% of paragraphs
  if (factBoxes[0] && totalParas >= 2) {
    const targetIdx = paragraphIndices[Math.min(1, totalParas - 1)];
    insertions.set(targetIdx, [...(insertions.get(targetIdx) || []), { type: 'fact', ...factBoxes[0] }]);
  }

  // Place Pull-Quote 1 around ~45%
  if (pullQuotes[0] && totalParas >= 2) {
    const targetIdx = paragraphIndices[Math.max(1, Math.floor(totalParas * 0.45))];
    insertions.set(targetIdx, [...(insertions.get(targetIdx) || []), { type: 'quote', text: pullQuotes[0].text }]);
  }

  // Place Fact Box 2 around ~70%
  if (factBoxes[1] && totalParas >= 4) {
    const targetIdx = paragraphIndices[Math.min(totalParas - 1, Math.floor(totalParas * 0.72))];
    insertions.set(targetIdx, [...(insertions.get(targetIdx) || []), { type: 'fact', ...factBoxes[1] }]);
  }

  // Place Pull-Quote 2 around ~85% (only if enough paragraphs for breathing room)
  if (pullQuotes[1] && totalParas >= 5) {
    const targetIdx = paragraphIndices[Math.min(totalParas - 1, Math.floor(totalParas * 0.88))];
    insertions.set(targetIdx, [...(insertions.get(targetIdx) || []), { type: 'quote', text: pullQuotes[1].text }]);
  }

  let firstParagraphMarked = false;
  selectedBlocks.forEach((block, idx) => {
    if (block.type === 'paragraph' && !firstParagraphMarked) {
      blocks.push({ ...block, isLead: true });
      firstParagraphMarked = true;
    } else {
      blocks.push(block);
    }

    const extras = insertions.get(idx);
    if (extras) {
      for (const extra of extras) blocks.push(extra);
    }
  });

  // Ensure fact boxes & pull-quote still appear even on compact articles
  if (!blocks.some((b) => b.type === 'quote') && pullQuotes[0]) {
    blocks.push({ type: 'quote', text: pullQuotes[0].text });
  }
  if (!blocks.some((b) => b.type === 'fact') && factBoxes[0]) {
    blocks.push({ type: 'fact', ...factBoxes[0] });
  }

  // Compute reading metrics (~185 words/minute -> 550–850w = 3–5 min)
  const finalWordCount = currentWords + factBoxes.reduce((acc, f) => acc + countWords(f.text), 0);
  const readingMinutes = Math.max(3, Math.min(5, Math.round(finalWordCount / 185)));

  // Build subtitle from Wikipedia description or clean first clause
  const subtitle = description
    ? description.charAt(0).toUpperCase() + description.slice(1)
    : '';

  // Classify into Curio category
  const categoryId = classifyArticle({ title, description, categories, extract });

  // Build TOC for desktop rail
  const toc = blocks
    .filter((b) => b.type === 'heading')
    .map((b) => ({ id: b.id, text: b.text }));

  // Build clean sentence queue for German Web Speech API
  const speechSegments = [title];
  if (subtitle) speechSegments.push(subtitle);
  for (const b of blocks) {
    if (b.type === 'heading') {
      speechSegments.push(b.text);
    } else if (b.type === 'paragraph') {
      speechSegments.push(...splitSentences(b.text));
    } else if (b.type === 'fact') {
      speechSegments.push(`${b.label}: ${b.text}`);
    }
  }
  speechSegments.push(`Kernaussage in einem Satz: ${takeaway}`);

  return {
    id: String(id || title),
    title,
    subtitle,
    categoryId,
    sourceType,
    wordCount: finalWordCount,
    readingMinutes,
    image,
    url: url || `https://de.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    blocks,
    toc,
    takeaway,
    speechSegments,
    loadedAt: new Date().toISOString(),
  };
}
