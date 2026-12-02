// Bingo board helpers for the admin board builder. The events API owns the
// rules (and re-validates everything); these mirror just enough of them to
// keep the builder honest before a save.

/** One scoring step on a tile: `quantity` approved drops makes the tile worth `points`. */
export interface IBingoTierInput {
  quantity: number;
  points: number;
}

/** A tile as the events API accepts it. */
export interface IBingoTileInput {
  /**
   * The tile's id on the saved board it was loaded from; absent on tiles added
   * in the editor. Team progress follows the id, so a tile sent back with it
   * can be renamed, re-tiered, or moved without losing anyone's drops.
   */
  id?: string;
  /** Empty while a draft tile is still to be filled in */
  name: string;
  description?: string;
  /** Admin-picked OSRS wiki artwork (wiki-hosted URLs only) */
  imageUrl?: string;
  tiers: IBingoTierInput[];
}

/** A whole board as the events API accepts it; `tiles` is the grid row by row. */
export interface IBingoBoardInput {
  size: number;
  lineBonuses: number[];
  tiles: IBingoTileInput[];
}

/** A tile as a bingo payload serves it. */
export interface IBingoTileLike {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  tiers: IBingoTierInput[];
}

export const BINGO_MIN_SIZE = 3;
export const BINGO_MAX_SIZE = 10;
export const BINGO_MAX_TIERS = 10;
export const BINGO_DEFAULT_SIZE = 5;

export const BINGO_SIZES = Array.from(
  { length: BINGO_MAX_SIZE - BINGO_MIN_SIZE + 1 },
  (_, i) => BINGO_MIN_SIZE + i,
);

/** A blank tile: unnamed, one drop for one point. */
export const newBingoTile = (): IBingoTileInput => ({
  name: '',
  tiers: [{ quantity: 1, points: 1 }],
});

export const emptyBingoTiles = (size: number): IBingoTileInput[] =>
  Array.from({ length: size * size }, newBingoTile);

/** A served board back into builder inputs, each tile keeping its id. */
export const toBingoTileInputs = (tiles: IBingoTileLike[]): IBingoTileInput[] =>
  tiles.map(tile => ({
    id: tile.id,
    name: tile.name,
    ...(tile.description ? { description: tile.description } : {}),
    ...(tile.imageUrl ? { imageUrl: tile.imageUrl } : {}),
    tiers: tile.tiers.map(({ quantity, points }) => ({ quantity, points })),
  }));

/**
 * Re-cut the grid to a new size. Every tile keeps its row and column; cells
 * that fall outside the new grid are dropped and new cells start blank.
 */
export const resizeBingoTiles = (
  tiles: IBingoTileInput[],
  fromSize: number,
  toSize: number,
): IBingoTileInput[] =>
  Array.from({ length: toSize * toSize }, (_, index) => {
    const row = Math.floor(index / toSize);
    const column = index % toSize;
    return row < fromSize && column < fromSize
      ? tiles[row * fromSize + column] ?? newBingoTile()
      : newBingoTile();
  });

/** Tiles a resize to `toSize` would drop that someone has already worked on. */
export const tilesLostToResize = (
  tiles: IBingoTileInput[],
  fromSize: number,
  toSize: number,
): IBingoTileInput[] =>
  tiles.filter((tile, index) => {
    const outside =
      Math.floor(index / fromSize) >= toSize || index % fromSize >= toSize;
    return outside && tile.name.trim() !== '';
  });

export const swapBingoTiles = (
  tiles: IBingoTileInput[],
  a: number,
  b: number,
): IBingoTileInput[] =>
  tiles.map((tile, i) => (i === a ? tiles[b] : i === b ? tiles[a] : tile));

/**
 * The grid index one step from `index` in a direction, or null at the edge —
 * what the builder's move buttons swap with.
 */
export const neighbourIndex = (
  size: number,
  index: number,
  direction: 'up' | 'down' | 'left' | 'right',
): number | null => {
  const row = Math.floor(index / size);
  const column = index % size;
  switch (direction) {
    case 'up':
      return row > 0 ? index - size : null;
    case 'down':
      return row < size - 1 ? index + size : null;
    case 'left':
      return column > 0 ? index - 1 : null;
    case 'right':
      return column < size - 1 ? index + 1 : null;
  }
};

