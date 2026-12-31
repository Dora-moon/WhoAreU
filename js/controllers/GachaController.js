/**
 * @file GachaController.js
 * @description Handles spin clicks, candidate pool fetching, similarity calculation,
 * CS:GO roulette roll timing, pity updates, and outcome dispatching.
 */

import { WIN_INDEX } from '../models/GachaModel.js';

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
          tier: card.tier || 'common',
          score: card.score != null ? card.score : 50,
          source: card.source || 'wiki',
          universe: card.universe || (inp && inp.universe) || 'historical',
          eraYear: card.eraYear != null ? card.eraYear : (card.birth != null ? Number(card.birth) : null),
          gender: card.gender || null,
          targetRole: card.targetRole || null,
          ethnicity: card.ethnicity || null,
          religion: card.religion || null,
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

    this.init();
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
  }

  renderInitialPity() {
    const t = k => this.userProfileModel.t(k);
    this.rouletteView.renderPity(
      this.gachaModel.getPity(),
      10,
      this.gachaModel.isPityGuaranteed(),
      t('pityL'),
      t('pityGuar')
    );
  }

  renderIdleWheel() {
    const idleCards = this.gachaModel.idleWheel(this.wikipediaModel.offlinePool(500, 2026));
    this.rouletteView.renderTrack(idleCards);
  }

  async handlePull() {
    if (this.isBusy) return;

    const spinCost = 130;
    if (this.userProfileModel.getGems() < spinCost) {
      this.cardView.toast(this.userProfileModel.t('notEnoughGems', { cost: spinCost }));
      return;
    }

    this.isBusy = true;
    this.audioView.init();
    this.cardView.hideResultCard();
    if (this.cardView && typeof this.cardView.primeCustomAudio === 'function') {
      this.cardView.primeCustomAudio();
    }

    // Deduct gems, increment spin counter, consume luck buff & track quests
    this.userProfileModel.deductGems(spinCost);
    this.userProfileModel.incrementTotalSpins(1);
    if (typeof this.userProfileModel.consumeLuckBuffSpins === 'function') {
      this.userProfileModel.consumeLuckBuffSpins(1);
    }
    if (typeof this.userProfileModel.trackQuestEvent === 'function') {
      this.userProfileModel.trackQuestEvent('spin', 1);
    }
    this.cardView.updateGemsBadge(this.userProfileModel.getGems());
    if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();

    const t = (k, v) => this.userProfileModel.t(k, v);

    try {
      this.rouletteView.setPulling(true);
      this.storyController.hideStory();
      this.currentCard = null;

      const inp = this.userProfileModel.getInputs();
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
        // Use instant spin candidates (pre-fetched, scored, 20 cards with resolved images)
        pool = await this.wikipediaModel.getInstantSpinCandidates(inp, 20);
        // If pool is empty or too small, fall back to full fetchPool
        if (pool.length < 20) {
          const livePool = await this.wikipediaModel.fetchPool(inp);
          if (Array.isArray(livePool) && livePool.length > pool.length) {
            pool = livePool;
          }
        }
      } catch (err) {
        isLiveWikipedia = false;
      }

      if (pool.length < 24) {
        const existingNames = new Set(pool.map(c => c.name));
        const minYear = inp.selectedMinYear || this.userProfileModel.getBirthYear();
        this.wikipediaModel.offlinePool(minYear, 2026, inp.universe || 'historical').forEach(c => {
          if (!existingNames.has(c.name) && this.wikipediaModel.isFigureInTimeframe(c, minYear, 2026)) {
            c.selectedMinYear = minYear;
            pool.push(c);
          }
        });
      }

      this.lastPool = pool;

      // Score all candidates (already pre-scored from getInstantSpinCandidates, but ensure all have scores)
      pool.forEach(c => {
        if (!c.score) {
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

      await new Promise(r => setTimeout(r, 450));

      // Build the 80-card wheel strip
      const forceRare = this.gachaModel.isPityGuaranteed();
      let { list, winner } = this.gachaModel.buildWheel(pool, forceRare);

      // Override winner directly with matched Secret/Limit card
      if (secretWinner) {
        winner = secretWinner;
        list[WIN_INDEX] = secretWinner;
      }

      this.rouletteView.renderTrack(list);
      this.rouletteView.setStatus(t('st_spin'), true);

      // Run decelerating roll animation
      await this.rouletteView.spinTo(WIN_INDEX, progress => {
        this.audioView.tick(progress);
      });

      // Mark winner on track
      this.rouletteView.highlightWinner(WIN_INDEX);

      // Immediately play Mythic/Limit customAudio right as the winning frame lands
      if (winner && winner.customAudio && this.cardView && typeof this.cardView.playCustomAudio === 'function') {
        this.cardView.playCustomAudio(winner.customAudio, this.userProfileModel.lang === 'vi');
      }

      // Update pity system & personal pull stats
      this.gachaModel.recordWinnerTier(winner.tier);
      if (this.userProfileModel && typeof this.userProfileModel.recordPullStats === 'function') {
        this.userProfileModel.recordPullStats(winner);
      }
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

      // Badges trigger for 1X spin
      if (this.userProfileModel && typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
        this.userProfileModel.checkAndUnlockBadges('spin', { card: winner, tier: winner.tier, score: winner.score });
      }

      // Trigger audio fanfare and screen effects
      this.audioView.win(winner.tier);
      if (winner.tier !== 'common') {
        const colors = winner.tier === 'myth'
          ? ['#ff007f', '#ffd700', '#00f3ff', '#ffffff']
          : winner.tier === 'rare'
            ? ['#ffd700', '#eb4b4b', '#fff', '#ff9d00']
            : ['#d32ce6', '#8847ff', '#ff007f', '#fff'];
        this.cardView.confetti(winner.tier === 'myth' ? 320 : winner.tier === 'rare' ? 260 : 130, colors);
      }
      this.rouletteView.triggerScreenEffects(winner.tier);

      this.currentCard = winner;
      winner.recipe_filters = this._snapshotRecipeFilters(inp);
      if (winner.recipe_note === undefined) winner.recipe_note = '';
      // Persist every 1X pull (including img / img_url) to user_cards identically to 10X pulls
      this._savePullsToInventory([winner], inp);
      await new Promise(r => setTimeout(r, 500));

      // Pre-calculate clean Wikipedia dossier
      winner.dossier = this.wikipediaModel.buildDossier(winner, this.userProfileModel.lang, this.userProfileModel);

      // Show result card (autoPlayAudio: true ONLY on winning 1X reveal)
      this.cardView.showResultCard(winner, this.userProfileModel, {
        autoPlayAudio: Boolean(winner.customAudio),
        animateReveal: true
      });
      this.storyController.setCurrentCard(winner, inp);

      this.rouletteView.setStatus(t('st_idle'), false);
    } catch (err) {
      console.error('[GachaController] Single pull failed:', err);
      this.cardView.toast(t('llmFail') || 'Pull failed');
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

    // Consume 1 ticket immediately (no Gems deducted on spin)
    this.userProfileModel.consumeTicketX10();
    if (typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
      this.userProfileModel.checkAndUnlockBadges('ticket_x10');
    }

    this.isBusy = true;
    this.audioView.init();
    this.cardView.hideResultCard();
    if (this.cardView && typeof this.cardView.primeCustomAudio === 'function') {
      this.cardView.primeCustomAudio();
    }

    // Increment spin counter, consume luck buff & track quests
    this.userProfileModel.incrementTotalSpins(count);
    if (typeof this.userProfileModel.consumeLuckBuffSpins === 'function') {
      this.userProfileModel.consumeLuckBuffSpins(count);
    }
    if (typeof this.userProfileModel.trackQuestEvent === 'function') {
      this.userProfileModel.trackQuestEvent('spin', count);
    }
    this.cardView.updateGemsBadge(this.userProfileModel.getGems());
    if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();

    try {
      this.rouletteView.setPulling(true);
      this.storyController.hideStory();
      this.currentCard = null;

      const inp = this.userProfileModel.getInputs();
      this.lastInput = inp;

      this.rouletteView.setStatus(t('st_search'), true);

      let pool = [];
      let isLiveWikipedia = true;

      try {
        // Use instant spin candidates (pre-fetched, scored, 20 cards with resolved images)
        pool = await this.wikipediaModel.getInstantSpinCandidates(inp, 20);
        // If pool is empty or too small, fall back to full fetchPool
        if (pool.length < 30) {
          pool = await this.wikipediaModel.fetchPool(inp);
        }
      } catch (err) {
        isLiveWikipedia = false;
      }

      if (pool.length < 24) {
        const existingNames = new Set(pool.map(c => c.name));
        const minYear = inp.selectedMinYear || this.userProfileModel.getBirthYear();
        this.wikipediaModel.offlinePool(minYear, 2026, inp.universe || 'historical').forEach(c => {
          if (!existingNames.has(c.name) && this.wikipediaModel.isFigureInTimeframe(c, minYear, 2026)) {
            c.selectedMinYear = minYear;
            pool.push(c);
          }
        });
      }

      this.lastPool = pool;

      // Score all candidates
      pool.forEach(c => {
        const sc = this.wikipediaModel.score(c, inp);
        c.score = sc.total;
        c.parts = sc.parts;
        c.tier = sc.tier;
      });

      this.rouletteView.setStatus(
        isLiveWikipedia ? t('st_found', { n: pool.length }) : t('st_offline'),
        true
      );

      await new Promise(r => setTimeout(r, 400));

      // Execute multi pulls — bounded for loop + pity guarantee lives in GachaModel
      const { pulls, bestCard } = this.gachaModel.buildMultiPulls(pool, count);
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
