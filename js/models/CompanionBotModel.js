/**
 * @file CompanionBotModel.js
 * @description Hybrid Companion Bot v2.0 Model:
 * - State persisted in localStorage (`wg_companion_v2`) & Neon `settings_json.companion`
 * - Dual Reply Engine: uses StoryModel's configured AI provider/model/key + rich VI/EN offline fallback
 * - 6 customizable avatar slots + custom color overrides
 * - Build Code export/import (Base64 JSON)
 * - Admin Mode auto-unlock for all BOT_ITEMS
 * - Shared Gems + Fate Dust economy
 */

import {
  DEFAULT_BOT_NAME,
  BOT_ITEMS,
  BOT_ITEM_MAP,
  BOT_SLOTS,
  BOT_PERSONALITIES,
  DEFAULT_EQUIPPED,
  getBotInterventionChance
} from '../data/BotItems.js';

const STORAGE_KEY = 'wg_companion_v2';
const MAX_HISTORY = 25;

function getDefaultOwned() {
  return BOT_ITEMS.filter(i => i.defaultOwned).map(i => i.id);
}

function encodeBase64Unicode(str) {
  try {
    if (typeof btoa === 'function') {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      bytes.forEach(b => { bin += String.fromCharCode(b); });
      return btoa(bin);
    }
  } catch (_) {}
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64');
  }
  return '';
}

function decodeBase64Unicode(b64) {
  try {
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, ch => ch.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
  } catch (_) {}
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf8');
  }
  return '';
}

