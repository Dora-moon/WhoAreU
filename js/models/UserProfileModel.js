/**
 * @file UserProfileModel.js
 * @description Handles User Profile, Age, Role, Hobbies, Target Console Parameters,
 * LocalStorage persistence, i18n dictionaries, locks state, and Phase B state
 * (Economy, Skill Tree, Hearts, 7-Day Check-In, Daily & Weekly Quests, Codex).
 */

import {
  TICKET_X10_BASE_PRICE,
  HEART_POTION_PRICE,
  BASE_MAX_HEARTS,
  LUCK_SKILL_MAX_BONUS,
  SHOP_ITEMS,
  SKILL_BRANCHES,
  CHECK_IN_REWARDS,
  DAILY_QUEST_DEFS,
  WEEKLY_QUEST_DEFS,
  getLocalDateKey,
  getISOWeekKey,
  isConsecutiveDay,
  defaultEconomyState,
  defaultSkillTreeState,
  defaultCheckInState,
  defaultDailyQuestsState,
  defaultWeeklyQuestsState,
  defaultBadgesState,
  normalizePhaseBState
} from './PhaseBConstants.js';
import { BADGES, BADGE_MAP } from '../data/Badges.js';
import { normalizeUpgradeState, DEFAULT_UPGRADE_STATE } from './GachaUpgradeModel.js';

// Zero-dependency local canonical tier normalizer (avoids circular import with GachaModel -> ScoringEngine -> UserProfileModel)
function normalizeTier(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'common';
  if (s === 'myth' || s === 'mythic' || s === 'limit') return 'myth';
  if (s === 'legendary' || s === 'legend') return 'legendary';
  if (s === 'epic') return 'epic';
  if (s === 'rare' || s === 'covert') return 'rare';
  if (s === 'uncommon' || s === 'mid' || s === 'classified' || s === 'restricted') return 'uncommon';
  return 'common';
}
import {
  findGiftCode,
  isGiftCodeExpired,
  normalizeGiftCode,
  resolveGiftCharmId,
  formatGiftRewardsSummary
} from '../data/GiftCodes.js';

/**
 * ~195 UN-recognized countries grouped into 6 regions + 'any'.
 * Each entry: [value, labelEn, labelVi, queryEn, queryVi, flag]
 * queryEn/queryVi are used for Wikipedia search queries.
 */
export const WORLD_COUNTRIES = [
  // Default
  ['any', 'Any Country', 'Mọi quốc gia', 'any', 'mọi', '🌍'],
  // Asia
  ['AF', 'Afghanistan', 'Afghanistan', 'Afghan', 'Afghanistan|Afghan', '🇦🇫'],
  ['AM', 'Armenia', 'Armenia', 'Armenian', 'Armenia|Armenian', '🇦🇲'],
  ['AZ', 'Azerbaijan', 'Azerbaijan', 'Azerbaijani', 'Azerbaijan|Azerbaijani', '🇦🇿'],
  ['BH', 'Bahrain', 'Bahrain', 'Bahraini', 'Bahrain|Bahraini', '🇧🇭'],
  ['BD', 'Bangladesh', 'Bangladesh', 'Bangladeshi', 'Bangladesh|Bangladeshi', '🇧🇩'],
  ['BT', 'Bhutan', 'Bhutan', 'Bhutanese', 'Bhutan|Bhutanese', '🇧🇹'],
  ['BN', 'Brunei', 'Brunei', 'Bruneian', 'Brunei|Bruneian', '🇧🇳'],
  ['KH', 'Cambodia', 'Campuchia', 'Cambodian', 'Cambodia|Khmer|Campuchia', '🇰🇭'],
  ['CN', 'China', 'Trung Quốc', 'Chinese', 'Chinese|China|Trung Quốc', '🇨🇳'],
  ['CY', 'Cyprus', 'Síp', 'Cypriot', 'Cyprus|Cypriot|Síp', '🇨🇾'],
  ['GE', 'Georgia', 'Georgia', 'Georgian', 'Georgia|Georgian|Gruzia', '🇬🇪'],
  ['IN', 'India', 'Ấn Độ', 'Indian', 'Indian|India|Ấn Độ', '🇮🇳'],
  ['ID', 'Indonesia', 'Indonesia', 'Indonesian', 'Indonesia|Indonesian', '🇮🇩'],
  ['IR', 'Iran', 'Iran', 'Iranian', 'Iran|Iranian|Persian', '🇮🇷'],
  ['IQ', 'Iraq', 'Iraq', 'Iraqi', 'Iraq|Iraqi', '🇮🇶'],
  ['IL', 'Israel', 'Israel', 'Israeli', 'Israel|Israeli', '🇮🇱'],
  ['JP', 'Japan', 'Nhật Bản', 'Japanese', 'Japanese|Japan|Nhật Bản', '🇯🇵'],
  ['JO', 'Jordan', 'Jordan', 'Jordanian', 'Jordan|Jordanian', '🇯🇴'],
  ['KZ', 'Kazakhstan', 'Kazakhstan', 'Kazakh', 'Kazakhstan|Kazakh', '🇰🇿'],
  ['KW', 'Kuwait', 'Kuwait', 'Kuwaiti', 'Kuwait|Kuwaiti', '🇰🇼'],
  ['KG', 'Kyrgyzstan', 'Kyrgyzstan', 'Kyrgyz', 'Kyrgyzstan|Kyrgyz', '🇰🇬'],
  ['LA', 'Laos', 'Lào', 'Lao', 'Laos|Lao|Lào', '🇱🇦'],
  ['LB', 'Lebanon', 'Liban', 'Lebanese', 'Lebanon|Lebanese|Liban', '🇱🇧'],
  ['MY', 'Malaysia', 'Malaysia', 'Malaysian', 'Malaysia|Malaysian', '🇲🇾'],
  ['MV', 'Maldives', 'Maldives', 'Maldivian', 'Maldives|Maldivian', '🇲🇻'],
  ['MN', 'Mongolia', 'Mông Cổ', 'Mongolian', 'Mongolia|Mongolian|Mông Cổ', '🇲🇳'],
  ['MM', 'Myanmar', 'Myanmar', 'Burmese', 'Myanmar|Burmese|Burma', '🇲🇲'],
  ['NP', 'Nepal', 'Nepal', 'Nepalese', 'Nepal|Nepalese', '🇳🇵'],
  ['KP', 'North Korea', 'Triều Tiên', 'North Korean', 'North Korea|North Korean|DPRK|Triều Tiên', '🇰🇵'],
  ['OM', 'Oman', 'Oman', 'Omani', 'Oman|Omani', '🇴🇲'],
  ['PK', 'Pakistan', 'Pakistan', 'Pakistani', 'Pakistan|Pakistani', '🇵🇰'],
  ['PS', 'Palestine', 'Palestine', 'Palestinian', 'Palestine|Palestinian', '🇵🇸'],
  ['PH', 'Philippines', 'Philippines', 'Filipino', 'Filipino|Philippines|Philippine', '🇵🇭'],
  ['QA', 'Qatar', 'Qatar', 'Qatari', 'Qatar|Qatari', '🇶🇦'],
  ['SA', 'Saudi Arabia', 'Ả Rập Xê Út', 'Saudi Arabian', 'Saudi Arabia|Saudi|Saudi Arabian|Ả Rập Xê Út', '🇸🇦'],
  ['SG', 'Singapore', 'Singapore', 'Singaporean', 'Singapore|Singaporean', '🇸🇬'],
  ['KR', 'South Korea', 'Hàn Quốc', 'South Korean', 'South Korean|Korean|Hàn Quốc', '🇰🇷'],
  ['LK', 'Sri Lanka', 'Sri Lanka', 'Sri Lankan', 'Sri Lanka|Sri Lankan', '🇱🇰'],
  ['SY', 'Syria', 'Syria', 'Syrian', 'Syria|Syrian', '🇸🇾'],
  ['TW', 'Taiwan', 'Đài Loan', 'Taiwanese', 'Taiwan|Taiwanese|Đài Loan', '🇹🇼'],
  ['TJ', 'Tajikistan', 'Tajikistan', 'Tajik', 'Tajikistan|Tajik', '🇹🇯'],
  ['TH', 'Thailand', 'Thái Lan', 'Thai', 'Thai|Thailand|Thái Lan', '🇹🇭'],
  ['TL', 'Timor-Leste', 'Timor-Leste', 'Timorese', 'Timor-Leste|East Timor|Timor Leste', '🇹🇱'],
  ['TR', 'Turkey', 'Thổ Nhĩ Kỳ', 'Turkish', 'Turkish|Turkey|Thổ Nhĩ Kỳ|Türkiye', '🇹🇷'],
  ['TM', 'Turkmenistan', 'Turkmenistan', 'Turkmen', 'Turkmenistan|Turkmen', '🇹🇲'],
  ['AE', 'United Arab Emirates', 'Các Tiểu Vương Quốc Ả Rập Thống Nhất', 'Emirati', 'United Arab Emirates|UAE|Emirati|Tiểu Vương Quốc', '🇦🇪'],
  ['UZ', 'Uzbekistan', 'Uzbekistan', 'Uzbek', 'Uzbekistan|Uzbek', '🇺🇿'],
  ['VN', 'Vietnam', 'Việt Nam', 'Vietnamese', 'Vietnamese|Vietnam|Việt Nam', '🇻🇳'],
  ['YE', 'Yemen', 'Yemen', 'Yemeni', 'Yemen|Yemeni', '🇾🇪'],
  // Europe
  ['AL', 'Albania', 'Albania', 'Albanian', 'Albania|Albanian', '🇦🇱'],
  ['AD', 'Andorra', 'Andorra', 'Andorran', 'Andorra|Andorran', '🇦🇩'],
  ['AT', 'Austria', 'Áo', 'Austrian', 'Austrian|Austria|Áo', '🇦🇹'],
  ['BY', 'Belarus', 'Belarus', 'Belarusian', 'Belarus|Belarusian|Belorussia', '🇧🇾'],
  ['BE', 'Belgium', 'Bỉ', 'Belgian', 'Belgian|Belgium|Bỉ', '🇧🇪'],
  ['BA', 'Bosnia and Herzegovina', 'Bosnia và Herzegovina', 'Bosnian', 'Bosnia|Bosnian|Bosnia and Herzegovina', '🇧🇦'],
  ['BG', 'Bulgaria', 'Bulgaria', 'Bulgarian', 'Bulgaria|Bulgarian', '🇧🇬'],
  ['HR', 'Croatia', 'Croatia', 'Croatian', 'Croatia|Croatian|Hrvatska', '🇭🇷'],
  ['CZ', 'Czech Republic', 'Séc', 'Czech', 'Czech|Czech Republic|Czechia|Séc', '🇨🇿'],
  ['DK', 'Denmark', 'Đan Mạch', 'Danish', 'Danish|Denmark|Đan Mạch', '🇩🇰'],
  ['EE', 'Estonia', 'Estonia', 'Estonian', 'Estonia|Estonian', '🇪🇪'],
  ['FI', 'Finland', 'Phần Lan', 'Finnish', 'Finnish|Finland|Suomi|Phần Lan', '🇫🇮'],
  ['FR', 'France', 'Pháp', 'French', 'French|France|Pháp', '🇫🇷'],
  ['DE', 'Germany', 'Đức', 'German', 'German|Germany|Deutschland|Đức', '🇩🇪'],
  ['GR', 'Greece', 'Hy Lạp', 'Greek', 'Greek|Greece|Hellas|Hy Lạp', '🇬🇷'],
  ['HU', 'Hungary', 'Hungary', 'Hungarian', 'Hungarian|Hungary|Magyarország', '🇭🇺'],
  ['IS', 'Iceland', 'Iceland', 'Icelandic', 'Iceland|Icelandic|Ísland', '🇮🇸'],
  ['IE', 'Ireland', 'Ireland', 'Irish', 'Irish|Ireland|Éire', '🇮🇪'],
  ['IT', 'Italy', 'Ý', 'Italian', 'Italian|Italy|Ý', '🇮🇹'],
  ['XK', 'Kosovo', 'Kosovo', 'Kosovar', 'Kosovo|Kosovar', '🇽🇰'],
  ['LV', 'Latvia', 'Latvia', 'Latvian', 'Latvia|Latvian|Latvija', '🇱🇻'],
  ['LI', 'Liechtenstein', 'Liechtenstein', 'Liechtensteiner', 'Liechtenstein|Liechtensteiner', '🇱🇮'],
  ['LT', 'Lithuania', 'Lithuania', 'Lithuanian', 'Lithuania|Lithuanian|Lietuva', '🇱🇹'],
  ['LU', 'Luxembourg', 'Luxembourg', 'Luxembourger', 'Luxembourg|Luxembourger', '🇱🇺'],
  ['MT', 'Malta', 'Malta', 'Maltese', 'Malta|Maltese', '🇲🇹'],
  ['MD', 'Moldova', 'Moldova', 'Moldovan', 'Moldova|Moldovan', '🇲🇩'],
  ['MC', 'Monaco', 'Monaco', 'Monégasque', 'Monaco|Monégasque', '🇲🇨'],
  ['ME', 'Montenegro', 'Montenegro', 'Montenegrin', 'Montenegro|Montenegrin|Crna Gora', '🇲🇪'],
  ['NL', 'Netherlands', 'Hà Lan', 'Dutch', 'Dutch|Netherlands|Holland|Hà Lan', '🇳🇱'],
  ['MK', 'North Macedonia', 'Bắc Macedonia', 'Macedonian', 'North Macedonia|Macedonian|Bắc Macedonia', '🇲🇰'],
  ['NO', 'Norway', 'Na Uy', 'Norwegian', 'Norwegian|Norway|Norge|Na Uy', '🇳🇴'],
  ['PL', 'Poland', 'Ba Lan', 'Polish', 'Polish|Poland|Ba Lan|Polska', '🇵🇱'],
  ['PT', 'Portugal', 'Bồ Đào Nha', 'Portuguese', 'Portuguese|Portugal|Bồ Đào Nha', '🇵🇹'],
  ['RO', 'Romania', 'Romania', 'Romanian', 'Romanian|Romania|România', '🇷🇴'],
  ['RU', 'Russia', 'Nga', 'Russian', 'Russian|Russia|Soviet|Nga|Rossiya', '🇷🇺'],
  ['SM', 'San Marino', 'San Marino', 'Sammarinese', 'San Marino|Sammarinese', '🇸🇲'],
  ['RS', 'Serbia', 'Serbia', 'Serbian', 'Serbian|Serbia|Srbija', '🇷🇸'],
  ['SK', 'Slovakia', 'Slovakia', 'Slovak', 'Slovak|Slovakia|Slovensko', '🇸🇰'],
  ['SI', 'Slovenia', 'Slovenia', 'Slovenian', 'Slovenian|Slovenia|Slovenija', '🇸🇮'],
  ['ES', 'Spain', 'Tây Ban Nha', 'Spanish', 'Spanish|Spain|Tây Ban Nha|España', '🇪🇸'],
  ['SE', 'Sweden', 'Thụy Điển', 'Swedish', 'Swedish|Sweden|Sverige|Thụy Điển', '🇸🇪'],
  ['CH', 'Switzerland', 'Thụy Sĩ', 'Swiss', 'Swiss|Switzerland|Thụy Sĩ|Swiss Confederation', '🇨🇭'],
  ['UA', 'Ukraine', 'Ukraine', 'Ukrainian', 'Ukrainian|Ukraine|Ukrayina', '🇺🇦'],
  ['GB', 'United Kingdom', 'Vương quốc Anh', 'British', 'British|United Kingdom|UK|England|Scotland|Wales|Vương quốc Anh', '🇬🇧'],
  ['VA', 'Vatican City', 'Vatican', 'Vatican', 'Vatican|Vatican City|Holy See', '🇻🇦'],
  // Americas
  ['AG', 'Antigua and Barbuda', 'Antigua và Barbuda', 'Antiguan', 'Antigua|Barbuda|Antiguan', '🇦🇬'],
  ['AR', 'Argentina', 'Argentina', 'Argentine', 'Argentine|Argentina|Argentinian', '🇦🇷'],
  ['BS', 'Bahamas', 'Bahamas', 'Bahamian', 'Bahamas|Bahamian', '🇧🇸'],
  ['BB', 'Barbados', 'Barbados', 'Barbadian', 'Barbados|Barbadian', '🇧🇧'],
  ['BZ', 'Belize', 'Belize', 'Belizean', 'Belize|Belizean', '🇧🇿'],
  ['BO', 'Bolivia', 'Bolivia', 'Bolivian', 'Bolivian|Bolivia', '🇧🇴'],
  ['BR', 'Brazil', 'Brazil', 'Brazilian', 'Brazilian|Brazil|Brasil', '🇧🇷'],
  ['CA', 'Canada', 'Canada', 'Canadian', 'Canadian|Canada', '🇨🇦'],
  ['CL', 'Chile', 'Chile', 'Chilean', 'Chilean|Chile', '🇨🇱'],
  ['CO', 'Colombia', 'Colombia', 'Colombian', 'Colombian|Colombia', '🇨🇴'],
  ['CR', 'Costa Rica', 'Costa Rica', 'Costa Rican', 'Costa Rica|Costa Rican', '🇨🇷'],
  ['CU', 'Cuba', 'Cuba', 'Cuban', 'Cuban|Cuba', '🇨🇺'],
  ['DM', 'Dominica', 'Dominica', 'Dominican', 'Dominica|Dominican', '🇩🇲'],
  ['DO', 'Dominican Republic', 'Cộng hòa Dominican', 'Dominican', 'Dominican Republic|Dominican|Dominicana', '🇩🇴'],
  ['EC', 'Ecuador', 'Ecuador', 'Ecuadorian', 'Ecuadorian|Ecuador', '🇪🇨'],
  ['SV', 'El Salvador', 'El Salvador', 'Salvadoran', 'El Salvador|Salvadoran|Salvador', '🇸🇻'],
  ['GD', 'Grenada', 'Grenada', 'Grenadian', 'Grenada|Grenadian', '🇬🇩'],
  ['GT', 'Guatemala', 'Guatemala', 'Guatemalan', 'Guatemalan|Guatemala', '🇬🇹'],
  ['GY', 'Guyana', 'Guyana', 'Guyanese', 'Guyana|Guyanese', '🇬🇾'],
  ['HT', 'Haiti', 'Haiti', 'Haitian', 'Haiti|Haitian', '🇭🇹'],
  ['HN', 'Honduras', 'Honduras', 'Honduran', 'Honduran|Honduras', '🇭🇳'],
  ['JM', 'Jamaica', 'Jamaica', 'Jamaican', 'Jamaican|Jamaica', '🇯🇲'],
  ['MX', 'Mexico', 'Mexico', 'Mexican', 'Mexican|Mexico|México', '🇲🇽'],
  ['NI', 'Nicaragua', 'Nicaragua', 'Nicaraguan', 'Nicaragua|Nicaraguan', '🇳🇮'],
  ['PA', 'Panama', 'Panama', 'Panamanian', 'Panama|Panamanian', '🇵🇦'],
  ['PY', 'Paraguay', 'Paraguay', 'Paraguayan', 'Paraguayan|Paraguay', '🇵🇾'],
  ['PE', 'Peru', 'Peru', 'Peruvian', 'Peruvian|Peru|Perú', '🇵🇪'],
  ['KN', 'Saint Kitts and Nevis', 'Saint Kitts và Nevis', 'Kittitian', 'Saint Kitts|Nevis|Kittitian', '🇰🇳'],
  ['LC', 'Saint Lucia', 'Saint Lucia', 'Saint Lucian', 'Saint Lucia|Saint Lucian', '🇱🇨'],
  ['VC', 'Saint Vincent and the Grenadines', 'Saint Vincent và Grenadines', 'Vincentian', 'Saint Vincent|Vincentian|Grenadines', '🇻🇨'],
  ['SR', 'Suriname', 'Suriname', 'Surinamese', 'Suriname|Surinamese', '🇸🇷'],
  ['TT', 'Trinidad and Tobago', 'Trinidad và Tobago', 'Trinidadian', 'Trinidad|Tobago|Trinidadian', '🇹🇹'],
  ['US', 'United States', 'Hoa Kỳ', 'American', 'American|United States|USA|US|Hoa Kỳ', '🇺🇸'],
  ['UY', 'Uruguay', 'Uruguay', 'Uruguayan', 'Uruguayan|Uruguay', '🇺🇾'],
  ['VE', 'Venezuela', 'Venezuela', 'Venezuelan', 'Venezuelan|Venezuela', '🇻🇪'],
  // Africa
  ['DZ', 'Algeria', 'Algeria', 'Algerian', 'Algerian|Algeria', '🇩🇿'],
  ['AO', 'Angola', 'Angola', 'Angolan', 'Angolan|Angola', '🇦🇴'],
  ['BJ', 'Benin', 'Benin', 'Beninese', 'Benin|Beninese', '🇧🇯'],
  ['BW', 'Botswana', 'Botswana', 'Botswanan', 'Botswana|Botswanan', '🇧🇼'],
  ['BF', 'Burkina Faso', 'Burkina Faso', 'Burkinabé', 'Burkina Faso|Burkinabé', '🇧🇫'],
  ['BI', 'Burundi', 'Burundi', 'Burundian', 'Burundi|Burundian', '🇧🇮'],
  ['CV', 'Cabo Verde', 'Cape Verde', 'Cabo Verdean', 'Cabo Verde|Cape Verde|Cabo Verdean', '🇨🇻'],
  ['CM', 'Cameroon', 'Cameroon', 'Cameroonian', 'Cameroon|Cameroonian', '🇨🇲'],
  ['CF', 'Central African Republic', 'Cộng hòa Trung Phi', 'Central African', 'Central African Republic|Central African|CAR', '🇨🇫'],
  ['TD', 'Chad', 'Chad', 'Chadian', 'Chadian|Chad', '🇹🇩'],
  ['KM', 'Comoros', 'Comoros', 'Comoran', 'Comoros|Comoran', '🇰🇲'],
  ['CG', 'Congo', 'Congo', 'Congolese', 'Congo|Congolese|Republic of the Congo', '🇨🇬'],
  ['CD', 'Democratic Republic of the Congo', 'Cộng hòa Dân chủ Congo', 'Congolese', 'Democratic Republic of the Congo|DRC|Congo Kinshasa', '🇨🇩'],
  ['DJ', 'Djibouti', 'Djibouti', 'Djiboutian', 'Djibouti|Djiboutian', '🇩🇯'],
  ['EG', 'Egypt', 'Ai Cập', 'Egyptian', 'Egyptian|Egypt|Ai Cập', '🇪🇬'],
  ['GQ', 'Equatorial Guinea', 'Guinea Xích Đạo', 'Equatorial Guinean', 'Equatorial Guinea|Equatorial Guinean', '🇬🇶'],
  ['ER', 'Eritrea', 'Eritrea', 'Eritrean', 'Eritrea|Eritrean', '🇪🇷'],
  ['SZ', 'Eswatini', 'Eswatini', 'Swazi', 'Eswatini|Swaziland|Swazi', '🇸🇿'],
  ['ET', 'Ethiopia', 'Ethiopia', 'Ethiopian', 'Ethiopian|Ethiopia|Abyssinia', '🇪🇹'],
  ['GA', 'Gabon', 'Gabon', 'Gabonese', 'Gabon|Gabonese', '🇬🇦'],
  ['GM', 'Gambia', 'Gambia', 'Gambian', 'Gambia|Gambian', '🇬🇲'],
  ['GH', 'Ghana', 'Ghana', 'Ghanaian', 'Ghanaian|Ghana', '🇬🇭'],
  ['GN', 'Guinea', 'Guinea', 'Guinean', 'Guinea|Guinean', '🇬🇳'],
  ['GW', 'Guinea-Bissau', 'Guinea-Bissau', 'Bissau-Guinean', 'Guinea-Bissau|Bissau|Guinea Bissau', '🇬🇼'],
  ['CI', 'Ivory Coast', 'Bờ Biển Ngà', 'Ivorian', 'Ivory Coast|Côte d\'Ivoire|Ivorian|Bờ Biển Ngà', '🇨🇮'],
  ['KE', 'Kenya', 'Kenya', 'Kenyan', 'Kenyan|Kenya', '🇰🇪'],
  ['LS', 'Lesotho', 'Lesotho', 'Basotho', 'Lesotho|Basotho', '🇱🇸'],
  ['LR', 'Liberia', 'Liberia', 'Liberian', 'Liberia|Liberian', '🇱🇷'],
  ['LY', 'Libya', 'Libya', 'Libyan', 'Libyan|Libya', '🇱🇾'],
  ['MG', 'Madagascar', 'Madagascar', 'Malagasy', 'Madagascar|Malagasy', '🇲🇬'],
  ['MW', 'Malawi', 'Malawi', 'Malawian', 'Malawi|Malawian', '🇲🇼'],
  ['ML', 'Mali', 'Mali', 'Malian', 'Malian|Mali', '🇲🇱'],
  ['MR', 'Mauritania', 'Mauritania', 'Mauritanian', 'Mauritania|Mauritanian', '🇲🇷'],
  ['MU', 'Mauritius', 'Mauritius', 'Mauritian', 'Mauritius|Mauritian', '🇲🇺'],
  ['MA', 'Morocco', 'Maroc', 'Moroccan', 'Moroccan|Morocco|Maroc|Maghreb', '🇲🇦'],
  ['MZ', 'Mozambique', 'Mozambique', 'Mozambican', 'Mozambican|Mozambique', '🇲🇿'],
  ['NA', 'Namibia', 'Namibia', 'Namibian', 'Namibian|Namibia', '🇳🇦'],
  ['NE', 'Niger', 'Niger', 'Nigerien', 'Niger|Nigerien', '🇳🇪'],
  ['NG', 'Nigeria', 'Nigeria', 'Nigerian', 'Nigerian|Nigeria', '🇳🇬'],
  ['RW', 'Rwanda', 'Rwanda', 'Rwandan', 'Rwandan|Rwanda', '🇷🇼'],
  ['ST', 'Sao Tome and Principe', 'Sao Tome và Principe', 'Sao Tomean', 'Sao Tome|Principe|Sao Tomean', '🇸🇹'],
  ['SN', 'Senegal', 'Senegal', 'Senegalese', 'Senegalese|Senegal', '🇸🇳'],
  ['SC', 'Seychelles', 'Seychelles', 'Seychellois', 'Seychelles|Seychellois', '🇸🇨'],
  ['SL', 'Sierra Leone', 'Sierra Leone', 'Sierra Leonean', 'Sierra Leone|Sierra Leonean', '🇸🇱'],
  ['SO', 'Somalia', 'Somalia', 'Somali', 'Somali|Somalia', '🇸🇴'],
  ['ZA', 'South Africa', 'Nam Phi', 'South African', 'South African|South Africa|Nam Phi', '🇿🇦'],
  ['SS', 'South Sudan', 'Nam Sudan', 'South Sudanese', 'South Sudan|South Sudanese', '🇸🇸'],
  ['SD', 'Sudan', 'Sudan', 'Sudanese', 'Sudanese|Sudan', '🇸🇩'],
  ['TZ', 'Tanzania', 'Tanzania', 'Tanzanian', 'Tanzanian|Tanzania', '🇹🇿'],
  ['TG', 'Togo', 'Togo', 'Togolese', 'Togolese|Togo', '🇹🇬'],
  ['TN', 'Tunisia', 'Tunisia', 'Tunisian', 'Tunisian|Tunisia', '🇹🇳'],
  ['UG', 'Uganda', 'Uganda', 'Ugandan', 'Ugandan|Uganda', '🇺🇬'],
  ['ZM', 'Zambia', 'Zambia', 'Zambian', 'Zambian|Zambia', '🇿🇲'],
  ['ZW', 'Zimbabwe', 'Zimbabwe', 'Zimbabwean', 'Zimbabwean|Zimbabwe', '🇿🇼'],
  // Oceania
  ['AU', 'Australia', 'Úc', 'Australian', 'Australian|Australia|Úc', '🇦🇺'],
  ['FJ', 'Fiji', 'Fiji', 'Fijian', 'Fijian|Fiji', '🇫🇯'],
  ['KI', 'Kiribati', 'Kiribati', 'I-Kiribati', 'Kiribati|I-Kiribati', '🇰🇮'],
  ['MH', 'Marshall Islands', 'Quần đảo Marshall', 'Marshallese', 'Marshall Islands|Marshallese', '🇲🇭'],
  ['FM', 'Micronesia', 'Micronesia', 'Micronesian', 'Micronesia|Micronesian|FSM', '🇫🇲'],
  ['NR', 'Nauru', 'Nauru', 'Nauruan', 'Nauru|Nauruan', '🇳🇷'],
  ['NZ', 'New Zealand', 'New Zealand', 'New Zealander', 'New Zealand|New Zealander|Aotearoa', '🇳🇿'],
  ['PW', 'Palau', 'Palau', 'Palauan', 'Palau|Palauan', '🇵🇼'],
  ['PG', 'Papua New Guinea', 'Papua New Guinea', 'Papua New Guinean', 'Papua New Guinea|Papua New Guinean|PNG', '🇵🇬'],
  ['WS', 'Samoa', 'Samoa', 'Samoan', 'Samoan|Samoa', '🇼🇸'],
  ['SB', 'Solomon Islands', 'Quần đảo Solomon', 'Solomon Islander', 'Solomon Islands|Solomon Islander', '🇸🇧'],
  ['TO', 'Tonga', 'Tonga', 'Tongan', 'Tongan|Tonga', '🇹🇴'],
  ['TV', 'Tuvalu', 'Tuvalu', 'Tuvaluan', 'Tuvalu|Tuvaluan', '🇹🇻'],
  ['VU', 'Vanuatu', 'Vanuatu', 'Ni-Vanuatu', 'Vanuatu|Ni-Vanuatu', '🇻🇺']
];

