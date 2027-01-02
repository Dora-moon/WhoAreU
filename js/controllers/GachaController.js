/**
 * @file GachaController.js
 * @description Handles spin clicks, candidate pool fetching, similarity calculation,
 * CS:GO roulette roll timing, pity updates, and outcome dispatching.
 */

import { WIN_INDEX, PITY_MAX, LEG_PITY_MAX, normalizeTier, getTierDisplayLabel } from '../models/GachaModel.js';

export class GachaController {
  _snapshotRecipeFilters(inp) {
    try {
      const src = (inp && typeof inp === 'object')
        ? inp
        : (this.userProfileModel && typeof this.userProfileModel.getInputs === 'function' ? this.userProfileModel.getInputs() : {}) || {};
      const fields = (this.userProfileModel && this.userProfileModel.fields) || {};
      return {
        universe: src.universe || fields.universe || 'historical',
        country: src.country || fields.country || 'any',
        gender: src.tgender || src.gender || fields.tGender || 'any',
        ethnicity: src.ethnicity || fields.ethnicity || 'any',
        religion: src.religion || fields.religion || 'any',
        era: src.selectedMinYear ?? src.eraYear ?? src.era ?? fields.era ?? 1900,
        skinTone: src.skinTone || fields.skinTone || 'any',
        hobby: src.hobbies || src.hobby || fields.uHobby || ''
      };
    } catch (_) {
      return {
        universe: 'historical',
        country: 'any',
        gender: 'any',
        ethnicity: 'any',
        religion: 'any',
        era: 1900,
        skinTone: 'any',
        hobby: ''
      };
    }
  }

  // Persist every card pulled in a multi-pull to the Museum of Curiosities.
  // This must run even when /api/character-pool is empty or offline — the
  // inventory is a local-first collection, so a failed remote fetch must
  // never silently drop the pulled cards.
  _savePullsToInventory(pulls, inp) {
    if (!Array.isArray(pulls) || !pulls.length) return;
    if (!this.inventoryModel) return;
    const L = this.userProfileModel ? this.userProfileModel.lang : 'en';
    const t = k => this.userProfileModel ? this.userProfileModel.t(k) : k;
    const filterSnap = this._snapshotRecipeFilters(inp);
    const seen = new Set();
    pulls.forEach(card => {
      if (!card || !card.name) return;
      const key = String(card.name).toLowerCase().trim();
      if (seen.has(key)) return;
      seen.add(key);

      const cardFilters = (card.recipe_filters && Object.keys(card.recipe_filters).length)
        ? card.recipe_filters
        : { ...filterSnap };
      card.recipe_filters = cardFilters;
      if (card.recipe_note === undefined) card.recipe_note = '';

      const st = card._story || {
        en: {
          headline: card.name,
          ch1: card.desc || '',
          ch2: '',
          ch3: '',
          itemName: 'Curious Artifact',
          itemDesc: card.desc || ''
        },
        vi: {
          headline: card.name,
          ch1: card.desc || '',
          ch2: '',
          ch3: '',
          itemName: 'Cổ vật kỳ lạ',
          itemDesc: card.desc || ''
        }
      };

      const canonicalTier = normalizeTier(card.tier || card.rarity);
      const canonicalRarity = getTierDisplayLabel(canonicalTier);
      card.tier = canonicalTier;
      card.rarity = canonicalRarity;

      this.inventoryModel.addItem({
        id: 'mp_' + (card.pageid != null ? card.pageid : key),
        card_id: 'mp_' + (card.pageid != null ? card.pageid : key),
        recipe_note: card.recipe_note || '',
        recipe_filters: cardFilters,
        card: {
          name: card.name,
          birth: card.birth != null ? Number(card.birth) : null,
          death: card.death || null,
          countryId: card.countryId || 'any',
          desc: card.desc || '',
          summary: card.summary || card.desc || '',
          summaryVi: card.summaryVi || card.summary || card.desc || '',
          summaryEn: card.summaryEn || card.summary || card.desc || '',
          img: card.img || null,
          url: card.url || null,
          urlVi: card.urlVi || null,
          tier: canonicalTier,
          rarity: canonicalRarity,
          score: card.score != null ? card.score : 50,
          source: card.source || 'wiki',
          universe: card.universe || (inp && inp.universe) || 'historical',
          eraYear: card.eraYear != null ? card.eraYear : (card.birth != null ? Number(card.birth) : null),
          gender: card.gender || null,
          targetRole: card.targetRole || null,
          ethnicity: card.ethnicity || null,
          religion: card.religion || null,
          isSecretRecipe: Boolean(card.isSecretRecipe),
          isLimitCard: Boolean(card.isLimitCard),
          recipe_note: card.recipe_note || '',
          recipe_filters: cardFilters
        },
        st,
        absurd: card.absurd != null ? card.absurd : 50,
        ts: Date.now()
      });
    });
    this.cardView.updateInventoryBadge(this.inventoryModel.getCount());
  }
  constructor({ userProfileModel, wikipediaModel, gachaModel, rouletteView, cardView, audioView, storyController }) {
    this.userProfileModel = userProfileModel;
    this.wikipediaModel = wikipediaModel;
    this.gachaModel = gachaModel;
    this.rouletteView = rouletteView;
    this.cardView = cardView;
    this.audioView = audioView;
    this.storyController = storyController;

    this.isBusy = false;
    this.currentCard = null;
    this.lastInput = null;
    this.onOpenShop = null;
    this.onPhaseBUiUpdate = null;
    this.companionBotView = null;
    this._autoSpinLock = false;
    this._autoSpinTimer = null;

    this.init();
  }

