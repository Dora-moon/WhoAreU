import assert from 'node:assert/strict';
import { UserProfileModel } from './js/models/UserProfileModel.js';
import { GachaModel } from './js/models/GachaModel.js';
import { GachaController } from './js/controllers/GachaController.js';
import { StoryController } from './js/controllers/StoryController.js';
import { getLocalDateKey, getISOWeekKey, LUCK_SKILL_MAX_BONUS } from './js/models/PhaseBConstants.js';
import syncStateHandler from './api/sync-state.js';

// Simple in-memory localStorage polyfill for Node
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear()
};

// Mock fetch routing directly to api/sync-state.js (uses built-in fallbackStore)
function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(obj) { this.body = obj; return this; },
    end() { return this; }
  };
  return res;
}

globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(String(url), 'http://localhost');
  if (u.pathname === '/api/sync-state') {
    const method = (opts.method || 'GET').toUpperCase();
    const req = {
      method,
      query: Object.fromEntries(u.searchParams.entries()),
      body: opts.body ? JSON.parse(opts.body) : {}
    };
    const res = makeRes();
    await syncStateHandler(req, res);
    return {
      ok: res.statusCode >= 200 && res.statusCode < 300,
      status: res.statusCode,
      async json() { return res.body; }
    };
  }
  throw new Error('Unexpected fetch: ' + url);
};

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`  [PASS] ${name}`);
  passed++;
}

console.log('=== PHASE B VERIFICATION ===');

// ---------------------------------------------------------------------------
// 1. 10X Ticket Gate & Shop Purchases
// ---------------------------------------------------------------------------
await test('SPIN 10X blocked when tickets_x10 === 0, opens Shop', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  pm.setGems(5000);
  const gm = new GachaModel();
  gm.userProfileModel = pm;
  let shopOpened = false;
  const toasts = [];
  const gc = Object.create(GachaController.prototype);
  gc.userProfileModel = pm;
  gc.gachaModel = gm;
  gc.isBusy = false;
  gc.onOpenShop = () => { shopOpened = true; };
  gc.cardView = { toast: m => toasts.push(m), updateGemsBadge: () => {}, hideResultCard: () => {} };

  const res = await gc.handleMultiPull(10);
  assert.equal(res.blocked, true);
  assert.equal(res.reason, 'no_ticket');
  assert.equal(shopOpened, true);
  assert.equal(pm.getGems(), 5000, 'Gems must NOT be charged when blocked');
  assert.equal(pm.getTicketsX10(), 0);
});

await test('Shop buys x1 & x5 tickets, charms boost luck & decrement, potion restores heart', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  pm.setGems(10000);
  const gm = new GachaModel();
  gm.userProfileModel = pm;

  // Buy 1 ticket
  const b1 = pm.buyShopItem('ticket_x10', 1);
  assert.equal(b1.success, true);
  assert.equal(pm.getTicketsX10(), 1);
  assert.equal(pm.getGems(), 10000 - 1400);

  // Buy 5 tickets
  const b5 = pm.buyShopItem('ticket_x10', 5);
  assert.equal(b5.success, true);
  assert.equal(pm.getTicketsX10(), 6);

  // Base rare weight vs charm +5% luck (Manual Charm Vault: buy stores first, activate manually)
  const baseW = gm.getEffectiveWeights();
  pm.buyShopItem('charm_advanced', 1);
  assert.equal(pm.getLuckBuff(), null, 'Buying a charm must NOT auto-activate it');
  assert.equal(pm.getOwnedCharmCount('charm_advanced'), 1, 'Bought charm stored in vault');
  const act = pm.activateCharmFromVault('charm_advanced');
  assert.equal(act.success, true);
  assert.equal(pm.getOwnedCharmCount('charm_advanced'), 0, 'Vault count decremented on activate');
  const buff = pm.getLuckBuff();
  assert.equal(buff.bonusPct, 5);
  assert.equal(buff.remainingSpins, 20);
  const buffedW = gm.getEffectiveWeights();
  assert.ok(buffedW.rare > baseW.rare, 'Rare weight should increase with Luck Charm');
  assert.ok(buffedW.myth > baseW.myth, 'Myth weight should increase with Luck Charm');

  pm.consumeLuckBuffSpins(1);
  assert.equal(pm.getLuckBuff().remainingSpins, 19);

  // Ticket consumption does not charge gems
  const gemsBefore = pm.getGems();
  const consumed = pm.consumeTicketX10();
  assert.equal(consumed, true);
  assert.equal(pm.getTicketsX10(), 5);
  assert.equal(pm.getGems(), gemsBefore, 'Consuming ticket must not charge gems');

  // Heart potion purchase + use
  pm.deductHeart();
  assert.equal(pm.getHearts(), 2);
  pm.buyShopItem('heart_potion', 1);
  assert.equal(pm.getHeartPotions(), 1);
  const useRes = pm.useHeartPotion();
  assert.equal(useRes.success, true);
  assert.equal(pm.getHearts(), 3);
  assert.equal(pm.getHeartPotions(), 0);
});

