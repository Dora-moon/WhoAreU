/**
 * @file StoryController.js
 * @description Manages story generation triggers, LLM vs Offline mode orchestration,
 * typewriter chapters playback, Butterfly Effect choices, Mini-Games (rarity-scaled),
 * Cursed Items awards, Gem rewards with DB sync, and Museum of Curiosities integration.
 */

import { STORY_TONE_CONFIG, getRarityStoryConfig, pickSmartMiniGame } from '../models/StoryModel.js';

export class StoryController {
  constructor({ userProfileModel, storyModel, inventoryModel, storyView, cardView, audioView, miniGameView, settingsView = null }) {
    this.userProfileModel = userProfileModel;
    this.storyModel = storyModel;
    this.inventoryModel = inventoryModel;
    this.storyView = storyView;
    this.cardView = cardView;
    this.audioView = audioView;
    this.miniGameView = miniGameView;
    this.settingsView = settingsView;

    this.currentCard = null;
    this.lastInput = null;
    this.currentStory = null;
    this.currentMode = 'offline';
    this.currentStage = 0;
    this.currentChoiceIndex = -1;
    this.isStoryBusy = false;
    this.isMinimized = false;
    this.currentChapter = 0;
    this.totalChapters = 0;
    this.chapterResults = []; // track mini-game results per chapter
    this.onPhaseBUiUpdate = null;
    this.companionBotModel = null;
    this.companionBotView = null;
    this._intervenedChapters = new Set();

    this.init();
  }

  init() {
    this.cardView.btnWeave.onclick = () => this.handleWeave();
    this.storyView.bindStoryActions({
      onPaper: () => this.handleOpenExport('paper'),
      onHolo: () => this.handleOpenExport('holo'),
      onCopy: () => this.handleCopyCurrentStory(),
      onAgain: () => this.handleWeave()
    });

    // Minimize / Reopen floating story overlay
    if (this.storyView.btnMinimize) {
      this.storyView.btnMinimize.onclick = () => this.minimizeStory();
    }
    if (this.storyView.btnReopen) {
      this.storyView.btnReopen.onclick = () => this.reopenStory();
    }
    if (this.storyView.backdrop) {
      this.storyView.backdrop.onclick = () => this.requestCloseStory();
    }

    // AI Error Failsafe Dialog buttons
    const btnAiRetry = document.getElementById('btnAiRetry');
    const btnAiSettings = document.getElementById('btnAiSettings');
    const btnAiOffline = document.getElementById('btnAiOffline');
    if (btnAiRetry) {
      btnAiRetry.onclick = () => {
        this.storyView.closeAiErrorDialog();
        this.handleWeave({ forceOffline: false });
      };
    }
    if (btnAiSettings) {
      btnAiSettings.onclick = () => {
        this.storyView.closeAiErrorDialog();
        if (this.settingsView && typeof this.settingsView.open === 'function') {
          this.settingsView.open();
        }
      };
    }
    if (btnAiOffline) {
      btnAiOffline.onclick = () => {
        this.storyView.closeAiErrorDialog();
        this.handleWeave({ forceOffline: true });
      };
    }

    // Story Close Confirmation Dialog buttons
    const btnStoryContinue = document.getElementById('btnStoryContinue');
    const btnStoryHide = document.getElementById('btnStoryHide');
    const btnStoryExit = document.getElementById('btnStoryExit');
    if (btnStoryContinue) {
      btnStoryContinue.onclick = () => {
        this.storyView.closeConfirmDialog();
      };
    }
    if (btnStoryHide) {
      btnStoryHide.onclick = () => {
        this.storyView.closeConfirmDialog();
        this.minimizeStory();
      };
    }
    if (btnStoryExit) {
      btnStoryExit.onclick = () => {
        this.storyView.closeConfirmDialog();
        this.hideStory();
      };
    }

    // Companion Bot manual Story Intervention buttons
    const btnIntervene = document.getElementById('btnBotIntervene');
    if (btnIntervene) {
      btnIntervene.onclick = () => this.triggerBotIntervention({ guaranteed: false });
    }
    const btnInterveneGuar = document.getElementById('btnBotInterveneGuaranteed');
    if (btnInterveneGuar) {
      btnInterveneGuar.onclick = () => this.triggerBotIntervention({ guaranteed: true });
    }
  }

