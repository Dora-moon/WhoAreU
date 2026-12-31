import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { GachaModel, DEFAULT_RARITY_WEIGHTS, RARITY_WEIGHTS, PITY_MAX } from './js/models/GachaModel.js';
import { computeFameScore, combineMatchAndFame, evaluateCandidateMatch, filterAndRankCandidates } from './js/models/ScoringEngine.js';
import { StoryModel, getRarityStoryConfig, ALL_MINI_GAME_IDS } from './js/models/StoryModel.js';
import { UserProfileModel } from './js/models/UserProfileModel.js';
import { WikipediaModel } from './js/models/WikipediaModel.js';
import { GAME_CLASSES, GAME_META, normalizeAngle } from './js/views/MiniGameView.js';
import syncStateHandler from './api/sync-state.js';
import saveCardHandler from './api/save-card.js';
import updateCardNoteHandler from './api/update-card-note.js';
import { fallbackStore, upsertDiscoveredCharacters, seedFamousFiguresIfMissing, FAMOUS_HISTORICAL_FIGURES } from './api/_db.js';
import { CardView } from './js/views/CardView.js';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error('  ->', err && err.stack ? err.stack : err);
    failed++;
  }
}

function makeMockCanvas() {
  const listeners = new Map();
  const ctx = {
    clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, arc() {}, arcTo() {}, ellipse() {}, fill() {}, stroke() {},
    save() {}, restore() {}, translate() {}, rotate() {}, setTransform() {},
    fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  };
  const canvas = {
    width: 640, height: 360, clientWidth: 640, clientHeight: 360,
    getBoundingClientRect() { return { left: 0, top: 0, width: 640, height: 360 }; },
    getContext() { return ctx; },
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type) { listeners.delete(type); },
    _listeners: listeners
  };
  return { canvas, ctx };
}

function makeMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
    end() { return this; }
  };
}

// 1. Syntax check on all JS files in api/ and js/
await test('Syntax check (node --check) on all api/ and js/ files', () => {
  const dirs = ['api', 'js'];
  const files = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) files.push(full);
    }
  };
  dirs.forEach(walk);
  assert.ok(files.length > 0, 'Expected JS files to check');
  for (const f of files) {
    execSync(`node --check "${f}"`, { stdio: 'pipe' });
  }
  console.log(`  Checked ${files.length} JS files.`);
});

// 2. Rarity & Fame Test (aligned with authoritative live weights: 58/28/12/2)
await test('Rarity drop rate baseline (~12% Rare, ~2% Mythic) over 1,000 normal rolls', () => {
  const gm = new GachaModel();
  gm.resetPity();
  assert.equal(DEFAULT_RARITY_WEIGHTS.rare, 12, `rare weight=${DEFAULT_RARITY_WEIGHTS.rare}`);
  assert.equal(DEFAULT_RARITY_WEIGHTS.myth, 2, `myth weight=${DEFAULT_RARITY_WEIGHTS.myth}`);
  assert.equal(RARITY_WEIGHTS.rare, DEFAULT_RARITY_WEIGHTS.rare);

  const byTier = {
    myth: [{ name: 'M1', tier: 'myth', score: 95, fameScore: 95 }],
    rare: [{ name: 'R1', tier: 'rare', score: 88, fameScore: 85 }],
    mid: [{ name: 'D1', tier: 'mid', score: 70, fameScore: 60 }],
    common: [{ name: 'C1', tier: 'common', score: 50, fameScore: 30 }]
  };

  const counts = { myth: 0, rare: 0, mid: 0, common: 0 };
  const N = 1000;
  for (let i = 0; i < N; i++) {
    counts[gm.pickTier(byTier)]++;
  }
  const rarePct = (counts.rare / N) * 100;
  const mythPct = (counts.myth / N) * 100;
  console.log(`  1000 rolls -> myth: ${mythPct.toFixed(1)}%, rare: ${rarePct.toFixed(1)}%, mid: ${(counts.mid/N*100).toFixed(1)}%, common: ${(counts.common/N*100).toFixed(1)}%`);
  assert.ok(rarePct >= 8.0 && rarePct <= 16.0, `Rare rate out of bounds: ${rarePct}%`);
  assert.ok(mythPct < rarePct, `Mythic (${mythPct}%) must be strictly lower than Rare (${rarePct}%)`);
  assert.ok(mythPct >= 0.5 && mythPct <= 4.5, `Mythic rate out of bounds: ${mythPct}%`);
});

