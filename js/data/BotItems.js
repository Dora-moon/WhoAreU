/**
 * @file BotItems.js
 * @description Catalog for WAY Companion Bot v2.0:
 * - DEFAULT_BOT_NAME
 * - BOT_ITEMS across 6 customizable avatar slots (hair, outfit, accessory, effect, palette, face)
 * - BOT_PERSONALITIES (sassy, hype, mystic)
 * - BOT_RECIPES for Card Trading / Forging Market
 * - CARD_SELL_VALUES for selling ANY card in Inventory
 * - CLASH_ARENAS for AI Clash Arena topics
 */

export const DEFAULT_BOT_NAME = 'Lumi';

export const BOT_SLOTS = ['hair', 'outfit', 'accessory', 'effect', 'palette', 'face'];

export const BOT_SLOT_LABELS = {
  hair: { vi: 'Tóc', en: 'Hair', icon: '💇' },
  outfit: { vi: 'Trang phục', en: 'Outfit', icon: '👘' },
  accessory: { vi: 'Phụ kiện', en: 'Accessory', icon: '👑' },
  effect: { vi: 'Hiệu ứng', en: 'Effect', icon: '✨' },
  palette: { vi: 'Bảng màu', en: 'Palette', icon: '🎨' },
  face: { vi: 'Biểu cảm', en: 'Face', icon: '😊' }
};

