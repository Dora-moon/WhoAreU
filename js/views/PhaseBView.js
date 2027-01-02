/**
 * @file PhaseBView.js
 * @description Renders & manages Phase B UI modals and badges in dark glass/gold WAY style:
 * - Shop Modal (#shopDlg): 10X Tickets (x1/x5), Luck Boost Charms, Heart Potion
 * - Skill Tree Modal (#skillTreeDlg): 4 branches × 5 levels (SP)
 * - Retention Quests Modal (#questDlg): 7-Day Check-In, Daily Quests, Weekly Quests
 * - Header badges (#hdrSpBadge, #hdrQuestDot), Ticket Badge (#ticketBadge), Active Luck Buff Pill
 * - Museum Codex Sets (#invCodex) & Clash Mode (#invClash)
 */

import {
  SHOP_ITEMS,
  SKILL_BRANCHES,
  CHECK_IN_REWARDS,
  DAILY_QUEST_DEFS,
  WEEKLY_QUEST_DEFS,
  CODEX_SETS
} from '../models/PhaseBConstants.js';
import { BADGES, BADGE_TIERS, formatBadgeReward } from '../data/Badges.js';
import { BOT_ITEMS, BOT_SLOT_LABELS, BOT_RECIPES, CLASH_ARENAS, getCardSellValue } from '../data/BotItems.js';
import { buildShopkeeperSvg, buildAdventurerSvg, buildClashChallengersSvg } from './SvgCharacters.js';

export class PhaseBView {
  constructor({ userProfileModel, inventoryModel, storyModel, cardView, audioView, companionBotModel = null, clashModel = null, settingsView = null, storyView = null }) {
    this.$ = s => (typeof document !== 'undefined' ? document.querySelector(s) : null);
    this.$$ = s => (typeof document !== 'undefined' ? [...document.querySelectorAll(s)] : []);

    this.userProfileModel = userProfileModel;
    this.inventoryModel = inventoryModel;
    this.storyModel = storyModel;
    this.cardView = cardView;
    this.audioView = audioView;
    this.companionBotModel = companionBotModel;
    this.clashModel = clashModel;
    this.settingsView = settingsView;
    this.storyView = storyView;

    this._activeQuestTab = 'checkin';
    this._activeBadgeTier = 'all';
    this._activeMuseumTab = 'collection';
    this._activeArchiveTab = 'cards';
    this._activeAchTab = 'codex';
    this._activeShopTab = 'items';
    this._upgradingSkill = false;
    this._buyingCosmetic = false;
    this._clashSelected = []; // up to 2 item ids
    this._clashArenaId = 'legend';
    this._clashCustomTopic = '';
    this._clashBusy = false;
    this.onNavigateTab = null;
    this.onRenderInventory = null;
    this.onRenderHistory = null;
    this.onOpenUpgrade = null;
    this.onUpgradeChanged = null;
    this.upgradeModel = null;
    this.companionBotView = null;
    this._exchangingUpgradeTicket = false;
    this._bound = false;
  }

  _getUpgradeTicketsCount() {
    if (this.upgradeModel && typeof this.upgradeModel.getUpgradeTickets === 'function') {
      return Math.max(0, Math.floor(Number(this.upgradeModel.getUpgradeTickets()) || 0));
    }
    const raw = this.userProfileModel && this.userProfileModel.upgrade;
    return Math.max(0, Math.floor(Number(raw && raw.upgradeTickets) || 0));
  }

  init() {
    if (this._bound) return;
    this._bound = true;

    const btnShop = this.$('#btnShop');
    if (btnShop) btnShop.onclick = () => this.openShop();

    const btnSkill = this.$('#btnSkillTree');
    if (btnSkill) btnSkill.onclick = () => this.openSkillTree();

    const btnQuest = this.$('#btnQuest');
    if (btnQuest) btnQuest.onclick = () => this.openQuests();

    this.$$('[data-quest-tab]').forEach(btn => {
      btn.onclick = () => {
        this._activeQuestTab = btn.dataset.questTab || 'checkin';
        this.renderQuests();
      };
    });

    this.$$('[data-archive-tab]').forEach(btn => {
      btn.onclick = () => this.switchArchiveTab(btn.dataset.archiveTab || 'cards');
    });

    this.$$('[data-ach-tab]').forEach(btn => {
      btn.onclick = () => this.switchAchievementsTab(btn.dataset.achTab || 'codex');
    });

    this.$$('[data-shop-tab]').forEach(btn => {
      btn.onclick = () => this.switchShopTab(btn.dataset.shopTab || 'items');
    });

    this.$$('[data-museum-tab]').forEach(btn => {
      btn.onclick = () => this.switchMuseumTab(btn.dataset.museumTab || 'collection');
    });

    this.mountSvgCharacters();

    if (this.userProfileModel && typeof this.userProfileModel.onPhaseBChange === 'function') {
      this.userProfileModel.onPhaseBChange(() => this.refreshAllBadges());
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('way:badge-unlocked', e => {
        const badge = e && e.detail && e.detail.badge;
        if (!badge) return;
        const isVi = this._isVi();
        this._chime();
        this._toast(isVi
          ? `🏅 Mở khóa huy hiệu: ${badge.icon} ${badge.name_vi}!`
          : `🏅 Badge unlocked: ${badge.icon} ${badge.name_en}!`);
        this._emitBotEvent('badge_unlocked', { badge });
        this.refreshAllBadges();
      });
    }

    this.refreshAllBadges();
  }

  _isVi() {
    return this.userProfileModel ? this.userProfileModel.lang === 'vi' : true;
  }

  _toast(msg) {
    if (this.cardView && typeof this.cardView.toast === 'function') this.cardView.toast(msg);
  }

  _chime() {
    if (this.audioView && typeof this.audioView.chime === 'function') this.audioView.chime();
  }

  refreshAllBadges() {
    const pm = this.userProfileModel;
    if (!pm) return;
    const isVi = this._isVi();

    // Ticket badge on SPIN 10X button
    const ticketBadge = this.$('#ticketBadge');
    if (ticketBadge) {
      const tickets = pm.getTicketsX10();
      ticketBadge.textContent = `🎟️ ${tickets}`;
      ticketBadge.classList.toggle('is-empty', tickets === 0);
    }

    // Active Luck Buff Pill under Spin buttons
    const buffPill = this.$('#activeLuckBuffPill');
    if (buffPill) {
      const buff = pm.getLuckBuff();
      const skillBonus = pm.getLuckSkillBonus();
      if (buff) {
        buffPill.hidden = false;
        const leftText = isVi ? `${buff.remainingSpins} lượt còn lại` : `${buff.remainingSpins} spins left`;
        const totalText = skillBonus > 0 ? ` (+${skillBonus}% Skill)` : '';
        buffPill.textContent = `🍀 +${buff.bonusPct}% Luck · ${leftText}${totalText}`;
      } else if (skillBonus > 0) {
        buffPill.hidden = false;
        buffPill.textContent = isVi
          ? `🍀 Kỹ năng Vận May: +${skillBonus}% Luck`
          : `🍀 Luck Mastery: +${skillBonus}% Luck`;
      } else {
        buffPill.hidden = true;
      }
    }

    // SP badge on #btnHubMenu & menu item
    const spBadge = this.$('#hdrSpBadge');
    const menuSpBadge = this.$('#menuSpBadge');
    const sp = pm.getUnspentSP();
    if (spBadge) {
      spBadge.textContent = String(sp);
      spBadge.hidden = sp <= 0;
    }
    if (menuSpBadge) {
      menuSpBadge.textContent = String(sp);
      menuSpBadge.hidden = sp <= 0;
    }

    // Glowing red dot on #btnHubMenu & menu item
    const hasQuest = pm.hasUnclaimedQuestBadge();
    const questDot = this.$('#hdrQuestDot');
    const menuQuestDot = this.$('#menuQuestDot');
    if (questDot) {
      questDot.hidden = !hasQuest;
    }
    if (menuQuestDot) {
      menuQuestDot.hidden = !hasQuest;
    }

    // Story & Mini-game Hearts pill
    const h = pm.getHearts();
    const maxH = pm.getMaxHearts();
    const heartsStr = `${'❤️'.repeat(Math.min(h, maxH))}${'🖤'.repeat(Math.max(0, maxH - h))} ${h}/${maxH}`;
    const storyHearts = this.$('#storyHearts');
    if (storyHearts) storyHearts.textContent = heartsStr;
    const mgHearts = this.$('#minigameHearts');
    if (mgHearts) mgHearts.textContent = heartsStr;

    // Gem badge
    if (this.cardView && typeof this.cardView.updateGemsBadge === 'function') {
      this.cardView.updateGemsBadge(pm.getGems());
    }

    // Equipped badge icon beside player username in header
    const hdrName = this.$('#hdrProfileName');
    if (hdrName && typeof pm.getEquippedBadge === 'function') {
      const equipped = pm.getEquippedBadge();
      const baseName = pm.fields?.uName || 'Profile';
      hdrName.textContent = equipped && equipped.icon ? `${equipped.icon} ${baseName}` : baseName;
    }
  }

  mountSvgCharacters() {
    const shopChar = this.$('#shopHeroChar');
    if (shopChar && !shopChar.querySelector('svg')) {
      shopChar.innerHTML = buildShopkeeperSvg();
    }
    const questsChar = this.$('#questsHeroChar');
    if (questsChar && !questsChar.querySelector('svg')) {
      questsChar.innerHTML = buildAdventurerSvg();
    }
    const clashChar = this.$('#clashHeroChar');
    if (clashChar && !clashChar.querySelector('svg')) {
      clashChar.innerHTML = buildClashChallengersSvg();
    }
  }

  _emitBotEvent(eventType, detail = {}) {
    if (this.companionBotView && typeof this.companionBotView.handleGameEvent === 'function') {
      this.companionBotView.handleGameEvent(eventType, detail);
    }
  }

  switchArchiveTab(tab = 'cards') {
    const normalized = tab === 'collection' ? 'cards' : tab;
    this._activeArchiveTab = normalized;
    const isVi = this._isVi();
    this.$$('[data-archive-tab]').forEach(btn => {
      const k = btn.dataset.archiveTab;
      btn.classList.toggle('is-active', k === normalized);
      if (k === 'cards') btn.textContent = isVi ? '🃏 Thẻ bài (Cards)' : '🃏 Cards';
      if (k === 'items') btn.textContent = isVi ? '🧿 Vật phẩm (Items)' : '🧿 Items';
    });

    const invList = this.$('#invList');
    const invItemsPanel = this.$('#invItemsPanel');
    const invDetail = this.$('#invDetail');
    if (invDetail) invDetail.hidden = true;
    if (invList) invList.hidden = normalized !== 'cards';
    if (invItemsPanel) invItemsPanel.hidden = normalized !== 'items';

    if (normalized === 'cards' && typeof this.onRenderInventory === 'function') {
      this.onRenderInventory();
    }
    if (normalized === 'items') {
      this.renderInventoryItems();
    }
  }

