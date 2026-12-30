/**
 * @file StoryModel.js
 * @description Story Generator logic with LLM API (OpenAI, Gemini, Claude)
 * and rich bilingual Offline Fallback Template Engine.
 */

import { TG } from './UserProfileModel.js';

export const DEF_MODELS = {
  gemini: 'gemini-3.8-flash',
  openai: 'gpt-4o-mini',
  claude: 'claude-3-5-haiku-20241022'
};

export const ALL_MINI_GAME_IDS = [
  'dino_runner',
  'green_zone_timing',
  'puzzle_unlock',
  'rhythm_catcher',
  'mash_clash',
  'lockpick_dial'
];

export const RARITY_STORY_CONFIG = {
  common: { chapters: 1, choices: 2, minGames: 0, maxGames: 1 },
  mid: { chapters: 2, choices: 3, minGames: 1, maxGames: 2 },
  rare: { chapters: 3, choices: 4, minGames: 2, maxGames: 3 },
  myth: { chapters: 4, choices: 4, minGames: 3, maxGames: 4 }
};

export function getRarityStoryConfig(tier, card = null) {
  const isLimit = Boolean(card && (card.isSecretRecipe || card.isLimitCard));
  const t = String(tier || (card && card.tier) || 'common').toLowerCase();
  if (isLimit || t === 'myth' || t === 'mythic') {
    const base = { ...RARITY_STORY_CONFIG.myth };
    if (isLimit && card && Array.isArray(card.miniGames) && card.miniGames.length > 0) {
      base.chapters = Math.max(4, Math.min(5, card.miniGames.length));
      base.maxGames = Math.max(base.maxGames, Math.min(4, card.miniGames.length));
    }
    return base;
  }
  if (t === 'rare') return { ...RARITY_STORY_CONFIG.rare };
  if (t === 'mid') return { ...RARITY_STORY_CONFIG.mid };
  return { ...RARITY_STORY_CONFIG.common };
}

export const STORY_RANDOM_SEEDS = {
  hooks: [
    'a malfunctioning pocket watch drops the traveler mid-ceremony',
    'a misdelivered sealed scroll forces an impossible alliance',
    'a sudden eclipse reverses who is supposed to be the mentor',
    'an overheard tavern wager drags both figures into a chase',
    'a vanished heirloom turns a routine meeting into a heist',
    'a rogue courier delivers tomorrow\'s newspaper five decades early',
    'a broken bridge traps rival minds on the same rainy ferry',
    'an uninvited street musician predicts the climax before Act I ends',
    'a counterfeit map sends the expedition straight into forbidden ground',
    'a midnight power outage / lantern blackout triggers a confession'
  ],
  twists: [
    'the supposed villain was trying to stop a bigger disaster',
    'the target already knows the traveler is from another era',
    'the famous quote was actually a misheard joke',
    'a background witness secretly holds the deciding key',
    'the crucial blueprint was drawn on the back of a receipt',
    'two parallel versions of the event collide for thirty seconds',
    'the deadline was moved up by half a day without warning',
    'the lock opens only if someone deliberately makes the wrong move first'
  ],
  themes: [
    'clockwork heist', 'stormy border crossing', 'royal banquet sabotage',
    'underground archive mystery', 'rooftop duel at dusk', 'festival masquerade',
    'forbidden library race', 'high-stakes court debate', 'lost expedition rescue',
    'neon-era time glitch', 'harbor smuggling chase', 'moonlit observatory pact'
  ]
};

export function pickSmartMiniGame(text = '', card = null, usedGames = new Set(), slotIdx = 0) {
  if (
    card &&
    (card.isSecretRecipe || card.isLimitCard || card.tier === 'myth') &&
    Array.isArray(card.miniGames) &&
    card.miniGames.length > 0
  ) {
    const valid = card.miniGames.filter(g => ALL_MINI_GAME_IDS.includes(g));
    if (valid.length > 0) return valid[slotIdx % valid.length];
  }

  const hay = `${text} ${(card && card.targetRole) || ''} ${(card && card.desc) || ''} ${(card && card.summary) || ''}`.toLowerCase();
  const scores = {
    dino_runner: 0,
    green_zone_timing: 0,
    puzzle_unlock: 0,
    rhythm_catcher: 0,
    mash_clash: 0,
    lockpick_dial: 0
  };
  const rules = [
    ['dino_runner', /run|flee|chase|escape|sprint|bridge|storm|train|horse|flight|trốn|chạy|đuổi|vượt/],
    ['green_zone_timing', /duel|sword|shoot|aim|debate|persuade|timing|strike|forge|clock|đấu|kiếm|tranh luận|khoảnh khắc|chính xác/],
    ['puzzle_unlock', /code|cipher|math|science|physic|invent|formula|map|archive|secret|library|giải mã|phát minh|bản đồ|khoa học|mật mã/],
    ['rhythm_catcher', /music|song|dance|magic|mana|star|rain|catch|poem|art|festival|nhạc|ma thuật|sao|thơ|hứng|lễ hội/],
    ['mash_clash', /war|battle|gate|army|strength|crowd|wall|fight|smash|champion|chiến|trận|cổng|đè|đánh|quân/],
    ['lockpick_dial', /vault|lock|spy|steal|heist|palace|hack|drawer|key|infiltrat|khóa|điệp viên|đánh cắp|két|mở|đột nhập/]
  ];
  for (const [id, rx] of rules) {
    const matches = hay.match(new RegExp(rx.source, 'gi'));
    scores[id] = matches ? matches.length * 2 : 0;
  }

  // Prefer unused games with highest lore fit, with slight randomized tie-break
  const candidates = ALL_MINI_GAME_IDS
    .filter(id => !usedGames.has(id))
    .map(id => ({ id, score: scores[id] + Math.random() * 0.75 }))
    .sort((a, b) => b.score - a.score);

  if (candidates.length > 0) return candidates[0].id;
  return ALL_MINI_GAME_IDS[slotIdx % ALL_MINI_GAME_IDS.length];
}

// Story Tone configs — each tone rewrites the narrator's voice, chapter framing,
// and the Butterfly Effect choice flavour. Used by both the LLM prompt and the
// offline template engine so the tone is consistent even without an API key.
export const STORY_TONE_CONFIG = {
  comedy: {
    label: 'Comedy & Absurd',
    voice: 'wacky, deadpan, sitcom energy; punchlines land on the historical facts',
    ch1: 'a bumbling first meeting where the protagonist trips into the target\'s orbit',
    ch2: 'a farcical misunderstanding that accidentally nudges history',
    ch3: 'the ridiculous revelation — the famous event happened because of a silly mistake',
    choice: 'a piece of hilariously bad advice',
    item: 'a gag cursed item'
  },
  epic: {
    label: 'Epic & Heroic',
    voice: 'grand, mythic, cinematic; sentences build like drumbeats toward destiny',
    ch1: 'a fated convergence under storm-lit skies, two titans of destiny meeting',
    ch2: 'a trial of resolve that forges the legend',
    ch3: 'the majestic revelation — the target\'s triumph was written in the stars',
    choice: 'a bold, heroic gamble',
    item: 'a legendary relic'
  },
  tragic: {
    label: 'Tragic & Melancholic',
    voice: 'somber, bittersweet, elegiac; the cost of history is felt in every line',
    ch1: 'a quiet, sorrowful encounter on the edge of a turning point',
    ch2: 'a heavy choice that leaves an invisible scar on both of them',
    ch3: 'the heartbreaking revelation — the target\'s sacrifice was the price of the event',
    choice: 'a desperate attempt to soften the blow',
    item: 'a mourning keepsake'
  },
  mystery: {
    label: 'Mystery & Thriller',
    voice: 'tense, suspenseful, noir-ish; clues are dropped like breadcrumbs',
    ch1: 'a shadowy first contact where nothing is quite what it seems',
    ch2: 'a web of secrets and red herrings tightening around the target',
    ch3: 'the chilling revelation — the event was engineered by an unseen hand',
    choice: 'a risky, covert move',
    item: 'a cryptic evidence piece'
  }
};

