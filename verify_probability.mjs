import assert from 'node:assert/strict';
import { GachaModel, TIERS, PITY_MAX } from './js/models/GachaModel.js';
import { computeCandidateSelectionWeight, evaluateCandidateMatch } from './js/models/ScoringEngine.js';

const SPINS = 10000;
const results = [];

function record(caseName, metric, observed, expected, pass) {
  results.push({ caseName, metric, observed, expected, pass });
  assert.ok(pass, `${caseName} — ${metric}: observed ${observed}, expected ${expected}`);
}

function rollTierFromRates(rates) {
  let r = Math.random() * 100;
  for (const t of ['myth', 'rare', 'mid', 'common']) {
    r -= rates[t];
    if (r <= 0) return t;
  }
  return 'common';
}

function simulateSpins(gm, { skillLuckPct = 0, charmLuckPct = 0, spins = SPINS }) {
  const counts = { common: 0, mid: 0, rare: 0, myth: 0 };
  let pity = 0;
  let hardPityTriggered = 0;

  for (let i = 0; i < spins; i++) {
    const rates = gm.getEffectiveRarityRates({ skillLuckPct, charmLuckPct, pityCounter: pity });
    const sum = rates.common + rates.mid + rates.rare + rates.myth;
    assert.ok(Math.abs(sum - 100) < 0.01, `Rates must sum to 100%, got ${sum}`);
    for (const k of TIERS) assert.ok(rates[k] >= 0, `Rate ${k} must be >= 0`);

    if (pity >= PITY_MAX) hardPityTriggered++;
    const tier = rollTierFromRates(rates);
    counts[tier]++;
    if (tier === 'rare' || tier === 'myth') pity = 0;
    else pity++;
  }

  return {
    counts,
    pcts: {
      common: (counts.common / spins) * 100,
      mid: (counts.mid / spins) * 100,
      rare: (counts.rare / spins) * 100,
      myth: (counts.myth / spins) * 100
    },
    hardPityTriggered
  };
}

const gm = new GachaModel();

// ---------------------------------------------------------------------------
// Direct unit checks on getEffectiveRarityRates (Skill cap, Soft & Hard Pity)
// ---------------------------------------------------------------------------
const baseRates = gm.getEffectiveRarityRates({ skillLuckPct: 0, charmLuckPct: 0, pityCounter: 0 });
assert.equal(baseRates.common, 58);
assert.equal(baseRates.mid, 28);
assert.equal(baseRates.rare, 12);
assert.equal(baseRates.myth, 2);

const cappedRates = gm.getEffectiveRarityRates({ skillLuckPct: 99, charmLuckPct: 0, pityCounter: 0 });
const maxSkillRates = gm.getEffectiveRarityRates({ skillLuckPct: 10, charmLuckPct: 0, pityCounter: 0 });
assert.deepEqual(cappedRates, maxSkillRates, 'skillLuckPct must be strictly capped at 10%');

const soft8 = gm.getEffectiveRarityRates({ pityCounter: 8 });
const soft9 = gm.getEffectiveRarityRates({ pityCounter: 9 });
const hard10 = gm.getEffectiveRarityRates({ pityCounter: 10 });
assert.ok(Math.abs((soft8.rare + soft8.myth) - 32) < 0.01, `Soft pity 8 rare+ expected 32%, got ${soft8.rare + soft8.myth}`);
assert.ok(Math.abs((soft9.rare + soft9.myth) - 50) < 0.01, `Soft pity 9 rare+ expected 50%, got ${soft9.rare + soft9.myth}`);
assert.equal(hard10.common, 0);
assert.equal(hard10.mid, 0);
assert.ok(Math.abs((hard10.rare + hard10.myth) - 100) < 0.01);

// ---------------------------------------------------------------------------
// Case 1: Base (0% luck) — 10,000 spins (with Soft/Hard Pity active)
// ---------------------------------------------------------------------------
const rawBaseNoPity = (() => {
  const counts = { common: 0, mid: 0, rare: 0, myth: 0 };
  for (let i = 0; i < SPINS; i++) counts[rollTierFromRates(baseRates)]++;
  return {
    common: (counts.common / SPINS) * 100,
    mid: (counts.mid / SPINS) * 100,
    rare: (counts.rare / SPINS) * 100,
    myth: (counts.myth / SPINS) * 100
  };
})();
record('Case 1 (0% Luck, raw)', 'Common', `${rawBaseNoPity.common.toFixed(2)}%`, '~58% (±2%)', Math.abs(rawBaseNoPity.common - 58) <= 2);
record('Case 1 (0% Luck, raw)', 'Mid', `${rawBaseNoPity.mid.toFixed(2)}%`, '~28% (±2%)', Math.abs(rawBaseNoPity.mid - 28) <= 2);
record('Case 1 (0% Luck, raw)', 'Rare', `${rawBaseNoPity.rare.toFixed(2)}%`, '~12% (±1.5%)', Math.abs(rawBaseNoPity.rare - 12) <= 1.5);
record('Case 1 (0% Luck, raw)', 'Myth', `${rawBaseNoPity.myth.toFixed(2)}%`, '~2% (±0.8%)', Math.abs(rawBaseNoPity.myth - 2) <= 0.8);