await test('10X Pull does not flood high-rarity cards', () => {
  const gm = new GachaModel();
  const pool = [];
  for (let i = 0; i < 4; i++) pool.push({ pageid: `m${i}`, name: `Myth ${i}`, tier: 'myth', score: 95, fameScore: 95 });
  for (let i = 0; i < 8; i++) pool.push({ pageid: `r${i}`, name: `Rare ${i}`, tier: 'rare', score: 88, fameScore: 85 });
  for (let i = 0; i < 16; i++) pool.push({ pageid: `d${i}`, name: `Mid ${i}`, tier: 'mid', score: 70, fameScore: 60 });
  for (let i = 0; i < 40; i++) pool.push({ pageid: `c${i}`, name: `Common ${i}`, tier: 'common', score: 50, fameScore: 30 });

  let totalRare = 0;
  let totalMyth = 0;
  const batches = 50;
  for (let b = 0; b < batches; b++) {
    gm.resetPity();
    const { pulls } = gm.buildMultiPulls(pool, 10);
    assert.equal(pulls.length, 10);
    for (const p of pulls) {
      if (p.tier === 'rare') totalRare++;
      if (p.tier === 'myth') totalMyth++;
    }
  }
  const rareRate = (totalRare / (batches * 10)) * 100;
  const mythRate = (totalMyth / (batches * 10)) * 100;
  console.log(`  50x10X pulls -> rare: ${rareRate.toFixed(1)}%, myth: ${mythRate.toFixed(1)}%`);
  // Authoritative 12% Rare baseline + 1 guaranteed Rare+ per 10X => expected ~20.8% Rare, ~2-3% Myth
  assert.ok(rareRate >= 14 && rareRate <= 28, `Expected ~20.8% rare (1 pity + ~12% baseline), got ${rareRate}%`);
  assert.ok(mythRate <= 6, `Mythic flooded in 10X: ${mythRate}%`);
});

await test('Fame score boosts iconic characters over obscure stubs', () => {
  const iconic = {
    name: 'Albert Einstein',
    img: 'https://upload.wikimedia.org/einstein.jpg',
    langlinksCount: 200,
    summaryEn: 'A'.repeat(450),
    targetRole: 'Legendary Nobel physicist genius',
    source: 'offline'
  };
  const stub = {
    name: 'Obscure Person',
    img: null,
    langlinksCount: 0,
    summaryEn: 'Short stub.',
    targetRole: 'Local clerk',
    source: 'wiki'
  };
  const iconicFame = computeFameScore(iconic);
  const stubFame = computeFameScore(stub);
  assert.ok(iconicFame > stubFame + 40, `Expected iconic (${iconicFame}) >> stub (${stubFame})`);
  const iconicCombined = combineMatchAndFame(80, iconicFame);
  const stubCombined = combineMatchAndFame(80, stubFame);
  assert.ok(iconicCombined > stubCombined, 'Combined score must favor higher fame');

  // Verify evaluateCandidateMatch attaches fameScore & combinedScore
  const res = evaluateCandidateMatch({ ...iconic, countryId: 'DE', birth: 1879, death: 1955, gender: 'male', universe: 'historical', text: 'german physicist nobel' }, { country: 'any', tgender: 'any', ethnicity: 'any', religion: 'any', selectedMinYear: 1800, universe: 'historical' });
  assert.ok(res.pass);
  assert.ok(typeof res.fameScore === 'number' && res.fameScore >= 70);
  assert.ok(typeof res.combinedScore === 'number');
});

