/**
 * @file CardView.js
 * @description Renders Holographic Fate Cards, 3D interactive tilt,
 * Canvas Vintage Newspaper and Holo Card export, Museum of Curiosities Dialog,
 * Toast notifications, and Confetti physics particle system.
 */

import { normalizeTier, getTierDisplayLabel } from '../models/GachaModel.js';

export class CardView {
  constructor() {
    this.$ = s => document.querySelector(s);
    this.$$ = s => [...document.querySelectorAll(s)];

    this.resultSection = this.$('#result');
    this.rcard = this.$('#rcard');
    this.rBan = this.$('#rBan');
    this.rImg = this.$('#rImg');
    this.rName = this.$('#rName');
    this.rMeta = this.$('#rMeta');
    this.rDesc = this.$('#rDesc');
    this.rSum = this.$('#rSum');
    this.rScore = this.$('#rScore');
    this.rBars = this.$('#rBars');
    this.btnWeave = this.$('#btnWeave');
    this.rLink = this.$('#rLink');
    this.rSrc = this.$('#rSrc');
    this.inventoryModel = null;

    this.toastEl = this.$('#toast');
    this.toastTimer = null;

    // Export dialog elements
    this.expDlg = this.$('#expDlg');
    this.expCanvas = this.$('#expCanvas');
    this.expLoad = this.$('#expLoad');
    this.tabPaper = this.$('#tabPaper');
    this.tabHolo = this.$('#tabHolo');
    this.expDl = this.$('#expDl');
    this.expCopy = this.$('#expCopy');

    // Museum dialog elements
    this.invDlg = this.$('#invDlg');
    this.invList = this.$('#invList');
    this.invGrid = this.$('#invGrid');
    this.invStats = this.$('#invStats');
    this.invDetail = this.$('#invDetail');
    this.invClear = this.$('#invClear');
    this.invCountBadge = this.$('#invCount');
    this.gemCountBadge = this.$('#gemCount');
    this.btnGems = this.$('#btnGems');

    // Multi-pull dialog elements
    this.multiPullDlg = this.$('#multiPullDlg');
    this.multiPullGrid = this.$('#multiPullGrid');
    this.multiPullClose = this.$('#multiPullClose');

    // Image cache for Canvas
    this.imgCache = new Map();

    // Active custom audio element for Mythic / Limit cards (reusable & gesture-unlocked)
    this._audioEl = null;
    this._activeCustomAudio = null;
    this._activeCustomAudioSrc = null;
    this._audioToggleBtn = null;
    this._audioIsVi = false;
    this._audioPriming = false;
    this._audioUnlocked = false;

    // Web Audio API Beat Pulse analyser state (Mythic audio-reactive glow)
    this._beatCtx = null;
    this._beatAnalyser = null;
    this._beatSource = null;
    this._beatData = null;
    this._beatRaf = null;
    this._beatFallbackMode = false;
    this._beatFallbackStart = 0;
    this._beatSmoothed = 0;
    this._mythicAudioNotified = false;

    // Confetti state
    this.cf = {
      cv: this.$('#confetti'),
      g: null,
      ps: [],
      run: false
    };

    this.init3DTilt();
  }

