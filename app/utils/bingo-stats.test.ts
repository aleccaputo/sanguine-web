import { describe, expect, it } from 'vitest';
import {
  buildMemberStats,
  buildTeamTotals,
  canonicalizeDropItems,
  groupBingoDropsByTile,
  rankSpoons,
  scorePerDrop,
  sumGainsByMember,
  tallyItems,
  type IBingoStatsDrop,
} from './bingo-stats';
import { buildItemNameIndex } from './item-match';

const HOURS = { label: 'Hours', metrics: ['ehb', 'ehp'] };

const drop = (
  teamId: string,
  tileIndex: number,
  memberId: string | null,
  approvedAt = '2026-12-05T10:00:00.000Z',
): IBingoStatsDrop => ({
  teamId,
  tileIndex,
  item: null,
  note: null,
  approvedAt,
  memberId,
});

describe('sumGainsByMember', () => {
  const owners = new Map([
    ['crobat', 'd1'],
    ['crobat alt', 'd1'],
    ['l ang', 'd2'],
  ]);

  it("adds a member's main and alt accounts together", () => {
    const gains = sumGainsByMember(
      [
        { rsn: 'Crobat', total: 931, gainedByMetric: { brutus: 922, ehb: 9 } },
        { rsn: 'Crobat Alt', total: 3, gainedByMetric: { ehb: 2, ehp: 1 } },
      ],
      owners,
    );
    expect(gains.d1).toEqual({
      total: 934,
      gainedByMetric: { brutus: 922, ehb: 11, ehp: 1 },
    });
  });

  it('matches names however WOM formats them', () => {
    expect(
      sumGainsByMember(
        [{ rsn: 'L_ang', total: 7, gainedByMetric: { ehb: 7 } }],
        owners,
      ).d2,
    ).toEqual({ total: 7, gainedByMetric: { ehb: 7 } });
  });

  it('leaves out an account nobody owns', () => {
    expect(
      sumGainsByMember(
        [{ rsn: 'Stranger', total: 50, gainedByMetric: { ehb: 50 } }],
        owners,
      ),
    ).toEqual({});
  });
});

describe('buildMemberStats', () => {
  const rosters = [
    { teamId: 'red', memberIds: ['d1', 'd2'] },
    { teamId: 'blue', memberIds: ['d3'] },
  ];
  const drops = [
    drop('red', 4, 'd1', '2026-12-05T10:00:00.000Z'),
    drop('red', 4, 'd1', '2026-12-06T10:00:00.000Z'),
    drop('red', 9, 'd1', '2026-12-04T10:00:00.000Z'),
    drop('blue', 2, 'd3'),
    // Left the roster after the drop was approved
    drop('blue', 2, 'd9'),
    // Public payload: nobody to credit
    drop('blue', 7, null),
  ];
  const gains = {
    d1: { total: 931.5, gainedByMetric: { brutus: 922, ehb: 9, ehp: 0.5 } },
    d2: { total: 4, gainedByMetric: { ehb: 4 } },
  };
  const members = buildMemberStats(rosters, drops, gains, HOURS);
  const byId = Object.fromEntries(members.map(m => [m.memberId, m]));

  it('counts drops, distinct tiles and the latest approval', () => {
    expect(byId.d1).toMatchObject({
      teamId: 'red',
      drops: 3,
      tiles: 2,
      latestAt: '2026-12-06T10:00:00.000Z',
    });
  });

  it('scores on the override, not on a kill count', () => {
    expect(byId.d1.score).toBe(9.5);
    expect(byId.d1.gainedByMetric.brutus).toBe(922);
  });

  it('keeps a rostered member with no drops', () => {
    expect(byId.d2).toMatchObject({
      teamId: 'red',
      drops: 0,
      tiles: 0,
      latestAt: null,
      score: 4,
    });
  });

  it('has no score for a member outside the competition', () => {
    expect(byId.d3.score).toBeNull();
  });

  it("credits a former member's drop to the team it counted for", () => {
    expect(byId.d9).toMatchObject({ teamId: 'blue', drops: 1 });
  });

  it('puts the most drops first', () => {
    expect(members.map(m => m.memberId)).toEqual(['d1', 'd3', 'd9', 'd2']);
  });

  it('totals each team', () => {
    expect(buildTeamTotals(['red', 'blue', 'green'], drops, members)).toEqual({
      red: { drops: 3, members: 2, tracked: 2, score: 13.5 },
      // The anonymous drop still counts for the team
      blue: { drops: 3, members: 2, tracked: 0, score: null },
      green: { drops: 0, members: 0, tracked: 0, score: null },
    });
  });
});

