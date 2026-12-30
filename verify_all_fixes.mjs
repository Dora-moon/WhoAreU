/**
 * @file verify_all_fixes.mjs
 * @description Automated self-verification suite covering:
 *   1. Syntax checks (`node --check`) on all modified/created files
 *   2. DB sanitization, deduplication, non-downgrade COALESCE, and excludeKeys
 *   3. Anti-repetition (60-key window), _knownDbKeys filter, proportional replenishment,
 *      rotating MultiSourceCrawler cursor, and ScoringEngine smart relaxation
 *   4. Custom Limit / Mythic Recipe normalization (RGB<->Hex, VN aliases, era number/range),
 *      full card shape, and StoryController miniGames order preservation
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Provide lightweight in-memory localStorage mock before importing client modules
const storageMap = new Map();
globalThis.localStorage = {
  getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => storageMap.set(k, String(v)),
  removeItem: k => storageMap.delete(k),
  clear: () => storageMap.clear()
};

const FILES_TO_CHECK = [
  'api/_db.js',
  'api/character-pool.js',
  'js/models/WikipediaModel.js',
  'js/models/MultiSourceCrawler.js',
  'js/models/ScoringEngine.js',
  'js/models/GachaModel.js',
  'js/controllers/GachaController.js',
  'js/data/SecretRecipes.js',
  'js/views/CardView.js',
  'js/views/StoryView.js',
  'js/controllers/StoryController.js',
  'js/controllers/AppController.js'
];

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error('      ', err && err.stack ? err.stack : err);
    failed++;
  }
}

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    end() { return this; }
  };
  return res;
}

// ---------------------------------------------------------------------------
// 1. Syntax checks
// ---------------------------------------------------------------------------
for (const rel of FILES_TO_CHECK) {
  await test(`node --check ${rel}`, () => {
    const full = path.join(__dirname, rel);
    assert.ok(fs.existsSync(full), `Missing file: ${rel}`);
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  });
}

// Dynamic imports after localStorage mock is installed
const {
  fallbackStore,
  sanitizeDiscoveredChar,
  upsertDiscoveredCharacters,
  queryDiscoveredCharacters
} = await import('./api/_db.js');
const { default: poolHandler } = await import('./api/character-pool.js');
const {
  WikipediaModel,
  NEW_BATCH_TARGET,
  RECENT_EXCLUSION_WINDOW
} = await import('./js/models/WikipediaModel.js');
const {
  MultiSourceCrawler,
  WIKI_CATEGORIES,
  FANDOM_WIKIS,
  CRAWLER_CURSOR_KEY
} = await import('./js/models/MultiSourceCrawler.js');
const { filterAndRankCandidates } = await import('./js/models/ScoringEngine.js');
const { GachaModel } = await import('./js/models/GachaModel.js');
const { SECRET_RECIPES } = await import('./js/data/SecretRecipes.js');
const { StoryController } = await import('./js/controllers/StoryController.js');

// ---------------------------------------------------------------------------
// 2. DB Sanitization, Deduplication & Anti-Repetition
// ---------------------------------------------------------------------------
await test('sanitizeDiscoveredChar handles undefined, NaN, floats, and oversized strings', () => {
  const bigStr = 'A'.repeat(5000);
  const sanitized = sanitizeDiscoveredChar({
    char_key: bigStr,
    name: bigStr,
    en_title: undefined,
    universe: 'historical',
    country: NaN,
    gender: undefined,
    era_year: 'not-a-year',
    bio_vi: bigStr,
    bio_en: undefined,
    img_url: 'https://example.com/' + 'x'.repeat(2500),
    source_wiki: 'wiki'
  });
  assert.ok(sanitized);
  assert.equal(sanitized.char_key.length, 240);
  assert.equal(sanitized.name.length, 240);
  assert.equal(sanitized.en_title, null);
  assert.equal(sanitized.country, 'any');
  assert.equal(sanitized.gender, 'any');
  assert.equal(sanitized.era_year, null);
  assert.equal(sanitized.bio_vi.length, 4000);
  assert.equal(sanitized.bio_en, null);
  assert.equal(sanitized.img_url.length, 2048);

  const floatYear = sanitizeDiscoveredChar({ char_key: 'float_yr', name: 'Test', era_year: 1945.9 });
  assert.equal(floatYear.era_year, 1945);
});

await test('upsertDiscoveredCharacters reports inserted: 0 on duplicate 2nd batch & preserves non-null fields', async () => {
  fallbackStore.discoveredCharacters.clear();
  const batch = [
    {
      char_key: 'albert_einstein',
      name: 'Albert Einstein',
      en_title: 'Albert Einstein',
      universe: 'historical',
      country: 'DE',
      gender: 'male',
      era_year: 1879,
      bio_vi: 'Nhà vật lý lý thuyết',
      bio_en: 'Theoretical physicist',
      img_url: 'https://upload.wikimedia.org/einstein.jpg',
      source_wiki: 'wiki'
    },
    {
      char_key: 'marie_curie',
      name: 'Marie Curie',
      en_title: 'Marie Curie',
      universe: 'historical',
      country: 'FR',
      gender: 'female',
      era_year: 1867,
      bio_vi: 'Nhà hóa học đoạt 2 giải Nobel',
      bio_en: 'Two-time Nobel laureate',
      img_url: 'https://upload.wikimedia.org/curie.jpg',
      source_wiki: 'wiki'
    }
  ];

  const r1 = await upsertDiscoveredCharacters(batch);
  assert.equal(r1.success, true);
  assert.equal(r1.inserted, 2);
  assert.equal(r1.updated, 0);
  assert.equal(r1.total, 2);

  // Second batch with same keys AND null/empty/'any' downgrades
  const downgradeBatch = batch.map(c => ({
    char_key: c.char_key,
    name: c.name,
    country: 'any',
    bio_vi: '',
    bio_en: null,
    img_url: null
  }));
  const r2 = await upsertDiscoveredCharacters(downgradeBatch);
  assert.equal(r2.success, true);
  assert.equal(r2.inserted, 0);
  assert.equal(r2.updated, 2);
  assert.equal(r2.total, 2);

  const stored = fallbackStore.discoveredCharacters.get('albert_einstein');
  assert.equal(stored.img_url, 'https://upload.wikimedia.org/einstein.jpg');
  assert.equal(stored.country, 'DE');
  assert.equal(stored.bio_vi, 'Nhà vật lý lý thuyết');
  assert.equal(stored.bio_en, 'Theoretical physicist');
});

await test('GET /api/character-pool with excludeKeys omits excluded char_keys & POST filters non-persons', async () => {
  fallbackStore.discoveredCharacters.clear();

  const postRes = createMockRes();
  await poolHandler({
    method: 'POST',
    body: {
      characters: [
        { char_key: 'nikola_tesla', name: 'Nikola Tesla', universe: 'historical', country: 'US', gender: 'male', img: 'https://example.com/tesla.jpg' },
        { char_key: 'alan_turing', name: 'Alan Turing', universe: 'historical', country: 'GB', gender: 'male', img: 'https://example.com/turing.jpg' },
        { char_key: 'cat_physics', name: 'Category:Physics', universe: 'historical' },
        { char_key: 'list_pres', name: 'List of Presidents', universe: 'historical' }
      ]
    }
  }, postRes);

  assert.equal(postRes.statusCode, 200);
  assert.equal(postRes.body.inserted, 2);
  assert.equal(postRes.body.accepted, 2);

  const getRes = createMockRes();
  await poolHandler({
    method: 'GET',
    query: { universe: 'historical', excludeKeys: 'nikola_tesla' }
  }, getRes);

  assert.equal(getRes.statusCode, 200);
  assert.equal(getRes.body.count, 1);
  assert.equal(getRes.body.characters[0].char_key, 'alan_turing');
});

await test('40 consecutive draws (4x10X): _recentPulledIds blocks back-to-back repeats, triggers replenishment >= 10, rotates crawler cursor', async () => {
  localStorage.clear();
  const wiki = new WikipediaModel();

  assert.equal(RECENT_EXCLUSION_WINDOW, 60);
  assert.ok(NEW_BATCH_TARGET >= 10 && NEW_BATCH_TARGET <= 12, `Expected NEW_BATCH_TARGET 10-12, got ${NEW_BATCH_TARGET}`);
  assert.ok(WIKI_CATEGORIES.length >= 40, `Expected >=40 wiki categories, got ${WIKI_CATEGORIES.length}`);
  assert.ok(FANDOM_WIKIS.length >= 22, `Expected >=22 fandom wikis, got ${FANDOM_WIKIS.length}`);

  // Seed 80 unique mock candidates so 4x10 draws can be completely non-repeating
  const pool = Array.from({ length: 80 }, (_, i) => ({
    char_key: `hero_${i + 1}`,
    pageid: `hero_${i + 1}`,
    title: `Hero ${i + 1}`,
    name: `Hero ${i + 1}`,
    birth: 1950 + (i % 40),
    countryId: 'any',
    gender: i % 2 === 0 ? 'male' : 'female',
    universe: 'multiverse',
    source: 'wiki',
    img: `https://upload.wikimedia.org/hero_${i + 1}.jpg`,
    score: 70 + (i % 25),
    tier: 'mid',
    text: `hero ${i + 1} biography`
  }));
  wiki._prefetchPool = pool.slice();
  wiki._prefetchFilterKey = wiki._filterKey({ universe: 'multiverse', country: 'any', eraYear: 1900 });
  wiki._registerKnownDbKeys(pool);

  // Stub fetch so harvester receives 15 candidates (some already known, >=12 brand new)
  // and verifies ONLY genuinely new keys are POSTed to /api/character-pool.
  const postedPayloads = [];
  let harvestCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    if (String(url).includes('/api/character-pool') && opts.method === 'POST') {
      const parsed = JSON.parse(opts.body);
      postedPayloads.push(parsed.characters);
      return {
        ok: true,
        json: async () => ({
          success: true,
          inserted: parsed.characters.length,
          updated: 0,
          total: 80 + parsed.characters.length,
          errors: []
        })
      };
    }
    return { ok: true, json: async () => ({ characters: [] }) };
  };

  wiki._crawler.crawlCycle = async (universe, seedPool) => {
    harvestCalls++;
    const plan = wiki._crawler.nextCyclePlan(universe, seedPool);
    wiki._crawlerCursor = wiki._crawler.cursor;
    assert.ok(plan.length > 0 && plan.length <= 3, 'Max 3 requests per cycle');
    const base = harvestCalls * 100;
    return [
      // Known duplicates that MUST be filtered out before POST
      pool[0],
      pool[1],
      // Brand new characters
      ...Array.from({ length: 15 }, (_, k) => ({
        title: `New Discover ${base + k}`,
        name: `New Discover ${base + k}`,
        universe: 'multiverse',
        source: 'wiki',
        birth: 1980,
        img: `https://upload.wikimedia.org/new_${base + k}.jpg`
      }))
    ];
  };

  try {
    const inp = { universe: 'multiverse', country: 'any', eraYear: 1900 };
    const batches = [];
    for (let d = 0; d < 4; d++) {
      const drawn = await wiki.getInstantSpinCandidates(inp, 10);
      assert.equal(drawn.length, 10, `Draw ${d + 1} should return 10 cards`);
      batches.push(drawn.map(c => c.char_key));
    }

    // Check zero overlap between back-to-back draws (and across all 40!)
    const flat = batches.flat();
    const uniqueFlat = new Set(flat);
    assert.equal(uniqueFlat.size, 40, `Expected 40 unique cards across 4x10 draws, got ${uniqueFlat.size}`);

    // Verify _recentPulledIds persisted in localStorage with >= 40 keys (capped at 60)
    const persistedPulled = JSON.parse(localStorage.getItem('wg_pulled_ids'));
    assert.ok(Array.isArray(persistedPulled) && persistedPulled.length === 40);

    // Wait briefly for fire-and-forget harvester promise to settle
    await new Promise(r => setTimeout(r, 30));

    // Proportional replenishment fired at least once after >= 20 draws
    assert.ok(harvestCalls >= 2, `Expected >=2 harvest cycles for 40 draws, got ${harvestCalls}`);
    assert.ok(postedPayloads.length >= 2, 'Expected POST payloads to /api/character-pool');

    // Verify NO known duplicate ('hero_1' or 'hero_2') was ever POSTed
    for (const batch of postedPayloads) {
      assert.ok(batch.length >= 10 && batch.length <= 12, `Expected 10-12 new chars POSTed, got ${batch.length}`);
      const keys = batch.map(c => c.char_key);
      assert.ok(!keys.includes('hero_1') && !keys.includes('hero_2'), 'Known DB key leaked into POST payload');
    }

    // Verify crawler cursor rotated and persisted to localStorage
    const savedCursor = JSON.parse(localStorage.getItem(CRAWLER_CURSOR_KEY));
    assert.ok(savedCursor && savedCursor.cycleCount >= 2);

    // Verify cursor rotates across different sources/categories/letters over 4 cycles
    const crawler2 = new MultiSourceCrawler(wiki);
    const sourcesSeen = new Set();
    const catsOrFandoms = new Set();
    for (let i = 0; i < 4; i++) {
      const plan = crawler2.nextCyclePlan('multiverse', pool);
      sourcesSeen.add(crawler2.cursor.lastSource);
      plan.forEach(s => catsOrFandoms.add(s.category || s.wiki || s.type));
    }
    assert.ok(sourcesSeen.size >= 3, `Expected cursor to rotate across >=3 sources, got ${[...sourcesSeen]}`);
    assert.ok(catsOrFandoms.size >= 4, `Expected cursor to rotate across >=4 categories/wikis, got ${catsOrFandoms.size}`);
  } finally {
    globalThis.fetch = origFetch;
  }
});

await test('ScoringEngine smart relaxation backfills to 25 unseen candidates from broader DB pool', () => {
  const strict = [
    { char_key: 'vn_1', name: 'VN Hero 1', countryId: 'VN', gender: 'male', birth: 1990, universe: 'historical', text: 'vietnam male' }
  ];
  const broaderDb = Array.from({ length: 30 }, (_, i) => ({
    char_key: `db_${i}`,
    name: `DB Figure ${i}`,
    countryId: 'FR',
    gender: 'female',
    birth: 1985,
    universe: 'historical',
    text: `french figure ${i}`
  }));

  const ranked = filterAndRankCandidates(strict, {
    country: 'VN',
    tgender: 'male',
    selectedMinYear: 1900,
    universe: 'historical'
  }, 25, {
    excludeKeys: ['db_0', 'db_1'],
    backfillPool: broaderDb
  });

  assert.equal(ranked.length, 25, `Expected smart backfill to return 25, got ${ranked.length}`);
  assert.ok(!ranked.some(c => c.char_key === 'db_0' || c.char_key === 'db_1'), 'Excluded keys must not appear');
  assert.ok(ranked.some(c => c.char_key === 'vn_1'), 'Strict match must be included');
});

// ---------------------------------------------------------------------------
// 3. Custom Limit / Mythic Recipe System
// ---------------------------------------------------------------------------
await test('SECRET_RECIPES & RECIPE_TEMPLATE_GUIDE document all supported fields', () => {
  const content = fs.readFileSync(path.join(__dirname, 'js/data/SecretRecipes.js'), 'utf8');
  for (const field of ['country', 'religion', 'skinTone', 'era', 'dropChance', 'customImage', 'customAudio', 'customIntro', 'goalObjective', 'miniGames']) {
    assert.ok(content.includes(field), `RECIPE_TEMPLATE_GUIDE missing field doc: ${field}`);
  }
  assert.ok(Array.isArray(SECRET_RECIPES) && SECRET_RECIPES.length > 0);
});

await test('evaluateSecretRecipes matches Hex #3b2417 against rgb(59, 36, 23)', () => {
  const gacha = new GachaModel();
  const testRecipes = [{
    id: 'test-skin-rgb',
    name: 'Shadow Monarch',
    title: 'Shadow Monarch',
    rarity: 'MYTHIC',
    conditions: { skinTone: '#3b2417' },
    dropChance: 1.0
  }];

  const hit = gacha.evaluateSecretRecipes({ skin: 'rgb(59, 36, 23)' }, testRecipes);
  assert.ok(hit, 'Expected rgb(59, 36, 23) to match #3b2417');
  assert.equal(hit.id, 'test-skin-rgb');

  const miss = gacha.evaluateSecretRecipes({ skin: 'rgb(255, 255, 255)' }, testRecipes);
  assert.equal(miss, null);
});

await test('evaluateSecretRecipes matches vietnam/vietnamese/vn aliasing & era >= 2006 (rejects 1990) & {min, max}', () => {
  const gacha = new GachaModel();
  const recipes = [{
    id: 'test-vn-era',
    name: 'Gen Z Legend',
    title: 'Gen Z Legend',
    rarity: 'MYTHIC',
    conditions: {
      ethnicity: 'vietnamese',
      country: 'vn',
      religion: 'buddhism',
      era: 2006
    },
    dropChance: 100 // percentage > 1 treated as 1.0
  }];

  assert.equal(
    gacha.evaluateSecretRecipes({ ethnicity: 'vietnam', country: 'vietnamese', religion: 'buddhism', eraYear: 2020 }, recipes)?.id,
    'test-vn-era'
  );
  assert.equal(
    gacha.evaluateSecretRecipes({ ethnicity: 'vn', country: 'VN', religion: 'buddhism', eraYear: 2006 }, recipes)?.id,
    'test-vn-era'
  );
  assert.equal(
    gacha.evaluateSecretRecipes({ ethnicity: 'vietnam', country: 'VN', religion: 'buddhism', eraYear: 1990 }, recipes),
    null
  );

  // Range object { min, max }
  const rangeRecipe = [{
    id: 'test-range',
    name: 'Range Hero',
    conditions: { era: { min: 1990, max: 2010 } },
    dropChance: 1.0
  }];
  assert.equal(gacha.evaluateSecretRecipes({ eraYear: 2000 }, rangeRecipe)?.id, 'test-range');
  assert.equal(gacha.evaluateSecretRecipes({ eraYear: 2020 }, rangeRecipe), null);
});

await test('buildSecretCard emits complete Mythic/Limit card shape', () => {
  const gacha = new GachaModel();
  const recipe = {
    id: 'myth-shape-test',
    name: 'Chrono Sovereign',
    title: 'Chrono Sovereign of All Eras',
    rarity: 'MYTHIC',
    conditions: { universe: 'multiverse', country: 'VN', gender: 'male' },
    dropChance: 1.0,
    customImage: './assets/custom/chrono.png',
    customAudio: './assets/custom/chrono.mp3',
    customIntro: 'Wields the shattered hourglass.',
    goalObjective: 'Restore the fractured century.',
    miniGames: ['lockpick_dial', 'puzzle_unlock', 'dino_runner']
  };
  const card = gacha.buildSecretCard(recipe, { universe: 'multiverse', era: 2020 });
  assert.equal(card.id, 'myth-shape-test');
  assert.equal(card.name, 'Chrono Sovereign');
  assert.equal(card.title, 'Chrono Sovereign of All Eras');
  assert.equal(card.rarity, 'MYTHIC');
  assert.equal(card.tier, 'myth');
  assert.equal(card.img, './assets/custom/chrono.png');
  assert.equal(card.customImage, './assets/custom/chrono.png');
  assert.equal(card.customAudio, './assets/custom/chrono.mp3');
  assert.equal(card.customIntro, 'Wields the shattered hourglass.');
  assert.equal(card.goalObjective, 'Restore the fractured century.');
  assert.deepEqual(card.miniGames, ['lockpick_dial', 'puzzle_unlock', 'dino_runner']);
  assert.equal(card.isSecretRecipe, true);
  assert.equal(card.isLimitCard, true);
  assert.equal(card.score, 100);
});

await test('StoryController preserves card.miniGames exact order for Mythic/Secret cards', () => {
  const stubCtrl = new StoryController({
    userProfileModel: { t: k => k, lang: 'en', getInputs: () => ({}) },
    storyModel: {},
    inventoryModel: {},
    storyView: { bindStoryActions: () => {} },
    cardView: { btnWeave: {} },
    audioView: {},
    miniGameView: {}
  });
  const secretCard = {
    name: 'Test Mythic',
    tier: 'myth',
    isSecretRecipe: true,
    isLimitCard: true,
    miniGames: ['lockpick_dial', 'mash_clash', 'rhythm_catcher']
  };
  stubCtrl.currentCard = secretCard;
  assert.equal(stubCtrl._getTotalChapters('myth', secretCard), 4);
  assert.equal(stubCtrl._getMiniGameForChapter(0, secretCard), 'lockpick_dial');
  assert.equal(stubCtrl._getMiniGameForChapter(1, secretCard), 'mash_clash');
  assert.equal(stubCtrl._getMiniGameForChapter(2, secretCard), 'rhythm_catcher');
});

console.log(`\n========================================`);
console.log(`SUMMARY: ${passed} passed, ${failed} failed`);
console.log(`========================================`);
if (failed > 0) process.exit(1);
console.log('ALL TESTS PASSED!');
