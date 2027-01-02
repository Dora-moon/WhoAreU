import { getUserResources, updateUserResources, getUserCards, deleteUserCard, isServerAdminUser, normalizeUpgradeStateObj, validateAvatarUrl } from './_db.js';

function sanitizeApiUserId(raw) {
  if (raw == null) return '';
  const cleaned = String(raw).trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length < 1 || cleaned.length > 100) return '';
  return cleaned;
}

export default async function handler(req, res) {
  // CORS configuration
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    if (req.method === 'GET') {
      const userId = sanitizeApiUserId(req.query.userId || req.query.user_id);
      if (!userId) {
        return res.status(400).json({ success: false, error: 'Missing or invalid userId parameter' });
      }

      // 1. Get or initialize user_resources (defaults to 1600 gems, 0 pity, 0 spins, 0 exports, {})
      const resources = await getUserResources(userId, 1600);
      const exists = Boolean(resources.exists);
      const isNewUser = !exists;

      // 2. Get user_cards inventory (empty array for newly created accounts)
      const rawCards = exists ? await getUserCards(userId) : [];
      const cards = rawCards.map(c => ({
        ...c,
        recipe_note: typeof c.recipe_note === 'string' ? c.recipe_note : '',
        recipe_filters: (c.recipe_filters && typeof c.recipe_filters === 'object' && !Array.isArray(c.recipe_filters))
          ? c.recipe_filters
          : {}
      }));
      const savedSettings = resources.settings_json && typeof resources.settings_json === 'object'
        ? { ...resources.settings_json }
        : {};
      savedSettings.upgrade = normalizeUpgradeStateObj(savedSettings.upgrade);
      const isAdmin = Boolean(resources.is_admin === true);
      const ownedCharms = (savedSettings.ownedCharms && typeof savedSettings.ownedCharms === 'object')
        ? savedSettings.ownedCharms
        : (savedSettings.economy?.ownedCharms || { charm_basic: 0, charm_advanced: 0, charm_x2: 0 });
      const activeCharm = savedSettings.activeCharm !== undefined
        ? savedSettings.activeCharm
        : (savedSettings.economy?.activeCharm ?? savedSettings.economy?.luck_buff ?? null);
      const redeemedGiftCodes = Array.isArray(savedSettings.redeemedGiftCodes)
        ? savedSettings.redeemedGiftCodes.map(c => String(c || '').trim().toUpperCase()).filter(Boolean)
        : [];

      return res.status(200).json({
        success: true,
        isNewUser,
        exists,
        userId: resources.user_id,
        user_name: resources.user_name || '',
        avatarUrl: resources.avatar_url || null,
        avatar_url: resources.avatar_url || null,
        is_admin: isAdmin,
        isAdmin: isAdmin,
        gems: resources.gems,
        pity_counter: resources.pity_counter,
        pityCounter: resources.pity_counter,
        total_spins: resources.total_spins,
        totalSpins: resources.total_spins,
        total_exports: resources.total_exports,
        totalExports: resources.total_exports,
        ownedCharms,
        activeCharm,
        redeemedGiftCodes,
        upgrade: savedSettings.upgrade,
        settings: savedSettings,
        settings_json: savedSettings,
        cards: cards,
        inventory: cards
      });
    }

    if (req.method === 'DELETE') {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = body ? JSON.parse(body) : {}; } catch (e) { body = {}; }
      }
      body = body || {};
      const userId = sanitizeApiUserId(req.query.userId || req.query.user_id || body.userId || body.user_id);
      const cardId = String(req.query.cardId || req.query.card_id || body.cardId || body.card_id || '').trim();
      if (!userId || !cardId) {
        return res.status(400).json({ success: false, error: 'Missing userId or cardId' });
      }
      const delRes = await deleteUserCard(userId, cardId);
      return res.status(200).json(delRes);
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') {
        try { body = body ? JSON.parse(body) : {}; } catch (e) {
          return res.status(400).json({ success: false, error: 'Invalid JSON body' });
        }
      }
      body = body || {};
      const userId = sanitizeApiUserId(body.userId || body.user_id);
      if (!userId) {
        return res.status(400).json({ success: false, error: 'Missing or invalid userId in request body' });
      }

      // Support explicit card deletion for Sell / Trade Forge Market
      if (body.action === 'delete_card' || body.deleteCardId) {
        const cardId = String(body.cardId || body.card_id || body.deleteCardId || '').trim();
        if (!cardId) {
          return res.status(400).json({ success: false, error: 'Missing cardId for delete_card' });
        }
        const delRes = await deleteUserCard(userId, cardId);
        return res.status(200).json(delRes);
      }

      if (Array.isArray(body.deletedCardIds) && body.deletedCardIds.length > 0) {
        for (const cid of body.deletedCardIds.slice(0, 50)) {
          const cleanCid = String(cid || '').trim();
          if (cleanCid) {
            await deleteUserCard(userId, cleanCid);
          }
        }
      }

      const user_name = body.user_name;
      const rawAvatar = body.avatarUrl !== undefined ? body.avatarUrl : body.avatar_url;
      const avatarCheck = validateAvatarUrl(rawAvatar);
      if (!avatarCheck.ok) {
        return res.status(avatarCheck.status || 400).json({
          success: false,
          error: avatarCheck.error
        });
      }
      const avatar_url = avatarCheck.skip ? undefined : avatarCheck.value;
      const gems = body.gems;
      const pity_counter = body.pity_counter !== undefined ? body.pity_counter : body.pityCounter;
      const total_spins = body.total_spins !== undefined ? body.total_spins : body.totalSpins;
      const total_exports = body.total_exports !== undefined ? body.total_exports : body.totalExports;
      const rawSettings = body.settings_json !== undefined ? body.settings_json : body.settings;
      const clientClaimsAdmin = Boolean(
        body.isAdmin === true ||
        body.is_admin === true ||
        (rawSettings && typeof rawSettings === 'object' && (rawSettings.isAdmin === true || rawSettings.is_admin === true))
      );

      // Server-validated admin privilege check: NEVER trust a bare client-side isAdmin: true.
      const serverIsAdmin = await isServerAdminUser(userId);
      if (clientClaimsAdmin && !serverIsAdmin) {
        return res.status(403).json({
          success: false,
          isAdmin: false,
          is_admin: false,
          error: 'Forbidden: admin privileges are server-validated only'
        });
      }

      const settings_json = (rawSettings && typeof rawSettings === 'object') ? { ...rawSettings } : undefined;
      if (settings_json) {
        delete settings_json.isAdmin;
        delete settings_json.is_admin;
        if (body.ownedCharms !== undefined && settings_json.ownedCharms === undefined) {
          settings_json.ownedCharms = body.ownedCharms;
        }
        if (body.activeCharm !== undefined && settings_json.activeCharm === undefined) {
          settings_json.activeCharm = body.activeCharm;
        }
        if (Array.isArray(body.redeemedGiftCodes) && settings_json.redeemedGiftCodes === undefined) {
          settings_json.redeemedGiftCodes = body.redeemedGiftCodes;
        }
        if (body.upgrade !== undefined && settings_json.upgrade === undefined) {
          settings_json.upgrade = normalizeUpgradeStateObj(body.upgrade);
        } else if (settings_json.upgrade !== undefined) {
          settings_json.upgrade = normalizeUpgradeStateObj(settings_json.upgrade);
        }
      }

      const updated = await updateUserResources(userId, {
        user_name,
        gems,
        pity_counter,
        total_spins,
        total_exports,
        avatar_url,
        settings_json
      });
      const savedSettings = updated.settings_json && typeof updated.settings_json === 'object'
        ? { ...updated.settings_json }
        : {};
      savedSettings.upgrade = normalizeUpgradeStateObj(savedSettings.upgrade);
      const isAdmin = Boolean(updated.is_admin === true);
      const ownedCharms = (savedSettings.ownedCharms && typeof savedSettings.ownedCharms === 'object')
        ? savedSettings.ownedCharms
        : (savedSettings.economy?.ownedCharms || { charm_basic: 0, charm_advanced: 0, charm_x2: 0 });
      const activeCharm = savedSettings.activeCharm !== undefined
        ? savedSettings.activeCharm
        : (savedSettings.economy?.activeCharm ?? savedSettings.economy?.luck_buff ?? null);
      const redeemedGiftCodes = Array.isArray(savedSettings.redeemedGiftCodes)
        ? savedSettings.redeemedGiftCodes.map(c => String(c || '').trim().toUpperCase()).filter(Boolean)
        : [];

      return res.status(200).json({
        success: true,
        userId: updated.user_id,
        user_name: updated.user_name || '',
        avatarUrl: updated.avatar_url || null,
        avatar_url: updated.avatar_url || null,
        is_admin: isAdmin,
        isAdmin: isAdmin,
        gems: updated.gems,
        pity_counter: updated.pity_counter,
        pityCounter: updated.pity_counter,
        total_spins: updated.total_spins,
        totalSpins: updated.total_spins,
        total_exports: updated.total_exports,
        totalExports: updated.total_exports,
        ownedCharms,
        activeCharm,
        redeemedGiftCodes,
        upgrade: savedSettings.upgrade,
        settings: savedSettings,
        settings_json: savedSettings
      });
    }

    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  } catch (err) {
    console.error('[/api/sync-state] Error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