// 3. Custom User ID Test
await test('Custom User ID sanitization, switchUserId, and /api/sync-state isolation', async () => {
  assert.equal(UserProfileModel.sanitizeUserId('ab'), null);
  assert.equal(UserProfileModel.sanitizeUserId('bad id!'), null);
  assert.equal(UserProfileModel.sanitizeUserId('hero_01-VN'), 'hero_01-VN');

  // Reset fallback store for clean isolation check
  fallbackStore.resources.clear();
  fallbackStore.cards.clear();

  // Save Account A
  const resPostA = makeMockRes();
  await syncStateHandler({
    method: 'POST',
    body: { userId: 'acct_alpha', user_name: 'Alpha', gems: 5555, pity_counter: 4, total_spins: 12, total_exports: 2 }
  }, resPostA);
  assert.equal(resPostA.statusCode, 200);
  assert.equal(resPostA.body.userId, 'acct_alpha');

  // Save Account B
  const resPostB = makeMockRes();
  await syncStateHandler({
    method: 'POST',
    body: { userId: 'acct_beta', user_name: 'Beta', gems: 900, pity_counter: 9, total_spins: 25, total_exports: 5 }
  }, resPostB);
  assert.equal(resPostB.statusCode, 200);

  // Read back Account A and verify isolation from Account B
  const resGetA = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'acct_alpha' } }, resGetA);
  assert.equal(resGetA.statusCode, 200);
  assert.equal(resGetA.body.user_name, 'Alpha');
  assert.equal(resGetA.body.gems, 5555);
  assert.equal(resGetA.body.pity_counter, 4);

  const resGetB = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'acct_beta' } }, resGetB);
  assert.equal(resGetB.statusCode, 200);
  assert.equal(resGetB.body.user_name, 'Beta');
  assert.equal(resGetB.body.gems, 900);
  assert.equal(resGetB.body.pity_counter, 9);

  // Fresh brand-new ID creates clean default profile
  const resGetC = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'acct_fresh' } }, resGetC);
  assert.equal(resGetC.statusCode, 200);
  assert.equal(resGetC.body.gems, 1600);
  assert.equal(resGetC.body.pity_counter, 0);

  // Test UserProfileModel.switchUserId
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    const id = new URL(u, 'http://localhost').searchParams.get('userId');
    const r = makeMockRes();
    await syncStateHandler({ method: 'GET', query: { userId: id } }, r);
    return { ok: r.statusCode === 200, json: async () => r.body };
  };
  try {
    const pm = new UserProfileModel();
    const gm = new GachaModel();
    let cleared = false;
    const fakeInv = {
      clear() { cleared = true; },
      syncFromRemoteCards() { return false; }
    };
    const bad = await pm.switchUserId('!!', fakeInv, gm);
    assert.equal(bad.success, false);

    const swA = await pm.switchUserId('acct_alpha', fakeInv, gm);
    assert.equal(swA.success, true);
    assert.equal(swA.userId, 'acct_alpha');
    assert.equal(pm.getGems(), 5555);
    assert.equal(pm.fields.uName, 'Alpha');
    assert.equal(gm.getPity(), 4);
    assert.equal(cleared, true);

    const swB = await pm.switchUserId('acct_beta', fakeInv, gm);
    assert.equal(swB.success, true);
    assert.equal(pm.getGems(), 900);
    assert.equal(gm.getPity(), 9);
  } finally {
    globalThis.fetch = origFetch;
  }
});

// 4. All 6 Mini-Games Simulation
await test('All 6 mini-games init, tick, input, win/lose, and cleanup cleanly', () => {
  const expected = ['dino_runner', 'green_zone_timing', 'puzzle_unlock', 'rhythm_catcher', 'mash_clash', 'lockpick_dial'];
  assert.deepEqual(Object.keys(GAME_CLASSES).sort(), expected.slice().sort());
  assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 1e-6 || Math.abs(normalizeAngle(Math.PI * 3) + Math.PI) < 1e-6);

  for (const key of expected) {
    assert.ok(GAME_META[key], `Missing GAME_META for ${key}`);
    const Ctor = GAME_CLASSES[key];
    const { canvas, ctx } = makeMockCanvas();
    let ended = null;
    const game = new Ctor(canvas, ctx, {
      onScore() {},
      onTime() {},
      onEnd(res) { ended = res; }
    });
    game.start();
    assert.equal(game.running, true, `${key} should start running`);

    // Exercise draw & tick without crashing
    for (let i = 0; i < 10; i++) {
      game.tick(0.016);
      if (game.running) game._draw();
    }

    // Exercise game-specific win/lose paths
    if (key === 'dino_runner') {
      game.obstacles = [];
      game.time = game.winTime;
      game.tick(0.016);
      assert.ok(ended && ended.success === true, 'dino_runner should win on surviving winTime');
    } else if (key === 'green_zone_timing') {
      for (let r = 0; r < game.maxRounds; r++) {
        game.cooldown = 0;
        game.needleAngle = game.targetAngle;
        game._triggerHit();
      }
      assert.ok(ended && ended.success === true && ended.perfect === true, 'green_zone_timing should win perfectly');
    } else if (key === 'puzzle_unlock') {
      assert.ok(Number.isFinite(game.tileSize) && game.tileSize > 0, 'puzzle_unlock tileSize must be initialized');
      game.tiles = [0, 1, 2, 3, 4, 5, 6, 8, 7];
      game.emptyIndex = 7;
      const moved = game._trySlide(8);
      assert.equal(moved, true);
      assert.ok(ended && ended.success === true, 'puzzle_unlock should win on solving');
    } else if (key === 'rhythm_catcher') {
      assert.ok(game.keys instanceof Set, 'BaseMiniGame.keys must remain a Set (no laneKeys collision)');
      assert.ok(Array.isArray(game.laneKeys), 'rhythm_catcher.laneKeys must be an array');
      game.spawned = game.maxNotes;
      game.hits = game.maxNotes;
      game.misses = 0;
      game.notes = [];
      game.tick(0.016);
      assert.ok(ended && ended.success === true && ended.perfect === true, 'rhythm_catcher should win perfectly');
    } else if (key === 'mash_clash') {
      for (let t = 0; t < game.targetTaps + 15; t++) game._registerTap();
      assert.ok(ended && ended.success === true, 'mash_clash should win on reaching target taps');
    } else if (key === 'lockpick_dial') {
      for (let k = 0; k < 5 && !ended; k++) {
        game.pickAngle = game.targetAngle;
        game._tryUnlock();
      }
      assert.ok(ended && ended.success === true && ended.perfect === true, 'lockpick_dial should unlock cleanly');
    }

    // Exercise destroy / cleanup
    game.destroy();
    assert.equal(game.running, false, `${key} should stop after destroy()`);
    assert.equal(canvas._listeners.size, 0, `${key} should remove canvas listeners on destroy()`);
  }
});

