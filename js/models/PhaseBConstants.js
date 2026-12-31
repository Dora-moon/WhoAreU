/**
 * @file PhaseBConstants.js
 * @description Shared definitions & pure date/ISO-week helpers for Phase B:
 * Economy (Shop, 10X Tickets, Luck Charms, Heart Potions), Skill Tree (SP),
 * 7-Day Check-In, Daily & Weekly Quests, and Codex Collection Sets.
 */

export const TICKET_X10_BASE_PRICE = 1400;
export const HEART_POTION_PRICE = 100;
export const BASE_MAX_HEARTS = 3;
export const LUCK_SKILL_MAX_BONUS = 10; // Strictly capped at +10%

export const SHOP_ITEMS = {
  ticket_x10: {
    id: 'ticket_x10',
    icon: '🎟️',
    nameVi: 'Vé Quay X10',
    nameEn: '10X Spin Ticket',
    descVi: 'Dùng để thực hiện 1 lượt QUAY 10 LẦN (bắt buộc phải có vé).',
    descEn: 'Required to trigger one SPIN 10X pull.',
    price: TICKET_X10_BASE_PRICE,
    discountedByEconomy: true
  },
  charm_basic: {
    id: 'charm_basic',
    icon: '🍀',
    nameVi: 'Bùa Sơ Cấp',
    nameEn: 'Novice Luck Charm',
    descVi: '+2% Luck trong 10 lượt quay.',
    descEn: '+2% Luck for 10 spins.',
    price: 200,
    luckBonus: 2,
    spins: 10
  },
  charm_advanced: {
    id: 'charm_advanced',
    icon: '✨',
    nameVi: 'Bùa Cao Cấp',
    nameEn: 'Greater Luck Charm',
    descVi: '+5% Luck trong 20 lượt quay.',
    descEn: '+5% Luck for 20 spins.',
    price: 500,
    luckBonus: 5,
    spins: 20
  },
  charm_x2: {
    id: 'charm_x2',
    icon: '🌟',
    nameVi: 'Bùa x2 Luck',
    nameEn: 'x2 Luck Charm',
    descVi: '+10% Luck trong 10 lượt quay.',
    descEn: '+10% Luck for 10 spins.',
    price: 800,
    luckBonus: 10,
    spins: 10
  },
  heart_potion: {
    id: 'heart_potion',
    icon: '🧪',
    nameVi: 'Bình Hồi Tim',
    nameEn: 'Heart Potion',
    descVi: 'Hồi +1 Tim (dùng ngay trong Cửa hàng hoặc khi hết Tim trong truyện).',
    descEn: 'Restores +1 Heart (use in Shop or revive when Hearts hit 0).',
    price: HEART_POTION_PRICE
  }
};

