/**
 * @file MultiSourceCrawler.js
 * @description Rotating multi-source character discovery crawler that breaks out
 * of narrow Wikipedia first-page results across 4 sources:
 *   - Source A: 40+ Deep Wikipedia Categories (EN & VI) with randomized A-Z prefix
 *   - Source B: Wikipedia Outlinks (generator=links) from existing pool characters
 *   - Source C: 22+ Fandom Wikis with randomized gapfrom (A-Z)
 *   - Source D: Jikan / MyAnimeList API (for fictional / multiverse modes)
 *
 * Persists its rotating cursor in localStorage ('wg_crawler_cursor_v1') and
 * enforces rate-limit safety (max 3 staggered requests per cycle, 250ms apart).
 */

export const CRAWLER_CURSOR_KEY = 'wg_crawler_cursor_v1';
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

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

export const FANDOM_WIKIS = [
  'genshin-impact',
  'honkai-star-rail',
  'zenless-zone-zero',
  'wutheringwaves',
  'leagueoflegends',
  'valorant',
  'naruto',
  'onepiece',
  'dragonball',
  'bleach',
  'attackontitan',
  'jujutsu-kaisen',
  'kimetsu-no-yaiba',
  'marvel',
  'dc',
  'starwars',
  'harrypotter',
  'lotr',
  'witcher',
  'finalfantasy',
  'zelda',
  'sonic'
];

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
    this.STAGGER_MS = 250;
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
      ? ['A', 'B', 'C', 'D']
      : ['A', 'B'];

    const source = sources[this.cursor.sourceIdx % sources.length];
    this.cursor.sourceIdx = (this.cursor.sourceIdx + 1) % 10000;

    const letter = LETTERS[(this.cursor.letterIdx + Math.floor(Math.random() * 5)) % LETTERS.length];
    this.cursor.letterIdx = (this.cursor.letterIdx + 1 + Math.floor(Math.random() * 3)) % LETTERS.length;

    const plan = [];
    const cats = this._pickCategoriesForUniverse(universe);

    if (source === 'A') {
      const catEntry = cats[this.cursor.categoryIdx % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      this.cursor.lastSource = 'A';
      this.cursor.lastCategory = `${catEntry.domain}:${catEntry.category}`;
      this.cursor.lastLetter = letter;
      plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 25 });

      // Add a second distinct category in the same cycle for depth
      const catEntry2 = cats[(this.cursor.categoryIdx) % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      const letter2 = LETTERS[(this.cursor.letterIdx + 7) % LETTERS.length];
      plan.push({ type: 'wiki_category', domain: catEntry2.domain, category: catEntry2.category, universe: catEntry2.universe, prefix: letter2, limit: 20 });

      // Optional 3rd request: Fandom or Jikan in fictional/multiverse, else another category
      if (universe === 'fictional' || universe === 'multiverse') {
        const wiki = FANDOM_WIKIS[this.cursor.fandomIdx % FANDOM_WIKIS.length];
        this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKIS.length;
        this.cursor.lastFandom = wiki;
        plan.push({ type: 'fandom_allpages', wiki, gapfrom: letter, limit: 25 });
      } else {
        const catEntry3 = cats[(this.cursor.categoryIdx) % cats.length];
        this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
        plan.push({ type: 'wiki_category', domain: catEntry3.domain, category: catEntry3.category, universe: catEntry3.universe, prefix: LETTERS[(this.cursor.letterIdx + 13) % LETTERS.length], limit: 20 });
      }
    } else if (source === 'B') {
      this.cursor.lastSource = 'B';
      this.cursor.lastLetter = letter;
      const wikiSeeds = (Array.isArray(seedPool) ? seedPool : []).filter(c =>
        c && c.title && (!c.source || c.source === 'wiki' || c.source === 'offline')
      );
      if (wikiSeeds.length > 0) {
        for (let i = 0; i < Math.min(2, wikiSeeds.length); i++) {
          const seed = wikiSeeds[(this.cursor.outlinkIdx + i) % wikiSeeds.length];
          const domain = (seed.url && seed.url.includes('vi.wikipedia.org')) ? 'vi.wikipedia.org' : 'en.wikipedia.org';
          plan.push({ type: 'wiki_outlinks', seedTitle: seed.enTitle || seed.title, domain, universe: seed.universe || universe, limit: 40 });
        }
        this.cursor.outlinkIdx = (this.cursor.outlinkIdx + 2) % Math.max(1, wikiSeeds.length);
      }
      // Fill remaining slot(s) up to 3 with Source A category
      while (plan.length < this.MAX_REQUESTS_PER_CYCLE) {
        const catEntry = cats[this.cursor.categoryIdx % cats.length];
        this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
        this.cursor.lastCategory = `${catEntry.domain}:${catEntry.category}`;
        plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 25 });
      }
    } else if (source === 'C') {
      this.cursor.lastSource = 'C';
      this.cursor.lastLetter = letter;
      const wiki1 = FANDOM_WIKIS[this.cursor.fandomIdx % FANDOM_WIKIS.length];
      this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKIS.length;
      const wiki2 = FANDOM_WIKIS[this.cursor.fandomIdx % FANDOM_WIKIS.length];
      this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKIS.length;
      this.cursor.lastFandom = wiki1;
      plan.push({ type: 'fandom_allpages', wiki: wiki1, gapfrom: letter, limit: 25 });
      plan.push({ type: 'fandom_allpages', wiki: wiki2, gapfrom: LETTERS[(this.cursor.letterIdx + 9) % LETTERS.length], limit: 25 });
      const catEntry = cats[this.cursor.categoryIdx % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      this.cursor.lastCategory = `${catEntry.domain}:${catEntry.category}`;
      plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 20 });
    } else if (source === 'D') {
      this.cursor.lastSource = 'D';
      this.cursor.lastLetter = letter;
      const page = 1 + Math.floor(Math.random() * 50);
      this.cursor.jikanPage = page;
      plan.push({ type: 'jikan_top', page, limit: 25 });
      const wiki = FANDOM_WIKIS[this.cursor.fandomIdx % FANDOM_WIKIS.length];
      this.cursor.fandomIdx = (this.cursor.fandomIdx + 1) % FANDOM_WIKIS.length;
      this.cursor.lastFandom = wiki;
      plan.push({ type: 'fandom_allpages', wiki, gapfrom: letter, limit: 25 });
      const catEntry = cats[this.cursor.categoryIdx % cats.length];
      this.cursor.categoryIdx = (this.cursor.categoryIdx + 1) % cats.length;
      this.cursor.lastCategory = `${catEntry.domain}:${catEntry.category}`;
      plan.push({ type: 'wiki_category', domain: catEntry.domain, category: catEntry.category, universe: catEntry.universe, prefix: letter, limit: 20 });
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
      prop: 'extracts|pageimages|description|info|langlinks',
      exintro: '1',
      explaintext: '1',
      exsentences: '3',
      piprop: 'thumbnail',
      pithumbsize: '500',
      inprop: 'url',
      lllang: isVi ? 'en' : 'vi',
      lllimit: '20'
    });
    const j = await this.wikiModel.cachedFetchJSON(`https://${domain}/w/api.php?${params}`, 8000);
    const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    const isFictional = universe === 'fictional';
    return pages.map(p => this.wikiModel.parsePage(p, isVi ? 'vi' : 'en', isFictional)).filter(Boolean);
  }

  async _fetchWikiOutlinks(seedTitle, domain = 'en.wikipedia.org', limit = 40, universe = 'historical') {
    const isVi = domain.startsWith('vi');
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      titles: seedTitle,
      generator: 'links',
      gplnamespace: '0',
      gpllimit: String(limit),
      prop: 'extracts|pageimages|description|info|langlinks',
      exintro: '1',
      explaintext: '1',
      exsentences: '3',
      piprop: 'thumbnail',
      pithumbsize: '500',
      inprop: 'url',
      lllang: isVi ? 'en' : 'vi',
      lllimit: '20'
    });
    const j = await this.wikiModel.cachedFetchJSON(`https://${domain}/w/api.php?${params}`, 8000);
    const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    const isFictional = universe === 'fictional';
    return pages.map(p => this.wikiModel.parsePage(p, isVi ? 'vi' : 'en', isFictional)).filter(Boolean);
  }

  async _fetchFandomAllPages(wikiSlug, gapfrom = 'A', limit = 25) {
    const fandomDomain = wikiSlug.includes('.') ? wikiSlug : `${wikiSlug}.fandom.com`;
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      generator: 'allpages',
      gapnamespace: '0',
      gapfrom: gapfrom || 'A',
      gaplimit: String(limit),
      prop: 'pageimages|images|info|revisions',
      rvprop: 'content',
      rvlimit: '1',
      piprop: 'thumbnail',
      pithumbsize: '500',
      imlimit: '5',
      inprop: 'url'
    });
    const j = await this.wikiModel.cachedFetchJSON(`https://${fandomDomain}/api.php?${params}`, 8000);
    const pages = j && j.query && j.query.pages ? Object.values(j.query.pages) : [];
    return await this.wikiModel.parseFandomPages(pages, fandomDomain);
  }

  async _fetchJikanTopCharacters(page = 1, limit = 25) {
    const url = `https://api.jikan.moe/v4/top/characters?page=${page}&limit=${limit}`;
    const j = await this.wikiModel.fetchJSON(url, 8000);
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
          birth: 2000,
          death: null,
          countryId: 'JP',
          era: 'century_21',
          ethnicity: 'any',
          religion: 'polytheism',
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

  // Execute a single harvest cycle (max 3 staggered requests, 250ms apart).
  async crawlCycle(universe = 'historical', seedPool = []) {
    if (typeof fetch === 'undefined') return [];
    if (this.wikiModel && typeof this.wikiModel.isRateLimited === 'function' && this.wikiModel.isRateLimited()) {
      console.warn('[MultiSourceCrawler] Rate-limited circuit breaker active — skipping cycle.');
      return [];
    }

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
        if (step.type === 'wiki_category') {
          batch = await this._fetchWikiCategoryPrefix(step.domain, step.category, step.prefix, step.limit, step.universe);
        } else if (step.type === 'wiki_outlinks') {
          batch = await this._fetchWikiOutlinks(step.seedTitle, step.domain, step.limit, step.universe);
        } else if (step.type === 'fandom_allpages') {
          batch = await this._fetchFandomAllPages(step.wiki, step.gapfrom, step.limit);
        } else if (step.type === 'jikan_top') {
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

    return collected;
  }
}

export default MultiSourceCrawler;
