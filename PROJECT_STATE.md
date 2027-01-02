# PROJECT_STATE.md — WhoAreU (Live Wikipedia Gacha)

Persistent AI handoff file. Update at the end of **every** task: list modified file paths and current status.
See **[CODE_MAP.md](CODE_MAP.md)** for a concise architecture & quick-lookup guide.
Last updated: 2027-01-02 (10X Portrait Cards, Rebalanced 2.5% Legendary + 2-Tier Pity, Free Era Typing, Bottom Audio Visualizer, CODE_MAP.md)

---

## v2.3 Polish: 10X Portrait Cards, 2-Tier Pity, Era Typing, Bottom Visualizer & CODE_MAP (2027-01-02)

- **Task 1 — 10X Pull Result Portrait Cards (`js/views/CardView.js`, `css/components.css`):** Upgraded `#multiPullGrid` to responsive 5×2 desktop (`3` / `2` cols mobile) vertical portrait cards (`aspect-ratio: 3/4`, `object-fit: cover; object-position: top center;`) displaying portrait/initials, full name, rarity badge, and match `%`, with internal scrolling so **"Xem Thẻ Cao Nhất"** is never clipped.
- **Task 2 — Rebalanced Drop Rates & 2-Tier Pity (`js/models/GachaModel.js`, `js/controllers/GachaController.js`, `js/views/RouletteView.js`, `index.html`):**
  - Rates (sum = `100%`): `common: 48%`, `uncommon: 24%`, `rare: 14.5%`, `epic: 9.5%`, `legendary: 2.5%`, `myth: 1.5%`.
  - 2-Tier Pity: `PITY_MAX = 10` guarantees `RARE+` (resets on `rare`/`epic`/`legendary`/`myth`); `LEG_PITY_MAX = 25` guarantees `LEGENDARY+` (persisted in `wg_leg_pity`, resets on `legendary`/`myth`). Displayed as `RARE+: X/10 · LEG+: Y/25`.
- **Task 3 — Era Direct Typing Fix (`js/views/ProfileView.js`):** Stopped `#fEraFrom` / `#fEraTo` from clamping or snapping on `input`; commit, clamp, auto-swap (`from > to`), and sync dual-range sliders strictly on `blur`, `change`, or `Enter`.
- **Task 4 — Bottom-of-Screen Full-Width Visualizer (`index.html`, `js/models/UserProfileModel.js`, `js/views/SettingsView.js`, `js/views/BgmPlayerView.js`, `css/components.css`):** Kept compact `#bgmVizBars` untouched and added fixed `#bottomAudioVisualizer` (`bottom: 0; pointer-events: none; z-index: 40;`) controlled by `bottomVisualizerEnabled: false` (default OFF) via `#sBottomVisualizer` ("🌊 Dải sóng nhạc đáy màn hình").
- **Task 5 — Architecture Map (`CODE_MAP.md`):** Created concise root-level code map listing modules, responsibilities, DOM IDs, and quick edit lookup table.
- **Verification:** `node --check` passed on all modified `.js` files, `import('./js/app.js')` loads with zero errors, and `node verify_all_tasks.mjs` passed **13/13** tests.

---

## Tasks 0–5: Full Gacha Pipeline Fix, 6 Tiers, Avatar, Sandbox, Visualizer & TRUONGCON (2027-01-02)

### Root Cause Found (Task 0 — Full Gacha Pipeline Audit)
1. **`GachaModel.buildWheel()` / `buildMultiPulls()` discarded the rolled rarity:** When a high-tier bucket (`myth`, `rare`, etc.) was empty (common because `ScoringEngine` only ever assigned `myth` to `isSecretRecipe` cards), `buildWheel()` replaced the empty bucket with `pool` and returned a candidate whose `.tier` was still `'common'` or `'mid'`. `GachaController` then recorded, rendered, and persisted that downgraded `winner.tier` instead of the rolled tier.
2. **`GachaModel.pickTier()` skipped empty buckets:** `TIERS.filter(k => byTier[k].length)` silently dropped high tiers before rolling, breaking Admin `100% RARE` / `100% MYTHIC` overrides when natural buckets were empty.
3. **Stale 4-tier `wg_admin_rates_v1` overrides & missing admin gating:** `getAdminRateOverrides()` did not gate against non-admin users or clear stale 4-tier overrides missing the new tiers (`uncommon`, `epic`, `legendary`).
4. **Inconsistent rarity lists across modules:** `ScoringEngine`, `InventoryModel`, `UserProfileModel`, `CardView`, `RouletteView`, `PhaseBView`, and `api/_db.js` each hardcoded 4-tier checks, collapsing unknown tiers to `'common'`.

### Changes Applied
- **Task 0 & Task 1 (Gacha Pipeline + 6 Tiers + Option B Forge + Animated Cards):**
  - `js/models/GachaModel.js`: Single canonical 6-tier ladder (`common` 46%, `uncommon` 24%, `rare` 14%, `epic` 10%, `legendary` 4.5%, `myth` 1.5%), exported `normalizeTier()`, `isRareOrHigher()`, `getTierDisplayLabel()`, `TIER_RANK`, `RARE_PLUS_TIERS`. Legacy aliases mapped cleanly (`mid` → `uncommon`, `covert` → `rare`, `mythic`/`myth` → `myth`). Fixed `pickTier()` to never skip empty buckets; added `_promoteCardToTier()` so `buildWheel()` and `buildMultiPulls()` always preserve the rolled rarity on fallback candidates; gated `getAdminRateOverrides()` behind `isAdminUnlocked()` and auto-cleared stale 4-tier overrides; fixed sequential pity in X10 pulls so pity only resets on Rare+.
  - `js/models/ScoringEngine.js`: Updated score-to-tier mapping to 6 canonical tiers.
  - `js/controllers/GachaController.js`: Normalized & preserved rolled rarity across `buildWheel`, `buildMultiPulls`, confetti/audio, rendering, and Inventory persistence; added `[GachaRoll]` diagnostic log with `{ mode, effectiveWeights, normalizedRates, rolledTier, pityCounterBefore, pityCounterAfter, poolCounts, fallbackUsed, selectedName, selectedTier, finalRenderedTier }`.
  - `js/models/InventoryModel.js`: Normalized & preserved canonical rarity on save (`saveCardToRemote`) and reload (`syncFromRemoteCards`); updated `getStats()` to all 6 tiers (+ `mid` alias).
  - `api/_db.js`, `api/exchange-upgrade-tickets.js`, `js/views/PhaseBView.js`: Updated atomic single-transaction Forge card-to-ticket exchange to Option B (`10 RARE → +1`, `5 EPIC → +1`, `1 LEGENDARY → +2`, `1 MYTHIC → +10`).
  - `css/themes.css`, `css/components.css`, `js/views/CardView.js`, `js/views/RouletteView.js`: Added 6-tier colors and GPU-friendly animations (`transform`, `opacity`, `background-position`) for `EPIC`, `LEGENDARY`, and `MYTHIC` cards respecting `prefers-reduced-motion: reduce`.
- **Task 2 (Profile Avatar Upload + Neon DB Sync):**
  - `api/_db.js`, `api/sync-state.js`: Verified/reused `avatar_url TEXT` migration and `GET`/`POST /api/sync-state` `avatarUrl` handling (max 180 KB, rejects oversized payloads with HTTP 413).
  - `js/models/UserProfileModel.js`: Added `avatarUrl` state persisted in `localStorage` (`wg_avatar_url`) and Neon DB, with `getAvatarUrl()`, `setAvatarUrl(url)`, `clearAvatarUrl()`.
  - `index.html`, `js/views/ProfileView.js`, `css/components.css`: Added circular 76×76 preview, hidden `#profileAvatarInput`, "📷 Tải ảnh lên", "✕ Xóa ảnh", and client-side center-square crop/resize to 200×200 (`image/webp` q=0.82 / `image/jpeg` fallback, rejecting raw files >5MB).
  - `js/controllers/AppController.js`: Added `updateTopbarAvatar()` rendering `<img src="${avatarUrl}" alt="Profile Avatar">` inside `#btnProfile` whenever set.
- **Task 3 (Admin Sandbox inside `#adminPoolDlg`):**
  - `index.html`, `js/controllers/AppController.js`, `css/components.css`: Added dedicated "🧪 Admin Sandbox & Test Controls" box strictly gated behind Admin Mode with Level slider (`Lv.1 → Lv.10`) + Apply button, `adminFreeShop` toggle (0 💎 purchases when ON), and instant grant buttons (`💎 +100,000`, `💎 999,999,999`, `⬆️ +50 upgradeTickets`, `⏱️ +20 autoTickets`, `🎟️ +20 tickets_x10`, `✨ +50,000 fateDust`, `🌳 +20 Skill Points`). Also expanded Admin Drop Rates tab to all 6 tiers.
- **Task 4 (Toggleable Music Visualizer Bars, Default OFF):**
  - `js/models/UserProfileModel.js`, `index.html`, `js/views/SettingsView.js`, `js/views/BgmPlayerView.js`, `css/components.css`: Added `musicVisualizerEnabled: false` (persisted in `localStorage` & `settings_json`), toggle `#sMusicVisualizer` ("📶 Hiệu ứng nhịp nhạc lên xuống"), icon toggle `#bgmVizToggleBtn`, and GPU-friendly `#bgmVizBars` shown/animated only when `musicVisualizerEnabled === true && isPlaying === true`.
- **Task 5 (Giftcode `TRUONGCON` Cinematic Video Overlay):**
  - `js/data/assets/giftcodes/truongcon/README.md` (NEW): Asset drop instructions for `cinematic.mp4` and optional `poster.webp`.
  - `js/data/GiftCodes.js`: Added `TRUONGCON` entry reusing existing giftcode system.
  - `index.html`, `js/controllers/AppController.js`, `js/views/BgmPlayerView.js`, `css/components.css`: Added `#giftcodeVideoOverlay` with Play/Pause, Mute/Unmute, progress bar, Skip, Close, Escape key support, BGM pause/restore, autoplay with manual Play fallback, and friendly missing-video fallback.

### Verification Results
- `node --check` passed on all 16 modified `.js` files.
- `node verify_all_tasks.mjs`: **ALL 13 END-TO-END REGRESSION TESTS PASSED**, including:
  - 6-tier canonical normalizer & legacy aliases (`mid`→`uncommon`, `covert`→`rare`, `mythic`→`myth`).
  - Non-admin rates clean (`46/24/14/10/4.5/1.5`) & isolated from admin overrides.
  - Stale 4-tier `wg_admin_rates_v1` cleared safely.
  - Admin `100% RARE` & `100% MYTHIC` (1X & X10) with empty natural buckets.
  - Deterministic 1,200 normal rolls dropped all 6 tiers (`common: 559, uncommon: 274, rare: 187, epic: 103, legendary: 55, myth: 22`).
  - Pity 10/10 integrity & Secret Recipe isolation.
  - Inventory save/reload preserves exact canonical rarities.
  - Option B atomic Forge exchange (`1+1+2+10 = 14 tickets`).
  - Avatar URL `GET`/`POST /api/sync-state` & HTTP 413 rejection for >180 KB.
  - Music Visualizer strictly defaults to `false` (OFF).
  - Giftcode `TRUONGCON` (case-insensitive, anti-duplicate) & `WAY2026` verified.

---

## Master Upgrade v2.1 — "KHỐI NÂNG CẤP" (Lv.1–10) (2027-01-01)

All 4 phases implemented and verified via `node verify_master_v2.mjs` (**ALL 10 CHECKS PASSED**):

- **Phase 1 — Data Model, Level/Shop Costs, Admin Auth & Atomic Exchange:**
  - `js/models/UserProfileModel.js`: Exported `getEffectiveInputs(profile, upgradeState, isServerAdmin)` + instance method `getEffectiveInputs()`; strips locked filters (`era`, `hobby`/`trait`, `ethnicity`, `religion`, `skinTone`) unless unlocked by level or `isServerAdmin === true`. Persists/hydrates `settings_json.upgrade` and server-validated `serverIsAdmin`. Added VI `notEnoughCharacters` / `notEnoughCharacters10x` messages.
  - `api/_db.js`: Added `is_admin BOOLEAN NOT NULL DEFAULT FALSE` migration column, `isAllowlistedAdmin()`, `isServerAdminUser()`, `DEFAULT_UPGRADE_STATE`, `normalizeUpgradeStateObj()`, and atomic `exchangeCardsForUpgradeTickets()` (`rare_10_to_1`: 10 RARE → +1 ticket, `myth_1_to_10`: 1 MYTHIC → +10 tickets) with single Postgres transaction, row locks, rollback, idempotency cache, and concurrency locks.
  - `api/sync-state.js`: Server-validated admin checks on `GET`/`POST`; rejects forged client-side `isAdmin: true` with HTTP `403` and strips any client-supplied admin flags from `settings_json`. Returns `upgrade`, `is_admin`, `isAdmin`.
  - `api/exchange-upgrade-tickets.js` (NEW): `POST` endpoint delegating to atomic `exchangeCardsForUpgradeTickets()`.
  - `js/models/GachaUpgradeModel.js`: Exported `DEFAULT_DETAIL_WEIGHTS`, `DEFAULT_UPGRADE_STATE`, `LEVEL_UP_COSTS` (Lv.1→10), `UPGRADE_ITEM_PRICES` (`detailModeTicket: 1200`, `autoTickets: 300`, `autoSpeedBoost: 800`), `DETAIL_WEIGHT_KEYS`, `normalizeUpgradeState()`. Fixed `addToAutoLog()` slicing bug; enforced ticket/Gem/`totalSpins` checks in `tryLevelUp()` without consuming `totalSpins`; added item purchase & perk helpers (`getSpinCost`, `getReplenishBatchCap`, `getMaxFilterPresets`, `hasLegendaryAura`, `getAutoSpinIntervalMs`).
  - **Visible "Khối Nâng Cấp" UI (Refactored Placement):**
    - `index.html`: Removed `#btnOpenUpgrade` from `.spin-actions` and placed it on the Topbar immediately **before** `#btnGems` as a 42×42px circular SVG progress ring button (`#upgradeRingProgress`, `#upgradeRingLabel`). Added `#upgradeBlockDlg` modal.
    - `js/views/UpgradeView.js` (NEW): Updates the Topbar SVG progress ring (`stroke-dashoffset` by `totalSpins` progress, 100% at Lv.10) + tooltip. Renders **Next-Level-Only Preview** inside `#upgradeBlockDlg` (or `"MAX — Đã mở khóa toàn bộ tính năng"` at Lv.10), a compact **"⚒️ Đổi vé ở Lò Rèn"** button linking straight to `#shopView` → Forge (`market`), **Detail Mode (Lv.5+)** (6 sliders + live `%` + reset), and **Auto-Spin (Lv.8+)**.
    - `js/views/PhaseBView.js`: Moved atomic Upgrade Ticket exchange (`10 RARE → +1`, `1 MYTHIC → +10` calling `POST /api/exchange-upgrade-tickets` with confirmation dialogs) into **Shop → Chợ / Rèn (`renderMarketForge`)**. Added **Vé Nâng Cấp (`upgradeTickets`)** as a real item card in **Inventory → Vật phẩm (`renderCharmVault` / `renderInventoryItems`)** with `×N` badge and quick **"⬆️ Mở Khối Nâng Cấp"** button.
    - `js/views/ProfileView.js`: Added `applyLevelLocks(upgradeModel, isServerAdmin, lang)` displaying `🔒 Mở ở Lv.X` badges and disabling locked filters (`Era` Lv.3, `SPIN 10X` Lv.3, `Hobby/Trait` Lv.5, `Ethnicity` Lv.7, `Religion` & `Skin Tone` Lv.9) for non-admin users.
    - `js/controllers/AppController.js`: Wired `GachaUpgradeModel`, `UpgradeView` (`onOpenForge` → `shop`/`market`), `PhaseBView` (`upgradeModel`, `onOpenUpgrade`, `onUpgradeChanged`), and `_refreshUpgradeUi()` across init, remote sync, language switch, and upgrade mutations.
    - `css/components.css`: Added styles for `.topbar-upgrade-ring`, `.upgrade-ring-svg`, `.upgrade-ring-fg`, `.upgrade-ring-label`, `.upgrade-preview-card`, `.upgrade-forge-link-sec`, `.upgrade-block-dlg`, `.upgrade-section`, `.filter-locked-row`, `.lock-lv-badge`, and `.detail-weight-row`.