export const COUNTRIES = WORLD_COUNTRIES;

export const CRX = COUNTRIES.filter(c => c[4]).map(c => [c[0], new RegExp('\\b(' + c[4] + ')\\b', 'i')]);

/**
 * HOBBY_SEMANTIC_MAP — expands player hobbies & traits (VI & EN) into a set of
 * semantic keywords used by the Weighted Similarity Engine (Stage 2).
 * Each hobby/trait maps to a list of lowercase keyword tokens. The scorer counts
 * keyword hits in the candidate's bio/role text to compute m ∈ [0, 1].
 */
export const HOBBY_SEMANTIC_MAP = {
  // --- VI hobbies/traits ---
  'code game': ['programmer', 'computer', 'software', 'engineer', 'inventor', 'game', 'technology', 'kỹ sư', 'nhà phát minh', 'coder', 'điện toán', 'máy tính', 'phần mềm'],
  'lập trình': ['programmer', 'computer', 'software', 'engineer', 'inventor', 'game', 'technology', 'kỹ sư', 'nhà phát minh', 'coder', 'điện toán', 'máy tính'],
  'code': ['programmer', 'computer', 'software', 'engineer', 'inventor', 'technology', 'coder', 'điện toán', 'máy tính', 'phần mềm'],
  'âm nhạc': ['musician', 'composer', 'singer', 'nhạc sĩ', 'ca sĩ', 'music', 'nhạc', 'ca sĩ', 'nhạc sĩ'],
  'nhạc': ['musician', 'composer', 'singer', 'nhạc sĩ', 'ca sĩ', 'music', 'nhạc'],
  'khoa học': ['scientist', 'physicist', 'chemist', 'mathematician', 'nhà khoa học', 'vật lý', 'hóa học', 'toán học'],
  'võ thuật': ['martial artist', 'warrior', 'general', 'soldier', 'tướng', 'võ sư', 'fighter', 'combat', 'kẻ chiến đấu'],
  'đánh nhau': ['martial artist', 'warrior', 'general', 'soldier', 'tướng', 'võ sư', 'fighter', 'combat', 'kẻ chiến đấu'],
  'vẽ': ['painter', 'artist', 'họa sĩ', 'art', 'họa', 'chiến tranh', 'painting'],
  'họa sĩ': ['painter', 'artist', 'họa sĩ', 'art'],
  'thiên văn': ['astronomer', 'astronomy', 'thiên văn', 'ngôi sao', 'vũ trụ', 'cosmos'],
  'văn học': ['writer', 'novel', 'poet', 'nhà văn', 'nhà thơ', 'literature', 'văn học'],
  'thể thao': ['athlete', 'footballer', 'boxer', 'runner', 'thể thao', 'cầu thủ', 'võ sĩ', 'sport'],
  'du lịch': ['explorer', 'traveler', 'thám hiểm', 'du khách', 'voyage', 'exploration'],
  // --- EN hobbies/traits ---
  'programming': ['programmer', 'computer', 'software', 'engineer', 'inventor', 'technology', 'coder', 'software engineer'],
  'coding': ['programmer', 'computer', 'software', 'engineer', 'inventor', 'technology', 'coder'],
  'technology': ['programmer', 'computer', 'software', 'engineer', 'inventor', 'technology', 'tech'],
  'music': ['musician', 'composer', 'singer', 'music', 'song', 'album'],
  'singing': ['singer', 'musician', 'vocal', 'ca sĩ'],
  'science': ['scientist', 'physicist', 'chemist', 'mathematician', 'nhà khoa học', 'research'],
  'physics': ['physicist', 'scientist', 'vật lý', 'quantum', 'relativity'],
  'martial arts': ['martial artist', 'warrior', 'fighter', 'combat', 'kung fu', 'võ thuật'],
  'fighting': ['martial artist', 'warrior', 'fighter', 'combat', 'soldier'],
  'painting': ['painter', 'artist', 'họa sĩ', 'art', 'canvas', 'painting'],
  'astronomy': ['astronomer', 'astronomy', 'thiên văn', 'star', 'cosmos', 'space'],
  'writing': ['writer', 'novel', 'author', 'nhà văn', 'book', 'literature'],
  'sports': ['athlete', 'footballer', 'boxer', 'runner', 'thể thao', 'sport', 'game'],
  'travel': ['explorer', 'traveler', 'thám hiểm', 'voyage', 'journey'],
  'collect': ['collector', 'sưu tầm', 'collecting', 'hoarder'],
  'chess': ['chess', 'cờ', 'strategist', 'tactician', 'board game'],
  'gardening': ['gardener', 'tree', 'plant', 'cây', 'thảo mộc', 'nature'],
  'cooking': ['cook', 'chef', 'bếp', 'nấu ăn', 'food', 'culinary'],
  'photography': ['photographer', 'camera', 'photo', 'ảnh', 'ảnh ảnh'],
  'dance': ['dancer', 'dance', 'múa', 'dancing', 'ballet'],
  'acting': ['actor', 'actress', 'diễn viên', 'acting', 'theater', 'cinema'],
  'filmmaking': ['director', 'film', 'phim', 'cinema', 'đạo diễn'],
  'reading': ['reader', 'book', 'sách', 'reading', 'literature'],
  'gaming': ['gamer', 'game', 'video game', 'trò chơi', 'player'],
};

// Map from a raw hobby string to canonical map keys (fuzzy VI/EN matching).
export const HOBBY_MAP_ALIASES = {
  'code game': ['code game', 'lập trình', 'code', 'programming', 'coding', 'technology'],
  'âm nhạc': ['âm nhạc', 'nhạc', 'music', 'singing'],
  'khoa học': ['khoa học', 'science', 'physics'],
  'võ thuật': ['võ thuật', 'martial arts', 'fighting'],
  'đánh nhau': ['đánh nhau', 'martial arts', 'fighting'],
  'vẽ': ['vẽ', 'họa sĩ', 'painting', 'art'],
  'thiên văn': ['thiên văn', 'astronomy', 'space'],
  'văn học': ['văn học', 'writing', 'literature'],
  'thể thao': ['thể thao', 'sports', 'football'],
  'du lịch': ['du lịch', 'travel', 'exploration'],
  'programming': ['programming', 'coding', 'code game', 'technology'],
  'coding': ['coding', 'programming', 'code game'],
  'technology': ['technology', 'code game', 'programming'],
  'music': ['music', 'âm nhạc', 'nhạc'],
  'singing': ['singing', 'âm nhạc', 'music'],
  'science': ['science', 'khoa học', 'physics'],
  'physics': ['physics', 'science', 'khoa học'],
  'martial arts': ['martial arts', 'võ thuật', 'đánh nhau'],
  'fighting': ['fighting', 'martial arts', 'võ thuật'],
  'painting': ['painting', 'vẽ', 'họa sĩ', 'art'],
  'astronomy': ['astronomy', 'thiên văn', 'space'],
  'writing': ['writing', 'văn học', 'literature'],
  'sports': ['sports', 'thể thao', 'football'],
  'travel': ['travel', 'du lịch', 'exploration'],
  'collect': ['collect', 'sưu tầm', 'collecting'],
  'chess': ['chess', 'cờ', 'strategist'],
  'gardening': ['gardening', 'cây', 'nature'],
  'cooking': ['cooking', 'nấu ăn', 'food', 'chef'],
  'photography': ['photography', 'ảnh', 'camera'],
  'dance': ['dance', 'múa', 'dancing'],
  'acting': ['acting', 'diễn viên', 'actor'],
  'filmmaking': ['filmmaking', 'đạo diễn', 'film'],
  'reading': ['reading', 'sách', 'book'],
  'gaming': ['gaming', 'game', 'video game'],
};

export function hobbyKeywordsFor(inputHobby, trait) {
  const raw = String((inputHobby || '') + ' ' + (trait || '')).trim().toLowerCase();
  if (!raw) return [];
  const keys = new Set();
  // Direct key match.
  if (HOBBY_SEMANTIC_MAP[raw]) keys.add(raw);
  // Alias expansion.
  for (const [alias, expansions] of Object.entries(HOBBY_MAP_ALIASES)) {
    if (raw === alias || raw.includes(alias) || alias.includes(raw)) {
      expansions.forEach(k => keys.add(k));
    }
  }
  // Substring match against known keys.
  for (const key of Object.keys(HOBBY_SEMANTIC_MAP)) {
    if (raw.includes(key) || key.includes(raw)) keys.add(key);
  }
  // Also add raw word tokens as direct keyword matches.
  const tokens = raw.split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2);
  tokens.forEach(t => keys.add(t));
  // Collect all keywords.
  const kw = new Set();
  keys.forEach(k => {
    const list = HOBBY_SEMANTIC_MAP[k];
    if (Array.isArray(list)) list.forEach(x => kw.add(x));
    else kw.add(k);
  });
  tokens.forEach(t => kw.add(t));
  return [...kw];
}