// Tone-specific sentence fragments layered on top of the base STORY_TEMPLATES.
// Each tone keeps the same 3-chapter / 3-choice skeleton but swaps the
// narrator's voice, the choice flavour, and the closing revelation.
// One-sentence tone prefixes prepended to ch1 in the offline template engine.
export const TONE_EN_PREFIX = {
  comedy: 'The narrator grins: ',
  epic: 'The narrator booms: ',
  tragic: 'The narrator whispers, heavy with sorrow: ',
  mystery: 'The narrator murmurs, eyes narrowed: '
};
export const TONE_VI_PREFIX = {
  comedy: 'Người kể chuyện mỉm cười: ',
  epic: 'Người kể chuyện vang lên, như sấm: ',
  tragic: 'Người kể thì thầm, nặng nề bởi nỗi tiếc: ',
  mystery: 'Người kể thì thầm, mắt narrowed: '
};

export const STORY_TONE_FRAGMENTS = {
  comedy: {
    voice: 'The narrator is a deadpan sitcom host who treats every historical milestone like a punchline.',
    ch1: 'The protagonist tumbles into the target\'s orbit with the grace of a drunk accordion.',
    ch2: 'A farcical mix-up of labels, borrowed hats, and one very confused raccoon.',
    ch3: 'The famous event happened because of a silly, well-meant mistake.',
    choice: 'a hilariously bad piece of advice',
    item: 'a gag cursed item'
  },
  epic: {
    voice: 'The narrator is a mythic bard; every sentence is a drumbeat toward destiny.',
    ch1: 'Two titans of destiny converge under storm-lit skies in a fated meeting.',
    ch2: 'A trial of resolve forges the legend against impossible odds.',
    ch3: 'The target\'s triumph was written in the stars by a bold, heroic gamble.',
    choice: 'a bold, heroic gamble',
    item: 'a legendary relic'
  },
  tragic: {
    voice: 'The narrator is an elegiac chronicler; every line carries the weight of what is lost.',
    ch1: 'A quiet, sorrowful encounter on the edge of a great turning point.',
    ch2: 'A heavy choice leaves an invisible scar on both of them.',
    ch3: 'The target\'s sacrifice was the price of the famous event.',
    choice: 'a desperate attempt to soften the blow',
    item: 'a mourning keepsake'
  },
  mystery: {
    voice: 'The narrator is a noir-ish detective dropping clues like breadcrumbs.',
    ch1: 'A shadowy first contact where nothing is quite what it seems.',
    ch2: 'A web of secrets and red herrings tightens around the target.',
    ch3: 'The event was engineered by an unseen hand — and the clues were there all along.',
    choice: 'a risky, covert move',
    item: 'a cryptic evidence piece'
  }
};

