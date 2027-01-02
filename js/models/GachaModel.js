/**
 * @file GachaModel.js
 * @description Dynamic drop rate weights, rarity tiers, Pity system,
 * and horizontal CS:GO style roulette card strip generation.
 */

import { SECRET_RECIPES } from '../data/SecretRecipes.js';
import { computeCandidateSelectionWeight, getCandidateSelectionKey } from './ScoringEngine.js';

export const DEFAULT_RARITY_WEIGHTS = Object.freeze({
  common: 48,     // 48% COMMON (Slate/Silver)
  uncommon: 24,   // 24% UNCOMMON (Emerald Green)
  rare: 14.5,     // 14.5% RARE (Sky Blue)
  epic: 9.5,      // 9.5% EPIC (Violet/Amethyst)
  legendary: 2.5, // 2.5% LEGENDARY (Radiant Gold)
  myth: 1.5       // 1.5% MYTHIC (Crimson/Prismatic Holographic — HIGHEST)
});

export const RARITY_WEIGHTS = {
  common: 48,
  uncommon: 24,
  rare: 14.5,
  epic: 9.5,
  legendary: 2.5,
  myth: 1.5
};

export const ADMIN_RATES_KEY = 'wg_admin_rates_v1';
export const ADMIN_FORCE_RECIPE_KEY = 'wg_admin_force_recipe_100_v1';

// Ordered highest -> lowest
export const TIERS = ['myth', 'legendary', 'epic', 'rare', 'uncommon', 'common'];

// Tier rank index (higher = rarer)
export const TIER_RANK = Object.freeze({
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
  myth: 6
});

// Rare-or-higher tiers (reset Pity 10 counter and satisfy PITY_MAX guarantee)
export const RARE_PLUS_TIERS = Object.freeze(['rare', 'epic', 'legendary', 'myth']);

// Legendary-or-higher tiers (reset Legendary Pity 25 counter and satisfy LEG_PITY_MAX guarantee)
export const LEGENDARY_PLUS_TIERS = Object.freeze(['legendary', 'myth']);

/**
 * Single canonical rarity normalizer used across all models, views, and APIs.
 * Preserves backward compatibility with legacy aliases:
 *   mid -> uncommon, covert -> rare, mythic/myth -> myth
 */
export function normalizeTier(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'common';
  if (s === 'myth' || s === 'mythic' || s === 'limit') return 'myth';
  if (s === 'legendary' || s === 'legend') return 'legendary';
  if (s === 'epic') return 'epic';
  if (s === 'rare' || s === 'covert') return 'rare';
  if (s === 'uncommon' || s === 'mid' || s === 'classified' || s === 'restricted') return 'uncommon';
  if (s === 'common' || s === 'mil-spec' || s === 'consumer') return 'common';
  return 'common';
}

export function isRareOrHigher(rawTier) {
  return RARE_PLUS_TIERS.includes(normalizeTier(rawTier));
}

export function isLegendaryOrHigher(rawTier) {
  return LEGENDARY_PLUS_TIERS.includes(normalizeTier(rawTier));
}

export function getTierDisplayLabel(rawTier) {
  const t = normalizeTier(rawTier);
  const map = {
    common: 'COMMON',
    uncommon: 'UNCOMMON',
    rare: 'RARE',
    epic: 'EPIC',
    legendary: 'LEGENDARY',
    myth: 'MYTHIC'
  };
  return map[t] || 'COMMON';
}

export const PITY_MAX = 10;
export const LEG_PITY_MAX = 25;
export const WIN_INDEX = 64;
export const TOTAL_CARDS = 80;