export const ERAS = [
  ['any', 'Any Era / All-Time', 'Mọi kỷ nguyên (Any Era / All-Time)', -3000, 2026],
  ['ancient_medieval', 'Ancient & Medieval (Before 1500)', 'Thời Cổ Đại & Trung Đại (Trước 1500)', -3000, 1499],
  ['century_16_18', '16th – 18th Century (1500 – 1799)', 'Thế kỷ 16 - 18 (1500 – 1799)', 1500, 1799],
  ['century_19', '19th Century (1800 – 1899)', 'Thế kỷ 19 (1800 – 1899)', 1800, 1899],
  ['century_20_early', '20th Century: World Wars & Classic (1900 – 1949)', 'Thế kỷ 20: Thế chiến & Cổ điển (1900 – 1949)', 1900, 1949],
  ['century_20_late', '20th Century: Modern & Retro (1950 – 1999)', 'Thế kỷ 20: Hiện đại & Retro (1950 – 1999)', 1950, 1999],
  ['century_21', '21st Century: Contemporary (2000 – Present)', 'Thế kỷ 21: Đương đại (2000 – Nay)', 2000, 2026]
];

export const ETHNICITIES = [
  ['any', 'Any', 'Mọi nguồn gốc (Any)', ''],
  ['jewish', 'Jewish', 'Người Do Thái (Jewish)', 'Jewish|Jew|Judaism|Hebrew|Do Thái'],
  ['austrian', 'Austrian', 'Người Áo (Austrian)', 'Austrian|Austria|Áo'],
  ['german', 'Germanian', 'Người Đức (Germanian)', 'German|Germanic|Germany|Đức'],
  ['han', 'Han Chinese', 'Người Han (Han Chinese)', 'Han|Chinese|China|Hán|Trung Quốc'],
  ['slavic', 'Slavic', 'Người Slav (Slavic)', 'Slav|Slavic|Russian|Polish|Ukrainian|Czech|Slavơ|Nga|Ba Lan'],
  ['anglo_saxon', 'Anglo-Saxon', 'Người Anglo-Saxon', 'Anglo-Saxon|English|British|Anh'],
  ['roman_italic', 'Italic / Roman', 'Người La Mã / Ý (Italic / Roman)', 'Roman|Italic|Italian|Italy|La Mã|Ý'],
  ['custom', 'Custom Input...', 'Tự nhập tùy chỉnh (Custom Input)...', '']
];

export const RELIGIONS = [
  ['any', 'Any', 'Mọi tín ngưỡng (Any)', ''],
  ['christianity', 'Christianity / Catholic', 'Công giáo / Thiên Chúa giáo (Christianity)', 'Christian|Christianity|Catholic|Protestant|Orthodox|Công giáo|Thiên Chúa giáo|Cơ Đốc'],
  ['islam', 'Islam', 'Hồi giáo (Islam)', 'Islam|Muslim|Sunni|Shia|Hồi giáo|Đạo Hồi'],
  ['buddhism', 'Buddhism', 'Phật giáo (Buddhism)', 'Buddhism|Buddhist|Phật giáo|Đạo Phật'],
  ['judaism', 'Judaism', 'Do Thái giáo (Judaism)', 'Judaism|Jewish|Do Thái giáo'],
  ['atheist', 'Atheist / Secular', 'Vô thần / Triết học (Atheist / Secular)', 'Atheist|Atheism|Secular|Philosophical|Agnostic|Vô thần|Triết học'],
  ['polytheism', 'Polytheism / Pagans', 'Thần thoại / Đa thần (Polytheism / Pagans)', 'Polytheism|Pagan|Mythology|Greek mythology|Norse mythology|Pantheon|Đa thần|Thần thoại']
];

export const UNIVERSES = [
  ['historical', 'Historical Figures (Real History)', 'Lịch sử Thực tế (Nhân vật Lịch sử)'],
  ['fictional', 'Fictional Worlds (Game, Anime, Movies)', 'Thế giới Giả tưởng (Game, Phim, Anime/Hoạt hình)'],
  ['multiverse', 'Multiverse (All Universes)', 'Đa vũ trụ Hỗn hợp (Toàn bộ Vũ trụ)']
];

export const TG = [
  ['any', 'Surprise me / Any', 'Ngẫu nhiên / Bất kỳ'],
  ['male', 'Male', 'Nam'],
  ['female', 'Female', 'Nữ'],
  ['helicopter', 'Apache Helicopter', 'Trực thăng Apache'],
  ['washer', 'Vintage Washing Machine', 'Máy giặt cổ'],
  ['alien', 'Alien Entity', 'Thực thể ngoài hành tinh'],
  ['toaster', 'Sentient Toaster', 'Máy nướng bánh có ý thức'],
  ['printer', 'Haunted Printer', 'Máy in bị ma ám']
];

export const ROLES = ['advisor', 'chaos', 'nemesis', 'bystander', 'scammer', 'roommate'];

export const PRESETS = ['#f6d7c3', '#e8b98f', '#c68642', '#8d5524', '#5c3a21', '#3b2417'];

export const WEIRD = {
  en: [
    'collects left socks',
    'argues with pigeons',
    'keeps a spreadsheet of clouds',
    'whispers to houseplants',
    'speed-reads cereal boxes',
    'hoards expired coupons',
    'narrates life like a nature documentary',
    'knits sweaters for statues',
    'rates sandwiches out of 11',
    'plays chess against a mirror'
  ],
  vi: [
    'sưu tầm tất cả tất lẻ',
    'cãi nhau với bồ câu',
    'lập bảng tính các đám mây',
    'thì thầm với cây cảnh',
    'đọc nhanh hộp ngũ cốc',
    'tích trữ phiếu giảm giá hết hạn',
    'bình luận cuộc sống như phim tài liệu thiên nhiên',
    'đan áo len cho tượng',
    'chấm điểm bánh mì trên thang 11',
    'chơi cờ với chính cái gương'
  ]
};

export const NAMES = {
  en: [
    'Sir Reginald Noodlebottom',
    'Captain Waffle McFlurry',
    'Professor Pigeonwhisper',
    'Lady Zigzag Von Toast',
    'Doctor Sock Gobbler',
    'Count Cheddar Quill'
  ],
  vi: [
    'Nguyễn Văn Lầy',
    'Trần Thị Bánh Bèo',
    'Lê Hoàng Mì Gói',
    'Phạm Quang Trà Đá',
    'Hoàng Thị Cà Phê Muối',
    'Vũ Minh Bánh Mì'
  ]
};

export const I18N = {
  en: {
    title: 'WAY · Who Are You',
    subtitle: 'The Fate Gacha Game',
    invTip: 'Museum of Curiosities',
    gemTip: 'Diamonds & Gems — Earn via Quests or Gift Codes',
    exportedBadge: '📤 Shared / Exported',
    notEnoughGems: '💎 Not enough Gems! (Need {cost} Gems). Complete Quests or redeem a Gift Code!',
    gemBalanceInfo: '💎 Current balance: {gems} Gems. Complete Quests or redeem a Gift Code to earn more!',
    bonusClaimed: '✨ +1600 Gems Daily Bonus claimed! Ready to spin!',
    notEnoughCharacters: '{n} historical candidates loaded, minimum {min} required for spin.',
    notEnoughCharacters10x: '{n} historical candidates loaded, minimum {min} required for 10X spin.',
    langTip: 'Language / Ngôn ngữ',
    themeTip: 'Toggle theme',
    soundTip: 'Toggle sound',
    setTip: 'Settings',
    diceTip: 'Randomize',
    profileTip: 'Your Profile — Traveler',
    profileBtn: 'Profile',
    pull1x: 'SPIN 1X',
    pull10x: 'SPIN 10X',
    multi10xTitle: '⚡ 10X Gacha Pull Results',
    multiPullNote: '10 historical figures summoned from the timeline:',
    inspectBest: 'Inspect Best Pull ★',
    skinPrefix: 'Skin Tone: ',
    yearPrefix: 'Target Birth Year: ',
    absurdPrefix: 'Story Absurdity Level: ',
    dossierTitle: 'WIKI HISTORICAL DOSSIER',
    dossierName: 'Full Name',
    dossierTargetRole: 'Target Role',
    dossierLifespan: 'Lifespan & Era',
    dossierEra: 'Era Filter',
    dossierOrigin: 'Origin & Ethnicity',
    dossierReligion: 'Religion / Beliefs',
    dossierFame: 'Claim to Fame',
    skipAnim: '⏩ Skip Animation',
    vs: 'VS',
    yearsOld: 'years old',
    profileH: '🧑 Your Profile — you are in the story',
    userName: 'Your name',
    ageL: 'Age',
    genderL: 'Gender identity',
    genderPh: 'Pick or type your own',
    hobbiesL: 'Weird hobbies & quirks',
    hobbiesPh: 'e.g. collects expired coupons, argues with pigeons…',
    roleL: 'Historical role',
    customRolePh: 'Type your custom role',
    g_male: 'Male',
    g_female: 'Female',
    g_nb: 'Non-binary',
    g_pns: 'Prefer not to say',
    roleRandom: '🎲 Random',
    roleCustom: '✍️ Custom…',
    role_advisor: 'Grand Advisor',
    role_chaos: 'Chaos Disciple',
    role_nemesis: 'Arch-Nemesis',
    role_bystander: 'Accidental Bystander',
    role_scammer: 'Time-Traveling Scammer',
    role_roommate: 'Unfortunate Roommate',
    targetH: '🎯 Target Attribute Console',
    universeL: 'Universe Scope',
    univ_historical: 'Historical Figures (Real History)',
    univ_fictional: 'Fictional Worlds (Game, Anime, Movies)',
    univ_multiverse: 'Multiverse (All Universes)',
    adminPoolH: '🛠️ Character Pool & Entity Inspector',
    adminPoolTip: 'Open the Admin Pool Inspector (Dev Only)',
    skinL: 'Skin tone (RGB / presets)',
    tgenderL: 'Target gender identity',
    eraL: 'Historical Era / Time Period',
    ethnicityL: 'Ethnicity / Heritage',
    customEthnicityPh: 'Type custom ethnicity...',
    religionL: 'Religion / Beliefs',
    yearL: 'Target birth year',
    countryL: 'Country / origin',
    traitL: 'Custom trait & weird hobby',
    traitPh: 'e.g. collects left socks',
    absurdL: 'Story absurdity',
    abs0: 'Historical Fact',
    abs1: 'Time-Travel Comedy',
    abs2: 'Pure Absurdity',
    absd0: 'Grounded in real Wikipedia facts — the user only sneaks into the margins.',
    absd1: 'Ironic twists and chaotic synergy between you and the target.',
    absd2: 'Multiverse madness: magic and sci-fi layered over a real timeline.',
    storyToneL: 'Story Tone / Thể loại cốt truyện',
    storyTonePh: 'Pick the narrative style',
    tone_comedy: '😂 Comedy & Absurd',
    tone_epic: '⚔️ Epic & Heroic',
    tone_tragic: '😢 Tragic & Melancholic',
    tone_mystery: '🔍 Mystery & Thriller',
    randomAll: '🎲 Gacha Random All',
    unlockAll: '🔓 Unlock all',
    lockOn: 'Locked — Random All keeps this',
    lockOff: 'Unlocked — Random All can change this',
    pull: 'PULL FROM HISTORY',
    pityL: 'Pity',
    pityGuar: 'Next pull: guaranteed ★ rare!',
    st_idle: 'Set your parameters, then pull from the timeline. (Click the wheel to skip the spin)',
    st_search: 'Querying Wikipedia in real time…',
    st_found: '{n} historical candidates loaded.',
    st_offline: 'Wikipedia unreachable — using the offline archive.',
    st_spin: 'Rolling the timeline…',
    r_myth: '★ MYTHIC',
    r_legendary: '✦ LEGENDARY',
    r_epic: '◆ EPIC',
    r_rare: '▲ RARE',
    r_uncommon: '● UNCOMMON',
    r_mid: '● UNCOMMON',
    r_common: 'COMMON',
    present: 'present',
    unknownC: 'Origin unknown',
    sim: 'Similarity',
    readWiki: 'Read on Wikipedia',
    weave: '🪄 Weave the story',
    srcWiki: 'Live Wikipedia',
    srcOff: 'Offline archive',
    b_era: 'Era match',
    b_ethnicity: 'Ethnicity match',
    b_religion: 'Beliefs match',
    b_year: 'Birth-year match',
    b_country: 'Origin match',
    b_gender: 'Gender match',
    b_trait: 'Quirk keywords',
    b_fame: 'Wiki fame',
    storyH: '📜 The Absurd Chronicle',
    loading: 'Consulting the Chronicles…',
    ch1: 'Chapter 1 — The Fateful Encounter',
    ch2: 'Chapter 2 — The Historical Misadventure',
    ch3: 'Chapter 3 — The Secret Wiki Revelation',
    butterfly: '🦋 Butterfly Effect — choose the terrible advice you whisper before the climax',
    itemGot: '🏺 Cursed Item acquired',
    saved: 'Added to your Museum of Curiosities.',
    modeOff: 'Offline Story Engine',
    modeLLM: 'LLM: {p}',
    skipTip: 'Tip: click the story text to skip the typewriter.',
    copyStory: '📋 Copy story',
    copied: 'Story copied!',
    copyFail: 'Could not copy.',
    again: '🔁 Weave another tale',
    paperBtn: '📰 Newspaper',
    holoBtn: '🌈 Holo card',
    expTitle: 'Share your fate',
    paper: '📰 Vintage Newspaper',
    holo: '🌈 Holographic Fate Card',
    dl: '⬇ Download PNG',
    rendering: 'Rendering…',
    expFail: 'Could not render the image.',
    dlFail: 'Download blocked (image taint). Try again.',
    invH: '🏛 Museum of Curiosities',
    invEmpty: 'Your museum is empty. Pull a card and finish a story!',
    invStats: '{n} collected · ★ {r} · Classified {m} · Mil-Spec {c}',
    clearInv: '🗑 Clear museum',
    confirmClear: 'Delete the whole museum?',
    back: '← Back',
    cursed: 'Cursed item',
    setH: '⚙️ AI Settings & Audio',
    provider: 'AI Provider',
    pNone: 'None — offline story engine',
    keyL: 'API Key',
    keyNote: 'Stored only in this browser (localStorage) and sent directly to the selected AI provider. Leave empty to use the built-in offline engine.',
    modelL: 'AI Model',
    modelRecTitle: '💡 Model Recommendation',
    volume: 'Volume',
    save: 'Save',
    clearKey: 'Clear Key',
    savedSet: 'Settings saved.',
    llmFail: 'LLM failed, using the offline engine',
    anon: 'Time Traveler',
    chaos: '🌀 CHAOS MODE UNLOCKED — absurdity 100%!',
    secret: '⏳ Secret card unlocked: You, from 2077!',
    secretHave: 'You already own the 2077 card.',
    footer: 'Who Are You (WAY) — The Fate Gacha Game · Data © Wikipedia contributors (CC BY-SA).',
    paperName: 'THE TEMPORAL TIMES — WAY',
    paperPrice: 'Price: one cursed item',
    paperI: 'II. THE MISADVENTURE',
    paperIII: 'III. THE SECRET REVELATION',
    paperCursed: 'CURSED ITEM',
    holoSim: 'Similarity',
    minimizeStory: '− Hide Story',
    reopenStory: '📖 Reopen Story',
    mythicPulseL: 'Mythic Card Beat Pulse (Audio-Reactive)',
    bgmEnabledL: 'Background Music (BGM Widget)'
  },
  vi: {
    title: 'WAY · Who Are You',
    subtitle: 'The Fate Gacha Game',
    invTip: 'Bảo tàng Vật thể Kỳ quặc',
    gemTip: 'Kim Cương & Gem — Nhận thêm qua Nhiệm vụ hoặc Gift Code',
    exportedBadge: '📤 Đã xuất chia sẻ',
    notEnoughGems: '💎 Không đủ Gem! (Cần {cost} Gem). Hãy làm Nhiệm vụ hoặc nhập Gift Code để nhận thêm!',
    notEnoughCharacters: '⚠️ Không đủ nhân vật phù hợp với bộ lọc hiện tại ({n}/{min}). Không trừ Gem/vé.',
    notEnoughCharacters10x: '⚠️ Không đủ nhân vật phù hợp để quay 10X ({n}/{min}). Không trừ Gem/vé.',
    gemBalanceInfo: '💎 Số dư hiện tại: {gems} Gem. Hãy làm Nhiệm vụ hoặc nhập Gift Code để nhận thêm!',
    bonusClaimed: '✨ Đã nhận +1600 Gem thưởng hàng ngày! Tha hồ quay thẻ!',
    langTip: 'Language / Ngôn ngữ',
    themeTip: 'Đổi giao diện',
    soundTip: 'Bật/tắt âm thanh',
    setTip: 'Cài đặt',
    diceTip: 'Ngẫu nhiên',
    profileTip: 'Hồ sơ người du hành',
    profileBtn: 'Hồ sơ',
    pull1x: 'QUAY 1 LẦN',
    pull10x: 'QUAY 10 LẦN',
    multi10xTitle: '⚡ Kết Quả Quay 10 Lần',
    multiPullNote: '10 nhân vật lịch sử được triệu hồi từ dòng thời gian:',
    inspectBest: 'Xem Thẻ Cao Nhất ★',
    skinPrefix: 'Màu da: ',
    yearPrefix: 'Năm sinh mục tiêu: ',
    absurdPrefix: 'Độ phi lý của truyện: ',
    dossierTitle: 'HỒ SƠ LỊCH SỬ WIKIPEDIA',
    dossierName: 'Tên thật',
    dossierTargetRole: 'Vai trò mục tiêu',
    dossierLifespan: 'Giai đoạn / Năm sống',
    dossierEra: 'Thuộc giai đoạn',
    dossierOrigin: 'Xuất thân & Sắc tộc',
    dossierReligion: 'Tôn giáo / Tín ngưỡng',
    dossierFame: 'Sự kiện nổi bật',
    skipAnim: '⏩ Bỏ qua hoạt ảnh',
    vs: 'VS',
    yearsOld: 'tuổi',
    profileH: '🧑 Hồ sơ của bạn — bạn xuất hiện trong truyện',
    userName: 'Tên của bạn',
    ageL: 'Tuổi',
    genderL: 'Bản dạng giới',
    genderPh: 'Chọn hoặc tự nhập',
    hobbiesL: 'Sở thích & tật lạ',
    hobbiesPh: 'vd: sưu tầm phiếu giảm giá hết hạn, cãi nhau với bồ câu…',
    roleL: 'Vai trò trong lịch sử',
    customRolePh: 'Nhập vai trò riêng',
    g_male: 'Nam',
    g_female: 'Nữ',
    g_nb: 'Phi nhị nguyên',
    g_pns: 'Không muốn nói',
    roleRandom: '🎲 Ngẫu nhiên',
    roleCustom: '✍️ Tự nhập…',
    role_advisor: 'Đại Cố Vấn',
    role_chaos: 'Tín Đồ Hỗn Loạn',
    role_nemesis: 'Kẻ Thù Không Đội Trời Chung',
    role_bystander: 'Người Qua Đường Ngẫu Nhiên',
    role_scammer: 'Kẻ Lừa Đảo Xuyên Thời Gian',
    role_roommate: 'Người Bạn Cùng Phòng Xui Xẻo',
    targetH: '🎯 Bảng điều khiển thuộc tính mục tiêu',
    universeL: 'Phạm vi Vũ trụ',
    univ_historical: 'Lịch sử Thực tế (Nhân vật Lịch sử)',
    univ_fictional: 'Thế giới Giả tưởng (Game, Phim, Anime/Hoạt hình)',
    univ_multiverse: 'Đa vũ trụ Hỗn hợp (Toàn bộ Vũ trụ)',
    adminPoolH: '🛠️ Kiểm tra Danh sách Nhân vật & Thực thể',
    adminPoolTip: 'Mở trình kiểm tra Danh sách Nhân vật (Chỉ dành cho Dev)',
    skinL: 'Màu da (RGB / mẫu sẵn)',
    tgenderL: 'Bản dạng giới của mục tiêu',
    eraL: 'Thời kỳ / Kỷ nguyên lịch sử',
    ethnicityL: 'Gốc sắc tộc / Dân tộc',
    customEthnicityPh: 'Nhập sắc tộc tùy chỉnh...',
    religionL: 'Tôn giáo / Tín ngưỡng',
    yearL: 'Năm sinh mục tiêu',
    countryL: 'Quốc gia / nguồn gốc',
    traitL: 'Đặc điểm & sở thích kỳ quặc',
    traitPh: 'vd: sưu tầm tất lẻ',
    absurdL: 'Độ phi lý của truyện',
    abs0: 'Sự thật lịch sử',
    abs1: 'Hài du hành thời gian',
    abs2: 'Phi lý tuyệt đối',
    absd0: 'Bám sát sự thật trên Wikipedia — bạn chỉ lén xuất hiện ở lề trang.',
    absd1: 'Những cú twist mỉa mai và sự ăn ý hỗn loạn giữa bạn và mục tiêu.',
    absd2: 'Đa vũ trụ điên loạn: phép thuật và khoa học viễn tưởng phủ lên dòng thời gian thật.',
    storyToneL: 'Thể loại cốt chuyện',
    storyTonePh: 'Chọn phong cách kể chuyện',
    tone_comedy: '😂 Hài hước / Bựa',
    tone_epic: '⚔️ Hào hùng / Sử thi',
    tone_tragic: '😢 Bi tráng / Cảm động',
    tone_mystery: '🔍 Bí ẩn / Kinh dị',
    randomAll: '🎲 Gacha ngẫu nhiên tất cả',
    unlockAll: '🔓 Mở khóa hết',
    lockOn: 'Đã khóa — Ngẫu nhiên tất cả sẽ giữ nguyên',
    lockOff: 'Đã mở — Ngẫu nhiên tất cả có thể đổi',
    pull: 'QUAY TỪ LỊCH SỬ',
    pityL: 'Bảo hiểm',
    pityGuar: 'Lần quay tới: chắc chắn ra thẻ ★ hiếm!',
    st_idle: 'Đặt thông số rồi quay từ dòng thời gian. (Bấm vào vòng quay để bỏ qua hiệu ứng)',
    st_search: 'Đang truy vấn Wikipedia theo thời gian thực…',
    st_found: 'Đã tải {n} ứng viên lịch sử.',
    st_offline: 'Không kết nối được Wikipedia — dùng kho dữ liệu ngoại tuyến.',
    st_spin: 'Đang quay dòng thời gian…',
    r_myth: '★ MYTHIC (Thần Thoại)',
    r_legendary: '✦ LEGENDARY (Huyền Thoại)',
    r_epic: '◆ EPIC (Sử Thi)',
    r_rare: '▲ RARE (Hiếm)',
    r_uncommon: '● UNCOMMON (Không Phổ Biến)',
    r_mid: '● UNCOMMON (Không Phổ Biến)',
    r_common: 'COMMON (Phổ Thông)',
    present: 'nay',
    unknownC: 'Chưa rõ nguồn gốc',
    sim: 'Độ tương đồng',
    readWiki: 'Đọc trên Wikipedia',
    weave: '🪄 Dệt câu chuyện',
    srcWiki: 'Wikipedia trực tiếp',
    srcOff: 'Kho ngoại tuyến',
    b_era: 'Khớp kỷ nguyên',
    b_ethnicity: 'Khớp sắc tộc',
    b_religion: 'Khớp tín ngưỡng',
    b_year: 'Khớp năm sinh',
    b_country: 'Khớp nguồn gốc',
    b_gender: 'Khớp giới tính',
    b_trait: 'Từ khóa tật lạ',
    b_fame: 'Độ nổi tiếng',
    storyH: '📜 Biên niên sử phi lý',
    loading: 'Đang tham khảo Biên niên sử…',
    ch1: 'Chương 1 — Cuộc gặp định mệnh',
    ch2: 'Chương 2 — Cuộc phiêu lưu lịch sử',
    ch3: 'Chương 3 — Bí mật Wikipedia bị lộ',
    ch4: 'Chương 4 — Cược cuối cùng',
    butterfly: '🦋 Hiệu ứng cánh bướm — chọn lời khuyên tệ hại bạn thì thầm trước cao trào',
    itemGot: '🏺 Nhận được Vật Bị Nguyền',
    saved: 'Đã thêm vào Bảo tàng Vật thể Kỳ quặc.',
    gemReward: 'Phần thưởng đá quý',
    bridge: 'Giữa chừng',
    bridgePerfect: 'Hoàn hảo! Thách thức được giải quyết một cách kín đáo. Vũ trụ run lên.',
    bridgeSuccess: 'Thành công! Chướng ngại vật đã qua. Lịch sử hít một hơi và tiếp tục.',
    bridgeFail: 'Thử thách thất bại. Nhưng thất bại chỉ là một đường đi — chuyện tìm lối khác.',
    modeOff: 'Động cơ truyện ngoại tuyến',
    modeLLM: 'LLM: {p}',
    skipTip: 'Mẹo: bấm vào chữ để bỏ qua hiệu ứng gõ máy.',
    copyStory: '📋 Sao chép truyện',
    copied: 'Đã sao chép truyện!',
    copyFail: 'Không sao chép được.',
    again: '🔁 Dệt chuyện khác',
    paperBtn: '📰 Báo cổ',
    holoBtn: '🌈 Thẻ holo',
    expTitle: 'Chia sẻ số phận của bạn',
    paper: '📰 Trang nhất báo cổ',
    holo: '🌈 Thẻ Định Mệnh Holographic',
    dl: '⬇ Tải PNG',
    rendering: 'Đang vẽ…',
    expFail: 'Không vẽ được ảnh.',
    dlFail: 'Tải xuống bị chặn. Hãy thử lại.',
    invH: '🏛 Bảo tàng Vật thể Kỳ quặc',
    invEmpty: 'Bảo tàng còn trống. Hãy quay một thẻ và đọc hết truyện!',
    invStats: 'Đã sưu tầm {n} · ★ {r} · Mật {m} · Phổ thông {c}',
    clearInv: '🗑 Xóa bảo tàng',
    confirmClear: 'Xóa toàn bộ bảo tàng?',
    back: '← Quay lại',
    cursed: 'Vật bị nguyền',
    setH: '⚙️ Cài đặt AI & Âm thanh',
    provider: 'Nhà cung cấp AI',
    pNone: 'Không — dùng động cơ truyện ngoại tuyến',
    keyL: 'Khóa API',
    keyNote: 'Chỉ lưu trong trình duyệt này (localStorage) và chỉ gửi trực tiếp tới nhà cung cấp đã chọn. Để trống để dùng động cơ ngoại tuyến có sẵn.',
    modelL: 'Mô hình AI',
    modelRecTitle: '💡 Gợi ý Mô hình',
    volume: 'Âm lượng',
    save: 'Lưu cài đặt',
    clearKey: 'Xóa khóa API',
    savedSet: 'Đã lưu cài đặt AI & âm thanh.',
    llmFail: 'LLM lỗi, chuyển sang động cơ ngoại tuyến',
    anon: 'Lữ khách thời gian',
    chaos: '🌀 ĐÃ MỞ CHẾ ĐỘ HỖN LOẠN — phi lý 100%!',
    secret: '⏳ Mở thẻ bí mật: Bạn, từ năm 2077!',
    secretHave: 'Bạn đã có thẻ 2077 rồi.',
    footer: 'Who Are You (WAY) — The Fate Gacha Game · Dữ liệu © Wikipedia contributors (CC BY-SA).',
    paperName: 'BÁO THỜI KHÔNG — WAY',
    paperPrice: 'Giá: một vật bị nguyền',
    paperI: 'II. CUỘC PHIÊU LƯU',
    paperIII: 'III. BÍ MẬT BỊ LỘ',
    paperCursed: 'VẬT BỊ NGUYỀN',
    holoSim: 'Tương đồng',
    minimizeStory: '− Ẩn cốt truyện',
    reopenStory: '📖 Mở lại cốt truyện',
    mythicPulseL: 'Nhịp theo nhạc thẻ Mythic (Mythic Beat Pulse)',
    bgmEnabledL: 'Nhạc nền (Background Music)'
  }
};

