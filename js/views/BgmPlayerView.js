/**
 * @file BgmPlayerView.js
 * @description Sleek, draggable floating audio-only Background Music Player.
 * Supports a built-in looping Web Audio API ambient/lo-fi chill track,
 * custom YouTube audio-only embeds (0x0 hidden iframe), and SoundCloud
 * audio-only Widget API embeds. Automatically ducks/pauses whenever
 * Mythic card customAudio plays, and resumes cleanly when it finishes.
 */

const STORAGE_KEYS = {
  enabled: 'wg_bgm_enabled',
  url: 'wg_bgm_url',
  playlist: 'wg_bgm_playlist',
  index: 'wg_bgm_index',
  vol: 'wg_bgm_vol',
  muted: 'wg_bgm_muted',
  min: 'wg_bgm_min',
  pos: 'wg_bgm_pos'
};

const DEFAULT_TRACK = { type: 'ambient', url: '', id: null, label: 'Lo-Fi Ambient (Mặc định)' };

export function parseMediaUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return { type: 'ambient', url: '', id: null };

  // YouTube patterns
  try {
    const u = new URL(s);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return { type: 'youtube', url: s, id: v };
      }
      const m = u.pathname.match(/^\/(shorts|embed|live)\/([a-zA-Z0-9_-]{6,20})/);
      if (m) return { type: 'youtube', url: s, id: m[2] };
    }
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
        return { type: 'youtube', url: s, id };
      }
    }
    if (host === 'soundcloud.com' || host === 'm.soundcloud.com') {
      return { type: 'soundcloud', url: s, id: u.pathname };
    }
  } catch (_) {}

  return { type: 'invalid', url: s, id: null };
}

export class BgmPlayerView {
  constructor({ userProfileModel = null, cardView = null } = {}) {
    this.$ = s => document.querySelector(s);
    this.userProfileModel = userProfileModel;
    this.cardView = cardView;

    this.root = this.$('#bgmPlayer');
    this.dragHandle = this.$('#bgmDragHandle');
    this.body = this.$('#bgmBody');
    this.vizToggleBtn = this.$('#bgmVizToggleBtn');
    this.vizBars = this.$('#bgmVizBars');
    this.bottomVizEl = this.$('#bottomAudioVisualizer');
    this.minBtn = this.$('#bgmMinBtn');
    this.pill = this.$('#bgmPill');
    this.trackLabel = this.$('#bgmTrackLabel');
    this.trackIndexEl = this.$('#bgmTrackIndex');
    this.duckBadge = this.$('#bgmDuckBadge');
    this.prevBtn = this.$('#bgmPrevBtn');
    this.playBtn = this.$('#bgmPlayBtn');
    this.nextBtn = this.$('#bgmNextBtn');
    this.muteBtn = this.$('#bgmMuteBtn');
    this.volSlider = this.$('#bgmVolSlider');
    this.urlInput = this.$('#bgmUrlInput');
    this.loadBtn = this.$('#bgmLoadBtn');
    this.defaultBtn = this.$('#bgmDefaultBtn');
    this.embedHost = this.$('#bgmEmbedHost');

    this.enabled = this._load(STORAGE_KEYS.enabled, true);
    this.visualizerEnabled = Boolean(this._load('wg_music_visualizer', false));
    this.bottomVisualizerEnabled = Boolean(this._load('wg_bottom_viz', false));
    this.customUrl = this._loadRaw(STORAGE_KEYS.url, '');
    this.volume = Number(this._load(STORAGE_KEYS.vol, 0.35));
    if (!Number.isFinite(this.volume)) this.volume = 0.35;
    this.muted = this._load(STORAGE_KEYS.muted, false);
    this.minimized = this._load(STORAGE_KEYS.min, true);

    // Mini playlist: always starts with default ambient track + saved YT/SC tracks
    this.playlist = this._loadPlaylist();
    const savedIdx = Number(this._load(STORAGE_KEYS.index, 0));
    this.currentIndex = Number.isInteger(savedIdx) && savedIdx >= 0 && savedIdx < this.playlist.length
      ? savedIdx
      : 0;
    this.media = this.playlist[this.currentIndex] || DEFAULT_TRACK;

    this.isPlaying = false;
    this._wasPlayingBeforeDuck = false;
    this._duckedByMythic = false;
    this._wasPlayingBeforeVideo = false;
    this._iframe = null;

    // Built-in ambient Web Audio synth state
    this._ambCtx = null;
    this._ambGain = null;
    this._ambTimer = null;
    this._ambStep = 0;

    // Dragging state
    this._dragging = false;
    this._dragOffsetX = 0;
    this._dragOffsetY = 0;
  }