function isValidHexColor(val) {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

export class CompanionBotModel {
  constructor({ userProfileModel = null, storyModel = null, inventoryModel = null } = {}) {
    this.userProfileModel = userProfileModel;
    this.storyModel = storyModel;
    this.inventoryModel = inventoryModel;
    this._listeners = [];
    this.state = this._load();
    this._status = this.hasOnlineAi() ? 'online' : 'offline';
    this._lastError = '';
    this._lastFailedUserText = '';
    this._activeRequestId = 0;
  }

  _defaultState() {
    return {
      enabled: true,
      name: DEFAULT_BOT_NAME,
      personality: 'hype',
      equipped: {
        ...DEFAULT_EQUIPPED,
        customColors: { primary: '', glow: '', eye: '' }
      },
      ownedItems: getDefaultOwned(),
      fateDust: 50,
      mood: 'idle',
      history: [],
      interventionEnabled: true,
      danceEnabled: true,
      roamingEnabled: true,
      proactiveEnabled: true
    };
  }

  _normalize(raw = {}) {
    const def = this._defaultState();
    const src = raw && typeof raw === 'object' ? raw : {};

    const cleanName = String(src.name || DEFAULT_BOT_NAME).trim().slice(0, 20) || DEFAULT_BOT_NAME;
    const personality = BOT_PERSONALITIES[src.personality] ? src.personality : 'hype';

    const rawEq = src.equipped && typeof src.equipped === 'object' ? src.equipped : {};
    const equipped = { ...def.equipped };
    BOT_SLOTS.forEach(slot => {
      const candidate = rawEq[slot];
      if (candidate && BOT_ITEM_MAP.has(candidate) && BOT_ITEM_MAP.get(candidate).slot === slot) {
        equipped[slot] = candidate;
      }
    });

    const rawColors = rawEq.customColors && typeof rawEq.customColors === 'object' ? rawEq.customColors : {};
    equipped.customColors = {
      primary: isValidHexColor(rawColors.primary) ? rawColors.primary.trim() : '',
      glow: isValidHexColor(rawColors.glow) ? rawColors.glow.trim() : '',
      eye: isValidHexColor(rawColors.eye) ? rawColors.eye.trim() : ''
    };

    const ownedSet = new Set(getDefaultOwned());
    if (Array.isArray(src.ownedItems)) {
      src.ownedItems.forEach(id => {
        if (BOT_ITEM_MAP.has(id)) ownedSet.add(id);
      });
    }

    const history = Array.isArray(src.history)
      ? src.history
          .filter(m => m && typeof m.text === 'string' && (m.role === 'user' || m.role === 'bot'))
          .slice(-MAX_HISTORY)
          .map(m => ({
            role: m.role,
            text: m.text.slice(0, 600),
            ts: Number(m.ts) || Date.now(),
            mode: m.mode === 'ai' ? 'ai' : 'offline'
          }))
      : [];

    return {
      enabled: src.enabled !== undefined ? Boolean(src.enabled) : true,
      name: cleanName,
      personality,
      equipped,
      ownedItems: [...ownedSet],
      fateDust: Math.max(0, Math.floor(Number(src.fateDust ?? def.fateDust) || 0)),
      mood: typeof src.mood === 'string' ? src.mood : 'happy',
      history,
      interventionEnabled: src.interventionEnabled !== undefined ? Boolean(src.interventionEnabled) : true,
      danceEnabled: src.danceEnabled !== undefined ? Boolean(src.danceEnabled) : true,
      roamingEnabled: src.roamingEnabled !== undefined ? Boolean(src.roamingEnabled) : true,
      proactiveEnabled: src.proactiveEnabled !== undefined ? Boolean(src.proactiveEnabled) : true
    };
  }

  _load() {
    try {
      if (typeof localStorage === 'undefined') return this._defaultState();
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return this._defaultState();
      return this._normalize(JSON.parse(raw));
    } catch (_) {
      return this._defaultState();
    }
  }

  _save(sync = true) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      }
    } catch (_) {}
    this._notify();
    if (sync && this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
      this.userProfileModel.scheduleSyncState();
    }
  }

  onChange(fn) {
    if (typeof fn === 'function') this._listeners.push(fn);
  }

  _notify() {
    this._listeners.forEach(fn => {
      try { fn(this.state); } catch (_) {}
    });
  }

  getState() {
    return this.state;
  }

  applyRemoteState(raw) {
    if (!raw || typeof raw !== 'object') return false;
    this.state = this._normalize(raw);
    this._save(false);
    return true;
  }

  resetState() {
    this.state = this._defaultState();
    this._save(false);
  }

  isAdmin() {
    return Boolean(this.userProfileModel && this.userProfileModel.isAdmin === true);
  }

  isOwned(itemId) {
    if (!BOT_ITEM_MAP.has(itemId)) return false;
    if (this.isAdmin()) return true;
    const item = BOT_ITEM_MAP.get(itemId);
    if (item.defaultOwned) return true;
    return this.state.ownedItems.includes(itemId);
  }

  getOwnedItems() {
    if (this.isAdmin()) return BOT_ITEMS.map(i => i.id);
    return [...this.state.ownedItems];
  }

  setEnabled(flag) {
    this.state.enabled = Boolean(flag);
    this._save(true);
    return this.state.enabled;
  }

  setInterventionEnabled(flag) {
    this.state.interventionEnabled = Boolean(flag);
    this._save(true);
    return this.state.interventionEnabled;
  }

  setDanceEnabled(flag) {
    this.state.danceEnabled = Boolean(flag);
    this._save(true);
    return this.state.danceEnabled;
  }

  setRoamingEnabled(flag) {
    this.state.roamingEnabled = Boolean(flag);
    this._save(true);
    return this.state.roamingEnabled;
  }

  setProactiveEnabled(flag) {
    this.state.proactiveEnabled = Boolean(flag);
    this._save(true);
    return this.state.proactiveEnabled;
  }

  getPositionStorageKey() {
    const uid = this.userProfileModel && typeof this.userProfileModel.getUserId === 'function'
      ? this.userProfileModel.getUserId()
      : 'guest';
    return `wg_bot_pos_${uid}`;
  }

  saveWidgetPosition(pos) {
    if (!pos || !Number.isFinite(pos.left) || !Number.isFinite(pos.top)) return;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.getPositionStorageKey(), JSON.stringify({
          left: Math.round(pos.left),
          top: Math.round(pos.top)
        }));
      }
    } catch (_) {}
  }

  loadWidgetPosition() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem(this.getPositionStorageKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Number.isFinite(parsed.left) && Number.isFinite(parsed.top)) {
        return { left: parsed.left, top: parsed.top };
      }
    } catch (_) {}
    return null;
  }

  clearWidgetPosition() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(this.getPositionStorageKey());
      }
    } catch (_) {}
  }

  unequipSlot(slot) {
    if (!BOT_SLOTS.includes(slot)) return { success: false, error: 'invalid_slot' };
    const fallback = DEFAULT_EQUIPPED[slot];
    if (!fallback) return { success: false, error: 'no_default' };
    this.state.equipped[slot] = fallback;
    this._save(true);
    return { success: true, slot, itemId: fallback };
  }

  getStatus() {
    if (this._status === 'thinking') return 'thinking';
    if (this._status === 'error') return 'error';
    return this.hasOnlineAi() ? 'online' : 'offline';
  }

  getLastError() {
    return this._lastError || '';
  }

  getLastFailedText() {
    return this._lastFailedUserText || '';
  }

  setName(rawName) {
    const clean = String(rawName || '').trim().slice(0, 20);
    if (!clean) return { success: false, error: 'invalid_name' };
    this.state.name = clean;
    this._save(true);
    return { success: true, name: clean };
  }

  setPersonality(pId) {
    if (!BOT_PERSONALITIES[pId]) return { success: false, error: 'invalid_personality' };
    this.state.personality = pId;
    this._save(true);
    return { success: true, personality: pId };
  }

  setMood(mood) {
    this.state.mood = String(mood || 'happy');
    this._notify();
  }

  getFateDust() {
    return Math.max(0, Math.floor(Number(this.state.fateDust) || 0));
  }

  addFateDust(amount = 0) {
    const n = Math.floor(Number(amount) || 0);
    if (n <= 0) return this.getFateDust();
    this.state.fateDust = this.getFateDust() + n;
    this._save(true);
    return this.state.fateDust;
  }

  spendFateDust(amount = 0) {
    const n = Math.floor(Number(amount) || 0);
    if (n <= 0) return true;
    if (this.getFateDust() < n) return false;
    this.state.fateDust -= n;
    this._save(true);
    return true;
  }

  unlockItem(itemId, autoEquip = false) {
    if (!BOT_ITEM_MAP.has(itemId)) return false;
    if (!this.state.ownedItems.includes(itemId)) {
      this.state.ownedItems.push(itemId);
    }
    if (autoEquip) {
      const item = BOT_ITEM_MAP.get(itemId);
      this.state.equipped[item.slot] = itemId;
    }
    this._save(true);
    return true;
  }

  equipItem(itemId) {
    const item = BOT_ITEM_MAP.get(itemId);
    if (!item) return { success: false, error: 'unknown_item' };
    if (!this.isOwned(itemId)) return { success: false, error: 'not_owned' };
    this.state.equipped[item.slot] = itemId;
    this._save(true);
    return { success: true, slot: item.slot, itemId };
  }

  setCustomColor(part, hex) {
    if (!['primary', 'glow', 'eye'].includes(part)) return false;
    const clean = String(hex || '').trim();
    this.state.equipped.customColors[part] = isValidHexColor(clean) ? clean : '';
    this._save(true);
    return true;
  }

  clearCustomColors() {
    this.state.equipped.customColors = { primary: '', glow: '', eye: '' };
    this._save(true);
  }

  buyItem(itemId, currency = 'gems') {
    const item = BOT_ITEM_MAP.get(itemId);
    if (!item) return { success: false, error: 'unknown_item' };
    if (this.isOwned(itemId)) return { success: false, error: 'already_owned' };

    if (currency === 'dust') {
      const cost = Number(item.priceDust) || 0;
      if (!this.spendFateDust(cost)) {
        return { success: false, error: 'not_enough_dust', cost };
      }
      this.unlockItem(itemId, true);
      return { success: true, currency: 'dust', cost, item };
    }

    const cost = Number(item.priceGems) || 0;
    if (!this.userProfileModel || this.userProfileModel.getGems() < cost) {
      return { success: false, error: 'not_enough_gems', cost };
    }
    this.userProfileModel.deductGems(cost);
    this.unlockItem(itemId, true);
    return { success: true, currency: 'gems', cost, item };
  }

  getActiveColors() {
    const palItem = BOT_ITEM_MAP.get(this.state.equipped.palette) || BOT_ITEM_MAP.get('pal_midnight_gold');
    const base = (palItem && palItem.colors) || { primary: '#1e1b2e', glow: '#fbbf24', eye: '#fef08a' };
    const cc = this.state.equipped.customColors || {};
    return {
      primary: isValidHexColor(cc.primary) ? cc.primary : base.primary,
      glow: isValidHexColor(cc.glow) ? cc.glow : base.glow,
      eye: isValidHexColor(cc.eye) ? cc.eye : base.eye
    };
  }

  // ---- Build Sharing (Export / Import Bot Style Code) ----
  exportBuildCode() {
    const payload = {
      v: 2,
      name: this.state.name,
      personality: this.state.personality,
      equipped: {
        hair: this.state.equipped.hair,
        outfit: this.state.equipped.outfit,
        accessory: this.state.equipped.accessory,
        effect: this.state.equipped.effect,
        palette: this.state.equipped.palette,
        face: this.state.equipped.face,
        customColors: {
          primary: this.state.equipped.customColors?.primary || '',
          glow: this.state.equipped.customColors?.glow || '',
          eye: this.state.equipped.customColors?.eye || ''
        }
      }
    };
    return 'WAYBOT2:' + encodeBase64Unicode(JSON.stringify(payload));
  }

  importBuildCode(rawCode) {
    const s = String(rawCode || '').trim();
    if (!s) return { success: false, error: 'empty_code' };
    const b64 = s.startsWith('WAYBOT2:') ? s.slice(8).trim() : s;
    try {
      const jsonStr = decodeBase64Unicode(b64);
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object' || !parsed.equipped) {
        return { success: false, error: 'invalid_payload' };
      }

      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        this.state.name = parsed.name.trim().slice(0, 20);
      }
      if (BOT_PERSONALITIES[parsed.personality]) {
        this.state.personality = parsed.personality;
      }

      const nextEq = { ...this.state.equipped };
      let skipped = 0;
      BOT_SLOTS.forEach(slot => {
        const id = parsed.equipped[slot];
        if (!id || !BOT_ITEM_MAP.has(id) || BOT_ITEM_MAP.get(id).slot !== slot) return;
        if (this.isOwned(id)) {
          nextEq[slot] = id;
        } else {
          skipped++;
        }
      });

      const cc = parsed.equipped.customColors || {};
      nextEq.customColors = {
        primary: isValidHexColor(cc.primary) ? cc.primary.trim() : '',
        glow: isValidHexColor(cc.glow) ? cc.glow.trim() : '',
        eye: isValidHexColor(cc.eye) ? cc.eye.trim() : ''
      };

      this.state.equipped = nextEq;
      this._save(true);
      return { success: true, skippedLocked: skipped, name: this.state.name };
    } catch (_) {
      return { success: false, error: 'decode_failed' };
    }
  }

  // ---- Chat History & Dual Reply Engine ----
  addMessage(role, text, mode = 'offline') {
    const clean = String(text || '').trim().slice(0, 600);
    if (!clean) return null;
    const msg = { role, text: clean, ts: Date.now(), mode: mode === 'ai' ? 'ai' : 'offline' };
    this.state.history.push(msg);
    if (this.state.history.length > MAX_HISTORY) {
      this.state.history = this.state.history.slice(-MAX_HISTORY);
    }
    this._save(true);
    return msg;
  }

  clearHistory() {
    this.state.history = [];
    this._save(true);
  }

  hasOnlineAi() {
    if (!this.storyModel || typeof this.storyModel.getSettings !== 'function') return false;
    const st = this.storyModel.getSettings();
    return Boolean(st && st.provider && st.provider !== 'none' && (st.apiKey || st.key));
  }

  buildGameContextSnapshot(isVi = true, currentCard = null) {
    const pm = this.userProfileModel;
    const inv = this.inventoryModel || (pm && pm.inventoryModel);
    const gems = pm && typeof pm.getGems === 'function' ? pm.getGems() : 0;
    const tickets = pm && typeof pm.getTicketsX10 === 'function' ? pm.getTicketsX10() : 0;
    const sp = pm && typeof pm.getUnspentSP === 'function' ? pm.getUnspentSP() : 0;
    const dust = this.getFateDust();
    const cards = inv && typeof inv.getItems === 'function' ? inv.getItems() : [];
    const cardCount = cards.length;
    const latestCard = currentCard || (cards[0] && cards[0].card) || null;
    const latestName = latestCard ? latestCard.name : '';
    const latestTier = latestCard ? String(latestCard.tier || 'common').toUpperCase() : '';
    const canCheckIn = pm && typeof pm.canClaimCheckIn === 'function' ? pm.canClaimCheckIn() : false;
    const hasQuestReward = pm && typeof pm.hasUnclaimedQuestBadge === 'function' ? pm.hasUnclaimedQuestBadge() : false;
    const dailyProg = pm && pm.phaseB && pm.phaseB.daily_quests ? pm.phaseB.daily_quests.progress || {} : {};
    const unlockedBadges = pm && typeof pm.getBadgesState === 'function'
      ? Object.keys(pm.getBadgesState().unlocked || {}).length
      : 0;
    const eq = this.state.equipped || {};

    return {
      gems,
      dust,
      tickets,
      sp,
      cardCount,
      latestName,
      latestTier,
      canCheckIn,
      hasQuestReward,
      dailyProg,
      unlockedBadges,
      equippedSummary: Object.entries(eq)
        .filter(([k]) => BOT_SLOTS.includes(k))
        .map(([k, v]) => `${k}=${v}`)
        .join(', '),
      promptText: isVi
        ? `Dữ liệu thật: Gems=${gems}, Fate Dust=${dust}, Vé X10=${tickets}, SP=${sp}, Số thẻ=${cardCount}, Thẻ mới nhất=${latestName ? `${latestName} (${latestTier})` : 'chưa có'}, Điểm danh hôm nay=${canCheckIn ? 'chưa nhận' : 'đã nhận'}, Huy hiệu=${unlockedBadges}.`
        : `Live state: Gems=${gems}, Fate Dust=${dust}, 10X Tickets=${tickets}, SP=${sp}, Owned cards=${cardCount}, Latest card=${latestName ? `${latestName} (${latestTier})` : 'none'}, Check-In=${canCheckIn ? 'available' : 'claimed'}, Badges=${unlockedBadges}.`
    };
  }

  async sendMessage(userText, lang = 'vi', { currentCard = null, retry = false, timeoutMs = 20000 } = {}) {
    const clean = String(userText || '').trim();
    if (!clean) return null;

    const reqId = ++this._activeRequestId;
    this._lastError = '';
    this._lastFailedUserText = '';
    if (!retry) {
      this.addMessage('user', clean, 'offline');
    }

    const isVi = lang === 'vi';
    const personalityCfg = BOT_PERSONALITIES[this.state.personality] || BOT_PERSONALITIES.hype;
    const ctx = this.buildGameContextSnapshot(isVi, currentCard);

    if (this.hasOnlineAi() && typeof this.storyModel.callLLM === 'function') {
      this._status = 'thinking';
      this._notify();
      try {
        const recent = this.state.history.slice(-6).map(m => `${m.role === 'user' ? 'Player' : this.state.name}: ${m.text}`).join('\n');
        const prompt = isVi
          ? `Bạn là "${this.state.name}", trợ lý đồng hành chibi thân thiện trong game gacha "Who Are You (WAY)". Tính cách: ${personalityCfg.promptVi}\n${ctx.promptText}\nChỉ dùng số liệu thật ở trên, không bịa đặt. Trả lời ngắn gọn (1-3 câu tiếng Việt), sinh động, không markdown thừa.\nLịch sử gần đây:\n${recent}\nPlayer vừa nói: "${clean}"\nChỉ trả về câu thoại của ${this.state.name}.`
          : `You are "${this.state.name}", a friendly chibi companion bot inside the gacha game "Who Are You (WAY)". Personality: ${personalityCfg.promptEn}\n${ctx.promptText}\nUse only the real stats above; never invent numbers. Reply briefly (1-3 lively English sentences), no markdown bloat.\nRecent chat:\n${recent}\nPlayer said: "${clean}"\nReturn only ${this.state.name}'s reply line.`;

        let timeoutTimer = null;
        const reply = await Promise.race([
          this.storyModel.callLLM(prompt),
          new Promise((_, reject) => {
            timeoutTimer = setTimeout(() => reject(new Error('AI request timed out')), timeoutMs);
          })
        ]);
        if (timeoutTimer) clearTimeout(timeoutTimer);

        // Ignore stale overlapping response
        if (reqId !== this._activeRequestId) return null;

        const trimmed = String(reply || '').trim().replace(/^["']|["']$/g, '').slice(0, 500);
        if (trimmed) {
          this._status = 'online';
          this._lastError = '';
          return this.addMessage('bot', trimmed, 'ai');
        }
        throw new Error('Empty AI response');
      } catch (err) {
        if (reqId !== this._activeRequestId) return null;
        this._status = 'error';
        this._lastError = (err && err.message) ? String(err.message).slice(0, 140) : 'AI request failed';
        this._lastFailedUserText = clean;
        this._notify();
        // Transparent fallback reply clearly marked offline
        const offlineReply = this.generateOfflineReply(clean, isVi, { currentCard });
        const msg = this.addMessage('bot', offlineReply, 'offline');
        return { ...msg, aiError: this._lastError };
      }
    }

    this._status = 'offline';
    const offlineReply = this.generateOfflineReply(clean, isVi, { currentCard });
    return this.addMessage('bot', offlineReply, 'offline');
  }

  generateOfflineReply(userText = '', isVi = true, { currentCard = null } = {}) {
    const q = String(userText || '').toLowerCase();
    const p = this.state.personality || 'hype';
    const n = this.state.name || DEFAULT_BOT_NAME;
    const ctx = this.buildGameContextSnapshot(isVi, currentCard);
    const gems = ctx.gems;
    const dust = ctx.dust;
    const tickets = ctx.tickets;
    const sp = ctx.sp;
    const cardCount = ctx.cardCount;

    // Exact factual context replies for specific gameplay questions
    if (/ví|gem|tiền|dust|bụi|tài khoản|còn bao nhiêu|wallet|balance/.test(q)) {
      return isVi
        ? `Hiện tại bạn có ${gems.toLocaleString('en-US')} Gems, ${dust} Fate Dust và ${tickets} Vé X10 nhé! ✨`
        : `You currently have ${gems.toLocaleString('en-US')} Gems, ${dust} Fate Dust, and ${tickets} 10X Tickets! ✨`;
    }
    if (/thẻ mới|vừa quay|vừa nhận|recent|latest|collection|bộ sưu tập|kho thẻ/.test(q)) {
      if (ctx.latestName) {
        return isVi
          ? `Thẻ gần nhất của bạn là ${ctx.latestName} (${ctx.latestTier})! Hiện kho đang có ${cardCount} thẻ. 🎉`
          : `Your latest card is ${ctx.latestName} (${ctx.latestTier})! You own ${cardCount} cards total. 🎉`;
      }
      return isVi
        ? `Bạn đang có ${cardCount} thẻ trong kho. Quay thêm 1 lượt để Lumi xem thẻ mới nhé! 🎲`
        : `You have ${cardCount} cards in your Archive. Spin once to reveal a new legend! 🎲`;
    }
    if (/nhiệm vụ|quest|điểm danh|check.?in|hôm nay/.test(q)) {
      const ciText = ctx.canCheckIn
        ? (isVi ? 'chưa nhận điểm danh 7 ngày' : '7-day check-in is ready')
        : (isVi ? 'đã điểm danh hôm nay rồi' : 'today\'s check-in is done');
      const spText = sp > 0
        ? (isVi ? ` Bạn còn ${sp} SP chưa nâng kỹ năng đấy!` : ` You also have ${sp} unspent SP!`)
        : '';
      return isVi
        ? `Hôm nay bạn ${ciText} (đã quay ${ctx.dailyProg.daily_spin_1 || 0} lượt, ${ctx.dailyProg.daily_story_1 || 0} truyện).${spText} 📋`
        : `Today's status: ${ciText} (${ctx.dailyProg.daily_spin_1 || 0} spins, ${ctx.dailyProg.daily_story_1 || 0} stories).${spText} 📋`;
    }
    if (/kỹ năng|skill|sp\b/.test(q)) {
      return isVi
        ? `Bạn đang có ${sp} SP khả dụng! Mở tab Kỹ năng để nâng Luck, Ký Ức hoặc Linh Hồn Đồng Hành nhé! 🌳`
        : `You have ${sp} SP available! Visit Skill Tree to upgrade Luck, Memory, or Bot Mastery! 🌳`;
    }

    const pools = {
      vi: {
        hype: {
          spin: [
            `${n} ngửi thấy mùi Mythic rồi đó! Quay mạnh tay lên nào! 🔥✨`,
            `Pity sắp đầy rồi kìa, bấm SPIN ngay đi kẻo nguội tay! 🎲`
          ],
          luck: [
            `Chúc bạn kéo phát ăn ngay thẻ vàng sáng chói! ${n} đang truyền năng lượng nè! 🌟`,
            `Vào Cây Kỹ Năng nâng Vận May hoặc xài Bùa Luck là nổ hũ liền! 🍀`
          ],
          gems: [
            `Bạn đang có ${gems.toLocaleString('en-US')} 💎 và ${dust} Fate Dust! Vào Shop Bot sắm đồ cho ${n} đi~`,
            `Bán bớt thẻ trùng hoặc làm nhiệm vụ ngày là ví dày cộm ngay! 💰`
          ],
          greet: [
            `Chào đằng ấy! ${n} đã sẵn sàng đồng hành cùng bạn săn Mythic rồi đây! 🚀`,
            `Hé lô! Hôm nay muốn quay Gacha, Đấu Khẩu hay dệt cốt truyện nào? ✨`
          ],
          generic: [
            `Nghe cuốn quá! ${n} vote triển ngay cho nóng! 🔥`,
            `Chuẩn luôn! Cần ${n} hỗ trợ gì trong truyện hay Đấu Khẩu thì cứ gọi nha! 🤖`,
            `Tinh thần đang lên cao nè, quẩy tiếp thôi bạn ơi! ⭐`
          ]
        },
        sassy: {
          spin: [
            `Lại chuẩn bị quay hả? Đừng khóc khi ra Common nhé, ${n} không có khăn giấy đâu~ 😏`,
            `Bấm đi, để xem hôm nay số mệnh có chịu nể mặt bạn không nào! 🎲`
          ],
          luck: [
            `Cầu may với ${n}? Ok, +0.01% tâm linh, phần còn lại tự lo nha! 😎`,
            `Thử bớt tham đi biết đâu Mythic tự rơi vào đầu đấy~ ✨`
          ],
          gems: [
            `Ví đang có ${gems.toLocaleString('en-US')} 💎 và ${dust} Dust. Tiêu khéo kẻo sạch túi rồi lại nhìn ${n}! 💸`,
            `Bán mấy lá Common dư đi, chất đống trong kho có sinh lời đâu~`
          ],
          greet: [
            `Cuối cùng cũng chịu gọi ${n} rồi à? Tưởng bạn quên luôn bé bot này rồi chứ! 😒`,
            `Yo! Hôm nay lại định tạo drama lịch sử gì đây?`
          ],
          generic: [
            `Ừm... nghe cũng tạm ổn đấy, cho 7.5 điểm thôi~ 😏`,
            `${n} nghe rồi nhé. Có chắc đây là quyết định sáng suốt không?`,
            `Được thôi, làm tới đi, sai thì ${n} cười nhẹ một cái! 🤭`
          ]
        },
        mystic: {
          spin: [
            `Các vì sao đang xoay vần... một bóng hình định mệnh đang chờ phía sau vòng quay. 🔮`,
            `Lá bài tiếp theo đã được khắc tên trước khi ngươi chạm vào nút quay. ✨`
          ],
          luck: [
            `Vận may tựa làn sương: càng tĩnh tâm, ánh hoàng kim càng dễ hiện hình. 🌙`,
            `Hãy thắp sáng ngọn đèn kỹ năng, dòng chảy Tarot sẽ nghiêng về phía ngươi.`
          ],
          gems: [
            `Ngươi đang nắm giữ ${gems.toLocaleString('en-US')} 💎 và ${dust} Bụi Định Mệnh. Hãy chọn vật phẩm xứng tầm.`,
            `Mọi thẻ bài rời đi đều hóa thành Bụi Định Mệnh, nuôi dưỡng sức mạnh mới. ✨`
          ],
          greet: [
            `Lời chào từ khoảng không giữa các dòng thời gian. ${n} đã thấy ngươi trở lại. 🌌`,
            `Ánh sao dẫn lối ngươi tới đây. Ngươi tìm kiếm tri thức hay kỳ tích?`
          ],
          generic: [
            `Duyên số đang dệt nên một khúc quanh thú vị từ lời ngươi vừa nói. 🔮`,
            `${n} ghi nhận điềm báo này. Thời khắc then chốt sắp điểm.`,
            `Giữa ngàn vũ trụ, từng lựa chọn nhỏ đều vang vọng thành truyền thuyết. ✨`
          ]
        }
      },
      en: {
        hype: {
          spin: [
            `${n} smells a Mythic coming! Go hit that SPIN button! 🔥✨`,
            `Your pity bar is glowing — let's pull a legend! 🎲`
          ],
          luck: [
            `Channeling maximum gacha luck your way! Let's gooo! 🌟`,
            `Stack a Luck Charm or upgrade Luck Mastery and watch the sparks fly! 🍀`
          ],
          gems: [
            `You've got ${gems.toLocaleString('en-US')} 💎 and ${dust} Fate Dust! Check the Bot Shop too~`,
            `Sell spare cards or claim quests to fill up your vault fast! 💰`
          ],
          greet: [
            `Hey there! ${n} is hyped and ready to chase Mythics with you! 🚀`,
            `Welcome back! Spinning, clashing, or weaving a wild story today? ✨`
          ],
          generic: [
            `Love that energy! ${n} says go for it! 🔥`,
            `Count me in! Call ${n} anytime during your story runs! 🤖`,
            `Big main-character vibes right now! ⭐`
          ]
        },
        sassy: {
          spin: [
            `Spinning again? Don't blame ${n} if it's another Common~ 😏`,
            `Go ahead, let's watch fate test your patience. 🎲`
          ],
          luck: [
            `Granting you +0.01% emotional luck. Use it wisely! 😎`,
            `Maybe try pretending you don't care — Mythics love drama.`
          ],
          gems: [
            `Sitting on ${gems.toLocaleString('en-US')} 💎 and ${dust} Dust. Spend smarter than last time~ 💸`,
            `Forging or selling extra cards beats hoarding dust.`
          ],
          greet: [
            `Oh, you finally remembered ${n} exists! Cute. 😏`,
            `Hey. Ready to break another timeline today?`
          ],
          generic: [
            `Solid plan... I'd give it a generous 7/10. 😏`,
            `${n} heard you. Bold choice, let's see it play out.`,
            `Proceed at your own risk — I'll be taking notes. 🤭`
          ]
        },
        mystic: {
          spin: [
            `The astral wheel turns... a destined figure waits behind the next veil. 🔮`,
            `Your coming pull is already whispered among the stars. ✨`
          ],
          luck: [
            `Fortune favors the calm seeker; stillness invites golden light. 🌙`,
            `Attune your charms and the Tarot shall lean toward you.`
          ],
          gems: [
            `You hold ${gems.toLocaleString('en-US')} 💎 and ${dust} Fate Dust. Spend with foresight.`,
            `Even released cards return as Fate Dust to forge higher paths. ✨`
          ],
          greet: [
            `Greetings from between timelines. ${n} foresaw your return. 🌌`,
            `Starlight guides you here. Do you seek lore, victory, or omen?`
          ],
          generic: [
            `An intriguing ripple echoes through the tapestry from your words. 🔮`,
            `${n} marks this omen well. The turning point draws near.`,
            `Every small choice casts a long shadow across the multiverse. ✨`
          ]
        }
      }
    };

    const langPool = (isVi ? pools.vi : pools.en)[p] || (isVi ? pools.vi.hype : pools.en.hype);
    let bucket = langPool.generic;
    if (/quay|spin|gacha|pull|mythic|rare|pity/.test(q)) bucket = langPool.spin;
    else if (/luck|may|bùa|charm|hên|xui/.test(q)) bucket = langPool.luck;
    else if (/gem|tiền|dust|bụi|shop|mua|bán|sell|forge/.test(q)) bucket = langPool.gems;
    else if (/^(hi|hello|hey|chào|alo|yo|hé)\b/.test(q)) bucket = langPool.greet;

    return bucket[Math.floor(Math.random() * bucket.length)];
  }

  // ---- Story Intervention Roll (Skill Tree Branch #5) ----
  getInterventionChance() {
    const lv = (this.userProfileModel && typeof this.userProfileModel.getSkillLevel === 'function')
      ? this.userProfileModel.getSkillLevel('bot_mastery')
      : 0;
    return getBotInterventionChance(lv);
  }

  rollIntervention({ guaranteed = false } = {}) {
    if (!this.state.enabled || !this.state.interventionEnabled) {
      return { triggered: false, reason: 'disabled', chance: 0 };
    }
    const chance = guaranteed ? 100 : this.getInterventionChance();
    const roll = guaranteed ? 0 : Math.random() * 100;
    const triggered = guaranteed || roll < chance;
    return { triggered, chance, roll: Math.round(roll), guaranteed };
  }

  buildInterventionPayload(card, isVi = true) {
    const name = this.state.name || DEFAULT_BOT_NAME;
    const targetName = (card && card.name) || (isVi ? 'nhân vật này' : 'this figure');
    const p = this.state.personality || 'hype';

    const commentMap = {
      hype: isVi
        ? `${name} lao vào sân khấu! "Khoan đã! Để ${name} bơm chút phép bất ngờ vào màn đối đầu với ${targetName} nào!"`
        : `${name} bursts onto the scene! "Hold on! Let ${name} spice up this showdown with ${targetName}!"`,
      sassy: isVi
        ? `${name} khoanh tay bước ra: "Thấy bạn xử lý hơi run nên ${name} đành ra tay cứu nguy trước ${targetName} thôi~"`
        : `${name} folds arms: "You looked slightly doomed, so ${name} stepped in to save you from ${targetName}~"`,
      mystic: isVi
        ? `${name} lật lá bài ẩn: "Sợi chỉ định mệnh vừa rẽ nhánh. Ta mang đến một lối đi không có trong sử sách về ${targetName}."`
        : `${name} reveals a hidden Arcana: "Fate just fractured. I offer a path never recorded in ${targetName}'s chronicle."`
    };

    const wildcardChoice = {
      text: isVi
        ? `🤖 [Bot Wildcard] Nhờ ${name} tung chiêu bẻ cong định mệnh ngay lúc này!`
        : `🤖 [Bot Wildcard] Have ${name} bend fate with an unscripted twist!`,
      ch3: isVi
        ? `Đúng khoảnh khắc ngàn cân treo sợi tóc, ${name} bung tỏa hào quang và đảo lộn toàn bộ trật tự thời gian quanh ${targetName}. Mọi nhân chứng đều sững sờ khi lịch sử tự viết lại theo cách táo bạo nhất, ghi nhận cả dấu ấn của bạn lẫn ${name}!`
        : `At the razor's edge, ${name} unleashed a pulse of pure anomaly around ${targetName}. Witnesses gasped as history rewrote itself in the boldest twist imaginable — forever etching both your name and ${name} into the footnotes!`,
      item: {
        name: isVi ? `Ấn Ký Của ${name}` : `${name}'s Wildcard Sigil`,
        desc: isVi
          ? `Vật phẩm đặc biệt sinh ra từ cú can thiệp định mệnh của ${name}.`
          : `A rare relic born from ${name}'s fate intervention.`
      },
      isBotWildcard: true
    };

    return {
      botName: name,
      comment: commentMap[p] || commentMap.hype,
      wildcardChoice
    };
  }
}

export default CompanionBotModel;
