/**
 * @file GachaUpgradeModel.js
 * @description Upgrade State & Complete Economy Cost Table (LV.1–10).
 * Persists `upgrade` inside `user_resources.settings_json.upgrade`.
 * totalSpins is cumulative and never consumed on level-up.
 * SPIN 10X adds +10, Auto-Spin adds +1 per pull.
 */

export const DEFAULT_DETAIL_WEIGHTS = Object.freeze({
  country: 25,
  gender: 20,
  era: 15,
  hobby: 25,
  ethnicity: 20,
  religion: 15
});

export const DEFAULT_UPGRADE_STATE = Object.freeze({
  level: 1,
  upgradeTickets: 0,
  detailModeTicket: false,
  detailModeEnabled: false,
  detailWeights: { ...DEFAULT_DETAIL_WEIGHTS },
  autoTickets: 0,
  autoActiveUntil: 0,
  autoSpeedBoost: false,
  autoLog: []
});

/**
 * Level Up Costs: Lv.1 → Lv.10
 * 1→2: 1 ticket, 200 Gems, 10 totalSpins (-3% spin cost discount)
 * 2→3: 2 tickets, 350 Gems, 25 totalSpins (unlock Dual-Range Era + SPIN 10X)
 * 3→4: 3 tickets, 500 Gems, 50 totalSpins (larger replenishment batch: +15 capped)
 * 4→5: 4 tickets, 750 Gems, 80 totalSpins (unlock Hobby/Trait + Detail Mode)
 * 5→6: 5 tickets, 1000 Gems, 120 totalSpins (unlock up to 5 filter Presets)
 * 6→7: 6 tickets, 1500 Gems, 180 totalSpins (unlock Ethnicity)
 * 7→8: 8 tickets, 2000 Gems, 250 totalSpins (unlock Auto-Spin Ticket system)
 * 8→9: 10 tickets, 3000 Gems, 350 totalSpins (unlock Religion + Skin Tone)
 * 9→10: 15 tickets, 5000 Gems, 500 totalSpins (Legendary roulette aura + max perks)
 */
export const LEVEL_UP_COSTS = Object.freeze({
  '1→2': { tickets: 1, gems: 200, totalSpins: 10, description: '-3% spin cost discount' },
  '2→3': { tickets: 2, gems: 350, totalSpins: 25, description: 'unlock Dual-Range Era + SPIN 10X' },
  '3→4': { tickets: 3, gems: 500, totalSpins: 50, description: 'larger replenishment batch: +15 capped' },
  '4→5': { tickets: 4, gems: 750, totalSpins: 80, description: 'unlock Hobby/Trait + Detail Mode' },
  '5→6': { tickets: 5, gems: 1000, totalSpins: 120, description: 'unlock up to 5 filter Presets' },
  '6→7': { tickets: 6, gems: 1500, totalSpins: 180, description: 'unlock Ethnicity' },
  '7→8': { tickets: 8, gems: 2000, totalSpins: 250, description: 'unlock Auto-Spin Ticket system' },
  '8→9': { tickets: 10, gems: 3000, totalSpins: 350, description: 'unlock Religion + Skin Tone' },
  '9→10': { tickets: 15, gems: 5000, totalSpins: 500, description: 'Legendary roulette aura + max perks' }
});

/**
 * Upgrade Item Prices (Explicitly Locked):
 * detailModeTicket: 1,200 💎 (one-time permanent unlock at level >= 5)
 * autoTickets: 300 💎 per ticket (unused tickets stored in inventory never expire;
 *   activating 1 ticket starts a 1-hour session)
 * autoSpeedBoost (x0.5 interval, 60s → 30s): 800 💎 (one-time permanent upgrade at level >= 8)
 */
export const UPGRADE_ITEM_PRICES = Object.freeze({
  detailModeTicket: 1200,
  autoTickets: 300,
  autoTicket: 300,
  autoSpeedBoost: 800
});

export const DETAIL_WEIGHT_KEYS = Object.freeze([
  'country',
  'gender',
  'era',
  'hobby',
  'ethnicity',
  'religion'
]);