  _updateBotInterventionBtn() {
    const bar = document.getElementById('botInterveneBar');
    const btn = document.getElementById('btnBotIntervene');
    const btnGuar = document.getElementById('btnBotInterveneGuaranteed');
    if (!bar || !btn) return;
    if (!this.companionBotModel) {
      bar.hidden = true;
      return;
    }
    const st = this.companionBotModel.getState();
    const enabled = Boolean(st.enabled && st.interventionEnabled);
    bar.hidden = !enabled;
    if (!enabled) return;
    const isVi = this.userProfileModel?.lang === 'vi';
    const chance = this.companionBotModel.getInterventionChance();
    const used = this._intervenedChapters && this._intervenedChapters.has(this.currentChapter);
    btn.disabled = used;
    btn.textContent = used
      ? (isVi ? `✓ ${st.name} đã thử chương này` : `✓ ${st.name} tried this chapter`)
      : (isVi ? `🤖 Gọi ${st.name} can thiệp (${chance}%)` : `🤖 Call ${st.name} (${chance}%)`);
    if (btnGuar) {
      btnGuar.disabled = this.companionBotModel.getFateDust() < 50;
      btnGuar.textContent = isVi ? '✨ Bảo đảm (50 Dust)' : '✨ Guarantee (50 Dust)';
    }
  }

  async triggerBotIntervention({ guaranteed = false } = {}) {
    if (!this.companionBotModel || !this.currentStory) return null;
    const isVi = this.userProfileModel?.lang === 'vi';
    const st = this.companionBotModel.getState();
    if (!st.enabled || !st.interventionEnabled) {
      this.cardView.toast(isVi ? 'Bot can thiệp đang tắt trong Cài đặt.' : 'Bot intervention is disabled.');
      return null;
    }

    if (guaranteed) {
      if (!this.companionBotModel.spendFateDust(50)) {
        this.cardView.toast(isVi ? '✨ Cần 50 Fate Dust để chắc chắn can thiệp!' : '✨ Need 50 Fate Dust!');
        return null;
      }
    } else {
      if (this._intervenedChapters.has(this.currentChapter)) {
        this.cardView.toast(isVi ? 'Bạn đã roll miễn phí chương này rồi!' : 'Free roll already used this chapter!');
        return null;
      }
      this._intervenedChapters.add(this.currentChapter);
    }

    const rollRes = this.companionBotModel.rollIntervention({ guaranteed });
    this._updateBotInterventionBtn();

    const box = document.getElementById('botInterventionBox');
    if (!rollRes.triggered) {
      if (this.companionBotView) this.companionBotView.triggerMood('shake', 650);
      this.cardView.toast(isVi
        ? `🤖 ${st.name} chưa kịp xuất hiện (${rollRes.chance}%). Thử lại ở chương sau!`
        : `🤖 ${st.name} missed the timing (${rollRes.chance}%).`);
      return rollRes;
    }

    const payload = this.companionBotModel.buildInterventionPayload(this.currentCard, isVi);
    if (this.companionBotView) this.companionBotView.triggerMood('celebrate', 1300);

    if (box) {
      box.hidden = false;
      const { buildBotAvatarSvg } = await import('../views/CompanionBotView.js');
      box.innerHTML = `${buildBotAvatarSvg(st, { size: 48 })}<p><strong>${payload.botName}:</strong> ${payload.comment}</p>`;
    }

    // Inject 4th Bot Wildcard choice if not already added
    const L = this.userProfileModel.lang;
    const localized = this.currentStory[L] || this.currentStory.en;
    if (localized && Array.isArray(localized.choices) && !localized.choices.some(c => c.isBotWildcard)) {
      localized.choices.push(payload.wildcardChoice);
      if (this.currentChoiceIndex < 0 && this.storyView && this.storyView.choicesBox && !this.storyView.choicesBox.hidden) {
        this.storyView.renderChoices(
          localized.choices,
          i => this.handleChoiceSelection(i),
          -1,
          this.currentCard
        );
      }
    }

    this.cardView.toast(isVi
      ? `✨ ${st.name} đã can thiệp thành công!`
      : `✨ ${st.name} intervened!`);
    return { ...rollRes, payload };
  }

  hasActiveStory() {
    return Boolean(this.currentStory || this.isStoryBusy || (this.storyView && this.storyView.section && !this.storyView.section.hidden));
  }

  minimizeStory() {
    this.isMinimized = true;
    this.storyView.minimizeSection();
  }

  reopenStory() {
    this.isMinimized = false;
    this.storyView.reopenSection();
  }

  requestCloseStory() {
    if (this.currentStory || this.isStoryBusy) {
      this.storyView.showCloseConfirmDialog();
    } else {
      this.hideStory();
    }
  }

  setCurrentCard(card, input) {
    this.currentCard = card;
    this.lastInput = input;
  }

  hideStory() {
    this.storyView.hideSection();
    this.isMinimized = false;
    this.currentStory = null;
    this.currentStage = 0;
    this.currentChoiceIndex = -1;
    this.currentChapter = 0;
    this.totalChapters = 0;
    this.chapterResults = [];
    this.isStoryBusy = false;
  }

