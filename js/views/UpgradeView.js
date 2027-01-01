/**
 * @file UpgradeView.js
 * @description Visible "Khối Nâng Cấp" (Lv.1–10) modal UI (`#upgradeBlockDlg`):
 *   - Topbar circular SVG progress ring button (`#btnOpenUpgrade`, ~42x42px)
 *     filled according to `totalSpins` progress toward next level (100% at Lv.10).
 *   - Inside `#upgradeBlockDlg`:
 *       1. Next-Level-Only Preview (element of surprise): shows ONLY what unlocks
 *          at `currentLevel + 1`, required tickets/Gems/totalSpins, and "Nâng Cấp Ngay".
 *          When level >= 10 shows "MAX — Đã mở khóa toàn bộ tính năng".
 *       2. Compact "⚒️ Đổi vé ở Lò Rèn" button that closes `#upgradeBlockDlg` and
 *          navigates straight to `#shopView` -> Forge (`market`) sub-tab.
 *       3. Detail Mode (Lv.5+): buy button (1,200 💎), #toggleDetailMode ON/OFF,
 *          6 sliders ONLY (NO fame slider) with live normalized %, reset button.
 *       4. Auto-Spin (Lv.8+): buy autoTickets (300 💎), buy permanent autoSpeedBoost
 *          x0.5 (800 💎), Start/Stop Auto-Spin with remaining timer & tab-open notice.
 */

import {
  DETAIL_WEIGHT_KEYS,
  DEFAULT_DETAIL_WEIGHTS,
  UPGRADE_ITEM_PRICES
} from '../models/GachaUpgradeModel.js';
import { getNormalizedDetailPercentages } from '../models/ScoringEngine.js';

const DETAIL_SLIDER_LABELS = Object.freeze({
  country: { vi: 'Quốc gia', en: 'Country' },
  gender: { vi: 'Giới tính', en: 'Gender' },
  era: { vi: 'Thời kỳ (Era)', en: 'Era' },
  hobby: { vi: 'Sở thích / Trait', en: 'Hobby / Trait' },
  ethnicity: { vi: 'Sắc tộc', en: 'Ethnicity' },
  religion: { vi: 'Tôn giáo', en: 'Religion' }
});

const RING_CIRCUMFERENCE = 2 * Math.PI * 17.5; // ~109.96

export class UpgradeView {
  constructor({
    userProfileModel,
    upgradeModel,
    inventoryModel,
    gachaController,
    cardView,
    audioView,
    onUpgradeChanged = null,
    onOpenForge = null
  }) {
    this.$ = s => (typeof document !== 'undefined' ? document.querySelector(s) : null);
    this.userProfileModel = userProfileModel;
    this.upgradeModel = upgradeModel;
    this.inventoryModel = inventoryModel;
    this.gachaController = gachaController;
    this.cardView = cardView;
    this.audioView = audioView;
    this.onUpgradeChanged = onUpgradeChanged;
    this.onOpenForge = onOpenForge;

    this.btnOpen = null;
    this.dlg = null;
    this.body = null;
    this._timerTick = null;
  }

  init() {
    if (typeof document === 'undefined') return;
    this.btnOpen = this.$('#btnOpenUpgrade');
    this.dlg = this.$('#upgradeBlockDlg');
    this.body = this.$('#upgradeBlockBody');

    if (this.btnOpen) {
      this.btnOpen.onclick = () => this.open();
    }

    if (this.upgradeModel && typeof this.upgradeModel.onChange === 'function') {
      this.upgradeModel.onChange(() => {
        this.updateTriggerButton();
        if (typeof this.onUpgradeChanged === 'function') this.onUpgradeChanged();
      });
    }

    this.updateTriggerButton();
  }

  _isVi() {
    return this.userProfileModel ? this.userProfileModel.lang === 'vi' : true;
  }

  _toast(msg) {
    if (this.cardView && typeof this.cardView.toast === 'function') {
      this.cardView.toast(msg);
    }
  }