export const SKILL_BRANCHES = [
  {
    id: 'luck',
    icon: '🍀',
    nameVi: 'Vận May',
    nameEn: 'Luck Mastery',
    maxLevel: 5,
    descVi: '+2% tỉ lệ may mắn mỗi cấp (tối đa +10%).',
    descEn: '+2% luck bonus per level (capped at +10% max).',
    values: [2, 4, 6, 8, 10], // Strict cap at 10%
    formatLevel: lv => `+${Math.min(LUCK_SKILL_MAX_BONUS, lv * 2)}% Luck`
  },
  {
    id: 'memory',
    icon: '🧠',
    nameVi: 'Ký Ức',
    nameEn: 'Anti-Duplicate',
    maxLevel: 5,
    descVi: 'Giảm tỉ lệ trùng thẻ (-5% đến -25%) & mở rộng bộ nhớ tránh lặp.',
    descEn: 'Reduces duplicate weight (-5% to -25%) & expands anti-repeat window.',
    values: [5, 10, 15, 20, 25],
    formatLevel: lv => `-${lv * 5}% Dup`
  },
  {
    id: 'economy',
    icon: '💰',
    nameVi: 'Kinh Tế',
    nameEn: 'Thrift',
    maxLevel: 5,
    descVi: 'Giảm 3% giá Vé X10 (tối đa -15%) & tăng +5%–25% Gem thưởng truyện.',
    descEn: 'Lowers 10X Ticket price (-3%/lv, max -15%) & boosts story Gems (+5%–25%).',
    values: [3, 6, 9, 12, 15],
    gemBonusValues: [5, 10, 15, 20, 25],
    formatLevel: lv => `-${lv * 3}% Vé · +${lv * 5}% Gem`
  },
  {
    id: 'heart',
    icon: '❤️',
    nameVi: 'Tinh Thông',
    nameEn: 'Heart Fortitude',
    maxLevel: 5,
    descVi: 'Cấp 2 và Cấp 4 mỗi mốc cộng +1 Tim Tối Đa (3 → 5 Tim).',
    descEn: 'Levels 2 and 4 each grant +1 Max Heart (3 → 5 Max Hearts).',
    values: [0, 1, 1, 2, 2],
    formatLevel: lv => {
      const bonus = (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0);
      return `${BASE_MAX_HEARTS + bonus} Max Hearts`;
    }
  },
  {
    id: 'bot_mastery',
    icon: '🤖',
    nameVi: 'Linh Hồn Đồng Hành',
    nameEn: 'Bot Mastery',
    maxLevel: 5,
    descVi: 'Tăng tỉ lệ Bot tự động can thiệp bẻ cong cốt truyện (15% → 90%).',
    descEn: 'Boosts Companion Bot story intervention chance (15% → 90%).',
    values: [30, 45, 60, 75, 90],
    formatLevel: lv => `${[15, 30, 45, 60, 75, 90][Math.max(0, Math.min(5, lv))]}%`
  }
];

export const CHECK_IN_REWARDS = [
  { day: 1, icon: '💎', labelVi: '+100 💎', labelEn: '+100 💎', gems: 100 },
  { day: 2, icon: '💎', labelVi: '+150 💎', labelEn: '+150 💎', gems: 150 },
  { day: 3, icon: '💎', labelVi: '+200 💎', labelEn: '+200 💎', gems: 200 },
  { day: 4, icon: '🍀', labelVi: '+1 Bùa Sơ Cấp', labelEn: '+1 Novice Charm', charm: 'charm_basic' },
  { day: 5, icon: '💎', labelVi: '+300 💎', labelEn: '+300 💎', gems: 300 },
  { day: 6, icon: '🧪', labelVi: '+1 Bình Hồi Tim', labelEn: '+1 Heart Potion', heartPotions: 1 },
  { day: 7, icon: '🎟️', labelVi: '+1 Vé X10 · +1 SP', labelEn: '+1 10X Ticket · +1 SP', tickets: 1, sp: 1 }
];

export const DAILY_QUEST_DEFS = [
  {
    id: 'daily_spin_1',
    icon: '🎲',
    nameVi: 'Quay 1 lượt Gacha',
    nameEn: 'Perform 1 Gacha spin',
    target: 1,
    rewardGems: 150,
    rewardLabelVi: '+150 💎',
    rewardLabelEn: '+150 💎'
  },
  {
    id: 'daily_story_1',
    icon: '📜',
    nameVi: 'Hoàn thành 1 cốt truyện',
    nameEn: 'Complete 1 story quest',
    target: 1,
    rewardGems: 250,
    rewardLabelVi: '+250 💎',
    rewardLabelEn: '+250 💎'
  },
  {
    id: 'daily_shop_or_export',
    icon: '🛍️',
    nameVi: 'Mua 1 vật phẩm hoặc Xuất 1 thẻ chia sẻ',
    nameEn: 'Buy 1 item or Export 1 share card',
    target: 1,
    rewardGems: 100,
    rewardLabelVi: '+100 💎',
    rewardLabelEn: '+100 💎'
  }
];

