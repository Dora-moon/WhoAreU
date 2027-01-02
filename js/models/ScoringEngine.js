/**
 * @file ScoringEngine.js
 * @description Modular 3-Stage Scoring Engine for candidate matching (Master Upgrade v2.1).
 * Stage 1: Hard Constraints (Universe, Country, Gender, Ethnicity, Religion, Era, SkinTone)
 * Stage 2: Pure Filter Alignment (`matchScore` 0–100) using exact metadata rules:
 *          verified -> 1.0, unknown -> 0.5, mismatch -> hard reject (pass: false).
 *          Supports 6 Detail Mode sliders ONLY (NO fame slider):
 *          country, gender, era, hobby, ethnicity, religion.
 * Stage 3: Separate `fameFactor` (0–1, neutral fallback 0.35) and
 *          `finalRankScore` = Math.min(100, matchScore * 0.88 + (fameFactor * 100) * 0.12).
 */

import { HOBBY_SEMANTIC_MAP, hobbyKeywordsFor } from './UserProfileModel.js';
import { DEFAULT_DETAIL_WEIGHTS, DETAIL_WEIGHT_KEYS } from './GachaUpgradeModel.js';

export const HOBBY_SEMANTIC_MAP_EXPORT = HOBBY_SEMANTIC_MAP;
export const NEUTRAL_FAME_FACTOR = 0.35;

/**
 * Compute normalized hidden `fameFactor` in [0, 1].
 * Sources:
 *  - Wikidata `sitelinks` / `wikibase:sitelinks`
 *  - Jikan `favorites`
 *  - Neutral fallback: 0.35
 */
export function computeFameFactor(candidate = {}) {
  if (!candidate || typeof candidate !== 'object') return NEUTRAL_FAME_FACTOR;

  const sitelinks = Number(candidate.sitelinks ?? candidate['wikibase:sitelinks'] ?? candidate.langlinksCount ?? candidate.langlinks_count);
  if (Number.isFinite(sitelinks) && sitelinks > 0) {
    // Log scale: 1 sitelink ~0.12, 15 ~0.48, 50 ~0.68, 150+ ~0.88–1.0
    return Math.max(0, Math.min(1, Number((Math.log10(sitelinks + 1) / 2.35).toFixed(4))));
  }

  const fav = Number(candidate.favorites ?? candidate.jikanFavorites);
  if (Number.isFinite(fav) && fav > 0) {
    // Log scale: 100 fav ~0.40, 1,000 ~0.60, 10,000 ~0.80, 100,000+ ~1.0
    return Math.max(0, Math.min(1, Number((Math.log10(fav + 1) / 5.0).toFixed(4))));
  }

  return NEUTRAL_FAME_FACTOR;
}

/**
 * Compute legacy 0..100 fameScore for backward compatibility with older views.
 */
export function computeFameScore(candidate = {}) {
  if (!candidate || typeof candidate !== 'object') return Math.round(NEUTRAL_FAME_FACTOR * 100);
  if (candidate.isSecretRecipe || candidate.isLimitCard) return 100;
  return Math.max(0, Math.min(100, Math.round(computeFameFactor(candidate) * 100)));
}

/**
 * Internal ranking score combining pure `matchScore` (88%) and hidden `fameFactor` (12%).
 */
export function computeFinalRankScore(matchScore, fameFactor = NEUTRAL_FAME_FACTOR) {
  const m = Math.max(0, Math.min(100, Number(matchScore) || 0));
  const f = Math.max(0, Math.min(1, Number.isFinite(Number(fameFactor)) ? Number(fameFactor) : NEUTRAL_FAME_FACTOR));
  return Math.min(100, Number((m * 0.88 + (f * 100) * 0.12).toFixed(2)));
}

export function combineMatchAndFame(matchScore, fameScore) {
  const f = (Number(fameScore) || 0) / 100;
  return Math.round(computeFinalRankScore(matchScore, f));
}

