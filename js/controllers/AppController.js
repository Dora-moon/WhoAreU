/**
 * @file AppController.js
 * @description Master Controller orchestrating user flows, state changes,
 * theme & language switches, global settings, modal dialogs, and easter eggs.
 */

import { UserProfileModel, COUNTRIES } from '../models/UserProfileModel.js';
import { WikipediaModel } from '../models/WikipediaModel.js';
import { GachaModel, DEFAULT_RARITY_WEIGHTS, PITY_MAX, TIERS } from '../models/GachaModel.js';
import { StoryModel, DEF_MODELS } from '../models/StoryModel.js';
import { InventoryModel } from '../models/InventoryModel.js';
import { SECRET_RECIPES } from '../data/SecretRecipes.js';

import { ProfileView } from '../views/ProfileView.js';
import { RouletteView } from '../views/RouletteView.js';
import { StoryView } from '../views/StoryView.js';
import { CardView } from '../views/CardView.js';
import { AudioView } from '../views/AudioView.js';
import { SettingsView } from '../views/SettingsView.js';
import { MiniGameView } from '../views/MiniGameView.js';
import { BgmPlayerView } from '../views/BgmPlayerView.js';
import { PhaseBView } from '../views/PhaseBView.js';
import { CompanionBotModel } from '../models/CompanionBotModel.js';
import { ClashModel } from '../models/ClashModel.js';
import { CompanionBotView } from '../views/CompanionBotView.js';
import { GachaUpgradeModel } from '../models/GachaUpgradeModel.js';
import { UpgradeView } from '../views/UpgradeView.js';

import { GachaController } from './GachaController.js';
import { StoryController } from './StoryController.js';

export const KONAMI_CODE = [
  'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
  'b', 'a'
];

export class AppController {
  constructor() {
    this.$ = s => document.querySelector(s);
    this.$$ = s => [...document.querySelectorAll(s)];

    // Initialize Models
    this.userProfileModel = new UserProfileModel();
    this.wikipediaModel = new WikipediaModel();
    this.wikipediaModel.userProfileModel = this.userProfileModel;
    this.gachaModel = new GachaModel();
    this.storyModel = new StoryModel();
    this.inventoryModel = new InventoryModel();
    this.inventoryModel.userProfileModel = this.userProfileModel;
    this.userProfileModel.inventoryModel = this.inventoryModel;
    this.userProfileModel.gachaModel = this.gachaModel;
    this.userProfileModel.storyModel = this.storyModel;
    this.gachaModel.userProfileModel = this.userProfileModel;
    this.companionBotModel = new CompanionBotModel({
      userProfileModel: this.userProfileModel,
      storyModel: this.storyModel
    });
    this.userProfileModel.companionBotModel = this.companionBotModel;
    this.clashModel = new ClashModel({
      storyModel: this.storyModel,
      userProfileModel: this.userProfileModel
    });
    this.upgradeModel = new GachaUpgradeModel();
    this.userProfileModel.upgradeModel = this.upgradeModel;

    // Admin Control Panel UI state
    this._adminActiveTab = 'pool';
    this._adminPoolFilter = 'all';
    this._adminPoolSearch = '';
    this._adminControlsBound = false;

    // Easter egg state
    this.logoTaps = 0;
    this.logoTapTimer = null;
    this.konamiIndex = 0;

    // Active export state
    this.currentExport = { entry: null, kind: 'paper' };

    this.viewsInitialized = false;

    // Safety initialization if DOM is already loaded
    if (typeof document !== 'undefined' && document.readyState !== 'loading') {
      this.initViewsAndControllers();
    }
  }

  initViewsAndControllers() {
    if (this.viewsInitialized) return;
    this.viewsInitialized = true;

    // Initialize Views
    this.profileView = new ProfileView();
    this.rouletteView = new RouletteView();
    this.storyView = new StoryView();
    this.cardView = new CardView();
    this.cardView.inventoryModel = this.inventoryModel;
    this.audioView = new AudioView();
    this.miniGameView = new MiniGameView();
    this.bgmPlayerView = new BgmPlayerView({
      userProfileModel: this.userProfileModel,
      cardView: this.cardView
    });
    this.settingsView = new SettingsView({
      storyModel: this.storyModel,
      audioView: this.audioView,
      cardView: this.cardView,
      userProfileModel: this.userProfileModel,
      bgmPlayerView: this.bgmPlayerView,
      companionBotModel: this.companionBotModel
    });
    this.companionBotView = new CompanionBotView({
      botModel: this.companionBotModel,
      userProfileModel: this.userProfileModel,
      cardView: this.cardView,
      audioView: this.audioView,
      inventoryModel: this.inventoryModel,
      gachaController: null
    });
    this.userProfileModel.audioView = this.audioView;

    this.activeTab = 'gacha';

    // Initialize Sub-Controllers
    this.storyController = new StoryController({
      userProfileModel: this.userProfileModel,
      storyModel: this.storyModel,
      inventoryModel: this.inventoryModel,
      storyView: this.storyView,
      cardView: this.cardView,
      audioView: this.audioView,
      miniGameView: this.miniGameView,
      settingsView: this.settingsView
    });

    this.gachaController = new GachaController({
      userProfileModel: this.userProfileModel,
      wikipediaModel: this.wikipediaModel,
      gachaModel: this.gachaModel,
      rouletteView: this.rouletteView,
      cardView: this.cardView,
      audioView: this.audioView,
      storyController: this.storyController
    });
    this.storyController.companionBotModel = this.companionBotModel;
    this.storyController.companionBotView = this.companionBotView;
    this.gachaController.inventoryModel = this.inventoryModel;
    this.gachaController.companionBotView = this.companionBotView;
    if (this.companionBotView) {
      this.companionBotView.gachaController = this.gachaController;
    }

    this.phaseBView = new PhaseBView({
      userProfileModel: this.userProfileModel,
      inventoryModel: this.inventoryModel,
      storyModel: this.storyModel,
      cardView: this.cardView,
      audioView: this.audioView,
      companionBotModel: this.companionBotModel,
      clashModel: this.clashModel,
      settingsView: this.settingsView,
      storyView: this.storyView
    });
    this.phaseBView.companionBotView = this.companionBotView;
    this.phaseBView.upgradeModel = this.upgradeModel;
    this.phaseBView.onOpenUpgrade = () => {
      if (this.upgradeView) this.upgradeView.open();
    };
    this.phaseBView.onUpgradeChanged = () => this._refreshUpgradeUi();
    this.phaseBView.onNavigateTab = tab => this.switchTab(tab);
    this.phaseBView.onRenderInventory = () => {
      this.cardView.renderInventoryGrid(
        this.inventoryModel,
        this.userProfileModel,
        entry => this.openInventoryDetail(entry)
      );
    };
    this.phaseBView.onRenderHistory = container => this.renderProfileGachaStats(container);
    this.settingsView.onNavigateTab = tab => this.switchTab(tab);
    this.settingsView.onOpenProfile = () => {
      this.renderProfileGachaStats();
      this.profileView.openProfileModal();
    };
    this.settingsView.onResetBotPos = () => {
      if (this.companionBotView && typeof this.companionBotView.resetPosition === 'function') {
        this.companionBotView.resetPosition();
      }
    };
    this.gachaController.onOpenShop = () => this.switchTab('shop');
    this.gachaController.onPhaseBUiUpdate = () => this.phaseBView.refreshAllBadges();
    this.storyController.onPhaseBUiUpdate = () => this.phaseBView.refreshAllBadges();

    this.upgradeView = new UpgradeView({
      userProfileModel: this.userProfileModel,
      upgradeModel: this.upgradeModel,
      inventoryModel: this.inventoryModel,
      gachaController: this.gachaController,
      cardView: this.cardView,
      audioView: this.audioView,
      onUpgradeChanged: () => this._refreshUpgradeUi(),
      onOpenForge: () => {
        this.switchTab('shop');
        if (this.phaseBView) this.phaseBView.switchShopTab('market');
      }
    });
  }

  _refreshUpgradeUi() {
    if (this.upgradeView) this.upgradeView.updateTriggerButton();
    if (this.profileView && typeof this.profileView.applyLevelLocks === 'function') {
      this.profileView.applyLevelLocks(
        this.upgradeModel,
        Boolean(this.userProfileModel && this.userProfileModel.serverIsAdmin),
        this.userProfileModel ? this.userProfileModel.lang : 'vi'
      );
    }
    if (this.phaseBView) {
      this.phaseBView.refreshAllBadges();
      if (this.activeTab === 'archive' && this.phaseBView._activeArchiveTab === 'items') {
        this.phaseBView.renderInventoryItems();
      }
      if (this.activeTab === 'shop' && this.phaseBView._activeShopTab === 'market') {
        this.phaseBView.renderMarketForge();
      }
    }
    if (this.cardView) this.cardView.updateGemsBadge(this.userProfileModel.getGems());
  }

