import { neon } from '@neondatabase/serverless';
import crypto from 'crypto';

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL;
const sql = connectionString ? neon(connectionString) : null;

// Helper to normalize rows returned by Neon SQL template queries
function getRows(result) {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.rows)) return result.rows;
  return [];
}

function normalizeSettingsObj(raw) {
  if (raw == null) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }
  return typeof raw === 'object' && !Array.isArray(raw) ? { ...raw } : {};
}

// Maximum allowed byte length for user avatar Data URLs (~180 KB)
export const MAX_AVATAR_URL_BYTES = 180 * 1024;

export function validateAvatarUrl(raw) {
  if (raw === undefined) return { ok: true, skip: true, value: undefined };
  if (raw === null || raw === '') return { ok: true, skip: false, value: null };
  if (typeof raw !== 'string') {
    return { ok: false, status: 400, error: 'avatarUrl must be a string or null' };
  }
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, skip: false, value: null };
  const bytes = Buffer.byteLength(trimmed, 'utf8');
  if (bytes > MAX_AVATAR_URL_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Avatar image payload too large (${Math.round(bytes / 1024)} KB > ${Math.round(MAX_AVATAR_URL_BYTES / 1024)} KB max)`
    };
  }
  const isSafeDataUrl = /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
  const isSafeHttpUrl = /^https:\/\/[^\s]+$/i.test(trimmed);
  if (!isSafeDataUrl && !isSafeHttpUrl) {
    return {
      ok: false,
      status: 400,
      error: 'avatarUrl must be a base64 png/jpeg/webp data URL or https URL'
    };
  }
  return { ok: true, skip: false, value: trimmed };
}

// Fallback in-memory store for local testing without database connection string
export const fallbackStore = {
  resources: new Map(), // userId -> { user_id, gems: 1600, pity_counter: 0, total_spins: 0, total_exports: 0, is_admin: false, avatar_url: null, settings_json: {} }
  cards: new Map(),      // card_id -> card
  discoveredCharacters: new Map() // char_key -> discovered character record
};

// Default upgrade state persisted inside user_resources.settings_json.upgrade
export const DEFAULT_UPGRADE_STATE = Object.freeze({
  level: 1,
  upgradeTickets: 0,
  detailModeTicket: false,
  detailModeEnabled: false,
  detailWeights: {
    country: 25,
    gender: 20,
    era: 15,
    hobby: 25,
    ethnicity: 20,
    religion: 15
  },
  autoTickets: 0,
  autoActiveUntil: 0,
  autoSpeedBoost: false,
  autoLog: []
});

export function normalizeUpgradeStateObj(raw) {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
  const dw = (src.detailWeights && typeof src.detailWeights === 'object') ? src.detailWeights : {};
  return {
    level: Math.max(1, Math.min(10, Math.floor(Number(src.level) || 1))),
    upgradeTickets: Math.max(0, Math.floor(Number(src.upgradeTickets) || 0)),
    detailModeTicket: Boolean(src.detailModeTicket),
    detailModeEnabled: Boolean(src.detailModeEnabled),
    detailWeights: {
      country: Math.max(0, Math.min(100, Number.isFinite(Number(dw.country)) ? Math.round(Number(dw.country)) : 25)),
      gender: Math.max(0, Math.min(100, Number.isFinite(Number(dw.gender)) ? Math.round(Number(dw.gender)) : 20)),
      era: Math.max(0, Math.min(100, Number.isFinite(Number(dw.era)) ? Math.round(Number(dw.era)) : 15)),
      hobby: Math.max(0, Math.min(100, Number.isFinite(Number(dw.hobby)) ? Math.round(Number(dw.hobby)) : 25)),
      ethnicity: Math.max(0, Math.min(100, Number.isFinite(Number(dw.ethnicity)) ? Math.round(Number(dw.ethnicity)) : 20)),
      religion: Math.max(0, Math.min(100, Number.isFinite(Number(dw.religion)) ? Math.round(Number(dw.religion)) : 15))
    },
    autoTickets: Math.max(0, Math.floor(Number(src.autoTickets) || 0)),
    autoActiveUntil: Math.max(0, Number(src.autoActiveUntil) || 0),
    autoSpeedBoost: Boolean(src.autoSpeedBoost),
    autoLog: Array.isArray(src.autoLog) ? src.autoLog.slice(-50) : []
  };
}

// Server-side admin allowlist from environment variable ADMIN_USER_IDS (comma-separated).
export function isAllowlistedAdmin(userId) {
  if (!userId) return false;
  const raw = process.env.ADMIN_USER_IDS || '';
  if (!raw.trim()) return false;
  const list = raw.split(',').map(s => s.trim()).filter(Boolean);
  return list.includes(String(userId).trim());
}

export async function isServerAdminUser(userId) {
  if (!userId) return false;
  if (isAllowlistedAdmin(userId)) return true;
  if (!sql) {
    const row = fallbackStore.resources.get(userId);
    return Boolean(row && row.is_admin === true);
  }
  await ensureTables();
  const res = await sql`
    SELECT is_admin FROM user_resources WHERE user_id = ${userId} LIMIT 1;
  `;
  const rows = getRows(res);
  return Boolean(rows.length && rows[0].is_admin === true);
}

// Process-level locks for atomic card-to-ticket exchanges (double-click / race guard)
const _exchangeIdempotencyCache = new Map(); // idempotencyKey -> { ts, result }
const _exchangeCardLocks = new Set();        // card_id currently inside an exchange transaction
const _exchangeUserLocks = new Set();        // user_id currently inside an exchange transaction

let initPromise = null;

export async function ensureTables() {
  if (!sql) return;
  if (!initPromise) {
    initPromise = (async () => {
      try {
        await sql`
          CREATE TABLE IF NOT EXISTS user_resources (
            user_id VARCHAR(100) PRIMARY KEY,
            user_name VARCHAR(200) DEFAULT '',
            gems INTEGER NOT NULL DEFAULT 1600,
            pity_counter INTEGER NOT NULL DEFAULT 0,
            total_spins INTEGER NOT NULL DEFAULT 0,
            total_exports INTEGER NOT NULL DEFAULT 0,
            is_admin BOOLEAN NOT NULL DEFAULT FALSE,
            avatar_url TEXT,
            settings_json JSONB DEFAULT '{}'::jsonb,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
          );
        `;
        await sql`
          CREATE TABLE IF NOT EXISTS user_cards (
            card_id VARCHAR(100) PRIMARY KEY,
            user_id VARCHAR(100) NOT NULL,
            target_name TEXT,
            target_role TEXT,
            rarity VARCHAR(50),
            era TEXT,
            ethnicity TEXT,
            religion TEXT,
            story_json JSONB,
            img_url TEXT,
            recipe_note TEXT DEFAULT '',
            recipe_filters JSONB DEFAULT '{}'::jsonb,
            is_exported BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
          );
        `;
        await sql`
          CREATE INDEX IF NOT EXISTS idx_user_cards_user_id ON user_cards (user_id);
        `;
        // Add user_name column if it doesn't exist (for migrations).
        try {
          await sql`ALTER TABLE user_resources ADD COLUMN IF NOT EXISTS user_name VARCHAR(200) DEFAULT '';`;
        } catch (e) {}

        // Add settings_json column if it doesn't exist (for migrations).
        try {
          await sql`ALTER TABLE user_resources ADD COLUMN IF NOT EXISTS settings_json JSONB DEFAULT '{}'::jsonb;`;
        } catch (e) {}

        // Server-validated admin privilege column (never writable from client payloads).
        try {
          await sql`ALTER TABLE user_resources ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;`;
        } catch (e) {}

        // Profile avatar Data URL (resized webp/jpeg <= 180KB).
        try {
          await sql`ALTER TABLE user_resources ADD COLUMN IF NOT EXISTS avatar_url TEXT;`;
        } catch (e) {}

        // Add img_url column to user_cards if it doesn't exist (for migrations),
        // so cards reloaded from the DB always keep their portrait.
        try {
          await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS img_url TEXT;`;
        } catch (e) {}

        // Personal editable recipe notes & filter snapshots on user_cards.
        try {
          await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS recipe_note TEXT DEFAULT '';`;
        } catch (e) {}
        try {
          await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS recipe_filters JSONB DEFAULT '{}'::jsonb;`;
        } catch (e) {}

        // Persistent Neon Character Pool — every discovered Wikipedia & Fandom
        // character is upserted here so the Gacha pool continuously grows and
        // serves instant, image-verified candidates across sessions.
        await sql`
          CREATE TABLE IF NOT EXISTS discovered_characters (
            char_key VARCHAR(250) PRIMARY KEY,
            name VARCHAR(250) NOT NULL,
            en_title VARCHAR(250),
            universe VARCHAR(50),
            country VARCHAR(100),
            gender VARCHAR(50),
            ethnicity VARCHAR(100),
            religion VARCHAR(100),
            era_year INT,
            target_role VARCHAR(250),
            bio_vi TEXT,
            bio_en TEXT,
            img_url TEXT,
            source_wiki VARCHAR(120),
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
          );
        `;
        await sql`
          CREATE INDEX IF NOT EXISTS idx_discovered_characters_universe ON discovered_characters (universe);
        `;
        await sql`
          CREATE INDEX IF NOT EXISTS idx_discovered_characters_country ON discovered_characters (country);
        `;
        await sql`
          CREATE INDEX IF NOT EXISTS idx_discovered_characters_gender ON discovered_characters (gender);
        `;
      } catch (err) {
        console.error('[DB] ensureTables error:', err);
      }
    })();
  }
  return initPromise;
}

