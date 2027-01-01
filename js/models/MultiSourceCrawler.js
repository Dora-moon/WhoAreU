/**
 * @file MultiSourceCrawler.js
 * @description Two-Stage Multi-Source Character Discovery & Replenishment (Master Upgrade v2.1 — Phase 3).
 *
 * Sources:
 *   - Wikidata (Two-Stage):
 *       Stage 1: Candidate discovery (QID, label, P31 wd:Q5/wd:Q95074, P27, P21, P569/P570)
 *       Stage 2: Metadata enrichment (P18, wikibase:sitelinks, P106, P172, P140, P166, P1441)
 *   - Wikipedia: Regex noise gate + `pageprops=wikibase_item` entity-type verification
 *   - Fandom (24 Wikis): Per-wiki `characterCategories` config using `generator=categorymembers`
 *     with bounded subcategory traversal (replaces noisy `allpages`)
 *   - Jikan API v4: `q` searches treated as name/keyword lookup only; post-fetch metadata checks
 *     validate `hobby`/`weirdTrait` before accepting.
 *
 * Safety: per-filter-key cache, cooldown, concurrency limit, timeout, retry cap (HTTP 429 safe),
 *         `excludeKeys` applied post-fetch, and cross-source dedup by QID / mal_id / normalized title.
 */

import { evaluateCandidateMatch } from './ScoringEngine.js';

export const CRAWLER_CURSOR_KEY = 'wg_crawler_cursor_v1';
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// Wikipedia regex noise gate (rejects categories, lists, disambiguation, templates, events, etc.)
export const WIKI_NOISE_REGEX = /^(category:|thể loại:|list of\b|lists of\b|danh sách\b|template:|bản mẫu:|portal:|cổng thông tin:|help:|file:|tập tin:|wikipedia:|special:|module:|mô-đun:|draft:)/i;