// 5. Story & Audio Guard Test
await test('StoryModel rarity scaling, offline multi-template choices & smart gameIds', () => {
  const sm = new StoryModel();
  const pm = new UserProfileModel();

  const cases = [
    { tier: 'common', ch: 1, choices: 2, minG: 0, maxG: 1 },
    { tier: 'mid', ch: 2, choices: 3, minG: 1, maxG: 2 },
    { tier: 'rare', ch: 3, choices: 4, minG: 2, maxG: 3 },
    { tier: 'myth', ch: 4, choices: 4, minG: 3, maxG: 4 }
  ];

  for (const tc of cases) {
    const cfg = getRarityStoryConfig(tc.tier);
    assert.equal(cfg.chapters, tc.ch, `${tc.tier} chapters`);
    assert.equal(cfg.choices, tc.choices, `${tc.tier} choices`);

    const card = {
      name: 'Albert Einstein',
      birth: 1879,
      death: 1955,
      countryId: 'DE',
      desc: 'Physicist who solved ciphers and fled across bridges',
      summary: 'Albert Einstein developed relativity and changed physics forever.',
      tier: tc.tier,
      source: 'offline'
    };
    const X = sm.buildCtx(card, pm.getInputs(), pm);
    const story = sm.offlineStory(X);

    assert.equal(story.en.chapters.length, tc.ch, `${tc.tier} EN chapters length`);
    assert.equal(story.vi.chapters.length, tc.ch, `${tc.tier} VI chapters length`);
    assert.equal(story.en.choices.length, tc.choices, `${tc.tier} EN choices length`);
    assert.equal(story.vi.choices.length, tc.choices, `${tc.tier} VI choices length`);

    const gameIds = story.en.chapters
      .map(c => c.miniGameContext && c.miniGameContext.gameId)
      .filter(Boolean);
    assert.ok(gameIds.length >= tc.minG && gameIds.length <= tc.maxG, `${tc.tier} gameIds count ${gameIds.length}`);
    for (const gid of gameIds) {
      assert.ok(ALL_MINI_GAME_IDS.includes(gid), `Invalid gameId: ${gid}`);
    }
  }
});