export async function getUserResources(userId, defaultGems = 1600) {
  if (!userId) return null;
  if (!sql) {
    const alreadyExists = fallbackStore.resources.has(userId);
    if (!alreadyExists) {
      fallbackStore.resources.set(userId, {
        user_id: userId,
        user_name: '',
        gems: defaultGems,
        pity_counter: 0,
        total_spins: 0,
        total_exports: 0,
        is_admin: isAllowlistedAdmin(userId),
        avatar_url: null,
        settings_json: { upgrade: normalizeUpgradeStateObj({}) },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }
    const row = fallbackStore.resources.get(userId);
    const settings = normalizeSettingsObj(row.settings_json);
    settings.upgrade = normalizeUpgradeStateObj(settings.upgrade);
    const isAdmin = Boolean(row.is_admin === true || isAllowlistedAdmin(row.user_id));
    return {
      ...row,
      is_admin: isAdmin,
      settings_json: settings,
      exists: alreadyExists,
      isNewUser: !alreadyExists
    };
  }

  await ensureTables();

  const result = await sql`
    SELECT user_id, user_name, gems, pity_counter, total_spins, total_exports, is_admin, avatar_url, settings_json, created_at, updated_at
    FROM user_resources
    WHERE user_id = ${userId}
    LIMIT 1;
  `;
  const rows = getRows(result);

  if (rows && rows.length > 0) {
    const settings = normalizeSettingsObj(rows[0].settings_json);
    settings.upgrade = normalizeUpgradeStateObj(settings.upgrade);
    const isAdmin = Boolean(rows[0].is_admin === true || isAllowlistedAdmin(rows[0].user_id));
    return {
      ...rows[0],
      is_admin: isAdmin,
      settings_json: settings,
      exists: true,
      isNewUser: false
    };
  }

  // If userId does not exist, initialize with default starting Gems and safe upgrade defaults
  const defaultSettingsStr = JSON.stringify({ upgrade: normalizeUpgradeStateObj({}) });
  const initRes = await sql`
    INSERT INTO user_resources (user_id, user_name, gems, pity_counter, total_spins, total_exports, is_admin, avatar_url, settings_json)
    VALUES (${userId}, '', ${defaultGems}, 0, 0, 0, FALSE, NULL, ${defaultSettingsStr}::jsonb)
    ON CONFLICT (user_id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
    RETURNING user_id, user_name, gems, pity_counter, total_spins, total_exports, is_admin, avatar_url, settings_json, created_at, updated_at;
  `;
  const initRows = getRows(initRes);
  const initSettings = normalizeSettingsObj(initRows[0] && initRows[0].settings_json);
  initSettings.upgrade = normalizeUpgradeStateObj(initSettings.upgrade);
  const isAdmin = Boolean((initRows[0] && initRows[0].is_admin === true) || isAllowlistedAdmin(userId));

  return {
    ...initRows[0],
    is_admin: isAdmin,
    settings_json: initSettings,
    exists: false,
    isNewUser: true
  };
}

export async function updateUserResources(userId, { user_name, gems, pity_counter, total_spins, total_exports, avatar_url, settings_json, settings }) {
  if (!userId) return null;

  const hasAvatar = avatar_url !== undefined;
  const cleanAvatar = hasAvatar ? (avatar_url === null || avatar_url === '' ? null : String(avatar_url)) : undefined;

  const hasSettings = (settings_json !== undefined && settings_json !== null) || (settings !== undefined && settings !== null);
  let incomingSettings = hasSettings ? normalizeSettingsObj(settings_json !== undefined ? settings_json : settings) : null;
  // Strip any client-supplied admin flags from settings_json so admin can NEVER be forged.
  if (incomingSettings) {
    delete incomingSettings.isAdmin;
    delete incomingSettings.is_admin;
    if (incomingSettings.upgrade !== undefined) {
      incomingSettings.upgrade = normalizeUpgradeStateObj(incomingSettings.upgrade);
    }
  }

  if (!sql) {
    if (!fallbackStore.resources.has(userId)) {
      fallbackStore.resources.set(userId, {
        user_id: userId,
        user_name: '',
        gems: 1600,
        pity_counter: 0,
        total_spins: 0,
        total_exports: 0,
        is_admin: isAllowlistedAdmin(userId),
        avatar_url: null,
        settings_json: { upgrade: normalizeUpgradeStateObj({}) },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }
    const current = fallbackStore.resources.get(userId);
    if (user_name !== undefined && user_name !== null) current.user_name = String(user_name);
    if (gems !== undefined && gems !== null) current.gems = Number(gems);
    if (pity_counter !== undefined && pity_counter !== null) current.pity_counter = Number(pity_counter);
    if (total_spins !== undefined && total_spins !== null) current.total_spins = Number(total_spins);
    if (total_exports !== undefined && total_exports !== null) current.total_exports = Number(total_exports);
    if (hasAvatar) current.avatar_url = cleanAvatar;
    if (incomingSettings !== null) {
      const merged = {
        ...normalizeSettingsObj(current.settings_json),
        ...incomingSettings
      };
      delete merged.isAdmin;
      delete merged.is_admin;
      merged.upgrade = normalizeUpgradeStateObj(merged.upgrade);
      current.settings_json = merged;
    } else {
      const curSettings = normalizeSettingsObj(current.settings_json);
      curSettings.upgrade = normalizeUpgradeStateObj(curSettings.upgrade);
      current.settings_json = curSettings;
    }
    current.updated_at = new Date().toISOString();
    fallbackStore.resources.set(userId, current);
    const isAdmin = Boolean(current.is_admin === true || isAllowlistedAdmin(userId));
    return { ...current, is_admin: isAdmin, settings_json: normalizeSettingsObj(current.settings_json) };
  }

  await ensureTables();

  const settingsJsonStr = incomingSettings !== null ? JSON.stringify(incomingSettings) : null;

  // Upsert user_resources — merge settings_json so partial syncs never wipe saved settings.
  // Never writes is_admin from client requests.
  const res = await sql`
    INSERT INTO user_resources (user_id, user_name, gems, pity_counter, total_spins, total_exports, is_admin, avatar_url, settings_json, updated_at)
    VALUES (
      ${userId},
      COALESCE(${user_name !== undefined && user_name !== null ? String(user_name) : null}, ''),
      COALESCE(${gems !== undefined && gems !== null ? Number(gems) : null}, 1600),
      COALESCE(${pity_counter !== undefined && pity_counter !== null ? Number(pity_counter) : null}, 0),
      COALESCE(${total_spins !== undefined && total_spins !== null ? Number(total_spins) : null}, 0),
      COALESCE(${total_exports !== undefined && total_exports !== null ? Number(total_exports) : null}, 0),
      FALSE,
      ${hasAvatar ? cleanAvatar : null},
      COALESCE(${settingsJsonStr}::jsonb, '{}'::jsonb),
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (user_id) DO UPDATE SET
      user_name = CASE WHEN ${user_name !== undefined && user_name !== null} THEN ${String(user_name)} ELSE user_resources.user_name END,
      gems = CASE WHEN ${gems !== undefined && gems !== null} THEN ${Number(gems)} ELSE user_resources.gems END,
      pity_counter = CASE WHEN ${pity_counter !== undefined && pity_counter !== null} THEN ${Number(pity_counter)} ELSE user_resources.pity_counter END,
      total_spins = CASE WHEN ${total_spins !== undefined && total_spins !== null} THEN ${Number(total_spins)} ELSE user_resources.total_spins END,
      total_exports = CASE WHEN ${total_exports !== undefined && total_exports !== null} THEN ${Number(total_exports)} ELSE user_resources.total_exports END,
      avatar_url = CASE WHEN ${hasAvatar} THEN ${hasAvatar ? cleanAvatar : null} ELSE user_resources.avatar_url END,
      settings_json = CASE
        WHEN ${settingsJsonStr !== null} THEN COALESCE(user_resources.settings_json, '{}'::jsonb) || COALESCE(${settingsJsonStr}::jsonb, '{}'::jsonb)
        ELSE COALESCE(user_resources.settings_json, '{}'::jsonb)
      END,
      updated_at = CURRENT_TIMESTAMP
    RETURNING user_id, user_name, gems, pity_counter, total_spins, total_exports, is_admin, avatar_url, settings_json, created_at, updated_at;
  `;
  const rows = getRows(res);
  const savedSettings = normalizeSettingsObj(rows[0] && rows[0].settings_json);
  savedSettings.upgrade = normalizeUpgradeStateObj(savedSettings.upgrade);
  const isAdmin = Boolean((rows[0] && rows[0].is_admin === true) || isAllowlistedAdmin(userId));

  return {
    ...rows[0],
    is_admin: isAdmin,
    settings_json: savedSettings
  };
}

export async function getUserCards(userId) {
  if (!userId) return [];

  if (!sql) {
    const list = [];
    fallbackStore.cards.forEach(c => {
      if (c.user_id === userId) {
        list.push({
          ...c,
          recipe_note: typeof c.recipe_note === 'string' ? c.recipe_note : '',
          recipe_filters: normalizeSettingsObj(c.recipe_filters)
        });
      }
    });
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  await ensureTables();

  const result = await sql`
    SELECT card_id, user_id, target_name, target_role, rarity, era, ethnicity, religion,
           story_json, img_url, recipe_note, recipe_filters, is_exported, created_at
    FROM user_cards
    WHERE user_id = ${userId}
    ORDER BY created_at DESC;
  `;

  return getRows(result).map(r => ({
    ...r,
    recipe_note: typeof r.recipe_note === 'string' ? r.recipe_note : '',
    recipe_filters: normalizeSettingsObj(r.recipe_filters)
  }));
}

export async function insertUserCard({
  card_id,
  user_id,
  target_name,
  target_role,
  rarity,
  era,
  ethnicity,
  religion,
  story_json,
  img_url,
  recipe_note,
  recipe_filters
}) {
  // Generate a valid card_id if not provided or if provided one is not a valid integer-like string
  const providedCardId = card_id;
  const cardId = providedCardId && /^\d+$/.test(String(providedCardId)) ? String(providedCardId) : ('crd_' + (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).substring(2, 8))));
  const cleanNote = recipe_note != null ? String(recipe_note).slice(0, 2000) : '';
  const cleanFilters = normalizeSettingsObj(recipe_filters);

  if (!sql) {
    // Also ensure user_resources exists
    await getUserResources(user_id);
    // Normalize story_json to an object so reads are consistent with the
    // Neon jsonb path (which returns a parsed object).
    let storyObj = story_json;
    if (typeof storyObj === 'string') {
      try { storyObj = storyObj ? JSON.parse(storyObj) : {}; } catch (e) { storyObj = {}; }
    }
    storyObj = storyObj || {};
    const cardRecord = {
      card_id: cardId,
      user_id,
      target_name: target_name || '',
      target_role: target_role || '',
      rarity: rarity || 'common',
      era: era || '',
      ethnicity: ethnicity || '',
      religion: religion || '',
      story_json: storyObj,
      img_url: img_url || '',
      recipe_note: cleanNote,
      recipe_filters: cleanFilters,
      is_exported: false,
      created_at: new Date().toISOString()
    };
    fallbackStore.cards.set(cardId, cardRecord);
    return cardId;
  }

  await ensureTables();
  // ALWAYS ensure the parent user row exists before inserting into user_cards,
  // so user_cards_user_id_fkey can NEVER fail with HTTP 500.
  await sql`
    INSERT INTO user_resources (user_id, user_name, gems)
    VALUES (${user_id}, '', 1600)
    ON CONFLICT (user_id) DO NOTHING;
  `;

  // Ensure columns exist (migration-safe)
  try {
    await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS img_url TEXT;`;
  } catch (e) {}
  try {
    await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS recipe_note TEXT DEFAULT '';`;
  } catch (e) {}
  try {
    await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS recipe_filters JSONB DEFAULT '{}'::jsonb;`;
  } catch (e) {}

  const jsonStr = typeof story_json === 'string' ? story_json : JSON.stringify(story_json || {});
  const filtersStr = JSON.stringify(cleanFilters);

  // If a valid integer card_id was provided, do upsert; otherwise insert new without card_id in conflict
  if (providedCardId && /^\d+$/.test(String(providedCardId))) {
    await sql`
      INSERT INTO user_cards (
        card_id,
        user_id,
        target_name,
        target_role,
        rarity,
        era,
        ethnicity,
        religion,
        story_json,
        img_url,
        recipe_note,
        recipe_filters,
        is_exported,
        created_at
      ) VALUES (
        ${cardId},
        ${user_id},
        ${target_name || ''},
        ${target_role || ''},
        ${rarity || 'common'},
        ${era || ''},
        ${ethnicity || ''},
        ${religion || ''},
        ${jsonStr}::jsonb,
        ${img_url || null},
        ${cleanNote},
        ${filtersStr}::jsonb,
        FALSE,
        CURRENT_TIMESTAMP
      )
      ON CONFLICT (card_id) DO UPDATE SET
        target_name = EXCLUDED.target_name,
        target_role = EXCLUDED.target_role,
        rarity = EXCLUDED.rarity,
        era = EXCLUDED.era,
        ethnicity = EXCLUDED.ethnicity,
        religion = EXCLUDED.religion,
        story_json = EXCLUDED.story_json,
        img_url = COALESCE(EXCLUDED.img_url, user_cards.img_url),
        recipe_note = CASE WHEN EXCLUDED.recipe_note <> '' THEN EXCLUDED.recipe_note ELSE user_cards.recipe_note END,
        recipe_filters = CASE WHEN EXCLUDED.recipe_filters <> '{}'::jsonb THEN EXCLUDED.recipe_filters ELSE user_cards.recipe_filters END;
    `;
  } else {
    // New card: insert without card_id in VALUES, let SERIAL/auto generate, return card_id
    const result = await sql`
      INSERT INTO user_cards (
        user_id,
        target_name,
        target_role,
        rarity,
        era,
        ethnicity,
        religion,
        story_json,
        img_url,
        recipe_note,
        recipe_filters,
        is_exported,
        created_at
      ) VALUES (
        ${user_id},
        ${target_name || ''},
        ${target_role || ''},
        ${rarity || 'common'},
        ${era || ''},
        ${ethnicity || ''},
        ${religion || ''},
        ${jsonStr}::jsonb,
        ${img_url || null},
        ${cleanNote},
        ${filtersStr}::jsonb,
        FALSE,
        CURRENT_TIMESTAMP
      )
      RETURNING card_id;
    `;
    const rows = getRows(result);
    if (rows && rows.length > 0 && rows[0].card_id) {
      return String(rows[0].card_id);
    }
  }

  return cardId;
}

export async function updateUserCardRecipeNote(userId, cardId, recipeNote, recipeFilters) {
  if (!userId || !cardId) {
    return { success: false, error: 'userId and cardId required' };
  }
  const cleanUser = String(userId).trim();
  const cleanCard = String(cardId).trim();
  const cleanNote = recipeNote != null ? String(recipeNote).slice(0, 2000) : '';
  const hasFilters = recipeFilters !== undefined && recipeFilters !== null;
  const cleanFilters = hasFilters ? normalizeSettingsObj(recipeFilters) : null;

  if (!sql) {
    const existing = fallbackStore.cards.get(cleanCard);
    if (!existing || existing.user_id !== cleanUser) {
      return { success: false, error: 'Card not found for user', card_id: cleanCard };
    }
    existing.recipe_note = cleanNote;
    if (hasFilters) {
      existing.recipe_filters = {
        ...normalizeSettingsObj(existing.recipe_filters),
        ...cleanFilters
      };
    } else {
      existing.recipe_filters = normalizeSettingsObj(existing.recipe_filters);
    }
    fallbackStore.cards.set(cleanCard, existing);
    return {
      success: true,
      card_id: cleanCard,
      recipe_note: existing.recipe_note,
      recipe_filters: existing.recipe_filters
    };
  }

  await ensureTables();
  const filtersStr = hasFilters ? JSON.stringify(cleanFilters) : null;
  const res = await sql`
    UPDATE user_cards
    SET recipe_note = ${cleanNote},
        recipe_filters = CASE
          WHEN ${filtersStr !== null} THEN COALESCE(user_cards.recipe_filters, '{}'::jsonb) || COALESCE(${filtersStr}::jsonb, '{}'::jsonb)
          ELSE COALESCE(user_cards.recipe_filters, '{}'::jsonb)
        END
    WHERE card_id = ${cleanCard} AND user_id = ${cleanUser}
    RETURNING card_id, recipe_note, recipe_filters;
  `;
  const rows = getRows(res);
  if (!rows.length) {
    return { success: false, error: 'Card not found for user', card_id: cleanCard };
  }
  return {
    success: true,
    card_id: String(rows[0].card_id),
    recipe_note: typeof rows[0].recipe_note === 'string' ? rows[0].recipe_note : '',
    recipe_filters: normalizeSettingsObj(rows[0].recipe_filters)
  };
}

// ---------------------------------------------------------------------------
// Persistent Character Pool — discovered_characters
// ---------------------------------------------------------------------------

// Query discovered_characters with active filters. Prioritizes rows that
// already have a portrait (img_url NOT NULL) and shuffles with RANDOM() so
// every spin draws from a fresh, image-verified cast.
export async function queryDiscoveredCharacters({ universe, country, gender, limit = 120, excludeKeys = [] } = {}) {
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 120));
  // excludeKeys: array of char_key strings to hide (up to 100) so the pool
  // never re-serves characters the client already pulled this session.
  const cleanExclude = Array.isArray(excludeKeys)
    ? excludeKeys.map(k => String(k || '').trim()).filter(Boolean).slice(0, 100)
    : [];

  const normFilter = v => {
    if (v == null) return null;
    const s = String(v).trim();
    if (!s || s.toLowerCase() === 'any') return null;
    return s;
  };
  const fUniverse = normFilter(universe);
  const fCountry = normFilter(country);
  const fGender = normFilter(gender);
  const applyUniverse = fUniverse && fUniverse.toLowerCase() !== 'multiverse';

  if (!sql) {
    let arr = [...fallbackStore.discoveredCharacters.values()];
    if (applyUniverse) arr = arr.filter(c => !c.universe || c.universe === fUniverse);
    if (fCountry) arr = arr.filter(c => !c.country || c.country === fCountry);
    if (fGender) arr = arr.filter(c => !c.gender || c.gender === fGender);
    if (cleanExclude.length) {
      const exSet = new Set(cleanExclude);
      arr = arr.filter(c => !exSet.has(c.char_key));
    }
    // Prioritize rows with a portrait, then shuffle.
    arr.sort((a, b) => (b.img_url ? 1 : 0) - (a.img_url ? 1 : 0));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    // Re-apply portrait priority after full shuffle so rows with img_url always come first.
    const withImg = arr.filter(c => Boolean(c.img_url));
    const withoutImg = arr.filter(c => !c.img_url);
    return [...withImg, ...withoutImg].slice(0, safeLimit);
  }

  await ensureTables();

  // WHERE clause built with safe tagged templates so a malformed excludeKey
  // can never break the parameter binding.
  const whereParts = [];
  if (applyUniverse) whereParts.push(sql`universe = ${fUniverse}`);
  if (fCountry) whereParts.push(sql`country = ${fCountry}`);
  if (fGender) whereParts.push(sql`gender = ${fGender}`);
  if (cleanExclude.length) {
    whereParts.push(sql`char_key != ALL(${cleanExclude})`);
  }
  const whereClause = whereParts.length
    ? whereParts.reduce((acc, part) => sql`${acc} AND ${part}`)
    : sql`1 = 1`;

  const result = await sql`
    SELECT char_key, name, en_title, universe, country, gender, ethnicity, religion,
           era_year, target_role, bio_vi, bio_en, img_url, source_wiki, updated_at
    FROM discovered_characters
    WHERE ${whereClause}
    ORDER BY (img_url IS NULL) ASC, RANDOM()
    LIMIT ${safeLimit}
  `;
  return getRows(result);
}

// Column limits matching discovered_characters schema so oversized strings
// never trigger Postgres parameter errors.
const DISCOVERED_COL_LIMITS = {
  char_key: 240,
  name: 240,
  en_title: 240,
  universe: 45,
  country: 95,
  gender: 45,
  ethnicity: 95,
  religion: 95,
  target_role: 240,
  bio_vi: 4000,
  bio_en: 4000,
  img_url: 2048,
  source_wiki: 115
};

function safeStr(val, maxLen, fallback = null) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'number' && !Number.isFinite(val)) return fallback;
  const s = String(val).trim();
  if (!s || s === 'undefined' || s === 'null' || s === 'NaN') return fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

// Sanitize a single discovered-character record into safe DB values.
// undefined / NaN -> null, era_year -> valid integer or null, every string is
// coerced + trimmed + truncated so a malformed or oversized value can NEVER
// cause a Postgres parameter error. Returns null when there is no usable
// char_key, so callers can filter the batch before inserting.
export function sanitizeDiscoveredChar(c) {
  if (!c || typeof c !== 'object') return null;

  const charKeyRaw = c.char_key ?? c.charKey ?? c.id ?? c.name ?? c.title ?? '';
  const char_key = safeStr(charKeyRaw, DISCOVERED_COL_LIMITS.char_key, null);
  if (!char_key) return null;

  const name = safeStr(c.name ?? c.title ?? char_key, DISCOVERED_COL_LIMITS.name, char_key);
  const en_title = safeStr(c.en_title ?? c.enTitle ?? c.wikiTitle ?? null, DISCOVERED_COL_LIMITS.en_title, null);
  const universe = safeStr(c.universe, DISCOVERED_COL_LIMITS.universe, 'historical');
  const country = safeStr(c.country ?? c.countryId, DISCOVERED_COL_LIMITS.country, 'any');
  const gender = safeStr(c.gender, DISCOVERED_COL_LIMITS.gender, 'any');
  const ethnicity = safeStr(c.ethnicity, DISCOVERED_COL_LIMITS.ethnicity, 'any');
  const religion = safeStr(c.religion, DISCOVERED_COL_LIMITS.religion, 'any');

  // era_year must be a valid integer or null — never a float, NaN, or string.
  const rawYr = c.era_year ?? c.eraYear ?? c.birth;
  let eraYear = null;
  if (rawYr !== undefined && rawYr !== null && rawYr !== '') {
    const yr = Number(rawYr);
    if (Number.isFinite(yr) && yr >= -10000 && yr <= 3000) {
      eraYear = Math.trunc(yr);
    }
  }

  const target_role = safeStr(c.target_role ?? c.targetRole, DISCOVERED_COL_LIMITS.target_role, null);
  const bio_vi = safeStr(c.bio_vi ?? c.bioVi ?? c.summaryVi, DISCOVERED_COL_LIMITS.bio_vi, null);
  const bio_en = safeStr(c.bio_en ?? c.bioEn ?? c.summaryEn, DISCOVERED_COL_LIMITS.bio_en, null);
  const img_url = safeStr(c.img_url ?? c.imgUrl ?? c.imageUrl ?? c.img, DISCOVERED_COL_LIMITS.img_url, null);
  const source_wiki = safeStr(c.source_wiki ?? c.sourceWiki ?? c.source, DISCOVERED_COL_LIMITS.source_wiki, 'wiki');

  return {
    char_key,
    name,
    en_title,
    universe,
    country,
    gender,
    ethnicity,
    religion,
    era_year: eraYear,
    target_role,
    bio_vi,
    bio_en,
    img_url,
    source_wiki
  };
}

// Batch upsert (max 60 items) into discovered_characters.
// img_url, bio_vi, and bio_en are never downgraded to null/empty:
// COALESCE(NULLIF(EXCLUDED.col, ''), existing) keeps the first good value.
// country is never downgraded to 'any' either.
//
// Checks whether each char_key already existed before upserting so the caller
// gets accurate { success: true, inserted, updated, total, upserted, errors }.
export async function upsertDiscoveredCharacters(characters) {
  if (!Array.isArray(characters) || !characters.length) {
    const total = !sql ? fallbackStore.discoveredCharacters.size : 0;
    return { success: true, inserted: 0, updated: 0, total, upserted: 0, errors: [] };
  }
  const clean = characters
    .map(sanitizeDiscoveredChar)
    .filter(Boolean)
    .slice(0, 60);
  if (!clean.length) {
    const total = !sql ? fallbackStore.discoveredCharacters.size : 0;
    return { success: true, inserted: 0, updated: 0, total, upserted: 0, errors: [] };
  }

  if (!sql) {
    let inserted = 0;
    let updated = 0;
    for (const c of clean) {
      const key = c.char_key;
      const existing = fallbackStore.discoveredCharacters.get(key);
      if (existing) {
        const merged = {
          ...existing,
          name: c.name || existing.name,
          en_title: c.en_title || existing.en_title || null,
          universe: c.universe || existing.universe || 'historical',
          country: c.country && c.country !== 'any' ? c.country : (existing.country || 'any'),
          gender: c.gender && c.gender !== 'any' ? c.gender : (existing.gender || 'any'),
          ethnicity: c.ethnicity && c.ethnicity !== 'any' ? c.ethnicity : (existing.ethnicity || 'any'),
          religion: c.religion && c.religion !== 'any' ? c.religion : (existing.religion || 'any'),
          era_year: c.era_year !== null && c.era_year !== undefined ? c.era_year : (existing.era_year ?? null),
          target_role: c.target_role || existing.target_role || null,
          bio_vi: c.bio_vi || existing.bio_vi || null,
          bio_en: c.bio_en || existing.bio_en || null,
          img_url: c.img_url || existing.img_url || null,
          source_wiki: c.source_wiki || existing.source_wiki || 'wiki',
          updated_at: new Date().toISOString()
        };
        fallbackStore.discoveredCharacters.set(key, merged);
        updated++;
      } else {
        fallbackStore.discoveredCharacters.set(key, { ...c, updated_at: new Date().toISOString() });
        inserted++;
      }
    }
    return {
      success: true,
      inserted,
      updated,
      total: fallbackStore.discoveredCharacters.size,
      upserted: inserted + updated,
      errors: []
    };
  }

  await ensureTables();

  let inserted = 0;
  let updated = 0;
  const errors = [];
  for (const c of clean) {
    try {
      const existedRes = await sql`
        SELECT 1 FROM discovered_characters WHERE char_key = ${c.char_key} LIMIT 1
      `;
      const existed = getRows(existedRes).length > 0;

      await sql`
        INSERT INTO discovered_characters (
          char_key, name, en_title, universe, country, gender, ethnicity, religion,
          era_year, target_role, bio_vi, bio_en, img_url, source_wiki
        ) VALUES (
          ${c.char_key},
          ${c.name},
          ${c.en_title},
          ${c.universe},
          ${c.country},
          ${c.gender},
          ${c.ethnicity},
          ${c.religion},
          ${c.era_year},
          ${c.target_role},
          ${c.bio_vi},
          ${c.bio_en},
          ${c.img_url},
          ${c.source_wiki}
        )
        ON CONFLICT (char_key) DO UPDATE SET
          name = COALESCE(NULLIF(EXCLUDED.name, ''), discovered_characters.name),
          en_title = COALESCE(NULLIF(EXCLUDED.en_title, ''), discovered_characters.en_title),
          img_url = COALESCE(NULLIF(EXCLUDED.img_url, ''), discovered_characters.img_url),
          country = COALESCE(NULLIF(NULLIF(EXCLUDED.country, ''), 'any'), discovered_characters.country),
          bio_vi = COALESCE(NULLIF(EXCLUDED.bio_vi, ''), discovered_characters.bio_vi),
          bio_en = COALESCE(NULLIF(EXCLUDED.bio_en, ''), discovered_characters.bio_en),
          target_role = COALESCE(NULLIF(EXCLUDED.target_role, ''), discovered_characters.target_role),
          era_year = COALESCE(EXCLUDED.era_year, discovered_characters.era_year),
          updated_at = CURRENT_TIMESTAMP
      `;
      if (existed) updated++;
      else inserted++;
    } catch (err) {
      errors.push(`${c.char_key}: ${err.message || String(err)}`);
    }
  }

  let total = inserted + updated;
  try {
    const cntRes = await sql`SELECT COUNT(*)::int AS cnt FROM discovered_characters`;
    const cntRows = getRows(cntRes);
    if (cntRows.length && Number.isFinite(Number(cntRows[0].cnt))) {
      total = Number(cntRows[0].cnt);
    }
  } catch (_) {}

  return { success: true, inserted, updated, total, upserted: inserted + updated, errors };
}

export async function deleteUserCard(userId, cardId) {
  if (!userId || !cardId) return { success: false, deleted: false, error: 'userId and cardId required' };
  const cleanUser = String(userId).trim();
  const cleanCard = String(cardId).trim();

  if (!sql) {
    const existing = fallbackStore.cards.get(cleanCard);
    if (existing && (!existing.user_id || existing.user_id === cleanUser)) {
      fallbackStore.cards.delete(cleanCard);
      return { success: true, deleted: true, card_id: cleanCard };
    }
    return { success: true, deleted: false, card_id: cleanCard };
  }

  await ensureTables();
  const res = await sql`
    DELETE FROM user_cards
    WHERE user_id = ${cleanUser} AND card_id = ${cleanCard}
    RETURNING card_id;
  `;
  const rows = getRows(res);
  return { success: true, deleted: rows.length > 0, card_id: cleanCard };
}

export async function trackCardExport(cardId, userId = null) {
  if (!cardId) return { success: false, error: 'cardId required' };

  if (!sql) {
    const card = fallbackStore.cards.get(cardId);
    if (card) {
      card.is_exported = true;
      const targetUserId = userId || card.user_id;
      if (targetUserId) {
        const res = await getUserResources(targetUserId);
        res.total_exports = (res.total_exports || 0) + 1;
        return { success: true, card_id: cardId, is_exported: true, total_exports: res.total_exports };
      }
    }
    return { success: true, card_id: cardId, is_exported: true };
  }

  await ensureTables();

  // Mark card as exported
  const cardRes = await sql`
    UPDATE user_cards
    SET is_exported = TRUE
    WHERE card_id = ${cardId}
    RETURNING card_id, user_id, is_exported;
  `;
  const cardRows = getRows(cardRes);

  let effectiveUserId = userId;
  if (!effectiveUserId && cardRows.length > 0) {
    effectiveUserId = cardRows[0].user_id;
  }

  let totalExports = 0;
  if (effectiveUserId) {
    const resUpdate = await sql`
      UPDATE user_resources
      SET total_exports = COALESCE(total_exports, 0) + 1,
          updated_at = CURRENT_TIMESTAMP
      WHERE user_id = ${effectiveUserId}
      RETURNING total_exports;
    `;
    const updateRows = getRows(resUpdate);
    if (updateRows.length > 0) {
      totalExports = updateRows[0].total_exports;
    }
  }

  return {
    success: true,
    card_id: cardId,
    is_exported: true,
    total_exports: totalExports
  };
}

// ---------------------------------------------------------------------------
// Idempotent Seed — Iconic Historical Figures
// ---------------------------------------------------------------------------
export const FAMOUS_HISTORICAL_FIGURES = [
  {
    char_key: 'adolf_hitler',
    name: 'Adolf Hitler',
    en_title: 'Adolf Hitler',
    universe: 'historical',
    country: 'austria',
    gender: 'male',
    ethnicity: 'german',
    religion: 'any',
    era_year: 1889,
    target_role: 'Chính trị gia / Nhà độc tài',
    bio_vi: 'Adolf Hitler (1889–1945) là chính trị gia người Đức gốc Áo, lãnh đạo Đảng Quốc Xã và là nhân vật trung tâm trong Thế chiến II.',
    bio_en: 'Adolf Hitler (1889–1945) was an Austrian-born German politician who led the Nazi Party and initiated World War II in Europe.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/e/e1/Hitler_portrait_crop.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'leonardo_da_vinci',
    name: 'Leonardo da Vinci',
    en_title: 'Leonardo da Vinci',
    universe: 'historical',
    country: 'italy',
    gender: 'male',
    ethnicity: 'roman_italic',
    religion: 'christianity',
    era_year: 1452,
    target_role: 'Nhà bác học / Họa sĩ Phục hưng',
    bio_vi: 'Leonardo da Vinci (1452–1519) là danh họa, nhà khoa học và nhà phát minh vĩ đại người Ý thời Phục hưng.',
    bio_en: 'Leonardo da Vinci (1452–1519) was an Italian polymath of the High Renaissance active as a painter, draughtsman, engineer, and scientist.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/c/cb/Francesco_Melzi_-_Portrait_of_Leonardo.png',
    source_wiki: 'seed'
  },
  {
    char_key: 'julius_caesar',
    name: 'Julius Caesar',
    en_title: 'Julius Caesar',
    universe: 'historical',
    country: 'italy',
    gender: 'male',
    ethnicity: 'roman_italic',
    religion: 'polytheism',
    era_year: -100,
    target_role: 'Tướng lĩnh / Nhà độc tài La Mã',
    bio_vi: 'Julius Caesar (100–44 TCN) là vị tướng và chính trị gia kiệt xuất của Cộng hòa La Mã.',
    bio_en: 'Julius Caesar (100–44 BC) was a Roman general and statesman who played a critical role in the rise of the Roman Empire.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/6/62/Rimini083.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'genghis_khan',
    name: 'Genghis Khan',
    en_title: 'Genghis Khan',
    universe: 'historical',
    country: 'mongolia',
    gender: 'male',
    ethnicity: 'mongolian',
    religion: 'any',
    era_year: 1162,
    target_role: 'Đại hãn / Người sáng lập Đế quốc Mông Cổ',
    bio_vi: 'Thành Cát Tư Hãn (1162–1227) là người sáng lập và là Đại hãn đầu tiên của Đế quốc Mông Cổ.',
    bio_en: 'Genghis Khan (c. 1162–1227) was the founder and first Great Khan of the Mongol Empire.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/3/35/YuanEmperorAlbumGenghisPortrait.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'cleopatra',
    name: 'Cleopatra',
    en_title: 'Cleopatra',
    universe: 'historical',
    country: 'egypt',
    gender: 'female',
    ethnicity: 'greek',
    religion: 'polytheism',
    era_year: -69,
    target_role: 'Nữ hoàng Ai Cập cổ đại',
    bio_vi: 'Cleopatra VII (69–30 TCN) là vị Pharaoh cuối cùng trị vì Ai Cập cổ đại thuộc triều đại Ptolemy.',
    bio_en: 'Cleopatra VII Philopator (69–30 BC) was Queen of the Ptolemaic Kingdom of Egypt and its last active ruler.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/3/3e/Kleopatra-VII.-Altes-Museum-Berlin1.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'nikola_tesla',
    name: 'Nikola Tesla',
    en_title: 'Nikola Tesla',
    universe: 'historical',
    country: 'serbia',
    gender: 'male',
    ethnicity: 'slavic',
    religion: 'christianity',
    era_year: 1856,
    target_role: 'Nhà phát minh / Kỹ sư điện',
    bio_vi: 'Nikola Tesla (1856–1943) là nhà phát minh, kỹ sư điện và nhà vật lý nổi tiếng với hệ thống điện xoay chiều AC.',
    bio_en: 'Nikola Tesla (1856–1943) was a Serbian-American inventor and electrical engineer best known for the modern alternating current (AC) electricity system.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/7/79/Tesla_circa_1890.jpeg',
    source_wiki: 'seed'
  },
  {
    char_key: 'sigmund_freud',
    name: 'Sigmund Freud',
    en_title: 'Sigmund Freud',
    universe: 'historical',
    country: 'austria',
    gender: 'male',
    ethnicity: 'jewish',
    religion: 'atheist',
    era_year: 1856,
    target_role: 'Nhà tâm thần học / Cha đẻ Phân tâm học',
    bio_vi: 'Sigmund Freud (1856–1939) là bác sĩ thần kinh người Áo và là người sáng lập ngành phân tâm học.',
    bio_en: 'Sigmund Freud (1856–1939) was an Austrian neurologist and the founder of psychoanalysis.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/3/36/Sigmund_Freud%2C_by_Max_Halberstadt_%28cropped%29.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'yuri_gagarin',
    name: 'Yuri Gagarin',
    en_title: 'Yuri Gagarin',
    universe: 'historical',
    country: 'russia',
    gender: 'male',
    ethnicity: 'slavic',
    religion: 'atheist',
    era_year: 1934,
    target_role: 'Phi hành gia Liên Xô',
    bio_vi: 'Yuri Gagarin (1934–1968) là phi hành gia Liên Xô, người đầu tiên bay vào không gian năm 1961.',
    bio_en: 'Yuri Gagarin (1934–1968) was a Soviet pilot and cosmonaut who became the first human to journey into outer space.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/e/e6/Yuri_Gagarin_1961_-_Restoration.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'tran_hung_dao',
    name: 'Trần Hưng Đạo',
    en_title: 'Trần Hưng Đạo',
    universe: 'historical',
    country: 'vietnam',
    gender: 'male',
    ethnicity: 'vietnamese',
    religion: 'buddhism',
    era_year: 1228,
    target_role: 'Quốc công Tiết chế / Danh tướng nhà Trần',
    bio_vi: 'Hưng Đạo Đại Vương Trần Quốc Tuấn (1228–1300) là nhà quân sự thiên tài của Việt Nam, ba lần đánh bại quân Nguyên–Mông.',
    bio_en: 'Trần Hưng Đạo (1228–1300) was a Vietnamese royal prince, statesman, and supreme military commander who repelled three Mongol invasions.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/b/b7/Tr%E1%BA%A7n_H%C6%B0ng_%C4%90%E1%BA%A1o_statue_in_Ho_Chi_Minh_City.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'vo_nguyen_giap',
    name: 'Võ Nguyên Giáp',
    en_title: 'Võ Nguyên Giáp',
    universe: 'historical',
    country: 'vietnam',
    gender: 'male',
    ethnicity: 'vietnamese',
    religion: 'atheist',
    era_year: 1911,
    target_role: 'Đại tướng Quân đội Nhân dân Việt Nam',
    bio_vi: 'Đại tướng Võ Nguyên Giáp (1911–2013) là Tổng tư lệnh đầu tiên của Quân đội Nhân dân Việt Nam, người chỉ huy chiến thắng Điện Biên Phủ.',
    bio_en: 'Võ Nguyên Giáp (1911–2013) was a Vietnamese general and politician renowned for his command in the First Indochina War and Vietnam War.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/4/45/Vo_Nguyen_Giap_1954.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'ho_chi_minh',
    name: 'Hồ Chí Minh',
    en_title: 'Ho Chi Minh',
    universe: 'historical',
    country: 'vietnam',
    gender: 'male',
    ethnicity: 'vietnamese',
    religion: 'atheist',
    era_year: 1890,
    target_role: 'Chủ tịch nước / Nhà cách mạng Việt Nam',
    bio_vi: 'Chủ tịch Hồ Chí Minh (1890–1969) là nhà cách mạng, người sáng lập nước Việt Nam Dân chủ Cộng hòa.',
    bio_en: 'Ho Chi Minh (1890–1969) was a Vietnamese revolutionary and statesman who founded the Democratic Republic of Vietnam.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/1/1c/Ho_Chi_Minh_1946.jpg',
    source_wiki: 'seed'
  },
  {
    char_key: 'nguyen_trai',
    name: 'Nguyễn Trãi',
    en_title: 'Nguyễn Trãi',
    universe: 'historical',
    country: 'vietnam',
    gender: 'male',
    ethnicity: 'vietnamese',
    religion: 'buddhism',
    era_year: 1380,
    target_role: 'Danh nhân văn hóa / Khai quốc công thần nhà Lê',
    bio_vi: 'Nguyễn Trãi (1380–1442) là nhà chính trị, nhà văn, anh hùng dân tộc Việt Nam và là tác giả Bình Ngô đại cáo.',
    bio_en: 'Nguyễn Trãi (1380–1442) was a celebrated Vietnamese Confucian scholar, poet, politician, and master strategist of the Later Lê dynasty.',
    img_url: 'https://upload.wikimedia.org/wikipedia/commons/8/87/Nguyen_Trai_statue.jpg',
    source_wiki: 'seed'
  }
];

let _famousSeeded = false;

export async function seedFamousFiguresIfMissing({ force = false } = {}) {
  if (_famousSeeded && !force) {
    return { success: true, skipped: true, seeded: 0 };
  }
  const missing = [];
  if (!sql) {
    for (const fig of FAMOUS_HISTORICAL_FIGURES) {
      if (!fallbackStore.discoveredCharacters.has(fig.char_key)) {
        missing.push(fig);
      }
    }
    if (!missing.length) {
      _famousSeeded = true;
      return { success: true, skipped: true, seeded: 0, total: fallbackStore.discoveredCharacters.size };
    }
    const res = await upsertDiscoveredCharacters(missing);
    _famousSeeded = true;
    return { success: true, seeded: res.inserted || missing.length, total: res.total };
  }

  try {
    await ensureTables();
    const keys = FAMOUS_HISTORICAL_FIGURES.map(f => f.char_key);
    const existingRes = await sql`
      SELECT char_key FROM discovered_characters WHERE char_key = ANY(${keys})
    `;
    const existingSet = new Set(getRows(existingRes).map(r => r.char_key));
    for (const fig of FAMOUS_HISTORICAL_FIGURES) {
      if (!existingSet.has(fig.char_key)) missing.push(fig);
    }
    if (!missing.length) {
      _famousSeeded = true;
      return { success: true, skipped: true, seeded: 0 };
    }
    const res = await upsertDiscoveredCharacters(missing);
    _famousSeeded = true;
    return { success: true, seeded: res.inserted || 0, total: res.total, errors: res.errors || [] };
  } catch (err) {
    console.warn('[DB] seedFamousFiguresIfMissing error:', err.message || err);
    return { success: false, seeded: 0, error: err.message || String(err) };
  }
}

// ---------------------------------------------------------------------------
// Atomic Card-to-Upgrade-Ticket Exchange (Option B — 6-Tier Ladder)
// Recipes:
//   'rare_10_to_1':      10 RARE      -> +1 Upgrade Ticket
//   'epic_5_to_1':        5 EPIC      -> +1 Upgrade Ticket
//   'legendary_1_to_2':   1 LEGENDARY -> +2 Upgrade Tickets
//   'myth_1_to_10':       1 MYTHIC    -> +10 Upgrade Tickets
// Executes inside a single Postgres transaction (BEGIN/COMMIT/ROLLBACK) with
// ownership verification, exact rarity verification, idempotency cache, and
// per-card / per-user concurrency locks.
// ---------------------------------------------------------------------------
export const UPGRADE_EXCHANGE_RECIPES = Object.freeze({
  rare_10_to_1: {
    id: 'rare_10_to_1',
    requiredRarity: 'rare',
    requiredCount: 10,
    ticketsAwarded: 1
  },
  epic_5_to_1: {
    id: 'epic_5_to_1',
    requiredRarity: 'epic',
    requiredCount: 5,
    ticketsAwarded: 1
  },
  legendary_1_to_2: {
    id: 'legendary_1_to_2',
    requiredRarity: 'legendary',
    requiredCount: 1,
    ticketsAwarded: 2
  },
  myth_1_to_10: {
    id: 'myth_1_to_10',
    requiredRarity: 'myth',
    requiredCount: 1,
    ticketsAwarded: 10
  }
});

function normalizeCardRarityForExchange(raw) {
  const r = String(raw || '').trim().toLowerCase();
  if (r === 'mythic' || r === 'myth' || r === 'limit') return 'myth';
  if (r === 'legendary' || r === 'legend') return 'legendary';
  if (r === 'epic') return 'epic';
  if (r === 'rare' || r === 'covert') return 'rare';
  if (r === 'uncommon' || r === 'mid') return 'uncommon';
  return 'common';
}

export async function exchangeCardsForUpgradeTickets({
  userId,
  recipeId,
  cardIds,
  idempotencyKey = null,
  simulateFailure = false
} = {}) {
  const cleanUser = String(userId || '').trim();
  if (!cleanUser) {
    return { success: false, status: 400, error: 'Missing userId' };
  }

  const recipe = UPGRADE_EXCHANGE_RECIPES[String(recipeId || '').trim()];
  if (!recipe) {
    return { success: false, status: 400, error: 'Invalid exchange recipe' };
  }

  const uniqueCardIds = Array.isArray(cardIds)
    ? [...new Set(cardIds.map(id => String(id || '').trim()).filter(Boolean))]
    : [];

  if (uniqueCardIds.length !== recipe.requiredCount) {
    return {
      success: false,
      status: 400,
      error: `Recipe ${recipe.id} requires exactly ${recipe.requiredCount} unique ${recipe.requiredRarity.toUpperCase()} card(s)`
    };
  }

  // Idempotency check (prevents duplicate award on retry / double-click)
  const cleanIdemKey = idempotencyKey ? `${cleanUser}:${String(idempotencyKey).trim()}` : null;
  if (cleanIdemKey && _exchangeIdempotencyCache.has(cleanIdemKey)) {
    const cached = _exchangeIdempotencyCache.get(cleanIdemKey);
    if (cached && cached.result) {
      return { ...cached.result, idempotentReplay: true };
    }
  }

  // Concurrency guard: reject overlapping requests for the same user or same card IDs
  const conflictingCards = uniqueCardIds.filter(cid => _exchangeCardLocks.has(cid));
  if (_exchangeUserLocks.has(cleanUser) || conflictingCards.length > 0) {
    return {
      success: false,
      status: 409,
      error: 'Exchange already in progress for this account or card(s)'
    };
  }

  _exchangeUserLocks.add(cleanUser);
  uniqueCardIds.forEach(cid => _exchangeCardLocks.add(cid));

  try {
    // --- In-memory fallback transactional path ---
    if (!sql) {
      await getUserResources(cleanUser);
      const userRes = fallbackStore.resources.get(cleanUser);
      if (!userRes) {
        return { success: false, status: 404, error: 'User not found' };
      }

      // Snapshot state for atomic rollback on any failure
      const matchedCards = [];
      for (const cid of uniqueCardIds) {
        const card = fallbackStore.cards.get(cid);
        if (!card) {
          return { success: false, status: 404, error: `Card not found: ${cid}` };
        }
        if (card.user_id !== cleanUser) {
          return { success: false, status: 403, error: `Card ownership mismatch: ${cid}` };
        }
        const cardRar = normalizeCardRarityForExchange(card.rarity);
        if (cardRar !== recipe.requiredRarity) {
          return {
            success: false,
            status: 400,
            error: `Card ${cid} has rarity ${cardRar.toUpperCase()}, expected ${recipe.requiredRarity.toUpperCase()}`
          };
        }
        matchedCards.push(card);
      }

      // Snapshot deleted cards & settings before mutating
      const backupCards = matchedCards.map(c => [c.card_id, { ...c }]);
      const backupSettings = JSON.parse(JSON.stringify(normalizeSettingsObj(userRes.settings_json)));

      try {
        // Delete cards
        for (const c of matchedCards) {
          fallbackStore.cards.delete(c.card_id);
        }

        // Simulated mid-transaction failure (for atomic rollback verification)
        if (simulateFailure) {
          throw new Error('Simulated transaction failure during ticket increment');
        }

        // Increment upgradeTickets
        const nextSettings = normalizeSettingsObj(userRes.settings_json);
        const curUpgrade = normalizeUpgradeStateObj(nextSettings.upgrade);
        curUpgrade.upgradeTickets += recipe.ticketsAwarded;
        nextSettings.upgrade = curUpgrade;
        userRes.settings_json = nextSettings;
        userRes.updated_at = new Date().toISOString();
        fallbackStore.resources.set(cleanUser, userRes);

        const refreshedCards = await getUserCards(cleanUser);
        const result = {
          success: true,
          status: 200,
          recipeId: recipe.id,
          consumedCardIds: uniqueCardIds,
          ticketsAwarded: recipe.ticketsAwarded,
          upgradeTickets: curUpgrade.upgradeTickets,
          upgrade: curUpgrade,
          cards: refreshedCards
        };
        if (cleanIdemKey) {
          _exchangeIdempotencyCache.set(cleanIdemKey, { ts: Date.now(), result });
        }
        return result;
      } catch (txErr) {
        // Atomic rollback
        for (const [cid, snapshot] of backupCards) {
          fallbackStore.cards.set(cid, snapshot);
        }
        userRes.settings_json = backupSettings;
        fallbackStore.resources.set(cleanUser, userRes);
        throw txErr;
      }
    }

    // --- Real Neon Postgres single-transaction path ---
    await ensureTables();
    await sql`BEGIN`;
    try {
      // Lock the user_resources row first to serialize concurrent exchanges
      const userResRows = getRows(await sql`
        SELECT user_id, settings_json
        FROM user_resources
        WHERE user_id = ${cleanUser}
        FOR UPDATE;
      `);
      if (!userResRows.length) {
        await sql`ROLLBACK`;
        return { success: false, status: 404, error: 'User not found' };
      }

      // Verify ownership and exact rarity with row locks
      const cardRows = getRows(await sql`
        SELECT card_id, user_id, rarity
        FROM user_cards
        WHERE card_id = ANY(${uniqueCardIds})
        FOR UPDATE;
      `);

      if (cardRows.length !== recipe.requiredCount) {
        await sql`ROLLBACK`;
        return {
          success: false,
          status: 404,
          error: `Found ${cardRows.length} of ${recipe.requiredCount} required cards`
        };
      }

      for (const row of cardRows) {
        if (row.user_id !== cleanUser) {
          await sql`ROLLBACK`;
          return { success: false, status: 403, error: `Card ownership mismatch: ${row.card_id}` };
        }
        const rar = normalizeCardRarityForExchange(row.rarity);
        if (rar !== recipe.requiredRarity) {
          await sql`ROLLBACK`;
          return {
            success: false,
            status: 400,
            error: `Card ${row.card_id} has rarity ${rar.toUpperCase()}, expected ${recipe.requiredRarity.toUpperCase()}`
          };
        }
      }

      // Delete exact cards
      const deletedRows = getRows(await sql`
        DELETE FROM user_cards
        WHERE user_id = ${cleanUser} AND card_id = ANY(${uniqueCardIds})
        RETURNING card_id;
      `);
      if (deletedRows.length !== recipe.requiredCount) {
        await sql`ROLLBACK`;
        return { success: false, status: 409, error: 'Concurrent modification detected while deleting cards' };
      }

      if (simulateFailure) {
        throw new Error('Simulated transaction failure during ticket increment');
      }

      const curSettings = normalizeSettingsObj(userResRows[0].settings_json);
      const curUpgrade = normalizeUpgradeStateObj(curSettings.upgrade);
      curUpgrade.upgradeTickets += recipe.ticketsAwarded;
      curSettings.upgrade = curUpgrade;

      await sql`
        UPDATE user_resources
        SET settings_json = ${JSON.stringify(curSettings)}::jsonb,
            updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ${cleanUser};
      `;

      await sql`COMMIT`;

      const refreshedCards = await getUserCards(cleanUser);
      const result = {
        success: true,
        status: 200,
        recipeId: recipe.id,
        consumedCardIds: uniqueCardIds,
        ticketsAwarded: recipe.ticketsAwarded,
        upgradeTickets: curUpgrade.upgradeTickets,
        upgrade: curUpgrade,
        cards: refreshedCards
      };
      if (cleanIdemKey) {
        _exchangeIdempotencyCache.set(cleanIdemKey, { ts: Date.now(), result });
      }
      return result;
    } catch (txErr) {
      try { await sql`ROLLBACK`; } catch (_) {}
      throw txErr;
    }
  } catch (err) {
    return {
      success: false,
      status: 500,
      error: err && err.message ? err.message : 'Exchange transaction failed'
    };
  } finally {
    _exchangeUserLocks.delete(cleanUser);
    uniqueCardIds.forEach(cid => _exchangeCardLocks.delete(cid));
  }
}