export function normalizeUpgradeState(raw = {}) {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const dw = (src.detailWeights && typeof src.detailWeights === 'object') ? src.detailWeights : {};
  const detailWeights = {};
  for (const k of DETAIL_WEIGHT_KEYS) {
    const n = Number(dw[k]);
    detailWeights[k] = Number.isFinite(n)
      ? Math.max(0, Math.min(100, Math.round(n)))
      : DEFAULT_DETAIL_WEIGHTS[k];
  }
  return {
    level: Math.max(1, Math.min(10, Math.floor(Number(src.level) || 1))),
    upgradeTickets: Math.max(0, Math.floor(Number(src.upgradeTickets) || 0)),
    detailModeTicket: Boolean(src.detailModeTicket),
    detailModeEnabled: Boolean(src.detailModeEnabled),
    detailWeights,
    autoTickets: Math.max(0, Math.floor(Number(src.autoTickets) || 0)),
    autoActiveUntil: Math.max(0, Number(src.autoActiveUntil) || 0),
    autoSpeedBoost: Boolean(src.autoSpeedBoost),
    autoLog: Array.isArray(src.autoLog) ? src.autoLog.slice(-50) : []
  };
}

export class GachaUpgradeModel {
  constructor(initialState = null) {
    this.storageKey = 'wg_upgrade_v1';
    this.upgradeState = initialState
      ? normalizeUpgradeState(initialState)
      : normalizeUpgradeState(DEFAULT_UPGRADE_STATE);
    if (!initialState) {
      this._loadState();
    }
    this._listeners = [];
  }

  onChange(fn) {
    if (typeof fn === 'function') this._listeners.push(fn);
  }

  _notify() {
    this._listeners.forEach(fn => {
      try { fn(this.getState()); } catch (_) {}
    });
  }