  getEffectiveSpinCost(baseCost = 130) {
    const up = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (up && typeof up.getSpinCost === 'function') {
      return up.getSpinCost(baseCost);
    }
    const lv = this.userProfileModel && this.userProfileModel.upgrade ? Number(this.userProfileModel.upgrade.level) || 1 : 1;
    return lv >= 2 ? Math.max(1, Math.round(baseCost * 0.97)) : baseCost;
  }

  _logToLumi(entry) {
    if (this.companionBotView && typeof this.companionBotView.appendSpinLog === 'function') {
      this.companionBotView.appendSpinLog(entry);
    }
    const up = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (up && typeof up.addToAutoLog === 'function') {
      up.addToAutoLog(entry);
    }
  }

  init() {
    if (this.rouletteView.pullBtn) {
      this.rouletteView.pullBtn.onclick = () => this.handlePull();
    }
    if (this.rouletteView.pull10xBtn) {
      this.rouletteView.pull10xBtn.onclick = () => this.handleMultiPull(10);
    }
    this.renderInitialPity();
    this.renderIdleWheel();
    this.resumeAutoSpinIfActive();
  }

  // -------------------------------------------------------------------------
  // Auto-Spin Execution (Lv.8+)
  // Runs while the app tab is open using persisted `autoActiveUntil` and
  // an execution lock (`_autoSpinLock`) preventing duplicate concurrent spins.
  // Uses exact same Gem cost & spin logic as normal 1X spin.
  // Stops automatically when Gems run out or session expires.
  // -------------------------------------------------------------------------
  getAutoSpinIntervalMs() {
    const up = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (up && typeof up.getAutoSpinIntervalMs === 'function') {
      return up.getAutoSpinIntervalMs();
    }
    return 60000;
  }

  isAutoSpinActive() {
    const up = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (!up || typeof up.getAutoTicketState !== 'function') return false;
    return up.isAutoSpinSystemUnlocked() && up.getAutoTicketState().isActive;
  }

  startAutoSpinTimer() {
    this.stopAutoSpinTimer();
    const intervalMs = this.getAutoSpinIntervalMs();
    this._autoSpinTimer = setInterval(() => {
      this.runAutoSpinTick().catch(() => {});
    }, intervalMs);
  }

  stopAutoSpinTimer() {
    if (this._autoSpinTimer) {
      clearInterval(this._autoSpinTimer);
      this._autoSpinTimer = null;
    }
  }

  stopAutoSpin(reason = 'stopped', message = '') {
    this.stopAutoSpinTimer();
    const up = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (up && typeof up.deactivateAutoTicket === 'function') {
      up.deactivateAutoTicket();
    }
    const msg = message || `Auto-Spin stopped (${reason}).`;
    this._logToLumi({
      ts: Date.now(),
      type: 'auto_stopped',
      reason,
      message: msg
    });
    if (this.cardView && typeof this.cardView.toast === 'function') {
      this.cardView.toast(`⏸ ${msg}`);
    }
    return { stopped: true, reason, message: msg };
  }