/**
 * Derive era metadata without ever fabricating a fictional character's birth year
 * from a work's release date.
 */
export function getCandidateEraMetadata(candidate = {}) {
  const isFictional = candidate.eraType === 'fictional' || candidate.universe === 'fictional';
  const rawBirth = candidate.birth != null
    ? candidate.birth
    : (candidate.era_year != null ? candidate.era_year : (candidate.eraYear != null ? candidate.eraYear : null));

  // Explicit guard: fictional character birth years must never be fabricated from work release year.
  if (isFictional) {
    const releaseYear = candidate.releaseYear ?? candidate.workReleaseYear ?? null;
    const verifiedBirth = candidate.eraConfidence === 'verified' && candidate.eraType === 'real' && rawBirth != null && Number.isFinite(Number(rawBirth)) && Number(rawBirth) !== Number(releaseYear);
    if (verifiedBirth) {
      return { year: Number(rawBirth), eraType: 'fictional', eraConfidence: 'verified' };
    }
    return { year: null, eraType: 'fictional', eraConfidence: 'unknown' };
  }

  if (rawBirth != null && rawBirth !== '' && Number.isFinite(Number(rawBirth))) {
    return {
      year: Math.trunc(Number(rawBirth)),
      eraType: 'real',
      eraConfidence: candidate.eraConfidence === 'unknown' ? 'unknown' : 'verified'
    };
  }
  return { year: null, eraType: 'real', eraConfidence: 'unknown' };
}

/**
 * Normalize Detail Mode weights (6 sliders ONLY, NO fame slider).
 */
export function normalizeDetailWeights(rawWeights = null) {
  const src = (rawWeights && typeof rawWeights === 'object') ? rawWeights : DEFAULT_DETAIL_WEIGHTS;
  const out = {};
  for (const key of DETAIL_WEIGHT_KEYS) {
    const n = Number(src[key]);
    out[key] = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : DEFAULT_DETAIL_WEIGHTS[key];
  }
  return out;
}

/**
 * Compute live percentage breakdown for Detail Mode UI (sums to 100% over active filters).
 */
export function getNormalizedDetailPercentages(weights, activeFilters = DETAIL_WEIGHT_KEYS) {
  const w = normalizeDetailWeights(weights);
  const active = activeFilters.filter(f => DETAIL_WEIGHT_KEYS.includes(f));
  if (active.length === 0) {
    return Object.fromEntries(DETAIL_WEIGHT_KEYS.map(k => [k, 0]));
  }
  const total = active.reduce((sum, f) => sum + (w[f] || 0), 0);
  const out = Object.fromEntries(DETAIL_WEIGHT_KEYS.map(k => [k, 0]));
  if (total === 0) {
    const eq = +(100 / active.length).toFixed(1);
    active.forEach(f => { out[f] = eq; });
    return out;
  }
  active.forEach(f => {
    out[f] = +(((w[f] || 0) / total) * 100).toFixed(1);
  });
  return out;
}

/**
 * Evaluates a candidate against user inputs using the Master Upgrade v2.1 3-stage engine.
 *
 * Returns:
 *   {
 *     pass: boolean,
 *     matchScore: number (0–100, pure filter alignment),
 *     score: number (alias of matchScore for UI compatibility),
 *     fameFactor: number (0–1, hidden popularity),
 *     fameScore: number (0–100, alias),
 *     finalRankScore: number (0–100, matchScore * 0.88 + fameFactor * 100 * 0.12),
 *     tier: 'myth' | 'rare' | 'mid' | 'common' | null,
 *     matchedCriteria: Object,
 *     activeFilters: string[],
 *     eraType: 'real' | 'fictional',
 *     eraConfidence: 'verified' | 'unknown',
 *     reason?: string
 *   }
 */