- **Phase 2 — Dual-Range Era, Scoring Engine & Insufficient-Pool Rule:**
  - `index.html`, `js/views/ProfileView.js`: Replaced single-handle Era slider with dual-range sliders (`#eraFromRange`, `#eraToRange`, `step="1"`, `500–2026`) + paired number inputs (`#fEraFrom`, `#fEraTo`) and `#eraTypeTag`.
  - `js/models/ScoringEngine.js`: Separated `matchScore` (0–100 pure filter alignment), hidden `fameFactor` (0–1 from `wikibase:sitelinks`, Jikan `favorites`, or `0.35` neutral fallback), and `finalRankScore = Math.min(100, matchScore * 0.88 + fameFactor * 100 * 0.12)`. Enforced exact `1.0 / 0.5 / reject` metadata rules, `universe` & `skinTone` Stage 1 constraints, 6 Detail Mode sliders only (no `fame` slider), `matchScore = 100` when `activeFilters.length === 0`, equal weights when `totalWeight === 0`, and fictional birth-year non-fabrication (`getCandidateEraMetadata`).
  - `js/models/GachaModel.js`, `js/controllers/GachaController.js`: Enforced Insufficient Pool Rule — validates pool BEFORE deducting Gems/tickets, incrementing `totalSpins`, or consuming luck buffs; never drops filters or reuses `excludeKeys`.
- **Phase 3 — Two-Stage Multi-Source Retrieval & Replenishment:**
  - `js/models/MultiSourceCrawler.js`: Added Wikidata two-stage SPARQL discovery & enrichment (`buildWikidataStage1Query`, `buildWikidataStage2Query`, `fetchWikidataTwoStage`), Wikipedia regex noise gate + `pageprops=wikibase_item` verification, 24 Fandom wiki `FANDOM_WIKI_CONFIGS` using `generator=categorymembers` with bounded subcategory traversal, Jikan `favorites` preservation & non-fabricated fictional birth years, per-filter-key cache/cooldown/concurrency/retry cap, `excludeKeys` post-fetch filtering, and cross-source dedup (`QID` / `mal_id` / normalized title).
  - `js/models/WikipediaModel.js`: Passes `inputs` and `excludeKeys` into `_crawler.crawlCycle(...)`.
- **Phase 4 — Lumi Companion Bot Log (Lv.1) & Auto-Spin (Lv.8):**
  - `js/views/CompanionBotView.js`: Added level-ungated `appendSpinLog()` / `getSpinLog()` and Spin Log panel inside `#companionBot`, plus clear tab-open notice for Auto-Spin (Lv.8+).
  - `js/controllers/GachaController.js`: Wired Lumi spin logging on pulls/insufficient pool/auto-spin stops, plus `startAutoSpinTimer()`, `stopAutoSpin()`, `resumeAutoSpinIfActive()`, and `runAutoSpinTick()` with `_autoSpinLock` preventing duplicate concurrent pulls, skipping animations on auto pulls, using exact 1X Gem cost, and auto-stopping when Gems run out.
- **Verification:** `verify_master_v2.mjs` (NEW) — **10/10 + bonus checks PASS**.

---

## Persistent Character Pool — `GET/POST /api/character-pool` (2026-11-13)

**Goal:** Every discovered Wikipedia & Fandom character is upserted into a Neon `discovered_characters` table so the Gacha pool continuously grows across sessions and serves instant, image-verified candidates — no per-spin REST round-trip.

**New files / exports:**

- **`api/character-pool.js`** (NEW) — `GET` & `POST` handler:
  - `GET ?universe=...&country=...&gender=...&limit=120` queries `discovered_characters` matching active filters, prioritizes non-null `img_url`, orders with `RANDOM()`, `LIMIT 120`. Falls back to `fallbackStore` when `DATABASE_URL` is absent.
  - `POST { characters: [...] }` batch-upserts up to 60 items, filters out non-person/category titles (`isPersonTitle` mirrors `WikipediaModel.validateEntity`), and executes `INSERT INTO discovered_characters ... ON CONFLICT (char_key) DO UPDATE SET img_url = COALESCE(EXCLUDED.img_url, discovered_characters.img_url), country = COALESCE(NULLIF(EXCLUDED.country, 'any'), discovered_characters.country), updated_at = CURRENT_TIMESTAMP`.
- **`api/_db.js`** — exported `queryDiscoveredCharacters({ universe, country, gender, limit })` and `upsertDiscoveredCharacters(characters)` helpers; `fallbackStore` is now `export`ed for local testing.

**Wiring (`js/models/WikipediaModel.js`):**

- **`schedulePrefetch()`** now fetches `GET /api/character-pool` FIRST to hydrate `_prefetchPool` immediately, then runs a non-blocking background harvester (`_runBackgroundHarvester`) that fires 3–4 randomized Wikipedia + Fandom requests (`gsroffset` `0–45`) and `POST`s newly discovered characters to `/api/character-pool`.
- **`getInstantSpinCandidates()`** fetches the DB pool first when the filter changed or the pool is empty; excludes `_recentPulledIds` (last 30 pulled keys) when sampling 20 cards; merges DB rows via the new `_dbRowToCard(row, inp)` converter (scores them with the same `score()` engine so weighted sampling stays fair).
- **`_dbRowToCard(row, inp)`** — converts a `discovered_characters` row into the card shape the app expects (`title`/`name`/`img`/`url`/`gender`/`targetRole`/...).
- **`_fetchCharacterPoolFromDB(inputs)`** — `GET /api/character-pool` with filter query params; returns `[]` on any failure.

**Guaranteed portrait rendering (`js/views/RouletteView.js`):**

- **`resolveLivePortrait(imgEl, card, onFallback)`** — whenever `card.img` is null or the `<img>` errors, fetches the Wikipedia REST Summary API in the browser, updates `card.img` in memory, swaps `imgEl.src` in-place (`referrerPolicy="no-referrer"`, **no `crossOrigin`**), and on failure falls back to the monogram.
- **`createCardElement`** now always renders an `<img>` inside `.wc .im`: directly when `card.img` exists; a placeholder `<img>` immediately launching the live REST rescue when it doesn't. The 2-letter monogram is only the last resort.
- **`_persistRescuedImage(card, imageUrl)`** — fire-and-forget `POST /api/character-pool` of the rescued portrait so future spins load it in 0ms.

**Verification:**
- `node --check` on `api/_db.js` ✓, `api/character-pool.js` ✓, `js/models/WikipediaModel.js` ✓, `js/views/RouletteView.js` ✓, `js/controllers/GachaController.js` ✓.
- `node ./test_pool.mjs` → **ALL CHARACTER-POOL TESTS PASSED**:
  - POST upserts 2 person characters (1 non-person title filtered out).
  - GET filtered to Einstein (`historical`/`DE`/`male`); no-filter returns all 2.
  - POST does not downgrade existing `img_url` or `country` when the new value is null.
  - OPTIONS → 200, PUT → 405, batch capped at 60.
- `node ./test_roulette.mjs` → **ALL ROULETTE TESTS PASSED**:
  - Card WITH img renders `<img referrerpolicy="no-referrer">` (no `crossOrigin`) with the real portrait.
  - Card WITHOUT img renders a placeholder `<img referrerpolicy="no-referrer">` (monogram is last resort).
  - `renderTrack()` renders 2 cards; `_persistRescuedImage` does not throw when `fetch` is undefined.
- `getInstantSpinCandidates()` in Node returns 20 cards and records 20 pulled IDs.

**Files modified/created:**
- `api/character-pool.js` (NEW)
- `api/_db.js` (added `queryDiscoveredCharacters`, `upsertDiscoveredCharacters`, exported `fallbackStore`)
- `js/models/WikipediaModel.js` (DB hydration + background harvester + `_dbRowToCard`)
- `js/views/RouletteView.js` (`resolveLivePortrait` POST-back + `_persistRescuedImage`)

---

---

## Bugfix — Missing images on Roulette strip & Dossier card (2026-11-13)

**Symptom:** Cards on the top Roulette reel (`MM`, `MT`, `AH`, `BC`, `CH`) and the bottom Dossier card still showed blank/monogram placeholders instead of character portraits.

**Root causes:**
1. Hardcoded `OFFLINE_FICTIONAL` portrait URLs were 404s (`Son_Goku_Adult.png`, `Naruto_Uzumaki.png`, `Darth_Vader.jpg`, `Geralt_of_Rivia_Witcher_3_render.png`, `MarioNintendo.png`) or Fandom URLs that no longer resolved (`Raiden_Shogun_Card.png`).
2. `getInstantSpinCandidates` resolved images per card but never persisted them, so every spin re-hit the REST API and could 429-flood.
3. Offline cards had no `enTitle`/`wikiTitle` fields, so REST thumbnail lookup could not fall back to a clean article title for names with parenthetical suffixes (e.g. `2B (YoRHa No.2 Type B)`, `Bruce Wayne (Batman)`).
4. `RouletteView.createCardElement` fell straight to the 2-letter monogram when `card.img` was null — there was no in-place `<img>` placeholder for the live REST rescue to swap in.

**Fixes:**

1. **`js/models/WikipediaModel.js`** — Verified every `OFFLINE_FICTIONAL` portrait URL against the official REST Summary API and replaced the broken ones with HTTP-200 Wikimedia URLs:
   - `Son_Goku_Adult.png` → `https://upload.wikimedia.org/wikipedia/vi/a/af/Son_Goku_YoungAdult.PNG`
   - `Naruto_Uzumaki.png` → `https://upload.wikimedia.org/wikipedia/vi/9/9a/NarutoUzumaki.png`
   - `Raiden_Shogun_Card.png` (Fandom 404) → `https://upload.wikimedia.org/wikipedia/en/e/e2/Raiden-shogun-arm.png`
   - `Darth_Vader.jpg` (404) → `https://upload.wikimedia.org/wikipedia/en/0/0b/Darth_Vader_in_The_Empire_Strikes_Back.jpg`
   - `Geralt_of_Rivia_Witcher_3_render.png` (404) → `https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Geralt.jpg/330px-Geralt.jpg`
   - `MarioNintendo.png` (404) → `https://upload.wikimedia.org/wikipedia/en/5/5c/Mario_by_Shigehisa_Nakaue.png`
   - `Sherlock_Holmes_Portrait_Paget.jpg/500px-…` → `…/330px-Sherlock_Holmes_Portrait_Paget.jpg`
   - `Naruto` and `Raiden Shogun` `url` fields now point at their real article pages.
2. **`js/models/WikipediaModel.js`** — Added persistent `_imageCache` (`Map` + `localStorage` key `wg_image_cache`): `resolveCardImage` now checks the cache first (0ms) and writes every newly resolved URL back, so future spins never re-hit the REST API for the same character.
3. **`js/models/WikipediaModel.js`** — `resolveCardImage` now tries multiple title candidates (`card.title`, `card.enTitle`, `card.wikiTitle`, and the title with the parenthetical suffix stripped) so names like `2B (YoRHa No.2 Type B)` resolve instead of 404ing. Both `offlineHistoricalPool` and `offlineFictionalPool` now emit `enTitle`/`wikiTitle` on every card.
4. **`js/models/WikipediaModel.js`** — `getInstantSpinCandidates` image resolution is now hard-capped at `3000ms` per call (`Promise.race` with a `setTimeout`) so a slow Wikipedia can never stall the spin animation.
5. **`js/views/RouletteView.js`** — Extracted a shared `resolveLivePortrait(imgEl, card, onFallback)` helper. `createCardElement` now always renders an `<img>` inside `.wc .im`: when `card.img` exists it renders it directly; when `card.img` is null it renders a placeholder `<img>` and immediately launches the live REST rescue, swapping `imgEl.src` in-place and updating `card.img` in memory. The 2-letter monogram is now only the last resort after the REST rescue fails. `crossOrigin` is never added; `referrerPolicy="no-referrer"` is forced.
6. **`js/views/CardView.js`** — `rescueImage` hardened identically: multi-candidate title lookup, in-place `imgElement.src` swap, `card.img` mutation, `referrerPolicy="no-referrer"`, no `crossOrigin`. Used by `renderCardImage`, inventory grid, inventory detail, and the multi-pull modal.

**Verification:**
- `node --check js/models/WikipediaModel.js` ✓
- `node --check js/views/RouletteView.js` ✓
- `node --check js/views/CardView.js` ✓
- `node ./verify_images.mjs` → **ALL CHECKS PASSED**:
  - All 9 hardcoded `OFFLINE_FICTIONAL` portrait URLs return HTTP 200 (with GET fallback + retry for transient 429s).
  - `getInstantSpinCandidates()` returns 20 cards, every one with a valid `https://` `img` URL.
  - `RouletteView` renders `<img referrerpolicy="no-referrer">` inside `.wc .im` (no monogram) when `card.img` is populated, and renders a placeholder `<img>` for cards with no `img`.

---

## Bugfix — `⚠️ Error` in all Target Filter dropdowns (2026-11-13)

**Symptom:** All `<select>` dropdowns in the right-hand Target Filter Console (`Phạm vi Vũ trụ`, `Bản dạng giới`, `Gốc sắc tộc`, `Tôn giáo`, `Quốc gia`) rendered `<option>⚠️ Error</option>` inside `ProfileView.js`'s `renderSelects()` `try/catch` blocks.

**Root cause:** The original `fillSelect()` method was deleted during the country-search refactor, but `safeFill()` still called `this.fillSelect(...)`. Every dropdown therefore threw `TypeError: this.fillSelect is not a function`, which `safeFill` caught and replaced with the `⚠️ Error` placeholder.

**Fix:**
- **`js/views/ProfileView.js`**:
  - Restored a resilient `fillSelect(selectEl, options, currentValue, lang = 'en')` that builds options via `resolveOptionLabel` / `resolveOptionValue` so malformed entries can never throw.
  - Added `resolveOptionLabel(item, lang)` helper:
    `lang === 'en' ? (item.labelEn || item.en || item.label || item.name || item.value) : (item.labelVi || item.vi || item.label || item.name || item.value)`
    with `const val = item.value ?? item.id ?? item.key ?? '';` for objects, and array fallback `[value, labelEn, labelVi]`.
  - Added `resolveOptionValue(item)` helper returning `item.value ?? item.id ?? item.key ?? ''` (arrays → `item[0]`).
  - `safeFill` now passes `L` (the current language) into `fillSelect` and logs `console.error('[ProfileView] Dropdown error:', dropdownId, err)` inside the catch block so errors are never swallowed silently.
  - `fillSelect` only sets `selectEl.value` when the current value actually exists among the options — avoids throwing on numeric era values (e.g. `1900`).
- **`js/models/UserProfileModel.js`**: No code change needed — `UNIVERSES`, `TG`, `ERAS`, `ETHNICITIES`, `RELIGIONS`, `WORLD_COUNTRIES` all use the `[value, labelEn, labelVi]` array shape the helper expects.

**Verification:**
- `node --check js/models/UserProfileModel.js` ✓
- `node --check js/views/ProfileView.js` ✓
- Dropdown population test (VI + EN): all 8 dropdowns (`storyTone`, `universe`, `uRole`, `tGender`, `era`, `ethnicity`, `religion`, `country`) populate cleanly — 4/3/8/8/7/9/7/198 options respectively, no `⚠️ Error` placeholder, correct current-value selection.

---

## Bugfix — Invalid CSS Selector `#chap1.5` (2026-11-12)

**Symptom:** Fractional chapter numbers like `1.5` (used for interlude/mini-game bridges in `StoryController._playNextChapter`) produced invalid CSS selectors (`#chap1.5`), throwing:
`SyntaxError: Failed to execute 'querySelector' on 'Document': '#chap1.5' is not a valid selector.`

**Fix:**
- **`js/views/StoryView.js`** — Added `_chapId(n)` helper that sanitizes fractional chapter numbers by replacing `.` with `_` (`'chap' + String(n).replace(/\./g, '_')`). `getChapterParagraph(n, chapterTitle)` now uses `document.getElementById(id)` instead of `this.$('#chap' + n)` and sets `art.id = id`. `typeChapter` calls `getChapterParagraph` unchanged — the sanitization is centralized in one place.
- **`js/controllers/StoryController.js`** — No code change needed: it passes `this.currentStage + 0.5` to `storyView.typeChapter`, which now safely resolves to `#chap1_5`.
- Verified: `node --check js/views/StoryView.js` ✓, `node --check js/controllers/StoryController.js` ✓.

---

## Completed

### Database / Persistence (Vercel Postgres via Neon)
- `api/_db.js` — Neon `@neondatabase/serverless` driver wiring.
- `api/save-card.js` — persist `user_resources` (gems) and `user_cards` (inventory).
- `api/sync-state.js` — sync full state (gems, cards, exports).
- `api/track-export.js` — track canvas export events.
- Commit `5f872b1` — "Feat: Persist Gems, Card Inventory, and Export status to Vercel Postgres".
- Commit `f03ad13` — "Fix: Switch DB driver to @neondatabase/serverless for Neon DATABASE_URL".