export const WIKI_CATEGORIES = [
  // Historical EN
  { domain: 'en.wikipedia.org', category: '20th-century_scientists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: '21st-century_actors', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Olympic_medalists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Nobel_laureates', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Military_leaders', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Inventors', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Astronauts', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: '20th-century_philosophers', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: '20th-century_painters', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Classical_composers', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Film_directors', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Mathematicians', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Physicists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Chemists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Astronomers', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Explorers', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Architects', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Novelists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Monarchs', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'World_Cup_players', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Computer_scientists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Ancient_Greek_philosophers', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Roman_emperors', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Renaissance_painters', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: 'Female_scientists', universe: 'historical' },
  { domain: 'en.wikipedia.org', category: '21st-century_singers', universe: 'historical' },
  // Historical VI
  { domain: 'vi.wikipedia.org', category: 'Nhân_vật_lịch_sử_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Vua_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Tướng_lĩnh_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Nhà_văn_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Ca_sĩ_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Nhà_thơ_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Nhạc_sĩ_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Diễn_viên_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Cầu_thủ_bóng_đá_Việt_Nam', universe: 'historical' },
  { domain: 'vi.wikipedia.org', category: 'Nhà_khoa_học_Việt_Nam', universe: 'historical' },
  // Fictional EN
  { domain: 'en.wikipedia.org', category: 'Video_game_characters', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'Anime_and_manga_characters', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'Marvel_Comics_superheroes', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'DC_Comics_superheroes', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'Film_characters', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'Mythological_deities', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'Fictional_villains', universe: 'fictional' },
  { domain: 'en.wikipedia.org', category: 'Literary_characters', universe: 'fictional' }
];

// 24 Fandom Wikis with explicit `characterCategories` config for
// `generator=categorymembers` with bounded subcategory traversal.
export const FANDOM_WIKI_CONFIGS = Object.freeze([
  { slug: 'genshin-impact', characterCategories: ['Playable_Characters', 'Characters'] },
  { slug: 'honkai-star-rail', characterCategories: ['Playable_Characters', 'Characters'] },
  { slug: 'zenless-zone-zero', characterCategories: ['Agents', 'Characters'] },
  { slug: 'wutheringwaves', characterCategories: ['Resonators', 'Characters'] },
  { slug: 'leagueoflegends', characterCategories: ['Champions', 'Characters'] },
  { slug: 'valorant', characterCategories: ['Agents', 'Characters'] },
  { slug: 'naruto', characterCategories: ['Characters', 'Shinobi'] },
  { slug: 'onepiece', characterCategories: ['Characters', 'Pirates'] },
  { slug: 'dragonball', characterCategories: ['Characters', 'Saiyans'] },
  { slug: 'bleach', characterCategories: ['Characters', 'Shinigami'] },
  { slug: 'attackontitan', characterCategories: ['Characters', 'Soldiers'] },
  { slug: 'jujutsu-kaisen', characterCategories: ['Characters', 'Jujutsu_Sorcerers'] },
  { slug: 'kimetsu-no-yaiba', characterCategories: ['Characters', 'Demon_Slayers'] },
  { slug: 'marvel', characterCategories: ['Characters', 'Superheroes'] },
  { slug: 'dc', characterCategories: ['Characters', 'Heroes'] },
  { slug: 'starwars', characterCategories: ['Individuals', 'Jedi'] },
  { slug: 'harrypotter', characterCategories: ['Individuals', 'Wizards'] },
  { slug: 'lotr', characterCategories: ['Characters', 'Elves'] },
  { slug: 'witcher', characterCategories: ['Characters', 'Witchers'] },
  { slug: 'finalfantasy', characterCategories: ['Playable_Characters', 'Characters'] },
  { slug: 'zelda', characterCategories: ['Characters'] },
  { slug: 'sonic', characterCategories: ['Characters'] },
  { slug: 'myheroacademia', characterCategories: ['Characters', 'Pro_Heroes'] },
  { slug: 'jojo', characterCategories: ['Characters', 'Stand_Users'] }
]);

export const FANDOM_WIKIS = FANDOM_WIKI_CONFIGS.map(w => w.slug);

export function normalizeExternalTitleKey(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getExternalDedupId(candidate = {}) {
  if (candidate.qid || candidate.wikibase_item) {
    return `qid:${String(candidate.qid || candidate.wikibase_item).trim().toUpperCase()}`;
  }
  if (candidate.mal_id || (candidate.pageid && String(candidate.pageid).startsWith('mal_'))) {
    const id = candidate.mal_id || String(candidate.pageid).replace(/^mal_/, '');
    return `mal:${String(id).trim()}`;
  }
  return `title:${normalizeExternalTitleKey(candidate.enTitle || candidate.name || candidate.title || '')}`;
}

export function freshCrawlerCursor() {
  return {
    sourceIdx: 0,
    categoryIdx: 0,
    fandomIdx: 0,
    outlinkIdx: 0,
    letterIdx: 0,
    jikanPage: 1,
    wikiOffset: 0,
    cycleCount: 0,
    lastSource: null,
    lastCategory: null,
    lastFandom: null,
    lastLetter: null,
    lastRun: 0
  };
}

export function loadCrawlerCursor() {
  try {
    if (typeof localStorage === 'undefined') return freshCrawlerCursor();
    const raw = localStorage.getItem(CRAWLER_CURSOR_KEY);
    if (!raw) return freshCrawlerCursor();
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return freshCrawlerCursor();
    return {
      ...freshCrawlerCursor(),
      sourceIdx: Number(obj.sourceIdx) || 0,
      categoryIdx: Number(obj.categoryIdx) || 0,
      fandomIdx: Number(obj.fandomIdx) || 0,
      outlinkIdx: Number(obj.outlinkIdx) || 0,
      letterIdx: Number(obj.letterIdx) || 0,
      jikanPage: Math.max(1, Number(obj.jikanPage) || 1),
      wikiOffset: Number(obj.wikiOffset) || 0,
      cycleCount: Number(obj.cycleCount) || 0,
      lastSource: obj.lastSource || null,
      lastCategory: obj.lastCategory || null,
      lastFandom: obj.lastFandom || null,
      lastLetter: obj.lastLetter || null,
      lastRun: Number(obj.lastRun) || 0
    };
  } catch (e) {
    return freshCrawlerCursor();
  }
}

export function saveCrawlerCursor(cursor) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CRAWLER_CURSOR_KEY, JSON.stringify(cursor));
  } catch (e) {}
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export class MultiSourceCrawler {
  constructor(wikiModel) {
    this.wikiModel = wikiModel;
    this.cursor = loadCrawlerCursor();
    this.MAX_REQUESTS_PER_CYCLE = 3;
    this.MAX_CONCURRENCY = 2;
    this.STAGGER_MS = 250;
    this.MAX_RETRIES = 2;
    this.FILTER_CACHE_TTL_MS = 5 * 60 * 1000;
    this.FILTER_COOLDOWN_MS = 4000;
    this.MAX_SUBCATEGORY_DEPTH = 1;
    this._filterCache = new Map();       // filterKey -> { ts, results }
    this._filterCooldowns = new Map();   // filterKey -> lastRunTs
    this._activeRequests = 0;
  }

  _buildFilterCacheKey(inputs = {}) {
    return JSON.stringify({
      universe: inputs.universe || 'historical',
      country: inputs.country || 'any',
      gender: inputs.tgender || inputs.gender || 'any',
      eraFrom: inputs.eraFrom ?? null,
      eraTo: inputs.eraTo ?? null,
      ethnicity: inputs.ethnicity || 'any',
      religion: inputs.religion || 'any',
      hobby: String(inputs.hobbies || inputs.hobby || inputs.trait || '').toLowerCase().trim()
    });
  }

  _isInCooldown(filterKey) {
    const last = this._filterCooldowns.get(filterKey) || 0;
    return Date.now() - last < this.FILTER_COOLDOWN_MS;
  }

  async _withRetryAndConcurrency(fn) {
    let attempt = 0;
    while (this._activeRequests >= this.MAX_CONCURRENCY) {
      await sleep(50);
    }
    this._activeRequests++;
    try {
      while (true) {
        try {
          return await fn();
        } catch (err) {
          if (err && err.message === 'rate limited') throw err;
          if (attempt >= this.MAX_RETRIES) throw err;
          attempt++;
          await sleep(250 * attempt);
        }
      }
    } finally {
      this._activeRequests = Math.max(0, this._activeRequests - 1);
    }
  }

  /**
   * Cross-source deduplication by external ID (`QID` / `mal_id` / normalized title),
   * `excludeKeys` enforcement, and validated post-fetch filtering so NO active
   * filter is ever silently ignored.
   */
  applyPostFetchFilterAndDedup(candidates, inputs = {}, excludeKeys = []) {
    const exSet = new Set(
      Array.isArray(excludeKeys)
        ? excludeKeys.map(k => String(k || '').trim()).filter(Boolean)
        : (excludeKeys instanceof Set ? [...excludeKeys].map(String) : [])
    );

    const seenExternalIds = new Set();
    const out = [];

    for (const c of (Array.isArray(candidates) ? candidates : [])) {
      if (!c || typeof c !== 'object') continue;
      const title = String(c.title || c.name || '').trim();
      if (!title || WIKI_NOISE_REGEX.test(title)) continue;

      const charKey = c.char_key || c.pageid || title;
      if (exSet.has(String(charKey)) || exSet.has(title)) continue;

      const extId = getExternalDedupId(c);
      if (!extId || extId === 'title:' || seenExternalIds.has(extId)) continue;

      // Apply validated post-fetch filtering against EVERY active filter
      const ev = evaluateCandidateMatch(c, inputs);
      if (!ev.pass) continue;

      seenExternalIds.add(extId);
      out.push({
        ...c,
        _eval: ev,
        matchScore: ev.matchScore,
        score: ev.matchScore,
        fameFactor: ev.fameFactor,
        finalRankScore: ev.finalRankScore,
        tier: ev.tier,
        eraType: ev.eraType,
        eraConfidence: ev.eraConfidence
      });
    }

    return out;
  }

  // ---------------------------------------------------------------------------
  // Wikidata Two-Stage SPARQL Queries
  // ---------------------------------------------------------------------------
  buildWikidataStage1Query(inputs = {}, limit = 25) {
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 25));
    const isFictional = inputs.universe === 'fictional';
    const typeClause = isFictional
      ? '?item wdt:P31 wd:Q95074 .'
      : (inputs.universe === 'multiverse'
        ? '{ ?item wdt:P31 wd:Q5 . } UNION { ?item wdt:P31 wd:Q95074 . }'
        : '?item wdt:P31 wd:Q5 .');

    const extra = [];
    if (inputs.tgender === 'male') extra.push('?item wdt:P21 wd:Q6581097 .');
    if (inputs.tgender === 'female') extra.push('?item wdt:P21 wd:Q6581072 .');

    return `
      SELECT DISTINCT ?item ?itemLabel ?type ?country ?gender ?birth ?death WHERE {
        ${typeClause}
        ${extra.join('\n        ')}
        OPTIONAL { ?item wdt:P31 ?type . }
        OPTIONAL { ?item wdt:P27 ?country . }
        OPTIONAL { ?item wdt:P21 ?gender . }
        OPTIONAL { ?item wdt:P569 ?birth . }
        OPTIONAL { ?item wdt:P570 ?death . }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,vi". }
      }
      LIMIT ${safeLimit}
    `.trim();
  }

  buildWikidataStage2Query(qids = []) {
    const cleanQids = (Array.isArray(qids) ? qids : [])
      .map(q => String(q || '').trim().toUpperCase())
      .filter(q => /^Q\d+$/.test(q))
      .slice(0, 30);
    if (!cleanQids.length) return '';
    const values = cleanQids.map(q => `wd:${q}`).join(' ');
    return `
      SELECT ?item ?image ?sitelinks ?occupation ?ethnicity ?religion ?award ?fromWork WHERE {
        VALUES ?item { ${values} }
        OPTIONAL { ?item wdt:P18 ?image . }
        OPTIONAL { ?item wikibase:sitelinks ?sitelinks . }
        OPTIONAL { ?item wdt:P106 ?occupation . }
        OPTIONAL { ?item wdt:P172 ?ethnicity . }
        OPTIONAL { ?item wdt:P140 ?religion . }
        OPTIONAL { ?item wdt:P166 ?award . }
        OPTIONAL { ?item wdt:P1441 ?fromWork . }
      }
    `.trim();
  }

  async fetchWikidataTwoStage(inputs = {}, limit = 20) {
    if (typeof fetch === 'undefined' || !this.wikiModel) return [];
    const sparql1 = this.buildWikidataStage1Query(inputs, limit);
    const url1 = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql1)}`;
    const j1 = await this._withRetryAndConcurrency(() => this.wikiModel.cachedFetchJSON(url1, 8000));
    const bindings1 = (j1 && j1.results && Array.isArray(j1.results.bindings)) ? j1.results.bindings : [];
    if (!bindings1.length) return [];

    const byQid = new Map();
    for (const b of bindings1) {
      const uri = b.item && b.item.value ? b.item.value : '';
      const qid = uri.split('/').pop();
      if (!qid || !/^Q\d+$/.test(qid) || byQid.has(qid)) continue;
      const isFictional = inputs.universe === 'fictional' || (b.type && b.type.value && b.type.value.endsWith('/Q95074'));
      const birthStr = b.birth && b.birth.value ? String(b.birth.value).slice(0, 4) : null;
      const birthNum = birthStr && /^-?\d+$/.test(birthStr) ? Number(birthStr) : null;
      byQid.set(qid, {
        qid,
        wikibase_item: qid,
        char_key: `wd_${qid}`,
        title: (b.itemLabel && b.itemLabel.value) || qid,
        name: (b.itemLabel && b.itemLabel.value) || qid,
        universe: isFictional ? 'fictional' : 'historical',
        // Never fabricate fictional birth year
        birth: isFictional ? null : birthNum,
        eraType: isFictional ? 'fictional' : 'real',
        eraConfidence: isFictional ? 'unknown' : (birthNum != null ? 'verified' : 'unknown'),
        countryId: 'any',
        gender: null,
        source: 'wikidata',
        sitelinks: 0
      });
    }

    const qids = [...byQid.keys()];
    const sparql2 = this.buildWikidataStage2Query(qids);
    if (sparql2) {
      try {
        const url2 = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql2)}`;
        const j2 = await this._withRetryAndConcurrency(() => this.wikiModel.cachedFetchJSON(url2, 8000));
        const bindings2 = (j2 && j2.results && Array.isArray(j2.results.bindings)) ? j2.results.bindings : [];
        for (const b of bindings2) {
          const uri = b.item && b.item.value ? b.item.value : '';
          const qid = uri.split('/').pop();
          const card = byQid.get(qid);
          if (!card) continue;
          if (b.image && b.image.value && !card.img) card.img = b.image.value;
          if (b.sitelinks && b.sitelinks.value) {
            card.sitelinks = Math.max(card.sitelinks || 0, Number(b.sitelinks.value) || 0);
          }
          if (b.occupation && b.occupation.value) card.occupationQid = b.occupation.value.split('/').pop();
          if (b.ethnicity && b.ethnicity.value) card.ethnicityQid = b.ethnicity.value.split('/').pop();
          if (b.religion && b.religion.value) card.religionQid = b.religion.value.split('/').pop();
          if (b.award && b.award.value) card.awardQid = b.award.value.split('/').pop();
          if (b.fromWork && b.fromWork.value) card.fromWorkQid = b.fromWork.value.split('/').pop();
        }
      } catch (err) {
        console.warn('[MultiSourceCrawler] Wikidata Stage 2 enrichment skipped:', err && err.message ? err.message : err);
      }
    }

    return [...byQid.values()];
  }

  _pickCategoriesForUniverse(universe) {
    if (universe === 'fictional') {
      const fic = WIKI_CATEGORIES.filter(c => c.universe === 'fictional');
      return fic.length ? fic : WIKI_CATEGORIES;
    }
    if (universe === 'historical') {
      const hist = WIKI_CATEGORIES.filter(c => c.universe === 'historical');
      return hist.length ? hist : WIKI_CATEGORIES;
    }
    return WIKI_CATEGORIES;
  }

  // Advance cursor and return a plan of up to 3 staggered requests for this cycle.
  nextCyclePlan(universe = 'historical', seedPool = []) {
    const sources = (universe === 'fictional' || universe === 'multiverse')
      ? ['A', 'B', 'C', 'D', 'W']
      : ['A', 'B', 'W'];

    const source = sources[this.cursor.sourceIdx % sources.length];
    this.cursor.sourceIdx = (this.cursor.sourceIdx + 1) % 10000;

    const letter = LETTERS[(this.cursor.letterIdx + Math.floor(Math.random() * 5)) % LETTERS.length];
    this.cursor.letterIdx = (this.cursor.letterIdx + 1 + Math.floor(Math.random() * 3)) % LETTERS.length;

    const plan = [];
    const cats = this._pickCategoriesForUniverse(universe);

    if (source === 'W') {
      this.cursor.lastSource = 'W';
      plan.push({ type: 'wikidata_two_stage', universe, limit: 20 });
      const catEntry = cats[this.cursor.categoryIdx % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 20 });
    } else if (source === 'A') {
      const catEntry = cats[this.cursor.categoryIdx % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      this.cursor.lastSource = 'A';
      this.cursor.lastCategory = `${catEntry.domain}:${catEntry.category}`;
      this.cursor.lastLetter = letter;
      plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 25 });

      const catEntry2 = cats[(this.cursor.categoryIdx) % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      plan.push({ type: 'wiki_category', domain: catEntry2.domain, category: catEntry2.category, universe: catEntry2.universe, prefix: LETTERS[(this.cursor.letterIdx + 7) % LETTERS.length], limit: 20 });

      if (universe === 'fictional' || universe === 'multiverse') {
        const cfg = FANDOM_WIKI_CONFIGS[this.cursor.fandomIdx % FANDOM_WIKI_CONFIGS.length];
        this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKI_CONFIGS.length;
        this.cursor.lastFandom = cfg.slug;
        plan.push({ type: 'fandom_categorymembers', wiki: cfg.slug, categories: cfg.characterCategories, limit: 25 });
      }
    } else if (source === 'B') {
      this.cursor.lastSource = 'B';
      this.cursor.lastLetter = letter;
      const wikiSeeds = (Array.isArray(seedPool) ? seedPool : []).filter(c =>
        c && c.title && (!c.source || c.source === 'wiki' || c.source === 'offline')
      );
      if (wikiSeeds.length > 0) {
        const seed = wikiSeeds[this.cursor.outlinkIdx % wikiSeeds.length];
        const domain = (seed.url && seed.url.includes('vi.wikipedia.org')) ? 'vi.wikipedia.org' : 'en.wikipedia.org';
        plan.push({ type: 'wiki_outlinks', seedTitle: seed.enTitle || seed.title, domain, universe: seed.universe || universe, limit: 30 });
        this.cursor.outlinkIdx = (this.cursor.outlinkIdx + 1) % Math.max(1, wikiSeeds.length);
      }
      while (plan.length < this.MAX_REQUESTS_PER_CYCLE - 1) {
        const catEntry = cats[this.cursor.categoryIdx % cats.length];
        this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
        plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 25 });
      }
    } else if (source === 'C') {
      this.cursor.lastSource = 'C';
      const cfg1 = FANDOM_WIKI_CONFIGS[this.cursor.fandomIdx % FANDOM_WIKI_CONFIGS.length];
      this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKI_CONFIGS.length;
      const cfg2 = FANDOM_WIKI_CONFIGS[this.cursor.fandomIdx % FANDOM_WIKI_CONFIGS.length];
      this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKI_CONFIGS.length;
      this.cursor.lastFandom = cfg1.slug;
      plan.push({ type: 'fandom_categorymembers', wiki: cfg1.slug, categories: cfg1.characterCategories, limit: 25 });
      plan.push({ type: 'fandom_categorymembers', wiki: cfg2.slug, categories: cfg2.characterCategories, limit: 25 });
    } else if (source === 'D') {
      this.cursor.lastSource = 'D';
      const page = 1 + Math.floor(Math.random() * 50);
      this.cursor.jikanPage = page;
      plan.push({ type: 'jikan_top', page, limit: 25 });
      const cfg = FANDOM_WIKI_CONFIGS[this.cursor.fandomIdx % FANDOM_WIKI_CONFIGS.length];
      this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKI_CONFIGS.length;
      this.cursor.lastFandom = cfg.slug;
      plan.push({ type: 'fandom_categorymembers', wiki: cfg.slug, categories: cfg.characterCategories, limit: 25 });
    }

    this.cursor.wikiOffset = (this.cursor.wikiOffset + 15) % 200;
    this.cursor.cycleCount = (this.cursor.cycleCount || 0) + 1;
    this.cursor.lastRun = Date.now();
    saveCrawlerCursor(this.cursor);

    return plan.slice(0, this.MAX_REQUESTS_PER_CYCLE);
  }

  async _fetchWikiCategoryPrefix(domain, category, prefix, limit = 25, universe = 'historical') {
    const isVi = domain.startsWith('vi');
    const catName = (category.startsWith('Category:') || category.startsWith('Thể loại:'))
      ? category
      : (isVi ? 'Thể loại:' : 'Category:') + category;
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'categorymembers',
      gcmtitle: catName,
      gcmtype: 'page',
      gcmlimit: String(limit),
      gcmsort: 'sortkey',
      gcmstartsortkeyprefix: prefix || 'A',
      prop: 'extracts|pageimages|description|info|langlinks|pageprops',
      ppprop: 'wikibase_item|disambiguation',
      exintro: '1',
      explaintext: '1',
      exsentences: '3',
      piprop: 'thumbnail',
      pithumbsize: '500',
      inprop: 'url',
      lllang: isVi ? 'en' : 'vi',
      lllimit: '20'
    });
    const j = await this._withRetryAndConcurrency(() => this.wikiModel.cachedFetchJSON(`https://${domain}/w/api.php?${params}`, 8000));
    const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    const isFictional = universe === 'fictional';
    return pages
      .filter(p => p && p.title && !WIKI_NOISE_REGEX.test(p.title) && !(p.pageprops && p.pageprops.disambiguation !== undefined))
      .map(p => {
        const card = this.wikiModel.parsePage(p, isVi ? 'vi' : 'en', isFictional);
        if (!card) return null;
        if (p.pageprops && p.pageprops.wikibase_item) {
          card.qid = p.pageprops.wikibase_item;
          card.wikibase_item = p.pageprops.wikibase_item;
        }
        return card;
      })
      .filter(Boolean);
  }

  async _fetchWikiOutlinks(seedTitle, domain = 'en.wikipedia.org', limit = 30, universe = 'historical') {
    const isVi = domain.startsWith('vi');
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      titles: seedTitle,
      generator: 'links',
      gplnamespace: '0',
      gpllimit: String(limit),
      prop: 'extracts|pageimages|description|info|langlinks|pageprops',
      ppprop: 'wikibase_item|disambiguation',
      exintro: '1',
      explaintext: '1',
      exsentences: '3',
      piprop: 'thumbnail',
      pithumbsize: '500',
      inprop: 'url',
      lllang: isVi ? 'en' : 'vi',
      lllimit: '20'
    });
    const j = await this._withRetryAndConcurrency(() => this.wikiModel.cachedFetchJSON(`https://${domain}/w/api.php?${params}`, 8000));
    const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    const isFictional = universe === 'fictional';
    return pages
      .filter(p => p && p.title && !WIKI_NOISE_REGEX.test(p.title) && !(p.pageprops && p.pageprops.disambiguation !== undefined))
      .map(p => {
        const card = this.wikiModel.parsePage(p, isVi ? 'vi' : 'en', isFictional);
        if (!card) return null;
        if (p.pageprops && p.pageprops.wikibase_item) {
          card.qid = p.pageprops.wikibase_item;
          card.wikibase_item = p.pageprops.wikibase_item;
        }
        return card;
      })
      .filter(Boolean);
  }

  /**
   * Fandom Category Members crawler (replaces `allpages`) with bounded subcategory traversal.
   */
  async _fetchFandomCategoryMembers(wikiSlug, categories = ['Characters'], limit = 25, depth = 0) {
    const fandomDomain = wikiSlug.includes('.') ? wikiSlug : `${wikiSlug}.fandom.com`;
    const primaryCat = Array.isArray(categories) && categories.length ? categories[0] : 'Characters';
    const catTitle = primaryCat.startsWith('Category:') ? primaryCat : `Category:${primaryCat}`;

    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'categorymembers',
      gcmtitle: catTitle,
      gcmtype: depth < this.MAX_SUBCATEGORY_DEPTH ? 'page|subcat' : 'page',
      gcmlimit: String(limit),
      prop: 'pageimages|images|info|revisions',
      rvprop: 'content',
      rvlimit: '1',
      piprop: 'thumbnail',
      pithumbsize: '500',
      imlimit: '5',
      inprop: 'url'
    });
    const j = await this._withRetryAndConcurrency(() => this.wikiModel.cachedFetchJSON(`https://${fandomDomain}/api.php?${params}`, 8000));
    const allPages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    const regularPages = allPages.filter(p => p && p.ns === 0);
    const subcats = allPages.filter(p => p && p.ns === 14).slice(0, 2);

    const cards = await this.wikiModel.parseFandomPages(regularPages, fandomDomain);

    // Bounded subcategory traversal (max depth 1, max 1 subcategory hop per call)
    if (depth < this.MAX_SUBCATEGORY_DEPTH && cards.length < 5 && subcats.length > 0) {
      const subTitle = subcats[0].title;
      try {
        const subCards = await this._fetchFandomCategoryMembers(wikiSlug, [subTitle], Math.min(15, limit), depth + 1);
        cards.push(...subCards);
      } catch (_) {}
    }

    return cards.map(c => ({
      ...c,
      eraType: 'fictional',
      eraConfidence: 'unknown',
      birth: null
    }));
  }

  /**
   * Jikan API v4 character fetch.
   * Preserves `favorites` for hidden `fameFactor` scoring and NEVER fabricates
   * birth years from work release dates.
   */
  async _fetchJikanTopCharacters(page = 1, limit = 25, keywordQuery = '') {
    const url = keywordQuery
      ? `https://api.jikan.moe/v4/characters?q=${encodeURIComponent(keywordQuery)}&limit=${limit}`
      : `https://api.jikan.moe/v4/top/characters?page=${page}&limit=${limit}`;
    const j = await this._withRetryAndConcurrency(() => this.wikiModel.fetchJSON(url, 8000));
    const data = j && Array.isArray(j.data) ? j.data : [];
    return data
      .filter(ch => ch && ch.name)
      .map(ch => {
        const name = String(ch.name).trim();
        const about = String(ch.about || '').replace(/\s+/g, ' ').trim().slice(0, 500);
        const img = (ch.images && ch.images.jpg && ch.images.jpg.image_url)
          || (ch.images && ch.images.webp && ch.images.webp.image_url)
          || null;
        return {
          title: name,
          name,
          enTitle: name,
          wikiTitle: name,
          mal_id: ch.mal_id || null,
          favorites: Number(ch.favorites) || 0,
          birth: null, // Never fabricate birth year for fictional characters
          death: null,
          eraType: 'fictional',
          eraConfidence: 'unknown',
          countryId: 'JP',
          era: 'any',
          ethnicity: 'any',
          religion: 'any',
          desc: 'Anime / Manga character (MyAnimeList)',
          summary: about || `${name} is a popular anime & manga character.`,
          summaryEn: about || `${name} is a popular anime & manga character.`,
          summaryVi: about || `${name} là nhân vật anime/manga nổi tiếng.`,
          img,
          url: ch.url || `https://myanimelist.net/character/${ch.mal_id || ''}`,
          urlVi: null,
          gender: null,
          source: 'jikan',
          universe: 'fictional',
          ev: null,
          targetRole: 'Anime / Manga Legend',
          text: `${name} ${about}`.toLowerCase(),
          pageid: ch.mal_id ? `mal_${ch.mal_id}` : undefined
        };
      });
  }

  // Execute a single harvest cycle with per-filter cache, cooldown, concurrency limit,
  // retry cap, excludeKeys enforcement, and cross-source dedup.
  async crawlCycle(universe = 'historical', seedPool = [], inputs = {}, excludeKeys = []) {
    if (typeof fetch === 'undefined') return [];
    if (this.wikiModel && typeof this.wikiModel.isRateLimited === 'function' && this.wikiModel.isRateLimited()) {
      console.warn('[MultiSourceCrawler] Rate-limited circuit breaker active — skipping cycle.');
      return [];
    }

    const effectiveInputs = (inputs && typeof inputs === 'object' && Object.keys(inputs).length)
      ? inputs
      : { universe };
    const filterKey = this._buildFilterCacheKey(effectiveInputs);

    if (this._isInCooldown(filterKey)) {
      const cached = this._filterCache.get(filterKey);
      if (cached && Date.now() - cached.ts < this.FILTER_CACHE_TTL_MS) {
        return this.applyPostFetchFilterAndDedup(cached.results, effectiveInputs, excludeKeys);
      }
      return [];
    }
    this._filterCooldowns.set(filterKey, Date.now());

    const plan = this.nextCyclePlan(universe, seedPool);
    const collected = [];

    for (let i = 0; i < plan.length; i++) {
      if (this.wikiModel && typeof this.wikiModel.isRateLimited === 'function' && this.wikiModel.isRateLimited()) {
        console.warn('[MultiSourceCrawler] Hit 429 cooldown mid-cycle — stopping early.');
        break;
      }
      if (i > 0) await sleep(this.STAGGER_MS);

      const step = plan[i];
      try {
        let batch = [];
        if (step.type === 'wikidata_two_stage') {
          batch = await this.fetchWikidataTwoStage(effectiveInputs, step.limit);
        } else if (step.type === 'wiki_category') {
          batch = await this._fetchWikiCategoryPrefix(step.domain, step.category, step.prefix, step.limit, step.universe);
        } else if (step.type === 'wiki_outlinks') {
          batch = await this._fetchWikiOutlinks(step.seedTitle, step.domain, step.limit, step.universe);
        } else if (step.type === 'fandom_categorymembers') {
          batch = await this._fetchFandomCategoryMembers(step.wiki, step.categories, step.limit, 0);
        } else if (step.type === 'jikan_top') {
          // Treat q searches as keyword lookup only; validate metadata post-fetch below
          batch = await this._fetchJikanTopCharacters(step.page, step.limit);
        }
        if (Array.isArray(batch)) {
          collected.push(...batch.filter(Boolean));
        }
      } catch (err) {
        if (err && err.message === 'rate limited') {
          console.warn('[MultiSourceCrawler] Rate limited on', step.type);
          break;
        }
        console.warn(`[MultiSourceCrawler] Step ${step.type} failed:`, err && err.message ? err.message : err);
      }
    }

    this._filterCache.set(filterKey, { ts: Date.now(), results: collected });
    return this.applyPostFetchFilterAndDedup(collected, effectiveInputs, excludeKeys);
  }
}

export default MultiSourceCrawler;
