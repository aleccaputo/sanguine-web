import { normalizeRsn } from '~/utils/collection-log';
import {
  competitionScore,
  type ICompetitionScoreOverride,
} from '~/utils/competition-score';
import { canonicalItemNames, type ItemNameIndex } from '~/utils/item-match';

/**
 * Pure aggregation for the bingo stats page: the events API's approved drops
 * and rosters, joined to what each member gained in the bingo's WOM
 * competition. Nothing here knows which bingo it is.
 */

/** One approved drop, flattened out of its team's standing. */
export interface IBingoStatsDrop {
  teamId: string;
  tileIndex: number;
  /** What dropped, when the submitter said */
  item: string | null;
  note: string | null;
  approvedAt: string;
  /** Submitter's Discord id; null when the API stripped it (public payload) */
  memberId: string | null;
}

export interface IBingoRoster {
  teamId: string;
  memberIds: string[];
}

/** One WOM account's gains over the competition. */
export interface IAccountGains {
  rsn: string;
  /** WOM's own total for the account, across the competition's metrics */
  total: number;
  gainedByMetric: Record<string, number>;
}

/** A member's gains, their main and any alts in the competition added up. */
export interface IMemberGains {
  total: number;
  gainedByMetric: Record<string, number>;
}

const addMetrics = (
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> =>
  Object.entries(b).reduce(
    (sum, [metric, gained]) => ({
      ...sum,
      [metric]: (sum[metric] ?? 0) + gained,
    }),
    a,
  );

/**
 * Competition gains per Discord id. WOM knows accounts and the bingo knows
 * members, so each account is credited to whoever owns its name (nickname or
 * alt); an account nobody owns is left out.
 */
export const sumGainsByMember = (
  accounts: IAccountGains[],
  discordIdByRsn: Map<string, string>,
): Record<string, IMemberGains> =>
  accounts.reduce<Record<string, IMemberGains>>((acc, account) => {
    const memberId = discordIdByRsn.get(normalizeRsn(account.rsn));
    if (!memberId) {
      return acc;
    }
    const prev = acc[memberId];
    return {
      ...acc,
      [memberId]: {
        total: (prev?.total ?? 0) + account.total,
        gainedByMetric: addMetrics(
          prev?.gainedByMetric ?? {},
          account.gainedByMetric,
        ),
      },
    };
  }, {});

export interface IBingoMemberStats {
  memberId: string;
  teamId: string;
  drops: number;
  /** Distinct tiles the member has an approved drop on */
  tiles: number;
  latestAt: string | null;
  /**
   * What the competition ranks on (see competitionScore); null when none of
   * the member's accounts are in it, which is not the same as having gained 0.
   */
  score: number | null;
  gainedByMetric: Record<string, number>;
}

/**
 * One row per member: everyone on a roster, whether or not they have a drop,
 * plus anyone with an approved drop who is no longer on one (credited to the
 * team the drop counted for). Most drops first, then highest score.
 */
export const buildMemberStats = (
  rosters: IBingoRoster[],
  drops: IBingoStatsDrop[],
  gainsByMember: Record<string, IMemberGains>,
  scoreOverride: ICompetitionScoreOverride | undefined,
): IBingoMemberStats[] => {
  const rosterTeamByMember = new Map(
    rosters.flatMap(roster =>
      roster.memberIds.map(memberId => [memberId, roster.teamId] as const),
    ),
  );
  const teamByMember = drops.reduce(
    (map, drop) =>
      drop.memberId && !map.has(drop.memberId)
        ? new Map(map).set(drop.memberId, drop.teamId)
        : map,
    rosterTeamByMember,
  );
  return [...teamByMember.entries()]
    .map(([memberId, teamId]) => {
      const own = drops.filter(drop => drop.memberId === memberId);
      const gains = gainsByMember[memberId];
      return {
        memberId,
        teamId,
        drops: own.length,
        tiles: new Set(own.map(drop => drop.tileIndex)).size,
        latestAt: own.reduce<string | null>(
          (latest, drop) =>
            latest && latest.localeCompare(drop.approvedAt) >= 0
              ? latest
              : drop.approvedAt,
          null,
        ),
        score: gains
          ? competitionScore(gains.total, gains.gainedByMetric, scoreOverride)
          : null,
        gainedByMetric: gains?.gainedByMetric ?? {},
      };
    })
    .sort(
      (a, b) =>
        b.drops - a.drops ||
        (b.score ?? -1) - (a.score ?? -1) ||
        a.memberId.localeCompare(b.memberId),
    );
};

export interface IBingoTeamTotals {
  /** Every approved drop for the team, submitter known or not */
  drops: number;
  members: number;
  /** Members with an account in the competition */
  tracked: number;
  /** The tracked members' scores added up; null when nobody is tracked */
  score: number | null;
}

export const buildTeamTotals = (
  teamIds: string[],
  drops: IBingoStatsDrop[],
  members: IBingoMemberStats[],
): Record<string, IBingoTeamTotals> =>
  Object.fromEntries(
    teamIds.map(teamId => {
      const team = members.filter(member => member.teamId === teamId);
      const scores = team
        .map(member => member.score)
        .filter((score): score is number => score !== null);
      return [
        teamId,
        {
          drops: drops.filter(drop => drop.teamId === teamId).length,
          members: team.length,
          tracked: scores.length,
          score:
            scores.length > 0
              ? scores.reduce((sum, score) => sum + score, 0)
              : null,
        },
      ];
    }),
  );

/** Score spent per drop; null without drops or a score, where a rate means nothing. */
export const scorePerDrop = (
  score: number | null,
  drops: number,
): number | null => (score !== null && drops > 0 ? score / drops : null);

/**
 * Members who needed the least score per drop, luckiest first. Only members
 * with a drop and some score to their name: a drop on zero tracked hours is a
 * tracking gap, not a spoon.
 */
export const rankSpoons = <
  T extends Pick<IBingoMemberStats, 'score' | 'drops'>,
>(
  members: T[],
): T[] =>
  members
    .filter(member => member.drops > 0 && (member.score ?? 0) > 0)
    .sort(
      (a, b) =>
        (scorePerDrop(a.score, a.drops) ?? 0) -
        (scorePerDrop(b.score, b.drops) ?? 0),
    );

/** Drops per tile index, each list oldest approval first. */
export const groupBingoDropsByTile = <T extends IBingoStatsDrop>(
  drops: T[],
): Record<number, T[]> =>
  [...drops]
    .sort((a, b) => a.approvedAt.localeCompare(b.approvedAt))
    .reduce<Record<number, T[]>>(
      (acc, drop) => ({
        ...acc,
        [drop.tileIndex]: [...(acc[drop.tileIndex] ?? []), drop],
      }),
      {},
    );

/**
 * The same drops with each `item` replaced by the name its item goes by. The
 * item is free text, so spellings are grouped per tile (see item-match): one
 * tile's drops are a small enough pool that a typo apart, or a shortened name,
 * means the same item. Shortened names are only folded in when `itemNames`
 * (the real item names) is given.
 */
export const canonicalizeDropItems = <T extends IBingoStatsDrop>(
  drops: T[],
  itemNames?: ItemNameIndex,
): T[] => {
  const namesByTile = new Map(
    [...new Set(drops.map(drop => drop.tileIndex))].map(tileIndex => [
      tileIndex,
      canonicalItemNames(
        drops
          .filter(drop => drop.tileIndex === tileIndex)
          .flatMap(drop => (drop.item ? [drop.item] : [])),
        itemNames,
      ),
    ]),
  );
  return drops.map(drop => ({
    ...drop,
    item:
      (drop.item && namesByTile.get(drop.tileIndex)?.get(drop.item.trim())) ||
      null,
  }));
};

export interface IItemTally {
  name: string;
  count: number;
}

/** How many times each named item dropped, most first (ties alphabetical). */
export const tallyItems = (drops: IBingoStatsDrop[]): IItemTally[] =>
  Object.entries(
    drops.reduce<Record<string, number>>(
      (acc, drop) =>
        drop.item ? { ...acc, [drop.item]: (acc[drop.item] ?? 0) + 1 } : acc,
      {},
    ),
  )
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
