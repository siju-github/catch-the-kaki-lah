/**
 * Role Packs for Catch the Kaki Lah.
 * Stores roles by function key (authority_high, authority_mid, inspector, thief)
 * and slotId, with packs supplying display names, art URLs, non-color symbols, and copy.
 * Note: Uses fictional detective badge iconography; no real SPF crests or insignia.
 */

import type { RoleDefinition, RolePackId, RoleSlotId } from './types.ts';

export interface RolePackConfig {
  id: RolePackId;
  name: string;
  tagline: string;
  roles: Record<RoleSlotId, RoleDefinition>;
}

const IMAGE_PATHS: Record<RoleSlotId, string> = {
  authority_high_a: '/src/assets/images/role_towkay_king_1796443590976.jpg',
  authority_high_b: '/src/assets/images/role_taitai_queen_1796443593764.jpg',
  authority_mid: '/src/assets/images/role_fixer_minister_1796443594838.jpg',
  inspector: '/src/assets/images/role_inspector_detective_1796443597815.jpg',
  thief: '/src/assets/images/role_kaki_thief_1796443596008.jpg',
};

export const ROLE_PACKS: Record<RolePackId, RolePackConfig> = {
  singapore_heist: {
    id: 'singapore_heist',
    name: 'Singapore Heist',
    tagline: 'Kopitiam tycoons, night-market fixers, and the sneaky Kaki conman',
    roles: {
      authority_high_a: {
        slotId: 'authority_high_a',
        roleKey: 'authority_high',
        basePoints: 1000,
        displayName: 'The Towkay',
        shortTitle: 'Towkay',
        subtitle: 'High Authority · Kopitiam Tycoon',
        description: 'Collects 1,000 base pts (+100 Case Cracked bonus if Inspector catches the Kaki). Must stay hidden so the Kaki cannot impersonate you!',
        symbolName: 'Crown',
        symbolLabel: 'Crown Emblem (1,000 pts)',
        imageUrl: IMAGE_PATHS.authority_high_a,
        accentHex: '#F59E0B',
      },
      authority_high_b: {
        slotId: 'authority_high_b',
        roleKey: 'authority_high',
        basePoints: 1000,
        displayName: 'The Tai Tai',
        shortTitle: 'Tai Tai',
        subtitle: 'High Authority · Society Matriarch',
        description: 'Collects 1,000 base pts (+100 Case Cracked bonus if Inspector catches the Kaki). Keep your cool so the Inspector does not suspect you!',
        symbolName: 'Lotus',
        symbolLabel: 'Jade Lotus Emblem (1,000 pts)',
        imageUrl: IMAGE_PATHS.authority_high_b,
        accentHex: '#10B981',
      },
      authority_mid: {
        slotId: 'authority_mid',
        roleKey: 'authority_mid',
        basePoints: 800,
        displayName: 'The Fixer',
        shortTitle: 'Fixer',
        subtitle: 'Mid Authority · Street Strategist',
        description: 'Collects 800 base pts (+100 Case Cracked bonus if Inspector catches the Kaki). Help nudge the Inspector toward the real Kaki!',
        symbolName: 'Abacus',
        symbolLabel: 'Abacus Ledger Emblem (800 pts)',
        imageUrl: IMAGE_PATHS.authority_mid,
        accentHex: '#06B6D4',
      },
      inspector: {
        slotId: 'inspector',
        roleKey: 'inspector',
        basePoints: 500,
        displayName: 'SPF Inspector',
        shortTitle: 'Inspector',
        subtitle: 'Public Investigator · 45s Deadline',
        description: 'Reveals publicly and interrogates the 4 hidden players. Keep 500 pts on a right guess, or lose all 500 pts to the Kaki on a wrong guess or timeout!',
        symbolName: 'StarShield',
        symbolLabel: 'Detective Star Emblem (500 pts)',
        imageUrl: IMAGE_PATHS.inspector,
        accentHex: '#3B82F6',
      },
      thief: {
        slotId: 'thief',
        roleKey: 'thief',
        basePoints: 0,
        displayName: 'The Kaki / Conman',
        shortTitle: 'The Kaki',
        subtitle: 'Hidden Conman · High-Stakes Bluff',
        description: 'Starts with 0 base pts. Bluff like an Authority! If the Inspector accuses the wrong player or runs out of time, you steal all 500 pts!',
        symbolName: 'Mask',
        symbolLabel: 'Domino Mask Emblem (0 / Steal 500 pts)',
        imageUrl: IMAGE_PATHS.thief,
        accentHex: '#EF4444',
      },
    },
  },
  classic_heritage: {
    id: 'classic_heritage',
    name: 'Classic Heritage',
    tagline: 'Traditional parlor roles inspired by Raja–Rani–Manthri–Kallan–Police',
    roles: {
      authority_high_a: {
        slotId: 'authority_high_a',
        roleKey: 'authority_high',
        basePoints: 1000,
        displayName: 'The King',
        shortTitle: 'King',
        subtitle: 'High Authority · Royal Sovereign',
        description: 'Collects 1,000 base pts (+100 Case Cracked bonus if the Inspector catches the Thief). Remains hidden among the suspects during interrogation.',
        symbolName: 'Crown',
        symbolLabel: 'Crown Emblem (1,000 pts)',
        imageUrl: IMAGE_PATHS.authority_high_a,
        accentHex: '#F59E0B',
      },
      authority_high_b: {
        slotId: 'authority_high_b',
        roleKey: 'authority_high',
        basePoints: 1000,
        displayName: 'The Queen',
        shortTitle: 'Queen',
        subtitle: 'High Authority · Royal Consort',
        description: 'Collects 1,000 base pts (+100 Case Cracked bonus if the Inspector catches the Thief). Remains hidden while the Inspector weighs the suspects.',
        symbolName: 'Lotus',
        symbolLabel: 'Royal Lotus Emblem (1,000 pts)',
        imageUrl: IMAGE_PATHS.authority_high_b,
        accentHex: '#10B981',
      },
      authority_mid: {
        slotId: 'authority_mid',
        roleKey: 'authority_mid',
        basePoints: 800,
        displayName: 'The Minister',
        shortTitle: 'Minister',
        subtitle: 'Mid Authority · Court Advisor',
        description: 'Collects 800 base pts (+100 Case Cracked bonus if the Inspector catches the Thief). Observe the table and deflect suspicion toward the Thief.',
        symbolName: 'Abacus',
        symbolLabel: 'Advisor Seal Emblem (800 pts)',
        imageUrl: IMAGE_PATHS.authority_mid,
        accentHex: '#06B6D4',
      },
      inspector: {
        slotId: 'inspector',
        roleKey: 'inspector',
        basePoints: 500,
        displayName: 'The Inspector',
        shortTitle: 'Inspector',
        subtitle: 'Public Investigator · 45s Deadline',
        description: 'Steps forward publicly and picks among the 4 hidden suspects. Keep 500 pts on a right guess, or forfeit 500 pts to the Thief on a wrong guess or timeout!',
        symbolName: 'StarShield',
        symbolLabel: 'Inspector Star Emblem (500 pts)',
        imageUrl: IMAGE_PATHS.inspector,
        accentHex: '#3B82F6',
      },
      thief: {
        slotId: 'thief',
        roleKey: 'thief',
        basePoints: 0,
        displayName: 'The Thief',
        shortTitle: 'Thief',
        subtitle: 'Hidden Culprit · High-Stakes Bluff',
        description: 'Starts with 0 base pts. Blend in with the Royal Court! If the Inspector picks an innocent Authority or times out, you escape with 500 pts!',
        symbolName: 'Mask',
        symbolLabel: 'Shadow Mask Emblem (0 / Steal 500 pts)',
        imageUrl: IMAGE_PATHS.thief,
        accentHex: '#EF4444',
      },
    },
  },
};

export function getRoleDefinition(packId: RolePackId, slotId: RoleSlotId): RoleDefinition {
  return ROLE_PACKS[packId].roles[slotId];
}

export function getAllRoleDefinitions(packId: RolePackId): RoleDefinition[] {
  const pack = ROLE_PACKS[packId];
  return [
    pack.roles.authority_high_a,
    pack.roles.authority_high_b,
    pack.roles.authority_mid,
    pack.roles.inspector,
    pack.roles.thief,
  ];
}
