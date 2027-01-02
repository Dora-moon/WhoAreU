import assert from 'assert';

// Minimal in-memory localStorage mock
const _store = new Map();
globalThis.localStorage = {
  getItem: k => (_store.has(k) ? _store.get(k) : null),
  setItem: (k, v) => _store.set(k, String(v)),
  removeItem: k => _store.delete(k),
  clear: () => _store.clear()
};
globalThis.window = { __WHOAREU_ADMIN_MODE__: false, dispatchEvent: () => {} };

const {
  GachaModel,
  DEFAULT_RARITY_WEIGHTS,
  ADMIN_RATES_KEY,
  TIERS,
  normalizeTier,
  isRareOrHigher,
  isLegendaryOrHigher
} = await import('./js/models/GachaModel.js');
const { InventoryModel } = await import('./js/models/InventoryModel.js');
const { UserProfileModel } = await import('./js/models/UserProfileModel.js');
const { evaluateCandidateMatch } = await import('./js/models/ScoringEngine.js');
const { exchangeCardsForUpgradeTickets, fallbackStore } = await import('./api/_db.js');
const syncHandler = (await import('./api/sync-state.js')).default;

function makePool(count = 20, tier = 'common') {
  return Array.from({ length: count }, (_, i) => ({
    char_key: `char_${i}`,
    pageid: 1000 + i,
    name: `Figure ${i}`,
    score: 55,
    tier,
    rarity: tier.toUpperCase(),
    universe: 'historical',
    countryId: 'VN'
  }));
}

function makeMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(obj) { this.body = obj; return this; },
    end() { return this; }
  };
  return res;
}

// 1. Canonical rarity normalizer & legacy aliases
assert.strictEqual(normalizeTier('mid'), 'uncommon');
assert.strictEqual(normalizeTier('covert'), 'rare');
assert.strictEqual(normalizeTier('mythic'), 'myth');
assert.strictEqual(normalizeTier('myth'), 'myth');
assert.strictEqual(normalizeTier('legendary'), 'legendary');
assert.strictEqual(normalizeTier('epic'), 'epic');
assert.strictEqual(normalizeTier('rare'), 'rare');
assert.strictEqual(normalizeTier('uncommon'), 'uncommon');
assert.strictEqual(normalizeTier('common'), 'common');
assert.strictEqual(isRareOrHigher('common'), false);
assert.strictEqual(isRareOrHigher('uncommon'), false);
assert.strictEqual(isRareOrHigher('mid'), false);
assert.strictEqual(isRareOrHigher('rare'), true);
assert.strictEqual(isRareOrHigher('epic'), true);
assert.strictEqual(isRareOrHigher('legendary'), true);
assert.strictEqual(isRareOrHigher('myth'), true);
console.log('✓ Test 1: Canonical 6-tier rarity normalization & legacy aliases');

// 2. Non-admin default rates stay clean (48/24/14.5/9.5/2.5/1.5) even with override in localStorage
const pm = new UserProfileModel();
const gm = new GachaModel();
gm.userProfileModel = pm;
const sumDefaults = Object.values(DEFAULT_RARITY_WEIGHTS).reduce((a, b) => a + b, 0);
assert.strictEqual(sumDefaults, 100);
assert.deepStrictEqual(DEFAULT_RARITY_WEIGHTS, {
  common: 48,
  uncommon: 24,
  rare: 14.5,
  epic: 9.5,
  legendary: 2.5,
  myth: 1.5
});
localStorage.setItem(ADMIN_RATES_KEY, JSON.stringify({ common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, myth: 100 }));
assert.strictEqual(gm.isAdminUnlocked(), false);
const nonAdminWeights = gm.getEffectiveWeights();
assert.strictEqual(nonAdminWeights.common, 48);
assert.strictEqual(nonAdminWeights.legendary, 2.5);
assert.strictEqual(nonAdminWeights.myth, 1.5);
console.log('✓ Test 2: Non-admin default rates clean (48/24/14.5/9.5/2.5/1.5) & isolated from admin overrides');