### Phase 1 (DONE)
- Modal `X` close buttons wired to Escape + backdrop click (`js/controllers/AppController.js`).
- Vietnamese fonts locked in (`css/themes.css`, Google Fonts `Be Vietnam Pro`/`Quicksand`).
- Universe selector (`historical` / `fictional` / `multiverse`) — `js/models/UserProfileModel.js` `UNIVERSES`.
- Fandom Wiki integration — `WikipediaModel.fetchFandomCategory`, `fetchFandomSearch`, `parseFandomPages`, `resolveFandomMissingImages`.
- Entity non-person filter — `WikipediaModel.validateEntity` (strict NON_PERSON_PATTERNS + lead checks).
- Wiki image cross-language fix — `WikipediaModel.resolveViMissingThumbnail`, `fetchEnThumbnail`, `fetchWikidataImage`, `normalizeWikiImg`.

### Phase 1.5 — Image CORS / Dossier cleanup (JUST DONE, 2026-11-12)
- **Removed `crossOrigin="anonymous"` from all DOM `<img>` tags** — it blocks Wikimedia/Fandom images when CORS headers are absent.
  - `js/views/CardView.js` — result card, inventory grid, inventory detail, multi-pull grid (4 sites).
  - `js/views/RouletteView.js` — roulette card strip.
  - `js/views/StoryView.js` — dialogue-header target avatar.
  - Kept `referrerPolicy="no-referrer"` everywhere.
  - Canvas export `loadImage()` (`CardView.js:418`) **keeps** `crossOrigin` — that is the only place CORS is needed (drawing onto `<canvas>`).
- **Removed redundant 72×72 `.dossier-portrait-frame` mini-portrait** from the Dossier Card text section (`CardView.js:renderDossierBadge`).
  - `.dossier-bio-header` is now a full-width 1-paragraph bio box.
  - Deleted CSS: `.dossier-portrait-frame`, `.dossier-portrait-img`, `.dossier-portrait-fallback`.
- **Cross-language Wiki & Wikidata image fallback** (`WikipediaModel.js`):
  - `resolveMissingImages` now calls `resolveViMissingThumbnail` for every `vi.wikipedia.org` page missing a thumbnail.
  - Step 1: English equivalent via `langlinks` (`getEnTitle` → `fetchEnThumbnail`, `prop=pageimages|pageprops`, `pithumbsize=500`).
  - Step 2: Wikidata `P18` image property via `wikibase_item` pageprop (`fetchWikidataImage`).
  - All resolved URLs normalized to `https://upload.wikimedia.org/...` (`normalizeWikiImg`).
  - Fallback runs in parallel (`Promise.all`) across the whole page batch.

### Phase 1.6 — normalizeWikiImg host whitelist (2026-11-12)
- **`normalizeWikiImg(url)`** in `js/models/WikipediaModel.js` was rejecting valid thumbnail URLs from `thumb.wikimedia.org` and `static.wikia.nocookie.net` (returning `null` for anything not matching `upload.wikimedia.org`).
- Replaced the restrictive regex with an anchored, prefix-based whitelist:
  - `https://upload.wikimedia.org/...`
  - `https://thumb.wikimedia.org/...`
  - `https://static.wikia.nocookie.net/...`
  - Local/custom `https://` image paths from `SecretRecipes.js` (`./...` and `/assets/...`)
- Stripped the `utm_*` query-param cleaning step (it silently dropped valid Fandom URLs containing `?cb=` cache-busting).
- `parsePage` (line 1366) and `parseFandomPages` (line 1292) both call `normalizeWikiImg` on `p.thumbnail.source`, so they now accept all three hosts.
- Verified: `node --check js/models/WikipediaModel.js` → SYNTAX OK.

### Phase 1.7 — GUARANTEED IMAGE LOADING (REST Summary API + Client Rescue) (2026-11-12)
**Goal:** Every character card renders a verified, HTTP-200 image — no guesswork, no blank portraits.

#### `js/models/WikipediaModel.js` changes:
- **`normalizeWikiImg(url)`** expanded and hardened:
  - Accepts `wikimedia.org`, `wikipedia.org`, `wikia.nocookie.net`, `fandom.com` image URLs.
  - Rejects API endpoints (`/api`, `/rest_v1`, `/w/`) and article pages (`/wiki/`).
  - Strips `/revision/latest/...` from Fandom URLs so the direct `.png`/`.jpg` loads.
  - Supports local custom paths (`./...`, `/assets/...`) for `SecretRecipes.js`.
- **`fetchRestThumbnail(title, domain)`** — new official REST Summary API caller:
  - Calls `https://{domain}/api/rest_v1/page/summary/{encodeURIComponent(title)}`
  - Returns `data.thumbnail?.source || data.originalimage?.source` normalized via `normalizeWikiImg`.
  - Skips disambiguation/redirect pages (`type === 'disambiguation'`).
- **`resolvePageImage(p, domain)`** — unified priority resolver (mutates `p.thumbnail`):
  1. REST summary on page's own domain.
  2. English REST summary via `langlinks`.
  3. Legacy EN `pageimages` API (`fetchEnThumbnail`).
  4. Legacy Wikidata P18 (`fetchWikidataImage`).
- **`resolveMissingImages(pages, domain)`** rewritten:
  - Stage 1: Batch `imageinfo` for local page images (unchanged).
  - Stage 2: **Any page still missing a thumbnail** gets `resolvePageImage` in parallel via `Promise.all`.
- **`resolveCardImage(card)`** — new per-card resolver for `fetchPool`:
  - Tries `card.url` host → `card.urlVi` host → `en.wikipedia.org` via REST summary.
  - Mutates `card.img` so the Gacha roller never receives a blank card.
- **`fetchPool(inp)`** now `await Promise.all(cards.map(c => this.resolveCardImage(c)))` before returning.

#### `js/views/CardView.js` changes:
- **`rescueImage(imgElement, card)`** — client-side browser rescue:
  - On `img.onerror` or missing `card.img`, fetches `https://{domain}/api/rest_v1/page/summary/{card.name}` directly in the browser.
  - Sets `imgElement.src` dynamically in-place — no full re-render.
  - Forces `referrerPolicy="no-referrer"` and **removes `crossOrigin`** (Wikimedia/Fandom images lack CORS headers).
- **`renderCardImage(container, card)`** — unified portrait renderer used by:
  - Result card (`showResultCard`).
  - Inventory grid (`renderInventoryGrid`).
  - Multi-pull modal (`showMultiPullModal`).
  - If `card.img` exists → renders it with `onerror → rescueImage`.
  - If no `card.img` → immediately launches async `rescueImage` before falling back to initials.

#### **Mandatory Live Verification Test — PASSED**
Ran `node ./verify_images.mjs` against 5 characters across both universes:
```
[OK]   Sigmund Freud (historical)   via vi.wikipedia.org → HTTP 200 image/jpeg
[OK]   Trần Hưng Đạo (historical)   via vi.wikipedia.org → HTTP 200 image/jpeg
[OK]   Albert Einstein (historical) via en.wikipedia.org → HTTP 200 image/jpeg
[OK]   Son Goku (fictional)         via vi.wikipedia.org → HTTP 200 image/png
[OK]   Raiden Shogun (fictional)    via en.wikipedia.org → HTTP 200 image/png

ALL 5 PASSED — every card loads a verified HTTP-200 image.
```
- Syntax checks: `node --check js/models/WikipediaModel.js` ✓, `node --check js/views/CardView.js` ✓.

---

### Phase 2 — Mythic Recipes, Profile Sync, Admin Mode & 6 Bugfixes (100% COMPLETE, 2026-11-12)

#### 1. Standalone Custom Mythic Recipe Template — `js/data/SecretRecipes.js`
- Exports `SECRET_RECIPES` array with 2 sample MYTHIC recipes:
  - **Chronomancer** (multiverse, any gender/ethnicity/era, 5% drop chance)
  - **Lưu Vương** (historical, female, vietnamese, any skin/era, 8% drop chance)
- Full `RECIPE_TEMPLATE_GUIDE` comment header documenting all fields:
  - `id`, `name`, `title`, `rarity`, `conditions` (universe, gender, ethnicity, skinTone, era), `dropChance`, `customImage`, `customAudio`, `customIntro`, `goalObjective`, `miniGames`
- `customImage`/`customAudio` support absolute URLs or local paths (`./...`, `/assets/...`) handled by `normalizeWikiImg`
- Recipes evaluated in `GachaModel.onSpin()` AFTER normal rarity roll

#### 2. GachaModel.js — Mythic Hook, Pity Reset, 10x No-Dupes, Secret Recipe Evaluation
- Added `'myth'` tier to `RARITY_WEIGHTS` (weight: 1) and `TIERS` array
- **Fixed `recordWinnerTier`**: Rare+ pulls (rare/myth) now **reset** pity counter; common/mid increment it
- **`forceTierIfNeeded`**: When pity hits PITY_MAX (10), next pull guarantees Rare+ (prefers myth if available, else rare)
- **`buildMultiPulls` rewritten**: Uses `Set` to track used `pageid`/`name` — samples **without replacement** so same character never appears twice in a 10-pull
- **`evaluateSecretRecipes(inputs)`**: Checks profile against all recipe conditions + hardcoded Admin trigger (name=datmtp12345, age=20, role=dev, hobby=code game) → sets `window.__WHOAREU_ADMIN_MODE__=true` and dispatches `whoareu:admin-unlocked` event
- **`buildSecretCard(recipe, inputs)`**: Builds fully-formed Mythic card object with all custom fields (`customImage`, `customAudio`, `customIntro`, `goalObjective`, `miniGames`, `isSecretRecipe: true`, `rarity: 'MYTHIC'`)
- **`buildWheel` updated** to include `myth` tier in sorting/fallback logic
- All modified `.js` files pass `node --check` syntax validation

#### 3. Database Profile Name Sync — `user_name` column
- **`api/_db.js`**: Added `user_name VARCHAR(200) DEFAULT ''` to `user_resources` table via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` in `ensureTables`; fixed nested try-catch syntax error; updated `getUserResources` and `updateUserResources` to handle `user_name`
- **`api/sync-state.js`**: Added `user_name` to GET response and POST body handling
- **`js/models/UserProfileModel.js`**: Added `user_name: this.fields.uName || ''` to `syncStateToRemote` POST body
- Migration safe: `ADD COLUMN IF NOT EXISTS` no-ops on subsequent deployments

#### 4. Secret Admin Dev Mode
- **Trigger**: Exact profile match (case-insensitive, trimmed):
  - Name: `datmtp12345`
  - Age: `20`
  - Role: `dev` — **select value** OR **custom input** ("✍️ Tự nhập…" → `uRoleCustom` = "dev")
  - Hobby: `code game`
- **Effects when unlocked**:
  - `UserProfileModel.isAdmin = true` + `window.__WHOAREU_ADMIN_MODE__ = true`
  - Dispatches `CustomEvent('whoareu:admin-unlocked')`
  - **Header badge**: "🛠️ DEV ADMIN MODE UNLOCKED" shown in topbar via `AppController.updateAdminBadge()`
  - **Infinite Gems**: Clicking 💎 gem button sets `999,999,999` gems + syncs to Neon via existing `syncStateToRemote` pipeline
  - **Admin Pool Inspector button**: "👁️ Soi Pool Gacha" revealed in spin-actions (`#btnAdminPool`, hidden by default)
- **Files**:
  - `js/models/UserProfileModel.js`: `isAdmin` field, static `ADMIN_TRIGGER`, `checkAdminTrigger()` evaluates effective role from `uRoleCustom` when `uRole === 'custom'`; called from `setField` on uName/uAge/uRole/uHobby/uRoleCustom
  - `js/controllers/AppController.js`: initial load calls `checkAdminTrigger()` + `updateAdminBadge()`; `window.addEventListener('whoareu:admin-unlocked')`; `btnGems` onclick for admin mode; `btnAdminPool` onclick → `openAdminPool()`
  - `js/views/ProfileView.js`: `btnSaveProfile` onclick calls `checkAdminTrigger()` before closing dialog
  - `index.html`: `<button class="pull admin-pool-btn" id="btnAdminPool" hidden>👁️ Soi Pool Gacha</button>`
  - `css/components.css`: `.admin-pool-drawer` styles for the dialog

#### 5. Bugfix #1 — Block Category:/List: Pages
- **`js/models/WikipediaModel.js`**: Added `NON_PERSON_PREFIXES` array with strict prefixes:
  - `Category:`, `List of`, `Template:`, `Portal:`, `Disambiguation`, `Draft:`, `Wikipedia:`, `File:`, `Help:`, `Module:`
  - Vietnamese: `Thể loại:`, `Danh sách`, `Bản mẫu:`, `Cổng thông tin:`, `Trang hướng dẫn:`, `Thảo luận:`, `Wikipedia:`, `Tập tin:`, `Trợ giúp:`, `Mô-đun:`
- **`validateEntity`** now rejects any page whose title (or `viTitle`) starts with any of these prefixes → prevents category/list/template pages from entering the gacha pool

#### 6. Bugfix #2 — Reset Pity Bar on Rare+ / 10-Pull Guarantee
- **`GachaModel.recordWinnerTier(tier)`**: Explicitly calls `this.resetPity()` when `tier === 'rare' || tier === 'myth'`; increments only on `mid`/`common`
- **`forceTierIfNeeded`**: Returns `'rare'` or `'myth'` when `pity >= PITY_MAX` (10) and pool has those tiers — guarantees Rare+ on 10th pull

#### 7. Bugfix #3 — No Duplicates in 10x Pull via Set Sampling
- **`GachaModel.buildMultiPulls`**: Creates `const used = new Set()` tracking `pageid` (or `name` fallback); `pickUnique` only returns cards whose key not in `used`; falls back gracefully if tier exhausted

#### 8. Bugfix #4 — Clean Vietnamese Translation via Google Translate GTX
- **`js/models/WikipediaModel.js`**: Replaced massive `phraseMap`/`natMap`/`profMap` word-by-word dictionaries with minimal fallback `phraseMap` + new **`async translateTextToVietnamese()`** using Google Translate GTX free endpoint:
  - `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=vi&dt=t&q={encodeURIComponent(text)}`
  - Returns clean sentence-level translation (no mangled word-swaps)
- Kept synchronous `translateLeadToVietnamese` for SSR/offline fallback using minimal `phraseMap`

#### 9. Bugfix #5 — Uniform 3/4 Aspect-Ratio Card Frames with Face-Centered Crop
- **`css/themes.css`**: Added CSS variables `--cw-h: 220px`, `--cw-img-h: 145px` for roulette card dimensions
- **`css/components.css`**:
  - `.rimg` aspect-ratio changed from `4/5` → `3/4`
  - `.wc .im` → `aspect-ratio: 3/4` with `flex-shrink: 0`
  - `.tile .im` → `aspect-ratio: 3/4`
  - **All card images**: `.rimg img, .tile .im img, .wc .im img { object-fit: cover; object-position: center 20%; }` (roulette uses `center 15%` in JS)
  - **Winner highlight fixed**: `.wc.win` now uses `border`/`box-shadow`/`filter` instead of `transform: scale(1.08)` — no layout jump
- **`js/views/RouletteView.js`**: Added `objectPosition = 'center 15%'` for reel images; `getMetrics` parses `--cw` CSS variable for consistent layout math

#### 10. Bugfix #6 — "Xem thêm/Thu gọn" Toggle for Bios/Notable Events >140 chars
- **`js/views/CardView.js`**:
  - **Bio header** (`renderDossierBadge`): Collapsible toggle button ("Xem thêm ▾" / "Thu gọn ▴") when bio text exceeds 140 chars
  - **Claim-to-fame row** (dossier grid): Same toggle for notable event text >140 chars
- **`css/components.css`**:
  - `.dossier-bio-toggle` button styles (blue pill, hover fill)
  - `.dossier-bio-text.expanded p` disables `-webkit-line-clamp` to show full text
- Works for both EN/VI languages (labels localized via `profileModel.lang`)

---

### Phase 3 — Story Tones, Dialogue Avatar, Goal Quest & 6 Mini-Games (100% COMPLETE, 2026-11-12)

#### 1. Story Tone Selector (4 tones) — `UserProfileModel` + `ProfileView` + `index.html`
- **`js/models/UserProfileModel.js`**:
  - Added `storyTone` field persisted via `localStorage` key `wg_tone` (default: `comedy`)
  - Added `setStoryTone(tone)`, `getStoryTone()`, `getToneLabel(tone, lang)` methods
  - Added static `STORY_TONE_TRIGGER` mirroring admin trigger
  - Added I18N strings (EN/VI) for tone labels: `comedy: 😂 Comedy & Absurd / Hài hước / Bựa`, `epic: ⚔️ Epic & Heroic / Hào hùng / Sử thi`, `tragic: 😢 Tragic & Melancholic / Bi tráng / Cảm động`, `mystery: 🔍 Mystery & Thriller / Bí ẩn / Kinh dị`
- **`js/views/ProfileView.js`**:
  - Added `this.toneSelect = this.$('#storyTone')` in constructor
  - `renderSelects()` populates tone dropdown with 4 options
  - `bindInputEvents()` binds `change` event → calls `profileModel.setStoryTone(value)`
