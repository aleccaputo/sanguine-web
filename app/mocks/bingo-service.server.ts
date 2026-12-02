import type { IBingo } from '../services/bingo-service.server';
import type { IAdminBingo } from '../services/events-admin-service.server';
import { mockAdminBingo, mockDraftAdminBingo } from './bingo-fixture.server';

// MOCK_MODE stand-in for the public /bingos/current endpoint: the shared
// fixture with everything the real public serializer strips taken out
// (rosters, roles, drop submitters, channel config, the board version).
const toPublic = (bingo: IAdminBingo): IBingo => ({
  event: bingo.event,
  board: {
    size: bingo.board.size,
    tileCount: bingo.board.tileCount,
    tierCount: bingo.board.tierCount,
    lineBonuses: bingo.board.lineBonuses,
    maxPoints: bingo.board.maxPoints,
    tiles: bingo.board.tiles,
    lines: bingo.board.lines,
  },
  standings: bingo.standings.map(standing => ({
    teamId: standing.teamId,
    name: standing.name,
    rank: standing.rank,
    points: standing.points,
    tilePoints: standing.tilePoints,
    linePoints: standing.linePoints,
    completedTiles: standing.completedTiles,
    pendingSubmissions: standing.pendingSubmissions,
    lastProgressAt: standing.lastProgressAt,
    tiles: standing.tiles,
    lines: standing.lines,
    approvedDrops: standing.approvedDrops.map(drop => ({
      tileId: drop.tileId,
      tileIndex: drop.tileIndex,
      item: drop.item,
      note: drop.note,
      submittedAt: drop.submittedAt,
      approvedAt: drop.approvedAt,
    })),
  })),
});

// Same switches as the admin mock: MOCK_EMPTY_BINGO=1 serves nothing,
// MOCK_DRAFT_BINGO=1 a draft, MOCK_COMPLETED_BINGO=1 a finished bingo (which the
// public endpoint keeps serving after the admin "open" read has gone quiet).
export const getCurrentBingo = async (): Promise<IBingo | null> => {
  if (process.env.MOCK_EMPTY_BINGO === '1') {
    return null;
  }
  if (process.env.MOCK_DRAFT_BINGO === '1') {
    return toPublic(mockDraftAdminBingo);
  }
  return toPublic(
    process.env.MOCK_COMPLETED_BINGO === '1'
      ? {
          ...mockAdminBingo,
          event: { ...mockAdminBingo.event, status: 'COMPLETED' },
        }
      : mockAdminBingo,
  );
};