  _loadState() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.upgradeState = normalizeUpgradeState(parsed);
        }
      }
    } catch (e) {
      console.warn('[GachaUpgradeModel] Failed to load state:', e);
    }
  }

  _saveState() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.storageKey, JSON.stringify(this.upgradeState));
    } catch (e) {
      console.warn('[GachaUpgradeModel] Failed to save state:', e);
    }
    this._notify();
  }

  getState() {
    return {
      ...this.upgradeState,
      detailWeights: { ...this.upgradeState.detailWeights },
      autoLog: [...this.upgradeState.autoLog]
    };
  }

  applyRemoteState(raw) {
    this.upgradeState = normalizeUpgradeState(raw);
    this._saveState();
    return this.getState();
  }

  getLevel() {
    return this.upgradeState.level;
  }

  getUpgradeTickets() {
    return this.upgradeState.upgradeTickets;
  }

  getDetailModeTicket() {
    return this.upgradeState.detailModeTicket;
  }

  getDetailModeEnabled() {
    return this.upgradeState.detailModeEnabled;
  }

  getDetailWeights() {
    return { ...this.upgradeState.detailWeights };
  }

  resetDetailWeights() {
    this.upgradeState.detailWeights = { ...DEFAULT_DETAIL_WEIGHTS };
    this._saveState();
    return this.getDetailWeights();
  }

  getAutoTickets() {
    return this.upgradeState.autoTickets;
  }

  getAutoActiveUntil() {
    return this.upgradeState.autoActiveUntil;
  }

  getAutoSpeedBoost() {
    return this.upgradeState.autoSpeedBoost;
  }

  getAutoSpinIntervalMs() {
    return this.upgradeState.autoSpeedBoost ? 30000 : 60000;
  }

  getAutoLog() {
    return [...this.upgradeState.autoLog];
  }

  setLevel(level) {
    this.upgradeState.level = Math.max(1, Math.min(10, Math.floor(Number(level) || 1)));
    this._saveState();
  }

  addUpgradeTickets(amount) {
    this.upgradeState.upgradeTickets = Math.max(0, this.upgradeState.upgradeTickets + Number(amount));
    this._saveState();
  }

  consumeUpgradeTickets(amount) {
    this.upgradeState.upgradeTickets = Math.max(0, this.upgradeState.upgradeTickets - Number(amount));
    this._saveState();
  }

  setDetailModeTicket(enabled) {
    this.upgradeState.detailModeTicket = Boolean(enabled);
    this._saveState();
  }

  setDetailModeEnabled(enabled) {
    this.upgradeState.detailModeEnabled = Boolean(enabled);
    this._saveState();
  }

  setDetailWeights(weights) {
    const src = (weights && typeof weights === 'object') ? weights : {};
    const next = {};
    for (const k of DETAIL_WEIGHT_KEYS) {
      const n = Number(src[k]);
      next[k] = Number.isFinite(n)
        ? Math.max(0, Math.min(100, Math.round(n)))
        : (this.upgradeState.detailWeights[k] ?? DEFAULT_DETAIL_WEIGHTS[k]);
    }
    this.upgradeState.detailWeights = next;
    this._saveState();
  }

  addAutoTickets(amount) {
    this.upgradeState.autoTickets = Math.max(0, this.upgradeState.autoTickets + Number(amount));
    this._saveState();
  }

  setAutoActiveUntil(timestamp) {
    this.upgradeState.autoActiveUntil = Math.max(0, Number(timestamp) || 0);
    this._saveState();
  }

  setAutoSpeedBoost(enabled) {
    this.upgradeState.autoSpeedBoost = Boolean(enabled);
    this._saveState();
  }

  addToAutoLog(entry) {
    const list = Array.isArray(this.upgradeState.autoLog) ? [...this.upgradeState.autoLog] : [];
    list.push(entry);
    this.upgradeState.autoLog = list.slice(-50);
    this._saveState();
  }

  // Perk helpers mapped strictly to Lv.1–10 spec
  getSpinCostDiscountPct() {
    return this.getLevel() >= 2 ? 3 : 0;
  }

  getSpinCost(baseCost = 130) {
    const disc = this.getSpinCostDiscountPct();
    return Math.max(1, Math.round(baseCost * (1 - disc / 100)));
  }

  getReplenishBatchCap() {
    return this.getLevel() >= 4 ? 15 : 12;
  }

  getMaxFilterPresets() {
    return this.getLevel() >= 6 ? 5 : 1;
  }

  hasLegendaryAura() {
    return this.getLevel() >= 10;
  }

  // Level Up: check tickets, gems, and cumulative totalSpins.
  // totalSpins is cumulative and NEVER consumed on level-up.
  // If userProfileModel is provided, gems are checked & deducted atomically after validation.
  tryLevelUp({ userProfileModel = null, gems = null, totalSpins = null } = {}) {
    const level = this.getLevel();
    if (level >= 10) {
      return { success: false, reason: 'max_level_reached', oldLevel: level };
    }

    const costKey = `${level}→${level + 1}`;
    const cost = LEVEL_UP_COSTS[costKey];
    if (!cost) {
      return { success: false, reason: 'unknown_cost', oldLevel: level };
    }

    const currentTickets = this.getUpgradeTickets();
    if (currentTickets < cost.tickets) {
      return { success: false, reason: 'not_enough_tickets', needed: cost.tickets, have: currentTickets };
    }

    const currentGems = gems !== null
      ? Number(gems)
      : (userProfileModel && typeof userProfileModel.getGems === 'function' ? userProfileModel.getGems() : null);
    if (currentGems !== null && currentGems < cost.gems) {
      return { success: false, reason: 'not_enough_gems', needed: cost.gems, have: currentGems };
    }

    const currentSpins = totalSpins !== null
      ? Number(totalSpins)
      : (userProfileModel && typeof userProfileModel.getTotalSpins === 'function' ? userProfileModel.getTotalSpins() : null);
    if (currentSpins !== null && currentSpins < cost.totalSpins) {
      return { success: false, reason: 'not_enough_spins', needed: cost.totalSpins, have: currentSpins };
    }

    // Deduct gems first if userProfileModel provided — if deduction fails, do NOT advance level or consume tickets.
    if (userProfileModel && typeof userProfileModel.deductGems === 'function') {
      const deducted = userProfileModel.deductGems(cost.gems);
      if (!deducted) {
        return { success: false, reason: 'gem_deduction_failed', needed: cost.gems, have: userProfileModel.getGems() };
      }
    }

    // Consume tickets and advance level. totalSpins is NEVER consumed.
    const oldLevel = level;
    this.upgradeState.upgradeTickets = Math.max(0, currentTickets - cost.tickets);
    this.upgradeState.level = level + 1;
    this._saveState();

    return {
      success: true,
      newLevel: level + 1,
      oldLevel,
      consumedTickets: cost.tickets,
      consumedGems: cost.gems,
      requiredTotalSpins: cost.totalSpins,
      totalSpinsRemaining: currentSpins,
      costDescription: cost.description
    };
  }

  purchaseDetailModeTicket(userProfileModel) {
    if (this.getLevel() < 5) {
      return { success: false, reason: 'level_locked', requiredLevel: 5 };
    }
    if (this.upgradeState.detailModeTicket) {
      return { success: false, reason: 'already_owned' };
    }
    const price = UPGRADE_ITEM_PRICES.detailModeTicket;
    if (!userProfileModel || userProfileModel.getGems() < price) {
      return { success: false, reason: 'not_enough_gems', needed: price };
    }
    if (!userProfileModel.deductGems(price)) {
      return { success: false, reason: 'gem_deduction_failed', needed: price };
    }
    this.upgradeState.detailModeTicket = true;
    this.upgradeState.detailModeEnabled = true;
    this._saveState();
    return { success: true, item: 'detailModeTicket', cost: price };
  }

  purchaseAutoTickets(userProfileModel, qty = 1) {
    if (this.getLevel() < 8) {
      return { success: false, reason: 'level_locked', requiredLevel: 8 };
    }
    const count = Math.max(1, Math.floor(Number(qty) || 1));
    const totalCost = UPGRADE_ITEM_PRICES.autoTickets * count;
    if (!userProfileModel || userProfileModel.getGems() < totalCost) {
      return { success: false, reason: 'not_enough_gems', needed: totalCost };
    }
    if (!userProfileModel.deductGems(totalCost)) {
      return { success: false, reason: 'gem_deduction_failed', needed: totalCost };
    }
    this.upgradeState.autoTickets += count;
    this._saveState();
    return { success: true, item: 'autoTickets', qty: count, cost: totalCost, autoTickets: this.upgradeState.autoTickets };
  }

  purchaseAutoSpeedBoost(userProfileModel) {
    if (this.getLevel() < 8) {
      return { success: false, reason: 'level_locked', requiredLevel: 8 };
    }
    if (this.upgradeState.autoSpeedBoost) {
      return { success: false, reason: 'already_owned' };
    }
    const price = UPGRADE_ITEM_PRICES.autoSpeedBoost;
    if (!userProfileModel || userProfileModel.getGems() < price) {
      return { success: false, reason: 'not_enough_gems', needed: price };
    }
    if (!userProfileModel.deductGems(price)) {
      return { success: false, reason: 'gem_deduction_failed', needed: price };
    }
    this.upgradeState.autoSpeedBoost = true;
    this._saveState();
    return { success: true, item: 'autoSpeedBoost', cost: price };
  }

  // Get the cost to reach the next level
  getNextLevelCost() {
    const level = this.getLevel();
    if (level >= 10) return null;
    const costKey = `${level}→${level + 1}`;
    return LEVEL_UP_COSTS[costKey] || null;
  }

  // Get upgrade item price
  getItemPrice(itemName) {
    return UPGRADE_ITEM_PRICES[itemName] || null;
  }

  // Check if detail mode is unlocked (requires BOTH level >= 5 AND detailModeTicket purchased)
  isDetailModeUnlocked() {
    return this.getLevel() >= 5 && Boolean(this.upgradeState.detailModeTicket);
  }

  // Check if auto-spin ticket system is unlocked (level >= 8)
  isAutoSpinSystemUnlocked() {
    return this.getLevel() >= 8;
  }

  // Check if auto-tickets are available
  hasAutoTickets() {
    return this.upgradeState.autoTickets > 0;
  }

  // Activate 1 auto-ticket (starts 1-hour session; unused tickets never expire)
  activateAutoTicket() {
    if (!this.isAutoSpinSystemUnlocked()) return false;
    if (!this.hasAutoTickets()) return false;

    this.upgradeState.autoTickets -= 1;
    const now = Date.now();
    const base = this.upgradeState.autoActiveUntil > now ? this.upgradeState.autoActiveUntil : now;
    this.upgradeState.autoActiveUntil = base + 3600000; // 1 hour in ms
    this._saveState();
    return true;
  }

  // Deactivate auto-spin (called when gems run out or session ends)
  deactivateAutoTicket() {
    this.upgradeState.autoActiveUntil = 0;
    this._saveState();
  }

  // Get remaining auto-ticket count and whether auto-spin is currently active
  getAutoTicketState() {
    const now = Date.now();
    const isActive = this.upgradeState.autoActiveUntil > now;
    return {
      ticketsRemaining: Math.max(0, this.upgradeState.autoTickets),
      isActive,
      autoActiveUntil: this.upgradeState.autoActiveUntil,
      intervalMs: this.getAutoSpinIntervalMs(),
      sessionMinutesRemaining: isActive ? Math.max(0, Math.ceil((this.upgradeState.autoActiveUntil - now) / 60000)) : 0
    };
  }
}

export default GachaUpgradeModel;