- **`index.html`**: Added `<label for="storyTone">` + `<select id="storyTone">` inside Profile Dialog

#### 2. 1-Paragraph Concise Intro + Corner Avatar — `StoryModel` + `StoryView`
- **`js/models/StoryModel.js`** (`offlineStory`):
  - Returns `intro` field (3–4 sentences, single paragraph) for both EN/VI
  - Intro dynamically interpolates user role, target, era, etc.
- **`js/views/StoryView.js`**:
  - Added `renderIntro(introText, targetCard)` — renders a `.story-intro` block prepended to story body
  - Corner avatar (72px, `object-fit: cover`, `object-position: center 20%`, `referrerPolicy="no-referrer"`, no `crossOrigin`) beside the intro paragraph
  - CSS: `.story-intro`, `.intro-corner-avatar` styles in `components.css`

#### 3. Shared Goal Objective & Rarity-Scaled Hybrid Loop — `StoryController`
- **`js/controllers/StoryController.js`** (complete rewrite):
  - `_getTotalChapters(tier)`: Common=1, Mid=2, Rare=3, Mythic=4 chapters
  - `_getMiniGameForChapter(idx)`: Cycles through 6 mini-games
  - `_getGemReward(tier, perfect)`: Rarity-scaled bonus Gems
    - Common: 100 (200 perfect), Mid: 200 (400 perfect), Rare: 350 (700 perfect), Mythic: 500 (1000 perfect)
  - Chapter loop (`_playNextChapter`): Types chapter → plays mini-game (if not last) → narrative bridge → next chapter
  - `_playMiniGame(gameKey)`: Uses `MiniGameView.start()` with Promise-based completion
  - `_generateContinuationChapter()`: Tone-aware filler chapters for Rare/Mythic
  - `_generateBridgeText()`: Success/failure/perfect narrative bridges
  - `handleChoiceSelection()`: Calculates gem reward based on mini-game performance, calls `userProfileModel.addGems()`, `syncStateToRemote()`
  - Entry object stores `chapterResults` for persistence

#### 4. 6 HTML5 Mini-Games — `js/views/MiniGameView.js` (NEW FILE, ~1100 lines)
All games support **mouse/touch + keyboard** (Space, arrows, D/F/J/K, WASD):
- **`dino_runner`**: Endless runner — jump over obstacles (Space/Tap), speed increases, survive 20s+
- **`green_zone_timing`**: Rotating needle — press when in green zone (5 rounds, speeding up)
- **`puzzle_unlock`**: 3×3 slide puzzle — click/drag or arrow keys to solve, move counter
- **`rhythm_catcher`**: 4-lane falling notes (D F J K) — hit on green line, judgement (PERFECT/GOOD/MISS)
- **`mash_clash`**: Rapid tap mash — 60 taps in 8s, particle feedback, progress bar
- **`lockpick_dial`**: Rotating dial + pick — drag/arrows to align, Space/Click to try, 3 attempts, tension bar

Architecture:
- `MiniGameView` class manages arena UI, canvas resize, game registry
- `BaseMiniGame` abstract class handles loop, input, callbacks
- `GAME_CLASSES` registry maps keys to constructors
- `GAME_META` provides labels, descriptions, controls hints
- `start(gameKey, {onComplete, onSkip})` API used by `StoryController`

#### 5. Branching Outcomes & Gem Rewards (DB Sync) — `StoryController` + `UserProfileModel`
- **Critical success (all perfect)**: Double gem reward + `syncStateToRemote()` → POST `/api/sync-state`
- **Partial success (some perfect)**: Base reward + 50 bonus + sync
- **Completion (no perfect)**: Small base reward + sync
- `UserProfileModel.addGems()` already calls `scheduleSyncState()` → debounced `syncStateToRemote()`
- Toast shows reward amount and type (`perfect`/`partial`/`completion`)

#### 6. Corner Avatar Beside Dialogue Choices — `StoryView`
- `renderChoices(choices, onChoose, selectedIndex, targetCard)` now accepts `targetCard`
- Each choice button gets a `.choice-corner-avatar` (64px, framed, `object-fit: cover`, `center 20%`, `referrerPolicy="no-referrer"`)
- CSS: `.choice-corner-avatar` in `components.css`

#### 7. CSS Styles — `css/components.css`
- Story Tone selector in Profile Dialog
- `.story-intro` + `.intro-corner-avatar` (72px)
- `.choice-corner-avatar` (64px)
- `.minigame-arena` + `#minigameCanvas` + HUD + controls (responsive)

---

### Modified / Created Files in Phase 3

**Models:**
- `js/models/UserProfileModel.js` — storyTone field, set/get/label methods, I18N strings
- `js/models/StoryModel.js` — `STORY_TONE_CONFIG`, `STORY_TONE_FRAGMENTS`, `TONE_EN_PREFIX`, `TONE_VI_PREFIX`, tone-aware `buildCtx`, `offlineStory` (intro), `llmStory` (tone in prompt)

**Views:**
- `js/views/ProfileView.js` — toneSelect binding in constructor, renderSelects, bindInputEvents
- `js/views/StoryView.js` — `renderIntro()`, `renderChoices()` with corner avatar parameter
- `js/views/MiniGameView.js` — **NEW** (6 mini-games, BaseMiniGame, registry)

**Controllers:**
- `js/controllers/AppController.js` — imports MiniGameView, passes to StoryController
- `js/controllers/StoryController.js` — **COMPLETE REWRITE**: rarity-scaled chapters, mini-game orchestration, gem rewards + DB sync, tone-aware continuations

**HTML / CSS:**
- `index.html` — Story Tone selector in Profile Dialog, Mini-Game Arena in Story Section
- `css/components.css` — Story intro styles, corner avatars (intro + choices), mini-game arena styles

---

### Syntax Validation
All `.js` files in `js/` pass `node --check`:
- `js/models/UserProfileModel.js` ✓
- `js/models/StoryModel.js` ✓
- `js/models/WikipediaModel.js` ✓
- `js/models/GachaModel.js` ✓
- `js/models/InventoryModel.js` ✓
- `js/controllers/AppController.js` ✓
- `js/controllers/GachaController.js` ✓
- `js/controllers/StoryController.js` ✓
- `js/views/ProfileView.js` ✓
- `js/views/StoryView.js` ✓
- `js/views/MiniGameView.js` ✓
- `js/views/CardView.js` ✓
- `js/views/RouletteView.js` ✓
- `js/views/AudioView.js` ✓
- `js/views/SettingsView.js` ✓

---

### FIX POST /api/save-card HTTP 500 & USER_CARDS PERSISTENCE FLOW (2026-11-13)

In production, `POST /api/save-card` from `InventoryModel.js` was returning HTTP 500, preventing rolled cards from being saved into `user_cards` in Neon Postgres.

#### Root causes fixed
1. **Foreign key failure (`user_cards_user_id_fkey`)** — `insertUserCard` relied on `getUserResources()` to create the parent `user_resources` row, which could race or skip, so the `user_cards` insert failed with a 500.
2. **Payload parsing** — `req.body` could arrive as a raw JSON string on Vercel; the handler now parses it safely and returns 400 on invalid JSON instead of a 500.
3. **Field aliases** — the handler now accepts both `camelCase` and `snake_case` keys (`userId`/`user_id`, `targetName`/`target_name`, etc.) and sanitizes all values with length caps.
4. **Missing portrait column** — `user_cards` had no `img_url` column, so cards reloaded from the DB lost their portrait.

#### Changes
- **`api/save-card.js`** — safe body parsing; flexible alias extraction with sanitization; embeds `img` into `storyJson.img`; passes `img_url` to `insertUserCard`; returns `{ success: true, cardId, card_id }`.
- **`api/_db.js`** — `ensureTables()` now `CREATE TABLE IF NOT EXISTS user_cards ... img_url TEXT` and `ALTER TABLE user_cards ADD COLUMN IF NOT EXISTS img_url TEXT` (migration-safe); `getUserCards()` selects `img_url`; `insertUserCard()` accepts `img_url`, **always** runs `INSERT INTO user_resources (user_id, user_name, gems) VALUES (...) ON CONFLICT (user_id) DO NOTHING` before the card insert, and `ON CONFLICT (card_id) DO UPDATE SET ... img_url = COALESCE(EXCLUDED.img_url, user_cards.img_url)`; fallback store normalizes `story_json` to a parsed object.
- **`js/models/InventoryModel.js`** — `saveCardToRemote()` now sends `userName`, `img_url` (from `card.img`/`entry.imgUrl`/`entry.img`), and updates the local entry's `card_id`/`id` from the response so subsequent `POST /api/track-export` hits the exact row; `syncFromRemoteCards()` maps `row.img_url` → `card.img` so saved cards keep their portrait after reload.

#### Verification
- `node --check` passes on `api/save-card.js`, `api/_db.js`, `api/sync-state.js`, `api/track-export.js`, `api/character-pool.js`, `js/models/InventoryModel.js`, `js/models/UserProfileModel.js`.
- End-to-end test (built-in `fallbackStore`, no `DATABASE_URL` needed) confirms:
  - `POST /api/save-card` → 200, returns `{ success: true, cardId, card_id }`.
  - `GET /api/sync-state?userId=...` → 200, returns the saved card with `target_name`, `rarity`, `img_url`, and `story_json.img` all persisted.
  - `POST` with snake_case aliases + nulls → 200.
  - `POST` with missing `userId` → 200 (defaults to `'guest'`).
  - `POST` with invalid JSON body → 400.
  - `OPTIONS` → 200; `GET` → 405.

---

### All-in-One Fix (2026-11-12): 10X Pity Lockup, ~195 Searchable Countries, 5x Character Pool, Story-Integrated Mini-Games

#### 1. FIX 10X Multi-Pull Soft-Lock / Hang at Pity >= 6 — `GachaModel.js` & `GachaController.js`
**Root Cause:** When `pityCounter` >= 6 and user clicks **Spin 10X**, `buildMultiPulls` hit `PITY_MAX (10)` mid-batch while enforcing strict `Set` deduplication. If pool lacked enough `rare`/`myth` cards when pity triggered, sampling loop or UI animation could hang.
**Fix:**
- **`GachaModel.buildMultiPulls`**: Bounded `for (let i = 0; i < count; i++)` loop; increments `pityCounter` per pull inside the 10-pull batch; when `pityCounter >= PITY_MAX`, forces unused `rare`/`myth` card if available, otherwise falls back gracefully to highest-score unused card (allows reuse only if `pool.length < count`), then immediately resets `pityCounter = 0`.
- **`GachaController.handleMultiPull`**: Wrapped 10X spin calculation and modal render in `try...catch...finally` so `isBusy = false` is ALWAYS released and 10-card showcase modal always opens cleanly.
- **Verified**: Edge-case Node tests at `pity=6, 9, 10` and pools with no rare/myth or <10 unique cards — all complete in <1ms without hanging.

#### 2. SEARCHABLE COUNTRY DROPDOWN WITH ALL ~195 WORLD COUNTRIES — `UserProfileModel.js`, `ProfileView.js`, `index.html`, `components.css`
- **Dataset (`UserProfileModel.js`)**: `WORLD_COUNTRIES` covering **all ~195 UN-recognized countries** grouped into 6 regions (`Asia`, `Europe`, `Americas`, `Africa`, `Oceania`), plus default `'any'` (`🌍 Mọi quốc gia / Any Country`). Each entry has `value`, `labelVi`, `labelEn`, `queryEn`, `queryVi`, `flag`.
- **Searchable Dropdown UI (`index.html`, `ProfileView.js`, `components.css`)**:
  - Kept standard `<select id="country">` grouped with `<optgroup>` by continent for normal browsing/clicking.
  - Added compact inline **Search Filter Input** (`<input type="text" id="countrySearchInput" placeholder="🔍 Gõ tên nước để lọc nhanh...">`) right above `#fCountry` inside the Country card.
  - Typing in `#countrySearchInput` (case-insensitive & Vietnamese accent-insensitive: `"viet"` matches `"Việt Nam"`, `"nhat"` matches `"Nhật Bản"`) dynamically filters `<option>` items inside `#country` in real time; clearing input restores all ~195 countries.
  - Updated Random Country (`🎲`) button to roll across all ~195 countries.

#### 3. EXPAND CHARACTER POOL 5X: ALL COUNTRIES, CULTURES, GAMES, ANIME & FANTASY — `WikipediaModel.js`
- **Dynamic Global Country Query**: Removed hardcoded 10–15 country switch/if-else. Uses selected country's `queryEn`/`queryVi` to query Wikipedia (`"people from {queryEn}"`, `"người {queryVi}"`, `"nhân vật {queryVi}"`). When `'any'` selected, samples 5–6 diverse countries across continents per spin.
- **Increased Query Volume (3x–5x larger)**: MediaWiki `srlimit`/`cmlimit` up to `50` per query; parallel category/search requests so each spin builds deep `60–120+` valid character pool.
- **Massive Fictional, Gaming, Anime & Fantasy Expansion**:
  - 25+ Fandom Wiki endpoints: `genshin-impact`, `honkai-star-rail`, `leagueoflegends`, `finalfantasy`, `zelda`, `naruto`, `onepiece`, `dragonball`, `bleach`, `attackontitan`, `marvel`, `dc`, `starwars`, `harrypotter`, `lotr`, `witcher`, `villains`, `hero`, `anime`, `gaming`, `fantasy`, `mythology`.
  - Wikipedia categories: `Video game characters`, `Anime and manga characters`, `Fantasy characters`, `Mythological figures`, `Superhero characters`, `Literary characters`, `Television characters`, `Film characters` (EN & VI).
  - Search queries: `fictional character OR video game character OR anime character`, `superhero OR supervillain OR fantasy character`, `nhân vật hoạt hình OR nhân vật anime OR nhân vật game`, `siêu anh hùng OR nhân vật giả tưởng OR thần thoại`.

#### 4. TIE MINI-GAMES DIRECTLY TO STORY PLOT & CHARACTER LORE — `StoryModel.js` & `MiniGameView.js`
- **Contextual Mini-Game Framing (`StoryModel.js`)**:
  - Added `miniGameContext` object generation for every chapter in both LLM JSON output and offline template engine, tied to character's lore, era, and player's chosen action.
  - Fields: `gameId` (maps narrative action → mini-game), `missionTitle` (story-specific headline), `objectiveHint` (1-sentence explanation), `winConsequence` & `loseConsequence` (specific plot outcomes injected into next chapter).
  - Narrative action → game mapping: fleeing/chasing → `dino_runner`; dueling/forging/persuading → `green_zone_timing`; deciphering code/invention → `puzzle_unlock`; catching mana/intel/relics → `rhythm_catcher`; overpowering foe/gate → `mash_clash`; picking vault/hacking → `lockpick_dial`.
- **Render Story Mission Banner Inside Mini-Game (`MiniGameView.js`)**:
  - Mini-game arena now displays character's corner portrait, `missionTitle`, and `objectiveHint` at top so every mini-game feels organically woven into the story.
  - HUD shows mission context above score/timer.

#### 5. VERIFICATION
- `node --check` on all modified `.js` files: `UserProfileModel.js` ✓, `ProfileView.js` ✓, `GachaModel.js` ✓, `GachaController.js` ✓, `WikipediaModel.js` ✓, `StoryModel.js` ✓, `StoryController.js` ✓, `MiniGameView.js` ✓
- 10X pity edge-case tests at `pity=6, 9, 10` + pools without rare/myth + pools <10 cards — **ALL PASS**

---

## Emergency Fix — Page Freeze, Empty Dropdowns & Runtime JS Crash (2026-11-13)

**Symptom:** Web app froze mid-spin; all `<select>` dropdowns (`Phạm vi Vũ trụ`, `Target Gender Identity`, `Ethnicity`, `Religion`, `Country`) rendered empty.

**Root causes:**
1. `fetchPool` with 5-6 countries × 8 queries each could take 3-6 minutes when Wikipedia is slow — froze the UI mid-spin.
2. `renderSelects` had no per-dropdown `try/catch` — one failure killed all subsequent dropdowns.
3. `spinTo` could hang if `m.step === 0` or `wheelVp === 0` (layout not yet rendered).
4. `WORLD_COUNTRIES` entry for `'any'` had empty `queryEn`/`queryVi`.

**Fixes:**
1. **`js/models/WikipediaModel.js`** — `fetchPool` now wraps `_fetchPoolImpl` in a hard `Promise.race` with a 6000ms `setTimeout` timeout. If Wikipedia is slow, `fetchPool` rejects with `'fetchPool timeout'` and the caller (`GachaController.handlePull`/`handleMultiPull`) falls back to the offline pool instead of hanging.
2. **`js/views/ProfileView.js`** — `renderSelects` now uses a `safeFill()` helper that wraps every `fillSelect()` call in its own `try/catch`. A failure in one dropdown never blocks the others; on failure it re-populates with a single placeholder option so the dropdown is never empty.
3. **`js/views/RouletteView.js`** — `spinTo` now guards against `m.step === 0` or `m.vw === 0`. If the layout hasn't rendered, it defers one frame and retries; if still broken it resolves immediately instead of hanging the animation loop.
4. **`js/models/UserProfileModel.js`** — `WORLD_COUNTRIES` `'any'` entry now has `queryEn: 'any'` and `queryVi: 'mọi'` (was empty `''`).

