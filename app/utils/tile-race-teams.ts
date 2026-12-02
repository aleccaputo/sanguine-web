import type { ITileRaceStanding } from '~/services/tile-race-service.server';

// Stable per-team identities: an OSRS god symbol (from /public/god-symbols)
// paired with the accent color matching its canonical palette. The accent drives
// borders/rails/legend; the symbol is the pawn. Never sanguine red — that means
// members/links.
export const TEAM_IDENTITIES = [
  { color: '#D9A13C', god: 'saradomin' },
  { color: '#4FB4D8', god: 'armadyl' },
  { color: '#6BBF59', god: 'guthix' },
  { color: '#A97BD6', god: 'zaros' },
  { color: '#D66BA0', god: 'zamorak' },
  { color: '#C98A45', god: 'bandos' },
];

export const TEAM_COLORS = TEAM_IDENTITIES.map(identity => identity.color);

// The bingo board rings a bingo line in gold and stars it in gold, so a team in
// the gold or the orange accent would blend into its own bingos. The rest, in the
// order teams receive them. Zaros is a dusty, bluer violet here than on the tile
// race: as a tile fill the race's lavender reads as pink, right next to Zamorak's,
// and a saturated violet is too loud across a whole board.
const BINGO_TEAM_IDENTITIES = [
  // A truer blue than the race's cyan, which sat too close to the teal below
  { color: '#6F8FDB', god: 'armadyl' },
  // A teal rather than the race's bright green, which was too loud as a tile fill
  { color: '#4FA69A', god: 'guthix' },
  { color: '#D66BA0', god: 'zamorak' },
  { color: '#8C86C4', god: 'zaros' },
];

export const BINGO_TEAM_COLORS = BINGO_TEAM_IDENTITIES.map(
  identity => identity.color,
);

export const GOD_BY_COLOR: Record<string, string> = Object.fromEntries(
  [...TEAM_IDENTITIES, ...BINGO_TEAM_IDENTITIES].map(identity => [
    identity.color,
    identity.god,
  ]),
);

/** The god symbol image for a team accent color (the pawn on the board). */
export const godSymbolSrc = (color: string): string =>
  `/god-symbols/${GOD_BY_COLOR[color] ?? 'saradomin'}.png`;

/**
 * Assign each team its accent, by sorted team id so a team keeps the same
 * color on every screen of an event regardless of standings order. Pages that
 * cannot use the whole palette pass their own.
 */
export const assignTeamColors = (
  standings: Pick<ITileRaceStanding, 'teamId'>[],
  palette: string[] = TEAM_COLORS,
): Record<string, string> =>
  Object.fromEntries(
    [...standings]
      .sort((a, b) => a.teamId.localeCompare(b.teamId))
      .map((standing, i) => [standing.teamId, palette[i % palette.length]]),
  );
