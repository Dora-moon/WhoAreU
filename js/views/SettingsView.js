/**
 * @file SettingsView.js
 * @description Dynamic AI Provider Switcher (Google Gemini, OpenAI ChatGPT, Anthropic Claude),
 * direct API key retrieval link badges, dynamic model selector with real-time recommendations,
 * sound volume adjustments, and API key visibility toggles.
 */

export const PROVIDER_CONFIG = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    keyHelpTextVi: '🔗 Lấy API Key miễn phí tại:',
    keyHelpTextEn: '🔗 Get free API Key at:',
    defaultModel: 'gemini-3.8-flash',
    models: [
      {
        id: 'gemini-3.8-flash',
        labelVi: 'gemini-3.8-flash (Khuyên dùng - Nhanh, ổn định, miễn phí)',
        labelEn: 'gemini-3.8-flash (Recommended - Fast, stable, free)',
        descVi: 'Mô hình thế hệ mới nhất của Google. Tốc độ cực nhanh, ổn định cao, miễn phí qua Google AI Studio. Tối ưu hoàn hảo cho việc sinh cốt truyện du hành thời gian hài hước.',
        descEn: 'Google\'s latest next-gen model. Ultra-fast, highly reliable, free via Google AI Studio. Perfectly tuned for comedic time-travel chronicles.'
      },
      {
        id: 'gemini-3.5-flash-lite',
        labelVi: 'gemini-3.5-flash-lite (Dự phòng khi server quá tải 503)',
        labelEn: 'gemini-3.5-flash-lite (Backup for 503 server load)',
        descVi: 'Phiên bản rút gọn siêu nhẹ. Độ trễ thấp, tiêu thụ ít tài nguyên, là lựa chọn cứu cánh tuyệt vời khi máy chủ chính quá tải (lỗi 503).',
        descEn: 'Ultra-lightweight lite edition. Low latency, lower resource usage, great backup during peak server traffic (503 errors).'
      },
      {
        id: 'gemini-1.5-flash',
        labelVi: 'gemini-1.5-flash (Bản tiêu chuẩn cũ)',
        labelEn: 'gemini-1.5-flash (Legacy standard version)',
        descVi: 'Bản tiêu chuẩn cũ ổn định qua thời gian, độ dài ngữ cảnh lớn, thích hợp nếu bạn có quota dự phòng từ trước.',
        descEn: 'Proven legacy standard Flash edition with large context window, ideal for existing quota allocations.'
      }
    ]
  },
  openai: {
    id: 'openai',
    name: 'OpenAI (ChatGPT)',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHelpTextVi: '🔗 Lấy API Key tại:',
    keyHelpTextEn: '🔗 Get API Key at:',
    defaultModel: 'gpt-4o-mini',
    models: [
      {
        id: 'gpt-4o-mini',
        labelVi: 'gpt-4o-mini (Khuyên dùng - Rất nhanh, rẻ, sinh truyện hài)',
        labelEn: 'gpt-4o-mini (Recommended - Very fast, cheap, witty)',
        descVi: 'Mô hình nhỏ gọn thông minh vượt trội của OpenAI. Rất nhanh, rẻ, sinh truyện hài hước dí dỏm cực kỳ duyên dáng.',
        descEn: 'OpenAI\'s compact powerhouse. Super fast, cheap, and excels at generating witty, charming comedic stories.'
      },
      {
        id: 'gpt-4o',
        labelVi: 'gpt-4o (Thông minh cao cấp - Truyện sâu sắc, ảo hóa mạnh)',
        labelEn: 'gpt-4o (Flagship Omni - Deep lore, vivid imagination)',
        descVi: 'Thông minh cao cấp hàng đầu thế giới. Khả năng liên tưởng lịch sử sâu sắc, dẫn dắt tình huống ảo hóa cực mạnh và giàu tính văn học.',
        descEn: 'Flagship intelligence. Deep historical insight, rich imaginative twists, and strong narrative worldbuilding.'
      },
      {
        id: 'gpt-3.5-turbo',
        labelVi: 'gpt-3.5-turbo (Bản truyền thống)',
        labelEn: 'gpt-3.5-turbo (Classic traditional edition)',
        descVi: 'Bản truyền thống kinh điển của thời đại ChatGPT ban đầu, tốc độ ổn định và chi phí tiết kiệm cho các nhu cầu sáng tác cơ bản.',
        descEn: 'Classic traditional ChatGPT model, dependable and lightweight for standard story generation.'
      }
    ]
  },
  claude: {
    id: 'claude',
    name: 'Anthropic Claude',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyHelpTextVi: '🔗 Lấy API Key tại:',
    keyHelpTextEn: '🔗 Get API Key at:',
    defaultModel: 'claude-3-5-haiku-20241022',
    models: [
      {
        id: 'claude-3-5-haiku-20241022',
        labelVi: 'claude-3-5-haiku-20241022 (Khuyên dùng - Siêu nhanh, phản hồi tức thì)',
        labelEn: 'claude-3-5-haiku-20241022 (Recommended - Instant speed, agile)',
        descVi: 'Dòng Haiku thế hệ 3.5 mới nhất của Anthropic. Siêu nhanh, phản hồi tức thì, chi phí tiết kiệm, cấu trúc JSON chuẩn xác.',
        descEn: 'Anthropic\'s 3.5 Haiku model. Super fast, near-instant response, cost-effective with flawless JSON compliance.'
      },
      {
        id: 'claude-3-5-sonnet-20241022',
        labelVi: 'claude-3-5-sonnet-20241022 (Văn phong hay nhất, miêu tả sinh động)',
        labelEn: 'claude-3-5-sonnet-20241022 (Best literary prose & vivid humor)',
        descVi: 'Văn phong hay nhất và khiếu hài hước tinh tế. Khả năng miêu tả sinh động, giọng điệu châm biếm sắc sảo và logic lịch sử chặt chẽ.',
        descEn: 'Best literary prose and refined humor. Vivid descriptions, sharp historical satire, and tightly woven narrative logic.'
      }
    ]
  }
};

