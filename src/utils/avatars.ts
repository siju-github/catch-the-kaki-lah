/**
 * Dynamic Per-Game Character Portrait Rotation & Player Avatar / Photo Presets.
 * Ensures person images visibly change every time a new game starts, and
 * provides curated Kopitiam character avatars alongside custom user photo upload.
 */

import { RoleSlotId } from '../engine/types';

export interface CharacterPortraitPreset {
  id: string;
  label: string;
  archetype: string;
  imageUrl: string;
}

/**
 * Generates a high-contrast, stylized Kopitiam character portrait as an inline SVG data URI.
 * Zero network latency, zero broken images, and distinct facial features/accessories per character.
 */
function buildKopitiamPortraitSvg(params: {
  bgTop: string;
  bgBottom: string;
  accent: string;
  skin: string;
  hair: string;
  shirt: string;
  hatOrHairStyle: 'beret' | 'bun' | 'slick' | 'fedora' | 'headscarf' | 'curly';
  glasses: boolean;
  mustache: boolean;
  badgeText: string;
}): string {
  const {
    bgTop,
    bgBottom,
    accent,
    skin,
    hair,
    shirt,
    hatOrHairStyle,
    glasses,
    mustache,
    badgeText,
  } = params;

  const headwearSvg =
    hatOrHairStyle === 'beret'
      ? `<path d="M90 120 C95 75, 225 70, 235 118 Z" fill="${hair}" stroke="${accent}" stroke-width="3"/><circle cx="115" cy="95" r="7" fill="${accent}"/>`
      : hatOrHairStyle === 'bun'
      ? `<circle cx="160" cy="72" r="28" fill="${hair}"/><path d="M98 135 C95 82, 225 82, 222 135 Z" fill="${hair}"/><circle cx="160" cy="72" r="8" fill="${accent}"/>`
      : hatOrHairStyle === 'fedora'
      ? `<ellipse cx="160" cy="112" rx="84" ry="14" fill="${hair}" stroke="${accent}" stroke-width="2.5"/><path d="M108 112 L120 68 L200 68 L212 112 Z" fill="${hair}"/><rect x="115" y="98" width="90" height="8" fill="${accent}"/>`
      : hatOrHairStyle === 'headscarf'
      ? `<path d="M88 150 C88 74, 232 74, 232 150 L218 245 L102 245 Z" fill="${hair}" stroke="${accent}" stroke-width="3"/>`
      : hatOrHairStyle === 'curly'
      ? `<circle cx="112" cy="110" r="26" fill="${hair}"/><circle cx="142" cy="92" r="28" fill="${hair}"/><circle cx="178" cy="92" r="28" fill="${hair}"/><circle cx="208" cy="110" r="26" fill="${hair}"/>`
      : `<path d="M96 136 C96 78, 224 78, 224 136 C210 105, 110 105, 96 136 Z" fill="${hair}"/>`;

  const glassesSvg = glasses
    ? `<g stroke="${accent}" stroke-width="4" fill="rgba(255,255,255,0.12)">
         <rect x="112" y="138" width="38" height="26" rx="8"/>
         <rect x="170" y="138" width="38" height="26" rx="8"/>
         <line x1="150" y1="150" x2="170" y2="150"/>
       </g>`
    : '';

  const mustacheSvg = mustache
    ? `<path d="M135 190 Q160 180 185 190 Q160 198 135 190 Z" fill="${hair}"/>`
    : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 400" width="320" height="400">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
      <radialGradient id="glow" cx="50%" cy="38%" r="52%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="${bgBottom}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="320" height="400" fill="url(#bg)"/>
    <circle cx="160" cy="155" r="145" fill="url(#glow)"/>
    <circle cx="62" cy="58" r="14" fill="${accent}" fill-opacity="0.22"/>
    <circle cx="262" cy="72" r="18" fill="${accent}" fill-opacity="0.18"/>
    <!-- Shoulders & Kopitiam Collar -->
    <path d="M48 395 C55 275, 265 275, 272 395 Z" fill="${shirt}" stroke="${accent}" stroke-width="3"/>
    <path d="M126 282 L160 330 L194 282" fill="none" stroke="${accent}" stroke-width="4"/>
    <!-- Neck & Head -->
    <rect x="142" y="220" width="36" height="45" rx="14" fill="${skin}"/>
    <ellipse cx="160" cy="162" rx="62" ry="72" fill="${skin}"/>
    <!-- Ears -->
    <circle cx="96" cy="164" r="12" fill="${skin}"/>
    <circle cx="224" cy="164" r="12" fill="${skin}"/>
    ${headwearSvg}
    <!-- Eyes & Brows -->
    <path d="M118 132 Q131 124 144 132" stroke="${hair}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M176 132 Q189 124 202 132" stroke="${hair}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <circle cx="131" cy="150" r="6.5" fill="#18110D"/>
    <circle cx="189" cy="150" r="6.5" fill="#18110D"/>
    <circle cx="133" cy="148" r="2.2" fill="#FFFFFF"/>
    <circle cx="191" cy="148" r="2.2" fill="#FFFFFF"/>
    ${glassesSvg}
    <!-- Nose & Expressive Smile -->
    <path d="M160 154 L154 174 L166 174" stroke="#8C583A" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    ${mustacheSvg}
    <path d="M138 197 Q160 214 182 197" stroke="#6E3522" stroke-width="4.5" fill="none" stroke-linecap="round"/>
    <!-- Kopitiam Cup / Emblem Badge -->
    <rect x="92" y="336" width="136" height="28" rx="14" fill="#120D0A" fill-opacity="0.82" stroke="${accent}" stroke-width="2"/>
    <text x="160" y="355" text-anchor="middle" fill="#FDF8F0" font-family="sans-serif" font-weight="bold" font-size="13">${badgeText}</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Pool of 12 distinct character portraits & avatars that rotate every time a new game starts,
 * and can also be chosen manually by the player in the Avatar & Photo picker.
 */
export const KOPITIAM_PORTRAIT_POOL: CharacterPortraitPreset[] = [
  {
    id: 'portrait_towkay_classic',
    label: 'Towkay Boss Tan',
    archetype: 'Batik Kopitiam Tycoon',
    imageUrl: '/src/assets/images/role_towkay_king_1796443590976.jpg',
  },
  {
    id: 'portrait_taitai_classic',
    label: 'Madam Emerald Wong',
    archetype: 'Orchid Society Matriarch',
    imageUrl: '/src/assets/images/role_taitai_queen_1796443593764.jpg',
  },
  {
    id: 'portrait_fixer_classic',
    label: 'The Night-Market Fixer',
    archetype: 'Abacus Street Strategist',
    imageUrl: '/src/assets/images/role_fixer_minister_1796443594838.jpg',
  },
  {
    id: 'portrait_inspector_classic',
    label: 'Inspector Chen',
    archetype: 'Senior Kopitiam Investigator',
    imageUrl: '/src/assets/images/role_inspector_detective_1796443597815.jpg',
  },
  {
    id: 'portrait_kaki_classic',
    label: 'Sneaky Kaki Boy',
    archetype: 'Beret Conman & Bluff Master',
    imageUrl: '/src/assets/images/role_kaki_thief_1796443596008.jpg',
  },
  {
    id: 'portrait_uncle_lim',
    label: 'Uncle Lim Kopi-O',
    archetype: 'Veteran Kopi Master',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#3B2313',
      bgBottom: '#140C08',
      accent: '#F59E0B',
      skin: '#E6B38A',
      hair: '#D1D5DB',
      shirt: '#1E3A8A',
      hatOrHairStyle: 'slick',
      glasses: true,
      mustache: true,
      badgeText: 'UNCLE LIM · KOPI',
    }),
  },
  {
    id: 'portrait_auntie_daisy',
    label: 'Auntie Daisy',
    archetype: 'Peranakan Kaya Queen',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#064E3B',
      bgBottom: '#0F172A',
      accent: '#10B981',
      skin: '#F1C6A4',
      hair: '#1F2937',
      shirt: '#047857',
      hatOrHairStyle: 'bun',
      glasses: true,
      mustache: false,
      badgeText: 'AUNTIE DAISY · VIP',
    }),
  },
  {
    id: 'portrait_bala_kopi',
    label: 'Bala Teh-Tarik',
    archetype: 'High-Pour Hawker Champ',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#312E81',
      bgBottom: '#111827',
      accent: '#38BDF8',
      skin: '#B47B56',
      hair: '#111827',
      shirt: '#1D4ED8',
      hatOrHairStyle: 'curly',
      glasses: false,
      mustache: true,
      badgeText: 'BALA · TEH TARIK',
    }),
  },
  {
    id: 'portrait_farah_teh',
    label: 'Farah Night-Market',
    archetype: 'Sharp-Eyed Strategist',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#4C1D95',
      bgBottom: '#18110D',
      accent: '#C084FC',
      skin: '#DFAA82',
      hair: '#581C87',
      shirt: '#6D28D9',
      hatOrHairStyle: 'headscarf',
      glasses: false,
      mustache: false,
      badgeText: 'FARAH · STRATEGIST',
    }),
  },
  {
    id: 'portrait_detective_ravi',
    label: 'Inspector Ravi',
    archetype: 'Undercover Trenchcoat Cop',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#1E3A8A',
      bgBottom: '#0F172A',
      accent: '#60A5FA',
      skin: '#BA825E',
      hair: '#1F2937',
      shirt: '#1E40AF',
      hatOrHairStyle: 'fedora',
      glasses: true,
      mustache: true,
      badgeText: 'INSPECTOR RAVI',
    }),
  },
  {
    id: 'portrait_ah_seng',
    label: 'Ah Seng Kaki',
    archetype: 'Chinatown Bluff Specialist',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#7F1D1D',
      bgBottom: '#140D0A',
      accent: '#F87171',
      skin: '#EAC09B',
      hair: '#27272A',
      shirt: '#991B1B',
      hatOrHairStyle: 'beret',
      glasses: false,
      mustache: false,
      badgeText: 'AH SENG · HUSTLER',
    }),
  },
  {
    id: 'portrait_meiling_jade',
    label: 'Chloe Orchard VIP',
    archetype: 'Marina Bay Collector',
    imageUrl: buildKopitiamPortraitSvg({
      bgTop: '#78350F',
      bgBottom: '#17100B',
      accent: '#FBBF24',
      skin: '#F5CBA7',
      hair: '#3F2312',
      shirt: '#B45309',
      hatOrHairStyle: 'bun',
      glasses: false,
      mustache: false,
      badgeText: 'CHLOE · MARINA VIP',
    }),
  },
];