export function evaluateCandidateMatch(candidate, userInputs = {}, options = {}) {
  if (!candidate || typeof candidate !== 'object') {
    return {
      pass: false,
      matchScore: 0,
      score: 0,
      fameFactor: NEUTRAL_FAME_FACTOR,
      fameScore: Math.round(NEUTRAL_FAME_FACTOR * 100),
      finalRankScore: 0,
      tier: null,
      reason: 'invalid candidate'
    };
  }

  const inputs = (userInputs && typeof userInputs === 'object') ? userInputs : {};
  const fameFactor = computeFameFactor(candidate);
  const fameScore = Math.round(fameFactor * 100);
  const eraMeta = getCandidateEraMetadata(candidate);

  // ---------- STAGE 1: HARD CONSTRAINTS ----------
  // Universe is a Stage 1 hard constraint (separate from the 6 Detail Mode sliders).
  const targetUniverse = String(inputs.universe || 'historical').trim().toLowerCase();
  const cardUniverse = String(candidate.universe || 'historical').trim().toLowerCase();
  if (targetUniverse && targetUniverse !== 'multiverse' && targetUniverse !== 'any' && cardUniverse && cardUniverse !== 'multiverse') {
    if (cardUniverse !== targetUniverse) {
      return {
        pass: false,
        matchScore: 0,
        score: 0,
        fameFactor,
        fameScore,
        finalRankScore: 0,
        tier: null,
        eraType: eraMeta.eraType,
        eraConfidence: eraMeta.eraConfidence,
        reason: 'universe mismatch'
      };
    }
  }

  // Skin Tone is a Stage 1 filter/modifier separate from the 6 Detail Mode sliders.
  const filterSkin = String(inputs.skinTone || inputs.skin || 'any').trim().toLowerCase();
  const candSkin = String(candidate.skinTone || candidate.skin || 'any').trim().toLowerCase();
  if (filterSkin && filterSkin !== 'any' && candSkin && candSkin !== 'any') {
    if (candSkin !== filterSkin) {
      return {
        pass: false,
        matchScore: 0,
        score: 0,
        fameFactor,
        fameScore,
        finalRankScore: 0,
        tier: null,
        eraType: eraMeta.eraType,
        eraConfidence: eraMeta.eraConfidence,
        reason: 'skinTone mismatch'
      };
    }
  }

  // Exact Metadata Match Values per filter:
  //   verified -> 1.0
  //   unknown  -> 0.5
  //   mismatch -> Hard reject (pass: false)
  const matchedCriteria = {};
  const activeFilters = [];
  const textBlob = String(candidate.text || candidate.bio_en || candidate.bio_vi || candidate.summary || '').toLowerCase();

  // 1. Country
  const filterCountryRaw = inputs.country || '';
  const filterCountryNorm = String(filterCountryRaw).trim().toLowerCase();
  if (filterCountryNorm && filterCountryNorm !== 'any') {
    activeFilters.push('country');
    const candCountryRaw = candidate.countryId || candidate.country || '';
    const candCountryNorm = String(candCountryRaw).trim().toLowerCase();
    if (!candCountryNorm || candCountryNorm === 'any' || candCountryNorm === 'unknown') {
      const countryKeywords = getCountryKeywords(filterCountryRaw);
      if (textBlob && countryKeywords.some(kw => textBlob.includes(kw.toLowerCase()))) {
        matchedCriteria.country = 1.0;
      } else {
        matchedCriteria.country = 0.5;
      }
    } else if (countriesMatch(candCountryNorm, filterCountryNorm)) {
      matchedCriteria.country = 1.0;
    } else {
      const countryKeywords = getCountryKeywords(filterCountryRaw);
      if (textBlob && countryKeywords.some(kw => textBlob.includes(kw.toLowerCase()))) {
        matchedCriteria.country = 1.0;
      } else {
        return {
          pass: false,
          matchScore: 0,
          score: 0,
          fameFactor,
          fameScore,
          finalRankScore: 0,
          tier: null,
          isCountryMismatch: true,
          eraType: eraMeta.eraType,
          eraConfidence: eraMeta.eraConfidence,
          reason: 'country mismatch'
        };
      }
    }
  }

  // 2. Gender
  const filterGender = String(inputs.tgender || inputs.gender || 'any').trim().toLowerCase();
  if (filterGender && filterGender !== 'any') {
    activeFilters.push('gender');
    const candGender = String(candidate.gender || '').trim().toLowerCase();
    if (!candGender || candGender === 'any' || candGender === 'unknown') {
      matchedCriteria.gender = 0.5;
    } else if (candGender === filterGender) {
      matchedCriteria.gender = 1.0;
    } else {
      return {
        pass: false,
        matchScore: 0,
        score: 0,
        fameFactor,
        fameScore,
        finalRankScore: 0,
        tier: null,
        eraType: eraMeta.eraType,
        eraConfidence: eraMeta.eraConfidence,
        reason: 'gender mismatch'
      };
    }
  }

  // 3. Era (Dual-Range [eraFrom, eraTo] or single minYear > 500)
  const rawEraFrom = inputs.eraFrom != null && inputs.eraFrom !== '' ? Number(inputs.eraFrom) : null;
  const rawEraTo = inputs.eraTo != null && inputs.eraTo !== '' ? Number(inputs.eraTo) : null;
  const rawMinYear = Number(inputs.selectedMinYear ?? inputs.eraYear ?? inputs.year ?? inputs.era);
  const dualRangeActive = Number.isFinite(rawEraFrom) && Number.isFinite(rawEraTo) && rawEraFrom <= rawEraTo && !(rawEraFrom <= 500 && rawEraTo >= 2026);
  const singleEraActive = !dualRangeActive && Number.isFinite(rawMinYear) && rawMinYear > 500;

  if (dualRangeActive || singleEraActive) {
    activeFilters.push('era');
    const minY = dualRangeActive ? rawEraFrom : rawMinYear;
    const maxY = dualRangeActive ? rawEraTo : 2026;

    if (eraMeta.eraConfidence === 'unknown' || eraMeta.year === null) {
      // Unknown birth year (including fictional characters where we never fabricate birth year from release year)
      matchedCriteria.era = 0.5;
    } else if (eraMeta.year >= minY && eraMeta.year <= maxY) {
      matchedCriteria.era = 1.0;
    } else if (!dualRangeActive && isFigureInTimeframe({ ...candidate, birth: eraMeta.year }, minY, maxY)) {
      matchedCriteria.era = 1.0;
    } else {
      return {
        pass: false,
        matchScore: 0,
        score: 0,
        fameFactor,
        fameScore,
        finalRankScore: 0,
        tier: null,
        eraType: eraMeta.eraType,
        eraConfidence: eraMeta.eraConfidence,
        reason: 'era mismatch'
      };
    }
  }

  // 4. Hobby / Trait
  const hobbyKeywords = hobbyKeywordsFor(inputs.hobbies || inputs.hobby, inputs.trait);
  if (hobbyKeywords.length > 0) {
    activeFilters.push('hobby');
    if (!textBlob) {
      matchedCriteria.hobby = 0.5;
    } else {
      let hits = 0;
      for (const kw of hobbyKeywords) {
        if (textBlob.includes(kw.toLowerCase())) hits++;
      }
      matchedCriteria.hobby = hits > 0 ? 1.0 : 0.5;
    }
  }

  // 5. Ethnicity
  const filterEth = String(inputs.ethnicity || 'any').trim().toLowerCase();
  if (filterEth && filterEth !== 'any') {
    activeFilters.push('ethnicity');
    const candEth = String(candidate.ethnicity || '').trim().toLowerCase();
    if (filterEth === 'custom') {
      const customTerm = String(inputs.ethnicityCustom || '').trim().toLowerCase();
      if (!customTerm) {
        matchedCriteria.ethnicity = 0.5;
      } else if (candEth && candEth === customTerm) {
        matchedCriteria.ethnicity = 1.0;
      } else if (textBlob && textBlob.includes(customTerm)) {
        matchedCriteria.ethnicity = 1.0;
      } else if (!candEth || candEth === 'any' || candEth === 'unknown') {
        matchedCriteria.ethnicity = 0.5;
      } else {
        return {
          pass: false,
          matchScore: 0,
          score: 0,
          fameFactor,
          fameScore,
          finalRankScore: 0,
          tier: null,
          eraType: eraMeta.eraType,
          eraConfidence: eraMeta.eraConfidence,
          reason: 'ethnicity mismatch'
        };
      }
    } else if (!candEth || candEth === 'any' || candEth === 'unknown') {
      const ethRegex = getEthnicityRegex(filterEth);
      matchedCriteria.ethnicity = (ethRegex && textBlob && ethRegex.test(textBlob)) ? 1.0 : 0.5;
    } else if (candEth === filterEth) {
      matchedCriteria.ethnicity = 1.0;
    } else {
      const ethRegex = getEthnicityRegex(filterEth);
      if (ethRegex && textBlob && ethRegex.test(textBlob)) {
        matchedCriteria.ethnicity = 1.0;
      } else {
        return {
          pass: false,
          matchScore: 0,
          score: 0,
          fameFactor,
          fameScore,
          finalRankScore: 0,
          tier: null,
          eraType: eraMeta.eraType,
          eraConfidence: eraMeta.eraConfidence,
          reason: 'ethnicity mismatch'
        };
      }
    }
  }

  // 6. Religion
  const filterRel = String(inputs.religion || 'any').trim().toLowerCase();
  if (filterRel && filterRel !== 'any') {
    activeFilters.push('religion');
    const candRel = String(candidate.religion || '').trim().toLowerCase();
    if (!candRel || candRel === 'any' || candRel === 'unknown') {
      const relRegex = getReligionRegex(filterRel);
      matchedCriteria.religion = (relRegex && textBlob && relRegex.test(textBlob)) ? 1.0 : 0.5;
    } else if (candRel === filterRel) {
      matchedCriteria.religion = 1.0;
    } else {
      const relRegex = getReligionRegex(filterRel);
      if (relRegex && textBlob && relRegex.test(textBlob)) {
        matchedCriteria.religion = 1.0;
      } else {
        return {
          pass: false,
          matchScore: 0,
          score: 0,
          fameFactor,
          fameScore,
          finalRankScore: 0,
          tier: null,
          eraType: eraMeta.eraType,
          eraConfidence: eraMeta.eraConfidence,
          reason: 'religion mismatch'
        };
      }
    }
  }

  // ---------- STAGE 2: PURE MATCH SCORE (0–100) ----------
  const weights = normalizeDetailWeights(options.detailWeights || inputs.detailWeights || DEFAULT_DETAIL_WEIGHTS);
  let matchScore;

  if (activeFilters.length === 0) {
    matchScore = 100;
  } else {
    const totalWeight = activeFilters.reduce((sum, f) => sum + (weights[f] || 0), 0);
    const effectiveWeights = totalWeight === 0
      ? Object.fromEntries(activeFilters.map(f => [f, 1]))
      : weights;

    let weightedSum = 0;
    let denom = 0;
    for (const f of activeFilters) {
      const w = Math.max(0, Number(effectiveWeights[f]) || 0);
      if (w <= 0) continue;
      weightedSum += (matchedCriteria[f] ?? 0.5) * w;
      denom += w;
    }
    matchScore = denom > 0 ? Math.min(100, Math.round((weightedSum / denom) * 100)) : 100;
  }

  // ---------- STAGE 3: SEPARATE FAME & FINAL RANK SCORE ----------
  const finalRankScore = computeFinalRankScore(matchScore, fameFactor);

  let tier;
  if (candidate.isSecretRecipe || candidate.isLimitCard) tier = 'myth';
  else if (finalRankScore >= 96) tier = 'myth';
  else if (finalRankScore >= 90) tier = 'legendary';
  else if (finalRankScore >= 82) tier = 'epic';
  else if (finalRankScore >= 72) tier = 'rare';
  else if (finalRankScore >= 56) tier = 'uncommon';
  else tier = 'common';

  return {
    pass: true,
    matchScore,
    score: matchScore,
    fameFactor,
    fameScore,
    combinedScore: Math.round(finalRankScore),
    finalRankScore,
    tier,
    matchedCriteria,
    hobbyMatch: matchedCriteria.hobby ?? null,
    activeFilters,
    eraType: eraMeta.eraType,
    eraConfidence: eraMeta.eraConfidence
  };
}