  renderInventoryItems() {
    const pm = this.userProfileModel;
    const isVi = this._isVi();
    const summaryBar = this.$('#invItemsSummaryBar');
    if (summaryBar && pm) {
      summaryBar.replaceChildren();
      [
        `🎫 ${isVi ? 'Vé Nâng Cấp' : 'Upgrade Tickets'}: ${this._getUpgradeTicketsCount()}`,
        `🎟️ ${isVi ? 'Vé Quay X10' : '10X Tickets'}: ${pm.getTicketsX10()}`,
        `🧪 ${isVi ? 'Bình Hồi Tim' : 'Heart Potions'}: ${pm.getHeartPotions()}`,
        `🧿 ${isVi ? 'Tổng Bùa' : 'Total Charms'}: ${pm.getTotalOwnedCharms()}`,
        `❤️ ${pm.getHearts()}/${pm.getMaxHearts()}`
      ].forEach(txt => {
        const pill = document.createElement('span');
        pill.className = 'pb-stat-pill';
        pill.textContent = txt;
        summaryBar.appendChild(pill);
      });
    }
    this.renderCharmVault();
  }

  switchAchievementsTab(tab = 'codex') {
    this._activeAchTab = tab;
    const isVi = this._isVi();
    this.$$('[data-ach-tab]').forEach(btn => {
      const k = btn.dataset.achTab;
      btn.classList.toggle('is-active', k === tab);
      if (k === 'codex') btn.textContent = isVi ? '📖 Bộ sưu tập (Codex)' : '📖 Codex';
      if (k === 'badges') btn.textContent = isVi ? '🏅 Huy hiệu (Badges)' : '🏅 Badges';
    });

    const invCodex = this.$('#invCodex');
    const invBadges = this.$('#invBadges');
    if (invCodex) invCodex.hidden = tab !== 'codex';
    if (invBadges) invBadges.hidden = tab !== 'badges';

    if (tab === 'codex') this.renderCodex();
    if (tab === 'badges') this.renderBadgesStandalone();
  }

  renderBadgesStandalone() {
    const container = this.$('#invBadges');
    if (!container || !this.userProfileModel) return;
    container.replaceChildren();
    this._renderBadgesTab(container, this.userProfileModel, this._isVi(), { standalone: true });
  }

  switchShopTab(tab = 'items') {
    const normalized = tab === 'charms' ? 'items' : tab;
    this._activeShopTab = normalized;
    const isVi = this._isVi();
    this.$$('[data-shop-tab]').forEach(btn => {
      const k = btn.dataset.shopTab;
      btn.classList.toggle('is-active', k === normalized);
      if (k === 'items') btn.textContent = isVi ? '🛍️ Quầy vật phẩm' : '🛍️ Item Shop';
      if (k === 'market') btn.textContent = isVi ? '⚒️ Chợ / Rèn & Bán thẻ' : '⚒️ Market / Forge';
    });

    const itemsPanel = this.$('#shopItemsPanel');
    const marketPanel = this.$('#invMarket');
    if (itemsPanel) itemsPanel.hidden = normalized !== 'items';
    if (marketPanel) marketPanel.hidden = normalized !== 'market';

    if (normalized === 'items') {
      this.renderShop();
    } else if (normalized === 'market') {
      this.renderMarketForge();
    }
  }

  // =========================================================================
  // 1. SHOP VIEW (#shopView)
  // =========================================================================
  openShop() {
    if (typeof this.onNavigateTab === 'function') {
      this.onNavigateTab('shop');
      return;
    }
    const dlg = this.$('#shopDlg');
    if (dlg) {
      this.renderShop();
      if (!dlg.open) dlg.showModal();
    } else {
      this.renderShop();
    }
  }

  renderShop() {
    const pm = this.userProfileModel;
    const isVi = this._isVi();
    const titleEl = this.$('#shopDlgTitle');
    if (titleEl) titleEl.textContent = isVi ? '🛒 Cửa Hàng Định Mệnh' : '🛒 Fate Shop';

    const summary = this.$('#shopSummaryBar');
    if (summary) {
      const discount = pm.getEconomyDiscountPct();
      const buff = pm.getLuckBuff();
      summary.replaceChildren();
      [
        `💎 ${pm.getGems().toLocaleString('en-US')}`,
        `🎟️ ${isVi ? 'Vé X10' : '10X Tickets'}: ${pm.getTicketsX10()}`,
        `🧪 ${isVi ? 'Bình Tim' : 'Potions'}: ${pm.getHeartPotions()}`,
        `❤️ ${pm.getHearts()}/${pm.getMaxHearts()}`,
        discount > 0 ? `💰 -${discount}%` : null,
        buff ? `🍀 +${buff.bonusPct}% (${buff.remainingSpins})` : null
      ].filter(Boolean).forEach(txt => {
        const pill = document.createElement('span');
        pill.className = 'pb-stat-pill';
        pill.textContent = txt;
        summary.appendChild(pill);
      });
    }

    const grid = this.$('#shopItemsGrid');
    if (!grid) return;
    grid.replaceChildren();

    const ordered = ['ticket_x10', 'charm_basic', 'charm_advanced', 'charm_x2', 'heart_potion'];
    ordered.forEach(id => {
      const item = SHOP_ITEMS[id];
      const card = document.createElement('div');
      card.className = 'pb-card' + (id === 'ticket_x10' ? ' is-featured' : '');

      const head = document.createElement('div');
      head.className = 'pb-card-head';
      const ico = document.createElement('span');
      ico.className = 'pb-card-ico';
      ico.textContent = item.icon;
      const nameWrap = document.createElement('div');
      const name = document.createElement('div');
      name.className = 'pb-card-title';
      name.textContent = isVi ? item.nameVi : item.nameEn;
      const desc = document.createElement('div');
      desc.className = 'pb-card-desc';
      desc.textContent = isVi ? item.descVi : item.descEn;
      nameWrap.append(name, desc);
      head.append(ico, nameWrap);

      const foot = document.createElement('div');
      foot.className = 'pb-card-foot';

      if (id === 'ticket_x10') {
        const p1 = pm.getTicketX10Price(1);
        const p5 = pm.getTicketX10Price(5);
        const b1 = document.createElement('button');
        b1.type = 'button';
        b1.className = 'btn pb-buy-btn';
        b1.textContent = `${isVi ? 'Mua x1' : 'Buy x1'} · ${p1.toLocaleString('en-US')} 💎`;
        b1.onclick = () => this._handleBuy('ticket_x10', 1);

        const b5 = document.createElement('button');
        b5.type = 'button';
        b5.className = 'btn ghost pb-buy-btn';
        b5.textContent = `${isVi ? 'Mua x5' : 'Buy x5'} · ${p5.toLocaleString('en-US')} 💎`;
        b5.onclick = () => this._handleBuy('ticket_x10', 5);
        foot.append(b1, b5);
      } else if (id === 'heart_potion') {
        const bBuy = document.createElement('button');
        bBuy.type = 'button';
        bBuy.className = 'btn pb-buy-btn';
        bBuy.textContent = `${isVi ? 'Mua' : 'Buy'} · ${item.price} 💎`;
        bBuy.onclick = () => this._handleBuy('heart_potion', 1);

        const bUse = document.createElement('button');
        bUse.type = 'button';
        bUse.className = 'btn ghost pb-buy-btn';
        bUse.textContent = isVi ? `Uống (+1 ❤️)` : `Use (+1 ❤️)`;
        bUse.disabled = pm.getHeartPotions() < 1 || pm.getHearts() >= pm.getMaxHearts();
        bUse.onclick = () => {
          const r = pm.useHeartPotion({ allowDirectBuy: false });
          if (r.success) {
            this._chime();
            this._toast(isVi ? `❤️ Đã hồi +1 Tim (${r.hearts}/${pm.getMaxHearts()})!` : `❤️ Restored +1 Heart (${r.hearts}/${pm.getMaxHearts()})!`);
            this.renderShop();
            this.refreshAllBadges();
          } else {
            this._toast(isVi ? 'Không thể dùng Bình Hồi Tim lúc này.' : 'Cannot use Heart Potion right now.');
          }
        };
        foot.append(bBuy, bUse);
      } else {
        const ownedCount = typeof pm.getOwnedCharmCount === 'function' ? pm.getOwnedCharmCount(id) : 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn pb-buy-btn';
        btn.textContent = `${isVi ? 'Mua vào Kho' : 'Buy to Vault'} · ${item.price} 💎`;
        btn.onclick = () => this._handleBuy(id, 1);
        const ownedPill = document.createElement('span');
        ownedPill.className = 'pb-stat-pill charm-owned-pill';
        ownedPill.textContent = isVi ? `Trong kho: ${ownedCount}` : `Owned: ${ownedCount}`;
        foot.append(btn, ownedPill);
      }

      card.append(head, foot);
      grid.appendChild(card);
    });

    this.renderShopBotCosmetics();
  }

  renderShopBotCosmetics() {
    const grid = this.$('#shopBotCosmeticsGrid');
    if (!grid || !this.companionBotModel) return;
    const isVi = this._isVi();
    const titleEl = this.$('#shopBotCosmeticsTitle');
    if (titleEl) {
      titleEl.textContent = isVi ? '🤖 Thời trang & Phụ kiện cho Lumi' : '🤖 Lumi Wardrobe & Skins';
    }
    grid.replaceChildren();
    const bot = this.companionBotModel;
    const list = [...BOT_ITEMS]
      .filter(i => !i.defaultOwned)
      .sort((a, b) => Number(bot.isOwned(a.id)) - Number(bot.isOwned(b.id)))
      .slice(0, 12);

    list.forEach(item => {
      const owned = bot.isOwned(item.id);
      const card = document.createElement('div');
      card.className = `bot-shop-card rar-${item.rarity}` + (owned ? ' is-owned' : '');

      const head = document.createElement('div');
      head.className = 'bot-shop-head';
      const lbl = BOT_SLOT_LABELS[item.slot] || { icon: '✨' };
      head.innerHTML = `<span class="bot-shop-name">${lbl.icon} ${isVi ? item.nameVi : item.nameEn}</span><span class="bot-rar-tag">${item.rarity.toUpperCase()}</span>`;

      const foot = document.createElement('div');
      foot.className = 'bot-shop-foot';
      if (owned) {
        const eqBtn = document.createElement('button');
        eqBtn.type = 'button';
        eqBtn.className = 'btn ghost sm';
        const isEq = bot.getState().equipped?.[item.slot] === item.id;
        eqBtn.textContent = isEq ? (isVi ? '✓ Đang dùng' : '✓ Equipped') : (isVi ? 'Trang bị' : 'Equip');
        eqBtn.disabled = isEq;
        eqBtn.onclick = () => {
          bot.equipItem(item.id);
          this._emitBotEvent('cosmetic_equip', { item });
          this.renderShopBotCosmetics();
        };
        foot.appendChild(eqBtn);
      } else {
        const bGem = document.createElement('button');
        bGem.type = 'button';
        bGem.className = 'btn sm';
        bGem.textContent = `${item.priceGems} 💎`;
        bGem.onclick = () => this._handleBuyCosmetic(item.id, 'gems');

        const bDust = document.createElement('button');
        bDust.type = 'button';
        bDust.className = 'btn ghost sm';
        bDust.textContent = `${item.priceDust} ✨`;
        bDust.onclick = () => this._handleBuyCosmetic(item.id, 'dust');

        foot.append(bGem, bDust);
      }
      card.append(head, foot);
      grid.appendChild(card);
    });
  }