// 3. Stale legacy 4-tier admin rate override cleared safely
window.__WHOAREU_ADMIN_MODE__ = true;
pm.isAdmin = true;
localStorage.setItem(ADMIN_RATES_KEY, JSON.stringify({ common: 58, mid: 28, rare: 12, myth: 2 }));
assert.strictEqual(gm.getAdminRateOverrides(), null);
assert.strictEqual(localStorage.getItem(ADMIN_RATES_KEY), null);
console.log('✓ Test 3: Stale legacy 4-tier wg_admin_rates_v1 cleared safely');

// 4. Admin 100% RARE -> all 1X and X10 results are 'rare' even when natural rare bucket is EMPTY
const commonOnlyPool = makePool(20, 'common');
gm.setAdminRateOverrides({ common: 0, uncommon: 0, rare: 100, epic: 0, legendary: 0, myth: 0 });
for (let i = 0; i < 15; i++) {
  const { winner } = gm.buildWheel(commonOnlyPool, false);
  assert.strictEqual(winner.tier, 'rare', `1X spin ${i} expected rare, got ${winner.tier}`);
  assert.strictEqual(winner.rarity, 'RARE');
}
const multiRare = gm.buildMultiPulls(commonOnlyPool, 10);
assert.strictEqual(multiRare.insufficientPool, false);
assert.strictEqual(multiRare.pulls.length, 10);
multiRare.pulls.forEach((c, idx) => {
  assert.strictEqual(c.tier, 'rare', `X10 rare pull ${idx} got ${c.tier}`);
  assert.strictEqual(c.rarity, 'RARE');
});
console.log('✓ Test 4: Admin 100% RARE (1X & X10) with empty natural rare bucket');

// 5. Admin 100% MYTHIC -> all 1X and X10 results are 'myth' even when natural myth bucket is EMPTY & no SecretRecipe
gm.setAdminRateOverrides({ common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, myth: 100 });
for (let i = 0; i < 15; i++) {
  const { winner, debug } = gm.buildWheel(commonOnlyPool, false);
  assert.strictEqual(winner.tier, 'myth', `1X spin ${i} expected myth, got ${winner.tier}`);
  assert.strictEqual(winner.rarity, 'MYTHIC');
  assert.strictEqual(debug.fallbackUsed, true);
}
const multiMyth = gm.buildMultiPulls(commonOnlyPool, 10);
assert.strictEqual(multiMyth.insufficientPool, false);
assert.strictEqual(multiMyth.pulls.length, 10);
multiMyth.pulls.forEach((c, idx) => {
  assert.strictEqual(c.tier, 'myth', `X10 myth pull ${idx} got ${c.tier}`);
  assert.strictEqual(c.rarity, 'MYTHIC');
});
console.log('✓ Test 5: Admin 100% MYTHIC (1X & X10) with empty natural myth bucket');

// 6. Reset default rates restores all 6 weights & non-admin simulation drops all 6 tiers naturally
gm.resetAdminRateOverrides();
window.__WHOAREU_ADMIN_MODE__ = false;
pm.isAdmin = false;
const counts = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0, myth: 0 };
// Deterministic LCG PRNG for reproducible 1200-roll simulation
let seed = 42;
const origRandom = Math.random;
Math.random = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
try {
  gm.setPity(0);
  for (let i = 0; i < 1200; i++) {
    const { winner } = gm.buildWheel(commonOnlyPool, gm.isPityGuaranteed());
    counts[winner.tier]++;
    gm.recordWinnerTier(winner.tier);
  }
} finally {
  Math.random = origRandom;
}
for (const tier of TIERS) {
  assert.ok(counts[tier] > 0, `Expected tier ${tier} to drop naturally in 1200 rolls, got ${counts[tier]}`);
}
console.log('✓ Test 6: Deterministic 1200 normal rolls dropped all 6 tiers:', counts);

