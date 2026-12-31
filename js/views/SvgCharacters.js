/**
 * @file SvgCharacters.js
 * @description Minimalist Duolingo-style animated inline SVG human characters
 * using the WAY color palette (#1e1e2d, #2d1f47, #ffd700, #38bdf8).
 * Strictly NO external images and NO animal mascots.
 */

export function buildShopkeeperSvg() {
  return `<svg class="duo-svg duo-shopkeeper" viewBox="0 0 260 150" role="img" aria-label="Friendly human shopkeeper" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="shopGlow" cx="50%" cy="40%" r="55%">
      <stop offset="0%" stop-color="#ffd700" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#1e1e2d" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="apronGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffe066"/>
      <stop offset="100%" stop-color="#d97706"/>
    </linearGradient>
    <linearGradient id="counterGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#7c4a21"/>
      <stop offset="100%" stop-color="#4a2b12"/>
    </linearGradient>
  </defs>

  <ellipse cx="130" cy="82" rx="95" ry="58" fill="url(#shopGlow)"/>

  <!-- Decorative sparkles -->
  <g class="duo-particle" fill="#ffd700">
    <path d="M44 36l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
    <path d="M214 30l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#38bdf8"/>
    <circle cx="196" cy="54" r="2.2" fill="#ffd700"/>
  </g>

  <!-- Shopkeeper body with gentle bob -->
  <g class="duo-bob">
    <!-- Left waving arm -->
    <g class="duo-wave" style="transform-origin: 96px 76px;">
      <path d="M96 78 C80 70, 74 56, 70 46" stroke="#f5c6a5" stroke-width="11" stroke-linecap="round" fill="none"/>
      <circle cx="69" cy="44" r="7" fill="#f5c6a5"/>
      <path d="M96 78 L88 73" stroke="#2d1f47" stroke-width="13" stroke-linecap="round"/>
    </g>

    <!-- Right resting arm -->
    <path d="M164 78 C176 86, 178 96, 176 104" stroke="#f5c6a5" stroke-width="10" stroke-linecap="round" fill="none"/>

    <!-- Torso / Shirt -->
    <path d="M94 112 C94 74, 166 74, 166 112 Z" fill="#2d1f47" stroke="#38bdf8" stroke-width="2"/>
    <!-- Golden Apron -->
    <path d="M108 82 L152 82 L158 112 L102 112 Z" fill="url(#apronGrad)" stroke="#fef08a" stroke-width="1.5"/>
    <rect x="120" y="92" width="20" height="12" rx="4" fill="#b45309" opacity="0.45"/>

    <!-- Neck -->
    <rect x="122" y="64" width="16" height="14" rx="6" fill="#f5c6a5"/>

    <!-- Head -->
    <circle cx="130" cy="46" r="24" fill="#f8d2b8"/>
    <!-- Hair -->
    <path d="M105 44 C105 22, 155 22, 155 44 C149 34, 117 32, 105 44 Z" fill="#2b1b3d"/>
    <circle cx="144" cy="24" r="9" fill="#2b1b3d"/>
    <!-- Friendly gold headband -->
    <path d="M108 36 Q130 28 152 36" fill="none" stroke="#ffd700" stroke-width="3" stroke-linecap="round"/>

    <!-- Eyes (blink) -->
    <g class="duo-blink" style="transform-origin: 130px 46px;">
      <circle cx="121" cy="47" r="3.2" fill="#1e1e2d"/>
      <circle cx="139" cy="47" r="3.2" fill="#1e1e2d"/>
      <circle cx="122" cy="45.8" r="1" fill="#ffffff"/>
      <circle cx="140" cy="45.8" r="1" fill="#ffffff"/>
    </g>

    <!-- Rosy cheeks & smile -->
    <circle cx="114" cy="53" r="3.2" fill="#f472b6" opacity="0.45"/>
    <circle cx="146" cy="53" r="3.2" fill="#f472b6" opacity="0.45"/>
    <path d="M122 55 Q130 63 138 55" fill="none" stroke="#1e1e2d" stroke-width="2.4" stroke-linecap="round"/>
  </g>

  <!-- Rounded Wooden Counter -->
  <rect x="34" y="106" width="192" height="32" rx="12" fill="url(#counterGrad)" stroke="#ffd700" stroke-width="2"/>
  <rect x="44" y="114" width="172" height="6" rx="3" fill="#ffd700" opacity="0.22"/>

  <!-- Glowing Gem Jar on counter (left) -->
  <g transform="translate(58, 78)">
    <rect x="0" y="6" width="24" height="24" rx="8" fill="#0ea5e9" fill-opacity="0.35" stroke="#38bdf8" stroke-width="2"/>
    <rect x="4" y="1" width="16" height="6" rx="3" fill="#ffd700"/>
    <polygon points="12,11 18,18 12,25 6,18" fill="#38bdf8"/>
    <polygon points="12,13 15,18 12,22 9,18" fill="#e0f2fe" opacity="0.8"/>
  </g>

  <!-- Potion Bottle on counter (right) -->
  <g transform="translate(178, 79)">
    <rect x="7" y="0" width="10" height="8" rx="2" fill="#fde047"/>
    <circle cx="12" cy="18" r="11" fill="#a855f7" fill-opacity="0.55" stroke="#fde047" stroke-width="2"/>
    <path d="M5 20 Q12 14 19 20 A10 10 0 0 1 5 20 Z" fill="#ffd700" opacity="0.65"/>
    <circle cx="9" cy="15" r="2" fill="#ffffff" opacity="0.7"/>
  </g>
</svg>`;
}