export const WEEKLY_QUEST_DEFS = [
  {
    id: 'weekly_spin_10',
    icon: '⚡',
    nameVi: 'Quay 10 lượt Gacha',
    nameEn: 'Perform 10 Gacha spins',
    target: 10,
    rewardGems: 500,
    rewardSp: 1,
    rewardLabelVi: '+500 💎 · +1 SP',
    rewardLabelEn: '+500 💎 · +1 SP'
  },
  {
    id: 'weekly_story_3',
    icon: '📚',
    nameVi: 'Hoàn thành 3 cốt truyện',
    nameEn: 'Complete 3 story quests',
    target: 3,
    rewardGems: 600,
    rewardCharm: 'charm_advanced',
    rewardLabelVi: '+600 💎 · +1 Bùa Cao Cấp',
    rewardLabelEn: '+600 💎 · +1 Greater Charm'
  },
  {
    id: 'weekly_checkin_5',
    icon: '📅',
    nameVi: 'Điểm danh 5 ngày trong tuần',
    nameEn: 'Check in 5 days this week',
    target: 5,
    rewardTickets: 1,
    rewardLabelVi: '+1 Vé Quay X10',
    rewardLabelEn: '+1 10X Ticket'
  }
];

export const CODEX_SETS = [
  {
    id: 'codex_history',
    icon: '🏛️',
    nameVi: 'Lịch sử Thế giới',
    nameEn: 'World History',
    target: 3,
    rewardGems: 250,
    rewardSp: 1,
    match: card => (card.universe || 'historical') === 'historical'
  },
  {
    id: 'codex_fictional',
    icon: '🎮',
    nameVi: 'Thế giới Giả tưởng',
    nameEn: 'Fictional Worlds',
    target: 3,
    rewardGems: 250,
    rewardSp: 1,
    match: card => (card.universe || '') === 'fictional'
  },
  {
    id: 'codex_vietnam',
    icon: '🇻🇳',
    nameVi: 'Việt Nam',
    nameEn: 'Vietnam',
    target: 2,
    rewardGems: 300,
    rewardSp: 1,
    match: card => {
      const c = String(card.countryId || '').toUpperCase();
      const name = String(card.name || '').toLowerCase();
      const desc = String(card.desc || card.summary || '').toLowerCase();
      return c === 'VN' || name.includes('trần ') || name.includes('nguyễn ') || name.includes('lý ') || name.includes('lê ') || desc.includes('vietnam') || desc.includes('việt nam') || desc.includes('đại việt');
    }
  },
  {
    id: 'codex_rare_mythic',
    icon: '👑',
    nameVi: 'Hiếm & Mythic',
    nameEn: 'Rare & Mythic',
    target: 3,
    rewardGems: 500,
    rewardSp: 1,
    match: card => {
      const t = String(card.tier || card.rarity || '').toLowerCase();
      return t === 'rare' || t === 'myth' || t === 'mythic' || Boolean(card.isSecretRecipe || card.isLimitCard);
    }
  }
];

/**
 * Returns local calendar date key as YYYY-MM-DD.
 */
export function getLocalDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Returns ISO-8601 week key as YYYY-W## (week starts Monday).
 */
export function getISOWeekKey(date = new Date()) {
  const d = new Date(Date.UTC(
    (date instanceof Date ? date : new Date(date)).getFullYear(),
    (date instanceof Date ? date : new Date(date)).getMonth(),
    (date instanceof Date ? date : new Date(date)).getDate()
  ));
  const dayNum = d.getUTCDay() || 7; // Mon=1..Sun=7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Returns true if dateKeyA is strictly the calendar day immediately before dateKeyB.
 */
export function isConsecutiveDay(prevKey, currKey) {
  if (!prevKey || !currKey) return false;
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const [cy, cm, cd] = currKey.split('-').map(Number);
  if (!py || !pm || !pd || !cy || !cm || !cd) return false;
  const prevUtc = Date.UTC(py, pm - 1, pd);
  const currUtc = Date.UTC(cy, cm - 1, cd);
  return Math.round((currUtc - prevUtc) / 86400000) === 1;
}

export const CHARM_IDS = ['charm_basic', 'charm_advanced', 'charm_x2'];

export function defaultOwnedCharms() {
  return {
    charm_basic: 0,
    charm_advanced: 0,
    charm_x2: 0
  };
}

export function normalizeOwnedCharms(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    charm_basic: Math.max(0, Math.floor(Number(src.charm_basic ?? src.lucky_basic) || 0)),
    charm_advanced: Math.max(0, Math.floor(Number(src.charm_advanced ?? src.lucky_pro) || 0)),
    charm_x2: Math.max(0, Math.floor(Number(src.charm_x2 ?? src.lucky_x2) || 0))
  };
}

