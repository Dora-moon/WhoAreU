/**
 * @file ScoringEngine.js
 * @description Modular 3-Stage Scoring Engine for candidate matching.
 * Stage 1: Hard Constraints (Country, Gender, Ethnicity, Era, Religion)
 * Stage 2: Weighted Similarity with HOBBY_SEMANTIC_MAP
 * Stage 3: Cutoff & Rarity tier mapping
 */

import { HOBBY_SEMANTIC_MAP, hobbyKeywordsFor } from './UserProfileModel.js';

/**
 * Semantic map for hobby/trait keyword expansion (VI & EN).
 * Each key maps to an array of lowercase keyword tokens.
 * Used by Stage 2 weighted similarity for hobby & customTrait matching.
 */
export const HOBBY_SEMANTIC_MAP_EXPORT = HOBBY_SEMANTIC_MAP;

/**
 * Compute normalized fameScore (0..100) from available character metadata:
 * Wikipedia langlinks count, extract/summary length, portrait presence,
 * Jikan popularity/favorites rank, and iconic historical/limit status.
 */
export function computeFameScore(candidate = {}) {
  if (!candidate || typeof candidate !== 'object') return 25;
  if (candidate.isSecretRecipe || candidate.isLimitCard) return 100;

  let score = 18;

  // 1. Portrait presence (+18)
  if (candidate.customImage || candidate.img) score += 18;

  // 2. Wikipedia langlinks count (up to +32)
  const ll = Number(candidate.langlinksCount ?? candidate.langlinks_count ?? 0);
  if (Number.isFinite(ll) && ll > 0) {
    score += Math.min(32, Math.round(Math.log2(ll + 1) * 5.8));
  }

  // 3. Extract / summary richness (up to +18)
  const summary = String(candidate.summaryEn || candidate.summary || candidate.desc || '');
  if (summary.length >= 400) score += 18;
  else if (summary.length >= 220) score += 12;
  else if (summary.length >= 100) score += 6;

  // 4. Jikan / MyAnimeList popularity rank or favorites (up to +20)
  const fav = Number(candidate.favorites ?? candidate.jikanFavorites ?? 0);
  const rank = Number(candidate.jikanRank ?? candidate.popularityRank ?? 0);
  if (Number.isFinite(fav) && fav > 0) {
    score += Math.min(20, Math.round(Math.log10(fav + 1) * 4.5));
  } else if (Number.isFinite(rank) && rank > 0) {
    score += Math.max(2, Math.min(20, Math.round(22 - rank / 100)));
  }

  // 5. Iconic curated offline pool bonus (+14)
  if (candidate.source === 'offline') score += 14;

  // 6. Notable historical keywords boost (up to +6)
  const text = `${candidate.targetRole || ''} ${candidate.desc || ''}`.toLowerCase();
  if (/nobel|emperor|queen|king|president|founder|inventor|genius|legend|god|hoàng đế|vua|nữ hoàng|nhà bác học|huyền thoại/.test(text)) {
    score += 6;
  }

  return Math.max(0, Math.min(100, Math.round(score)));
}

/**
 * Combine filter matchScore (0..100) and character fameScore (0..100)
 * so truly famous, high-match characters rank higher in rarity & sampling.
 */
export function combineMatchAndFame(matchScore, fameScore) {
  const m = Math.max(0, Math.min(100, Number(matchScore) || 0));
  const f = Math.max(0, Math.min(100, Number(fameScore) || 0));
  return Math.round(m * 0.72 + f * 0.28);
}

/**
 * Evaluates a candidate against user inputs using the 3-stage engine.
 *
 * @param {Object} candidate - Parsed candidate card with metadata (countryId, gender, ethnicity, religion, birth, death, text, summary, etc.)
 * @param {Object} userInputs - Filter inputs from UserProfileModel.getInputs()
 * @returns {Object} { pass: boolean, score: number (0-100), matchedCriteria: Object, hobbyMatch: number }
 */