export function buildAdventurerSvg() {
  return `<svg class="duo-svg duo-adventurer" viewBox="0 0 260 150" role="img" aria-label="Cheerful human adventurer guide" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="questGlow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#1e1e2d" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <ellipse cx="130" cy="80" rx="95" ry="56" fill="url(#questGlow)"/>

  <!-- Reward sparkles -->
  <g class="duo-particle" fill="#ffd700">
    <path d="M52 38l2.2 5.5 5.5 2.2-5.5 2.2-2.2 5.5-2.2-5.5-5.5-2.2 5.5-2.2z"/>
    <circle cx="206" cy="40" r="3" fill="#38bdf8"/>
    <path d="M214 68l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z"/>
  </g>

  <!-- Compact Quest Scroll beside adventurer -->
  <g transform="translate(160, 56)" class="duo-bob">
    <rect x="0" y="6" width="46" height="58" rx="8" fill="#fef3c7" stroke="#d97706" stroke-width="2.2"/>
    <rect x="-4" y="2" width="54" height="9" rx="4.5" fill="#d97706"/>
    <rect x="-4" y="60" width="54" height="9" rx="4.5" fill="#d97706"/>
    <line x1="9" y1="22" x2="37" y2="22" stroke="#92400e" stroke-width="2.6" stroke-linecap="round"/>
    <line x1="9" y1="32" x2="33" y2="32" stroke="#92400e" stroke-width="2.6" stroke-linecap="round"/>
    <line x1="9" y1="42" x2="29" y2="42" stroke="#92400e" stroke-width="2.6" stroke-linecap="round"/>
    <!-- Gold star seal -->
    <polygon points="34,47 36,52 41,52 37,55 38.5,60 34,57 29.5,60 31,55 27,52 32,52" fill="#ffd700" stroke="#92400e" stroke-width="0.9"/>
  </g>

  <!-- Adventurer body with subtle bounce -->
  <g class="duo-bob">
    <!-- Cape -->
    <path d="M78 86 L60 132 L134 132 L116 86 Z" fill="#0284c7" stroke="#38bdf8" stroke-width="1.5"/>
    <!-- Torso -->
    <path d="M68 134 C68 86, 134 86, 134 134 Z" fill="#2d1f47" stroke="#ffd700" stroke-width="2"/>
    <!-- Crossbody adventurer strap -->
    <line x1="78" y1="92" x2="126" y2="128" stroke="#ffd700" stroke-width="5" stroke-linecap="round"/>
    <circle cx="102" cy="110" r="5" fill="#38bdf8" stroke="#fef08a" stroke-width="1.5"/>

    <!-- Neck -->
    <rect x="93" y="72" width="16" height="14" rx="6" fill="#f5c6a5"/>

    <!-- Head (gentle nod) -->
    <g class="duo-nod" style="transform-origin: 101px 64px;">
      <circle cx="101" cy="52" r="24" fill="#f8d2b8"/>
      <!-- Adventurer beret/cap & hair -->
      <path d="M76 48 C78 26, 124 26, 126 48 Z" fill="#1e293b"/>
      <path d="M72 39 C78 18, 124 16, 132 34 L126 40 C110 32, 86 34, 72 39 Z" fill="#2d1f47" stroke="#ffd700" stroke-width="2"/>
      <circle cx="122" cy="24" r="4" fill="#ffd700"/>

      <!-- Eyes (blink) -->
      <g class="duo-blink" style="transform-origin: 101px 52px;">
        <circle cx="92" cy="53" r="3.2" fill="#1e1e2d"/>
        <circle cx="110" cy="53" r="3.2" fill="#1e1e2d"/>
        <circle cx="93" cy="51.8" r="1" fill="#ffffff"/>
        <circle cx="111" cy="51.8" r="1" fill="#ffffff"/>
      </g>

      <!-- Cheerful smile -->
      <circle cx="85" cy="59" r="3" fill="#f472b6" opacity="0.4"/>
      <circle cx="117" cy="59" r="3" fill="#f472b6" opacity="0.4"/>
      <path d="M93 62 Q101 70 109 62" fill="none" stroke="#1e1e2d" stroke-width="2.4" stroke-linecap="round"/>
    </g>
  </g>
</svg>`;
}

