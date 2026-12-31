/**
 * @file update-card-note.js
 * @description POST /api/update-card-note — Update a user's personal recipe note
 * and optional recipe_filters snapshot on their own saved card in `user_cards`.
 */

import { updateUserCardRecipeNote } from './_db.js';

function sanitizeApiUserId(raw) {
  if (raw == null) return '';
  const cleaned = String(raw).trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length < 1 || cleaned.length > 100) return '';
  return cleaned;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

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
    const cardId = String(body.cardId || body.card_id || '').trim();
    if (!userId || !cardId) {
      return res.status(400).json({ success: false, error: 'Missing or invalid userId or cardId' });
    }

    const recipeNote = body.recipe_note !== undefined
      ? body.recipe_note
      : (body.recipeNote !== undefined ? body.recipeNote : '');
    const recipeFilters = body.recipe_filters !== undefined
      ? body.recipe_filters
      : (body.recipeFilters !== undefined ? body.recipeFilters : undefined);

    const updated = await updateUserCardRecipeNote(userId, cardId, recipeNote, recipeFilters);
    if (!updated.success) {
      return res.status(404).json(updated);
    }

    return res.status(200).json({
      success: true,
      card_id: updated.card_id,
      cardId: updated.card_id,
      recipe_note: updated.recipe_note,
      recipe_filters: updated.recipe_filters
    });
  } catch (err) {
    console.error('[/api/update-card-note] Error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal server error' });
  }
}