  // Determine number of chapters based on card rarity (Common=1, Mid=2, Rare=3, Mythic=4)
  _getTotalChapters(tier, card = this.currentCard) {
    return getRarityStoryConfig(tier, card).chapters;
  }

  // Map chapter index to mini-game key.
  // Honors `card.miniGames` order on Secret/Mythic/Limit cards, or picks the
  // AI/smart-matched gameId from the chapter's miniGameContext when present.
  _getMiniGameForChapter(chapterIdx, card = this.currentCard, chapterObj = null, usedGames = new Set()) {
    if (
      card &&
      (card.isSecretRecipe || card.isLimitCard || card.tier === 'myth') &&
      Array.isArray(card.miniGames) &&
      card.miniGames.length > 0
    ) {
      return card.miniGames[chapterIdx % card.miniGames.length];
    }
    if (chapterObj && chapterObj.miniGameContext && chapterObj.miniGameContext.gameId) {
      return chapterObj.miniGameContext.gameId;
    }
    return pickSmartMiniGame(chapterObj ? chapterObj.text : '', card, usedGames, chapterIdx);
  }

  // Gem rewards by rarity (critical success bonus + Economy Skill Tree boost)
  _getGemReward(tier, perfect) {
    const base = {
      common: 100,
      mid: 200,
      rare: 350,
      myth: 500,
      mythic: 500
    };
    const t = (tier || 'common').toLowerCase();
    const raw = (base[t] || base.common) * (perfect ? 2 : 1);
    const bonusPct = (this.userProfileModel && typeof this.userProfileModel.getStoryGemBonusPct === 'function')
      ? this.userProfileModel.getStoryGemBonusPct()
      : 0;
    return Math.round(raw * (1 + bonusPct / 100));
  }

  _refreshHeartsUI() {
    if (!this.userProfileModel) return;
    const h = typeof this.userProfileModel.getHearts === 'function' ? this.userProfileModel.getHearts() : 3;
    const maxH = typeof this.userProfileModel.getMaxHearts === 'function' ? this.userProfileModel.getMaxHearts() : 3;
    if (this.storyView && typeof this.storyView.renderHearts === 'function') {
      this.storyView.renderHearts(h, maxH);
    }
    if (this.miniGameView && typeof this.miniGameView.renderHearts === 'function') {
      this.miniGameView.renderHearts(h, maxH);
    }
  }

  async handleWeave(options = {}) {
    if (this.isStoryBusy || !this.currentCard) return;
    this.isStoryBusy = true;
    this.isMinimized = false;
    this.audioView.init();

    const t = k => this.userProfileModel.t(k);

    this.storyView.showSection();
    this.storyView.resetStoryView();
    this.storyView.renderDialogueHeader(this.userProfileModel, this.currentCard);
    this._refreshHeartsUI();
    this.storyView.setLoading(true, t('loading'));

    this.currentStory = null;
    this.currentStage = 0;
    this.currentChoiceIndex = -1;
    this.currentChapter = 0;
    this.totalChapters = this._getTotalChapters(this.currentCard.tier, this.currentCard);
    this.chapterResults = [];
    this._usedMiniGames = new Set();
    this._intervenedChapters = new Set();
    const box = document.getElementById('botInterventionBox');
    if (box) { box.hidden = true; box.replaceChildren(); }
    this._updateBotInterventionBtn();

    const inp = this.lastInput || this.userProfileModel.getInputs();

    try {
      const { story, mode, context } = await this.storyModel.generateStory(
        this.currentCard,
        inp,
        this.userProfileModel,
        options
      );
      this.currentStory = story;
      this.currentMode = mode;
      this.currentContext = context; // store for tone, etc.
    } catch (err) {
      console.error('Story generation error:', err);
      this.isStoryBusy = false;
      this.storyView.setLoading(false);
      // Transparent AI failsafe: NEVER silently fall back to offline.
      this.storyView.showAiErrorDialog({
        provider: err && err.provider,
        model: err && err.model,
        status: err && err.status,
        message: err && err.message ? err.message : String(err)
      });
      return;
    } finally {
      this.storyView.setLoading(false);
    }

    this.storyView.setModeBadge(this.currentMode, t('modeOff'), t('modeLLM'));
    this.audioView.chime();

    const L = this.userProfileModel.lang;
    const localizedStory = this.currentStory[L] || this.currentStory.en;

    // Render the 1-paragraph concise intro with corner avatar
    if (localizedStory.intro) {
      this.storyView.renderIntro(localizedStory.intro, this.currentCard);
    }

    // Begin the chapter loop
    await this._playNextChapter(localizedStory);
  }

