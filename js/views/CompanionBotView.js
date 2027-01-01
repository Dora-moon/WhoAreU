/**
 * @file CompanionBotView.js
 * @description Floating draggable WAY Companion Bot v2.1 — Lumi:
 * - Minimalist Chibi Human multi-layer SVG renderer (deterministic)
 * - Supports 42 BOT_ITEMS across 6 equipment slots + custom color overrides
 * - Mood system: idle, happy, excited, thinking, talking, sad, surprised, celebrating, sleeping
 * - Fully draggable in both collapsed FAB & expanded panel header (mouse/touch/pointer, clamped & persisted per user)
 * - Real conversation UI: avatars, timestamps, typing indicator, multiline Enter/Shift+Enter textarea, clear-chat, retry
 * - Context-aware game companion & configurable event-based proactive dialogue
 * - Wardrobe & Shop with slot/rarity filters, preview, buy/equip/unequip, build-code export/import
 */

import {
  BOT_ITEMS,
  BOT_ITEM_MAP,
  BOT_SLOTS,
  BOT_SLOT_LABELS,
  BOT_PERSONALITIES
} from '../data/BotItems.js';
import { SHOP_ITEMS } from '../models/PhaseBConstants.js';

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function buildBotAvatarSvg(state, { size = 64, mood = '' } = {}) {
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
  const baseExpr = (faceItem && faceItem.expr) || 'normal';
  const activeMood = mood || (state && state.mood) || 'idle';

  // Layer 1: Background Effect
  let fxSvg = '';
  if (fx === 'fx_sparkle') {
    fxSvg = `<g class="bot-fx-layer" fill="${glow}"><circle cx="14" cy="20" r="2.2"/><circle cx="86" cy="24" r="1.8"/><circle cx="18" cy="76" r="1.6"/><circle cx="82" cy="74" r="2.4"/><path d="M84 10l1.5 3.5 3.5 1.5-3.5 1.5L84 20l-1.5-3.5L79 15l3.5-1.5z"/></g>`;
  } else if (fx === 'fx_mist') {
    fxSvg = `<g class="bot-fx-layer" opacity="0.55"><ellipse cx="50" cy="86" rx="34" ry="8" fill="#a855f7"/><circle cx="20" cy="54" r="12" fill="#7c3aed" opacity="0.35"/><circle cx="80" cy="48" r="10" fill="#c084fc" opacity="0.35"/></g>`;
  } else if (fx === 'fx_arc') {
    fxSvg = `<g class="bot-fx-layer" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"><path d="M10 38l8-6-3 10 9-4"/><path d="M90 36l-8 7 4 9-9-3"/></g>`;
  } else if (fx === 'fx_cyan_aura') {
    fxSvg = `<g class="bot-fx-layer" fill="none"><circle cx="50" cy="50" r="42" stroke="#38bdf8" stroke-width="2.2" opacity="0.55"/><circle cx="50" cy="50" r="37" stroke="#e0f2fe" stroke-width="1" stroke-dasharray="4 6" opacity="0.7"/></g>`;
  } else if (fx === 'fx_floating_stars') {
    fxSvg = `<g class="bot-fx-layer" fill="#ffd700"><path d="M14 26l2 4 4 2-4 2-2 4-2-4-4-2 4-2z"/><path d="M84 22l1.8 3.6 3.6 1.8-3.6 1.8-1.8 3.6-1.8-3.6-3.6-1.8 3.6-1.8z"/><path d="M16 68l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5z" fill="#38bdf8"/></g>`;
  } else if (fx === 'fx_petals') {
    fxSvg = `<g class="bot-fx-layer" fill="#f9a8d4"><ellipse cx="18" cy="26" rx="4" ry="2" transform="rotate(-30 18 26)"/><ellipse cx="82" cy="30" rx="4" ry="2" transform="rotate(25 82 30)"/><ellipse cx="22" cy="68" rx="3.5" ry="1.8" transform="rotate(20 22 68)"/><ellipse cx="78" cy="66" rx="3.5" ry="1.8" transform="rotate(-25 78 66)"/></g>`;
  } else if (fx === 'fx_cosmic') {
    fxSvg = `<g class="bot-fx-layer" fill="none"><ellipse cx="50" cy="56" rx="43" ry="14" stroke="${glow}" stroke-width="2" stroke-dasharray="6 4" transform="rotate(-14 50 56)"/><circle cx="12" cy="60" r="2.6" fill="#38bdf8"/><circle cx="88" cy="46" r="2.6" fill="${glow}"/></g>`;
  }

  // Layer 2: Chibi Human Outfit & Small Hands
  let outfitSvg = `<path d="M27 91c3-18 11-26 23-26s20 8 23 26z" fill="${primary}" stroke="${glow}" stroke-width="2"/><path d="M40 67l10 10 10-10" fill="none" stroke="${glow}" stroke-width="1.8"/>`;
  if (outfit === 'outfit_neon_hoodie') {
    outfitSvg = `<path d="M25 91c3-18 12-26 25-26s22 8 25 26z" fill="${primary}" stroke="#22d3ee" stroke-width="2.4"/><path d="M40 67l10 14 10-14" fill="none" stroke="${glow}" stroke-width="2"/><line x1="45" y1="74" x2="45" y2="85" stroke="#22d3ee" stroke-width="1.4"/><line x1="55" y1="74" x2="55" y2="85" stroke="#22d3ee" stroke-width="1.4"/>`;
  } else if (outfit === 'outfit_archmage_robe') {
    outfitSvg = `<path d="M22 92c4-20 13-28 28-28s24 8 28 28z" fill="${primary}" stroke="${glow}" stroke-width="2.4"/><path d="M50 64v28" stroke="${glow}" stroke-width="2"/><circle cx="50" cy="75" r="3.4" fill="${glow}"/>`;
  } else if (outfit === 'outfit_golden_tarot') {
    outfitSvg = `<path d="M22 92c4-20 13-28 28-28s24 8 28 28z" fill="${primary}" stroke="#fde047" stroke-width="2.8"/><path d="M37 68l13 17 13-17" fill="none" stroke="#fde047" stroke-width="2.2"/><polygon points="50,70 54,76 50,82 46,76" fill="#fde047"/>`;
  } else if (outfit === 'outfit_adventurer') {
    outfitSvg = `<path d="M26 91c3-18 11-26 24-26s21 8 24 26z" fill="#3b2618" stroke="#ffd700" stroke-width="2"/><path d="M35 66 Q50 74 65 66 L61 74 Q50 79 39 74 Z" fill="#38bdf8"/><line x1="36" y1="72" x2="64" y2="89" stroke="#ffd700" stroke-width="3.2"/>`;
  } else if (outfit === 'outfit_royal_suit') {
    outfitSvg = `<path d="M24 92c3-19 12-27 26-27s23 8 26 27z" fill="#2d1f47" stroke="#ffd700" stroke-width="2.4"/><path d="M38 66l12 16 12-16" fill="#fef3c7" stroke="#ffd700" stroke-width="1.5"/><circle cx="50" cy="83" r="2.2" fill="#ffd700"/>`;
  }

  // Cute Chibi Human Hands (waving subtly via CSS when happy/excited/celebrating)
  const handsSvg = `<g class="bot-hands"><circle cx="24" cy="79" r="5.5" fill="#f8d2b8" stroke="${primary}" stroke-width="1.2"/><circle cx="76" cy="79" r="5.5" fill="#f8d2b8" stroke="${primary}" stroke-width="1.2"/></g>`;

  // Layer 3: Chibi Human Head & Neck
  const bodySvg = `<rect x="44" y="59" width="12" height="9" rx="4" fill="#f3c6a5"/><circle cx="50" cy="43" r="22" fill="#f8d2b8" stroke="${glow}" stroke-width="1.8"/>`;

  // Layer 4: Hair / Headwear
  let hairSvg = '';
  if (hair === 'hair_spiky') {
    hairSvg = `<path d="M28 40c1-16 11-23 17-21l5-8 6 8c7-3 15 4 16 21-6-8-13-11-22-11s-16 3-22 11z" fill="${primary}" stroke="${glow}" stroke-width="1.3"/>`;
  } else if (hair === 'hair_cyber_bob') {
    hairSvg = `<path d="M24 50c0-20 11-29 26-29s26 9 26 29l-6-4c-2-11-8-16-20-16s-18 5-20 16z" fill="${primary}" stroke="#22d3ee" stroke-width="1.6"/>`;
  } else if (hair === 'hair_royal_long') {
    hairSvg = `<path d="M24 44c0-17 11-24 26-24s26 7 26 24v22l-6-3V44c-3-8-10-12-20-12s-17 4-20 12v19l-6 3z" fill="${primary}" stroke="${glow}" stroke-width="1.4"/>`;
  } else if (hair === 'hair_flame_crown') {
    hairSvg = `<path d="M26 40c2-14 10-20 16-14l4-12 4 10 4-10 4 12c6-6 14 0 16 14-6-8-14-11-24-11s-18 3-24 11z" fill="#fb923c" stroke="#fde047" stroke-width="1.5"/>`;
  } else if (hair === 'hair_wizard_hat') {
    hairSvg = `<path d="M28 40c3-9 10-13 22-13s19 4 22 13z" fill="${primary}"/><ellipse cx="50" cy="28" rx="28" ry="6" fill="#2d1f47" stroke="#ffd700" stroke-width="1.6"/><path d="M32 27 L52 4 L68 27 Z" fill="#2d1f47" stroke="#ffd700" stroke-width="1.6"/><circle cx="51" cy="17" r="2.2" fill="#ffd700"/>`;
  } else if (hair === 'hair_twin_buns') {
    hairSvg = `<circle cx="29" cy="24" r="8" fill="${primary}" stroke="${glow}" stroke-width="1.3"/><circle cx="71" cy="24" r="8" fill="${primary}" stroke="${glow}" stroke-width="1.3"/><path d="M28 41c2-15 11-21 22-21s20 6 22 21c-6-8-13-11-22-11s-16 3-22 11z" fill="${primary}" stroke="${glow}" stroke-width="1.2"/>`;
  }

  // Layer 5: Face Expression (combines equipped face style + live mood override)
  const cheeks = `<circle cx="35" cy="49" r="3" fill="#f472b6" opacity="0.42"/><circle cx="65" cy="49" r="3" fill="#f472b6" opacity="0.42"/>`;
  const effectiveExpr =
    activeMood === 'sleeping' ? 'sleepy'
    : activeMood === 'sad' ? 'sad'
    : activeMood === 'surprised' ? 'surprised'
    : activeMood === 'excited' || activeMood === 'celebrating' ? 'starry'
    : baseExpr;

  let eyesSvg = `<circle cx="42" cy="44" r="3.4" fill="#1e1e2d"/><circle cx="58" cy="44" r="3.4" fill="#1e1e2d"/><circle cx="43.2" cy="42.8" r="1.2" fill="${eye}"/><circle cx="59.2" cy="42.8" r="1.2" fill="${eye}"/>`;
  let mouthSvg = `<path d="M44 52q6 5 12 0" fill="none" stroke="#1e1e2d" stroke-width="2.2" stroke-linecap="round"/>`;

  if (effectiveExpr === 'wink') {
    eyesSvg = `<circle cx="42" cy="44" r="3.4" fill="#1e1e2d"/><circle cx="43.2" cy="42.8" r="1.2" fill="${eye}"/><path d="M54 44h8" stroke="#1e1e2d" stroke-width="2.6" stroke-linecap="round"/>`;
  } else if (effectiveExpr === 'cool') {
    eyesSvg = `<rect x="37" y="42" width="10" height="4" rx="2" fill="#1e1e2d"/><rect x="53" y="42" width="10" height="4" rx="2" fill="#1e1e2d"/>`;
    mouthSvg = `<path d="M45 53h10" stroke="#1e1e2d" stroke-width="2.1" stroke-linecap="round"/>`;
  } else if (effectiveExpr === 'smug') {
    eyesSvg = `<path d="M37 44l9-2" stroke="#1e1e2d" stroke-width="2.6" stroke-linecap="round"/><path d="M63 44l-9-2" stroke="#1e1e2d" stroke-width="2.6" stroke-linecap="round"/>`;
    mouthSvg = `<path d="M44 53q8 4 13-2" fill="none" stroke="#1e1e2d" stroke-width="2.1" stroke-linecap="round"/>`;
  } else if (effectiveExpr === 'starry') {
    eyesSvg = `<polygon fill="${glow}" stroke="#1e1e2d" stroke-width="0.6" points="42,38 43.8,42 48,43 44,45 43,49 41,45 37,43 40.5,42"/><polygon fill="${glow}" stroke="#1e1e2d" stroke-width="0.6" points="58,38 59.8,42 64,43 60,45 59,49 57,45 53,43 56.5,42"/>`;
    mouthSvg = `<path d="M43 51q7 8 14 0z" fill="#fb7185" stroke="#1e1e2d" stroke-width="1.5"/>`;
  } else if (effectiveExpr === 'sleepy') {
    eyesSvg = `<path d="M37 44q5 4 9 0" fill="none" stroke="#1e1e2d" stroke-width="2.3" stroke-linecap="round"/><path d="M54 44q5 4 9 0" fill="none" stroke="#1e1e2d" stroke-width="2.3" stroke-linecap="round"/>`;
    mouthSvg = `<circle cx="50" cy="53" r="2" fill="#1e1e2d"/>`;
  } else if (effectiveExpr === 'sad') {
    eyesSvg = `<circle cx="42" cy="45" r="3" fill="#1e1e2d"/><circle cx="58" cy="45" r="3" fill="#1e1e2d"/><path d="M38 40l6-2M62 40l-6-2" stroke="#1e1e2d" stroke-width="1.8" stroke-linecap="round"/>`;
    mouthSvg = `<path d="M44 55q6-4 12 0" fill="none" stroke="#1e1e2d" stroke-width="2.1" stroke-linecap="round"/>`;
  } else if (effectiveExpr === 'surprised') {
    eyesSvg = `<circle cx="42" cy="43" r="4.2" fill="#ffffff" stroke="#1e1e2d" stroke-width="1.8"/><circle cx="42" cy="43" r="2" fill="#1e1e2d"/><circle cx="58" cy="43" r="4.2" fill="#ffffff" stroke="#1e1e2d" stroke-width="1.8"/><circle cx="58" cy="43" r="2" fill="#1e1e2d"/>`;
    mouthSvg = `<circle cx="50" cy="54" r="3.4" fill="#fb7185" stroke="#1e1e2d" stroke-width="1.5"/>`;
  } else if (effectiveExpr === 'blush') {
    mouthSvg = `<path d="M43 52q7 6 14 0" fill="none" stroke="#1e1e2d" stroke-width="2.3" stroke-linecap="round"/>`;
  }

  if (activeMood === 'talking') {
    mouthSvg = `<ellipse class="bot-mouth-talk" cx="50" cy="53" rx="4.2" ry="3.2" fill="#fb7185" stroke="#1e1e2d" stroke-width="1.4"/>`;
  }
  const blushOpacity = effectiveExpr === 'blush' ? `<circle cx="34" cy="49" r="4.2" fill="#f472b6" opacity="0.62"/><circle cx="66" cy="49" r="4.2" fill="#f472b6" opacity="0.62"/>` : cheeks;
  const faceSvg = `${blushOpacity}<g class="bot-eyes">${eyesSvg}</g>${mouthSvg}`;

  // Thought bubble hint when thinking
  const thinkBadge = activeMood === 'thinking'
    ? `<g fill="#38bdf8" opacity="0.9"><circle cx="77" cy="24" r="2.2"/><circle cx="83" cy="18" r="3.2"/><circle cx="90" cy="12" r="4.2"/></g>`
    : '';

  // Layer 6: Accessory
  let accSvg = '';
  if (acc === 'acc_shades') {
    accSvg = `<g><rect x="33" y="39" width="15" height="9" rx="3" fill="#090d16" stroke="${glow}" stroke-width="1.5"/><rect x="52" y="39" width="15" height="9" rx="3" fill="#090d16" stroke="${glow}" stroke-width="1.5"/><line x1="48" y1="43" x2="52" y2="43" stroke="${glow}" stroke-width="1.8"/></g>`;
  } else if (acc === 'acc_round_glasses') {
    accSvg = `<g fill="none" stroke="#ffd700" stroke-width="1.7"><circle cx="42" cy="44" r="6.5"/><circle cx="58" cy="44" r="6.5"/><line x1="48.5" y1="44" x2="51.5" y2="44"/></g>`;
  } else if (acc === 'acc_gold_headphones') {
    accSvg = `<g><path d="M27 42 C27 17, 73 17, 73 42" fill="none" stroke="#ffd700" stroke-width="3.6" stroke-linecap="round"/><rect x="21" y="37" width="8" height="14" rx="4" fill="#ffd700" stroke="#92400e" stroke-width="1.2"/><rect x="71" y="37" width="8" height="14" rx="4" fill="#ffd700" stroke="#92400e" stroke-width="1.2"/></g>`;
  } else if (acc === 'acc_cat_ears') {
    accSvg = `<g fill="${primary}" stroke="${glow}" stroke-width="2"><polygon points="29,29 25,11 41,22"/><polygon points="71,29 75,11 59,22"/></g>`;
  } else if (acc === 'acc_star_crown') {
    accSvg = `<path d="M36 22l4-10 10 6 10-6 4 10z" fill="#fde047" stroke="#92400e" stroke-width="1.2"/>`;
  } else if (acc === 'acc_halo') {
    accSvg = `<ellipse cx="50" cy="11" rx="18" ry="4.5" fill="none" stroke="#fef08a" stroke-width="2.6"/>`;
  } else if (acc === 'acc_floating_book') {
    accSvg = `<g transform="translate(80 56) rotate(-12)"><rect x="-8" y="-10" width="16" height="20" rx="2" fill="#4c1d95" stroke="${glow}" stroke-width="1.5"/><line x1="-2" y1="-10" x2="-2" y2="10" stroke="${glow}" stroke-width="1.2"/></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" class="bot-avatar-svg mood-${escapeHtml(activeMood)}" data-mood="${escapeHtml(activeMood)}" role="img" aria-label="Lumi Companion Bot Avatar">${fxSvg}${outfitSvg}${handsSvg}${bodySvg}${hairSvg}${faceSvg}${accSvg}${thinkBadge}</svg>`;
}

export class CompanionBotView {
  constructor({ botModel, userProfileModel, cardView, audioView, inventoryModel = null, gachaController = null }) {
    this.$ = s => (typeof document !== 'undefined' ? document.querySelector(s) : null);
    this.botModel = botModel;
    this.userProfileModel = userProfileModel;
    this.cardView = cardView;
    this.audioView = audioView;
    this.inventoryModel = inventoryModel;
    this.gachaController = gachaController;

    this.root = null;
    this.fabBtn = null;
    this.panel = null;
    this.dragHandle = null;
    this.proactiveToastEl = null;

    this._activeTab = 'chat';
    this._activeSlot = 'hair';
    this._shopRarityFilter = 'all';
    this._open = false;
    this._mood = 'idle';
    this._mythicPlaying = false;
    this._bgmPlaying = false;
    this._sending = false;
    this._buying = false;
    this._draftText = '';
    this._bound = false;

    // Drag state
    this._dragging = false;
    this._dragMoved = false;
    this._dragStartX = 0;
    this._dragStartY = 0;
    this._dragOriginLeft = 0;
    this._dragOriginTop = 0;

    // Proactive event cooldown & dedup
    this._lastProactiveAt = 0;
    this._seenEventKeys = new Set();
    this._proactiveTimer = null;
    this._moodTimer = null;

    // Autonomous roaming state
    this._roamTimer = null;
    this._hovered = false;
    this._roamOffset = { x: 0, y: 0 };

    // Lumi Spin Log (NO level gate — available from Lv.1)
    this._spinLog = [];
  }

  /**
   * Append a spin / highlight / auto-spin event into Lumi's activity log.
   * Available at Lv.1 with NO level gate.
   */
  appendSpinLog(entry = {}) {
    if (!entry || typeof entry !== 'object') return;
    const item = {
      ts: Number(entry.ts) || Date.now(),
      type: String(entry.type || 'pull'),
      name: entry.name ? String(entry.name) : '',
      tier: String(entry.tier || 'common').toLowerCase(),
      score: entry.score != null ? Math.round(Number(entry.score) || 0) : null,
      isLimit: Boolean(entry.isLimit),
      cost: entry.cost != null ? Number(entry.cost) : null,
      reason: entry.reason ? String(entry.reason) : '',
      message: entry.message ? String(entry.message) : ''
    };
    this._spinLog.unshift(item);
    if (this._spinLog.length > 50) {
      this._spinLog = this._spinLog.slice(0, 50);
    }
    if (item.type === 'auto_stopped' && item.message && this.proactiveToastEl) {
      this.proactiveToastEl.textContent = `⏸ ${item.message}`;
      this.proactiveToastEl.hidden = false;
      clearTimeout(this._proactiveTimer);
      this._proactiveTimer = setTimeout(() => {
        if (this.proactiveToastEl) this.proactiveToastEl.hidden = true;
      }, 4500);
    }
    if (this._open && this._activeTab === 'chat') {
      this.render();
    }
  }

  getSpinLog() {
    return [...this._spinLog];
  }

  init() {
    this.root = this.$('#companionBot');
    if (!this.root || !this.botModel) return;
    if (this._bound) return;
    this._bound = true;

    this.fabBtn = this.$('#botFabBtn');
    this.panel = this.$('#botPanel');
    this.dragHandle = this.$('#botDragHandle');
    this.proactiveToastEl = this.$('#botProactiveToast');

    // Sync inventoryModel reference into model if available
    if (this.inventoryModel && !this.botModel.inventoryModel) {
      this.botModel.inventoryModel = this.inventoryModel;
    }

    // Collapsed by default as a circular glass button
    this._open = false;
    this._syncVisibility();
    this._restorePosition();

    // Dragging on both collapsed FAB and expanded panel header
    this._bindDragging();

    if (this.fabBtn) {
      this.fabBtn.onclick = e => {
        if (this._dragMoved) {
          e.preventDefault();
          e.stopPropagation();
          this._dragMoved = false;
          return;
        }
        this.toggleOpen();
      };
    }

    const closeBtn = this.$('#botCloseBtn');
    if (closeBtn) closeBtn.onclick = () => this.setOpen(false);

    const clearChatBtn = this.$('#botClearChatBtn');
    if (clearChatBtn) {
      clearChatBtn.onclick = () => {
        this.botModel.clearHistory();
        this._toast(this._isVi() ? '🗑 Đã xóa lịch sử chat với Lumi.' : '🗑 Cleared Lumi chat history.');
        this.render();
      };
    }

    // Tabs
    this.root.querySelectorAll('[data-bot-tab]').forEach(btn => {
      btn.onclick = () => {
        this._activeTab = btn.dataset.botTab || 'chat';
        this.render();
      };
    });

    // Hover pauses roaming cleanly
    this.root.addEventListener('pointerenter', () => { this._hovered = true; });
    this.root.addEventListener('pointerleave', () => { this._hovered = false; });

    // Listen to model changes
    this.botModel.onChange(() => {
      this._syncVisibility();
      this._syncAvatar();
      this._syncRoamingState();
      if (this._open) this.render();
    });

    // Audio-reactive dance & resize clamping listeners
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
      window.addEventListener('resize', () => this._clampPosition());
    }

    this._syncAvatar();
    this._syncDanceState();
    this._syncRoamingState();
  }

  _bindDragging() {
    if (!this.root) return;

    const startDrag = (e, handleEl) => {
      if (handleEl === this.dragHandle && e.target.closest('button, input, textarea, select')) {
        return;
      }
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

      this._dragging = true;
      this._dragMoved = false;
      this._dragStartX = e.clientX ?? (e.touches && e.touches[0]?.clientX) ?? 0;
      this._dragStartY = e.clientY ?? (e.touches && e.touches[0]?.clientY) ?? 0;

      const rect = this.root.getBoundingClientRect();
      this._dragOriginLeft = rect.left;
      this._dragOriginTop = rect.top;

      handleEl.setPointerCapture?.(e.pointerId);
    };

    const moveDrag = e => {
      if (!this._dragging) return;
      const cx = e.clientX ?? (e.touches && e.touches[0]?.clientX) ?? this._dragStartX;
      const cy = e.clientY ?? (e.touches && e.touches[0]?.clientY) ?? this._dragStartY;
      const dx = cx - this._dragStartX;
      const dy = cy - this._dragStartY;

      if (!this._dragMoved && Math.hypot(dx, dy) < 5) return;
      this._dragMoved = true;

      this.root.classList.add('is-dragging');
      this.root.style.right = 'auto';
      this.root.style.bottom = 'auto';

      const rect = this.root.getBoundingClientRect();
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
      const maxLeft = Math.max(8, vw - Math.max(48, rect.width) - 8);
      const maxTop = Math.max(8, vh - Math.max(48, rect.height) - 8);

      const left = Math.max(8, Math.min(maxLeft, this._dragOriginLeft + dx));
      const top = Math.max(8, Math.min(maxTop, this._dragOriginTop + dy));
      this.root.style.left = `${Math.round(left)}px`;
      this.root.style.top = `${Math.round(top)}px`;
    };

    const endDrag = e => {
      if (!this._dragging) return;
      this._dragging = false;
      this.root.classList.remove('is-dragging');
      if (e && e.pointerId != null) {
        this.fabBtn?.releasePointerCapture?.(e.pointerId);
        this.dragHandle?.releasePointerCapture?.(e.pointerId);
      }
      if (this._dragMoved) {
        const left = parseFloat(this.root.style.left);
        const top = parseFloat(this.root.style.top);
        if (Number.isFinite(left) && Number.isFinite(top)) {
          this.botModel.saveWidgetPosition({ left, top });
        }
        // Reset _dragMoved on next tick so synthetic click suppression works reliably
        setTimeout(() => { this._dragMoved = false; }, 60);
      }
    };

    if (this.fabBtn) {
      this.fabBtn.addEventListener('pointerdown', e => startDrag(e, this.fabBtn));
    }
    if (this.dragHandle) {
      this.dragHandle.addEventListener('pointerdown', e => startDrag(e, this.dragHandle));
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', moveDrag);
      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);
    }
  }

  _restorePosition() {
    if (!this.root || !this.botModel) return;
    const saved = this.botModel.loadWidgetPosition();
    if (!saved) return;
    this.root.style.right = 'auto';
    this.root.style.bottom = 'auto';
    this.root.style.left = `${saved.left}px`;
    this.root.style.top = `${saved.top}px`;
    this._clampPosition();
  }

  _clampPosition() {
    if (!this.root || this.root.hidden) return;
    if (!this.root.style.left || this.root.style.left === 'auto') return;
    const rect = this.root.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const w = Math.max(48, rect.width || 48);
    const h = Math.max(48, rect.height || 48);
    const maxLeft = Math.max(8, vw - w - 8);
    const maxTop = Math.max(8, vh - h - 8);
    const left = Math.max(8, Math.min(maxLeft, parseFloat(this.root.style.left) || 18));
    const top = Math.max(8, Math.min(maxTop, parseFloat(this.root.style.top) || (vh - 66)));
    this.root.style.left = `${Math.round(left)}px`;
    this.root.style.top = `${Math.round(top)}px`;
  }

  resetPosition() {
    if (!this.root) return;
    this.botModel.clearWidgetPosition();
    this.root.style.left = '';
    this.root.style.top = '';
    this.root.style.right = '';
    this.root.style.bottom = '';
  }

  _isVi() {
    return this.userProfileModel ? this.userProfileModel.lang === 'vi' : true;
  }

  _isLowFx() {
    return Boolean(typeof document !== 'undefined' && document.body && document.body.classList.contains('low-fx'));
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
    if (this._open) {
      this.render();
      this._clampPosition();
    } else {
      this._clampPosition();
    }
    this._syncRoamingState();
  }

  _canRoam() {
    if (!this.root || !this.botModel) return false;
    const st = this.botModel.getState();
    if (st.enabled === false || st.roamingEnabled === false) return false;
    if (this._open || this._dragging || this._hovered) return false;
    if (this._isLowFx()) return false;
    if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  }

  _syncRoamingState() {
    if (!this.root || !this.botModel) return;
    const st = this.botModel.getState();
    const enabled = st.roamingEnabled !== false && !this._isLowFx();
    this.root.classList.toggle('is-roaming-enabled', enabled);

    if (!enabled) {
      this._stopRoaming(true);
      return;
    }

    if (this._open) {
      this._stopRoaming(true);
      return;
    }

    if (!this._roamTimer) {
      this._scheduleNextRoam(1200);
    }
  }

  _stopRoaming(dockHome = false) {
    if (this._roamTimer) {
      clearTimeout(this._roamTimer);
      this._roamTimer = null;
    }
    if (dockHome && this.root) {
      this._roamOffset = { x: 0, y: 0 };
      this.root.style.setProperty('--bot-roam-x', '0px');
      this.root.style.setProperty('--bot-roam-y', '0px');
      this.root.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }

  _scheduleNextRoam(delayMs = null) {
    if (this._roamTimer) clearTimeout(this._roamTimer);
    const delay = delayMs != null ? delayMs : (4000 + Math.floor(Math.random() * 3000));
    this._roamTimer = setTimeout(() => {
      this._roamTimer = null;
      if (!this.botModel || this.botModel.getState().roamingEnabled === false) {
        this._stopRoaming(true);
        return;
      }
      if (this._canRoam()) {
        this._performRoamStep();
      }
      this._scheduleNextRoam();
    }, delay);
  }

  _performRoamStep() {
    if (!this.root || typeof window === 'undefined') return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const rect = this.root.getBoundingClientRect();
    const curLeft = rect.left - (this._roamOffset.x || 0);
    const curTop = rect.top - (this._roamOffset.y || 0);

    // Safe viewport margins so Lumi never clips under topbar or past edges
    const minLeft = 14;
    const maxLeft = Math.max(minLeft, vw - Math.max(52, rect.width || 52) - 24);
    const minTop = 86;
    const maxTop = Math.max(minTop, vh - Math.max(52, rect.height || 52) - 20);

    const targetLeft = minLeft + Math.random() * Math.max(0, Math.min(280, maxLeft - minLeft));
    const targetTop = Math.max(minTop, maxTop - Math.random() * Math.min(240, maxTop - minTop));

    const dx = Math.round(targetLeft - curLeft);
    const dy = Math.round(targetTop - curTop);
    this._roamOffset = { x: dx, y: dy };
    this.root.style.setProperty('--bot-roam-x', `${dx}px`);
    this.root.style.setProperty('--bot-roam-y', `${dy}px`);
    this.root.style.transform = `translate3d(${dx}px, ${dy}px, 0px)`;
  }

  _syncDanceState() {
    if (!this.root) return;
    const st = this.botModel.getState();
    const shouldDance = Boolean(st.danceEnabled && !this._isLowFx() && (this._mythicPlaying || this._bgmPlaying));
    this.root.classList.toggle('is-dancing', shouldDance);
    if (shouldDance) {
      this.root.style.setProperty('--bot-beat', this._mythicPlaying ? '0.46s' : '0.78s');
    } else {
      this.root.style.removeProperty('--bot-beat');
    }
  }

  triggerMood(mood = 'celebrating', durationMs = 1800) {
    const moodMap = {
      celebrate: 'celebrating',
      speak: 'talking',
      shake: 'sad'
    };
    const nextMood = moodMap[mood] || mood || 'idle';
    this._mood = nextMood;
    if (this.botModel) this.botModel.setMood(nextMood);

    if (this.root) {
      const animCls = nextMood === 'sad' ? 'bot-shake' : nextMood === 'talking' ? 'bot-speak' : (nextMood === 'celebrating' || nextMood === 'excited' ? 'bot-celebrate' : '');
      this.root.classList.remove('bot-celebrate', 'bot-shake', 'bot-speak');
      this.root.classList.remove('mood-idle', 'mood-happy', 'mood-excited', 'mood-thinking', 'mood-talking', 'mood-sad', 'mood-surprised', 'mood-celebrating', 'mood-sleeping');
      this.root.classList.add(`mood-${nextMood}`);
      if (animCls && !this._isLowFx()) {
        void this.root.offsetWidth;
        this.root.classList.add(animCls);
      }
      this._syncAvatar();
      clearTimeout(this._moodTimer);
      this._moodTimer = setTimeout(() => {
        this._mood = 'idle';
        if (this.root) {
          this.root.classList.remove('bot-celebrate', 'bot-shake', 'bot-speak', 'mood-happy', 'mood-excited', 'mood-thinking', 'mood-talking', 'mood-sad', 'mood-surprised', 'mood-celebrating', 'mood-sleeping');
          this.root.classList.add('mood-idle');
        }
        this._syncAvatar();
      }, durationMs);
    }
  }

  handleGameEvent(eventType, detail = {}) {
    const st = this.botModel ? this.botModel.getState() : null;
    if (!st || !st.enabled || st.proactiveEnabled === false) return false;

    // Never interrupt an active story overlay or text input focus
    if (typeof document !== 'undefined') {
      const storySec = document.getElementById('storySec');
      if (storySec && !storySec.hidden) return false;
      const activeTag = document.activeElement && document.activeElement.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return false;
    }

    // Cooldown & event deduplication
    const now = Date.now();
    const dedupKey = `${eventType}:${detail.id || detail.name || detail.level || detail.streakDay || ''}`;
    if (this._seenEventKeys.has(dedupKey) && !['mythic_pull', 'rare_pull'].includes(eventType)) {
      return false;
    }
    if (now - this._lastProactiveAt < 6000) return false;

    const isVi = this._isVi();
    const n = st.name || 'Lumi';
    const messages = {
      mythic_pull: {
        mood: 'celebrating',
        vi: `MYTHIC!! ✨ Vận may hôm nay thực sự đứng về phía bạn!`,
        en: `MYTHIC!! ✨ Luck is truly glowing on your side today!`
      },
      rare_pull: {
        mood: 'excited',
        vi: `Ồ, chúc mừng! 🎉 Bạn vừa quay được Rare rồi đấy!`,
        en: `Ooh, congrats! 🎉 You just pulled a Rare card!`
      },
      multi_pull: {
        mood: 'happy',
        vi: `Xong lượt 10X rồi! Xem có thẻ nào hợp gu không nhé~`,
        en: `10X pull complete! Let's check your new legends~`
      },
      daily_quest_done: {
        mood: 'happy',
        vi: `Hoàn thành nhiệm vụ rồi! Nhận thưởng thôi nào!`,
        en: `Quest complete! Claim your reward!`
      },
      weekly_quest_done: {
        mood: 'celebrating',
        vi: `Xuất sắc! Bạn vừa hoàn tất một nhiệm vụ tuần! 🏆`,
        en: `Awesome! You completed a weekly quest! 🏆`
      },
      badge_unlocked: {
        mood: 'excited',
        vi: `Woa! Mở khóa huy hiệu mới rồi nè! 🏅`,
        en: `Whoa! A brand-new badge unlocked! 🏅`
      },
      skill_upgrade: {
        mood: 'happy',
        vi: `Nice! ${n} thấy kỹ năng của bạn đang mạnh lên rồi đấy!`,
        en: `Nice! ${n} can feel your skills getting stronger!`
      },
      checkin_claimed: {
        mood: 'happy',
        vi: `Điểm danh xong rồi! Hôm nay săn thẻ gì nào?`,
        en: `Check-in claimed! Ready to pull something great?`
      },
      cosmetic_buy: {
        mood: 'excited',
        vi: `Cảm ơn quà mới nhé! ${n} thích lắm luôn! ✨`,
        en: `Thanks for the new look! ${n} loves it! ✨`
      },
      cosmetic_equip: {
        mood: 'happy',
        vi: `Bộ đồ này nhìn hợp với ${n} quá trời!`,
        en: `This outfit looks awesome on ${n}!`
      }
    };

    const cfg = messages[eventType];
    if (!cfg) return false;

    this._lastProactiveAt = now;
    this._seenEventKeys.add(dedupKey);
    const text = isVi ? cfg.vi : cfg.en;

    this.triggerMood(cfg.mood, 2200);
    if (this.proactiveToastEl) {
      this.proactiveToastEl.textContent = text;
      this.proactiveToastEl.hidden = false;
      clearTimeout(this._proactiveTimer);
      this._proactiveTimer = setTimeout(() => {
        if (this.proactiveToastEl) this.proactiveToastEl.hidden = true;
      }, 4200);
    }
    return true;
  }

  _syncAvatar() {
    const st = this.botModel.getState();
    if (this.root) {
      this.root.dataset.personality = st.personality || 'hype';
    }
    const fabAvatar = this.$('#botFabAvatar');
    if (fabAvatar) fabAvatar.innerHTML = buildBotAvatarSvg(st, { size: 42, mood: this._mood });

    const headAvatar = this.$('#botHeaderAvatar');
    if (headAvatar) headAvatar.innerHTML = buildBotAvatarSvg(st, { size: 40, mood: this._mood });

    const nameEl = this.$('#botHeaderName');
    if (nameEl) nameEl.textContent = st.name || 'Lumi';

    const modeEl = this.$('#botModeBadge');
    if (modeEl) {
      const status = this.botModel.getStatus();
      modeEl.classList.remove('is-online', 'is-thinking', 'is-error');
      if (status === 'thinking') {
        modeEl.textContent = '◌ Thinking...';
        modeEl.classList.add('is-thinking');
      } else if (status === 'error') {
        modeEl.textContent = '⚠ Error';
        modeEl.classList.add('is-error');
      } else if (status === 'online') {
        modeEl.textContent = '● Online';
        modeEl.classList.add('is-online');
      } else {
        modeEl.textContent = '○ Offline';
      }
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

  _formatTime(ts) {
    try {
      const d = new Date(Number(ts) || Date.now());
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch (_) {
      return '';
    }
  }

  _renderChatTab(container, isVi) {
    const st = this.botModel.getState();

    const msgList = document.createElement('div');
    msgList.className = 'bot-chat-list';

    if (!st.history.length) {
      const row = document.createElement('div');
      row.className = 'bot-msg-row is-bot';
      const av = document.createElement('span');
      av.className = 'bot-msg-avatar';
      av.innerHTML = buildBotAvatarSvg(st, { size: 24, mood: 'happy' });
      const bubble = document.createElement('div');
      bubble.className = 'bot-msg is-bot';
      bubble.textContent = isVi
        ? `Chào bạn! Mình là ${st.name}. Hỏi gì về Gems, thẻ mới, nhiệm vụ hay Gacha cứ nhắn nhé! ✨`
        : `Hey! I'm ${st.name}. Ask me about Gems, latest pulls, quests, or luck! ✨`;
      row.append(av, bubble);
      msgList.appendChild(row);
    } else {
      st.history.forEach(m => {
        const isBot = m.role !== 'user';
        const row = document.createElement('div');
        row.className = 'bot-msg-row ' + (isBot ? 'is-bot' : 'is-user');
        if (isBot) {
          const av = document.createElement('span');
          av.className = 'bot-msg-avatar';
          av.innerHTML = buildBotAvatarSvg(st, { size: 24, mood: 'idle' });
          row.appendChild(av);
        }
        const bubbleWrap = document.createElement('div');
        bubbleWrap.className = 'bot-msg-wrap';
        const bubble = document.createElement('div');
        bubble.className = 'bot-msg ' + (isBot ? 'is-bot' : 'is-user');
        bubble.textContent = m.text;
        const meta = document.createElement('div');
        meta.className = 'bot-msg-meta';
        meta.textContent = `${this._formatTime(m.ts)}${isBot ? (m.mode === 'ai' ? ' · AI' : ' · Local') : ''}`;
        bubbleWrap.append(bubble, meta);
        row.appendChild(bubbleWrap);
        msgList.appendChild(row);
      });
    }

    // Typing indicator when awaiting reply
    if (this._sending) {
      const typingRow = document.createElement('div');
      typingRow.className = 'bot-msg-row is-bot bot-typing-row';
      const av = document.createElement('span');
      av.className = 'bot-msg-avatar';
      av.innerHTML = buildBotAvatarSvg(st, { size: 24, mood: 'thinking' });
      const bubble = document.createElement('div');
      bubble.className = 'bot-msg is-bot bot-typing-bubble';
      bubble.textContent = isVi ? `${st.name} đang suy nghĩ...` : `${st.name} is thinking...`;
      typingRow.append(av, bubble);
      msgList.appendChild(typingRow);
    }

    // Error / Retry banner if AI failed
    const lastErr = this.botModel.getLastError();
    if (lastErr && !this._sending) {
      const errBar = document.createElement('div');
      errBar.className = 'bot-error-bar';
      const errTxt = document.createElement('span');
      errTxt.textContent = isVi ? `⚠ AI lỗi: ${lastErr}` : `⚠ AI error: ${lastErr}`;
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'bot-chip';
      retryBtn.textContent = isVi ? '↻ Thử lại' : '↻ Retry';
      retryBtn.onclick = () => {
        const prev = this.botModel.getLastFailedText();
        if (prev) this._handleSend(prev, { retry: true });
      };
      errBar.append(errTxt, retryBtn);
      msgList.appendChild(errBar);
    }

    const chips = document.createElement('div');
    chips.className = 'bot-chips';
    const quickList = isVi
      ? ['Chúc may mắn!', 'Ví còn bao nhiêu?', 'Nên quay không?', 'Xem thẻ mới nhận.', 'Nhiệm vụ hôm nay thế nào?']
      : ['Wish me luck!', 'Check my gems', 'Should I spin?', 'Latest card', 'Today quests'];
    quickList.forEach(txt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bot-chip';
      b.disabled = this._sending;
      b.textContent = txt;
      b.onclick = () => this._handleSend(txt);
      chips.appendChild(b);
    });

    const form = document.createElement('form');
    form.className = 'bot-chat-form';
    const input = document.createElement('textarea');
    input.rows = 1;
    input.maxLength = 400;
    input.className = 'bot-chat-input';
    input.placeholder = isVi ? `Nhắn cho ${st.name}... (Enter gửi)` : `Message ${st.name}... (Enter to send)`;
    input.value = this._draftText;
    input.disabled = this._sending;
    input.addEventListener('input', () => { this._draftText = input.value; });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        const val = input.value.trim();
        if (!val || this._sending) return;
        this._draftText = '';
        input.value = '';
        this._handleSend(val);
      }
    });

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
      this._draftText = '';
      input.value = '';
      this._handleSend(val);
    };

    container.append(msgList, chips, form);

    // Lumi Spin Log (NO level gate — available Lv.1)
    if (this._spinLog.length > 0) {
      const logBox = document.createElement('div');
      logBox.className = 'bot-spin-log';
      logBox.style.cssText = 'margin-top:8px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.05);font-size:11px;max-height:110px;overflow-y:auto;';
      const logTitle = document.createElement('div');
      logTitle.style.cssText = 'font-weight:700;opacity:0.85;margin-bottom:4px;';
      logTitle.textContent = isVi ? '📜 Nhật ký quay (Lumi Log · Lv.1+)' : '📜 Spin Log (Lumi · Lv.1+)';
      logBox.appendChild(logTitle);
      this._spinLog.slice(0, 10).forEach(ev => {
        const line = document.createElement('div');
        line.style.cssText = 'padding:2px 0;border-bottom:1px solid rgba(255,255,255,0.06);';
        if (ev.message) {
          line.textContent = `[${this._formatTime(ev.ts)}] ${ev.message}`;
        } else {
          const badge = ev.isLimit ? '★ LIMIT' : (ev.tier === 'myth' ? 'MYTHIC' : ev.tier.toUpperCase());
          const prefix = ev.type === 'auto_pull' ? '⏱ Auto' : '🎲';
          line.textContent = `[${this._formatTime(ev.ts)}] ${prefix} · ${badge} ${ev.name}${ev.score != null ? ` (${ev.score}%)` : ''}`;
        }
        logBox.appendChild(line);
      });
      container.appendChild(logBox);
    }

    // Auto-Spin Tab-Open Notice when unlocked (Lv.8+)
    const upModel = this.userProfileModel && this.userProfileModel.upgradeModel;
    if (upModel && typeof upModel.getAutoTicketState === 'function' && upModel.isAutoSpinSystemUnlocked()) {
      const autoSt = upModel.getAutoTicketState();
      const autoNote = document.createElement('div');
      autoNote.className = 'bot-auto-note';
      autoNote.style.cssText = 'margin-top:6px;font-size:10px;opacity:0.8;';
      const intervalSec = Math.round((autoSt.intervalMs || 60000) / 1000);
      autoNote.textContent = autoSt.isActive
        ? (isVi
          ? `⏱ Auto-Spin đang chạy khi mở tab (${autoSt.sessionMinutesRemaining}p còn lại · ${intervalSec}s/lần)`
          : `⏱ Auto-Spin runs while this tab is open (${autoSt.sessionMinutesRemaining}m left · ${intervalSec}s/pull)`)
        : (isVi
          ? `⏱ Auto-Spin chỉ chạy khi tab đang mở · Vé còn: ${autoSt.ticketsRemaining} (không hết hạn)`
          : `⏱ Auto-Spin runs while the app tab is open · Tickets: ${autoSt.ticketsRemaining} (never expire)`);
      container.appendChild(autoNote);
    }

    msgList.scrollTop = msgList.scrollHeight;
  }

  async _handleSend(text, { retry = false } = {}) {
    if (this._sending) return;
    this._sending = true;
    this.triggerMood('thinking', 2500);
    this.render();
    try {
      const currentCard = this.gachaController && this.gachaController.currentCard;
      const res = await this.botModel.sendMessage(text, this._isVi() ? 'vi' : 'en', {
        currentCard,
        retry
      });
      if (res && res.aiError) {
        this._draftText = text;
        this.triggerMood('sad', 1400);
      } else {
        this.triggerMood('talking', 1100);
      }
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
    preview.innerHTML = buildBotAvatarSvg(st, { size: 78, mood: this._mood });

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
        this.triggerMood('celebrating', 700);
      };
      pRow.appendChild(b);
    });

    const toggleRow = document.createElement('div');
    toggleRow.className = 'bot-toggle-row';

    const danceLabel = document.createElement('label');
    danceLabel.className = 'bot-dance-toggle';
    const danceChk = document.createElement('input');
    danceChk.type = 'checkbox';
    danceChk.checked = Boolean(st.danceEnabled);
    danceChk.onchange = () => {
      this.botModel.setDanceEnabled(danceChk.checked);
    };
    const danceSpan = document.createElement('span');
    danceSpan.textContent = isVi ? '💃 Nhảy theo nhạc' : '💃 Dance';
    danceLabel.append(danceChk, danceSpan);

    const roamLabel = document.createElement('label');
    roamLabel.className = 'bot-dance-toggle';
    const roamChk = document.createElement('input');
    roamChk.type = 'checkbox';
    roamChk.checked = st.roamingEnabled !== false;
    roamChk.onchange = () => {
      if (typeof this.botModel.setRoamingEnabled === 'function') {
        this.botModel.setRoamingEnabled(roamChk.checked);
      }
      this._syncRoamingState();
    };
    const roamSpan = document.createElement('span');
    roamSpan.textContent = isVi ? '🚶 Dạo chơi' : '🚶 Roaming';
    roamLabel.append(roamChk, roamSpan);

    toggleRow.append(danceLabel, roamLabel);

    controls.append(nameRow, pRow, toggleRow);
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
        ? (isVi ? '✓ Đang dùng (bấm để gỡ)' : '✓ Equipped (tap to reset)')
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
        if (equipped) {
          this.botModel.unequipSlot(item.slot);
        } else {
          this.botModel.equipItem(item.id);
          this.triggerMood('happy', 700);
          this.handleGameEvent('cosmetic_equip', { item });
        }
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
        this.triggerMood('celebrating', 900);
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
        if (!this.userProfileModel || this._buying) return;
        this._buying = true;
        try {
          const r = this.userProfileModel.buyShopItem(id, 1);
          if (r.success) {
            if (this.audioView) this.audioView.playCheckInFanfare?.() || this.audioView.chime?.();
            this._toast(isVi ? `✅ Đã mua ${it.nameVi}!` : `✅ Bought ${it.nameEn}!`);
            this.render();
          } else {
            this._toast(isVi ? '💎 Không đủ Gem!' : '💎 Not enough Gems!');
          }
        } finally {
          this._buying = false;
        }
      };
      quick.appendChild(btn);
    });
    container.appendChild(quick);

    // Rarity filter pills
    const filterRow = document.createElement('div');
    filterRow.className = 'bot-chips';
    ['all', 'common', 'rare', 'mythic'].forEach(rar => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bot-chip' + (this._shopRarityFilter === rar ? ' is-active' : '');
      b.textContent = rar === 'all' ? (isVi ? 'Tất cả' : 'All') : rar.toUpperCase();
      b.onclick = () => {
        this._shopRarityFilter = rar;
        this.render();
      };
      filterRow.appendChild(b);
    });
    container.appendChild(filterRow);

    // Cosmetics grid (unowned first)
    const grid = document.createElement('div');
    grid.className = 'bot-shop-grid';
    const list = [...BOT_ITEMS]
      .filter(i => !i.defaultOwned)
      .filter(i => this._shopRarityFilter === 'all' || i.rarity === this._shopRarityFilter)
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
        const eq = this.botModel.getState().equipped?.[item.slot] === item.id;
        const done = document.createElement('button');
        done.type = 'button';
        done.className = 'btn ghost sm';
        done.textContent = eq ? (isVi ? '✓ Đang dùng' : '✓ Equipped') : (isVi ? 'Trang bị' : 'Equip');
        done.disabled = eq;
        done.onclick = () => {
          this.botModel.equipItem(item.id);
          this.triggerMood('happy', 600);
          this.handleGameEvent('cosmetic_equip', { item });
        };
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
    if (this._buying) return;
    this._buying = true;
    try {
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
      this.triggerMood('celebrating', 1200);
      this._toast(isVi ? `🎉 Đã mở khóa & trang bị ${r.item.nameVi}!` : `🎉 Unlocked & equipped ${r.item.nameEn}!`);
      this.handleGameEvent('cosmetic_buy', { item: r.item });
    } finally {
      this._buying = false;
    }
  }
}

export default CompanionBotView;