  _handleBuyCosmetic(itemId, currency) {
    if (this._buyingCosmetic || !this.companionBotModel) return;
    this._buyingCosmetic = true;
    try {
      const isVi = this._isVi();
      const r = this.companionBotModel.buyItem(itemId, currency);
      if (!r.success) {
        this._toast(r.error === 'not_enough_dust'
          ? (isVi ? '✨ Không đủ Fate Dust!' : '✨ Not enough Fate Dust!')
          : (isVi ? '💎 Không đủ Gem!' : '💎 Not enough Gems!'));
        return;
      }
      this._chime();
      this._toast(isVi ? `🎉 Đã mở khóa & trang bị ${r.item.nameVi}!` : `🎉 Unlocked & equipped ${r.item.nameEn}!`);
      this._emitBotEvent('cosmetic_buy', { item: r.item });
      this.renderShop();
      this.refreshAllBadges();
    } finally {
      this._buyingCosmetic = false;
    }
  }

  _handleBuy(itemId, qty) {
    const isVi = this._isVi();
    const res = this.userProfileModel.buyShopItem(itemId, qty);
    if (!res.success) {
      this._toast(isVi
        ? `💎 Không đủ Gem! (Cần ${res.cost?.toLocaleString('en-US') || 0} 💎)`
        : `💎 Not enough Gems! (Need ${res.cost?.toLocaleString('en-US') || 0} 💎)`);
      return;
    }
    this._chime();
    const item = SHOP_ITEMS[itemId];
    if (res.storedInVault) {
      this._toast(isVi
        ? `🧿 Đã thêm ${qty}× ${item.nameVi} vào Kho Bùa (chưa kích hoạt)!`
        : `🧿 Stored ${qty}× ${item.nameEn} in My Charms (not activated yet)!`);
    } else {
      this._toast(isVi
        ? `✅ Đã mua ${qty}× ${item.nameVi}!`
        : `✅ Purchased ${qty}× ${item.nameEn}!`);
    }
    this.switchShopTab(this._activeShopTab || 'items');
    this.refreshAllBadges();
  }

