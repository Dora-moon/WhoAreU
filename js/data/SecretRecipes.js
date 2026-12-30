/**
 * @file SecretRecipes.js
 * @description Custom MYTHIC / LIMIT card recipes for the WhoAreU Gacha.
 *
 * RECIPE TEMPLATE GUIDE
 * ---------------------
 * Each recipe is a plain object. Add a new Mythic/Limit card by pushing a new
 * object into SECRET_RECIPES below — no other file needs to change.
 *
 * Fields:
 *   id            string   Unique recipe id (used as the inventory card id).
 *   name          string   Short display name (used on the card / roulette).
 *   title         string   Full title shown on the dossier card.
 *   rarity        string   Always "MYTHIC" (displayed with a LIMIT / MYTHIC badge).
 *   conditions    object   Trigger conditions evaluated UNCONDITIONALLY on every 1X spin
 *                          BEFORE normal rarity/pool selection. Omitted keys default to "any".
 *     universe    string   "historical" | "fictional" | "multiverse" | "any"
 *     gender      string   "male" | "female" | "any" | "helicopter" | "washer" | "alien" | "toaster" | "printer"
 *     ethnicity   string   Any ETHNICITIES key (e.g. "jewish", "slavic", "vietnamese") or "any".
 *                          Aliases "vietnam" / "vietnamese" / "vn" / "việt nam" match interchangeably.
 *     country     string   ISO country code (e.g. "VN", "JP", "US") or name ("vietnam") or "any".
 *                          Aliases "vietnam" / "vietnamese" / "vn" / "việt nam" match interchangeably.
 *     religion    string   Any RELIGIONS key (e.g. "buddhism", "christianity", "atheist") or "any".
 *     skinTone    string   Hex "#rrggbb" (or "#rgb") OR "rgb(r, g, b)" — both are normalized
 *                          to lowercase "#rrggbb" before comparing. Use "any" to skip.
 *     era         string | number | { min?: number, max?: number }
 *                          - Numeric year (e.g. 2006 or "2006"): matches when userEra >= recipeEra.
 *                          - Range object (e.g. { min: 1990, max: 2010 }): matches when min <= userEra <= max.
 *                          - String ERAS key (e.g. "century_19"): exact case-insensitive match.
 *                          - "any": matches every era.
 *   dropChance    number   Real probability checked directly on matching spins (NOT gated by a 1% roll).
 *                          Accepts 0..1 (e.g. 0.05 = 5%, 1.0 = 100%). Values > 1 are treated as
 *                          percentages divided by 100 (e.g. 25 => 0.25).
 *   customImage   string   Absolute https:// URL or local path (./... or /assets/...) for the portrait.
 *   customAudio   string   Absolute https:// URL or local path (./... or /assets/...) to an audio file.
 *                          Auto-played when the Limit/Mythic card is pulled with a Mute/Stop toggle.
 *                          Autoplay rejections are caught safely without throwing.
 *   customIntro   string   Short intro line shown on the card and story opening.
 *   goalObjective string   The "quest" objective text passed to the story engine.
 *   miniGames     string[] Ordered array of mini-game keys honored by StoryController in exact order:
 *                          ("dino_runner", "green_zone_timing", "puzzle_unlock",
 *                           "rhythm_catcher", "mash_clash", "lockpick_dial").
 *
 * Notes:
 *   - `customImage` / `customAudio` support https:// URLs and local paths (./ and /assets/).
 *   - Recipes are evaluated in GachaModel.evaluateSecretRecipes() unconditionally on every 1X spin,
 *     and can be previewed immediately via Admin Mode (datmtp12345) -> "Soi Pool Gacha" -> "Force Test Pull".
 */

export const SECRET_RECIPES = [{
        id: 'myth-003-test-custom',
        name: 'Bặc Kéo',
        title: 'Bặc kéo dái nhỏ',
        rarity: 'MYTHIC',
        conditions: {
            universe: 'any',
            gender: 'any',
            ethnicity: 'vietnamese',
            skinTone: 'any',
            era: 'any'
        },
        dropChance: 1.0,
        customImage: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Einstein_1921_by_F_Schmutzer_-_restoration.jpg/440px-Einstein_1921_by_F_Schmutzer_-_restoration.jpg',
        customAudio: '',
        customIntro: 'Một thực thể sẽ gay được nhà phát triển ưu ái thêm vô với mục địch chơi ngu.',
        goalObjective: 'Hoàn thành chuỗi thử thách để xác nhận tham ra ông bố đơn thân.',
        miniGames: ['dino_runner', 'green_zone_timing', 'puzzle_unlock', 'lockpick_dial']
    },
    {
        id: 'myth-001-chronomancer',
        name: 'The Chronomancer',
        title: 'The Chronomancer of the Multiversal Archive',
        rarity: 'MYTHIC',
        conditions: {
            universe: 'multiverse',
            gender: 'any',
            ethnicity: 'any',
            skinTone: 'any',
            era: 'any'
        },
        dropChance: 0.05,
        customImage: '/assets/mythic/chronomancer.png',
        customAudio: '/assets/mythic/chronomancer.mp3',
        customIntro: 'A rogue archivist who stitches timelines back together with pocket-watch thread.',
        goalObjective: 'Recover the missing hour from the Timeline before it collapses.',
        miniGames: ['dino_runner', 'puzzle_unlock', 'rhythm_catcher']
    },
    {
        id: 'myth-002-viet-queens',
        name: 'Lưu Vương',
        title: 'Lưu Vương — The Forgotten Queen of the Mekong',
        rarity: 'MYTHIC',
        conditions: {
            universe: 'historical',
            gender: 'female',
            ethnicity: 'vietnamese',
            skinTone: 'any',
            era: 'any'
        },
        dropChance: 0.08,
        customImage: '/assets/mythic/luu_vuong.png',
        customAudio: '/assets/mythic/luu_vuong.mp3',
        customIntro: 'A queen erased from the official annals, remembered only by the river spirits.',
        goalObjective: 'Help her reclaim her name from the river of forgetting.',
        miniGames: ['green_zone_timing', 'lockpick_dial', 'mash_clash']
    }
];

export default SECRET_RECIPES;