export class SettingsView {
  constructor({ storyModel, audioView, cardView, userProfileModel, bgmPlayerView = null, companionBotModel = null }) {
    this.$ = s => document.querySelector(s);
    this.storyModel = storyModel;
    this.audioView = audioView;
    this.cardView = cardView;
    this.userProfileModel = userProfileModel;
    this.bgmPlayerView = bgmPlayerView;
    this.companionBotModel = companionBotModel;

    this.dialog = this.$('#settingsDlg') || this.$('#setDlg') || this.$('#settingsView');
    this.isSpaView = Boolean(this.dialog && this.dialog.tagName !== 'DIALOG');
    this.onNavigateTab = null;
    this.onOpenProfile = null;
    this.onResetBotPos = null;
    this.sProv = this.$('#sProv');
    this.sKey = this.$('#sKey');
    this.sKeyHelp = this.$('#sKeyHelp');
    this.btnToggleKey = this.$('#btnToggleKey');
    this.sModel = this.$('#sModel');
    this.sModelRec = this.$('#sModelRec');
    this.sVol = this.$('#sVol');
    this.sMythicPulse = this.$('#sMythicPulse');
    this.sBgmEnabled = this.$('#sBgmEnabled');
    this.sMusicVisualizer = this.$('#sMusicVisualizer');
    this.sBottomVisualizer = this.$('#sBottomVisualizer');
    this.sBotEnabled = this.$('#sBotEnabled');
    this.sBotIntervention = this.$('#sBotIntervention');
    this.sBotDance = this.$('#sBotDance');
    this.sBotRoaming = this.$('#sBotRoaming');
    this.sBotProactive = this.$('#sBotProactive');
    this.sLowFx = this.$('#sLowFx');
    this.sSave = this.$('#sSave');
    this.sClear = this.$('#sClear');
    this.btnSettings = this.$('#btnSettings');
    this.btnResetBotPos = this.$('#btnResetBotPos');
    this.btnOpenProfile = this.$('#btnOpenProfileFromSettings');
    this.settingsActiveUid = this.$('#settingsActiveUid');

    this.isKeyVisible = false;
  }

