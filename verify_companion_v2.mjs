/**
 * @file verify_companion_v2.mjs
 * @description Comprehensive verification suite for WAY Companion Bot v2.0,
 * AI Clash Arena, UI Declutter, Gacha Juice/Stats/Low-FX, and Neon DB Persistence.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Minimal localStorage shim for Node verification
const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear()
};

const root = process.cwd();
const checkExists = rel => assert.ok(fs.existsSync(path.join(root, rel)), `Missing file: ${rel}`);

console.log('1) Checking strict MVC file placement...');
[
  'js/data/BotItems.js',
  'js/models/CompanionBotModel.js',
  'js/models/ClashModel.js',
  'js/views/CompanionBotView.js',
  'js/views/AudioView.js',
  'api/_db.js',
  'api/sync-state.js',
  'verify_companion_v2.mjs'
].forEach(checkExists);

const {
  DEFAULT_BOT_NAME,
  BOT_ITEMS,
  BOT_SLOTS,
  BOT_PERSONALITIES,
  BOT_RECIPES,
  getCardSellValue,
  getBotInterventionChance
} = await import('./js/data/BotItems.js');
const { CompanionBotModel } = await import('./js/models/CompanionBotModel.js');
const { ClashModel } = await import('./js/models/ClashModel.js');
const { buildBotAvatarSvg } = await import('./js/views/CompanionBotView.js');
const { UserProfileModel } = await import('./js/models/UserProfileModel.js');
const { InventoryModel } = await import('./js/models/InventoryModel.js');
const { StoryModel } = await import('./js/models/StoryModel.js');
const { SKILL_BRANCHES } = await import('./js/models/PhaseBConstants.js');
const { fallbackStore, insertUserCard, getUserCards } = await import('./api/_db.js');
const { default: syncHandler } = await import('./api/sync-state.js');

console.log('2) Checking BotItems catalog...');
assert.equal(DEFAULT_BOT_NAME, 'Lumi');
assert.ok(BOT_ITEMS.length >= 24, `Expected >= 24 items, got ${BOT_ITEMS.length}`);
BOT_SLOTS.forEach(slot => {
  assert.ok(BOT_ITEMS.some(i => i.slot === slot), `Missing slot: ${slot}`);
});
assert.deepEqual(Object.keys(BOT_PERSONALITIES).sort(), ['hype', 'mystic', 'sassy']);
assert.ok(BOT_RECIPES.length >= 4);
assert.deepEqual(getCardSellValue('common'), { gems: 30, dust: 10 });
assert.deepEqual(getCardSellValue('mid'), { gems: 70, dust: 25 });
assert.deepEqual(getCardSellValue('rare'), { gems: 180, dust: 60 });
assert.deepEqual(getCardSellValue('myth'), { gems: 500, dust: 150 });

console.log('3) Checking CompanionBotModel + Build Code + Admin Unlock + SVG...');
const pm = new UserProfileModel();
const sm = new StoryModel();
const inv = new InventoryModel();
inv.userProfileModel = pm;
const bot = new CompanionBotModel({ userProfileModel: pm, storyModel: sm });
pm.companionBotModel = bot;

assert.equal(bot.getState().name, 'Lumi');
bot.setName('Astra');
bot.setPersonality('mystic');
bot.setDanceEnabled(false);
bot.setCustomColor('primary', '#112233');
bot.setCustomColor('glow', '#44ffaa');
bot.setCustomColor('eye', '#ffee00');
const code = bot.exportBuildCode();
assert.ok(code.startsWith('WAYBOT2:'));

const bot2 = new CompanionBotModel({ userProfileModel: pm, storyModel: sm });
bot2.resetState();
const imp = bot2.importBuildCode(code);
assert.equal(imp.success, true);
assert.equal(bot2.getState().name, 'Astra');
assert.equal(bot2.getState().personality, 'mystic');
assert.equal(bot2.getState().equipped.customColors.primary, '#112233');

// Admin auto-unlock
assert.equal(bot.isOwned('outfit_golden_tarot'), false);
pm.isAdmin = true;
assert.equal(bot.isOwned('outfit_golden_tarot'), true);
assert.equal(bot.getOwnedItems().length, BOT_ITEMS.length);
pm.isAdmin = false;

// SVG rendering with custom colors
const svg = buildBotAvatarSvg(bot.getState(), { size: 80 });
assert.ok(svg.includes('<svg'));
assert.ok(svg.includes('#112233'));
assert.ok(svg.includes('#44ffaa'));
assert.ok(svg.includes('#ffee00'));

// Offline dual reply engine
const reply = await bot.sendMessage('Chúc may mắn khi quay gacha nhé!', 'vi');
assert.equal(reply.role, 'bot');
assert.ok(reply.text.length > 5);

console.log('4) Checking Skill Tree Branch #5 (15% -> 90%), Gacha Stats & Low-FX...');
const botBranch = SKILL_BRANCHES.find(b => b.id === 'bot_mastery');
assert.ok(botBranch, 'Missing bot_mastery branch');
assert.equal(botBranch.maxLevel, 5);
assert.deepEqual([0, 1, 2, 3, 4, 5].map(getBotInterventionChance), [15, 30, 45, 60, 75, 90]);
assert.equal(pm.getBotInterventionChance(), 15);
pm.addSP(5, false);
for (let i = 0; i < 5; i++) pm.upgradeSkillNode('bot_mastery');
assert.equal(pm.getBotInterventionChance(), 90);

// Gacha Stats & Low-FX
pm.recordPullStats({ name: 'Card A', tier: 'common', score: 60 });
pm.recordPullStats({ name: 'Card B', tier: 'common', score: 65 });
pm.recordPullStats({ name: 'Card C', tier: 'rare', score: 92 });
pm.recordPullStats({ name: 'Card D', tier: 'myth', score: 99 });
const gs = pm.getGachaStats();
assert.equal(gs.totalPulls, 4);
assert.equal(gs.longestCommonStreak, 2);
assert.equal(gs.rarePct, 25);
assert.equal(gs.mythPct, 25);
assert.equal(gs.highestMatch.name, 'Card D');
assert.equal(gs.history.length, 4);

pm.setLowFx(true);
assert.equal(pm.isLowFx(), true);

console.log('5) Checking ClashModel (3-round offline + shared AI config + transparent error)...');
const clash = new ClashModel({ storyModel: sm, userProfileModel: pm });
const offRes = await clash.generateClash(
  { name: 'Albert Einstein', tier: 'rare', desc: 'Physicist' },
  { name: 'Son Goku', tier: 'myth', desc: 'Saiyan Warrior' },
  { arenaId: 'philosophy', lang: 'vi', forceOffline: true }
);
assert.equal(offRes.mode, 'offline');
assert.equal(offRes.rounds.length, 3);
assert.ok(offRes.winner);
assert.ok(offRes.mvpQuote);
assert.equal(offRes.bonusGems, 25);

// Transparent error when AI key is set and callLLM throws
sm.saveSettings({ provider: 'gemini', apiKey: 'test_key_invalid', selectedModel: 'gemini-3.8-flash' });
const origCall = sm.callLLM;
sm.callLLM = async () => { const e = new Error('HTTP 429 quota exceeded'); e.status = 429; throw e; };
let threwTransparent = false;
try {
  await clash.generateClash({ name: 'A' }, { name: 'B' }, { forceOffline: false });
} catch (err) {
  threwTransparent = Boolean(err.isAiError && err.status === 429 && err.provider === 'gemini');
}
sm.callLLM = origCall;
assert.ok(threwTransparent, 'ClashModel must throw transparent AI error (no silent fallback)');

console.log('6) Checking Neon DB / sync-state persistence & card deletion...');
const makeMockRes = () => {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    setHeader: (k, v) => { out.headers[k] = v; },
    status: code => { out.statusCode = code; return mock; },
    json: data => { out.body = data; return mock; },
    end: () => mock,
    out
  };
};
const testUid = 'verify_v2_user';
fallbackStore.resources.clear();
fallbackStore.cards.clear();

const cardId = await insertUserCard({
  user_id: testUid,
  target_name: 'Test Card To Sell',
  rarity: 'rare',
  story_json: {}
});
assert.equal((await getUserCards(testUid)).length, 1);

// POST settings_json merge
let mock = makeMockRes();
await syncHandler({
  method: 'POST',
  query: {},
  body: {
    userId: testUid,
    settings_json: { companion: bot.getState(), lowFx: true, gachaStats: pm.getGachaStats() }
  }
}, mock);
assert.equal(mock.out.statusCode, 200);
assert.equal(mock.out.body.settings_json.companion.name, 'Astra');

// Partial POST must NOT wipe companion settings
mock = makeMockRes();
await syncHandler({
  method: 'POST',
  query: {},
  body: { userId: testUid, settings_json: { theme: 'light' } }
}, mock);
assert.equal(mock.out.body.settings_json.theme, 'light');
assert.equal(mock.out.body.settings_json.companion.name, 'Astra');

// Delete sold card via POST action: 'delete_card'
mock = makeMockRes();
await syncHandler({
  method: 'POST',
  query: {},
  body: { userId: testUid, action: 'delete_card', cardId }
}, mock);
assert.equal(mock.out.statusCode, 200);
assert.equal(mock.out.body.deleted, true);

// GET confirms card is gone & settings_json intact
mock = makeMockRes();
await syncHandler({ method: 'GET', query: { userId: testUid }, body: {} }, mock);
assert.equal(mock.out.body.cards.length, 0);
assert.equal(mock.out.body.settings_json.lowFx, true);
assert.equal(mock.out.body.settings_json.companion.name, 'Astra');

console.log('7) Checking index.html UI declutter & v2 hooks...');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
[
  'id="btnHubMenu"',
  'id="hubMenuPopover"',
  'class="filter-accordion"',
  'id="companionBot"',
  'id="botFabBtn"',
  'id="clashDlg"',
  'id="clashConfirmDlg"',
  'id="sBotEnabled"',
  'id="sBotIntervention"',
  'id="sBotDance"',
  'id="sLowFx"',
  'id="profileGachaStats"',
  'id="btnBotIntervene"',
  'id="invMarket"'
].forEach(needle => assert.ok(html.includes(needle), `index.html missing ${needle}`));

console.log('\n✅ ALL WAY v2.0 CHECKS PASSED!');