export const STORY_TEMPLATES = {
  en: {
    head: [
      "{NU} QUIETLY PRESENT AT {TU}'S MOMENT OF HISTORY",
      "LOCAL {RU} BLAMED FOR {TU}'S FAMOUS BREAKTHROUGH",
      "MULTIVERSE REBOOTS AFTER {RU} {NU} PRESSES THE RED BUTTON"
    ],
    ch1: [
      [
        "{slip} It was all {n} ({who}) had to go on. As {role}, {n} finally crossed paths with {t} ({target_role}, {bc}). The record is clear: {f1} Everything below about {t} is real; the only unusual detail is {n}, standing quietly in the background with the usual baggage: {h}.",
        "Chapter one is simple. {n}, {who}, arrives as {role} in the orbit of {t} ({target_role}, {bc}). Wikipedia puts it plainly: {f1} {n} listened, took notes, and, carrying {h}, felt strangely at home."
      ],
      [
        "{slip} The universe read it, laughed, and delivered {t} ({target_role}, {bc}) instead. {n} ({who}) — {role} by title, disaster by résumé — met {t} carrying {h} and zero plan. For fairness: {f1}",
        "On a Tuesday that was perfectly ordinary until it wasn't, {n} ({who}) tripped through a gap in time and landed in front of {t} ({target_role}). \"I'm your {role},\" {n} announced, mostly because nobody asked. {t} blinked. {f1}"
      ],
      [
        "{slip} The cosmos shredded the slip and fed it to a sentient vending machine, which spat out a portal. {n} ({who}), {role} of questionable cosmic authority, stepped through clutching {h} — and fell into {t}'s world ({target_role}, {bc}). Because even chaos needs a citation: {f1}",
        "Somewhere between breakfast and the heat death of the universe, a golden gacha capsule cracked open above {n} ({who}). Inside: a rift, a map to {t} ({target_role}, {bc}), and a title — {role}. {n} accepted without reading the terms. Background check: {f1}"
      ]
    ],
    ch2: [
      [
        "History gets crowded here. {t} was moving toward {ev}, and {n} — {age} years old, carrying {h} — kept offering sincere, unhelpful help. {f2} The facts hold; only the margins fill with {n}'s well-meaning interference.",
        "Then came the stretch every biography skims. {t} worked steadily toward {ev}; {n}, aged {age}, hovered nearby with {h}, taking the role of {role} very seriously. {f2}"
      ],
      [
        "Then everything went sideways. As {t} prepared for {ev}, {n} — {age}, armed with {h} and the confidence of a {role} — \"helpfully\" rearranged the schedule, swapped two crucial labels, and announced that it was fine. It was not fine. It was, however, historic.",
        "{t} had one job: {ev}. {n} had {h} and an opinion. The combination produced a three-day misunderstanding, one borrowed hat, and a rumor that {t} \"only works with {h} nearby\". {f2}"
      ],
      [
        "At 3:14 a.m. the multiverse hiccupped. {n}, {age} years old and radiating {h} energy, joined {t} in duelling a sentient filing cabinet, signing a treaty with a time-travelling raccoon, and accidentally wiring {ev} through six alternate dimensions.",
        "Gravity took a sabbatical. {t} floated toward {ev} while {n}, powered by {h} and a {role} license, conducted the orchestra of colliding timelines. A dragon arrived to mediate. Nobody asked it to."
      ]
    ],
    ch: [
      [
        "Tell {t} to follow popular opinion and skip the cautious experts.",
        "Urge {t} to decide right now instead of sleeping on it.",
        "Suggest {t} ignore one small, nagging warning sign."
      ],
      [
        "Tell {t} to trust the loudest rumor in town.",
        "Convince {t} to settle the big decision with a coin flip.",
        "Press your lucky keepsake into {t}'s hand: \"it never fails\"."
      ],
      [
        "Hand {t} a glowing multiverse remote and whisper: \"press the red one.\"",
        "Teach {t} your forbidden hobby ritual in the middle of a time storm.",
        "Sell {t} a lifetime warranty on destiny (non-refundable)."
      ]
    ],
    rev: [
      "And here is the quiet revelation hidden in the footnotes of {t}'s Wikipedia page:",
      "Plot twist, buried in the edit history of {t}'s Wikipedia page:",
      "The multiverse finally reveals its secret, carved into {t}'s Wikipedia page by an unseen editor:"
    ],
    cons: [
      [
        "{n}'s nudge toward popular opinion pushed {t} down the exact path that produced {ev}.",
        "{n}'s push for a snap decision made {t} commit that very day — the decision that led straight to {ev}.",
        "{n}'s suggestion to wave off a nagging warning left {t} free to carry on — straight into {ev}."
      ],
      [
        "Because {t} trusted the loudest rumor in town, plans changed overnight; that glorious mistake became {ev}.",
        "The coin landed on its edge, which everyone agreed meant \"yes\". That is how {ev} happened.",
        "The lucky keepsake did nothing — except give {t} the calm confidence to finally go through with {ev}."
      ],
      [
        "The red button rewired reality; the timeline bent and {ev} rewrote itself across seven universes.",
        "The ritual cracked the sky; lightning wrote {t}'s name across the stars and {ev} followed by popular demand.",
        "The warranty activated: destiny was officially insured, so {t} proceeded to {ev} without fear and with negative paperwork."
      ]
    ],
    close: [
      "History records {ev}. It does not record {n}. {n} has made peace with that.",
      "{t} got the credit. {n} got a lifetime of \"you did WHAT?\" and a surprisingly valid reference letter.",
      "The timeline sealed itself shut, the raccoon sent an invoice, and {n} was named Honorary Chaos {role} across forty-two dimensions."
    ],
    items: [
      ["The Megaphone of Unverified Rumors", "Makes any sentence sound true for exactly 12 seconds."],
      ["Coin of Inevitable Edge", "Lands on its edge whenever a historic decision is pending."],
      ["Lucky Keepsake of Misplaced Confidence", "+100% courage, −100% judgment."]
    ],
    sfx: ["", ", Collector's Edition", ", Dimensional Edition"]
  },
  vi: {
    head: [
      "{NU} LẶNG LẼ CÓ MẶT TRONG KHOẢNH KHẮC LỊCH SỬ CỦA {TU}",
      "{RU} ĐỊA PHƯƠNG BỊ CÁO BUỘC GÂY RA BƯỚC ĐỘT PHÁ NỔI TIẾNG CỦA {TU}",
      "ĐA VŨ TRỤ KHỞI ĐỘNG LẠI SAU KHI {RU} {NU} BẤM NÚT ĐỎ"
    ],
    ch1: [
      [
        "{slip} Đó là tất cả những gì {n} ({who}) có trong tay. Trong vai {role}, {n} cuối cùng cũng chạm mặt {t} ({target_role}, {bc}). Hồ sơ ghi rõ: {f1} Mọi điều về {t} dưới đây đều có thật; chi tiết lạ duy nhất là {n} đứng lặng lẽ phía sau, mang theo hành lý quen thuộc: {h}.",
        "Chương đầu rất giản dị. {n}, {who}, xuất hiện với tư cách {role} bên cạnh {t} ({target_role}, {bc}). Bách khoa toàn thư nói thẳng: {f1} {n} lắng nghe, ghi chép, và với món hành lý {h}, bỗng thấy mình ở đúng chỗ."
      ],
      [
        "{slip} Vũ trụ đọc xong, bật cười, rồi giao {t} ({target_role}, {bc}) thay thế. {n} ({who}) — chức danh là {role}, lý lịch là thảm họa — gặp {t} khi đang mang theo {h} và không có kế hoạch nào. Để cho công bằng: {f1}",
        "Vào một ngày thứ Ba bình thường đến mức không còn bình thường, {n} ({who}) vấp qua một khe hở thời gian và rơi ngay trước mặt {t} ({target_role}). \"Tôi là {role} của bạn đây,\" {n} tuyên bố, chủ yếu vì chẳng ai hỏi. {t} chớp mắt. {f1}"
      ],
      [
        "{slip} Vũ trụ xé nát tờ phiếu rồi nhét vào một máy bán hàng tự động có ý thức, và nó nhả ra một cánh cổng. {n} ({who}), {role} với thẩm quyền vũ trụ đáng ngờ, bước qua, tay ôm {h} — và rơi vào thế giới của {t} ({target_role}, {bc}). Vì hỗn loạn cũng cần trích dẫn: {f1}",
        "Giữa bữa sáng và cái chết nhiệt của vũ trụ, một quả trứng gacha bằng vàng nứt ra trên đầu {n} ({who}). Bên trong có một vết nứt không gian, tấm bản đồ dẫn tới {t} ({target_role}, {bc}) và một chức danh: {role}. {n} nhận luôn mà không đọc điều khoản. Lý lịch trích ngang: {f1}"
      ]
    ],
    ch2: [
      [
        "Đến đây lịch sử bắt đầu đông đúc. {t} đang tiến dần tới {ev}, còn {n} — {age} tuổi, mang theo {h} — liên tục đưa ra sự giúp đỡ chân thành nhưng vô dụng. {f2} Sự thật vẫn nguyên vẹn; chỉ có phần lề trang là đầy những can thiệp thiện chí của {n}.",
        "Rồi đến đoạn mà sách tiểu sử nào cũng lướt qua. {t} đều đặn làm việc hướng tới {ev}; {n}, {age} tuổi, lởn vởn gần đó với {h}, đảm nhận vai {role} cực kỳ nghiêm túc. {f2}"
      ],
      [
        "Rồi mọi thứ đi chệch hướng. Khi {t} chuẩn bị cho {ev}, {n} — {age} tuổi, mang theo {h} và sự tự tin của một {role} — \"tốt bụng\" sắp xếp lại lịch trình, hoán đổi hai nhãn quan trọng, rồi tuyên bố mọi chuyện ổn. Không ổn. Nhưng nó đã đi vào lịch sử.",
        "{t} chỉ có một việc: {ev}. {n} có {h} và một ý kiến. Sự kết hợp đó tạo ra ba ngày hiểu lầm, một chiếc mũ mượn, và lời đồn rằng {t} \"chỉ làm việc được khi có {h} ở gần\". {f2}"
      ],
      [
        "3 giờ 14 sáng, đa vũ trụ nấc cụt. {n}, {age} tuổi và tỏa ra năng lượng {h}, cùng {t} đấu tay đôi với một tủ hồ sơ có tri giác, ký hiệp ước với một con gấu mèo du hành thời gian, và vô tình đấu dây {ev} qua sáu chiều không gian song song.",
        "Trọng lực xin nghỉ phép. {t} lơ lửng tiến về {ev} trong khi {n}, chạy bằng {h} và giấy phép {role}, chỉ huy dàn nhạc của những dòng thời gian đang va nhau. Một con rồng xuất hiện để hòa giải. Không ai nhờ nó."
      ]
    ],
    ch: [
      [
        "Bảo {t} nghe theo số đông và bỏ qua các chuyên gia thận trọng.",
        "Giục {t} quyết định ngay thay vì ngủ một đêm suy nghĩ.",
        "Gợi ý {t} bỏ qua một dấu hiệu cảnh báo nhỏ đang làm phiền."
      ],
      [
        "Bảo {t} tin vào lời đồn to nhất thị trấn.",
        "Thuyết phục {t} tung đồng xu để quyết định chuyện hệ trọng.",
        "Nhét món bùa may mắn của bạn vào tay {t}: \"chưa bao giờ hỏng\"."
      ],
      [
        "Đưa cho {t} chiếc điều khiển đa vũ trụ phát sáng và thì thầm: \"bấm nút đỏ đi.\"",
        "Dạy {t} nghi lễ sở thích cấm kỵ của bạn ngay giữa cơn bão thời gian.",
        "Bán cho {t} gói bảo hành định mệnh trọn đời (không hoàn tiền)."
      ]
    ],
    rev: [
      "Và đây là điều bí mật nằm lặng lẽ trong phần chú thích của trang Wikipedia về {t}:",
      "Cú twist nằm sâu trong lịch sử chỉnh sửa trang Wikipedia của {t}:",
      "Đa vũ trụ cuối cùng tiết lộ bí mật, được một biên tập viên vô hình khắc lên trang Wikipedia của {t}:"
    ],
    cons: [
      [
        "Lời khuyên theo số đông của {n} đẩy {t} đi đúng con đường dẫn tới {ev}.",
        "Việc {n} giục quyết định ngay khiến {t} cam kết ngay hôm đó — quyết định dẫn thẳng tới {ev}.",
        "Gợi ý bỏ qua dấu hiệu cảnh báo của {n} để {t} cứ thế tiến lên — thẳng tới {ev}."
      ],
      [
        "Vì {t} tin vào lời đồn to nhất thị trấn, kế hoạch đổi hướng chỉ sau một đêm; sai lầm huy hoàng đó trở thành {ev}.",
        "Đồng xu rơi dựng đứng, và mọi người nhất trí rằng nghĩa là \"có\". Đó là cách {ev} xảy ra.",
        "Món bùa may mắn chẳng làm gì cả — ngoài việc cho {t} đủ bình tĩnh để cuối cùng thực hiện {ev}."
      ],
      [
        "Nút đỏ nối lại thực tại; dòng thời gian cong đi và {ev} tự viết lại qua bảy vũ trụ.",
        "Nghi lễ làm nứt bầu trời; sấm sét viết tên {t} lên các vì sao và {ev} xảy ra theo yêu cầu của đông đảo khán giả.",
        "Bảo hành có hiệu lực: định mệnh chính thức được bảo hiểm, nên {t} tiến tới {ev} mà không sợ gì, kèm một núi giấy tờ âm."
      ]
    ],
    close: [
      "Lịch sử ghi lại {ev}. Lịch sử không ghi lại {n}. {n} đã chấp nhận điều đó.",
      "{t} nhận công trạng. {n} nhận về một đời câu hỏi \"bạn đã làm GÌ cơ?\" và một thư giới thiệu hợp lệ đến bất ngờ.",
      "Dòng thời gian tự đóng lại, con gấu mèo gửi hóa đơn, và {n} được phong Danh Dự {role} Hỗn Loạn tại bốn mươi hai chiều không gian."
    ],
    items: [
      ["Loa Phóng Thanh Tin Đồn Chưa Kiểm Chứng", "Khiến mọi câu nói nghe có vẻ đúng trong đúng 12 giây."],
      ["Đồng Xu Đứng Cạnh Định Mệnh", "Luôn rơi dựng đứng mỗi khi một quyết định lịch sử đang chờ."],
      ["Bùa May Mắn Của Sự Tự Tin Sai Chỗ", "+100% can đảm, −100% phán đoán."]
    ],
    sfx: ["", " (Bản Sưu Tầm)", " (Bản Liên Chiều)"]
  }
};