  async _playNextChapter(localizedStory) {
    if (this.currentChapter >= this.totalChapters) {
      // All chapters done → show choices
      await this._showChoices(localizedStory);
      return;
    }

    this.currentStage = this.currentChapter + 1; // stages 1..totalChapters
    this.isStoryBusy = true;

    const t = k => this.userProfileModel.t(k);
    const chapterObj = Array.isArray(localizedStory.chapters) ? localizedStory.chapters[this.currentChapter] : null;
    const chapterLabel = (chapterObj && chapterObj.title) || t('ch' + this.currentStage) || `Chapter ${this.currentStage}`;

    let chapterText = '';
    if (chapterObj && chapterObj.text) {
      chapterText = chapterObj.text;
    } else if (this.currentStage === 1) {
      chapterText = localizedStory.ch1;
    } else if (this.currentStage === 2) {
      chapterText = localizedStory.ch2;
    } else {
      chapterText = this._generateContinuationChapter(localizedStory, this.currentStage);
    }

    // Type the chapter
    await this.storyView.typeChapter(this.currentStage, chapterLabel, chapterText);
    this.audioView.chime();

    // Rarity-scaled mini-game trigger:
    // Common: 0-1 (plays 1 if chapter carries miniGameContext or 50% chance)
    // Mid: 1-2, Rare: 2-3, Mythic/Limit: 3-4 distinct (honors card.miniGames order)
    const cfg = getRarityStoryConfig(this.currentCard && this.currentCard.tier, this.currentCard);
    const playedCount = this.chapterResults.length;
    const hasNextChapter = this.currentChapter < this.totalChapters - 1;
    const shouldPlayMiniGame = playedCount < cfg.maxGames && (
      hasNextChapter ||
      playedCount < cfg.minGames ||
      (cfg.chapters === 1 && chapterObj && chapterObj.miniGameContext && playedCount === 0)
    );

    if (shouldPlayMiniGame) {
      const used = this._usedMiniGames || (this._usedMiniGames = new Set());
      const gameKey = this._getMiniGameForChapter(this.currentChapter, this.currentCard, chapterObj, used);
      used.add(gameKey);

      let gameResult = null;
      let retry = true;
      let triggeredBadEnding = false;
      let lostHeartThisGame = false;

      while (retry) {
        retry = false;
        gameResult = await this._playMiniGame(gameKey, chapterObj ? chapterObj.miniGameContext : null);
        if (gameResult && !gameResult.success && !gameResult.skipped) {
          lostHeartThisGame = true;
          const outcome = this.applyMiniGameFailureHeartLoss();
          this._refreshHeartsUI();
          if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();

          const isVi = this.userProfileModel.lang === 'vi';
          const decision = await new Promise(resolve => {
            if (!this.storyView || typeof this.storyView.showHeartFailurePrompt !== 'function') {
              resolve(outcome.isGameOver ? 'bad_ending' : 'continue');
              return;
            }
            this.storyView.showHeartFailurePrompt({
              hearts: outcome.hearts,
              maxHearts: outcome.maxHearts,
              isGameOver: outcome.isGameOver,
              isVi,
              hasPotion: this.userProfileModel.getHeartPotions() >= 1,
              potionPrice: 100,
              onRetry: () => resolve('retry'),
              onContinueFail: () => resolve('continue'),
              onRevivePotion: () => resolve('revive'),
              onAcceptBadEnding: () => resolve('bad_ending')
            });
          });

          if (decision === 'retry') {
            retry = true;
          } else if (decision === 'revive') {
            const revived = this.userProfileModel.useHeartPotion({ allowDirectBuy: true });
            if (revived.success) {
              this._refreshHeartsUI();
              if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();
              this.cardView.toast(isVi ? '🧪 Đã hồi sinh +1 Tim!' : '🧪 Revived +1 Heart!');
              retry = true;
            } else {
              this.cardView.toast(isVi ? '💎 Không đủ Gem để mua Bình Hồi Tim (100 💎)!' : '💎 Not enough Gems for Heart Potion (100 💎)!');
              triggeredBadEnding = true;
            }
          } else if (decision === 'bad_ending') {
            triggeredBadEnding = true;
          }
        }
      }

      this.chapterResults.push(gameResult);

      if (triggeredBadEnding) {
        await this._triggerBadEnding();
        return;
      }

      if (gameResult && gameResult.success && this.userProfileModel && typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
        this.userProfileModel.checkAndUnlockBadges('minigame_win', {
          gameKey,
          lostHeart: lostHeartThisGame
        });
      }

      const bridgeText = this._generateBridgeText(gameResult, this.currentChapter + 1);
      await this.storyView.typeChapter(
        this.currentStage + 0.5,
        t('bridge') || 'Interlude',
        bridgeText
      );
    }

    this.currentChapter++;
    this.isStoryBusy = false;
    await this._playNextChapter(localizedStory);
  }