// 7. 2-Tier Pity: 10 = RARE+, 25 = LEGENDARY+, resets accurately
gm.setPity(0);
gm.setLegPity(0);
gm.recordWinnerTier('common');
assert.strictEqual(gm.getPity(), 1);
assert.strictEqual(gm.getLegPity(), 1);
gm.recordWinnerTier('uncommon');
assert.strictEqual(gm.getPity(), 2);
assert.strictEqual(gm.getLegPity(), 2);
gm.recordWinnerTier('mid');
assert.strictEqual(gm.getPity(), 3);
assert.strictEqual(gm.getLegPity(), 3);
// A RARE pull resets pity10, NOT legPity25
gm.recordWinnerTier('rare');
assert.strictEqual(gm.getPity(), 0);
assert.strictEqual(gm.getLegPity(), 4);
// Pity 10/10 guarantees Rare+
gm.setPity(10);
assert.strictEqual(gm.isPityGuaranteed(), true);
const pityPull = gm.buildWheel(commonOnlyPool, gm.isPityGuaranteed());
assert.strictEqual(isRareOrHigher(pityPull.winner.tier), true, `Pity 10/10 must return Rare+, got ${pityPull.winner.tier}`);
gm.recordWinnerTier(pityPull.winner.tier);
assert.strictEqual(gm.getPity(), 0);
// Leg Pity 25/25 guarantees Legendary+
gm.setPity(0);
gm.setLegPity(25);
assert.strictEqual(gm.isLegPityGuaranteed(), true);
const legPityPull = gm.buildWheel(commonOnlyPool, false);
assert.strictEqual(isLegendaryOrHigher(legPityPull.winner.tier), true, `Leg Pity 25/25 must return Legendary+, got ${legPityPull.winner.tier}`);
gm.recordWinnerTier(legPityPull.winner.tier);
assert.strictEqual(gm.getLegPity(), 0);
assert.strictEqual(gm.getPity(), 0);
console.log('✓ Test 7: 2-tier Pity integrity (10 = RARE+, 25 = LEGENDARY+)');

// 8. Secret Recipe isolation (unrelated profile does not hijack)
const recipeHit = gm.evaluateSecretRecipes({
  universe: 'historical',
  tgender: 'male',
  ethnicity: 'german',
  country: 'DE',
  religion: 'any',
  era: 1879
});
assert.strictEqual(recipeHit, null);
console.log('✓ Test 8: Secret Recipe isolation confirmed');

// 9. Inventory save/reload preserves exact rarity
const inv = new InventoryModel();
inv.clear();
inv.syncFromRemoteCards([
  { card_id: 'c_myth', target_name: 'Myth Hero', rarity: 'myth', created_at: new Date().toISOString() },
  { card_id: 'c_leg', target_name: 'Leg Hero', rarity: 'legendary', created_at: new Date().toISOString() },
  { card_id: 'c_epic', target_name: 'Epic Hero', rarity: 'epic', created_at: new Date().toISOString() },
  { card_id: 'c_rare', target_name: 'Rare Hero', rarity: 'rare', created_at: new Date().toISOString() },
  { card_id: 'c_mid', target_name: 'Legacy Mid Hero', rarity: 'mid', created_at: new Date().toISOString() }
]);
const invStats = inv.getStats();
assert.strictEqual(invStats.myth, 1);
assert.strictEqual(invStats.legendary, 1);
assert.strictEqual(invStats.epic, 1);
assert.strictEqual(invStats.rare, 1);
assert.strictEqual(invStats.uncommon, 1);
console.log('✓ Test 9: Inventory save/reload preserves all 6 canonical rarities & legacy mid');

// 10. Option B Atomic Forge Card-to-Ticket Exchange
const uid = 'test_forge_optb';
fallbackStore.resources.clear();
fallbackStore.cards.clear();
for (let i = 0; i < 10; i++) {
  fallbackStore.cards.set(`r_${i}`, { card_id: `r_${i}`, user_id: uid, rarity: 'rare', created_at: new Date().toISOString() });
}
for (let i = 0; i < 5; i++) {
  fallbackStore.cards.set(`e_${i}`, { card_id: `e_${i}`, user_id: uid, rarity: 'epic', created_at: new Date().toISOString() });
}
fallbackStore.cards.set('l_0', { card_id: 'l_0', user_id: uid, rarity: 'legendary', created_at: new Date().toISOString() });
fallbackStore.cards.set('m_0', { card_id: 'm_0', user_id: uid, rarity: 'myth', created_at: new Date().toISOString() });

