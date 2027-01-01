/**
 * @file verify_master_v2.mjs
 * @description Comprehensive verification suite for Master Upgrade v2.1 (ALL 10 ASSERTIONS).
 */

import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';

import {
  fallbackStore,
  getUserResources,
  insertUserCard,
  getUserCards,
  exchangeCardsForUpgradeTickets
} from './api/_db.js';
import syncStateHandler from './api/sync-state.js';
import exchangeHandler from './api/exchange-upgrade-tickets.js';

import { GachaUpgradeModel, LEVEL_UP_COSTS, UPGRADE_ITEM_PRICES } from './js/models/GachaUpgradeModel.js';
import { UserProfileModel, getEffectiveInputs } from './js/models/UserProfileModel.js';
import {
  evaluateCandidateMatch,
  computeFameFactor,
  computeFinalRankScore,
  getCandidateEraMetadata,
  NEUTRAL_FAME_FACTOR
} from './js/models/ScoringEngine.js';
import { GachaModel } from './js/models/GachaModel.js';
import { GachaController } from './js/controllers/GachaController.js';
import { MultiSourceCrawler, FANDOM_WIKI_CONFIGS } from './js/models/MultiSourceCrawler.js';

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

const filesToCheck = [
  'api/_db.js',
  'api/sync-state.js',
  'api/exchange-upgrade-tickets.js',
  'api/character-pool.js',
  'js/models/GachaUpgradeModel.js',
  'js/models/UserProfileModel.js',
  'js/models/ScoringEngine.js',
  'js/models/GachaModel.js',
  'js/models/MultiSourceCrawler.js',
  'js/models/WikipediaModel.js',
  'js/views/ProfileView.js',
  'js/views/CompanionBotView.js',
  'js/views/UpgradeView.js',
  'js/controllers/AppController.js',
  'js/controllers/GachaController.js'
];

// ---------------------------------------------------------------------------
// 1. node --check passes on every created/modified .js file
// ---------------------------------------------------------------------------
for (const file of filesToCheck) {
  execSync(`node --check "${file}"`, { stdio: 'pipe' });
}
console.log('[PASS 1] node --check passed on all', filesToCheck.length, 'JS files.');

// ---------------------------------------------------------------------------
// 2. getEffectiveInputs strips all locked filters for Lv.1 users
// ---------------------------------------------------------------------------
const fullProfile = {
  universe: 'historical',
  country: 'VN',
  tgender: 'male',
  era: 1945,
  eraYear: 1945,
  year: 1945,
  eraFrom: 1900,
  eraTo: 1960,
  selectedMinYear: 1945,
  hobbies: 'chess',
  trait: 'collects hats',
  ethnicity: 'han',
  ethnicityCustom: 'custom eth',
  religion: 'buddhism',
  skin: '#c68642',
  skinTone: '#c68642',
  absurd: 50
};

const lv1 = getEffectiveInputs(fullProfile, { level: 1 }, false);
assert.equal(lv1.country, 'VN');
assert.equal(lv1.tgender, 'male');
assert.equal(lv1.era, 'any');
assert.equal(lv1.eraFrom, null);
assert.equal(lv1.eraTo, null);
assert.equal(lv1.selectedMinYear, 500);
assert.equal(lv1.hobbies, '');
assert.equal(lv1.hobby, '');
assert.equal(lv1.trait, '');
assert.equal(lv1.ethnicity, 'any');
assert.equal(lv1.ethnicityCustom, '');
assert.equal(lv1.religion, 'any');
assert.equal(lv1.skinTone, 'any');

const adminEff = getEffectiveInputs(fullProfile, { level: 1 }, true);
assert.equal(adminEff.religion, 'buddhism');
assert.equal(adminEff.ethnicity, 'han');
assert.equal(adminEff.hobbies, 'chess');
assert.equal(adminEff.eraFrom, 1900);
console.log('[PASS 2] getEffectiveInputs strips all locked filters for Lv.1 (and unlocks for server admin).');

// ---------------------------------------------------------------------------
// 3. Forged client-side isAdmin: true is rejected by the server
// ---------------------------------------------------------------------------
const nonAdminId = 'usr_test_nonadmin';
await getUserResources(nonAdminId, 1600);
const forgedReq = {
  method: 'POST',
  body: { userId: nonAdminId, isAdmin: true, gems: 999999999, settings_json: { isAdmin: true } }
};
const forgedRes = createMockRes();
await syncStateHandler(forgedReq, forgedRes);
assert.equal(forgedRes.statusCode, 403);
assert.equal(forgedRes.body.success, false);
assert.equal(forgedRes.body.isAdmin, false);