  _generateContinuationChapter(localizedStory, stage) {
    const tone = this.currentContext?.tone || 'comedy';
    const toneConfig = STORY_TONE_CONFIG[tone] || STORY_TONE_CONFIG.comedy;
    // Fallback simple continuations
    const continuations = {
      comedy: [
        'The chaos deepens. A sentient toaster offers {t} a bagel that tastes like prophecy.',
        'A time-travelling pigeon drops a cryptic note: "The future is flaky."',
        'The timeline hiccups again — three {t}\'s appear, all arguing about pizza toppings.'
      ],
      epic: [
        'The storm gathers. {t} stands at the crossroads of destiny, the weight of ages upon their shoulders.',
        'Ancient runes flare to life. The path to {ev} burns bright with celestial fire.',
        'The heavens themselves lean down to witness the climax of this legendary tale.'
      ],
      tragic: [
        'A cold wind whispers through the corridors of time. {t} feels the price of what must come.',
        'Shadows lengthen. The choice made echoes in chambers no living soul has entered.',
        'The final hour approaches. Sacrifice is not a word — it is the only currency left.'
      ],
      mystery: [
        'A single clue surfaces: a torn page, a whispered name, a locked drawer.',
        'The pieces align. Someone has been pulling strings from outside the timeline.',
        'The truth waits in the dark. One question remains: who benefits from the lie?'
      ]
    };
    const arr = continuations[tone] || continuations.comedy;
    return arr[(stage - 3) % arr.length]
      .replace('{t}', localizedStory.choices[0]?.text?.split(' ')[0] || 'the target')
      .replace('{ev}', 'the defining moment');
  }

  _generateBridgeText(gameResult, chapterNum) {
    const t = k => this.userProfileModel.t(k);
    // Use the mission-specific consequences if available
    if (gameResult.success) {
      if (gameResult.perfect && gameResult.winConsequence) {
        return gameResult.winConsequence;
      }
      if (gameResult.winConsequence) {
        return gameResult.winConsequence;
      }
      return t('bridgePerfect') || `Flawless! The challenge was met with uncanny precision. The timeline shivers with approval.`;
    } else {
      if (gameResult.loseConsequence) {
        return gameResult.loseConsequence;
      }
      return t('bridgeFail') || `The attempt falters. But failure is merely a detour — the story finds another way.`;
    }
  }

  // Generate mission-specific context for the mini-game based on character lore,
  // player's choice, and narrative action
  _generateMiniGameContext(gameKey, chapterIndex, localizedStory) {
    const c = this.currentCard;
    const inp = this.lastInput || {};
    const tone = this.currentContext?.tone || 'comedy';
    const toneConfig = STORY_TONE_CONFIG[tone] || STORY_TONE_CONFIG.comedy;
    const targetName = c.name;
    const targetRole = c.targetRole || c.desc || 'Historical Figure';
    const targetEvent = c.ev?.vi || c.ev?.en || c.desc || 'their defining moment';
    const userName = inp.name || this.userProfileModel.t('anon');
    const userRole = this.userProfileModel.getRoleLabel?.(inp.roleKey) || inp.roleKey || 'Advisor';

    // Map game keys to narrative actions
    const actionMap = {
      dino_runner: {
        verb: 'fleeing',
        vn: 'trốn thoát',
        scenario: 'a desperate chase through the annals of time'
      },
      green_zone_timing: {
        verb: 'dueling',
        vn: 'đấu quyết',
        scenario: 'a moment of perfect timing that alters fate'
      },
      puzzle_unlock: {
        verb: 'deciphering',
        vn: 'giải mã',
        scenario: 'an ancient code holding the key to history'
      },
      rhythm_catcher: {
        verb: 'catching',
        vn: 'hứng nhận',
        scenario: 'falling fragments of destiny itself'
      },
      mash_clash: {
        verb: 'overpowering',
        vn: 'đè bẹp',
        scenario: 'a gate that bars the path to legend'
      },
      lockpick_dial: {
        verb: 'picking',
        vn: 'mở khóa',
        scenario: 'a vault sealing the secret of an era'
      }
    };

    const action = actionMap[gameKey] || actionMap.dino_runner;
    const isVn = this.userProfileModel.lang === 'vi';

    // Get the player's last choice text for context
    const lastChoice = this.currentChoiceIndex >= 0 && localizedStory.choices[this.currentChoiceIndex]
      ? localizedStory.choices[this.currentChoiceIndex].text
      : '';

    // Build mission title - references character's real achievement + player's choice
    let missionTitle, objectiveHint, winConsequence, loseConsequence;

    if (isVn) {
      missionTitle = `${action.vn.charAt(0).toUpperCase() + action.vn.slice(1)} ${action.scenario} cùng ${targetName}`;
      objectiveHint = `Thành công: ${targetName} ${action.vn} ${action.scenario}, thay đổi dòng chảy của ${targetEvent}. Thất bại: Lịch sử đi theo bản chất, ${userName} chỉ là người quan sát.`;
      winConsequence = `Nhờ ${userName} (${userRole}) ${action.vn} thành công, ${targetName} đã ${action.vn} ${action.scenario} — này chính là chìa khóa dẫn tới ${targetEvent}.`;
      loseConsequence = `Dù ${userName} nỗ lực ${action.vn}, ${targetName} vẫn phải đối mặt với ${targetEvent} một mình. Lịch sử không thay đổi.`;
    } else {
      missionTitle = `${action.verb.charAt(0).toUpperCase() + action.verb.slice(1)} ${action.scenario} with ${targetName}`;
      objectiveHint = `Success: ${targetName} ${action.verb}s ${action.scenario}, altering the course of ${targetEvent}. Failure: History takes its course, ${userName} remains but a witness.`;
      winConsequence = `Thanks to ${userName} (${userRole}) ${action.verb}ing successfully, ${targetName} ${action.verb}d ${action.scenario} — this was the key that led to ${targetEvent}.`;
      loseConsequence = `Despite ${userName}'s efforts ${action.verb}ing, ${targetName} faced ${targetEvent} alone. History remains unchanged.`;
    }

    return {
      missionTitle,
      objectiveHint,
      characterImg: c.img,
      winConsequence,
      loseConsequence,
      gameKey,
      chapterIndex
    };
  }

