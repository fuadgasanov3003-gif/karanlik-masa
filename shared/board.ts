import { TileState } from './types.js';

export const BOARD_SIZE = 40;
export const JAIL_TILE_ID = 10;

export interface TileTemplate {
  id: number;
  name: string;
  shortName?: string;
  type: TileState['type'];
  colorGroup?: number;
  colorHex?: string;
  price?: number;
  baseRent?: number;
  houseCost?: number;
}

/**
 * Symmetrical 40-tile board on an exact 11x11 CSS Grid:
 * - Top row (row 1, col 1..11):     0..10  (corners 0 & 10, 9 middle tiles: G1, G2, Transit, Fırsat, Kriz)
 * - Right col (row 2..10, col 11): 11..19  (9 middle tiles: G3, G4, Transit, Fırsat, Kriz)
 * - Bottom row (row 11, col 11..1):20..30  (corners 20 & 30, 9 middle tiles: G5, G6, Transit, Fırsat, Kriz)
 * - Left col (row 10..2, col 1):   31..39  (9 middle tiles: G7, G8, Transit, Fırsat, Kriz)
 * Total = 9 + 9 + 9 + 9 + 4 corners = 40 tiles
 * Every single color group (G1..G8, 3 districts each = 24 districts) sits strictly on ONE straight edge!
 * (24 districts across 8 same-edge color groups, 4 transits at midpoints 5/15/25/35, 4 Fırsat, 4 Kriz, 4 corners)
 */