  init() {
    if (!this.dialog) return;

    // Open Settings Modal
    if (this.btnSettings) {
      this.btnSettings.onclick = () => {
        this.open();
      };
    }

    // Close buttons
    const closeBtn = this.dialog.querySelector('[data-close]');
    if (closeBtn) {
      closeBtn.onclick = () => this.close();
    }

    // Provider change handler
    if (this.sProv) {
      this.sProv.onchange = () => {
        const providerId = this.sProv.value;
        const cfg = PROVIDER_CONFIG[providerId] || PROVIDER_CONFIG.gemini;
        this.updateKeyHelpBadge(providerId, this.getLang());
        this.populateModels(providerId, cfg.defaultModel, this.getLang());
      };
    }

    // Model change handler
    if (this.sModel) {
      this.sModel.onchange = () => {
        const providerId = this.sProv ? this.sProv.value : 'gemini';
        const modelId = this.sModel.value;
        this.updateModelRecommendation(providerId, modelId, this.getLang());
      };
    }

    // Password visibility toggle
    if (this.btnToggleKey && this.sKey) {
      this.btnToggleKey.onclick = () => {
        this.isKeyVisible = !this.isKeyVisible;
        this.sKey.type = this.isKeyVisible ? 'text' : 'password';
        this.btnToggleKey.textContent = this.isKeyVisible ? '🙈' : '👁️';
      };
    }

    // Volume change handler
    if (this.sVol && this.audioView) {
      this.sVol.oninput = () => {
        const v = Number(this.sVol.value) / 100;
        this.audioView.setVol(v);
        if (this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
          this.userProfileModel.scheduleSyncState();
        }
      };
    }

    // Mythic Beat Pulse toggle (persisted independently in localStorage & settings_json)
    if (this.sMythicPulse) {
      this.sMythicPulse.onchange = () => {
        const enabled = Boolean(this.sMythicPulse.checked);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('wg_mythic_pulse', JSON.stringify(enabled));
          }
        } catch (_) {}
        if (!enabled && this.cardView && typeof this.cardView._stopBeatPulse === 'function') {
          this.cardView._stopBeatPulse();
        }
        if (this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
          this.userProfileModel.scheduleSyncState();
        }
      };
    }

    // Background Music widget enable/disable toggle
    if (this.sBgmEnabled) {
      this.sBgmEnabled.onchange = () => {
        const enabled = Boolean(this.sBgmEnabled.checked);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem('wg_bgm_enabled', JSON.stringify(enabled));
          }
        } catch (_) {}
        if (this.bgmPlayerView && typeof this.bgmPlayerView.setEnabled === 'function') {
          this.bgmPlayerView.setEnabled(enabled);
        }
        if (this.userProfileModel && typeof this.userProfileModel.scheduleSyncState === 'function') {
          this.userProfileModel.scheduleSyncState();
        }
      };
    }

    // Music Visualizer Bars toggle (STRICTLY default false / OFF)
    if (this.sMusicVisualizer) {
      this.sMusicVisualizer.onchange = () => {
        const enabled = Boolean(this.sMusicVisualizer.checked);
        if (this.userProfileModel && typeof this.userProfileModel.setMusicVisualizerEnabled === 'function') {
          this.userProfileModel.setMusicVisualizerEnabled(enabled);
        } else {
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem('wg_music_visualizer', JSON.stringify(enabled));
            }
          } catch (_) {}
        }
        if (this.bgmPlayerView && typeof this.bgmPlayerView.setVisualizerEnabled === 'function') {
          this.bgmPlayerView.setVisualizerEnabled(enabled);
        }
      };
    }

    // Bottom-of-screen full-width Music Visualizer Bar toggle (STRICTLY default false / OFF)
    if (this.sBottomVisualizer) {
      this.sBottomVisualizer.onchange = () => {
        const enabled = Boolean(this.sBottomVisualizer.checked);
        if (this.userProfileModel && typeof this.userProfileModel.setBottomVisualizerEnabled === 'function') {
          this.userProfileModel.setBottomVisualizerEnabled(enabled);
        } else {
          try {
            if (typeof localStorage !== 'undefined') {
              localStorage.setItem('wg_bottom_viz', JSON.stringify(enabled));
            }
          } catch (_) {}
        }
        if (this.bgmPlayerView && typeof this.bgmPlayerView.setBottomVisualizerEnabled === 'function') {
          this.bgmPlayerView.setBottomVisualizerEnabled(enabled);
        }
      };
    }

    // Companion Bot & Low-FX toggles
    if (this.sBotEnabled) {
      this.sBotEnabled.onchange = () => {
        if (this.companionBotModel) this.companionBotModel.setEnabled(Boolean(this.sBotEnabled.checked));
      };
    }
    if (this.sBotIntervention) {
      this.sBotIntervention.onchange = () => {
        if (this.companionBotModel) this.companionBotModel.setInterventionEnabled(Boolean(this.sBotIntervention.checked));
      };
    }
    if (this.sBotDance) {
      this.sBotDance.onchange = () => {
        if (this.companionBotModel) this.companionBotModel.setDanceEnabled(Boolean(this.sBotDance.checked));
      };
    }
    if (this.sBotRoaming) {
      this.sBotRoaming.onchange = () => {
        if (this.companionBotModel && typeof this.companionBotModel.setRoamingEnabled === 'function') {
          this.companionBotModel.setRoamingEnabled(Boolean(this.sBotRoaming.checked));
        }
      };
    }
    if (this.sBotProactive) {
      this.sBotProactive.onchange = () => {
        if (this.companionBotModel && typeof this.companionBotModel.setProactiveEnabled === 'function') {
          this.companionBotModel.setProactiveEnabled(Boolean(this.sBotProactive.checked));
        }
      };
    }
    if (this.btnResetBotPos) {
      this.btnResetBotPos.onclick = () => {
        if (typeof this.onResetBotPos === 'function') {
          this.onResetBotPos();
        }
        if (this.cardView && typeof this.cardView.toast === 'function') {
          this.cardView.toast(this.getLang() === 'vi' ? '↺ Đã đặt lại vị trí Lumi!' : '↺ Reset Lumi position!');
        }
      };
    }
    if (this.btnOpenProfile) {
      this.btnOpenProfile.onclick = () => {
        if (typeof this.onOpenProfile === 'function') {
          this.onOpenProfile();
        } else {
          const dlg = document.getElementById('profileDlg');
          if (dlg && !dlg.open) dlg.showModal();
        }
      };
    }
    if (this.sLowFx) {
      this.sLowFx.onchange = () => {
        if (this.userProfileModel && typeof this.userProfileModel.setLowFx === 'function') {
          this.userProfileModel.setLowFx(Boolean(this.sLowFx.checked));
        }
      };
    }

    // Save Settings
    if (this.sSave) {
      this.sSave.onclick = () => {
        const provider = this.sProv ? this.sProv.value : 'gemini';
        const key = this.sKey ? this.sKey.value.trim() : '';
        const model = this.sModel ? this.sModel.value : (PROVIDER_CONFIG[provider]?.defaultModel || 'gemini-3.8-flash');

        this.storyModel.saveSettings({
          provider,
          apiKey: key,
          key,
          selectedModel: model,
          model
        });

        if (this.userProfileModel && typeof this.userProfileModel.syncStateToRemote === 'function') {
          this.userProfileModel.syncStateToRemote().catch(() => {});
        }

        this.close();
        if (this.cardView && this.userProfileModel) {
          this.cardView.toast(this.userProfileModel.t('savedSet') || 'Settings saved.');
        }
      };
    }

    // Clear Settings
    if (this.sClear) {
      this.sClear.onclick = () => {
        this.storyModel.clearSettings();
        if (this.sKey) this.sKey.value = '';
        if (this.sProv) this.sProv.value = 'gemini';
        this.updateKeyHelpBadge('gemini', this.getLang());
        this.populateModels('gemini', 'gemini-3.8-flash', this.getLang());
        if (this.userProfileModel && typeof this.userProfileModel.syncStateToRemote === 'function') {
          this.userProfileModel.syncStateToRemote().catch(() => {});
        }
        if (this.cardView && this.userProfileModel) {
          this.cardView.toast(this.getLang() === 'vi' ? 'Đã xóa khóa API và đặt lại mặc định.' : 'API Key cleared. Reset to default.');
        }
      };
    }
  }

  syncFormFromModel() {
    const settings = this.storyModel.getSettings();
    const lang = this.getLang();
    const provider = PROVIDER_CONFIG[settings.provider] ? settings.provider : 'gemini';
    const selectedModel = settings.selectedModel || settings.model || PROVIDER_CONFIG[provider].defaultModel;

    this.populateProviders(provider);
    if (this.sKey) {
      this.sKey.value = settings.apiKey || settings.key || '';
    }
    this.updateKeyHelpBadge(provider, lang);
    this.populateModels(provider, selectedModel, lang);
    if (this.sVol && this.audioView) {
      this.sVol.value = Math.round(this.audioView.vol * 100);
    }
    this._syncAudioToggles();
  }

  _syncAudioToggles() {
    try {
      if (this.sMythicPulse && typeof localStorage !== 'undefined') {
        const mp = localStorage.getItem('wg_mythic_pulse');
        this.sMythicPulse.checked = mp == null ? true : Boolean(JSON.parse(mp));
      }
      if (this.sBgmEnabled && typeof localStorage !== 'undefined') {
        const be = localStorage.getItem('wg_bgm_enabled');
        const enabled = be == null ? true : Boolean(JSON.parse(be));
        this.sBgmEnabled.checked = enabled;
        if (this.bgmPlayerView && typeof this.bgmPlayerView.setEnabled === 'function') {
          this.bgmPlayerView.setEnabled(enabled);
        }
      }
      if (this.sMusicVisualizer) {
        let vizEnabled = false;
        if (this.userProfileModel && typeof this.userProfileModel.isMusicVisualizerEnabled === 'function') {
          vizEnabled = this.userProfileModel.isMusicVisualizerEnabled();
        } else if (typeof localStorage !== 'undefined') {
          const mv = localStorage.getItem('wg_music_visualizer');
          vizEnabled = mv != null ? Boolean(JSON.parse(mv)) : false;
        }
        this.sMusicVisualizer.checked = vizEnabled;
        if (this.bgmPlayerView && typeof this.bgmPlayerView.setVisualizerEnabled === 'function') {
          this.bgmPlayerView.setVisualizerEnabled(vizEnabled);
        }
      }
      if (this.sBottomVisualizer) {
        let bVizEnabled = false;
        if (this.userProfileModel && typeof this.userProfileModel.isBottomVisualizerEnabled === 'function') {
          bVizEnabled = this.userProfileModel.isBottomVisualizerEnabled();
        } else if (typeof localStorage !== 'undefined') {
          const bv = localStorage.getItem('wg_bottom_viz');
          bVizEnabled = bv != null ? Boolean(JSON.parse(bv)) : false;
        }
        this.sBottomVisualizer.checked = bVizEnabled;
        if (this.bgmPlayerView && typeof this.bgmPlayerView.setBottomVisualizerEnabled === 'function') {
          this.bgmPlayerView.setBottomVisualizerEnabled(bVizEnabled);
        }
      }
      if (this.companionBotModel) {
        const bst = this.companionBotModel.getState();
        if (this.sBotEnabled) this.sBotEnabled.checked = bst.enabled !== false;
        if (this.sBotIntervention) this.sBotIntervention.checked = bst.interventionEnabled !== false;
        if (this.sBotDance) this.sBotDance.checked = bst.danceEnabled !== false;
        if (this.sBotRoaming) this.sBotRoaming.checked = bst.roamingEnabled !== false;
        if (this.sBotProactive) this.sBotProactive.checked = bst.proactiveEnabled !== false;
      }
      if (this.settingsActiveUid && this.userProfileModel && typeof this.userProfileModel.getUserId === 'function') {
        this.settingsActiveUid.textContent = `Active ID: ${this.userProfileModel.getUserId()}`;
      }
      if (this.sLowFx && this.userProfileModel && typeof this.userProfileModel.isLowFx === 'function') {
        this.sLowFx.checked = this.userProfileModel.isLowFx();
      }
    } catch (_) {}
  }

  getLang() {
    return this.userProfileModel?.lang || 'vi';
  }

  open() {
    if (!this.dialog) return;
    const settings = this.storyModel.getSettings();
    const lang = this.getLang();

    // Ensure provider is one of the 3 supported
    let provider = settings.provider;
    if (!PROVIDER_CONFIG[provider]) {
      provider = 'gemini';
    }

    // Populate Providers
    this.populateProviders(provider);

    // Set Key value
    if (this.sKey) {
      this.sKey.value = settings.apiKey || settings.key || '';
      this.sKey.type = 'password';
      this.isKeyVisible = false;
      if (this.btnToggleKey) this.btnToggleKey.textContent = '👁️';
    }

    // Update Key Link Badge
    this.updateKeyHelpBadge(provider, lang);

    // Populate Models & Update Recommendation
    const selectedModel = settings.selectedModel || settings.model || PROVIDER_CONFIG[provider].defaultModel;
    this.populateModels(provider, selectedModel, lang);

    // Sync sound volume
    if (this.sVol && this.audioView) {
      this.sVol.value = Math.round(this.audioView.vol * 100);
    }
    this._syncAudioToggles();

    if (this.isSpaView) {
      if (typeof this.onNavigateTab === 'function') this.onNavigateTab('settings');
      return;
    }
    if (typeof this.dialog.showModal === 'function') {
      this.dialog.showModal();
    }
  }

  close() {
    if (this.isSpaView) return;
    if (this.dialog && this.dialog.open) {
      this.dialog.close();
    }
  }

  populateProviders(selectedProvider = 'gemini') {
    if (!this.sProv) return;
    this.sProv.replaceChildren(
      ...Object.values(PROVIDER_CONFIG).map(cfg => {
        const opt = document.createElement('option');
        opt.value = cfg.id;
        opt.textContent = cfg.id === 'gemini' ? `${cfg.name} (Default)` : cfg.name;
        if (cfg.id === selectedProvider) opt.selected = true;
        return opt;
      })
    );
  }

  updateKeyHelpBadge(providerId, lang = 'vi') {
    if (!this.sKeyHelp) return;
    const cfg = PROVIDER_CONFIG[providerId] || PROVIDER_CONFIG.gemini;
    const isVi = lang === 'vi';
    const helpPrefix = isVi ? cfg.keyHelpTextVi : cfg.keyHelpTextEn;

    this.sKeyHelp.replaceChildren();

    const span = document.createElement('span');
    span.className = 'api-help-text';
    span.textContent = `${helpPrefix} `;

    const link = document.createElement('a');
    link.className = 'api-link';
    link.href = cfg.keyUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = cfg.keyUrl;

    this.sKeyHelp.append(span, link);
  }

  populateModels(providerId, selectedModelId, lang = 'vi') {
    if (!this.sModel) return;
    const cfg = PROVIDER_CONFIG[providerId] || PROVIDER_CONFIG.gemini;
    const isVi = lang === 'vi';

    this.sModel.replaceChildren(
      ...cfg.models.map(m => {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = isVi ? m.labelVi : m.labelEn;
        if (m.id === selectedModelId) opt.selected = true;
        return opt;
      })
    );

    // If selectedModelId wasn't found in this provider's models, select the default model
    if (!cfg.models.some(m => m.id === selectedModelId)) {
      this.sModel.value = cfg.defaultModel;
    }

    // Update recommendation box
    this.updateModelRecommendation(providerId, this.sModel.value, lang);
  }

  updateModelRecommendation(providerId, modelId, lang = 'vi') {
    if (!this.sModelRec) return;
    const cfg = PROVIDER_CONFIG[providerId] || PROVIDER_CONFIG.gemini;
    const model = cfg.models.find(m => m.id === modelId) || cfg.models[0];
    const isVi = lang === 'vi';

    const titleText = isVi ? '💡 Gợi ý Mô hình:' : '💡 Model Recommendation:';
    const descText = isVi ? model.descVi : model.descEn;

    this.sModelRec.replaceChildren();

    const headDiv = document.createElement('div');
    headDiv.className = 'model-rec-header';
    headDiv.textContent = titleText;

    const bodyDiv = document.createElement('div');
    bodyDiv.className = 'model-rec-text';
    bodyDiv.textContent = descText;

    this.sModelRec.append(headDiv, bodyDiv);
  }

  applyLanguage(lang) {
    if (!this.dialog) return;
    if (!this.isSpaView && !this.dialog.open) return;
    const provider = this.sProv ? this.sProv.value : 'gemini';
    const selectedModel = this.sModel ? this.sModel.value : null;

    this.updateKeyHelpBadge(provider, lang);
    this.populateModels(provider, selectedModel, lang);
  }
}

export default SettingsView;
