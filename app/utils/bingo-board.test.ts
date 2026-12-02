import { describe, expect, it } from 'vitest';
import {
  bingoBoardProblems,
  bingoMaxPoints,
  bingoTierCount,
  bingoTilesInPlay,
  bingoTierCountsLabel,
  describeBingoTiers,
  emptyBingoTiles,
  fitLineBonuses,
  IBingoTileInput,
  lineBonusProblem,
  neighbourIndex,
  parseBingoBoardPayload,
  resizeBingoTiles,
  swapBingoTiles,
  tierProblem,
  tilesLostToResize,
  toBingoTileInputs,
  unnamedBingoTiles,
} from './bingo-board';

const SEED_TIERS = [
  { quantity: 1, points: 1 },
  { quantity: 3, points: 3 },
  { quantity: 5, points: 5 },
];

const named = (
  name: string,
  tiers = [{ quantity: 1, points: 2 }],
): IBingoTileInput => ({
  name,
  tiers,
});

// A 3x3 named by position: "r1c1" ... "r3c3"
const grid = (size: number): IBingoTileInput[] =>
  Array.from({ length: size * size }, (_, i) =>
    named(`r${Math.floor(i / size) + 1}c${(i % size) + 1}`),
  );

describe('emptyBingoTiles', () => {
  it('fills the grid with independent blank tiles', () => {
    const tiles = emptyBingoTiles(4);
    expect(tiles).toHaveLength(16);
    expect(tiles[0]).toEqual({ name: '', tiers: [{ quantity: 1, points: 1 }] });
    expect(tiles[0]).not.toBe(tiles[1]);
  });
});

describe('toBingoTileInputs', () => {
  it('keeps ids and drops the served-only fields', () => {
    const served = [
      {
        id: 'a1',
        index: 0,
        row: 1,
        column: 1,
        name: 'Gauntlet seeds',
        description: 'Any seed',
        imageUrl: null,
        quantity: 5,
        tiers: SEED_TIERS.map((tier, t) => ({ tier: t + 1, ...tier })),
      },
      {
        id: 'b2',
        name: '',
        description: null,
        imageUrl: 'https://oldschool.runescape.wiki/images/Vorkath.png',
        tiers: [{ quantity: 1, points: 4 }],
      },
    ];

    expect(toBingoTileInputs(served)).toEqual([
      {
        id: 'a1',
        name: 'Gauntlet seeds',
        description: 'Any seed',
        tiers: SEED_TIERS,
      },
      {
        id: 'b2',
        name: '',
        imageUrl: 'https://oldschool.runescape.wiki/images/Vorkath.png',
        tiers: [{ quantity: 1, points: 4 }],
      },
    ]);
  });
});

describe('resizeBingoTiles', () => {
  it('keeps every tile at its row and column when the grid grows', () => {
    const resized = resizeBingoTiles(grid(3), 3, 4);

    expect(resized).toHaveLength(16);
    expect(resized.map(t => t.name)).toEqual([
      'r1c1',
      'r1c2',
      'r1c3',
      '',
      'r2c1',
      'r2c2',
      'r2c3',
      '',
      'r3c1',
      'r3c2',
      'r3c3',
      '',
      '',
      '',
      '',
      '',
    ]);
  });

  it('drops the outer row and column when the grid shrinks', () => {
    const resized = resizeBingoTiles(grid(4), 4, 3);

    expect(resized.map(t => t.name)).toEqual([
      'r1c1',
      'r1c2',
      'r1c3',
      'r2c1',
      'r2c2',
      'r2c3',
      'r3c1',
      'r3c2',
      'r3c3',
    ]);
  });

  it('reports the named tiles a shrink would throw away', () => {
    const tiles = grid(4).map((tile, i) =>
      i === 15 ? { ...tile, name: '  ' } : tile,
    );

    expect(tilesLostToResize(tiles, 4, 3).map(t => t.name)).toEqual([
      'r1c4',
      'r2c4',
      'r3c4',
      'r4c1',
      'r4c2',
      'r4c3',
    ]);
    expect(tilesLostToResize(tiles, 4, 5)).toEqual([]);
  });
});

describe('moving tiles', () => {
  it('swaps two tiles without touching the rest', () => {
    const tiles = grid(3);
    const swapped = swapBingoTiles(tiles, 0, 4);

    expect(swapped[0].name).toBe('r2c2');
    expect(swapped[4].name).toBe('r1c1');
    expect(swapped[8]).toBe(tiles[8]);
    expect(tiles[0].name).toBe('r1c1');
  });

  it('finds the neighbour in each direction and stops at the edges', () => {
    // Centre of a 3x3
    expect(neighbourIndex(3, 4, 'up')).toBe(1);
    expect(neighbourIndex(3, 4, 'down')).toBe(7);
    expect(neighbourIndex(3, 4, 'left')).toBe(3);
    expect(neighbourIndex(3, 4, 'right')).toBe(5);
    // Corners
    expect(neighbourIndex(3, 0, 'up')).toBeNull();
    expect(neighbourIndex(3, 0, 'left')).toBeNull();
    expect(neighbourIndex(3, 8, 'down')).toBeNull();
    expect(neighbourIndex(3, 8, 'right')).toBeNull();
    // End of a row must not wrap onto the next one
    expect(neighbourIndex(3, 2, 'right')).toBeNull();
    expect(neighbourIndex(3, 3, 'left')).toBeNull();
  });
});