// ---------------------------------------------------------------------------
// 2. Skill Tree (Luck capped at +10%, Economy discount, Heart Fortitude)
// ---------------------------------------------------------------------------
await test('Skill Tree: Luck strictly capped at +10%, Heart Fortitude 3→5, Economy -15%', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  pm.addSP(20);
  assert.equal(pm.getUnspentSP(), 20);

  for (let i = 0; i < 5; i++) {
    assert.equal(pm.upgradeSkillNode('luck').success, true);
  }
  assert.equal(pm.getLuckSkillBonus(), LUCK_SKILL_MAX_BONUS);
  assert.equal(pm.getLuckSkillBonus(), 10);
  // Attempting to exceed max level fails
  assert.equal(pm.upgradeSkillNode('luck').success, false);
  // Even if state were manually tampered to level 99, cap stays 10%
  pm.phaseB.skill_tree.nodes.luck = 99;
  assert.equal(pm.getLuckSkillBonus(), 10, 'Luck Skill Tree MUST stay strictly capped at +10%');
  pm.phaseB.skill_tree.nodes.luck = 5;

  // Economy Lv5: -15% ticket discount, +25% story gem bonus
  for (let i = 0; i < 5; i++) pm.upgradeSkillNode('economy');
  assert.equal(pm.getEconomyDiscountPct(), 15);
  assert.equal(pm.getStoryGemBonusPct(), 25);
  assert.equal(pm.getTicketX10Price(1), Math.round(1400 * 0.85));

  // Heart Fortitude Lv2 → 4 Max Hearts, Lv4 → 5 Max Hearts
  assert.equal(pm.getMaxHearts(), 3);
  pm.upgradeSkillNode('heart'); // Lv1
  assert.equal(pm.getMaxHearts(), 3);
  pm.upgradeSkillNode('heart'); // Lv2
  assert.equal(pm.getMaxHearts(), 4);
  pm.upgradeSkillNode('heart'); // Lv3
  assert.equal(pm.getMaxHearts(), 4);
  pm.upgradeSkillNode('heart'); // Lv4
  assert.equal(pm.getMaxHearts(), 5);
});

// ---------------------------------------------------------------------------
// 3. Story SP Award & Hearts Bad Ending
// ---------------------------------------------------------------------------
await test('Mini-game failure deducts 1 Heart until 0 triggers Bad Ending', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  const sc = Object.create(StoryController.prototype);
  sc.userProfileModel = pm;

  assert.equal(pm.getHearts(), 3);
  const f1 = sc.applyMiniGameFailureHeartLoss();
  assert.equal(f1.hearts, 2);
  assert.equal(f1.isGameOver, false);

  const f2 = sc.applyMiniGameFailureHeartLoss();
  assert.equal(f2.hearts, 1);
  assert.equal(f2.isGameOver, false);

  const f3 = sc.applyMiniGameFailureHeartLoss();
  assert.equal(f3.hearts, 0);
  assert.equal(f3.isGameOver, true);
});

await test('Story completion awards +1 SP', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  assert.equal(pm.getUnspentSP(), 0);
  pm.addSP(1);
  pm.trackQuestEvent('story', 1);
  assert.equal(pm.getUnspentSP(), 1);
  assert.equal(pm.phaseB.daily_quests.progress.daily_story_1, 1);
  assert.equal(pm.phaseB.weekly_quests.progress.weekly_story_3, 1);
});