  applyMiniGameFailureHeartLoss() {
    const hearts = (this.userProfileModel && typeof this.userProfileModel.deductHeart === 'function')
      ? this.userProfileModel.deductHeart()
      : 0;
    const maxHearts = (this.userProfileModel && typeof this.userProfileModel.getMaxHearts === 'function')
      ? this.userProfileModel.getMaxHearts()
      : 3;
    return {
      hearts,
      maxHearts,
      isGameOver: hearts <= 0
    };
  }

  async _triggerBadEnding() {
    const isVi = this.userProfileModel.lang === 'vi';
    const consolationGems = 25;
    if (this.userProfileModel && typeof this.userProfileModel.addGems === 'function') {
      this.userProfileModel.addGems(consolationGems);
      if (typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
        this.userProfileModel.checkAndUnlockBadges('bad_ending');
      }
      try { await this.userProfileModel.syncStateToRemote(); } catch (_) {}
    }
    const text = isVi
      ? `Hết sạch Tim giữa cơn bão định mệnh! Cuộc hành trình cùng ${this.currentCard?.name || 'nhân vật'} khép lại trong tiếc nuối. Phần thưởng an ủi: +${consolationGems} 💎.`
      : `Out of Hearts amid the storm of destiny! The journey with ${this.currentCard?.name || 'the figure'} ends in defeat. Consolation reward: +${consolationGems} 💎.`;
    await this.storyView.typeChapter(
      this.currentStage + 1,
      isVi ? '💔 Kết Thúc Bi Tráng (Bad Ending)' : '💔 Mission Failed (Bad Ending)',
      text
    );
    this.cardView.toast(isVi ? `💔 Bad Ending · +${consolationGems} 💎 an ủi` : `💔 Bad Ending · +${consolationGems} 💎 consolation`);
    this.storyView.showAfterStoryActions();
    this.isStoryBusy = false;
    if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();
  }

  async _playMiniGame(gameKey, presetCtx = null) {
    const localized = this.currentStory[this.userProfileModel.lang] || this.currentStory.en;
    const generated = this._generateMiniGameContext(gameKey, this.currentChapter, localized);
    const ctx = presetCtx ? {
      ...generated,
      missionTitle: presetCtx.missionTitle || generated.missionTitle,
      objectiveHint: presetCtx.objectiveHint || generated.objectiveHint,
      winConsequence: presetCtx.winConsequence || generated.winConsequence,
      loseConsequence: presetCtx.loseConsequence || generated.loseConsequence
    } : generated;

    const hearts = typeof this.userProfileModel.getHearts === 'function' ? this.userProfileModel.getHearts() : 3;
    const maxHearts = typeof this.userProfileModel.getMaxHearts === 'function' ? this.userProfileModel.getMaxHearts() : 3;

    return new Promise(resolve => {
      this.miniGameView.start(gameKey, {
        missionTitle: ctx.missionTitle,
        objectiveHint: ctx.objectiveHint,
        characterImg: ctx.characterImg,
        winConsequence: ctx.winConsequence,
        loseConsequence: ctx.loseConsequence,
        hearts,
        maxHearts,
        onComplete: (result) => {
          // Attach consequence text to result for narrative bridge
          result.winConsequence = ctx.winConsequence;
          result.loseConsequence = ctx.loseConsequence;
          result.missionTitle = ctx.missionTitle;
          resolve(result);
        },
        onSkip: () => resolve({ success: false, score: 0, perfect: false, skipped: true })
      });
    });
  }