**Verification:**
- `node --check` on all 14 `.js` files in `js/` → **ALL SYNTAX CHECKS PASSED**
- `WORLD_COUNTRIES` data integrity test → 198 entries, all fields valid, 0 errors
- `CRX` regex construction test → 198 entries, all valid RegExp, 0 empty regexes
- Accent-insensitive matching test → `"viet"` matches `"Việt Nam"` ✓

---

## Anti-Repetition, Multi-Source Discovery & Custom Limit/Mythic Recipe System (2026-12-30)

**Part 1 — Anti-Repetition, DB-First Pool & Deep Multi-Source Discovery:**
- **`api/_db.js`**:
  - Exported `sanitizeDiscoveredChar` with strict column limits & coercion across every column (`undefined`/`NaN`/oversized strings -> safe values, `era_year` -> integer or null).
  - Updated `upsertDiscoveredCharacters` to detect pre-existing `char_key`s and return `{ success: true, inserted, updated, total, upserted, errors }`, preserving existing `img_url`, `country`, `bio_vi`, `bio_en` via `COALESCE(NULLIF(..., ''), ...)`.
  - Updated `queryDiscoveredCharacters` to support `excludeKeys` up to 100, skip restrictive filters for `'any'` / `'multiverse'`, and prioritize non-null `img_url` before randomizing.
- **`api/character-pool.js`**:
  - `GET /api/character-pool` accepts `excludeKeys` (up to 100 comma-separated keys).
  - `POST /api/character-pool` runs `makeCharKey` (Unicode-safe) and filters out non-person titles via `isPersonTitle`, returning `{ success, inserted, updated, total, upserted, accepted, errors }`.
- **`js/models/MultiSourceCrawler.js`** (NEW):
  - Persists rotating cursor in `localStorage` (`'wg_crawler_cursor_v1'`).
  - Source A: 44 deep Wikipedia categories (EN & VI historical + fictional) with randomized `cmstartsortkeyprefix` (`A–Z`).
  - Source B: Wikipedia Outlinks (`generator=links`, `gplnamespace=0&gpllimit=40`) seeded from `_prefetchPool`.
  - Source C: 22 Fandom wikis (`genshin-impact`, `honkai-star-rail`, `zenless-zone-zero`, `wutheringwaves`, `leagueoflegends`, `valorant`, `naruto`, `onepiece`, `dragonball`, `bleach`, `attackontitan`, `jujutsu-kaisen`, `kimetsu-no-yaiba`, `marvel`, `dc`, `starwars`, `harrypotter`, `lotr`, `witcher`, `finalfantasy`, `zelda`, `sonic`) with randomized `gapfrom` (`A–Z`).
  - Source D: Jikan / MyAnimeList API (`https://api.jikan.moe/v4/top/characters?page=1..50&limit=25`) for `fictional`/`multiverse` modes.
  - Rate-limit safe: max 3 staggered requests per cycle (`250ms` apart), respects `_rateLimitedUntil`.
- **`js/models/WikipediaModel.js`**:
  - Added persistent `_knownDbKeys` (`Set`, `localStorage` key `'wg_known_db_keys_v1'`), hydrated from `GET /api/character-pool` and `_prefetchPool`.
  - Expanded `_recentPulledIds` exclusion window to **60** keys (persisted in `localStorage` `'wg_pulled_ids'`).
  - Sends `excludeKeys` on `GET /api/character-pool`.
  - Added `_drawnCardsSinceReplenish`: when `>= 20` cards drawn (or unseen matching cards `< 30`), resets to `0` and runs background harvest targeting `NEW_BATCH_TARGET = 12` brand-new characters via `MultiSourceCrawler`, filtering out `_knownDbKeys` BEFORE `POST /api/character-pool`, appending to `_prefetchPool`, and logging `[CharacterPool] Synced:`.
- **`js/models/ScoringEngine.js`**:
  - Updated `filterAndRankCandidates` (`minSurvivors = 25`) with smart relaxation backfill from the broader candidate/DB pool while excluding seen keys.

**Part 2 — Complete Custom Limit / Mythic Recipe System:**
- **`js/data/SecretRecipes.js`**: Updated `RECIPE_TEMPLATE_GUIDE` covering all fields (`country`, `religion`, `skinTone` Hex/RGB, `era` number/range, `dropChance`, `customImage`, `customAudio`, `customIntro`, `goalObjective`, `miniGames`).
- **`js/models/GachaModel.js`**:
  - Unconditional `evaluateSecretRecipes(inputs)` supporting `universe`, `gender`, `ethnicity`, `country`, `religion`, `skinTone`, `era`.
  - Added `normalizeColorToHex` (RGB/RGBA/`#rgb`/`#rrggbb` -> lowercase `#rrggbb`), `normalizeGeoOrEth` (`vietnam`/`vietnamese`/`vn`/`việt nam`/`kinh` aliasing), `matchesEraCondition` (numeric `userEra >= recipeEra` and `{ min, max }` range objects), and `dropChance` (`0..1` or percentage `> 1` divided by 100).
  - Logs `[SecretRecipe] Checking...` and `[SecretRecipe] MATCHED: <id>`.
  - `buildSecretCard` emits full shape (`id`, `name`, `title`, `rarity: 'MYTHIC'`, `tier: 'myth'`, `img`, `customImage`, `customAudio`, `customIntro`, `goalObjective`, `miniGames`, `isSecretRecipe: true`, `isLimitCard: true`, `score: 100`).
- **`js/controllers/GachaController.js`**: Evaluates `SECRET_RECIPES` unconditionally on every 1X spin BEFORE normal rarity/pool selection; injects matched Limit/Mythic card directly at `WIN_INDEX`.
- **`js/views/CardView.js` & `js/views/StoryView.js`**: Safe `customImage` rendering (`./`, `/assets/`, `https://`), distinct `LIMIT / MYTHIC` badge, `customAudio` auto-play with Mute/Stop toggle and `.catch()` autoplay-block guard, safe null-birth display, and `myth` tier support in `drawHolo` / `showMultiPullModal`.
- **`js/controllers/StoryController.js`**: Honors `card.miniGames` order on Secret/Mythic/Limit cards and preserves custom card fields in inventory entries.
- **`js/controllers/AppController.js`, `index.html`, `css/components.css`**: Added **"Recipes / Limit Cards"** section inside `#adminPoolDlg` with **"Force Test Pull"** preview buttons for Admin Mode (`datmtp12345`).

**Verification (`node verify_all_fixes.mjs`):**
- **22 passed, 0 failed** (`ALL TESTS PASSED!`)
  - All 12 `node --check` syntax checks passed (`api/_db.js`, `api/character-pool.js`, `js/models/WikipediaModel.js`, `js/models/MultiSourceCrawler.js`, `js/models/ScoringEngine.js`, `js/models/GachaModel.js`, `js/controllers/GachaController.js`, `js/data/SecretRecipes.js`, `js/views/CardView.js`, `js/views/StoryView.js`, `js/controllers/StoryController.js`, `js/controllers/AppController.js`).
  - `sanitizeDiscoveredChar`, duplicate `upsertDiscoveredCharacters` (`inserted: 0` on 2nd batch, non-null COALESCE preservation), `GET /api/character-pool?excludeKeys=...` & non-person POST filtering passed.
  - 40 consecutive draws (4×10X): zero overlap, `_recentPulledIds` persisted (window=60), replenishment triggered at draw 20 & 40 targeting 12 new chars with zero known-key leaks, `_crawlerCursor` rotated across sources/categories/wikis.
  - `ScoringEngine` smart relaxation backfilled to 25 unseen candidates.
  - `evaluateSecretRecipes` matched Hex `#3b2417` vs `rgb(59, 36, 23)`, VN aliases, `era: 2006` (accepted `2020`/`2006`, rejected `1990`), `{ min, max }` ranges, and `dropChance > 1`.
  - `buildSecretCard` full Limit/Mythic card shape and `StoryController` `miniGames` order preservation passed.

**Modified / created files:**
- `api/_db.js`
- `api/character-pool.js`
- `js/models/MultiSourceCrawler.js` (NEW)
- `js/models/WikipediaModel.js`
- `js/models/ScoringEngine.js`
- `js/data/SecretRecipes.js`
- `js/models/GachaModel.js`
- `js/controllers/GachaController.js`
- `js/views/CardView.js`
- `js/views/StoryView.js`
- `js/controllers/StoryController.js`
- `js/controllers/AppController.js`
- `index.html`
- `css/components.css`
- `verify_all_fixes.mjs` (NEW)

---

## Instant Mythic Audio Playback + Redesigned Tabbed Admin Control Panel (2026-12-30)

**Task 1 — Instant Mythic Audio Playback + Diagnostic Logging:**
- **`js/views/CardView.js`**:
  - Fixed `_isSafeCustomUrl()` (and aliased `_isSafeCustomImgUrl()`) so local paths like `/js/data/assets/mythic/bk.mp3` and `/js/data/assets/mythic/bk.png` are accepted (previously rejected paths not starting with `/assets/` or `./`, silently preventing playback). Blocks `javascript:`, `data:text`, `vbscript:`, and protocol-relative `//`.
  - Replaced per-call `new Audio()` creation with a single reusable `<audio>` element (`_ensureAudioElement()`) so tracks never overlap and gesture unlock carries from spin click to win reveal.
  - Added `primeCustomAudio()` using a tiny silent WAV data URI to unlock autoplay synchronously inside the click gesture (`SPIN 1X` / `SPIN 10X`).
  - Added `playCustomAudio(audioUrl, isVi)` (with `_playCustomAudio` alias) and removed silent `.catch(() => {})`, adding clear console diagnostics:
    - `[MythicAudio] Loading: <src>` before `play()`
    - `[MythicAudio] Playing: <src>` on success
    - `console.warn('[MythicAudio] play() blocked/failed:', src, err)` inside `.catch(...)`
    - `console.error('[MythicAudio] Load error (404 / wrong path?):', src, audio.error)` on `error` event
  - Synced the card's Play/Mute toggle button via `play`/`playing`/`pause`/`ended` events so clicking explicitly calls `audio.play()` (with diagnostics) or `audio.pause()`.
  - `showResultCard()` preserves already-playing audio for the same winning track when mounted right after roulette reveal instead of restarting it.
- **`js/controllers/GachaController.js`**:
  - Calls `this.cardView.hideResultCard()` and `this.cardView.primeCustomAudio()` synchronously at the start of `handlePull()` / `handleMultiPull()` inside the button click gesture.
  - Immediately calls `this.cardView.playCustomAudio(winner.customAudio, isVi)` right after `this.rouletteView.highlightWinner(WIN_INDEX)` when a winning Limit/Mythic card lands.

**Task 2 — Redesigned Admin Control Panel (`#adminPoolDlg`):**
- **`index.html` & `css/components.css`**:
  - Upgraded `#adminPoolDlg` into a modern dark navy/gold/pink tabbed panel (`max-width: 780px`, sticky header & tab bar, smooth scrollable body, responsive grid layouts).
  - **Tab 1 — Pool Inspector:** Live search input, filter chips (`All` / `Historical` / `Fictional` / `Has Image`), summary stats (Total Cards, Unseen in Pool, DB Known Keys, Active Universe), and card rows with thumbnail/monogram, name, universe, country, lifespan, match score %, and rarity badge.
  - **Tab 2 — Drop Rates & Gacha Tuning:** Rarity weight sliders + number inputs (`Common`, `Mid`, `Rare`, `Mythic`), live stacked bar & normalized `%` preview, Reset Default Rates button, Pity Counter slider/input (`0–10`) + `Reset (0/10)` / `Trigger Next Pity (10/10)` buttons, and Gem Controls (`+10,000`, `999,999,999`, `Reset Gems (1,600)`) synced to state/Neon DB.
  - **Tab 3 — Mythic / Limit Recipes:** Styled recipe cards with thumbnail preview, `id`, `name`, `dropChance`, `conditions` pills, `customAudio` indicator pill, prominent **"Force Test Pull"** button, and **"Override Recipe Drop Rate to 100%"** toggle.
- **`js/models/GachaModel.js`**:
  - Added `DEFAULT_RARITY_WEIGHTS`, `ADMIN_RATES_KEY` (`wg_admin_rates_v1`), `ADMIN_FORCE_RECIPE_KEY` (`wg_admin_force_recipe_100_v1`), `isAdminUnlocked()`, `getAdminRateOverrides()`, `setAdminRateOverrides()`, `resetAdminRateOverrides()`, `getEffectiveWeights()`, `getNormalizedRates()`, `getForceRecipe100()`, and `setForceRecipe100()`.
  - Wired `pickTier()` to use `getEffectiveWeights()` and `evaluateSecretRecipes()` to honor the Admin-only 100% override toggle.
- **`js/controllers/AppController.js`**:
  - Connected `this.gachaModel.userProfileModel = this.userProfileModel`.
  - Implemented tab switching, live pool search/filter rendering, live rate/pity/gem controls, Force 100% recipe toggle, and synchronous `forceTestRecipe()` closing `#adminPoolDlg`, rendering the card, and immediately triggering `customAudio` playback.
  - Fixed `Escape` key handler bug that previously left `hidden = true` on native `<dialog id="adminPoolDlg">` after closing.

**Verification:**
- `node --check` passed on `js/models/GachaModel.js`, `js/controllers/GachaController.js`, `js/controllers/AppController.js`, `js/views/CardView.js`.
- Targeted unit tests verified: Admin-gated weight overrides & normalization, reset defaults, `pickTier()` obeying 100% Mythic override, `evaluateSecretRecipes()` bypassing `dropChance` only in Admin Mode, `_isSafeCustomUrl()` allowing `/js/data/assets/mythic/bk.mp3` & `bk.png` while blocking unsafe schemes, single-element audio priming/reuse, `[MythicAudio]` Loading/Playing/warn/error logs, and Play/Pause button sync.
- `node verify_all_fixes.mjs` → **22 passed, 0 failed (`ALL TESTS PASSED!`)**.

**Modified files:**
- `index.html`
- `css/components.css`
- `js/models/GachaModel.js`
- `js/controllers/GachaController.js`
- `js/controllers/AppController.js`
- `js/views/CardView.js`
- `PROJECT_STATE.md`

---

## Master Overhaul & Autonomous Verification (2026-12-30)

Verified all 7 overhaul systems and fixed runtime issues uncovered by `verify_overhaul.mjs`:

1. **Randomized AI Story Engine & Smart Mini-Game Matching** (`js/models/StoryModel.js`, `js/controllers/StoryController.js`, `js/views/StoryView.js`):
   - **Bug fixed:** Added missing `_toneCh1Prefix(tone, L)` helper in `StoryModel` (previously threw `TypeError: this._toneCh1Prefix is not a function` during offline story generation).
   - Verified `temperature: 1.0`, randomized seed hooks/twists/themes, rarity scaling (`Common`: 1ch/2 choices/0–1 game, `Mid`: 2ch/3 choices/1–2 games, `Rare`: 3ch/4 choices/2–3 games, `Mythic`: 4ch/4 choices/3–4 games), and smart `gameId` matching across both offline and LLM schemas.
2. **All 6 Mini-Games** (`js/views/MiniGameView.js`):
   - Verified `devicePixelRatio` scaling, comic/cartoon visuals, particle/popup feedback, input handling, win/lose conditions, and leak-free `destroy()` cleanup across `dino_runner`, `green_zone_timing`, `puzzle_unlock`, `rhythm_catcher`, `mash_clash`, and `lockpick_dial`.
3. **Rarity-Based Burst Effects** (`js/views/RouletteView.js`, `js/views/CardView.js`, `css/components.css`):
   - Verified `#rarityBurstOverlay`, tier-scaled shockwave rings, flash/pulse/aura/beam animations, heavy shake for Mythic, and card reveal animations (`reveal-common/mid/rare/myth`).
4. **Tighter Drop Rates (~5% Rare) & Fame Factor** (`js/models/GachaModel.js`, `js/models/ScoringEngine.js`, `js/models/WikipediaModel.js`):
   - Verified `DEFAULT_RARITY_WEIGHTS` (`myth: 0.8`, `rare: 5.0`, `mid: 20.2`, `common: 74.0`), 1,000-roll distribution (`myth: 0.4%`, `rare: 5.4%`, `mid: 18.3%`, `common: 75.9%`), non-flooded 10X pulls, and `computeFameScore` + `combineMatchAndFame` boosting iconic characters over obscure stubs.