  renderCharmVault() {
    const pm = this.userProfileModel;
    const isVi = this._isVi();
    const activeWrap = this.$('#charmVaultActive');
    const grid = this.$('#charmVaultGrid');
    if (!grid || !pm) return;

    const active = typeof pm.getActiveCharm === 'function' ? pm.getActiveCharm() : pm.getLuckBuff();
    const owned = typeof pm.getOwnedCharms === 'function' ? pm.getOwnedCharms() : {};

    if (activeWrap) {
      activeWrap.replaceChildren();
      if (active) {
        const box = document.createElement('div');
        box.className = 'charm-active-banner is-active';
        const nm = isVi ? (active.nameVi || active.name) : (active.nameEn || active.name);
        box.innerHTML = `<span class="charm-active-ico">🍀</span><div><strong>${isVi ? 'Đang kích hoạt:' : 'Active Charm:'} ${nm}</strong><div class="pb-card-desc">+${active.luckBonus ?? active.bonusPct}% Luck · ${isVi ? `Còn lại ${active.remainingSpins} lượt quay` : `${active.remainingSpins} spins remaining`}</div></div>`;
        activeWrap.appendChild(box);
      } else {
        const box = document.createElement('div');
        box.className = 'charm-active-banner is-empty';
        box.innerHTML = `<span class="charm-active-ico">🧿</span><div><strong>${isVi ? 'Chưa có bùa nào đang kích hoạt' : 'No charm currently active'}</strong><div class="pb-card-desc">${isVi ? 'Chọn bùa trong kho bên dưới để kích hoạt hiệu ứng tăng Luck.' : 'Activate a charm from your vault below to apply its Luck bonus.'}</div></div>`;
        activeWrap.appendChild(box);
      }
    }

    grid.replaceChildren();

    // Real Upgrade Ticket item card inside Inventory -> Vật phẩm (Items)
    const upTickets = this._getUpgradeTicketsCount();
    const upCard = document.createElement('div');
    upCard.className = 'pb-card charm-vault-card upgrade-ticket-vault-card' + (upTickets > 0 ? ' is-featured' : ' is-empty');
    upCard.dataset.itemId = 'upgrade_tickets';
    const upHead = document.createElement('div');
    upHead.className = 'pb-card-head';
    const upIco = document.createElement('span');
    upIco.className = 'pb-card-ico';
    upIco.textContent = '🎫';
    const upWrap = document.createElement('div');
    const upTitle = document.createElement('div');
    upTitle.className = 'pb-card-title';
    upTitle.textContent = isVi ? 'Vé Nâng Cấp' : 'Upgrade Tickets';
    const upDesc = document.createElement('div');
    upDesc.className = 'pb-card-desc';
    upDesc.textContent = isVi
      ? 'Dùng để nâng cấp cấp độ vòng quay (Lv.1–10)'
      : 'Used to upgrade roulette level (Lv.1–10)';
    upWrap.append(upTitle, upDesc);
    upHead.append(upIco, upWrap);

    const upFoot = document.createElement('div');
    upFoot.className = 'pb-card-foot';
    const upCountPill = document.createElement('span');
    upCountPill.className = 'pb-stat-pill charm-count-pill';
    upCountPill.id = 'invUpgradeTicketCount';
    upCountPill.textContent = `×${upTickets}`;
    const btnOpenUp = document.createElement('button');
    btnOpenUp.type = 'button';
    btnOpenUp.className = 'btn pb-buy-btn';
    btnOpenUp.id = 'btnInvOpenUpgradeBlock';
    btnOpenUp.textContent = isVi ? '⬆️ Mở Khối Nâng Cấp' : '⬆️ Open Upgrade Block';
    btnOpenUp.onclick = () => {
      if (typeof this.onOpenUpgrade === 'function') this.onOpenUpgrade();
    };
    upFoot.append(upCountPill, btnOpenUp);
    upCard.append(upHead, upFoot);
    grid.appendChild(upCard);

    ['charm_basic', 'charm_advanced', 'charm_x2'].forEach(id => {
      const item = SHOP_ITEMS[id];
      if (!item) return;
      const count = Math.max(0, Math.floor(Number(owned[id]) || 0));
      const isCurrent = Boolean(active && active.id === id);

      const card = document.createElement('div');
      card.className = 'pb-card charm-vault-card' + (isCurrent ? ' is-featured' : '') + (count === 0 ? ' is-empty' : '');
      card.dataset.charmId = id;

      const head = document.createElement('div');
      head.className = 'pb-card-head';
      const ico = document.createElement('span');
      ico.className = 'pb-card-ico';
      ico.textContent = item.icon;
      const wrap = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'pb-card-title';
      title.textContent = isVi ? item.nameVi : item.nameEn;
      const desc = document.createElement('div');
      desc.className = 'pb-card-desc';
      desc.textContent = `+${item.luckBonus}% Luck · ${item.spins} ${isVi ? 'lượt quay' : 'spins'}`;
      wrap.append(title, desc);
      head.append(ico, wrap);

      const foot = document.createElement('div');
      foot.className = 'pb-card-foot';

      const countPill = document.createElement('span');
      countPill.className = 'pb-stat-pill charm-count-pill';
      countPill.textContent = `×${count}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = count > 0 ? 'btn pb-buy-btn charm-activate-btn' : 'btn ghost pb-buy-btn charm-activate-btn';
      btn.disabled = count < 1;
      btn.textContent = isCurrent
        ? (isVi ? 'Cộng dồn (+lượt)' : 'Stack (+spins)')
        : (isVi ? 'Kích hoạt' : 'Activate');
      btn.onclick = () => this._handleActivateCharm(id);

      foot.append(countPill, btn);
      card.append(head, foot);
      grid.appendChild(card);
    });
  }

  _openCharmConfirm({ title, message, confirmLabel, cancelLabel, onConfirm }) {
    const dlg = this.$('#charmConfirmDlg');
    const titleEl = this.$('#charmConfirmTitle');
    const textEl = this.$('#charmConfirmText');
    const btnOk = this.$('#btnCharmConfirm');
    const btnCancel = this.$('#btnCharmCancel');
    if (!dlg || !btnOk || !btnCancel) {
      if (typeof confirm === 'function' && confirm(message)) onConfirm();
      return;
    }
    if (titleEl) titleEl.textContent = title;
    if (textEl) textEl.textContent = message;
    btnOk.textContent = confirmLabel;
    btnCancel.textContent = cancelLabel;
    btnCancel.onclick = () => {
      try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
    };
    btnOk.onclick = () => {
      try { dlg.close(); } catch (_) { dlg.removeAttribute('open'); }
      onConfirm();
    };
    if (!dlg.open && typeof dlg.showModal === 'function') {
      dlg.showModal();
    }
  }

  _handleActivateCharm(charmId) {
    const pm = this.userProfileModel;
    const isVi = this._isVi();
    const res = pm.activateCharmFromVault(charmId, { mode: 'auto' });

    if (res.needsConfirm) {
      const curName = isVi ? (res.currentCharm.nameVi || res.currentCharm.name) : (res.currentCharm.nameEn || res.currentCharm.name);
      const nextName = isVi ? res.nextCharm.nameVi : res.nextCharm.nameEn;

      if (res.action === 'stack') {
        this._openCharmConfirm({
          title: isVi ? '🧿 Cộng dồn Bùa đang dùng?' : '🧿 Stack Active Charm?',
          message: isVi
            ? `Bùa "${curName}" đang kích hoạt (còn ${res.currentCharm.remainingSpins} lượt). Bạn có muốn cộng dồn thêm ${res.nextCharm.spins} lượt không? (Tổng: ${res.currentCharm.remainingSpins + res.nextCharm.spins} lượt)`
            : `"${curName}" is already active (${res.currentCharm.remainingSpins} spins left). Stack +${res.nextCharm.spins} spins? (Total: ${res.currentCharm.remainingSpins + res.nextCharm.spins} spins)`,
          confirmLabel: isVi ? 'Cộng dồn ngay' : 'Stack Spins',
          cancelLabel: isVi ? 'Hủy' : 'Cancel',
          onConfirm: () => {
            const done = pm.activateCharmFromVault(charmId, { mode: 'stack' });
            if (done.success) {
              this._chime();
              this._toast(isVi
                ? `🍀 Đã cộng dồn ${nextName}! Còn ${done.activeCharm.remainingSpins} lượt.`
                : `🍀 Stacked ${nextName}! ${done.activeCharm.remainingSpins} spins left.`);
              this.renderInventoryItems();
              this.refreshAllBadges();
            }
          }
        });
      } else {
        this._openCharmConfirm({
          title: isVi ? '⚠️ Thay thế Bùa đang kích hoạt?' : '⚠️ Replace Active Charm?',
          message: isVi
            ? `Bùa "${curName}" (còn ${res.currentCharm.remainingSpins} lượt, +${res.currentCharm.luckBonus}% Luck) sẽ bị thay thế bởi "${nextName}" (+${res.nextCharm.luckBonus}% Luck, ${res.nextCharm.spins} lượt). Bạn có chắc chắn muốn thay thế?`
            : `"${curName}" (${res.currentCharm.remainingSpins} spins left, +${res.currentCharm.luckBonus}% Luck) will be replaced by "${nextName}" (+${res.nextCharm.luckBonus}% Luck, ${res.nextCharm.spins} spins). Continue?`,
          confirmLabel: isVi ? 'Thay thế bùa' : 'Replace Charm',
          cancelLabel: isVi ? 'Giữ bùa cũ' : 'Keep Current',
          onConfirm: () => {
            const done = pm.activateCharmFromVault(charmId, { mode: 'replace' });
            if (done.success) {
              this._chime();
              this._toast(isVi
                ? `🔄 Đã thay bằng ${nextName} (+${done.activeCharm.luckBonus}% Luck · ${done.activeCharm.remainingSpins} lượt)!`
                : `🔄 Replaced with ${nextName} (+${done.activeCharm.luckBonus}% Luck · ${done.activeCharm.remainingSpins} spins)!`);
              this.renderInventoryItems();
              this.refreshAllBadges();
            }
          }
        });
      }
      return;
    }

    if (!res.success) {
      this._toast(isVi ? 'Không còn bùa này trong kho!' : 'No charm available in vault!');
      return;
    }

    const item = SHOP_ITEMS[charmId];
    this._chime();
    this._toast(isVi
      ? `🍀 Đã kích hoạt ${item.nameVi} (+${item.luckBonus}% Luck · ${item.spins} lượt)!`
      : `🍀 Activated ${item.nameEn} (+${item.luckBonus}% Luck · ${item.spins} spins)!`);
    this.renderInventoryItems();
    this.refreshAllBadges();
  }

  // =========================================================================
  // 2. SKILL TREE VIEW (#skillTreeView — RPG / PvP Connected Track Layout)
  // =========================================================================
  openSkillTree() {
    const dlg = this.$('#skillTreeDlg');
    this.renderSkillTree();
    if (dlg && !dlg.open && typeof dlg.showModal === 'function') {
      dlg.showModal();
    }
  }

  _formatNodeBonusPreview(branch, level) {
    if (level <= 0) return branch.formatLevel(0);
    return branch.formatLevel(level);
  }

  renderSkillTree() {
    const pm = this.userProfileModel;
    const isVi = this._isVi();
    const titleEl = this.$('#skillTreeDlgTitle');
    if (titleEl) titleEl.textContent = isVi ? '🌳 Cây Kỹ Năng (Skill Tree)' : '🌳 Skill Tree';

    const sp = pm.getUnspentSP();
    const totalAvailable = SKILL_BRANCHES.reduce((sum, b) => sum + (Number(b.maxLevel) || 5), 0);
    const totalUnlocked = SKILL_BRANCHES.reduce((sum, b) => sum + Math.min(Number(b.maxLevel) || 5, pm.getSkillLevel(b.id)), 0);
    const overallPct = totalAvailable > 0 ? Math.round((totalUnlocked / totalAvailable) * 100) : 0;

    const summary = this.$('#skillSummaryBar');
    if (summary) {
      summary.replaceChildren();
      const topRow = document.createElement('div');
      topRow.className = 'skill-status-metrics';
      [
        { text: isVi ? `✨ ${sp} SP khả dụng` : `✨ ${sp} SP available`, cls: 'is-gold' },
        { text: isVi ? `${totalUnlocked} / ${totalAvailable} unlocked (${overallPct}%)` : `${totalUnlocked} / ${totalAvailable} unlocked (${overallPct}%)`, cls: 'is-cyan' },
        { text: `🍀 +${pm.getLuckSkillBonus()}% / 10% max`, cls: '' },
        { text: `❤️ Max: ${pm.getMaxHearts()}`, cls: '' }
      ].forEach(info => {
        const pill = document.createElement('span');
        pill.className = `pb-stat-pill ${info.cls}`.trim();
        pill.textContent = info.text;
        topRow.appendChild(pill);
      });

      const progBar = document.createElement('div');
      progBar.className = 'pb-progress-bar skill-overall-progress';
      const fill = document.createElement('i');
      fill.style.width = `${overallPct}%`;
      progBar.appendChild(fill);

      summary.append(topRow, progBar);
    }

    const grid = this.$('#skillBranchesGrid');
    if (!grid) return;
    grid.replaceChildren();

    SKILL_BRANCHES.forEach(branch => {
      const maxLv = Number(branch.maxLevel) || 5;
      const lv = Math.max(0, Math.min(maxLv, pm.getSkillLevel(branch.id)));
      const isMax = lv >= maxLv;

      const trackCard = document.createElement('div');
      trackCard.className = 'skill-branch-track' + (isMax ? ' is-max' : '');
      trackCard.dataset.branchId = branch.id;

      // Branch Header
      const head = document.createElement('div');
      head.className = 'skill-branch-head';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'skill-branch-title-wrap';
      titleWrap.innerHTML = `<span class="pb-card-ico">${branch.icon}</span><div><div class="pb-card-title">${isVi ? branch.nameVi : branch.nameEn}</div><div class="pb-card-desc">${isVi ? branch.descVi : branch.descEn}</div></div>`;
      const curPill = document.createElement('span');
      curPill.className = 'skill-branch-level-pill';
      curPill.textContent = `Lv.${lv}/${maxLv} · ${branch.formatLevel(lv)}`;
      head.append(titleWrap, curPill);

      // Connected Track 1 -> 2 -> 3 -> 4 -> 5
      const trackRow = document.createElement('div');
      trackRow.className = 'skill-node-track';

      for (let i = 1; i <= maxLv; i++) {
        const isUnlocked = i <= lv;
        const isNext = i === lv + 1 && !isMax;
        const stateCls = isUnlocked ? 'is-unlocked' : (isNext ? 'is-next' : 'is-locked');

        const node = document.createElement('div');
        node.className = `skill-node ${stateCls}`;
        node.dataset.level = String(i);

        const iconEl = document.createElement('div');
        iconEl.className = 'skill-node-icon';
        iconEl.textContent = branch.icon;

        const lvlPill = document.createElement('span');
        lvlPill.className = 'skill-node-lvl';
        lvlPill.textContent = `Lv.${i}/${maxLv}`;

        const bonusEl = document.createElement('div');
        bonusEl.className = 'skill-node-bonus';
        bonusEl.textContent = this._formatNodeBonusPreview(branch, i);

        const statusEl = document.createElement('div');
        statusEl.className = 'skill-node-status';
        if (isUnlocked) {
          statusEl.textContent = isVi ? '✓ Đã mở khóa' : '✓ Unlocked';
        } else if (isNext) {
          statusEl.textContent = isVi ? 'Tiếp theo' : 'Next tier';
        } else {
          statusEl.textContent = isVi ? `Cần Lv.${i - 1}` : `Req. Lv.${i - 1}`;
        }

        node.append(iconEl, lvlPill, bonusEl, statusEl);

        if (isNext) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn sm skill-upgrade-btn';
          btn.disabled = sp < 1 || this._upgradingSkill;
          btn.textContent = isVi ? 'Nâng cấp (1 SP)' : 'Upgrade (1 SP)';
          btn.onclick = () => {
            if (this._upgradingSkill) return;
            this._upgradingSkill = true;
            btn.disabled = true;
            try {
              const r = pm.upgradeSkillNode(branch.id);
              if (r && r.success) {
                if (this.audioView && typeof this.audioView.playSkillUpgrade === 'function') this.audioView.playSkillUpgrade();
                else this._chime();
                this._toast(isVi
                  ? `🌳 Đã nâng ${branch.nameVi} lên cấp ${r.level}!`
                  : `🌳 Upgraded ${branch.nameEn} to Lv.${r.level}!`);
                this._emitBotEvent('skill_upgrade', { branch, level: r.level });
                this.renderSkillTree();
                this.refreshAllBadges();
              } else {
                this._toast(isVi ? '✨ Không đủ SP hoặc đã đạt cấp tối đa!' : '✨ Not enough SP or already maxed!');
                this.renderSkillTree();
              }
            } finally {
              this._upgradingSkill = false;
            }
          };
          node.appendChild(btn);
        }

        trackRow.appendChild(node);

        if (i < maxLv) {
          const connector = document.createElement('div');
          connector.className = 'skill-connector' + (i < lv ? ' is-active' : (i === lv ? ' is-next' : ''));
          connector.setAttribute('aria-hidden', 'true');
          trackRow.appendChild(connector);
        }
      }

      trackCard.append(head, trackRow);
      grid.appendChild(trackCard);
    });
  }

  // =========================================================================
  // 3. QUESTS VIEW (#questsView — 3 Tabs: Check-In / Daily / Weekly)
  // =========================================================================
  openQuests() {
    const dlg = this.$('#questDlg');
    if (this.userProfileModel && typeof this.userProfileModel.ensureQuestResets === 'function') {
      this.userProfileModel.ensureQuestResets();
    }
    this.renderQuests();
    if (dlg && !dlg.open && typeof dlg.showModal === 'function') {
      dlg.showModal();
    }
  }

  renderQuests() {
    const pm = this.userProfileModel;
    const isVi = this._isVi();
    pm.ensureQuestResets();

    const titleEl = this.$('#questDlgTitle');
    if (titleEl) titleEl.textContent = isVi ? '🎁 Điểm Danh & Nhiệm Vụ' : '🎁 Check-In & Quests';

    this.$$('[data-quest-tab]').forEach(btn => {
      const k = btn.dataset.questTab;
      btn.classList.toggle('is-active', k === this._activeQuestTab);
      if (k === 'checkin') btn.textContent = isVi ? '📅 Điểm danh 7 ngày' : '📅 7-Day Check-In';
      if (k === 'daily') btn.textContent = isVi ? '☀️ Nhiệm vụ Ngày' : '☀️ Daily Quests';
      if (k === 'weekly') btn.textContent = isVi ? '🗓️ Nhiệm vụ Tuần' : '🗓️ Weekly Quests';
      if (k === 'badges') btn.textContent = isVi ? '🏅 Huy hiệu' : '🏅 Badges';
    });

    const content = this.$('#questTabContent');
    if (!content) return;
    content.replaceChildren();

    if (this._activeQuestTab === 'checkin') {
      this._renderCheckInTab(content, pm, isVi);
    } else if (this._activeQuestTab === 'daily') {
      this._renderQuestListTab(content, DAILY_QUEST_DEFS, pm.phaseB.daily_quests, pm, isVi, 'daily');
    } else if (this._activeQuestTab === 'weekly') {
      this._renderQuestListTab(content, WEEKLY_QUEST_DEFS, pm.phaseB.weekly_quests, pm, isVi, 'weekly');
    } else {
      this._renderBadgesTab(content, pm, isVi);
    }
  }

  _renderBadgesTab(container, pm, isVi, { standalone = false } = {}) {
    const rerenderBadges = () => {
      if (standalone) this.renderBadgesStandalone();
      else this.renderQuests();
    };
    const bs = pm.getBadgesState();
    const unlockedCount = BADGES.filter(b => Boolean(bs.unlocked[b.id])).length;
    const totalCount = BADGES.length;
    const pct = Math.round((unlockedCount / totalCount) * 100);

    // Progress header
    const progWrap = document.createElement('div');
    progWrap.className = 'badge-progress-wrap';
    const progTop = document.createElement('div');
    progTop.className = 'badge-progress-top';
    const progTitle = document.createElement('span');
    progTitle.className = 'pb-stat-pill';
    progTitle.textContent = isVi
      ? `🏅 Đã mở khóa: ${unlockedCount} / ${totalCount} (${pct}%)`
      : `🏅 Unlocked: ${unlockedCount} / ${totalCount} (${pct}%)`;
    const eq = pm.getEquippedBadge();
    const eqPill = document.createElement('span');
    eqPill.className = 'pb-stat-pill';
    eqPill.textContent = eq
      ? (isVi ? `Đang gắn: ${eq.icon} ${eq.name_vi}` : `Equipped: ${eq.icon} ${eq.name_en}`)
      : (isVi ? 'Chưa gắn huy hiệu' : 'No badge equipped');
    progTop.append(progTitle, eqPill);

    const bar = document.createElement('div');
    bar.className = 'pb-progress-bar';
    const fill = document.createElement('i');
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    progWrap.append(progTop, bar);
    container.appendChild(progWrap);

    // Tier filter chips
    const filterRow = document.createElement('div');
    filterRow.className = 'badge-filter-row';
    BADGE_TIERS.forEach(t => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'pb-tab badge-tier-chip' + (this._activeBadgeTier === t.id ? ' is-active' : '');
      chip.textContent = isVi ? t.labelVi : t.labelEn;
      chip.onclick = () => {
        this._activeBadgeTier = t.id;
        rerenderBadges();
      };
      filterRow.appendChild(chip);
    });
    container.appendChild(filterRow);

    // Filtered grid
    const grid = document.createElement('div');
    grid.className = 'badges-grid';
    const filtered = this._activeBadgeTier === 'all'
      ? BADGES
      : BADGES.filter(b => b.tier === this._activeBadgeTier);

    filtered.forEach(badge => {
      const isUnlocked = Boolean(bs.unlocked[badge.id]);
      const isClaimed = Boolean(bs.claimed[badge.id]);
      const isEquipped = bs.equipped === badge.id;
      const maskSecret = badge.isSecret && !isUnlocked;

      const card = document.createElement('div');
      card.className = `badge-card tier-${badge.tier}`
        + (isUnlocked ? ' is-unlocked' : ' is-locked')
        + (isEquipped ? ' is-equipped' : '');

      const head = document.createElement('div');
      head.className = 'pb-card-head';
      const ico = document.createElement('span');
      ico.className = 'pb-card-ico';
      ico.textContent = maskSecret ? '❓' : badge.icon;

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'pb-card-title';
      title.textContent = maskSecret
        ? (isVi ? '??? (Bí ẩn)' : '??? (Secret)')
        : (isVi ? badge.name_vi : badge.name_en);

      const desc = document.createElement('div');
      desc.className = 'pb-card-desc';
      desc.textContent = maskSecret
        ? (isVi ? 'Khám phá điều kiện ẩn để mở khóa!' : 'Discover the hidden condition to unlock!')
        : (isVi ? badge.desc_vi : badge.desc_en);

      const rewardLine = document.createElement('div');
      rewardLine.className = 'badge-reward-line';
      rewardLine.textContent = `${isVi ? 'Thưởng' : 'Reward'}: ${formatBadgeReward(badge.reward, isVi)}`;

      info.append(title, desc, rewardLine);
      head.append(ico, info);

      const foot = document.createElement('div');
      foot.className = 'pb-card-foot';

      const tierPill = document.createElement('span');
      tierPill.className = `badge-tier-pill tier-${badge.tier}`;
      tierPill.textContent = badge.tier.toUpperCase();
      foot.appendChild(tierPill);

      const btns = document.createElement('div');
      btns.className = 'badge-actions';

      if (isUnlocked && !isClaimed) {
        const btnClaim = document.createElement('button');
        btnClaim.type = 'button';
        btnClaim.className = 'btn pb-buy-btn';
        btnClaim.textContent = isVi ? 'Nhận thưởng' : 'Claim';
        btnClaim.onclick = () => {
          const r = pm.claimBadgeReward(badge.id);
          if (r.success) {
            this._chime();
            this._toast(isVi
              ? `🎉 Đã nhận thưởng ${badge.name_vi}: ${formatBadgeReward(badge.reward, true)}`
              : `🎉 Claimed ${badge.name_en}: ${formatBadgeReward(badge.reward, false)}`);
            rerenderBadges();
            this.refreshAllBadges();
          }
        };
        btns.appendChild(btnClaim);
      }

      if (isUnlocked) {
        const btnEquip = document.createElement('button');
        btnEquip.type = 'button';
        btnEquip.className = isEquipped ? 'btn ghost pb-buy-btn' : 'btn ghost pb-buy-btn';
        btnEquip.textContent = isEquipped
          ? (isVi ? '✅ Đang gắn' : '✅ Equipped')
          : (isVi ? 'Gắn lên Profile' : 'Equip');
        btnEquip.onclick = () => {
          pm.equipBadge(isEquipped ? null : badge.id);
          this._chime();
          this._toast(isEquipped
            ? (isVi ? 'Đã gỡ huy hiệu khỏi Profile.' : 'Unequipped badge.')
            : (isVi ? `🏅 Đã gắn ${badge.icon} ${badge.name_vi} lên Profile!` : `🏅 Equipped ${badge.icon} ${badge.name_en}!`));
          rerenderBadges();
          this.refreshAllBadges();
        };
        btns.appendChild(btnEquip);
      }

      foot.appendChild(btns);
      card.append(head, foot);
      grid.appendChild(card);
    });

    container.appendChild(grid);
  }

  _renderCheckInTab(container, pm, isVi) {
    const ci = pm.getCheckInState();
    const canClaim = pm.canClaimCheckIn();
    const grid = document.createElement('div');
    grid.className = 'checkin-grid';

    CHECK_IN_REWARDS.forEach(r => {
      const cell = document.createElement('div');
      const isDone = r.day <= ci.streakDay && !(ci.streakDay === 7 && canClaim);
      const isNext = canClaim && ((ci.streakDay >= 7 ? 1 : ci.streakDay + 1) === r.day);
      cell.className = 'checkin-cell'
        + (r.day === 7 ? ' is-day7' : '')
        + (isDone ? ' is-claimed' : '')
        + (isNext ? ' is-next' : '');

      const dayEl = document.createElement('div');
      dayEl.className = 'checkin-day';
      dayEl.textContent = isVi ? `Ngày ${r.day}` : `Day ${r.day}`;
      const ico = document.createElement('div');
      ico.className = 'checkin-ico';
      ico.textContent = r.icon;
      const lbl = document.createElement('div');
      lbl.className = 'checkin-lbl';
      lbl.textContent = isVi ? r.labelVi : r.labelEn;

      cell.append(dayEl, ico, lbl);
      if (isDone) {
        const mark = document.createElement('span');
        mark.className = 'checkin-done';
        mark.textContent = '✓';
        cell.appendChild(mark);
      }
      grid.appendChild(cell);
    });

    const footer = document.createElement('div');
    footer.className = 'checkin-footer';
    const status = document.createElement('span');
    status.className = 'pb-stat-pill';
    status.textContent = isVi
      ? `Chuỗi hiện tại: ${ci.streakDay}/7 ngày`
      : `Current streak: ${ci.streakDay}/7 days`;

    const claimBtn = document.createElement('button');
    claimBtn.type = 'button';
    claimBtn.className = canClaim ? 'btn' : 'btn ghost';
    claimBtn.disabled = !canClaim;
    claimBtn.textContent = canClaim
      ? (isVi ? '🎁 Điểm danh nhận thưởng!' : '🎁 Claim Daily Reward!')
      : (isVi ? '✅ Hôm nay đã điểm danh' : '✅ Already claimed today');
    claimBtn.onclick = () => {
      const res = pm.claimCheckIn();
      if (res.success) {
        if (this.audioView && typeof this.audioView.playCheckInFanfare === 'function') this.audioView.playCheckInFanfare();
        else this._chime();
        this._toast(isVi
          ? `🎁 Điểm danh Ngày ${res.streakDay}: ${res.reward.labelVi}!`
          : `🎁 Day ${res.streakDay} Check-In: ${res.reward.labelEn}!`);
        if (this.cardView && typeof this.cardView.confetti === 'function') {
          this.cardView.confetti(res.streakDay === 7 ? 180 : 60, ['#ffd700', '#38bdf8', '#ffffff']);
        }
        this._emitBotEvent('checkin_claimed', { streakDay: res.streakDay, reward: res.reward });
        this.renderQuests();
        this.refreshAllBadges();
      }
    };

    footer.append(status, claimBtn);
    container.append(grid, footer);
  }

  _renderQuestListTab(container, defs, stateObj, pm, isVi, kind) {
    const meta = document.createElement('div');
    meta.className = 'pb-quest-meta';
    meta.textContent = kind === 'daily'
      ? (isVi ? `Làm mới hàng ngày · ${stateObj.dateKey}` : `Resets daily · ${stateObj.dateKey}`)
      : (isVi ? `Làm mới mỗi thứ Hai · Tuần ${stateObj.weekKey}` : `Resets every Monday · Week ${stateObj.weekKey}`);
    container.appendChild(meta);

    const list = document.createElement('div');
    list.className = 'pb-quest-list';

    defs.forEach(def => {
      const prog = Math.min(def.target, Number(stateObj.progress?.[def.id]) || 0);
      const isClaimed = Boolean(stateObj.claimed?.[def.id]);
      const isReady = prog >= def.target && !isClaimed;
      const pct = Math.min(100, Math.round((prog / def.target) * 100));

      const row = document.createElement('div');
      row.className = 'pb-quest-row' + (isClaimed ? ' is-claimed' : '') + (isReady ? ' is-ready' : '');

      const info = document.createElement('div');
      info.className = 'pb-quest-info';
      const title = document.createElement('div');
      title.className = 'pb-card-title';
      title.textContent = `${def.icon} ${isVi ? def.nameVi : def.nameEn}`;
      const reward = document.createElement('div');
      reward.className = 'pb-card-desc';
      reward.textContent = `${isVi ? 'Thưởng' : 'Reward'}: ${isVi ? def.rewardLabelVi : def.rewardLabelEn}`;

      const bar = document.createElement('div');
      bar.className = 'pb-progress-bar';
      const fill = document.createElement('i');
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);
      const progText = document.createElement('span');
      progText.className = 'pb-progress-label';
      progText.textContent = `${prog} / ${def.target}`;

      info.append(title, reward, bar, progText);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isReady ? 'btn pb-buy-btn' : 'btn ghost pb-buy-btn';
      btn.disabled = !isReady;
      btn.textContent = isClaimed
        ? (isVi ? 'Đã nhận' : 'Claimed')
        : isReady
          ? (isVi ? 'Nhận thưởng' : 'Claim')
          : `${prog}/${def.target}`;
      btn.onclick = () => {
        const res = kind === 'daily' ? pm.claimDailyQuest(def.id) : pm.claimWeeklyQuest(def.id);
        if (res.success) {
          this._chime();
          this._toast(isVi
            ? `🎉 Đã nhận thưởng: ${def.rewardLabelVi}!`
            : `🎉 Claimed: ${def.rewardLabelEn}!`);
          this._emitBotEvent(kind === 'weekly' ? 'weekly_quest_done' : 'daily_quest_done', { quest: def });
          this.renderQuests();
          this.refreshAllBadges();
        }
      };

      row.append(info, btn);
      list.appendChild(row);
    });

    container.appendChild(list);
  }

  // =========================================================================
  // 4. MUSEUM TABS: CODEX & CLASH MODE
  // =========================================================================
  switchMuseumTab(tab) {
    this._activeMuseumTab = tab;
    const isVi = this._isVi();
    this.$$('[data-museum-tab]').forEach(btn => {
      const k = btn.dataset.museumTab;
      btn.classList.toggle('is-active', k === tab);
      if (k === 'collection') btn.textContent = isVi ? '🏛️ Bộ sưu tập' : '🏛️ Collection';
      if (k === 'market') btn.textContent = isVi ? '⚒️ Chợ / Rèn' : '⚒️ Market / Forge';
      if (k === 'codex') btn.textContent = isVi ? '📖 Sổ tay (Codex)' : '📖 Codex';
      if (k === 'clash') btn.textContent = isVi ? '⚔️ Đấu Khẩu' : '⚔️ Clash Arena';
    });

    const invList = this.$('#invList');
    const invMarket = this.$('#invMarket');
    const invCodex = this.$('#invCodex');
    const invClash = this.$('#invClash');
    const invDetail = this.$('#invDetail');
    if (invDetail) invDetail.hidden = true;
    if (invList) invList.hidden = tab !== 'collection';
    if (invMarket) invMarket.hidden = tab !== 'market';
    if (invCodex) invCodex.hidden = tab !== 'codex';
    if (invClash) invClash.hidden = tab !== 'clash';

    if (tab === 'market') this.renderMarketForge();
    if (tab === 'codex') this.renderCodex();
    if (tab === 'clash') this.renderClashMode();
  }

  renderMarketForge() {
    const container = this.$('#invMarket');
    if (!container || !this.inventoryModel || !this.userProfileModel) return;
    const isVi = this._isVi();
    const pm = this.userProfileModel;
    const bot = this.companionBotModel;
    const items = this.inventoryModel.getItems();
    const dust = bot ? bot.getFateDust() : 0;

    container.replaceChildren();

    const wallet = document.createElement('div');
    wallet.className = 'pb-summary-bar';
    wallet.innerHTML = `<span class="pb-stat-pill">💎 ${pm.getGems().toLocaleString('en-US')}</span><span class="pb-stat-pill">🎫 ${this._getUpgradeTicketsCount()} ${isVi ? 'Vé Nâng Cấp' : 'Upgrade Tickets'}</span><span class="pb-stat-pill">✨ ${dust} Fate Dust</span><span class="pb-stat-pill">🃏 ${items.length} ${isVi ? 'thẻ' : 'cards'}</span>`;
    container.appendChild(wallet);

    // Section 0: Atomic Upgrade Ticket Exchange (moved from #upgradeBlockDlg into Forge)
    const hUpEx = document.createElement('h3');
    hUpEx.className = 'market-section-title';
    hUpEx.textContent = isVi ? '🎫 Đổi Thẻ Lấy Vé Nâng Cấp (Atomic Exchange)' : '🎫 Exchange Cards for Upgrade Tickets';
    container.appendChild(hUpEx);

    const upExGrid = document.createElement('div');
    upExGrid.className = 'market-grid';
    const rareCards = this._getExactRarityCards(items, 'rare');
    const epicCards = this._getExactRarityCards(items, 'epic');
    const legendaryCards = this._getExactRarityCards(items, 'legendary');
    const mythCards = this._getExactRarityCards(items, 'myth');

    [
      {
        id: 'rare_10_to_1',
        rarity: 'rare',
        count: 10,
        tickets: 1,
        have: rareCards.length,
        btnId: 'btnForgeExchangeRare',
        titleVi: '10 RARE → +1 Vé Nâng Cấp',
        titleEn: '10 RARE → +1 Upgrade Ticket',
        descVi: 'Đổi nguyên tử 10 thẻ RARE lấy 1 Vé Nâng Cấp.',
        descEn: 'Atomically exchange 10 RARE cards for 1 Upgrade Ticket.'
      },
      {
        id: 'epic_5_to_1',
        rarity: 'epic',
        count: 5,
        tickets: 1,
        have: epicCards.length,
        btnId: 'btnForgeExchangeEpic',
        titleVi: '5 EPIC → +1 Vé Nâng Cấp',
        titleEn: '5 EPIC → +1 Upgrade Ticket',
        descVi: 'Đổi nguyên tử 5 thẻ EPIC lấy 1 Vé Nâng Cấp.',
        descEn: 'Atomically exchange 5 EPIC cards for 1 Upgrade Ticket.'
      },
      {
        id: 'legendary_1_to_2',
        rarity: 'legendary',
        count: 1,
        tickets: 2,
        have: legendaryCards.length,
        btnId: 'btnForgeExchangeLegendary',
        titleVi: '1 LEGENDARY → +2 Vé Nâng Cấp',
        titleEn: '1 LEGENDARY → +2 Upgrade Tickets',
        descVi: 'Đổi nguyên tử 1 thẻ LEGENDARY lấy 2 Vé Nâng Cấp.',
        descEn: 'Atomically exchange 1 LEGENDARY card for 2 Upgrade Tickets.'
      },
      {
        id: 'myth_1_to_10',
        rarity: 'myth',
        count: 1,
        tickets: 10,
        have: mythCards.length,
        btnId: 'btnForgeExchangeMyth',
        titleVi: '1 MYTHIC → +10 Vé Nâng Cấp',
        titleEn: '1 MYTHIC → +10 Upgrade Tickets',
        descVi: 'Đổi nguyên tử 1 thẻ MYTHIC lấy 10 Vé Nâng Cấp.',
        descEn: 'Atomically exchange 1 MYTHIC card for 10 Upgrade Tickets.'
      }
    ].forEach(rec => {
      const card = document.createElement('div');
      card.className = 'market-card';
      const canEx = rec.have >= rec.count && !this._exchangingUpgradeTicket;
      card.innerHTML = `<strong>🎫 ${isVi ? rec.titleVi : rec.titleEn}</strong><div class="pb-card-desc">${isVi ? rec.descVi : rec.descEn}</div><div class="mono" style="font-size:0.72rem">${rec.have}/${rec.count} ${rec.rarity.toUpperCase()}</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = canEx ? 'btn sm' : 'btn ghost sm';
      btn.id = rec.btnId;
      btn.disabled = !canEx;
      btn.textContent = isVi ? '⚒️ Đổi vé ngay' : '⚒️ Exchange Now';
      btn.onclick = () => this._handleUpgradeTicketExchange(rec.id, rec.rarity, rec.count, rec.tickets);
      card.appendChild(btn);
      upExGrid.appendChild(card);
    });
    container.appendChild(upExGrid);

    // Section 1: Trade / Forge Recipes
    const hForge = document.createElement('h3');
    hForge.className = 'market-section-title';
    hForge.textContent = isVi ? '⚒️ Lò Rèn & Đổi Thẻ (Trade Forge)' : '⚒️ Trade Forge Recipes';
    container.appendChild(hForge);

    const forgeGrid = document.createElement('div');
    forgeGrid.className = 'market-grid';
    BOT_RECIPES.forEach(recipe => {
      const card = document.createElement('div');
      card.className = 'market-card';
      const matching = this._getMatchingCardsForRecipe(items, recipe.requiredRarity);
      const alreadyOwnedCosmetic = recipe.reward.type === 'bot_item' && bot && bot.isOwned(recipe.reward.itemId);
      const canForge = !alreadyOwnedCosmetic && matching.length >= recipe.requiredCards && dust >= recipe.dustCost;

      card.innerHTML = `<strong>${recipe.icon} ${isVi ? recipe.nameVi : recipe.nameEn}</strong><div class="pb-card-desc">${isVi ? recipe.descVi : recipe.descEn}</div><div class="mono" style="font-size:0.72rem">${matching.length}/${recipe.requiredCards} cards · ${recipe.dustCost} Dust</div>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = canForge ? 'btn sm' : 'btn ghost sm';
      btn.disabled = !canForge;
      btn.textContent = alreadyOwnedCosmetic
        ? (isVi ? '✓ Đã mở khóa' : '✓ Unlocked')
        : (isVi ? '⚒️ Rèn ngay' : '⚒️ Forge');
      btn.onclick = () => {
        const picked = matching.slice(0, recipe.requiredCards);
        if (picked.length < recipe.requiredCards) return;
        if (bot && recipe.dustCost > 0 && !bot.spendFateDust(recipe.dustCost)) {
          this._toast(isVi ? '✨ Không đủ Fate Dust!' : '✨ Not enough Fate Dust!');
          return;
        }
        picked.forEach(it => this.inventoryModel.removeItem(it.card_id || it.id, { syncRemote: true }));
        if (recipe.reward.type === 'heart_potion') pm.addHeartPotions(recipe.reward.qty || 1);
        else if (recipe.reward.type === 'ticket_x10') pm.addTicketsX10(recipe.reward.qty || 1);
        else if (recipe.reward.type === 'charm_basic') pm.activateLuckCharm('charm_basic');
        else if (recipe.reward.type === 'bot_item' && bot) bot.unlockItem(recipe.reward.itemId, true);

        if (this.audioView && typeof this.audioView.playSellSound === 'function') this.audioView.playSellSound();
        this._toast(isVi ? `🎉 Rèn thành công: ${recipe.nameVi}!` : `🎉 Forged: ${recipe.nameEn}!`);
        if (this.cardView) this.cardView.updateInventoryBadge(this.inventoryModel.getCount());
        this.renderMarketForge();
        this.refreshAllBadges();
      };
      card.appendChild(btn);
      forgeGrid.appendChild(card);
    });
    container.appendChild(forgeGrid);

    // Section 2: Sell ANY Card
    const hSell = document.createElement('h3');
    hSell.className = 'market-section-title';
    hSell.textContent = isVi ? '💰 Bán Thẻ (Lấy Gem & Fate Dust)' : '💰 Sell Any Card (Gems & Fate Dust)';
    container.appendChild(hSell);

    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = isVi ? 'Kho thẻ đang trống.' : 'No cards to sell.';
      container.appendChild(empty);
      return;
    }

    const sellGrid = document.createElement('div');
    sellGrid.className = 'market-grid';
    items.forEach(it => {
      const id = it.card_id || it.id;
      const tier = String(it.card?.tier || 'common').toLowerCase();
      const val = getCardSellValue(tier);
      const isValuable = tier === 'rare' || tier === 'myth' || tier === 'mythic';

      const tile = document.createElement('div');
      tile.className = 'market-card';
      tile.innerHTML = `<strong>${it.card?.name || 'Card'}</strong><div class="pb-card-desc">${tier.toUpperCase()} · +${val.gems} 💎 / +${val.dust} ✨</div>`;
      const btnSell = document.createElement('button');
      btnSell.type = 'button';
      btnSell.className = 'btn ghost sm';
      btnSell.textContent = isVi ? `Bán (+${val.gems}💎 / +${val.dust}✨)` : `Sell (+${val.gems}💎 / +${val.dust}✨)`;
      btnSell.onclick = () => {
        if (isValuable && typeof confirm === 'function') {
          const ok = confirm(isVi
            ? `Xác nhận bán thẻ ${tier.toUpperCase()} "${it.card?.name}" để nhận +${val.gems} 💎 và +${val.dust} Fate Dust?`
            : `Confirm selling ${tier.toUpperCase()} card "${it.card?.name}" for +${val.gems} 💎 and +${val.dust} Dust?`);
          if (!ok) return;
        }
        const removed = this.inventoryModel.removeItem(id, { syncRemote: true });
        if (!removed) return;
        pm.addGems(val.gems);
        if (bot) bot.addFateDust(val.dust);
        if (this.audioView && typeof this.audioView.playSellSound === 'function') this.audioView.playSellSound();
        if (this.cardView) this.cardView.updateInventoryBadge(this.inventoryModel.getCount());
        this._toast(isVi
          ? `💰 Đã bán ${it.card?.name}: +${val.gems} 💎 & +${val.dust} Dust!`
          : `💰 Sold ${it.card?.name}: +${val.gems} 💎 & +${val.dust} Dust!`);
        this.renderMarketForge();
        this.refreshAllBadges();
      };
      tile.appendChild(btnSell);
      sellGrid.appendChild(tile);
    });
    container.appendChild(sellGrid);
  }

  _getExactRarityCards(items, rarity) {
    const target = String(rarity || '').trim().toLowerCase();
    return (Array.isArray(items) ? items : []).filter(it => {
      const raw = String((it && it.card && (it.card.tier || it.card.rarity)) || (it && it.rarity) || '').trim().toLowerCase();
      if (target === 'myth') return raw === 'myth' || raw === 'mythic' || raw === 'limit';
      if (target === 'legendary') return raw === 'legendary' || raw === 'legend';
      if (target === 'epic') return raw === 'epic';
      if (target === 'rare') return raw === 'rare' || raw === 'covert';
      return raw === target;
    });
  }

  async _handleUpgradeTicketExchange(recipeId, requiredRarity, requiredCount, ticketsAwarded) {
    if (this._exchangingUpgradeTicket || !this.inventoryModel || !this.userProfileModel) return;
    const isVi = this._isVi();
    const eligible = this._getExactRarityCards(this.inventoryModel.getItems(), requiredRarity)
      .map(it => String(it.card_id || it.id || '').trim())
      .filter(Boolean)
      .slice(0, requiredCount);

    if (eligible.length < requiredCount) {
      this._toast(isVi
        ? `⚠️ Cần ${requiredCount} thẻ ${requiredRarity.toUpperCase()} (hiện có ${eligible.length}).`
        : `⚠️ Need ${requiredCount} ${requiredRarity.toUpperCase()} card(s) (have ${eligible.length}).`);
      return;
    }

    const confirmMsg = isVi
      ? `Xác nhận đổi ${requiredCount} thẻ ${requiredRarity.toUpperCase()} lấy +${ticketsAwarded} Vé Nâng Cấp?\n(Thao tác này sẽ xóa thẻ khỏi kho đồ và không thể hoàn tác.)`
      : `Exchange ${requiredCount} ${requiredRarity.toUpperCase()} card(s) for +${ticketsAwarded} Upgrade Ticket(s)?`;
    if (typeof confirm === 'function' && !confirm(confirmMsg)) return;

    this._exchangingUpgradeTicket = true;
    try {
      const userId = this.userProfileModel.getUserId();
      const idempotencyKey = `forge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const resp = await fetch('/api/exchange-upgrade-tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify({ userId, recipeId, cardIds: eligible, idempotencyKey })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.success) {
        this._toast(`⚠️ ${data.error || 'Exchange failed'}`);
        return;
      }

      if (Array.isArray(data.cards)) {
        this.inventoryModel.clear();
        this.inventoryModel.syncFromRemoteCards(data.cards);
      } else {
        eligible.forEach(cid => this.inventoryModel.removeItem(cid, { syncRemote: false }));
      }
      if (this.cardView) this.cardView.updateInventoryBadge(this.inventoryModel.getCount());

      if (data.upgrade && this.upgradeModel && typeof this.upgradeModel.applyRemoteState === 'function') {
        this.upgradeModel.applyRemoteState(data.upgrade);
      } else if (this.upgradeModel) {
        this.upgradeModel.addUpgradeTickets(ticketsAwarded);
      }
      if (this.userProfileModel) {
        this.userProfileModel.upgrade = this.upgradeModel ? this.upgradeModel.getState() : this.userProfileModel.upgrade;
      }

      this._chime();
      this._toast(isVi
        ? `🎫 Đã đổi thành công +${ticketsAwarded} Vé Nâng Cấp!`
        : `🎫 Exchanged for +${ticketsAwarded} Upgrade Ticket(s)!`);
      if (typeof this.onUpgradeChanged === 'function') this.onUpgradeChanged();
      this.renderMarketForge();
      this.refreshAllBadges();
    } catch (err) {
      this._toast(`⚠️ ${err && err.message ? err.message : 'Network error'}`);
    } finally {
      this._exchangingUpgradeTicket = false;
    }
  }

  _getMatchingCardsForRecipe(items, reqRarity) {
    return items.filter(it => {
      const t = String(it.card?.tier || 'common').toLowerCase();
      if (reqRarity === 'common') return t === 'common';
      if (reqRarity === 'rare_plus') return t === 'rare' || t === 'myth' || t === 'mythic';
      return true;
    });
  }

  renderCodex() {
    const container = this.$('#invCodex');
    if (!container || !this.inventoryModel || !this.userProfileModel) return;
    const isVi = this._isVi();
    const pm = this.userProfileModel;
    const items = this.inventoryModel.getItems();
    const claimed = pm.getCodexClaimed();

    container.replaceChildren();
    const grid = document.createElement('div');
    grid.className = 'pb-grid';

    CODEX_SETS.forEach(set => {
      const uniqueNames = new Set();
      items.forEach(it => {
        if (it && it.card && set.match(it.card)) {
          uniqueNames.add(String(it.card.name || '').toLowerCase().trim());
        }
      });
      const owned = uniqueNames.size;
      const pct = Math.min(100, Math.round((owned / set.target) * 100));
      const isClaimed = Boolean(claimed[set.id]);
      const isReady = owned >= set.target && !isClaimed;

      const card = document.createElement('div');
      card.className = 'pb-card' + (isReady ? ' is-featured' : '');

      const head = document.createElement('div');
      head.className = 'pb-card-head';
      head.innerHTML = `<span class="pb-card-ico">${set.icon}</span><div><div class="pb-card-title">${isVi ? set.nameVi : set.nameEn}</div><div class="pb-card-desc">${owned} / ${set.target} ${isVi ? 'thẻ khác nhau' : 'unique cards'} · +${set.rewardGems} 💎 · +${set.rewardSp} SP</div></div>`;

      const bar = document.createElement('div');
      bar.className = 'pb-progress-bar';
      const fill = document.createElement('i');
      fill.style.width = `${pct}%`;
      bar.appendChild(fill);

      const foot = document.createElement('div');
      foot.className = 'pb-card-foot';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = isReady ? 'btn pb-buy-btn' : 'btn ghost pb-buy-btn';
      btn.disabled = !isReady;
      btn.textContent = isClaimed
        ? (isVi ? '✅ Đã nhận mốc' : '✅ Claimed')
        : isReady
          ? (isVi ? `Nhận +${set.rewardGems} 💎 & +${set.rewardSp} SP` : `Claim +${set.rewardGems} 💎 & +${set.rewardSp} SP`)
          : `${owned}/${set.target}`;
      btn.onclick = () => {
        const res = pm.claimCodexSet(set.id, set.rewardGems, set.rewardSp);
        if (res.success) {
          this._chime();
          this._toast(isVi
            ? `📖 Hoàn thành sổ tay ${set.nameVi}! +${set.rewardGems} 💎 · +${set.rewardSp} SP`
            : `📖 Completed ${set.nameEn}! +${set.rewardGems} 💎 · +${set.rewardSp} SP`);
          this.renderCodex();
          this.refreshAllBadges();
        }
      };
      foot.appendChild(btn);

      card.append(head, bar, foot);
      grid.appendChild(card);
    });

    container.appendChild(grid);
  }

  openClashArena() {
    if (typeof this.onNavigateTab === 'function') {
      this.onNavigateTab('clash');
      return;
    }
    const dlg = this.$('#clashDlg');
    if (!dlg) {
      this.renderClashMode(this.$('#invClash'));
      return;
    }
    this.renderClashMode(this.$('#clashDlgBody'));
    if (!dlg.open) dlg.showModal();
  }

  renderClashMode(targetContainer = null) {
    const container = targetContainer || this.$('#invClash');
    if (!container || !this.inventoryModel) return;
    const isVi = this._isVi();
    const items = this.inventoryModel.getItems();

    container.replaceChildren();
    if (items.length < 2) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.style.padding = '16px';
      empty.textContent = isVi
        ? 'Bạn cần sở hữu ít nhất 2 thẻ trong Bảo tàng để bắt đầu Đấu Khẩu!'
        : 'You need at least 2 owned cards in your Museum to start Clash Arena!';
      container.appendChild(empty);
      return;
    }

    // Arena / Topic selector
    const topicRow = document.createElement('div');
    topicRow.className = 'clash-topic-row';
    CLASH_ARENAS.forEach(a => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'bot-chip' + (this._clashArenaId === a.id ? ' is-active' : '');
      chip.textContent = `${a.icon} ${isVi ? a.labelVi : a.labelEn}`;
      chip.onclick = () => {
        this._clashArenaId = a.id;
        this.renderClashMode(targetContainer);
      };
      topicRow.appendChild(chip);
    });
    container.appendChild(topicRow);