export function normalizeActiveCharm(raw = null) {
  if (!raw || typeof raw !== 'object') return null;
  const remainingSpins = Math.max(0, Math.floor(Number(raw.remainingSpins) || 0));
  const luckBonus = Number(raw.luckBonus ?? raw.bonusPct) || 0;
  if (remainingSpins <= 0 || luckBonus <= 0) return null;
  const id = String(raw.id || 'charm_basic');
  const item = SHOP_ITEMS[id] || {};
  return {
    id,
    name: String(raw.name || raw.nameVi || item.nameVi || 'Bùa May Mắn'),
    nameVi: String(raw.nameVi || raw.name || item.nameVi || 'Bùa May Mắn'),
    nameEn: String(raw.nameEn || item.nameEn || raw.name || 'Luck Charm'),
    luckBonus,
    bonusPct: luckBonus,
    remainingSpins
  };
}

export function defaultEconomyState() {
  return {
    tickets_x10: 0,
    luck_buff: null, // mirror of activeCharm: { id, name, nameVi, nameEn, luckBonus, bonusPct, remainingSpins }
    ownedCharms: defaultOwnedCharms(),
    activeCharm: null,
    heart_potions: 0,
    hearts: BASE_MAX_HEARTS
  };
}

export function defaultSkillTreeState() {
  return {
    sp: 0,
    nodes: {
      luck: 0,
      memory: 0,
      economy: 0,
      heart: 0,
      bot_mastery: 0
    }
  };
}

export function defaultCheckInState() {
  return {
    lastCheckInDate: null,
    streakDay: 0
  };
}

export function defaultDailyQuestsState(dateKey = getLocalDateKey()) {
  return {
    dateKey,
    progress: {
      daily_spin_1: 0,
      daily_story_1: 0,
      daily_shop_or_export: 0
    },
    claimed: {}
  };
}

export function defaultWeeklyQuestsState(weekKey = getISOWeekKey()) {
  return {
    weekKey,
    progress: {
      weekly_spin_10: 0,
      weekly_story_3: 0,
      weekly_checkin_5: 0
    },
    claimed: {}
  };
}

export function defaultBadgesState() {
  return {
    unlocked: {},
    claimed: {},
    equipped: null,
    stats: {
      perfectMiniGames: 0,
      wonMiniGameTypes: [],
      commonStreak: 0,
      clashes: 0,
      shopPurchases: 0
    }
  };
}