const checkAfter = await getUserResources(nonAdminId);
assert.equal(checkAfter.gems, 1600, 'Forged admin request must not mutate gems');
assert.equal(checkAfter.is_admin, false);
console.log('[PASS 3] Forged client-side isAdmin: true rejected with HTTP 403.');

// ---------------------------------------------------------------------------
// 4 & 5. Concurrent exchange guard + Atomic 10 RARE -> +1 & 1 MYTHIC -> +10
// ---------------------------------------------------------------------------
const exUser = 'usr_exchange_test';
await getUserResources(exUser, 1600);

const rareIds = [];
for (let i = 1; i <= 10; i++) {
  const cid = await insertUserCard({
    card_id: String(1000 + i),
    user_id: exUser,
    target_name: `Rare Hero ${i}`,
    rarity: 'rare',
    story_json: {}
  });
  rareIds.push(cid);
}

const mythId = await insertUserCard({
  card_id: '2001',
  user_id: exUser,
  target_name: 'Mythic Legend',
  rarity: 'myth',
  story_json: {}
});

// Simulated failure MUST roll back and preserve all 10 rare cards & award 0 tickets
let simErr = null;
const failRes = await exchangeCardsForUpgradeTickets({
  userId: exUser,
  recipeId: 'rare_10_to_1',
  cardIds: rareIds,
  simulateFailure: true
});
assert.equal(failRes.success, false);
const cardsAfterFail = await getUserCards(exUser);
assert.equal(cardsAfterFail.length, 11, 'No cards may be lost on simulated transaction failure');
const resAfterFail = await getUserResources(exUser);
assert.equal(resAfterFail.settings_json.upgrade.upgradeTickets, 0, '0 tickets awarded on failure');

// Two concurrent exchange requests using the same mythic card ID
const [c1, c2] = await Promise.all([
  exchangeCardsForUpgradeTickets({
    userId: exUser,
    recipeId: 'myth_1_to_10',
    cardIds: [mythId],
    idempotencyKey: 'idem_myth_1'
  }),
  exchangeCardsForUpgradeTickets({
    userId: exUser,
    recipeId: 'myth_1_to_10',
    cardIds: [mythId],
    idempotencyKey: 'idem_myth_2'
  })
]);
const successes = [c1, c2].filter(r => r.success);
assert.equal(successes.length, 1, 'Only one of two concurrent exchanges may succeed');
const resAfterMyth = await getUserResources(exUser);
assert.equal(resAfterMyth.settings_json.upgrade.upgradeTickets, 10, '1 MYTHIC -> +10 tickets');

// Exchange 10 RARE -> +1 ticket
const rareReq = {
  method: 'POST',
  body: { userId: exUser, recipeId: 'rare_10_to_1', cardIds: rareIds, idempotencyKey: 'idem_rare_1' }
};
const rareRes = createMockRes();
await exchangeHandler(rareReq, rareRes);
assert.equal(rareRes.statusCode, 200);
assert.equal(rareRes.body.success, true);
assert.equal(rareRes.body.ticketsAwarded, 1);
assert.equal(rareRes.body.upgradeTickets, 11);
const finalCards = await getUserCards(exUser);
assert.equal(finalCards.length, 0, 'All exchanged cards removed atomically');
console.log('[PASS 4 & 5] Concurrent exchange guard & atomic 10 RARE -> +1 / 1 MYTHIC -> +10 verified with rollback.');

// ---------------------------------------------------------------------------
// 6. Level-up does NOT consume totalSpins; SPIN 10X increments totalSpins by 10
// ---------------------------------------------------------------------------
assert.equal(UPGRADE_ITEM_PRICES.detailModeTicket, 1200);
assert.equal(UPGRADE_ITEM_PRICES.autoTickets, 300);
assert.equal(UPGRADE_ITEM_PRICES.autoSpeedBoost, 800);
assert.equal(LEVEL_UP_COSTS['1→2'].tickets, 1);
assert.equal(LEVEL_UP_COSTS['1→2'].gems, 200);
assert.equal(LEVEL_UP_COSTS['1→2'].totalSpins, 10);

const pm = new UserProfileModel();
pm.setGems(1000);
pm.totalSpins = 10;
const up = new GachaUpgradeModel({ level: 1, upgradeTickets: 5 });
pm.upgradeModel = up;

const lvlRes = up.tryLevelUp({ userProfileModel: pm });
assert.equal(lvlRes.success, true);
assert.equal(lvlRes.newLevel, 2);
assert.equal(pm.getTotalSpins(), 10, 'totalSpins must NOT be consumed on level-up');
assert.equal(pm.getGems(), 800, '200 Gems deducted for 1->2');
assert.equal(up.getUpgradeTickets(), 4, '1 ticket deducted for 1->2');