export const DEFAULT_BOARD_TEMPLATES: TileTemplate[] = [
  // Top row: 0..10 (G1 & G2 strictly on Top)
  { id: 0, name: 'Başlangıç', shortName: 'Başla', type: 'start' },
  {
    id: 1,
    name: 'Kadıköy',
    shortName: 'Kadık.',
    type: 'district',
    colorGroup: 1,
    colorHex: '#C98A5B',
    price: 100,
    baseRent: 18,
    houseCost: 60,
  },
  { id: 2, name: 'Fırsat', shortName: 'Fırsat', type: 'opportunity' },
  {
    id: 3,
    name: 'Moda',
    shortName: 'Moda',
    type: 'district',
    colorGroup: 1,
    colorHex: '#C98A5B',
    price: 115,
    baseRent: 20,
    houseCost: 60,
  },
  {
    id: 4,
    name: 'Kalamış',
    shortName: 'Kalam.',
    type: 'district',
    colorGroup: 1,
    colorHex: '#C98A5B',
    price: 125,
    baseRent: 22,
    houseCost: 65,
  },
  {
    id: 5,
    name: 'Marmaray',
    shortName: 'Marm.',
    type: 'transit',
    colorHex: '#5D737E',
    price: 150,
    baseRent: 35,
  },
  {
    id: 6,
    name: 'Üsküdar',
    shortName: 'Üsküd.',
    type: 'district',
    colorGroup: 2,
    colorHex: '#7A9E7E',
    price: 135,
    baseRent: 24,
    houseCost: 70,
  },
  { id: 7, name: 'Kriz', shortName: 'Kriz', type: 'crisis' },
  {
    id: 8,
    name: 'Kuzguncuk',
    shortName: 'Kuzg.',
    type: 'district',
    colorGroup: 2,
    colorHex: '#7A9E7E',
    price: 145,
    baseRent: 26,
    houseCost: 75,
  },
  {
    id: 9,
    name: 'Çengelköy',
    shortName: 'Çeng.',
    type: 'district',
    colorGroup: 2,
    colorHex: '#7A9E7E',
    price: 155,
    baseRent: 28,
    houseCost: 75,
  },
  { id: 10, name: 'Hapis', shortName: 'Hapis', type: 'jail' },

  // Right column: 11..19 (G3 & G4 strictly on Right)
  {
    id: 11,
    name: 'Beşiktaş',
    shortName: 'Beşik.',
    type: 'district',
    colorGroup: 3,
    colorHex: '#5F8575',
    price: 165,
    baseRent: 30,
    houseCost: 80,
  },
  {
    id: 12,
    name: 'Ortaköy',
    shortName: 'Ortak.',
    type: 'district',
    colorGroup: 3,
    colorHex: '#5F8575',
    price: 175,
    baseRent: 34,
    houseCost: 85,
  },
  { id: 13, name: 'Fırsat', shortName: 'Fırsat', type: 'opportunity' },
  {
    id: 14,
    name: 'Arnavutköy',
    shortName: 'Arnav.',
    type: 'district',
    colorGroup: 3,
    colorHex: '#5F8575',
    price: 185,
    baseRent: 36,
    houseCost: 90,
  },
  {
    id: 15,
    name: 'Vapur İskelesi',
    shortName: 'Vapur',
    type: 'transit',
    colorHex: '#5D737E',
    price: 150,
    baseRent: 35,
  },
  {
    id: 16,
    name: 'Galata',
    shortName: 'Galata',
    type: 'district',
    colorGroup: 4,
    colorHex: '#6A8CAF',
    price: 195,
    baseRent: 38,
    houseCost: 95,
  },
  { id: 17, name: 'Kriz', shortName: 'Kriz', type: 'crisis' },
  {
    id: 18,
    name: 'Pera',
    shortName: 'Pera',
    type: 'district',
    colorGroup: 4,
    colorHex: '#6A8CAF',
    price: 205,
    baseRent: 42,
    houseCost: 100,
  },
  {
    id: 19,
    name: 'Cihangir',
    shortName: 'Cihan.',
    type: 'district',
    colorGroup: 4,
    colorHex: '#6A8CAF',
    price: 215,
    baseRent: 44,
    houseCost: 105,
  },

  // Bottom row: 20..30 (right-to-left; G5 & G6 strictly on Bottom)
  { id: 20, name: 'Banka / İhale', shortName: 'Banka', type: 'bank_auction' },
  {
    id: 21,
    name: 'Bomonti',
    shortName: 'Bomon.',
    type: 'district',
    colorGroup: 5,
    colorHex: '#9C7CA5',
    price: 225,
    baseRent: 46,
    houseCost: 110,
  },
  {
    id: 22,
    name: 'Şişli',
    shortName: 'Şişli',
    type: 'district',
    colorGroup: 5,
    colorHex: '#9C7CA5',
    price: 235,
    baseRent: 50,
    houseCost: 115,
  },
  { id: 23, name: 'Kriz', shortName: 'Kriz', type: 'crisis' },
  {
    id: 24,
    name: 'Nişantaşı',
    shortName: 'Nişan.',
    type: 'district',
    colorGroup: 5,
    colorHex: '#9C7CA5',
    price: 250,
    baseRent: 54,
    houseCost: 125,
  },
  {
    id: 25,
    name: 'Boğaz Metro',
    shortName: 'Metro',
    type: 'transit',
    colorHex: '#5D737E',
    price: 150,
    baseRent: 35,
  },
  {
    id: 26,
    name: 'Maslak',
    shortName: 'Maslak',
    type: 'district',
    colorGroup: 6,
    colorHex: '#D4A359',
    price: 265,
    baseRent: 58,
    houseCost: 135,
  },
  {
    id: 27,
    name: 'Levent',
    shortName: 'Levent',
    type: 'district',
    colorGroup: 6,
    colorHex: '#D4A359',
    price: 280,
    baseRent: 62,
    houseCost: 140,
  },
  { id: 28, name: 'Fırsat', shortName: 'Fırsat', type: 'opportunity' },
  {
    id: 29,
    name: 'Ataşehir',
    shortName: 'Ataşe.',
    type: 'district',
    colorGroup: 6,
    colorHex: '#D4A359',
    price: 295,
    baseRent: 66,
    houseCost: 150,
  },
  { id: 30, name: 'Vergi', shortName: 'Vergi', type: 'tax' },

  // Left column: 31..39 (bottom-to-top; G7 & G8 strictly on Left)
  {
    id: 31,
    name: 'Etiler',
    shortName: 'Etiler',
    type: 'district',
    colorGroup: 7,
    colorHex: '#D96B6B',
    price: 310,
    baseRent: 72,
    houseCost: 160,
  },
  {
    id: 32,
    name: 'Ulus',
    shortName: 'Ulus',
    type: 'district',
    colorGroup: 7,
    colorHex: '#D96B6B',
    price: 325,
    baseRent: 76,
    houseCost: 165,
  },
  { id: 33, name: 'Kriz', shortName: 'Kriz', type: 'crisis' },
  {
    id: 34,
    name: 'Bebek',
    shortName: 'Bebek',
    type: 'district',
    colorGroup: 7,
    colorHex: '#D96B6B',
    price: 340,
    baseRent: 80,
    houseCost: 175,
  },
  {
    id: 35,
    name: 'Havalimanı',
    shortName: 'Haval.',
    type: 'transit',
    colorHex: '#5D737E',
    price: 150,
    baseRent: 35,
  },
  {
    id: 36,
    name: 'Karaköy',
    shortName: 'Karak.',
    type: 'district',
    colorGroup: 8,
    colorHex: '#7C5D6F',
    price: 365,
    baseRent: 88,
    houseCost: 190,
  },
  { id: 37, name: 'Fırsat', shortName: 'Fırsat', type: 'opportunity' },
  {
    id: 38,
    name: 'Bağdat Cad.',
    shortName: 'Bağdat',
    type: 'district',
    colorGroup: 8,
    colorHex: '#7C5D6F',
    price: 400,
    baseRent: 98,
    houseCost: 210,
  },
  {
    id: 39,
    name: 'Sarıyer Yalı',
    shortName: 'Sarıy.',
    type: 'district',
    colorGroup: 8,
    colorHex: '#7C5D6F',
    price: 440,
    baseRent: 112,
    houseCost: 225,
  },
];

