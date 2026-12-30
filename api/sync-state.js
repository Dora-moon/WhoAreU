import { getUserResources, updateUserResources, getUserCards } from './_db.js';

function sanitizeApiUserId(raw) {
  if (raw == null) return '';
  const cleaned = String(raw).trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length < 1 || cleaned.length > 100) return '';
  return cleaned;
}

export default async function handler(req, res) {
  // CORS configuration
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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

      // 1. Get or initialize user_resources (defaults to 1600 gems, 0 pity, 0 spins, 0 exports)
      const resources = await getUserResources(userId, 1600);

      // 2. Get user_cards inventory
      const cards = await getUserCards(userId);

      return res.status(200).json({
        success: true,
        userId: resources.user_id,
        user_name: resources.user_name || '',
        gems: resources.gems,
        pity_counter: resources.pity_counter,
        pityCounter: resources.pity_counter,
        total_spins: resources.total_spins,
        totalSpins: resources.total_spins,
        total_exports: resources.total_exports,
        totalExports: resources.total_exports,
        cards: cards,
        inventory: cards
      });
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

      const user_name = body.user_name;
      const gems = body.gems;
      const pity_counter = body.pity_counter !== undefined ? body.pity_counter : body.pityCounter;
      const total_spins = body.total_spins !== undefined ? body.total_spins : body.totalSpins;
      const total_exports = body.total_exports !== undefined ? body.total_exports : body.totalExports;

      const updated = await updateUserResources(userId, {
        user_name,
        gems,
        pity_counter,
        total_spins,
        total_exports
      });

      return res.status(200).json({
        success: true,
        userId: updated.user_id,
        user_name: updated.user_name || '',
        gems: updated.gems,
        pity_counter: updated.pity_counter,
        pityCounter: updated.pity_counter,
        total_spins: updated.total_spins,
        totalSpins: updated.total_spins,
        total_exports: updated.total_exports,
        totalExports: updated.total_exports
      });
    }

    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  } catch (err) {
    console.error('[/api/sync-state] Error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
