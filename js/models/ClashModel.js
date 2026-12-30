/**
 * @file ClashModel.js
 * @description AI Clash Arena (Đấu Khẩu 2 Thẻ Nâng Cấp):
 * - Reuses the exact same AI Provider, Model & API Key from StoryModel settings.
 * - Provides transparent AI error propagation (no silent fallback).
 * - Generates vivid 3-round back-and-forth banter + crowd reaction + Winner & MVP Quote.
 */

import { CLASH_ARENAS } from '../data/BotItems.js';
import { DEF_MODELS } from './StoryModel.js';

export const CLASH_BONUS_GEMS = 25;

export class ClashModel {
  constructor({ storyModel = null, userProfileModel = null } = {}) {
    this.storyModel = storyModel;
    this.userProfileModel = userProfileModel;
  }

  getActiveAiInfo() {
    if (this.storyModel && typeof this.storyModel._loadSettings === 'function') {
      this.storyModel.settings = this.storyModel._loadSettings();
    }
    const st = (this.storyModel && typeof this.storyModel.getSettings === 'function')
      ? this.storyModel.getSettings()
      : { provider: 'gemini', apiKey: '', selectedModel: DEF_MODELS.gemini };
    const provider = st.provider || 'gemini';
    const model = st.selectedModel || st.model || DEF_MODELS[provider] || '';
    const apiKey = (st.apiKey || st.key || '').trim();
    const providerNames = { gemini: 'Gemini', openai: 'OpenAI', claude: 'Claude' };
    return {
      provider,
      providerLabel: providerNames[provider] || provider.toUpperCase(),
      model,
      hasApiKey: Boolean(provider && provider !== 'none' && apiKey)
    };
  }

  getArena(arenaId) {
    return CLASH_ARENAS.find(a => a.id === arenaId) || CLASH_ARENAS[0];
  }

  async generateClash(cardA, cardB, { arenaId = 'legend', customTopic = '', lang = 'vi', forceOffline = false } = {}) {
    const isVi = lang === 'vi';
    const arena = this.getArena(arenaId);
    const topicLabel = String(customTopic || '').trim() || (isVi ? arena.labelVi : arena.labelEn);
    const aiInfo = this.getActiveAiInfo();

    if (!forceOffline && aiInfo.hasApiKey && this.storyModel && typeof this.storyModel.callLLM === 'function') {
      try {
        const result = await this._generateOnline(cardA, cardB, topicLabel, arena, isVi);
        return { ...result, mode: 'ai', aiInfo, bonusGems: CLASH_BONUS_GEMS };
      } catch (err) {
        const wrapped = new Error(err && err.message ? err.message : String(err));
        wrapped.isAiError = true;
        wrapped.provider = aiInfo.provider;
        wrapped.model = aiInfo.model;
        wrapped.status = err && err.status ? err.status : (err && err.name === 'AbortError' ? 'TIMEOUT' : null);
        throw wrapped;
      }
    }

    const offline = this.generateOffline(cardA, cardB, topicLabel, isVi);
    return { ...offline, mode: 'offline', aiInfo, bonusGems: CLASH_BONUS_GEMS };
  }

  async _generateOnline(cardA, cardB, topicLabel, arena, isVi) {
    const bioA = `${cardA.name} (${cardA.targetRole || cardA.desc || 'Legend'}, ${(cardA.summary || '').slice(0, 260)})`;
    const bioB = `${cardB.name} (${cardB.targetRole || cardB.desc || 'Legend'}, ${(cardB.summary || '').slice(0, 260)})`;

    const prompt = isVi
      ? `Bạn là bình luận viên siêu hài hước và kịch tính của Đấu Trường WAY. Hãy viết 1 trận ĐẤU KHẨU 3 HIỆP giữa hai nhân vật sau theo đúng tính cách, tiểu sử và vai trò thật của họ:
- Đấu sĩ A: ${bioA}
- Đấu sĩ B: ${bioB}
- Chủ đề / Sân khấu: ${topicLabel} (${arena.promptVi})

Yêu cầu:
- Đúng 3 hiệp (rounds), mỗi hiệp có câu thoại đối đáp gắt & duyên dáng của A, câu phản đòn của B, và 1 phản ứng khán giả (crowd).
- Kết luận rõ người thắng cuộc (winner), tỷ số điểm (scoreText), lý do thuyết phục (verdict), và 1 câu thoại MVP để đời (mvpQuote).
Trả về JSON thuần (không markdown):
{"headline":"","rounds":[{"round":1,"aLine":"","bLine":"","crowd":""},{"round":2,"aLine":"","bLine":"","crowd":""},{"round":3,"aLine":"","bLine":"","crowd":""}],"winner":"","scoreText":"","verdict":"","mvpQuote":""}`
      : `You are a hilarious, dramatic commentator for the WAY Clash Arena. Write a vivid 3-round verbal battle reflecting both fighters' real lore, bio, and roles:
- Fighter A: ${bioA}
- Fighter B: ${bioB}
- Topic / Arena: ${topicLabel}

Return raw JSON only (no markdown):
{"headline":"","rounds":[{"round":1,"aLine":"","bLine":"","crowd":""},{"round":2,"aLine":"","bLine":"","crowd":""},{"round":3,"aLine":"","bLine":"","crowd":""}],"winner":"","scoreText":"","verdict":"","mvpQuote":""}`;

    const raw = await this.storyModel.callLLM(prompt);
    const a = raw.indexOf('{');
    const b = raw.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('Invalid AI JSON response');
    const parsed = JSON.parse(raw.slice(a, b + 1));
    if (!parsed || !Array.isArray(parsed.rounds) || parsed.rounds.length < 1 || !parsed.winner) {
      throw new Error('Incomplete clash battle data');
    }

    return {
      headline: String(parsed.headline || `⚔️ ${cardA.name} VS ${cardB.name}`),
      topic: topicLabel,
      rounds: parsed.rounds.slice(0, 3).map((r, i) => ({
        round: i + 1,
        aLine: String(r.aLine || ''),
        bLine: String(r.bLine || ''),
        crowd: String(r.crowd || '')
      })),
      winner: String(parsed.winner),
      scoreText: String(parsed.scoreText || ''),
      verdict: String(parsed.verdict || ''),
      mvpQuote: String(parsed.mvpQuote || '')
    };
  }