5. **Custom User ID System** (`js/models/UserProfileModel.js`, `js/views/ProfileView.js`, `index.html`, `api/sync-state.js`, `api/_db.js`):
   - Verified `sanitizeUserId`, `switchUserId`, and strict per-`userId` isolation in `GET/POST /api/sync-state`.
6. **Compact External Admin Layout** (`index.html`, `css/components.css`, `js/controllers/AppController.js`):
   - Verified `#btnAdminPool` is rendered as a compact `.ib.ib-admin` button inside the Top Header Bar `.tools` group.
7. **Lock Mythic `customAudio` to Win Reveal Only** (`js/views/CardView.js`, `js/controllers/GachaController.js`, `js/controllers/AppController.js`):
   - **Bug fixed:** Guarded `window.__APP__` access in `CardView.showResultCard()` with `typeof window !== 'undefined'`.
   - Verified `autoPlayAudio: false` default prevents accidental replay on i18n/theme re-renders, plays only on explicit `autoPlayAudio: true`, and stops cleanly on `hideResultCard()`.

**Verification (`node verify_overhaul.mjs`):**
- **8 passed, 0 failed** (including `node --check` on all 24 JS files in `api/` and `js/`).

**Modified / created files:**
- `js/models/StoryModel.js` (added missing `_toneCh1Prefix`)
- `js/views/CardView.js` (guarded `window.__APP__` check)
- `verify_overhaul.mjs` (NEW)
- `PROJECT_STATE.md`

---

## Custom User ID Load/Create Fix & Per-User Settings Persistence (2026-12-30)

Fixed `switchUserId()` so switching accounts never overwrites existing data, added explicit `isNewUser`/`exists` flags on `GET /api/sync-state`, and persisted ALL settings (including AI provider, API key, model, language, theme, storyTone, and audio preferences) per `userId` in `user_resources.settings_json`.

**Changes:**
- **`api/_db.js`**:
  - Added `settings_json JSONB DEFAULT '{}'::jsonb` to `CREATE TABLE IF NOT EXISTS user_resources` and migration-safe `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
  - Added `normalizeSettingsObj()` helper so `settings_json` is always returned as a parsed plain object.
  - Updated `getUserResources()` to return explicit `exists: true|false` and `isNewUser: true|false` flags reflecting whether the `userId` already existed before the call.
  - Updated `updateUserResources()` to accept `settings`/`settings_json` and **merge** into existing `settings_json` (`COALESCE(...) || ...`) so partial syncs never wipe saved settings.
- **`api/sync-state.js`**:
  - `GET /api/sync-state?userId=...` now returns `{ success: true, isNewUser, exists, ..., settings, settings_json, cards, inventory }` without overwriting existing rows and returning `cards: []` for newly created users.
  - `POST /api/sync-state` accepts `settings` / `settings_json`, merges & persists it, and returns it in the JSON response.
- **`js/models/UserProfileModel.js`**:
  - Added `getAllSettings()` and `applySettings(settingsObj, { resetIfMissing })` covering `provider`, `apiKey`, `model`, `lang`, `theme`, `storyTone`, `soundOn`, and `volume`.
  - Updated `syncStateToRemote()` to include `settings` / `settings_json` on every sync.
  - Updated `syncFromRemote()` to hydrate saved `settings`.
  - Rewrote `switchUserId(newId, inventoryModel, gachaModel)` to cancel any pending debounced sync timer FIRST, fetch `GET /api/sync-state?userId=<id>` BEFORE mutating local state, load existing accounts faithfully (`isNewUser === false`), or initialize cleanly without leaking the previous account's API key/settings (`isNewUser === true`).
- **`js/views/SettingsView.js`**:
  - Added immediate `userProfileModel.syncStateToRemote()` on Save and Clear, `scheduleSyncState()` on volume changes, and `syncFormFromModel()` to refresh `#settingsDlg` inputs after account switches.
- **`js/controllers/AppController.js`**:
  - Wired `userProfileModel.storyModel` and `userProfileModel.audioView`.
  - Applied theme, language, sound icon, and `#settingsDlg` inputs on remote hydration and after `switchUserId()`.
  - Updated switch toast messages to `"Loaded existing account: <userId>"` / `"Created new account: <userId>"`.
  - Scheduled sync on theme, language, and sound toggles.

**Verification:**
- `node --check` passed on `api/_db.js`, `api/sync-state.js`, `js/models/UserProfileModel.js`, `js/views/SettingsView.js`, and `js/controllers/AppController.js`.
- `node verify_user_id.mjs` → **5 passed, 0 failed**:
  1. `GET /api/sync-state?userId=test_alpha` creates new user (`isNewUser: true`, `gems: 1600`).
  2. `POST /api/sync-state` persists `gems: 5000`, `user_name: "Alpha"`, and full `settings` incl. `apiKey: "AIzaTEST123"`, preserved across partial POSTs.
  3. Switching to brand-new `test_beta` returns `isNewUser: true`, `gems: 1600`, `settings: {}` (no leak).
  4. Switching back to `test_alpha` returns `isNewUser: false`, `gems: 5000`, `user_name: "Alpha"`, and exact saved `settings`.
  5. `UserProfileModel.switchUserId()` never POSTs during switch, loads existing account faithfully, isolates brand-new accounts, and preserves Alpha across round-trip switches.

**Modified / created files:**
- `api/_db.js`
- `api/sync-state.js`
- `js/models/UserProfileModel.js`
- `js/views/SettingsView.js`
- `js/controllers/AppController.js`
- `verify_user_id.mjs` (NEW)
- `PROJECT_STATE.md`

---

## Rule for Future Sessions
At the end of every task, update `PROJECT_STATE.md` with the modified file paths and current status.


---

## Phase A (Upgraded) — Rebrand "WAY", Tarot/Pokémon Cards, AI Failsafe, Top Story Overlay, Asset Cleanup, Mythic Beat Pulse & Draggable BGM Player (2026-12-30)

**Modified / Created Files:**
- **`assets/icons/iconhead.png` & `assets/icons/iconbody.png`** — moved from project root.
- **`assets/mythic/bk.png` & `assets/mythic/bk.mp3`** — moved from `js/data/assets/mythic/`.
- **`js/data/SecretRecipes.js`** — updated `bk.png` / `bk.mp3` paths to `/assets/mythic/...`.
- **`index.html`** — wired `iconhead.png` favicon + `apple-touch-icon`; `iconbody.png` header brand logo; rebranded `<title>` & header to **WAY · Who Are You — The Fate Gacha Game**; elevated `#storySec.story-overlay` + `#storyBackdrop` + `#btnMinimizeStory` + `#btnReopenStory`; added `#aiErrorDlg` (3-button failsafe) & `#storyCloseConfirmDlg` (3-button confirmation); added `#sMythicPulse` & `#sBgmEnabled` toggles in `#settingsDlg`; added draggable `#bgmPlayer` widget + `#bgmPill`.
- **`css/main.css`** — added `.brand-logo-img` sizing (`height: 40px; width: auto; object-fit: contain; border-radius: 8px;`) and tightened `.tools` flex wrapping.
- **`css/components.css`** — added styles for top story overlay, backdrop, minimize/reopen button, `#aiErrorDlg` & `#storyCloseConfirmDlg`, Settings toggles, `.rcard.is-audio-pulsing` (`--beat` CSS pulse), and floating draggable `#bgmPlayer`.
- **`js/models/UserProfileModel.js`** — updated EN/VI i18n strings (`title`, `subtitle`, `footer`, `paperName`, toggles, story controls); persisted `mythicBeatPulse`, `bgmEnabled`, and `bgmUrl` in `localStorage` & `settings_json`.
- **`js/models/StoryModel.js`** — removed silent offline fallback; throws structured `err.isAiError` with `provider`, `model`, and HTTP/timeout `status`; attached `err.status` on Gemini/OpenAI/Claude errors; rebranded prompt to **Who Are You (WAY)**.
- **`js/views/CardView.js`** — redesigned `drawHolo()` as luxury vertical Pokémon/Tarot collector card (gold border, corner filigree, stylized rarity pill, `#WAY-001` serial, 3:4 face-safe portrait, clean attribute pills hiding `null`, bottom WAY watermark + `iconbody.png`); redesigned `drawPaper()` (`BÁO THỜI KHÔNG — WAY`) with explicit Vietnamese font loading (`Playfair Display`, `Merriweather`, `Be Vietnam Pro`) and spacious editorial layout; added Web Audio API `AnalyserNode` Mythic Beat Pulse (`--beat` CSS variable with smooth rhythmic fallback) and `way:mythic-audio` auto-ducking event.
- **`js/views/StoryView.js`** — added `minimizeSection()`, `reopenSection()`, `showAiErrorDialog()`, `closeAiErrorDialog()`, `showCloseConfirmDialog()`, `closeConfirmDialog()`.
- **`js/controllers/StoryController.js`** — wired `#aiErrorDlg` (Retry / Settings / Offline), `#storyCloseConfirmDlg` (Continue / Hide / Exit), minimize/reopen state preservation, and transparent AI error handling.
- **`js/views/BgmPlayerView.js`** (NEW) — draggable (mouse + touch, viewport-clamped) floating audio-only music player with built-in Web Audio API Lo-Fi Ambient chord loop, YouTube (`0×0` iframe + `postMessage`) & SoundCloud Widget (`0×0` iframe + `postMessage`) custom URL support, minimize pill, and automatic pause/resume ducking synced to `way:mythic-audio`.
- **`js/views/SettingsView.js`** — wired `#sMythicPulse` and `#sBgmEnabled` toggles persisted independently in `localStorage` & `settings_json`.
- **`js/controllers/AppController.js`** — initialized `BgmPlayerView`, passed `settingsView` to `StoryController`, and routed `#btnCloseStory` / `Escape` to `storyController.requestCloseStory()`.

**Verification:** `node --check` passed on all 9 modified/created `.js` files.
**Pending User Confirmation:** Delete candidates (e.g., `verify_*.mjs`, empty `js/data/assets/mythic/`) were NOT deleted — previewed for user approval.


---

## Quick Polish — Header Brand Logo (`iconbody`) + BGM Track Switching & Glass Layout (2026-12-30)

**Modified Files:**
- **`index.html`** — split header title into `.brand-way` (`WAY`) + `.brand-sep` (`·`) + `.brand-full` (`Who Are You`) so language toggles never overwrite the styled gold brand mark; added `⏮` (`#bgmPrevBtn`), `⏭` (`#bgmNextBtn`), compact track counter (`#bgmTrackIndex`), and shortened input placeholder to `"Link YouTube / SoundCloud..."`.
- **`css/main.css`** — enlarged `.brand-logo-img` to `52px` (`44px` mobile), removed thick border/box background, added soft gold `drop-shadow(0 4px 12px rgba(255, 215, 0, 0.25))`; upgraded typography to `'Be Vietnam Pro'` / `'Playfair Display'` with warm gold gradient (`#ffe066` → `#f59e0b`) on `WAY`.
- **`css/components.css`** — widened `#bgmPlayer` to `300px`, switched to subtle translucent dark-slate glass (`rgba(24, 24, 38, 0.92)`, `backdrop-filter: blur(10px)`, `border: 1px solid rgba(255, 215, 0, 0.35)`), added `.bgm-track-index` pill and `.bgm-ctrl-btn.sm` styles.
- **`js/views/BgmPlayerView.js`** — added `localStorage`-persisted mini playlist (`wg_bgm_playlist`, `wg_bgm_index`) always starting with built-in Lo-Fi Ambient plus added YouTube/SoundCloud tracks, with `prevTrack()`, `nextTrack()`, and `selectTrack()`.

**Verification:** `node --check js/views/BgmPlayerView.js` passed.


---

## Phase B — Economy (Shop + 10X Tickets + Luck Buffs), Skill Tree (SP), Hearts System, Daily & Weekly Quests, 7-Day Check-In, Codex & Clash Mode (COMPLETE, 2026-12-30)

**New files:**
- **`js/models/PhaseBConstants.js`** — Shared definitions & pure helpers for `SHOP_ITEMS`, `SKILL_BRANCHES`, `CHECK_IN_REWARDS`, `DAILY_QUEST_DEFS`, `WEEKLY_QUEST_DEFS`, `CODEX_SETS`, `getLocalDateKey`, `getISOWeekKey`, `isConsecutiveDay`, and `normalizePhaseBState`.
- **`js/views/PhaseBView.js`** — Renders dark glass/gold `#shopDlg`, `#skillTreeDlg`, `#questDlg` (3 tabs), header badges (`#hdrSpBadge`, `#hdrQuestDot`), `#ticketBadge`, `#activeLuckBuffPill`, Museum Codex (`#invCodex`), and Clash Mode (`#invClash` with AI/offline debate verdict).
- **`verify_phase_b.mjs`** — End-to-end verification suite covering ticket gate, Shop, Luck cap (+10%), Hearts/Bad Ending, +1 SP, 7-day check-in, Weekly Quest ISO week reset, and `POST/GET /api/sync-state` persistence round-trip.

**Modified files:**
- **`js/models/UserProfileModel.js`** — Added full Phase B state (`economy`, `skill_tree`, `check_in`, `daily_quests`, `weekly_quests`, `codex_claimed`) persisted via `localStorage` (`wg_phase_b_v1`) and synced through `settings_json` in `getAllSettings()`/`applySettings()`. Added Economy/Skill Tree/Hearts/Check-In/Quest/Codex methods. Also removed a stray duplicate `mythicBeatPulse`/`bgmEnabled`/`bgmUrl` block inside `syncFromRemote()`.
- **`js/models/GachaModel.js`** — `getEffectiveWeights()` applies Luck Mastery Skill Tree (strictly capped at `+10%`) + active Luck Boost Charm bonus. `pickWeightedCard()` applies Anti-Duplicate (`memory`) weight reduction for owned cards.
- **`js/models/WikipediaModel.js`** — `_getExclusionWindow()` expands `_recentPulledIds` window based on `memory` Skill Tree level (capped at 100 to match `/api/character-pool`).
- **`js/controllers/GachaController.js`** — Strict 10X Ticket Gate on `handleMultiPull(10)` (blocks & opens `#shopDlg` when `tickets_x10 === 0`; consumes 1 ticket without charging Gems when `>= 1`). Decrements active Luck Charm spins and tracks `spin` quests.
- **`js/views/StoryView.js`** — Added `#storyHearts` pill and `showHeartFailurePrompt()`/`hideHeartPrompt()` for mini-game heart loss (Retry vs Fail Branch, or Heart Potion revive vs Bad Ending).
- **`js/views/MiniGameView.js`** — Added `renderHearts()` to display remaining Hearts inside mini-game HUD.
- **`js/controllers/StoryController.js`** — Deducts 1 Heart on mini-game failure, triggers Retry/Fail Branch or Heart Potion revive/Bad Ending at 0 Hearts, applies Economy Skill Tree Gem bonus (`+5%–25%`), awards `+1 SP` on story completion with immediate `syncStateToRemote()`, and tracks `story` quests.
- **`js/views/CardView.js`** — Tracks `shop_or_export` Daily Quest when exporting a share card.
- **`js/controllers/AppController.js`** — Wires `PhaseBView`, `onOpenShop`, `onPhaseBUiUpdate`, and resets Museum tabs on open.
- **`index.html`** — Added `#btnShop`, `#btnSkillTree` (`#hdrSpBadge`), `#btnQuest` (`#hdrQuestDot`), `#ticketBadge`, `#activeLuckBuffPill`, `#storyHearts`, `#storyHeartPrompt`, `#minigameHearts`, `#invDlg` tabs (`collection`/`codex`/`clash`), `#shopDlg`, `#skillTreeDlg`, and `#questDlg`.
- **`css/components.css`** — Added dark glass/gold styles for Shop, Skill Tree, Hearts, Check-In grid, Quests, Codex, and Clash Mode.

**Verification:**
- `node --check` passed on all 13 modified/created `.js` files.
- `node ./verify_phase_b.mjs` → **ALL 8 PHASE B TESTS PASSED ✓**.


---

## Mathematical Probability Engine & Purposeful Option Weighting (COMPLETE, 2026-12-30)

**Modified / Created Files:**
- **`js/models/ScoringEngine.js`** — Added `getCandidateSelectionKey()` and `computeCandidateSelectionWeight()` implementing Squared-Match (`Math.pow(Math.max(10, score || 50), 2)`) × Anti-Duplicate penalty (`isOwned ? Math.max(0.25, 1 - antiDupReduction) : 1.0`). Stage 1 Hard Constraints remain strictly enforced for non-`'any'` core filters.
- **`js/models/GachaModel.js`**:
  - Updated base rarity drop table to `{ common: 58, mid: 28, rare: 12, myth: 2 }` (exact `100%` sum).
  - Implemented `getEffectiveRarityRates({ skillLuckPct, charmLuckPct, pityCounter })`: strictly caps `skillLuckPct` at `10`, shifts mass from `common` (then `mid`) into `rare` (`+0.75×`) and `myth` (`+0.25×`), applies **Soft Pity** (`+18%` at 8, `+36%` at 9) and **Hard Pity** (`100%` Rare+ at `>= 10`), and guarantees every rate `>= 0` summing to `100`.
  - Added `getCurrentLuckBreakdown()`, `getCurrentOddsDisplay()`, `getOwnedKeySet()`, `getAntiDupReduction()`, and `annotatePoolOdds()`.
  - Updated `getEffectiveWeights()` and `pickWeightedCard()` to use the normalized rarity table and squared-match + anti-dup weights.