const SLOT_ORDER: RoleSlotId[] = [
  'authority_high_a',
  'authority_high_b',
  'authority_mid',
  'inspector',
  'thief',
];

/**
 * Returns a rotated character portrait for a given role slot that changes on every new game start
 * (`gameGeneration` increments whenever a new match starts).
 */
export function getRotatedRolePortraitUrl(
  slotId: RoleSlotId,
  gameGeneration: number
): { imageUrl: string; personaName: string } {
  const slotIdx = Math.max(0, SLOT_ORDER.indexOf(slotId));
  // On gameGeneration === 0 (initial lobby preview), show the 5 core portraits;
  // On every new game start (gameGeneration >= 1), rotate through the 12-portrait pool with a prime step
  // so all 5 roles receive distinct, visibly changed person images each new game!
  const index = (slotIdx + gameGeneration * 5) % KOPITIAM_PORTRAIT_POOL.length;
  const preset = KOPITIAM_PORTRAIT_POOL[index];
  return {
    imageUrl: preset.imageUrl,
    personaName: preset.label,
  };
}

/**
 * Returns the portrait URL for a specific player seat (0..4) in the current game generation.
 * If the seat belongs to the human user and they uploaded a custom photo or picked an avatar,
 * their custom photo/avatar is returned immediately!
 */
export function getSeatPortraitUrl(params: {
  seatOrder: number;
  gameGeneration: number;
  isMySeat: boolean;
  userCustomAvatar: string | null;
}): string {
  const { seatOrder, gameGeneration, isMySeat, userCustomAvatar } = params;
  if (isMySeat && userCustomAvatar) {
    return userCustomAvatar;
  }
  const index = (seatOrder * 2 + gameGeneration * 3 + 1) % KOPITIAM_PORTRAIT_POOL.length;
  return KOPITIAM_PORTRAIT_POOL[index].imageUrl;
}
