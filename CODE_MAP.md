# CODE_MAP.md — WhoAreU Architecture Guide

Quick navigation map for future AI & human contributors. Keep entries short and current.

---

## 1. Entry Point & Styling
- `index.html`: Single-page app shell, topbar, views (`#gachaView`, `#archiveView`, `#shopView`, `#clashView`, `#achievementsView`, `#historyView`), modals (`#profileDlg`, `#settingsDlg`, `#multiPullDlg`, `#upgradeBlockDlg`, `#adminPoolDlg`, `#giftCodeDlg`), overlays (`#giftcodeVideoOverlay`, `#bottomAudioVisualizer`).
- `css/themes.css`: Theme variables (dark/light) & 6-tier rarity accents (`.t-common`, `.t-uncommon`, `.t-rare`, `.t-epic`, `.t-legendary`, `.t-myth`).
- `css/main.css`: Layout grid, topbar, responsive breakpoints.
- `css/components.css`: Cards, roulette strip, `#multiPullGrid` 5×2 portrait layout, animated high-tier card FX (`EPIC`/`LEGENDARY`/`MYTHIC`), avatar preview, admin sandbox, `#bgmVizBars`, `#bottomAudioVisualizer`, `#giftcodeVideoOverlay`.
- `js/app.js`: Bootstrap entry — instantiates `AppController` and runs `app.bootstrap()`.

---

## 2. Backend APIs (`api/`)
- `api/_db.js`: Neon Postgres connection + `fallbackStore` (in-memory local dev), table migrations (`user_resources`, `user_cards`, `discovered_characters`, `avatar_url`), `validateAvatarUrl()` (max 180 KB), and atomic `exchangeCardsForUpgradeTickets()` (Option B: `10 RARE→1`, `5 EPIC→1`, `1 LEGENDARY→2`, `1 MYTHIC→10`).
- `api/sync-state.js`: `GET`/`POST`/`DELETE` account state sync (gems, pity, spins, exports, `avatarUrl`, `settings_json`, server-validated `is_admin`).
- `api/exchange-upgrade-tickets.js`: `POST` atomic Forge card-to-ticket exchange endpoint.
- `api/save-card.js`: `POST` persist rolled card into `user_cards`.
- `api/character-pool.js`: `GET`/`POST` persistent Neon `discovered_characters` pool.
- `api/track-export.js`: `POST` track canvas export events.

---

## 3. Models (`js/models/`)
- `GachaModel.js`: 6-tier rarity ladder (`common: 48`, `uncommon: 24`, `rare: 14.5`, `epic: 9.5`, `legendary: 2.5`, `myth: 1.5`), canonical `normalizeTier()` / `isRareOrHigher()` / `isLegendaryOrHigher()`, 2-tier pity (`PITY_MAX = 10` for RARE+, `LEG_PITY_MAX = 25` for LEGENDARY+), Admin rate overrides (`wg_admin_rates_v1`), `buildWheel()`, `buildMultiPulls()`, `evaluateSecretRecipes()`, `buildSecretCard()`.
- `ScoringEngine.js`: 3-stage candidate scoring (`matchScore` 0–100, hidden `fameFactor` 0–1, `finalRankScore`), Detail Mode 6-slider normalization, 6-tier score thresholds.
- `UserProfileModel.js`: Profile state, ~195 `WORLD_COUNTRIES`, `i18n`, Gems/Economy, Skill Tree, Check-In, Quests, Badges, Gift Code redemption (`redeemGiftCode`), `avatarUrl`, `musicVisualizerEnabled` (default `false`), `bottomVisualizerEnabled` (default `false`), `adminFreeShop`, `syncStateToRemote()`, `syncFromRemote()`. *(Note: keeps a local `normalizeTier()` helper to prevent circular imports with `GachaModel` → `ScoringEngine`.)*
- `InventoryModel.js`: Local-first card inventory (`wg_inv`), remote sync (`saveCardToRemote`, `syncFromRemoteCards`), 6-tier `getStats()`.
- `GachaUpgradeModel.js`: Lv.1–10 "Khối Nâng Cấp" costs, Detail Mode weights, Auto-Spin ticket/speed boost state.
- `WikipediaModel.js` / `MultiSourceCrawler.js`: Live Wikipedia, Wikidata two-stage SPARQL, Fandom/Jikan discovery, image resolution, and offline pools.
- `StoryModel.js` / `CompanionBotModel.js` / `ClashModel.js`: Story engine (LLM + offline), Lumi companion bot, Clash Arena battles.