export function evaluateCandidateMatch(candidate, userInputs) {
  // ---------- STAGE 1: HARD CONSTRAINTS ----------
  // Immediately reject if metadata explicitly contradicts active filters (not 'any')
  const candCountryRaw = candidate.countryId || candidate.country || '';
  const candCountryNorm = String(candCountryRaw).trim().toLowerCase();
  const filterCountryRaw = userInputs.country || '';
  const filterCountryNorm = String(filterCountryRaw).trim().toLowerCase();
  const candBirth = candidate.birth != null
    ? candidate.birth
    : (candidate.era_year != null ? candidate.era_year : (candidate.eraYear != null ? candidate.eraYear : null));
  const candidateForEra = candBirth !== candidate.birth ? { ...candidate, birth: candBirth } : candidate;

  // Country constraint
  if (filterCountryNorm && filterCountryNorm !== 'any') {
    if (candCountryNorm && candCountryNorm !== 'any' && !countriesMatch(candCountryNorm, filterCountryNorm)) {
      // Check if text contains the target country as alternative match
      const cItem = String(candidate.text || candidate.bio_en || candidate.bio_vi || candidate.summary || '').toLowerCase();
      const countryKeywords = getCountryKeywords(filterCountryRaw);
      if (!countryKeywords.some(kw => cItem.includes(kw.toLowerCase()))) {
        return { pass: false, score: 0, reason: 'country mismatch', isCountryMismatch: true };
      }
    }
  }

  // Gender constraint
  const filterGender = userInputs.tgender || userInputs.gender || 'any';
  if (filterGender && filterGender !== 'any') {
    if (candidate.gender && String(candidate.gender).toLowerCase() !== String(filterGender).toLowerCase()) {
      return { pass: false, score: 0, reason: 'gender mismatch' };
    }
  }

  // Ethnicity constraint
  if (userInputs.ethnicity && userInputs.ethnicity !== 'any' && userInputs.ethnicity !== 'custom') {
    if (candidate.ethnicity && candidate.ethnicity !== userInputs.ethnicity) {
      // Check regex match in text
      const ethRegex = getEthnicityRegex(userInputs.ethnicity);
      if (ethRegex && !ethRegex.test(candidate.text || '')) {
        return { pass: false, score: 0, reason: 'ethnicity mismatch' };
      }
    }
  }

  // Religion constraint
  if (userInputs.religion && userInputs.religion !== 'any') {
    if (candidate.religion && candidate.religion !== userInputs.religion) {
      const relRegex = getReligionRegex(userInputs.religion);
      if (relRegex && !relRegex.test(candidate.text || '')) {
        return { pass: false, score: 0, reason: 'religion mismatch' };
      }
    }
  }

  // Era constraint (1900-2026)
  const minYear = Number(userInputs.selectedMinYear || userInputs.eraYear || userInputs.year || userInputs.era || 1900);
  if (minYear > 500 && candBirth != null) {
    if (!isFigureInTimeframe(candidateForEra, minYear, 2026)) {
      return { pass: false, score: 0, reason: 'era mismatch' };
    }
  }

  // ---------- STAGE 2: WEIGHTED SIMILARITY ----------
  // Weights summing to 100
  const WT = {
    country: 25,
    ethnicity: 20,
    gender: 20,
    era: 15,
    religion: 15,
    hobby: 25  // includes customTrait
  };

  const scores = {};
  let totalWeighted = 0;

  // Country match
  if (!filterCountryNorm || filterCountryNorm === 'any' || candidate.universe === 'fictional') {
    scores.country = 0.85;
  } else if (candCountryNorm && countriesMatch(candCountryNorm, filterCountryNorm)) {
    scores.country = 1.0;
  } else {
    const cItem = String(candidate.text || candidate.bio_en || candidate.bio_vi || candidate.summary || '').toLowerCase();
    const countryKeywords = getCountryKeywords(filterCountryRaw);
    scores.country = countryKeywords.some(kw => cItem.includes(kw.toLowerCase())) ? 0.9 : 0.15;
  }

  // Ethnicity match
  if (!userInputs.ethnicity || userInputs.ethnicity === 'any' || candidate.universe === 'fictional') {
    scores.ethnicity = 0.85;
  } else if (userInputs.ethnicity === 'custom' && userInputs.ethnicityCustom) {
    scores.ethnicity = (candidate.text || '').toLowerCase().includes(userInputs.ethnicityCustom.toLowerCase()) ? 1.0 : 0.2;
  } else if (candidate.ethnicity === userInputs.ethnicity) {
    scores.ethnicity = 1.0;
  } else {
    const ethRegex = getEthnicityRegex(userInputs.ethnicity);
    scores.ethnicity = (ethRegex && ethRegex.test(candidate.text || '')) ? 0.9 : 0.15;
  }

  // Gender match
  if (!filterGender || filterGender === 'any') {
    scores.gender = 0.7;
  } else if (candidate.gender) {
    scores.gender = String(candidate.gender).toLowerCase() === String(filterGender).toLowerCase() ? 1.0 : 0.05;
  } else {
    scores.gender = 0.4;
  }

  // Era match
  if (candidate.universe === 'fictional' || minYear <= 500) {
    scores.era = 1.0;
  } else if (candBirth != null && candBirth >= minYear && candBirth <= 2026) {
    scores.era = 1.0;
  } else if (candidate.death != null && candidate.death >= minYear && (candBirth == null || candBirth <= 2026)) {
    scores.era = 0.95;
  } else if (isFigureInTimeframe(candidateForEra, minYear, 2026)) {
    scores.era = 0.9;
  } else if (candBirth != null) {
    const dist = candBirth < minYear ? minYear - candBirth : candBirth - 2026;
    scores.era = Math.min(1, Math.max(0.05, 1 - dist / 60));
  } else {
    scores.era = 0.4;
  }

  // Religion match
  if (!userInputs.religion || userInputs.religion === 'any' || candidate.universe === 'fictional') {
    scores.religion = 0.85;
  } else if (candidate.religion === userInputs.religion) {
    scores.religion = 1.0;
  } else {
    const relRegex = getReligionRegex(userInputs.religion);
    scores.religion = (relRegex && relRegex.test(candidate.text || '')) ? 0.9 : 0.15;
  }

  // Hobby & customTrait match (using HOBBY_SEMANTIC_MAP)
  const hobbyInput = (userInputs.hobbies || '') + ' ' + (userInputs.trait || '');
  const hobbyKeywords = hobbyKeywordsFor(userInputs.hobbies, userInputs.trait);

  if (hobbyKeywords.length === 0) {
    scores.hobby = 0.15;
  } else {
    const text = (candidate.text || '').toLowerCase();
    let hits = 0;
    for (const kw of hobbyKeywords) {
      if (text.includes(kw.toLowerCase())) hits++;
    }
    scores.hobby = Math.min(1, 0.15 + hits * 0.35);
  }

  // Compute weighted total
  for (const key of Object.keys(WT)) {
    totalWeighted += (scores[key] || 0) * WT[key];
  }

  const rawScore = Math.min(100, Math.round(totalWeighted));

  // Apply universe multiplier
  const targetUniverse = userInputs.universe || 'historical';
  const cardUniverse = candidate.universe || 'historical';
  let universeMultiplier = 1.0;
  if (targetUniverse === 'multiverse') {
    universeMultiplier = 1.0;
  } else if (targetUniverse !== cardUniverse) {
    universeMultiplier = 0.35;
  }

  const finalScore = Math.min(100, Math.round(rawScore * universeMultiplier));

  // ---------- STAGE 3: CUTOFF & RARITY ----------
  // Count active filters (not 'any')
  let activeFilters = 0;
  if (userInputs.country && userInputs.country !== 'any') activeFilters++;
  if (userInputs.ethnicity && userInputs.ethnicity !== 'any' && userInputs.ethnicity !== 'custom') activeFilters++;
  if (userInputs.religion && userInputs.religion !== 'any') activeFilters++;
  if (userInputs.tgender && userInputs.tgender !== 'any') activeFilters++;
  if (minYear > 500) activeFilters++; // era filter active

  // Apply cutoff
  let cutoff = 30; // fallback
  if (activeFilters >= 2) {
    cutoff = 45;
  }

  if (finalScore < cutoff) {
    // If fewer than 10 candidates would survive, relax to 30%
    // (handled by caller based on pool size)
    return {
      pass: false,
      score: finalScore,
      matchedCriteria: scores,
      hobbyMatch: scores.hobby,
      cutoff,
      activeFilters,
      reason: 'below cutoff'
    };
  }

  // Map combined (matchScore + fameScore) to rarity tier.
  // Tighter thresholds keep Rare scarce and meaningfully tied to fame + fit.
  const fameScore = computeFameScore(candidate);
  const combinedScore = combineMatchAndFame(finalScore, fameScore);
  let rarity;
  if (candidate.isSecretRecipe || candidate.isLimitCard) rarity = 'myth';
  else if (combinedScore >= 86 && fameScore >= 50) rarity = 'rare';
  else if (combinedScore >= 64) rarity = 'mid';
  else if (finalScore >= 45) rarity = 'common';
  else rarity = null;

  return {
    pass: true,
    score: finalScore,
    fameScore,
    combinedScore,
    tier: rarity,
    matchedCriteria: scores,
    hobbyMatch: scores.hobby,
    cutoff,
    activeFilters
  };
}