  resumeAutoSpinIfActive() {
    if (this.isAutoSpinActive()) {
      this.startAutoSpinTimer();
      return true;
    }
    return false;
  }

  async runAutoSpinTick() {
    // Execution lock prevents duplicate concurrent Auto-Spin pulls
    if (this._autoSpinLock || this.isBusy) {
      return { skipped: true, reason: 'locked' };
    }

    const up = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (!up || !up.isAutoSpinSystemUnlocked()) {
      return this.stopAutoSpin('level_locked', 'Auto-Spin requires Level 8+.');
    }

    const state = up.getAutoTicketState();
    if (!state.isActive) {
      return this.stopAutoSpin('session_expired', 'Auto-Spin session expired.');
    }

    const spinCost = this.getEffectiveSpinCost(130);
    if (this.userProfileModel.getGems() < spinCost) {
      return this.stopAutoSpin('out_of_gems', `Auto-Spin stopped: ran out of Gems (need ${spinCost}).`);
    }

    this._autoSpinLock = true;
    try {
      const res = await this.handlePull({ isAuto: true, skipAnimation: true });
      if (res && res.reason === 'not_enough_gems') {
        this.stopAutoSpin('out_of_gems', `Auto-Spin stopped: ran out of Gems (need ${spinCost}).`);
      }
      return res;
    } finally {
      this._autoSpinLock = false;
    }
  }

  renderInitialPity() {
    const t = k => this.userProfileModel.t(k);
    const legPity = typeof this.gachaModel.getLegPity === 'function' ? this.gachaModel.getLegPity() : 0;
    this.rouletteView.renderPity(
      this.gachaModel.getPity(),
      PITY_MAX,
      this.gachaModel.isPityGuaranteed(),
      t('pityL'),
      t('pityGuar'),
      legPity,
      LEG_PITY_MAX
    );
  }

  renderIdleWheel() {
    const idleCards = this.gachaModel.idleWheel(this.wikipediaModel.offlinePool(500, 2026));
    this.rouletteView.renderTrack(idleCards);
  }

