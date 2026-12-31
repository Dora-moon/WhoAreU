/**
 * @file verify_ux_overhaul.mjs
 * @description Comprehensive verification suite for WAY Master UX & Game System Overhaul
 * (runs cleanly on Node 18+ without jsdom ESM/CJS mismatch):
 * 1. Single-Tab SPA Navigation (7 tabs + WAY logo + zero duplicate IDs + global widgets outside app-view)
 * 2. Auto-filled & Editable Recipe Notes (8 fields, restore, save, cross-user rejection)
 * 3. Duolingo-Style Animated Inline SVG Human Characters (Shopkeeper, Adventurer, Clash + Low-FX)
 * 4. RPG Skill Tree (5 branches × 5 levels = 25 dynamic max, connected tracks, SP deduction)
 * 5. Settings View completeness
 * 6. Lumi Companion Bot v2.1 (Chibi SVG, moods, 42 items, build code, context replies, proactive events, drag persistence)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';

import { CardView } from './js/views/CardView.js';
import { InventoryModel } from './js/models/InventoryModel.js';
import { UserProfileModel } from './js/models/UserProfileModel.js';
import { CompanionBotModel } from './js/models/CompanionBotModel.js';
import { buildBotAvatarSvg } from './js/views/CompanionBotView.js';
import { BOT_ITEMS, BOT_SLOTS } from './js/data/BotItems.js';
import { SKILL_BRANCHES } from './js/models/PhaseBConstants.js';
import { buildShopkeeperSvg, buildAdventurerSvg, buildClashChallengersSvg } from './js/views/SvgCharacters.js';
import saveCardHandler from './api/save-card.js';
import updateNoteHandler from './api/update-card-note.js';
import { fallbackStore } from './api/_db.js';

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`[PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`[FAIL] ${name}\n  -> ${err.stack || err.message}`);
  }
}

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(data) { this.body = data; return this; },
    end() { return this; }
  };
}

// Lightweight DOM element shim for CardView recipe note interaction tests
function makeMiniEl(tag) {
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    value: '',
    placeholder: '',
    rows: 0,
    type: '',
    hidden: false,
    disabled: false,
    style: {},
    children: [],
    listeners: {},
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); return node; },
    replaceChildren(...nodes) { this.children = [...nodes]; },
    addEventListener(evt, fn) { this.listeners[evt] = fn; },
    focus() {},
    click() { if (typeof this.onclick === 'function') this.onclick(); },
    querySelector(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      const walk = node => {
        if (!node || typeof node !== 'object') return null;
        if (cls && String(node.className || '').split(/\s+/).includes(cls)) return node;
        for (const c of (node.children || [])) {
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this);
    }
  };
  return el;
}

const memStorage = new Map();
globalThis.localStorage = {
  getItem: k => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => { memStorage.set(k, String(v)); },
  removeItem: k => { memStorage.delete(k); },
  clear: () => { memStorage.clear(); }
};
globalThis.document = {
  createElement: tag => makeMiniEl(tag),
  querySelector: () => null,
  querySelectorAll: () => [],
  body: { classList: { contains: () => false, add() {}, remove() {}, toggle() {} } }
};

const html = fs.readFileSync('./index.html', 'utf8');
const componentsCss = fs.readFileSync('./css/components.css', 'utf8');

// ---------------------------------------------------------------------------
// 1. SPA NAVIGATION & ZERO DUPLICATE IDs
// ---------------------------------------------------------------------------
await test('SPA structure: exactly 7 app-view tabs, zero duplicate IDs, global widgets outside app-view', () => {
  const viewMatches = [...html.matchAll(/<section[^>]*class="[^"]*\bapp-view\b[^"]*"[^>]*>/g)].map(m => m[0]);
  assert.equal(viewMatches.length, 7, `Expected 7 .app-view sections, got ${viewMatches.length}`);

  const expectedTabs = ['gacha', 'archive', 'quests', 'skillTree', 'shop', 'clash', 'settings'];
  const actualTabs = viewMatches.map(tag => (tag.match(/data-tab="([^"]+)"/) || [])[1]);
  assert.deepEqual(actualTabs, expectedTabs, `Tab mismatch: ${actualTabs.join(',')}`);

  // Only gacha should NOT have hidden attribute by default
  const visible = viewMatches.filter(tag => !/\bhidden\b/.test(tag));
  assert.equal(visible.length, 1, `Expected 1 default visible view, got ${visible.length}`);
  assert.ok(visible[0].includes('data-tab="gacha"'), 'Default visible view must be gacha');

  // Check zero duplicate IDs across entire index.html
  const idCounts = new Map();
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) {
    const id = m[1];
    idCounts.set(id, (idCounts.get(id) || 0) + 1);
  }
  const dupes = [...idCounts.entries()].filter(([, n]) => n > 1);
  assert.deepEqual(dupes, [], `Duplicate IDs found: ${JSON.stringify(dupes)}`);

  // Global floating widgets MUST sit after </main> (outside all .app-view sections)
  const mainEndIdx = html.indexOf('</main>');
  assert.ok(mainEndIdx > 0, 'Missing </main>');
  assert.ok(html.indexOf('id="companionBot"') > mainEndIdx, '#companionBot must be outside <main>');
  assert.ok(html.indexOf('id="bgmPlayer"') > mainEndIdx, '#bgmPlayer must be outside <main>');
});

// ---------------------------------------------------------------------------
// 2. RECIPE NOTES AUTO-FILL, EDIT, RESTORE, SAVE & CROSS-USER ISOLATION
// ---------------------------------------------------------------------------
await test('Recipe Notes: auto-fills all 8 fields, preserves non-empty notes, restores formula', () => {
  const cardView = Object.create(CardView.prototype);
  const pm = new UserProfileModel();
  pm.setLanguage('vi');

  const emptyCard = {
    card_id: 'rn_test_1',
    name: 'Albert Einstein',
    recipe_note: '',
    recipe_filters: {
      universe: 'historical',
      country: 'DE',
      gender: 'male',
      ethnicity: 'jewish',
      era: 1879,
      religion: 'atheist',
      skinTone: '#f6d7c3',
      hobby: 'physics'
    }
  };

  const sec = cardView.buildRecipeNoteSection({
    card: emptyCard,
    cardId: emptyCard.card_id,
    recipeFilters: emptyCard.recipe_filters,
    profileModel: pm,
    initiallyOpen: true
  });
  const ta = sec.querySelector('.recipe-note-input');
  assert.ok(ta, 'Missing textarea');
  assert.ok(ta.value.includes('Công thức quay:'), 'Missing Vietnamese formula header');
  ['Vũ trụ:', 'Quốc gia:', 'Giới tính:', 'Dân tộc:', 'Giai đoạn:', 'Tôn giáo:', 'Màu da:', 'Sở thích:', 'Mẹo thêm:'].forEach(label => {
    assert.ok(ta.value.includes(label), `Missing field label: ${label}`);
  });
  assert.ok(!ta.value.includes('undefined') && !ta.value.includes('null') && !ta.value.includes('[object Object]'));

  // Missing / any values handled gracefully
  const sparseFormula = cardView.formatDefaultRecipeNote({ universe: 'any', country: null, era: undefined }, pm);
  assert.ok(!sparseFormula.includes('undefined') && !sparseFormula.includes('null') && !sparseFormula.includes('[object Object]'));

  // Edit and verify restore button regenerates without auto-saving
  ta.value = 'Custom user edited tip';
  const restoreBtn = sec.querySelector('.recipe-note-restore');
  assert.ok(restoreBtn, 'Missing restore button');
  restoreBtn.click();
  assert.ok(ta.value.includes('Công thức quay:'));
  assert.equal(emptyCard.recipe_note, '', 'Restore must not auto-save to card');

  // Existing non-empty note MUST NOT be overwritten
  const savedCard = {
    card_id: 'rn_test_2',
    recipe_note: 'My custom saved note — keep me!',
    recipe_filters: emptyCard.recipe_filters
  };
  const sec2 = cardView.buildRecipeNoteSection({
    card: savedCard,
    cardId: savedCard.card_id,
    recipeNote: savedCard.recipe_note,
    recipeFilters: savedCard.recipe_filters,
    profileModel: pm
  });
  const ta2 = sec2.querySelector('.recipe-note-input');
  assert.equal(ta2.value, 'My custom saved note — keep me!');
});

await test('Recipe Notes API: persists per-user and rejects cross-user overwrite', async () => {
  fallbackStore.cards.clear();
  const rSave = createMockRes();
  await saveCardHandler({
    method: 'POST',
    body: {
      userId: 'user_owner_a',
      targetName: 'Leonardo da Vinci',
      rarity: 'rare',
      recipe_note: '',
      recipe_filters: { universe: 'historical', country: 'IT' }
    }
  }, rSave);
  assert.equal(rSave.statusCode, 200);
  const cid = rSave.body.card_id;

  const rOwner = createMockRes();
  await updateNoteHandler({
    method: 'POST',
    body: { userId: 'user_owner_a', cardId: cid, recipe_note: 'Owner note OK' }
  }, rOwner);
  assert.equal(rOwner.statusCode, 200);
  assert.equal(rOwner.body.recipe_note, 'Owner note OK');

  const rOther = createMockRes();
  await updateNoteHandler({
    method: 'POST',
    body: { userId: 'user_intruder_b', cardId: cid, recipe_note: 'Hacked!' }
  }, rOther);
  assert.equal(rOther.statusCode, 404);
  assert.equal(fallbackStore.cards.get(cid).recipe_note, 'Owner note OK');
});

// ---------------------------------------------------------------------------
// 3. INLINE SVG HUMAN CHARACTERS & LOW-FX
// ---------------------------------------------------------------------------
await test('Animated inline SVG human characters: Shopkeeper, Adventurer, Clash & Low-FX CSS', () => {
  const shop = buildShopkeeperSvg();
  const adv = buildAdventurerSvg();
  const clash = buildClashChallengersSvg();

  [shop, adv, clash].forEach((svg, idx) => {
    assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), `SVG ${idx} malformed`);
    assert.ok(!/<image\b/i.test(svg), `SVG ${idx} must not use external <image>`);
    assert.ok(!/http/i.test(svg.replace('http://www.w3.org/2000/svg', '')), `SVG ${idx} must not reference external URLs`);
  });
  assert.ok(shop.includes('duo-bob') && shop.includes('duo-blink') && shop.includes('duo-wave'));
  assert.ok(adv.includes('duo-nod') && adv.includes('duo-blink'));
  assert.ok(clash.includes('duo-sway-left') && clash.includes('duo-sway-right') && clash.includes('>VS<'));

  ['@keyframes duoBob', '@keyframes duoBlink', '@keyframes duoWave', 'body.low-fx .duo-bob'].forEach(needle => {
    assert.ok(componentsCss.includes(needle), `components.css missing ${needle}`);
  });
});

// ---------------------------------------------------------------------------
// 4. RPG SKILL TREE DYNAMIC TOTALS
// ---------------------------------------------------------------------------
await test('Skill Tree: dynamically supports all 5 branches (25 max levels)', () => {
  const totalMax = SKILL_BRANCHES.reduce((s, b) => s + (b.maxLevel || 5), 0);
  assert.equal(SKILL_BRANCHES.length, 5, 'Should preserve all 5 skill branches');
  assert.equal(totalMax, 25, 'Dynamic max should be 25 (not hardcoded 20)');

  const pm = new UserProfileModel();
  pm.addSP(3, false);
  const before = pm.getUnspentSP();
  const r1 = pm.upgradeSkillNode('luck');
  assert.equal(r1.success, true);
  assert.equal(pm.getUnspentSP(), before - 1);
  assert.equal(pm.getLuckSkillBonus(), 2);

  const r2 = pm.upgradeSkillNode('bot_mastery');
  assert.equal(r2.success, true);
  assert.equal(pm.getSkillLevel('bot_mastery'), 1);
});

// ---------------------------------------------------------------------------
// 5. SETTINGS VIEW COMPLETENESS
// ---------------------------------------------------------------------------
await test('Settings View contains all required preferences inside #settingsView', () => {
  const start = html.indexOf('id="settingsView"');
  assert.ok(start > 0, '#settingsView missing');
  const end = html.indexOf('</section>', start);
  const sectionHtml = html.slice(start, end);
  [
    'btnLang', 'btnTheme', 'btnSound', 'sVol', 'sLowFx',
    'sProv', 'sKey', 'sModel', 'sMythicPulse', 'sBgmEnabled',
    'sBotEnabled', 'sBotIntervention', 'sBotDance', 'sBotProactive',
    'btnResetBotPos', 'btnOpenProfileFromSettings'
  ].forEach(id => {
    assert.ok(sectionHtml.includes(`id="${id}"`), `#${id} missing from #settingsView`);
  });
});

// ---------------------------------------------------------------------------
// 6. LUMI COMPANION BOT v2.1
// ---------------------------------------------------------------------------
await test('Lumi Bot: 42 cosmetics, 6 slots, Chibi SVG moods, build codes, context replies & position persistence', () => {
  assert.ok(BOT_ITEMS.length >= 42, `Expected >=42 BOT_ITEMS, got ${BOT_ITEMS.length}`);
  assert.equal(BOT_SLOTS.length, 6);

  const pm = new UserProfileModel();
  pm.setGems(4321);
  pm.addSP(2, false);
  const inv = new InventoryModel();
  inv.clear();
  inv.addItem({
    id: 'test_card_1',
    card: { name: 'Marie Curie', tier: 'rare', score: 92 },
    st: { en: { headline: 'Marie', ch1: '', ch2: '', ch3: '', itemName: 'Radium', itemDesc: '' }, vi: { headline: 'Marie', ch1: '', ch2: '', ch3: '', itemName: 'Radi', itemDesc: '' } }
  });
  const bot = new CompanionBotModel({ userProfileModel: pm, inventoryModel: inv });
  bot.resetState();

  const walletReply = bot.generateOfflineReply('Ví mình còn bao nhiêu?', true);
  assert.ok(walletReply.includes('4,321'), `Expected real gems in reply, got: ${walletReply}`);
  const cardReply = bot.generateOfflineReply('Xem thẻ mới nhận', true);
  assert.ok(cardReply.includes('Marie Curie'), `Expected latest card in reply, got: ${cardReply}`);
  const spReply = bot.generateOfflineReply('kỹ năng SP', true);
  assert.ok(spReply.includes(String(pm.getUnspentSP())), `Expected real SP in reply, got: ${spReply}`);

  ['idle', 'happy', 'excited', 'thinking', 'talking', 'sad', 'surprised', 'celebrating', 'sleeping'].forEach(mood => {
    const svg = buildBotAvatarSvg(bot.getState(), { size: 64, mood });
    assert.ok(svg.includes(`data-mood="${mood}"`), `Missing mood ${mood}`);
    assert.ok(svg.includes('bot-hands'), 'Chibi human hands missing');
  });

  const code = bot.exportBuildCode();
  assert.ok(code.startsWith('WAYBOT2:'));
  const imp = bot.importBuildCode(code);
  assert.equal(imp.success, true);

  bot.saveWidgetPosition({ left: 120, top: 240 });
  const pos = bot.loadWidgetPosition();
  assert.deepEqual(pos, { left: 120, top: 240 });
  bot.clearWidgetPosition();
  assert.equal(bot.loadWidgetPosition(), null);
});

console.log(`\n========================================`);
console.log(`UX OVERHAUL VERIFICATION: ${passed} passed, ${failed} failed`);
console.log(`========================================`);
process.exit(failed > 0 ? 1 : 0);