/**
 * Helper: Get country search keywords from UserProfileModel constants
 * (Import would cause circular dependency, so we inline the logic)
 */
function getCountryKeywords(countryId) {
  const countryMap = {
    'VN': ['vietnam', 'vietnamese', 'việt nam'],
    'AT': ['austria', 'austrian', 'áo'],
    'US': ['american', 'united states', 'usa', 'hoa kỳ', 'hòa kỳ'],
    'CN': ['chinese', 'china', 'trung quốc'],
    'JP': ['japanese', 'japan', 'nhật bản'],
    'KR': ['korean', 'korea', 'south korea', 'hàn quốc'],
    'FR': ['french', 'france', 'pháp'],
    'DE': ['german', 'germany', 'đức'],
    'GB': ['british', 'uk', 'united kingdom', 'england', 'anh'],
    'RU': ['russian', 'russia', 'soviet', 'nga'],
    'IN': ['indian', 'india', 'ấn độ'],
    'IT': ['italian', 'italy', 'ý'],
    'ES': ['spanish', 'spain', 'tây ban nha'],
    'EG': ['egypt', 'egyptian', 'ai cập'],
    'MN': ['mongolia', 'mongolian', 'mông cổ'],
    'RS': ['serbia', 'serbian', 'serbia'],
    'BR': ['brazilian', 'brazil'],
    'MX': ['mexican', 'mexico'],
    'AR': ['argentine', 'argentina'],
    'CA': ['canadian', 'canada'],
    'AU': ['australian', 'australia', 'úc']
  };
  const key = String(countryId || '').trim();
  const upper = key.toUpperCase();
  if (countryMap[upper]) return countryMap[upper];
  const lower = key.toLowerCase();
  for (const kws of Object.values(countryMap)) {
    if (kws.includes(lower)) return kws;
  }
  return [lower];
}