  bootstrap() {
    const run = () => {
      const safeRun = (label, fn) => {
        try {
          fn();
        } catch (err) {
          console.error(`[Init Error] ${label}:`, err);
        }
      };

      safeRun('initViewsAndControllers', () => this.initViewsAndControllers());
      safeRun('initProfile', () => this.initProfile());
      safeRun('initGlobalControls', () => this.initGlobalControls());
      safeRun('initSettingsModal', () => this.initSettingsModal());
      safeRun('initMuseumModal', () => this.initMuseumModal());
      safeRun('initExportModal', () => this.initExportModal());
      safeRun('initEasterEggs', () => this.initEasterEggs());
      safeRun('bgmPlayerView', () => { if (this.bgmPlayerView) this.bgmPlayerView.init(); });
      safeRun('phaseBView', () => { if (this.phaseBView) this.phaseBView.init(); });
      safeRun('companionBotView', () => { if (this.companionBotView) this.companionBotView.init(); });
      safeRun('upgradeView', () => { if (this.upgradeView) this.upgradeView.init(); });
      safeRun('initSpaNavigation', () => this.initSpaNavigation());
      safeRun('initHubMenuAndAccordions', () => this.initHubMenuAndAccordions());
      safeRun('initGiftCodeModal', () => this.initGiftCodeModal());
      safeRun('lowFx', () => {
        if (typeof document !== 'undefined' && document.body && this.userProfileModel.isLowFx()) {
          document.body.classList.add('low-fx');
        }
      });

      safeRun('applyTheme', () => this.applyTheme());
      safeRun('applyLanguage', () => this.applyLanguage());
      safeRun('initialSpaTab', () => this.switchTab('gacha'));

      safeRun('badgesAndStatus', () => {
        this.cardView.updateGemsBadge(this.userProfileModel.getGems());
        this.cardView.updateInventoryBadge(this.inventoryModel.getCount());
        this.rouletteView.setStatus(this.userProfileModel.t('st_idle'), false);
        this._refreshUpgradeUi();
      });

      // Listen for Admin Mode unlock event
      if (typeof window !== 'undefined') {
        window.addEventListener('whoareu:admin-unlocked', () => {
          this.updateAdminBadge();
        });
        window.addEventListener('way:avatar-changed', e => {
          this.updateTopbarAvatar(e && e.detail ? e.detail.avatarUrl : this.userProfileModel.getAvatarUrl());
        });
      }

      // Register gem change listener
      this.userProfileModel.onGemsChange(gems => {
        this.cardView.updateGemsBadge(gems);
      });

      // Hook up gem counter button:
      // - Admin Mode: dev shortcut sets gems to 999,999,999 and syncs to Neon DB.
      // - Regular user: NO free gems! Informational balance toast only.
      if (this.cardView.btnGems) {
        this.cardView.btnGems.onclick = () => {
          if (this.userProfileModel.isAdmin) {
            this.userProfileModel.setGems(999999999);
            this.cardView.toast('🛠️ ADMIN: Gems set to 999,999,999');
            this.audioView.chime();
          } else {
            const formatted = this.userProfileModel.getGems().toLocaleString('en-US');
            this.cardView.toast(this.userProfileModel.t('gemBalanceInfo', { gems: formatted }));
          }
        };
      }

      // Initial admin badge & topbar avatar check
      this.updateAdminBadge();
      this.updateTopbarAvatar(this.userProfileModel.getAvatarUrl());

      // Background remote sync hydration from Vercel Postgres
      this.syncFromRemote();
    };

    if (typeof document !== 'undefined' && document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => run());
    } else {
      run();
    }
  }

  async syncFromRemote() {
    try {
      await this.userProfileModel.syncFromRemote(
        this.inventoryModel,
        this.gachaModel
      );

      this.applyTheme();
      this.applyLanguage();
      if (this.settingsView && typeof this.settingsView.syncFormFromModel === 'function') {
        this.settingsView.syncFormFromModel();
      }
      if (this.$('#btnSound') && this.audioView) {
        this.$('#btnSound').textContent = this.audioView.on ? '🔊' : '🔇';
      }
      this.cardView.updateGemsBadge(this.userProfileModel.getGems());
      this.cardView.updateInventoryBadge(this.inventoryModel.getCount());
      this.updateTopbarAvatar(this.userProfileModel.getAvatarUrl());
      if (this.profileView && typeof this.profileView.updateAvatarPreview === 'function') {
        this.profileView.updateAvatarPreview(this.userProfileModel.getAvatarUrl());
      }
      if (this.gachaController) {
        this.gachaController.renderInitialPity();
      }
      if (this.phaseBView) {
        this.phaseBView.refreshAllBadges();
      }
      this._refreshUpgradeUi();

      if (this.cardView.invDlg && this.cardView.invDlg.open) {
        this.cardView.renderInventoryGrid(
          this.inventoryModel,
          this.userProfileModel,
          entry => this.openInventoryDetail(entry)
        );
      }
    } catch (e) {
      console.warn('[AppController] Background remote hydration error:', e);
    }
  }

  initProfile() {
    this.profileView.syncFormValues(this.userProfileModel.fields, this.userProfileModel);
    this.profileView.renderSelects(this.userProfileModel, COUNTRIES);
    this.profileView.renderPresets(hex => {
      this.userProfileModel.setField('skin', hex);
      this.profileView.inputs.skin.value = hex;
      this.profileView.updateSkinDisplay(hex, this.userProfileModel);
    });
    this.profileView.updateSkinDisplay(this.userProfileModel.fields.skin, this.userProfileModel);
    this.profileView.updateYearDisplay(this.userProfileModel.fields.year, this.userProfileModel);
    this.profileView.updateAbsurdDisplay(this.userProfileModel.fields.absurd, this.userProfileModel);
    this.profileView.updateLocks(this.userProfileModel.locks, this.userProfileModel);
    this.profileView.updateUserIdDisplay(this.userProfileModel.getUserId());
    if (typeof this.profileView.bindAvatarUpload === 'function') {
      this.profileView.bindAvatarUpload(this.userProfileModel, msg => {
        if (this.cardView) this.cardView.toast(msg);
      });
    }

    // Bind Custom User ID switch/load inside #profileDlg
    this.profileView.bindSwitchUserId(async rawId => {
      const btn = this.profileView.btnSwitchUserId;
      if (btn) btn.disabled = true;
      this.profileView.updateUserIdDisplay(rawId, '⏳ Loading account state...');
      try {
        const res = await this.userProfileModel.switchUserId(
          rawId,
          this.inventoryModel,
          this.gachaModel
        );
        if (!res.success) {
          this.profileView.updateUserIdDisplay(this.userProfileModel.getUserId(), `⚠️ ${res.error}`);
          this.cardView.toast(`⚠️ ${res.error}`);
          return;
        }
        this.profileView.syncFormValues(this.userProfileModel.fields, this.userProfileModel);
        this.applyTheme();
        this.applyLanguage();
        if (this.settingsView && typeof this.settingsView.syncFormFromModel === 'function') {
          this.settingsView.syncFormFromModel();
        }
        if (this.$('#btnSound') && this.audioView) {
          this.$('#btnSound').textContent = this.audioView.on ? '🔊' : '🔇';
        }
        const statusMsg = res.isNewUser
          ? `✅ Created new account: ${res.userId}`
          : `✅ Loaded existing account: ${res.userId}`;
        this.profileView.updateUserIdDisplay(res.userId, statusMsg);
        this.cardView.updateGemsBadge(this.userProfileModel.getGems());
        this.cardView.updateInventoryBadge(this.inventoryModel.getCount());
        if (this.gachaController) this.gachaController.renderInitialPity();
        this.userProfileModel.checkAdminTrigger();
        this.updateAdminBadge();
        this.cardView.toast(
          res.isNewUser
            ? `Created new account: ${res.userId}`
            : `Loaded existing account: ${res.userId}`
        );
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    // Check the admin trigger on initial load — the user may already have
    // saved the trigger profile in localStorage.
    this.userProfileModel.checkAdminTrigger();
    this.updateAdminBadge();

    // Bind field updates
    this.profileView.bindInputEvents((key, val) => {
      this.userProfileModel.setField(key, val);
      if (key === 'absurd') {
        this.profileView.updateAbsurdDisplay(val, this.userProfileModel);
      }
    }, this.userProfileModel, this.wikipediaModel);

    // Trigger initial reactive prefetch
    if (this.wikipediaModel && typeof this.wikipediaModel.schedulePrefetch === 'function') {
      const inputs = this.userProfileModel.getInputs();
      this.wikipediaModel.schedulePrefetch(inputs, {
        onStatus: (msg, isBusy) => {
          console.log('[AppController] Initial prefetch status:', msg, isBusy);
        }
      });
    }

    // Bind dice rolls
    this.profileView.bindRollEvents(
      rollFieldKey => {
        this.userProfileModel.rollField(rollFieldKey);
        this.profileView.syncFormValues(this.userProfileModel.fields, this.userProfileModel);
        this.profileView.updateAbsurdDisplay(this.userProfileModel.fields.absurd, this.userProfileModel);
      },
      () => {
        const name = this.userProfileModel.getRandomName();
        this.userProfileModel.setField('uName', name);
        this.profileView.inputs.uName.value = name;
        this.profileView.updateHeaderProfile(name);
      },
      () => {
        const hobby = this.userProfileModel.getRandomHobby();
        this.userProfileModel.setField('uHobby', hobby);
        this.profileView.inputs.uHobby.value = hobby;
      }
    );

    // Bind locks
    this.profileView.bindLockEvents(
      lockKey => {
        this.userProfileModel.toggleLock(lockKey);
        this.profileView.updateLocks(this.userProfileModel.locks, this.userProfileModel);
      },
      () => {
        this.userProfileModel.unlockAll();
        this.profileView.updateLocks(this.userProfileModel.locks, this.userProfileModel);
      }
    );

    // Bind Random All
    this.profileView.bindRandomAll(() => {
      this.audioView.init();
      this.userProfileModel.randomizeAllUnlocked();
      this.profileView.syncFormValues(this.userProfileModel.fields, this.userProfileModel);
      this.profileView.updateAbsurdDisplay(this.userProfileModel.fields.absurd, this.userProfileModel);
      this.audioView.tick(0.5);
    });
  }

  initHubMenuAndAccordions() {
    const btnHub = this.$('#btnHubMenu');
    const popover = this.$('#hubMenuPopover');
    const closeHub = () => {
      if (popover) popover.hidden = true;
      if (btnHub) btnHub.setAttribute('aria-expanded', 'false');
    };
    this._closeHubPopover = closeHub;

    if (btnHub && popover) {
      btnHub.onclick = e => {
        e.stopPropagation();
        const nextOpen = popover.hidden;
        popover.hidden = !nextOpen;
        btnHub.setAttribute('aria-expanded', String(nextOpen));
      };
      popover.addEventListener('click', e => {
        if (e.target.closest('.hub-tile')) closeHub();
      });
      document.addEventListener('click', e => {
        if (!popover.hidden && !popover.contains(e.target) && e.target !== btnHub && !btnHub.contains(e.target)) {
          closeHub();
        }
      });
    }

    // External topbar Quests / 7-Day Check-In button (right AFTER Clash)
    const btnTopQuests = this.$('#btnQuests');
    if (btnTopQuests) {
      btnTopQuests.onclick = () => {
        closeHub();
        if (this.phaseBView) {
          this.phaseBView._activeQuestTab = 'checkin';
          this.phaseBView.openQuests();
        }
      };
    }

    // 5 crisp Hamburger Popover entries:
    // 1. Inventory (Kho đồ) -> #archiveView (Cards / Items)
    const btnInventory = this.$('#btnHubInventory');
    if (btnInventory) {
      btnInventory.onclick = () => {
        closeHub();
        this.switchTab('archive');
        if (this.phaseBView) this.phaseBView.switchArchiveTab('cards');
      };
    }

    // 2. Thành tựu (Achievements) -> #achievementsView (Codex / Badges)
    const btnAchievements = this.$('#btnHubAchievements');
    if (btnAchievements) {
      btnAchievements.onclick = () => {
        closeHub();
        this.switchTab('achievements');
        if (this.phaseBView) this.phaseBView.switchAchievementsTab('codex');
      };
    }

    // 3. Skill Tree -> #skillTreeDlg
    const btnSkillTree = this.$('#btnHubSkillTree');
    if (btnSkillTree) {
      btnSkillTree.onclick = () => {
        closeHub();
        if (this.phaseBView) this.phaseBView.openSkillTree();
      };
    }

    // 4. Gift Code -> #giftCodeDlg
    const btnGiftCode = this.$('#btnHubGiftCode');
    if (btnGiftCode) {
      btnGiftCode.onclick = () => {
        closeHub();
        this.openGiftCodeModal();
      };
    }

    // 5. Lịch sử Gacha -> #historyView
    const btnHistory = this.$('#btnHubHistory');
    if (btnHistory) {
      btnHistory.onclick = () => {
        closeHub();
        this.switchTab('history');
      };
    }

    // Refresh personal Gacha History & Stats whenever Profile opens
    const btnProfile = this.$('#btnProfile');
    if (btnProfile) {
      btnProfile.addEventListener('click', () => this.renderProfileGachaStats());
    }

    // Keep Filter Accordion summary pills in sync
    const updateAccordionSummaries = () => {
      const f = this.userProfileModel.fields;
      const sumId = this.$('#sumIdentity');
      if (sumId) sumId.textContent = `${f.tGender || 'any'} · ${f.ethnicity || 'any'} · ${f.religion || 'any'}`;
      const sumEs = this.$('#sumEraSkin');
      if (sumEs) sumEs.textContent = `${f.eraYear || f.year || 1900}+ · ${f.skin || '#c68642'}`;
      const sumV = this.$('#sumVibe');
      if (sumV) sumV.textContent = `${f.trait ? f.trait.slice(0, 12) + ' · ' : ''}${f.absurd ?? 50}%`;
    };
    updateAccordionSummaries();
    const rightCol = this.$('#pTarget');
    if (rightCol) {
      rightCol.addEventListener('change', updateAccordionSummaries);
      rightCol.addEventListener('input', updateAccordionSummaries);
    }
  }

  initSpaNavigation() {
    this.$$('[data-spa-tab]').forEach(btn => {
      btn.onclick = () => {
        this.switchTab(btn.dataset.spaTab);
      };
    });
    const logo = this.$('#logo');
    if (logo) {
      logo.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.switchTab('gacha');
        }
      });
    }
  }

  initGiftCodeModal() {
    const form = this.$('#giftCodeForm');
    const input = this.$('#giftCodeInput');
    const feedback = this.$('#giftCodeFeedback');
    if (!form || !input) return;

    form.onsubmit = e => {
      e.preventDefault();
      const raw = input.value.trim();
      const res = this.userProfileModel.redeemGiftCode(raw);

      if (feedback) {
        feedback.hidden = false;
        feedback.textContent = res.message;
        feedback.classList.toggle('is-success', Boolean(res.success));
        feedback.classList.toggle('is-error', !res.success);
      }

      if (res.success) {
        input.value = '';
        this.audioView.chime();
        this.cardView.confetti(90, ['#ffd700', '#38bdf8', '#4ade80', '#ffffff']);
        this.cardView.toast(res.message);
        this.cardView.updateGemsBadge(this.userProfileModel.getGems());
        if (this.phaseBView) {
          this.phaseBView.refreshAllBadges();
          if (this.activeTab === 'archive') {
            this.phaseBView.switchArchiveTab(this.phaseBView._activeArchiveTab || 'cards');
          }
        }
        // Trigger cinematic video overlay strictly on successful TRUONGCON redemption
        if (String(res.code || '').trim().toUpperCase() === 'TRUONGCON') {
          const dlg = this.$('#giftCodeDlg');
          if (dlg && dlg.open) {
            try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
          }
          this.openGiftcodeVideoOverlay({
            src: 'js/data/assets/giftcodes/truongcon/cinematic.mp4',
            poster: 'js/data/assets/giftcodes/truongcon/poster.webp',
            title: '🎬 TRUONGCON — Cinematic Reward'
          });
        }
      } else {
        this.cardView.toast(`⚠️ ${res.message}`);
      }
    };
  }

  openGiftCodeModal() {
    const dlg = this.$('#giftCodeDlg');
    const feedback = this.$('#giftCodeFeedback');
    const input = this.$('#giftCodeInput');
    if (feedback) {
      feedback.hidden = true;
      feedback.textContent = '';
      feedback.classList.remove('is-success', 'is-error');
    }
    if (input) input.value = '';
    if (dlg && !dlg.open && typeof dlg.showModal === 'function') {
      dlg.showModal();
      setTimeout(() => { try { input && input.focus(); } catch (_) {} }, 40);
    }
  }

  switchTab(tabName = 'gacha') {
    const validTabs = ['gacha', 'archive', 'achievements', 'history', 'shop', 'clash'];
    const target = validTabs.includes(tabName) ? tabName : 'gacha';
    this.activeTab = target;

    if (typeof this._closeHubPopover === 'function') this._closeHubPopover();

    // Close any open non-persistent dialogs/backdrops so switching tabs is always clean
    if (typeof document !== 'undefined') {
      document.querySelectorAll('dialog[open]').forEach(d => {
        try { d.close(); } catch (_) { d.removeAttribute('open'); }
      });
    }

    // Core SPA rule: ONLY ONE <section class="app-view"> visible at a time
    this.$$('.app-view').forEach(section => {
      const match = section.dataset.tab === target;
      section.hidden = !match;
      section.classList.toggle('is-active', match);
    });

    // Update active topbar button styling (Home / Shop / Clash icons)
    this.$$('[data-spa-tab]').forEach(btn => {
      const match = btn.dataset.spaTab === target;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });

    // Render view-specific dynamic state on activation
    if (target === 'archive' && this.phaseBView) {
      this.phaseBView.switchArchiveTab(this.phaseBView._activeArchiveTab || 'cards');
    } else if (target === 'achievements' && this.phaseBView) {
      this.phaseBView.switchAchievementsTab(this.phaseBView._activeAchTab || 'codex');
    } else if (target === 'history') {
      this.renderProfileGachaStats(this.$('#invHistory'));
    } else if (target === 'shop' && this.phaseBView) {
      this.phaseBView.mountSvgCharacters();
      this.phaseBView.switchShopTab(this.phaseBView._activeShopTab || 'items');
    } else if (target === 'clash' && this.phaseBView) {
      this.phaseBView.mountSvgCharacters();
      this.phaseBView.renderClashMode(this.$('#invClash'));
    }

    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('way:tab-changed', { detail: { tab: target } }));
    }
    return target;
  }

  renderProfileGachaStats(targetEl = null) {
    const box = targetEl || this.$('#profileGachaStats');
    if (!box || !this.userProfileModel || typeof this.userProfileModel.getGachaStats !== 'function') return;
    const st = this.userProfileModel.getGachaStats();
    const isVi = this.userProfileModel.lang === 'vi';
    const topMatch = st.highestMatch ? `${st.highestMatch.name} (${st.highestMatch.score}%)` : '—';

    box.innerHTML = `
      <strong style="font-size:0.88rem">${isVi ? '📊 Lịch sử & Thống kê Gacha' : '📊 Personal Gacha Stats'}</strong>
      <div class="gacha-stats-grid">
        <div class="gacha-stat-pill">🎲 ${isVi ? 'Tổng quay' : 'Total'}: ${st.totalPulls}</div>
        <div class="gacha-stat-pill">★ RARE: ${st.rarePct}% (${st.counts.rare})</div>
        <div class="gacha-stat-pill">👑 MYTHIC: ${st.mythPct}% (${st.counts.myth})</div>
        <div class="gacha-stat-pill">😬 ${isVi ? 'Chuỗi Common dài nhất' : 'Max Common Streak'}: ${st.longestCommonStreak}</div>
      </div>
      <div class="gacha-stat-pill" style="margin-bottom:6px">🏆 ${isVi ? 'Khớp cao nhất' : 'Highest Match'}: ${topMatch}</div>
      <div class="gacha-history-list">
        ${st.history.length
          ? st.history.map(h => `<div class="gacha-history-row"><span>${h.name}</span><span>${h.tier.toUpperCase()} · ${h.score}%</span></div>`).join('')
          : `<div class="muted" style="font-size:0.75rem">${isVi ? 'Chưa có lịch sử quay.' : 'No pulls recorded yet.'}</div>`}
      </div>
    `;
  }

  initGlobalControls() {
    // Theme toggle
    const btnTheme = this.$('#btnTheme');
    if (btnTheme) {
      btnTheme.onclick = () => {
        const nextTheme = this.userProfileModel.theme === 'dark' ? 'light' : 'dark';
        this.userProfileModel.setTheme(nextTheme);
        this.applyTheme();
        this.userProfileModel.scheduleSyncState();
      };
    }

    // Language toggle
    const btnLang = this.$('#btnLang');
    if (btnLang) {
      btnLang.onclick = () => {
        const nextLang = this.userProfileModel.lang === 'en' ? 'vi' : 'en';
        this.userProfileModel.setLanguage(nextLang);
        this.applyLanguage();
        this.userProfileModel.scheduleSyncState();
      };
    }

    // Sound toggle
    const btnSound = this.$('#btnSound');
    if (btnSound) {
      btnSound.textContent = this.audioView.on ? '🔊' : '🔇';
      btnSound.onclick = () => {
        const on = this.audioView.toggleSound();
        btnSound.textContent = on ? '🔊' : '🔇';
        this.userProfileModel.scheduleSyncState();
      };
    }

    // Admin Pool button (only visible in Admin Mode)
    const btnAdminPool = this.$('#btnAdminPool');
    if (btnAdminPool) {
      btnAdminPool.onclick = () => this.openAdminPool();
      btnAdminPool.hidden = !this.userProfileModel.isAdmin;
    }

    // Global Delegated Click Listener for Modal & Drawer Close Buttons
    document.addEventListener('click', e => {
      const closeBtn = e.target.closest('.close-btn, .modal-close, [data-close-modal], [data-close]');
      if (!closeBtn) return;
      e.stopPropagation();

      // 1. If inside a <dialog>, close that dialog
      const dlg = closeBtn.closest('dialog');
      if (dlg && typeof dlg.close === 'function') {
        try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
        return;
      }

      // 2. If inside a drawer or panel like storySec or adminPool
      const panel = closeBtn.closest('#storySec, #adminPoolDlg, .modal, .drawer');
      if (panel) {
        if (typeof panel.close === 'function') {
          try { panel.close(); } catch (_) { panel.removeAttribute('open'); }
        } else {
          panel.hidden = true;
          panel.classList.remove('active', 'open');
        }
        return;
      }

      // 3. Fallback: Close any open dialogs / active modals
      document.querySelectorAll('dialog[open]').forEach(d => {
        try { d.close(); } catch (_) { d.removeAttribute('open'); }
      });
      document.querySelectorAll('.modal.active, .drawer.open').forEach(el => {
        el.classList.remove('active', 'open');
        el.hidden = true;
      });
    });

    // Close on click outside for all native dialogs (backdrop click)
    this.$$('dialog').forEach(dlg => {
      dlg.addEventListener('click', e => {
        if (e.target === dlg) {
          try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
        }
      });
    });

    // Global Escape Key Listener to hide popover or any active modal/drawer
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const gcOverlay = document.getElementById('giftcodeVideoOverlay');
        if (gcOverlay && !gcOverlay.hidden) {
          this.closeGiftcodeVideoOverlay();
          return;
        }

        const popover = document.getElementById('hubMenuPopover');
        if (popover && !popover.hidden) {
          if (typeof this._closeHubPopover === 'function') this._closeHubPopover();
          else popover.hidden = true;
          return;
        }

        // Close any open native dialogs first (including confirm dialogs)
        const openDlgs = document.querySelectorAll('dialog[open]');
        if (openDlgs.length > 0) {
          openDlgs.forEach(dlg => {
            try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
          });
          return;
        }

        // If Story overlay is open, prompt confirmation when story is active
        const storySec = document.getElementById('storySec');
        if (storySec && !storySec.hidden) {
          if (this.storyController && typeof this.storyController.requestCloseStory === 'function') {
            this.storyController.requestCloseStory();
          } else {
            storySec.hidden = true;
          }
          return;
        }

        // Close any drawers or modals (do NOT set hidden=true on native <dialog> elements)
        document.querySelectorAll('.modal.active, .drawer.open').forEach(el => {
          el.classList.remove('active', 'open');
          el.hidden = true;
        });
      }
    });

    // Wire up Story close button specifically to open confirmation prompt if story active
    const btnCloseStory = this.$('#btnCloseStory');
    if (btnCloseStory) {
      btnCloseStory.onclick = e => {
        e.stopPropagation();
        if (this.storyController && typeof this.storyController.requestCloseStory === 'function') {
          this.storyController.requestCloseStory();
        } else {
          const storySec = document.getElementById('storySec');
          if (storySec) storySec.hidden = true;
        }
      };
    }
  }

  _escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  _getAdminPoolCards() {
    if (this.gachaController && Array.isArray(this.gachaController.lastPool) && this.gachaController.lastPool.length) {
      return this.gachaController.lastPool;
    }
    if (this.wikipediaModel && Array.isArray(this.wikipediaModel._prefetchPool) && this.wikipediaModel._prefetchPool.length) {
      return this.wikipediaModel._prefetchPool;
    }
    return this.wikipediaModel.offlinePool(500, 2026);
  }

  _switchAdminTab(tabKey) {
    const valid = ['pool', 'rates', 'recipes'];
    this._adminActiveTab = valid.includes(tabKey) ? tabKey : 'pool';
    this.$$('[data-admin-tab]').forEach(btn => {
      const active = btn.dataset.adminTab === this._adminActiveTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    this.$$('[data-admin-panel]').forEach(panel => {
      const active = panel.dataset.adminPanel === this._adminActiveTab;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  }

  _bindAdminPanelControls() {
    if (this._adminControlsBound) return;
    this._adminControlsBound = true;

    // Tab buttons
    this.$$('[data-admin-tab]').forEach(btn => {
      btn.onclick = () => this._switchAdminTab(btn.dataset.adminTab);
    });

    // Tab 1: Search & Filter Chips
    const searchInput = this.$('#adminPoolSearch');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        this._adminPoolSearch = searchInput.value.trim().toLowerCase();
        this._renderAdminPoolTab();
      });
    }
    this.$$('[data-pool-filter]').forEach(chip => {
      chip.onclick = () => {
        this._adminPoolFilter = chip.dataset.poolFilter || 'all';
        this.$$('[data-pool-filter]').forEach(c => {
          c.classList.toggle('is-active', c === chip);
        });
        this._renderAdminPoolTab();
      };
    });

    // Tab 2: Drop Rate sliders & number inputs
    const applyRateFromInputs = () => {
      const next = {};
      TIERS.forEach(tier => {
        const num = this.$(`[data-tier-num="${tier}"]`);
        const val = num ? Math.max(0, Number(num.value) || 0) : DEFAULT_RARITY_WEIGHTS[tier];
        next[tier] = val;
      });
      this.gachaModel.setAdminRateOverrides(next);
      this._renderAdminRatesPreview(next, true);
    };

    TIERS.forEach(tier => {
      const slider = this.$(`[data-tier-slider="${tier}"]`);
      const num = this.$(`[data-tier-num="${tier}"]`);
      if (slider && num) {
        slider.addEventListener('input', () => {
          num.value = slider.value;
          applyRateFromInputs();
        });
        num.addEventListener('input', () => {
          const clamped = Math.max(0, Number(num.value) || 0);
          slider.value = String(Math.min(100, clamped));
          applyRateFromInputs();
        });
      }
    });

    const btnResetRates = this.$('#btnResetAdminRates');
    if (btnResetRates) {
      btnResetRates.onclick = () => {
        this.gachaModel.resetAdminRateOverrides();
        this._renderAdminRatesTab();
        this.cardView.toast('🛠️ Admin: Drop rates reset to defaults');
      };
    }

    // Tab 2: Pity Controls
    const setAdminPity = val => {
      const clamped = Math.max(0, Math.min(PITY_MAX, Math.round(Number(val) || 0)));
      this.gachaModel.setPity(clamped);
      if (this.gachaController) this.gachaController.renderInitialPity();
      this._renderAdminPityDisplay();
    };
    const pitySlider = this.$('#adminPitySlider');
    const pityInput = this.$('#adminPityInput');
    if (pitySlider) pitySlider.addEventListener('input', () => setAdminPity(pitySlider.value));
    if (pityInput) pityInput.addEventListener('input', () => setAdminPity(pityInput.value));

    const btnPityReset = this.$('#btnAdminPityReset');
    if (btnPityReset) {
      btnPityReset.onclick = () => {
        setAdminPity(0);
        this.cardView.toast('🛠️ Admin: Pity reset to 0/10');
      };
    }
    const btnPityMax = this.$('#btnAdminPityMax');
    if (btnPityMax) {
      btnPityMax.onclick = () => {
        setAdminPity(PITY_MAX);
        this.cardView.toast('🛠️ Admin: Next pull guaranteed Rare+ (10/10)');
      };
    }

    // Tab 2: Gem Controls
    const btnGemsAdd10k = this.$('#btnAdminGemsAdd10k');
    if (btnGemsAdd10k) {
      btnGemsAdd10k.onclick = () => {
        this.userProfileModel.addGems(10000);
        this._renderAdminGemsDisplay();
        this.audioView.chime();
        this.cardView.toast('🛠️ Admin: +10,000 Gems added');
      };
    }
    const btnGemsMax = this.$('#btnAdminGemsMax');
    if (btnGemsMax) {
      btnGemsMax.onclick = () => {
        this.userProfileModel.setGems(999999999);
        this._renderAdminGemsDisplay();
        this.audioView.chime();
        this.cardView.toast('🛠️ Admin: Gems set to 999,999,999');
      };
    }
    const btnGemsReset = this.$('#btnAdminGemsReset');
    if (btnGemsReset) {
      btnGemsReset.onclick = () => {
        this.userProfileModel.setGems(1600);
        this._renderAdminGemsDisplay();
        this.cardView.toast('🛠️ Admin: Gems reset to 1,600');
      };
    }

    // Tab 3: Force 100% Recipe Drop toggle
    const forceToggle = this.$('#adminForceRecipe100');
    if (forceToggle) {
      forceToggle.addEventListener('change', () => {
        const enabled = Boolean(forceToggle.checked);
        this.gachaModel.setForceRecipe100(enabled);
        this.cardView.toast(
          enabled
            ? '🛠️ Admin: Recipe drop rate overridden to 100%'
            : '🛠️ Admin: Recipe drop rate restored to normal'
        );
      });
    }

    // Tab 2: Admin Sandbox & Test Controls (strictly gated behind Admin Mode)
    const lvSlider = this.$('#adminLevelSlider');
    const lvOut = this.$('#adminLevelSliderOut');
    const btnApplyLv = this.$('#btnAdminApplyLevel');
    if (lvSlider && lvOut) {
      lvSlider.addEventListener('input', () => {
        lvOut.textContent = `Lv.${lvSlider.value}`;
      });
    }
    if (btnApplyLv && lvSlider) {
      btnApplyLv.onclick = () => {
        if (!this.userProfileModel.isAdmin || !this.upgradeModel) return;
        const lv = Math.max(1, Math.min(10, Math.round(Number(lvSlider.value) || 1)));
        this.upgradeModel.setLevel(lv);
        this.userProfileModel.upgrade = this.upgradeModel.getState();
        this.userProfileModel.scheduleSyncState(100);
        this._refreshUpgradeUi();
        this._renderAdminSandboxDisplay();
        this.cardView.toast(`🧪 Sandbox: Upgrade level set to Lv.${lv}`);
      };
    }

    const freeShopToggle = this.$('#adminFreeShopToggle');
    if (freeShopToggle) {
      freeShopToggle.addEventListener('change', () => {
        if (!this.userProfileModel.isAdmin) {
          freeShopToggle.checked = false;
          return;
        }
        const enabled = Boolean(freeShopToggle.checked);
        this.userProfileModel.setAdminFreeShop(enabled);
        this.cardView.toast(
          enabled
            ? '🧪 Sandbox: Free Shop ON (purchases cost 0 💎)'
            : '🧪 Sandbox: Free Shop OFF (normal Gem prices)'
        );
      });
    }

    const grantGems100k = this.$('#btnGrantGems100k');
    if (grantGems100k) {
      grantGems100k.onclick = () => {
        if (!this.userProfileModel.isAdmin) return;
        this.userProfileModel.addGems(100000);
        this._renderAdminGemsDisplay();
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: +100,000 💎 Gems added');
      };
    }

    const grantGemsMax = this.$('#btnGrantGemsMax');
    if (grantGemsMax) {
      grantGemsMax.onclick = () => {
        if (!this.userProfileModel.isAdmin) return;
        this.userProfileModel.setGems(999999999);
        this._renderAdminGemsDisplay();
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: Gems set to 999,999,999 💎');
      };
    }

    const grantUpgradeTickets = this.$('#btnGrantUpgradeTickets');
    if (grantUpgradeTickets) {
      grantUpgradeTickets.onclick = () => {
        if (!this.userProfileModel.isAdmin || !this.upgradeModel) return;
        this.upgradeModel.addUpgradeTickets(50);
        this.userProfileModel.upgrade = this.upgradeModel.getState();
        this.userProfileModel.scheduleSyncState(100);
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: +50 upgradeTickets added');
      };
    }

    const grantAutoTickets = this.$('#btnGrantAutoTickets');
    if (grantAutoTickets) {
      grantAutoTickets.onclick = () => {
        if (!this.userProfileModel.isAdmin || !this.upgradeModel) return;
        this.upgradeModel.addAutoTickets(20);
        this.userProfileModel.upgrade = this.upgradeModel.getState();
        this.userProfileModel.scheduleSyncState(100);
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: +20 autoTickets added');
      };
    }

    const grantTicketsX10 = this.$('#btnGrantTicketsX10');
    if (grantTicketsX10) {
      grantTicketsX10.onclick = () => {
        if (!this.userProfileModel.isAdmin) return;
        this.userProfileModel.addTicketsX10(20);
        this.userProfileModel.scheduleSyncState(100);
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: +20 tickets_x10 added');
      };
    }

    const grantFateDust = this.$('#btnGrantFateDust');
    if (grantFateDust) {
      grantFateDust.onclick = () => {
        if (!this.userProfileModel.isAdmin || !this.companionBotModel) return;
        this.companionBotModel.addFateDust(50000);
        this.userProfileModel.scheduleSyncState(100);
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: +50,000 fateDust added');
      };
    }

    const grantSkillPoints = this.$('#btnGrantSkillPoints');
    if (grantSkillPoints) {
      grantSkillPoints.onclick = () => {
        if (!this.userProfileModel.isAdmin) return;
        this.userProfileModel.addSP(20, false);
        this.userProfileModel.scheduleSyncState(100);
        this._refreshUpgradeUi();
        this.audioView.chime();
        this.cardView.toast('🧪 Sandbox: +20 Skill Points added');
      };
    }
  }

  _renderAdminPoolTab() {
    const statsEl = this.$('#adminPoolStats');
    const listEl = this.$('#adminPoolList');
    if (!listEl) return;

    const rawCards = this._getAdminPoolCards();
    const allCards = typeof this.gachaModel.annotatePoolOdds === 'function'
      ? this.gachaModel.annotatePoolOdds(rawCards)
      : rawCards;
    const oddsInfo = typeof this.gachaModel.getCurrentOddsDisplay === 'function'
      ? this.gachaModel.getCurrentOddsDisplay()
      : null;
    const pulledIds = new Set(
      this.wikipediaModel && Array.isArray(this.wikipediaModel._recentPulledIds)
        ? this.wikipediaModel._recentPulledIds.map(v => String(v))
        : []
    );
    const dbCount = this.wikipediaModel && this.wikipediaModel._knownDbKeys
      ? this.wikipediaModel._knownDbKeys.size
      : 0;
    const isCardSeen = c => {
      if (!c) return false;
      const key = this.wikipediaModel && typeof this.wikipediaModel._makeCharKey === 'function'
        ? this.wikipediaModel._makeCharKey(c)
        : '';
      return (c.pageid != null && pulledIds.has(String(c.pageid))) || (key && pulledIds.has(key));
    };
    const unseenCount = allCards.filter(c => !isCardSeen(c)).length;

    if (statsEl) {
      statsEl.replaceChildren(
        ...[
          { label: 'Total Cards', val: allCards.length, cls: 'accent-gold' },
          { label: 'Unseen in Pool', val: unseenCount, cls: 'accent-cyan' },
          { label: 'DB Known Keys', val: dbCount, cls: 'accent-pink' },
          { label: 'Live Odds', val: oddsInfo ? `R ${oddsInfo.rates.rare.toFixed(1)}% · M ${oddsInfo.rates.myth.toFixed(1)}%` : '—', cls: '' }
        ].map(stat => {
          const box = document.createElement('div');
          box.className = `admin-stat-box ${stat.cls}`.trim();
          const lbl = document.createElement('span');
          lbl.className = 'admin-stat-label';
          lbl.textContent = stat.label;
          const val = document.createElement('span');
          val.className = 'admin-stat-val';
          val.textContent = String(stat.val);
          box.append(lbl, val);
          return box;
        })
      );
    }

    const q = this._adminPoolSearch;
    const filter = this._adminPoolFilter;
    const filtered = allCards.filter(c => {
      if (!c) return false;
      const uni = String(c.universe || '').toLowerCase();
      const hasImg = Boolean(c.customImage || c.img);
      if (filter === 'historical' && uni !== 'historical') return false;
      if (filter === 'fictional' && uni !== 'fictional') return false;
      if (filter === 'has_image' && !hasImg) return false;
      if (q) {
        const hay = `${c.name || ''} ${c.title || ''} ${c.countryId || ''} ${uni} ${c.targetRole || ''} ${c.desc || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'admin-empty-state';
      empty.textContent = 'No characters match the current search/filter.';
      listEl.replaceChildren(empty);
      return;
    }

    listEl.replaceChildren(...filtered.slice(0, 150).map(c => {
      const row = document.createElement('div');
      row.className = 'admin-pool-row';

      const thumb = document.createElement('div');
      thumb.className = 'admin-row-thumb';
      const imgUrl = c.customImage || c.img;
      const initials = this.cardView ? this.cardView.initials(c.name || '?') : '?';
      if (imgUrl && this.cardView._isSafeCustomUrl(imgUrl)) {
        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = c.name || '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          img.remove();
          thumb.textContent = initials;
        };
        thumb.appendChild(img);
      } else {
        thumb.textContent = initials;
      }

      const main = document.createElement('div');
      main.className = 'admin-row-main';
      const nameEl = document.createElement('div');
      nameEl.className = 'admin-row-name';
      nameEl.textContent = c.name || c.title || 'Unknown';

      const meta = document.createElement('div');
      meta.className = 'admin-row-meta';
      const uniPill = document.createElement('span');
      uniPill.className = 'admin-meta-pill';
      uniPill.textContent = c.universe || 'historical';
      const countrySpan = document.createElement('span');
      const countryVal = c.countryId && c.countryId !== 'any'
        ? this.userProfileModel.getCountryLabel(c.countryId, this.userProfileModel.lang)
        : 'Global';
      countrySpan.textContent = countryVal;
      const lifeSpan = document.createElement('span');
      lifeSpan.textContent = `${c.birth ?? '?'} – ${c.death || 'present'}`;
      const ownSpan = document.createElement('span');
      ownSpan.className = 'admin-meta-pill';
      ownSpan.textContent = c.isOwned
        ? `OWNED · ×${Number(c.dupPenalty ?? 1).toFixed(2)}`
        : 'NEW · ×1.00';
      meta.append(uniPill, countrySpan, lifeSpan, ownSpan);
      main.append(nameEl, meta);

      const right = document.createElement('div');
      right.className = 'admin-row-right';
      const scoreEl = document.createElement('span');
      scoreEl.className = 'admin-score-text';
      const relStr = c.relativeOddsPct != null ? ` (${Number(c.relativeOddsPct).toFixed(1)}%)` : '';
      scoreEl.textContent = c.score != null ? `${c.score}%${relStr}` : '—';
      const tier = ['myth', 'legendary', 'epic', 'rare', 'uncommon', 'common'].includes(c.tier) ? c.tier : 'common';
      const badge = document.createElement('span');
      badge.className = `admin-rarity-badge admin-rarity-${tier}`;
      badge.textContent = tier === 'myth' ? 'MYTHIC' : tier.toUpperCase();
      right.append(scoreEl, badge);

      row.append(thumb, main, right);
      return row;
    }));
  }

  _renderAdminRatesPreview(weights, isCustom) {
    const rates = this.gachaModel.getNormalizedRates(weights);
    const bar = this.$('#adminRateBar');
    if (bar) {
      bar.replaceChildren(...['common', 'uncommon', 'rare', 'epic', 'legendary', 'myth'].map(tier => {
        const seg = document.createElement('div');
        seg.className = `admin-rate-seg seg-${tier}`;
        seg.style.width = `${rates[tier]}%`;
        seg.title = `${tier.toUpperCase()}: ${rates[tier].toFixed(2)}%`;
        return seg;
      }));
    }
    TIERS.forEach(tier => {
      const pctEl = this.$(`[data-tier-pct="${tier}"]`);
      if (pctEl) pctEl.textContent = `${rates[tier].toFixed(1)}%`;
    });
    const statusEl = this.$('#adminRateStatus');
    if (statusEl) {
      statusEl.textContent = isCustom
        ? 'Custom override active (saved in wg_admin_rates_v1).'
        : 'Using default drop rate weights (46 / 24 / 14 / 10 / 4.5 / 1.5).';
    }
  }

  _renderAdminSandboxDisplay() {
    const lv = this.upgradeModel ? this.upgradeModel.getLevel() : 1;
    const badge = this.$('#adminSandboxLevelBadge');
    const slider = this.$('#adminLevelSlider');
    const out = this.$('#adminLevelSliderOut');
    const toggle = this.$('#adminFreeShopToggle');
    if (badge) badge.textContent = `Lv.${lv}`;
    if (slider) slider.value = String(lv);
    if (out) out.textContent = `Lv.${lv}`;
    if (toggle) toggle.checked = Boolean(this.userProfileModel && this.userProfileModel.isAdminFreeShopEnabled());
  }

  _renderAdminPityDisplay() {
    const pity = Math.max(0, Math.min(PITY_MAX, this.gachaModel.getPity()));
    const valEl = this.$('#adminPityValue');
    const slider = this.$('#adminPitySlider');
    const input = this.$('#adminPityInput');
    if (valEl) valEl.textContent = `${pity} / ${PITY_MAX}`;
    if (slider) slider.value = String(pity);
    if (input) input.value = String(pity);
  }

  _renderAdminGemsDisplay() {
    const gemsEl = this.$('#adminGemsValue');
    if (gemsEl) {
      gemsEl.textContent = Number(this.userProfileModel.getGems() || 0).toLocaleString('en-US');
    }
  }

  _renderAdminRatesTab() {
    const overrides = this.gachaModel.getAdminRateOverrides();
    const weights = overrides || { ...DEFAULT_RARITY_WEIGHTS };
    TIERS.forEach(tier => {
      const slider = this.$(`[data-tier-slider="${tier}"]`);
      const num = this.$(`[data-tier-num="${tier}"]`);
      const val = Number(weights[tier]) || 0;
      if (slider) slider.value = String(Math.min(100, val));
      if (num) num.value = String(val);
    });
    this._renderAdminRatesPreview(weights, Boolean(overrides));
    this._renderAdminPityDisplay();
    this._renderAdminGemsDisplay();
    this._renderAdminSandboxDisplay();
  }

  _renderAdminRecipesTab() {
    const forceToggle = this.$('#adminForceRecipe100');
    if (forceToggle) {
      forceToggle.checked = this.gachaModel.getForceRecipe100();
    }

    const recipeContainer = this.$('#adminRecipeList');
    if (!recipeContainer) return;

    recipeContainer.replaceChildren(...SECRET_RECIPES.map(recipe => {
      const card = document.createElement('div');
      card.className = 'admin-recipe-card';

      // Thumbnail
      const thumb = document.createElement('div');
      thumb.className = 'admin-recipe-thumb';
      const initials = this.cardView ? this.cardView.initials(recipe.name || 'M') : '★';
      if (recipe.customImage && this.cardView._isSafeCustomUrl(recipe.customImage)) {
        const img = document.createElement('img');
        img.src = recipe.customImage;
        img.alt = recipe.name || '';
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          img.remove();
          thumb.textContent = initials;
        };
        thumb.appendChild(img);
      } else {
        thumb.textContent = initials;
      }

      // Details
      const info = document.createElement('div');
      info.className = 'admin-recipe-info';

      const top = document.createElement('div');
      top.className = 'admin-recipe-top';
      const titleEl = document.createElement('span');
      titleEl.className = 'admin-recipe-title';
      titleEl.textContent = `★ ${recipe.name}`;

      const badges = document.createElement('div');
      badges.className = 'admin-recipe-badges';
      const rarBadge = document.createElement('span');
      rarBadge.className = 'admin-rarity-badge admin-rarity-myth';
      rarBadge.textContent = recipe.rarity || 'MYTHIC';
      const chanceNum = Number(recipe.dropChance);
      const chanceLabel = Number.isFinite(chanceNum)
        ? (chanceNum > 1 ? `${chanceNum}%` : `${Math.round(chanceNum * 1000) / 10}%`)
        : '100%';
      const dropBadge = document.createElement('span');
      dropBadge.className = 'admin-meta-pill';
      dropBadge.textContent = `Drop: ${chanceLabel}`;
      badges.append(rarBadge, dropBadge);
      top.append(titleEl, badges);

      const idEl = document.createElement('div');
      idEl.className = 'admin-recipe-meta';
      idEl.textContent = `ID: ${recipe.id} · ${recipe.title || ''}`;

      // Condition pills
      const condWrap = document.createElement('div');
      condWrap.className = 'admin-cond-pills';
      const conds = recipe.conditions || {};
      const condKeys = ['universe', 'gender', 'ethnicity', 'country', 'skinTone', 'era'];
      condKeys.forEach(k => {
        if (conds[k] === undefined || conds[k] === null || conds[k] === '') return;
        const pill = document.createElement('span');
        pill.className = 'admin-cond-pill';
        const val = typeof conds[k] === 'object' ? JSON.stringify(conds[k]) : String(conds[k]);
        pill.textContent = `${k}: ${val}`;
        condWrap.appendChild(pill);
      });

      // Audio indicator + Force Test Pull button
      const foot = document.createElement('div');
      foot.className = 'admin-recipe-foot';

      const audioPill = document.createElement('span');
      if (recipe.customAudio) {
        audioPill.className = 'admin-audio-pill';
        const fileName = String(recipe.customAudio).split('/').pop() || recipe.customAudio;
        audioPill.textContent = `🔊 Audio: ${fileName}`;
        audioPill.title = recipe.customAudio;
      } else {
        audioPill.className = 'admin-audio-pill is-none';
        audioPill.textContent = '🔇 No customAudio';
      }

      const btnTest = document.createElement('button');
      btnTest.type = 'button';
      btnTest.className = 'btn admin-force-pull-btn';
      btnTest.textContent = '⚡ Force Test Pull';
      btnTest.onclick = () => this.forceTestRecipe(recipe);

      foot.append(audioPill, btnTest);
      info.append(top, idEl, condWrap, foot);
      card.append(thumb, info);
      return card;
    }));
  }

  openAdminPool() {
    if (!this.userProfileModel.isAdmin) {
      this.cardView.toast('Admin mode required.');
      return;
    }
    const adminDlg = this.$('#adminPoolDlg');
    if (!adminDlg) return;

    this._bindAdminPanelControls();
    this._renderAdminPoolTab();
    this._renderAdminRatesTab();
    this._renderAdminRecipesTab();
    this._switchAdminTab(this._adminActiveTab);

    adminDlg.hidden = false;
    if (!adminDlg.open) adminDlg.showModal();
  }

  forceTestRecipe(recipe) {
    if (!recipe || !this.gachaModel || !this.userProfileModel.isAdmin) return;
    const adminDlg = this.$('#adminPoolDlg');
    if (adminDlg && adminDlg.open) {
      try { adminDlg.close(); } catch (_) { adminDlg.removeAttribute('open'); }
    }

    const inp = this.userProfileModel.getInputs();
    const secretCard = this.gachaModel.buildSecretCard(recipe, inp);
    secretCard.dossier = this.wikipediaModel.buildDossier(secretCard, this.userProfileModel.lang, this.userProfileModel);

    if (this.gachaController) {
      this.gachaController.currentCard = secretCard;
      this.gachaController.lastInput = inp;
    }

    this.storyController.hideStory();
    this.storyController.setCurrentCard(secretCard, inp);

    // Invoke showResultCard synchronously inside the Force Test Pull click gesture
    // with explicit autoPlayAudio: true so customAudio starts immediately.
    this.cardView.showResultCard(secretCard, this.userProfileModel, {
      autoPlayAudio: true,
      animateReveal: true
    });

    this.audioView.init();
    this.audioView.win('myth');
    this.rouletteView.triggerScreenEffects('myth');
    this.cardView.confetti(260, ['#ff007f', '#ffd700', '#00f3ff', '#ffffff']);
    this.cardView.toast(`🛠️ Force Test Pull: ${secretCard.name} (${secretCard.rarity})`);
  }

  updateTopbarAvatar(avatarUrl = null) {
    const btn = this.$('#btnProfile');
    if (!btn) return;
    const clean = (typeof avatarUrl === 'string' && avatarUrl.trim())
      ? avatarUrl.trim()
      : (this.userProfileModel && typeof this.userProfileModel.getAvatarUrl === 'function'
        ? this.userProfileModel.getAvatarUrl()
        : null);

    let imgEl = btn.querySelector('.topbar-avatar-img');
    const glyph = btn.querySelector('.avatar-glyph');
    if (clean) {
      if (!imgEl) {
        imgEl = document.createElement('img');
        imgEl.className = 'topbar-avatar-img';
        imgEl.alt = 'Profile Avatar';
        btn.prepend(imgEl);
      }
      imgEl.src = clean;
      imgEl.hidden = false;
      if (glyph) glyph.hidden = true;
      btn.classList.add('has-custom-avatar');
    } else {
      if (imgEl) imgEl.remove();
      if (glyph) glyph.hidden = false;
      btn.classList.remove('has-custom-avatar');
    }
  }

  openGiftcodeVideoOverlay({ src, poster = '', title = '🎬 TRUONGCON — Cinematic Reward' } = {}) {
    const overlay = this.$('#giftcodeVideoOverlay');
    const video = this.$('#gcVideoPlayer');
    const fallback = this.$('#gcVideoFallback');
    const manualBtn = this.$('#gcVideoManualPlayBtn');
    const playPauseBtn = this.$('#gcVideoPlayPauseBtn');
    const muteBtn = this.$('#gcVideoMuteBtn');
    const progress = this.$('#gcVideoProgress');
    const timeEl = this.$('#gcVideoTime');
    const titleEl = overlay ? overlay.querySelector('.gc-video-title') : null;
    if (!overlay || !video) return;

    const formatTime = sec => {
      if (!Number.isFinite(sec) || sec < 0) return '0:00';
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      return `${m}:${String(s).padStart(2, '0')}`;
    };

    if (titleEl) titleEl.textContent = title;
    if (fallback) fallback.hidden = true;
    if (manualBtn) manualBtn.hidden = true;
    video.hidden = false;
    video.muted = false;
    if (muteBtn) muteBtn.textContent = '🔊';
    if (progress) progress.value = '0';
    if (timeEl) timeEl.textContent = '0:00 / 0:00';
    if (poster) video.setAttribute('poster', poster);

    // Temporarily pause BGM while cinematic video plays
    if (this.bgmPlayerView && typeof this.bgmPlayerView.pauseForVideo === 'function') {
      this.bgmPlayerView.pauseForVideo();
    }

    const showFallback = () => {
      video.hidden = true;
      if (manualBtn) manualBtn.hidden = true;
      if (fallback) fallback.hidden = false;
    };

    const syncPlayBtn = () => {
      if (playPauseBtn) playPauseBtn.textContent = video.paused ? '▶' : '⏸';
    };

    video.onerror = showFallback;
    video.onplay = () => {
      if (manualBtn) manualBtn.hidden = true;
      syncPlayBtn();
    };
    video.onpause = syncPlayBtn;
    video.onended = () => {
      syncPlayBtn();
    };
    video.ontimeupdate = () => {
      const dur = video.duration || 0;
      const cur = video.currentTime || 0;
      if (progress && dur > 0) progress.value = String((cur / dur) * 100);
      if (timeEl) timeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
    };

    if (playPauseBtn) {
      playPauseBtn.onclick = () => {
        if (video.hidden) return;
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      };
    }
    if (manualBtn) {
      manualBtn.onclick = () => {
        video.play().then(() => { manualBtn.hidden = true; }).catch(() => {});
      };
    }
    if (muteBtn) {
      muteBtn.onclick = () => {
        video.muted = !video.muted;
        muteBtn.textContent = video.muted ? '🔇' : '🔊';
      };
    }
    if (progress) {
      progress.oninput = () => {
        if (video.duration > 0) {
          video.currentTime = (Number(progress.value) / 100) * video.duration;
        }
      };
    }

    const closeBtn = this.$('#gcVideoCloseBtn');
    const skipBtn = this.$('#gcVideoSkipBtn');
    const fallbackCloseBtn = this.$('#gcVideoFallbackCloseBtn');
    const backdrop = this.$('#gcVideoBackdrop');
    if (closeBtn) closeBtn.onclick = () => this.closeGiftcodeVideoOverlay();
    if (skipBtn) skipBtn.onclick = () => this.closeGiftcodeVideoOverlay();
    if (fallbackCloseBtn) fallbackCloseBtn.onclick = () => this.closeGiftcodeVideoOverlay();
    if (backdrop) backdrop.onclick = () => this.closeGiftcodeVideoOverlay();

    video.src = src;
    overlay.hidden = false;

    try {
      const p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (manualBtn) manualBtn.hidden = true;
          syncPlayBtn();
        }).catch(() => {
          if (!video.hidden && manualBtn) manualBtn.hidden = false;
          syncPlayBtn();
        });
      }
    } catch (_) {
      if (manualBtn) manualBtn.hidden = false;
      syncPlayBtn();
    }
  }

  closeGiftcodeVideoOverlay() {
    const overlay = this.$('#giftcodeVideoOverlay');
    const video = this.$('#gcVideoPlayer');
    if (video) {
      try {
        video.pause();
        video.currentTime = 0;
        video.removeAttribute('src');
        video.load();
      } catch (_) {}
    }
    if (overlay) overlay.hidden = true;
    // Restore BGM ONLY if it was playing before the video opened
    if (this.bgmPlayerView && typeof this.bgmPlayerView.restoreAfterVideo === 'function') {
      this.bgmPlayerView.restoreAfterVideo();
    }
  }

  applyTheme() {
    const theme = this.userProfileModel.theme;
    document.documentElement.dataset.theme = theme;
    this.$('#btnTheme').textContent = theme === 'dark' ? '🌙' : '📰';
    const meta = this.$('meta[name=theme-color]');
    if (meta) meta.content = theme === 'dark' ? '#0d0914' : '#fcf8ed';
  }

  applyLanguage() {
    const L = this.userProfileModel.lang;
    const t = (k, v) => this.userProfileModel.t(k, v);
    document.documentElement.lang = L;

    // Translate DOM elements with data-i18n attributes
    this.$$('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    this.$$('[data-i18n-ph]').forEach(el => {
      el.placeholder = t(el.dataset.i18nPh);
    });
    this.$$('[data-i18n-title]').forEach(el => {
      el.title = t(el.dataset.i18nTitle);
    });

    this.$('#btnLang').textContent = L === 'en' ? '🌐 EN' : '🌐 VI';
    this.$('#btnPaper').textContent = t('paperBtn');
    this.$('#btnHolo').textContent = t('holoBtn');

    // Translate Hamburger menu labels (5 crisp entries)
    const hubLabels = L === 'vi'
      ? { inventory: 'Inventory (Kho đồ)', achievements: 'Thành tựu', skillTree: 'Skill Tree', giftCode: 'Gift Code', history: 'Lịch sử Gacha' }
      : { inventory: 'Inventory', achievements: 'Achievements', skillTree: 'Skill Tree', giftCode: 'Gift Code', history: 'Gacha History' };
    this.$$('[data-hub-label]').forEach(el => {
      const k = el.dataset.hubLabel;
      if (hubLabels[k]) el.textContent = hubLabels[k];
    });

    // Update selects & views
    this.profileView.renderSelects(this.userProfileModel, COUNTRIES);
    this.profileView.updateSkinDisplay(this.userProfileModel.fields.skin, this.userProfileModel);
    this.profileView.updateYearDisplay(this.userProfileModel.fields.year, this.userProfileModel);
    this.profileView.updateAbsurdDisplay(this.userProfileModel.fields.absurd, this.userProfileModel);
    this.profileView.updateHeaderProfile(this.userProfileModel.fields.uName);
    this.profileView.updateLocks(this.userProfileModel.locks, this.userProfileModel);
    this._refreshUpgradeUi();
    this.gachaController.renderInitialPity();

    if (!this.gachaController.isBusy) {
      this.rouletteView.setStatus(t('st_idle'), false);
    }

    if (this.gachaController.currentCard) {
      this.gachaController.currentCard.dossier = this.wikipediaModel.buildDossier(
        this.gachaController.currentCard,
        L,
        this.userProfileModel
      );
      this.cardView.showResultCard(this.gachaController.currentCard, this.userProfileModel, { autoPlayAudio: false });
    }

    if (this.storyController.currentStory) {
      this.storyController.reRenderStoryOnLanguageChange();
    }

    if (this.activeTab === 'archive' && this.phaseBView) {
      this.phaseBView.switchArchiveTab(this.phaseBView._activeArchiveTab || 'cards');
    } else if (this.activeTab === 'achievements' && this.phaseBView) {
      this.phaseBView.switchAchievementsTab(this.phaseBView._activeAchTab || 'codex');
    } else if (this.activeTab === 'history') {
      this.renderProfileGachaStats(this.$('#invHistory'));
    } else if (this.activeTab === 'shop' && this.phaseBView) {
      this.phaseBView.switchShopTab(this.phaseBView._activeShopTab || 'items');
    } else if (this.activeTab === 'clash' && this.phaseBView) {
      this.phaseBView.renderClashMode(this.$('#invClash'));
    }

    if (this.cardView.expDlg && this.cardView.expDlg.open && this.currentExport.entry) {
      this.cardView.renderExport(this.currentExport.entry, this.currentExport.kind, this.userProfileModel);
    }

    if (this.settingsView) {
      this.settingsView.applyLanguage(this.userProfileModel.lang);
    }
    if (this.phaseBView) {
      this.phaseBView.refreshAllBadges();
    }
  }

  initSettingsModal() {
    if (this.settingsView) {
      this.settingsView.init();
    }
  }

  initMuseumModal() {
    const btnInv = this.$('#btnInv');
    if (btnInv) {
      btnInv.onclick = () => {
        this.switchTab('archive');
      };
    }

    if (this.cardView.invClear) {
      this.cardView.invClear.onclick = () => {
        if (confirm(this.userProfileModel.t('confirmClear'))) {
          this.inventoryModel.clear();
          this.cardView.updateInventoryBadge(0);
          this.cardView.renderInventoryGrid(
            this.inventoryModel,
            this.userProfileModel,
            entry => this.openInventoryDetail(entry)
          );
        }
      };
    }
  }

  openInventoryDetail(entry) {
    this.cardView.renderInventoryDetail(
      entry,
      this.userProfileModel,
      () => {
        this.cardView.renderInventoryGrid(
          this.inventoryModel,
          this.userProfileModel,
          e => this.openInventoryDetail(e)
        );
      },
      kind => {
        this.currentExport = { entry, kind };
        this.cardView.openExportModal(entry, kind, this.userProfileModel);
      },
      async () => {
        const text = this.inventoryModel.formatEntryText(
          entry,
          this.userProfileModel.lang,
          this.userProfileModel.t('present')
        );
        const ok = await this.inventoryModel.copyText(text);
        this.cardView.toast(ok ? this.userProfileModel.t('copied') : this.userProfileModel.t('copyFail'));
      }
    );
  }

  initExportModal() {
    this.cardView.tabPaper.onclick = () => {
      this.currentExport.kind = 'paper';
      const entry = this.currentExport.entry || this.cardView.currentExportEntry;
      if (entry) {
        this.cardView.renderExport(entry, 'paper', this.userProfileModel);
      }
    };

    this.cardView.tabHolo.onclick = () => {
      this.currentExport.kind = 'holo';
      const entry = this.currentExport.entry || this.cardView.currentExportEntry;
      if (entry) {
        this.cardView.renderExport(entry, 'holo', this.userProfileModel);
      }
    };

    this.cardView.expDl.onclick = () => {
      const entry = this.currentExport.entry || this.cardView.currentExportEntry;
      const kind = this.currentExport.kind || this.cardView.currentExportKind || 'paper';
      if (entry) {
        this.cardView.downloadExportCanvas(
          entry,
          kind,
          this.userProfileModel,
          trackedEntry => {
            this.inventoryModel.markExported(trackedEntry.card_id || trackedEntry.id);
            if (this.cardView.invDlg && this.cardView.invDlg.open) {
              this.cardView.renderInventoryGrid(
                this.inventoryModel,
                this.userProfileModel,
                e => this.openInventoryDetail(e)
              );
            }
          }
        );
      }
    };

    this.cardView.expCopy.onclick = async () => {
      const entry = this.currentExport.entry || this.cardView.currentExportEntry;
      if (!entry) return;
      const text = this.inventoryModel.formatEntryText(
        entry,
        this.userProfileModel.lang,
        this.userProfileModel.t('present')
      );
      const ok = await this.inventoryModel.copyText(text);
      this.cardView.toast(ok ? this.userProfileModel.t('copied') : this.userProfileModel.t('copyFail'));
    };
  }

  initEasterEggs() {
    // Clicking WAY brand logo ALWAYS returns to Gacha view;
    // 7 rapid taps on logo still unlocks secret "You, from 2077" card.
    const logo = this.$('#logo');
    if (logo) {
      logo.onclick = () => {
        if (this.activeTab !== 'gacha') {
          this.switchTab('gacha');
        }
        this.logoTaps++;
        clearTimeout(this.logoTapTimer);
        this.logoTapTimer = setTimeout(() => {
          this.logoTaps = 0;
        }, 1600);

        if (this.logoTaps >= 7) {
          this.logoTaps = 0;
          this.triggerSecret2077();
        }
      };
    }

    // Konami code triggers Chaos mode
    document.addEventListener('keydown', e => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '')) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;

      if (k === KONAMI_CODE[this.konamiIndex]) {
        this.konamiIndex++;
      } else {
        this.konamiIndex = k === KONAMI_CODE[0] ? 1 : 0;
      }

      if (this.konamiIndex === KONAMI_CODE.length) {
        this.konamiIndex = 0;
        this.triggerChaosMode();
      }
    });
  }

  triggerSecret2077() {
    if (this.inventoryModel.hasItem('secret-2077')) {
      this.cardView.toast(this.userProfileModel.t('secretHave'));
      return;
    }
    const entry = this.storyModel.getSecret2077Entry();
    this.inventoryModel.addItem(entry);
    this.cardView.updateInventoryBadge(this.inventoryModel.getCount());

    this.audioView.win('rare');
    this.cardView.confetti(260, ['#ffd700', '#eb4b4b', '#fff']);
    document.body.classList.add('flash');
    setTimeout(() => document.body.classList.remove('flash'), 950);
    this.cardView.toast(this.userProfileModel.t('secret'));
  }

  triggerChaosMode() {
    this.userProfileModel.setField('absurd', 100);
    this.profileView.inputs.absurd.value = 100;
    this.profileView.updateAbsurdDisplay(100, this.userProfileModel);

    document.body.classList.add('chaos');
    this.cardView.confetti(220, ['#ff007f', '#00f3ff', '#ffd700', '#7cff00', '#fff']);
    this.audioView.win('rare');
    this.cardView.toast(this.userProfileModel.t('chaos'));
  }

  updateAdminBadge() {
    const isAdmin = Boolean(this.userProfileModel && this.userProfileModel.isAdmin);
    const btn = this.$('#btnAdminPool');
    if (btn) btn.hidden = !isAdmin;
    const btnProfile = this.$('#btnProfile');
    if (btnProfile) {
      btnProfile.classList.toggle('is-admin-active', isAdmin);
      btnProfile.title = isAdmin ? 'Profile (DEV Admin Mode Active)' : this.userProfileModel.t('profileTip');
    }
    const hdr = this.$('#hdrProfileName');
    if (hdr && hdr.textContent.includes('DEV ADMIN MODE')) {
      hdr.textContent = this.userProfileModel.fields.uName || 'Profile';
      hdr.style.color = '';
    }
  }
}

export default AppController;