---

## 4. Views (`js/views/`)
- `RouletteView.js`: CS:GO horizontal wheel strip, deceleration physics, 2-tier pity bar (`RARE+: X/10 · LEG+: Y/25`), portrait rescue (`resolveLivePortrait`), screen bursts.
- `CardView.js`: Result card (`#rcard`), Dossier badge, 10X portrait result grid (`showMultiPullModal`), Inventory grid/detail, Canvas export (`drawPaper`, `drawHolo`), Mythic audio & beat pulse, confetti.
- `ProfileView.js`: Profile modal (`#profileDlg`), avatar upload/crop/resize (`200×200`), Target Filter Console, searchable country filter, Dual-Range Era inputs (`#fEraFrom`, `#fEraTo` — free typing on `input`, clamp/swap on `blur`/`change`/`Enter`), level lock badges.
- `SettingsView.js`: AI provider/key/model settings, `#sMythicPulse`, `#sBgmEnabled`, `#sMusicVisualizer`, `#sBottomVisualizer`, Companion Bot toggles.
- `BgmPlayerView.js`: Draggable BGM widget (`#bgmPlayer`), compact `#bgmVizBars`, fixed full-width `#bottomAudioVisualizer`, `pauseForVideo()`/`restoreAfterVideo()`.
- `PhaseBView.js`: Shop, Forge (Option B atomic ticket exchange), Inventory Items vault, Quests, Skill Tree, Codex, Badges, Clash Arena.
- `UpgradeView.js`: Topbar circular SVG progress ring (`#btnOpenUpgrade`) & `#upgradeBlockDlg` modal.
- `StoryView.js` / `MiniGameView.js` / `CompanionBotView.js` / `AudioView.js`: Story overlay, 6 HTML5 mini-games, Lumi floating widget, Web Audio SFX.

---

## 5. Controllers (`js/controllers/`) & Data (`js/data/`)
- `AppController.js`: Master orchestrator — isolated `safeRun()` init, SPA tab switching, Topbar avatar reflection (`updateTopbarAvatar`), Admin Control Panel + Sandbox controls, Giftcode `TRUONGCON` video overlay (`openGiftcodeVideoOverlay`).
- `GachaController.js`: 1X/10X spin flow, Auto-Spin timer, `[GachaRoll]` diagnostic log, pity updates, inventory persistence.
- `StoryController.js`: Hybrid story/mini-game chapter loop & rewards.
- `js/data/GiftCodes.js`: Centralized giftcode catalog (`WAY2026`, `TRUONGCON`).
- `js/data/SecretRecipes.js`: Custom MYTHIC/LIMIT recipe definitions.
- `js/data/assets/giftcodes/truongcon/README.md`: Drop folder for `cinematic.mp4` & optional `poster.webp`.

---

## 6. Quick Lookup — Common Edit Tasks
| Task | Files to Edit |
|---|---|
| Change drop rates or Pity caps | `js/models/GachaModel.js`, `js/views/RouletteView.js` |
| Edit 10X pull card layout | `js/views/CardView.js` (`showMultiPullModal`), `css/components.css` (`#multiPullGrid`) |
| Fix/change Era range inputs | `js/views/ProfileView.js` (`syncEraPair`), `index.html` (`#eraDualRange`) |
| Edit Forge ticket exchange recipes | `api/_db.js` (`UPGRADE_EXCHANGE_RECIPES`), `js/views/PhaseBView.js` |
| Modify Admin Sandbox / Rate sliders | `index.html` (`#adminPoolDlg`), `js/controllers/AppController.js` |
| Edit BGM / Visualizers | `js/views/BgmPlayerView.js`, `js/views/SettingsView.js`, `css/components.css` |
| Add a Giftcode or cinematic video | `js/data/GiftCodes.js`, `js/controllers/AppController.js` |
| Edit Profile Avatar upload / DB sync | `js/views/ProfileView.js`, `js/models/UserProfileModel.js`, `api/sync-state.js`, `api/_db.js` |
