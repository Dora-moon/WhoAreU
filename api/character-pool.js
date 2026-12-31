/**
 * @file character-pool.js
 * @description GET & POST handler for the persistent Neon Character Pool
 * (`discovered_characters`). GET hydrates the Gacha roulette instantly from
 * rows that already carry a verified portrait; POST batch-upserts newly
 * discovered Wikipedia & Fandom characters so the pool continuously grows
 * across sessions. Falls back to `fallbackStore` when `DATABASE_URL` is absent.
 */

import { queryDiscoveredCharacters, upsertDiscoveredCharacters, seedFamousFiguresIfMissing } from './_db.js';

// Module-level guard so the famous-figures seed runs at most once per cold
// start and never blocks GET /api/character-pool.
let _seedPromise = null;
function triggerFamousSeedOnce() {
  if (_seedPromise) return;
  try {
    _seedPromise = Promise.resolve(seedFamousFiguresIfMissing()).catch(err => {
      console.warn('[/api/character-pool] seed skipped:', err && err.message ? err.message : err);
    });
  } catch (err) {
    console.warn('[/api/character-pool] seed sync error:', err && err.message ? err.message : err);
    _seedPromise = Promise.resolve();
  }
}

// --- Vercel-safe helpers ------------------------------------------------
// Vercel's serverless runtime sometimes delivers req.body as a raw JSON
// string (or undefined). Parse it defensively so we never hand Neon an
// unparseable value that crashes the function with FUNCTION_INVOCATION_FAILED.
function safeParseBody(body) {
  if (body == null) return {};
  if (typeof body === 'object') return body;
  if (typeof body === 'string') {
    const s = body.trim();
    if (!s) return {};
    try {
      const parsed = JSON.parse(s);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }
  return {};
}

// Column limits for discovered_characters. Truncate every string so Postgres
// never throws a "value too long" parameter binding error.
const COL_LIMITS = {
  char_key: 250, name: 250, en_title: 250, universe: 50, country: 100,
  gender: 50, ethnicity: 100, religion: 100, target_role: 250,
  bio_vi: 4000, bio_en: 4000, img_url: 2048, source_wiki: 120
};
function trunc(v, max) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'number' && !Number.isFinite(v)) return null;
  const s = String(v).trim();
  if (!s || s === 'undefined' || s === 'null' || s === 'NaN') return null;
  return s.length > max ? s.slice(0, max) : s;
}

function makeCharKey(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  const ascii = s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  if (ascii) return ascii.slice(0, COL_LIMITS.char_key);
  // Fallback for non-Latin scripts (e.g. Japanese/Chinese/Cyrillic)
  return s.replace(/\s+/g, '_').slice(0, COL_LIMITS.char_key);
}

// Sanitize a single discovered-character record into safe DB values.
// undefined / NaN -> null, eraYear -> valid integer or null, strings truncated.
function sanitizeChar(c) {
  if (!c || typeof c !== 'object') return null;

  const name = trunc(c.name || c.title || c.char_key, COL_LIMITS.name);
  if (!name) return null;

  const charKey = trunc(
    c.char_key || c.charKey || makeCharKey(name),
    COL_LIMITS.char_key
  );
  if (!charKey) return null;

  // era_year must be a valid integer or null — never a float, NaN, or string.
  let eraYear = null;
  const rawYear = c.eraYear ?? c.era_year ?? c.birth ?? null;
  if (rawYear !== null && rawYear !== undefined && rawYear !== '') {
    const n = Number(rawYear);
    if (Number.isFinite(n) && n >= -10000 && n <= 3000) eraYear = Math.trunc(n);
  }

  return {
    char_key: charKey,
    name,
    en_title: trunc(c.enTitle || c.en_title || c.wikiTitle || c.title, COL_LIMITS.en_title),
    universe: trunc(c.universe, COL_LIMITS.universe) || 'historical',
    country: trunc(c.country || c.countryId, COL_LIMITS.country) || 'any',
    gender: trunc(c.gender, COL_LIMITS.gender) || 'any',
    ethnicity: trunc(c.ethnicity, COL_LIMITS.ethnicity) || 'any',
    religion: trunc(c.religion, COL_LIMITS.religion) || 'any',
    era_year: eraYear,
    target_role: trunc(c.targetRole || c.target_role || null, COL_LIMITS.target_role),
    bio_vi: trunc(c.bioVi || c.bio_vi || c.summaryVi || c.summary || null, COL_LIMITS.bio_vi),
    bio_en: trunc(c.bioEn || c.bio_en || c.summaryEn || c.summary || null, COL_LIMITS.bio_en),
    img_url: trunc(c.imgUrl || c.img_url || c.img || c.imageUrl || null, COL_LIMITS.img_url),
    source_wiki: trunc(c.source || c.source_wiki || c.sourceWiki, COL_LIMITS.source_wiki) || 'wiki'
  };
}