const simBase = simulateSpins(gm, { skillLuckPct: 0, charmLuckPct: 0, spins: SPINS });
record('Case 1 (0% Luck + Pity)', 'Rare+', `${(simBase.pcts.rare + simBase.pcts.myth).toFixed(2)}%`, '> 14% (boosted by Pity)', (simBase.pcts.rare + simBase.pcts.myth) > 14);

// ---------------------------------------------------------------------------
// Case 2: Skill Luck +10% + Charm +10% (+20% totalLuck) — 10,000 spins
// ---------------------------------------------------------------------------
const simLuck = simulateSpins(gm, { skillLuckPct: 10, charmLuckPct: 10, spins: SPINS });
record('Case 2 (+20% Luck)', 'Rare', `${simLuck.pcts.rare.toFixed(2)}%`, `> Base Rare (${simBase.pcts.rare.toFixed(2)}%) & < 100%`, simLuck.pcts.rare > simBase.pcts.rare + 8 && simLuck.pcts.rare < 100);
record('Case 2 (+20% Luck)', 'Myth', `${simLuck.pcts.myth.toFixed(2)}%`, `> Base Myth (${simBase.pcts.myth.toFixed(2)}%) & < 100%`, simLuck.pcts.myth > simBase.pcts.myth + 2 && simLuck.pcts.myth < 100);
record('Case 2 (+20% Luck)', 'Not 100%', `${(simLuck.pcts.rare + simLuck.pcts.myth).toFixed(2)}%`, '< 100%', (simLuck.pcts.rare + simLuck.pcts.myth) < 100);

// ---------------------------------------------------------------------------
// Case 3: Candidate Sampling (score 95 vs 45, unowned vs owned w/ 0.25 anti-dup)
// ---------------------------------------------------------------------------
const candidates = [
  { char_key: 'high_unowned', name: 'High Unowned', score: 95, tier: 'rare' },
  { char_key: 'high_owned', name: 'High Owned', score: 95, tier: 'rare' },
  { char_key: 'low_unowned', name: 'Low Unowned', score: 45, tier: 'rare' }
];
const ownedKeys = new Set(['high_owned']);
const antiDupReduction = 0.25;

// Check exact weight math
const wHighUn = computeCandidateSelectionWeight(candidates[0], { ownedKeys, antiDupReduction });
const wHighOw = computeCandidateSelectionWeight(candidates[1], { ownedKeys, antiDupReduction });
const wLowUn = computeCandidateSelectionWeight(candidates[2], { ownedKeys, antiDupReduction });
assert.equal(wHighUn.finalWeight, 95 * 95);
assert.equal(wHighOw.finalWeight, 95 * 95 * 0.75);
assert.equal(wLowUn.finalWeight, 45 * 45);

const pickCounts = { high_unowned: 0, high_owned: 0, low_unowned: 0 };
for (let i = 0; i < SPINS; i++) {
  const picked = gm.pickWeightedCard(candidates, { ownedKeys, antiDupReduction });
  pickCounts[picked.char_key]++;
}
record(
  'Case 3 (Weighted Pool)',
  'Score 95 vs 45',
  `${pickCounts.high_unowned} vs ${pickCounts.low_unowned}`,
  'Ratio > 3.5x (~4.46x)',
  pickCounts.high_unowned / Math.max(1, pickCounts.low_unowned) > 3.5
);
record(
  'Case 3 (Anti-Dup 0.25)',
  'Unowned vs Owned (95)',
  `${pickCounts.high_unowned} vs ${pickCounts.high_owned}`,
  'Unowned > Owned (~1.33x)',
  pickCounts.high_unowned / Math.max(1, pickCounts.high_owned) > 1.15
);

// Check Stage 1 Hard Constraint rejection
const stage1Reject = evaluateCandidateMatch(
  { name: 'Wrong Country', countryId: 'FR', gender: 'female', birth: 1920, text: 'french' },
  { country: 'VN', tgender: 'male', selectedMinYear: 1900, ethnicity: 'any', religion: 'any' }
);
record('Stage 1 Hard Constraint', 'Country/Gender mismatch', String(stage1Reject.pass), 'false', stage1Reject.pass === false);

// ---------------------------------------------------------------------------
// Print PASS/FAIL Summary Table
// ---------------------------------------------------------------------------
console.log('\n=== MONTE CARLO PROBABILITY VERIFICATION (10,000 SPINS) ===');
console.log('| Case | Metric | Observed | Expected | Status |');
console.log('|------|--------|----------|----------|--------|');
for (const r of results) {
  console.log(`| ${r.caseName} | ${r.metric} | ${r.observed} | ${r.expected} | ${r.pass ? 'PASS ✓' : 'FAIL ✗'} |`);
}
console.log(`\nLive odds display sample: ${gm.getCurrentOddsDisplay().formatted}`);
console.log(`\nALL ${results.length} PROBABILITY CHECKS PASSED ✓`);