export class GachaModel {
  constructor() {
    GachaModel.instance = this;
    this.storageKey = 'wg_pity';
    this.legStorageKey = 'wg_leg_pity';
    this.pity = this._loadPity();
    this.legPity = this._loadLegPity();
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
    if (!this.isAdminUnlocked()) return null;
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(ADMIN_RATES_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;

      // Detect stale legacy 4-tier overrides (missing uncommon/epic/legendary)
      // and clear them cleanly so they never corrupt the 6-tier system.
      const hasAllSixKeys = TIERS.every(k => Object.prototype.hasOwnProperty.call(parsed, k));
      if (!hasAllSixKeys) {
        try { localStorage.removeItem(ADMIN_RATES_KEY); } catch (_) {}
        return null;
      }

      const sanitized = {};
      for (const k of TIERS) {
        const n = Number(parsed[k]);
        if (!Number.isFinite(n) || n < 0) {
          try { localStorage.removeItem(ADMIN_RATES_KEY); } catch (_) {}
          return null;
        }
        sanitized[k] = n;
      }
      const total = TIERS.reduce((sum, k) => sum + sanitized[k], 0);
      if (total <= 0) {
        try { localStorage.removeItem(ADMIN_RATES_KEY); } catch (_) {}
        return null;
      }
      return sanitized;
    } catch (e) {
      return null;
    }
  }