// ---------------------------------------------------------------------------
// 4. 7-Day Check-In (No Double Claim, Streak Advance, Day 7 Rewards)
// ---------------------------------------------------------------------------
await test('7-Day Check-In prevents double-claim, advances streak, awards Day 7 (+1 Ticket, +1 SP)', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  const baseDay = new Date('2026-12-01T10:00:00');

  const d1 = pm.claimCheckIn(baseDay);
  assert.equal(d1.success, true);
  assert.equal(d1.streakDay, 1);
  assert.equal(pm.getGems(), 1700);

  // Double-claim same day MUST fail
  const dup = pm.claimCheckIn(baseDay);
  assert.equal(dup.success, false);
  assert.equal(dup.error, 'already_claimed');

  // Claim days 2..7 consecutively
  for (let i = 1; i <= 6; i++) {
    const nextDay = new Date(baseDay.getTime() + i * 86400000);
    const res = pm.claimCheckIn(nextDay);
    assert.equal(res.success, true);
    assert.equal(res.streakDay, i + 1);
  }
  // Day 7 rewards: +1 Vé Quay X10 + +1 SP
  assert.equal(pm.getTicketsX10(), 1);
  assert.equal(pm.getUnspentSP(), 1);

  // Day 8 wraps back to streak 1
  const d8 = pm.claimCheckIn(new Date(baseDay.getTime() + 7 * 86400000));
  assert.equal(d8.success, true);
  assert.equal(d8.streakDay, 1);
});

// ---------------------------------------------------------------------------
// 5. Weekly Quests Progress & Reset on New ISO Week
// ---------------------------------------------------------------------------
await test('Weekly Quests track multi-action progress and reset on new ISO week key', async () => {
  localStorage.clear();
  const pm = new UserProfileModel();
  const week1 = new Date('2026-12-02T10:00:00'); // ISO week 2026-W49
  const week2 = new Date('2026-12-09T10:00:00'); // ISO week 2026-W50

  pm.ensureQuestResets(week1);
  const w1Key = getISOWeekKey(week1);
  const w2Key = getISOWeekKey(week2);
  assert.notEqual(w1Key, w2Key);

  pm.trackQuestEvent('spin', 4, week1);
  pm.trackQuestEvent('spin', 6, week1);
  assert.equal(pm.phaseB.weekly_quests.progress.weekly_spin_10, 10);

  const claimRes = pm.claimWeeklyQuest('weekly_spin_10', week1);
  assert.equal(claimRes.success, true);
  assert.equal(pm.getUnspentSP(), 1);
  assert.equal(pm.getGems(), 2100);

  // New ISO week resets progress and claimed state
  pm.ensureQuestResets(week2);
  assert.equal(pm.phaseB.weekly_quests.weekKey, w2Key);
  assert.equal(pm.phaseB.weekly_quests.progress.weekly_spin_10, 0);
  assert.equal(Object.keys(pm.phaseB.weekly_quests.claimed).length, 0);
});

// ---------------------------------------------------------------------------
// 6. Persistence Round-Trip via POST/GET /api/sync-state
// ---------------------------------------------------------------------------
await test('Full Phase B state survives POST/GET /api/sync-state round-trip', async () => {
  localStorage.clear();
  const pm1 = new UserProfileModel();
  pm1.setUserId('phaseb_tester_01');
  pm1.setGems(5000);
  pm1.buyShopItem('ticket_x10', 2);
  pm1.buyShopItem('charm_basic', 1);
  assert.equal(pm1.getOwnedCharmCount('charm_basic'), 1);
  assert.equal(pm1.getLuckBuff(), null);
  pm1.activateCharmFromVault('charm_basic');
  pm1.addSP(3);
  pm1.upgradeSkillNode('luck');
  pm1.upgradeSkillNode('economy');
  pm1.claimCheckIn();
  pm1.trackQuestEvent('spin', 3);
  pm1.trackQuestEvent('story', 1);
  pm1.claimCodexSet('codex_history', 250, 1);

  const postRes = await pm1.syncStateToRemote();
  assert.equal(postRes.success, true);

  // Simulate brand new browser session loading from remote DB
  localStorage.clear();
  const pm2 = new UserProfileModel();
  pm2.setUserId('phaseb_tester_01');
  const hydrated = await pm2.syncFromRemote();
  assert.equal(hydrated, true);

  assert.equal(pm2.getTicketsX10(), pm1.getTicketsX10());
  assert.equal(pm2.getLuckBuff().bonusPct, 2);
  assert.equal(pm2.getLuckBuff().remainingSpins, 10);
  assert.equal(pm2.getUnspentSP(), pm1.getUnspentSP());
  assert.equal(pm2.getSkillLevel('luck'), 1);
  assert.equal(pm2.getSkillLevel('economy'), 1);
  assert.equal(pm2.getCheckInState().streakDay, 1);
  assert.equal(pm2.getCheckInState().lastCheckInDate, getLocalDateKey());
  assert.equal(pm2.phaseB.daily_quests.progress.daily_spin_1, 3);
  assert.equal(pm2.phaseB.weekly_quests.progress.weekly_spin_10, 3);
  assert.equal(pm2.getCodexClaimed().codex_history, true);
});

console.log(`\nALL ${passed} PHASE B TESTS PASSED ✓`);
