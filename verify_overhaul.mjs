import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { GachaModel, DEFAULT_RARITY_WEIGHTS, RARITY_WEIGHTS, PITY_MAX } from './js/models/GachaModel.js';
import { computeFameScore, combineMatchAndFame, evaluateCandidateMatch } from './js/models/ScoringEngine.js';
import { StoryModel, getRarityStoryConfig, ALL_MINI_GAME_IDS } from './js/models/StoryModel.js';
import { UserProfileModel } from './js/models/UserProfileModel.js';
import { GAME_CLASSES, GAME_META, normalizeAngle } from './js/views/MiniGameView.js';
import syncStateHandler from './api/sync-state.js';
import { fallbackStore } from './api/_db.js';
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

// 2. Rarity & Fame Test
await test('Rarity drop rate baseline (~5% Rare, ~0.8% Mythic) over 1,000 normal rolls', () => {
  const gm = new GachaModel();
  gm.resetPity();
  assert.ok(DEFAULT_RARITY_WEIGHTS.rare >= 4 && DEFAULT_RARITY_WEIGHTS.rare <= 6, `rare weight=${DEFAULT_RARITY_WEIGHTS.rare}`);
  assert.ok(DEFAULT_RARITY_WEIGHTS.myth <= 1.2, `myth weight=${DEFAULT_RARITY_WEIGHTS.myth}`);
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
  assert.ok(rarePct >= 2.5 && rarePct <= 8.5, `Rare rate out of bounds: ${rarePct}%`);
  assert.ok(mythPct < rarePct, `Mythic (${mythPct}%) must be strictly lower than Rare (${rarePct}%)`);
  assert.ok(mythPct <= 2.5, `Mythic rate too high: ${mythPct}%`);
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
  assert.ok(rareRate >= 8 && rareRate <= 22, `Expected ~14-15% rare (1 pity + ~5% baseline), got ${rareRate}%`);
  assert.ok(mythRate <= 4, `Mythic flooded in 10X: ${mythRate}%`);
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

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