describe('tierProblem', () => {
  it('accepts climbing quantities with points that never drop', () => {
    expect(tierProblem(SEED_TIERS)).toBeNull();
    expect(tierProblem([{ quantity: 1, points: 0 }])).toBeNull();
    expect(
      tierProblem([
        { quantity: 1, points: 2 },
        { quantity: 2, points: 2 },
      ]),
    ).toBeNull();
  });

  it('explains what is wrong', () => {
    expect(tierProblem([])).toMatch(/1 to 10 tiers/);
    expect(tierProblem([{ quantity: 0, points: 1 }])).toMatch(/Tier 1: drops/);
    expect(tierProblem([{ quantity: 1.5, points: 1 }])).toMatch(
      /Tier 1: drops/,
    );
    expect(tierProblem([{ quantity: 1, points: -1 }])).toMatch(
      /Tier 1: points/,
    );
    expect(
      tierProblem([
        { quantity: 3, points: 1 },
        { quantity: 3, points: 2 },
      ]),
    ).toBe('Tier 2 must need more drops than tier 1.');
    expect(
      tierProblem([
        { quantity: 1, points: 5 },
        { quantity: 2, points: 4 },
      ]),
    ).toBe("Tier 2 can't be worth less than tier 1.");
  });
});

describe('lineBonusProblem', () => {
  it('allows no bonus, or one per tier the board can reach', () => {
    expect(lineBonusProblem([], 1)).toBeNull();
    expect(lineBonusProblem([10, 20, 30], 3)).toBeNull();
    expect(lineBonusProblem([10, 10], 3)).toBeNull();
  });

  it('rejects unreachable, shrinking, and non-whole bonuses', () => {
    expect(lineBonusProblem([10, 20], 1)).toMatch(
      /Only 1 bonus tier can be earned/,
    );
    expect(lineBonusProblem([10, 5], 3)).toBe(
      "The tier 2 bonus can't be lower than tier 1's.",
    );
    expect(lineBonusProblem([2.5], 3)).toMatch(/Tier 1 bonus/);
  });
});

describe('bingoBoardProblems', () => {
  const board = (tiles: IBingoTileInput[], lineBonuses: number[] = []) => ({
    size: 3,
    lineBonuses,
    tiles,
  });

  it('passes a finished board', () => {
    expect(bingoBoardProblems(board(grid(3)), { requireNames: true })).toEqual(
      [],
    );
  });

  it('lets a draft go unnamed but not a running bingo', () => {
    const tiles = grid(3).map((tile, i) =>
      i === 2 || i === 6 ? { ...tile, name: '' } : tile,
    );

    expect(unnamedBingoTiles(tiles)).toEqual([3, 7]);
    expect(bingoBoardProblems(board(tiles), { requireNames: false })).toEqual(
      [],
    );
    expect(bingoBoardProblems(board(tiles), { requireNames: true })).toEqual([
      '2 tiles still need a name: #3, #7.',
    ]);
  });

  it('names the tile with broken tiers, draft or not', () => {
    const tiles = grid(3).map((tile, i) =>
      i === 4
        ? {
            ...tile,
            tiers: [
              { quantity: 2, points: 1 },
              { quantity: 1, points: 2 },
            ],
          }
        : tile,
    );

    expect(bingoBoardProblems(board(tiles), { requireNames: false })).toEqual([
      'Tile #5: Tier 2 must need more drops than tier 1.',
    ]);
  });

  it('checks the bonuses against the deepest tile', () => {
    expect(
      bingoBoardProblems(board(grid(3), [5, 10]), { requireNames: true }),
    ).toEqual(['Only 1 bonus tier can be earned on this board.']);
    const deep = grid(3).map((tile, i) =>
      i === 0 ? { ...tile, tiers: SEED_TIERS } : tile,
    );
    expect(bingoTierCount(deep)).toBe(3);
    expect(
      bingoBoardProblems(board(deep, [5, 10]), { requireNames: true }),
    ).toEqual([]);
  });

  it('notices a grid that lost tiles', () => {
    expect(
      bingoBoardProblems(board(grid(3).slice(1)), { requireNames: false }),
    ).toEqual(['A 3x3 board needs 9 tiles.']);
  });
});

describe('bingoMaxPoints', () => {
  it('adds every final tier and every line at the top bonus', () => {
    const tiles = Array.from({ length: 9 }, () => named('x', SEED_TIERS));
    // 9 tiles x 5 pts + (3 rows + 3 columns + 2 diagonals) x 30
    expect(bingoMaxPoints({ size: 3, lineBonuses: [10, 20, 30], tiles })).toBe(
      45 + 240,
    );
    expect(bingoMaxPoints({ size: 3, lineBonuses: [], tiles })).toBe(45);
  });
});

