import assert from 'node:assert/strict';
import syncStateHandler from './api/sync-state.js';
import { fallbackStore } from './api/_db.js';
import { UserProfileModel } from './js/models/UserProfileModel.js';
import { GachaModel } from './js/models/GachaModel.js';
import { StoryModel } from './js/models/StoryModel.js';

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

// Clear fallbackStore for deterministic test run
fallbackStore.resources.clear();
fallbackStore.cards.clear();

const savedAlphaSettings = {
  provider: 'gemini',
  apiKey: 'AIzaTEST123',
  model: 'gemini-2.0-flash',
  lang: 'vi',
  theme: 'dark'
};

await test('1. GET /api/sync-state?userId=test_alpha creates a new user (isNewUser: true, gems: 1600)', async () => {
  const res = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'test_alpha' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.isNewUser, true);
  assert.equal(res.body.exists, false);
  assert.equal(res.body.gems, 1600);
  assert.deepEqual(res.body.settings, {});
  assert.deepEqual(res.body.cards, []);
});

await test('2. POST /api/sync-state saves gems: 5000, user_name: "Alpha", and settings including apiKey', async () => {
  const res = makeMockRes();
  await syncStateHandler({
    method: 'POST',
    body: {
      userId: 'test_alpha',
      user_name: 'Alpha',
      gems: 5000,
      pity_counter: 3,
      total_spins: 10,
      total_exports: 1,
      settings: savedAlphaSettings
    }
  }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.gems, 5000);
  assert.equal(res.body.user_name, 'Alpha');
  assert.equal(res.body.settings.apiKey, 'AIzaTEST123');
  assert.equal(res.body.settings.provider, 'gemini');
  assert.equal(res.body.settings.model, 'gemini-2.0-flash');
  assert.equal(res.body.settings.lang, 'vi');
  assert.equal(res.body.settings.theme, 'dark');

  // Partial POST without settings must NOT wipe saved settings
  const partialRes = makeMockRes();
  await syncStateHandler({
    method: 'POST',
    body: { userId: 'test_alpha', gems: 5000 }
  }, partialRes);
  assert.equal(partialRes.statusCode, 200);
  assert.equal(partialRes.body.settings.apiKey, 'AIzaTEST123');
});

await test('3. Switching to brand-new test_beta returns isNewUser: true, gems: 1600, settings: {} (no leak)', async () => {
  const res = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'test_beta' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.isNewUser, true);
  assert.equal(res.body.exists, false);
  assert.equal(res.body.gems, 1600);
  assert.deepEqual(res.body.settings, {});
  assert.equal(res.body.user_name, '');
});

await test('4. Switching back to test_alpha returns isNewUser: false, gems: 5000, user_name: "Alpha", exact settings', async () => {
  const res = makeMockRes();
  await syncStateHandler({ method: 'GET', query: { userId: 'test_alpha' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.isNewUser, false);
  assert.equal(res.body.exists, true);
  assert.equal(res.body.gems, 5000);
  assert.equal(res.body.user_name, 'Alpha');
  assert.equal(res.body.settings.provider, 'gemini');
  assert.equal(res.body.settings.apiKey, 'AIzaTEST123');
  assert.equal(res.body.settings.model, 'gemini-2.0-flash');
  assert.equal(res.body.settings.lang, 'vi');
  assert.equal(res.body.settings.theme, 'dark');
});

await test('5. UserProfileModel.switchUserId loads Alpha without overwriting & isolates Beta cleanly', async () => {
  const origFetch = globalThis.fetch;
  let postCalledDuringSwitch = false;

  globalThis.fetch = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase();
    const u = new URL(String(url), 'http://localhost');
    const r = makeMockRes();
    if (method === 'POST') {
      postCalledDuringSwitch = true;
      await syncStateHandler({ method: 'POST', body: init.body }, r);
    } else {
      await syncStateHandler({ method: 'GET', query: { userId: u.searchParams.get('userId') } }, r);
    }
    return { ok: r.statusCode === 200, json: async () => r.body };
  };

  try {
    const pm = new UserProfileModel();
    const gm = new GachaModel();
    const sm = new StoryModel();
    pm.gachaModel = gm;
    pm.storyModel = sm;
    const inv = { clear() {}, syncFromRemoteCards() { return false; } };

    // Simulate switching to test_alpha (existing)
    const swAlpha = await pm.switchUserId('test_alpha', inv, gm);
    assert.equal(postCalledDuringSwitch, false, 'switchUserId must NOT POST before GET');
    assert.equal(swAlpha.success, true);
    assert.equal(swAlpha.isNewUser, false);
    assert.equal(pm.getGems(), 5000);
    assert.equal(pm.fields.uName, 'Alpha');
    assert.equal(pm.lang, 'vi');
    assert.equal(pm.theme, 'dark');
    assert.equal(sm.getSettings().apiKey, 'AIzaTEST123');
    assert.equal(sm.getSettings().model, 'gemini-2.0-flash');

    // Switch to brand-new test_gamma (must not leak Alpha's apiKey or gems)
    const swGamma = await pm.switchUserId('test_gamma', inv, gm);
    assert.equal(postCalledDuringSwitch, false, 'switchUserId must NOT POST for new account');
    assert.equal(swGamma.success, true);
    assert.equal(swGamma.isNewUser, true);
    assert.equal(pm.getGems(), 1600);
    assert.equal(sm.getSettings().apiKey, '');

    // Switch back to test_alpha — still intact!
    const swAlphaAgain = await pm.switchUserId('test_alpha', inv, gm);
    assert.equal(swAlphaAgain.isNewUser, false);
    assert.equal(pm.getGems(), 5000);
    assert.equal(pm.fields.uName, 'Alpha');
    assert.equal(sm.getSettings().apiKey, 'AIzaTEST123');
  } finally {
    globalThis.fetch = origFetch;
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