export const BOT_ITEMS = [
  // ---- HAIR (4 items) ----
  {
    id: 'hair_spiky',
    slot: 'hair',
    nameVi: 'Tóc Gai Mặc Định',
    nameEn: 'Default Spiky',
    rarity: 'common',
    priceGems: 0,
    priceDust: 0,
    defaultOwned: true,
    descVi: 'Kiểu tóc năng động quen thuộc của Lumi.',
    descEn: 'Lumi\'s signature energetic spiky hair.'
  },
  {
    id: 'hair_cyber_bob',
    slot: 'hair',
    nameVi: 'Tóc Bob Cyber',
    nameEn: 'Cyber Bob',
    rarity: 'rare',
    priceGems: 220,
    priceDust: 80,
    descVi: 'Đường cắt neon sắc sảo chuẩn tương lai.',
    descEn: 'Sleek neon-edged bob cut from the future.'
  },
  {
    id: 'hair_royal_long',
    slot: 'hair',
    nameVi: 'Tóc Dài Hoàng Gia',
    nameEn: 'Royal Long',
    rarity: 'rare',
    priceGems: 260,
    priceDust: 95,
    descVi: 'Mái tóc dài óng ả đầy khí chất quý tộc.',
    descEn: 'Flowing regal locks fit for a sovereign.'
  },
  {
    id: 'hair_flame_crown',
    slot: 'hair',
    nameVi: 'Tóc Vương Miện Lửa',
    nameEn: 'Flame Crown Hair',
    rarity: 'mythic',
    priceGems: 620,
    priceDust: 220,
    descVi: 'Ngọn lửa huyền thoại bùng cháy trên đỉnh đầu.',
    descEn: 'A mythic blaze curling into a living crown.'
  },
  {
    id: 'hair_wizard_hat',
    slot: 'hair',
    nameVi: 'Mũ Pháp Sư Ánh Sao',
    nameEn: 'Starlight Wizard Hat',
    rarity: 'rare',
    priceGems: 290,
    priceDust: 100,
    descVi: 'Chiếc mũ phù thủy chóp nhọn điểm sao vàng.',
    descEn: 'A pointed mage hat dotted with golden stars.'
  },
  {
    id: 'hair_twin_buns',
    slot: 'hair',
    nameVi: 'Tóc Búi Đôi Đáng Yêu',
    nameEn: 'Chibi Twin Buns',
    rarity: 'common',
    priceGems: 140,
    priceDust: 45,
    descVi: 'Hai búi tóc tròn xinh phong cách chibi.',
    descEn: 'Playful rounded double buns for Lumi.'
  },

  // ---- OUTFIT (4 items) ----
  {
    id: 'outfit_classic_cloak',
    slot: 'outfit',
    nameVi: 'Áo Choàng Cổ Điển',
    nameEn: 'Classic Cloak',
    rarity: 'common',
    priceGems: 0,
    priceDust: 0,
    defaultOwned: true,
    descVi: 'Chiếc áo choàng lữ hành bí ẩn đầy duyên dáng.',
    descEn: 'A timeless traveler cloak with golden trim.'
  },
  {
    id: 'outfit_neon_hoodie',
    slot: 'outfit',
    nameVi: 'Hoodie Neon',
    nameEn: 'Neon Hoodie',
    rarity: 'rare',
    priceGems: 240,
    priceDust: 85,
    descVi: 'Phong cách đường phố cyberpunk cực chất.',
    descEn: 'Streetwear hoodie wired with glowing seams.'
  },
  {
    id: 'outfit_archmage_robe',
    slot: 'outfit',
    nameVi: 'Áo Choàng Đại Pháp Sư',
    nameEn: 'Archmage Robe',
    rarity: 'rare',
    priceGems: 320,
    priceDust: 110,
    descVi: 'Thêu cổ ngữ ánh sao dành cho bậc thầy phép thuật.',
    descEn: 'Runic mantle stitched with starlight thread.'
  },
  {
    id: 'outfit_golden_tarot',
    slot: 'outfit',
    nameVi: 'Bộ Tarot Hoàng Kim',
    nameEn: 'Golden Tarot Suit',
    rarity: 'mythic',
    priceGems: 720,
    priceDust: 250,
    descVi: 'Lễ phục tối thượng chạm vàng của định mệnh.',
    descEn: 'Sovereign gold-plated regalia of the Arcana.'
  },
  {
    id: 'outfit_adventurer',
    slot: 'outfit',
    nameVi: 'Áo Nhà Thám Hiểm',
    nameEn: 'Adventurer Tunic',
    rarity: 'common',
    priceGems: 160,
    priceDust: 55,
    descVi: 'Trang phục da nhẹ với khăn choàng xanh năng động.',
    descEn: 'Light traveler tunic with a bright cyan scarf.'
  },
  {
    id: 'outfit_royal_suit',
    slot: 'outfit',
    nameVi: 'Lễ Phục Hoàng Gia',
    nameEn: 'Royal Sovereign Coat',
    rarity: 'rare',
    priceGems: 350,
    priceDust: 120,
    descVi: 'Áo khoác cổ cao viền vàng sang trọng.',
    descEn: 'Tailored royal coat trimmed in shining gold.'
  },

  // ---- ACCESSORY (6 items) ----
  {
    id: 'acc_none',
    slot: 'accessory',
    nameVi: 'Không Có',
    nameEn: 'None',
    rarity: 'common',
    priceGems: 0,
    priceDust: 0,
    defaultOwned: true,
    descVi: 'Giản dị không đeo phụ kiện.',
    descEn: 'Keep it clean with no accessory.'
  },
  {
    id: 'acc_shades',
    slot: 'accessory',
    nameVi: 'Kính Râm Ngầu',
    nameEn: 'Shades',
    rarity: 'common',
    priceGems: 120,
    priceDust: 40,
    descVi: 'Đeo vào là tăng 200% độ ngầu.',
    descEn: 'Instant +200% cool factor.'
  },
  {
    id: 'acc_cat_ears',
    slot: 'accessory',
    nameVi: 'Tai Mèo',
    nameEn: 'Cat Ears',
    rarity: 'rare',
    priceGems: 200,
    priceDust: 70,
    descVi: 'Đôi tai mèo tinh nghịch siêu đáng yêu.',
    descEn: 'Playful cyber-plush cat ears.'
  },
  {
    id: 'acc_star_crown',
    slot: 'accessory',
    nameVi: 'Vương Miện Sao',
    nameEn: 'Star Crown',
    rarity: 'rare',
    priceGems: 300,
    priceDust: 100,
    descVi: 'Chiếc vương miện nhỏ lấp lánh ánh sao.',
    descEn: 'A delicate crown forged from fallen stars.'
  },
  {
    id: 'acc_halo',
    slot: 'accessory',
    nameVi: 'Vòng Hào Quang',
    nameEn: 'Halo',
    rarity: 'mythic',
    priceGems: 520,
    priceDust: 180,
    descVi: 'Hào quang thần thánh lơ lửng trên đầu.',
    descEn: 'A radiant floating ring of pure light.'
  },
  {
    id: 'acc_floating_book',
    slot: 'accessory',
    nameVi: 'Sách Ma Thuật Bay',
    nameEn: 'Floating Book',
    rarity: 'mythic',
    priceGems: 580,
    priceDust: 200,
    descVi: 'Cuốn cổ thư tự động lật trang bên cạnh.',
    descEn: 'An ancient grimoire orbiting quietly nearby.'
  },
  {
    id: 'acc_gold_headphones',
    slot: 'accessory',
    nameVi: 'Tai Nghe Vàng Gold',
    nameEn: 'Golden Headphones',
    rarity: 'rare',
    priceGems: 250,
    priceDust: 85,
    descVi: 'Tai nghe beat chất lừ phát sáng khi nghe nhạc.',
    descEn: 'Sleek golden studio headphones glowing to the beat.'
  },
  {
    id: 'acc_round_glasses',
    slot: 'accessory',
    nameVi: 'Kính Tròn Học Giả',
    nameEn: 'Scholar Glasses',
    rarity: 'common',
    priceGems: 110,
    priceDust: 35,
    descVi: 'Gọng kính tròn tri thức đầy đáng yêu.',
    descEn: 'Cute round wireframe scholar glasses.'
  },

  // ---- EFFECT (6 items) ----
  {
    id: 'fx_none',
    slot: 'effect',
    nameVi: 'Không Có',
    nameEn: 'None',
    rarity: 'common',
    priceGems: 0,
    priceDust: 0,
    defaultOwned: true,
    cssClass: '',
    descVi: 'Không bật hào quang hiệu ứng.',
    descEn: 'No ambient aura effect.'
  },
  {
    id: 'fx_sparkle',
    slot: 'effect',
    nameVi: 'Lấp Lánh Vàng',
    nameEn: 'Gold Sparkle',
    rarity: 'common',
    priceGems: 150,
    priceDust: 50,
    cssClass: 'fx-sparkle',
    descVi: 'Những hạt bụi vàng lung linh quanh bot.',
    descEn: 'Shimmering golden dust drifting around.'
  },
  {
    id: 'fx_mist',
    slot: 'effect',
    nameVi: 'Sương Tím Huyền Ảo',
    nameEn: 'Violet Mist',
    rarity: 'rare',
    priceGems: 260,
    priceDust: 90,
    cssClass: 'fx-mist',
    descVi: 'Làn sương tím bí ẩn đầy ma mị.',
    descEn: 'Mystic violet vapor swirling softly.'
  },
  {
    id: 'fx_arc',
    slot: 'effect',
    nameVi: 'Tia Điện Xanh',
    nameEn: 'Electric Arc',
    rarity: 'rare',
    priceGems: 290,
    priceDust: 100,
    cssClass: 'fx-arc',
    descVi: 'Tia chớp năng lượng giật quanh viền.',
    descEn: 'Crackling high-voltage arcs around the bot.'
  },
  {
    id: 'fx_petals',
    slot: 'effect',
    nameVi: 'Cánh Hoa Rơi',
    nameEn: 'Falling Petals',
    rarity: 'rare',
    priceGems: 280,
    priceDust: 95,
    cssClass: 'fx-petals',
    descVi: 'Cánh hoa anh đào rơi nhẹ nhàng lãng mạn.',
    descEn: 'Gentle sakura petals drifting down.'
  },
  {
    id: 'fx_cosmic',
    slot: 'effect',
    nameVi: 'Vòng Vũ Trụ',
    nameEn: 'Cosmic Ring',
    rarity: 'mythic',
    priceGems: 680,
    priceDust: 240,
    cssClass: 'fx-cosmic',
    descVi: 'Vòng tinh vân xoay tròn chuẩn thần thoại.',
    descEn: 'A rotating astral ring of mythic energy.'
  },
  {
    id: 'fx_cyan_aura',
    slot: 'effect',
    nameVi: 'Hào Quang Cyan',
    nameEn: 'Cyan Aura',
    rarity: 'rare',
    priceGems: 270,
    priceDust: 90,
    cssClass: 'fx-arc',
    descVi: 'Vòng năng lượng xanh dương dịu mắt quanh Lumi.',
    descEn: 'Soothing radiant cyan aura circling Lumi.'
  },
  {
    id: 'fx_floating_stars',
    slot: 'effect',
    nameVi: 'Sao Bay Lấp Lánh',
    nameEn: 'Floating Stars',
    rarity: 'rare',
    priceGems: 310,
    priceDust: 105,
    cssClass: 'fx-sparkle',
    descVi: 'Những ngôi sao vàng nhỏ xoay quanh nhân vật.',
    descEn: 'Tiny golden stars floating gracefully nearby.'
  },

  // ---- PALETTE (4 items) ----
  {
    id: 'pal_midnight_gold',
    slot: 'palette',
    nameVi: 'Vàng Đêm Huyền Bí',
    nameEn: 'Midnight Gold',
    rarity: 'common',
    priceGems: 0,
    priceDust: 0,
    defaultOwned: true,
    colors: { primary: '#1e1b2e', glow: '#fbbf24', eye: '#fef08a' },
    descVi: 'Tông đen tím ánh vàng Tarot sang trọng.',
    descEn: 'Tarot obsidian paired with radiant gold.'
  },
  {
    id: 'pal_cyber_cyan',
    slot: 'palette',
    nameVi: 'Xanh Cyber Neon',
    nameEn: 'Cyber Cyan',
    rarity: 'rare',
    priceGems: 180,
    priceDust: 65,
    colors: { primary: '#0f2942', glow: '#22d3ee', eye: '#a5f3fc' },
    descVi: 'Tông xanh điện tử tương lai rực sáng.',
    descEn: 'High-tech deep navy with neon cyan glow.'
  },
  {
    id: 'pal_crimson_myth',
    slot: 'palette',
    nameVi: 'Đỏ Thẫm Thần Thoại',
    nameEn: 'Crimson Myth',
    rarity: 'mythic',
    priceGems: 480,
    priceDust: 170,
    colors: { primary: '#3b0a18', glow: '#fb7185', eye: '#fde047' },
    descVi: 'Tông đỏ ruby quyền lực của thẻ Mythic.',
    descEn: 'Mythic ruby crimson with blazing gold eyes.'
  },
  {
    id: 'pal_sakura_pink',
    slot: 'palette',
    nameVi: 'Hồng Anh Đào',
    nameEn: 'Sakura Pink',
    rarity: 'rare',
    priceGems: 210,
    priceDust: 75,
    colors: { primary: '#4a1d34', glow: '#f472b6', eye: '#fbcfe8' },
    descVi: 'Sắc hồng phấn ngọt ngào đầy mộng mơ.',
    descEn: 'Soft blossom plum with pastel pink glow.'
  },
  {
    id: 'pal_ocean_cyan',
    slot: 'palette',
    nameVi: 'Xanh Đại Dương',
    nameEn: 'Ocean Cyan',
    rarity: 'common',
    priceGems: 140,
    priceDust: 50,
    colors: { primary: '#13314a', glow: '#38bdf8', eye: '#e0f2fe' },
    descVi: 'Tông xanh biển sâu trong trẻo mát mắt.',
    descEn: 'Deep ocean blue paired with crisp sky cyan.'
  },
  {
    id: 'pal_sunset_gold',
    slot: 'palette',
    nameVi: 'Hoàng Hôn Vàng',
    nameEn: 'Sunset Gold',
    rarity: 'rare',
    priceGems: 240,
    priceDust: 85,
    colors: { primary: '#3d1c3d', glow: '#fb923c', eye: '#fde047' },
    descVi: 'Sắc tím cam rực rỡ của buổi chiều hoàng hôn.',
    descEn: 'Warm plum and sunset amber with bright gold eyes.'
  },

  // ---- FACE (6 items) ----
  {
    id: 'face_normal',
    slot: 'face',
    nameVi: 'Tự Nhiên',
    nameEn: 'Normal',
    rarity: 'common',
    priceGems: 0,
    priceDust: 0,
    defaultOwned: true,
    expr: 'normal',
    descVi: 'Đôi mắt tròn tinh anh vui vẻ.',
    descEn: 'Bright friendly eyes.'
  },
  {
    id: 'face_wink',
    slot: 'face',
    nameVi: 'Nháy Mắt',
    nameEn: 'Wink',
    rarity: 'common',
    priceGems: 90,
    priceDust: 30,
    expr: 'wink',
    descVi: 'Nháy mắt tinh nghịch chào người chơi.',
    descEn: 'A playful wink.'
  },
  {
    id: 'face_cool',
    slot: 'face',
    nameVi: 'Điềm Tĩnh Ngầu',
    nameEn: 'Cool',
    rarity: 'common',
    priceGems: 110,
    priceDust: 40,
    expr: 'cool',
    descVi: 'Ánh mắt lạnh lùng đầy bản lĩnh.',
    descEn: 'Composed and unbothered.'
  },
  {
    id: 'face_smug',
    slot: 'face',
    nameVi: 'Cười Đắc Ý',
    nameEn: 'Smug',
    rarity: 'rare',
    priceGems: 170,
    priceDust: 60,
    expr: 'smug',
    descVi: 'Biểu cảm "biết hết rồi nhé" cực duyên.',
    descEn: 'That unmistakable "I knew it" grin.'
  },
  {
    id: 'face_starry',
    slot: 'face',
    nameVi: 'Mắt Sao Lấp Lánh',
    nameEn: 'Starry',
    rarity: 'rare',
    priceGems: 200,
    priceDust: 70,
    expr: 'starry',
    descVi: 'Ánh mắt bùng nổ mỗi khi quay trúng đồ hiếm!',
    descEn: 'Wide-eyed sparkle for epic pulls!'
  },
  {
    id: 'face_sleepy',
    slot: 'face',
    nameVi: 'Buồn Ngủ',
    nameEn: 'Sleepy',
    rarity: 'common',
    priceGems: 100,
    priceDust: 35,
    expr: 'sleepy',
    descVi: 'Đôi mắt lim dim dễ thương lúc nửa đêm.',
    descEn: 'Cozy late-night half-lidded eyes.'
  },
  {
    id: 'face_blush',
    slot: 'face',
    nameVi: 'Má Hồng Vui Vẻ',
    nameEn: 'Rosy Smile',
    rarity: 'common',
    priceGems: 120,
    priceDust: 40,
    expr: 'blush',
    descVi: 'Nụ cười ấm áp kèm đôi má ửng hồng.',
    descEn: 'A warm grin with cute rosy cheeks.'
  },
  {
    id: 'face_surprised',
    slot: 'face',
    nameVi: 'Ngạc Nhiên Tròn Xoe',
    nameEn: 'Wide-Eyed Surprise',
    rarity: 'rare',
    priceGems: 160,
    priceDust: 55,
    expr: 'surprised',
    descVi: 'Đôi mắt mở to đầy bất ngờ trước thẻ hiếm!',
    descEn: 'Wide amazed eyes for unexpected twists.'
  }
];