function countriesMatch(candCountry, filterCountry) {
  const c = String(candCountry || '').trim().toLowerCase();
  const f = String(filterCountry || '').trim().toLowerCase();
  if (!c || !f) return false;
  if (c === f) return true;
  const fKws = getCountryKeywords(filterCountry).filter(Boolean);
  const cKws = getCountryKeywords(candCountry).filter(Boolean);
  return fKws.includes(c) || cKws.includes(f);
}

/**
 * Helper: Get ethnicity regex from ETHNICITIES constant
 */
function getEthnicityRegex(ethnicityId) {
  const ethnicityPatterns = {
    'jewish': /jewish|jew|judaism|hebrew|do thái/i,
    'austrian': /austrian|austria|áo/i,
    'german': /german|germanic|germany|đức/i,
    'han': /han|chinese|china|hán|trung quốc/i,
    'slavic': /slav|slavic|russian|polish|ukrainian|czech|slavơ|nga|ba lan/i,
    'anglo_saxon': /anglo-saxon|english|british|anh/i,
    'roman_italic': /roman|italic|italian|italy|la mã|ý/i
  };
  return ethnicityPatterns[ethnicityId];
}

/**
 * Helper: Get religion regex from RELIGIONS constant
 */
function getReligionRegex(religionId) {
  const religionPatterns = {
    'christianity': /christian|christianity|catholic|protestant|orthodox|công giáo|thiên chúa giáo|cơ đốc/i,
    'islam': /islam|muslim|sunni|shia|hồi giáo|đạo hồi/i,
    'buddhism': /buddhism|buddhist|phật giáo|đạo phật/i,
    'judaism': /judaism|jewish|do thái giáo/i,
    'atheist': /atheist|atheism|secular|philosophical|agnostic|vô thần|triết học/i,
    'polytheism': /polytheism|pagan|mythology|greek mythology|norse mythology|pantheon|đa thần|thần thoại/i
  };
  return religionPatterns[religionId];
}

