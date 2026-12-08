/**
 * Curio Editorial Categories & Wikipedia Classifier
 */

export const CATEGORIES = [
  {
    id: 'wissenschaft',
    name: 'Wissenschaft & Natur',
    shortName: 'Wissenschaft',
    color: '#2A7B76',
    description: 'Physik, Biologie, Astronomie, Medizin und Naturphänomene',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v5.4a2 2 0 0 1-.5 1.3L4.4 16a3 3 0 0 0 2.3 5h10.6a3 3 0 0 0 2.3-5l-5.1-6.3a2 2 0 0 1-.5-1.3V3"/><path d="M7 15h10"/></svg>`,
    keywords: [
      'physik', 'biologie', 'chemie', 'astronomie', 'medizin', 'natur', 'evolution',
      'tier', 'pflanze', 'vogel', 'fisch', 'insekt', 'säugetier', 'planet', 'stern',
      'galaxie', 'genetik', 'ökologie', 'klima', 'geologie', 'mineral', 'artenschutz',
      'forschung', 'wissenschaft', 'mathematik', 'anatomie', 'neuro', 'pilz', 'ozean',
      'molekül', 'element', 'quanten', 'fossil', 'dinosaurier', 'vulkan', 'botanik', 'zoologie'
    ],
    wikiSearchSeeds: [
      'Quantenmechanik', 'Tiefsee', 'Bienen', 'Schwarzes Loch', 'Fotosynthese',
      'Komet', 'Plattentektonik', 'Korallenriff', 'Biolumineszenz', 'Polarlicht',
      'Humboldtstrom', 'Sequoia', 'Voyager 1', 'DNA', 'Schwarmintelligenz'
    ],
  },
  {
    id: 'geschichte',
    name: 'Geschichte',
    shortName: 'Geschichte',
    color: '#A15B2C',
    description: 'Antike, Mittelalter, Epochen, Entdeckungen und Zeitgeschichte',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><polygon points="12 2 20 7 4 7 12 2"/></svg>`,
    keywords: [
      'geschichte', 'antike', 'mittelalter', 'jahrhundert', 'krieg', 'reich', 'kaiser',
      'könig', 'archäologie', 'historisch', 'epoche', 'revolution', 'kolonie', 'dynastie',
      'römisch', 'griechisch', 'ägypten', 'renaissance', 'reformation', 'preußen',
      'habsburg', 'weimar', 'ddr', 'ns-zeit', 'weltkrieg', 'expedition', 'entdecker',
      'burg', 'kloster', 'schlacht', 'frieden', 'vertrag', 'chronik', 'altertum'
    ],
    wikiSearchSeeds: [
      'Seidenstraße', 'Hanse', 'Bibliothek von Alexandria', 'Pompeji', 'Buchdruck',
      'Gutenberg-Bibel', 'Machu Picchu', 'Römisches Reich', 'Wiener Kongress',
      'Industrielle Revolution', 'Antikythera', 'Himmelsscheibe von Nebra', 'Bauhaus'
    ],
  },
  {
    id: 'kultur',
    name: 'Kultur & Kunst',
    shortName: 'Kultur',
    color: '#8D4978',
    description: 'Literatur, Musik, Architektur, Film und bildende Kunst',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z"/></svg>`,
    keywords: [
      'kunst', 'musik', 'literatur', 'architektur', 'film', 'theater', 'oper', 'malerei',
      'maler', 'komponist', 'schriftsteller', 'roman', 'gedicht', 'museum', 'skulptur',
      'fotografie', 'design', 'kultur', 'denkmal', 'kirche', 'kathedrale', 'schloss',
      'symphonie', 'jazz', 'klassik', 'künstler', 'ausstellung', 'sprache', 'mythologie',
      'kulinarik', 'kino', 'regisseur', 'baukunst', 'orchester', 'instrument'
    ],
    wikiSearchSeeds: [
      'Impressionismus', 'Jugendstil', 'Kintsugi', 'Origami', 'Stradivari',
      'Elbphilharmonie', 'Sagrada Família', 'Stummfilm', 'Haiku', 'Fresco',
      'Caspar David Friedrich', 'Goldener Schnitt', 'Typografie'
    ],
  },
  {
    id: 'technik',
    name: 'Technik & Innovation',
    shortName: 'Technik',
    color: '#3B669B',
    description: 'Ingenieurskunst, Informatik, Raumfahrt und Erfindungen',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>`,
    keywords: [
      'technik', 'technologie', 'informatik', 'computer', 'software', 'raumfahrt',
      'eisenbahn', 'luftfahrt', 'schiff', 'brücke', 'maschine', 'motor', 'energie',
      'elektrotechnik', 'invention', 'erfindung', 'robotik', 'internet', 'algorithmus',
      'künstliche intelligenz', 'satellit', 'rakete', 'kraftwerk', 'telekommunikation',
      'optik', 'laser', 'halbleiter', 'fahrzeug', 'verkehr', 'ingenieur', 'uhr', 'tunnel'
    ],
    wikiSearchSeeds: [
      'James-Webb-Weltraumteleskop', 'Gotthard-Basistunnel', 'Enigma (Maschine)',
      'Dampfmaschine', 'Transistor', 'GPS', 'Internationale Raumstation',
      'Photovoltaik', 'Magnetschwebebahn', 'Glasfaserkabel', 'Chronometer', 'Turingmaschine'
    ],
  },
  {
    id: 'geografie',
    name: 'Geografie & Welt',
    shortName: 'Geografie',
    color: '#3A7D58',
    description: 'Landschaften, Städte, Inseln, Flüsse und Regionen der Erde',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    keywords: [
      'geografie', 'geographie', 'stadt', 'insel', 'fluss', 'berg', 'gebirge', 'meer',
      'see', 'wüste', 'nationalpark', 'region', 'gemeinde', 'landkreis', 'provinz',
      'hauptstadt', 'kontinent', 'halbinsel', 'tal', 'gletscher', 'küste', 'archipel',
      'alpen', 'ozean', 'staat', 'landschaft', 'ort', 'dorf', 'metropole', 'fjord'
    ],
    wikiSearchSeeds: [
      'Galápagos-Inseln', 'Atacamawüste', 'Baikalsee', 'Island', 'Venedig',
      'Amazonas', 'Fjord', 'Grönland', 'Namib', 'Dolomiten', 'Kyōto', 'Patagonien'
    ],
  },
  {
    id: 'gesellschaft',
    name: 'Gesellschaft & Politik',
    shortName: 'Gesellschaft',
    color: '#B84A2E',
    description: 'Wirtschaft, Recht, Demokratie, Medien und sozialer Wandel',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
    keywords: [
      'politik', 'gesellschaft', 'wirtschaft', 'recht', 'demokratie', 'verfassung',
      'parlament', 'bildung', 'universität', 'soziologie', 'medien', 'journalismus',
      'handel', 'finanz', 'währung', 'menschenrechte', 'organisation', 'bewegung',
      'diplomatie', 'gesetz', 'gericht', 'europa', 'vereinte nationen', 'stadtplanung',
      'arbeit', 'sport', 'olympia', 'verein'
    ],
    wikiSearchSeeds: [
      'Gewaltenteilung', 'Bretton-Woods-System', 'Menschenrechte', 'Genossenschaft',
      'Wohlfahrtsstaat', 'Öffentlich-rechtlicher Rundfunk', 'UNESCO-Welterbe',
      'Freihandel', 'Nachhaltigkeit', 'Urbanisierung', 'Europäische Union'
    ],
  },
  {
    id: 'ideen',
    name: 'Philosophie & Ideen',
    shortName: 'Philosophie',
    color: '#826A31',
    description: 'Denkschulen, Ethik, Psychologie, Logik und Weltbilder',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>`,
    keywords: [
      'philosophie', 'ethik', 'psychologie', 'logik', 'erkenntnis', 'bewusstsein',
      'aufklärung', 'stoizismus', 'existenzialismus', 'religion', 'theologie', 'idee',
      'gedankenexperiment', 'utopie', 'ästhetik', 'semiotik', 'wahrnehmung', 'gedächtnis',
      'kognition', 'moral', 'vernunft', 'metaphysik', 'humanismus', 'paradoxon'
    ],
    wikiSearchSeeds: [
      'Stoa', 'Höhlengleichnis', 'Aufklärung', 'Kategorischer Imperativ',
      'Ockhams Rasiermesser', 'Kognitive Verzerrung', 'Flow (Psychologie)',
      'Gedankenexperiment', 'Humanismus', 'Sokratische Methode', 'Schiff des Theseus'
    ],
  },
];

export function getCategoryById(id) {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}

/**
 * Classifies a German Wikipedia article into one of Curio's 7 editorial categories.
 */
export function classifyArticle({ title = '', description = '', categories = [], extract = '' }) {
  const catText = categories.join(' ').toLowerCase();
  const metaText = `${title} ${description}`.toLowerCase();
  const bodySample = extract.slice(0, 1200).toLowerCase();

  let bestId = 'gesellschaft';
  let bestScore = -1;

  for (const cat of CATEGORIES) {
    let score = 0;
    for (const kw of cat.keywords) {
      if (catText.includes(kw)) score += 4;
      if (metaText.includes(kw)) score += 3;
      if (bodySample.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = cat.id;
    }
  }

  // Fallback if zero keyword matches
  if (bestScore <= 0) {
    return 'kultur';
  }
  return bestId;
}