describe('scorePerDrop', () => {
  it('divides score by drops', () => {
    expect(scorePerDrop(9, 3)).toBe(3);
  });

  it('is null without drops or without a score', () => {
    expect(scorePerDrop(9, 0)).toBeNull();
    expect(scorePerDrop(null, 3)).toBeNull();
  });
});

describe('rankSpoons', () => {
  it('ranks the fewest hours per drop first and skips untracked drops', () => {
    const ranked = rankSpoons([
      { id: 'slow', score: 30, drops: 2 },
      { id: 'spoon', score: 4, drops: 2 },
      { id: 'dry', score: 50, drops: 0 },
      { id: 'untracked', score: null, drops: 5 },
      { id: 'idle', score: 0, drops: 1 },
    ]);
    expect(ranked.map(m => m.id)).toEqual(['spoon', 'slow']);
  });
});

describe('groupBingoDropsByTile', () => {
  it('groups by tile, oldest approval first', () => {
    const grouped = groupBingoDropsByTile([
      drop('red', 4, 'd1', '2026-12-06T10:00:00.000Z'),
      drop('blue', 4, 'd3', '2026-12-05T10:00:00.000Z'),
      drop('red', 9, 'd1'),
    ]);
    expect(grouped[4].map(d => d.teamId)).toEqual(['blue', 'red']);
    expect(grouped[9]).toHaveLength(1);
    expect(grouped[1]).toBeUndefined();
  });
});

describe('canonicalizeDropItems', () => {
  const named = (tileIndex: number, item: string | null): IBingoStatsDrop => ({
    ...drop('red', tileIndex, 'd1'),
    item,
  });

  it('gives every spelling of an item on a tile one name', () => {
    const drops = canonicalizeDropItems([
      named(1, 'Bandos tassets'),
      named(1, 'bandos tasets'),
      named(1, 'Bandos tassets'),
      named(1, 'Bandos chestplate'),
    ]);
    expect(drops.map(d => d.item)).toEqual([
      'Bandos tassets',
      'Bandos tassets',
      'Bandos tassets',
      'Bandos chestplate',
    ]);
    expect(tallyItems(drops)).toEqual([
      { name: 'Bandos tassets', count: 3 },
      { name: 'Bandos chestplate', count: 1 },
    ]);
  });

  it('only compares spellings within a tile', () => {
    const drops = canonicalizeDropItems([
      named(1, 'Dragon boots'),
      named(2, 'Dragon bolts'),
    ]);
    expect(drops.map(d => d.item)).toEqual(['Dragon boots', 'Dragon bolts']);
  });

  it('leaves a drop with no item, or a blank one, unnamed', () => {
    const drops = canonicalizeDropItems([named(1, null), named(1, '  ')]);
    expect(drops.map(d => d.item)).toEqual([null, null]);
    expect(tallyItems(drops)).toEqual([]);
  });
});

describe('canonicalizeDropItems with real item names', () => {
  const itemNames = buildItemNameIndex([
    'Bandos tassets',
    'Crystal weapon seed',
    'Enhanced crystal weapon seed',
  ]);
  const named = (tileIndex: number, item: string): IBingoStatsDrop => ({
    ...drop('red', tileIndex, 'd1'),
    item,
  });

  it('folds a shortened name into the item on its tile', () => {
    const drops = canonicalizeDropItems(
      [named(1, 'tassets'), named(1, 'bandos tassets'), named(2, 'tassets')],
      itemNames,
    );
    // Tile 2 has nothing to say what "tassets" is short for
    expect(drops.map(d => d.item)).toEqual([
      'Bandos tassets',
      'Bandos tassets',
      'Tassets',
    ]);
  });

  it('keeps a real item out of a longer real item', () => {
    const drops = canonicalizeDropItems(
      [
        named(1, 'crystal weapon seed'),
        named(1, 'Enhanced crystal weapon seed'),
      ],
      itemNames,
    );
    expect(tallyItems(drops)).toEqual([
      { name: 'Crystal weapon seed', count: 1 },
      { name: 'Enhanced crystal weapon seed', count: 1 },
    ]);
  });
});