export function createInitialBoard(customNames?: Record<number, string>): TileState[] {
  return DEFAULT_BOARD_TEMPLATES.map((tpl) => {
    const custom =
      tpl.type === 'district' && customNames && customNames[tpl.id]?.trim()
        ? customNames[tpl.id].trim().slice(0, 18)
        : null;
    return {
      ...tpl,
      defaultName: tpl.name,
      name: custom || tpl.name,
      shortName: custom
        ? custom.length > 6
          ? `${custom.slice(0, 5)}.`
          : custom
        : tpl.shortName || tpl.name,
      houses: 0,
      owners: [],
    };
  });
}

/**
 * Returns 1-indexed CSS grid row & col on an exact 11x11 grid for tileId 0..39
 */
export function getTileGridPosition(tileId: number): { row: number; col: number } {
  if (tileId >= 0 && tileId <= 10) {
    return { row: 1, col: tileId + 1 };
  }
  if (tileId >= 11 && tileId <= 19) {
    return { row: tileId - 9, col: 11 };
  }
  if (tileId >= 20 && tileId <= 30) {
    return { row: 11, col: 31 - tileId };
  }
  // 31..39 => row 10..2, col 1
  return { row: 41 - tileId, col: 1 };
}

export interface HouseBuildCheck {
  allowed: boolean;
  viaPartnership: boolean;
  reason?: string;
  unownedTiles: TileState[];
  rivalOwnerIds: string[];
  groupTiles: TileState[];
}

/**
 * Color-group house building rule:
 * - A player CANNOT build a house until ALL districts of the same color group are controlled
 *   either solely by the player OR collectively by a connected partnership coalition in that color group!
 * - Example: If Player A owns Kadıköy & Kalamış and Player B owns Moda, neither can build alone.
 *   As soon as A and B form a partnership on ANY tile in that color group, they form a color-group
 *   coalition covering all 3 tiles and unlock house building across the entire color group!
 */