/**
 * Timeframe check for historical figures
 */
function isFigureInTimeframe(card, minYear, maxYear) {
  if (!card) return false;
  if (card.universe === 'fictional') return true;

  const b = card.birth;
  const d = card.death;

  // 1. Born in range
  if (b != null && b >= minYear && b <= maxYear) return true;

  // 2. Died in range (active during range)
  if (d != null && d >= minYear && (b == null || b <= maxYear)) {
    if (b == null || (d - b <= 125)) return true;
  }

  // 3. Living contemporary
  if (d == null && b != null && b <= maxYear && (maxYear - b <= 115) && b >= minYear - 100) {
    return true;
  }

  // 4. Major events in text
  const textToScan = [
    card.summary, card.summaryEn, card.summaryVi,
    card.desc, card.descEn, card.descVi
  ].filter(Boolean).join(' ');

  const yearMatches = textToScan.match(/\b(1\d{3}|20[0-2]\d)\b/g);
  if (yearMatches) {
    for (const ym of yearMatches) {
      const yr = Number(ym);
      if (yr >= minYear && yr <= maxYear) return true;
    }
  }

  return false;
}

/**
 * Batch score multiple candidates efficiently
 */
export function scoreCandidatesBatch(candidates, userInputs) {
  const results = candidates.map(c => {
    const evalResult = evaluateCandidateMatch(c, userInputs);
    return {
      ...c,
      _eval: evalResult,
      score: evalResult.score,
      fameScore: evalResult.fameScore ?? computeFameScore(c),
      combinedScore: evalResult.combinedScore ?? evalResult.score,
      tier: evalResult.tier,
      matchedCriteria: evalResult.matchedCriteria,
      hobbyMatch: evalResult.hobbyMatch
    };
  });
  return results;
}

/**
 * Filter and sort candidates by score (highest first).
 * Smart Relaxation: if fewer than `minSurvivors` (default 25) unseen
 * characters pass strict filtering, backfill the remaining slots with the
 * highest partial-score unseen characters from the broader candidate/DB pool
 * instead of falling back to the small static OFFLINE pool.
 *
 * @param {Array} candidates - Primary candidate array
 * @param {Object} userInputs - Filter inputs
 * @param {number} [minSurvivors=25] - Minimum unseen candidates before smart backfill
 * @param {Object} [options={}] - Optional { excludeKeys: Set|Array, backfillPool: Array }
 */