  _load(key, def) {
    try {
      if (typeof localStorage === 'undefined') return def;
      const v = localStorage.getItem(key);
      return v == null ? def : JSON.parse(v);
    } catch (_) {
      return def;
    }
  }

  _loadRaw(key, def) {
    try {
      if (typeof localStorage === 'undefined') return def;
      const v = localStorage.getItem(key);
      return v == null ? def : v;
    } catch (_) {
      return def;
    }
  }

  _save(key, val) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  _saveRaw(key, val) {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(key, String(val ?? ''));
    } catch (_) {}
  }

  _loadPlaylist() {
    const raw = this._load(STORAGE_KEYS.playlist, []);
    const list = [{ ...DEFAULT_TRACK }];
    if (Array.isArray(raw)) {
      raw.forEach(item => {
        if (!item || !item.url) return;
        const parsed = parseMediaUrl(item.url);
        if (parsed.type === 'youtube' || parsed.type === 'soundcloud') {
          if (!list.some(x => x.url === parsed.url)) {
            list.push(this._decorateTrack(parsed));
          }
        }
      });
    }
    if (this.customUrl) {
      const parsed = parseMediaUrl(this.customUrl);
      if ((parsed.type === 'youtube' || parsed.type === 'soundcloud') && !list.some(x => x.url === parsed.url)) {
        list.push(this._decorateTrack(parsed));
      }
    }
    return list;
  }

  _savePlaylist() {
    const customOnly = this.playlist.filter(t => t.type !== 'ambient').map(t => ({
      type: t.type,
      url: t.url,
      id: t.id,
      label: t.label
    }));
    this._save(STORAGE_KEYS.playlist, customOnly);
    this._save(STORAGE_KEYS.index, this.currentIndex);
  }

  _decorateTrack(parsed) {
    if (parsed.type === 'youtube') {
      return { ...parsed, label: `YouTube (${parsed.id})` };
    }
    if (parsed.type === 'soundcloud') {
      const slug = String(parsed.id || '').split('/').filter(Boolean).pop() || 'Track';
      return { ...parsed, label: `SC · ${slug.replace(/-/g, ' ')}` };
    }
    return { ...DEFAULT_TRACK };
  }

  init() {
    if (!this.root) return;

    this._restorePosition();
    this._applyEnabledVisibility();
    this._applyMinimizedState();
    this._syncUI();

    if (this.prevBtn) this.prevBtn.onclick = () => this.prevTrack();
    if (this.playBtn) this.playBtn.onclick = () => this.togglePlay();
    if (this.nextBtn) this.nextBtn.onclick = () => this.nextTrack();
    if (this.muteBtn) this.muteBtn.onclick = () => this.toggleMute();
    if (this.volSlider) {
      this.volSlider.value = String(Math.round(this.volume * 100));
      this.volSlider.oninput = () => this.setVolume(Number(this.volSlider.value) / 100);
    }
    if (this.minBtn) this.minBtn.onclick = () => this.setMinimized(true);
    if (this.vizToggleBtn) {
      this.vizToggleBtn.onclick = () => {
        const next = !this.visualizerEnabled;
        if (this.userProfileModel && typeof this.userProfileModel.setMusicVisualizerEnabled === 'function') {
          this.userProfileModel.setMusicVisualizerEnabled(next);
        }
        this.setVisualizerEnabled(next);
        const chk = typeof document !== 'undefined' ? document.getElementById('sMusicVisualizer') : null;
        if (chk) chk.checked = next;
      };
    }
    if (this.pill) this.pill.onclick = () => this.setMinimized(false);
    if (this.loadBtn) this.loadBtn.onclick = () => this.loadCustomUrl(this.urlInput ? this.urlInput.value : '');
    if (this.urlInput) {
      this.urlInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.loadCustomUrl(this.urlInput.value);
        }
      });
    }
    if (this.defaultBtn) this.defaultBtn.onclick = () => this.resetToDefault();

    this._bindDrag();

    // Auto-ducking listener strictly synced to Mythic card customAudio
    if (typeof window !== 'undefined') {
      window.addEventListener('way:mythic-audio', e => {
        const playing = Boolean(e && e.detail && e.detail.playing);
        this.handleMythicAudioState(playing);
      });
      window.addEventListener('way:visualizer-setting', e => {
        this.setVisualizerEnabled(Boolean(e && e.detail && e.detail.enabled));
      });
      window.addEventListener('way:bottom-viz-setting', e => {
        this.setBottomVisualizerEnabled(Boolean(e && e.detail && e.detail.enabled));
      });
      window.addEventListener('resize', () => this._clampPosition());
    }
  }

  setVisualizerEnabled(flag) {
    this.visualizerEnabled = Boolean(flag);
    this._save('wg_music_visualizer', this.visualizerEnabled);
    this._syncUI();
  }

  setBottomVisualizerEnabled(flag) {
    this.bottomVisualizerEnabled = Boolean(flag);
    this._save('wg_bottom_viz', this.bottomVisualizerEnabled);
    this._syncUI();
  }

  pauseForVideo() {
    this._wasPlayingBeforeVideo = Boolean(this.isPlaying);
    if (this.isPlaying) {
      this.pause();
    }
  }

  restoreAfterVideo() {
    const shouldResume = Boolean(this._wasPlayingBeforeVideo);
    this._wasPlayingBeforeVideo = false;
    if (shouldResume && this.enabled && !this.isPlaying) {
      this.play();
    }
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this._save(STORAGE_KEYS.enabled, this.enabled);
    if (!this.enabled) {
      this._wasPlayingBeforeDuck = false;
      this.pause();
    }
    this._applyEnabledVisibility();
  }

  _applyEnabledVisibility() {
    if (!this.root) return;
    if (!this.enabled) {
      this.root.hidden = true;
      if (this.pill) this.pill.hidden = true;
      return;
    }
    this._applyMinimizedState();
  }

  setMinimized(min) {
    this.minimized = Boolean(min);
    this._save(STORAGE_KEYS.min, this.minimized);
    this._applyMinimizedState();
  }

  _applyMinimizedState() {
    if (!this.enabled || !this.root) return;
    this.root.hidden = this.minimized;
    if (this.pill) this.pill.hidden = !this.minimized;
    if (!this.minimized) this._clampPosition();
  }

  _restorePosition() {
    const saved = this._load(STORAGE_KEYS.pos, null);
    if (!saved || typeof saved.left !== 'number' || typeof saved.top !== 'number') return;
    this.root.style.right = 'auto';
    this.root.style.bottom = 'auto';
    this.root.style.left = `${saved.left}px`;
    this.root.style.top = `${saved.top}px`;
    requestAnimationFrame(() => this._clampPosition());
  }

  _clampPosition() {
    if (!this.root || this.root.hidden) return;
    const rect = this.root.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    if (this.root.style.left && this.root.style.left !== 'auto') {
      const left = Math.max(8, Math.min(maxLeft, parseFloat(this.root.style.left) || maxLeft));
      const top = Math.max(8, Math.min(maxTop, parseFloat(this.root.style.top) || maxTop));
      this.root.style.left = `${left}px`;
      this.root.style.top = `${top}px`;
    }
  }

  _bindDrag() {
    if (!this.dragHandle || !this.root) return;

    const onPointerDown = e => {
      if (e.target.closest('button, input')) return;
      this._dragging = true;
      const rect = this.root.getBoundingClientRect();
      this._dragOffsetX = e.clientX - rect.left;
      this._dragOffsetY = e.clientY - rect.top;
      this.root.style.right = 'auto';
      this.root.style.bottom = 'auto';
      this.root.style.left = `${rect.left}px`;
      this.root.style.top = `${rect.top}px`;
      this.dragHandle.setPointerCapture?.(e.pointerId);
      this.root.classList.add('is-dragging');
    };

    const onPointerMove = e => {
      if (!this._dragging) return;
      const rect = this.root.getBoundingClientRect();
      const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
      const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
      const left = Math.max(8, Math.min(maxLeft, e.clientX - this._dragOffsetX));
      const top = Math.max(8, Math.min(maxTop, e.clientY - this._dragOffsetY));
      this.root.style.left = `${left}px`;
      this.root.style.top = `${top}px`;
    };

    const onPointerUp = e => {
      if (!this._dragging) return;
      this._dragging = false;
      this.root.classList.remove('is-dragging');
      this.dragHandle.releasePointerCapture?.(e.pointerId);
      const left = parseFloat(this.root.style.left);
      const top = parseFloat(this.root.style.top);
      if (Number.isFinite(left) && Number.isFinite(top)) {
        this._save(STORAGE_KEYS.pos, { left, top });
      }
    };

    this.dragHandle.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  }

  _syncUI() {
    if (this.playBtn) {
      this.playBtn.textContent = this.isPlaying ? '⏸' : '▶';
    }
    if (this.muteBtn) {
      this.muteBtn.textContent = this.muted || this.volume === 0 ? '🔇' : '🔊';
    }
    if (this.duckBadge) {
      this.duckBadge.hidden = !this._duckedByMythic;
    }
    const vizActive = Boolean(this.visualizerEnabled === true && this.isPlaying === true);
    if (this.vizBars) {
      this.vizBars.hidden = !vizActive;
      this.vizBars.classList.toggle('is-active', vizActive);
    }
    if (this.vizToggleBtn) {
      this.vizToggleBtn.classList.toggle('is-on', this.visualizerEnabled);
      this.vizToggleBtn.setAttribute('aria-pressed', String(this.visualizerEnabled));
    }
    const bottomVizActive = Boolean(this.bottomVisualizerEnabled === true && this.isPlaying === true);
    if (this.bottomVizEl) {
      this.bottomVizEl.hidden = !bottomVizActive;
      this.bottomVizEl.classList.toggle('is-active', bottomVizActive);
    }
    if (this.trackLabel) {
      this.trackLabel.textContent = (this.media && this.media.label)
        ? this.media.label
        : DEFAULT_TRACK.label;
    }
    if (this.trackIndexEl) {
      this.trackIndexEl.textContent = `${this.currentIndex + 1}/${this.playlist.length}`;
    }
  }

  prevTrack() {
    if (this.playlist.length <= 1) return;
    const nextIdx = (this.currentIndex - 1 + this.playlist.length) % this.playlist.length;
    this.selectTrack(nextIdx);
  }

  nextTrack() {
    if (this.playlist.length <= 1) return;
    const nextIdx = (this.currentIndex + 1) % this.playlist.length;
    this.selectTrack(nextIdx);
  }

  selectTrack(index) {
    if (index < 0 || index >= this.playlist.length) return;
    const shouldResume = this.isPlaying;
    this.pause();
    this._clearEmbed();

    this.currentIndex = index;
    this.media = this.playlist[this.currentIndex] || DEFAULT_TRACK;
    this.customUrl = this.media.url || '';
    this._saveRaw(STORAGE_KEYS.url, this.customUrl);
    this._save(STORAGE_KEYS.index, this.currentIndex);
    this._syncUI();

    if (shouldResume) {
      this.play();
    }
  }

  // ==========================================================================
  // Custom URL Loading (YouTube & SoundCloud Audio-Only)
  // ==========================================================================
  loadCustomUrl(rawUrl) {
    const parsed = parseMediaUrl(rawUrl);
    if (parsed.type === 'invalid') {
      if (this.cardView) {
        this.cardView.toast('⚠️ Link không hợp lệ. Vui lòng dán link YouTube hoặc SoundCloud.');
      }
      return;
    }

    if (parsed.type === 'ambient') {
      this.selectTrack(0);
      return;
    }

    let idx = this.playlist.findIndex(t => t.url === parsed.url);
    const added = idx < 0;
    if (added) {
      this.playlist.push(this._decorateTrack(parsed));
      idx = this.playlist.length - 1;
    }

    const shouldResume = this.isPlaying;
    this.pause();
    this._clearEmbed();

    this.currentIndex = idx;
    this.media = this.playlist[idx];
    this.customUrl = this.media.url;
    this._saveRaw(STORAGE_KEYS.url, this.customUrl);
    this._savePlaylist();
    if (this.urlInput) this.urlInput.value = '';
    if (this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
      this.userProfileModel.scheduleSyncState();
    }

    this._syncUI();
    this._mountEmbed(this.media, shouldResume);
    if (shouldResume) {
      this.isPlaying = true;
      this._syncUI();
    }
    if (this.cardView) {
      this.cardView.toast(added
        ? `♫ Đã thêm vào playlist: ${this.media.label}`
        : `♫ Đang chuyển sang: ${this.media.label}`);
    }
  }

  resetToDefault() {
    this.selectTrack(0);
    if (this.urlInput) this.urlInput.value = '';
    if (this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
      this.userProfileModel.scheduleSyncState();
    }
  }

  _clearEmbed() {
    if (this.embedHost) {
      this.embedHost.replaceChildren();
    }
    this._iframe = null;
  }

  _mountEmbed(media, autoplay = false) {
    if (!this.embedHost) return;
    this._clearEmbed();

    const iframe = document.createElement('iframe');
    iframe.width = '0';
    iframe.height = '0';
    iframe.allow = 'autoplay; encrypted-media';
    iframe.tabIndex = -1;
    iframe.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;border:0;';

    if (media.type === 'youtube') {
      const origin = typeof location !== 'undefined' ? encodeURIComponent(location.origin) : '';
      iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(media.id)}?enablejsapi=1&autoplay=${autoplay ? 1 : 0}&loop=1&playlist=${encodeURIComponent(media.id)}&controls=0&modestbranding=1${origin ? `&origin=${origin}` : ''}`;
      iframe.addEventListener('load', () => {
        this._sendVolumeToEmbed();
        if (this.isPlaying && !this._duckedByMythic) {
          this._postYouTube('playVideo');
        }
      });
    } else if (media.type === 'soundcloud') {
      iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(media.url)}&auto_play=${autoplay ? 'true' : 'false'}&hide_related=true&show_comments=false&show_user=false&show_reposts=false&show_teaser=false&visual=false`;
      iframe.addEventListener('load', () => {
        this._sendVolumeToEmbed();
        if (this.isPlaying && !this._duckedByMythic) {
          this._postSoundCloud('play');
        }
      });
    }

    this.embedHost.appendChild(iframe);
    this._iframe = iframe;
  }

  _postYouTube(func, args = []) {
    if (!this._iframe || !this._iframe.contentWindow) return;
    try {
      this._iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    } catch (_) {}
  }

  _postSoundCloud(method, value) {
    if (!this._iframe || !this._iframe.contentWindow) return;
    try {
      const payload = value !== undefined ? { method, value } : { method };
      this._iframe.contentWindow.postMessage(JSON.stringify(payload), '*');
    } catch (_) {}
  }

  _sendVolumeToEmbed() {
    const volPct = this.muted ? 0 : Math.round(this.volume * 100);
    if (this.media.type === 'youtube') {
      this._postYouTube('setVolume', [volPct]);
      if (this.muted) this._postYouTube('mute');
      else this._postYouTube('unMute');
    } else if (this.media.type === 'soundcloud') {
      this._postSoundCloud('setVolume', volPct);
    }
  }

  // ==========================================================================
  // Playback Controls & Mythic Auto-Ducking
  // ==========================================================================
  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  play() {
    if (!this.enabled) return;
    this.isPlaying = true;
    this._duckedByMythic = false;

    if (this.media.type === 'youtube') {
      if (!this._iframe) this._mountEmbed(this.media, true);
      else this._postYouTube('playVideo');
      this._sendVolumeToEmbed();
    } else if (this.media.type === 'soundcloud') {
      if (!this._iframe) this._mountEmbed(this.media, true);
      else this._postSoundCloud('play');
      this._sendVolumeToEmbed();
    } else {
      this._startAmbientSynth();
    }

    this._syncUI();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('way:bgm-state', { detail: { playing: true } }));
    }
  }

  pause() {
    this.isPlaying = false;
    if (this.media.type === 'youtube') {
      this._postYouTube('pauseVideo');
    } else if (this.media.type === 'soundcloud') {
      this._postSoundCloud('pause');
    } else {
      this._stopAmbientSynth();
    }
    this._syncUI();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('way:bgm-state', { detail: { playing: false } }));
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    this._save(STORAGE_KEYS.muted, this.muted);
    this._applyVolume();
    this._syncUI();
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    this.muted = this.volume === 0 ? true : this.muted && this.volume === 0;
    this._save(STORAGE_KEYS.vol, this.volume);
    this._save(STORAGE_KEYS.muted, this.muted);
    this._applyVolume();
    this._syncUI();
  }

  _applyVolume() {
    if (this._ambGain && this._ambCtx) {
      const target = this.muted ? 0 : this.volume * 0.22;
      this._ambGain.gain.setTargetAtTime(target, this._ambCtx.currentTime, 0.08);
    }
    this._sendVolumeToEmbed();
  }

  handleMythicAudioState(mythicPlaying) {
    if (!this.enabled) return;
    if (mythicPlaying) {
      if (this.isPlaying && !this._duckedByMythic) {
        this._wasPlayingBeforeDuck = true;
        this._duckedByMythic = true;
        // Pause BGM cleanly without erasing user intent
        this.isPlaying = false;
        if (this.media.type === 'youtube') this._postYouTube('pauseVideo');
        else if (this.media.type === 'soundcloud') this._postSoundCloud('pause');
        else this._stopAmbientSynth();
        this._syncUI();
      }
    } else if (this._duckedByMythic) {
      const resume = this._wasPlayingBeforeDuck;
      this._duckedByMythic = false;
      this._wasPlayingBeforeDuck = false;
      if (resume && this.enabled) {
        this.play();
      } else {
        this._syncUI();
      }
    }
  }

  // ==========================================================================
  // Default Built-In Gentle Lo-Fi Ambient Track (Web Audio API)
  // ==========================================================================
  _startAmbientSynth() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!this._ambCtx) {
      this._ambCtx = new AudioCtx();
      this._ambGain = this._ambCtx.createGain();
      this._ambGain.gain.value = this.muted ? 0 : this.volume * 0.22;
      this._ambGain.connect(this._ambCtx.destination);
    }
    if (this._ambCtx.state === 'suspended') {
      this._ambCtx.resume().catch(() => {});
    }

    this._stopAmbientTimer();
    const chords = [
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
      [164.81, 196.0, 246.94, 329.63]  // Em7
    ];

    const playChord = () => {
      if (!this.isPlaying || !this._ambCtx || !this._ambGain) return;
      const now = this._ambCtx.currentTime;
      const notes = chords[this._ambStep % chords.length];
      this._ambStep++;

      notes.forEach((freq, idx) => {
        const osc = this._ambCtx.createOscillator();
        const filter = this._ambCtx.createBiquadFilter();
        const g = this._ambCtx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(900, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.22 : 0.12, now + 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this._ambGain);
        osc.start(now);
        osc.stop(now + 3.7);
      });
    };

    playChord();
    this._ambTimer = setInterval(playChord, 3400);
  }

  _stopAmbientTimer() {
    if (this._ambTimer) {
      clearInterval(this._ambTimer);
      this._ambTimer = null;
    }
  }

  _stopAmbientSynth() {
    this._stopAmbientTimer();
  }
}

export default BgmPlayerView;