const ex1 = await exchangeCardsForUpgradeTickets({ userId: uid, recipeId: 'rare_10_to_1', cardIds: Array.from({ length: 10 }, (_, i) => `r_${i}`) });
assert.strictEqual(ex1.success, true);
assert.strictEqual(ex1.ticketsAwarded, 1);
const ex2 = await exchangeCardsForUpgradeTickets({ userId: uid, recipeId: 'epic_5_to_1', cardIds: Array.from({ length: 5 }, (_, i) => `e_${i}`) });
assert.strictEqual(ex2.success, true);
assert.strictEqual(ex2.ticketsAwarded, 1);
const ex3 = await exchangeCardsForUpgradeTickets({ userId: uid, recipeId: 'legendary_1_to_2', cardIds: ['l_0'] });
assert.strictEqual(ex3.success, true);
assert.strictEqual(ex3.ticketsAwarded, 2);
const ex4 = await exchangeCardsForUpgradeTickets({ userId: uid, recipeId: 'myth_1_to_10', cardIds: ['m_0'] });
assert.strictEqual(ex4.success, true);
assert.strictEqual(ex4.ticketsAwarded, 10);
assert.strictEqual(ex4.upgradeTickets, 14);
console.log('✓ Test 10: Option B Forge Exchange atomic transactions (1+1+2+10 = 14 tickets)');

// 11. Avatar URL API sync & 180KB rejection
const smallAvatar = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
const postOk = makeMockRes();
await syncHandler({ method: 'POST', body: { userId: 'avatar_u1', avatarUrl: smallAvatar } }, postOk);
assert.strictEqual(postOk.statusCode, 200);
assert.strictEqual(postOk.body.avatarUrl, smallAvatar);
const getOk = makeMockRes();
await syncHandler({ method: 'GET', query: { userId: 'avatar_u1' } }, getOk);
assert.strictEqual(getOk.statusCode, 200);
assert.strictEqual(getOk.body.avatarUrl, smallAvatar);
const hugeAvatar = 'data:image/webp;base64,' + 'A'.repeat(200 * 1024);
const postTooBig = makeMockRes();
await syncHandler({ method: 'POST', body: { userId: 'avatar_u1', avatarUrl: hugeAvatar } }, postTooBig);
assert.strictEqual(postTooBig.statusCode, 413);
console.log('✓ Test 11: Avatar URL GET/POST sync & >180KB rejection (HTTP 413)');

// 12. Music Visualizers default strictly to false / OFF
localStorage.clear();
const freshPm = new UserProfileModel();
assert.strictEqual(freshPm.isMusicVisualizerEnabled(), false);
assert.strictEqual(freshPm.isBottomVisualizerEnabled(), false);
console.log('✓ Test 12: Both Music Visualizers (#bgmVizBars & #bottomAudioVisualizer) default strictly to false (OFF)');

// 13. Giftcode TRUONGCON (case-insensitive, trimmed, no duplicate redemption, WAY2026 still works)
const gcRes = freshPm.redeemGiftCode('  truongcon  ');
assert.strictEqual(gcRes.success, true);
assert.strictEqual(gcRes.code, 'TRUONGCON');
const gcDup = freshPm.redeemGiftCode('TRUONGCON');
assert.strictEqual(gcDup.success, false);
assert.strictEqual(gcDup.error, 'already_redeemed');
const gcWay = freshPm.redeemGiftCode('way2026');
assert.strictEqual(gcWay.success, true);
console.log('✓ Test 13: Giftcode TRUONGCON & WAY2026 verified with anti-duplicate guard');

console.log('\nALL 13 END-TO-END REGRESSION TESTS PASSED!');