  async _showChoices(localizedStory) {
    const t = k => this.userProfileModel.t(k);

    // Render Butterfly Effect choices with corner avatars
    this.storyView.renderChoices(
      localizedStory.choices,
      i => this.handleChoiceSelection(i),
      -1,
      this.currentCard
    );
    this.isStoryBusy = false;
  }

  async handleChoiceSelection(choiceIndex) {
    if (this.currentChoiceIndex >= 0 || !this.currentStory) return;
    this.currentChoiceIndex = choiceIndex;
    this.currentStage = this.totalChapters + 1; // final stage

    const t = k => this.userProfileModel.t(k);
    const L = this.userProfileModel.lang;
    const localizedStory = this.currentStory[L] || this.currentStory.en;
    const chosen = localizedStory.choices[choiceIndex];

    this.storyView.renderChoices(localizedStory.choices, null, choiceIndex, this.currentCard);
    this.audioView.chime();

    // Type Chapter 3 (the chosen path's outcome)
    await this.storyView.typeChapter(this.currentStage, t('ch3'), chosen.ch3);

    // Reveal Cursed Item
    this.storyView.showCursedItem(chosen.item, t('itemGot'));

    // Create entry and add to inventory
    const entry = this.createEntryFromCurrentStory();
    this.inventoryModel.addItem(entry);
    this.cardView.updateInventoryBadge(this.inventoryModel.getCount());

    // Calculate gem reward based on mini-game performance + rarity
    const tier = this.currentCard.tier || 'common';
    const perfectCount = this.chapterResults.filter(r => r.perfect).length;
    const totalMiniGames = this.chapterResults.length;
    const allPerfect = totalMiniGames > 0 && perfectCount === totalMiniGames;
    const anyPerfect = perfectCount > 0;

    // Determine reward tier
    let gemReward = 0;
    let rewardType = 'base';
    if (allPerfect && totalMiniGames > 0) {
      gemReward = this._getGemReward(tier, true);
      rewardType = 'perfect';
    } else if (anyPerfect) {
      gemReward = this._getGemReward(tier, false) + 50; // partial bonus
      rewardType = 'partial';
    } else if (totalMiniGames > 0) {
      // Base completion reward (smaller)
      const baseRewards = { common: 25, mid: 50, rare: 75, myth: 100, mythic: 100 };
      gemReward = baseRewards[(tier || 'common').toLowerCase()] || 25;
      rewardType = 'completion';
    }

    // Phase B: Award +1 SP for completing any story quest & track Daily/Weekly Quests
    let awardedSP = false;
    if (this.userProfileModel && typeof this.userProfileModel.addSP === 'function') {
      this.userProfileModel.addSP(1, false);
      awardedSP = true;
    }
    if (this.userProfileModel && typeof this.userProfileModel.trackQuestEvent === 'function') {
      this.userProfileModel.trackQuestEvent('story', 1);
    }
    if (this.userProfileModel && typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
      this.userProfileModel.checkAndUnlockBadges('story_complete');
    }

    if (gemReward > 0) {
      this.userProfileModel.addGems(gemReward);
      this.cardView.toast(`${t('gemReward') || 'Gem reward'}: +${gemReward} 💎 (${rewardType})${awardedSP ? ' · +1 SP ⭐' : ''}`);
      this.audioView.win(rewardType === 'perfect' ? 'rare' : 'mid');
    } else {
      if (awardedSP) {
        this.cardView.toast(L === 'vi' ? '⭐ Hoàn thành cốt truyện! +1 SP' : '⭐ Story completed! +1 SP');
      }
      this.audioView.win('mid');
    }

    // Immediate sync to Neon DB via POST /api/sync-state (persists Gems + SP + Quests)
    try {
      await this.userProfileModel.syncStateToRemote();
    } catch (e) {
      console.warn('[StoryController] Story completion sync failed:', e);
    }
    if (typeof this.onPhaseBUiUpdate === 'function') this.onPhaseBUiUpdate();

    // Show after-story buttons
    this.storyView.showAfterStoryActions();

    // Trigger celebration effects
    this.cardView.confetti(70, ['#ffd700', '#fff', '#ff007f']);
    this.cardView.toast(t('saved'));
  }