export class UserProfileModel {
  static instance = null;

  static getBirthYear() {
    return UserProfileModel.instance ? UserProfileModel.instance.getBirthYear() : 1900;
  }

  // Story tone state — unlocked by the trigger profile below.
  static STORY_TONE_TRIGGER = {
    name: 'datmtp12345',
    age: '20',
    role: 'dev',
    hobby: 'code game'
  };

  constructor() {
    UserProfileModel.instance = this;
    this.storageKey = 'wg_form';
    this.userIdKey = 'wg_uid';
    this.gemsKey = 'wg_gems';
    this.spinsKey = 'wg_spins';
    this.exportsKey = 'wg_exports';
    this.langKey = 'wg_lang';
    this.themeKey = 'wg_theme';
    this.toneKey = 'wg_tone';
    this.storyTone = this._load(this.toneKey, 'comedy');
    this.userId = null;
    this._syncTimer = null;
    this._gemListeners = [];
    this.gachaModel = null;
    this.inventoryModel = null;
    this.storyModel = null;
    this.audioView = null;

    this.gems = this._load(this.gemsKey, 1600);
    this.totalSpins = this._load(this.spinsKey, 0);
    this.totalExports = this._load(this.exportsKey, 0);

    // Phase B state (persisted in localStorage + user_resources.settings_json)
    this.phaseBKey = 'wg_phase_b_v1';
    this._phaseBListeners = [];
    this.phaseB = normalizePhaseBState(this._load(this.phaseBKey, {}) || {});

    const navLang = typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en';
    this.lang = this._load(this.langKey, navLang.toLowerCase().startsWith('vi') ? 'vi' : 'en');
    this.theme = this._load(this.themeKey, 'dark');

    this.locks = {
      universe: false,
      skin: false,
      tgender: false,
      era: false,
      ethnicity: false,
      religion: false,
      year: false,
      country: false,
      trait: false,
      absurd: true
    };

    this.fields = {
      universe: 'historical',
      uName: '',
      uAge: 25,
      uGender: '',
      uHobby: '',
      uRole: 'random',
      uRoleCustom: '',
      skin: '#c68642',
      tGender: 'any',
      era: 1900,
      eraYear: 1900,
      year: 1900,
      eraFrom: 1900,      // Dual-range era: from year
      eraTo: 2026,       // Dual-range era: to year
      ethnicity: 'any',
      ethnicityCustom: '',
      religion: 'any',
      country: 'any',
      trait: '',
      absurd: 50
    };

    // Secret Admin Mode state — unlocked by the trigger profile below.
    this.isAdmin = false;
    this.adminFreeShop = false;

    // Profile Avatar Data URL (persisted in localStorage & Neon DB avatar_url)
    this.avatarUrlKey = 'wg_avatar_url';
    this.avatarUrl = this._loadAvatarUrl();

    // Music Visualizer Bars (STRICTLY default false / OFF)
    this.musicVisualizerKey = 'wg_music_visualizer';
    this.musicVisualizerEnabled = Boolean(this._load(this.musicVisualizerKey, false));
    this.bottomVisualizerKey = 'wg_bottom_viz';
    this.bottomVisualizerEnabled = Boolean(this._load(this.bottomVisualizerKey, false));

    // Companion Bot v2.0, Personal Gacha Stats, Gift Codes & Low-FX Mode
    this.companionBotModel = null;
    this.upgradeModel = null;
    this.serverIsAdmin = false;
    this.upgrade = normalizeUpgradeState(this._load('wg_upgrade_v1', DEFAULT_UPGRADE_STATE));
    this.lowFxKey = 'wg_low_fx';
    this.gachaStatsKey = 'wg_gacha_stats';
    this.giftCodesKey = 'wg_redeemed_gift_codes';
    this.lowFx = Boolean(this._load(this.lowFxKey, false));
    this.gachaStats = this._normalizeGachaStats(this._load(this.gachaStatsKey, {}));
    const savedCodes = this._load(this.giftCodesKey, []);
    this.redeemedGiftCodes = Array.isArray(savedCodes)
      ? [...new Set(savedCodes.map(normalizeGiftCode).filter(Boolean))]
      : [];

    this.load();
  }

  // Trigger profile (case-insensitive, trimmed) that unlocks DEV ADMIN MODE.
  static ADMIN_TRIGGER = {
    name: 'datmtp12345',
    age: '20',
    role: 'dev',
    hobby: 'code game'
  };

  checkAdminTrigger() {
    const f = this.fields;
    const norm = s => String(s || '').trim().toLowerCase();

    // Effective role: if the user picked the "custom" ("✍️ Tự nhập…")
    // option in the Role dropdown, the trigger role is taken from the
    // custom-role text input (uRoleCustom). Otherwise use the select value.
    const rawRole = norm(f.uRole);
    const customRole = norm(f.uRoleCustom);
    const effectiveRole =
      (rawRole === 'custom' || rawRole === 'tự nhập...' || rawRole === 'nhập vai trò riêng')
        ? customRole
        : rawRole;

    const matched =
      norm(f.uName) === UserProfileModel.ADMIN_TRIGGER.name &&
      String(f.uAge).trim() === UserProfileModel.ADMIN_TRIGGER.age &&
      effectiveRole === UserProfileModel.ADMIN_TRIGGER.role &&
      norm(f.uHobby) === UserProfileModel.ADMIN_TRIGGER.hobby;
    if (matched && !this.isAdmin) {
      this.isAdmin = true;
      if (typeof window !== 'undefined') {
        window.__WHOAREU_ADMIN_MODE__ = true;
        window.dispatchEvent(new CustomEvent('whoareu:admin-unlocked'));
      }
      if (this.phaseB && typeof this.checkAndUnlockBadges === 'function') {
        this.checkAndUnlockBadges('admin_unlocked');
      }
    } else if (!matched) {
      this.isAdmin = false;
    }
    return this.isAdmin;
  }

  _load(key, def) {
    try {
      if (typeof localStorage === 'undefined') return def;
      const v = localStorage.getItem(key);
      return v == null ? def : JSON.parse(v);
    } catch (e) {
      return def;
    }
  }