  generateOffline(cardA, cardB, topicLabel, isVi = true) {
    const tierPower = { myth: 98, mythic: 98, rare: 84, mid: 68, common: 54 };
    const pA = (tierPower[String(cardA.tier || 'common').toLowerCase()] || 55) + Math.floor(Math.random() * 20);
    const pB = (tierPower[String(cardB.tier || 'common').toLowerCase()] || 55) + Math.floor(Math.random() * 20);
    const winner = pA >= pB ? cardA : cardB;
    const loser = pA >= pB ? cardB : cardA;
    const roleA = cardA.targetRole || cardA.desc || (isVi ? 'huyền thoại' : 'legend');
    const roleB = cardB.targetRole || cardB.desc || (isVi ? 'huyền thoại' : 'legend');

    if (isVi) {
      return {
        headline: `⚔️ ${cardA.name} VS ${cardB.name}`,
        topic: topicLabel,
        rounds: [
          {
            round: 1,
            aLine: `Ở sân khấu "${topicLabel}" này, ${roleA} như ta bước vào là đủ khiến lịch sử nghiêng mình rồi!`,
            bLine: `Ồ, ${cardA.name} tự tin ghê ha? Nhưng khí chất của ${roleB} mới là thứ làm khán giả nín thở!`,
            crowd: '🔥 Khán đài bùng nổ tiếng hò reo ngay giây đầu tiên!'
          },
          {
            round: 2,
            aLine: `Cứ lục lại tiểu sử đi, dấu ấn của ta vang dội xuyên thời gian không cần PR!`,
            bLine: `Đừng đùa với phong độ hiện tại — một câu phản đòn của ta đủ biến hào quang đó thành meme!`,
            crowd: '😱 "Ối giời ơi, pha cà khịa này quá gắt!"'
          },
          {
            round: 3,
            aLine: `Chốt kèo cuối: định mệnh chỉ nhớ người tạo ra bước ngoặt thật sự!`,
            bLine: `Chính xác — và người đó đang đứng ngay đối diện ngươi đây!`,
            crowd: '👏 Cả đấu trường đứng dậy vỗ tay rần rần!'
          }
        ],
        winner: winner.name,
        scoreText: `${Math.max(pA, pB)} – ${Math.min(pA, pB)}`,
        verdict: `${winner.name} tung cú lập luận chí mạng khiến ${loser.name} không kịp trở tay!`,
        mvpQuote: `"Trong "${topicLabel}", chỉ cần một câu nói đúng thời điểm là đủ hóa thành bất tử." — ${winner.name}`
      };
    }

    return {
      headline: `⚔️ ${cardA.name} VS ${cardB.name}`,
      topic: topicLabel,
      rounds: [
        {
          round: 1,
          aLine: `On the "${topicLabel}" stage, a ${roleA} like me barely needs to speak before history takes notes!`,
          bLine: `Bold opener, ${cardA.name}! Too bad a true ${roleB} steals the spotlight effortlessly.`,
          crowd: '🔥 The crowd erupts from the very first jab!'
        },
        {
          round: 2,
          aLine: `Check the archives — my legacy echoes across centuries without a single rewrite!`,
          bLine: `Careful, legends fade fast when a sharper comeback turns your bio into a meme!`,
          crowd: '😱 "OOOOOH! That counter-roast echoed across timelines!"'
        },
        {
          round: 3,
          aLine: `Final call: destiny only crowns the one who actually bent the era!`,
          bLine: `Couldn't agree more — take a good look at who's holding the crown right now.`,
          crowd: '👏 Standing ovation across the entire arena!'
        }
      ],
      winner: winner.name,
      scoreText: `${Math.max(pA, pB)} – ${Math.min(pA, pB)}`,
      verdict: `${winner.name} delivered the decisive mic-drop, leaving ${loser.name} speechless!`,
      mvpQuote: `"In ${topicLabel}, one unforgettable line makes you eternal." — ${winner.name}`
    };
  }
}

export default ClashModel;