// Check SPIN 10X increments totalSpins by exactly 10
pm.addTicketsX10(1);
const pool12 = Array.from({ length: 12 }, (_, i) => ({
  pageid: 500 + i,
  char_key: `hero_${i}`,
  name: `Hero ${i}`,
  tier: i === 0 ? 'rare' : 'common',
  score: 80,
  universe: 'historical',
  countryId: 'VN'
}));
const gm = new GachaModel();
gm.userProfileModel = pm;
const mockView = {
  pullBtn: null, pull10xBtn: null,
  renderPity() {}, renderTrack() {}, setPulling() {}, setStatus() {},
  highlightWinner() {}, triggerScreenEffects() {},
  spinTo: async () => {}
};
const mockCardView = {
  hideResultCard() {}, updateGemsBadge() {}, toast() {}, confetti() {},
  showMultiPullModal() {}, showResultCard() {}, updateInventoryBadge() {},
  primeCustomAudio() {}
};
const ctrl = new GachaController({
  userProfileModel: pm,
  wikipediaModel: {
    offlinePool: () => pool12,
    getInstantSpinCandidates: async () => pool12,
    buildDossier: () => ({}),
    score: () => ({ total: 80, parts: {}, tier: 'common' })
  },
  gachaModel: gm,
  rouletteView: mockView,
  cardView: mockCardView,
  audioView: { init() {}, tick() {}, win() {} },
  storyController: { hideStory() {}, setCurrentCard() {} }
});
const beforeSpins = pm.getTotalSpins();
await ctrl.handleMultiPull(10);
assert.equal(pm.getTotalSpins() - beforeSpins, 10, 'SPIN 10X must increment totalSpins by exactly 10');
console.log('[PASS 6] Level-up preserves totalSpins & SPIN 10X increments totalSpins by exactly 10.');

// ---------------------------------------------------------------------------
// 7. ScoringEngine separation, 1.0/0.5/reject, zero-weight, fictional era
// ---------------------------------------------------------------------------
// Empty activeFilters -> matchScore = 100
const noFilterEval = evaluateCandidateMatch(
  { name: 'Neutral', universe: 'historical' },
  { universe: 'historical', country: 'any', tgender: 'any', era: 500, ethnicity: 'any', religion: 'any' }
);
assert.equal(noFilterEval.pass, true);
assert.equal(noFilterEval.matchScore, 100);
assert.equal(noFilterEval.fameFactor, NEUTRAL_FAME_FACTOR);
assert.equal(noFilterEval.finalRankScore, computeFinalRankScore(100, NEUTRAL_FAME_FACTOR));

// Exact 1.0 / 0.5 / reject metadata rules + zero-weight equal fallback
const mixedCand = { name: 'Partial', universe: 'historical', countryId: 'VN', gender: '' };
const zeroW = evaluateCandidateMatch(
  mixedCand,
  { universe: 'historical', country: 'VN', tgender: 'male' },
  { detailWeights: { country: 0, gender: 0, era: 0, hobby: 0, ethnicity: 0, religion: 0 } }
);
assert.equal(zeroW.pass, true);
assert.equal(zeroW.matchedCriteria.country, 1.0);
assert.equal(zeroW.matchedCriteria.gender, 0.5);
assert.equal(zeroW.matchScore, 75, 'Equal weights on (1.0, 0.5) must give matchScore=75');

const mismatchEval = evaluateCandidateMatch(
  { name: 'Mismatch', universe: 'historical', countryId: 'FR' },
  { universe: 'historical', country: 'VN' }
);
assert.equal(mismatchEval.pass, false);

// Fictional character birth year must never be fabricated from releaseYear
const ficMeta = getCandidateEraMetadata({
  name: 'Hero',
  universe: 'fictional',
  birth: 2015,
  releaseYear: 2015
});
assert.equal(ficMeta.eraType, 'fictional');
assert.equal(ficMeta.eraConfidence, 'unknown');
assert.equal(ficMeta.year, null);

// Fame factor uses sitelinks / favorites / 0.35 fallback
assert.ok(computeFameFactor({ sitelinks: 100 }) > NEUTRAL_FAME_FACTOR);
assert.ok(computeFameFactor({ favorites: 10000 }) > NEUTRAL_FAME_FACTOR);
assert.equal(computeFameFactor({}), NEUTRAL_FAME_FACTOR);
console.log('[PASS 7] ScoringEngine separation, 1.0/0.5/reject, zero-weight, and fictional era guard verified.');