await test('CardView does NOT autoplay customAudio unless autoPlayAudio: true', () => {
  const prevDoc = globalThis.document;
  const prevAudio = globalThis.Audio;

  let playCalls = 0;
  class MockAudio {
    constructor() { this.paused = true; this.ended = false; this.volume = 0.7; this.src = ''; }
    addEventListener() {}
    load() {}
    play() { playCalls++; this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  globalThis.Audio = MockAudio;

  const cv = Object.create(CardView.prototype);
  cv._audioEl = null;
  cv._activeCustomAudio = null;
  cv._activeCustomAudioSrc = null;
  cv._audioToggleBtn = null;
  cv._audioIsVi = false;
  cv._audioPriming = false;
  cv._audioUnlocked = false;
  cv.rcard = { className: '', offsetWidth: 0, classList: { add() {}, remove() {} } };
  cv.rBan = { replaceChildren() {}, appendChild() {} };
  cv.rImg = { style: {}, replaceChildren() {}, appendChild() {}, append() {} };
  cv.rName = { textContent: '' };
  cv.rMeta = { textContent: '' };
  cv.rDesc = { textContent: '' };
  cv.rSum = { className: '', replaceChildren() {} };
  cv.rScore = { replaceChildren() {} };
  cv.rBars = { replaceChildren() {} };
  cv.rLink = { href: '', hidden: false, textContent: '', removeAttribute() {} };
  cv.rSrc = { textContent: '' };
  cv.btnWeave = { parentElement: null };
  cv.resultSection = { hidden: true, scrollIntoView() {} };
  cv.renderCardImage = () => {};
  cv.renderDossierBadge = () => ({});

  globalThis.document = {
    createElement() {
      return { className: '', textContent: '', style: {}, setAttribute() {}, remove() {}, append() {}, appendChild() {} };
    },
    createTextNode(t) { return { textContent: t }; }
  };

  try {
    const card = {
      name: 'Mythic Test',
      tier: 'myth',
      rarity: 'MYTHIC',
      isLimitCard: true,
      score: 100,
      customAudio: '/assets/audio/test.mp3',
      customIntro: 'Intro'
    };
    const pm = new UserProfileModel();

    // Default (no options) -> MUST NOT autoplay
    cv.showResultCard(card, pm);
    assert.equal(playCalls, 0, 'Default showResultCard must NOT autoplay customAudio');

    // Explicit autoPlayAudio: false (i18n/theme re-render) -> MUST NOT autoplay
    cv.showResultCard(card, pm, { autoPlayAudio: false });
    assert.equal(playCalls, 0, 'showResultCard({ autoPlayAudio: false }) must NOT autoplay');

    // Explicit autoPlayAudio: true (1X reveal / Force Test Pull) -> MUST autoplay once
    cv.showResultCard(card, pm, { autoPlayAudio: true });
    assert.equal(playCalls, 1, 'showResultCard({ autoPlayAudio: true }) MUST play customAudio');

    // Clean stop on hideResultCard
    cv.hideResultCard();
    assert.equal(cv._activeCustomAudio, null, 'hideResultCard must stop and clear active audio');
  } finally {
    globalThis.document = prevDoc;
    globalThis.Audio = prevAudio;
  }
});

// 6. ScoringEngine cross-country backfill & Adolf Hitler exact match test
await test('ScoringEngine: Austria 1889 filter vs Vietnamese backfill & Adolf Hitler', () => {
  const filters = { universe: 'historical', gender: 'male', country: 'austria', era: 1889 };

  const vnCandidate = {
    char_key: 'vn_test_cand',
    name: 'Nguyễn Văn A',
    universe: 'historical',
    country: 'vietnam',
    gender: 'male',
    era_year: 1920,
    text: 'vietnamese historical figure'
  };
  const hitlerCandidate = {
    char_key: 'adolf_hitler',
    name: 'Adolf Hitler',
    universe: 'historical',
    country: 'austria',
    gender: 'male',
    era_year: 1889,
    text: 'austrian-born german politician'
  };

  // Direct evaluation
  const hitlerEval = evaluateCandidateMatch(hitlerCandidate, filters);
  assert.equal(hitlerEval.pass, true, 'Adolf Hitler must pass Austria 1889 male filter');
  assert.ok(hitlerEval.score >= 85, `Expected Adolf Hitler score >= 85, got ${hitlerEval.score}`);

  const vnEval = evaluateCandidateMatch(vnCandidate, filters);
  assert.equal(vnEval.pass, false, 'Vietnamese candidate must not pass Austria strict filter');
  assert.ok(vnEval.score <= 40, `Expected Vietnamese candidate score <= 40, got ${vnEval.score}`);

  // Backfill behavior when fewer than minSurvivors pass
  const ranked = filterAndRankCandidates([vnCandidate, hitlerCandidate], filters, 5);
  const backfilledVn = ranked.find(c => c.char_key === 'vn_test_cand');
  assert.ok(backfilledVn, 'Vietnamese candidate should appear in backfill');
  assert.ok(backfilledVn.score <= 40, `Backfilled VN score must be <= 40, got ${backfilledVn.score}`);
  assert.equal(backfilledVn.isCrossCountryBackfill, true, 'Backfilled VN must set isCrossCountryBackfill === true');
  assert.equal(backfilledVn.matchLabel, 'Khác quốc gia (gợi ý mở rộng)');
});

// 7. discovered_characters upsert preservation & iconic figures validateEntity
await test('discovered_characters: preserve img_url on duplicate upsert & iconic figures pass validateEntity', async () => {
  fallbackStore.discoveredCharacters.clear();
  const seedRes = await seedFamousFiguresIfMissing({ force: true });
  assert.equal(seedRes.success, true);
  assert.ok(fallbackStore.discoveredCharacters.size >= FAMOUS_HISTORICAL_FIGURES.length);

  // Duplicate upsert with null img_url MUST NOT overwrite existing non-null img_url
  const existing = fallbackStore.discoveredCharacters.get('leonardo_da_vinci');
  assert.ok(existing && existing.img_url, 'Expected seeded Leonardo da Vinci with img_url');
  const originalImg = existing.img_url;
  await upsertDiscoveredCharacters([{
    char_key: 'leonardo_da_vinci',
    name: 'Leonardo da Vinci',
    country: 'any',
    img_url: null
  }]);
  const after = fallbackStore.discoveredCharacters.get('leonardo_da_vinci');
  assert.equal(after.img_url, originalImg, 'Duplicate upsert with null img_url must preserve existing img_url');
  assert.equal(after.country, 'italy', 'Duplicate upsert with country=any must preserve existing country');

  // Every iconic figure must pass WikipediaModel.validateEntity
  const wm = new WikipediaModel();
  for (const fig of FAMOUS_HISTORICAL_FIGURES) {
    const ok = wm.validateEntity({
      title: fig.name,
      extract: fig.bio_en,
      description: fig.target_role
    }, 'en', false);
    assert.equal(ok, true, `Iconic figure rejected by validateEntity: ${fig.name}`);
  }
});

// 8. Recipe Notes E2E (fallbackStore) with strict user_id isolation
await test('Recipe Notes E2E: save-card -> update-card-note -> sync-state (isolated per user)', async () => {
  fallbackStore.resources.clear();
  fallbackStore.cards.clear();

  const filters = {
    universe: 'historical',
    country: 'austria',
    gender: 'male',
    ethnicity: 'german',
    religion: 'any',
    era: 1889,
    skinTone: 'any',
    hobby: 'art'
  };

  // Save card for user A
  const saveRes = makeMockRes();
  await saveCardHandler({
    method: 'POST',
    body: {
      userId: 'note_user_a',
      targetName: 'Adolf Hitler',
      rarity: 'rare',
      recipe_note: 'Initial note',
      recipe_filters: filters
    }
  }, saveRes);
  assert.equal(saveRes.statusCode, 200);
  const cardId = saveRes.body.card_id;
  assert.ok(cardId, 'Expected card_id from save-card');

  // Cross-user update MUST be rejected (404)
  const crossRes = makeMockRes();
  await updateCardNoteHandler({
    method: 'POST',
    body: {
      userId: 'note_user_b',
      cardId,
      recipe_note: 'Hacked note'
    }
  }, crossRes);
  assert.equal(crossRes.statusCode, 404, 'Other user must not update someone else card note');

  // Edit note for owner user A
  const updRes = makeMockRes();
  await updateCardNoteHandler({
    method: 'POST',
    body: {
      userId: 'note_user_a',
      cardId,
      recipe_note: 'Edited tip: Austria + 1889 + male',
      recipe_filters: filters
    }
  }, updRes);
  assert.equal(updRes.statusCode, 200);
  assert.equal(updRes.body.success, true);
  assert.equal(updRes.body.card_id, cardId);
  assert.equal(updRes.body.recipe_note, 'Edited tip: Austria + 1889 + male');
  assert.deepEqual(updRes.body.recipe_filters, filters);

  // Verify persistence via GET /api/sync-state for user A
  const getARes = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'note_user_a' } }, getARes);
  assert.equal(getARes.statusCode, 200);
  assert.equal(getARes.body.cards.length, 1);
  assert.equal(getARes.body.cards[0].recipe_note, 'Edited tip: Austria + 1889 + male');
  assert.deepEqual(getARes.body.cards[0].recipe_filters, filters);
  assert.equal(getARes.body.inventory[0].recipe_note, 'Edited tip: Austria + 1889 + male');

  // Verify NO leak to user B
  const getBRes = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'note_user_b' } }, getBRes);
  assert.equal(getBRes.statusCode, 200);
  assert.equal(getBRes.body.cards.length, 0, 'User A card & note must not leak to User B');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