export const BOT_ITEM_MAP = new Map(BOT_ITEMS.map(item => [item.id, item]));

export const DEFAULT_EQUIPPED = {
  hair: 'hair_spiky',
  outfit: 'outfit_classic_cloak',
  accessory: 'acc_none',
  effect: 'fx_none',
  palette: 'pal_midnight_gold',
  face: 'face_normal',
  customColors: {
    primary: '',
    glow: '',
    eye: ''
  }
};

export const BOT_PERSONALITIES = {
  hype: {
    id: 'hype',
    icon: '🔥',
    nameVi: 'Nhiệt Huyết',
    nameEn: 'Hype',
    descVi: 'Sôi nổi, cổ vũ hết mình, mê gacha nổ hũ!',
    descEn: 'Energetic cheerleader obsessed with epic pulls!',
    promptVi: 'Giọng điệu sôi nổi, nhiệt huyết, cổ vũ người chơi cực kỳ tích cực, dùng emoji vui nhộn.',
    promptEn: 'Upbeat, hyped-up, enthusiastic sidekick cheering the player on with playful energy.'
  },
  sassy: {
    id: 'sassy',
    icon: '😏',
    nameVi: 'Cà Khịa',
    nameEn: 'Sassy',
    descVi: 'Dí dỏm, xéo xắt đáng yêu, chuyên bắt bẻ vui.',
    descEn: 'Witty, playfully sarcastic, loves teasing your luck.',
    promptVi: 'Giọng điệu lém lỉnh, cà khịa nhẹ nhàng hài hước nhưng vẫn thương người chơi.',
    promptEn: 'Playfully sarcastic, witty, charmingly teasing while staying supportive.'
  },
  mystic: {
    id: 'mystic',
    icon: '🔮',
    nameVi: 'Huyền Bí',
    nameEn: 'Mystic',
    descVi: 'Trầm tĩnh như nhà tiên tri Tarot, nói lời sâu sắc.',
    descEn: 'Enigmatic Tarot oracle speaking in poetic omens.',
    promptVi: 'Giọng điệu bí ẩn, tiên tri, đầy chất thơ và liên tưởng tới định mệnh, các vì sao, bài Tarot.',
    promptEn: 'Poetic, enigmatic Tarot oracle speaking of fate, starlight, and hidden threads.'
  }
};