// ---------------------------------------------------------------------------
// 8. Insufficient pool blocks cleanly without deducting Gems/tickets
// ---------------------------------------------------------------------------
const gemsBeforeIns = pm.getGems();
const ticketsBeforeIns = pm.getTicketsX10() + 1;
pm.addTicketsX10(1);
let lastToast = '';
mockCardView.toast = msg => { lastToast = msg; };

const emptyWiki = {
  offlinePool: () => [],
  getInstantSpinCandidates: async () => [],
  fetchPool: async () => [],
  buildDossier: () => ({}),
  score: () => ({ total: 50, parts: {}, tier: 'common' })
};
ctrl.wikipediaModel = emptyWiki;
const r1x = await ctrl.handlePull();
assert.equal(r1x.blocked, true);
assert.equal(r1x.reason, 'insufficient_pool');
assert.equal(pm.getGems(), gemsBeforeIns, 'Insufficient pool must NOT deduct Gems');

const r10x = await ctrl.handleMultiPull(10);
assert.equal(r10x.blocked, true);
assert.equal(r10x.reason, 'insufficient_pool');
assert.equal(pm.getTicketsX10(), ticketsBeforeIns, 'Insufficient pool must NOT deduct 10X ticket');
assert.ok(lastToast.length > 0, 'Must show toast on insufficient pool');
console.log('[PASS 8] Insufficient pool blocks spin cleanly without deducting Gems or tickets.');

// ---------------------------------------------------------------------------
// 9. Auto-Spin stops automatically when Gems run out & prevents concurrent pulls
// ---------------------------------------------------------------------------
assert.equal(FANDOM_WIKI_CONFIGS.length, 24, 'Must have 24 Fandom wiki configs');
const upAuto = new GachaUpgradeModel({ level: 8, autoTickets: 2, autoSpeedBoost: true });
assert.equal(upAuto.getAutoSpinIntervalMs(), 30000);
assert.equal(upAuto.activateAutoTicket(), true);
pm.upgradeModel = upAuto;
const lumiLogs = [];
ctrl.companionBotView = { appendSpinLog: e => lumiLogs.push(e) };
pm.setGems(10); // Less than spin cost
const stopRes = await ctrl.runAutoSpinTick();
assert.equal(stopRes.stopped, true);
assert.equal(stopRes.reason, 'out_of_gems');
assert.equal(upAuto.getAutoTicketState().isActive, false);
assert.ok(lumiLogs.some(l => l.type === 'auto_stopped' && l.reason === 'out_of_gems'));

// Concurrent lock check
ctrl._autoSpinLock = true;
const lockedRes = await ctrl.runAutoSpinTick();
assert.equal(lockedRes.skipped, true);
assert.equal(lockedRes.reason, 'locked');
ctrl._autoSpinLock = false;
console.log('[PASS 9] Auto-Spin stops when Gems run out, logs to Lumi, and blocks concurrent pulls.');

// ---------------------------------------------------------------------------
// 10. Failed transactions never deduct Gems
// ---------------------------------------------------------------------------
pm.setGems(100);
const upFail = new GachaUpgradeModel({ level: 1, upgradeTickets: 5 });
pm.totalSpins = 10;
const failLvl = upFail.tryLevelUp({ userProfileModel: pm });
assert.equal(failLvl.success, false);
assert.equal(failLvl.reason, 'not_enough_gems');
assert.equal(pm.getGems(), 100, 'Failed level-up must not deduct Gems');
assert.equal(upFail.getUpgradeTickets(), 5, 'Failed level-up must not consume tickets');
assert.equal(upFail.getLevel(), 1);
console.log('[PASS 10] Failed transactions never deduct Gems or tickets.');

// Extra sanity: MultiSourceCrawler has dedup & excludeKeys support
const crawler = new MultiSourceCrawler({});
const deduped = crawler.applyPostFetchFilterAndDedup([
  { name: 'Albert Einstein', qid: 'Q937', universe: 'historical', countryId: 'DE' },
  { name: 'A. Einstein', qid: 'Q937', universe: 'historical', countryId: 'DE' },
  { name: 'Category:Scientists', universe: 'historical' }
], { universe: 'historical' }, []);
assert.equal(deduped.length, 1, 'Cross-source QID dedup + Wikipedia noise gate must keep exactly 1');
console.log('[BONUS PASS] MultiSourceCrawler QID dedup & noise gate verified.');

console.log('\n✅ ALL 10 MASTER UPGRADE v2.1 VERIFICATION CHECKS PASSED!');
