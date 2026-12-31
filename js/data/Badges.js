/**
 * @file Badges.js
 * @description Catalog of 20 Achievements / Badges across 5 tiers:
 * bronze (Easy), silver (Medium), gold (Hard), platinum (Very Hard), secret (Hidden).
 */

export const BADGE_TIERS = [
  { id: 'all', labelVi: 'Tất cả', labelEn: 'All', color: '#f8fafc' },
  { id: 'bronze', labelVi: 'Dễ', labelEn: 'Bronze', color: '#cd7f32' },
  { id: 'silver', labelVi: 'Khá', labelEn: 'Silver', color: '#cbd5e1' },
  { id: 'gold', labelVi: 'Hiếm', labelEn: 'Gold', color: '#facc15' },
  { id: 'platinum', labelVi: 'Siêu khó', labelEn: 'Platinum', color: '#38bdf8' },
  { id: 'secret', labelVi: 'Bí ẩn', labelEn: 'Secret', color: '#f472b6' }
];

export const BADGES = [
  // -------------------------------------------------------------------------
  // BRONZE (Easy)
  // -------------------------------------------------------------------------
  {
    id: 'first_spin',
    tier: 'bronze',
    icon: '🎲',
    name_vi: 'Cú Quay Đầu Đời',
    name_en: 'First Roll',
    desc_vi: 'Thực hiện lượt quay Gacha đầu tiên.',
    desc_en: 'Perform your very first Gacha spin.',
    reward: { gems: 100, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'first_story',
    tier: 'bronze',
    icon: '📖',
    name_vi: 'Người Kể Chuyện',
    name_en: 'Chronicle Starter',
    desc_vi: 'Hoàn thành cốt truyện đầu tiên.',
    desc_en: 'Complete your first story quest.',
    reward: { gems: 150, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'first_export',
    tier: 'bronze',
    icon: '📤',
    name_vi: 'Nhà Xuất Bản',
    name_en: 'First Press',
    desc_vi: 'Xuất thẻ chia sẻ đầu tiên.',
    desc_en: 'Export your first share card.',
    reward: { gems: 100, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'first_shop',
    tier: 'bronze',
    icon: '🛒',
    name_vi: 'Khách Hàng Mở Hàng',
    name_en: 'First Purchase',
    desc_vi: 'Mua vật phẩm đầu tiên tại Cửa Hàng.',
    desc_en: 'Buy your first item from the Shop.',
    reward: { gems: 100, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },

  // -------------------------------------------------------------------------
  // SILVER (Medium)
  // -------------------------------------------------------------------------
  {
    id: 'first_ticket_x10',
    tier: 'silver',
    icon: '🎟️',
    name_vi: 'Đại Gia Vé Vàng',
    name_en: 'Tenfold Traveler',
    desc_vi: 'Sử dụng Vé Quay X10 đầu tiên.',
    desc_en: 'Use your first 10X Spin Ticket.',
    reward: { gems: 200, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'checkin_3',
    tier: 'silver',
    icon: '📅',
    name_vi: 'Chăm Chỉ 3 Ngày',
    name_en: '3-Day Streak',
    desc_vi: 'Đạt chuỗi điểm danh 3 ngày liên tiếp.',
    desc_en: 'Reach a 3-day check-in streak.',
    reward: { gems: 200, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'skill_3',
    tier: 'silver',
    icon: '🌳',
    name_vi: 'Mầm Kỹ Năng',
    name_en: 'Skill Seeker',
    desc_vi: 'Nâng cấp tổng cộng 3 điểm trong Cây Kỹ Năng.',
    desc_en: 'Invest at least 3 SP in the Skill Tree.',
    reward: { gems: 0, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'first_clash',
    tier: 'silver',
    icon: '⚔️',
    name_vi: 'Bậc Thầy Võ Mồm',
    name_en: 'Debate Debut',
    desc_vi: 'Tổ chức trận Đấu Khẩu đầu tiên trong Bảo Tàng.',
    desc_en: 'Host your first Clash Mode debate.',
    reward: { gems: 150, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },

  // -------------------------------------------------------------------------
  // GOLD (Hard)
  // -------------------------------------------------------------------------
  {
    id: 'first_rare',
    tier: 'gold',
    icon: '💎',
    name_vi: 'Thợ Săn Ánh Vàng',
    name_en: 'Rare Hunter',
    desc_vi: 'Quay trúng thẻ hiếm RARE đầu tiên.',
    desc_en: 'Pull your first RARE character card.',
    reward: { gems: 250, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'minigame_5_perfect',
    tier: 'gold',
    icon: '❤️‍🔥',
    name_vi: 'Bất Bại 5 Màn',
    name_en: 'Unscathed Champion',
    desc_vi: 'Thắng 5 mini-game mà không mất Tim.',
    desc_en: 'Win 5 mini-games without losing a Heart.',
    reward: { gems: 300, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'own_15_cards',
    tier: 'gold',
    icon: '🏛️',
    name_vi: 'Nhà Sưu Tầm Lớn',
    name_en: 'Curator of 15',
    desc_vi: 'Sở hữu 15 thẻ khác nhau trong Bảo Tàng.',
    desc_en: 'Own 15 unique cards in your Museum.',
    reward: { gems: 400, sp: 0, tickets_x10: 0, luck_charm: 'charm_basic' },
    isSecret: false
  },
  {
    id: 'checkin_7',
    tier: 'gold',
    icon: '🔥',
    name_vi: 'Huyền Thoại Điểm Danh',
    name_en: 'Weekly Devotee',
    desc_vi: 'Hoàn thành chuỗi điểm danh 7 ngày.',
    desc_en: 'Complete a full 7-day check-in streak.',
    reward: { gems: 0, sp: 1, tickets_x10: 1, luck_charm: null },
    isSecret: false
  },

  // -------------------------------------------------------------------------
  // PLATINUM (Very Hard)
  // -------------------------------------------------------------------------
  {
    id: 'first_mythic',
    tier: 'platinum',
    icon: '👑',
    name_vi: 'Triệu Hồi Thần Thoại',
    name_en: 'Mythic Summoner',
    desc_vi: 'Quay trúng thẻ MYTHIC / LIMIT đầu tiên.',
    desc_en: 'Pull your first MYTHIC / LIMIT card.',
    reward: { gems: 500, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'max_luck_skill',
    tier: 'platinum',
    icon: '🍀',
    name_vi: 'Con Cưng Vũ Trụ',
    name_en: 'Max Fortune',
    desc_vi: 'Nâng tối đa nhánh Vận May (+10% Luck).',
    desc_en: 'Max out the Luck Mastery skill branch (+10%).',
    reward: { gems: 500, sp: 0, tickets_x10: 0, luck_charm: 'charm_advanced' },
    isSecret: false
  },
  {
    id: 'pull_95_match',
    tier: 'platinum',
    icon: '🎯',
    name_vi: 'Chân Ái Định Mệnh',
    name_en: 'Soulmate 95%',
    desc_vi: 'Quay trúng thẻ có độ khớp từ 95% trở lên.',
    desc_en: 'Pull a card with a 95% or higher match score.',
    reward: { gems: 400, sp: 0, tickets_x10: 1, luck_charm: null },
    isSecret: false
  },
  {
    id: 'win_all_6_minigames',
    tier: 'platinum',
    icon: '🕹️',
    name_vi: 'Kiện Tướng Arcade',
    name_en: 'Arcade Grandmaster',
    desc_vi: 'Chiến thắng đủ cả 6 thể loại mini-game khác nhau.',
    desc_en: 'Win all 6 distinct mini-game types.',
    reward: { gems: 600, sp: 2, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },

  // -------------------------------------------------------------------------
  // SECRET (Hidden until unlocked)
  // -------------------------------------------------------------------------
  {
    id: 'secret_recipe',
    tier: 'secret',
    icon: '🗝️',
    name_vi: 'Mật Mã Đen',
    name_en: 'Hidden Recipe',
    desc_vi: 'Kích hoạt thành công một thẻ SECRET_RECIPES.',
    desc_en: 'Trigger a secret SECRET_RECIPES card.',
    reward: { gems: 600, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: true
  },
  {
    id: 'bad_ending_0_hearts',
    tier: 'secret',
    icon: '💀',
    name_vi: 'Trái Tim Tan Vỡ',
    name_en: 'Zero Hearts',
    desc_vi: 'Chạm mốc 0 Tim và nhận Bad Ending trong cốt truyện.',
    desc_en: 'Hit 0 Hearts and reach a Bad Ending.',
    reward: { gems: 200, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: true
  },
  {
    id: 'common_streak_5',
    tier: 'secret',
    icon: '🧂',
    name_vi: 'Vua Muối Đen',
    name_en: 'Salt King',
    desc_vi: 'Quay ra 5 thẻ COMMON liên tiếp.',
    desc_en: 'Pull 5 consecutive COMMON cards.',
    reward: { gems: 150, sp: 0, tickets_x10: 0, luck_charm: 'charm_basic' },
    isSecret: true
  },
  {
    id: 'unlock_admin_mode',
    tier: 'secret',
    icon: '🛠️',
    name_vi: 'Đấng Sáng Thế',
    name_en: 'Architect of WAY',
    desc_vi: 'Mở khóa chế độ Admin Dev Mode bí mật.',
    desc_en: 'Unlock the secret Admin Dev Mode.',
    reward: { gems: 500, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: true
  },

  // -------------------------------------------------------------------------
  // NEW ACHIEVEMENTS (+12 across Bronze → Silver → Gold → Platinum → Secret)
  // -------------------------------------------------------------------------
  {
    id: 'spin_10',
    tier: 'bronze',
    icon: '🎰',
    name_vi: 'Tân Binh Vòng Quay',
    name_en: 'Spin Novice',
    desc_vi: 'Thực hiện tổng cộng 10 lượt quay Gacha.',
    desc_en: 'Perform 10 total Gacha spins.',
    reward: { gems: 150, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'gift_code_first',
    tier: 'bronze',
    icon: '🎁',
    name_vi: 'Thợ Săn Mã Quà',
    name_en: 'Code Redeemer',
    desc_vi: 'Nhập thành công Gift Code đầu tiên.',
    desc_en: 'Redeem your very first Gift Code.',
    reward: { gems: 120, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'own_5_cards',
    tier: 'bronze',
    icon: '🃏',
    name_vi: 'Bộ Sưu Tập Khởi Đầu',
    name_en: 'Starter Deck',
    desc_vi: 'Sở hữu 5 thẻ khác nhau trong Kho đồ.',
    desc_en: 'Own 5 unique cards in your Inventory.',
    reward: { gems: 150, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'spin_50',
    tier: 'silver',
    icon: '⚡',
    name_vi: 'Tay Quay Lão Luyện',
    name_en: 'Veteran Roller',
    desc_vi: 'Thực hiện tổng cộng 50 lượt quay Gacha.',
    desc_en: 'Perform 50 total Gacha spins.',
    reward: { gems: 300, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'story_3',
    tier: 'silver',
    icon: '📚',
    name_vi: 'Biên Niên Sư',
    name_en: 'Chronicler',
    desc_vi: 'Hoàn thành 3 cốt truyện nhân vật.',
    desc_en: 'Complete 3 character stories.',
    reward: { gems: 250, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'clash_5',
    tier: 'silver',
    icon: '🛡️',
    name_vi: 'Chiến Thần Đấu Khẩu',
    name_en: 'Debate Veteran',
    desc_vi: 'Tham gia 5 trận Đấu Trường Clash.',
    desc_en: 'Fight in 5 Clash Arena debates.',
    reward: { gems: 250, sp: 0, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'spin_100',
    tier: 'gold',
    icon: '💫',
    name_vi: 'Bậc Thầy Triệu Hồi',
    name_en: 'Century Summoner',
    desc_vi: 'Thực hiện tổng cộng 100 lượt quay Gacha.',
    desc_en: 'Perform 100 total Gacha spins.',
    reward: { gems: 500, sp: 1, tickets_x10: 1, luck_charm: null },
    isSecret: false
  },
  {
    id: 'own_30_cards',
    tier: 'gold',
    icon: '🏺',
    name_vi: 'Người Giữ Bảo Tàng',
    name_en: 'Grand Curator',
    desc_vi: 'Sở hữu 30 thẻ khác nhau trong Kho đồ.',
    desc_en: 'Own 30 unique cards in your Inventory.',
    reward: { gems: 600, sp: 1, tickets_x10: 0, luck_charm: 'charm_basic' },
    isSecret: false
  },
  {
    id: 'shop_10',
    tier: 'gold',
    icon: '💸',
    name_vi: 'Khách VIP Cửa Hàng',
    name_en: 'Shop Patron',
    desc_vi: 'Mua tổng cộng 10 vật phẩm tại Cửa Hàng.',
    desc_en: 'Make 10 total purchases in the Shop.',
    reward: { gems: 350, sp: 0, tickets_x10: 0, luck_charm: 'charm_advanced' },
    isSecret: false
  },
  {
    id: 'skill_10',
    tier: 'platinum',
    icon: '🌟',
    name_vi: 'Đại Sư Kỹ Năng',
    name_en: 'Skill Grandmaster',
    desc_vi: 'Nâng cấp tổng cộng 10 cấp độ trong Cây Kỹ Năng.',
    desc_en: 'Invest 10 total levels in the Skill Tree.',
    reward: { gems: 700, sp: 2, tickets_x10: 0, luck_charm: null },
    isSecret: false
  },
  {
    id: 'own_50_cards',
    tier: 'platinum',
    icon: '🌌',
    name_vi: 'Kho Tàng Đa Vũ Trụ',
    name_en: 'Multiverse Archive',
    desc_vi: 'Sở hữu 50 thẻ khác nhau trong Kho đồ.',
    desc_en: 'Own 50 unique cards in your Inventory.',
    reward: { gems: 1000, sp: 2, tickets_x10: 1, luck_charm: null },
    isSecret: false
  },
  {
    id: 'charm_stacker',
    tier: 'secret',
    icon: '🧿',
    name_vi: 'Pháp Sư Bùa Chú',
    name_en: 'Charm Alchemist',
    desc_vi: 'Sở hữu ít nhất 3 Bùa may mắn cùng lúc trong Kho đồ.',
    desc_en: 'Hold at least 3 Luck Charms in your Inventory at once.',
    reward: { gems: 300, sp: 1, tickets_x10: 0, luck_charm: null },
    isSecret: true
  }
];

export const BADGE_MAP = new Map(BADGES.map(b => [b.id, b]));

export function formatBadgeReward(reward, isVi = true) {
  if (!reward || typeof reward !== 'object') return '';
  const parts = [];
  if (reward.gems) parts.push(`+${reward.gems} 💎`);
  if (reward.sp) parts.push(`+${reward.sp} SP`);
  if (reward.tickets_x10) parts.push(`+${reward.tickets_x10} 🎟️`);
  if (reward.luck_charm) {
    const label = reward.luck_charm === 'charm_advanced'
      ? (isVi ? 'Bùa Cao Cấp' : 'Greater Charm')
      : (isVi ? 'Bùa Sơ Cấp' : 'Novice Charm');
    parts.push(`+1 ${label}`);
  }
  return parts.join(' · ');
}