export const CARD_SELL_VALUES = {
  common: { gems: 30, dust: 10 },
  mid: { gems: 70, dust: 25 },
  rare: { gems: 180, dust: 60 },
  myth: { gems: 500, dust: 150 },
  mythic: { gems: 500, dust: 150 }
};

export function getCardSellValue(tier = 'common') {
  const key = String(tier || 'common').toLowerCase();
  if (key === 'mythic') return CARD_SELL_VALUES.mythic;
  return CARD_SELL_VALUES[key] || CARD_SELL_VALUES.common;
}

export const BOT_RECIPES = [
  {
    id: 'forge_heart_potion',
    icon: '🧪',
    nameVi: 'Rèn Bình Hồi Tim',
    nameEn: 'Forge Heart Potion',
    descVi: 'Đổi 1 thẻ COMMON + 20 Dust lấy 1 Bình Hồi Tim.',
    descEn: 'Trade 1 COMMON card + 20 Dust for 1 Heart Potion.',
    requiredRarity: 'common',
    requiredCards: 1,
    dustCost: 20,
    reward: { type: 'heart_potion', qty: 1 }
  },
  {
    id: 'forge_luck_charm',
    icon: '🍀',
    nameVi: 'Rèn Bùa May Mắn',
    nameEn: 'Forge Luck Charm',
    descVi: 'Đổi 2 thẻ (bất kỳ) + 40 Dust lấy 1 Bùa Sơ Cấp (+2% Luck).',
    descEn: 'Trade 2 cards (any) + 40 Dust for 1 Novice Luck Charm.',
    requiredRarity: 'any',
    requiredCards: 2,
    dustCost: 40,
    reward: { type: 'charm_basic', qty: 1 }
  },
  {
    id: 'forge_ticket_x10',
    icon: '🎟️',
    nameVi: 'Rèn Vé Quay X10',
    nameEn: 'Forge 10X Ticket',
    descVi: 'Đổi 3 thẻ (bất kỳ) + 120 Dust lấy 1 Vé Quay X10.',
    descEn: 'Trade 3 cards (any) + 120 Dust for 1 10X Spin Ticket.',
    requiredRarity: 'any',
    requiredCards: 3,
    dustCost: 120,
    reward: { type: 'ticket_x10', qty: 1 }
  },
  {
    id: 'forge_fx_cosmic',
    icon: '🌌',
    nameVi: 'Rèn Hiệu Ứng Vòng Vũ Trụ',
    nameEn: 'Forge Cosmic Ring FX',
    descVi: 'Đổi 2 thẻ (RARE/MYTHIC) + 100 Dust mở khóa Vòng Vũ Trụ cho Bot.',
    descEn: 'Trade 2 RARE+ cards + 100 Dust to unlock Cosmic Ring FX.',
    requiredRarity: 'rare_plus',
    requiredCards: 2,
    dustCost: 100,
    reward: { type: 'bot_item', itemId: 'fx_cosmic' }
  },
  {
    id: 'forge_acc_halo',
    icon: '😇',
    nameVi: 'Rèn Vòng Hào Quang',
    nameEn: 'Forge Bot Halo',
    descVi: 'Đổi 1 thẻ RARE/MYTHIC + 80 Dust mở khóa Halo cho Bot.',
    descEn: 'Trade 1 RARE+ card + 80 Dust to unlock the Bot Halo.',
    requiredRarity: 'rare_plus',
    requiredCards: 1,
    dustCost: 80,
    reward: { type: 'bot_item', itemId: 'acc_halo' }
  }
];