export class StoryModel {
  constructor() {
    this.storageKey = 'wg_set';
    this.settings = this._loadSettings();
  }

  _loadSettings() {
    try {
      if (typeof localStorage === 'undefined') {
        return {
          provider: 'gemini',
          apiKey: '',
          key: '',
          selectedModel: 'gemini-3.8-flash',
          model: 'gemini-3.8-flash'
        };
      }

      // Check direct individual keys
      const dirProv = localStorage.getItem('provider');
      const dirKey = localStorage.getItem('apiKey');
      const dirModel = localStorage.getItem('selectedModel');

      // Check serialized object storage
      let parsed = {};
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        try { parsed = JSON.parse(raw); } catch (e) {}
      }

      let provider = dirProv || parsed.provider || 'gemini';
      if (provider === 'none') provider = 'gemini';

      const apiKey = (dirKey !== null ? dirKey : (parsed.apiKey || parsed.key || '')).trim();
      const defaultModel = DEF_MODELS[provider] || 'gemini-3.8-flash';
      const selectedModel = dirModel || parsed.selectedModel || parsed.model || defaultModel;

      return {
        provider,
        apiKey,
        key: apiKey,
        selectedModel,
        model: selectedModel
      };
    } catch (e) {
      return {
        provider: 'gemini',
        apiKey: '',
        key: '',
        selectedModel: 'gemini-3.8-flash',
        model: 'gemini-3.8-flash'
      };
    }
  }

  saveSettings(settings) {
    const provider = settings.provider || 'gemini';
    const apiKey = (settings.apiKey !== undefined ? settings.apiKey : (settings.key !== undefined ? settings.key : this.settings.apiKey || '')).trim();
    const selectedModel = settings.selectedModel || settings.model || DEF_MODELS[provider] || 'gemini-3.8-flash';

    this.settings = {
      provider,
      apiKey,
      key: apiKey,
      selectedModel,
      model: selectedModel
    };

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('provider', provider);
        localStorage.setItem('apiKey', apiKey);
        localStorage.setItem('selectedModel', selectedModel);
        localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
      }
    } catch (e) {}

    return this.settings;
  }

  clearSettings() {
    this.settings = {
      provider: 'gemini',
      apiKey: '',
      key: '',
      selectedModel: 'gemini-3.8-flash',
      model: 'gemini-3.8-flash'
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('apiKey');
        localStorage.setItem('provider', 'gemini');
        localStorage.setItem('selectedModel', 'gemini-3.8-flash');
        localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
      }
    } catch (e) {}
    return this.settings;
  }

  getSettings() {
    return this.settings;
  }

  fill(template, values) {
    return template.replace(/\{(\w+)\}/g, (m, k) => (values[k] != null ? values[k] : '')).replace(/\s{2,}/g, ' ').trim();
  }

  buildCtx(card, inp, userProfileModel) {
    const rk = inp.roleKey === 'random'
      ? ['advisor', 'chaos', 'nemesis', 'bystander', 'scammer', 'roommate'][Math.floor(Math.random() * 6)]
      : inp.roleKey;
    const tone = (userProfileModel && typeof userProfileModel.getStoryTone === 'function')
      ? userProfileModel.getStoryTone()
      : 'comedy';
    const band = inp.absurd <= 24 ? 0 : inp.absurd <= 74 ? 1 : 2;
    const rarityCfg = getRarityStoryConfig(card.tier, card);
    const v = {};

    const cleanSummary = (card.summary || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const sentences = cleanSummary.match(/[^.!?]+[.!?]+/g) || [cleanSummary];
    const lim = (x, n) => (x && x.length > n ? x.slice(0, n).replace(/\s+\S*$/, '') + '…' : (x || ''));
    const s1 = lim((sentences[0] || '').trim(), 240);
    const s2 = lim((sentences[1] || '').trim(), 200);

    const targetRole = card.targetRole || (card.dossier && card.dossier.targetRole) || (card.desc ? 'Huyền Thoại ' + card.desc : 'Nhân Vật Lịch Sử');
    const eraEn = userProfileModel.getEraLabel(card.era || inp.era, 'en');
    const eraVi = userProfileModel.getEraLabel(card.era || inp.era, 'vi');
    const ethEn = userProfileModel.getEthnicityLabel(card.ethnicity || inp.ethnicity, inp.ethnicityCustom, 'en');
    const ethVi = userProfileModel.getEthnicityLabel(card.ethnicity || inp.ethnicity, inp.ethnicityCustom, 'vi');
    const relEn = userProfileModel.getReligionLabel(card.religion || inp.religion, 'en');
    const relVi = userProfileModel.getReligionLabel(card.religion || inp.religion, 'vi');

    for (const L of ['en', 'vi']) {
      const roleL = rk === 'custom'
        ? (inp.roleCustom || (L === 'en' ? 'Wildcard' : 'Nhân Vật Bí Ẩn'))
        : userProfileModel.t('role_' + rk);

      const tgMatch = TG.find(x => x[0] === inp.tgender);
      const tg = tgMatch ? (L === 'en' ? tgMatch[1] : tgMatch[2]) : 'Any';
      const cl = card.countryId && card.countryId !== 'any' ? userProfileModel.getCountryLabel(card.countryId, L) : '';
      const reqC = inp.country === 'any' ? (L === 'en' ? 'anywhere' : 'bất kỳ đâu') : userProfileModel.getCountryLabel(inp.country, L);
      const trait = inp.trait || (L === 'en' ? 'none' : 'không có');
      const hobby = inp.hobbies || (L === 'en' ? 'professional napping' : 'ngủ nướng chuyên nghiệp');
      const born = card.birth + (card.death ? '–' + card.death : '');
      const curEra = L === 'vi' ? eraVi : eraEn;
      const curEth = L === 'vi' ? ethVi : ethEn;
      const curRel = L === 'vi' ? relVi : relEn;
      const ev = card.ev
        ? card.ev[L]
        : (L === 'en' ? `the legendary "${card.desc}" chapter of ${card.name}'s life` : `chương đời "${card.desc}" huyền thoại của ${card.name}`);

      const safeName = inp.name || userProfileModel.t('anon');
      v[L] = {
        n: safeName,
        NU: safeName.toUpperCase(),
        t: card.name,
        TU: card.name.toUpperCase(),
        role: roleL,
        RU: roleL.toUpperCase(),
        target_role: targetRole,
        TARGET_ROLE_U: targetRole.toUpperCase(),
        era: curEra,
        target_ethnicity: curEth,
        target_religion: curRel,
        age: inp.age,
        who: L === 'en' ? `${inp.age} years old${inp.gender ? ', ' + inp.gender : ''}` : `${inp.age} tuổi${inp.gender ? ', ' + inp.gender : ''}`,
        bc: born + (cl ? ', ' + cl : ''),
        f1: s1,
        f2: s2,
        ev,
        h: hobby,
        slip: L === 'en'
          ? `Your order slip read: [${tg} · ${curEra} · ${curEth} · ${curRel} · origin: ${reqC} · quirk: ${trait}].`
          : `Phiếu triệu hồi thời gian: [${tg} · ${curEra} · ${curEth} · ${curRel} · xuất thân: ${reqC} · điểm lạ: ${trait}].`
      };
    }

    return { band, v, inp, card, roleKey: rk, tone, rarityCfg };
  }

  _buildMiniGameContextObj(gameId, card, V, L, tone) {
    const isVi = L === 'vi';
    const labels = {
      dino_runner: { en: 'Escape the Collapse', vi: 'Vượt Thoát Sụp Đổ', hintEn: 'Outrun hazards blocking {t}\'s turning point.', hintVi: 'Vượt qua chướng ngại chặn bước ngoặt của {t}.' },
      green_zone_timing: { en: 'Decisive Timing Duel', vi: 'Khoảnh Khắc Quyết Định', hintEn: 'Strike the exact window to sway {ev}.', hintVi: 'Canh đúng thời khắc vàng để xoay chuyển {ev}.' },
      puzzle_unlock: { en: 'Decode the Archive', vi: 'Giải Mã Mật Thư', hintEn: 'Rearrange the shattered clues guarding {t}\'s secret.', hintVi: 'Sắp xếp lại manh mối đang phong tỏa bí mật của {t}.' },
      rhythm_catcher: { en: 'Catch the Echoes', vi: 'Bắt Nhịp Định Mệnh', hintEn: 'Capture the falling signals before the moment fades.', hintVi: 'Hứng lấy tín hiệu đang rơi trước khi thời cơ tan biến.' },
      mash_clash: { en: 'Break the Deadlock', vi: 'Phá Vỡ Thế Bế Tắc', hintEn: 'Force open the barrier standing before {ev}.', hintVi: 'Dùng toàn lực phá rào cản ngay trước {ev}.' },
      lockpick_dial: { en: 'Crack the Sealed Vault', vi: 'Bẻ Khóa Kho Báu Kín', hintEn: 'Align the tumblers to uncover what history hid.', hintVi: 'Căn chỉnh chốt khóa để hé lộ điều lịch sử giấu kín.' }
    };
    const meta = labels[gameId] || labels.green_zone_timing;
    const f = s => this.fill(s, V);
    return {
      gameId,
      missionTitle: isVi ? `${meta.vi} — ${card.name}` : `${meta.en} — ${card.name}`,
      objectiveHint: f(isVi ? meta.hintVi : meta.hintEn),
      winConsequence: f(isVi
        ? `Chiến thắng! {n} và {t} làm chủ tình thế, biến {ev} thành truyền thuyết theo cách khó ngờ nhất.`
        : `Success! {n} and {t} seize the momentum, reshaping {ev} in an unforgettable twist.`),
      loseConsequence: f(isVi
        ? `Trượt nhịp! {t} vẫn phải tự xoay xở trước {ev} khi dấu vết của {n} bị đẩy sang lề lịch sử.`
        : `Missed step! {t} must improvise toward {ev} alone as {n}'s interference slips into the footnotes.`)
    };
  }

  _buildOfflineChapterPool(tone, L) {
    const pools = {
      en: {
        comedy: [
          'A runaway goat steals the briefing scroll from {n} ({who}) right as {t} ({target_role}, {bc}) walks past. Attempting to recover it with {h}, {n} accidentally invents a rumor so convincing that guards salute them both. {f1}',
          '{slip} With zero preparation, {n} shows up holding {h} and tries to whisper sage advice during {t}\'s most serious hour. Instead, {t} mishears it as a battle cry and charges straight toward {ev}. {f2}',
          'At a crowded market stall, {n} and {t} accidentally swap coats, luggage, and destiny notes. Now {t} carries {h} into {ev} while {n} ({role}) has to bluff an entire council of elders.',
          'The timeline glitched into a farce: three suspiciously identical historians appear demanding receipts for {ev}. {n} stalls them with a dramatic monologue while {t} sneaks out the side window.'
        ],
        epic: [
          'Thunder rolls across the horizon as {n} ({who}), sworn {role}, steps beside {t} ({target_role}, {bc}). Carrying {h} like a banner, they confront the rising tide before {ev}. {f1}',
          'The hour of reckoning arrives. Amid banners and breathless silence, {n} presses forward with {t}, refusing to let doubt shatter the road toward {ev}. {f2}',
          'From the ashes of a broken plan rises a daring counterstrike. {t} looks to {n} — age {age}, steady amid the storm — and together they ignite the spark that history will never forget.',
          'Every gate has fallen except one. Under starlight that burns like molten gold, {n} and {t} face the decisive test that seals the legend of {ev}.'
        ],
        tragic: [
          'Rain softens the cobblestones as {n} ({who}) arrives too late to stop the first shadow falling over {t} ({target_role}, {bc}). Only {h} remains as a quiet anchor in the dark. {f1}',
          'The price of {ev} grows heavier by the hour. {n} watches {t} shoulder an unspoken burden while the world outside demands perfection. {f2}',
          'A single letter sits unsealed between them — truth on one side, survival on the other. Neither {n} nor {t} wants to be the one to break the silence.',
          'Lanterns dim one by one as the final bell echoes. {n} whispers a farewell promise to {t}, knowing that remembering is the hardest victory of all.'
        ],
        mystery: [
          'A torn ledger page lands at {n}\'s feet moments before {t} ({target_role}, {bc}) enters the room. Someone altered the record of {ev} — and left a faint mark matching {h}. {f1}',
          'Three witnesses give three impossible stories. {n} ({role}) follows the ink stains beside {t}, uncovering a hidden corridor nobody admitted existed. {f2}',
          'Every clock in the district stops at the same minute. Between ticking shadows, {t} reveals a coded cipher pointing directly toward a betrayal inside their own circle.',
          'The decoy trap springs shut, leaving {n} and {t} face-to-face with the real architect of the plot. One final move decides whether truth escapes before dawn.'
        ]
      },
      vi: {
        comedy: [
          'Một con dê chạy rông giật mất cuộn mật thư của {n} ({who}) đúng lúc {t} ({target_role}, {bc}) bước ngang. Vừa đuổi theo vừa ôm {h}, {n} vô tình tung ra tin đồn thuyết phục đến mức lính gác cũng nghiêm trang chào cả hai. {f1}',
          '{slip} Chưa kịp chuẩn bị gì, {n} lao tới với {h} và thì thầm lời khuyên "chí lý" ngay giữa giây phút nghiêm trọng nhất của {t}. Khổ nỗi {t} nghe nhầm thành hiệu lệnh xung phong lao thẳng vào {ev}. {f2}',
          'Giữa phiên chợ đông nghẹt, {n} và {t} vô tình đổi nhầm áo khoác, hành lý lẫn kế hoạch định mệnh. Giờ {t} mang {h} đi dự {ev}, còn {n} ({role}) phải diễn trò trước cả hội đồng trưởng lão.',
          'Dòng thời gian nấc cụt hài hước: ba sử gia giống hệt nhau bất ngờ xuất hiện đòi hóa đơn cho {ev}. {n} câu giờ bằng một bài diễn văn vô tri trong khi {t} leo cửa sổ trốn mất.'
        ],
        epic: [
          'Sấm rền vang chân trời khi {n} ({who}), trong vai {role}, sát cánh cùng {t} ({target_role}, {bc}). Giương cao {h} như ngọn cờ, cả hai nghênh đón cơn bão lớn ngay trước {ev}. {f1}',
          'Giờ phút định mệnh đã điểm. Giữa cờ bay và sự im lặng nghẹt thở, {n} cùng {t} kiên quyết tiến bước, không để nỗi sợ bóp nghẹt con đường tới {ev}. {f2}',
          'Từ đống tro của kế hoạch cũ bùng lên đòn phản công táo bạo. {t} ngoái nhìn {n} — vững vàng giữa bão tố — và cả hai cùng thắp lên tia lửa đi vào muôn đời.',
          'Mọi cánh cổng đều đã sụp đổ trừ cánh cổng cuối cùng. Dưới bầu trời sao rực sáng như vàng nóng chảy, {n} và {t} đối mặt phép thử làm nên huyền thoại {ev}.'
        ],
        tragic: [
          'Mưa thấm lạnh con đường đá khi {n} ({who}) đến quá muộn để ngăn bóng tối đầu tiên phủ lên {t} ({target_role}, {bc}). Chỉ còn {h} làm điểm tựa lặng lẽ giữa đêm. {f1}',
          'Cái giá của {ev} mỗi lúc một nặng nề hơn. {n} lặng nhìn {t} gồng mình gánh lấy nỗi niềm không thể nói ra, trong khi thế gian ngoài kia chỉ đòi hỏi sự hoàn hảo. {f2}',
          'Một bức thư chưa niêm phong nằm giữa hai người — một bên là sự thật, một bên là sinh tồn. Không ai trong {n} và {t} muốn phá vỡ khoảng lặng nghiệt ngã ấy.',
          'Ánh đèn lồng tắt dần theo hồi chuông cuối. {n} thì thầm lời hứa với {t}, hiểu rằng được nhớ đến đôi khi là chiến thắng đau đớn nhất.'
        ],
        mystery: [
          'Một trang sổ rách rơi ngay dưới chân {n} vài giây trước khi {t} ({target_role}, {bc}) bước vào. Ai đó đã sửa ghi chép về {ev} — và để lại dấu vết liên quan đến {h}. {f1}',
          'Ba nhân chứng kể ba phiên bản hoàn toàn mâu thuẫn. {n} ({role}) lần theo vết mực cùng {t}, phát hiện lối đi ngầm chưa ai từng thừa nhận tồn tại. {f2}',
          'Mọi chiếc đồng hồ trong khu phố đồng loạt đứng im. Giữa bóng tối, {t} đưa ra một đoạn mật mã chỉ thẳng về kẻ phản bội ngay trong vòng tròn tin cậy.',
          'Cái bẫy mồi nhử sập xuống, đẩy {n} và {t} đối diện kẻ giật dây thực sự. Một nước đi cuối cùng sẽ quyết định sự thật có kịp thoát ra trước bình minh.'
        ]
      }
    };
    const langPool = pools[L] || pools.en;
    return langPool[tone] || langPool.comedy;
  }

  _buildOfflineChoicePool(L) {
    if (L === 'vi') {
      return [
        { text: 'Bảo {t} đánh cược theo trực giác và bỏ qua lối mòn cũ.', cons: 'Cú đặt cược liều lĩnh khiến đối thủ trở tay không kịp, mở đường cho {ev}.', item: ['La Bàn Phản Trực Giác', 'Luôn chỉ về hướng đáng sợ nhất nhưng hiệu quả.'] },
        { text: 'Đánh lạc hướng cả hội trường bằng {h} rồi lén đổi kế hoạch.', cons: 'Cả khán phòng náo loạn trong 30 giây vàng — vừa đủ để {t} hoàn tất {ev}.', item: ['Còi Gây Nhiễu Lịch Sử', 'Làm đám đông quay đầu ngay khi bạn cần nhất.'] },
        { text: 'Thuyết phục {t} dùng bản nháp táo bạo nhất thay vì phương án an toàn.', cons: 'Bản nháp tưởng như điên rồ ấy hóa ra chính là chìa khóa làm nên {ev}.', item: ['Cuộn Giấy Nháp Định Mệnh', 'Mọi vết mực loang đều hóa thành ý tưởng thiên tài.'] },
        { text: 'Đề nghị {t} giữ kín lá bài tẩy đến đúng giây cuối cùng.', cons: 'Pha lật kèo ở phút 89 khiến toàn bộ ghi chép về {ev} phải viết lại.', item: ['Con Ấn Thời Gian Nứt', 'Trì hoãn định mệnh đúng 1 nhịp tim.'] },
        { text: 'Tung tin đồn ngược để kẻ địch tự mắc bẫy trước {ev}.', cons: 'Tin đồn lan nhanh hơn lửa rừng và vô tình dọn sạch đường cho {t}.', item: ['Loa Phóng Thanh Tin Đồn', 'Khiến câu nói nào cũng nghe như chân lý trong 12 giây.'] },
        { text: 'Chia sẻ món bùa may mắn của {n} để {t} vững tin bước tới.', cons: 'Món bùa chẳng có phép thuật gì — nhưng sự bình tĩnh ấy tạo nên {ev}.', item: ['Bùa May Mắn Tự Tin', '+100% can đảm, −50% dè chừng.'] }
      ];
    }
    return [
      { text: 'Urge {t} to trust raw instinct and abandon the safe playbook.', cons: 'The bold gamble catches everyone off guard and triggers {ev}.', item: ['Compass of Reckless Instinct', 'Always points toward the scariest workable option.'] },
      { text: 'Distract the entire hall using {h} while swapping the real plan.', cons: 'Thirty glorious seconds of chaos buy {t} the exact opening for {ev}.', item: ['Chrono-Distraction Whistle', 'Turns every head away right when it counts.'] },
      { text: 'Convince {t} to pitch the wildest draft instead of the cautious one.', cons: 'That supposedly absurd draft becomes the defining spark behind {ev}.', item: ['Margin-Note Blueprint', 'Turns coffee stains into suspiciously brilliant plans.'] },
      { text: 'Tell {t} to hold the trump card until the very final heartbeat.', cons: 'The last-second reveal forces history to rewrite the chapter on {ev}.', item: ['Cracked Hourglass Seal', 'Buys one extra heartbeat when destiny blinks.'] },
      { text: 'Plant a decoy rumor so rivals trip over their own trap before {ev}.', cons: 'The rumor spreads like wildfire and accidentally clears the road for {t}.', item: ['Megaphone of Unverified Rumors', 'Makes any sentence sound plausible for 12 seconds.'] },
      { text: 'Hand {t} {n}\'s dubious lucky charm to steady their nerves.', cons: 'The charm does nothing magical — yet that calm confidence seals {ev}.', item: ['Keepsake of Misplaced Confidence', '+100% courage, −50% hesitation.'] }
    ];
  }

  _shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  _toneCh1Prefix(tone, L) {
    const table = L === 'vi' ? TONE_VI_PREFIX : TONE_EN_PREFIX;
    return (table && table[tone]) || (table && table.comedy) || '';
  }

  offlineStory(X) {
    const b = X.band;
    const tone = X.tone || 'comedy';
    const cfg = X.rarityCfg || getRarityStoryConfig(X.card && X.card.tier, X.card);
    const out = {};

    // Select a shared shuffled order of chapters, choices, and smart-matched mini-games
    // so EN and VI stay synchronized in plot beats and choice indices.
    const hookIdx = Math.floor(Math.random() * STORY_RANDOM_SEEDS.hooks.length);
    const chapterIndices = this._shuffle([0, 1, 2, 3]).slice(0, cfg.chapters);
    const choiceIndices = this._shuffle([0, 1, 2, 3, 4, 5]).slice(0, cfg.choices);
    const usedGames = new Set();

    const slotGames = [];
    const targetGamesCount = Math.min(cfg.maxGames, Math.max(cfg.minGames, cfg.chapters - 1));
    for (let i = 0; i < targetGamesCount; i++) {
      const sampleText = `${STORY_RANDOM_SEEDS.hooks[hookIdx]} ${this._buildOfflineChapterPool(tone, 'en')[chapterIndices[i] % 4]}`;
      const gId = pickSmartMiniGame(sampleText, X.card, usedGames, i);
      usedGames.add(gId);
      slotGames.push(gId);
    }

    for (const L of ['en', 'vi']) {
      const V = X.v[L];
      const Tp = STORY_TEMPLATES[L];
      const f = s => this.fill(s, V);
      const tp = this._toneCh1Prefix(tone, L);
      const chPool = this._buildOfflineChapterPool(tone, L);
      const choicePool = this._buildOfflineChoicePool(L);

      const intro = f(L === 'en'
        ? 'A {role} named {n} ({who}) drops into {t}\'s timeline ({target_role}, {bc}) carrying {h}. A twist is already underway — and {n} only has moments to shape how {ev} unfolds.'
        : 'Một {role} tên {n} ({who}) bất ngờ rơi vào dòng thời gian của {t} ({target_role}, {bc}) cùng với {h}. Cú ngoặt đã bắt đầu — và {n} chỉ có vài khoảnh khắc để xoay chuyển {ev}.');

      const chapters = chapterIndices.map((poolIdx, idx) => {
        const raw = chPool[poolIdx % chPool.length];
        const text = (idx === 0 ? tp : '') + f(raw);
        const gameId = slotGames[idx] || null;
        return {
          title: L === 'vi' ? `Chương ${idx + 1}` : `Chapter ${idx + 1}`,
          text,
          miniGameContext: gameId ? this._buildMiniGameContextObj(gameId, X.card, V, L, tone) : null
        };
      });

      const choices = choiceIndices.map(ci => {
        const picked = choicePool[ci % choicePool.length];
        return {
          text: f(picked.text),
          ch3: f(Tp.rev[b] + ' ' + picked.cons + ' ' + Tp.close[b]),
          item: {
            name: picked.item[0] + (Tp.sfx[b] || ''),
            desc: picked.item[1]
          }
        };
      });

      out[L] = {
        headline: f(Tp.head[Math.floor(Math.random() * Tp.head.length)]),
        intro,
        chapters,
        ch1: chapters[0] ? chapters[0].text : '',
        ch2: chapters[1] ? chapters[1].text : (chapters[0] ? chapters[0].text : ''),
        choices,
        miniGames: slotGames
      };
    }

    return out;
  }

  async callLLM(prompt) {
    const { provider, key, apiKey, selectedModel, model } = this.settings;
    const finalKey = (apiKey || key || '').trim();
    const finalModel = selectedModel || model || DEF_MODELS[provider] || 'gemini-3.8-flash';
    const ac = new AbortController();
    const to = setTimeout(() => ac.abort(), 70000);

    try {
      if (provider === 'gemini') {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(finalModel)}:generateContent?key=${encodeURIComponent(finalKey)}`;
        const res = await fetch(url, {
          method: 'POST',
          signal: ac.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 1.0,
              topP: 0.95,
              responseMimeType: 'application/json'
            }
          })
        });
        const j = await res.json();
        if (!res.ok) {
          const e = new Error(j.error && j.error.message ? j.error.message : 'HTTP ' + res.status);
          e.status = res.status;
          throw e;
        }
        return j.candidates[0].content.parts.map(p => p.text).join('');
      }

      if (provider === 'openai') {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          signal: ac.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + finalKey
          },
          body: JSON.stringify({
            model: finalModel,
            temperature: 1.0,
            response_format: { type: 'json_object' },
            messages: [{ role: 'user', content: prompt }]
          })
        });
        const j = await res.json();
        if (!res.ok) {
          const e = new Error(j.error && j.error.message ? j.error.message : 'HTTP ' + res.status);
          e.status = res.status;
          throw e;
        }
        return j.choices[0].message.content;
      }

      if (provider === 'claude') {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: ac.signal,
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': finalKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true'
          },
          body: JSON.stringify({
            model: finalModel,
            max_tokens: 4096,
            temperature: 1.0,
            messages: [{ role: 'user', content: prompt }]
          })
        });
        const j = await res.json();
        if (!res.ok) {
          const e = new Error(j.error && j.error.message ? j.error.message : 'HTTP ' + res.status);
          e.status = res.status;
          throw e;
        }
        return j.content.map(p => p.text || '').join('');
      }

      throw new Error('Unsupported provider: ' + provider);
    } finally {
      clearTimeout(to);
    }
  }

  isStoryValid(o, minChoices = 2) {
    if (!o || !Array.isArray(o.choices) || o.choices.length < minChoices) return false;
    const hasChapters = Array.isArray(o.chapters) && o.chapters.length > 0 && o.chapters.every(ch => ch && typeof ch.text === 'string' && ch.text.trim());
    const hasLegacy = typeof o.ch1 === 'string' && typeof o.ch2 === 'string';
    if (!hasChapters && !hasLegacy) return false;
    return o.choices.slice(0, minChoices).every(c => c && c.text && c.ch3 && c.item && c.item.name);
  }

  _normalizeStoryLocale(rawLocale, X, L, cfg) {
    const fallbackV = X.v[L];
    const usedGames = new Set();
    const rawChapters = Array.isArray(rawLocale.chapters) && rawLocale.chapters.length
      ? rawLocale.chapters
      : [
          { title: L === 'vi' ? 'Chương 1' : 'Chapter 1', text: rawLocale.ch1 || '' },
          rawLocale.ch2 ? { title: L === 'vi' ? 'Chương 2' : 'Chapter 2', text: rawLocale.ch2 } : null
        ].filter(Boolean);

    const chapters = rawChapters.slice(0, cfg.chapters).map((ch, idx) => {
      const text = String(ch.text || '');
      const rawMg = ch.miniGameContext || ch.miniGame || null;
      let gameId = rawMg && ALL_MINI_GAME_IDS.includes(rawMg.gameId) ? rawMg.gameId : null;
      if (idx < cfg.maxGames) {
        if (!gameId || usedGames.has(gameId)) {
          gameId = pickSmartMiniGame(text, X.card, usedGames, idx);
        }
        usedGames.add(gameId);
      } else {
        gameId = null;
      }

      const defaultMg = gameId ? this._buildMiniGameContextObj(gameId, X.card, fallbackV, L, X.tone) : null;
      const miniGameContext = gameId ? {
        gameId,
        missionTitle: (rawMg && rawMg.missionTitle) ? String(rawMg.missionTitle) : defaultMg.missionTitle,
        objectiveHint: (rawMg && rawMg.objectiveHint) ? String(rawMg.objectiveHint) : defaultMg.objectiveHint,
        winConsequence: (rawMg && rawMg.winConsequence) ? String(rawMg.winConsequence) : defaultMg.winConsequence,
        loseConsequence: (rawMg && rawMg.loseConsequence) ? String(rawMg.loseConsequence) : defaultMg.loseConsequence
      } : null;

      return {
        title: String(ch.title || (L === 'vi' ? `Chương ${idx + 1}` : `Chapter ${idx + 1}`)),
        text,
        miniGameContext
      };
    });

    const choices = rawLocale.choices.slice(0, cfg.choices).map(c => ({
      text: String(c.text),
      ch3: String(c.ch3),
      item: {
        name: String(c.item.name),
        desc: String(c.item.desc || '')
      }
    }));

    return {
      headline: String(rawLocale.headline || fallbackV.NU),
      intro: String(rawLocale.intro || ''),
      chapters,
      ch1: chapters[0] ? chapters[0].text : String(rawLocale.ch1 || ''),
      ch2: chapters[1] ? chapters[1].text : (chapters[0] ? chapters[0].text : String(rawLocale.ch2 || '')),
      choices
    };
  }

  async llmStory(X, userProfileModel) {
    const { inp, card, tone } = X;
    const cfg = X.rarityCfg || getRarityStoryConfig(card.tier, card);
    const toneConfig = STORY_TONE_CONFIG[tone] || STORY_TONE_CONFIG.comedy;
    const bands = [
      '0-24 = grounded in real biography; keep details plausible',
      '25-74 = clever time-travel comedy / drama with ironic twists',
      '75-100 = wild magic realism / multiverse layered over real history'
    ];
    const bandDesc = bands[X.band];
    const tgMatch = TG.find(x => x[0] === inp.tgender);
    const tg = tgMatch ? tgMatch[1] : 'Any';
    const sum = (card.summary || '').replace(/\s+/g, ' ').slice(0, 900);

    const seedHook = STORY_RANDOM_SEEDS.hooks[Math.floor(Math.random() * STORY_RANDOM_SEEDS.hooks.length)];
    const seedTwist = STORY_RANDOM_SEEDS.twists[Math.floor(Math.random() * STORY_RANDOM_SEEDS.twists.length)];
    const seedTheme = STORY_RANDOM_SEEDS.themes[Math.floor(Math.random() * STORY_RANDOM_SEEDS.themes.length)];
    const runSeed = Math.random().toString(36).slice(2, 10);

    const targetRole = card.targetRole || (card.dossier && card.dossier.targetRole) || (card.desc ? 'Legend ' + card.desc : 'Historical Figure');
    const eraLabel = userProfileModel.getEraLabel(card.era || inp.era, 'vi');
    const ethnicityLabel = card.ethnicity || (card.dossier && card.dossier.originAndEthnicity) || userProfileModel.getEthnicityLabel(inp.ethnicity, inp.ethnicityCustom, 'vi');
    const religionLabel = card.religion || (card.dossier && card.dossier.religion) || userProfileModel.getReligionLabel(inp.religion, 'vi');

    const payload = {
      run_seed: runSeed,
      creative_theme: seedTheme,
      opening_hook_inspiration: seedHook,
      twist_inspiration: seedTwist,
      rarity_tier: card.tier || 'common',
      required_chapters: cfg.chapters,
      required_choices: cfg.choices,
      target_bio: `${card.name} (${card.birth}${card.death ? '–' + card.death : ' - alive'}): ${card.desc}. ${sum}`,
      target_role: targetRole,
      era: eraLabel,
      target_ethnicity: ethnicityLabel,
      target_religion: religionLabel,
      user_name: inp.name,
      user_role: `${X.v.en.role} (VI: ${X.v.vi.role})`,
      user_hobbies: inp.hobbies || 'unpredictable daydreaming',
      absurdity_percent: inp.absurd,
      story_tone: toneConfig.label,
      allowed_mini_games: ALL_MINI_GAME_IDS
    };

    const prompt = `You are a wildly inventive interactive fiction writer for "Who Are You (WAY) — The Fate Gacha Game".
CRITICAL CREATIVITY RULE (seed: ${runSeed}):
Do NOT use formulaic openings, clichés, or repetitive phrasing. Surprise the reader with a completely fresh scenario inspired by theme "${seedTheme}", hook "${seedHook}", and twist "${seedTwist}" — woven organically into ${card.name}'s real lore, era, and culture.

Write BOTH English ("en") and natural fluent Vietnamese ("vi") with matching chapter & choice order.
Tone: ${toneConfig.label} (${toneConfig.voice}).
Absurdity: ${inp.absurd}/100 (${bandDesc}).
Order-slip flavor: ${tg}, era "${eraLabel}", heritage "${ethnicityLabel}", religion "${religionLabel}", quirk "${inp.trait || 'none'}".

CONTEXT:
${JSON.stringify(payload, null, 2)}

STRUCTURE REQUIREMENTS:
- "intro": 1 tight paragraph (2-4 sentences).
- "chapters": EXACTLY ${cfg.chapters} chapters. Each chapter has:
  - "title": evocative short chapter title
  - "text": 65-100 vivid words advancing the conflict
  - "miniGameContext": choose the MOST DRAMATICALLY FITTING gameId from ${JSON.stringify(ALL_MINI_GAME_IDS)} (prefer distinct gameIds across chapters), with tailored "missionTitle", "objectiveHint", "winConsequence", "loseConsequence".
- "choices": EXACTLY ${cfg.choices} distinct branching player decisions (<= 16 words each). Each has "text", "ch3" (60-90 words revealing how this choice reshaped history), and "item": { "name", "desc" }.

Keep real facts respectful; no sexual or graphic violent content.
Return ONLY valid JSON matching this schema (no markdown fences):
{"en":{"headline":"","intro":"","chapters":[{"title":"","text":"","miniGameContext":{"gameId":"green_zone_timing","missionTitle":"","objectiveHint":"","winConsequence":"","loseConsequence":""}}],"choices":[{"text":"","ch3":"","item":{"name":"","desc":""}}]},"vi":{same structure in Vietnamese}}`;

    const raw = await this.callLLM(prompt);
    const a = raw.indexOf('{');
    const b = raw.lastIndexOf('}');
    if (a < 0 || b < 0) throw new Error('bad JSON');
    const j = JSON.parse(raw.slice(a, b + 1));
    if (!this.isStoryValid(j.en, Math.min(2, cfg.choices)) || !this.isStoryValid(j.vi, Math.min(2, cfg.choices))) {
      throw new Error('incomplete story');
    }

    return {
      en: this._normalizeStoryLocale(j.en, X, 'en', cfg),
      vi: this._normalizeStoryLocale(j.vi, X, 'vi', cfg)
    };
  }

  async generateStory(card, inp, userProfileModel, options = {}) {
    const X = this.buildCtx(card, inp, userProfileModel);
    let story = null;
    let mode = 'offline';
    const forceOffline = Boolean(options && options.forceOffline === true);

    // Refresh settings from storage to ensure latest API key and model selection
    this.settings = this._loadSettings();

    const apiKey = (this.settings.apiKey || this.settings.key || '').trim();
    const provider = this.settings.provider;
    const model = this.settings.selectedModel || this.settings.model || DEF_MODELS[provider] || '';

    if (!forceOffline && provider && provider !== 'none' && apiKey) {
      try {
        story = await this.llmStory(X, userProfileModel);
        mode = provider;
      } catch (err) {
        const wrapped = new Error(err && err.message ? err.message : String(err));
        wrapped.isAiError = true;
        wrapped.provider = provider;
        wrapped.model = model;
        wrapped.status = err && err.status ? err.status : (err && err.name === 'AbortError' ? 'TIMEOUT' : null);
        throw wrapped;
      }
    }

    if (!story) {
      story = this.offlineStory(X);
      mode = 'offline';
    }

    return { story, mode, context: X };
  }

  getSecret2077Entry() {
    const mk = (arr) => ({
      headline: arr[0],
      ch1: arr[1],
      ch2: arr[2],
      ch3: arr[3],
      choice: '—',
      itemName: arr[4],
      itemDesc: arr[5]
    });

    const en = [
      'LOCAL DEVELOPER FROM 2077 REFUSES TO EXPLAIN THE FUTURE',
      'You, aged 2077 years of accumulated browser tabs, appear in the doorway of a very confused present.',
      'You warn everyone about the one bug that will ruin the next century. Nobody listens; they are busy rebasing.',
      'The secret revelation: every historical edit war began with a typo you made at 3 a.m. Everything is, regrettably, your fault.',
      'Stack Overflow of Destiny',
      'Every answer is marked as duplicate. Includes a free time paradox.'
    ];

    const vi = [
      'LẬP TRÌNH VIÊN TỪ NĂM 2077 TỪ CHỐI GIẢI THÍCH TƯƠNG LAI',
      'Bạn, với 2077 năm tích lũy tab trình duyệt, xuất hiện ở ngưỡng cửa của một hiện tại đang rất bối rối.',
      'Bạn cảnh báo mọi người về con bug duy nhất sẽ phá hỏng thế kỷ tới. Không ai nghe; họ đang bận rebase.',
      'Bí mật được tiết lộ: mọi cuộc chiến chỉnh sửa trong lịch sử đều bắt đầu từ một lỗi chính tả bạn gõ lúc 3 giờ sáng. Thật tiếc, mọi thứ đều là lỗi của bạn.',
      'Stack Overflow của Định Mệnh',
      'Mọi câu trả lời đều bị đánh dấu trùng lặp. Tặng kèm một nghịch lý thời gian.'
    ];

    return {
      id: 'secret-2077',
      ts: Date.now(),
      card: {
        name: 'You, from 2077',
        birth: 2077,
        death: null,
        countryId: 'any',
        desc: 'Time-traveling developer',
        summary: 'A mysterious figure who knows what the next commit will break.',
        img: null,
        url: 'https://en.wikipedia.org/wiki/Time_travel',
        urlVi: null,
        tier: 'rare',
        score: 100,
        source: 'offline'
      },
      st: { en: mk(en), vi: mk(vi) },
      absurd: 100
    };
  }
}

export default StoryModel;
