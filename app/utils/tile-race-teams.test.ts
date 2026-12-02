import { describe, expect, it } from 'vitest';
import {
  assignTeamColors,
  BINGO_TEAM_COLORS,
  GOD_BY_COLOR,
} from './tile-race-teams';

const teams = (count: number) =>
  [...Array(count).keys()].map(i => ({ teamId: `team-${i}` }));

describe('assignTeamColors', () => {
  it('gives a team the same color whatever order the standings are in', () => {
    const forward = assignTeamColors(teams(4));
    const backward = assignTeamColors(teams(4).reverse());

    expect(backward).toEqual(forward);
    expect(new Set(Object.values(forward)).size).toBe(4);
  });

  it('draws from the palette it is given, wrapping when teams outnumber it', () => {
    const colors = assignTeamColors(teams(3), ['#111111', '#222222']);

    expect(colors).toEqual({
      'team-0': '#111111',
      'team-1': '#222222',
      'team-2': '#111111',
    });
  });
});

describe('BINGO_TEAM_COLORS', () => {
  it('leaves out the accents that look like the gold bingo markings', () => {
    expect(BINGO_TEAM_COLORS).not.toContain('#D9A13C');
    expect(BINGO_TEAM_COLORS).not.toContain('#C98A45');
    expect(BINGO_TEAM_COLORS.length).toBe(4);
    expect(new Set(BINGO_TEAM_COLORS).size).toBe(4);
  });

  it('keeps a god symbol for every color it offers', () => {
    expect(BINGO_TEAM_COLORS.every(color => GOD_BY_COLOR[color])).toBe(true);
  });
});