  async handlePull(options = {}) {
    if (this.isBusy) return { blocked: true, reason: 'busy' };

    const isAuto = Boolean(options && options.isAuto);
    const skipAnimation = Boolean((options && options.skipAnimation) || isAuto);
    const spinCost = this.getEffectiveSpinCost(130);
    const t = (k, v) => this.userProfileModel.t(k, v);

    if (this.userProfileModel.getGems() < spinCost) {
      this.cardView.toast(t('notEnoughGems', { cost: spinCost }));
      if (isAuto) {
        this._logToLumi({
          ts: Date.now(),
          type: 'auto_stopped',
          reason: 'out_of_gems',
          message: `Auto-Spin stopped: insufficient Gems (need ${spinCost}).`
        });
      }
      return { blocked: true, reason: 'not_enough_gems', cost: spinCost };
    }

    this.isBusy = true;
    this.audioView.init();
    if (!skipAnimation) this.cardView.hideResultCard();
    if (this.cardView && typeof this.cardView.primeCustomAudio === 'function') {
      this.cardView.primeCustomAudio();
    }

    try {
      this.rouletteView.setPulling(true);
      if (!skipAnimation) this.storyController.hideStory();
      this.currentCard = null;

      // Apply Effective Input Gating (Lv.1-10) so locked filters are never silently used.
      const inp = typeof this.userProfileModel.getEffectiveInputs === 'function'
        ? this.userProfileModel.getEffectiveInputs()
        : this.userProfileModel.getInputs();
      this.lastInput = inp;

      // Evaluate SECRET_RECIPES UNCONDITIONALLY on every 1X spin BEFORE
      // normal rarity/pool selection. recipe.dropChance IS the real probability.
      const matchedRecipe = typeof this.gachaModel.evaluateSecretRecipes === 'function'
        ? this.gachaModel.evaluateSecretRecipes(inp)
        : null;
      const secretWinner = matchedRecipe
        ? this.gachaModel.buildSecretCard(matchedRecipe, inp)
        : null;

      this.rouletteView.setStatus(t('st_search'), true);

      let pool = [];
      let isLiveWikipedia = true;

      try {
        pool = await this.wikipediaModel.getInstantSpinCandidates(inp, 20);
        if (pool.length < 1 && typeof this.wikipediaModel.fetchPool === 'function') {
          const livePool = await this.wikipediaModel.fetchPool(inp);
          if (Array.isArray(livePool) && livePool.length > pool.length) {
            pool = livePool;
          }
        }
      } catch (err) {
        isLiveWikipedia = false;
      }

      // Insufficient Pool Rule (Phase 2):
      // Do NOT deduct Gems/tickets, drop active filters, alter rarity, or reuse excludeKeys.
      const minPoolSize = options && Number.isFinite(Number(options.minPoolSize)) ? Number(options.minPoolSize) : 1;
      if (!secretWinner && pool.length < minPoolSize) {
        this.cardView.toast(t('notEnoughCharacters', { n: pool.length, min: minPoolSize }));
        this._logToLumi({
          ts: Date.now(),
          type: 'insufficient_pool',
          count: 1,
          available: pool.length,
          required: minPoolSize,
          message: `Insufficient pool (${pool.length}/${minPoolSize}) — no Gems deducted.`
        });
        return { blocked: true, reason: 'insufficient_pool', available: pool.length, required: minPoolSize };
      }

      // Deduct Gems ONLY after pool validation succeeds.
      const deducted = this.userProfileModel.deductGems(spinCost);
      if (!deducted) {
        this.cardView.toast(t('notEnoughGems', { cost: spinCost }));
        return { blocked: true, reason: 'gem_deduction_failed', cost: spinCost };
      }
      this.userProfileModel.incrementTotalSpins(1);
      if (typeof this.userProfileModel.consumeLuckBuffSpins === 'function') {
        this.userProfileModel.consumeLuckBuffSpins(1);
      }
      if (typeof this.userProfileModel.trackQuestEvent === 'function') {
        this.userProfileModel.trackQuestEvent('spin', 1);
      }
      this.cardView.updateGemsBadge(this.userProfileModel.getGems());
      if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();

      this.lastPool = pool;

      // Score all candidates (already pre-scored from getInstantSpinCandidates, ensure all have scores)
      pool.forEach(c => {
        if (c.score == null) {
          const sc = this.wikipediaModel.score(c, inp);
          c.score = sc.total;
          c.parts = sc.parts;
          c.tier = sc.tier;
        }
      });

      this.rouletteView.setStatus(
        secretWinner
          ? '★ LIMIT / MYTHIC SIGNAL DETECTED!'
          : (isLiveWikipedia ? t('st_found', { n: pool.length }) : t('st_offline')),
        true
      );

      // Build the 80-card wheel strip
      const pityBefore = this.gachaModel.getPity();
      const legPityBefore = typeof this.gachaModel.getLegPity === 'function' ? this.gachaModel.getLegPity() : 0;
      const forceRare = !(this.gachaModel.isAdminUnlocked() && this.gachaModel.getAdminRateOverrides()) && this.gachaModel.isPityGuaranteed();
      let { list, winner, debug: wheelDebug } = pool.length > 0
        ? this.gachaModel.buildWheel(pool, forceRare)
        : { list: [secretWinner], winner: secretWinner, debug: null };

      if (secretWinner) {
        winner = secretWinner;
        winner.tier = 'myth';
        winner.rarity = 'MYTHIC';
        if (list.length > WIN_INDEX) list[WIN_INDEX] = secretWinner;
      }

      if (!skipAnimation) {
        await new Promise(r => setTimeout(r, 450));
        this.rouletteView.renderTrack(list);
        this.rouletteView.setStatus(t('st_spin'), true);
        await this.rouletteView.spinTo(WIN_INDEX, progress => {
          this.audioView.tick(progress);
        });
        this.rouletteView.highlightWinner(WIN_INDEX);
      }

      if (!skipAnimation && winner && winner.customAudio && this.cardView && typeof this.cardView.playCustomAudio === 'function') {
        this.cardView.playCustomAudio(winner.customAudio, this.userProfileModel.lang === 'vi');
      }

      // Normalize canonical tier before recording pity, stats, rendering, and saving
      winner.tier = normalizeTier(winner.tier || winner.rarity);
      winner.rarity = getTierDisplayLabel(winner.tier);

      // Update pity system & personal pull stats
      this.gachaModel.recordWinnerTier(winner.tier);
      const pityAfter = this.gachaModel.getPity();
      const legPityAfter = typeof this.gachaModel.getLegPity === 'function' ? this.gachaModel.getLegPity() : 0;

      // Diagnostic log [GachaRoll] for end-to-end rarity tracing
      console.log('[GachaRoll]', {
        mode: isAuto ? 'auto_1x' : '1x',
        effectiveWeights: wheelDebug ? wheelDebug.effectiveWeights : this.gachaModel.getEffectiveWeights(),
        normalizedRates: wheelDebug ? wheelDebug.normalizedRates : this.gachaModel.getNormalizedRates(),
        rolledTier: secretWinner ? 'myth' : (wheelDebug ? wheelDebug.rolledTier : winner.tier),
        pityCounterBefore: pityBefore,
        pityCounterAfter: pityAfter,
        legPityCounterBefore: legPityBefore,
        legPityCounterAfter: legPityAfter,
        poolCounts: wheelDebug ? wheelDebug.poolCounts : {},
        fallbackUsed: Boolean(wheelDebug && wheelDebug.fallbackUsed),
        selectedName: winner.name,
        selectedTier: winner.tier,
        finalRenderedTier: winner.tier
      });

      if (this.userProfileModel && typeof this.userProfileModel.recordPullStats === 'function') {
        this.userProfileModel.recordPullStats(winner);
      }

      // Pipe spin update to Lumi Companion Bot spin log (available Lv.1+)
      this._logToLumi({
        ts: Date.now(),
        type: isAuto ? 'auto_pull' : 'pull',
        name: winner.name,
        tier: winner.tier || 'common',
        score: winner.matchScore ?? winner.score ?? 0,
        isLimit: Boolean(winner.isLimitCard || winner.isSecretRecipe),
        cost: spinCost
      });

      if (this.companionBotView && (winner.tier === 'rare' || winner.tier === 'myth')) {
        if (typeof this.companionBotView.handleGameEvent === 'function') {
          this.companionBotView.handleGameEvent(
            winner.tier === 'myth' ? 'mythic_pull' : 'rare_pull',
            { name: winner.name, tier: winner.tier }
          );
        } else {
          this.companionBotView.triggerMood('celebrate', 1600);
        }
      }
      this.renderInitialPity();

      if (this.userProfileModel && typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
        this.userProfileModel.checkAndUnlockBadges('spin', { card: winner, tier: winner.tier, score: winner.score });
      }

      if (!skipAnimation) {
        this.audioView.win(winner.tier);
        if (winner.tier !== 'common') {
          const colors = winner.tier === 'myth'
            ? ['#ff007f', '#ffd700', '#00f3ff', '#ffffff']
            : winner.tier === 'legendary'
              ? ['#ffd700', '#f59e0b', '#fef08a', '#ffffff']
              : winner.tier === 'epic'
                ? ['#a855f7', '#d8b4fe', '#c084fc', '#ffffff']
                : winner.tier === 'rare'
                  ? ['#38bdf8', '#0ea5e9', '#bae6fd', '#ffffff']
                  : ['#34d399', '#10b981', '#a7f3d0', '#ffffff'];
          const countParticles = winner.tier === 'myth' ? 320 : winner.tier === 'legendary' ? 280 : winner.tier === 'epic' ? 200 : winner.tier === 'rare' ? 140 : 90;
          this.cardView.confetti(countParticles, colors);
        }
        this.rouletteView.triggerScreenEffects(winner.tier);
      }

      this.currentCard = winner;
      winner.recipe_filters = this._snapshotRecipeFilters(inp);
      if (winner.recipe_note === undefined) winner.recipe_note = '';
      this._savePullsToInventory([winner], inp);

      if (!skipAnimation) {
        await new Promise(r => setTimeout(r, 500));
      }

      winner.dossier = this.wikipediaModel.buildDossier(winner, this.userProfileModel.lang, this.userProfileModel);
      if (!skipAnimation) {
        this.cardView.showResultCard(winner, this.userProfileModel, {
          autoPlayAudio: Boolean(winner.customAudio),
          animateReveal: true
        });
      }
      this.storyController.setCurrentCard(winner, inp);
      return { success: true, winner, cost: spinCost, isAuto };
    } catch (err) {
      console.error('[GachaController] Single pull failed:', err);
      this.cardView.toast(t('llmFail') || 'Pull failed');
      return { success: false, error: err && err.message ? err.message : 'pull_failed' };
    } finally {
      this.rouletteView.setStatus(t('st_idle'), false);
      this.rouletteView.setPulling(false);
      this.isBusy = false;
    }
  }