  _notifyChanged() {
    this.updateTriggerButton();
    if (this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
      this.userProfileModel.scheduleSyncState(150);
    }
    if (typeof this.onUpgradeChanged === 'function') {
      this.onUpgradeChanged();
    }
    if (this.dlg && this.dlg.open) {
      this.render();
    }
  }

  /**
   * Update the Topbar circular SVG progress ring button (`#btnOpenUpgrade`).
   * Ring fill reflects `totalSpins` progress toward next level requirement (100% at Lv.10).
   */
  updateTriggerButton() {
    if (!this.btnOpen || !this.upgradeModel) return;
    const lv = this.upgradeModel.getLevel();
    const tickets = this.upgradeModel.getUpgradeTickets();
    const totalSpins = this.userProfileModel ? this.userProfileModel.getTotalSpins() : 0;
    const nextCost = this.upgradeModel.getNextLevelCost();
    const isVi = this._isVi();

    let pct = 100;
    if (lv < 10 && nextCost && nextCost.totalSpins > 0) {
      pct = Math.max(0, Math.min(100, (totalSpins / nextCost.totalSpins) * 100));
    }

    const ringEl = this.$('#upgradeRingProgress');
    if (ringEl) {
      const offset = RING_CIRCUMFERENCE * (1 - pct / 100);
      ringEl.setAttribute('stroke-dasharray', RING_CIRCUMFERENCE.toFixed(2));
      ringEl.setAttribute('stroke-dashoffset', offset.toFixed(2));
    }

    const labelEl = this.$('#upgradeRingLabel');
    if (labelEl) {
      labelEl.innerHTML = `<small>Lv</small><b>${lv}</b>`;
    }

    const tooltip = lv >= 10
      ? (isVi ? `Lv.10 MAX · Đã mở khóa toàn bộ · 🎫 ${tickets} vé` : `Lv.10 MAX · All features unlocked · 🎫 ${tickets}`)
      : (isVi
        ? `Lv.${lv} / 10 · Tiến độ quay: ${totalSpins}/${nextCost.totalSpins} (${Math.round(pct)}%) · 🎫 ${tickets} vé`
        : `Lv.${lv} / 10 · Spin progress: ${totalSpins}/${nextCost.totalSpins} (${Math.round(pct)}%) · 🎫 ${tickets}`);
    this.btnOpen.title = tooltip;
    this.btnOpen.setAttribute('aria-label', tooltip);
    this.btnOpen.dataset.tooltip = tooltip;
    this.btnOpen.classList.toggle('is-max', lv >= 10);
  }

  open() {
    if (!this.dlg) return;
    this.render();
    if (!this.dlg.open && typeof this.dlg.showModal === 'function') {
      this.dlg.showModal();
    }
    if (!this._timerTick) {
      this._timerTick = setInterval(() => {
        if (!this.dlg || !this.dlg.open) {
          clearInterval(this._timerTick);
          this._timerTick = null;
          return;
        }
        const tEl = this.$('#upgradeAutoTimerText');
        if (tEl && this.upgradeModel) {
          const st = this.upgradeModel.getAutoTicketState();
          tEl.textContent = st.isActive
            ? (this._isVi() ? `Còn ${st.sessionMinutesRemaining} phút` : `${st.sessionMinutesRemaining}m remaining`)
            : (this._isVi() ? 'Chưa kích hoạt' : 'Inactive');
        }
      }, 15000);
    }
  }

  close() {
    if (this.dlg && this.dlg.open) {
      try { this.dlg.close(); } catch (_) { this.dlg.removeAttribute('open'); }
    }
  }

