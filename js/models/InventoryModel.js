/**
 * @file InventoryModel.js
 * @description Collectibles, Cursed Items & LocalStorage persistence for the Museum of Curiosities.
 */

import { normalizeTier, getTierDisplayLabel } from './GachaModel.js';

export class InventoryModel {
  constructor() {
    this.storageKey = 'wg_inv';
    this.userIdKey = 'wg_uid';
    this.userProfileModel = null;
    this.items = this._load();
  }

  getUserId() {
    if (this.userProfileModel && typeof this.userProfileModel.getUserId === 'function') {
      return this.userProfileModel.getUserId();
    }
    try {
      if (typeof localStorage !== 'undefined') {
        const uid = localStorage.getItem(this.userIdKey);
        if (uid && uid.trim()) return uid.trim();
      }
    } catch (e) {}
    return 'usr_guest';
  }

  _load() {
    try {
      if (typeof localStorage === 'undefined') return [];
      const v = localStorage.getItem(this.storageKey);
      return v == null ? [] : JSON.parse(v);
    } catch (e) {
      return [];
    }
  }

  _save() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(this.storageKey, JSON.stringify(this.items));
    } catch (e) {}
  }

  getItems() {
    return this.items;
  }

  getCount() {
    return this.items.length;
  }

  addItem(entry) {
    if (!entry) return this.items;
    if (entry.is_exported === undefined) {
      entry.is_exported = false;
      entry.isExported = false;
    }
    if (entry.recipe_note === undefined) {
      entry.recipe_note = (entry.card && typeof entry.card.recipe_note === 'string') ? entry.card.recipe_note : '';
    }
    if (!entry.recipe_filters || typeof entry.recipe_filters !== 'object') {
      entry.recipe_filters = (entry.card && entry.card.recipe_filters && typeof entry.card.recipe_filters === 'object')
        ? { ...entry.card.recipe_filters }
        : {};
    }
    // Keep max 60 items
    this.items.unshift(entry);
    this.items = this.items.slice(0, 60);
    this._save();
    this.saveCardToRemote(entry).catch(() => {});
    return this.items;
  }

  async updateCardRecipeNote(cardId, recipeNote, recipeFilters, cardRef = null) {
    const cleanNote = recipeNote != null ? String(recipeNote).slice(0, 2000) : '';
    const hasFilters = recipeFilters && typeof recipeFilters === 'object' && !Array.isArray(recipeFilters);
    const cleanFilters = hasFilters ? { ...recipeFilters } : undefined;

    let item = null;
    if (cardId) {
      item = this.items.find(e => e && (e.card_id === cardId || e.id === cardId));
    }
    if (!item && cardRef && cardRef.name) {
      const targetName = String(cardRef.name).toLowerCase().trim();
      item = this.items.find(e => e && e.card && String(e.card.name || '').toLowerCase().trim() === targetName);
    }

    if (item) {
      item.recipe_note = cleanNote;
      if (cleanFilters) item.recipe_filters = cleanFilters;
      if (item.card) {
        item.card.recipe_note = cleanNote;
        if (cleanFilters) item.card.recipe_filters = cleanFilters;
      }
      this._save();
    }
    if (cardRef) {
      cardRef.recipe_note = cleanNote;
      if (cleanFilters) cardRef.recipe_filters = cleanFilters;
    }

    const effectiveCardId = (item && (item.card_id || item.id)) || cardId;
    if (typeof fetch === 'undefined' || !effectiveCardId) {
      return { success: true, card_id: effectiveCardId, recipe_note: cleanNote, recipe_filters: cleanFilters || {}, localOnly: true };
    }

    const userId = this.getUserId();
    if (!userId) {
      return { success: true, card_id: effectiveCardId, recipe_note: cleanNote, recipe_filters: cleanFilters || {}, localOnly: true };
    }

    try {
      const resp = await fetch('/api/update-card-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          cardId: String(effectiveCardId),
          recipe_note: cleanNote,
          recipe_filters: cleanFilters
        })
      });
      if (!resp.ok) return { success: false, status: resp.status, localSaved: Boolean(item) };
      return await resp.json();
    } catch (err) {
      return { success: false, error: err.message, localSaved: Boolean(item) };
    }
  }

  hasItem(id) {
    return this.items.some(e => e.id === id || e.card_id === id);
  }

  markExported(cardId) {
    if (!cardId) return false;
    const item = this.items.find(e => e.id === cardId || e.card_id === cardId);
    if (item) {
      item.is_exported = true;
      item.isExported = true;
      this._save();
      return true;
    }
    return false;
  }

  removeItem(cardId, { syncRemote = true } = {}) {
    if (!cardId) return null;
    const idx = this.items.findIndex(e => e.id === cardId || e.card_id === cardId);
    if (idx < 0) return null;
    const [removed] = this.items.splice(idx, 1);
    this._save();
    if (syncRemote) {
      const targetId = removed.card_id || removed.id || cardId;
      this.deleteCardFromRemote(targetId).catch(() => {});
    }
    return removed;
  }

  async deleteCardFromRemote(cardId) {
    if (typeof fetch === 'undefined' || !cardId) return null;
    const userId = this.getUserId();
    if (!userId) return null;
    try {
      const resp = await fetch('/api/sync-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action: 'delete_card',
          cardId: String(cardId)
        })
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (_) {
      return null;
    }
  }

  clear() {
    this.items = [];
    this._save();
    return this.items;
  }

  async saveCardToRemote(entry) {
    if (typeof fetch === 'undefined' || !entry) return null;
    const userId = this.getUserId();
    if (!userId) return null;

    try {
      const card = entry.card || {};
      const profile = this.userProfileModel ? this.userProfileModel.fields : {};

      const payload = {
        userId,
        userName: (profile && (profile.uName || profile.user_name)) || '',
        cardId: entry.card_id || entry.id,
        targetName: card.name || (entry.st && entry.st.en && entry.st.en.headline) || 'Unknown Figure',
        targetRole: (profile && (profile.uRoleCustom || profile.uRole)) || 'Traveler',
        rarity: normalizeTier(card.tier || card.rarity),
        era: card.birth != null ? `${card.birth} - ${card.death || 'present'}` : (profile && profile.era ? String(profile.era) : ''),
        ethnicity: (profile && (profile.ethnicityCustom || profile.ethnicity)) || card.countryId || 'any',
        religion: (profile && profile.religion) || 'any',
        img_url: card.img || entry.imgUrl || entry.img || null,
        recipe_note: entry.recipe_note || card.recipe_note || '',
        recipe_filters: entry.recipe_filters || card.recipe_filters || {},
        storyJson: {
          card: {
            ...entry.card,
            tier: normalizeTier(card.tier || card.rarity),
            rarity: getTierDisplayLabel(card.tier || card.rarity)
          },
          st: entry.st,
          absurd: entry.absurd
        }
      };

      const resp = await fetch('/api/save-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        console.error('[InventoryModel] save-card failed:', resp.status, errText);
        return null;
      }
      const data = await resp.json();
      if (data && data.success && (data.card_id || data.cardId)) {
        const newId = data.card_id || data.cardId;
        entry.card_id = newId;
        entry.id = newId;
        this._save();
      }
      return data;
    } catch (err) {
      // Seamless fallback to localStorage
      return null;
    }
  }

  syncFromRemoteCards(cards) {
    if (!Array.isArray(cards)) return false;
    let updated = false;
    const existingById = new Map();
    this.items.forEach(it => {
      if (it && (it.card_id || it.id)) {
        existingById.set(it.card_id || it.id, it);
      }
    });

    cards.forEach(row => {
      const cardId = row.card_id || row.id;
      if (!cardId) return;

      const isExported = Boolean(row.is_exported || row.isExported);
      const remoteNote = typeof row.recipe_note === 'string' ? row.recipe_note : '';
      const remoteFilters = (row.recipe_filters && typeof row.recipe_filters === 'object' && !Array.isArray(row.recipe_filters))
        ? row.recipe_filters
        : {};

      if (existingById.has(cardId)) {
        const localItem = existingById.get(cardId);
        if (isExported && !localItem.is_exported) {
          localItem.is_exported = true;
          localItem.isExported = true;
          updated = true;
        }
        if (remoteNote && localItem.recipe_note !== remoteNote) {
          localItem.recipe_note = remoteNote;
          if (localItem.card) localItem.card.recipe_note = remoteNote;
          updated = true;
        }
        if (Object.keys(remoteFilters).length && (!localItem.recipe_filters || !Object.keys(localItem.recipe_filters).length)) {
          localItem.recipe_filters = remoteFilters;
          if (localItem.card) localItem.card.recipe_filters = remoteFilters;
          updated = true;
        }
      } else {
        // Parse story_json if string
        let storyJson = row.story_json;
        if (typeof storyJson === 'string') {
          try { storyJson = JSON.parse(storyJson); } catch (_) { storyJson = {}; }
        }
        storyJson = storyJson || {};

        const reconstructedCard = storyJson.card || {
          name: row.target_name || '',
          birth: row.era || 1900,
          death: '',
          countryId: row.ethnicity || 'any',
          desc: '',
          summary: '',
          img: row.img_url || storyJson.img || '',
          tier: normalizeTier(row.rarity),
          rarity: getTierDisplayLabel(row.rarity),
          score: 80,
          source: 'wiki'
        };
        const canonicalTier = normalizeTier(reconstructedCard.tier || reconstructedCard.rarity || row.rarity);
        reconstructedCard.tier = canonicalTier;
        reconstructedCard.rarity = getTierDisplayLabel(canonicalTier);
        reconstructedCard.recipe_note = remoteNote;
        reconstructedCard.recipe_filters = Object.keys(remoteFilters).length
          ? remoteFilters
          : (reconstructedCard.recipe_filters || {});

        const reconstructedStory = storyJson.st || storyJson || {
          en: {
            headline: row.target_name || '',
            ch1: '', ch2: '', ch3: '',
            itemName: 'Curious Artifact',
            itemDesc: ''
          },
          vi: {
            headline: row.target_name || '',
            ch1: '', ch2: '', ch3: '',
            itemName: 'Cổ vật kỳ lạ',
            itemDesc: ''
          }
        };

        const newEntry = {
          id: cardId,
          card_id: cardId,
          is_exported: isExported,
          isExported: isExported,
          recipe_note: remoteNote,
          recipe_filters: reconstructedCard.recipe_filters,
          card: reconstructedCard,
          st: reconstructedStory,
          absurd: storyJson.absurd != null ? storyJson.absurd : 50,
          ts: row.created_at ? new Date(row.created_at).getTime() : Date.now()
        };

        this.items.push(newEntry);
        existingById.set(cardId, newEntry);
        updated = true;
      }
    });

    if (updated) {
      this.items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
      this.items = this.items.slice(0, 60);
      this._save();
    }
    return updated;
  }

  getStats() {
    const counts = { myth: 0, legendary: 0, epic: 0, rare: 0, uncommon: 0, common: 0 };
    this.items.forEach(e => {
      const tier = normalizeTier((e.card && (e.card.tier || e.card.rarity)) || e.rarity);
      if (counts[tier] != null) counts[tier]++;
      else counts.common++;
    });
    return {
      total: this.items.length,
      ...counts,
      mid: counts.uncommon // backward-compat alias
    };
  }

  formatEntryText(entry, lang = 'en', presentText = 'present') {
    const s = entry.st[lang] || entry.st.en;
    const card = entry.card;
    const wikiUrl = lang === 'vi' && card.urlVi ? card.urlVi : card.url;
    return `${s.headline}\n\n${s.ch1}\n\n${s.ch2}\n\n${s.ch3}\n\n🏺 ${s.itemName} — ${s.itemDesc}\n\n${card.name} (${card.birth}–${card.death || presentText}) — ${wikiUrl}`;
  }

  async copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.style.cssText = 'position:fixed;opacity:0';
      ta.value = text;
      document.body.append(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (_) {}
      ta.remove();
      return ok;
    }
  }
}

export default InventoryModel;