  async handleMultiPull(count = 10) {
    if (this.isBusy) return { blocked: true, reason: 'busy' };

    const t = (k, v) => this.userProfileModel.t(k, v);
    const isVi = this.userProfileModel.lang === 'vi';

    // Strict 10X Ticket Gate — SPIN 10X requires tickets_x10 >= 1 and does NOT charge Gems
    const tickets = typeof this.userProfileModel.getTicketsX10 === 'function'
      ? this.userProfileModel.getTicketsX10()
      : 0;
    if (tickets < 1) {
      const msg = isVi
        ? '🎟️ Bạn cần ít nhất 1 Vé Quay X10 để quay 10 lần! Mở Cửa hàng để mua ngay.'
        : '🎟️ You need at least 1 10X Spin Ticket! Open the Shop to buy one.';
      this.cardView.toast(msg);
      if (typeof this.onOpenShop === 'function') this.onOpenShop();
      return { blocked: true, reason: 'no_ticket' };
    }

    this.isBusy = true;
    this.audioView.init();
    this.cardView.hideResultCard();
    if (this.cardView && typeof this.cardView.primeCustomAudio === 'function') {
      this.cardView.primeCustomAudio();
    }

    try {
      this.rouletteView.setPulling(true);
      this.storyController.hideStory();
      this.currentCard = null;

      const inp = typeof this.userProfileModel.getEffectiveInputs === 'function'
        ? this.userProfileModel.getEffectiveInputs()
        : this.userProfileModel.getInputs();
      this.lastInput = inp;

      this.rouletteView.setStatus(t('st_search'), true);

      let pool = [];
      let isLiveWikipedia = true;

      try {
        pool = await this.wikipediaModel.getInstantSpinCandidates(inp, Math.max(20, count));
        if (pool.length < count && typeof this.wikipediaModel.fetchPool === 'function') {
          const livePool = await this.wikipediaModel.fetchPool(inp);
          if (Array.isArray(livePool) && livePool.length > pool.length) {
            pool = livePool;
          }
        }
      } catch (err) {
        isLiveWikipedia = false;
      }

      // Insufficient Pool Rule (Phase 2):
      // Do NOT silently drop active filters, alter rarity, reuse excludeKeys,
      // or deduct Gems/tickets when pool cannot supply `count` valid characters.
      const uniqueCount = new Set(
        (Array.isArray(pool) ? pool : [])
          .filter(c => c && typeof c === 'object')
          .map(c => c.char_key ?? c.pageid ?? c.name)
          .filter(k => k != null)
      ).size;

      if (uniqueCount < count) {
        this.cardView.toast(t('notEnoughCharacters10x', { n: uniqueCount, min: count }));
        this._logToLumi({
          ts: Date.now(),
          type: 'insufficient_pool',
          count,
          available: uniqueCount,
          required: count,
          message: `Insufficient pool for ${count}X (${uniqueCount}/${count}) — no ticket/Gems deducted.`
        });
        return { blocked: true, reason: 'insufficient_pool', available: uniqueCount, required: count };
      }

      this.lastPool = pool;

      // Score all candidates
      pool.forEach(c => {
        if (c.score == null) {
          const sc = this.wikipediaModel.score(c, inp);
          c.score = sc.total;
          c.parts = sc.parts;
          c.tier = sc.tier;
        }
      });

      // Execute multi pulls — returns insufficientPool if unique candidates run dry
      const multiRes = this.gachaModel.buildMultiPulls(pool, count);
      if (multiRes.insufficientPool) {
        this.cardView.toast(t('notEnoughCharacters10x', { n: multiRes.available, min: count }));
        return { blocked: true, reason: 'insufficient_pool', available: multiRes.available, required: count };
      }
      const { pulls, bestCard, debug: multiDebug } = multiRes;

      if (multiDebug && Array.isArray(multiDebug.rolls)) {
        multiDebug.rolls.forEach(r => {
          console.log('[GachaRoll]', { ...r, finalRenderedTier: r.selectedTier });
        });
      }

      // Consume 1 ticket & increment totalSpins (+10) ONLY AFTER pool validation & draw succeed
      this.userProfileModel.consumeTicketX10();
      if (typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
        this.userProfileModel.checkAndUnlockBadges('ticket_x10');
      }
      this.userProfileModel.incrementTotalSpins(count);
      if (typeof this.userProfileModel.consumeLuckBuffSpins === 'function') {
        this.userProfileModel.consumeLuckBuffSpins(count);
      }
      if (typeof this.userProfileModel.trackQuestEvent === 'function') {
        this.userProfileModel.trackQuestEvent('spin', count);
      }
      this.cardView.updateGemsBadge(this.userProfileModel.getGems());
      if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();

      this.rouletteView.setStatus(
        isLiveWikipedia ? t('st_found', { n: pool.length }) : t('st_offline'),
        true
      );

      await new Promise(r => setTimeout(r, 400));

      this.renderInitialPity();

      // Persist ALL pulled cards to the Museum of Curiosities immediately.
      // This is local-first: even if /api/character-pool is empty or offline,
      // the 10X pull still lands in the inventory.
      this._savePullsToInventory(pulls, inp);

      // Badges & personal pull stats for each pulled card in 10X batch
      if (this.userProfileModel) {
        pulls.forEach(card => {
          if (typeof this.userProfileModel.recordPullStats === 'function') {
            this.userProfileModel.recordPullStats(card);
          }
          if (typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
            this.userProfileModel.checkAndUnlockBadges('spin', { card, tier: card.tier, score: card.score });
          }
        });
      }
      if (this.companionBotView) {
        if (typeof this.companionBotView.handleGameEvent === 'function') {
          const evType = bestCard && bestCard.tier === 'myth'
            ? 'mythic_pull'
            : bestCard && bestCard.tier === 'rare'
              ? 'rare_pull'
              : 'multi_pull';
          this.companionBotView.handleGameEvent(evType, { name: bestCard && bestCard.name, tier: bestCard && bestCard.tier });
        } else if (bestCard && (bestCard.tier === 'rare' || bestCard.tier === 'myth')) {
          this.companionBotView.triggerMood('celebrate', 1800);
        }
      }

      // Wheel preview of the best card
      const { list } = this.gachaModel.buildWheel(pool, false);
      list[WIN_INDEX] = bestCard;
      this.rouletteView.renderTrack(list);

      this.rouletteView.setStatus(t('st_spin'), true);
      await this.rouletteView.spinTo(WIN_INDEX, progress => {
        this.audioView.tick(progress);
      });
      this.rouletteView.highlightWinner(WIN_INDEX);

      this.audioView.win(bestCard.tier);
      this.cardView.confetti(bestCard.tier === 'rare' ? 260 : 160, ['#ffd700', '#eb4b4b', '#fff', '#ff9d00']);
      this.rouletteView.triggerScreenEffects(bestCard.tier);

      this.currentCard = bestCard;
      bestCard.dossier = this.wikipediaModel.buildDossier(bestCard, this.userProfileModel.lang, this.userProfileModel);
      this.storyController.setCurrentCard(bestCard, inp);

      // Show 10-pull modal
      this.cardView.showMultiPullModal(pulls, this.userProfileModel, chosenCard => {
        this.currentCard = chosenCard;
        chosenCard.dossier = this.wikipediaModel.buildDossier(chosenCard, this.userProfileModel.lang, this.userProfileModel);
        this.storyController.setCurrentCard(chosenCard, inp);
        this.cardView.showResultCard(chosenCard, this.userProfileModel, { autoPlayAudio: false, animateReveal: true });
      });

      // Also display the best card (no autoplay on 10X summary inspection)
      this.cardView.showResultCard(bestCard, this.userProfileModel, { autoPlayAudio: false, animateReveal: true });
    } catch (err) {
      console.error('[GachaController] Multi-pull failed:', err);
      this.cardView.toast(t('llmFail') || 'Multi-pull failed');
    } finally {
      this.rouletteView.setStatus(t('st_idle'), false);
      this.rouletteView.setPulling(false);
      this.isBusy = false;
    }
  }
}

export default GachaController;