  render() {
    if (!this.body || !this.upgradeModel || !this.userProfileModel) return;
    const isVi = this._isVi();
    const lv = this.upgradeModel.getLevel();
    const tickets = this.upgradeModel.getUpgradeTickets();
    const gems = this.userProfileModel.getGems();
    const totalSpins = this.userProfileModel.getTotalSpins();
    const nextCost = this.upgradeModel.getNextLevelCost();
    const autoState = this.upgradeModel.getAutoTicketState();
    const detailUnlocked = this.upgradeModel.isDetailModeUnlocked();
    const hasDetailTicket = this.upgradeModel.getDetailModeTicket();
    const detailEnabled = this.upgradeModel.getDetailModeEnabled();
    const weights = this.upgradeModel.getDetailWeights();
    const normPct = getNormalizedDetailPercentages(weights, DETAIL_WEIGHT_KEYS);

    const wrap = document.createElement('div');
    wrap.className = 'upgrade-sections';

    // --- Section 1: Next-Level-Only Preview (Element of Surprise) ---
    const s1 = document.createElement('section');
    s1.className = 'upgrade-section upgrade-next-preview';
    const pctSpin = (lv < 10 && nextCost && nextCost.totalSpins > 0)
      ? Math.min(100, Math.round((totalSpins / nextCost.totalSpins) * 100))
      : 100;

    s1.innerHTML = `
      <div class="upgrade-sec-head">
        <h3>⬆️ ${isVi ? `Cấp hiện tại: Lv.${lv} / 10` : `Current Level: Lv.${lv} / 10`}</h3>
        <span class="upgrade-pill">🎫 ${tickets} · 💎 ${gems.toLocaleString('en-US')} · 🎲 ${totalSpins}</span>
      </div>
      <div class="upgrade-progress-bar"><div class="upgrade-progress-fill" style="width:${pctSpin}%"></div></div>
    `;

    if (lv < 10 && nextCost) {
      const previewBox = document.createElement('div');
      previewBox.className = 'upgrade-preview-card';
      previewBox.innerHTML = `
        <div class="upgrade-preview-title">✨ ${isVi ? `Sắp mở ở Lv.${lv + 1}:` : `Next Unlock (Lv.${lv + 1}):`}</div>
        <div class="upgrade-preview-perk">${nextCost.description}</div>
        <div class="upgrade-req-line">
          ${isVi ? 'Yêu cầu:' : 'Required:'}
          <strong class="${tickets >= nextCost.tickets ? 'is-met' : ''}">🎫 ${tickets}/${nextCost.tickets}</strong> ·
          <strong class="${gems >= nextCost.gems ? 'is-met' : ''}">💎 ${gems.toLocaleString('en-US')}/${nextCost.gems.toLocaleString('en-US')}</strong> ·
          <strong class="${totalSpins >= nextCost.totalSpins ? 'is-met' : ''}">🎲 ${totalSpins}/${nextCost.totalSpins}</strong>
        </div>
      `;

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'btn';
      btnUp.id = 'btnConfirmLevelUp';
      btnUp.textContent = isVi ? `⬆️ Nâng Cấp Ngay (Lv.${lv} → Lv.${lv + 1})` : `⬆️ Level Up (Lv.${lv} → Lv.${lv + 1})`;
      btnUp.disabled = tickets < nextCost.tickets || gems < nextCost.gems || totalSpins < nextCost.totalSpins;
      btnUp.onclick = () => {
        const res = this.upgradeModel.tryLevelUp({ userProfileModel: this.userProfileModel });
        if (res.success) {
          if (this.audioView && typeof this.audioView.win === 'function') this.audioView.win('rare');
          if (this.cardView && typeof this.cardView.confetti === 'function') {
            this.cardView.confetti(120, ['#ffd700', '#38bdf8', '#4ade80']);
          }
          this._toast(isVi
            ? `🎉 Đã nâng cấp lên Lv.${res.newLevel}! (${res.costDescription})`
            : `🎉 Upgraded to Lv.${res.newLevel}! (${res.costDescription})`);
          this._notifyChanged();
        } else {
          this._toast(`⚠️ ${res.reason}`);
        }
      };
      s1.append(previewBox, btnUp);
    } else {
      const maxBox = document.createElement('div');
      maxBox.className = 'upgrade-preview-card is-max';
      maxBox.innerHTML = `<div class="upgrade-preview-title">👑 ${isVi ? 'MAX — Đã mở khóa toàn bộ tính năng' : 'MAX — All features unlocked'}</div>`;
      s1.appendChild(maxBox);
    }

    // --- Section 2: Compact Forge Link (Ticket Exchange moved to Shop -> Forge) ---
    const s2 = document.createElement('section');
    s2.className = 'upgrade-section upgrade-forge-link-sec';
    const forgeDesc = document.createElement('span');
    forgeDesc.className = 'muted';
    forgeDesc.style.fontSize = '0.84rem';
    forgeDesc.textContent = isVi
      ? `Cần thêm Vé Nâng Cấp? (Hiện có 🎫 ${tickets})`
      : `Need more Upgrade Tickets? (Owned 🎫 ${tickets})`;
    const btnGoForge = document.createElement('button');
    btnGoForge.type = 'button';
    btnGoForge.className = 'btn ghost sm upgrade-forge-link-btn';
    btnGoForge.id = 'btnGoToForgeExchange';
    btnGoForge.textContent = isVi ? '⚒️ Đổi vé ở Lò Rèn' : '⚒️ Exchange at Forge';
    btnGoForge.onclick = () => {
      this.close();
      if (typeof this.onOpenForge === 'function') {
        this.onOpenForge();
      }
    };
    s2.append(forgeDesc, btnGoForge);

    // --- Section 3: Detail Mode (Lv.5+) ---
    const s3 = document.createElement('section');
    s3.className = 'upgrade-section' + (lv < 5 ? ' is-locked' : '');
    const s3Head = document.createElement('div');
    s3Head.className = 'upgrade-sec-head';
    s3Head.innerHTML = `<h3>🎚️ ${isVi ? 'Detail Mode (Lv.5+)' : 'Detail Mode (Lv.5+)'}</h3>`;
    if (lv < 5) {
      const b = document.createElement('span');
      b.className = 'lock-lv-badge';
      b.textContent = isVi ? '🔒 Mở ở Lv.5' : '🔒 Unlocks at Lv.5';
      s3Head.appendChild(b);
    } else if (!hasDetailTicket) {
      const btnBuyDetail = document.createElement('button');
      btnBuyDetail.type = 'button';
      btnBuyDetail.className = 'btn sm';
      btnBuyDetail.id = 'btnBuyDetailMode';
      btnBuyDetail.textContent = isVi
        ? `🛒 Mở khóa vĩnh viễn (${UPGRADE_ITEM_PRICES.detailModeTicket.toLocaleString('en-US')} 💎)`
        : `🛒 Unlock permanently (${UPGRADE_ITEM_PRICES.detailModeTicket.toLocaleString('en-US')} 💎)`;
      btnBuyDetail.onclick = () => {
        const res = this.upgradeModel.purchaseDetailModeTicket(this.userProfileModel);
        if (res.success) {
          this._toast(isVi ? '✅ Đã mở khóa Detail Mode!' : '✅ Detail Mode unlocked!');
          this._notifyChanged();
        } else {
          this._toast(`⚠️ ${res.reason}`);
        }
      };
      s3Head.appendChild(btnBuyDetail);
    } else {
      const toggleWrap = document.createElement('label');
      toggleWrap.className = 'upgrade-toggle-label';
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.id = 'toggleDetailMode';
      chk.checked = detailEnabled;
      chk.onchange = () => {
        this.upgradeModel.setDetailModeEnabled(chk.checked);
        this._notifyChanged();
      };
      const sp = document.createElement('span');
      sp.textContent = detailEnabled ? 'ON' : 'OFF';
      toggleWrap.append(chk, sp);
      s3Head.appendChild(toggleWrap);
    }
    s3.appendChild(s3Head);

    // 6 sliders ONLY (NO fame slider)
    const sliderGrid = document.createElement('div');
    sliderGrid.className = 'detail-weights-grid';
    DETAIL_WEIGHT_KEYS.forEach(key => {
      const row = document.createElement('div');
      row.className = 'detail-weight-row';
      const lbl = document.createElement('span');
      lbl.className = 'detail-weight-label';
      lbl.textContent = isVi ? DETAIL_SLIDER_LABELS[key].vi : DETAIL_SLIDER_LABELS[key].en;
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = '0';
      slider.max = '100';
      slider.step = '1';
      slider.value = String(weights[key] ?? DEFAULT_DETAIL_WEIGHTS[key]);
      slider.disabled = !detailUnlocked;
      slider.dataset.detailWeight = key;
      const pctOut = document.createElement('span');
      pctOut.className = 'detail-weight-pct';
      pctOut.textContent = `${normPct[key]}%`;
      slider.oninput = () => {
        const nextW = { ...this.upgradeModel.getDetailWeights(), [key]: Number(slider.value) };
        this.upgradeModel.setDetailWeights(nextW);
        const livePct = getNormalizedDetailPercentages(nextW, DETAIL_WEIGHT_KEYS);
        sliderGrid.querySelectorAll('[data-detail-weight]').forEach(el => {
          const k = el.dataset.detailWeight;
          const out = el.parentElement && el.parentElement.querySelector('.detail-weight-pct');
          if (out) out.textContent = `${livePct[k]}%`;
        });
      };
      row.append(lbl, slider, pctOut);
      sliderGrid.appendChild(row);
    });
    const resetDetailBtn = document.createElement('button');
    resetDetailBtn.type = 'button';
    resetDetailBtn.className = 'btn ghost sm';
    resetDetailBtn.id = 'btnResetDetailWeights';
    resetDetailBtn.textContent = isVi ? '↺ Mặc định' : '↺ Reset Defaults';
    resetDetailBtn.disabled = !detailUnlocked;
    resetDetailBtn.onclick = () => {
      this.upgradeModel.resetDetailWeights();
      this._notifyChanged();
    };
    s3.append(sliderGrid, resetDetailBtn);

    // --- Section 4: Auto-Spin (Lv.8+) ---
    const s4 = document.createElement('section');
    s4.className = 'upgrade-section' + (lv < 8 ? ' is-locked' : '');
    const s4Head = document.createElement('div');
    s4Head.className = 'upgrade-sec-head';
    s4Head.innerHTML = `<h3>⏱ ${isVi ? 'Auto-Spin (Lv.8+)' : 'Auto-Spin (Lv.8+)'}</h3>`;
    if (lv < 8) {
      const b = document.createElement('span');
      b.className = 'lock-lv-badge';
      b.textContent = isVi ? '🔒 Mở ở Lv.8' : '🔒 Unlocks at Lv.8';
      s4Head.appendChild(b);
    } else {
      const timerBadge = document.createElement('span');
      timerBadge.id = 'upgradeAutoTimerText';
      timerBadge.className = 'upgrade-pill';
      timerBadge.textContent = autoState.isActive
        ? (isVi ? `Còn ${autoState.sessionMinutesRemaining} phút` : `${autoState.sessionMinutesRemaining}m left`)
        : (isVi ? `Vé: ${autoState.ticketsRemaining}` : `Tickets: ${autoState.ticketsRemaining}`);
      s4Head.appendChild(timerBadge);
    }
    const tabNote = document.createElement('p');
    tabNote.className = 'upgrade-req-line';
    tabNote.textContent = isVi
      ? 'Auto-Spin chỉ chạy khi tab ứng dụng đang mở. Vé chưa dùng không bao giờ hết hạn. Mỗi lượt dùng đúng giá Gem quay 1X và tự dừng khi hết Gem.'
      : 'Auto-Spin runs while this app tab is open. Unused tickets never expire. Each pull uses the normal 1X Gem cost and stops automatically if Gems run out.';

    const autoBtns = document.createElement('div');
    autoBtns.className = 'upgrade-btn-row';

    const btnBuyAutoTicket = document.createElement('button');
    btnBuyAutoTicket.type = 'button';
    btnBuyAutoTicket.className = 'btn ghost sm';
    btnBuyAutoTicket.disabled = lv < 8;
    btnBuyAutoTicket.textContent = isVi
      ? `🎫 Mua Vé Auto 1h (${UPGRADE_ITEM_PRICES.autoTickets} 💎)`
      : `🎫 Buy 1h Auto Ticket (${UPGRADE_ITEM_PRICES.autoTickets} 💎)`;
    btnBuyAutoTicket.onclick = () => {
      const res = this.upgradeModel.purchaseAutoTickets(this.userProfileModel, 1);
      if (res.success) {
        this._toast(isVi ? `✅ Đã mua 1 Vé Auto-Spin (hiện có ${res.autoTickets}).` : `✅ Bought 1 Auto-Spin Ticket (${res.autoTickets}).`);
        this._notifyChanged();
      } else {
        this._toast(`⚠️ ${res.reason}`);
      }
    };

    const btnBuySpeed = document.createElement('button');
    btnBuySpeed.type = 'button';
    btnBuySpeed.className = 'btn ghost sm';
    const hasSpeed = this.upgradeModel.getAutoSpeedBoost();
    btnBuySpeed.disabled = lv < 8 || hasSpeed;
    btnBuySpeed.textContent = hasSpeed
      ? (isVi ? '⚡ Speed Boost x0.5 (Đã sở hữu)' : '⚡ Speed Boost x0.5 (Owned)')
      : (isVi ? `⚡ Speed Boost x0.5 (${UPGRADE_ITEM_PRICES.autoSpeedBoost} 💎)` : `⚡ Speed Boost x0.5 (${UPGRADE_ITEM_PRICES.autoSpeedBoost} 💎)`);
    btnBuySpeed.onclick = () => {
      const res = this.upgradeModel.purchaseAutoSpeedBoost(this.userProfileModel);
      if (res.success) {
        this._toast(isVi ? '⚡ Đã mua nâng cấp tốc độ vĩnh viễn (60s → 30s)!' : '⚡ Permanent Speed Boost unlocked (60s → 30s)!');
        if (this.gachaController && this.gachaController.isAutoSpinActive()) {
          this.gachaController.startAutoSpinTimer();
        }
        this._notifyChanged();
      } else {
        this._toast(`⚠️ ${res.reason}`);
      }
    };

    const btnToggleAuto = document.createElement('button');
    btnToggleAuto.type = 'button';
    btnToggleAuto.className = 'btn sm';
    btnToggleAuto.disabled = lv < 8;
    btnToggleAuto.textContent = autoState.isActive
      ? (isVi ? '⏹ Dừng Auto-Spin' : '⏹ Stop Auto-Spin')
      : (isVi ? `▶ Bắt đầu Auto-Spin (${autoState.ticketsRemaining} vé)` : `▶ Start Auto-Spin (${autoState.ticketsRemaining} tickets)`);
    btnToggleAuto.onclick = () => {
      if (autoState.isActive) {
        if (this.gachaController) this.gachaController.stopAutoSpin('user_stopped', isVi ? 'Đã dừng Auto-Spin.' : 'Auto-Spin stopped.');
      } else {
        if (!this.upgradeModel.activateAutoTicket()) {
          this._toast(isVi ? '⚠️ Bạn cần ít nhất 1 Vé Auto-Spin!' : '⚠️ You need at least 1 Auto-Spin Ticket!');
          return;
        }
        if (this.gachaController) {
          this.gachaController.startAutoSpinTimer();
          this.gachaController.runAutoSpinTick().catch(() => {});
        }
        this._toast(isVi ? '▶ Đã kích hoạt Auto-Spin (1 giờ)!' : '▶ Auto-Spin started (1 hour session)!');
      }
      this._notifyChanged();
    };

    autoBtns.append(btnBuyAutoTicket, btnBuySpeed, btnToggleAuto);
    s4.append(s4Head, tabNote, autoBtns);

    wrap.append(s1, s2, s3, s4);
    this.body.replaceChildren(wrap);
  }
}

export default UpgradeView;
