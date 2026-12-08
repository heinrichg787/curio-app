/**
 * German Wikipedia API Client (de.wikipedia.org, CORS origin=*, no API key)
 * Supports:
 *  - Featured Article of the Day (REST Featured Feed + Exzellent fallback)
 *  - Substantial Random Impulse (>= 400 clean words, no stubs/lists/disambiguations)
 *  - Curated Topic Discovery
 *  - Built-in offline fallback article if device has no connectivity
 */

import { CATEGORIES, getCategoryById } from './categories.js';
import { countCleanWords, formatMagazineArticle } from './editor.js';
import { getTodayKey } from './storage.js';

const WIKI_ACTION_API = 'https://de.wikipedia.org/w/api.php';
const WIKI_REST_API = 'https://de.wikipedia.org/api/rest_v1';

async function fetchJSON(url, timeoutMs = 11000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches full plaintext extract, lead image, description, and categories
 * for a single German Wikipedia article title.
 */
export async function fetchArticleByTitle(title, sourceType = 'featured') {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    redirects: '1',
    prop: 'extracts|pageimages|categories|info|description',
    explaintext: '1',
    exsectionformat: 'wiki',
    piprop: 'thumbnail|original',
    pithumbsize: '1200',
    clshow: '!hidden',
    cllimit: '25',
    inprop: 'url',
    titles: title,
  });

  const data = await fetchJSON(`${WIKI_ACTION_API}?${params.toString()}`);
  const page = data?.query?.pages?.[0];
  if (!page || page.missing || !page.extract) {
    throw new Error(`Artikel „${title}“ konnte nicht geladen werden.`);
  }

  const image = page.thumbnail?.source
    ? {
        src: page.thumbnail.source,
        width: page.thumbnail.width,
        height: page.thumbnail.height,
        alt: page.title,
      }
    : null;

  const categories = (page.categories || []).map((c) => c.title.replace(/^Kategorie:/, ''));

  return {
    raw: {
      id: page.pageid,
      title: page.title,
      description: page.description || '',
      extract: page.extract,
      categories,
      image,
      url: page.fullurl,
      sourceType,
    },
    cleanWords: countCleanWords(page.extract),
  };
}

/**
 * Loads today's "Artikel des Tages" from the German Wikipedia Featured Feed.
 * Gracefully falls back to deterministic Exzellent article if date has no feed entry,
 * and finally to a rich built-in offline article if offline.
 */
export async function loadFeaturedArticleOfTheDay() {
  const now = new Date();
  const candidatesToTry = [
    now,
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
  ];

  // 1) Primary: Wikimedia REST Featured Feed (de.wikipedia.org)
  for (const dateObj of candidatesToTry) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    try {
      const feed = await fetchJSON(`${WIKI_REST_API}/feed/featured/${y}/${m}/${d}`, 8000);
      const tfaTitle = feed?.tfa?.titles?.canonical || feed?.tfa?.title;
      if (tfaTitle) {
        const result = await fetchArticleByTitle(tfaTitle, 'featured');
        if (result.cleanWords >= 350) {
          return formatMagazineArticle(result.raw);
        }
      }
    } catch {
      // Continue to fallback
    }
  }

  // 2) Fallback: Deterministic pick for today from German Wikipedia "Exzellent" articles
  try {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      origin: '*',
      list: 'categorymembers',
      cmtitle: 'Kategorie:Wikipedia:Exzellent',
      cmnamespace: '0',
      cmlimit: '80',
    });
    const catData = await fetchJSON(`${WIKI_ACTION_API}?${params.toString()}`, 9000);
    const members = (catData?.query?.categorymembers || []).filter(
      (m) => !/^Liste\s/i.test(m.title)
    );
    if (members.length > 0) {
      const dateStr = getTodayKey();
      let hash = 0;
      for (let i = 0; i < dateStr.length; i++) {
        hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
      }
      const chosen = members[hash % members.length];
      const result = await fetchArticleByTitle(chosen.title, 'featured');
      return formatMagazineArticle(result.raw);
    }
  } catch {
    // Continue to offline fallback
  }

  // 3) Offline Fallback
  return formatMagazineArticle(OFFLINE_FALLBACK_ARTICLE);
}