export function buildClashChallengersSvg() {
  return `<svg class="duo-svg duo-clash" viewBox="0 0 320 150" role="img" aria-label="Two human challengers facing each other" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="spotCyan" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="spotGold" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#ffd700" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="#ffd700" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vsBadgeGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="50%" stop-color="#ffd700"/>
      <stop offset="100%" stop-color="#f59e0b"/>
    </linearGradient>
  </defs>

  <!-- Spotlights -->
  <ellipse class="duo-spot-pulse" cx="76" cy="78" rx="68" ry="60" fill="url(#spotCyan)"/>
  <ellipse class="duo-spot-pulse" cx="244" cy="78" rx="68" ry="60" fill="url(#spotGold)" style="animation-delay:0.8s"/>

  <!-- Energy particles -->
  <g class="duo-particle">
    <circle cx="136" cy="40" r="2.6" fill="#38bdf8"/>
    <circle cx="184" cy="42" r="2.6" fill="#ffd700"/>
    <circle cx="138" cy="112" r="2.2" fill="#ffd700"/>
    <circle cx="182" cy="110" r="2.2" fill="#38bdf8"/>
  </g>

  <!-- Left Challenger (Cyan) -->
  <g class="duo-sway-left" style="transform-origin: 76px 136px;">
    <path d="M36 138 C36 90, 116 90, 116 138 Z" fill="#0f2942" stroke="#38bdf8" stroke-width="2.5"/>
    <path d="M62 94 L76 116 L90 94" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
    <circle cx="76" cy="58" r="24" fill="#f3c6a5"/>
    <path d="M52 54 C52 30, 100 30, 100 54 L94 44 L76 40 L58 46 Z" fill="#0ea5e9"/>
    <g class="duo-blink" style="transform-origin: 82px 58px;">
      <circle cx="80" cy="58" r="3" fill="#0f172a"/>
      <circle cx="92" cy="58" r="3" fill="#0f172a"/>
    </g>
    <path d="M80 68 Q86 65 92 68" fill="none" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round"/>
  </g>

  <!-- Right Challenger (Gold) -->
  <g class="duo-sway-right" style="transform-origin: 244px 136px;">
    <path d="M204 138 C204 90, 284 90, 284 138 Z" fill="#3b2609" stroke="#ffd700" stroke-width="2.5"/>
    <path d="M230 94 L244 116 L258 94" fill="none" stroke="#ffd700" stroke-width="2.5"/>
    <circle cx="244" cy="58" r="24" fill="#e8b896"/>
    <path d="M220 54 C220 28, 268 28, 268 54 L262 44 L244 38 L226 44 Z" fill="#2d1f47" stroke="#ffd700" stroke-width="1.5"/>
    <g class="duo-blink" style="transform-origin: 238px 58px;">
      <circle cx="228" cy="58" r="3" fill="#0f172a"/>
      <circle cx="240" cy="58" r="3" fill="#0f172a"/>
    </g>
    <path d="M228 68 Q234 65 240 68" fill="none" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round"/>
  </g>

  <!-- Central VS Emblem -->
  <g class="duo-vs-glow" transform="translate(160, 74)">
    <polygon points="0,-32 28,-16 28,16 0,32 -28,16 -28,-16" fill="#1e1e2d" stroke="url(#vsBadgeGrad)" stroke-width="3.5"/>
    <text x="0" y="7" text-anchor="middle" fill="#ffd700" font-family="'Fredoka', 'Be Vietnam Pro', sans-serif" font-weight="800" font-size="22" letter-spacing="1">VS</text>
  </g>
</svg>`;
}