export const CLASH_ARENAS = [
  {
    id: 'philosophy',
    icon: '🏛️',
    labelVi: 'Tranh biện Triết học',
    labelEn: 'Philosophy Debate',
    promptVi: 'Sân khấu tranh biện triết học đầy sâu cay và hài hước về ý nghĩa cuộc đời.'
  },
  {
    id: 'magic',
    icon: '🔮',
    labelVi: 'Đấu trường Phép thuật',
    labelEn: 'Magic Arena',
    promptVi: 'Đấu trường phép thuật bùng nổ ánh sáng, thần chú và màn lật kèo ngoạn mục.'
  },
  {
    id: 'social',
    icon: '📱',
    labelVi: 'Tấu hài Mạng xã hội',
    labelEn: 'Social Media Roast',
    promptVi: 'Trận đấu khẩu viral trên mạng xã hội với comment bão like và drama hài hước.'
  },
  {
    id: 'legend',
    icon: '👑',
    labelVi: 'Ai mới là Huyền thoại?',
    labelEn: 'Who is the True Legend?',
    promptVi: 'Đấu trường tối thượng so kè thành tựu, khí chất và độ ảnh hưởng xuyên thời gian.'
  }
];

export const BOT_MASTERY_CHANCES = [15, 30, 45, 60, 75, 90];

export function getBotInterventionChance(level = 0) {
  const clamped = Math.max(0, Math.min(5, Math.floor(Number(level) || 0)));
  return BOT_MASTERY_CHANCES[clamped];
}