/**
 * Loads a substantial random German Wikipedia article (>= 400 clean words).
 * Filters out stubs, lists, calendar dates, and disambiguation pages automatically.
 */
export async function loadRandomSubstantialArticle(excludeIds = new Set()) {
  const MIN_WORDS = 400;

  for (let round = 0; round < 4; round++) {
    try {
      const batchParams = new URLSearchParams({
        action: 'query',
        format: 'json',
        formatversion: '2',
        origin: '*',
        generator: 'random',
        grnnamespace: '0',
        grnlimit: '20',
        prop: 'info|pageprops|description',
      });

      const batchData = await fetchJSON(`${WIKI_ACTION_API}?${batchParams.toString()}`, 9000);
      const pages = batchData?.query?.pages || [];

      const candidates = pages
        .filter((p) => {
          if (!p || p.missing) return false;
          if (excludeIds.has(String(p.pageid))) return false;
          if (p.pageprops && 'disambiguation' in p.pageprops) return false;
          if (/^(Liste\s|Begriffsklärung|\d{1,2}\.\s+(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)|\d{3,4}$)/i.test(p.title)) {
            return false;
          }
          // Byte length >= 5200 reliably correlates with >= 400 prose words
          return (p.length || 0) >= 5200;
        })
        // Prefer rich mid-sized editorial articles (7KB-55KB)
        .sort((a, b) => {
          const score = (len) => (len >= 7000 && len <= 55000 ? 0 : Math.abs(len - 20000));
          return score(a.length) - score(b.length);
        });

      for (const cand of candidates.slice(0, 4)) {
        try {
          const res = await fetchArticleByTitle(cand.title, 'random');
          if (res.cleanWords >= MIN_WORDS) {
            return formatMagazineArticle(res.raw);
          }
        } catch {
          // Try next candidate
        }
      }
    } catch {
      // Retry next round
    }
  }

  // Fallback to curated random seed if random API had an unlucky streak
  const allSeeds = CATEGORIES.flatMap((c) => c.wikiSearchSeeds);
  const seed = allSeeds[Math.floor(Math.random() * allSeeds.length)];
  try {
    const res = await fetchArticleByTitle(seed, 'random');
    return formatMagazineArticle(res.raw);
  } catch {
    return formatMagazineArticle({ ...OFFLINE_FALLBACK_ARTICLE, sourceType: 'random' });
  }
}

/**
 * Loads a substantial article tailored to a chosen Curio knowledge domain.
 */
export async function loadTopicArticle(categoryId, excludeIds = new Set()) {
  const cat = getCategoryById(categoryId);
  const shuffled = [...cat.wikiSearchSeeds].sort(() => Math.random() - 0.5);

  for (const seed of shuffled.slice(0, 5)) {
    try {
      const res = await fetchArticleByTitle(seed, 'topic');
      if (res.cleanWords >= 400 && !excludeIds.has(String(res.raw.id))) {
        const formatted = formatMagazineArticle(res.raw);
        formatted.categoryId = categoryId;
        return formatted;
      }
    } catch {
      // Try next seed
    }
  }

  return loadRandomSubstantialArticle(excludeIds);
}