export function filterAndRankCandidates(candidates, userInputs, minSurvivors = 25, options = {}) {
  const safeInputs = (userInputs && typeof userInputs === 'object') ? userInputs : {};
  const excludeSet = new Set();
  if (options && options.excludeKeys) {
    for (const k of options.excludeKeys) {
      if (k != null) excludeSet.add(String(k));
    }
  }

  const getKey = c => (c && typeof c === 'object') ? (c.char_key ?? c.pageid ?? c.title ?? c.name) : null;
  const isUnseen = c => {
    const k = getKey(c);
    if (k == null || k === '') return false;
    return !excludeSet.has(String(k));
  };

  const primaryList = Array.isArray(candidates) ? candidates.filter(c => c && typeof c === 'object') : [];
  const scored = scoreCandidatesBatch(primaryList, safeInputs);
  const passing = scored
    .filter(c => c && c._eval?.pass && c._eval.score >= 30 && isUnseen(c))
    .sort((a, b) => (b._eval?.score || 0) - (a._eval?.score || 0));

  if (passing.length >= minSurvivors) {
    return passing;
  }

  // Smart relaxation backfill from remaining primary pool + optional broader DB pool.
  const usedKeys = new Set(passing.map(c => String(getKey(c))));
  const result = [...passing];

  const backfillCandidates = [];
  for (const c of scored) {
    const k = getKey(c);
    if (k != null && k !== '' && !usedKeys.has(String(k)) && isUnseen(c)) {
      backfillCandidates.push(c);
    }
  }

  if (options && Array.isArray(options.backfillPool) && options.backfillPool.length) {
    const extraClean = options.backfillPool.filter(c => c && typeof c === 'object');
    const extraScored = scoreCandidatesBatch(extraClean, safeInputs);
    for (const c of extraScored) {
      const k = getKey(c);
      if (k != null && k !== '' && !usedKeys.has(String(k)) && isUnseen(c)) {
        backfillCandidates.push(c);
      }
    }
  }

  // Sort backfill by partial match score (even below strict cutoff) descending.
  backfillCandidates.sort((a, b) => (b._eval?.score || b.score || 0) - (a._eval?.score || a.score || 0));

  for (const c of backfillCandidates) {
    if (result.length >= minSurvivors) break;
    const rawKey = getKey(c);
    if (rawKey == null || rawKey === '') continue;
    const k = String(rawKey);
    if (usedKeys.has(k)) continue;
    usedKeys.add(k);
    if (c._eval && c._eval.isCountryMismatch) {
      const cappedScore = Math.min(40, Math.max(0, Number(c._eval.score || c.score) || 35));
      result.push({
        ...c,
        score: cappedScore,
        isCrossCountryBackfill: true,
        matchLabel: 'Khác quốc gia (gợi ý mở rộng)',
        _eval: {
          ...c._eval,
          score: cappedScore,
          isCrossCountryBackfill: true,
          matchLabel: 'Khác quốc gia (gợi ý mở rộng)'
        }
      });
    } else {
      result.push(c);
    }
  }

  return result.sort((a, b) => (b._eval?.score || 0) - (a._eval?.score || 0));
}

/**
 * Canonical candidate key used for owned/anti-duplicate lookup.
 */
export function getCandidateSelectionKey(candidate) {
  if (!candidate || typeof candidate !== 'object') return '';
  if (candidate.char_key) return String(candidate.char_key).toLowerCase().trim();
  if (candidate.pageid != null) return String(candidate.pageid).toLowerCase().trim();
  if (candidate.id != null) return String(candidate.id).toLowerCase().trim();
  return String(candidate.name || candidate.title || '').toLowerCase().trim();
}

/**
 * Purposeful Squared-Match + Anti-Duplicate Candidate Weighting:
 *   matchWeight = Math.pow(Math.max(10, candidate.score || 50), 2)
 *   dupPenalty  = isOwned ? Math.max(0.25, 1 - antiDupReduction) : 1.0
 *   finalWeight = matchWeight * dupPenalty
 */
export function computeCandidateSelectionWeight(candidate, { ownedKeys = null, antiDupReduction = 0 } = {}) {
  const score = Math.max(10, Number(candidate?.score) || 50);
  const matchWeight = Math.pow(score, 2);

  let isOwned = false;
  if (ownedKeys && ownedKeys.size > 0 && candidate) {
    const k = getCandidateSelectionKey(candidate);
    const nameKey = String(candidate.name || candidate.title || '').toLowerCase().trim();
    if ((k && ownedKeys.has(k)) || (nameKey && ownedKeys.has(nameKey))) {
      isOwned = true;
    }
  }

  const reduction = Math.max(0, Math.min(0.75, Number(antiDupReduction) || 0));
  const dupPenalty = isOwned ? Math.max(0.25, 1 - reduction) : 1.0;
  const finalWeight = matchWeight * dupPenalty;

  return {
    score,
    matchWeight,
    isOwned,
    dupPenalty,
    finalWeight
  };
}