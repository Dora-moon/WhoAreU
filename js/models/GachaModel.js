/**
 * @file GachaModel.js
 * @description Dynamic drop rate weights, rarity tiers, Pity system,
 * and horizontal CS:GO style roulette card strip generation.
 */

import { SECRET_RECIPES } from '../data/SecretRecipes.js';
import { computeCandidateSelectionWeight, getCandidateSelectionKey } from './ScoringEngine.js';

export const DEFAULT_RARITY_WEIGHTS = Object.freeze({
  myth: 2,     // 2% Mythic
  rare: 12,    // 12% Rare baseline
  mid: 28,     // 28% Mid
  common: 58   // 58% Common
});

export const RARITY_WEIGHTS = {
  myth: 2,
  rare: 12,
  mid: 28,
  common: 58
};

export const ADMIN_RATES_KEY = 'wg_admin_rates_v1';
export const ADMIN_FORCE_RECIPE_KEY = 'wg_admin_force_recipe_100_v1';

export const TIERS = ['myth', 'rare', 'mid', 'common'];
export const PITY_MAX = 10;
export const WIN_INDEX = 64;
export const TOTAL_CARDS = 80;

export class GachaModel {
  constructor() {
    GachaModel.instance = this;
    this.storageKey = 'wg_pity';
    this.pity = this._loadPity();
    this.userProfileModel = null;
    this._inMemoryForceRecipe100 = false;
  }

  isAdminUnlocked() {
    return Boolean(
      (typeof window !== 'undefined' && window.__WHOAREU_ADMIN_MODE__) ||
      (this.userProfileModel && this.userProfileModel.isAdmin)
    );
  }