// Filter out titles that are never characters — categories, lists, templates,
// portals, disambiguation stubs, media files, etc. Same spirit as
// WikipediaModel.validateEntity but runs server-side before the upsert.
function isPersonTitle(name) {
  if (!name) return false;
  const title = String(name).trim();
  if (!title) return false;

  const NON_PERSON_TITLE_PREFIXES = [
    /^category:/i,
    /^thể loại:/i,
    /^list of\b/i,
    /^lists of\b/i,
    /^danh sách\b/i,
    /^template:/i,
    /^bản mẫu:/i,
    /^portal:/i,
    /^cổng thông tin:/i,
    /^help:/i,
    /^file:/i,
    /^media wiki:/i,
    /^wikipedia:/i,
    /^special:/i,
    /^trang hướng dẫn:/i,
    /^thảo luận:/i,
    /^tập tin:/i,
    /^trợ giúp:/i,
    /^mô-đun:/i
  ];
  for (const rx of NON_PERSON_TITLE_PREFIXES) {
    if (rx.test(title)) return false;
  }

  const NON_PERSON_PATTERNS = [
    /olympic/i, /thế vận hội/i, /chiến tranh/i, /\bwar\b/i, /\bwars\b/i,
    /đế quốc/i, /\bempire\b/i, /giải vô địch/i, /championship/i, /tournament/i,
    /\bworld cup\b/i, /sự kiện/i, /\bevent\b/i, /\bevents\b/i, /thế kỷ/i,
    /\bcentury\b/i, /thành phố/i, /\bcity\b/i, /quốc gia/i, /\bcountry\b/i,
    /\bnation\b/i, /tổ chức/i, /organization/i, /organisation/i, /trận\s+/i,
    /\bbattle of\b/i, /danh sách/i, /\blist of\b/i, /hiệp ước/i, /\btreaty\b/i,
    /sân vận động/i, /\bstadium\b/i, /tập đoàn/i, /công ty/i, /đảng phái/i,
    /phong trào/i, /hiệp hội/i, /địa danh/i, /sách\b/i, /album\b/i,
    /bài hát\b/i, /phim\b/i, /trò chơi\b/i
  ];
  for (const pat of NON_PERSON_PATTERNS) {
    if (pat.test(title)) return false;
  }

  return true;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // The ENTIRE handler body is wrapped so Vercel NEVER crashes with
  // FUNCTION_INVOCATION_FAILED. Any unexpected error is swallowed and the
  // client still receives a 200 with fallback: true.
  try {
    if (req.method === 'GET') {
      triggerFamousSeedOnce();
      const q = req.query || {};
      const universe = q.universe || undefined;
      const country = q.country || undefined;
      const gender = q.gender || undefined;
      const limit = Number(q.limit) || 120;
      // excludeKeys: comma-separated char_key list (up to 100) so the pool
      // never re-serves characters the client already pulled this session.
      const excludeKeys = String(q.excludeKeys || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 100);

      const rows = await queryDiscoveredCharacters({ universe, country, gender, limit, excludeKeys });
      return res.status(200).json({
        success: true,
        count: rows.length,
        characters: rows
      });
    }

    if (req.method === 'POST') {
      // Defensive body parsing: Vercel may hand us a raw JSON string, an
      // object, or undefined. Never let an unparseable body reach Neon.
      const body = safeParseBody(req.body);
      const characters = Array.isArray(body.characters) ? body.characters : [];
      const sanitized = characters
        .map(sanitizeChar)
        .filter(c => c && isPersonTitle(c.name));
      const resData = await upsertDiscoveredCharacters(sanitized);
      return res.status(200).json({
        success: true,
        inserted: resData.inserted ?? 0,
        updated: resData.updated ?? 0,
        total: resData.total ?? 0,
        upserted: resData.upserted ?? ((resData.inserted ?? 0) + (resData.updated ?? 0)),
        accepted: sanitized.length,
        errors: resData.errors || []
      });
    }

    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  } catch (err) {
    // Swallow the error — return 200 so the client's pool merge never breaks
    // and Vercel never surfaces FUNCTION_INVOCATION_FAILED.
    console.error('[/api/character-pool] Error:', err);
    return res.status(200).json({
      success: true,
      upserted: 0,
      fallback: true,
      warn: err.message || 'Internal server error'
    });
  }
}