export function normalizePhaseBState(raw = {}, now = new Date()) {
  const dateKey = getLocalDateKey(now);
  const weekKey = getISOWeekKey(now);

  const rawEco = raw.economy && typeof raw.economy === 'object' ? raw.economy : {};
  const rawBuff = raw.activeCharm !== undefined
    ? raw.activeCharm
    : (rawEco.activeCharm !== undefined ? rawEco.activeCharm : rawEco.luck_buff);
  const activeCharm = normalizeActiveCharm(rawBuff);
  const luck_buff = activeCharm ? { ...activeCharm } : null;
  const ownedCharms = normalizeOwnedCharms(
    raw.ownedCharms !== undefined ? raw.ownedCharms : rawEco.ownedCharms
  );

  const rawSkill = raw.skill_tree && typeof raw.skill_tree === 'object' ? raw.skill_tree : {};
  const rawNodes = rawSkill.nodes && typeof rawSkill.nodes === 'object' ? rawSkill.nodes : {};
  const clampLv = v => Math.max(0, Math.min(5, Math.floor(Number(v) || 0)));
  const skill_tree = {
    sp: Math.max(0, Math.floor(Number(rawSkill.sp) || 0)),
    nodes: {
      luck: clampLv(rawNodes.luck),
      memory: clampLv(rawNodes.memory),
      economy: clampLv(rawNodes.economy),
      heart: clampLv(rawNodes.heart),
      bot_mastery: clampLv(rawNodes.bot_mastery)
    }
  };

  const maxHearts = BASE_MAX_HEARTS + (skill_tree.nodes.heart >= 2 ? 1 : 0) + (skill_tree.nodes.heart >= 4 ? 1 : 0);
  const economy = {
    tickets_x10: Math.max(0, Math.floor(Number(rawEco.tickets_x10) || 0)),
    luck_buff,
    ownedCharms,
    activeCharm,
    heart_potions: Math.max(0, Math.floor(Number(rawEco.heart_potions) || 0)),
    hearts: rawEco.hearts !== undefined && rawEco.hearts !== null
      ? Math.max(0, Math.min(maxHearts, Math.floor(Number(rawEco.hearts))))
      : maxHearts
  };

  const rawCheck = raw.check_in && typeof raw.check_in === 'object' ? raw.check_in : {};
  const check_in = {
    lastCheckInDate: rawCheck.lastCheckInDate ? String(rawCheck.lastCheckInDate) : null,
    streakDay: Math.max(0, Math.min(7, Math.floor(Number(rawCheck.streakDay) || 0)))
  };

  const rawDaily = raw.daily_quests && typeof raw.daily_quests === 'object' ? raw.daily_quests : {};
  const daily_quests = rawDaily.dateKey === dateKey
    ? {
        dateKey,
        progress: {
          daily_spin_1: Math.max(0, Math.floor(Number(rawDaily.progress?.daily_spin_1) || 0)),
          daily_story_1: Math.max(0, Math.floor(Number(rawDaily.progress?.daily_story_1) || 0)),
          daily_shop_or_export: Math.max(0, Math.floor(Number(rawDaily.progress?.daily_shop_or_export) || 0))
        },
        claimed: rawDaily.claimed && typeof rawDaily.claimed === 'object' ? { ...rawDaily.claimed } : {}
      }
    : defaultDailyQuestsState(dateKey);

  const rawWeekly = raw.weekly_quests && typeof raw.weekly_quests === 'object' ? raw.weekly_quests : {};
  const weekly_quests = rawWeekly.weekKey === weekKey
    ? {
        weekKey,
        progress: {
          weekly_spin_10: Math.max(0, Math.floor(Number(rawWeekly.progress?.weekly_spin_10) || 0)),
          weekly_story_3: Math.max(0, Math.floor(Number(rawWeekly.progress?.weekly_story_3) || 0)),
          weekly_checkin_5: Math.max(0, Math.floor(Number(rawWeekly.progress?.weekly_checkin_5) || 0))
        },
        claimed: rawWeekly.claimed && typeof rawWeekly.claimed === 'object' ? { ...rawWeekly.claimed } : {}
      }
    : defaultWeeklyQuestsState(weekKey);

  const codex_claimed = raw.codex_claimed && typeof raw.codex_claimed === 'object' && !Array.isArray(raw.codex_claimed)
    ? { ...raw.codex_claimed }
    : {};

  const rawBadges = raw.badges && typeof raw.badges === 'object' ? raw.badges : {};
  const rawStats = rawBadges.stats && typeof rawBadges.stats === 'object' ? rawBadges.stats : {};
  const badges = {
    unlocked: rawBadges.unlocked && typeof rawBadges.unlocked === 'object' && !Array.isArray(rawBadges.unlocked)
      ? { ...rawBadges.unlocked }
      : {},
    claimed: rawBadges.claimed && typeof rawBadges.claimed === 'object' && !Array.isArray(rawBadges.claimed)
      ? { ...rawBadges.claimed }
      : {},
    equipped: rawBadges.equipped ? String(rawBadges.equipped) : null,
    stats: {
      perfectMiniGames: Math.max(0, Math.floor(Number(rawStats.perfectMiniGames) || 0)),
      wonMiniGameTypes: Array.isArray(rawStats.wonMiniGameTypes)
        ? [...new Set(rawStats.wonMiniGameTypes.map(String).filter(Boolean))]
        : [],
      commonStreak: Math.max(0, Math.floor(Number(rawStats.commonStreak) || 0)),
      clashes: Math.max(0, Math.floor(Number(rawStats.clashes) || 0)),
      shopPurchases: Math.max(0, Math.floor(Number(rawStats.shopPurchases) || 0))
    }
  };

  return {
    economy,
    skill_tree,
    check_in,
    daily_quests,
    weekly_quests,
    codex_claimed,
    badges
  };
}
