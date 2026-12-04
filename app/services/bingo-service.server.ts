import * as process from 'process';
import { trackOutbound } from '~/utils/outbound.server';

/**
 * Client for the sanguine-events public bingo endpoint (no auth). This module
 * owns only the I/O (and is swapped for app/mocks/bingo-service.server.ts under
 * MOCK_MODE); the shapes mirror the API's public bingo serializer.
 */
const EVENTS_API_URL = process.env.EVENTS_API_URL ?? 'http://localhost:8080';

// A hung connection must abort rather than hold every awaiting loader open.
const EVENTS_API_TIMEOUT_MS = 8_000;

/** One scoring step on a tile. */
export interface IBingoTier {
  /** 1-based */
  tier: number;
  /** Approved drops that reach this tier */
  quantity: number;
  /** What the tile is worth once here (the highest tier reached, not the sum) */
  points: number;
}

export interface IBingoTile {
  /** Stable id: board edits send it back, progress overrides address it */
  id: string;
  /** Grid position, row by row from 0 */
  index: number;
  /** 1-based */
  row: number;
  column: number;
  /** Empty on a draft tile nobody has filled in yet */
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** Approved drops that max the tile out */
  quantity: number;
  tiers: IBingoTier[];
}

export type BingoLineKind = 'ROW' | 'COLUMN' | 'DIAGONAL';

/** A row, column, or diagonal a bingo is scored on. */
export interface IBingoLine {
  kind: BingoLineKind;
  /** 0-based row/column; diagonals: 0 runs ↘, 1 runs ↙ */
  index: number;
  tileIndexes: number[];
}

/** A line a team has a bingo on, with the tier and bonus it has reached. */
export interface IBingoTeamLine {
  kind: BingoLineKind;
  index: number;
  tier: number;
  points: number;
}

/** One team's standing on one tile. */
export interface IBingoTileStanding {
  tileId: string;
  tileIndex: number;
  /** Approved drops so far */
  progress: number;
  /** Tiers reached (0 = none yet) */
  tier: number;
  points: number;
  complete: boolean;
  /** Submissions for this tile waiting in the approvals channel */
  pendingSubmissions: number;
}

/** One approved drop on a tile. The submitter is admin-payload only. */
export interface IBingoDrop {
  tileId: string;
  tileIndex: number;
  /** What dropped, when the submitter said (absent on older API deploys) */
  item?: string | null;
  note: string | null;
  submittedAt: string;
  approvedAt: string;
}

/**
 * A team and its board. Every team plays the same grid, but its progress is
 * its own: `tiles` is that team's state on each tile, in grid order.
 */
export interface IBingoStanding {
  teamId: string;
  name: string;
  /** 1-based, most points first */
  rank: number;
  points: number;
  tilePoints: number;
  /** Bonus points from completed rows, columns, and diagonals */
  linePoints: number;
  completedTiles: number;
  pendingSubmissions: number;
  lastProgressAt: string | null;
  tiles: IBingoTileStanding[];
  lines: IBingoTeamLine[];
  approvedDrops: IBingoDrop[];
}

export interface IBingo {
  event: {
    id: string;
    name: string;
    status: 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
    startDate: string;
    endDate: string;
    /** The end is an exact date and time staff chose, not start + days */
    fixedEnd?: boolean;
    /** When staff expect to start a draft; null or absent when not set */
    plannedStart?: string | null;
  };
  board: {
    /** The grid is size x size */
    size: number;
    tileCount: number;
    /** How many tiers the deepest tile has */
    tierCount: number;
    /** lineBonuses[t-1] = bonus for a line with every tile at tier t */
    lineBonuses: number[];
    maxPoints: number;
    tiles: IBingoTile[];
    lines: IBingoLine[];
  };
  standings: IBingoStanding[];
}

/**
 * The open bingo, or the most recently completed one for a couple of weeks
 * after it ends. Null when there is neither.
 */
export const getCurrentBingo = async (): Promise<IBingo | null> => {
  const response = await trackOutbound(
    'events-api',
    'GET /bingos/current',
    () =>
      fetch(`${EVENTS_API_URL}/bingos/current`, {
        signal: AbortSignal.timeout(EVENTS_API_TIMEOUT_MS),
      }),
  );
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Events API returned ${response.status}`);
  }
  return (await response.json()) as IBingo;
};