  init3DTilt() {
    const rc = this.rcard;
    rc.addEventListener('pointermove', e => {
      const r = rc.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      rc.style.setProperty('--mx', Math.round(x * 100) + '%');
      rc.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 5}deg) rotateX(${(0.5 - y) * 4}deg)`;
    });

    rc.addEventListener('pointerleave', () => {
      rc.style.transform = '';
    });
  }

  hueOf(name) {
    let x = 0;
    for (const ch of name) {
      x = (x * 31 + ch.charCodeAt(0)) % 360;
    }
    return x;
  }

  initials(name) {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(w => w[0])
      .join('')
      .toUpperCase();
  }

  _isSafeCustomUrl(url) {
    if (!url) return false;
    const s = String(url).trim();
    if (!s || /^javascript:|^data:text|^vbscript:/i.test(s)) return false;
    if (s.startsWith('//')) return false;
    return /^(\.\/|\.\.\/|\/|https?:\/\/)/i.test(s);
  }

  _isSafeCustomImgUrl(url) {
    return this._isSafeCustomUrl(url);
  }

  _ensureAudioElement() {
    if (typeof Audio === 'undefined') return null;
    if (this._audioEl) return this._audioEl;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.loop = false;
    audio.volume = 0.7;

    audio.addEventListener('error', () => {
      if (this._audioPriming || !this._activeCustomAudioSrc) return;
      console.error('[MythicAudio] Load error (404 / wrong path?):', this._activeCustomAudioSrc, audio.error);
      this._stopBeatPulse();
      this._notifyMythicAudio(false);
      this._syncAudioButton();
    });

    audio.addEventListener('play', () => {
      if (this._audioPriming) return;
      this._notifyMythicAudio(true);
      this._startBeatPulse(audio);
      this._syncAudioButton();
    });

    audio.addEventListener('playing', () => {
      if (this._audioPriming) return;
      this._notifyMythicAudio(true);
      this._startBeatPulse(audio);
      this._syncAudioButton();
    });

    audio.addEventListener('pause', () => {
      if (this._audioPriming) return;
      this._stopBeatPulse();
      this._notifyMythicAudio(false);
      this._syncAudioButton();
    });

    audio.addEventListener('ended', () => {
      if (this._audioPriming) return;
      this._stopBeatPulse();
      this._notifyMythicAudio(false);
      this._syncAudioButton();
    });

    this._audioEl = audio;
    return audio;
  }

  isBeatPulseEnabled() {
    try {
      if (typeof localStorage === 'undefined') return true;
      const v = localStorage.getItem('wg_mythic_pulse');
      return v == null ? true : Boolean(JSON.parse(v));
    } catch (_) {
      return true;
    }
  }

  _notifyMythicAudio(playing) {
    const flag = Boolean(playing);
    if (this._mythicAudioNotified === flag) return;
    this._mythicAudioNotified = flag;
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('way:mythic-audio', { detail: { playing: flag } }));
      } catch (_) {}
    }
  }

  _initBeatAnalyser(audio) {
    if (this._beatAnalyser) return true;
    if (this._beatFallbackMode) return false;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        this._beatFallbackMode = true;
        return false;
      }
      this._beatCtx = new AudioCtx();
      this._beatAnalyser = this._beatCtx.createAnalyser();
      this._beatAnalyser.fftSize = 128;
      this._beatAnalyser.smoothingTimeConstant = 0.72;
      this._beatSource = this._beatCtx.createMediaElementSource(audio);
      this._beatSource.connect(this._beatAnalyser);
      this._beatAnalyser.connect(this._beatCtx.destination);
      this._beatData = new Uint8Array(this._beatAnalyser.frequencyBinCount);
      return true;
    } catch (err) {
      // Fallback gracefully to gentle rhythmic pulse (e.g. CORS or unavailable Web Audio)
      console.warn('[MythicAudio] AnalyserNode unavailable, using rhythmic fallback pulse:', err);
      this._beatFallbackMode = true;
      return false;
    }
  }

  _startBeatPulse(audio) {
    if (!audio || !this.rcard) return;
    if (!this.isBeatPulseEnabled()) {
      this._stopBeatPulse();
      return;
    }

    const useAnalyser = this._initBeatAnalyser(audio);
    if (useAnalyser && this._beatCtx && this._beatCtx.state === 'suspended') {
      this._beatCtx.resume().catch(() => {});
    }

    if (this._beatRaf) cancelAnimationFrame(this._beatRaf);
    this._beatFallbackStart = performance.now();
    this.rcard.classList.add('is-audio-pulsing');

    const step = (now) => {
      if (!this._activeCustomAudio || this._activeCustomAudio.paused || this._activeCustomAudio.ended || !this.isBeatPulseEnabled()) {
        this._stopBeatPulse();
        return;
      }

      let raw = 0;
      if (this._beatAnalyser && this._beatData && !this._beatFallbackMode) {
        this._beatAnalyser.getByteFrequencyData(this._beatData);
        // Average low-frequency/bass energy (bins 0..7)
        let sum = 0;
        const bins = Math.min(8, this._beatData.length);
        for (let i = 0; i < bins; i++) sum += this._beatData[i];
        raw = bins ? (sum / (bins * 255)) : 0;
        // If CORS zeros out frequency data silently, fall back smoothly to rhythmic pulse
        if (raw < 0.005) {
          const t = (now - this._beatFallbackStart) / 1000;
          raw = 0.25 + 0.25 * Math.sin(t * Math.PI * 2.2);
        }
      } else {
        const t = (now - this._beatFallbackStart) / 1000;
        raw = 0.28 + 0.32 * Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2.1), 2);
      }

      const clamped = Math.max(0, Math.min(1, raw * 1.15));
      this._beatSmoothed += (clamped - this._beatSmoothed) * 0.28;
      this.rcard.style.setProperty('--beat', this._beatSmoothed.toFixed(3));
      this._beatRaf = requestAnimationFrame(step);
    };

    this._beatRaf = requestAnimationFrame(step);
  }

  _stopBeatPulse() {
    if (this._beatRaf) {
      cancelAnimationFrame(this._beatRaf);
      this._beatRaf = null;
    }
    this._beatSmoothed = 0;
    if (this.rcard) {
      if (this.rcard.classList && typeof this.rcard.classList.remove === 'function') {
        this.rcard.classList.remove('is-audio-pulsing');
      }
      if (this.rcard.style && typeof this.rcard.style.setProperty === 'function') {
        this.rcard.style.setProperty('--beat', '0');
      }
    }
  }

  primeCustomAudio() {
    const audio = this._ensureAudioElement();
    if (!audio || this._audioUnlocked) return;

    // Tiny silent WAV data URI to satisfy Chrome/Edge autoplay unlock inside user gesture
    const silentWav = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    try {
      this._audioPriming = true;
      audio.volume = 0;
      audio.src = silentWav;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this._audioUnlocked = true;
          if (!this._activeCustomAudioSrc) {
            audio.pause();
            audio.currentTime = 0;
            audio.volume = 0.7;
          }
          this._audioPriming = false;
        }).catch(() => {
          this._audioPriming = false;
          audio.volume = 0.7;
        });
      } else {
        this._audioUnlocked = true;
        this._audioPriming = false;
        audio.volume = 0.7;
      }
    } catch (_) {
      this._audioPriming = false;
      try { audio.volume = 0.7; } catch (__) {}
    }
  }

  _stopCustomAudio() {
    this._stopBeatPulse();
    this._notifyMythicAudio(false);
    if (this._activeCustomAudio || this._audioEl) {
      const target = this._activeCustomAudio || this._audioEl;
      try {
        target.pause();
        target.currentTime = 0;
      } catch (_) {}
    }
    this._activeCustomAudio = null;
    this._activeCustomAudioSrc = null;
    if (this._audioToggleBtn) {
      this._audioToggleBtn.remove();
      this._audioToggleBtn = null;
    }
  }

  _syncAudioButton() {
    const btn = this._audioToggleBtn;
    const audio = this._activeCustomAudio;
    if (!btn || !audio) return;
    const isVi = this._audioIsVi;

    if (audio.ended) {
      btn.textContent = isVi ? '🔊 Phát lại' : '🔊 Replay Audio';
      btn.setAttribute('aria-pressed', 'false');
    } else if (audio.paused) {
      btn.textContent = isVi ? '🔊 Phát nhạc' : '🔊 Play Audio';
      btn.setAttribute('aria-pressed', 'false');
    } else {
      btn.textContent = isVi ? '🔇 Tắt nhạc' : '🔇 Mute / Pause';
      btn.setAttribute('aria-pressed', 'true');
    }
  }

  _mountAudioToggleButton(isVi = false, fallbackSrc = null) {
    if (this._audioToggleBtn) {
      this._audioToggleBtn.remove();
      this._audioToggleBtn = null;
    }
    const acts = this.btnWeave ? this.btnWeave.parentElement : null;
    if (!acts) return;
    if (!this._activeCustomAudio && !fallbackSrc) return;

    this._audioIsVi = isVi;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn ghost custom-audio-toggle';
    btn.style.marginLeft = '8px';
    btn.onclick = () => {
      // Lazy-load on explicit user click when autoPlayAudio was false
      if ((!this._activeCustomAudio || this._activeCustomAudioSrc !== fallbackSrc) && fallbackSrc && !this._activeCustomAudio) {
        this.playCustomAudio(fallbackSrc, this._audioIsVi);
        return;
      }
      const audio = this._activeCustomAudio;
      const src = this._activeCustomAudioSrc || fallbackSrc;
      if (!audio || !src) return;
      if (audio.paused || audio.ended) {
        if (audio.ended) {
          try { audio.currentTime = 0; } catch (_) {}
        }
        console.log('[MythicAudio] Loading:', src);
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this._audioUnlocked = true;
              console.log('[MythicAudio] Playing:', src);
              this._syncAudioButton();
            })
            .catch(err => {
              console.warn('[MythicAudio] play() blocked/failed:', src, err);
              this._syncAudioButton();
            });
        }
      } else {
        audio.pause();
      }
      this._syncAudioButton();
    };

    acts.appendChild(btn);
    this._audioToggleBtn = btn;
    if (this._activeCustomAudio) {
      this._syncAudioButton();
    } else {
      btn.textContent = isVi ? '🔊 Phát nhạc' : '🔊 Play Audio';
      btn.setAttribute('aria-pressed', 'false');
    }
  }

  playCustomAudio(audioUrl, isVi = false) {
    this._stopCustomAudio();
    if (!audioUrl || typeof Audio === 'undefined') return;
    if (!this._isSafeCustomUrl(audioUrl)) {
      console.warn('[MythicAudio] Invalid or blocked audio path:', audioUrl);
      return;
    }

    const audio = this._ensureAudioElement();
    if (!audio) return;

    try {
      this._audioPriming = false;
      this._audioIsVi = isVi;
      this._activeCustomAudio = audio;
      this._activeCustomAudioSrc = audioUrl;
      audio.loop = false;
      audio.volume = 0.7;
      audio.src = audioUrl;
      audio.load();

      this._mountAudioToggleButton(isVi);

      console.log('[MythicAudio] Loading:', audioUrl);
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this._audioUnlocked = true;
            console.log('[MythicAudio] Playing:', audioUrl);
            this._syncAudioButton();
          })
          .catch(err => {
            console.warn('[MythicAudio] play() blocked/failed:', audioUrl, err);
            this._syncAudioButton();
          });
      }
    } catch (err) {
      console.warn('[MythicAudio] play() blocked/failed:', audioUrl, err);
      this._syncAudioButton();
    }
  }

  _playCustomAudio(audioUrl, isVi = false) {
    return this.playCustomAudio(audioUrl, isVi);
  }

  getCardBackground(card) {
    const hh = this.hueOf(card.name || 'Limit');
    const grad = `linear-gradient(135deg, hsl(${hh}, 65%, 42%), hsl(${(hh + 50) % 360}, 65%, 24%))`;
    const imgSrc = card.customImage || card.img;
    return imgSrc && this._isSafeCustomImgUrl(imgSrc)
      ? `url("${String(imgSrc).replace(/"/g, '%22')}") center top / cover no-repeat, ${grad}`
      : grad;
  }

  showResultCard(card, profileModel, options = {}) {
    if (!card) return;
    // Lock Mythic customAudio strictly to explicit win reveals (autoPlayAudio: true).
    // All i18n, theme, or UI re-renders default to autoPlayAudio: false.
    const autoPlayAudio = Boolean(options && options.autoPlayAudio === true);
    const keepActiveAudio = Boolean(
      card.customAudio &&
      this._activeCustomAudio &&
      this._activeCustomAudioSrc === card.customAudio &&
      !this._activeCustomAudio.ended
    );
    if (!keepActiveAudio && autoPlayAudio) {
      this._stopCustomAudio();
    } else if (!keepActiveAudio && !card.customAudio) {
      this._stopCustomAudio();
    }

    const t = k => profileModel.t(k);
    const L = profileModel.lang;
    const isVi = L === 'vi';
    const canonicalTier = normalizeTier(
      (card.isLimitCard || card.isSecretRecipe) ? 'myth' : (card.tier || card.rarity)
    );
    const isLimit = Boolean(card.isLimitCard || card.isSecretRecipe || canonicalTier === 'myth');
    card.tier = canonicalTier;
    card.rarity = getTierDisplayLabel(canonicalTier);

    // Normalize customImage onto card.img safely
    if (card.customImage && this._isSafeCustomImgUrl(card.customImage)) {
      card.img = card.customImage;
    }

    const tierClass = canonicalTier;
    const rawTierLabel = t('r_' + tierClass);
    const tierLabel = isLimit
      ? 'MYTHIC'
      : (rawTierLabel && rawTierLabel !== 'r_' + tierClass ? rawTierLabel : getTierDisplayLabel(tierClass));

    this.rcard.className = `rcard gacha-card dossier-card t-${tierClass}`
      + (isLimit ? ' is-limit-card' : '')
      + (['epic', 'legendary', 'myth'].includes(tierClass) ? ' is-hightier-fx' : '');
    // Trigger tier-scaled reveal animation cleanly when revealing a card
    if (options && (options.animateReveal || options.autoPlayAudio)) {
      void this.rcard.offsetWidth;
      this.rcard.classList.add(`reveal-${tierClass}`);
    }
    this.rBan.replaceChildren();
    if (isLimit) {
      const badge = document.createElement('span');
      badge.className = 'limit-mythic-badge';
      badge.textContent = '★ LIMIT / MYTHIC';
      badge.style.cssText = 'display:inline-block;padding:2px 8px;margin-right:8px;border-radius:999px;background:linear-gradient(90deg,#ff007f,#ffd700);color:#111;font-weight:900;letter-spacing:0.06em;';
      this.rBan.appendChild(badge);
    }
    this.rBan.appendChild(document.createTextNode(`${tierLabel} · ${card.score ?? 100}%`));

    this.rImg.style.background = this.getCardBackground(card);
    this.renderCardImage(this.rImg, card);

    this.rName.textContent = card.name;
    const countryLabel = card.countryId && card.countryId !== 'any'
      ? profileModel.getCountryLabel(card.countryId, L)
      : t('unknownC');
    const years = isLimit && card.birth == null
      ? (isVi ? 'GIỚI HẠN · BÍ MẬT' : 'LIMITED · SECRET')
      : `${card.birth != null ? card.birth : '?'} – ${card.death || t('present')}`;
    this.rMeta.textContent = `${years} · ${countryLabel}`;
    this.rDesc.textContent = card.customIntro || card.desc || '';

    // Build or obtain structured Wikipedia Dossier
    const dossier = card.dossier || (typeof window !== 'undefined' && window.__APP__ && window.__APP__.wikipediaModel
      ? window.__APP__.wikipediaModel.buildDossier(card, L, profileModel)
      : {
          fullName: card.title || card.name,
          targetRole: card.targetRole || (isLimit ? 'Mythic / Limit Entity' : 'Huyền Thoại Lịch Sử'),
          userRole: profileModel ? profileModel.getRoleLabel() : '',
          lifespan: years,
          originAndEthnicity: countryLabel,
          religion: card.religion || 'Vô thần / Triết học',
          claimToFame: card.goalObjective || card.customIntro || card.desc || ''
        });

    // Sleek Cartoon Dossier Badge replacing raw wall of text
    this.rSum.className = 'rsum cartoon-dossier-wrap';
    this.rSum.replaceChildren(this.renderDossierBadge(dossier, tierClass, t, profileModel, card));

    // Big score
    this.rScore.replaceChildren(
      document.createTextNode(String(card.score ?? 100) + '%'),
      (() => {
        const sm = document.createElement('small');
        sm.textContent = t('sim');
        return sm;
      })()
    );

    // Breakdown bars
    const barKeys = card.parts && card.parts.era !== undefined
      ? ['era', 'ethnicity', 'religion', 'country', 'gender', 'fame']
      : ['year', 'country', 'gender', 'trait', 'fame'];
    this.rBars.replaceChildren(
      ...barKeys.map(k => {
        const val = isLimit ? 100 : Math.round((card.parts && card.parts[k] ? card.parts[k] : 0) * 100);
        const barRow = document.createElement('div');
        barRow.className = 'bar';

        const labelSpan = document.createElement('span');
        labelSpan.textContent = t('b_' + k);

        const bWrap = document.createElement('div');
        bWrap.className = 'b';
        const bFill = document.createElement('i');
        bFill.style.width = val + '%';
        bWrap.append(bFill);

        const valSpan = document.createElement('span');
        valSpan.textContent = val + '%';

        barRow.append(labelSpan, bWrap, valSpan);
        return barRow;
      })
    );

    const wikiUrl = L === 'vi' && card.urlVi ? card.urlVi : card.url;
    if (wikiUrl) {
      this.rLink.href = wikiUrl;
      this.rLink.hidden = false;
      this.rLink.textContent = t('readWiki') + ' ↗';
    } else {
      this.rLink.removeAttribute('href');
      this.rLink.hidden = true;
    }
    this.rSrc.textContent = isLimit
      ? '★ LIMIT / MYTHIC'
      : (card.source === 'wiki' ? t('srcWiki') : t('srcOff'));

    if (card.customAudio) {
      if (keepActiveAudio) {
        this._mountAudioToggleButton(isVi, card.customAudio);
      } else if (autoPlayAudio) {
        this.playCustomAudio(card.customAudio, isVi);
      } else {
        // Non-reveal re-render (e.g. EN/VI switch): never autoplay, only show Play toggle
        this._mountAudioToggleButton(isVi, card.customAudio);
      }
    }

    // Mount collapsible Personal Recipe Note section on the Result Card
    try {
      if (this.rcard && typeof this.rcard.querySelector === 'function' && typeof this.buildRecipeNoteSection === 'function') {
        const prevNote = this.rcard.querySelector('.recipe-note-section');
        if (prevNote && typeof prevNote.remove === 'function') prevNote.remove();
        const safeNote = (card && typeof card.recipe_note === 'string') ? card.recipe_note : '';
        const safeFilters = (card && card.recipe_filters && typeof card.recipe_filters === 'object' && !Array.isArray(card.recipe_filters))
          ? card.recipe_filters
          : {};
        const noteEl = this.buildRecipeNoteSection({
          cardId: (card && (card.card_id || card.id)) || null,
          card,
          recipeNote: safeNote,
          recipeFilters: safeFilters,
          profileModel
        });
        if (noteEl && typeof this.rcard.appendChild === 'function') {
          this.rcard.appendChild(noteEl);
        }
      }
    } catch (err) {
      console.warn('[CardView] recipe note mount skipped:', err);
    }

    this.resultSection.hidden = false;
    this.resultSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  _resolveRecipeFilterLabels(filters, profileModel = null) {
    const f = (filters && typeof filters === 'object' && !Array.isArray(filters)) ? filters : {};
    const safeStr = v => {
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return '';
      const s = String(v).trim();
      if (!s || s === 'undefined' || s === 'null' || s === '[object Object]') return '';
      return s;
    };

    const universeMap = {
      historical: 'Lịch sử thực tế',
      fictional: 'Thế giới giả tưởng',
      multiverse: 'Đa vũ trụ'
    };
    const genderMap = {
      any: 'Bất kỳ',
      male: 'Nam',
      female: 'Nữ',
      helicopter: 'Trực thăng Apache',
      washer: 'Máy giặt cổ',
      alien: 'Thực thể ngoài hành tinh',
      toaster: 'Máy nướng bánh có ý thức',
      printer: 'Máy in bị ma ám'
    };
    const ethnicityMap = {
      any: 'Bất kỳ',
      jewish: 'Người Do Thái',
      austrian: 'Người Áo',
      german: 'Người Đức',
      han: 'Người Hán',
      slavic: 'Người Slav',
      anglo_saxon: 'Người Anglo-Saxon',
      roman_italic: 'Người La Mã / Ý',
      custom: 'Tùy chỉnh'
    };
    const religionMap = {
      any: 'Bất kỳ',
      christianity: 'Công giáo / Thiên Chúa giáo',
      islam: 'Hồi giáo',
      buddhism: 'Phật giáo',
      judaism: 'Do Thái giáo',
      atheist: 'Vô thần / Triết học',
      polytheism: 'Đa thần / Thần thoại'
    };

    const rawUniverse = safeStr(f.universe);
    const universe = rawUniverse ? (universeMap[rawUniverse.toLowerCase()] || rawUniverse) : 'Bất kỳ';

    const rawCountry = safeStr(f.country);
    let country = 'Bất kỳ';
    if (rawCountry && rawCountry.toLowerCase() !== 'any') {
      if (profileModel && typeof profileModel.getCountryLabel === 'function') {
        const lbl = profileModel.getCountryLabel(rawCountry, 'vi');
        country = safeStr(lbl) || rawCountry;
      } else {
        country = rawCountry;
      }
    }

    const rawGender = safeStr(f.gender || f.tgender || f.tGender);
    const gender = rawGender ? (genderMap[rawGender.toLowerCase()] || rawGender) : 'Bất kỳ';

    const rawEthnicity = safeStr(f.ethnicityCustom || f.ethnicity);
    const ethnicity = rawEthnicity ? (ethnicityMap[rawEthnicity.toLowerCase()] || rawEthnicity) : 'Bất kỳ';

    const rawEra = f.era ?? f.eraYear ?? f.selectedMinYear ?? '';
    const eraStr = safeStr(rawEra);
    let era = 'Bất kỳ';
    if (eraStr && eraStr.toLowerCase() !== 'any') {
      era = /^\d+$/.test(eraStr) ? `Từ năm ${eraStr}` : eraStr;
    }

    const rawReligion = safeStr(f.religion);
    const religion = rawReligion ? (religionMap[rawReligion.toLowerCase()] || rawReligion) : 'Bất kỳ';

    const rawSkin = safeStr(f.skinTone || f.skin);
    const skinTone = (rawSkin && rawSkin.toLowerCase() !== 'any') ? rawSkin : 'Bất kỳ';

    const rawHobby = safeStr(f.hobby || f.hobbies || f.trait);
    const hobby = (rawHobby && rawHobby.toLowerCase() !== 'any') ? rawHobby : 'Không có';

    return { universe, country, gender, ethnicity, era, religion, skinTone, hobby };
  }

  formatDefaultRecipeNote(filters, profileModel = null) {
    const l = this._resolveRecipeFilterLabels(filters, profileModel);
    return `Công thức quay: Vũ trụ: ${l.universe} | Quốc gia: ${l.country} | Giới tính: ${l.gender} | Dân tộc: ${l.ethnicity} | Giai đoạn: ${l.era} | Tôn giáo: ${l.religion} | Màu da: ${l.skinTone} | Sở thích: ${l.hobby}\nMẹo thêm: `;
  }

  _formatRecipeFilterSummary(filters, isVi, profileModel = null) {
    const l = this._resolveRecipeFilterLabels(filters, profileModel);
    if (isVi) {
      return `Vũ trụ: ${l.universe} · Quốc gia: ${l.country} · Giới tính: ${l.gender} · Dân tộc: ${l.ethnicity} · Giai đoạn: ${l.era} · Tôn giáo: ${l.religion} · Màu da: ${l.skinTone} · Sở thích: ${l.hobby}`;
    }
    return `Universe: ${l.universe} · Country: ${l.country} · Gender: ${l.gender} · Ethnicity: ${l.ethnicity} · Era: ${l.era} · Religion: ${l.religion} · Skin: ${l.skinTone} · Hobby: ${l.hobby}`;
  }

  buildRecipeNoteSection({ entry = null, card = null, cardId = null, recipeNote = '', recipeFilters = {}, profileModel = null, initiallyOpen = false } = {}) {
    const isVi = !profileModel || profileModel.lang === 'vi';
    const wrap = document.createElement('div');
    wrap.className = 'recipe-note-section';
    wrap.style.cssText = 'margin-top:12px;border-top:1px solid rgba(255,255,255,0.12);padding-top:10px;';

    const effectiveFilters = (recipeFilters && Object.keys(recipeFilters).length)
      ? recipeFilters
      : (entry && entry.recipe_filters) || (card && card.recipe_filters) || {};

    const existingRaw = (recipeNote !== undefined && recipeNote !== null && String(recipeNote).trim() !== '')
      ? String(recipeNote)
      : (entry && typeof entry.recipe_note === 'string' && entry.recipe_note.trim() !== '')
        ? entry.recipe_note
        : (card && typeof card.recipe_note === 'string' && card.recipe_note.trim() !== '')
          ? card.recipe_note
          : '';

    const getDefaultFormula = () => this.formatDefaultRecipeNote(effectiveFilters, profileModel);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn ghost recipe-note-toggle';
    toggleBtn.textContent = '📝 Ghi chú công thức';

    const panel = document.createElement('div');
    panel.className = 'recipe-note-panel';
    panel.hidden = !initiallyOpen;
    panel.style.cssText = 'margin-top:8px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.55);border:1px solid rgba(255,255,255,0.12);';

    const summary = document.createElement('div');
    summary.className = 'recipe-note-summary muted';
    summary.style.cssText = 'font-size:12px;margin-bottom:8px;line-height:1.45;';
    summary.textContent = this._formatRecipeFilterSummary(effectiveFilters, isVi, profileModel);

    const textarea = document.createElement('textarea');
    textarea.className = 'recipe-note-input';
    textarea.rows = 4;
    textarea.placeholder = isVi
      ? 'Ghi chú mẹo / công thức cá nhân của bạn cho lá bài này...'
      : 'Write your personal recipe note / tips for this card...';
    textarea.value = existingRaw || getDefaultFormula();
    textarea.style.cssText = 'width:100%;box-sizing:border-box;border-radius:8px;padding:8px 10px;border:1px solid rgba(255,255,255,0.18);background:rgba(0,0,0,0.35);color:inherit;font:inherit;resize:vertical;';

    const saveRow = document.createElement('div');
    saveRow.className = 'recipe-note-actions';
    saveRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn recipe-note-save';
    saveBtn.textContent = '💾 Lưu ghi chú';

    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'btn ghost recipe-note-restore';
    restoreBtn.textContent = '↺ Khôi phục công thức gốc';

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'btn ghost sm recipe-note-retry';
    retryBtn.textContent = isVi ? '🔄 Thử đồng bộ lại' : '🔄 Retry sync';
    retryBtn.hidden = true;

    const status = document.createElement('span');
    status.className = 'recipe-note-status muted';
    status.style.cssText = 'font-size:12px;';

    const performSave = async () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true;
      retryBtn.hidden = true;
      status.textContent = isVi ? 'Đang lưu...' : 'Saving...';

      let ok = false;
      let localSaved = false;
      let errMsg = '';
      try {
        const nextNote = String(textarea.value ?? '');
        const targetId = cardId || (entry && (entry.card_id || entry.id)) || (card && (card.card_id || card.id)) || null;
        const userId = profileModel && typeof profileModel.getUserId === 'function' ? profileModel.getUserId() : '';

        if (!userId) {
          errMsg = isVi ? 'Thiếu User ID.' : 'Missing User ID.';
        }

        if (entry && typeof entry === 'object') {
          entry.recipe_note = nextNote;
          entry.recipe_filters = { ...effectiveFilters };
          localSaved = true;
        }
        if (card && typeof card === 'object') {
          card.recipe_note = nextNote;
          card.recipe_filters = { ...effectiveFilters };
          localSaved = true;
        }

        const inv = (this && this.inventoryModel) || (typeof window !== 'undefined' && window.__APP__ && window.__APP__.inventoryModel);
        if (inv && typeof inv.updateCardRecipeNote === 'function') {
          const res = await inv.updateCardRecipeNote(targetId, nextNote, effectiveFilters, card);
          if (res && res.success) {
            ok = true;
            localSaved = true;
          } else {
            ok = false;
            localSaved = Boolean((res && res.localSaved) || localSaved);
            errMsg = (res && (res.error || (res.status ? `HTTP ${res.status}` : ''))) || '';
          }
        } else if (typeof fetch !== 'undefined' && targetId && userId) {
          const resp = await fetch('/api/update-card-note', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId,
              cardId: String(targetId),
              recipe_note: nextNote,
              recipe_filters: effectiveFilters
            })
          });
          ok = resp.ok;
          if (!ok) errMsg = `HTTP ${resp.status}`;
        } else if (!targetId) {
          ok = localSaved;
        }
      } catch (err) {
        console.warn('[CardView] save recipe note failed:', err);
        ok = false;
        errMsg = err && err.message ? err.message : 'Network error';
      } finally {
        saveBtn.disabled = false;
      }

      if (ok) {
        status.textContent = isVi ? '✅ Đã lưu ghi chú!' : '✅ Note saved!';
        status.style.color = '#34d399';
        retryBtn.hidden = true;
        if (typeof this.toast === 'function') {
          this.toast('💾 Đã lưu ghi chú công thức!');
        }
      } else {
        status.textContent = isVi
          ? `⚠️ Lưu trên máy, chưa đồng bộ server${errMsg ? ` (${errMsg})` : ''}.`
          : `⚠️ Saved locally, sync failed${errMsg ? ` (${errMsg})` : ''}.`;
        status.style.color = '#fbbf24';
        retryBtn.hidden = false;
        if (typeof this.toast === 'function') {
          this.toast('⚠️ Đã lưu ghi chú trên máy (lỗi đồng bộ).');
        }
      }
    };

    saveBtn.onclick = performSave;
    retryBtn.onclick = performSave;

    restoreBtn.onclick = () => {
      textarea.value = getDefaultFormula();
      status.textContent = isVi
        ? '↺ Đã khôi phục công thức gốc (chưa lưu).'
        : '↺ Original formula restored (unsaved).';
      status.style.color = '#38bdf8';
      retryBtn.hidden = true;
      textarea.focus();
    };

    toggleBtn.onclick = () => {
      try {
        panel.hidden = !panel.hidden;
        if (!panel.hidden && !String(textarea.value || '').trim()) {
          textarea.value = getDefaultFormula();
        }
      } catch (_) {}
    };

    saveRow.append(saveBtn, restoreBtn, retryBtn, status);
    panel.append(summary, textarea, saveRow);
    wrap.append(toggleBtn, panel);
    return wrap;
  }

  hideResultCard() {
    this._stopCustomAudio();
    this.resultSection.hidden = true;
  }

  renderDossierBadge(dossier, tier, t, profileModel, card) {
    const wrap = document.createElement('div');
    wrap.className = `cartoon-dossier-badge t-${tier || 'common'}`;

    const head = document.createElement('div');
    head.className = 'dossier-head';

    const pill = document.createElement('span');
    pill.className = 'dossier-pill';
    pill.innerHTML = `<span class="dossier-icon">📋</span> ${t ? t('dossierTitle') : 'WIKI HISTORICAL DOSSIER'}`;

    const stamp = document.createElement('span');
    stamp.className = 'dossier-stamp';
    const rawStamp = t ? t('r_' + (tier || 'common')) : (tier || 'common');
    stamp.textContent = (tier === 'myth' || (card && (card.isLimitCard || card.isSecretRecipe)))
      ? '★ LIMIT / MYTHIC'
      : (rawStamp && rawStamp !== 'r_' + tier ? rawStamp : String(tier || 'common').toUpperCase());

    head.append(pill, stamp);

    // Target's era relative to the selected filter
    const isVi = !profileModel || profileModel.lang === 'vi';
    let minYear = 1900;
    if (profileModel && typeof profileModel.getBirthYear === 'function') {
      minYear = profileModel.getBirthYear();
    } else if (dossier && dossier.selectedMinYear != null) {
      minYear = Number(dossier.selectedMinYear);
    } else if (card && (card.selectedMinYear != null || card.eraYear != null || card.year != null)) {
      minYear = Number(card.selectedMinYear ?? card.eraYear ?? card.year);
    } else if (typeof window !== 'undefined' && window.__APP__?.userProfileModel?.getBirthYear) {
      minYear = window.__APP__.userProfileModel.getBirthYear();
    }

    const eraText = (isVi
      ? (minYear <= 500 ? 'Thuộc giai đoạn: Toàn bộ Lịch sử (Cổ đại đến Nay)' : `Thuộc giai đoạn: ${minYear} – Nay`)
      : (minYear <= 500 ? 'Era Filter: All History (Ancient to Present)' : `Era Filter: ${minYear} – Present`));

    // Dedicated Era Badge line directly under the header
    const subhead = document.createElement('div');
    subhead.className = 'dossier-subhead';

    const eraBadge = document.createElement('span');
    eraBadge.className = 'dossier-era-badge';
    eraBadge.textContent = eraText;

    subhead.append(eraBadge);

    // Concise 1-paragraph bio header (full-width, no redundant mini-portrait)
    const bioHeader = document.createElement('div');
    bioHeader.className = 'dossier-bio-header';

    const bioTextBox = document.createElement('div');
    bioTextBox.className = 'dossier-bio-text';

    const bioP = document.createElement('p');
    let bioText = '';
    if (card) {
      bioText = (isVi && card.summaryVi) ? card.summaryVi : (card.summary || card.desc || '');
    }
    bioText = bioText.replace(/\s+/g, ' ').trim();
    if (bioText.length > 280) {
      bioText = bioText.slice(0, 277) + '…';
    }
    bioP.textContent = bioText || (isVi ? 'Hồ sơ nhân vật lịch sử / giả tưởng được trích xuất từ dữ liệu bách khoa toàn thư.' : 'Figure dossier retrieved from encyclopedia archives.');

    // Collapsible "Xem thêm ▾" / "Thu gọn ▴" toggle for long bios (>140 chars).
    const FULL = bioText;
    const COLLAPSED_LEN = 140;
    if (FULL.length > COLLAPSED_LEN) {
      const collapsed = FULL.slice(0, COLLAPSED_LEN).trimEnd();
      const moreLabel = isVi ? 'Xem thêm ▾' : 'Read more ▾';
      const lessLabel  = isVi ? 'Thu gọn ▴'  : 'Show less ▴';
      bioP.textContent = collapsed;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'dossier-bio-toggle';
      toggle.textContent = moreLabel;
      toggle.addEventListener('click', () => {
        const expanded = bioP.textContent !== FULL;
        bioP.textContent = expanded ? FULL : collapsed;
        toggle.textContent = expanded ? lessLabel : moreLabel;
        bioTextBox.classList.toggle('expanded', expanded);
      });
      bioTextBox.append(toggle);
    }

    bioTextBox.append(bioP);

    bioHeader.append(bioTextBox);

    const list = document.createElement('div');
    list.className = 'dossier-grid';

    // VS Role display fitting neatly on a new flex line
    const roleVal = dossier.userRole
      ? `<div class="dossier-role-wrap"><span class="dossier-role-target">🎯 ${dossier.targetRole}</span> <span class="dossier-role-vs">vs</span> <span class="dossier-role-user">🧑 ${dossier.userRole}</span></div>`
      : `<div class="dossier-role-wrap"><span class="dossier-role-target">🎯 ${dossier.targetRole}</span></div>`;

    // Extract base lifespan (e.g., "2002 – nay (24 tuổi)")
    const rawLifespan = String(dossier.lifespan || '');
    const baseLifespan = rawLifespan.split(' · ')[0].replace(/\s*\|\s*.*$/, '').trim();

    // Format era display text (e.g., "Từ 2002 đến Nay")
    const eraFilterLabel = isVi
      ? (minYear <= 500 ? 'Toàn bộ Lịch sử (Cổ đại đến Nay)' : `Từ ${minYear} đến Nay`)
      : (minYear <= 500 ? 'All History (Ancient to Present)' : `From ${minYear} to Present`);

    // Combine "GIAI ĐOẠN / NĂM SỐNG" and "THUỘC GIAI ĐOẠN" into ONE clean single row
    const combinedLifespanEra = baseLifespan
      ? `${baseLifespan} | ${eraFilterLabel}`
      : eraFilterLabel;

    const lifespanEraLabel = isVi ? 'Năm sống / Giai đoạn' : 'Lifespan / Era';

    const items = [
      { ico: '👤', label: t ? t('dossierName') : 'Full Name', val: dossier.fullName },
      { ico: '🎭', label: t ? t('dossierTargetRole') : 'Target Role', val: roleVal, isHtml: true, isRole: true },
      { ico: '⏳', label: lifespanEraLabel, val: combinedLifespanEra },
      { ico: '🌍', label: t ? t('dossierOrigin') : 'Origin & Ethnicity', val: dossier.originAndEthnicity || dossier.origin },
      { ico: '☯️', label: t ? t('dossierReligion') : 'Religion / Beliefs', val: dossier.religion },
      { ico: '📜', label: t ? t('dossierFame') : 'Claim to Fame', val: dossier.claimToFame, isFame: true }
    ];

    items.forEach(it => {
      const row = document.createElement('div');
      row.className = 'dossier-row dossier-item' + (it.isFame ? ' dossier-fame' : '') + (it.isRole ? ' dossier-role' : '');

      const icoSpan = document.createElement('span');
      icoSpan.className = 'dossier-row-ico';
      icoSpan.textContent = it.ico;

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'dossier-row-body dossier-text';

      const labelSpan = document.createElement('span');
      labelSpan.className = 'dossier-row-label';
      labelSpan.textContent = it.label + ':';

      const valStrong = document.createElement('strong');
      valStrong.className = 'dossier-row-val dossier-value';
      if (it.isHtml) {
        valStrong.innerHTML = it.val;
      } else {
        valStrong.textContent = it.val;
        // Collapsible "Xem thêm ▾" / "Thu gọn ▴" for long notable-event text.
        const fullText = it.val || '';
        if (it.isFame && fullText.length > 140) {
          const collapsed = fullText.slice(0, 140).trimEnd();
          const moreLabel = isVi ? 'Xem thêm ▾' : 'Read more ▾';
          const lessLabel  = isVi ? 'Thu gọn ▴'  : 'Show less ▴';
          valStrong.textContent = collapsed;
          const toggle = document.createElement('button');
          toggle.type = 'button';
          toggle.className = 'dossier-bio-toggle';
          toggle.textContent = moreLabel;
          toggle.addEventListener('click', () => {
            const expanded = valStrong.textContent !== fullText;
            valStrong.textContent = expanded ? fullText : collapsed;
            toggle.textContent = expanded ? lessLabel : moreLabel;
          });
          valStrong.append(toggle);
        }
      }

      bodyDiv.append(labelSpan, valStrong);
      row.append(icoSpan, bodyDiv);
      list.append(row);
    });

    wrap.append(head, subhead, bioHeader, list);
    return wrap;
  }

  toast(msg) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), 3200);
  }

  // ==========================================================================
  // Confetti Particle Physics
  // ==========================================================================
  confetti(n = 140, cols = ['#00f3ff', '#ff007f', '#ffd700', '#fff']) {
    const cv = this.cf.cv;
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    this.cf.g = cv.getContext('2d');

    const pick = arr => arr[Math.floor(Math.random() * arr.length)];
    for (let i = 0; i < n; i++) {
      this.cf.ps.push({
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 200,
        y: window.innerHeight * 0.55,
        vx: (Math.random() - 0.5) * 16,
        vy: -Math.random() * 17 - 4,
        s: Math.random() * 8 + 4,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.4,
        c: pick(cols),
        l: 100 + Math.random() * 60
      });
    }

    if (!this.cf.run) {
      this.cf.run = true;
      requestAnimationFrame(() => this._confettiStep());
    }
  }

  _confettiStep() {
    const g = this.cf.g;
    g.clearRect(0, 0, window.innerWidth, window.innerHeight);
    this.cf.ps = this.cf.ps.filter(p => p.l > 0 && p.y < window.innerHeight + 20);

    this.cf.ps.forEach(p => {
      p.vy += 0.45;
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.992;
      p.r += p.vr;
      p.l--;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.r);
      g.globalAlpha = Math.min(1, p.l / 30);
      g.fillStyle = p.c;
      g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6);
      g.restore();
    });

    if (this.cf.ps.length) {
      requestAnimationFrame(() => this._confettiStep());
    } else {
      this.cf.run = false;
      g.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  // ==========================================================================
  // Canvas Export (Vintage Newspaper & Holographic Fate Card)
  // ==========================================================================
  async loadImage(url) {
    if (!url) return null;
    if (this.imgCache.has(url)) return this.imgCache.get(url);

    const promise = new Promise(resolve => {
      const im = new Image();
      im.crossOrigin = 'anonymous';
      const to = setTimeout(() => resolve(null), 7000);
      im.onload = () => {
        clearTimeout(to);
        resolve(im);
      };
      im.onerror = () => {
        clearTimeout(to);
        resolve(null);
      };
      im.src = url;
    });

    this.imgCache.set(url, promise);
    return promise;
  }

  // Shared client-side image rescue. Whenever an <img> renders with no
  // card.img OR fires onerror, fetch the Wikipedia REST Summary API right in
  // the browser, update card.img in memory AND swap imgEl.src dynamically in
  // place — replacing the monogram placeholder with the real portrait.
  // referrerPolicy="no-referrer" is forced; crossOrigin is NEVER added to DOM
  // <img> tags (Wikimedia/Fandom images lack CORS headers).
  async rescueImage(imgElement, card) {
    if (!imgElement || !card) return;
    const title = card.title || card.name;
    if (!title) return;

    const candidates = [
      title,
      card.enTitle,
      card.wikiTitle,
      String(title).replace(/\s*\(.*\)$/, '').trim()
    ].filter(Boolean);

    const rescue = async (domain, cand) => {
      const u = `https://${domain}/api/rest_v1/page/summary/` + encodeURIComponent(cand);
      try {
        const j = await fetch(u);
        if (!j.ok) return null;
        const data = await j.json();
        if (!data || data.type === 'disambiguation' || data.type === 'redirect') return null;
        return (data.thumbnail && data.thumbnail.source)
          || (data.originalimage && data.originalimage.source)
          || null;
      } catch (_) { return null; }
    };

    const domains = [];
    try { const u = new URL(card.url); if (u.hostname) domains.push(u.hostname); } catch (_) {}
    try { const u = new URL(card.urlVi); if (u.hostname && !domains.includes(u.hostname)) domains.push(u.hostname); } catch (_) {}
    if (!domains.includes('en.wikipedia.org')) domains.push('en.wikipedia.org');

    for (const d of domains) {
      for (const cand of candidates) {
        const src = await rescue(d, cand);
        if (src) {
          card.img = src;
          imgElement.referrerPolicy = 'no-referrer';
          imgElement.removeAttribute('crossOrigin');
          imgElement.src = src;
          return;
        }
      }
    }
  }

  // Render a card's portrait into a container div. If card.img is missing or
  // the image fails, attempts an in-place REST rescue before falling back to
  // the character's initials.
  renderCardImage(container, card) {
    if (!container || !card) return;
    container.replaceChildren();
    const imgSrc = (card.customImage && this._isSafeCustomImgUrl(card.customImage))
      ? card.customImage
      : card.img;

    const placeImg = (src) => {
      const imTag = document.createElement('img');
      imTag.src = src;
      imTag.alt = card.name || '';
      imTag.referrerPolicy = 'no-referrer';
      imTag.style.width = '100%';
      imTag.style.height = '100%';
      imTag.style.objectFit = 'cover';
      imTag.style.borderRadius = 'inherit';
      imTag.onerror = async () => {
        if (!card.isSecretRecipe && !card.isLimitCard) {
          await this.rescueImage(imTag, card);
          if (imTag.complete && imTag.naturalWidth > 0) return;
        }
        imTag.remove();
        container.textContent = this.initials(card.name || 'L');
      };
      container.append(imTag);
    };

    if (imgSrc) {
      placeImg(imgSrc);
      return;
    }

    // No image yet — try a live REST rescue before the initials fallback.
    (async () => {
      const imTag = document.createElement('img');
      imTag.alt = card.name || '';
      imTag.referrerPolicy = 'no-referrer';
      imTag.style.width = '100%';
      imTag.style.height = '100%';
      imTag.style.objectFit = 'cover';
      imTag.style.borderRadius = 'inherit';
      await this.rescueImage(imTag, card);
      if (imTag.src) {
        imTag.onerror = async () => {
          await this.rescueImage(imTag, card);
          if (imTag.complete && imTag.naturalWidth > 0) return;
          imTag.remove();
          container.textContent = this.initials(card.name);
        };
        container.append(imTag);
      } else {
        container.textContent = this.initials(card.name);
      }
    })();
  }

  wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
    const words = String(text).split(/\s+/);
    let line = '';
    const lines = [];

    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);

    if (maxLines && lines.length > maxLines) {
      lines.length = maxLines;
      let last = lines[maxLines - 1];
      while (ctx.measureText(last + '…').width > maxW && last.length > 1) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = last.replace(/[\s,.;:]+$/, '') + '…';
    }

    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
    return y + lines.length * lineH;
  }

  roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  drawCover(ctx, img, x, y, w, h, focusY = 0.2) {
    const s = Math.max(w / img.width, h / img.height);
    const sw = w / s;
    const sh = h / s;
    const sx = Math.max(0, (img.width - sw) / 2);
    const maxSy = Math.max(0, img.height - sh);
    const sy = Math.min(maxSy, Math.max(0, maxSy * focusY));
    ctx.drawImage(img, sx, sy, sw, Math.min(sh, img.height), x, y, w, h);
  }

  _formatSafeLifespan(card, t, isVi) {
    if (!card || card.birth == null || card.birth === 'null' || card.birth === '') {
      return isVi ? 'Thời đại: Bí ẩn' : 'Era: Mystery';
    }
    const death = card.death && card.death !== 'null' ? card.death : t('present');
    return `${card.birth} – ${death}`;
  }

  _getCardSerial(card) {
    const raw = String((card && (card.id || card.name)) || 'WAY');
    let h = 0;
    for (let i = 0; i < raw.length; i++) {
      h = (h * 31 + raw.charCodeAt(i)) % 999;
    }
    const num = String((h || 1)).padStart(3, '0');
    return `#WAY-${num}`;
  }

  _getStylizedRarity(card) {
    const tier = String((card && card.tier) || 'common').toLowerCase();
    const isLimit = Boolean(card && (card.isLimitCard || card.isSecretRecipe || tier === 'myth' || String(card.rarity || '').toUpperCase() === 'MYTHIC'));
    if (isLimit) return '★ MYTHIC ★';
    if (tier === 'rare') return '★ RARE ★';
    if (tier === 'mid') return '★ CLASSIFIED ★';
    return '★ COMMON ★';
  }

  _drawPill(ctx, text, x, y, h, opts = {}) {
    ctx.save();
    ctx.font = opts.font || '600 18px "Be Vietnam Pro", sans-serif';
    const padX = opts.padX ?? 16;
    const w = ctx.measureText(text).width + padX * 2;
    ctx.fillStyle = opts.bg || 'rgba(255, 215, 0, 0.14)';
    ctx.strokeStyle = opts.border || 'rgba(212, 175, 55, 0.65)';
    ctx.lineWidth = opts.lineWidth ?? 1.5;
    this.roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = opts.color || '#f5e6b3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
    ctx.restore();
    return w;
  }

  drawAvatar(ctx, name, x, y, w, h) {
    const hu = this.hueOf(name || 'WAY');
    const gr = ctx.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, `hsl(${hu}, 55%, 36%)`);
    gr.addColorStop(1, `hsl(${(hu + 45) % 360}, 55%, 18%)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.min(w, h) * 0.3}px "Playfair Display", "Be Vietnam Pro", Georgia, serif`;
    ctx.fillText(this.initials(name || 'WAY'), x + w / 2, y + h / 2);
  }

  drawPaper(cv, entry, story, card, img, lang, profileModel, logoImg = null) {
    const t = k => profileModel.t(k);
    const isVi = lang === 'vi';
    const Wd = 1080;
    const H = 1520;
    cv.width = Wd;
    cv.height = H;
    const g = cv.getContext('2d');
    g.textBaseline = 'alphabetic';

    // Warm antique parchment background
    g.fillStyle = '#f4ebd4';
    g.fillRect(0, 0, Wd, H);
    const gr = g.createRadialGradient(Wd / 2, H / 2, H * 0.25, Wd / 2, H / 2, H * 0.78);
    gr.addColorStop(0, 'rgba(255, 250, 232, 0.15)');
    gr.addColorStop(1, 'rgba(130, 92, 42, 0.28)');
    g.fillStyle = gr;
    g.fillRect(0, 0, Wd, H);

    // Subtle paper grain
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = `rgba(90,60,20,${Math.random() * 0.045})`;
      g.fillRect(Math.random() * Wd, Math.random() * H, Math.random() * 2 + 0.5, Math.random() * 2 + 0.5);
    }

    const ink = '#1f1810';
    const mutedInk = '#5a4a36';
    const goldInk = '#8b6914';
    const margin = 64;
    g.fillStyle = ink;
    g.strokeStyle = ink;

    // Generous double editorial frame
    g.lineWidth = 5;
    g.strokeRect(32, 32, Wd - 64, H - 64);
    g.lineWidth = 1.5;
    g.strokeRect(46, 46, Wd - 92, H - 92);

    // Masthead
    g.textAlign = 'center';
    g.font = '800 58px "Playfair Display", "Merriweather", "Be Vietnam Pro", Georgia, serif';
    g.fillText(isVi ? 'BÁO THỜI KHÔNG — WAY' : 'THE TEMPORAL TIMES — WAY', Wd / 2, 128);

    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(margin, 150);
    g.lineTo(Wd - margin, 150);
    g.stroke();
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(margin, 158);
    g.lineTo(Wd - margin, 158);
    g.stroke();

    // Dateline
    g.fillStyle = mutedInk;
    g.font = '500 20px "Be Vietnam Pro", "Merriweather", serif';
    const dateStr = new Date().toLocaleDateString(isVi ? 'vi-VN' : 'en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
    g.fillText(`${dateStr}  ·  ${t('paperPrice')}  ·  ${this._getCardSerial(card)}`, Wd / 2, 192);

    g.strokeStyle = ink;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(margin, 212);
    g.lineTo(Wd - margin, 212);
    g.stroke();

    // Headline with generous Vietnamese line-height
    g.fillStyle = ink;
    g.font = '800 42px "Playfair Display", "Be Vietnam Pro", Georgia, serif';
    const hy = this.wrapText(g, String(story.headline || card.name).toUpperCase(), Wd / 2, 272, Wd - margin * 2 - 20, 56, 3);

    g.lineWidth = 2.5;
    const ruleY = Math.max(hy + 6, 360);
    g.beginPath();
    g.moveTo(margin, ruleY);
    g.lineTo(Wd - margin, ruleY);
    g.stroke();

    // Centered portrait (3:4 ratio, face-safe crop)
    const pw = 360;
    const ph = 460;
    const px = (Wd - pw) / 2;
    const py = ruleY + 34;

    const tmp = document.createElement('canvas');
    tmp.width = pw;
    tmp.height = ph;
    const tg = tmp.getContext('2d');
    if (img) this.drawCover(tg, img, 0, 0, pw, ph, 0.18);
    else this.drawAvatar(tg, card.name, 0, 0, pw, ph);

    // Gentle warm sepia wash
    try {
      const d = tg.getImageData(0, 0, pw, ph);
      const pxData = d.data;
      for (let i = 0; i < pxData.length; i += 4) {
        const lum = 0.3 * pxData[i] + 0.59 * pxData[i + 1] + 0.11 * pxData[i + 2];
        pxData[i] = Math.min(255, pxData[i] * 0.55 + lum * 0.45 + 10);
        pxData[i + 1] = Math.min(255, pxData[i + 1] * 0.55 + lum * 0.42 + 4);
        pxData[i + 2] = Math.min(255, pxData[i + 2] * 0.55 + lum * 0.34);
      }
      tg.putImageData(d, 0, 0);
    } catch (_) {}

    g.drawImage(tmp, px, py);
    g.lineWidth = 3;
    g.strokeStyle = ink;
    g.strokeRect(px, py, pw, ph);

    // Portrait caption
    g.fillStyle = mutedInk;
    g.font = 'italic 21px "Merriweather", "Be Vietnam Pro", serif';
    const lifespanText = this._formatSafeLifespan(card, t, isVi);
    g.fillText(`${card.name}  ·  ${lifespanText}`, Wd / 2, py + ph + 34);

    // Single spacious editorial column for crisp Vietnamese readability
    const textTop = py + ph + 78;
    const colW = Wd - margin * 2 - 20;
    g.textAlign = 'left';
    g.fillStyle = ink;

    g.font = '700 22px "Playfair Display", "Be Vietnam Pro", serif';
    g.fillText(isVi ? 'I. DIỄN BIẾN CHÍNH' : 'I. THE CHRONICLE', margin + 10, textTop);

    g.font = '400 22px "Be Vietnam Pro", "Merriweather", sans-serif';
    const afterCh1 = this.wrapText(g, story.ch1 || '', margin + 10, textTop + 36, colW, 34, 5);

    const ch3Top = afterCh1 + 26;
    g.font = '700 22px "Playfair Display", "Be Vietnam Pro", serif';
    g.fillText(isVi ? 'II. BƯỚC NGOẶT LỊCH SỬ' : 'II. THE REVELATION', margin + 10, ch3Top);

    g.font = '400 22px "Be Vietnam Pro", "Merriweather", sans-serif';
    this.wrapText(g, story.ch3 || story.ch2 || '', margin + 10, ch3Top + 36, colW, 34, 4);

    // Cursed item cutout strip
    const boxY = H - 220;
    g.strokeStyle = goldInk;
    g.setLineDash([8, 6]);
    g.lineWidth = 2;
    g.strokeRect(margin, boxY, Wd - margin * 2, 86);
    g.setLineDash([]);

    g.textAlign = 'center';
    g.fillStyle = ink;
    g.font = '700 21px "Be Vietnam Pro", "Merriweather", sans-serif';
    this.wrapText(g, `🏺 ${t('paperCursed')}: ${story.itemName || '—'}`, Wd / 2, boxY + 34, Wd - margin * 2 - 40, 28, 1);
    g.fillStyle = mutedInk;
    g.font = '400 19px "Be Vietnam Pro", "Merriweather", sans-serif';
    this.wrapText(g, story.itemDesc || '', Wd / 2, boxY + 66, Wd - margin * 2 - 40, 26, 1);

    // Bottom WAY Seal
    const sealY = H - 86;
    if (logoImg) {
      g.save();
      this.roundRect(g, margin, sealY - 24, 42, 42, 8);
      g.clip();
      this.drawCover(g, logoImg, margin, sealY - 24, 42, 42, 0.5);
      g.restore();
    }
    g.fillStyle = goldInk;
    g.textAlign = 'center';
    g.font = '700 18px "Playfair Display", "Be Vietnam Pro", serif';
    g.fillText('WHO ARE YOU · WAY — THE FATE GACHA GAME', Wd / 2, sealY + 4);
  }

  drawHolo(cv, entry, story, card, img, lang, profileModel, logoImg = null) {
    const t = k => profileModel.t(k);
    const isVi = lang === 'vi';
    const Wd = 800;
    const H = 1120;
    cv.width = Wd;
    cv.height = H;
    const g = cv.getContext('2d');
    g.textBaseline = 'alphabetic';

    const tier = String(card.tier || 'common').toLowerCase();
    const isLimit = Boolean(card.isLimitCard || card.isSecretRecipe || tier === 'myth');
    const gold = '#d4af37';
    const goldLight = '#f6df8b';
    const accentCols = isLimit
      ? ['#ff4da6', '#ffd700']
      : tier === 'rare'
        ? ['#f6df8b', '#e67e22']
        : tier === 'mid'
          ? ['#d8a1ff', '#8b5cf6']
          : ['#93c5fd', '#d4af37'];

    // Luxury dark Tarot / Pokémon collector background
    const bg = g.createLinearGradient(0, 0, Wd, H);
    bg.addColorStop(0, '#171422');
    bg.addColorStop(0.5, '#0e0c18');
    bg.addColorStop(1, '#181320');
    g.fillStyle = bg;
    this.roundRect(g, 0, 0, Wd, H, 34);
    g.fill();

    // Subtle radial aura behind portrait
    const aura = g.createRadialGradient(Wd / 2, 390, 40, Wd / 2, 390, 380);
    aura.addColorStop(0, isLimit ? 'rgba(255, 77, 166, 0.22)' : 'rgba(212, 175, 55, 0.16)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = aura;
    g.fillRect(0, 0, Wd, H);

    // Ornate thin 2px gold border + inner hairline
    g.lineWidth = 2.5;
    g.strokeStyle = gold;
    this.roundRect(g, 18, 18, Wd - 36, H - 36, 26);
    g.stroke();

    g.lineWidth = 1;
    g.strokeStyle = 'rgba(212, 175, 55, 0.38)';
    this.roundRect(g, 30, 30, Wd - 60, H - 60, 20);
    g.stroke();

    // Corner filigree accents
    const drawCorner = (cx, cy, dx, dy) => {
      g.save();
      g.strokeStyle = goldLight;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(cx, cy + dy * 26);
      g.lineTo(cx, cy);
      g.lineTo(cx + dx * 26, cy);
      g.stroke();
      g.fillStyle = goldLight;
      g.beginPath();
      g.arc(cx + dx * 8, cy + dy * 8, 3, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    drawCorner(36, 36, 1, 1);
    drawCorner(Wd - 36, 36, -1, 1);
    drawCorner(36, H - 36, 1, -1);
    drawCorner(Wd - 36, H - 36, -1, -1);

    // Top row: Rarity pill + Serial number
    const rarityLabel = this._getStylizedRarity(card);
    this._drawPill(g, rarityLabel, 56, 54, 38, {
      font: '700 17px "Be Vietnam Pro", sans-serif',
      bg: isLimit ? 'rgba(255, 77, 166, 0.22)' : 'rgba(212, 175, 55, 0.16)',
      border: accentCols[0],
      color: goldLight
    });

    g.textAlign = 'right';
    g.fillStyle = 'rgba(246, 223, 139, 0.85)';
    g.font = '700 18px "Be Vietnam Pro", monospace';
    g.fillText(this._getCardSerial(card), Wd - 56, 79);

    // Card title in Playfair Display
    g.textAlign = 'center';
    g.fillStyle = '#fff9e6';
    g.font = '800 42px "Playfair Display", "Be Vietnam Pro", Georgia, serif';
    this.wrapText(g, card.name || 'Unknown', Wd / 2, 144, Wd - 120, 48, 1);

    // Center Portrait (strict 3:4 aspect ratio, face-safe center 20%)
    const pw = 390;
    const ph = 520;
    const px = (Wd - pw) / 2;
    const py = 172;

    g.save();
    this.roundRect(g, px, py, pw, ph, 20);
    g.clip();
    if (img) this.drawCover(g, img, px, py, pw, ph, 0.2);
    else this.drawAvatar(g, card.name, px, py, pw, ph);
    g.restore();

    g.lineWidth = 2.5;
    const frameGrad = g.createLinearGradient(px, py, px + pw, py + ph);
    frameGrad.addColorStop(0, accentCols[0]);
    frameGrad.addColorStop(1, accentCols[1]);
    g.strokeStyle = frameGrad;
    this.roundRect(g, px, py, pw, ph, 20);
    g.stroke();

    // Clean attribute pills (2 neat centered rows)
    const countryLabel = card.countryId && card.countryId !== 'any'
      ? profileModel.getCountryLabel(card.countryId, lang)
      : (isVi ? 'Bí ẩn' : 'Unknown');
    const eraLabel = this._formatSafeLifespan(card, t, isVi);
    const univLabel = card.universe === 'fictional'
      ? (isVi ? 'Giả tưởng' : 'Fictional')
      : card.universe === 'multiverse'
        ? (isVi ? 'Đa vũ trụ' : 'Multiverse')
        : (isVi ? 'Lịch sử' : 'Historical');
    const genderRaw = String(card.gender || '').toLowerCase();
    const genderLabel = genderRaw === 'female' ? (isVi ? 'Nữ' : 'Female') : genderRaw === 'male' ? (isVi ? 'Nam' : 'Male') : (isVi ? 'Đa dạng' : 'Other');
    const scoreText = `${isVi ? 'Khớp' : 'Match'} ${card.score ?? 100}%`;
    const fameRank = card.score >= 85 ? 'S-RANK' : card.score >= 65 ? 'A-RANK' : 'B-RANK';

    const drawCenteredPillRow = (labels, rowY) => {
      g.font = '600 17px "Be Vietnam Pro", sans-serif';
      const gap = 12;
      const widths = labels.map(txt => g.measureText(txt).width + 30);
      const totalW = widths.reduce((a, b) => a + b, 0) + gap * (labels.length - 1);
      let cx = (Wd - totalW) / 2;
      labels.forEach((txt, idx) => {
        this._drawPill(g, txt, cx, rowY, 34, {
          font: '600 17px "Be Vietnam Pro", sans-serif',
          bg: 'rgba(255, 255, 255, 0.06)',
          border: 'rgba(212, 175, 55, 0.45)',
          color: '#f3ebd0',
          padX: 15
        });
        cx += widths[idx] + gap;
      });
    };

    drawCenteredPillRow([`🌌 ${univLabel}`, `⚧ ${genderLabel}`, `⏳ ${eraLabel}`], 728);
    drawCenteredPillRow([`🌍 ${countryLabel}`, `✨ ${scoreText}`, `🏆 ${fameRank}`], 774);

    // Bottom luxury ribbon: role/title + 1 short tagline/feat
    const ribX = 58;
    const ribY = 842;
    const ribW = Wd - 116;
    const ribH = 152;
    g.fillStyle = 'rgba(212, 175, 55, 0.08)';
    g.strokeStyle = 'rgba(212, 175, 55, 0.45)';
    g.lineWidth = 1.5;
    this.roundRect(g, ribX, ribY, ribW, ribH, 16);
    g.fill();
    g.stroke();

    const roleTitle = card.targetRole || (isLimit ? 'Mythic / Limit Entity' : (isVi ? 'Nhân vật Định Mệnh' : 'Fated Figure'));
    g.textAlign = 'center';
    g.fillStyle = goldLight;
    g.font = '700 22px "Playfair Display", "Be Vietnam Pro", serif';
    this.wrapText(g, roleTitle, Wd / 2, ribY + 42, ribW - 44, 28, 1);

    const featText = card.customIntro || card.desc || (story && story.itemName) || '';
    g.fillStyle = 'rgba(241, 245, 249, 0.88)';
    g.font = '400 19px "Be Vietnam Pro", sans-serif';
    this.wrapText(g, featText, Wd / 2, ribY + 84, ribW - 56, 28, 2);

    // Bottom WAY • WHO ARE YOU watermark (+ tiny iconbody mark if available)
    const wmY = H - 62;
    const wmText = 'WAY  •  WHO ARE YOU';
    g.font = '700 18px "Playfair Display", "Be Vietnam Pro", serif';
    const wmWidth = g.measureText(wmText).width;
    if (logoImg) {
      const iconSz = 30;
      const startX = (Wd - (iconSz + 12 + wmWidth)) / 2;
      g.save();
      this.roundRect(g, startX, wmY - 22, iconSz, iconSz, 6);
      g.clip();
      this.drawCover(g, logoImg, startX, wmY - 22, iconSz, iconSz, 0.5);
      g.restore();
      g.textAlign = 'left';
      g.fillStyle = 'rgba(246, 223, 139, 0.78)';
      g.fillText(wmText, startX + iconSz + 12, wmY);
    } else {
      g.textAlign = 'center';
      g.fillStyle = 'rgba(246, 223, 139, 0.78)';
      g.fillText(wmText, Wd / 2, wmY);
    }
  }

  // ==========================================================================
  // Export Modal Management
  // ==========================================================================
  async _ensureVietnameseFonts() {
    if (typeof document === 'undefined' || !document.fonts) return;
    try {
      await Promise.race([
        Promise.allSettled([
          document.fonts.load('700 48px "Playfair Display"', 'ĐƯƠẬẮỘ Báo Thời Không WAY'),
          document.fonts.load('400 22px "Merriweather"', 'ĐƯƠẬẮỘ Tiếng Việt'),
          document.fonts.load('600 22px "Be Vietnam Pro"', 'ĐƯƠẬẮỘ Tiếng Việt'),
          document.fonts.ready
        ]),
        new Promise(r => setTimeout(r, 2500))
      ]);
    } catch (_) {}
  }

  async renderExport(entry, kind, profileModel) {
    if (!entry) return;
    this.expLoad.hidden = false;
    this.tabPaper.classList.toggle('on', kind === 'paper');
    this.tabHolo.classList.toggle('on', kind === 'holo');

    try {
      await this._ensureVietnameseFonts();
      const L = profileModel.lang;
      const [img, logoImg] = await Promise.all([
        this.loadImage(entry.card.img),
        this.loadImage('assets/icons/iconbody.png')
      ]);
      const story = entry.st[L] || entry.st.en;

      if (kind === 'paper') {
        this.drawPaper(this.expCanvas, entry, story, entry.card, img, L, profileModel, logoImg);
      } else {
        this.drawHolo(this.expCanvas, entry, story, entry.card, img, L, profileModel, logoImg);
      }
    } catch (err) {
      console.error(err);
      this.toast(profileModel.t('expFail'));
    }

    this.expLoad.hidden = true;
  }

  openExportModal(entry, kind, profileModel) {
    this.currentExportEntry = entry;
    this.currentExportKind = kind;
    if (!this.expDlg.open) this.expDlg.showModal();
    this.renderExport(entry, kind, profileModel);
  }

  async trackExportApi(cardId, userId) {
    if (!cardId) return null;
    try {
      const resp = await fetch('/api/track-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId, userId })
      });
      if (!resp.ok) return null;
      return await resp.json();
    } catch (err) {
      console.warn('[CardView] track-export error:', err);
      return null;
    }
  }

  downloadExportCanvas(entry, kind, profileModel, onExportSuccess) {
    const targetEntry = entry || this.currentExportEntry;
    const targetKind = kind || this.currentExportKind || 'paper';
    if (!targetEntry) return;

    try {
      this.expCanvas.toBlob(blob => {
        if (!blob) {
          this.toast(profileModel.t('dlFail'));
          return;
        }
        const a = document.createElement('a');
        const cardName = ((targetEntry.card && targetEntry.card.name) || 'figure').replace(/\W+/g, '-').toLowerCase();
        a.href = URL.createObjectURL(blob);
        a.download = `wiki-gacha-${cardName}-${targetKind}.png`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);

        // Track export immediately after generating / downloading
        const cardId = targetEntry.card_id || targetEntry.id;
        const userId = profileModel && typeof profileModel.getUserId === 'function' ? profileModel.getUserId() : null;

        targetEntry.is_exported = true;
        targetEntry.isExported = true;

        if (profileModel && typeof profileModel.incrementTotalExports === 'function') {
          profileModel.incrementTotalExports(1);
        }
        if (profileModel && typeof profileModel.trackQuestEvent === 'function') {
          profileModel.trackQuestEvent('shop_or_export', 1);
        }
        if (profileModel && typeof profileModel.checkAndUnlockBadges === 'function') {
          profileModel.checkAndUnlockBadges('export');
        }

        this.trackExportApi(cardId, userId).catch(() => {});

        if (typeof onExportSuccess === 'function') {
          onExportSuccess(targetEntry);
        }
      }, 'image/png');
    } catch (e) {
      this.toast(profileModel.t('dlFail'));
    }
  }

  // ==========================================================================
  // Museum of Curiosities (Inventory) Modal & Gem Badge
  // ==========================================================================
  updateInventoryBadge(count) {
    if (this.invCountBadge) {
      this.invCountBadge.textContent = count;
    }
  }

  updateGemsBadge(gems) {
    if (this.gemCountBadge) {
      this.gemCountBadge.textContent = Number(gems) || 0;
    }
  }

  renderInventoryGrid(inventoryModel, profileModel, onOpenDetail) {
    const items = inventoryModel.getItems();
    const stats = inventoryModel.getStats();
    const t = k => profileModel.t(k);
    const L = profileModel.lang;

    this.invStats.textContent = items.length
      ? profileModel.t('invStats', { n: stats.total, r: stats.rare, m: stats.mid, c: stats.common })
      : t('invEmpty');

    this.invClear.hidden = !items.length;

    this.invGrid.replaceChildren(
      ...items.map(e => {
        const cardTier = normalizeTier((e.card && (e.card.tier || e.card.rarity)) || e.rarity);
        const tile = document.createElement('div');
        tile.className = 'tile t-' + cardTier + (['epic', 'legendary', 'myth'].includes(cardTier) ? ' is-hightier-fx' : '');
        tile.onclick = () => onOpenDetail(e);

        const imgBox = document.createElement('div');
        imgBox.className = 'im';
        imgBox.style.background = this.getCardBackground(e.card);
        if (e.card.img) {
          const imTag = document.createElement('img');
          imTag.src = e.card.img;
          imTag.alt = e.card.name || '';
          imTag.referrerPolicy = 'no-referrer';
          imTag.style.width = '100%';
          imTag.style.height = '100%';
          imTag.style.objectFit = 'cover';
          imTag.onerror = async () => {
            await this.rescueImage(imTag, e.card);
            if (imTag.complete && imTag.naturalWidth > 0) return;
            imTag.remove();
            imgBox.textContent = this.initials(e.card.name);
          };
          imgBox.append(imTag);
        } else {
          this.renderCardImage(imgBox, e.card);
        }

        const textBox = document.createElement('div');
        textBox.className = 'tx';

        const bName = document.createElement('b');
        bName.textContent = e.card.name;

        const spItem = document.createElement('span');
        const s = e.st[L] || e.st.en;
        spItem.textContent = '🏺 ' + s.itemName;

        textBox.append(bName, spItem);

        // Render "📤 Đã xuất chia sẻ" badge if is_exported === true
        if (e.is_exported || e.isExported) {
          const exportBadge = document.createElement('div');
          exportBadge.className = 'export-badge';
          exportBadge.textContent = L === 'vi' ? '📤 Đã xuất chia sẻ' : '📤 Shared / Exported';
          textBox.append(exportBadge);
        }

        tile.append(imgBox, textBox);
        return tile;
      })
    );

    this.invList.hidden = false;
    this.invDetail.hidden = true;
  }

  renderInventoryDetail(entry, profileModel, onBack, onExport, onCopy) {
    const s = entry.st[profileModel.lang] || entry.st.en;
    const c = entry.card;
    const t = k => profileModel.t(k);

    this.invList.hidden = true;
    this.invDetail.hidden = false;

    const backBtn = document.createElement('button');
    backBtn.className = 'btn ghost';
    backBtn.type = 'button';
    backBtn.textContent = t('back');
    backBtn.onclick = onBack;

    const h2Headline = document.createElement('h2');
    h2Headline.style.cssText = 'font-family:var(--font-head);margin:12px 0 2px';
    h2Headline.textContent = s.headline;

    const metaDiv = document.createElement('div');
    metaDiv.className = 'muted';
    metaDiv.textContent = `${c.name} · ${c.birth}–${c.death || t('present')} · ${t('r_' + c.tier)} · ${c.score}%`;

    if (entry.is_exported || entry.isExported) {
      const expBadge = document.createElement('span');
      expBadge.className = 'export-badge';
      expBadge.style.cssText = 'margin-left: 8px; vertical-align: middle;';
      expBadge.textContent = profileModel.lang === 'vi' ? '📤 Đã xuất chia sẻ' : '📤 Shared / Exported';
      metaDiv.append(expBadge);
    }

    const chapNodes = [s.ch1, s.ch2, s.ch3].map((chText, i) => {
      const art = document.createElement('div');
      art.className = 'chap';
      const h3 = document.createElement('h3');
      h3.textContent = t('ch' + (i + 1));
      const p = document.createElement('p');
      p.textContent = chText;
      art.append(h3, p);
      return art;
    });

    const itemBox = document.createElement('div');
    itemBox.className = 'itembox';
    const bCursed = document.createElement('b');
    bCursed.textContent = t('cursed') + ': ' + s.itemName;
    const descDiv = document.createElement('div');
    descDiv.className = 'muted';
    descDiv.textContent = s.itemDesc;
    itemBox.append(bCursed, descDiv);

    const acts = document.createElement('div');
    acts.className = 'acts';

    const btnPaper = document.createElement('button');
    btnPaper.className = 'btn';
    btnPaper.type = 'button';
    btnPaper.textContent = t('paperBtn');
    btnPaper.onclick = () => onExport('paper');

    const btnHolo = document.createElement('button');
    btnHolo.className = 'btn';
    btnHolo.type = 'button';
    btnHolo.textContent = t('holoBtn');
    btnHolo.onclick = () => onExport('holo');

    const btnCopy = document.createElement('button');
    btnCopy.className = 'btn ghost';
    btnCopy.type = 'button';
    btnCopy.textContent = t('copyStory');
    btnCopy.onclick = onCopy;

    acts.append(btnPaper, btnHolo, btnCopy);

    const recipeNoteEl = this.buildRecipeNoteSection({
      entry,
      card: c,
      cardId: entry.card_id || entry.id,
      recipeNote: entry.recipe_note || (c && c.recipe_note) || '',
      recipeFilters: entry.recipe_filters || (c && c.recipe_filters) || {},
      profileModel,
      initiallyOpen: false
    });

    this.invDetail.replaceChildren(backBtn, h2Headline, metaDiv, ...chapNodes, itemBox, acts, recipeNoteEl);
  }

  showMultiPullModal(cards, profileModel, onSelectCard) {
    if (!this.multiPullDlg) return;

    this.multiPullGrid.replaceChildren(
      ...cards.map(card => {
        const cardTier = normalizeTier(card.tier || card.rarity);
        const tile = document.createElement('div');
        tile.className = 'tile t-' + cardTier + (['epic', 'legendary', 'myth'].includes(cardTier) ? ' is-hightier-fx' : '');
        tile.onclick = () => {
          this.multiPullDlg.close();
          onSelectCard(card);
        };

        const imgBox = document.createElement('div');
        imgBox.className = 'im';
        imgBox.style.background = this.getCardBackground(card);
        if (card.img) {
          const imTag = document.createElement('img');
          imTag.src = card.img;
          imTag.alt = card.name || '';
          imTag.referrerPolicy = 'no-referrer';
          imTag.style.width = '100%';
          imTag.style.height = '100%';
          imTag.style.objectFit = 'cover';
          imTag.onerror = async () => {
            await this.rescueImage(imTag, card);
            if (imTag.complete && imTag.naturalWidth > 0) return;
            imTag.remove();
            imgBox.textContent = this.initials(card.name);
          };
          imgBox.append(imTag);
        } else {
          this.renderCardImage(imgBox, card);
        }

        const textBox = document.createElement('div');
        textBox.className = 'tx mp-tx';

        const bName = document.createElement('b');
        bName.className = 'mp-name';
        bName.textContent = card.name;
        bName.title = card.name || '';

        const spMeta = document.createElement('div');
        spMeta.className = 'mp-meta';
        const badgeEl = document.createElement('span');
        badgeEl.className = `mp-rarity-badge admin-rarity-${cardTier}`;
        const labelMap = {
          myth: '★ MYTHIC',
          legendary: '✦ LEGENDARY',
          epic: '◆ EPIC',
          rare: '▲ RARE',
          uncommon: '● UNCOMMON',
          common: 'COMMON'
        };
        badgeEl.textContent = labelMap[cardTier] || 'COMMON';

        const scoreEl = document.createElement('span');
        scoreEl.className = 'mp-score';
        scoreEl.textContent = `${card.score ?? 0}%`;

        spMeta.append(badgeEl, scoreEl);
        textBox.append(bName, spMeta);
        tile.append(imgBox, textBox);
        return tile;
      })
    );

    if (this.multiPullClose) {
      this.multiPullClose.onclick = () => {
        this.multiPullDlg.close();
        if (cards.length) onSelectCard(cards[0]);
      };
    }

    if (!this.multiPullDlg.open) {
      this.multiPullDlg.showModal();
    }
  }
}

export default CardView;