- **`js/controllers/AppController.js`** — Updated `_renderAdminPoolTab()` to annotate pool cards via `annotatePoolOdds()` and display live odds (`R X% · M Y%`), `OWNED`/`NEW` + `dupPenalty`, and relative selection `%` (`relativeOddsPct`).
- **`verify_probability.mjs`** (NEW) — 10,000-spin Monte Carlo simulation suite across 3 cases + Stage 1 Hard Constraint check.

**Verification:**
- `node --check` passed on `ScoringEngine.js`, `GachaModel.js`, and `AppController.js`.
- `node ./verify_probability.mjs` → **ALL 11 PROBABILITY CHECKS PASSED ✓** (`57.82% / 27.89% / 12.29% / 2.00%` base raw; `+20%` Luck → Rare `27.60%`, Myth `6.89%`; Score 95 vs 45 = `5069 vs 1112`; Unowned vs Owned = `5069 vs 3819`).


---

## Expanded Badge / Achievement System (20 Badges · 5 Tiers) (COMPLETE, 2026-12-30)

**New files:**
- **`js/data/Badges.js`** — Exports `BADGES` (20 badges: 4 `bronze`, 4 `silver`, 4 `gold`, 4 `platinum`, 4 `secret` with masked descriptions while locked), `BADGE_TIERS`, `BADGE_MAP`, and `formatBadgeReward()`.

**Modified files:**
- **`js/models/PhaseBConstants.js`** — Added `defaultBadgesState()` and normalized `badges` (`unlocked`, `claimed`, `equipped`, `stats`) in `normalizePhaseBState()`.
- **`js/models/UserProfileModel.js`** — Persisted `badges` in `localStorage` & `settings_json` (`getAllSettings()`/`applySettings()`); added `getBadgesState()`, `getEquippedBadge()`, `equipBadge()`, `claimBadgeReward()`, `hasUnclaimedBadge()`, and `checkAndUnlockBadges(eventType, payload)`; wired `hasUnclaimedBadge()` into `hasUnclaimedQuestBadge()`; triggers `way:badge-unlocked` event on unlock.
- **`js/controllers/GachaController.js`** — Triggers `checkAndUnlockBadges('spin', ...)` on 1X and 10X pulls, and `'ticket_x10'` on ticket use.
- **`js/controllers/StoryController.js`** — Triggers `'minigame_win'` (with `gameKey` & accurate `lostHeart`), `'story_complete'`, and `'bad_ending'`.
- **`js/views/CardView.js`** — Triggers `'export'` when downloading a share card.
- **`js/views/ProfileView.js`** — Updated `updateHeaderProfile(name, equippedBadge)` to display the equipped badge icon beside username.
- **`js/views/PhaseBView.js`** — Added 4th tab **`🏅 Huy hiệu`** inside `#questDlg` with unlocked/20 progress bar, tier filters (`Tất cả / Dễ / Khá / Hiếm / Siêu khó / Bí ẩn`), Claim (`Nhận thưởng`), Equip (`Gắn lên Profile`), secret badge masking, toast listener for `way:badge-unlocked`, and `'clash'` trigger.
- **`index.html`** — Added `<button class="pb-tab" data-quest-tab="badges">🏅 Huy hiệu</button>` in `#questDlg`.
- **`css/components.css`** — Added Badges grid, tier filter chips, tier pills, locked/unlocked/equipped card styling.

**Verification:**
- `node --check` passed on all 8 modified/created `.js` files.
- Quick Node check passed: `20/20` badges across 5 tiers (`4` each), unlocking (`first_spin`, `common_streak_5`, `first_mythic`, `pull_95_match`, `secret_recipe`, `minigame_5_perfect`, `win_all_6_minigames`), double-claim prevention, reward claiming (`gems`, `sp`), and equipping on Profile.


---

## WAY Companion Bot v2.0 + AI Clash Arena + UI Declutter + Gacha Juice/Stats/Low-FX + Neon DB Persistence (2026-12-30)

**New files (strict MVC placement):**
- `js/data/BotItems.js` — `DEFAULT_BOT_NAME` (`'Lumi'`), `BOT_ITEMS` (30 items across 6 slots: `hair`, `outfit`, `accessory`, `effect`, `palette`, `face`), `BOT_PERSONALITIES` (`hype`, `sassy`, `mystic`), `BOT_RECIPES`, `CARD_SELL_VALUES`, `CLASH_ARENAS`, `BOT_MASTERY_CHANCES`.
- `js/models/CompanionBotModel.js` — hybrid chat bot state, dual online/offline reply engine reusing `StoryModel` AI config, `exportBuildCode()` / `importBuildCode()` (Base64 JSON `WAYBOT2:...`), Admin auto-unlock, custom colors, Fate Dust & Gems economy, story intervention roll.
- `js/models/ClashModel.js` — upgraded 3-round AI Clash Arena reusing `StoryModel` provider/model/API key, transparent AI error throwing, offline 3-round fallback, `+25 💎` bonus.
- `js/views/CompanionBotView.js` — dynamic multi-layer SVG avatar renderer (`buildBotAvatarSvg`), bottom-left `#companionBot` collapsed as `48px` circular glass button, 3 tabs (`Chat`, `Wardrobe`, `Bot Shop`), audio-reactive dance (`.is-dancing` + `--bot-beat` + floating notes), mood animations.
- `verify_companion_v2.mjs` — end-to-end verification suite covering MVC paths, catalog, build-code export/import, Admin unlock, SVG custom colors, Bot Mastery `15% → 90%`, Clash pre-gen & transparent errors, DB `settings_json` merge + card deletion, and UI declutter hooks.

**Modified files:**
- `api/_db.js` — added `deleteUserCard(userId, cardId)` helper.
- `api/sync-state.js` — added `DELETE` method, `POST { action: 'delete_card', cardId }`, and `deletedCardIds` batch removal; preserved `settings_json` merge.
- `js/models/PhaseBConstants.js` — added 5th Skill Tree branch `bot_mastery` (5 levels: `15% → 30% → 45% → 60% → 75% → 90%`).
- `js/models/UserProfileModel.js` — persisted `companion`, `gachaStats`, and `lowFx` in `getAllSettings()` / `applySettings()`; added `getBotInterventionChance()`, `recordPullStats()`, `getGachaStats()`, `setLowFx()`, `isLowFx()`.
- `js/models/InventoryModel.js` — added `removeItem()` & `deleteCardFromRemote()` for Sell / Trade Forge Market.
- `js/views/AudioView.js` — added `playRareChime`, `playMythicDrop`, `playSkillUpgrade`, `playSellSound`, `playCheckInFanfare`.
- `js/views/BgmPlayerView.js` — starts minimized by default as `48px` circular button; emits `way:bgm-state` event on play/pause.
- `js/views/SettingsView.js` — wired `sBotEnabled`, `sBotIntervention`, `sBotDance`, `sLowFx`.
- `js/views/PhaseBView.js` — added **Market / Forge** tab (`#invMarket`: Sell ANY card w/ RARE/MYTHIC confirm + `BOT_RECIPES` forge); upgraded **Clash Arena** (`#clashDlg` + `#clashConfirmDlg` pre-gen confirmation + transparent `#aiErrorDlg` + 3-round banter + MVP quote + `+25 💎`); wired skill upgrade & check-in SFX.
- `js/controllers/GachaController.js` — records personal pull stats and triggers `bot-celebrate` on RARE/MYTHIC pulls.
- `js/controllers/StoryController.js` — wired manual `#btnBotIntervene` (free roll once/chapter) & `#btnBotInterveneGuaranteed` (50 Dust), injecting SVG avatar comment + 4th Bot Wildcard choice.
- `js/controllers/AppController.js` — initialized `CompanionBotModel`, `CompanionBotView`, `ClashModel`, Header Hub Menu popover, Filter Accordion summary pills, Profile Gacha Stats, and initial `low-fx` class.
- `index.html`, `css/main.css`, `css/components.css` — decluttered header (`[Brand] [Gems] [Profile] [☰ Hub Menu]`), collapsible Filter Console accordions, corner widgets, Low-FX CSS (`body.low-fx`), Companion Bot/Market/Clash/Stats markup & styles.

**Verification:**
- `node --check` passed on all 16 created/modified `.js` files.
- `node verify_companion_v2.mjs` → **✅ ALL WAY v2.0 CHECKS PASSED!**


---

## Emergency Fix — App Freeze (`ReferenceError: settingsObj`) & Settings Button Placement (2026-12-30)

**Root cause of full page freeze:**
- In `js/models/UserProfileModel.js`, a previous `edit_file` targeting `return changed;` matched both `applySettings()` and `ensureQuestResets()`. That injected `if (typeof settingsObj.lowFx === 'boolean')` inside `ensureQuestResets()`, throwing `ReferenceError: settingsObj is not defined` during `phaseBView.init()` and aborting `AppController.bootstrap()` before `#btnSettings`, `#btnHubMenu`, `#btnGems`, and other listeners finished binding.

**Fixes:**
- **`js/models/UserProfileModel.js`** — Removed the duplicate `settingsObj` block from `ensureQuestResets()`.
- **`index.html`** — Moved `#btnSettings` back directly onto the Top Header bar right next to `#btnHubMenu` (`[Brand] [Gems] [Profile] [⚙️ Settings] [☰ Hub Menu]`) and removed the duplicate Settings tile inside `#hubMenuPopover`.
- **`css/components.css`** — Added explicit `position: relative; z-index: 100; pointer-events: auto; cursor: pointer;` to `#btnSettings`, `.ib-settings`, `.ib-hub`; forced `display: none !important; pointer-events: none !important;` on closed/hidden overlays (`.hub-menu-popover[hidden]`, `.bot-panel[hidden]`, `.bgm-player[hidden]`, `.story-backdrop[hidden]`, `dialog:not([open])`); set `.companion-bot { pointer-events: none; }` with `pointer-events: auto;` on `.bot-fab-btn` and `.bot-panel:not([hidden])`.
- **`js/controllers/AppController.js`** — Wrapped every module init step inside `bootstrap()` in an individual `safeRun` `try...catch` block (`console.error('[Init Error] <module>:', err)`); guarded `#btnTheme`, `#btnLang`, and `#btnSound` null queries before binding `.onclick`.

**Verification:**
- `node --check` passed on all `.js` files in `js/`.
- ESM import check on `AppController.js`: `IMPORT OK`.
- Full `bootstrap()` smoke test: `BOOTSTRAP OK!`, zero `[Init Error]`, and `#btnSettings`, `#btnHubMenu`, `#btnProfile`, `#botFabBtn`, `#bgmPill`, `#pullBtn`, `#pull10xBtn` all have `onclick=function` and pass `click OK`.
- `node verify_companion_v2.mjs`: **✅ ALL WAY v2.0 CHECKS PASSED!**


---

## Recipe Notes (`user_cards.recipe_note`), Iconic Figures Seed & ScoringEngine Backfill Fix (2026-12-31)

**Database & API:**
- **`api/_db.js`**
  - Added `recipe_note TEXT DEFAULT ''` and `recipe_filters JSONB DEFAULT '{}'::jsonb` to `CREATE TABLE IF NOT EXISTS user_cards` and safe `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migrations in `ensureTables()`.
  - Updated `getUserCards()` and `insertUserCard()` (SQL + `fallbackStore`) to read/write normalized `recipe_note` and `recipe_filters`.
  - Added `updateUserCardRecipeNote(userId, cardId, recipeNote, recipeFilters)` scoped to `card_id` + `user_id` (SQL + `fallbackStore`).
  - Exported `FAMOUS_HISTORICAL_FIGURES` (12 iconic figures including Adolf Hitler, Leonardo da Vinci, Julius Caesar, Genghis Khan, Cleopatra, Nikola Tesla, Sigmund Freud, Yuri Gagarin, Trần Hưng Đạo, Võ Nguyên Giáp, Hồ Chí Minh, Nguyễn Trãi) and idempotent `seedFamousFiguresIfMissing()`.
- **`api/save-card.js`** — Accepts optional `recipe_note`/`recipeNote` and `recipe_filters`/`recipeFilters` and passes them to `insertUserCard`.
- **`api/sync-state.js`** — Returns normalized `recipe_note` and `recipe_filters` on every card in `cards` / `inventory`.
- **`api/update-card-note.js`** (NEW) — `POST /api/update-card-note` updates `recipe_note` and optional `recipe_filters` strictly for the owning `user_id` (`404` on mismatch).
- **`api/character-pool.js`** — Triggers `seedFamousFiguresIfMissing()` once on `GET`.

**Models / Views / Controllers:**
- **`js/models/ScoringEngine.js`** — Normalized country/gender/era_year matching (including `AT`/`austria`, `VN`/`vietnam`, etc.); `filterAndRankCandidates` caps cross-country backfill scores at `<= 40` and flags `isCrossCountryBackfill: true` with `matchLabel: 'Khác quốc gia (gợi ý mở rộng)'`.
- **`js/models/WikipediaModel.js`** — Expanded `PERSON_INDICATORS` in `validateEntity` (`neurologist`, `psychiatrist`, `psychologist`, `founder`, `cosmonaut`, `astronaut`, `pilot`, `engineer`, `revolutionary`, `scholar`, `poet`, `strategist`, `polymath`, `ruler`, `pharaoh`, `dictator`, `khan`, etc.) so iconic historical figures (e.g., Sigmund Freud) are never rejected.
- **`js/models/InventoryModel.js`** — Stores/syncs `recipe_note` and `recipe_filters` in `localStorage` and remote calls; added `updateCardRecipeNote()`.
- **`js/controllers/GachaController.js`** — Snapshots active spin filters (`{ universe, country, gender, ethnicity, religion, era, skinTone, hobby }`) into `card.recipe_filters` on both 1X and 10X pulls.
- **`js/views/CardView.js`** — Added collapsible **"📝 Ghi chú công thức"** section (auto-filled filter summary, editable `<textarea>`, **"💾 Lưu ghi chú"** button) on both Result Card and Inventory/Museum Detail View; guarded `rcard.style.setProperty` in `_stopBeatPulse()`.
- **`js/controllers/AppController.js`** — Wired `this.cardView.inventoryModel = this.inventoryModel`.

**Verification (`node verify_overhaul.mjs`):**
- `10 passed, 1 failed` (33/33 JS files pass `node --check`):
  - `[PASS]` `ScoringEngine`: Austria 1889 filter vs Vietnamese backfill (`<= 40`, `isCrossCountryBackfill: true`, `'Khác quốc gia (gợi ý mở rộng)'`) & Adolf Hitler (`pass: true`, `score >= 85`).
  - `[PASS]` `discovered_characters`: Duplicate upsert preserves `img_url` & `country`; all 12 iconic figures pass `validateEntity`.
  - `[PASS]` Recipe Notes E2E (`fallbackStore`): `save-card` → cross-user `update-card-note` rejected (`404`) → owner update (`200`) → `sync-state` persists under owner with zero leak to other users.
  - `[PASS]` `CardView` autoplay guard & `_stopBeatPulse`.
  - Pre-existing `[FAIL]`: `Rarity drop rate baseline` asserts `DEFAULT_RARITY_WEIGHTS.rare` in `[4, 6]`, whereas `GachaModel.js` currently has `rare: 12` (left unchanged as out-of-scope balance config).


---

## Master UX & Companion Bot Overhaul — 2026-12-31

### Summary of Implemented Changes

1. **Single-Tab SPA Architecture & Topbar Navigation (`index.html`, `css/components.css`, `js/controllers/AppController.js`, `js/views/SettingsView.js`)**
   - Replaced nested hub/modal navigation with 7 main `<section class="app-view">` views (`gacha`, `archive`, `quests`, `skillTree`, `shop`, `clash`, `settings`).
   - Only one `.app-view` is visible at a time; clicking the WAY brand logo (`#logo`) returns to `data-tab="gacha"` without reloading (7-tap Secret 2077 easter egg preserved).
   - Active tab features a gold underline and glow; topbar right side keeps compact Gems, Profile, and Admin indicators.
   - All preferences (Language, Theme, Sound, Volume, Low-FX, AI Provider, API Key, AI Model, Mythic Beat Pulse, BGM toggle, Bot toggles, Reset Bot position, Profile/User ID shortcut) consolidated inside `#settingsView`.
   - Zero duplicate IDs; global floating widgets (`#companionBot`, `#bgmPlayer`, `#bgmPill`, `#btnReopenStory`, `#toast`) remain outside `.app-view`.