/** How many tiers the deepest tile has — the most bingo-bonus tiers a board can use. */
export const bingoTierCount = (tiles: { tiers: unknown[] }[]): number =>
  Math.max(1, ...tiles.map(tile => tile.tiers.length));

const isWholeNumber = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

/** What is wrong with a tile's tiers, or null. Mirrors the events API's rules. */
export const tierProblem = (tiers: IBingoTierInput[]): string | null => {
  if (tiers.length < 1 || tiers.length > BINGO_MAX_TIERS) {
    return `A tile has 1 to ${BINGO_MAX_TIERS} tiers.`;
  }
  for (const [t, tier] of tiers.entries()) {
    if (!isWholeNumber(tier.quantity, 1, 1000)) {
      return `Tier ${t + 1}: drops must be a whole number from 1 to 1000.`;
    }
    if (!isWholeNumber(tier.points, 0, 100_000)) {
      return `Tier ${t + 1}: points must be a whole number, 0 or more.`;
    }
    if (t > 0 && tier.quantity <= tiers[t - 1].quantity) {
      return `Tier ${t + 1} must need more drops than tier ${t}.`;
    }
    if (t > 0 && tier.points < tiers[t - 1].points) {
      return `Tier ${t + 1} can't be worth less than tier ${t}.`;
    }
  }
  return null;
};

/** What is wrong with the bingo bonuses, or null. */
export const lineBonusProblem = (
  lineBonuses: number[],
  tierCount: number,
): string | null => {
  if (lineBonuses.length > tierCount) {
    return `Only ${tierCount} bonus tier${tierCount === 1 ? '' : 's'} can be earned on this board.`;
  }
  for (const [t, bonus] of lineBonuses.entries()) {
    if (!isWholeNumber(bonus, 0, 100_000)) {
      return `Tier ${t + 1} bonus must be a whole number, 0 or more.`;
    }
    if (t > 0 && bonus < lineBonuses[t - 1]) {
      return `The tier ${t + 1} bonus can't be lower than tier ${t}'s.`;
    }
  }
  return null;
};

/** 1-based numbers of the tiles still waiting for a name. */
export const unnamedBingoTiles = (tiles: { name: string }[]): number[] =>
  tiles.flatMap((tile, index) => (tile.name.trim() ? [] : [index + 1]));

/**
 * Everything that would make the events API refuse this board, as messages
 * for the builder. Unnamed tiles only count when `requireNames` is set: a
 * draft may be saved half-built, a running bingo may not.
 */
export const bingoBoardProblems = (
  board: IBingoBoardInput,
  { requireNames }: { requireNames: boolean },
): string[] => {
  const unnamed = unnamedBingoTiles(board.tiles);
  return [
    ...(board.tiles.length !== board.size * board.size
      ? [
          `A ${board.size}x${board.size} board needs ${board.size * board.size} tiles.`,
        ]
      : []),
    ...(requireNames && unnamed.length
      ? [
          `${unnamed.length} tile${unnamed.length === 1 ? '' : 's'} still need${unnamed.length === 1 ? 's' : ''} a name: ${unnamed.map(n => `#${n}`).join(', ')}.`,
        ]
      : []),
    ...board.tiles.flatMap((tile, index) => {
      const problem = tierProblem(tile.tiers);
      return problem ? [`Tile #${index + 1}: ${problem}`] : [];
    }),
    ...[
      lineBonusProblem(board.lineBonuses, bingoTierCount(board.tiles)),
    ].flatMap(problem => (problem ? [problem] : [])),
  ];
};

/**
 * The most a team can score: every tile at its final tier, and every row,
 * column, and both diagonals at the top bonus.
 */
export const bingoMaxPoints = (board: IBingoBoardInput): number => {
  const tilePoints = board.tiles.reduce(
    (sum, tile) => sum + (tile.tiers.at(-1)?.points ?? 0),
    0,
  );
  return tilePoints + (board.size * 2 + 2) * (board.lineBonuses.at(-1) ?? 0);
};

/**
 * Ids of the tiles some team has approved or waiting drops on. The events API
 * refuses a live edit that removes one of these (edit it in place instead), so
 * the builder locks their replace buttons up front.
 */