describe('bingoTilesInPlay', () => {
  it('collects tiles with approved or waiting drops across every team', () => {
    const tile = (
      tileId: string,
      progress: number,
      pendingSubmissions: number,
    ) => ({ tileId, progress, pendingSubmissions });
    const inPlay = bingoTilesInPlay([
      { tiles: [tile('a', 2, 0), tile('b', 0, 0), tile('c', 0, 1)] },
      { tiles: [tile('a', 0, 0), tile('b', 0, 0), tile('d', 5, 0)] },
    ]);

    expect([...inPlay].sort()).toEqual(['a', 'c', 'd']);
  });
});

describe('describeBingoTiers', () => {
  it('summarises a tile in one line', () => {
    expect(describeBingoTiers([{ quantity: 1, points: 3 }])).toBe('3 pts');
    expect(describeBingoTiers([{ quantity: 10, points: 1 }])).toBe(
      '10 drops for 1 pt',
    );
    expect(describeBingoTiers(SEED_TIERS)).toBe(
      '1 for 1 pt · 3 for 3 pts · 5 for 5 pts',
    );
  });
});

describe('bingoTierCountsLabel', () => {
  it('lists the drops each tier needs', () => {
    expect(bingoTierCountsLabel(SEED_TIERS)).toBe('1/3/5');
    expect(
      bingoTierCountsLabel([
        { quantity: 5, points: 1 },
        { quantity: 15, points: 3 },
        { quantity: 25, points: 5 },
      ]),
    ).toBe('5/15/25');
  });

  it('shows a single counted tier as a multiplier and a single drop as nothing', () => {
    expect(bingoTierCountsLabel([{ quantity: 10, points: 1 }])).toBe('×10');
    expect(bingoTierCountsLabel([{ quantity: 1, points: 3 }])).toBe('');
  });

  it('falls back to the tier count and final total when there are too many to list', () => {
    const tiers = [1, 2, 3, 4, 5].map(quantity => ({ quantity, points: 1 }));

    expect(bingoTierCountsLabel(tiers)).toBe('5 tiers · ×5');
  });
});

describe('fitLineBonuses', () => {
  it('holds one bonus per reachable tier', () => {
    expect(fitLineBonuses([10, 20, 30], 3)).toEqual([10, 20, 30]);
    // Deeper board: the new tier inherits the last bonus
    expect(fitLineBonuses([10, 20], 4)).toEqual([10, 20, 20, 20]);
    // Shallower board: unreachable tiers are cut
    expect(fitLineBonuses([10, 20, 30], 1)).toEqual([10]);
  });

  it('treats all zeros as no bonus', () => {
    expect(fitLineBonuses([], 3)).toEqual([]);
    expect(fitLineBonuses([0, 0, 0], 3)).toEqual([]);
    expect(fitLineBonuses([0, 0, 5], 3)).toEqual([0, 0, 5]);
  });
});

describe('parseBingoBoardPayload', () => {
  const payload = (board: unknown) => JSON.stringify(board);

  it('reads a posted board, keeping only the fields the API takes', () => {
    const board = parseBingoBoardPayload(
      payload({
        size: 3,
        lineBonuses: [5],
        junk: true,
        tiles: [
          {
            id: 'abc',
            name: '  Gauntlet seeds ',
            description: ' Any seed ',
            imageUrl: '',
            tiers: SEED_TIERS,
            index: 4,
          },
          { name: '', tiers: [{ quantity: 1, points: 1, tier: 1 }] },
        ],
      }),
    );

    expect(board).toEqual({
      size: 3,
      lineBonuses: [5],
      tiles: [
        {
          id: 'abc',
          name: 'Gauntlet seeds',
          description: 'Any seed',
          tiers: SEED_TIERS,
        },
        { name: '', tiers: [{ quantity: 1, points: 1 }] },
      ],
    });
  });

  it('rejects anything that is not a board', () => {
    const tile = { name: 'A', tiers: [{ quantity: 1, points: 1 }] };
    expect(parseBingoBoardPayload('not json')).toBeNull();
    expect(parseBingoBoardPayload(payload([tile]))).toBeNull();
    expect(
      parseBingoBoardPayload(
        payload({ size: '3', lineBonuses: [], tiles: [tile] }),
      ),
    ).toBeNull();
    expect(
      parseBingoBoardPayload(payload({ size: 3, tiles: [tile] })),
    ).toBeNull();
    expect(
      parseBingoBoardPayload(
        payload({ size: 3, lineBonuses: ['10'], tiles: [tile] }),
      ),
    ).toBeNull();
    expect(
      parseBingoBoardPayload(
        payload({ size: 3, lineBonuses: [], tiles: [{ name: 'A' }] }),
      ),
    ).toBeNull();
    expect(
      parseBingoBoardPayload(
        payload({
          size: 3,
          lineBonuses: [],
          tiles: [{ name: 'A', tiers: [{ quantity: '1', points: 1 }] }],
        }),
      ),
    ).toBeNull();
  });
});
