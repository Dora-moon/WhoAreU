/**
 * @file exchange-upgrade-tickets.js
 * @description Atomic Card-to-Upgrade-Ticket exchange endpoint (Option B).
 *   Recipes:
 *     - 'rare_10_to_1':     10 RARE      -> +1 Upgrade Ticket
 *     - 'epic_5_to_1':       5 EPIC      -> +1 Upgrade Ticket
 *     - 'legendary_1_to_2':  1 LEGENDARY -> +2 Upgrade Tickets
 *     - 'myth_1_to_10':      1 MYTHIC    -> +10 Upgrade Tickets
 * Executes strictly inside a single Postgres transaction via
 * `exchangeCardsForUpgradeTickets` in `api/_db.js` with idempotency locking.
 */

import { exchangeCardsForUpgradeTickets } from './_db.js';

function sanitizeApiUserId(raw) {
  if (raw == null) return '';
  const cleaned = String(raw).trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length < 1 || cleaned.length > 100) return '';
  return cleaned;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Idempotency-Key');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: `Method ${req.method} Not Allowed` });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = body ? JSON.parse(body) : {};
      } catch (e) {
        return res.status(400).json({ success: false, error: 'Invalid JSON body' });
      }
    }
    body = body || {};

    const userId = sanitizeApiUserId(body.userId || body.user_id);
    if (!userId) {
      return res.status(400).json({ success: false, error: 'Missing or invalid userId' });
    }

    const recipeId = body.recipeId || body.recipe_id || body.recipe;
    const cardIds = body.cardIds || body.card_ids || [];
    const idempotencyKey = body.idempotencyKey || body.idempotency_key || (req.headers && req.headers['idempotency-key']) || null;

    const result = await exchangeCardsForUpgradeTickets({
      userId,
      recipeId,
      cardIds,
      idempotencyKey
    });

    const status = result.status || (result.success ? 200 : 400);
    return res.status(status).json(result);
  } catch (err) {
    console.error('[/api/exchange-upgrade-tickets] Error:', err);
    return res.status(500).json({
      success: false,
      error: err && err.message ? err.message : 'Internal server error'
    });
  }
}