export const bingoTilesInPlay = (
  standings: {
    tiles: { tileId: string; progress: number; pendingSubmissions: number }[];
  }[],
): Set<string> =>
  new Set(
    standings.flatMap(standing =>
      standing.tiles
        .filter(tile => tile.progress > 0 || tile.pendingSubmissions > 0)
        .map(tile => tile.tileId),
    ),
  );

/** "1 drop → 1 pt · 3 → 3 · 5 → 5", the one-line summary of a tile's tiers. */
export const describeBingoTiers = (tiers: IBingoTierInput[]): string => {
  const points = (n: number) => `${n} pt${n === 1 ? '' : 's'}`;
  if (tiers.length === 1) {
    const [only] = tiers;
    return only.quantity > 1
      ? `${only.quantity} drops for ${points(only.points)}`
      : points(only.points);
  }
  return tiers
    .map(tier => `${tier.quantity} for ${points(tier.points)}`)
    .join(' · ');
};

/** Past this many tiers the counts no longer fit in a tile's corner. */
const TIER_COUNTS_MAX_LISTED = 4;

/**
 * The drop counts shown in the corner of a builder tile: "5/15/25" for a tiered
 * tile, "×10" for a single counted tier, nothing for a single drop. A tile with
 * too many tiers to list says how many there are and the final count instead.
 */
export const bingoTierCountsLabel = (tiers: IBingoTierInput[]): string => {
  const last = tiers.at(-1);
  if (!last) {
    return '';
  }
  if (tiers.length === 1) {
    return last.quantity > 1 ? `×${last.quantity}` : '';
  }
  return tiers.length <= TIER_COUNTS_MAX_LISTED
    ? tiers.map(tier => tier.quantity).join('/')
    : `${tiers.length} tiers · ×${last.quantity}`;
};

/**
 * The bonus list the builder edits and submits: exactly one entry per tier the
 * board can reach. A missing higher tier inherits the last one (which is what
 * the events API pays past the end of the list anyway), extras are cut, and a
 * list of nothing but zeros collapses to "no bonus".
 */
export const fitLineBonuses = (
  lineBonuses: number[],
  tierCount: number,
): number[] => {
  const fitted = Array.from(
    { length: tierCount },
    (_, t) => lineBonuses[t] ?? lineBonuses.at(-1) ?? 0,
  );
  return fitted.some(bonus => bonus !== 0) ? fitted : [];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const optionalText = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined;

const parseTile = (raw: unknown): IBingoTileInput | null => {
  if (!isRecord(raw) || !Array.isArray(raw.tiers)) {
    return null;
  }
  const tiers = raw.tiers.flatMap(tier =>
    isRecord(tier) &&
    typeof tier.quantity === 'number' &&
    typeof tier.points === 'number'
      ? [{ quantity: tier.quantity, points: tier.points }]
      : [],
  );
  if (tiers.length !== raw.tiers.length) {
    return null;
  }
  const id = optionalText(raw.id);
  const description = optionalText(raw.description);
  const imageUrl = optionalText(raw.imageUrl);
  return {
    ...(id ? { id } : {}),
    name: typeof raw.name === 'string' ? raw.name.trim() : '',
    ...(description ? { description } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    tiers,
  };
};

/**
 * The board the builder posted (JSON in a hidden input) back into a typed
 * board, or null when it isn't one. Only the shape is checked here, and only
 * known fields survive — whether the board is legal is the events API's call.
 */
export const parseBingoBoardPayload = (
  raw: string,
): IBingoBoardInput | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.size !== 'number' ||
    !Array.isArray(parsed.tiles) ||
    !Array.isArray(parsed.lineBonuses) ||
    !parsed.lineBonuses.every(
      (bonus): bonus is number => typeof bonus === 'number',
    )
  ) {
    return null;
  }
  const tiles = parsed.tiles.flatMap(tile => {
    const parsedTile = parseTile(tile);
    return parsedTile ? [parsedTile] : [];
  });
  return tiles.length === parsed.tiles.length
    ? { size: parsed.size, lineBonuses: parsed.lineBonuses, tiles }
    : null;
};