export function canBuildHouseOnTile(
  tile: TileState,
  allTiles: TileState[],
  playerId: string
): HouseBuildCheck {
  if (tile.type !== 'district' || !tile.colorGroup || !tile.houseCost) {
    return {
      allowed: false,
      viaPartnership: false,
      reason: 'Bu kareye ev dikilemez.',
      unownedTiles: [],
      rivalOwnerIds: [],
      groupTiles: [],
    };
  }

  const groupTiles = allTiles.filter(
    (t) => t.type === 'district' && t.colorGroup === tile.colorGroup
  );

  const isOwnerHere = tile.owners.some((o) => o.playerId === playerId);
  if (!isOwnerHere) {
    return {
      allowed: false,
      viaPartnership: false,
      reason: 'Sadece hissedarı olduğun arsaya ev dikebilirsin.',
      unownedTiles: groupTiles.filter((t) => t.owners.length === 0),
      rivalOwnerIds: [],
      groupTiles,
    };
  }

  const unownedTiles = groupTiles.filter((t) => t.owners.length === 0);
  if (unownedTiles.length > 0) {
    return {
      allowed: false,
      viaPartnership: false,
      reason: `Ev dikmek için aynı renk grubundaki tüm tapular alınmalı. Eksik: ${unownedTiles
        .map((t) => t.name)
        .join(', ')}.`,
      unownedTiles,
      rivalOwnerIds: [],
      groupTiles,
    };
  }

  // Check if player alone has a stake in every tile of this color group
  const soloOwnsAll = groupTiles.every((t) =>
    t.owners.some((o) => o.playerId === playerId)
  );
  if (soloOwnsAll) {
    const hasCoOwners = groupTiles.some((t) => t.owners.length > 1);
    return {
      allowed: true,
      viaPartnership: hasCoOwners,
      unownedTiles: [],
      rivalOwnerIds: [],
      groupTiles,
    };
  }

  // Build connected partnership coalition within this color group starting from playerId
  const coalition = new Set<string>([playerId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const gt of groupTiles) {
      if (gt.owners.some((o) => coalition.has(o.playerId))) {
        for (const o of gt.owners) {
          if (!coalition.has(o.playerId)) {
            coalition.add(o.playerId);
            expanded = true;
          }
        }
      }
    }
  }

  const uncoveredTiles = groupTiles.filter(
    (gt) => !gt.owners.some((o) => coalition.has(o.playerId))
  );

  if (uncoveredTiles.length === 0) {
    return {
      allowed: true,
      viaPartnership: true,
      unownedTiles: [],
      rivalOwnerIds: [],
      groupTiles,
    };
  }

  const rivalSet = new Set<string>();
  for (const ut of uncoveredTiles) {
    for (const o of ut.owners) {
      if (!coalition.has(o.playerId)) {
        rivalSet.add(o.playerId);
      }
    }
  }

  return {
    allowed: false,
    viaPartnership: false,
    reason: `Bu renk grubundaki ${uncoveredTiles
      .map((t) => t.name)
      .join(', ')} tapusu başka oyuncuda! Ev dikmek için o oyuncuyla bu renkte ortaklık kurmalısın.`,
    unownedTiles: [],
    rivalOwnerIds: Array.from(rivalSet),
    groupTiles,
  };
}

export const MAX_BUILDING_LEVEL = 5; // 1..4 = houses, 5 = Hotel (Otel)

export function getHotelCost(tile: TileState): number {
  if (!tile.houseCost) return 0;
  return Math.round(tile.houseCost * 1.5);
}

export function getNextBuildCost(tile: TileState): number {
  if (!tile.houseCost) return 0;
  return tile.houses === 4 ? getHotelCost(tile) : tile.houseCost;
}

export interface RentTier {
  level: number;
  label: string;
  rent: number;
}

export function getTileRentSchedule(tile: TileState): RentTier[] {
  if (!tile.baseRent) return [];
  if (tile.type === 'transit') {
    return [
      { level: 1, label: '1 Hat', rent: 35 },
      { level: 2, label: '2 Hat', rent: 70 },
      { level: 3, label: '3 Hat', rent: 110 },
      { level: 4, label: '4 Hat', rent: 160 },
    ];
  }
  const multipliers = [1, 2, 3.2, 4.6, 6.5, 9.5];
  const labels = ['Arsa', '1 Ev', '2 Ev', '3 Ev', '4 Ev', '🏨 Otel'];
  return multipliers.map((mult, level) => ({
    level,
    label: labels[level],
    rent: Math.round(tile.baseRent! * mult),
  }));
}

export function calculateTileRent(tile: TileState, allTiles: TileState[]): number {
  if (!tile.baseRent || tile.owners.length === 0) return 0;

  if (tile.type === 'transit') {
    const primaryOwner = tile.owners[0].playerId;
    const transitCount = allTiles.filter(
      (t) => t.type === 'transit' && t.owners.some((o) => o.playerId === primaryOwner)
    ).length;
    const transitScale = [0, 35, 70, 110, 160];
    return transitScale[Math.min(transitCount, 4)] || tile.baseRent;
  }

  // 0 -> 1x, 1 -> 2x, 2 -> 3.2x, 3 -> 4.6x, 4 -> 6.5x, 5 (Hotel) -> 9.5x
  const multipliers = [1, 2, 3.2, 4.6, 6.5, 9.5];
  const mult = multipliers[Math.min(tile.houses, MAX_BUILDING_LEVEL)];
  return Math.round(tile.baseRent * mult);
}

export function getSalaryForDeficit(vaultDeficit: number): number {
  if (vaultDeficit >= 400) return 140;
  if (vaultDeficit >= 250) return 160;
  if (vaultDeficit >= 120) return 180;
  return 200;
}
