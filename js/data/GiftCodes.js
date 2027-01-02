/**
 * @file GiftCodes.js
 * @description Centralized Gift Code catalog for Who Are You (WAY).
 *
 * ============================================================================
 * GIFT_CODE_TEMPLATE_GUIDE — HƯỚNG DẪN TẠO MÃ GIFT CODE MỚI
 * ============================================================================
 * Để thêm mã quà mới, chỉ cần thêm một object mới vào mảng GIFT_CODES bên dưới
 * (không cần chỉnh sửa bất kỳ file nào khác).
 *
 * Các trường hỗ trợ:
 *  - code        (string, bắt buộc)  : Mã nhập (không phân biệt hoa/thường, sẽ tự chuẩn hóa IN HOA).
 *  - title       (string, bắt buộc)  : Tên ngắn gọn của gói quà.
 *  - description (string, tùy chọn)  : Mô tả hiển thị trong modal / thông báo.
 *  - enabled     (boolean, bắt buộc) : true = đang hoạt động, false = tạm khóa.
 *  - expiresAt   (string|null)       : null = không hết hạn, hoặc 'YYYY-MM-DD' (hết hạn cuối ngày đó).
 *  - rewards     (object, bắt buộc)  : Danh sách phần thưởng:
 *      * gems         (number) : Số lượng Kim Cương / Gem cộng thêm.
 *      * tickets_x10  (number) : Số lượng Vé Quay X10 cộng thêm.
 *      * heartPotions (number) : Số lượng Bình Hồi Tim cộng thêm.
 *      * sp           (number) : Số lượng Điểm Kỹ Năng (Skill Points) cộng thêm.
 *      * charms       (array)  : Mảng bùa may mắn [{ id, count }].
 *                                ID hợp lệ: 'charm_basic' (hoặc alias 'lucky_basic'),
 *                                'charm_advanced', 'charm_x2'.
 *
 * Lưu ý chống nhập trùng:
 *  - Mỗi tài khoản (userId) lưu danh sách mã đã nhận trong `settings_json.redeemedGiftCodes`
 *    (đồng bộ lên Neon DB). Mỗi mã chỉ nhận được 1 lần trên mỗi userId.
 * ============================================================================
 */

export const GIFT_CODE_CHARM_ALIASES = {
    lucky_basic: 'charm_basic',
    lucky_advanced: 'charm_advanced',
    lucky_x2: 'charm_x2',
    charm_basic: 'charm_basic',
    charm_advanced: 'charm_advanced',
    charm_x2: 'charm_x2'
};

export const GIFT_CODES = [{
        code: 'WAY2026',
        title: 'Quà Tân Thủ WAY 2026',
        description: 'Mã quà mẫu dành cho người chơi Who Are You.',
        enabled: true,
        expiresAt: null,
        rewards: {
            gems: 500,
            tickets_x10: 1,
            heartPotions: 1,
            sp: 0,
            charms: [{ id: 'lucky_basic', count: 1 }]
        }
    },
    {
        code: 'TRUONGCON',
        title: 'Đặc Quyền Cinematic TRUONGCON',
        description: 'Mở khóa đoạn phim cinematic đặc biệt TRUONGCON kèm quà tặng.',
        enabled: true,
        repeatable: true,
        expiresAt: null,
        cinematicVideo: 'js/data/assets/giftcodes/truongcon/cinematic.mp4',
        cinematicPoster: 'js/data/assets/giftcodes/truongcon/poster.webp',
        rewards: {
            gems: 300,
            tickets_x10: 1,
            heartPotions: 0,
            sp: 0,
            charms: []
        }
    }
];

export function normalizeGiftCode(raw) {
    return String(raw || '').trim().toUpperCase();
}

export function findGiftCode(rawCode) {
    const normalized = normalizeGiftCode(rawCode);
    if (!normalized) return null;
    return GIFT_CODES.find(entry => entry && normalizeGiftCode(entry.code) === normalized) || null;
}

export function isGiftCodeExpired(entry, now = new Date()) {
    if (!entry || !entry.expiresAt) return false;
    const raw = String(entry.expiresAt).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
    const [y, m, d] = raw.split('-').map(Number);
    const endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999);
    return now.getTime() > endOfDay.getTime();
}

export function resolveGiftCharmId(rawId) {
    const key = String(rawId || '').trim().toLowerCase();
    return GIFT_CODE_CHARM_ALIASES[key] || null;
}

export function formatGiftRewardsSummary(rewards, isVi = true) {
    if (!rewards || typeof rewards !== 'object') return '';
    const parts = [];
    if (Number(rewards.gems) > 0) parts.push(`+${Number(rewards.gems).toLocaleString('en-US')} 💎`);
    if (Number(rewards.tickets_x10) > 0) parts.push(`+${Number(rewards.tickets_x10)} 🎟️ ${isVi ? 'Vé X10' : '10X Ticket'}`);
    if (Number(rewards.heartPotions) > 0) parts.push(`+${Number(rewards.heartPotions)} 🧪 ${isVi ? 'Bình Tim' : 'Heart Potion'}`);
    if (Number(rewards.sp) > 0) parts.push(`+${Number(rewards.sp)} SP`);
    if (Array.isArray(rewards.charms)) {
        rewards.charms.forEach(c => {
            if (!c || !c.id) return;
            const count = Math.max(1, Math.floor(Number(c.count) || 1));
            const resolved = resolveGiftCharmId(c.id);
            const label = resolved === 'charm_x2' ?
                (isVi ? 'Bùa x2 Luck' : 'x2 Luck Charm') :
                resolved === 'charm_advanced' ?
                (isVi ? 'Bùa Cao Cấp' : 'Greater Charm') :
                (isVi ? 'Bùa Sơ Cấp' : 'Novice Charm');
            parts.push(`+${count} 🍀 ${label}`);
        });
    }
    return parts.join(' · ');
}

export default GIFT_CODES;