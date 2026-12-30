/**
 * @file CompanionBotView.js
 * @description Floating bottom-left Companion Bot v2.0 UI:
 * - Collapsed by default as a sleek 48px circular glass button
 * - Dynamic multi-layer SVG avatar renderer (palette/customColors + effect + outfit + body + hair + face + accessory)
 * - Audio-reactive dance (.is-dancing + --bot-beat + floating ♪/♫ notes)
 * - GPU-friendly mood animations (idle float/blink, hover bounce, celebrate, shake, speaking pulse)
 * - 3 compact tabs: 💬 Chat, 👗 Wardrobe (with Build Code export/import & custom color pickers), 🛒 Bot Shop
 */

import {
  BOT_ITEMS,
  BOT_ITEM_MAP,
  BOT_SLOTS,
  BOT_SLOT_LABELS,
  BOT_PERSONALITIES
} from '../data/BotItems.js';
import { SHOP_ITEMS } from '../models/PhaseBConstants.js';

export function buildBotAvatarSvg(state, { size = 64 } = {}) {
  const eq = (state && state.equipped) || {};
  const palItem = BOT_ITEM_MAP.get(eq.palette) || BOT_ITEM_MAP.get('pal_midnight_gold');
  const base = (palItem && palItem.colors) || { primary: '#1e1b2e', glow: '#fbbf24', eye: '#fef08a' };
  const cc = eq.customColors || {};
  const primary = (cc.primary && /^#[0-9a-fA-F]{6}$/.test(cc.primary)) ? cc.primary : base.primary;
  const glow = (cc.glow && /^#[0-9a-fA-F]{6}$/.test(cc.glow)) ? cc.glow : base.glow;
  const eye = (cc.eye && /^#[0-9a-fA-F]{6}$/.test(cc.eye)) ? cc.eye : base.eye;

  const hair = eq.hair || 'hair_spiky';
  const outfit = eq.outfit || 'outfit_classic_cloak';
  const acc = eq.accessory || 'acc_none';
  const fx = eq.effect || 'fx_none';
  const faceItem = BOT_ITEM_MAP.get(eq.face);
  const expr = (faceItem && faceItem.expr) || 'normal';

  // Layer 1: Background Effect
  let fxSvg = '';
  if (fx === 'fx_sparkle') {
    fxSvg = `<g class="bot-fx-layer" fill="${glow}"><circle cx="14" cy="20" r="2.2"/><circle cx="86" cy="24" r="1.8"/><circle cx="18" cy="76" r="1.6"/><circle cx="82" cy="74" r="2.4"/><path d="M84 10l1.5 3.5 3.5 1.5-3.5 1.5L84 20l-1.5-3.5L79 15l3.5-1.5z"/></g>`;
  } else if (fx === 'fx_mist') {
    fxSvg = `<g class="bot-fx-layer" opacity="0.55"><ellipse cx="50" cy="84" rx="34" ry="8" fill="#a855f7"/><circle cx="20" cy="54" r="12" fill="#7c3aed" opacity="0.35"/><circle cx="80" cy="48" r="10" fill="#c084fc" opacity="0.35"/></g>`;
  } else if (fx === 'fx_arc') {
    fxSvg = `<g class="bot-fx-layer" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"><path d="M10 38l8-6-3 10 9-4"/><path d="M90 36l-8 7 4 9-9-3"/></g>`;
  } else if (fx === 'fx_petals') {
    fxSvg = `<g class="bot-fx-layer" fill="#f9a8d4"><ellipse cx="18" cy="26" rx="4" ry="2" transform="rotate(-30 18 26)"/><ellipse cx="82" cy="30" rx="4" ry="2" transform="rotate(25 82 30)"/><ellipse cx="22" cy="68" rx="3.5" ry="1.8" transform="rotate(20 22 68)"/><ellipse cx="78" cy="66" rx="3.5" ry="1.8" transform="rotate(-25 78 66)"/></g>`;
  } else if (fx === 'fx_cosmic') {
    fxSvg = `<g class="bot-fx-layer" fill="none"><ellipse cx="50" cy="54" rx="43" ry="14" stroke="${glow}" stroke-width="2" stroke-dasharray="6 4" transform="rotate(-14 50 54)"/><circle cx="12" cy="60" r="2.6" fill="#38bdf8"/><circle cx="88" cy="46" r="2.6" fill="${glow}"/></g>`;
  }

  // Layer 2: Outfit
  let outfitSvg = `<path d="M24 88c2-18 12-26 26-26s24 8 26 26z" fill="${primary}" stroke="${glow}" stroke-width="2"/>`;
  if (outfit === 'outfit_neon_hoodie') {
    outfitSvg = `<path d="M22 88c3-18 12-26 28-26s25 8 28 26z" fill="${primary}" stroke="#22d3ee" stroke-width="2.5"/><path d="M40 64l10 14 10-14" fill="none" stroke="${glow}" stroke-width="2"/>`;
  } else if (outfit === 'outfit_archmage_robe') {
    outfitSvg = `<path d="M19 89c4-20 14-28 31-28s27 8 31 28z" fill="${primary}" stroke="${glow}" stroke-width="2.5"/><path d="M50 61v28" stroke="${glow}" stroke-width="2"/><circle cx="50" cy="72" r="3.5" fill="${glow}"/>`;
  } else if (outfit === 'outfit_golden_tarot') {
    outfitSvg = `<path d="M20 89c4-20 14-28 30-28s26 8 30 28z" fill="${primary}" stroke="#fde047" stroke-width="3"/><path d="M36 65l14 18 14-18" fill="none" stroke="#fde047" stroke-width="2.4"/><polygon points="50,67 54,74 50,81 46,74" fill="#fde047"/>`;
  }

  // Layer 3: Head/Body Base
  const bodySvg = `<rect x="26" y="24" width="48" height="40" rx="18" fill="${primary}" stroke="${glow}" stroke-width="2.6"/><rect x="31" y="30" width="38" height="27" rx="11" fill="#0d0b18" opacity="0.72"/>`;

  // Layer 4: Hair
  let hairSvg = '';
  if (hair === 'hair_spiky') {
    hairSvg = `<path d="M27 32c2-11 10-15 16-14l4-7 6 7c6-2 15 1 20 14-6-6-13-9-23-9s-17 3-23 9z" fill="${glow}" stroke="${primary}" stroke-width="1"/>`;
  } else if (hair === 'hair_cyber_bob') {
    hairSvg = `<path d="M22 46c0-20 11-28 28-28s28 8 28 28l-6-4c-2-11-9-16-22-16s-20 5-22 16z" fill="${glow}" stroke="#22d3ee" stroke-width="1.4"/>`;
  } else if (hair === 'hair_royal_long') {
    hairSvg = `<path d="M22 36c0-14 12-20 28-20s28 6 28 20v28l-7-4V38c-4-7-11-10-21-10s-17 3-21 10v22l-7 4z" fill="${glow}" stroke="${primary}" stroke-width="1.2"/>`;
  } else if (hair === 'hair_flame_crown') {
    hairSvg = `<path d="M24 34c2-12 10-18 16-13l4-12 6 10 6-10 4 12c6-5 14 1 16 13-7-7-15-10-26-10s-19 3-26 10z" fill="#fb923c" stroke="#fde047" stroke-width="1.5"/>`;
  }

  // Layer 5: Face Expression
  let faceSvg = '';
  if (expr === 'wink') {
    faceSvg = `<g class="bot-eyes"><circle cx="42" cy="43" r="3.6" fill="${eye}"/><path d="M54 43h8" stroke="${eye}" stroke-width="2.8" stroke-linecap="round"/></g><path d="M44 51q6 5 12 0" fill="none" stroke="${eye}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (expr === 'cool') {
    faceSvg = `<g class="bot-eyes"><rect x="37" y="41" width="10" height="4" rx="2" fill="${eye}"/><rect x="53" y="41" width="10" height="4" rx="2" fill="${eye}"/></g><path d="M45 51h10" stroke="${eye}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (expr === 'smug') {
    faceSvg = `<g class="bot-eyes"><path d="M37 43l9-2" stroke="${eye}" stroke-width="2.6" stroke-linecap="round"/><path d="M63 43l-9-2" stroke="${eye}" stroke-width="2.6" stroke-linecap="round"/></g><path d="M44 51q8 4 13-2" fill="none" stroke="${eye}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (expr === 'starry') {
    faceSvg = `<g class="bot-eyes" fill="${eye}"><polygon points="42,37 44,41 48,42 44,44 43,48 41,44 37,42 41,41"/><polygon points="58,37 60,41 64,42 60,44 59,48 57,44 53,42 57,41"/></g><path d="M45 51q5 5 10 0" fill="none" stroke="${eye}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (expr === 'sleepy') {
    faceSvg = `<g class="bot-eyes" fill="none" stroke="${eye}" stroke-width="2.4" stroke-linecap="round"><path d="M37 43q5 4 9 0"/><path d="M54 43q5 4 9 0"/></g><circle cx="50" cy="52" r="2.2" fill="${eye}"/>`;
  } else {
    faceSvg = `<g class="bot-eyes"><circle cx="42" cy="43" r="3.6" fill="${eye}"/><circle cx="58" cy="43" r="3.6" fill="${eye}"/></g><path d="M45 51q5 4 10 0" fill="none" stroke="${eye}" stroke-width="2" stroke-linecap="round"/>`;
  }

  // Layer 6: Accessory
  let accSvg = '';
  if (acc === 'acc_shades') {
    accSvg = `<g><rect x="33" y="38" width="15" height="9" rx="3" fill="#090d16" stroke="${glow}" stroke-width="1.5"/><rect x="52" y="38" width="15" height="9" rx="3" fill="#090d16" stroke="${glow}" stroke-width="1.5"/><line x1="48" y1="42" x2="52" y2="42" stroke="${glow}" stroke-width="1.8"/></g>`;
  } else if (acc === 'acc_cat_ears') {
    accSvg = `<g fill="${primary}" stroke="${glow}" stroke-width="2"><polygon points="27,28 24,11 40,21"/><polygon points="73,28 76,11 60,21"/></g>`;
  } else if (acc === 'acc_star_crown') {
    accSvg = `<path d="M36 22l4-10 10 6 10-6 4 10z" fill="#fde047" stroke="#92400e" stroke-width="1.2"/>`;
  } else if (acc === 'acc_halo') {
    accSvg = `<ellipse cx="50" cy="12" rx="18" ry="4.5" fill="none" stroke="#fef08a" stroke-width="2.6"/>`;
  } else if (acc === 'acc_floating_book') {
    accSvg = `<g transform="translate(76 48) rotate(-12)"><rect x="-8" y="-10" width="16" height="20" rx="2" fill="#4c1d95" stroke="${glow}" stroke-width="1.5"/><line x1="-2" y1="-10" x2="-2" y2="10" stroke="${glow}" stroke-width="1.2"/></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" class="bot-avatar-svg" role="img" aria-label="Companion Bot Avatar">${fxSvg}${outfitSvg}${bodySvg}${hairSvg}${faceSvg}${accSvg}</svg>`;
}

export class CompanionBotView {
  constructor({ botModel, userProfileModel, cardView, audioView }) {
    this.$ = s => (typeof document !== 'undefined' ? document.querySelector(s) : null);
    this.botModel = botModel;
    this.userProfileModel = userProfileModel;
    this.cardView = cardView;
    this.audioView = audioView;

    this.root = null;
    this.fabBtn = null;
    this.panel = null;
    this._activeTab = 'chat';
    this._activeSlot = 'hair';
    this._open = false;
    this._mythicPlaying = false;
    this._bgmPlaying = false;
    this._sending = false;
    this._bound = false;
  }

  init() {
    this.root = this.$('#companionBot');
    if (!this.root || !this.botModel) return;
    if (this._bound) return;
    this._bound = true;

    this.fabBtn = this.$('#botFabBtn');
    this.panel = this.$('#botPanel');

    // Collapsed by default as a 48px circular glass button
    this._open = false;
    this._syncVisibility();

    if (this.fabBtn) {
      this.fabBtn.onclick = () => this.toggleOpen();
    }

    const closeBtn = this.$('#botCloseBtn');
    if (closeBtn) closeBtn.onclick = () => this.setOpen(false);

    // Tabs
    this.root.querySelectorAll('[data-bot-tab]').forEach(btn => {
      btn.onclick = () => {
        this._activeTab = btn.dataset.botTab || 'chat';
        this.render();
      };
    });

    // Listen to model changes
    this.botModel.onChange(() => {
      this._syncVisibility();
      this._syncAvatar();
      if (this._open) this.render();
    });

    // Audio-reactive dance listeners
    if (typeof window !== 'undefined') {
      window.addEventListener('way:mythic-audio', e => {
        this._mythicPlaying = Boolean(e && e.detail && e.detail.playing);
        this._syncDanceState();
      });
      window.addEventListener('way:bgm-state', e => {
        this._bgmPlaying = Boolean(e && e.detail && e.detail.playing);
        this._syncDanceState();
      });
      window.addEventListener('whoareu:admin-unlocked', () => {
        if (this._open) this.render();
      });
    }

    this._syncAvatar();
    this._syncDanceState();
  }

  _isVi() {
    return this.userProfileModel ? this.userProfileModel.lang === 'vi' : true;
  }

  _toast(msg) {
    if (this.cardView && typeof this.cardView.toast === 'function') this.cardView.toast(msg);
  }

  _syncVisibility() {
    if (!this.root) return;
    const enabled = this.botModel.getState().enabled !== false;
    this.root.hidden = !enabled;
    if (this.panel) this.panel.hidden = !this._open;
    if (this.fabBtn) this.fabBtn.setAttribute('aria-expanded', String(this._open));
    this.root.classList.toggle('is-open', this._open);
  }

  toggleOpen() {
    this.setOpen(!this._open);
  }

  setOpen(open) {
    this._open = Boolean(open);
    this._syncVisibility();
    if (this._open) this.render();
  }

  _syncDanceState() {
    if (!this.root) return;
    const st = this.botModel.getState();
    const shouldDance = Boolean(st.danceEnabled && (this._mythicPlaying || this._bgmPlaying));
    this.root.classList.toggle('is-dancing', shouldDance);
    if (shouldDance) {
      this.root.style.setProperty('--bot-beat', this._mythicPlaying ? '0.46s' : '0.78s');
    } else {
      this.root.style.removeProperty('--bot-beat');
    }
  }

  triggerMood(mood = 'celebrate', durationMs = 1800) {
    if (!this.root) return;
    const cls = mood === 'shake' ? 'bot-shake' : mood === 'speak' ? 'bot-speak' : 'bot-celebrate';
    this.root.classList.remove('bot-celebrate', 'bot-shake', 'bot-speak');
    void this.root.offsetWidth;
    this.root.classList.add(cls);
    setTimeout(() => {
      if (this.root) this.root.classList.remove(cls);
    }, durationMs);
  }

  _syncAvatar() {
    const st = this.botModel.getState();
    const fabAvatar = this.$('#botFabAvatar');
    if (fabAvatar) fabAvatar.innerHTML = buildBotAvatarSvg(st, { size: 42 });

    const headAvatar = this.$('#botHeaderAvatar');
    if (headAvatar) headAvatar.innerHTML = buildBotAvatarSvg(st, { size: 40 });

    const nameEl = this.$('#botHeaderName');
    if (nameEl) nameEl.textContent = st.name || 'Lumi';

    const modeEl = this.$('#botModeBadge');
    if (modeEl) {
      const online = this.botModel.hasOnlineAi();
      modeEl.textContent = online ? '● AI' : '○ Offline';
      modeEl.classList.toggle('is-online', online);
    }

    const dustEl = this.$('#botDustCount');
    if (dustEl) dustEl.textContent = `✨ ${this.botModel.getFateDust()}`;

    const fxItem = BOT_ITEM_MAP.get(st.equipped?.effect);
    const fxClass = (fxItem && fxItem.cssClass) || '';
    if (this.root) {
      ['fx-sparkle', 'fx-mist', 'fx-arc', 'fx-petals', 'fx-cosmic'].forEach(c => {
        this.root.classList.toggle(c, c === fxClass);
      });
    }

    this._syncDanceState();
  }

  render() {
    if (!this.root) return;
    this._syncAvatar();
    const isVi = this._isVi();

    this.root.querySelectorAll('[data-bot-tab]').forEach(btn => {
      const k = btn.dataset.botTab;
      btn.classList.toggle('is-active', k === this._activeTab);
      if (k === 'chat') btn.textContent = '💬 Chat';
      if (k === 'wardrobe') btn.textContent = isVi ? '👗 Tủ đồ' : '👗 Wardrobe';
      if (k === 'shop') btn.textContent = isVi ? '🛒 Shop Bot' : '🛒 Bot Shop';
    });

    const body = this.$('#botTabBody');
    if (!body) return;
    body.replaceChildren();

    if (this._activeTab === 'chat') {
      this._renderChatTab(body, isVi);
    } else if (this._activeTab === 'wardrobe') {
      this._renderWardrobeTab(body, isVi);
    } else {
      this._renderShopTab(body, isVi);
    }
  }

  _renderChatTab(container, isVi) {
    const st = this.botModel.getState();

    const msgList = document.createElement('div');
    msgList.className = 'bot-chat-list';

    if (!st.history.length) {
      const hello = document.createElement('div');
      hello.className = 'bot-msg is-bot';
      hello.textContent = isVi
        ? `Chào bạn! Mình là ${st.name}. Hỏi gì về Gacha, Luck hay Cốt truyện cứ nhắn nhé! ✨`
        : `Hey! I'm ${st.name}. Ask me anything about pulls, luck, or stories! ✨`;
      msgList.appendChild(hello);
    } else {
      st.history.forEach(m => {
        const bubble = document.createElement('div');
        bubble.className = 'bot-msg ' + (m.role === 'user' ? 'is-user' : 'is-bot');
        bubble.textContent = m.text;
        msgList.appendChild(bubble);
      });
    }

    const chips = document.createElement('div');
    chips.className = 'bot-chips';
    const quickList = isVi
      ? ['Chúc may mắn!', 'Ví còn bao nhiêu?', 'Nên quay không?']
      : ['Wish me luck!', 'Check my gems', 'Should I spin?'];
    quickList.forEach(txt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bot-chip';
      b.textContent = txt;
      b.onclick = () => this._handleSend(txt);
      chips.appendChild(b);
    });

    const form = document.createElement('form');
    form.className = 'bot-chat-form';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 200;
    input.placeholder = isVi ? `Nhắn cho ${st.name}...` : `Message ${st.name}...`;
    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'btn bot-send-btn';
    sendBtn.textContent = this._sending ? '...' : '➤';
    sendBtn.disabled = this._sending;
    form.append(input, sendBtn);

    form.onsubmit = e => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val || this._sending) return;
      input.value = '';
      this._handleSend(val);
    };

    container.append(msgList, chips, form);
    msgList.scrollTop = msgList.scrollHeight;
  }

  async _handleSend(text) {
    if (this._sending) return;
    this._sending = true;
    this.triggerMood('speak', 900);
    this.render();
    try {
      await this.botModel.sendMessage(text, this._isVi() ? 'vi' : 'en');
    } finally {
      this._sending = false;
      this.render();
    }
  }

  _renderWardrobeTab(container, isVi) {
    const st = this.botModel.getState();

    // Preview + Rename + Personality + Dance Toggle
    const topCard = document.createElement('div');
    topCard.className = 'bot-wardrobe-top';

    const preview = document.createElement('div');
    preview.className = 'bot-wardrobe-preview';
    preview.innerHTML = buildBotAvatarSvg(st, { size: 76 });

    const controls = document.createElement('div');
    controls.className = 'bot-wardrobe-meta';

    const nameRow = document.createElement('div');
    nameRow.className = 'bot-inline-row';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.maxLength = 20;
    nameInput.value = st.name;
    nameInput.placeholder = isVi ? 'Tên Bot (1-20 ký tự)' : 'Bot Name (1-20 chars)';
    const saveNameBtn = document.createElement('button');
    saveNameBtn.type = 'button';
    saveNameBtn.className = 'btn sm';
    saveNameBtn.textContent = isVi ? 'Lưu' : 'Save';
    saveNameBtn.onclick = () => {
      const r = this.botModel.setName(nameInput.value);
      if (r.success) this._toast(isVi ? `✨ Đã đổi tên thành ${r.name}` : `✨ Renamed to ${r.name}`);
    };
    nameRow.append(nameInput, saveNameBtn);

    const pRow = document.createElement('div');
    pRow.className = 'bot-personality-row';
    Object.values(BOT_PERSONALITIES).forEach(p => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bot-chip' + (st.personality === p.id ? ' is-active' : '');
      b.textContent = `${p.icon} ${isVi ? p.nameVi : p.nameEn}`;
      b.onclick = () => {
        this.botModel.setPersonality(p.id);
        this.triggerMood('celebrate', 700);
      };
      pRow.appendChild(b);
    });

    const danceLabel = document.createElement('label');
    danceLabel.className = 'bot-dance-toggle';
    const danceChk = document.createElement('input');
    danceChk.type = 'checkbox';
    danceChk.checked = Boolean(st.danceEnabled);
    danceChk.onchange = () => {
      this.botModel.setDanceEnabled(danceChk.checked);
    };
    const danceSpan = document.createElement('span');
    danceSpan.textContent = isVi ? '💃 Nhảy theo nhạc (BGM / Mythic)' : '💃 Dance to Music';
    danceLabel.append(danceChk, danceSpan);

    controls.append(nameRow, pRow, danceLabel);
    topCard.append(preview, controls);
    container.appendChild(topCard);

    // 6-slot tabs
    const slotBar = document.createElement('div');
    slotBar.className = 'bot-slot-bar';
    BOT_SLOTS.forEach(slot => {
      const lbl = BOT_SLOT_LABELS[slot];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bot-slot-btn' + (this._activeSlot === slot ? ' is-active' : '');
      b.textContent = `${lbl.icon} ${isVi ? lbl.vi : lbl.en}`;
      b.onclick = () => {
        this._activeSlot = slot;
        this.render();
      };
      slotBar.appendChild(b);
    });
    container.appendChild(slotBar);

    // Items grid for active slot
    const grid = document.createElement('div');
    grid.className = 'bot-items-grid';
    BOT_ITEMS.filter(it => it.slot === this._activeSlot).forEach(item => {
      const owned = this.botModel.isOwned(item.id);
      const equipped = st.equipped[item.slot] === item.id;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `bot-item-card rar-${item.rarity}`
        + (equipped ? ' is-equipped' : '')
        + (!owned ? ' is-locked' : '');
      const title = document.createElement('div');
      title.className = 'bot-item-name';
      title.textContent = isVi ? item.nameVi : item.nameEn;
      const tag = document.createElement('div');
      tag.className = 'bot-item-tag';
      tag.textContent = equipped
        ? (isVi ? '✓ Đang dùng' : '✓ Equipped')
        : owned
          ? (isVi ? 'Trang bị' : 'Equip')
          : '🔒';
      card.append(title, tag);
      card.onclick = () => {
        if (!owned) {
          this._activeTab = 'shop';
          this.render();
          return;
        }
        this.botModel.equipItem(item.id);
        this.triggerMood('celebrate', 600);
      };
      grid.appendChild(card);
    });
    container.appendChild(grid);

    // Custom color pickers (primary, glow, eye)
    const activeColors = this.botModel.getActiveColors();
    const colorWrap = document.createElement('div');
    colorWrap.className = 'bot-color-row';
    const parts = [
      ['primary', isVi ? 'Thân' : 'Body'],
      ['glow', isVi ? 'Hào quang' : 'Glow'],
      ['eye', isVi ? 'Mắt' : 'Eye']
    ];
    parts.forEach(([key, label]) => {
      const lbl = document.createElement('label');
      lbl.className = 'bot-color-pill';
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.value = activeColors[key];
      inp.onchange = () => this.botModel.setCustomColor(key, inp.value);
      const sp = document.createElement('span');
      sp.textContent = label;
      lbl.append(inp, sp);
      colorWrap.appendChild(lbl);
    });
    const resetColors = document.createElement('button');
    resetColors.type = 'button';
    resetColors.className = 'bot-chip';
    resetColors.textContent = '↺';
    resetColors.title = isVi ? 'Đặt lại màu' : 'Reset colors';
    resetColors.onclick = () => this.botModel.clearCustomColors();
    colorWrap.appendChild(resetColors);
    container.appendChild(colorWrap);

    // Build Code Export / Import
    const codeRow = document.createElement('div');
    codeRow.className = 'bot-code-row';
    const btnCopy = document.createElement('button');
    btnCopy.type = 'button';
    btnCopy.className = 'btn ghost sm';
    btnCopy.textContent = isVi ? '📋 Copy Build Code' : '📋 Copy Build Code';
    btnCopy.onclick = async () => {
      const code = this.botModel.exportBuildCode();
      try {
        await navigator.clipboard.writeText(code);
        this._toast(isVi ? '✅ Đã copy mã style Bot!' : '✅ Copied Bot build code!');
      } catch (_) {
        prompt(isVi ? 'Copy mã style Bot:' : 'Copy Bot build code:', code);
      }
    };
    const btnImport = document.createElement('button');
    btnImport.type = 'button';
    btnImport.className = 'btn ghost sm';
    btnImport.textContent = isVi ? '📥 Paste Code' : '📥 Paste Code';
    btnImport.onclick = () => {
      const code = prompt(isVi ? 'Dán mã WAYBOT2:...' : 'Paste WAYBOT2:... build code:');
      if (!code) return;
      const r = this.botModel.importBuildCode(code);
      if (r.success) {
        this._toast(isVi
          ? `✅ Đã nhập style của ${r.name}${r.skippedLocked ? ` (bỏ qua ${r.skippedLocked} món chưa mở)` : ''}`
          : `✅ Imported ${r.name}'s build${r.skippedLocked ? ` (${r.skippedLocked} locked skipped)` : ''}`);
        this.triggerMood('celebrate', 900);
      } else {
        this._toast(isVi ? '⚠️ Mã Build Code không hợp lệ!' : '⚠️ Invalid Build Code!');
      }
    };
    codeRow.append(btnCopy, btnImport);
    container.appendChild(codeRow);
  }

  _renderShopTab(container, isVi) {
    const wallet = document.createElement('div');
    wallet.className = 'bot-wallet-bar';
    const gems = this.userProfileModel ? this.userProfileModel.getGems() : 0;
    const dust = this.botModel.getFateDust();
    wallet.innerHTML = `<span>💎 ${gems.toLocaleString('en-US')}</span><span>✨ ${dust} Dust</span>`;
    container.appendChild(wallet);

    // Quick consumable purchases
    const quick = document.createElement('div');
    quick.className = 'bot-quick-shop';
    ['charm_basic', 'heart_potion'].forEach(id => {
      const it = SHOP_ITEMS[id];
      if (!it) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ghost sm';
      btn.textContent = `${it.icon} ${isVi ? it.nameVi : it.nameEn} · ${it.price} 💎`;
      btn.onclick = () => {
        if (!this.userProfileModel) return;
        const r = this.userProfileModel.buyShopItem(id, 1);
        if (r.success) {
          if (this.audioView) this.audioView.playCheckInFanfare?.() || this.audioView.chime?.();
          this._toast(isVi ? `✅ Đã mua ${it.nameVi}!` : `✅ Bought ${it.nameEn}!`);
          this.render();
        } else {
          this._toast(isVi ? '💎 Không đủ Gem!' : '💎 Not enough Gems!');
        }
      };
      quick.appendChild(btn);
    });
    container.appendChild(quick);

    // Cosmetics grid (unowned first)
    const grid = document.createElement('div');
    grid.className = 'bot-shop-grid';
    const list = [...BOT_ITEMS]
      .filter(i => !i.defaultOwned)
      .sort((a, b) => Number(this.botModel.isOwned(a.id)) - Number(this.botModel.isOwned(b.id)));

    list.forEach(item => {
      const owned = this.botModel.isOwned(item.id);
      const card = document.createElement('div');
      card.className = `bot-shop-card rar-${item.rarity}` + (owned ? ' is-owned' : '');

      const head = document.createElement('div');
      head.className = 'bot-shop-head';
      const lbl = BOT_SLOT_LABELS[item.slot];
      head.innerHTML = `<span class="bot-shop-name">${lbl.icon} ${isVi ? item.nameVi : item.nameEn}</span><span class="bot-rar-tag">${item.rarity.toUpperCase()}</span>`;

      const foot = document.createElement('div');
      foot.className = 'bot-shop-foot';
      if (owned) {
        const done = document.createElement('span');
        done.className = 'bot-owned-tag';
        done.textContent = isVi ? '✓ Đã sở hữu' : '✓ Owned';
        foot.appendChild(done);
      } else {
        const bGem = document.createElement('button');
        bGem.type = 'button';
        bGem.className = 'btn sm';
        bGem.textContent = `${item.priceGems} 💎`;
        bGem.onclick = () => this._handleBuy(item.id, 'gems');

        const bDust = document.createElement('button');
        bDust.type = 'button';
        bDust.className = 'btn ghost sm';
        bDust.textContent = `${item.priceDust} ✨`;
        bDust.onclick = () => this._handleBuy(item.id, 'dust');

        foot.append(bGem, bDust);
      }
      card.append(head, foot);
      grid.appendChild(card);
    });
    container.appendChild(grid);
  }

  _handleBuy(itemId, currency) {
    const isVi = this._isVi();
    const r = this.botModel.buyItem(itemId, currency);
    if (!r.success) {
      if (r.error === 'not_enough_dust') {
        this._toast(isVi ? '✨ Không đủ Fate Dust! Hãy bán bớt thẻ.' : '✨ Not enough Fate Dust!');
      } else {
        this._toast(isVi ? '💎 Không đủ Gem!' : '💎 Not enough Gems!');
      }
      return;
    }
    if (this.audioView) this.audioView.playSellSound?.() || this.audioView.chime?.();
    this.triggerMood('celebrate', 1200);
    this._toast(isVi ? `🎉 Đã mở khóa & trang bị ${r.item.nameVi}!` : `🎉 Unlocked & equipped ${r.item.nameEn}!`);
  }
}

export default CompanionBotView;