    const customTopicInput = document.createElement('input');
    customTopicInput.type = 'text';
    customTopicInput.maxLength = 100;
    customTopicInput.value = this._clashCustomTopic;
    customTopicInput.placeholder = isVi ? 'Hoặc nhập chủ đề đấu khẩu tùy chỉnh...' : 'Or enter a custom arena topic...';
    customTopicInput.oninput = () => { this._clashCustomTopic = customTopicInput.value; };
    customTopicInput.style.marginBottom = '10px';
    container.appendChild(customTopicInput);

    const intro = document.createElement('div');
    intro.className = 'clash-header';
    const picked = this._clashSelected
      .map(id => items.find(it => (it.id || it.card_id) === id))
      .filter(Boolean);

    const status = document.createElement('span');
    status.className = 'pb-stat-pill';
    status.textContent = picked.length === 2
      ? `⚔️ ${picked[0].card.name} VS ${picked[1].card.name}`
      : (isVi ? `Chọn 2 thẻ để đấu khẩu (${picked.length}/2)` : `Pick 2 cards to clash (${picked.length}/2)`);

    const btnClash = document.createElement('button');
    btnClash.type = 'button';
    btnClash.className = 'btn';
    btnClash.disabled = picked.length !== 2 || this._clashBusy;
    btnClash.textContent = this._clashBusy
      ? (isVi ? '⏳ Đang tạo trận đấu...' : '⏳ Generating...')
      : (isVi ? '⚔️ Bắt đầu Đấu Khẩu' : '⚔️ Start Clash');