  createEntryFromCurrentStory() {
    const c = this.currentCard;
    const choiceIdx = this.currentChoiceIndex;
    const st = {};

    for (const lang of ['en', 'vi']) {
      const s = this.currentStory[lang] || this.currentStory.en;
      const ch = s.choices[choiceIdx];
      st[lang] = {
        headline: s.headline,
        intro: s.intro || '',
        ch1: s.ch1,
        ch2: s.ch2,
        ch3: ch.ch3,
        choice: ch.text,
        itemName: ch.item.name,
        itemDesc: ch.item.desc || '',
        chapterResults: this.chapterResults.map(r => ({
          success: r.success,
          perfect: r.perfect,
          score: r.score
        }))
      };
    }

    const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

    return {
      id: Date.now().toString(36) + rnd(100, 999),
      ts: Date.now(),
      card: {
        name: c.name,
        birth: c.birth,
        death: c.death,
        countryId: c.countryId,
        desc: c.desc,
        summary: (c.summary || '').slice(0, 420),
        img: c.customImage || c.img,
        customImage: c.customImage || null,
        customAudio: c.customAudio || null,
        customIntro: c.customIntro || null,
        goalObjective: c.goalObjective || null,
        miniGames: Array.isArray(c.miniGames) ? [...c.miniGames] : [],
        isSecretRecipe: Boolean(c.isSecretRecipe),
        isLimitCard: Boolean(c.isLimitCard),
        rarity: c.rarity || null,
        url: c.url,
        urlVi: c.urlVi,
        tier: c.tier || 'common',
        score: c.score || 50,
        source: c.source
      },
      st,
      absurd: this.lastInput ? this.lastInput.absurd : 50
    };
  }

  getCurrentEntry() {
    if (this.currentChoiceIndex < 0 || !this.currentStory) return null;
    const items = this.inventoryModel.getItems();
    if (items.length && items[0].card.name === this.currentCard.name) {
      return items[0];
    }
    return this.createEntryFromCurrentStory();
  }

  handleOpenExport(kind) {
    const entry = this.getCurrentEntry();
    if (entry) {
      this.cardView.openExportModal(entry, kind, this.userProfileModel);
    }
  }

  async handleCopyCurrentStory() {
    const entry = this.getCurrentEntry();
    if (!entry) return;
    const text = this.inventoryModel.formatEntryText(
      entry,
      this.userProfileModel.lang,
      this.userProfileModel.t('present')
    );
    const ok = await this.inventoryModel.copyText(text);
    this.cardView.toast(ok ? this.userProfileModel.t('copied') : this.userProfileModel.t('copyFail'));
  }

  reRenderStoryOnLanguageChange() {
    if (!this.currentStory) return;
    const t = k => this.userProfileModel.t(k);
    const L = this.userProfileModel.lang;
    const localizedStory = this.currentStory[L] || this.currentStory.en;

    this.storyView.resetStoryView();
    this.storyView.renderDialogueHeader(this.userProfileModel, this.currentCard);

    // Re-render intro
    if (localizedStory.intro) {
      this.storyView.renderIntro(localizedStory.intro, this.currentCard);
    }

    for (let n = 1; n <= Math.min(this.currentStage, this.totalChapters); n++) {
      const chObj = Array.isArray(localizedStory.chapters) ? localizedStory.chapters[n - 1] : null;
      const p = this.storyView.getChapterParagraph(n, (chObj && chObj.title) || t('ch' + n) || `Chapter ${n}`);
      let text = '';
      if (chObj && chObj.text) text = chObj.text;
      else if (n === 1) text = localizedStory.ch1;
      else if (n === 2) text = localizedStory.ch2;
      else text = this._generateContinuationChapter(localizedStory, n);
      p.textContent = text;
    }

    if (this.currentChoiceIndex >= 0 && localizedStory.choices[this.currentChoiceIndex]) {
      const pEnd = this.storyView.getChapterParagraph(this.totalChapters + 1, t('ch3'));
      pEnd.textContent = localizedStory.choices[this.currentChoiceIndex].ch3 || '';
    }

    if (this.currentStage >= this.totalChapters && this.currentChoiceIndex < 0) {
      this.storyView.renderChoices(
        localizedStory.choices,
        i => this.handleChoiceSelection(i),
        -1,
        this.currentCard
      );
    } else if (this.currentChoiceIndex >= 0 && localizedStory.choices[this.currentChoiceIndex]) {
      this.storyView.renderChoices(
        localizedStory.choices,
        null,
        this.currentChoiceIndex,
        this.currentCard
      );
      this.storyView.showCursedItem(
        localizedStory.choices[this.currentChoiceIndex].item,
        t('itemGot')
      );
      this.storyView.showAfterStoryActions();
    }

    this.storyView.setModeBadge(this.currentMode, t('modeOff'), t('modeLLM'));
  }
}

export default StoryController;