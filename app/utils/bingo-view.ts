// Read-side helpers for the public bingo page: turning a team's per-tile
// standing into what its board shows.

import type {
  BingoLineKind,
  IBingoLine,
  IBingoTeamLine,
} from '~/services/bingo-service.server';

/** How far along a team is on one tile, as the board colours it. */
export type BingoTileState = 'untouched' | 'pending' | 'progress' | 'complete';

export const bingoTileState = (tile: {
  progress: number;
  complete: boolean;
  pendingSubmissions: number;
}): BingoTileState => {
  if (tile.complete) {
    return 'complete';
  }
  if (tile.progress > 0) {
    return 'progress';
  }
  return tile.pendingSubmissions > 0 ? 'pending' : 'untouched';
};

export const bingoLineLabel = (line: {
  kind: BingoLineKind;
  index: number;
}): string => {
  switch (line.kind) {
    case 'ROW':
      return `Row ${line.index + 1}`;
    case 'COLUMN':
      return `Column ${line.index + 1}`;
    case 'DIAGONAL':
      return line.index === 0 ? 'Diagonal ↘' : 'Diagonal ↙';
  }
};

/**
 * Grid indexes that sit on a line the team has a bingo on, each mapped to the
 * highest tier of any such line through it — what the board rings in gold.
 */
export const bingoTierByTile = (
  lines: IBingoLine[],
  teamLines: IBingoTeamLine[],
): Map<number, number> =>
  teamLines.reduce((tierByTile, teamLine) => {
    const line = lines.find(
      candidate =>
        candidate.kind === teamLine.kind && candidate.index === teamLine.index,
    );
    return (line?.tileIndexes ?? []).reduce(
      (acc, tileIndex) =>
        acc.set(tileIndex, Math.max(acc.get(tileIndex) ?? 0, teamLine.tier)),
      tierByTile,
    );
  }, new Map<number, number>());

/**
 * The mark a tile on a bingo line carries: one star per tier of the bingo, so a
 * tier 2 line reads differently from a tier 1 one at a glance. Past three the
 * stars would crowd the tile, so it becomes a count.
 */
export const bingoStars = (tier: number): string =>
  tier <= 3 ? '★'.repeat(Math.max(1, tier)) : `★×${tier}`;

/** A team accent (#RRGGBB) at an opacity, as #RRGGBBAA. */
export const withAlpha = (hex: string, alpha: number): string =>
  `${hex}${Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')}`;

/**
 * How full each tier's segment of a tile's bar is (0 to 1), in tier order: 1 for
 * a tier already reached, a fraction for the one being worked on, 0 beyond it.
 * The board shows tiers this way rather than by shade, which three steps of one
 * colour could not make readable.
 */
export const bingoTierFills = (
  tiers: { quantity: number }[],
  progress: number,
): number[] =>
  tiers.map((tier, index) => {
    const from = tiers[index - 1]?.quantity ?? 0;
    const span = tier.quantity - from;
    if (span <= 0) {
      return progress >= tier.quantity ? 1 : 0;
    }
    return Math.min(1, Math.max(0, (progress - from) / span));
  });

/** Every team's drops in one list, newest approval first. */
export const latestBingoDrops = <
  TTeam extends { drops: { approvedAt: string }[] },
>(
  teams: TTeam[],
  limit: number,
): { team: TTeam; drop: TTeam['drops'][number] }[] =>
  teams
    .flatMap(team => team.drops.map(drop => ({ team, drop })))
    .sort((a, b) => b.drop.approvedAt.localeCompare(a.drop.approvedAt))
    .slice(0, limit);

/**
 * Who is in front, for the page header: "Reapers leads with 42 pts", or the
 * tie when the top teams are level. Null before anyone has scored.
 */
export const bingoLeaderLine = (
  teams: { name: string; rank: number; points: number }[],
  { over }: { over: boolean },
): string | null => {
  const leaders = teams.filter(team => team.rank === 1 && team.points > 0);
  if (leaders.length === 0) {
    return null;
  }
  const points = `${leaders[0].points} pt${leaders[0].points === 1 ? '' : 's'}`;
  if (leaders.length === 1) {
    return `${leaders[0].name} ${over ? 'won' : 'leads'} with ${points}`;
  }
  const who =
    leaders.length <= 3
      ? leaders.map(team => team.name).join(', ')
      : `${leaders.length} teams`;
  return `${who} tied ${over ? 'for 1st' : 'for the lead'} on ${points}`;
};

/**
 * How long until a bingo starts, for the pre-start notice: "in 2 days 3 hours",
 * "in 5 hours 12 minutes", "in 12 minutes". The two largest units only, and
 * null once the moment has arrived.
 */
export const startsInLabel = (msUntilStart: number): string | null => {
  const totalMinutes = Math.ceil(msUntilStart / 60_000);
  if (totalMinutes <= 0) {
    return null;
  }
  const unit = (n: number, name: string) => `${n} ${name}${n === 1 ? '' : 's'}`;
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const parts =
    days > 0
      ? [unit(days, 'day'), hours > 0 ? unit(hours, 'hour') : null]
      : hours > 0
        ? [unit(hours, 'hour'), minutes > 0 ? unit(minutes, 'minute') : null]
        : [unit(minutes, 'minute')];
  return `in ${parts.filter(Boolean).join(' ')}`;
};