    const verdictBox = document.createElement('div');
    verdictBox.className = 'clash-verdict';
    verdictBox.hidden = true;

    btnClash.onclick = () => {
      if (picked.length !== 2 || this._clashBusy) return;
      this._openClashPreGenConfirm(picked[0].card, picked[1].card, verdictBox, btnClash);
    };

    intro.append(status, btnClash);
    container.append(intro, verdictBox);

    const grid = document.createElement('div');
    grid.className = 'clash-pick-grid';
    items.forEach(it => {
      const id = it.id || it.card_id;
      const isSelected = this._clashSelected.includes(id);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'clash-card-pick' + (isSelected ? ' is-selected' : '');
      const name = document.createElement('strong');
      name.textContent = it.card.name;
      const meta = document.createElement('span');
      meta.textContent = `${(it.card.tier || 'common').toUpperCase()} · ${it.card.score || 50}%`;
      tile.append(name, meta);
      tile.onclick = () => {
        if (this._clashSelected.includes(id)) {
          this._clashSelected = this._clashSelected.filter(x => x !== id);
        } else if (this._clashSelected.length < 2) {
          this._clashSelected.push(id);
        } else {
          this._clashSelected = [this._clashSelected[1], id];
        }
        this.renderClashMode(targetContainer);
      };
      grid.appendChild(tile);
    });
    container.appendChild(grid);
  }

  _openClashPreGenConfirm(cardA, cardB, verdictBox, btnClash) {
    const isVi = this._isVi();
    const confirmDlg = this.$('#clashConfirmDlg');
    const confirmBody = this.$('#clashConfirmBody');
    const aiInfo = this.clashModel ? this.clashModel.getActiveAiInfo() : { providerLabel: 'Gemini', model: 'gemini-3.8-flash', hasApiKey: false };
    const arena = this.clashModel ? this.clashModel.getArena(this._clashArenaId) : CLASH_ARENAS[0];
    const topicLabel = this._clashCustomTopic.trim() || (isVi ? arena.labelVi : arena.labelEn);

    const run = async forceOffline => {
      if (confirmDlg && confirmDlg.open) confirmDlg.close();
      await this._runClashBattle(cardA, cardB, { forceOffline, verdictBox, btnClash });
    };

    if (!confirmDlg || !confirmBody) {
      run(!aiInfo.hasApiKey);
      return;
    }

    confirmBody.innerHTML = `
      <div><strong>${isVi ? 'Đấu sĩ:' : 'Fighters:'}</strong> ${cardA.name} VS ${cardB.name}</div>
      <div><strong>${isVi ? 'Sân khấu / Chủ đề:' : 'Arena / Topic:'}</strong> ${topicLabel}</div>
      <div><strong>${isVi ? 'AI đang chọn:' : 'Active AI:'}</strong> ${aiInfo.providerLabel} · <code>${aiInfo.model}</code></div>
      ${!aiInfo.hasApiKey ? `<div style="color:#fbbf24">⚠️ ${isVi ? 'Chưa nhập API Key trong Cài đặt.' : 'No API key set in Settings.'}</div>` : ''}
    `;

    const bAi = this.$('#btnClashConfirmAi');
    const bSet = this.$('#btnClashConfirmSettings');
    const bOff = this.$('#btnClashConfirmOffline');
    if (bAi) {
      bAi.disabled = !aiInfo.hasApiKey;
      bAi.onclick = () => run(false);
    }
    if (bSet) {
      bSet.onclick = () => {
        if (confirmDlg.open) confirmDlg.close();
        if (this.settingsView && typeof this.settingsView.open === 'function') this.settingsView.open();
      };
    }
    if (bOff) {
      bOff.onclick = () => run(true);
    }

    if (!confirmDlg.open) confirmDlg.showModal();
  }

  async _runClashBattle(cardA, cardB, { forceOffline = false, verdictBox, btnClash }) {
    const isVi = this._isVi();
    this._clashBusy = true;
    if (btnClash) {
      btnClash.disabled = true;
      btnClash.textContent = isVi ? '⏳ Đang phân xử...' : '⏳ Judging...';
    }
    try {
      const result = await this.clashModel.generateClash(cardA, cardB, {
        arenaId: this._clashArenaId,
        customTopic: this._clashCustomTopic,
        lang: isVi ? 'vi' : 'en',
        forceOffline
      });

      verdictBox.hidden = false;
      verdictBox.replaceChildren();
      const h3 = document.createElement('h3');
      h3.textContent = `${result.headline} (${result.mode === 'ai' ? 'AI' : 'Offline'})`;
      verdictBox.appendChild(h3);

      (result.rounds || []).forEach(r => {
        const rc = document.createElement('div');
        rc.className = 'clash-round-card';
        rc.innerHTML = `
          <h4>${isVi ? 'Hiệp' : 'Round'} ${r.round}</h4>
          <p class="clash-line"><strong>${cardA.name}:</strong> ${r.aLine}</p>
          <p class="clash-line"><strong>${cardB.name}:</strong> ${r.bLine}</p>
          <p class="clash-crowd">${r.crowd}</p>
        `;
        verdictBox.appendChild(rc);
      });

      const winBadge = document.createElement('div');
      winBadge.className = 'pb-stat-pill';
      winBadge.style.marginTop = '10px';
      winBadge.textContent = `🏆 ${result.winner}${result.scoreText ? ` (${result.scoreText})` : ''} · +${result.bonusGems || 25} 💎`;
      verdictBox.appendChild(winBadge);

      if (result.verdict) {
        const p = document.createElement('p');
        p.style.marginTop = '8px';
        p.textContent = result.verdict;
        verdictBox.appendChild(p);
      }
      if (result.mvpQuote) {
        const q = document.createElement('blockquote');
        q.className = 'clash-mvp-quote';
        q.textContent = result.mvpQuote;
        verdictBox.appendChild(q);
      }

      if (this.userProfileModel) {
        this.userProfileModel.addGems(result.bonusGems || 25);
        if (typeof this.userProfileModel.checkAndUnlockBadges === 'function') {
          this.userProfileModel.checkAndUnlockBadges('clash');
        }
      }
      this._chime();
      this._toast(isVi ? `🏆 ${result.winner} thắng! +25 💎` : `🏆 ${result.winner} wins! +25 💎`);
      this.refreshAllBadges();
    } catch (err) {
      if (this.storyView && typeof this.storyView.showAiErrorDialog === 'function') {
        this.storyView.showAiErrorDialog({
          provider: err && err.provider,
          model: err && err.model,
          status: err && err.status,
          message: err && err.message ? err.message : String(err)
        });
        const btnRetry = document.getElementById('btnAiRetry');
        const btnOff = document.getElementById('btnAiOffline');
        if (btnRetry) btnRetry.onclick = () => {
          this.storyView.closeAiErrorDialog();
          this._runClashBattle(cardA, cardB, { forceOffline: false, verdictBox, btnClash });
        };
        if (btnOff) btnOff.onclick = () => {
          this.storyView.closeAiErrorDialog();
          this._runClashBattle(cardA, cardB, { forceOffline: true, verdictBox, btnClash });
        };
      } else {
        this._toast(`⚠️ AI Error: ${err && err.message ? err.message : err}`);
      }
    } finally {
      this._clashBusy = false;
      if (btnClash) {
        btnClash.disabled = false;
        btnClash.textContent = isVi ? '⚔️ Bắt đầu Đấu Khẩu' : '⚔️ Start Clash';
      }
    }
  }
}

export default PhaseBView;