  _save(key, val) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) {}
  }

  load() {
    const saved = this._load(this.storageKey, null);
    if (saved) {
      Object.keys(this.fields).forEach(k => {
        if (saved[k] != null) this.fields[k] = saved[k];
      });
    }
    if (!this.fields.uName) {
      this.fields.uName = this.getRandomName();
    }
  }

  getUserId() {
    if (this.userId) return this.userId;
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(this.userIdKey);
        if (saved && typeof saved === 'string' && saved.trim()) {
          this.userId = saved.trim();
          return this.userId;
        }
      }
    } catch (e) {}

    let newId = '';
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      newId = 'usr_' + crypto.randomUUID();
    } else {
      newId = 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
    }
    this.userId = newId;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.userIdKey, newId);
      }
    } catch (e) {}
    return this.userId;
  }

  setUserId(id) {
    const clean = UserProfileModel.sanitizeUserId(id);
    if (clean) {
      this.userId = clean;
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(this.userIdKey, clean);
        }
      } catch (e) {}
    }
    return this.userId;
  }

  static sanitizeUserId(raw) {
    if (raw == null) return null;
    const cleaned = String(raw).trim();
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(cleaned)) return null;
    return cleaned;
  }

  getAllSettings() {
    const storySettings = this.storyModel && typeof this.storyModel.getSettings === 'function'
      ? this.storyModel.getSettings()
      : {};
    let provider = storySettings.provider || 'gemini';
    let apiKey = storySettings.apiKey || storySettings.key || '';
    let model = storySettings.selectedModel || storySettings.model || 'gemini-3.8-flash';
    try {
      if (!this.storyModel && typeof localStorage !== 'undefined') {
        provider = localStorage.getItem('provider') || provider;
        apiKey = localStorage.getItem('apiKey') || apiKey;
        model = localStorage.getItem('selectedModel') || model;
      }
    } catch (_) {}

    let mythicBeatPulse = true;
    let bgmEnabled = true;
    let bgmUrl = '';
    let musicVisualizerEnabled = false;
    let bottomVisualizerEnabled = false;
    try {
      if (typeof localStorage !== 'undefined') {
        const mp = localStorage.getItem('wg_mythic_pulse');
        if (mp != null) mythicBeatPulse = JSON.parse(mp);
        const be = localStorage.getItem('wg_bgm_enabled');
        if (be != null) bgmEnabled = JSON.parse(be);
        bgmUrl = localStorage.getItem('wg_bgm_url') || '';
        const mv = localStorage.getItem(this.musicVisualizerKey);
        if (mv != null) musicVisualizerEnabled = Boolean(JSON.parse(mv));
        const bv = localStorage.getItem(this.bottomVisualizerKey);
        if (bv != null) bottomVisualizerEnabled = Boolean(JSON.parse(bv));
      }
    } catch (_) {}

    const pb = this.getPhaseBState();
    return {
      provider,
      apiKey,
      model,
      lang: this.lang || 'en',
      theme: this.theme || 'dark',
      storyTone: this.storyTone || 'comedy',
      soundOn: this.audioView ? Boolean(this.audioView.on) : true,
      volume: this.audioView && Number.isFinite(Number(this.audioView.vol)) ? Number(this.audioView.vol) : 0.6,
      mythicBeatPulse: Boolean(mythicBeatPulse),
      bgmEnabled: Boolean(bgmEnabled),
      musicVisualizerEnabled: Boolean(musicVisualizerEnabled),
      bottomVisualizerEnabled: Boolean(bottomVisualizerEnabled),
      bgmUrl,
      economy: {
        ...pb.economy,
        luck_buff: pb.economy.activeCharm ? { ...pb.economy.activeCharm } : (pb.economy.luck_buff ? { ...pb.economy.luck_buff } : null),
        ownedCharms: { ...(pb.economy.ownedCharms || { charm_basic: 0, charm_advanced: 0, charm_x2: 0 }) },
        activeCharm: pb.economy.activeCharm ? { ...pb.economy.activeCharm } : null
      },
      ownedCharms: { ...(pb.economy.ownedCharms || { charm_basic: 0, charm_advanced: 0, charm_x2: 0 }) },
      activeCharm: pb.economy.activeCharm ? { ...pb.economy.activeCharm } : null,
      skill_tree: { sp: pb.skill_tree.sp, nodes: { ...pb.skill_tree.nodes } },
      check_in: { ...pb.check_in },
      daily_quests: {
        dateKey: pb.daily_quests.dateKey,
        progress: { ...pb.daily_quests.progress },
        claimed: { ...pb.daily_quests.claimed }
      },
      weekly_quests: {
        weekKey: pb.weekly_quests.weekKey,
        progress: { ...pb.weekly_quests.progress },
        claimed: { ...pb.weekly_quests.claimed }
      },
      codex_claimed: { ...pb.codex_claimed },
      badges: {
        unlocked: { ...(pb.badges?.unlocked || {}) },
        claimed: { ...(pb.badges?.claimed || {}) },
        equipped: pb.badges?.equipped || null,
        stats: {
          perfectMiniGames: Number(pb.badges?.stats?.perfectMiniGames) || 0,
          wonMiniGameTypes: Array.isArray(pb.badges?.stats?.wonMiniGameTypes) ? [...pb.badges.stats.wonMiniGameTypes] : [],
          commonStreak: Number(pb.badges?.stats?.commonStreak) || 0,
          clashes: Number(pb.badges?.stats?.clashes) || 0,
          shopPurchases: Number(pb.badges?.stats?.shopPurchases) || 0
        }
      },
      lowFx: Boolean(this.lowFx),
      gachaStats: this.getGachaStats(),
      redeemedGiftCodes: this.getRedeemedGiftCodes(),
      upgrade: this.upgradeModel && typeof this.upgradeModel.getState === 'function'
        ? this.upgradeModel.getState()
        : normalizeUpgradeState(this.upgrade),
      companion: this.companionBotModel && typeof this.companionBotModel.getState === 'function'
        ? this.companionBotModel.getState()
        : (this._load('wg_companion_v2', null) || undefined)
    };
  }

  applySettings(settingsObj = {}, options = {}) {
    if (!settingsObj || typeof settingsObj !== 'object') return false;
    const isReset = Boolean(options.resetIfMissing);
    let changed = false;

    if (settingsObj.lang === 'en' || settingsObj.lang === 'vi') {
      if (this.lang !== settingsObj.lang) {
        this.setLanguage(settingsObj.lang);
        changed = true;
      }
    }

    if (settingsObj.theme === 'dark' || settingsObj.theme === 'light') {
      if (this.theme !== settingsObj.theme) {
        this.setTheme(settingsObj.theme);
        changed = true;
      }
    }

    if (typeof settingsObj.storyTone === 'string' && settingsObj.storyTone) {
      if (this.storyTone !== settingsObj.storyTone) {
        this.setStoryTone(settingsObj.storyTone);
        changed = true;
      }
    }

    const hasAi =
      settingsObj.provider !== undefined ||
      settingsObj.apiKey !== undefined ||
      settingsObj.key !== undefined ||
      settingsObj.model !== undefined ||
      settingsObj.selectedModel !== undefined;

    if (hasAi || isReset) {
      const nextProvider = settingsObj.provider || 'gemini';
      const nextKey = settingsObj.apiKey !== undefined
        ? String(settingsObj.apiKey || '').trim()
        : (settingsObj.key !== undefined ? String(settingsObj.key || '').trim() : '');
      const nextModel = settingsObj.model || settingsObj.selectedModel || 'gemini-3.8-flash';

      if (this.storyModel && typeof this.storyModel.saveSettings === 'function') {
        this.storyModel.saveSettings({
          provider: nextProvider,
          apiKey: nextKey,
          key: nextKey,
          selectedModel: nextModel,
          model: nextModel
        });
      } else {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('provider', nextProvider);
            localStorage.setItem('apiKey', nextKey);
            localStorage.setItem('selectedModel', nextModel);
            localStorage.setItem('wg_set', JSON.stringify({
              provider: nextProvider,
              apiKey: nextKey,
              key: nextKey,
              selectedModel: nextModel,
              model: nextModel
            }));
          }
        } catch (_) {}
      }
      changed = true;
    }

    if (this.audioView) {
      if (typeof settingsObj.soundOn === 'boolean' && this.audioView.on !== settingsObj.soundOn) {
        this.audioView.on = settingsObj.soundOn;
        if (typeof this.audioView._save === 'function') this.audioView._save();
        changed = true;
      }
      if (settingsObj.volume !== undefined && Number.isFinite(Number(settingsObj.volume))) {
        if (typeof this.audioView.setVol === 'function') {
          this.audioView.setVol(Math.max(0, Math.min(1, Number(settingsObj.volume))));
        }
        changed = true;
      }
    }

    if (typeof settingsObj.mythicBeatPulse === 'boolean') {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('wg_mythic_pulse', JSON.stringify(settingsObj.mythicBeatPulse));
        }
      } catch (_) {}
      changed = true;
    }

    if (typeof settingsObj.musicVisualizerEnabled === 'boolean') {
      this.musicVisualizerEnabled = Boolean(settingsObj.musicVisualizerEnabled);
      this._save(this.musicVisualizerKey, this.musicVisualizerEnabled);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('way:visualizer-setting', { detail: { enabled: this.musicVisualizerEnabled } }));
      }
      changed = true;
    } else if (isReset) {
      this.musicVisualizerEnabled = false;
      this._save(this.musicVisualizerKey, false);
    }

    if (typeof settingsObj.bottomVisualizerEnabled === 'boolean') {
      this.bottomVisualizerEnabled = Boolean(settingsObj.bottomVisualizerEnabled);
      this._save(this.bottomVisualizerKey, this.bottomVisualizerEnabled);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('way:bottom-viz-setting', { detail: { enabled: this.bottomVisualizerEnabled } }));
      }
      changed = true;
    } else if (isReset) {
      this.bottomVisualizerEnabled = false;
      this._save(this.bottomVisualizerKey, false);
    }

    if (typeof settingsObj.bgmEnabled === 'boolean') {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('wg_bgm_enabled', JSON.stringify(settingsObj.bgmEnabled));
        }
      } catch (_) {}
      changed = true;
    }

    if (typeof settingsObj.bgmUrl === 'string') {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('wg_bgm_url', settingsObj.bgmUrl);
        }
      } catch (_) {}
      changed = true;
    }

    // Phase B state hydration / reset
    const hasPhaseB = (
      settingsObj.economy !== undefined ||
      settingsObj.ownedCharms !== undefined ||
      settingsObj.activeCharm !== undefined ||
      settingsObj.skill_tree !== undefined ||
      settingsObj.check_in !== undefined ||
      settingsObj.daily_quests !== undefined ||
      settingsObj.weekly_quests !== undefined ||
      settingsObj.codex_claimed !== undefined ||
      settingsObj.badges !== undefined
    );
    if (hasPhaseB) {
      this.phaseB = normalizePhaseBState({
        economy: settingsObj.economy !== undefined ? settingsObj.economy : this.phaseB.economy,
        ownedCharms: settingsObj.ownedCharms !== undefined ? settingsObj.ownedCharms : this.phaseB.economy?.ownedCharms,
        activeCharm: settingsObj.activeCharm !== undefined ? settingsObj.activeCharm : this.phaseB.economy?.activeCharm,
        skill_tree: settingsObj.skill_tree !== undefined ? settingsObj.skill_tree : this.phaseB.skill_tree,
        check_in: settingsObj.check_in !== undefined ? settingsObj.check_in : this.phaseB.check_in,
        daily_quests: settingsObj.daily_quests !== undefined ? settingsObj.daily_quests : this.phaseB.daily_quests,
        weekly_quests: settingsObj.weekly_quests !== undefined ? settingsObj.weekly_quests : this.phaseB.weekly_quests,
        codex_claimed: settingsObj.codex_claimed !== undefined ? settingsObj.codex_claimed : this.phaseB.codex_claimed,
        badges: settingsObj.badges !== undefined ? settingsObj.badges : this.phaseB.badges
      });
      this._save(this.phaseBKey, this.phaseB);
      this._notifyPhaseBChange();
      changed = true;
    } else if (isReset) {
      this.phaseB = normalizePhaseBState({});
      this._save(this.phaseBKey, this.phaseB);
      this._notifyPhaseBChange();
      changed = true;
    }

    if (typeof settingsObj.lowFx === 'boolean') {
      this.lowFx = settingsObj.lowFx;
      this._save(this.lowFxKey, this.lowFx);
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('low-fx', this.lowFx);
      }
      changed = true;
    } else if (isReset) {
      this.lowFx = false;
      this._save(this.lowFxKey, false);
      changed = true;
    }

    if (settingsObj.gachaStats && typeof settingsObj.gachaStats === 'object') {
      this.gachaStats = this._normalizeGachaStats(settingsObj.gachaStats);
      this._save(this.gachaStatsKey, this.gachaStats);
      changed = true;
    } else if (isReset) {
      this.gachaStats = this._normalizeGachaStats({});
      this._save(this.gachaStatsKey, this.gachaStats);
      changed = true;
    }

    if (Array.isArray(settingsObj.redeemedGiftCodes)) {
      this.redeemedGiftCodes = [...new Set(settingsObj.redeemedGiftCodes.map(normalizeGiftCode).filter(Boolean))];
      this._save(this.giftCodesKey, this.redeemedGiftCodes);
      changed = true;
    } else if (isReset) {
      this.redeemedGiftCodes = [];
      this._save(this.giftCodesKey, []);
      changed = true;
    }

    if (settingsObj.upgrade && typeof settingsObj.upgrade === 'object') {
      this.upgrade = normalizeUpgradeState(settingsObj.upgrade);
      this._save('wg_upgrade_v1', this.upgrade);
      if (this.upgradeModel && typeof this.upgradeModel.applyRemoteState === 'function') {
        this.upgradeModel.applyRemoteState(this.upgrade);
      }
      changed = true;
    } else if (isReset) {
      this.upgrade = normalizeUpgradeState(DEFAULT_UPGRADE_STATE);
      this._save('wg_upgrade_v1', this.upgrade);
      if (this.upgradeModel && typeof this.upgradeModel.applyRemoteState === 'function') {
        this.upgradeModel.applyRemoteState(this.upgrade);
      }
      changed = true;
    }

    if (settingsObj.companion && typeof settingsObj.companion === 'object') {
      if (this.companionBotModel && typeof this.companionBotModel.applyRemoteState === 'function') {
        this.companionBotModel.applyRemoteState(settingsObj.companion);
      } else {
        this._save('wg_companion_v2', settingsObj.companion);
      }
      changed = true;
    } else if (isReset && this.companionBotModel && typeof this.companionBotModel.resetState === 'function') {
      this.companionBotModel.resetState();
      changed = true;
    }

    return changed;
  }

  async switchUserId(newId, inventoryModel = null, gachaModel = null) {
    const cleanId = UserProfileModel.sanitizeUserId(newId);
    if (!cleanId) {
      return {
        success: false,
        error: 'User ID must be 3–40 characters (letters, numbers, "_" or "-").'
      };
    }

    // CRITICAL: Cancel any pending debounced POST /api/sync-state timer FIRST
    // so the previous account's local state is NEVER pushed under the new ID.
    if (this._syncTimer) {
      clearTimeout(this._syncTimer);
      this._syncTimer = null;
    }

    const targetGacha = gachaModel || this.gachaModel;
    const targetInv = inventoryModel || this.inventoryModel;

    // Fetch GET /api/sync-state?userId=<cleanId> FIRST before overwriting local state.
    let data = null;
    if (typeof fetch !== 'undefined') {
      try {
        const resp = await fetch(`/api/sync-state?userId=${encodeURIComponent(cleanId)}`);
        if (resp && resp.ok) {
          data = await resp.json();
        }
      } catch (_) {
        data = null;
      }
    }

    // Persist active userId in localStorage
    this.userId = cleanId;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.userIdKey, cleanId);
      }
    } catch (e) {}

    // Case 1: Remote reachable and account ALREADY EXISTS — load everything faithfully
    if (data && data.success && data.isNewUser === false) {
      this.serverIsAdmin = Boolean(data.is_admin === true || data.isAdmin === true);
      if (typeof data.user_name === 'string') {
        this.fields.uName = data.user_name.trim() || this.fields.uName;
        this.save();
      }
      const remoteAvatar = data.avatarUrl !== undefined ? data.avatarUrl : data.avatar_url;
      const cleanAvatar = (typeof remoteAvatar === 'string' && remoteAvatar.trim()) ? remoteAvatar.trim() : null;
      this.avatarUrl = cleanAvatar;
      try {
        if (typeof localStorage !== 'undefined') {
          if (cleanAvatar) localStorage.setItem(this.avatarUrlKey, cleanAvatar);
          else localStorage.removeItem(this.avatarUrlKey);
        }
      } catch (_) {}
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('way:avatar-changed', { detail: { avatarUrl: cleanAvatar } }));
      }
      this.gems = data.gems !== undefined && data.gems !== null ? Number(data.gems) : 1600;
      this.totalSpins = data.total_spins !== undefined && data.total_spins !== null ? Number(data.total_spins) : 0;
      this.totalExports = data.total_exports !== undefined && data.total_exports !== null ? Number(data.total_exports) : 0;
      this._save(this.gemsKey, this.gems);
      this._save(this.spinsKey, this.totalSpins);
      this._save(this.exportsKey, this.totalExports);
      this._notifyGemsChange();

      if (targetGacha) {
        const remotePity = Number(data.pity_counter !== undefined ? data.pity_counter : data.pityCounter) || 0;
        if (typeof targetGacha.setPity === 'function') targetGacha.setPity(remotePity);
        else targetGacha.pity = remotePity;
      }

      if (targetInv && typeof targetInv.clear === 'function') {
        targetInv.clear();
      }
      if (targetInv && Array.isArray(data.cards) && typeof targetInv.syncFromRemoteCards === 'function') {
        targetInv.syncFromRemoteCards(data.cards);
      }

      const savedSettings = data.settings && typeof data.settings === 'object'
        ? data.settings
        : (data.settings_json && typeof data.settings_json === 'object' ? data.settings_json : {});
      this.applySettings(savedSettings, { resetIfMissing: false });

      return {
        success: true,
        userId: cleanId,
        isNewUser: false,
        exists: true,
        hydrated: true,
        gems: this.gems,
        userName: this.fields.uName || '',
        settings: savedSettings
      };
    }

    // Case 2: Brand new userId (data.isNewUser === true) or offline fallback — start clean
    this.gems = 1600;
    this.totalSpins = 0;
    this.totalExports = 0;
    this.fields.uName = '';
    this.save();
    this._save(this.gemsKey, this.gems);
    this._save(this.spinsKey, this.totalSpins);
    this._save(this.exportsKey, this.totalExports);
    this._notifyGemsChange();

    if (targetGacha) {
      if (typeof targetGacha.setPity === 'function') targetGacha.setPity(0);
      else targetGacha.pity = 0;
    }

    if (targetInv && typeof targetInv.clear === 'function') {
      targetInv.clear();
    }

    // Do NOT leak the previous account's API key / AI settings into a new account
    this.applySettings({}, { resetIfMissing: true });

    return {
      success: true,
      userId: cleanId,
      isNewUser: true,
      exists: false,
      hydrated: Boolean(data && data.success),
      gems: this.gems,
      userName: this.fields.uName || '',
      settings: {}
    };
  }

  save() {
    this._save(this.storageKey, this.fields);
  }

  getGems() {
    return Number(this.gems) || 0;
  }

  setGems(val) {
    this.gems = Math.max(0, Number(val) || 0);
    this._save(this.gemsKey, this.gems);
    this._notifyGemsChange();
    this.scheduleSyncState();
    return this.gems;
  }

  _loadAvatarUrl() {
    try {
      if (typeof localStorage === 'undefined') return null;
      const v = localStorage.getItem(this.avatarUrlKey);
      return v && v.trim() ? v.trim() : null;
    } catch (_) {
      return null;
    }
  }

  getAvatarUrl() {
    return this.avatarUrl || null;
  }

  setAvatarUrl(url) {
    const clean = (typeof url === 'string' && url.trim()) ? url.trim() : null;
    this.avatarUrl = clean;
    try {
      if (typeof localStorage !== 'undefined') {
        if (clean) localStorage.setItem(this.avatarUrlKey, clean);
        else localStorage.removeItem(this.avatarUrlKey);
      }
    } catch (_) {}
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('way:avatar-changed', { detail: { avatarUrl: clean } }));
    }
    this.scheduleSyncState(150);
    return this.avatarUrl;
  }

  clearAvatarUrl() {
    return this.setAvatarUrl(null);
  }

  isMusicVisualizerEnabled() {
    return Boolean(this.musicVisualizerEnabled === true);
  }

  setMusicVisualizerEnabled(enabled) {
    this.musicVisualizerEnabled = Boolean(enabled);
    this._save(this.musicVisualizerKey, this.musicVisualizerEnabled);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('way:visualizer-setting', { detail: { enabled: this.musicVisualizerEnabled } }));
    }
    this.scheduleSyncState(150);
    return this.musicVisualizerEnabled;
  }

  isBottomVisualizerEnabled() {
    return Boolean(this.bottomVisualizerEnabled === true);
  }

  setBottomVisualizerEnabled(enabled) {
    this.bottomVisualizerEnabled = Boolean(enabled);
    this._save(this.bottomVisualizerKey, this.bottomVisualizerEnabled);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('way:bottom-viz-setting', { detail: { enabled: this.bottomVisualizerEnabled } }));
    }
    this.scheduleSyncState(150);
    return this.bottomVisualizerEnabled;
  }

  isAdminFreeShopEnabled() {
    return Boolean(this.isAdmin && this.adminFreeShop);
  }

  setAdminFreeShop(enabled) {
    this.adminFreeShop = Boolean(this.isAdmin && enabled);
    return this.adminFreeShop;
  }

  deductGems(amount) {
    if (this.isAdminFreeShopEnabled()) {
      return true;
    }
    const cost = Number(amount) || 0;
    if (this.gems < cost) return false;
    this.gems -= cost;
    this._save(this.gemsKey, this.gems);
    this._notifyGemsChange();
    this.scheduleSyncState();
    return true;
  }

  addGems(amount) {
    const bonus = Number(amount) || 0;
    this.gems += bonus;
    this._save(this.gemsKey, this.gems);
    this._notifyGemsChange();
    this.scheduleSyncState();
    return this.gems;
  }

  onGemsChange(fn) {
    if (typeof fn === 'function') {
      this._gemListeners.push(fn);
    }
  }

  _notifyGemsChange() {
    this._gemListeners.forEach(fn => {
      try { fn(this.gems); } catch (e) {}
    });
  }

  getTotalSpins() {
    return Number(this.totalSpins) || 0;
  }

  incrementTotalSpins(n = 1) {
    this.totalSpins = (Number(this.totalSpins) || 0) + Number(n);
    this._save(this.spinsKey, this.totalSpins);
    this.scheduleSyncState();
    return this.totalSpins;
  }

  getTotalExports() {
    return Number(this.totalExports) || 0;
  }

  incrementTotalExports(n = 1) {
    this.totalExports = (Number(this.totalExports) || 0) + Number(n);
    this._save(this.exportsKey, this.totalExports);
    this.scheduleSyncState();
    return this.totalExports;
  }

  scheduleSyncState(delayMs = 400) {
    if (typeof fetch === 'undefined') return;
    if (this._syncTimer) clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(() => {
      this.syncStateToRemote().catch(() => {});
    }, delayMs);
  }

  async syncStateToRemote() {
    if (typeof fetch === 'undefined') return null;
    const userId = this.getUserId();
    if (!userId) return null;
    try {
      let pityVal = 0;
      if (this.gachaModel && typeof this.gachaModel.getPity === 'function') {
        pityVal = this.gachaModel.getPity();
      } else {
        const savedPity = this._load('wg_pity', 0);
        pityVal = Number(savedPity) || 0;
      }

      const settingsPayload = this.getAllSettings();
      const resp = await fetch('/api/sync-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          user_name: this.fields.uName || '',
          avatarUrl: this.avatarUrl || null,
          avatar_url: this.avatarUrl || null,
          gems: this.gems,
          pity_counter: pityVal,
          pityCounter: pityVal,
          total_spins: this.totalSpins,
          totalSpins: this.totalSpins,
          total_exports: this.totalExports,
          totalExports: this.totalExports,
          settings: settingsPayload,
          settings_json: settingsPayload,
          redeemedGiftCodes: this.getRedeemedGiftCodes()
        })
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (err) {
      // Seamless fallback to localStorage
      return null;
    }
  }

  async syncFromRemote(inventoryModel = null, gachaModel = null) {
    if (typeof fetch === 'undefined') return false;
    const userId = this.getUserId();
    if (!userId) return false;
    try {
      const resp = await fetch(`/api/sync-state?userId=${encodeURIComponent(userId)}`);
      if (!resp.ok) return false;
      const data = await resp.json();
      if (data && data.success) {
        let changed = false;

        // 1. Hydrate Gems, Server Admin Flag & Profile Name
        if (data.is_admin !== undefined || data.isAdmin !== undefined) {
          this.serverIsAdmin = Boolean(data.is_admin === true || data.isAdmin === true);
        }
        if (typeof data.user_name === 'string' && data.user_name.trim()) {
          this.fields.uName = data.user_name.trim();
          this.save();
          changed = true;
        }
        if (data.avatarUrl !== undefined || data.avatar_url !== undefined) {
          const remoteAvatar = data.avatarUrl !== undefined ? data.avatarUrl : data.avatar_url;
          const cleanAvatar = (typeof remoteAvatar === 'string' && remoteAvatar.trim()) ? remoteAvatar.trim() : null;
          if (cleanAvatar !== this.avatarUrl) {
            this.avatarUrl = cleanAvatar;
            try {
              if (typeof localStorage !== 'undefined') {
                if (cleanAvatar) localStorage.setItem(this.avatarUrlKey, cleanAvatar);
                else localStorage.removeItem(this.avatarUrlKey);
              }
            } catch (_) {}
            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
              window.dispatchEvent(new CustomEvent('way:avatar-changed', { detail: { avatarUrl: cleanAvatar } }));
            }
            changed = true;
          }
        }
        if (data.gems !== undefined && data.gems !== null) {
          const remoteGems = Number(data.gems);
          if (remoteGems !== this.gems) {
            this.gems = remoteGems;
            this._save(this.gemsKey, this.gems);
            this._notifyGemsChange();
            changed = true;
          }
        }

        // 2. Hydrate Total Spins & Exports
        if (data.total_spins !== undefined && data.total_spins !== null) {
          this.totalSpins = Number(data.total_spins);
          this._save(this.spinsKey, this.totalSpins);
        }
        if (data.total_exports !== undefined && data.total_exports !== null) {
          this.totalExports = Number(data.total_exports);
          this._save(this.exportsKey, this.totalExports);
        }

        // 3. Hydrate Pity Counter
        const targetGacha = gachaModel || this.gachaModel;
        if (targetGacha && (data.pity_counter !== undefined || data.pityCounter !== undefined)) {
          const remotePity = Number(data.pity_counter !== undefined ? data.pity_counter : data.pityCounter) || 0;
          if (typeof targetGacha.setPity === 'function') {
            targetGacha.setPity(remotePity);
          } else {
            targetGacha.pity = remotePity;
            if (typeof targetGacha._savePity === 'function') targetGacha._savePity();
          }
        }

        // 4. Hydrate Inventory
        const targetInv = inventoryModel || this.inventoryModel;
        if (targetInv && Array.isArray(data.cards)) {
          const invChanged = targetInv.syncFromRemoteCards(data.cards);
          if (invChanged) changed = true;
        }

        // 5. Hydrate Saved Settings (provider, apiKey, model, lang, theme, storyTone, audio, Phase B)
        const remoteSettings = data.settings && typeof data.settings === 'object'
          ? data.settings
          : (data.settings_json && typeof data.settings_json === 'object' ? data.settings_json : null);
        if (remoteSettings && Object.keys(remoteSettings).length > 0) {
          if (this.applySettings(remoteSettings, { resetIfMissing: false })) {
            changed = true;
          }
        }

        return changed;
      }
    } catch (err) {
      // Seamless fallback to localStorage
    }
    return false;
  }

  setField(key, value) {
    if (key in this.fields) {
      this.fields[key] = value;
      if (key === 'eraYear' || key === 'year') {
        const num = Number(value);
        this.fields.eraYear = num;
        this.fields.year = num;
        this.fields.era = num;
      }
      this.save();
      // Check if the admin trigger profile is now matched.
      if (['uName', 'uAge', 'uRole', 'uHobby', 'uRoleCustom'].includes(key)) {
        this.checkAdminTrigger();
      }
    }
  }

  getBirthYear() {
    const val = Number(this.fields.eraYear || this.fields.year || 1900);
    return Math.min(2020, Math.max(500, isNaN(val) ? 1900 : val));
  }

  getField(key) {
    return this.fields[key];
  }

  t(k, vars) {
    let s = (I18N[this.lang] && I18N[this.lang][k] != null)
      ? I18N[this.lang][k]
      : (I18N.en[k] != null ? I18N.en[k] : k);
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, (m, x) => (vars[x] != null ? vars[x] : ''));
    }
    return s;
  }

  cleanGender(g) {
    g = (g || '').trim();
    if ([I18N.en.g_pns, I18N.vi.g_pns].includes(g)) return '';
    return g;
  }

  getInputs() {
    const f = this.fields;
    const minYear = this.getBirthYear();
    const rawEraFrom = f.eraFrom != null ? Number(f.eraFrom) : null;
    const rawEraTo = f.eraTo != null ? Number(f.eraTo) : null;
    return {
      universe: f.universe || 'historical',
      name: String(f.uName || '').trim() || this.t('anon'),
      age: Math.min(120, Math.max(1, Number(f.uAge) || 25)),
      gender: this.cleanGender(f.uGender),
      hobbies: String(f.uHobby || '').trim(),
      roleKey: f.uRole || 'random',
      roleCustom: String(f.uRoleCustom || '').trim(),
      skin: f.skin || '#c68642',
      skinTone: f.skinTone || f.skin || '#c68642',
      tgender: f.tGender || 'any',
      era: minYear,
      eraYear: minYear,
      year: minYear,
      eraFrom: Number.isFinite(rawEraFrom) ? rawEraFrom : null,
      eraTo: Number.isFinite(rawEraTo) ? rawEraTo : null,
      selectedMinYear: minYear,
      ethnicity: f.ethnicity || 'any',
      ethnicityCustom: String(f.ethnicityCustom || '').trim(),
      religion: f.religion || 'any',
      country: f.country || 'any',
      trait: String(f.trait || '').trim(),
      absurd: Number(f.absurd) || 50
    };
  }

  getEffectiveInputs(upgradeState = null, isServerAdmin = null) {
    const effUpgrade = upgradeState || (this.upgradeModel && typeof this.upgradeModel.getState === 'function'
      ? this.upgradeModel.getState()
      : this.upgrade);
    const effAdmin = isServerAdmin !== null ? Boolean(isServerAdmin) : Boolean(this.serverIsAdmin);
    return getEffectiveInputs(this.getInputs(), effUpgrade, effAdmin);
  }

  getRandomName() {
    const list = NAMES[this.lang] || NAMES.en;
    return list[Math.floor(Math.random() * list.length)];
  }

  getRandomHobby() {
    const list = WEIRD[this.lang] || WEIRD.en;
    return list[Math.floor(Math.random() * list.length)];
  }

  toggleLock(key) {
    if (key in this.locks) {
      this.locks[key] = !this.locks[key];
    }
    return this.locks[key];
  }

  unlockAll() {
    Object.keys(this.locks).forEach(k => {
      this.locks[k] = false;
    });
  }

  rollField(k) {
    switch (k) {
      case 'universe': {
        const pool = ['historical', 'fictional', 'multiverse'];
        this.fields.universe = pool[Math.floor(Math.random() * pool.length)];
        break;
      }
      case 'skin':
        if (Math.random() < 0.7) {
          this.fields.skin = PRESETS[Math.floor(Math.random() * PRESETS.length)];
        } else {
          this.fields.skin = '#' + [0, 0, 0].map(() => Math.floor(Math.random() * 181 + 60).toString(16).padStart(2, '0')).join('');
        }
        break;
      case 'tgender': {
        const pool = TG.filter(x => x[0] !== 'any');
        this.fields.tGender = pool[Math.floor(Math.random() * pool.length)][0];
        break;
      }
      case 'era':
      case 'eraYear':
      case 'year': {
        const steps = Math.floor((2020 - 500) / 10);
        const rolled = 500 + Math.floor(Math.random() * (steps + 1)) * 10;
        this.fields.year = rolled;
        this.fields.eraYear = rolled;
        this.fields.era = rolled;
        break;
      }
      case 'ethnicity': {
        const pool = ETHNICITIES.filter(x => x[0] !== 'any' && x[0] !== 'custom');
        this.fields.ethnicity = pool[Math.floor(Math.random() * pool.length)][0];
        break;
      }
      case 'religion': {
        const pool = RELIGIONS.filter(x => x[0] !== 'any');
        this.fields.religion = pool[Math.floor(Math.random() * pool.length)][0];
        break;
      }
      case 'country': {
        const pool = COUNTRIES.filter(c => c[0] !== 'any');
        this.fields.country = pool[Math.floor(Math.random() * pool.length)][0];
        break;
      }
      case 'trait':
        this.fields.trait = this.getRandomHobby();
        break;
      case 'absurd':
        this.fields.absurd = Math.floor(Math.random() * 101);
        break;
    }
    this.save();
    return this.fields;
  }

  randomizeAllUnlocked() {
    ['universe', 'skin', 'tgender', 'era', 'ethnicity', 'religion', 'country', 'trait', 'absurd'].forEach(k => {
      if (!this.locks[k]) {
        this.rollField(k);
      }
    });
    return this.fields;
  }

  getEraLabel(id, lang = this.lang) {
    const num = Number(id);
    if (!isNaN(num) && num > 0) {
      if (num <= 500) {
        return lang === 'vi'
          ? 'Toàn bộ Lịch sử (Cổ đại đến Nay)'
          : 'All History (Ancient to Present)';
      }
      return lang === 'vi'
        ? `Từ ${num} đến Nay`
        : `From ${num} to Present`;
    }
    const e = ERAS.find(x => x[0] === id);
    if (!e) return lang === 'vi' ? 'Toàn bộ Lịch sử (Cổ đại đến Nay)' : 'All History (Ancient to Present)';
    return lang === 'vi' ? e[2] : e[1];
  }

  getEthnicityLabel(id, customVal = '', lang = this.lang) {
    if (id === 'custom') {
      return customVal || (lang === 'vi' ? 'Tự nhập tùy chỉnh' : 'Custom');
    }
    const item = ETHNICITIES.find(x => x[0] === id);
    if (!item) return lang === 'vi' ? 'Mọi nguồn gốc (Any)' : 'Any';
    return lang === 'vi' ? item[2] : item[1];
  }

  getReligionLabel(id, lang = this.lang) {
    const r = RELIGIONS.find(x => x[0] === id);
    if (!r) return lang === 'vi' ? 'Mọi tín ngưỡng (Any)' : 'Any';
    return lang === 'vi' ? r[2] : r[1];
  }

  getRoleLabel(roleKey = this.fields.uRole) {
    if (roleKey === 'custom') {
      return this.fields.uRoleCustom || this.t('roleCustom');
    }
    if (roleKey && roleKey !== 'random') {
      const key = 'role_' + roleKey;
      const trans = this.t(key);
      if (trans && trans !== key) return trans;
      return roleKey;
    }
    return this.t('role_advisor');
  }

  getGenderLabel(genderKey = this.fields.uGender) {
    if (!genderKey) return this.lang === 'vi' ? 'Không rõ' : 'Unspecified';
    const key = 'g_' + genderKey;
    const trans = this.t(key);
    if (trans && trans !== key) return trans;
    return genderKey;
  }

  getCountryLabel(id, lang = this.lang) {
    const c = COUNTRIES.find(x => x[0] === id);
    if (!c) return '';
    return lang === 'vi' ? c[2] : c[1];
  }

  getCountryFlag(id) {
    const c = COUNTRIES.find(x => x[0] === id);
    return c && c[5] ? c[5] : '🌐';
  }

  setLanguage(lang) {
    this.lang = lang === 'vi' ? 'vi' : 'en';
    this._save(this.langKey, this.lang);
    return this.lang;
  }

  setTheme(theme) {
    this.theme = theme === 'light' ? 'light' : 'dark';
    this._save(this.themeKey, this.theme);
    return this.theme;
  }

  setStoryTone(tone) {
    const allowed = ['comedy', 'epic', 'tragic', 'mystery'];
    this.storyTone = allowed.includes(tone) ? tone : 'comedy';
    this._save(this.toneKey, this.storyTone);
    return this.storyTone;
  }

  // =========================================================================
  // PHASE B: ECONOMY, SKILL TREE (SP), HEARTS, CHECK-IN, QUESTS & CODEX
  // =========================================================================

  onPhaseBChange(fn) {
    if (typeof fn === 'function') this._phaseBListeners.push(fn);
  }

  _notifyPhaseBChange() {
    this._phaseBListeners.forEach(fn => {
      try { fn(this.phaseB); } catch (_) {}
    });
  }

  _savePhaseB(immediateSync = false) {
    this._save(this.phaseBKey, this.phaseB);
    this._notifyPhaseBChange();
    if (immediateSync) {
      this.syncStateToRemote().catch(() => {});
    } else {
      this.scheduleSyncState();
    }
  }

  getPhaseBState(now = new Date()) {
    this.ensureQuestResets(now);
    return this.phaseB;
  }

  ensureQuestResets(now = new Date()) {
    const dateKey = getLocalDateKey(now);
    const weekKey = getISOWeekKey(now);
    let changed = false;
    if (!this.phaseB.daily_quests || this.phaseB.daily_quests.dateKey !== dateKey) {
      this.phaseB.daily_quests = defaultDailyQuestsState(dateKey);
      changed = true;
    }
    if (!this.phaseB.weekly_quests || this.phaseB.weekly_quests.weekKey !== weekKey) {
      this.phaseB.weekly_quests = defaultWeeklyQuestsState(weekKey);
      changed = true;
    }
    if (changed) {
      this._save(this.phaseBKey, this.phaseB);
    }
    return changed;
  }

  // --- Skill Tree ---
  getSkillTree() {
    return this.phaseB.skill_tree || defaultSkillTreeState();
  }

  getUnspentSP() {
    return Math.max(0, Math.floor(Number(this.phaseB.skill_tree?.sp) || 0));
  }

  getSkillLevel(nodeId) {
    return Math.max(0, Math.min(5, Math.floor(Number(this.phaseB.skill_tree?.nodes?.[nodeId]) || 0)));
  }

  addSP(amount = 1, immediateSync = false) {
    const n = Math.max(0, Math.floor(Number(amount) || 0));
    if (n <= 0) return this.getUnspentSP();
    this.phaseB.skill_tree.sp = this.getUnspentSP() + n;
    this._savePhaseB(immediateSync);
    return this.phaseB.skill_tree.sp;
  }

  upgradeSkillNode(nodeId) {
    const branch = SKILL_BRANCHES.find(b => b.id === nodeId);
    if (!branch) return { success: false, error: 'Unknown skill branch' };
    const currentLv = this.getSkillLevel(nodeId);
    if (currentLv >= branch.maxLevel) return { success: false, error: 'Already at max level' };
    if (this.getUnspentSP() < 1) return { success: false, error: 'Not enough SP' };

    this.phaseB.skill_tree.sp -= 1;
    this.phaseB.skill_tree.nodes[nodeId] = currentLv + 1;

    // If Heart Fortitude reaches Lv 2 or Lv 4, also grant +1 immediate Heart
    if (nodeId === 'heart' && (currentLv + 1 === 2 || currentLv + 1 === 4)) {
      const maxH = this.getMaxHearts();
      this.phaseB.economy.hearts = Math.min(maxH, this.getHearts() + 1);
    }

    this._savePhaseB(false);
    this.checkAndUnlockBadges('skill_upgrade', { nodeId, level: currentLv + 1 });
    return { success: true, nodeId, level: currentLv + 1, sp: this.phaseB.skill_tree.sp };
  }

  // Strictly capped at +10% max regardless of level
  getLuckSkillBonus() {
    const lv = this.getSkillLevel('luck');
    return Math.min(LUCK_SKILL_MAX_BONUS, Math.max(0, lv * 2));
  }

  getAntiDupBonusPct() {
    const lv = this.getSkillLevel('memory');
    return Math.min(25, Math.max(0, lv * 5));
  }

  getEconomyDiscountPct() {
    const lv = this.getSkillLevel('economy');
    return Math.min(15, Math.max(0, lv * 3));
  }

  getStoryGemBonusPct() {
    const lv = this.getSkillLevel('economy');
    return Math.min(25, Math.max(0, lv * 5));
  }

  // Bot Mastery Skill Tree Branch #5: 15% -> 30% -> 45% -> 60% -> 75% -> 90%
  getBotInterventionChance() {
    const lv = this.getSkillLevel('bot_mastery');
    const table = [15, 30, 45, 60, 75, 90];
    return table[Math.max(0, Math.min(5, lv))];
  }

  // --- Low-FX / Battery Saver Mode ---
  isLowFx() {
    return Boolean(this.lowFx);
  }

  setLowFx(flag) {
    this.lowFx = Boolean(flag);
    this._save(this.lowFxKey, this.lowFx);
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('low-fx', this.lowFx);
    }
    this.scheduleSyncState();
    return this.lowFx;
  }

  // --- Personal Gacha History & Stats ---
  _normalizeGachaStats(raw = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const counts = src.counts && typeof src.counts === 'object' ? src.counts : {};
    const uncommonVal = Math.max(0, Math.floor((Number(counts.uncommon) || 0) + (Number(counts.mid) || 0)));
    return {
      totalPulls: Math.max(0, Math.floor(Number(src.totalPulls) || 0)),
      counts: {
        common: Math.max(0, Math.floor(Number(counts.common) || 0)),
        uncommon: uncommonVal,
        rare: Math.max(0, Math.floor(Number(counts.rare) || 0)),
        epic: Math.max(0, Math.floor(Number(counts.epic) || 0)),
        legendary: Math.max(0, Math.floor(Number(counts.legendary) || 0)),
        myth: Math.max(0, Math.floor(Number(counts.myth) || 0))
      },
      currentCommonStreak: Math.max(0, Math.floor(Number(src.currentCommonStreak) || 0)),
      longestCommonStreak: Math.max(0, Math.floor(Number(src.longestCommonStreak) || 0)),
      highestMatch: src.highestMatch && typeof src.highestMatch === 'object' && src.highestMatch.name
        ? {
            name: String(src.highestMatch.name).slice(0, 100),
            score: Math.max(0, Math.min(100, Number(src.highestMatch.score) || 0)),
            tier: normalizeTier(src.highestMatch.tier)
          }
        : null,
      history: Array.isArray(src.history)
        ? src.history.slice(0, 20).map(h => ({
            name: String(h.name || '?').slice(0, 100),
            tier: normalizeTier(h.tier),
            score: Math.max(0, Math.min(100, Number(h.score) || 0)),
            ts: Number(h.ts) || Date.now()
          }))
        : []
    };
  }

  recordPullStats(card) {
    if (!card || !card.name) return this.getGachaStats();
    const st = this._normalizeGachaStats(this.gachaStats);
    const tier = normalizeTier(card.tier || card.rarity);
    const score = Math.max(0, Math.min(100, Number(card.score) || 0));

    st.totalPulls += 1;
    st.counts[tier] = (st.counts[tier] || 0) + 1;

    if (tier === 'common') {
      st.currentCommonStreak += 1;
      if (st.currentCommonStreak > st.longestCommonStreak) {
        st.longestCommonStreak = st.currentCommonStreak;
      }
    } else {
      st.currentCommonStreak = 0;
    }

    if (!st.highestMatch || score >= st.highestMatch.score) {
      st.highestMatch = { name: String(card.name).slice(0, 100), score, tier };
    }

    st.history.unshift({
      name: String(card.name).slice(0, 100),
      tier,
      score,
      ts: Date.now()
    });
    st.history = st.history.slice(0, 20);

    this.gachaStats = st;
    this._save(this.gachaStatsKey, st);
    return this.getGachaStats();
  }

  getGachaStats() {
    const st = this._normalizeGachaStats(this.gachaStats);
    const total = st.totalPulls || 0;
    return {
      ...st,
      rarePct: total > 0 ? Number(((st.counts.rare / total) * 100).toFixed(1)) : 0,
      mythPct: total > 0 ? Number(((st.counts.myth / total) * 100).toFixed(1)) : 0
    };
  }

  // --- Economy: Tickets, Luck Charms, Heart Potions, Hearts ---
  getTicketsX10() {
    return Math.max(0, Math.floor(Number(this.phaseB.economy?.tickets_x10) || 0));
  }

  addTicketsX10(n = 1) {
    const amt = Math.max(0, Math.floor(Number(n) || 0));
    this.phaseB.economy.tickets_x10 = this.getTicketsX10() + amt;
    this._savePhaseB(false);
    return this.phaseB.economy.tickets_x10;
  }

  consumeTicketX10() {
    if (this.getTicketsX10() < 1) return false;
    this.phaseB.economy.tickets_x10 -= 1;
    this._savePhaseB(false);
    return true;
  }

  getTicketX10Price(qty = 1) {
    const discountPct = this.getEconomyDiscountPct();
    const unit = Math.max(1, Math.round(TICKET_X10_BASE_PRICE * (1 - discountPct / 100)));
    return unit * Math.max(1, Math.floor(Number(qty) || 1));
  }

  getLuckBuff() {
    const b = this.phaseB.economy?.activeCharm || this.phaseB.economy?.luck_buff;
    if (!b || Number(b.remainingSpins) <= 0 || Number(b.luckBonus ?? b.bonusPct) <= 0) return null;
    const bonus = Number(b.luckBonus ?? b.bonusPct) || 0;
    return {
      ...b,
      name: b.name || b.nameVi || 'Bùa May Mắn',
      luckBonus: bonus,
      bonusPct: bonus
    };
  }

  getActiveCharm() {
    return this.getLuckBuff();
  }

  getOwnedCharms() {
    const cur = this.phaseB.economy?.ownedCharms || {};
    return {
      charm_basic: Math.max(0, Math.floor(Number(cur.charm_basic) || 0)),
      charm_advanced: Math.max(0, Math.floor(Number(cur.charm_advanced) || 0)),
      charm_x2: Math.max(0, Math.floor(Number(cur.charm_x2) || 0))
    };
  }

  getOwnedCharmCount(charmId) {
    const owned = this.getOwnedCharms();
    return Math.max(0, Math.floor(Number(owned[charmId]) || 0));
  }

  getTotalOwnedCharms() {
    const owned = this.getOwnedCharms();
    return Object.values(owned).reduce((sum, n) => sum + (Number(n) || 0), 0);
  }

  addOwnedCharm(charmId, qty = 1) {
    const item = SHOP_ITEMS[charmId];
    if (!item || !item.luckBonus || !item.spins) return 0;
    if (!this.phaseB.economy.ownedCharms || typeof this.phaseB.economy.ownedCharms !== 'object') {
      this.phaseB.economy.ownedCharms = { charm_basic: 0, charm_advanced: 0, charm_x2: 0 };
    }
    const inc = Math.max(1, Math.floor(Number(qty) || 1));
    this.phaseB.economy.ownedCharms[charmId] = this.getOwnedCharmCount(charmId) + inc;
    this._savePhaseB(false);
    return this.phaseB.economy.ownedCharms[charmId];
  }

  /**
   * Rule 1A — Manual Charm Vault Activation:
   * - If no charm is active: activates immediately & decrements ownedCharms[charmId].
   * - If same charm is active: stacks remainingSpins if confirmed (mode: 'stack'), else returns { needsConfirm: true, action: 'stack' }.
   * - If different charm is active: replaces activeCharm if confirmed (mode: 'replace'), else returns { needsConfirm: true, action: 'replace' }.
   */
  activateCharmFromVault(charmId, { mode = 'auto' } = {}) {
    const item = SHOP_ITEMS[charmId];
    if (!item || !item.luckBonus || !item.spins) {
      return { success: false, error: 'unknown_charm' };
    }
    const count = this.getOwnedCharmCount(charmId);
    if (count < 1) {
      return { success: false, error: 'not_owned' };
    }
    const current = this.getActiveCharm();
    if (current) {
      const isSame = current.id === charmId;
      if (isSame && mode !== 'stack' && mode !== 'replace') {
        return {
          success: false,
          needsConfirm: true,
          action: 'stack',
          currentCharm: current,
          nextCharm: { id: item.id, nameVi: item.nameVi, nameEn: item.nameEn, luckBonus: item.luckBonus, spins: item.spins }
        };
      }
      if (!isSame && mode !== 'replace') {
        return {
          success: false,
          needsConfirm: true,
          action: 'replace',
          currentCharm: current,
          nextCharm: { id: item.id, nameVi: item.nameVi, nameEn: item.nameEn, luckBonus: item.luckBonus, spins: item.spins }
        };
      }
    }

    if (!this.phaseB.economy.ownedCharms || typeof this.phaseB.economy.ownedCharms !== 'object') {
      this.phaseB.economy.ownedCharms = { charm_basic: 0, charm_advanced: 0, charm_x2: 0 };
    }
    this.phaseB.economy.ownedCharms[charmId] = count - 1;

    const nextActive = (current && current.id === charmId && mode === 'stack')
      ? {
          id: item.id,
          name: item.nameVi,
          nameVi: item.nameVi,
          nameEn: item.nameEn,
          luckBonus: item.luckBonus,
          bonusPct: item.luckBonus,
          remainingSpins: (Number(current.remainingSpins) || 0) + item.spins
        }
      : {
          id: item.id,
          name: item.nameVi,
          nameVi: item.nameVi,
          nameEn: item.nameEn,
          luckBonus: item.luckBonus,
          bonusPct: item.luckBonus,
          remainingSpins: item.spins
        };

    this.phaseB.economy.activeCharm = nextActive;
    this.phaseB.economy.luck_buff = { ...nextActive };
    this._savePhaseB(true);
    return {
      success: true,
      action: current ? (current.id === charmId ? 'stacked' : 'replaced') : 'activated',
      activeCharm: { ...nextActive },
      remainingOwned: this.phaseB.economy.ownedCharms[charmId]
    };
  }

  getTotalLuckBonus() {
    const buff = this.getLuckBuff();
    return this.getLuckSkillBonus() + (buff ? Number(buff.luckBonus ?? buff.bonusPct) || 0 : 0);
  }

  activateLuckCharm(charmId) {
    const item = SHOP_ITEMS[charmId];
    if (!item || !item.luckBonus || !item.spins) return null;
    const active = {
      id: item.id,
      name: item.nameVi,
      nameVi: item.nameVi,
      nameEn: item.nameEn,
      luckBonus: item.luckBonus,
      bonusPct: item.luckBonus,
      remainingSpins: item.spins
    };
    this.phaseB.economy.activeCharm = active;
    this.phaseB.economy.luck_buff = { ...active };
    this._savePhaseB(false);
    return this.getLuckBuff();
  }

  consumeLuckBuffSpins(count = 1) {
    const b = this.phaseB.economy?.activeCharm || this.phaseB.economy?.luck_buff;
    if (!b) return null;
    const dec = Math.max(1, Math.floor(Number(count) || 1));
    const nextSpins = Math.max(0, (Number(b.remainingSpins) || 0) - dec);
    if (nextSpins <= 0) {
      this.phaseB.economy.activeCharm = null;
      this.phaseB.economy.luck_buff = null;
    } else {
      const updated = { ...b, remainingSpins: nextSpins };
      this.phaseB.economy.activeCharm = updated;
      this.phaseB.economy.luck_buff = { ...updated };
    }
    this._savePhaseB(false);
    return this.getLuckBuff();
  }

  getHeartPotions() {
    return Math.max(0, Math.floor(Number(this.phaseB.economy?.heart_potions) || 0));
  }

  addHeartPotions(n = 1) {
    const amt = Math.max(0, Math.floor(Number(n) || 0));
    this.phaseB.economy.heart_potions = this.getHeartPotions() + amt;
    this._savePhaseB(false);
    return this.phaseB.economy.heart_potions;
  }

  getMaxHearts() {
    const lv = this.getSkillLevel('heart');
    return BASE_MAX_HEARTS + (lv >= 2 ? 1 : 0) + (lv >= 4 ? 1 : 0);
  }

  getHearts() {
    const maxH = this.getMaxHearts();
    const h = this.phaseB.economy?.hearts;
    if (h === undefined || h === null) return maxH;
    return Math.max(0, Math.min(maxH, Math.floor(Number(h))));
  }

  deductHeart() {
    const next = Math.max(0, this.getHearts() - 1);
    this.phaseB.economy.hearts = next;
    this._savePhaseB(false);
    return next;
  }

  restoreHeart(n = 1) {
    const maxH = this.getMaxHearts();
    const next = Math.min(maxH, this.getHearts() + Math.max(1, Math.floor(Number(n) || 1)));
    this.phaseB.economy.hearts = next;
    this._savePhaseB(false);
    return next;
  }

  useHeartPotion({ allowDirectBuy = false } = {}) {
    const maxH = this.getMaxHearts();
    if (this.getHearts() >= maxH) {
      return { success: false, error: 'hearts_full' };
    }
    if (this.getHeartPotions() >= 1) {
      this.phaseB.economy.heart_potions -= 1;
      this.phaseB.economy.hearts = Math.min(maxH, this.getHearts() + 1);
      this._savePhaseB(false);
      return { success: true, source: 'inventory', hearts: this.phaseB.economy.hearts, potions: this.phaseB.economy.heart_potions };
    }
    if (allowDirectBuy) {
      if (this.getGems() < HEART_POTION_PRICE) {
        return { success: false, error: 'not_enough_gems' };
      }
      this.deductGems(HEART_POTION_PRICE);
      this.phaseB.economy.hearts = Math.min(maxH, this.getHearts() + 1);
      this.trackQuestEvent('shop_or_export', 1);
      this._savePhaseB(false);
      return { success: true, source: 'bought', hearts: this.phaseB.economy.hearts, cost: HEART_POTION_PRICE };
    }
    return { success: false, error: 'no_potion' };
  }

  buyShopItem(itemId, qty = 1) {
    const count = Math.max(1, Math.floor(Number(qty) || 1));
    const item = SHOP_ITEMS[itemId];
    if (!item) return { success: false, error: 'Unknown item' };

    const totalCost = itemId === 'ticket_x10'
      ? this.getTicketX10Price(count)
      : item.price * count;

    if (this.getGems() < totalCost) {
      return { success: false, error: 'not_enough_gems', cost: totalCost };
    }

    this.deductGems(totalCost);
    let storedInVault = false;
    if (itemId === 'ticket_x10') {
      this.phaseB.economy.tickets_x10 = this.getTicketsX10() + count;
    } else if (item.luckBonus && item.spins) {
      // Store charm in Manual Charm Vault (do NOT auto-activate on purchase)
      this.addOwnedCharm(itemId, count);
      storedInVault = true;
    } else if (itemId === 'heart_potion') {
      this.phaseB.economy.heart_potions = this.getHeartPotions() + count;
    }

    this.trackQuestEvent('shop_or_export', 1);
    this.checkAndUnlockBadges('shop_purchase', { itemId, qty: count });
    this._savePhaseB(false);
    return { success: true, itemId, qty: count, cost: totalCost, storedInVault };
  }

  // --- 7-Day Check-In ---
  getCheckInState() {
    return this.phaseB.check_in || defaultCheckInState();
  }

  canClaimCheckIn(now = new Date()) {
    const today = getLocalDateKey(now);
    return this.getCheckInState().lastCheckInDate !== today;
  }

  claimCheckIn(now = new Date()) {
    const today = getLocalDateKey(now);
    const ci = this.getCheckInState();
    if (ci.lastCheckInDate === today) {
      return { success: false, error: 'already_claimed', streakDay: ci.streakDay, lastCheckInDate: ci.lastCheckInDate };
    }

    let nextStreak = 1;
    if (ci.lastCheckInDate && isConsecutiveDay(ci.lastCheckInDate, today)) {
      nextStreak = ci.streakDay >= 7 ? 1 : ci.streakDay + 1;
    }

    this.phaseB.check_in = {
      lastCheckInDate: today,
      streakDay: nextStreak
    };

    const reward = CHECK_IN_REWARDS[nextStreak - 1] || CHECK_IN_REWARDS[0];
    if (reward.gems) this.addGems(reward.gems);
    if (reward.charm) this.activateLuckCharm(reward.charm);
    if (reward.heartPotions) this.phaseB.economy.heart_potions = this.getHeartPotions() + reward.heartPotions;
    if (reward.tickets) this.phaseB.economy.tickets_x10 = this.getTicketsX10() + reward.tickets;
    if (reward.sp) this.phaseB.skill_tree.sp = this.getUnspentSP() + reward.sp;

    this.ensureQuestResets(now);
    this.phaseB.weekly_quests.progress.weekly_checkin_5 = Math.min(
      5,
      (Number(this.phaseB.weekly_quests.progress.weekly_checkin_5) || 0) + 1
    );

    this._savePhaseB(false);
    this.checkAndUnlockBadges('checkin', { streakDay: nextStreak });
    return { success: true, streakDay: nextStreak, reward, lastCheckInDate: today };
  }

  // --- Daily & Weekly Quests ---
  trackQuestEvent(eventType, amount = 1, now = new Date()) {
    this.ensureQuestResets(now);
    const inc = Math.max(1, Math.floor(Number(amount) || 1));
    const dq = this.phaseB.daily_quests.progress;
    const wq = this.phaseB.weekly_quests.progress;

    if (eventType === 'spin') {
      dq.daily_spin_1 = (Number(dq.daily_spin_1) || 0) + inc;
      wq.weekly_spin_10 = (Number(wq.weekly_spin_10) || 0) + inc;
    } else if (eventType === 'story') {
      dq.daily_story_1 = (Number(dq.daily_story_1) || 0) + inc;
      wq.weekly_story_3 = (Number(wq.weekly_story_3) || 0) + inc;
    } else if (eventType === 'shop_or_export') {
      dq.daily_shop_or_export = (Number(dq.daily_shop_or_export) || 0) + inc;
    } else if (eventType === 'checkin') {
      wq.weekly_checkin_5 = (Number(wq.weekly_checkin_5) || 0) + inc;
    }

    this._savePhaseB(false);
  }

  claimDailyQuest(questId, now = new Date()) {
    this.ensureQuestResets(now);
    const def = DAILY_QUEST_DEFS.find(q => q.id === questId);
    if (!def) return { success: false, error: 'Unknown daily quest' };
    if (this.phaseB.daily_quests.claimed[questId]) return { success: false, error: 'already_claimed' };
    const prog = Number(this.phaseB.daily_quests.progress[questId]) || 0;
    if (prog < def.target) return { success: false, error: 'not_completed' };

    this.phaseB.daily_quests.claimed[questId] = true;
    if (def.rewardGems) this.addGems(def.rewardGems);
    this._savePhaseB(false);
    return { success: true, questId, reward: def };
  }

  claimWeeklyQuest(questId, now = new Date()) {
    this.ensureQuestResets(now);
    const def = WEEKLY_QUEST_DEFS.find(q => q.id === questId);
    if (!def) return { success: false, error: 'Unknown weekly quest' };
    if (this.phaseB.weekly_quests.claimed[questId]) return { success: false, error: 'already_claimed' };
    const prog = Number(this.phaseB.weekly_quests.progress[questId]) || 0;
    if (prog < def.target) return { success: false, error: 'not_completed' };

    this.phaseB.weekly_quests.claimed[questId] = true;
    if (def.rewardGems) this.addGems(def.rewardGems);
    if (def.rewardSp) this.phaseB.skill_tree.sp = this.getUnspentSP() + def.rewardSp;
    if (def.rewardCharm) this.activateLuckCharm(def.rewardCharm);
    if (def.rewardTickets) this.phaseB.economy.tickets_x10 = this.getTicketsX10() + def.rewardTickets;

    this._savePhaseB(false);
    return { success: true, questId, reward: def };
  }

  hasUnclaimedQuestBadge(now = new Date()) {
    this.ensureQuestResets(now);
    if (this.canClaimCheckIn(now)) return true;
    for (const q of DAILY_QUEST_DEFS) {
      if (!this.phaseB.daily_quests.claimed[q.id] && (Number(this.phaseB.daily_quests.progress[q.id]) || 0) >= q.target) {
        return true;
      }
    }
    for (const q of WEEKLY_QUEST_DEFS) {
      if (!this.phaseB.weekly_quests.claimed[q.id] && (Number(this.phaseB.weekly_quests.progress[q.id]) || 0) >= q.target) {
        return true;
      }
    }
    if (this.hasUnclaimedBadge()) return true;
    return false;
  }

  // --- Codex ---
  getCodexClaimed() {
    return this.phaseB.codex_claimed || {};
  }

  claimCodexSet(setId, rewardGems = 0, rewardSp = 0) {
    if (!setId) return { success: false, error: 'Invalid setId' };
    if (this.phaseB.codex_claimed[setId]) return { success: false, error: 'already_claimed' };
    this.phaseB.codex_claimed[setId] = true;
    if (rewardGems > 0) this.addGems(rewardGems);
    if (rewardSp > 0) this.phaseB.skill_tree.sp = this.getUnspentSP() + rewardSp;
    this._savePhaseB(false);
    return { success: true, setId, rewardGems, rewardSp };
  }

  // --- Badges / Achievements (20 Badges across 5 tiers) ---
  getBadgesState() {
    if (!this.phaseB.badges || typeof this.phaseB.badges !== 'object') {
      this.phaseB.badges = defaultBadgesState();
    }
    return this.phaseB.badges;
  }

  getEquippedBadge() {
    const id = this.getBadgesState().equipped;
    if (!id) return null;
    return BADGE_MAP.get(id) || null;
  }

  equipBadge(badgeId) {
    const bs = this.getBadgesState();
    if (!badgeId) {
      bs.equipped = null;
      this._savePhaseB(false);
      return { success: true, equipped: null };
    }
    if (!bs.unlocked[badgeId]) {
      return { success: false, error: 'badge_locked' };
    }
    bs.equipped = badgeId;
    this._savePhaseB(false);
    return { success: true, equipped: badgeId, badge: BADGE_MAP.get(badgeId) || null };
  }

  claimBadgeReward(badgeId) {
    const bs = this.getBadgesState();
    const badge = BADGE_MAP.get(badgeId);
    if (!badge) return { success: false, error: 'unknown_badge' };
    if (!bs.unlocked[badgeId]) return { success: false, error: 'badge_locked' };
    if (bs.claimed[badgeId]) return { success: false, error: 'already_claimed' };

    bs.claimed[badgeId] = true;
    const r = badge.reward || {};
    if (r.gems) this.addGems(r.gems);
    if (r.sp) this.phaseB.skill_tree.sp = this.getUnspentSP() + r.sp;
    if (r.tickets_x10) this.phaseB.economy.tickets_x10 = this.getTicketsX10() + r.tickets_x10;
    if (r.luck_charm) this.activateLuckCharm(r.luck_charm);

    this._savePhaseB(false);
    return { success: true, badgeId, reward: r, badge };
  }

  hasUnclaimedBadge() {
    const bs = this.getBadgesState();
    return Object.keys(bs.unlocked).some(id => !bs.claimed[id]);
  }

  /**
   * Evaluate and unlock eligible badges based on eventType + payload + live state.
   * Returns an array of newly unlocked badge objects.
   */
  checkAndUnlockBadges(eventType = '', payload = {}) {
    const bs = this.getBadgesState();
    const st = bs.stats;
    const newlyUnlocked = [];

    const unlock = id => {
      if (!BADGE_MAP.has(id) || bs.unlocked[id]) return;
      bs.unlocked[id] = Date.now();
      newlyUnlocked.push(BADGE_MAP.get(id));
    };

    // Update event stats
    if (eventType === 'shop_purchase') {
      st.shopPurchases = (Number(st.shopPurchases) || 0) + 1;
      unlock('first_shop');
      if (st.shopPurchases >= 10) unlock('shop_10');
    } else if (eventType === 'export') {
      unlock('first_export');
    } else if (eventType === 'ticket_x10') {
      unlock('first_ticket_x10');
    } else if (eventType === 'clash') {
      st.clashes = (Number(st.clashes) || 0) + 1;
      unlock('first_clash');
      if (st.clashes >= 5) unlock('clash_5');
    } else if (eventType === 'story_complete') {
      st.storiesCompleted = (Number(st.storiesCompleted) || 0) + 1;
      unlock('first_story');
      if (st.storiesCompleted >= 3) unlock('story_3');
    } else if (eventType === 'gift_code') {
      unlock('gift_code_first');
    } else if (eventType === 'bad_ending') {
      unlock('bad_ending_0_hearts');
    } else if (eventType === 'admin_unlocked') {
      unlock('unlock_admin_mode');
    } else if (eventType === 'minigame_win') {
      if (payload.gameKey) {
        const set = new Set(Array.isArray(st.wonMiniGameTypes) ? st.wonMiniGameTypes : []);
        set.add(String(payload.gameKey));
        st.wonMiniGameTypes = [...set];
        if (st.wonMiniGameTypes.length >= 6) unlock('win_all_6_minigames');
      }
      if (!payload.lostHeart) {
        st.perfectMiniGames = (Number(st.perfectMiniGames) || 0) + 1;
        if (st.perfectMiniGames >= 5) unlock('minigame_5_perfect');
      }
    } else if (eventType === 'spin' || eventType === 'pull') {
      unlock('first_spin');
      const card = payload.card || null;
      const tier = String(payload.tier || (card && card.tier) || '').toLowerCase();
      const score = Number(payload.score ?? (card && card.score) ?? 0);

      if (tier === 'common') {
        st.commonStreak = (Number(st.commonStreak) || 0) + 1;
        if (st.commonStreak >= 5) unlock('common_streak_5');
      } else if (tier) {
        st.commonStreak = 0;
      }

      if (tier === 'rare') unlock('first_rare');
      if (tier === 'myth' || tier === 'mythic' || Boolean(card && card.isLimitCard)) unlock('first_mythic');
      if (Boolean(card && card.isSecretRecipe)) unlock('secret_recipe');
      if (score >= 95) unlock('pull_95_match');
    }

    // Live-state checks (always evaluated)
    if (this.getTotalSpins() >= 1) unlock('first_spin');
    if (this.getTotalSpins() >= 10) unlock('spin_10');
    if (this.getTotalSpins() >= 50) unlock('spin_50');
    if (this.getTotalSpins() >= 100) unlock('spin_100');
    if (this.getTotalExports() >= 1) unlock('first_export');
    if (st.shopPurchases >= 1) unlock('first_shop');
    if (st.shopPurchases >= 10) unlock('shop_10');
    if (st.clashes >= 1) unlock('first_clash');
    if (st.clashes >= 5) unlock('clash_5');
    if ((Number(st.storiesCompleted) || 0) >= 3) unlock('story_3');
    if (this.redeemedGiftCodes && this.redeemedGiftCodes.length >= 1) unlock('gift_code_first');
    if (this.getCheckInState().streakDay >= 3) unlock('checkin_3');
    if (this.getCheckInState().streakDay >= 7) unlock('checkin_7');
    if (this.getSkillLevel('luck') >= 5) unlock('max_luck_skill');
    const totalSkillLv = ['luck', 'memory', 'economy', 'heart', 'bot_mastery']
      .reduce((sum, k) => sum + this.getSkillLevel(k), 0);
    if (totalSkillLv >= 3) unlock('skill_3');
    if (totalSkillLv >= 10) unlock('skill_10');
    if (this.getTotalOwnedCharms() >= 3) unlock('charm_stacker');
    if (this.isAdmin) unlock('unlock_admin_mode');
    if (this.inventoryModel && typeof this.inventoryModel.getItems === 'function') {
      const uniqueNames = new Set(
        this.inventoryModel.getItems()
          .map(it => it && it.card && String(it.card.name || '').toLowerCase().trim())
          .filter(Boolean)
      );
      if (uniqueNames.size >= 5) unlock('own_5_cards');
      if (uniqueNames.size >= 15) unlock('own_15_cards');
      if (uniqueNames.size >= 30) unlock('own_30_cards');
      if (uniqueNames.size >= 50) unlock('own_50_cards');
    }

    if (newlyUnlocked.length > 0) {
      this._savePhaseB(false);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        newlyUnlocked.forEach(badge => {
          try {
            window.dispatchEvent(new CustomEvent('way:badge-unlocked', { detail: { badge } }));
          } catch (_) {}
        });
      }
    }

    return newlyUnlocked;
  }

  // --- Gift Codes ---
  getRedeemedGiftCodes() {
    if (!Array.isArray(this.redeemedGiftCodes)) this.redeemedGiftCodes = [];
    return [...this.redeemedGiftCodes];
  }

  hasRedeemedGiftCode(rawCode) {
    const code = normalizeGiftCode(rawCode);
    if (!code) return false;
    return this.getRedeemedGiftCodes().includes(code);
  }

  redeemGiftCode(rawCode) {
    const code = normalizeGiftCode(rawCode);
    const isVi = this.lang === 'vi';
    if (!code) {
      return {
        success: false,
        error: 'empty',
        message: isVi ? 'Vui lòng nhập mã Gift Code!' : 'Please enter a Gift Code!'
      };
    }

    const entry = findGiftCode(code);
    if (!entry) {
      return {
        success: false,
        error: 'not_found',
        message: isVi ? `Mã "${code}" không tồn tại.` : `Gift Code "${code}" does not exist.`
      };
    }
    if (entry.enabled !== true) {
      return {
        success: false,
        error: 'disabled',
        message: isVi ? `Mã "${code}" hiện đang tạm khóa.` : `Gift Code "${code}" is currently disabled.`
      };
    }
    if (isGiftCodeExpired(entry)) {
      return {
        success: false,
        error: 'expired',
        message: isVi ? `Mã "${code}" đã hết hạn.` : `Gift Code "${code}" has expired.`
      };
    }
    if (this.hasRedeemedGiftCode(code)) {
      if (entry && entry.repeatable) {
        // For repeatable codes that were already redeemed,
        // return success without granting duplicate rewards.
        // The AppController will handle closing the dialog and
        // opening the cinematic overlay.
        const msgVi = `Mã "${code}" đã được sử dụng trước đó. Cinematic sẽ được phát lại kèm quà tặng đã nhận.`;
        const msgEn = `Gift Code "${code}" was already redeemed. Cinematic will be played again with rewards shown.`;
        return {
          success: true,
          code,
          title: entry.title || code,
          summary: formatGiftRewardsSummary(entry.rewards, isVi),
          rewards: entry.rewards || {},
          message: isVi ? msgVi : msgEn
        };
      }
      return {
        success: false,
        error: 'already_redeemed',
        message: isVi ? `Bạn đã sử dụng mã "${code}" trước đó rồi!` : `You have already redeemed "${code}"!`
      };
    }

    const r = entry.rewards || {};
    if (Number(r.gems) > 0) this.addGems(Number(r.gems));
    if (Number(r.tickets_x10) > 0) this.addTicketsX10(Number(r.tickets_x10));
    if (Number(r.heartPotions) > 0) this.addHeartPotions(Number(r.heartPotions));
    if (Number(r.sp) > 0) this.addSP(Number(r.sp), false);
    if (Array.isArray(r.charms)) {
      r.charms.forEach(c => {
        if (!c || !c.id) return;
        const resolvedId = resolveGiftCharmId(c.id);
        const count = Math.max(1, Math.floor(Number(c.count) || 1));
        if (resolvedId) this.addOwnedCharm(resolvedId, count);
      });
    }

    this.redeemedGiftCodes = [...new Set([...this.getRedeemedGiftCodes(), code])];
    this._save(this.giftCodesKey, this.redeemedGiftCodes);
    this.checkAndUnlockBadges('gift_code', { code });
    this._savePhaseB(true);

    const summary = formatGiftRewardsSummary(r, isVi);
    return {
      success: true,
      code,
      title: entry.title || code,
      summary,
      rewards: r,
      message: isVi
        ? `🎉 Nhận quà thành công (${entry.title || code}): ${summary}`
        : `🎉 Redeemed (${entry.title || code}): ${summary}`
    };
  }

  getEffectiveInputs(upgradeState, isServerAdmin = false) {
    // When server admin, return ALL filters unlocked.
    if (isServerAdmin === true) {
      const f = this.fields;
      return {
        universe: f.universe || 'historical',
        name: String(f.uName || '').trim() || this.t('anon'),
        age: Math.min(120, Math.max(1, Number(f.uAge) || 25)),
        gender: this.cleanGender(f.uGender),
        hobbies: String(f.uHobby || '').trim(),
        roleKey: f.uRole || 'random',
        roleCustom: String(f.uRoleCustom || '').trim(),
        skin: f.skin || '#c68642',
        tgender: f.tGender || 'any',
        era: this.getBirthYear(),
        eraYear: this.getBirthYear(),
        year: this.getBirthYear(),
        selectedMinYear: this.getBirthYear(),
        ethnicity: f.ethnicity || 'any',
        ethnicityCustom: String(f.ethnicityCustom || '').trim(),
        religion: f.religion || 'any',
        country: f.country || 'any',
        trait: String(f.trait || '').trim(),
        absurd: Number(f.absurd) || 50
      };
    }

    // Player-level gating: only filters unlocked by current level
    const level = Number(upgradeState?.level) || 1;
    const levelMax = 10;
    const unlocked = (level >= levelMax); // all unlocked at max level

    // Level-based filter unlocks per the spec:
    // Lv.1: universe, name, age, gender, hobbies, role, skin, tgender, era/year/yearSel, ethnicity, religion, country, trait, absurd
    // Lv.5+: detail mode filters (country, gender, era, hobby, ethnicity, religion) via detailModeTicket
    // Lv.6+: Ethnicity
    // Lv.7+: Auto-Spin Ticket system
    // Lv.8+: Auto-Speed Boost, Religion, Skin Tone
    // Lv.9+: Skin Tone (already included)
    // Lv.10: Legendary roulette aura + max perks

    const levelData = {
      1: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      2: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      3: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      4: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      5: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      6: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      7: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      8: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      9: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd'],
      10: ['universe', 'name', 'age', 'gender', 'hobbies', 'roleKey', 'roleCustom', 'skin', 'tgender', 'era', 'eraYear', 'year', 'selectedMinYear', 'ethnicity', 'religion', 'country', 'trait', 'absurd']
    };

    const allowedKeys = unlocked ?
      Object.keys(levelData[levelData.length - 1]) :
      (levelData[level] || levelData[1]);

    // Build inputs only from allowed keys
    const f = this.fields;
    const inputs = {};

    const mapField = (modelKey, inputKey) => {
      if (allowedKeys.includes(inputKey)) {
        inputs[inputKey] = f[modelKey] !== undefined ? f[modelKey] : (inputKey === 'absurd' ? 50 : 'any');
      }
    };

    mapField('universe', 'universe');
    mapField('uName', 'name');
    mapField('uAge', 'age');
    mapField('uGender', 'gender');
    mapField('uHobby', 'hobbies');
    mapField('uRole', 'roleKey');
    mapField('uRoleCustom', 'roleCustom');
    mapField('skin', 'skin');
    mapField('tGender', 'tgender');
    mapField('eraYear', 'era');
    mapField('year', 'eraYear');
    mapField('era', 'year');
    mapField('selectedMinYear', 'selectedMinYear');
    mapField('ethnicity', 'ethnicity');
    mapField('ethnicityCustom', 'ethnicityCustom');
    mapField('religion', 'religion');
    mapField('country', 'country');
    mapField('trait', 'trait');
    mapField('absurd', 'absurd');

    return inputs;
  }

  getStoryTone() {
    return this.storyTone;
  }

  getToneLabel(tone = this.storyTone, lang = this.lang) {
    const labels = {
      comedy: { en: 'Hài hước / Bựa', vi: 'Hài hước / Bựa' },
      epic: { en: 'Hào hùng / Sử thi', vi: 'Hào hùng / Sử thi' },
      tragic: { en: 'Bi tráng / Cảm động', vi: 'Bi tráng / Cảm động' },
      mystery: { en: 'Bí ẩn / Kinh dị', vi: 'Bí ẩn / Kinh dị' }
    };
    return (labels[tone] && labels[tone][lang]) || tone;
  }
}