function getCountryKeywords(countryId) {
  const countryMap = {
    'VN': ['vietnam', 'vietnamese', 'việt nam'],
    'AT': ['austria', 'austrian', 'áo'],
    'US': ['american', 'united states', 'usa', 'hoa kỳ'],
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
    'RS': ['serbia', 'serbian'],
    'BR': ['brazilian', 'brazil'],
    'MX': ['mexican', 'mexico'],
    'AR': ['argentine', 'argentina'],
    'CA': ['canadian', 'canada'],
    'AU': ['australian', 'australia', 'úc'],
    'PL': ['polish', 'poland', 'ba lan'],
    'SE': ['swedish', 'sweden', 'thụy điển']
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

function isFigureInTimeframe(card, minYear, maxYear) {
  if (!card) return false;
  const b = card.birth;
  const d = card.death;
  if (b != null && b >= minYear && b <= maxYear) return true;
  if (d != null && d >= minYear && (b == null || b <= maxYear)) {
    if (b == null || (d - b <= 125)) return true;
  }
  if (d == null && b != null && b <= maxYear && (maxYear - b <= 115) && b >= minYear - 100) {
    return true;
  }
  return false;
}

export function scoreCandidatesBatch(candidates, userInputs, options = {}) {
  return candidates.map(c => {
    const evalResult = evaluateCandidateMatch(c, userInputs, options);
    return {
      ...c,
      _eval: evalResult,
      matchScore: evalResult.matchScore,
      score: evalResult.matchScore,
      fameFactor: evalResult.fameFactor,
      fameScore: evalResult.fameScore,
      finalRankScore: evalResult.finalRankScore,
      combinedScore: evalResult.combinedScore,
      tier: evalResult.tier,
      matchedCriteria: evalResult.matchedCriteria,
      hobbyMatch: evalResult.hobbyMatch,
      eraType: evalResult.eraType,
      eraConfidence: evalResult.eraConfidence
    };
  });
}

/**
 * Filter and rank candidates STRICTLY (never silently dropping active filters
 * or reusing excludeKeys).
 */
export function filterAndRankCandidates(candidates, userInputs, _minSurvivors = 0, options = {}) {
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
  const scored = scoreCandidatesBatch(primaryList, safeInputs, options);
  return scored
    .filter(c => c && c._eval && c._eval.pass && isUnseen(c))
    .sort((a, b) => (b._eval.finalRankScore || 0) - (a._eval.finalRankScore || 0));
}

export function getCandidateSelectionKey(candidate) {
  if (!candidate || typeof candidate !== 'object') return '';
  if (candidate.char_key) return String(candidate.char_key).toLowerCase().trim();
  if (candidate.pageid != null) return String(candidate.pageid).toLowerCase().trim();
  if (candidate.id != null) return String(candidate.id).toLowerCase().trim();
  return String(candidate.name || candidate.title || '').toLowerCase().trim();
}

export function computeCandidateSelectionWeight(candidate, { ownedKeys = null, antiDupReduction = 0 } = {}) {
  const score = Math.max(10, Number(candidate?.finalRankScore ?? candidate?.score) || 50);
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