  getAdminRateOverrides() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(ADMIN_RATES_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const sanitized = {};
      for (const k of TIERS) {
        const n = Number(parsed[k]);
        if (!Number.isFinite(n) || n < 0) return null;
        sanitized[k] = n;
      }
      const total = TIERS.reduce((sum, k) => sum + sanitized[k], 0);
      if (total <= 0) return null;
      return sanitized;
    } catch (e) {
      return null;
    }
  }

  setAdminRateOverrides(weights = {}) {
    const sanitized = {};
    for (const k of TIERS) {
      const n = Number(weights[k]);
      sanitized[k] = Number.isFinite(n) && n >= 0 ? n : DEFAULT_RARITY_WEIGHTS[k];
    }
    const total = TIERS.reduce((sum, k) => sum + sanitized[k], 0);
    if (total <= 0) {
      return this.resetAdminRateOverrides();
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ADMIN_RATES_KEY, JSON.stringify(sanitized));
      }
    } catch (e) {}
    return sanitized;
  }

  resetAdminRateOverrides() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(ADMIN_RATES_KEY);
      }
    } catch (e) {}
    return { ...DEFAULT_RARITY_WEIGHTS };
  }

  /**
   * Normalized Rarity Drop Table with Luck & Soft/Hard Pity.
   * - Base rates: common 58%, mid 28%, rare 12%, myth 2% (sum = 100%).
   * - skillLuckPct strictly capped at 10 (0..10).
   * - Shifts probability mass from common (and mid if common bottoms out)
   *   into rare (+0.75 * shift) and myth (+0.25 * shift).
   * - Soft Pity: pityCounter === 8 adds +18% to rare+, pityCounter === 9 adds +36%.
   * - Hard Pity: pityCounter >= 10 forces rare/myth (100% combined).
   * Always guarantees every rate >= 0 and exact sum === 100.
   */
  getEffectiveRarityRates({ skillLuckPct = 0, charmLuckPct = 0, pityCounter = 0 } = {}) {
    const base = {
      common: DEFAULT_RARITY_WEIGHTS.common,
      mid: DEFAULT_RARITY_WEIGHTS.mid,
      rare: DEFAULT_RARITY_WEIGHTS.rare,
      myth: DEFAULT_RARITY_WEIGHTS.myth
    };

    const cappedSkillLuck = Math.max(0, Math.min(10, Number(skillLuckPct) || 0));
    const safeCharmLuck = Math.max(0, Number(charmLuckPct) || 0);
    const totalLuck = cappedSkillLuck + safeCharmLuck;
    const pity = Math.max(0, Math.floor(Number(pityCounter) || 0));

    // Hard Pity: force 100% Rare+ preserving Rare/Myth ratio after luck bonus
    if (pity >= PITY_MAX) {
      const rareRaw = base.rare + 0.75 * totalLuck;
      const mythRaw = base.myth + 0.25 * totalLuck;
      const rpTotal = rareRaw + mythRaw;
      const rare = rpTotal > 0 ? +((rareRaw / rpTotal) * 100).toFixed(4) : 85;
      const myth = +(100 - rare).toFixed(4);
      return { common: 0, mid: 0, rare, myth };
    }

    const softPityBonus = pity === 9 ? 36 : pity === 8 ? 18 : 0;
    const totalShift = totalLuck + softPityBonus;

    let common = base.common;
    let mid = base.mid;
    let rare = base.rare;
    let myth = base.myth;

    if (totalShift > 0) {
      const maxAvailableShift = common + mid;
      const appliedShift = Math.min(totalShift, maxAvailableShift);

      // Pull from common first, then mid if common bottoms out
      const fromCommon = Math.min(common, appliedShift);
      common -= fromCommon;
      const fromMid = Math.min(mid, appliedShift - fromCommon);
      mid -= fromMid;

      rare += 0.75 * appliedShift;
      myth += 0.25 * appliedShift;
    }

    // Clamp & normalize so all rates >= 0 and sum === 100
    common = Math.max(0, common);
    mid = Math.max(0, mid);
    rare = Math.max(0, rare);
    myth = Math.max(0, myth);

    const sum = common + mid + rare + myth;
    if (sum <= 0) return { ...base };

    common = +((common / sum) * 100).toFixed(4);
    mid = +((mid / sum) * 100).toFixed(4);
    rare = +((rare / sum) * 100).toFixed(4);
    myth = +(100 - common - mid - rare).toFixed(4);
    if (myth < 0) {
      common = Math.max(0, +(common + myth).toFixed(4));
      myth = 0;
    }

    return { common, mid, rare, myth };
  }

  getCurrentLuckBreakdown() {
    const pm = this.userProfileModel;
    const skillLuckPct = pm && typeof pm.getLuckSkillBonus === 'function'
      ? Math.max(0, Math.min(10, Number(pm.getLuckSkillBonus()) || 0))
      : 0;
    const buff = pm && typeof pm.getLuckBuff === 'function' ? pm.getLuckBuff() : null;
    const charmLuckPct = buff ? Math.max(0, Number(buff.bonusPct) || 0) : 0;
    return {
      skillLuckPct,
      charmLuckPct,
      totalLuck: skillLuckPct + charmLuckPct,
      charmSpinsLeft: buff ? Number(buff.remainingSpins) || 0 : 0
    };
  }

  /**
   * Live summary helper for UI & Companion Bot showing exact current % drop rates
   * including active Skill Tree Luck, Charm Luck, and Soft/Hard Pity state.
   */
  getCurrentOddsDisplay() {
    const { skillLuckPct, charmLuckPct, totalLuck, charmSpinsLeft } = this.getCurrentLuckBreakdown();
    const pityCounter = this.getPity();
    const softPityBonus = pityCounter === 9 ? 36 : pityCounter === 8 ? 18 : 0;
    const isHardPity = pityCounter >= PITY_MAX;
    const rates = this.getEffectiveRarityRates({ skillLuckPct, charmLuckPct, pityCounter });

    return {
      rates,
      baseRates: { ...DEFAULT_RARITY_WEIGHTS },
      skillLuckPct,
      charmLuckPct,
      totalLuck,
      charmSpinsLeft,
      pityCounter,
      softPityBonus,
      isHardPity,
      formatted: `Common ${rates.common.toFixed(1)}% · Mid ${rates.mid.toFixed(1)}% · Rare ${rates.rare.toFixed(1)}% · Mythic ${rates.myth.toFixed(1)}%`
    };
  }

  getEffectiveWeights() {
    if (this.isAdminUnlocked()) {
      const overrides = this.getAdminRateOverrides();
      if (overrides) return { ...overrides };
    }
    const { skillLuckPct, charmLuckPct } = this.getCurrentLuckBreakdown();
    return this.getEffectiveRarityRates({
      skillLuckPct,
      charmLuckPct,
      pityCounter: this.getPity()
    });
  }

  getNormalizedRates(weights = null) {
    const w = weights || this.getEffectiveWeights();
    const total = TIERS.reduce((sum, k) => sum + Math.max(0, Number(w[k]) || 0), 0);
    const out = {};
    for (const k of TIERS) {
      out[k] = total > 0 ? (Math.max(0, Number(w[k]) || 0) / total) * 100 : 0;
    }
    return out;
  }

  getForceRecipe100() {
    if (!this.isAdminUnlocked()) return false;
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(ADMIN_FORCE_RECIPE_KEY);
        if (raw !== null) return raw === 'true' || raw === '1';
      }
    } catch (e) {}
    return Boolean(this._inMemoryForceRecipe100);
  }

  setForceRecipe100(enabled) {
    const val = Boolean(enabled);
    this._inMemoryForceRecipe100 = val;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ADMIN_FORCE_RECIPE_KEY, val ? 'true' : 'false');
      }
    } catch (e) {}
    return val;
  }

  _loadPity() {
    try {
      if (typeof localStorage === 'undefined') return 0;
      const v = localStorage.getItem(this.storageKey);
      return v == null ? 0 : Number(JSON.parse(v)) || 0;
    } catch (e) {
      return 0;
    }
  }

  _savePity() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.storageKey, JSON.stringify(this.pity));
    } catch (e) {}
  }

  getPity() {
    return this.pity;
  }

  setPity(val) {
    this.pity = Math.max(0, Number(val) || 0);
    this._savePity();
    return this.pity;
  }

  isPityGuaranteed() {
    return this.pity >= PITY_MAX;
  }

  incrementPity() {
    this.pity += 1;
    this._savePity();
    return this.pity;
  }

  resetPity() {
    this.pity = 0;
    this._savePity();
    return this.pity;
  }

  recordWinnerTier(tier) {
    // A Rare+ pull (rare or MYTHIC) resets the pity counter.
    // A common/mid pull increments it. If it reaches PITY_MAX the next
    // pull is guaranteed Rare+ and the counter is reset immediately after.
    if (tier === 'rare' || tier === 'myth') {
      this.resetPity();
    } else {
      this.incrementPity();
    }
    return this.pity;
  }

  // Returns the tier to force for this pull, or null for a normal roll.
  // When pity has hit PITY_MAX the next pull is guaranteed Rare+.
  forceTierIfNeeded(byTier) {
    if (!this.isPityGuaranteed()) return null;
    if (byTier.rare && byTier.rare.length) return 'rare';
    if (byTier.myth && byTier.myth.length) return 'myth';
    return null;
  }

  // Convert rgb(r, g, b) / rgba(r, g, b, a) / #rgb / #rrggbb to lowercase #rrggbb.
  static normalizeColorToHex(val) {
    if (!val) return '';
    const s = String(val).trim().toLowerCase();
    if (!s || s === 'any') return s;
    const hex6 = s.match(/^#([0-9a-f]{6})$/i);
    if (hex6) return `#${hex6[1].toLowerCase()}`;
    const hex3 = s.match(/^#([0-9a-f]{3})$/i);
    if (hex3) {
      const [r, g, b] = hex3[1].toLowerCase().split('');
      return `#${r}${r}${g}${g}${b}${b}`;
    }
    const rgb = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
    if (rgb) {
      const toHex = n => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
      return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`;
    }
    return s;
  }

  // Normalize country/ethnicity aliases (e.g. vietnam/vietnamese/vn -> 'vietnam').
  static normalizeGeoOrEth(val) {
    const s = String(val || '').trim().toLowerCase();
    if (!s || s === 'any') return 'any';
    if (s === 'vn' || s === 'vietnam' || s === 'vietnamese' || s === 'việt nam' || s === 'viet nam' || s === 'kinh') {
      return 'vietnam';
    }
    return s;
  }

  // Evaluate a single recipe's era condition against the user's era input.
  static matchesEraCondition(recipeEra, userInputs = {}) {
    if (recipeEra === undefined || recipeEra === null || recipeEra === '' || String(recipeEra).trim().toLowerCase() === 'any') {
      return true;
    }

    const rawUserEra = userInputs.selectedMinYear ?? userInputs.eraYear ?? userInputs.year ?? userInputs.era;
    const userNum = (rawUserEra !== undefined && rawUserEra !== null && rawUserEra !== '')
      ? Number(rawUserEra)
      : NaN;

    // Range object: { min, max }
    if (typeof recipeEra === 'object' && recipeEra !== null) {
      if (!Number.isFinite(userNum)) return false;
      const hasMin = recipeEra.min !== undefined && recipeEra.min !== null && recipeEra.min !== '';
      const hasMax = recipeEra.max !== undefined && recipeEra.max !== null && recipeEra.max !== '';
      const min = hasMin ? Number(recipeEra.min) : -Infinity;
      const max = hasMax ? Number(recipeEra.max) : Infinity;
      if (hasMin && !Number.isFinite(min)) return false;
      if (hasMax && !Number.isFinite(max)) return false;
      return userNum >= min && userNum <= max;
    }

    // Numeric era (2006 or '2006'): match when userEra >= recipeEra
    const recipeStr = String(recipeEra).trim().toLowerCase();
    const recipeNum = Number(recipeStr);
    if (Number.isFinite(recipeNum)) {
      if (!Number.isFinite(userNum)) return false;
      return userNum >= recipeNum;
    }

    // String ERAS key fallback (e.g. 'century_19')
    return String(rawUserEra || '').trim().toLowerCase() === recipeStr;
  }

  // Evaluate every SecretRecipe UNCONDITIONALLY against the current profile inputs.
  // Returns the first recipe whose conditions match and passes dropChance, or null.
  // Accepts optional `recipesOverride` array for unit testing.
  evaluateSecretRecipes(inputs = {}, recipesOverride = null) {
    const norm = s => String(s ?? '').trim().toLowerCase();
    const iname = norm(inputs.name);
    const iage = String(inputs.age ?? '').trim();
    const irole = norm(inputs.roleKey || inputs.roleCustom);
    const ihobby = norm(inputs.hobbies);

    // Hard-coded Secret Admin Mode trigger (case-insensitive, trimmed).
    const ADMIN_TRIGGER = {
      name: 'datmtp12345',
      age: '20',
      role: 'dev',
      hobby: 'code game'
    };
    if (
      iname === ADMIN_TRIGGER.name &&
      iage === ADMIN_TRIGGER.age &&
      irole === ADMIN_TRIGGER.role &&
      ihobby === ADMIN_TRIGGER.hobby
    ) {
      if (typeof window !== 'undefined') {
        window.__WHOAREU_ADMIN_MODE__ = true;
        window.dispatchEvent(new CustomEvent('whoareu:admin-unlocked'));
      }
    }

    const recipes = Array.isArray(recipesOverride) ? recipesOverride : SECRET_RECIPES;
    const userUniverse = norm(inputs.universe) || 'historical';
    const userGender = norm(inputs.tgender ?? inputs.gender) || 'any';
    const userEth = GachaModel.normalizeGeoOrEth(inputs.ethnicityCustom || inputs.ethnicity);
    const userCountry = GachaModel.normalizeGeoOrEth(inputs.country);
    const userReligion = norm(inputs.religion) || 'any';
    const userSkinHex = GachaModel.normalizeColorToHex(inputs.skinTone ?? inputs.skin);

    console.log('[SecretRecipe] Checking...', {
      count: recipes.length,
      universe: userUniverse,
      gender: userGender,
      ethnicity: userEth,
      country: userCountry,
      religion: userReligion,
      skinTone: userSkinHex,
      era: inputs.selectedMinYear ?? inputs.eraYear ?? inputs.year ?? inputs.era
    });

    for (const recipe of recipes) {
      if (!recipe || typeof recipe !== 'object') continue;
      const c = recipe.conditions || {};

      const rUniverse = norm(c.universe || 'any');
      const rGender = norm(c.gender || 'any');
      const rEth = GachaModel.normalizeGeoOrEth(c.ethnicity || 'any');
      const rCountry = GachaModel.normalizeGeoOrEth(c.country || 'any');
      const rReligion = norm(c.religion || 'any');
      const rSkin = GachaModel.normalizeColorToHex(c.skinTone || 'any');

      if (rUniverse !== 'any' && userUniverse !== rUniverse) continue;
      if (rGender !== 'any' && userGender !== rGender) continue;
      if (rEth !== 'any' && userEth !== rEth) continue;
      if (rCountry !== 'any' && userCountry !== rCountry) continue;
      if (rReligion !== 'any' && userReligion !== rReligion) continue;
      if (rSkin !== 'any' && userSkinHex !== rSkin) continue;
      if (!GachaModel.matchesEraCondition(c.era, inputs)) continue;

      // Drop-chance probability: 0..1 (values > 1 treated as percentages / 100).
      // In Admin Mode with "Override Recipe Drop Rate to 100%" active, bypass RNG roll.
      const forceRecipe100 = this.getForceRecipe100();
      if (forceRecipe100) {
        console.log(`[SecretRecipe] Admin 100% override active — bypassing dropChance for ${recipe.id}`);
      } else if (recipe.dropChance !== undefined && recipe.dropChance !== null) {
        let chance = Number(recipe.dropChance);
        if (Number.isFinite(chance)) {
          if (chance > 1) chance = chance / 100;
          chance = Math.max(0, Math.min(1, chance));
          if (Math.random() >= chance) continue;
        }
      }

      console.log(`[SecretRecipe] MATCHED: ${recipe.id}`);
      return recipe;
    }
    return null;
  }

  // Build a fully-formed Mythic / Limit card object from a SecretRecipe so it can
  // be dropped into the normal pool / wheel / CardView / StoryController pipeline.
  buildSecretCard(recipe, inputs = {}) {
    const conds = recipe.conditions || {};
    const imgPath = recipe.customImage || null;
    const rawTitle = recipe.title || recipe.name;
    const intro = recipe.customIntro || rawTitle || '';
    return {
      id: recipe.id,
      pageid: recipe.id,
      char_key: recipe.id,
      name: recipe.name,
      title: rawTitle,
      rarity: 'MYTHIC',
      tier: 'myth',
      birth: null,
      death: null,
      countryId: conds.country && conds.country !== 'any' ? conds.country : 'any',
      era: (inputs.era != null ? String(inputs.era) : 'century_21'),
      desc: intro,
      summary: intro,
      summaryVi: intro,
      summaryEn: intro,
      img: imgPath,
      customImage: imgPath,
      customAudio: recipe.customAudio || null,
      customIntro: recipe.customIntro || null,
      goalObjective: recipe.goalObjective || null,
      miniGames: Array.isArray(recipe.miniGames) ? [...recipe.miniGames] : [],
      isSecretRecipe: true,
      isLimitCard: true,
      score: 100,
      url: null,
      urlVi: null,
      gender: conds.gender && conds.gender !== 'any' ? conds.gender : null,
      source: 'secret',
      universe: (conds.universe && conds.universe !== 'any') ? conds.universe : (inputs.universe || 'multiverse'),
      ev: null,
      targetRole: rawTitle,
      text: `${recipe.name || ''} ${rawTitle || ''} ${intro}`.toLowerCase()
    };
  }

  pickTier(byTier, forceTier = null) {
    if (forceTier && byTier[forceTier] && byTier[forceTier].length) {
      return forceTier;
    }
    const available = TIERS.filter(k => byTier[k] && byTier[k].length);
    if (!available.length) return 'common';

    const weights = this.getEffectiveWeights();
    const totalWeight = available.reduce((sum, k) => sum + Math.max(0, Number(weights[k]) || 0), 0);
    if (totalWeight <= 0) {
      return available[Math.floor(Math.random() * available.length)];
    }
    let r = Math.random() * totalWeight;
    for (const k of available) {
      r -= Math.max(0, Number(weights[k]) || 0);
      if (r <= 0) return k;
    }
    return available[available.length - 1];
  }

  getOwnedKeySet() {
    const owned = new Set();
    const inv = this.userProfileModel && this.userProfileModel.inventoryModel;
    if (inv && typeof inv.getItems === 'function') {
      inv.getItems().forEach(it => {
        if (!it || !it.card) return;
        const k = getCandidateSelectionKey(it.card);
        const nameKey = String(it.card.name || it.card.title || '').toLowerCase().trim();
        if (k) owned.add(k);
        if (nameKey) owned.add(nameKey);
      });
    }
    return owned;
  }

  getAntiDupReduction() {
    if (this.userProfileModel && typeof this.userProfileModel.getAntiDupBonusPct === 'function') {
      return Math.max(0, Math.min(0.25, this.userProfileModel.getAntiDupBonusPct() / 100));
    }
    return 0;
  }

  /**
   * Annotate every candidate in a pool with its exact selection metadata:
   * score, isOwned, dupPenalty, finalWeight, and relativeOddsPct within its tier.
   */
  annotatePoolOdds(pool, options = {}) {
    if (!Array.isArray(pool) || !pool.length) return [];
    const ownedKeys = options.ownedKeys || this.getOwnedKeySet();
    const antiDupReduction = options.antiDupReduction !== undefined
      ? options.antiDupReduction
      : this.getAntiDupReduction();

    const byTierTotals = { myth: 0, rare: 0, mid: 0, common: 0 };
    const meta = pool.map(c => {
      const w = computeCandidateSelectionWeight(c, { ownedKeys, antiDupReduction });
      const tier = TIERS.includes(c && c.tier) ? c.tier : 'common';
      byTierTotals[tier] += w.finalWeight;
      return { card: c, tier, ...w };
    });

    return meta.map(m => {
      const tierSum = byTierTotals[m.tier] || 1;
      return {
        ...m.card,
        score: m.score,
        isOwned: m.isOwned,
        dupPenalty: m.dupPenalty,
        finalWeight: m.finalWeight,
        relativeOddsPct: +((m.finalWeight / tierSum) * 100).toFixed(2)
      };
    });
  }

  // Purposeful Squared-Match + Anti-Duplicate Weighted Sampling:
  //   matchWeight = Math.pow(Math.max(10, candidate.score || 50), 2)
  //   dupPenalty  = ownedKeys.has(candidate.char_key) ? Math.max(0.25, 1 - antiDupReduction) : 1.0
  //   finalWeight = matchWeight * dupPenalty
  pickWeightedCard(arr, options = {}) {
    if (!Array.isArray(arr) || !arr.length) return null;
    if (arr.length === 1) return arr[0];

    const ownedKeys = options.ownedKeys || this.getOwnedKeySet();
    const antiDupReduction = options.antiDupReduction !== undefined
      ? options.antiDupReduction
      : this.getAntiDupReduction();

    const weights = arr.map(c =>
      computeCandidateSelectionWeight(c, { ownedKeys, antiDupReduction }).finalWeight
    );
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total <= 0) return arr[Math.floor(Math.random() * arr.length)];

    let r = Math.random() * total;
    for (let i = 0; i < arr.length; i++) {
      r -= weights[i];
      if (r <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  }

  buildWheel(pool, forceRare = false) {
    const byTier = { myth: [], rare: [], mid: [], common: [] };
    pool.forEach(card => {
      const t = card.tier || 'common';
      if (byTier[t]) byTier[t].push(card);
      else byTier.common.push(card);
    });

    // Fallback if tier lists are empty
    ['myth', 'rare', 'mid', 'common'].forEach(t => {
      if (!byTier[t].length) byTier[t] = pool;
    });

    const pick = arr => this.pickWeightedCard(arr);
    const list = [];
    let prev = null;

    for (let i = 0; i < TOTAL_CARDS; i++) {
      const tier = this.pickTier(byTier);
      let c = pick(byTier[tier]);
      for (let j = 0; j < 3 && c === prev && byTier[tier].length > 1; j++) {
        c = pick(byTier[tier]);
      }
      list.push(c);
      prev = c;
    }

    const forceTier = forceRare
      ? (byTier.rare.length ? 'rare' : (byTier.myth.length ? 'myth' : null))
      : null;
    const winTier = this.pickTier(byTier, forceTier);
    const winner = pick(byTier[winTier]);
    list[WIN_INDEX] = winner;

    return { list, winner };
  }

  buildMultiPulls(pool, count = 10) {
    const byTier = { myth: [], rare: [], mid: [], common: [] };
    pool.forEach(card => {
      const t = card.tier || 'common';
      if (byTier[t]) byTier[t].push(card);
      else byTier.common.push(card);
    });

    // Track which tiers were originally empty (for guarantee logic)
    const originallyEmpty = {
      myth: byTier.myth.length === 0,
      rare: byTier.rare.length === 0,
      mid: byTier.mid.length === 0,
      common: byTier.common.length === 0
    };

    // Fallback only for tiers that are truly needed during picking
    // We'll handle fallbacks in pickUnique instead of mutating byTier here

    const used = new Set();
    const pick = arr => this.pickWeightedCard(arr);

    const pickUnique = (tierList) => {
      if (!Array.isArray(tierList) || tierList.length === 0) {
        tierList = pool;
      }
      let attempts = 0;
      while (attempts < tierList.length) {
        const c = pick(tierList);
        const key = c.pageid != null ? c.pageid : c.name;
        if (key != null && !used.has(key)) {
          used.add(key);
          return c;
        }
        attempts++;
      }
      // Fallback: if this tier is exhausted, pick from any unused card in pool
      const allCards = [...pool];
      for (const c of allCards) {
        const k = c.pageid != null ? c.pageid : c.name;
        if (k != null && !used.has(k)) {
          used.add(k);
          return c;
        }
      }
      // Last resort: allow reuse
      const fallback = pick(allCards);
      const fbKey = fallback.pageid != null ? fallback.pageid : fallback.name;
      if (fbKey != null) used.add(fbKey);
      return fallback;
    };

    const pulls = [];
    const needsGuarantee = this.pity + count >= PITY_MAX;
    let guaranteeUsed = false;

    // Ensure at least one rare card exists for the pity guarantee.
    if (needsGuarantee && byTier.rare.length === 0 && byTier.myth.length === 0) {
      const sorted = [...pool].sort((a, b) => ((b.combinedScore ?? b.score) || 0) - ((a.combinedScore ?? a.score) || 0));
      if (sorted.length > 0) {
        sorted[0].tier = 'rare';
        byTier.myth = [];
        byTier.rare = [sorted[0]];
        byTier.mid = pool.filter(c => c !== sorted[0] && c.tier === 'mid');
        byTier.common = pool.filter(c => c !== sorted[0] && c.tier !== 'mid');
      }
    }

    // BOUNDED LOOP: exactly `count` iterations.
    // On X10 pulls, non-guaranteed slots roll strictly at baseline (~5% Rare / ~0.8% Mythic).
    for (let i = 0; i < count; i++) {
      let forceTier = null;

      if (!guaranteeUsed && needsGuarantee) {
        // Pity guarantee favors Rare (92%) with a small chance of Mythic (8%)
        // so 10X pulls never flood Mythic cards.
        if (byTier.rare.length && (Math.random() >= 0.08 || !byTier.myth.length)) {
          forceTier = 'rare';
        } else if (byTier.myth.length) {
          forceTier = 'myth';
        }
        if (forceTier) guaranteeUsed = true;
      }

      const winTier = this.pickTier(byTier, forceTier);
      const card = pickUnique(byTier[winTier] && byTier[winTier].length ? byTier[winTier] : pool);

      if (guaranteeUsed && forceTier && (card.tier === 'rare' || card.tier === 'myth')) {
        this.recordWinnerTier(card.tier);
      } else if (!needsGuarantee) {
        this.recordWinnerTier(card.tier);
      }
      pulls.push(card);
    }

    // If we somehow didn't use the guarantee (e.g., tiny pool), ensure pity is handled
    if (needsGuarantee && !guaranteeUsed) {
      // Find the highest tier card we pulled and record it
      const pulledRare = pulls.find(c => c.tier === 'rare' || c.tier === 'myth');
      if (pulledRare) {
        this.recordWinnerTier(pulledRare.tier);
      }
    }

    const tierWeight = { myth: 4, rare: 3, mid: 2, common: 1 };
    const sortedPulls = [...pulls].sort((a, b) => {
      const wDiff = (tierWeight[b.tier] || 1) - (tierWeight[a.tier] || 1);
      if (wDiff !== 0) return wDiff;
      return (b.score || 0) - (a.score || 0);
    });

    return {
      pulls: sortedPulls,
      bestCard: sortedPulls[0]
    };
  }

  idleWheel(offlinePool) {
    const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
    const pool = offlinePool.map(c => {
      const score = rnd(35, 95);
      return {
        ...c,
        score,
        tier: score > 85 ? 'rare' : score >= 65 ? 'mid' : 'common'
      };
    });

    const list = [];
    for (let i = 0; i < 30; i++) {
      list.push(pool[i % pool.length]);
    }
    return list.sort(() => Math.random() - 0.5);
  }

  // --- New 3-stage tier mapping ---
  // rare  = S >= 85%  (Covert / ★ Rare)
  // mid   = 65 <= S < 85%  (Classified / ★★)
  // common = 45 <= S < 65%  (Mil-Spec / ★)
  // < 45%  = dropped (below quality cutoff)
  static scoreToTier(score) {
    if (score >= 85) return 'rare';
    if (score >= 65) return 'mid';
    if (score >= 45) return 'common';
    return null;
  }
}

export default GachaModel;