2. **Auto-Filled & Directly Editable Recipe Notes (`js/views/CardView.js`)**
   - Added `_resolveRecipeFilterLabels()` and `formatDefaultRecipeNote()` covering all 8 fields (`universe`, `country`, `gender`, `ethnicity`, `era`, `religion`, `skinTone`, `hobby`) with Vietnamese readable labels and graceful handling of missing/`any` values.
   - Opening **"📝 Ghi chú công thức"** auto-populates empty/whitespace notes without overwriting existing saved notes.
   - Side-by-side **"💾 Lưu ghi chú"** and **"↺ Khôi phục công thức gốc"** buttons (restore regenerates without auto-saving; save updates memory, `InventoryModel`, `localStorage`, and `POST /api/update-card-note` with retry button on sync error).
   - Cross-user ownership enforcement verified via `api/update-card-note.js` and `api/_db.js` (returns 404 when owner mismatch).

3. **Minimalist Duolingo-Style Animated Inline SVG Human Characters (`js/views/SvgCharacters.js`, `js/views/PhaseBView.js`, `css/components.css`)**
   - **Shop:** Human shopkeeper (`buildShopkeeperSvg`) with golden apron, wooden counter, gem jar, potion bottle (`duoBob`, `duoBlink`, `duoWave`).
   - **Quests:** Cheerful human adventurer (`buildAdventurerSvg`) with quest scroll and gold star (`duoBob`, `duoNod`, `duoBlink`).
   - **Clash:** Two human challengers (`buildClashChallengersSvg`) with cyan/gold spotlights and central VS emblem (`duoSwayLeft`, `duoSwayRight`, `duoSpotPulse`, `duoVsGlow`).
   - Pure inline SVG (zero external image requests, no animal mascots) and fully respects `body.low-fx`.

4. **RPG / PvP Style Skill Tree Redesign (`js/views/PhaseBView.js`, `css/components.css`)**
   - Redesigned `#skillTreeView` with top status strip showing available SP, dynamically computed `unlocked / totalAvailable` (5 branches × 5 levels = **25**, not hardcoded 20), and overall progress bar.
   - Connected horizontal tracks (`1 → 2 → 3 → 4 → 5`) with glowing gold/cyan connectors, node level pills (`Lv.X/5`), exact stat bonus previews, unlocked/next/locked states, and double-click guarded **`Nâng cấp (1 SP)`** action calling existing `UserProfileModel.upgradeSkillNode()`.

5. **WAY Companion Bot — Lumi v2.1 Upgrade (`js/data/BotItems.js`, `js/models/CompanionBotModel.js`, `js/views/CompanionBotView.js`, `js/controllers/GachaController.js`, `css/components.css`)**
   - Evolved Lumi SVG renderer into a deterministic minimalist Chibi Human with small hands, expressive mood system (`idle`, `happy`, `excited`, `thinking`, `talking`, `sad`, `surprised`, `celebrating`, `sleeping`), and proper multi-layer ordering.
   - Fully draggable in BOTH collapsed FAB and expanded panel header (`#botDragHandle`) via pointer events (mouse/touch), 5px drag-vs-click threshold, viewport clamping on drag/resize, per-user localStorage persistence (`wg_bot_pos_${userId}`), and reset button in Settings.
   - Upgraded Chat UI: accurate `Online` / `Offline` / `Thinking...` / `Error` badge, small avatars, timestamps, typing indicator, auto-scroll, clear-chat, retry on error, multiline Enter/Shift+Enter `<textarea>`, and working quick-reply buttons.
   - Context-aware game companion using real live model state (Gems, Fate Dust, 10X Tickets, owned card count, latest card/rarity, daily/weekly quests, 7-day check-in, SP, badges).
   - Bounded 20s AI request timeout and stale-response suppression (`_activeRequestId`).
   - Configurable event-based proactive dialogue (`proactiveEnabled`, 6s cooldown, dedup keys) wired to Gacha pulls, quests, check-in, skill upgrades, badges, and cosmetic purchase/equip.
   - Preserved all 30 original `BOT_ITEMS` IDs, 6 slots, and `WAYBOT2:` build-code compatibility; added 12 new distinct cosmetics (42 total) plus rarity filters, unequip support, and double-click purchase guards.

6. **Minor Stability / Regression Fixes**
   - `js/controllers/StoryController.js`: Added `typeof document !== 'undefined'` guard in `init()` for Node-side verification.
   - `verify_overhaul.mjs`: Updated stale 5% Rare / 0.8% Mythic assertions to match authoritative live weights (Common 58% / Mid 28% / Rare 12% / Mythic 2%, confirmed by `verify_probability.mjs`).
   - `verify_companion_v2.mjs`: Updated 3 superseded hub/modal IDs (`btnHubMenu`, `hubMenuPopover`, `clashDlg`) to the new SPA IDs (`spaNav`, `tabBtnClash`, `clashView`).

### Modified Files
- `index.html`
- `css/components.css`
- `js/views/CardView.js`
- `js/views/SettingsView.js`
- `js/views/PhaseBView.js`
- `js/views/CompanionBotView.js`
- `js/models/CompanionBotModel.js`
- `js/data/BotItems.js`
- `js/controllers/AppController.js`
- `js/controllers/GachaController.js`
- `js/controllers/StoryController.js`
- `verify_overhaul.mjs`
- `verify_companion_v2.mjs`

### Newly Created Files
- `js/views/SvgCharacters.js`
- `verify_ux_overhaul.mjs`

### Verification Results
- `node --check` on all 34 `.js` files in `js/` and `api/` → **0 failures**
- `node verify_ux_overhaul.mjs` → **7 passed, 0 failed**
- `node verify_companion_v2.mjs` → **PASS** (all v2 checks passed)
- `node verify_phase_b.mjs` → **8 passed, 0 failed**
- `node verify_user_id.mjs` → **5 passed, 0 failed**
- `node verify_probability.mjs` → **11 passed, 0 failed**
- `node verify_overhaul.mjs` → **11 passed, 0 failed**
- `node verify_all_fixes.mjs` → **21 passed, 1 failed** (pre-existing `character-pool.js` seed assertion: `12 !== 1` because `seedFamousFiguresIfMissing()` populates 12 starter rows into `fallbackStore.discoveredCharacters`)

### Environment Limitations (Not Verified)
- **Playwright real-browser check:** `playwright` package is not installed in this environment (`PLAYWRIGHT_MISSING`).
- **jsdom v31 on Node 18.20.4:** `jsdom@31` throws `ERR_REQUIRE_ESM` due to `@exodus/bytes`; `verify_ux_overhaul.mjs` uses a lightweight DOM shim for Node 18 compatibility.


---

## Final WAY Layout + Compact Quest/Skill/Settings Modals + Manual Charm Vault (2026-12-31)

### Summary of Implemented Changes

1. **Compact Icon-First Topbar (`index.html`, `css/components.css`, `js/controllers/AppController.js`)**
   - Left (`#logo`): Kept WAY logo + `"Who Are You"` typography; entire brand area clicks back to `#gachaView` (closes popovers/modals, preserves filters & state, no reload, 7-tap Secret 2077 easter egg preserved). Removed separate `"Gacha"` nav button and old 7-tab `#spaNav`.
   - Right (single row, compact icons in exact order):
     1. `#btnGems` (visible numerical value)
     2. `#btnShop` (`data-spa-tab="shop"` → `#shopView`)
     3. `#btnClash` (`data-spa-tab="clash"` → `#clashView`)
     4. `#btnProfile` (compact circular avatar button; `#hdrProfileName` kept `.sr-only` to prevent username clipping)
     5. `#btnSettings` (opens compact `#settingsDlg` dialog directly)
     6. `#btnHubMenu` (opens compact floating `#hubMenuPopover`; carries `#hdrQuestDot` and `#hdrSpBadge`)
     7. `#btnAdminPool` (compact icon, hidden unless Admin authorized)
   - Added hover & keyboard-focus CSS tooltips (`[data-tooltip]::after`) plus `title`/`aria-label` on all icon buttons.
   - Added compact mobile topbar rules (`<= 560px`) for zero clipping/overflow.

2. **Hamburger Popover + Compact Modals (`index.html`, `js/controllers/AppController.js`, `js/views/PhaseBView.js`, `css/components.css`)**
   - `#hubMenuPopover` contains strictly the 6 required items (NO Gacha, Shop, Clash, Settings):
     1. `#btnHubArchive` → `#archiveView` (`collection`)
     2. `#btnHubQuests` → compact modal **`#questDlg`** (`showModal()`)
     3. `#btnHubSkillTree` → compact modal **`#skillTreeDlg`** (`showModal()`)
     4. `#btnHubCodex` → `#archiveView` (`codex`)
     5. `#btnHubBadges` → `#archiveView` (`badges`)
     6. `#btnHubHistory` → `#archiveView` (`history`)
   - `#settingsDlg` restored as compact `<dialog>` (not an SPA tab).
   - Popover & modals close on `X`, backdrop click, and `Escape`.

3. **Preserved Two-Column Desktop Gacha Layout**
   - `#gachaView` keeps `.dashboard-2col` untouched (Spin 1X/10X, Pity, Roulette, Result card, active Charm buff pill on left; Target Filter Console on right).

4. **Manual Charm Vault + Neon DB Sync (`js/models/PhaseBConstants.js`, `js/models/UserProfileModel.js`, `js/views/PhaseBView.js`, `api/sync-state.js`, `index.html`)**
   - Added `CHARM_IDS`, `defaultOwnedCharms()`, `normalizeOwnedCharms()`, `normalizeActiveCharm()` and persisted `ownedCharms` + `activeCharm` (mirrored with `luck_buff`) in `localStorage` and `settings_json` via `POST/GET /api/sync-state`.
   - `buyShopItem()` now stores bought charms in `ownedCharms[charmId] += qty` WITHOUT auto-activating.
   - Added **`Kho Bùa / My Charms`** sub-tab inside `#shopView` (`data-shop-tab="charms"`, `#shopCharmsPanel`) with active charm banner, per-charm counts, Luck bonus, spin duration, and **`Kích hoạt`** button.
   - **Rule 1A** enforced via `activateCharmFromVault()` + `#charmConfirmDlg`: immediate activation if none active, confirm-**stack** if same charm active, confirm-**replace** if different charm active.
   - Updated `verify_phase_b.mjs` assertions for the new Manual Charm Vault purchase flow.

### Modified Files
- `index.html`
- `css/components.css`
- `js/models/PhaseBConstants.js`
- `js/models/UserProfileModel.js`
- `js/views/PhaseBView.js`
- `js/controllers/AppController.js`
- `api/sync-state.js`
- `verify_phase_b.mjs`

### Verification Results
- `node --check` passed on all modified `.js` files (`PhaseBConstants.js`, `UserProfileModel.js`, `PhaseBView.js`, `AppController.js`, `GachaController.js`, `SettingsView.js`, `ProfileView.js`, `api/sync-state.js`).
- `verify_final_layout.mjs` (scratch) → **ALL PASS** (duplicate IDs = 0, exact topbar order, 6-item popover, 2-col layout, compact modals, Charm Vault Rule 1A, `/api/sync-state` round-trip).
- `node verify_probability.mjs` → **11/11 PASS**.
- `node verify_phase_b.mjs` → **8/8 PASS**.
- `node verify_user_id.mjs` → **5/5 PASS**.

### Not Verified (Environment Limitation)
- **Playwright 6-viewport screenshots & bounding boxes (`1743`, `1440`, `1366`, `1024`, `768`, `390`):** Neither `playwright` nor `playwright-core` is installed in this environment (`NO_PLAYWRIGHT` / `NO_PLAYWRIGHT_CORE`), though `msedge.exe` is present. Run Playwright locally after installing `playwright` / `playwright-core` to capture visual screenshots at all 6 viewports.


---

## Final WAY Refinements (2026-12-31)

**Scope:** Home & Quests topbar order, Admin-only Gem click fix, 5-entry Hamburger popover, unified Inventory (`Cards` / `Items`), standalone merged Achievements (`Codex` / `Badges` with 32 total badges), standalone Gacha History, Gift Code system (`WAY2026`), 1X spin cost balancing (`130 💎`) + 1X `save-card` persistence, and Companion Bot roaming + personality idle animations.

### Summary of Changes
1. **Topbar Icon Order & External Quests Button (`index.html`, `js/controllers/AppController.js`)**
   - Exact right-side order: `💎 Gems` → `🏠 Home (#btnHome)` → `🛒 Shop (#btnShop)` → `⚔️ Clash (#btnClash)` → `📋 Quests (#btnQuests, carries #hdrQuestDot)` → `👤 Profile (#btnProfile)` → `⚙️ Settings (#btnSettings)` → `☰ Hamburger (#btnHubMenu, carries #hdrSpBadge)` → `🛠️ Admin (#btnAdminPool)`.
2. **Gem Click Exploit Fixed — Admin Only (`js/controllers/AppController.js`, `js/models/UserProfileModel.js`)**
   - Clicking `#btnGems`: Admins keep the `999,999,999 💎` dev shortcut; regular users receive an informational balance toast (`gemBalanceInfo`) with zero Gems added.
3. **Hamburger Popover (5 Crisp Entries) + Restructured Views (`index.html`, `js/controllers/AppController.js`, `js/views/PhaseBView.js`)**
   - Popover entries: `📦 Inventory (Kho đồ)`, `🏆 Thành tựu`, `🌳 Skill Tree`, `🎁 Gift Code`, `🕒 Lịch sử Gacha`.
   - `#archiveView` (Inventory): 2 sub-tabs — `Thẻ bài (Cards)` (`#invList`) and `Vật phẩm (Items)` (`#invItemsPanel` with tickets, Heart Potions, owned charms, active charm status & `Kích hoạt`).
   - `#achievementsView`: merges `Bộ sưu tập (Codex)` + `Huy hiệu (Badges)`.
   - `#historyView`: standalone Gacha pull history view.
   - `js/data/Badges.js`: kept 20 existing badges + added 12 new achievements (32 total across Bronze → Silver → Gold → Platinum → Secret).
4. **Gift Code System (`js/data/GiftCodes.js`, `js/models/UserProfileModel.js`, `api/sync-state.js`, `index.html`, `js/controllers/AppController.js`)**
   - Created `js/data/GiftCodes.js` with `GIFT_CODE_TEMPLATE_GUIDE`, case-insensitive lookup, expiration check, `lucky_basic` → `charm_basic` alias mapping, and sample code `WAY2026`.
   - Added `#giftCodeDlg` modal and `redeemedGiftCodes: []` persistence in `settings_json` via `/api/sync-state`.
5. **1X Spin Cost & Image Persistence (`index.html`, `js/controllers/GachaController.js`, `css/components.css`)**
   - `SPIN 1X` now costs **`130 💎`** with `#spin1xCostBadge` pill and immediately calls `_savePullsToInventory([winner], inp)` so every 1X pull persists `img`/`img_url` to `user_cards` via `POST /api/save-card`.
6. **Bot Roaming & Personality Idle Animations (`js/models/CompanionBotModel.js`, `js/views/CompanionBotView.js`, `js/views/SettingsView.js`, `index.html`, `css/components.css`)**
   - Added `roamingEnabled: true` toggle in Bot Wardrobe and `#settingsDlg` (`#sBotRoaming`), synced in `settings_json.companion`.
   - Autonomous `translate3d(...)` roaming every 4–7s when collapsed/unhovered/not dragging/`body.low-fx` OFF; docks back bottom-left when OFF.
   - Applied `data-personality="hype|sassy|mystic"` on `#companionBot` with `bot-idle-hype`, `bot-idle-sassy`, `bot-idle-mystic` keyframes honoring `body.low-fx` and `prefers-reduced-motion`.

### Modified / Created Files
- `js/data/GiftCodes.js` (NEW)
- `js/data/Badges.js`
- `index.html`
- `css/components.css`
- `api/sync-state.js`
- `js/models/UserProfileModel.js`
- `js/models/CompanionBotModel.js`
- `js/views/CompanionBotView.js`
- `js/views/PhaseBView.js`
- `js/views/SettingsView.js`
- `js/controllers/GachaController.js`
- `js/controllers/AppController.js`

### Verification Results
- `node --check` passed on all 10 modified/created `.js` files (exit code 0).
- `verify_final.mjs` (scratch) → **ALL PASS**: `WAY2026` lookup/alias/redemption/duplicate rejection, 32 unique badges, `roamingEnabled` persistence, topbar order & 5-entry popover, Admin-only Gem click guard, `130 💎` 1X cost & save-card persistence, personality idle CSS keyframes.
- **Not Verified (Environment Limitation):** Playwright (`playwright` / `playwright-core`) is not installed in this environment, so visual multi-viewport screenshots at `1743`, `1440`, `1366`, `1024`, `768`, `390` were not captured here.