const OFFLINE_FALLBACK_ARTICLE = {
  id: 'offline-voyager-1',
  title: 'Voyager 1',
  description: 'Raumsonde der NASA und das am weitesten von der Erde entfernte von Menschen geschaffene Objekt',
  categories: ['Raumfahrt', 'Astronomie', 'NASA-Raumsonde', 'Wissenschaft'],
  url: 'https://de.wikipedia.org/wiki/Voyager_1',
  sourceType: 'featured',
  image: null,
  extract: `Voyager 1 ist eine unbemannte Raumsonde der US-amerikanischen Raumfahrtbehörde NASA, die am 5. September 1977 gestartet wurde, um das äußere Sonnensystem und anschließend den interstellaren Raum zu erforschen. Seit dem 25. August 2012 befindet sich die Sonde als erstes von Menschen geschaffenes Objekt außerhalb der Heliosphäre im interstellaren Medium und sendet weiterhin wissenschaftliche Messdaten zur Erde.

Die Mission nutzte eine seltene Planetenkonstellation aus, die nur etwa alle 176 Jahre auftritt und es erlaubte, mehrere Gasriesen nacheinander mithilfe von Swing-by-Manövern zu besuchen. Ursprünglich war die Betriebszeit der Sonde lediglich auf rund fünf Jahre ausgelegt, doch dank robuster Technik und sparsamer Energieverwaltung arbeitet Voyager 1 noch nach fast fünf Jahrzehnten.

== Entdeckungen bei Jupiter und Saturn ==
Im März 1979 passierte Voyager 1 den Gasriesen Jupiter und lieferte erstmals hochauflösende Aufnahmen der wirbelnden Wolkenbänder sowie des Großen Roten Flecks. Die wohl überraschendste Entdeckung gelang jedoch nicht auf dem Planeten selbst, sondern auf seinem Mond Io: Dort fotografierte die Sonde erstmals aktiven Vulkanismus außerhalb der Erde. Die Gezeitenkräfte Jupiters kneten das Innere des Mondes so stark durch, dass Schwefelvulkane Hunderte Kilometer hohe Fontänen ins All schleudern.

Im November 1980 erreichte Voyager 1 das Saturnsystem und enthüllte die außergewöhnliche Komplexität seiner Ringe, die aus tausenden feinen Einzelstrukturen und unzähligen Eisbrocken bestehen. Besonders im Fokus stand der größte Saturnmond Titan, der von einer dichten, stickstoffreichen Atmosphäre umhüllt ist. Da die Flugbahn so gewählt wurde, dass die Sonde Titan sehr nahe kam, wurde sie anschließend aus der Bahnebene der Planeten nach Norden abgelenkt und konnte Uranus und Neptun nicht mehr anfliegen.

== Der Blick zurück und die Goldene Schallplatte ==
Am 14. Februar 1990 drehte Voyager 1 auf Anregung des Astronomen Carl Sagan noch einmal ihre Kamera in Richtung des inneren Sonnensystems. Aus rund sechs Milliarden Kilometern Entfernung entstand das berühmte Familienporträt der Planeten, auf dem die Erde lediglich als winziger, blassblauer Punkt in einem Sonnenstrahl erscheint. Dieses Bild prägte als „Pale Blue Dot“ das moderne Bewusstsein für die Zerbrechlichkeit unseres Planeten nachhaltig.

An Bord der Raumsonde befindet sich zudem die Voyager Golden Record, eine vergoldete Datenplatte aus Kupfer. Sie enthält 115 analog codierte Bilder, Naturgeräusche wie Walgesänge und Regen, Musikstücke von Johann Sebastian Bach bis Chuck Berry sowie Grußbotschaften in 55 Sprachen. Die Platte ist als kulturelle Flaschenpost gedacht, die über Millionen von Jahren durch die Milchstraße treiben wird.

== Reise durch den interstellaren Raum ==
Heute ist Voyager 1 mehr als 24 Milliarden Kilometer von der Erde entfernt, sodass ein Funksignal selbst mit Lichtgeschwindigkeit über 22 Stunden für eine Strecke benötigt. Die Energie liefern drei Radionuklidbatterien, deren Leistung durch den radioaktiven Zerfall von Plutonium kontinuierlich abnimmt. Um die verbliebenen Instrumente so lange wie möglich betriebsbereit zu halten, schalteten Ingenieure schrittweise Heizungen und nicht mehr benötigte Systeme ab. Jede noch empfangene Messung aus dieser fernen Grenzregion erweitert unser Verständnis darüber, wie der Sonnenwind auf den Raum zwischen den Sternen trifft.`,
};
