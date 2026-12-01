/* ============================================================================
   SPACESONG ROGUE · Illustrated SVG Artwork & Hand-Inked Stamp Library
   Hand-crafted multi-tone icons, parchment ink stamps, card art, event scenes,
   merchant portrait, campfire hearth, and title astrolabe crest.
   ============================================================================ */
(function () {
  'use strict';
  const R = (window.Rogue = window.Rogue || {});

  /* ---------- Small Crisp Multi-tone UI Icons ---------- */
  const MISC_SVGS = {
    scrap: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#9a6b28" stroke="#221508" stroke-width="1.6"/>
      <circle cx="12" cy="12" r="7" fill="#e5b963" stroke="#704a16" stroke-width="1.2"/>
      <polygon points="12,7 16,12 12,17 8,12" fill="#fff0be" stroke="#7a5118" stroke-width="1.1"/>
    </svg>`,
    ore: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <polygon points="12,2.5 19.5,8.5 16.5,20.5 7.5,20.5 4.5,8.5" fill="#5e4696" stroke="#181228" stroke-width="1.6"/>
      <polygon points="12,2.5 19.5,8.5 12,12.5 4.5,8.5" fill="#b49cf7" opacity=".88"/>
      <polygon points="12,12.5 16.5,20.5 7.5,20.5" fill="#3a2863" opacity=".75"/>
    </svg>`,
    fuel: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5C16.5 8 19 11.4 19 14.8a7 7 0 1 1-14 0C5 11.4 7.5 8 12 2.5z" fill="#3d8393" stroke="#102229" stroke-width="1.6"/>
      <path d="M12 5.2c2.5 3.8 4 6.5 4 9.2a4 4 0 0 1-5 3.8c1.7-1.1 2.2-3.4 1-6.5z" fill="#9fe3f0" opacity=".85"/>
    </svg>`,
    hull: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5l8 3.2v6.2c0 5-3.4 8.6-8 9.9-4.6-1.3-8-4.9-8-9.9V5.7l8-3.2z" fill="#9a3140" stroke="#220a0e" stroke-width="1.6"/>
      <path d="M12 5l5.5 2.2v4.6c0 3.6-2.2 6.2-5.5 7.4z" fill="#d95b6b" opacity=".55"/>
      <path d="M9 11.5h6M12 8.5v6" stroke="#fff0f2" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    repair: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M14.8 5.2a4.3 4.3 0 0 0-5.4 5.5L3.8 16.3l3.9 3.9 5.6-5.6a4.3 4.3 0 0 0 5.5-5.4l-2.6 2.6-2.9-2.9z" fill="#77b88b" stroke="#122719" stroke-width="1.6" stroke-linejoin="round"/>
      <circle cx="6.8" cy="17.2" r="1.1" fill="#e9fff0"/>
    </svg>`,
    data: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="2" fill="#d7c299" stroke="#2f2113" stroke-width="1.6"/>
      <path d="M7.5 8h9M7.5 11.5h6M7.5 15h8.5" stroke="#5b3f22" stroke-width="1.6" stroke-linecap="round"/>
      <circle cx="16.5" cy="16.5" r="2.2" fill="#a83242"/>
    </svg>`,
    map: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <polygon points="3,5.5 9,3.5 15,5.5 21,3.5 21,18.5 15,20.5 9,18.5 3,20.5" fill="#dfd0ae" stroke="#2c1d10" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M9 3.5v15M15 5.5v15" stroke="#7d603e" stroke-width="1.3"/>
      <circle cx="12" cy="11.5" r="2.2" fill="#b43a47"/>
    </svg>`,
    ship: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 10.5h13.5l5.5 1.5-5.5 1.5H2.5l2.2-1.5z" fill="#e0b974" stroke="#22170b" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M7 7.5h6l2 3H7z" fill="#a87c3e" stroke="#22170b" stroke-width="1.3"/>
    </svg>`,
    radar: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#233042" stroke="#c9974c" stroke-width="1.6"/>
      <circle cx="12" cy="12" r="5" fill="none" stroke="#85b5c2" stroke-width="1.2" opacity=".7"/>
      <path d="M12 12l5.8-5.8M12 3v3M12 18v3" stroke="#f1cf87" stroke-width="1.6" stroke-linecap="round"/>
    </svg>`,
    gear: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="7" fill="#5e6577" stroke="#181b24" stroke-width="1.6"/>
      <circle cx="12" cy="12" r="3" fill="#e5c17b" stroke="#261c0c" stroke-width="1.4"/>
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="#c9974c" stroke-width="2" stroke-linecap="round"/>
    </svg>`,
    close: `<svg class="ss-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  };

  /* ---------- Illustrated Module Medallions & Card Art ---------- */
  const MODULE_ART = {
    cargo: {
      bg: '#233442', rim: '#c9974c',
      inner: `
        <radialGradient id="g-cargo" cx="50%" cy="35%" r="65%"><stop offset="0%" stop-color="#4e798c"/><stop offset="100%" stop-color="#192530"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-cargo)"/>
        <path d="M16 70h88" stroke="#0d141b" stroke-width="4" opacity=".5"/>
        <rect x="24" y="24" width="72" height="44" rx="5" fill="#9a6e38" stroke="#1e1308" stroke-width="3"/>
        <rect x="28" y="28" width="64" height="14" rx="2" fill="#c79553" stroke="#36220e" stroke-width="1.8"/>
        <rect x="38" y="22" width="10" height="48" fill="#5a4938" stroke="#1e1308" stroke-width="2"/>
        <rect x="72" y="22" width="10" height="48" fill="#5a4938" stroke="#1e1308" stroke-width="2"/>
        <rect x="52" y="38" width="16" height="12" rx="2" fill="#f3d286" stroke="#241607" stroke-width="2"/>
        <circle cx="60" cy="44" r="2.2" fill="#241607"/>
      `,
    },
    armor: {
      bg: '#2c2732', rim: '#b88b58',
      inner: `
        <radialGradient id="g-armor" cx="50%" cy="30%" r="70%"><stop offset="0%" stop-color="#5d4c63"/><stop offset="100%" stop-color="#1a1622"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-armor)"/>
        <path d="M60 12l34 12v22c0 18-13 30-34 36-21-6-34-18-34-36V24l34-12z" fill="#6f7889" stroke="#14151c" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M60 18l27 9.5v17.5c0 14-10 23-27 28V18z" fill="#8f99ad" opacity=".65"/>
        <path d="M60 12l34 12v22c0 18-13 30-34 36-21-6-34-18-34-36V24l34-12z" fill="none" stroke="#e2b46b" stroke-width="2" transform="scale(.86) translate(9.8 7.5)"/>
        <circle cx="60" cy="43" r="8" fill="#d99f4c" stroke="#24170a" stroke-width="2.2"/>
      `,
    },
    emp: {
      bg: '#241e3b', rim: '#9f83dc',
      inner: `
        <radialGradient id="g-emp" cx="50%" cy="45%" r="60%"><stop offset="0%" stop-color="#694bb0"/><stop offset="100%" stop-color="#18122b"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-emp)"/>
        <circle cx="60" cy="45" r="28" fill="none" stroke="#b99df8" stroke-width="2" stroke-dasharray="5 4" opacity=".7"/>
        <circle cx="60" cy="45" r="19" fill="none" stroke="#7fe0ef" stroke-width="2.2" opacity=".85"/>
        <rect x="47" y="54" width="26" height="16" rx="3" fill="#6a5232" stroke="#181108" stroke-width="2.5"/>
        <rect x="52" y="28" width="16" height="27" rx="3" fill="#c9954c" stroke="#1b1207" stroke-width="2.5"/>
        <path d="M52 35h16M52 42h16M52 49h16" stroke="#422a11" stroke-width="2.2"/>
        <circle cx="60" cy="23" r="7" fill="#a2f0ff" stroke="#182b3b" stroke-width="2.4"/>
        <path d="M32 28l12 8M88 28l-12 8M28 52l14-4M92 52l-14-4" stroke="#e4d6ff" stroke-width="2.4" stroke-linecap="round"/>
      `,
    },
    laser: {
      bg: '#321822', rim: '#d26273',
      inner: `
        <radialGradient id="g-laser" cx="65%" cy="45%" r="65%"><stop offset="0%" stop-color="#87293c"/><stop offset="100%" stop-color="#1d0d14"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-laser)"/>
        <path d="M18 54h42l12-18v30l-12-12H18z" fill="#62697a" stroke="#160c10" stroke-width="3" stroke-linejoin="round"/>
        <rect x="26" y="42" width="24" height="10" rx="2" fill="#c48f48" stroke="#1b1208" stroke-width="2"/>
        <polygon points="72,34 84,45 72,56" fill="#ff7d8e" stroke="#2b0c12" stroke-width="2.2"/>
        <path d="M84 45h28" stroke="#ffb3be" stroke-width="5" stroke-linecap="round"/>
        <path d="M84 45h28" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>
        <path d="M84 36l14-9M84 54l14 9" stroke="#ff6c7d" stroke-width="2" stroke-linecap="round"/>
      `,
    },
    engine: {
      bg: '#2c1e16', rim: '#e09248',
      inner: `
        <radialGradient id="g-eng" cx="72%" cy="48%" r="65%"><stop offset="0%" stop-color="#9e5322"/><stop offset="100%" stop-color="#1a120f"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-eng)"/>
        <path d="M72 34c18-3 28 5 34 11-8 8-18 14-34 11z" fill="#ff963f" stroke="#2a1106" stroke-width="2"/>
        <path d="M72 39c11-1 18 3 22 6-5 4-11 7-22 6z" fill="#fff0ab"/>
        <path d="M22 33h34l16-8v40l-16-8H22z" fill="#697182" stroke="#141114" stroke-width="3" stroke-linejoin="round"/>
        <rect x="30" y="37" width="20" height="16" rx="2" fill="#cc9349" stroke="#22160a" stroke-width="2"/>
        <path d="M58 28v34" stroke="#1b181c" stroke-width="3"/>
      `,
    },
    radiator: {
      bg: '#34241a', rim: '#d9964f',
      inner: `
        <radialGradient id="g-rad" cx="50%" cy="50%" r="62%"><stop offset="0%" stop-color="#a85525"/><stop offset="100%" stop-color="#1e1310"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-rad)"/>
        <rect x="26" y="20" width="68" height="50" rx="5" fill="#463a35" stroke="#160f0c" stroke-width="3"/>
        <g stroke="#e0a458" stroke-width="4.5" stroke-linecap="round">
          <path d="M36 27v36M48 27v36M60 27v36M72 27v36M84 27v36"/>
        </g>
        <circle cx="60" cy="45" r="11" fill="#ffbe69" stroke="#2e1608" stroke-width="2.5" opacity=".92"/>
        <path d="M22 45h76" stroke="#1b110d" stroke-width="2.5"/>
      `,
    },
    intimidate: {
      bg: '#301722', rim: '#c75b69',
      inner: `
        <radialGradient id="g-int" cx="38%" cy="48%" r="64%"><stop offset="0%" stop-color="#7c2839"/><stop offset="100%" stop-color="#180d14"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-int)"/>
        <path d="M26 52V38l30-15v44L26 52z" fill="#b48341" stroke="#1d110a" stroke-width="3" stroke-linejoin="round"/>
        <path d="M56 23l10-5v54l-10-5z" fill="#e6b768" stroke="#1d110a" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M74 34c8 6 8 16 0 22M84 26c13 11 13 27 0 38M94 19c17 16 17 36 0 52" fill="none" stroke="#f07b8a" stroke-width="3.2" stroke-linecap="round"/>
      `,
    },
    refinery: {
      bg: '#2c2519', rim: '#d9a44b',
      inner: `
        <radialGradient id="g-ref" cx="50%" cy="55%" r="64%"><stop offset="0%" stop-color="#7d5d28"/><stop offset="100%" stop-color="#18140d"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-ref)"/>
        <path d="M28 70V34l16-12h32l16 12v36z" fill="#686d7a" stroke="#14110f" stroke-width="3" stroke-linejoin="round"/>
        <path d="M40 70V46h40v24z" fill="#2c1d13" stroke="#14110f" stroke-width="2.4"/>
        <path d="M44 70c4-11 10-16 16-16s12 5 16 16z" fill="#f7be59"/>
        <circle cx="60" cy="34" r="6" fill="#d9a14a" stroke="#1d130a" stroke-width="2"/>
        <path d="M20 71h80" stroke="#c9974c" stroke-width="3" stroke-linecap="round"/>
      `,
    },
    drone: {
      bg: '#1c2a3a', rim: '#74b9c8',
      inner: `
        <radialGradient id="g-drn" cx="50%" cy="40%" r="65%"><stop offset="0%" stop-color="#3a5d73"/><stop offset="100%" stop-color="#121a24"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-drn)"/>
        <path d="M24 26l22 14M96 26L74 40M24 64l22-14M96 64L74 50" stroke="#c9974c" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="22" cy="24" rx="10" ry="3.5" fill="#9de1ee" stroke="#16232c" stroke-width="1.8"/>
        <ellipse cx="98" cy="24" rx="10" ry="3.5" fill="#9de1ee" stroke="#16232c" stroke-width="1.8"/>
        <ellipse cx="22" cy="66" rx="10" ry="3.5" fill="#9de1ee" stroke="#16232c" stroke-width="1.8"/>
        <ellipse cx="98" cy="66" rx="10" ry="3.5" fill="#9de1ee" stroke="#16232c" stroke-width="1.8"/>
        <circle cx="60" cy="45" r="16" fill="#707889" stroke="#13171f" stroke-width="3"/>
        <circle cx="60" cy="45" r="7" fill="#ffe194" stroke="#241a0b" stroke-width="2.2"/>
      `,
    },
    decoy: {
      bg: '#1e283b', rim: '#93a6e8',
      inner: `
        <radialGradient id="g-dec" cx="50%" cy="45%" r="62%"><stop offset="0%" stop-color="#4e5d99"/><stop offset="100%" stop-color="#141928"/></radialGradient>
        <rect width="120" height="90" fill="url(#g-dec)"/>
        <polygon points="60,15 80,45 60,75 40,45" fill="#7fd8e8" stroke="#151b2a" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="60,15 80,45 60,45" fill="#d9f9ff" opacity=".82"/>
        <polygon points="60,45 80,45 60,75" fill="#4e93aa" opacity=".85"/>
        <path d="M26 30c-7 10-7 20 0 30M94 30c7 10 7 20 0 30" fill="none" stroke="#c3b4ff" stroke-width="3" stroke-linecap="round"/>
        <circle cx="60" cy="45" r="5" fill="#fff5d1" stroke="#1e2438" stroke-width="2"/>
      `,
    },
  };

  /* ---------- Hand-Inked Parchment Map Node Stamps (Slay the Spire look) ---------- */
  const MAP_STAMP_SVGS = {
    combat: `<svg viewBox="0 0 40 40" class="stamp-svg" aria-hidden="true">
      <g stroke="#241810" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 31L29 9l3 1-1 3L11 33z" fill="#b7554d"/>
        <path d="M7 25l8 8" stroke-width="2.6"/>
        <path d="M31 31L11 9l-3 1 1 3L29 33z" fill="#78808f"/>
        <path d="M33 25l-8 8" stroke-width="2.6"/>
      </g>
    </svg>`,
    gather: `<svg viewBox="0 0 40 40" class="stamp-svg" aria-hidden="true">
      <g stroke="#241810" stroke-width="2.2" stroke-linejoin="round">
        <polygon points="20,6 30,15 26,32 14,32 10,15" fill="#4f998f"/>
        <polygon points="20,6 30,15 20,20 10,15" fill="#94ddd0"/>
        <polygon points="10,15 20,20 14,32" fill="#3a6e6a"/>
        <path d="M8 33h24" stroke-width="2.4" stroke-linecap="round"/>
      </g>
    </svg>`,
    rest: `<svg viewBox="0 0 40 40" class="stamp-svg" aria-hidden="true">
      <g stroke="#241810" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M10 31l20-6M10 25l20 6" stroke="#614228" stroke-width="3.2"/>
        <path d="M20 7c5 5.5 8 10 8 14.5a8 8 0 0 1-16 0c0-3.8 2.2-7.5 4.2-9.8.6 2.2 1.8 3.2 2.8 3.5-1-3.2 0-6.2 1-8.2z" fill="#de6f2f"/>
        <path d="M20 15c2.2 2.5 3.6 4.7 3.6 7a3.6 3.6 0 0 1-7.2 0c0-2 1.3-4.3 3.6-7z" fill="#f7cb60"/>
      </g>
    </svg>`,
    shop: `<svg viewBox="0 0 40 40" class="stamp-svg" aria-hidden="true">
      <g stroke="#241810" stroke-width="2.2" stroke-linejoin="round">
        <path d="M15 11l-2-4h14l-2 4z" fill="#c98e40"/>
        <path d="M14 11h12c4 4 6 9 5 16-1 4-5 6-11 6s-10-2-11-6c-1-7 1-12 5-16z" fill="#d9a14e"/>
        <path d="M13 13h14" stroke="#722929" stroke-width="2.5"/>
        <circle cx="20" cy="22" r="4.5" fill="#f4d88c"/>
      </g>
    </svg>`,
    event: `<svg viewBox="0 0 40 40" class="stamp-svg" aria-hidden="true">
      <circle cx="20" cy="20" r="14" fill="rgba(110,82,148,0.16)" stroke="#3e2d5c" stroke-width="2" stroke-dasharray="3.5 2.5"/>
      <path d="M15 15.5a5.2 5.2 0 1 1 7.8 4.5c-1.8 1-2.8 2-2.8 4.2v1" fill="none" stroke="#2a1d3d" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="20" cy="30" r="2.2" fill="#8f3045"/>
    </svg>`,
    elite: `<svg viewBox="0 0 40 40" class="stamp-svg" aria-hidden="true">
      <g stroke="#221216" stroke-width="2.2" stroke-linejoin="round">
        <path d="M8 10l4 9M32 10l-4 9" stroke-width="3" stroke-linecap="round"/>
        <path d="M12 16l8-6 8 6v9c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10z" fill="#9c3545"/>
        <path d="M15 20l5-3.5 5 3.5v4.5c0 2.8-2 5-5 6-3-1-5-3.2-5-6z" fill="#e5b868"/>
      </g>
    </svg>`,
    boss: `<svg viewBox="0 0 64 64" class="stamp-svg boss" aria-hidden="true">
      <g stroke="#221113" stroke-width="2.8" stroke-linejoin="round">
        <path d="M10 14l9 14M54 14l-9 14M18 8l6 15M46 8l-6 15" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M15 26c0-9 7.5-15 17-15s17 6 17 15c0 7-3 12-6 15v8H21v-8c-3-3-6-8-6-15z" fill="#b43b49"/>
        <path d="M21 27c0-6 5-10 11-10s11 4 11 10v16H21z" fill="#e6cfa4"/>
        <circle cx="26.5" cy="29" r="3.2" fill="#221113"/>
        <circle cx="37.5" cy="29" r="3.2" fill="#221113"/>
        <path d="M29 37l3-3 3 3z" fill="#221113"/>
        <path d="M25 43v5M32 43v5M39 43v5" stroke-width="2.4"/>
      </g>
    </svg>`,
  };

  /* ---------- Illustrated Ship Hull Profiles ---------- */
  const HULL_ART = {
    tug: `<svg viewBox="0 0 110 56" class="hull-art-svg" aria-hidden="true">
      <rect x="14" y="20" width="54" height="18" rx="4" fill="#8b693c" stroke="#18120a" stroke-width="2.5"/>
      <polygon points="68,20 94,25 94,33 68,38" fill="#c7954f" stroke="#18120a" stroke-width="2.5"/>
      <rect x="30" y="12" width="22" height="9" rx="2" fill="#5d7887" stroke="#18120a" stroke-width="2.2"/>
      <path d="M10 23l-6 5 6 5z" fill="#f39c44"/>
      <circle cx="77" cy="29" r="3.2" fill="#ffe6a8" stroke="#18120a" stroke-width="1.6"/>
    </svg>`,
    courier: `<svg viewBox="0 0 110 56" class="hull-art-svg" aria-hidden="true">
      <path d="M14 28l20-12 36-3 28 15-28 15-36-3z" fill="#4f6c88" stroke="#121824" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M28 16l-10-9h16l10 8M28 40l-10 9h16l10-8" fill="#c9974c" stroke="#121824" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="56,22 80,28 56,34" fill="#9de0ed" stroke="#121824" stroke-width="1.8"/>
      <path d="M12 24l-8 4 8 4z" fill="#ffbe6a"/>
    </svg>`,
    hauler: `<svg viewBox="0 0 110 56" class="hull-art-svg" aria-hidden="true">
      <rect x="16" y="13" width="58" height="30" rx="4" fill="#63536b" stroke="#16101b" stroke-width="2.5"/>
      <rect x="24" y="18" width="18" height="20" rx="2" fill="#c48f48" stroke="#16101b" stroke-width="2"/>
      <rect x="46" y="18" width="18" height="20" rx="2" fill="#c48f48" stroke="#16101b" stroke-width="2"/>
      <polygon points="74,17 97,23 97,33 74,39" fill="#939cad" stroke="#16101b" stroke-width="2.5"/>
      <path d="M12 19l-6 4 6 4zM12 29l-6 4 6 4z" fill="#f39c44"/>
    </svg>`,
  };

  /* ---------- Bespoke Storybook Event Illustrations (Slay the Spire / Chrono Ark style) ---------- */
  const EVENT_SCENES = {
    distress: `<svg viewBox="0 0 280 340" class="event-scene-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ev-bg-1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#171429"/><stop offset="60%" stop-color="#2c1d34"/><stop offset="100%" stop-color="#14111c"/></linearGradient>
        <radialGradient id="ev-beacon" cx="62%" cy="42%" r="48%"><stop offset="0%" stop-color="#ee6d7b" stop-opacity=".62"/><stop offset="55%" stop-color="#9e3148" stop-opacity=".22"/><stop offset="100%" stop-color="#14111c" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="280" height="340" fill="url(#ev-bg-1)"/>
      <circle cx="174" cy="142" r="120" fill="url(#ev-beacon)"/>
      <g fill="#f0d9ab" opacity=".7"><circle cx="42" cy="48" r="1.4"/><circle cx="96" cy="30" r="1.8"/><circle cx="220" cy="54" r="1.5"/><circle cx="242" cy="108" r="1.2"/><circle cx="52" cy="190" r="1.5"/><circle cx="235" cy="240" r="1.7"/></g>
      <circle cx="174" cy="142" r="54" fill="none" stroke="#ee7483" stroke-width="1.5" stroke-dasharray="6 6" opacity=".45"/>
      <circle cx="174" cy="142" r="82" fill="none" stroke="#ee7483" stroke-width="1.2" stroke-dasharray="4 8" opacity=".28"/>
      <g transform="translate(34,112) rotate(-14)">
        <path d="M18 46h118l38 14-38 14H18l10-14z" fill="#464b5f" stroke="#120e18" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M52 28h46l8 18H44z" fill="#63536b" stroke="#120e18" stroke-width="2.8"/>
        <path d="M76 46l-18 28M96 46l12 28" stroke="#120e18" stroke-width="3"/>
        <circle cx="136" cy="44" r="7" fill="#ff7382" stroke="#22080d" stroke-width="2.5"/>
        <circle cx="136" cy="44" r="2.6" fill="#fff2f4"/>
      </g>
      <ellipse cx="98" cy="252" rx="30" ry="12" fill="#32384a" stroke="#100d15" stroke-width="2.6"/>
      <ellipse cx="198" cy="276" rx="18" ry="8" fill="#4f4259" stroke="#100d15" stroke-width="2.4"/>
      <path d="M0 308c68-22 140-10 280 8v24H0z" fill="#0d0a12"/>
    </svg>`,
    blackbox: `<svg viewBox="0 0 280 340" class="event-scene-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ev-bg-2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#131929"/><stop offset="65%" stop-color="#222b42"/><stop offset="100%" stop-color="#0f121b"/></linearGradient>
        <radialGradient id="ev-gold" cx="50%" cy="46%" r="44%"><stop offset="0%" stop-color="#f3c778" stop-opacity=".55"/><stop offset="100%" stop-color="#131929" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="280" height="340" fill="url(#ev-bg-2)"/>
      <circle cx="140" cy="158" r="112" fill="url(#ev-gold)"/>
      <g fill="#ebd8b2" opacity=".65"><circle cx="38" cy="60" r="1.5"/><circle cx="212" cy="44" r="1.8"/><circle cx="240" cy="170" r="1.4"/><circle cx="48" cy="235" r="1.6"/></g>
      <path d="M58 214c16-42 64-78 148-42" fill="none" stroke="#75b8c7" stroke-width="2" stroke-dasharray="5 5" opacity=".55"/>
      <path d="M40 245l45-22 36 12-18 32-52 8z" fill="#32394a" stroke="#101219" stroke-width="2.8"/>
      <path d="M180 230l48-15 26 28-36 22z" fill="#2a303f" stroke="#101219" stroke-width="2.8"/>
      <g transform="translate(82,98)">
        <polygon points="58,10 106,36 106,92 58,118 10,92 10,36" fill="#2a2f3d" stroke="#101118" stroke-width="3.4" stroke-linejoin="round"/>
        <polygon points="58,10 106,36 58,62 10,36" fill="#464d61" stroke="#101118" stroke-width="2.6"/>
        <polygon points="10,36 58,62 58,118 10,92" fill="#202431"/>
        <rect x="44" y="42" width="28" height="22" rx="3" transform="rotate(-12 58 53)" fill="#f2ca78" stroke="#241608" stroke-width="2.4"/>
        <path d="M58 62l-2 56" stroke="#c9974c" stroke-width="2.5"/>
        <path d="M74 68l22-12M74 84l22-12" stroke="#9be5f2" stroke-width="3" stroke-linecap="round"/>
      </g>
    </svg>`,
    reactor: `<svg viewBox="0 0 280 340" class="event-scene-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ev-bg-3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#111d24"/><stop offset="60%" stop-color="#1a313a"/><stop offset="100%" stop-color="#0d1318"/></linearGradient>
        <radialGradient id="ev-core" cx="50%" cy="52%" r="42%"><stop offset="0%" stop-color="#8cf2d4" stop-opacity=".75"/><stop offset="52%" stop-color="#48a5b5" stop-opacity=".28"/><stop offset="100%" stop-color="#0d1318" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="280" height="340" fill="url(#ev-bg-3)"/>
      <circle cx="140" cy="176" r="115" fill="url(#ev-core)"/>
      <path d="M52 290V78l44-24h88l44 24v212z" fill="#25313d" stroke="#0d1318" stroke-width="3.4"/>
      <path d="M84 290V116h112v174z" fill="#16212b" stroke="#0d1318" stroke-width="2.8"/>
      <rect x="112" y="128" width="56" height="94" rx="26" fill="#4cb5b3" stroke="#0f1d22" stroke-width="3"/>
      <ellipse cx="140" cy="174" rx="18" ry="32" fill="#c9fff2" opacity=".85"/>
      <path d="M98 148h84M98 202h84" stroke="#c9974c" stroke-width="4" stroke-linecap="round"/>
      <path d="M62 110l18 24M218 110l-18 24M68 250l28-14M212 250l-28-14" stroke="#e39246" stroke-width="3" stroke-linecap="round"/>
      <rect x="34" y="286" width="212" height="24" fill="#151b22" stroke="#0a0d12" stroke-width="2.8"/>
    </svg>`,
    container: `<svg viewBox="0 0 280 340" class="event-scene-svg" aria-hidden="true">
      <defs>
        <linearGradient id="ev-bg-4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#191622"/><stop offset="65%" stop-color="#2c2420"/><stop offset="100%" stop-color="#131012"/></linearGradient>
      </defs>
      <rect width="280" height="340" fill="url(#ev-bg-4)"/>
      <g fill="#f0d9ab" opacity=".6"><circle cx="48" cy="48" r="1.5"/><circle cx="195" cy="36" r="1.6"/><circle cx="242" cy="96" r="1.4"/><circle cx="38" cy="252" r="1.7"/></g>
      <path d="M22 68l98 62M256 76l-90 58M36 286l76-78M246 278l-68-74" stroke="#7d6447" stroke-width="3" stroke-dasharray="8 5"/>
      <g transform="translate(52,102) rotate(-6)">
        <rect x="10" y="18" width="152" height="96" rx="8" fill="#6f5336" stroke="#181009" stroke-width="3.6"/>
        <rect x="20" y="28" width="132" height="76" rx="4" fill="#8b6944" stroke="#291a0d" stroke-width="2.2"/>
        <path d="M46 18v96M126 18v96" stroke="#454a59" stroke-width="8"/>
        <path d="M46 18v96M126 18v96" stroke="#181009" stroke-width="2"/>
        <rect x="74" y="48" width="24" height="32" rx="4" fill="#e5b865" stroke="#1e1307" stroke-width="2.8"/>
        <circle cx="86" cy="64" r="4" fill="#241608"/>
      </g>
    </svg>`,
  };

  let uidSeq = 0;
  function uniquifySvg(svg) {
    const tag = 'u' + (++uidSeq) + '_';
    return svg.replace(/id="([^"]+)"/g, (_, id) => `id="${tag}${id}"`)
              .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${tag}${id})`);
  }

  function merchantArt() {
    return uniquifySvg(`<svg viewBox="0 0 180 180" class="merchant-portrait-svg" aria-hidden="true">
      <defs>
        <radialGradient id="merch-halo" cx="50%" cy="46%" r="50%"><stop offset="0%" stop-color="#c99247" stop-opacity=".35"/><stop offset="100%" stop-color="#191322" stop-opacity="0"/></radialGradient>
      </defs>
      <circle cx="90" cy="86" r="82" fill="url(#merch-halo)"/>
      <!-- Cloaked body -->
      <path d="M24 168c8-46 28-68 66-68s58 22 66 68z" fill="#3a2137" stroke="#130b15" stroke-width="3.2"/>
      <path d="M54 102l36 52 36-52" fill="#5e324c" stroke="#130b15" stroke-width="2.4"/>
      <!-- Hanging trinket sash -->
      <path d="M48 118c26 14 58 14 84 0" fill="none" stroke="#c9974c" stroke-width="3"/>
      <circle cx="62" cy="126" r="4" fill="#f1cf87" stroke="#211408" stroke-width="1.5"/>
      <circle cx="90" cy="130" r="5" fill="#77cad8" stroke="#112229" stroke-width="1.5"/>
      <circle cx="118" cy="126" r="4" fill="#f1cf87" stroke="#211408" stroke-width="1.5"/>
      <!-- Hood & brass goggles -->
      <path d="M48 84c0-32 18-54 42-54s42 22 42 54c0 16-8 28-20 34H68c-12-6-20-18-20-34z" fill="#4f2d47" stroke="#130b15" stroke-width="3.2"/>
      <ellipse cx="90" cy="82" rx="23" ry="20" fill="#18121f" stroke="#291a10" stroke-width="2.2"/>
      <circle cx="79" cy="80" r="9.5" fill="#f0c874" stroke="#241508" stroke-width="2.6"/>
      <circle cx="101" cy="80" r="9.5" fill="#82dae6" stroke="#12242a" stroke-width="2.6"/>
      <circle cx="77" cy="78" r="2.6" fill="#fff7da"/>
      <circle cx="99" cy="78" r="2.6" fill="#e6fcff"/>
      <path d="M88.5 80h3" stroke="#241508" stroke-width="2.6"/>
      <!-- Warm lantern beside shoulder -->
      <rect x="134" y="92" width="20" height="28" rx="4" fill="#c9974c" stroke="#1c1208" stroke-width="2.4"/>
      <rect x="139" y="98" width="10" height="16" rx="2" fill="#ffe18c"/>
      <path d="M144 84v8" stroke="#c9974c" stroke-width="2.5"/>
    </svg>`);
  }

  function hearthArt() {
    return uniquifySvg(`<svg viewBox="0 0 260 150" class="hearth-scene-svg" aria-hidden="true">
      <defs>
        <radialGradient id="hr-glow" cx="50%" cy="62%" r="50%"><stop offset="0%" stop-color="#ffaa4d" stop-opacity=".55"/><stop offset="55%" stop-color="#d45e28" stop-opacity=".18"/><stop offset="100%" stop-color="#000" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="130" cy="92" rx="115" ry="54" fill="url(#hr-glow)"/>
      <!-- Brazier stones / iron tripod -->
      <path d="M62 128l22-18h92l22 18" fill="none" stroke="#261b14" stroke-width="5" stroke-linecap="round"/>
      <ellipse cx="130" cy="112" rx="54" ry="12" fill="#2b2120" stroke="#130d0c" stroke-width="2.6"/>
      <!-- Glowing logs / weld rods -->
      <path d="M88 112l84-10M88 102l84 10" stroke="#5c3a22" stroke-width="8" stroke-linecap="round"/>
      <path d="M96 108h68" stroke="#f07e36" stroke-width="4" stroke-linecap="round" opacity=".8"/>
      <!-- Stylized Campfire Flames -->
      <path class="hearth-flame-outer" d="M130 28c16 20 26 36 26 52a26 26 0 0 1-52 0c0-15 8-28 15-37 2 7 6 11 9 12-3-10 0-20 2-27z" fill="#e6732f" stroke="#2d1208" stroke-width="2.6" stroke-linejoin="round"/>
      <path class="hearth-flame-inner" d="M130 49c9 12 15 21 15 31a15 15 0 0 1-30 0c0-9 5-19 15-31z" fill="#ffd16b"/>
      <!-- Rising embers -->
      <circle class="hearth-ember e1" cx="106" cy="56" r="2.2" fill="#ffd98a"/>
      <circle class="hearth-ember e2" cx="152" cy="46" r="2.5" fill="#ffb35c"/>
      <circle class="hearth-ember e3" cx="132" cy="24" r="1.8" fill="#ffe6ab"/>
    </svg>`);
  }

  /* ---------- Title Astrolabe Crest ---------- */
  function titleCrestArt() {
    return `<svg viewBox="0 0 120 72" class="title-crest-svg" aria-hidden="true">
      <circle cx="60" cy="36" r="26" fill="none" stroke="#c9974c" stroke-width="1.6" opacity=".7"/>
      <circle cx="60" cy="36" r="19" fill="none" stroke="#f1cf87" stroke-width="1" stroke-dasharray="3 3" opacity=".6"/>
      <path d="M10 36h22M88 36h22M60 4v12M60 56v12" stroke="#c9974c" stroke-width="1.4" stroke-linecap="round"/>
      <polygon points="60,18 66,36 60,54 54,36" fill="#f1cf87" stroke="#241608" stroke-width="1.4"/>
      <polygon points="42,36 60,31 78,36 60,41" fill="#c9974c" stroke="#241608" stroke-width="1.4"/>
      <circle cx="60" cy="36" r="4" fill="#fff5d8"/>
    </svg>`;
  }

  function moduleArt(id) {
    const m = MODULE_ART[id] || MODULE_ART.cargo;
    return uniquifySvg(`<svg class="module-art-svg" viewBox="0 0 120 90" aria-hidden="true">${m.inner}</svg>`);
  }

  function moduleIcon(id) {
    const m = MODULE_ART[id] || MODULE_ART.cargo;
    return uniquifySvg(`<svg class="ss-ico module-badge-ico" viewBox="0 0 120 90" aria-hidden="true">${m.inner}</svg>`);
  }

  function nodeStamp(type) {
    return MAP_STAMP_SVGS[type] || MAP_STAMP_SVGS.event;
  }

  function nodeIcon(type) {
    return nodeStamp(type);
  }

  function nodeInner(type) {
    return MAP_STAMP_SVGS[type] || MAP_STAMP_SVGS.event;
  }

  function hullIcon(id) {
    return HULL_ART[id] || HULL_ART.tug;
  }

  function miscIcon(id) {
    return MISC_SVGS[id] || MISC_SVGS.scrap;
  }

  function eventArt(title) {
    const t = String(title || '');
    if (t.includes('求救')) return uniquifySvg(EVENT_SCENES.distress);
    if (t.includes('黑匣')) return uniquifySvg(EVENT_SCENES.blackbox);
    if (t.includes('反应堆')) return uniquifySvg(EVENT_SCENES.reactor);
    if (t.includes('货柜') || t.includes('漂流')) return uniquifySvg(EVENT_SCENES.container);
    return uniquifySvg(EVENT_SCENES.distress);
  }

  R.Icons = {
    moduleIcon,
    moduleArt,
    nodeIcon,
    nodeStamp,
    nodeInner,
    hullIcon,
    miscIcon,
    eventArt,
    merchantArt,
    hearthArt,
    titleCrestArt,
  };
})();
