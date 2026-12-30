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

// Fallback in-memory store for local testing without database connection string
export const fallbackStore = {
  resources: new Map(), // userId -> { user_id, gems: 1600, pity_counter: 0, total_spins: 0, total_exports: 0, settings_json: {} }
  cards: new Map(),      // card_id -> card
  discoveredCharacters: new Map() // char_key -> discovered character record
};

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

        // Add img_url column to user_cards if it doesn't exist (for migrations),
        // so cards reloaded from the DB always keep their portrait.
        try {
          await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS img_url TEXT;`;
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
        settings_json: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      });
    }
    const row = fallbackStore.resources.get(userId);
    return {
      ...row,
      settings_json: normalizeSettingsObj(row.settings_json),
      exists: alreadyExists,
      isNewUser: !alreadyExists
    };
  }

  await ensureTables();

  const result = await sql`
    SELECT user_id, user_name, gems, pity_counter, total_spins, total_exports, settings_json, created_at, updated_at
    FROM user_resources
    WHERE user_id = ${userId}
    LIMIT 1;
  `;
  const rows = getRows(result);

  if (rows && rows.length > 0) {
    return {
      ...rows[0],
      settings_json: normalizeSettingsObj(rows[0].settings_json),
      exists: true,
      isNewUser: false
    };
  }

  // If userId does not exist, initialize with default starting Gems and empty settings
  const initRes = await sql`
    INSERT INTO user_resources (user_id, user_name, gems, pity_counter, total_spins, total_exports, settings_json)
    VALUES (${userId}, '', ${defaultGems}, 0, 0, 0, '{}'::jsonb)
    ON CONFLICT (user_id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
    RETURNING user_id, user_name, gems, pity_counter, total_spins, total_exports, settings_json, created_at, updated_at;
  `;
  const initRows = getRows(initRes);

  return {
    ...initRows[0],
    settings_json: normalizeSettingsObj(initRows[0] && initRows[0].settings_json),
    exists: false,
    isNewUser: true
  };
}

export async function updateUserResources(userId, { user_name, gems, pity_counter, total_spins, total_exports, settings_json, settings }) {
  if (!userId) return null;

  const hasSettings = (settings_json !== undefined && settings_json !== null) || (settings !== undefined && settings !== null);
  const incomingSettings = hasSettings ? normalizeSettingsObj(settings_json !== undefined ? settings_json : settings) : null;

  if (!sql) {
    if (!fallbackStore.resources.has(userId)) {
      fallbackStore.resources.set(userId, {
        user_id: userId,
        user_name: '',
        gems: 1600,
        pity_counter: 0,
        total_spins: 0,
        total_exports: 0,
        settings_json: {},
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
    if (incomingSettings !== null) {
      current.settings_json = {
        ...normalizeSettingsObj(current.settings_json),
        ...incomingSettings
      };
    } else {
      current.settings_json = normalizeSettingsObj(current.settings_json);
    }
    current.updated_at = new Date().toISOString();
    fallbackStore.resources.set(userId, current);
    return { ...current, settings_json: normalizeSettingsObj(current.settings_json) };
  }

  await ensureTables();

  const settingsJsonStr = incomingSettings !== null ? JSON.stringify(incomingSettings) : null;

  // Upsert user_resources — merge settings_json so partial syncs never wipe saved settings
  const res = await sql`
    INSERT INTO user_resources (user_id, user_name, gems, pity_counter, total_spins, total_exports, settings_json, updated_at)
    VALUES (
      ${userId},
      COALESCE(${user_name !== undefined && user_name !== null ? String(user_name) : null}, ''),
      COALESCE(${gems !== undefined && gems !== null ? Number(gems) : null}, 1600),
      COALESCE(${pity_counter !== undefined && pity_counter !== null ? Number(pity_counter) : null}, 0),
      COALESCE(${total_spins !== undefined && total_spins !== null ? Number(total_spins) : null}, 0),
      COALESCE(${total_exports !== undefined && total_exports !== null ? Number(total_exports) : null}, 0),
      COALESCE(${settingsJsonStr}::jsonb, '{}'::jsonb),
      CURRENT_TIMESTAMP
    )
    ON CONFLICT (user_id) DO UPDATE SET
      user_name = CASE WHEN ${user_name !== undefined && user_name !== null} THEN ${String(user_name)} ELSE user_resources.user_name END,
      gems = CASE WHEN ${gems !== undefined && gems !== null} THEN ${Number(gems)} ELSE user_resources.gems END,
      pity_counter = CASE WHEN ${pity_counter !== undefined && pity_counter !== null} THEN ${Number(pity_counter)} ELSE user_resources.pity_counter END,
      total_spins = CASE WHEN ${total_spins !== undefined && total_spins !== null} THEN ${Number(total_spins)} ELSE user_resources.total_spins END,
      total_exports = CASE WHEN ${total_exports !== undefined && total_exports !== null} THEN ${Number(total_exports)} ELSE user_resources.total_exports END,
      settings_json = CASE
        WHEN ${settingsJsonStr !== null} THEN COALESCE(user_resources.settings_json, '{}'::jsonb) || COALESCE(${settingsJsonStr}::jsonb, '{}'::jsonb)
        ELSE COALESCE(user_resources.settings_json, '{}'::jsonb)
      END,
      updated_at = CURRENT_TIMESTAMP
    RETURNING user_id, user_name, gems, pity_counter, total_spins, total_exports, settings_json, created_at, updated_at;
  `;
  const rows = getRows(res);

  return {
    ...rows[0],
    settings_json: normalizeSettingsObj(rows[0] && rows[0].settings_json)
  };
}

export async function getUserCards(userId) {
  if (!userId) return [];

  if (!sql) {
    const list = [];
    fallbackStore.cards.forEach(c => {
      if (c.user_id === userId) list.push(c);
    });
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  await ensureTables();

  const result = await sql`
    SELECT card_id, user_id, target_name, target_role, rarity, era, ethnicity, religion, story_json, img_url, is_exported, created_at
    FROM user_cards
    WHERE user_id = ${userId}
    ORDER BY created_at DESC;
  `;

  return getRows(result);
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
  img_url
}) {
  // Generate a valid card_id if not provided or if provided one is not a valid integer-like string
  const providedCardId = card_id;
  const cardId = providedCardId && /^\d+$/.test(String(providedCardId)) ? String(providedCardId) : ('crd_' + (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).substring(2, 8))));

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

  // Ensure img_url column exists (migration-safe)
  try {
    await sql`ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS img_url TEXT;`;
  } catch (e) {
    // ignore if already exists or any other error
  }

  const jsonStr = typeof story_json === 'string' ? story_json : JSON.stringify(story_json || {});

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
        img_url = COALESCE(EXCLUDED.img_url, user_cards.img_url);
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