  setAdminRateOverrides(weights = {}) {
    const sanitized = {};
    for (const k of TIERS) {
      const n = Number(weights[k]);
      sanitized[k] = Number.isFinite(n) && n >= 0 ? n : 0;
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
   * Normalized 6-Tier Rarity Drop Table with Luck & Soft/Hard Pity.
   * Base rates: common 46%, uncommon 24%, rare 14%, epic 10%, legendary 4.5%, myth 1.5% (sum = 100%).
   * - skillLuckPct strictly capped at 10 (0..10).
   * - Soft Pity: pityCounter === 8 adds +18%, pityCounter === 9 adds +36% shift into Rare+.
   * - Hard Pity: pityCounter >= 10 forces 100% Rare+ (rare/epic/legendary/myth).
   */
  getEffectiveRarityRates({ skillLuckPct = 0, charmLuckPct = 0, pityCounter = 0 } = {}) {
    const base = { ...DEFAULT_RARITY_WEIGHTS };

    const cappedSkillLuck = Math.max(0, Math.min(10, Number(skillLuckPct) || 0));
    const safeCharmLuck = Math.max(0, Number(charmLuckPct) || 0);
    const totalLuck = cappedSkillLuck + safeCharmLuck;
    const pity = Math.max(0, Math.floor(Number(pityCounter) || 0));

    // Hard Pity: force 100% Rare+ preserving relative ratios across rare/epic/legendary/myth
    if (pity >= PITY_MAX) {
      const rareRaw = base.rare + 0.45 * totalLuck;
      const epicRaw = base.epic + 0.30 * totalLuck;
      const legRaw = base.legendary + 0.17 * totalLuck;
      const mythRaw = base.myth + 0.08 * totalLuck;
      const rpTotal = rareRaw + epicRaw + legRaw + mythRaw;
      const rare = rpTotal > 0 ? +((rareRaw / rpTotal) * 100).toFixed(4) : 46.67;
      const epic = rpTotal > 0 ? +((epicRaw / rpTotal) * 100).toFixed(4) : 33.33;
      const legendary = rpTotal > 0 ? +((legRaw / rpTotal) * 100).toFixed(4) : 15;
      const myth = Math.max(0, +(100 - rare - epic - legendary).toFixed(4));
      return { common: 0, uncommon: 0, rare, epic, legendary, myth };
    }

    const softPityBonus = pity === 9 ? 36 : pity === 8 ? 18 : 0;
    const totalShift = totalLuck + softPityBonus;

    let common = base.common;
    let uncommon = base.uncommon;
    let rare = base.rare;
    let epic = base.epic;
    let legendary = base.legendary;
    let myth = base.myth;

    if (totalShift > 0) {
      const maxAvailableShift = common + uncommon;
      const appliedShift = Math.min(totalShift, maxAvailableShift);

      // Pull from common first, then uncommon if common bottoms out
      const fromCommon = Math.min(common, appliedShift);
      common -= fromCommon;
      const fromUncommon = Math.min(uncommon, appliedShift - fromCommon);
      uncommon -= fromUncommon;

      rare += 0.45 * appliedShift;
      epic += 0.30 * appliedShift;
      legendary += 0.17 * appliedShift;
      myth += 0.08 * appliedShift;
    }

    common = Math.max(0, common);
    uncommon = Math.max(0, uncommon);
    rare = Math.max(0, rare);
    epic = Math.max(0, epic);
    legendary = Math.max(0, legendary);
    myth = Math.max(0, myth);

    const sum = common + uncommon + rare + epic + legendary + myth;
    if (sum <= 0) return { ...base };

    common = +((common / sum) * 100).toFixed(4);
    uncommon = +((uncommon / sum) * 100).toFixed(4);
    rare = +((rare / sum) * 100).toFixed(4);
    epic = +((epic / sum) * 100).toFixed(4);
    legendary = +((legendary / sum) * 100).toFixed(4);
    myth = +(100 - common - uncommon - rare - epic - legendary).toFixed(4);
    if (myth < 0) {
      common = Math.max(0, +(common + myth).toFixed(4));
      myth = 0;
    }

    return { common, uncommon, rare, epic, legendary, myth };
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
    const rates = this.isAdminUnlocked() && this.getAdminRateOverrides()
      ? this.getNormalizedRates(this.getAdminRateOverrides())
      : this.getEffectiveRarityRates({ skillLuckPct, charmLuckPct, pityCounter });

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
      formatted: `Common ${rates.common.toFixed(1)}% · Uncommon ${rates.uncommon.toFixed(1)}% · Rare ${rates.rare.toFixed(1)}% · Epic ${rates.epic.toFixed(1)}% · Legendary ${rates.legendary.toFixed(1)}% · Mythic ${rates.myth.toFixed(1)}%`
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

  _loadLegPity() {
    try {
      if (typeof localStorage === 'undefined') return 0;
      const v = localStorage.getItem(this.legStorageKey);
      return v == null ? 0 : Math.max(0, Number(JSON.parse(v)) || 0);
    } catch (e) {
      return 0;
    }
  }

  _saveLegPity() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.legStorageKey, JSON.stringify(this.legPity));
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

  getLegPity() {
    return this.legPity;
  }

  setLegPity(val) {
    this.legPity = Math.max(0, Number(val) || 0);
    this._saveLegPity();
    return this.legPity;
  }

  isPityGuaranteed() {
    return this.pity >= PITY_MAX;
  }

  isLegPityGuaranteed() {
    return this.legPity >= LEG_PITY_MAX;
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

  incrementLegPity() {
    this.legPity += 1;
    this._saveLegPity();
    return this.legPity;
  }

  resetLegPity() {
    this.legPity = 0;
    this._saveLegPity();
    return this.legPity;
  }

  recordWinnerTier(tier) {
    // 2-tier Pity:
    //   - Rare+ (rare, epic, legendary, myth) resets pityCounter (10-pull RARE+ pity).
    //   - Legendary+ (legendary, myth) resets legPityCounter (25-pull LEGENDARY+ pity).
    if (isRareOrHigher(tier)) {
      this.resetPity();
    } else {
      this.incrementPity();
    }
    if (isLegendaryOrHigher(tier)) {
      this.resetLegPity();
    } else {
      this.incrementLegPity();
    }
    return this.pity;
  }

  // Returns the tier to force for this pull, or null for a normal roll.
  // When pity has hit PITY_MAX the next pull is guaranteed Rare-or-higher.
  forceTierIfNeeded(byTier = null) {
    if (!this.isPityGuaranteed()) return null;
    if (byTier) {
      for (const t of RARE_PLUS_TIERS) {
        if (byTier[t] && byTier[t].length) return t;
      }
    }
    return 'rare';
  }

  // Group a pool into all 6 canonical tier buckets (normalizing legacy aliases).
  _bucketByTier(pool) {
    const byTier = {
      myth: [],
      legendary: [],
      epic: [],
      rare: [],
      uncommon: [],
      common: []
    };
    (Array.isArray(pool) ? pool : []).forEach(card => {
      if (!card || typeof card !== 'object') return;
      const t = normalizeTier(card.tier || card.rarity);
      byTier[t].push(card);
    });
    return byTier;
  }

  // Returns counts for each canonical tier bucket (for diagnostic logging).
  _getPoolCounts(byTier) {
    const counts = {};
    for (const k of TIERS) {
      counts[k] = Array.isArray(byTier[k]) ? byTier[k].length : 0;
    }
    return counts;
  }

  // Clone a candidate card and lock its assigned/rolled canonical rarity.
  _promoteCardToTier(card, targetTier, wasFallback = false) {
    if (!card || typeof card !== 'object') return null;
    const t = normalizeTier(targetTier);
    const out = {
      ...card,
      tier: t,
      rarity: getTierDisplayLabel(t)
    };
    if (wasFallback) out._promotedFromFallback = true;
    return out;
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

  /**
   * Roll a rarity tier strictly from effective weights / normalized rates.
   * CRITICAL: Does NOT skip empty high-tier buckets — if Admin sets MYTHIC=100%
   * (or RARE=100%) or normal RNG rolls MYTHIC/LEGENDARY/EPIC/RARE, pickTier()
   * ALWAYS returns that rolled tier. buildWheel()/buildMultiPulls() handle
   * promoting a fallback candidate while retaining the rolled rarity.
   */
  pickTier(_byTier = null, forceTier = null) {
    if (forceTier) {
      return normalizeTier(forceTier);
    }

    const weights = this.getEffectiveWeights();
    const totalWeight = TIERS.reduce((sum, k) => sum + Math.max(0, Number(weights[k]) || 0), 0);
    if (totalWeight <= 0) {
      return 'common';
    }

    let r = Math.random() * totalWeight;
    for (const k of TIERS) {
      const w = Math.max(0, Number(weights[k]) || 0);
      if (w <= 0) continue;
      r -= w;
      if (r <= 0) return k;
    }

    // Floating-point safety: return last tier with positive weight
    for (let i = TIERS.length - 1; i >= 0; i--) {
      if (Math.max(0, Number(weights[TIERS[i]]) || 0) > 0) return TIERS[i];
    }
    return 'common';
  }

  /**
   * Roll a Rare-or-higher tier according to relative weights across rare/epic/legendary/myth.
   * Respects Admin overrides (e.g. MYTHIC=100% -> always returns 'myth').
   */
  _pickRarePlusTier() {
    const weights = this.getEffectiveWeights();
    const rpTotal = RARE_PLUS_TIERS.reduce((sum, k) => sum + Math.max(0, Number(weights[k]) || 0), 0);
    if (rpTotal <= 0) {
      return 'rare';
    }
    let r = Math.random() * rpTotal;
    for (const k of RARE_PLUS_TIERS) {
      const w = Math.max(0, Number(weights[k]) || 0);
      if (w <= 0) continue;
      r -= w;
      if (r <= 0) return k;
    }
    for (let i = RARE_PLUS_TIERS.length - 1; i >= 0; i--) {
      if (Math.max(0, Number(weights[RARE_PLUS_TIERS[i]]) || 0) > 0) return RARE_PLUS_TIERS[i];
    }
    return 'rare';
  }

  /**
   * Roll a Legendary-or-higher tier (legendary / myth) using relative weights.
   * Used when 25-pull Legendary Pity triggers.
   */
  _pickLegendaryPlusTier() {
    const weights = this.getEffectiveWeights();
    const lpTotal = LEGENDARY_PLUS_TIERS.reduce((sum, k) => sum + Math.max(0, Number(weights[k]) || 0), 0);
    if (lpTotal <= 0) {
      return 'legendary';
    }
    let r = Math.random() * lpTotal;
    for (const k of LEGENDARY_PLUS_TIERS) {
      const w = Math.max(0, Number(weights[k]) || 0);
      if (w <= 0) continue;
      r -= w;
      if (r <= 0) return k;
    }
    return 'legendary';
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

    const byTierTotals = { myth: 0, legendary: 0, epic: 0, rare: 0, uncommon: 0, common: 0 };
    const meta = pool.map(c => {
      const w = computeCandidateSelectionWeight(c, { ownedKeys, antiDupReduction });
      const tier = normalizeTier(c && (c.tier || c.rarity));
      byTierTotals[tier] += w.finalWeight;
      return { card: c, tier, ...w };
    });

    return meta.map(m => {
      const tierSum = byTierTotals[m.tier] || 1;
      return {
        ...m.card,
        tier: m.tier,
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
    const validPool = Array.isArray(pool) ? pool.filter(c => c && typeof c === 'object') : [];
    const byTier = this._bucketByTier(validPool);
    const poolCounts = this._getPoolCounts(byTier);
    const effectiveWeights = this.getEffectiveWeights();
    const normalizedRates = this.getNormalizedRates(effectiveWeights);

    const pick = arr => this.pickWeightedCard(arr);
    const list = [];
    let prev = null;

    for (let i = 0; i < TOTAL_CARDS; i++) {
      const tier = this.pickTier(byTier);
      const naturalBucket = byTier[tier];
      const hasNatural = Array.isArray(naturalBucket) && naturalBucket.length > 0;
      const sourceArr = hasNatural ? naturalBucket : validPool;
      let rawCard = pick(sourceArr);
      for (let j = 0; j < 3 && rawCard === prev && sourceArr.length > 1; j++) {
        rawCard = pick(sourceArr);
      }
      const c = this._promoteCardToTier(rawCard, tier, !hasNatural);
      list.push(c);
      prev = rawCard;
    }

    const isAdminOverride = this.isAdminUnlocked() && Boolean(this.getAdminRateOverrides());
    const forceTier = isAdminOverride
      ? null
      : (this.isLegPityGuaranteed()
        ? this._pickLegendaryPlusTier()
        : (forceRare ? this._pickRarePlusTier() : null));
    const winTier = this.pickTier(byTier, forceTier);
    const naturalWinBucket = byTier[winTier];
    const fallbackUsed = !(Array.isArray(naturalWinBucket) && naturalWinBucket.length > 0);
    const rawWinner = pick(fallbackUsed ? validPool : naturalWinBucket);
    const winner = this._promoteCardToTier(rawWinner, winTier, fallbackUsed);
    list[WIN_INDEX] = winner;

    const debug = {
      effectiveWeights,
      normalizedRates,
      rolledTier: winTier,
      poolCounts,
      fallbackUsed,
      selectedName: winner ? winner.name : null,
      selectedTier: winner ? winner.tier : null
    };

    return { list, winner, debug };
  }

  buildMultiPulls(pool, count = 10) {
    // Insufficient Pool Rule (Master Upgrade v2.1 — Phase 2):
    // Never silently reuse cards, drop active filters, or alter rarity when
    // the pool cannot supply `count` unique valid characters.
    const validPool = Array.isArray(pool) ? pool.filter(c => c && typeof c === 'object') : [];
    const uniquePoolKeys = new Set(validPool.map(c => c.char_key ?? c.pageid ?? c.name).filter(k => k != null));
    if (uniquePoolKeys.size < count) {
      return {
        insufficientPool: true,
        available: uniquePoolKeys.size,
        required: count,
        pulls: [],
        bestCard: null
      };
    }

    const byTier = this._bucketByTier(validPool);
    const poolCounts = this._getPoolCounts(byTier);
    const effectiveWeights = this.getEffectiveWeights();
    const normalizedRates = this.getNormalizedRates(effectiveWeights);
    const used = new Set();
    const pick = arr => this.pickWeightedCard(arr);
    const keyOf = c => c.char_key ?? c.pageid ?? c.name;
    const pityBeforeBatch = this.getPity();
    const isAdminOverride = this.isAdminUnlocked() && Boolean(this.getAdminRateOverrides());

    const pickUniqueFrom = (tier) => {
      const bucket = byTier[tier] || [];
      const unusedPrimary = bucket.filter(c => {
        const k = keyOf(c);
        return k != null && !used.has(k);
      });
      if (unusedPrimary.length > 0) {
        const chosen = pick(unusedPrimary);
        used.add(keyOf(chosen));
        return { card: this._promoteCardToTier(chosen, tier, false), fallbackUsed: false };
      }
      const unusedAny = validPool.filter(c => {
        const k = keyOf(c);
        return k != null && !used.has(k);
      });
      if (unusedAny.length > 0) {
        const chosen = pick(unusedAny);
        used.add(keyOf(chosen));
        return { card: this._promoteCardToTier(chosen, tier, true), fallbackUsed: true };
      }
      return null;
    };

    const pulls = [];
    const rollLogs = [];

    for (let i = 0; i < count; i++) {
      const pityBefore = this.getPity();
      const legPityBefore = this.getLegPity();
      // When Admin has an explicit rate override (e.g. 100% MYTHIC / 100% RARE),
      // respect it strictly on every pull in the 10X batch.
      let forceTier = null;
      if (!isAdminOverride) {
        if (legPityBefore >= LEG_PITY_MAX - 1) {
          forceTier = this._pickLegendaryPlusTier();
        } else if (pityBefore >= PITY_MAX - 1) {
          forceTier = this._pickRarePlusTier();
        }
      }
      const rolledTier = this.pickTier(byTier, forceTier);
      const picked = pickUniqueFrom(rolledTier);
      if (!picked || !picked.card) {
        return {
          insufficientPool: true,
          available: pulls.length,
          required: count,
          pulls: [],
          bestCard: null
        };
      }

      const card = picked.card;
      // Update both pity counters sequentially using the DELIVERED card's canonical tier.
      this.recordWinnerTier(card.tier);
      const pityAfter = this.getPity();
      const legPityAfter = this.getLegPity();

      pulls.push(card);
      rollLogs.push({
        mode: '10x',
        slot: i + 1,
        effectiveWeights,
        normalizedRates,
        rolledTier,
        pityCounterBefore: pityBefore,
        pityCounterAfter: pityAfter,
        legPityCounterBefore: legPityBefore,
        legPityCounterAfter: legPityAfter,
        poolCounts,
        fallbackUsed: picked.fallbackUsed,
        selectedName: card.name,
        selectedTier: card.tier
      });
    }

    const sortedPulls = [...pulls].sort((a, b) => {
      const wDiff = (TIER_RANK[normalizeTier(b.tier)] || 1) - (TIER_RANK[normalizeTier(a.tier)] || 1);
      if (wDiff !== 0) return wDiff;
      return ((b.finalRankScore ?? b.score) || 0) - ((a.finalRankScore ?? a.score) || 0);
    });

    return {
      insufficientPool: false,
      pulls: sortedPulls,
      bestCard: sortedPulls[0],
      debug: {
        pityCounterBefore: pityBeforeBatch,
        pityCounterAfter: this.getPity(),
        effectiveWeights,
        normalizedRates,
        poolCounts,
        rolls: rollLogs
      }
    };
  }

  idleWheel(offlinePool) {
    const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
    const pool = offlinePool.map(c => {
      const score = rnd(35, 95);
      const tier = GachaModel.scoreToTier(score) || 'common';
      return {
        ...c,
        score,
        tier,
        rarity: getTierDisplayLabel(tier)
      };
    });

    const list = [];
    for (let i = 0; i < 30; i++) {
      list.push(pool[i % pool.length]);
    }
    return list.sort(() => Math.random() - 0.5);
  }

  // Canonical 6-tier score-to-tier helper (used for idle/natural bucketing only;
  // actual gacha pull rarity is ALWAYS rolled by pickTier()).
  static scoreToTier(score) {
    const s = Number(score) || 0;
    if (s >= 97) return 'myth';
    if (s >= 92) return 'legendary';
    if (s >= 84) return 'epic';
    if (s >= 72) return 'rare';
    if (s >= 56) return 'uncommon';
    if (s >= 0) return 'common';
    return 'common';
  }
}

export default GachaModel;