/**
 * Effective Input Gating (Master Upgrade v2.1 — Phase 1).
 * Returns ONLY filters unlocked by the player's current `level`
 * (or all filters if `isServerAdmin === true`).
 * Never silently applies locked filters (`hobby`, `ethnicity`, `religion`, `skinTone`, `era`)
 * left over from an older profile.
 *
 * Unlock schedule:
 *   Lv.1+: universe, country, tgender/gender, absurd
 *   Lv.3+: era (eraFrom, eraTo, eraYear, year, selectedMinYear)
 *   Lv.5+: hobby / trait (+ Detail Mode)
 *   Lv.7+: ethnicity / ethnicityCustom
 *   Lv.9+: religion, skin / skinTone
 */
export function getEffectiveInputs(profile, upgradeState = null, isServerAdmin = false) {
  const src = (profile && typeof profile.getInputs === 'function')
    ? profile.getInputs()
    : (profile && typeof profile === 'object' ? { ...profile } : {});

  const level = Math.max(1, Math.min(10, Math.floor(Number(upgradeState && upgradeState.level) || 1)));
  const unlockAll = isServerAdmin === true;

  const out = {
    universe: src.universe || 'historical',
    name: src.name ?? src.uName ?? '',
    age: src.age ?? src.uAge ?? 25,
    gender: src.gender ?? src.uGender ?? '',
    roleKey: src.roleKey ?? src.uRole ?? 'random',
    roleCustom: src.roleCustom ?? src.uRoleCustom ?? '',
    tgender: src.tgender ?? src.tGender ?? 'any',
    country: src.country || 'any',
    absurd: src.absurd != null ? Number(src.absurd) : 50,
    // Locked-by-default fields
    era: 'any',
    eraYear: 500,
    year: 500,
    eraFrom: null,
    eraTo: null,
    selectedMinYear: 500,
    hobbies: '',
    hobby: '',
    trait: '',
    ethnicity: 'any',
    ethnicityCustom: '',
    religion: 'any',
    skin: 'any',
    skinTone: 'any'
  };

  if (unlockAll || level >= 3) {
    const minY = src.selectedMinYear ?? src.eraYear ?? src.year ?? src.era;
    const numY = Number(minY);
    out.era = Number.isFinite(numY) ? numY : (minY || 'any');
    out.eraYear = Number.isFinite(numY) ? numY : 500;
    out.year = Number.isFinite(numY) ? numY : 500;
    out.selectedMinYear = Number.isFinite(numY) ? numY : 500;
    out.eraFrom = src.eraFrom != null && Number.isFinite(Number(src.eraFrom)) ? Number(src.eraFrom) : null;
    out.eraTo = src.eraTo != null && Number.isFinite(Number(src.eraTo)) ? Number(src.eraTo) : null;
  }

  if (unlockAll || level >= 5) {
    const h = String(src.hobbies ?? src.hobby ?? src.uHobby ?? '').trim();
    const tr = String(src.trait ?? '').trim();
    out.hobbies = h;
    out.hobby = h;
    out.trait = tr;
  }

  if (unlockAll || level >= 7) {
    out.ethnicity = src.ethnicity || 'any';
    out.ethnicityCustom = String(src.ethnicityCustom || '').trim();
  }

  if (unlockAll || level >= 9) {
    out.religion = src.religion || 'any';
    const skinVal = src.skinTone ?? src.skin ?? 'any';
    out.skin = skinVal || 'any';
    out.skinTone = skinVal || 'any';
  }

  return out;
}

export default UserProfileModel;
