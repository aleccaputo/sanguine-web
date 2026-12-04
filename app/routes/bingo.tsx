import { json, MetaFunction } from '@remix-run/node';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Link,
  ShouldRevalidateFunction,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from '@remix-run/react';
import { Box, Flex, Popover, Table, Text } from '@radix-ui/themes';
import { getCurrentBingo } from '~/services/bingo-service.server';
import type {
  IBingo,
  IBingoDrop,
  IBingoStanding,
  IBingoTile,
  IBingoTileStanding,
} from '~/services/bingo-service.server';
import {
  getAdminBingo,
  getLatestAdminBingo,
} from '~/services/events-admin-service.server';
import { getMemberNameMap } from '~/services/member-names.server';
import { PageHeader } from '~/components/PageHeader';
import { SectionHeading } from '~/components/SectionHeading';
import { EmptyState } from '~/components/EmptyState';
import { LegacyBingoPage } from '~/components/LegacyBingoPage';
import { TileArt } from '~/components/TileArt';
import { TeamToken } from '~/components/TeamToken';
import { zebraStripeClass } from '~/utils/styles';
import { assignTeamColors, BINGO_TEAM_COLORS } from '~/utils/tile-race-teams';
import { getTileImageUrl } from '~/utils/tile-race-images';
import {
  bingoLeaderLine,
  bingoLineLabel,
  bingoTierByTile,
  bingoTileState,
  latestBingoDrops,
  bingoStars,
  bingoTierFills,
  startsInLabel,
  withAlpha,
} from '~/utils/bingo-view';
import dayjs, { useHydrated, useLocalDayjs } from '~/utils/dayjs';
import { pageMeta } from '~/utils/seo';
import { BINGO_COMPETITION_ID } from '~/utils/events-config';

export const meta: MetaFunction = ({ location }) =>
  pageMeta({
    title: 'Bingo',
    description: 'Team boards and standings for the Sanguine clan bingo.',
    pathname: location.pathname,
  });

interface IDropView {
  tileIndex: number;
  /** What dropped, if the submitter said */
  item: string | null;
  note: string | null;
  approvedAt: string;
  /** Who got the drop, by name; resolved server-side (admin payload only) */
  submittedBy: string | null;
}

const toDropView = (
  drop: IBingoDrop,
  submittedBy: string | null,
): IDropView => ({
  tileIndex: drop.tileIndex,
  item: drop.item ?? null,
  note: drop.note,
  approvedAt: drop.approvedAt,
  submittedBy,
});

export async function loader() {
  // The admin read has rosters and drop submitters; they are resolved to names
  // here so Discord ids never reach the browser. The public read decides what
  // shows once the bingo has ended.
  const openBingo = await getAdminBingo().catch(() => null);
  // "The events service has no bingo" and "the events service did not answer" are
  // different pages: the first is the old page, the second asks the visitor to wait.
  let unavailable = false;
  const bingo: IBingo | null =
    openBingo ??
    (await getCurrentBingo().catch(() => {
      unavailable = true;
      return null;
    }));
  // A draft is served too: the page shows its board under a "starts at" notice
  if (!bingo) {
    return json({ bingo: null, unavailable });
  }
  // An ended bingo is no longer the open one, but its final standings still say
  // who got each drop: the latest admin read carries that for the same event.
  const adminBingo =
    openBingo ??
    (await getLatestAdminBingo()
      .then(latest => (latest?.event.id === bingo.event.id ? latest : null))
      .catch(() => null));
  const adminStandingByTeamId = new Map(
    (adminBingo?.standings ?? []).map(standing => [standing.teamId, standing]),
  );
  const nameByDiscordId = await getMemberNameMap([
    ...new Set(
      [...adminStandingByTeamId.values()].flatMap(standing => [
        ...standing.memberDiscordIds,
        ...standing.approvedDrops.map(drop => drop.submittedByDiscordId),
      ]),
    ),
  ]);

  return json({
    unavailable: false,
    bingo: {
      event: bingo.event,
      board: {
        size: bingo.board.size,
        tierCount: bingo.board.tierCount,
        lineBonuses: bingo.board.lineBonuses,
        maxPoints: bingo.board.maxPoints,
        tiles: bingo.board.tiles,
        lines: bingo.board.lines,
      },
      teams: bingo.standings.map(standing => {
        const admin = adminStandingByTeamId.get(standing.teamId);
        return {
          teamId: standing.teamId,
          name: standing.name,
          rank: standing.rank,
          points: standing.points,
          tilePoints: standing.tilePoints,
          linePoints: standing.linePoints,
          completedTiles: standing.completedTiles,
          pendingSubmissions: standing.pendingSubmissions,
          tiles: standing.tiles,
          lines: standing.lines,
          memberNames: (admin?.memberDiscordIds ?? []).map(
            id => nameByDiscordId[id] ?? 'Unknown',
          ),
          // Only the admin payload says who submitted a drop
          drops: admin
            ? admin.approvedDrops.map(drop =>
                toDropView(
                  drop,
                  nameByDiscordId[drop.submittedByDiscordId] ?? null,
                ),
              )
            : standing.approvedDrops.map(drop => toDropView(drop, null)),
        };
      }),
    },
  });
}

// Switching teams only changes ?team=, which needs no refetch
export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}) =>
  currentUrl.pathname === nextUrl.pathname &&
  currentUrl.search !== nextUrl.search
    ? false
    : defaultShouldRevalidate;

interface ITeamView
  extends Pick<
    IBingoStanding,
    | 'teamId'
    | 'name'
    | 'rank'
    | 'points'
    | 'tilePoints'
    | 'linePoints'
    | 'completedTiles'
    | 'pendingSubmissions'
    | 'tiles'
    | 'lines'
  > {
  memberNames: string[];
  drops: IDropView[];
}

interface IBoardView {
  size: number;
  tierCount: number;
  lineBonuses: number[];
  maxPoints: number;
  tiles: IBingoTile[];
  lines: IBingo['board']['lines'];
}

const pts = (points: number) => `${points} pt${points === 1 ? '' : 's'}`;

const ordinal = (n: number): string => {
  const suffix = n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
};

// UTC pinned so the server render and every viewer's hydration agree on the date.
const dropDate = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

const teamHref = (team: ITeamView) => `?team=${encodeURIComponent(team.name)}`;

const gridStyle = (size: number) => ({
  gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
});

export default function BingoRoute() {
  const { bingo, unavailable } = useLoaderData<typeof loader>();
  if (bingo) {
    return <BingoBoards bingo={bingo} />;
  }
  // No bingo in the events service: the old page (external tool + its rules)
  return unavailable ? <BingoUnavailable /> : <LegacyBingoPage />;
}

/** How often the "unavailable" page asks again on its own */
const UNAVAILABLE_RETRY_MS = 15_000;

/**
 * The events service did not answer (a deploy, a blip). The board comes back on
 * its own: the page keeps asking while the tab is in view.
 */
function BingoUnavailable() {
  const revalidator = useRevalidator();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden && revalidator.state === 'idle') {
        revalidator.revalidate();
      }
    }, UNAVAILABLE_RETRY_MS);
    return () => clearInterval(timer);
  }, [revalidator]);
  return (
    <Box>
      <PageHeader title="Bingo" iconSrc="/sanguine_icon_small.png">
        The board is taking a moment to load
      </PageHeader>
      <EmptyState>
        The bingo board could not be loaded just now. Nothing is lost: scores and
        submissions are safe. This page retries on its own every few seconds.
      </EmptyState>
    </Box>
  );
}

const START_DATE_FORMAT = 'dddd, MMMM D [at] h:mm A';
/** How often the notice re-reads the clock, and once due, the server */
const START_TICK_MS = 30_000;
// Room the notice takes above the board, which the board's height gives up
const START_NOTICE_REM = 5;

/**
 * Shown above a draft's board: when the bingo starts, in the viewer's own
 * timezone, with a countdown. Once the start time has passed it keeps asking the
 * server, so the page switches to the live bingo on its own when staff press Start.
 */
function StartNotice({ event }: { event: IBingo['event'] }) {
  const plannedStart = event.plannedStart ?? null;
  // A draft planned as a length has no real end until it starts
  const endDate = event.fixedEnd ? event.endDate : null;
  const hydrated = useHydrated();
  const day = useLocalDayjs();
  const revalidator = useRevalidator();
  // The clock is only read after hydration, so the server HTML always matches
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), START_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const msUntilStart =
    plannedStart && now !== null ? dayjs(plannedStart).valueOf() - now : null;
  const due = msUntilStart !== null && msUntilStart <= 0;
  const startsIn = msUntilStart === null ? null : startsInLabel(msUntilStart);
  useEffect(() => {
    if (due && revalidator.state === 'idle') {
      revalidator.revalidate();
    }
    // Once per tick while due, not on every revalidator state change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [due, now]);
  // UTC until hydrated (see useLocalDayjs), and labelled as whichever it is
  const zone = hydrated
    ? Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, ' ')
    : 'UTC';

  return (
    <Flex
      align="baseline"
      wrap="wrap"
      className="mb-5 gap-x-4 gap-y-1 rounded-sm border border-osrs-gold/40 bg-osrs-gold/5 px-4 py-3"
    >
      <Text size="2" className="uppercase tracking-widest text-gray-500">
        {!plannedStart
          ? 'Starting soon'
          : due
            ? 'Starting any minute'
            : 'Starts'}
      </Text>
      {plannedStart ? (
        <>
          <Text size="6" className="text-osrs-gold">
            {day(plannedStart).format(START_DATE_FORMAT)}
          </Text>
          <Text size="2" className="text-gray-500">
            {zone} time
            {startsIn && (
              <>
                {' · '}
                <span className="text-gray-100">{startsIn}</span>
              </>
            )}
          </Text>
        </>
      ) : (
        <Text size="3" className="text-gray-100">
          The start time hasn&apos;t been announced yet.
        </Text>
      )}
      {endDate && (
        <Text size="2" className="text-gray-500 sm:ml-auto">
          Ends{' '}
          <span className="text-gray-100">
            {day(endDate).format(START_DATE_FORMAT)}
          </span>
        </Text>
      )}
    </Flex>
  );
}

// Stands in for a team on a draft nobody has been added to yet, so the board
// still has something to draw: every tile untouched.
const NO_TEAM: ITeamView = {
  teamId: '',
  name: 'Board',
  rank: 1,
  points: 0,
  tilePoints: 0,
  linePoints: 0,
  completedTiles: 0,
  pendingSubmissions: 0,
  tiles: [],
  lines: [],
  memberNames: [],
  drops: [],
};

function BingoBoards({
  bingo,
}: {
  bingo: {
    event: IBingo['event'];
    board: IBoardView;
    teams: ITeamView[];
  };
}) {
  const { event, board, teams } = bingo;
  const [searchParams] = useSearchParams();
  const colorByTeamId = assignTeamColors(teams, BINGO_TEAM_COLORS);
  // Before kickoff the board is on show but nobody has scored
  const isDraft = event.status === 'DRAFT';
  // ?team= picks the board, defaulting to the leader's
  const selected =
    teams.find(team => team.name === searchParams.get('team')) ??
    teams[0] ??
    NO_TEAM;
  const leaderLine = bingoLeaderLine(teams, {
    over: event.status === 'COMPLETED',
  });
  const latestDrops = latestBingoDrops(teams, 30);

  return (
    // Same width as the tile race page
    <Box className="mx-auto w-full max-w-[1500px] px-4 pb-6 pt-3 sm:px-6">
      <PageHeader
        title={event.name}
        iconSrc="/sanguine_icon_small.png"
        action={
          BINGO_COMPETITION_ID !== null && (
            <Link
              to={`/events/${BINGO_COMPETITION_ID}`}
              className="rounded-sm border border-osrs-gold/50 bg-gray-900 px-3 py-1.5 text-base text-osrs-gold transition-colors hover:border-osrs-gold hover:bg-osrs-gold/10"
            >
              Competition standings →
            </Link>
          )
        }
      >
        <span className="flex flex-wrap gap-x-8 gap-y-1">
          <HeaderFact label="Teams">{teams.length}</HeaderFact>
          <HeaderFact label="Board">
            {board.size}x{board.size}
          </HeaderFact>
          {board.lineBonuses.length > 0 && (
            <HeaderFact
              label="Full line bonus"
              hint={
                board.lineBonuses.length > 1
                  ? `at tier ${board.lineBonuses.map((_, i) => i + 1).join(' / ')}`
                  : undefined
              }
            >
              <span className="text-osrs-gold">
                {board.lineBonuses.map(bonus => `+${bonus}`).join(' / ')} pts
              </span>
            </HeaderFact>
          )}
          {leaderLine && <span className="text-gray-100">{leaderLine}</span>}
        </span>
      </PageHeader>

      {isDraft && <StartNotice event={event} />}

      {teams.length === 0 && !isDraft ? (
        <EmptyState>No teams yet.</EmptyState>
      ) : (
        <Flex direction="column" gap="6">
          {/* Wide screens: the board fills the left, teams stack down the right.
              Narrow ones: teams first, since that is where a board is picked.
              A draft with no teams yet is the board alone. */}
          <div
            className={
              teams.length > 0
                ? 'grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_22rem]'
                : undefined
            }
          >
            {teams.length > 0 && (
              <Box className="min-w-0 lg:order-2">
                <SectionHeading title="Teams" />
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  {teams.map(team => (
                    <TeamCard
                      key={team.teamId}
                      team={team}
                      board={board}
                      color={colorByTeamId[team.teamId]}
                      selected={team.teamId === selected.teamId}
                      preStart={isDraft}
                    />
                  ))}
                </div>
              </Box>
            )}

            <Box className="min-w-0 lg:order-1">
              <TeamBoard
                team={selected}
                teams={teams}
                board={board}
                colorByTeamId={colorByTeamId}
                preStart={isDraft}
              />
            </Box>
          </div>

          {!isDraft && (
            <Box>
              <SectionHeading title="Latest drops" />
              {latestDrops.length === 0 ? (
                <EmptyState>No drops yet.</EmptyState>
              ) : (
                <Table.Root size="2" mt="2">
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeaderCell className="text-osrs-orange">
                        When
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="text-osrs-orange">
                        Team
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="text-osrs-orange">
                        Tile
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="text-osrs-orange">
                        Item
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="hidden text-osrs-orange sm:table-cell">
                        By
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell className="hidden text-osrs-orange md:table-cell">
                        Note
                      </Table.ColumnHeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {latestDrops.map(({ team, drop }, i) => (
                      <Table.Row
                        key={`${team.teamId}-${drop.tileIndex}-${drop.approvedAt}-${i}`}
                        className={zebraStripeClass}
                      >
                        <Table.Cell>
                          <Text
                            size="2"
                            className="whitespace-nowrap text-gray-500"
                          >
                            {dropDate(drop.approvedAt)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Flex align="center" gap="2">
                            <TeamToken
                              name={team.name}
                              color={colorByTeamId[team.teamId]}
                              size="sm"
                            />
                            <Text size="2" className="text-gray-100">
                              {team.name}
                            </Text>
                          </Flex>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="2" className="text-gray-300">
                            {board.tiles[drop.tileIndex]?.name ??
                              `Tile ${drop.tileIndex + 1}`}
                          </Text>
                        </Table.Cell>
                        <Table.Cell>
                          <Text size="2" className="text-gray-100">
                            {drop.item ?? ''}
                          </Text>
                        </Table.Cell>
                        <Table.Cell className="hidden sm:table-cell">
                          <Text size="2" className="text-sanguine-bright">
                            {drop.submittedBy ?? ''}
                          </Text>
                        </Table.Cell>
                        <Table.Cell className="hidden md:table-cell">
                          <Text size="2" className="text-gray-400">
                            {drop.note ? `“${drop.note}”` : ''}
                          </Text>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              )}
            </Box>
          )}
        </Flex>
      )}
    </Box>
  );
}

/** One labelled figure in the page header's summary line. */
function HeaderFact({
  label,
  hint,
  children,
}: {
  label: string;
  /** Qualifies the figure, after it */
  hint?: string;
  children: ReactNode;
}) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-gray-500">{label}</span>{' '}
      <span className="text-gray-100">{children}</span>
      {hint && <span className="text-gray-500"> {hint}</span>}
    </span>
  );
}

/** A team's score and a miniature of its board; links to the full board. */
function TeamCard({
  team,
  board,
  color,
  selected,
  preStart = false,
}: {
  team: ITeamView;
  board: IBoardView;
  color: string;
  selected: boolean;
  /** A draft: no rank or score to show yet, so the roster gets the room */
  preStart?: boolean;
}) {
  const bingoTiers = bingoTierByTile(board.lines, team.lines);

  return (
    <Link
      to={teamHref(team)}
      replace
      preventScrollReset
      aria-current={selected ? 'true' : undefined}
      className={`flex gap-3 rounded-sm border bg-sanguine-red/[0.04] p-3 transition-colors hover:bg-sanguine-red/[0.09] ${selected ? 'border-2' : 'border-sanguine-red/[0.18]'}`}
      style={selected ? { borderColor: color } : undefined}
    >
      <div
        className="grid w-24 shrink-0 gap-px self-start sm:w-28"
        style={gridStyle(board.size)}
        aria-hidden
      >
        {team.tiles.map(tile => {
          const state = bingoTileState(tile);
          return (
            <span
              key={tile.tileId}
              className={`aspect-square rounded-[1px] ${bingoTiers.has(tile.tileIndex) ? 'outline outline-1 -outline-offset-1 outline-osrs-gold' : ''}`}
              style={{
                backgroundColor:
                  state === 'complete'
                    ? color
                    : state === 'progress'
                      ? withAlpha(color, 0.35)
                      : '#ffffff0f',
              }}
            />
          );
        })}
      </div>
      <Flex direction="column" gap="1" className="min-w-0">
        <Flex align="center" gap="2">
          <TeamToken name={team.name} color={color} size="sm" />
          <Text size="3" className="truncate text-gray-100">
            {team.name}
          </Text>
        </Flex>
        {!preStart && (
          <>
            <Text size="2" className="text-gray-400">
              {ordinal(team.rank)} ·{' '}
              <span className="text-gray-100">{pts(team.points)}</span>
            </Text>
            <Text size="2" className="text-gray-500">
              {team.completedTiles}/{board.tiles.length} tiles
              {team.lines.length > 0 && (
                <>
                  {' · '}
                  <span className="text-osrs-gold">
                    {team.lines.length} bingo
                    {team.lines.length === 1 ? '' : 's'}
                  </span>
                </>
              )}
            </Text>
          </>
        )}
        {team.pendingSubmissions > 0 && (
          <Text size="1" className="text-gray-500">
            {team.pendingSubmissions} pending
          </Text>
        )}
        {team.memberNames.length > 0 && (
          <Text
            size="1"
            className={`text-sanguine-bright ${preStart ? 'line-clamp-4' : 'line-clamp-2'}`}
          >
            {team.memberNames.join(', ')}
          </Text>
        )}
      </Flex>
    </Link>
  );
}

function TeamBoard({
  team,
  teams,
  board,
  colorByTeamId,
  preStart = false,
}: {
  team: ITeamView;
  teams: ITeamView[];
  board: IBoardView;
  colorByTeamId: Record<string, string>;
  /** A draft: nobody has a rank or a score yet, and a notice sits above */
  preStart?: boolean;
}) {
  const color = colorByTeamId[team.teamId] ?? BINGO_TEAM_COLORS[0];
  const bingoTiers = bingoTierByTile(board.lines, team.lines);
  const surroundRem = BOARD_SURROUND_REM + (preStart ? START_NOTICE_REM : 0);

  return (
    <Box>
      <SectionHeading
        title={team.name}
        summary={
          preStart ? undefined : (
            <Text size="2" className="text-gray-500">
              {ordinal(team.rank)} ·{' '}
              <span className="text-gray-100">{pts(team.points)}</span>
              {team.linePoints > 0 &&
                ` (${team.tilePoints} tiles + ${team.linePoints} bingo)`}
            </Text>
          )
        }
      />
      <Box mt="3" className="overflow-x-auto">
        <div
          // A size container, so the grid below can read this width as 100cqw
          style={{
            containerType: 'inline-size',
            // Scrolls sideways on a phone rather than shrinking the tiles
            maxWidth: `${board.size * 14}rem`,
            minWidth: `${board.size * 4.5}rem`,
          }}
        >
          <div
            className="grid gap-1 sm:gap-1.5"
            style={{
              ...gridStyle(board.size),
              gridTemplateRows: `repeat(${board.size}, minmax(0, 1fr))`,
              width: '100%',
              // Square when the window is tall enough. Otherwise the board keeps
              // its width and the rows get shorter, so it all stays on screen.
              height: `min(100cqw, max(${board.size * BOARD_MIN_ROW_REM}rem, calc(100dvh - ${surroundRem}rem)))`,
              // Only used where the height above is not understood
              aspectRatio: '1',
            }}
          >
            {board.tiles.map(tile => (
              <TeamTile
                key={tile.id}
                tile={tile}
                team={team}
                teams={teams}
                color={color}
                colorByTeamId={colorByTeamId}
                bingoTier={bingoTiers.get(tile.index) ?? null}
              />
            ))}
          </div>
        </div>
      </Box>
      <Flex gap="4" wrap="wrap" align="center" mt="2">
        {team.lines.map(line => (
          <Text
            key={`${line.kind}-${line.index}`}
            size="2"
            className="rounded-sm border border-osrs-gold/50 px-2 py-0.5 text-osrs-gold"
          >
            {bingoLineLabel(line)}
            {board.tierCount > 1 && ` T${line.tier}`}
            {line.points > 0 && ` +${line.points}`}
          </Text>
        ))}
        <LegendSwatch label="not started" backgroundColor="#ffffff0f" />
        <LegendSwatch
          label="started"
          backgroundColor={withAlpha(color, STARTED_FILL)}
        />
        <LegendSwatch
          label="complete"
          backgroundColor={withAlpha(color, COMPLETE_FILL)}
        />
        <Flex align="center" gap="1">
          <TierBar
            tiers={LEGEND_TIERS}
            progress={2}
            color={color}
            className="h-1.5 w-9"
          />
          <Text size="1" className="text-gray-500">
            tiers reached
          </Text>
        </Flex>
        <Text size="1" className="text-gray-500">
          <span className="text-osrs-gold">★</span> bingo, a star per tier
        </Text>
        <Text size="1" className="text-gray-500">
          ⏳ pending
        </Text>
      </Flex>
    </Box>
  );
}

// What sits above and below the board on a desktop window (site nav, page header,
// team heading, legend), which the board's height has to leave room for.
const BOARD_SURROUND_REM = 21;
// Rows never get shorter than this, even on a very short window
const BOARD_MIN_ROW_REM = 5.5;

// A tile's fill only says started or complete; the bar along its bottom edge
// carries the tiers.
const STARTED_FILL = 0.16;
const COMPLETE_FILL = 0.55;
const LEGEND_TIERS = [{ quantity: 1 }, { quantity: 2 }, { quantity: 3 }];

/** One segment per tier, filled as the team reaches it. */
function TierBar({
  tiers,
  progress,
  color,
  className,
}: {
  tiers: { quantity: number }[];
  progress: number;
  color: string;
  className: string;
}) {
  return (
    <span aria-hidden className={`flex gap-0.5 ${className}`}>
      {bingoTierFills(tiers, progress).map((fill, index) => (
        <span key={index} className="relative flex-1 bg-white/10">
          <span
            className="absolute inset-y-0 left-0"
            style={{ width: `${fill * 100}%`, backgroundColor: color }}
          />
        </span>
      ))}
    </span>
  );
}

function LegendSwatch({
  label,
  backgroundColor,
}: {
  label: string;
  backgroundColor: string;
}) {
  return (
    <Flex align="center" gap="1">
      <span
        aria-hidden
        className="inline-block h-3 w-3 rounded-[1px] border border-white/10"
        style={{ backgroundColor }}
      />
      <Text size="1" className="text-gray-500">
        {label}
      </Text>
    </Flex>
  );
}

const standingOn = (team: ITeamView, tile: IBingoTile): IBingoTileStanding =>
  team.tiles[tile.index] ?? {
    tileId: tile.id,
    tileIndex: tile.index,
    progress: 0,
    tier: 0,
    points: 0,
    complete: false,
    pendingSubmissions: 0,
  };

function TeamTile({
  tile,
  team,
  teams,
  color,
  colorByTeamId,
  bingoTier,
}: {
  tile: IBingoTile;
  team: ITeamView;
  teams: ITeamView[];
  color: string;
  colorByTeamId: Record<string, string>;
  /** The tier of the best bingo line through this tile, or null */
  bingoTier: number | null;
}) {
  const standing = standingOn(team, tile);
  const state = bingoTileState(standing);
  const imageUrl =
    tile.imageUrl ?? getTileImageUrl(tile.name, tile.description ?? undefined);
  const drops = team.drops.filter(drop => drop.tileIndex === tile.index);
  // Other teams with progress on this tile, furthest along first
  const others = teams
    .filter(other => other.teamId !== team.teamId)
    .map(other => ({ other, theirs: standingOn(other, tile) }))
    .filter(
      ({ theirs }) => theirs.progress > 0 || theirs.pendingSubmissions > 0,
    )
    .sort((a, b) => b.theirs.progress - a.theirs.progress);

  return (
    <Popover.Root>
      <Popover.Trigger>
        <button
          type="button"
          title={
            tile.description ? `${tile.name}: ${tile.description}` : tile.name
          }
          className={`relative flex flex-col items-center justify-center overflow-hidden rounded-sm p-1 text-center ${
            bingoTier !== null
              ? 'border-2 border-osrs-gold'
              : 'border border-sanguine-red/[0.18]'
          }`}
          style={{
            backgroundColor:
              state === 'complete'
                ? withAlpha(color, COMPLETE_FILL)
                : state === 'progress'
                  ? withAlpha(color, STARTED_FILL)
                  : '#ffffff08',
          }}
        >
          {imageUrl && <TileArt src={imageUrl} />}
          <span className="absolute left-1 top-0.5 text-[10px] text-gray-500 sm:text-xs xl:left-1.5 xl:top-1 xl:text-sm">
            {tile.index + 1}
          </span>
          <span className="absolute right-1 top-0.5 text-[10px] sm:text-xs xl:right-1.5 xl:top-1 xl:text-sm">
            {standing.pendingSubmissions > 0 && (
              <span title="Pending approval">⏳</span>
            )}
            {bingoTier !== null && (
              <span
                className="text-osrs-gold"
                title={`Bingo at tier ${bingoTier}`}
              >
                {bingoStars(bingoTier)}
              </span>
            )}
          </span>
          {/* relative lifts the label above the absolutely-positioned artwork */}
          <span
            className={`relative text-xs leading-tight sm:text-sm xl:text-base xl:leading-tight ${state === 'untouched' ? 'text-gray-400' : 'text-gray-100'}`}
          >
            {tile.name}
          </span>
          <span className="absolute bottom-1.5 left-1 text-[10px] sm:bottom-2 sm:text-xs xl:bottom-3 xl:left-1.5 xl:text-sm">
            <span
              className={
                standing.points > 0 ? 'text-gray-100' : 'text-gray-600'
              }
            >
              {standing.points}
            </span>
            <span className="text-gray-600">
              /{tile.tiers[tile.tiers.length - 1]?.points ?? 0}
            </span>
          </span>
          <span className="absolute bottom-1.5 right-1 text-[10px] sm:bottom-2 sm:text-xs xl:bottom-3 xl:right-1.5 xl:text-sm">
            {state === 'complete' ? (
              // Backed by a dark disc: a bare tick was lost against the tile's fill
              <span
                title="Complete"
                className="flex h-4 w-4 items-center justify-center rounded-full border border-white/25 bg-[#111113]/85 text-gray-100 sm:h-5 sm:w-5 xl:h-6 xl:w-6"
              >
                <svg
                  viewBox="0 0 16 16"
                  aria-hidden
                  className="h-3/4 w-3/4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
              </span>
            ) : tile.quantity > 1 ? (
              <span
                className={
                  standing.progress > 0 ? 'text-osrs-gold' : 'text-gray-600'
                }
              >
                {standing.progress}/{tile.quantity}
              </span>
            ) : null}
          </span>
          <TierBar
            tiers={tile.tiers}
            progress={standing.progress}
            color={color}
            className="absolute inset-x-0 bottom-0 h-1 sm:h-1.5 xl:h-2"
          />
        </button>
      </Popover.Trigger>
      <Popover.Content size="1" className="max-w-80">
        <Flex direction="column" gap="1">
          <Text size="1" className="text-gray-600">
            #{tile.index + 1}
          </Text>
          <Text size="2" className="text-gray-100">
            {tile.name}
          </Text>
          {tile.description && (
            <Text size="2" className="text-gray-400">
              {tile.description}
            </Text>
          )}
          <Flex direction="column" className="pt-1">
            {tile.tiers.map(tier => {
              const reached = standing.tier >= tier.tier;
              return (
                <Text
                  key={tier.tier}
                  size="2"
                  className={reached ? 'text-gray-100' : 'text-gray-500'}
                >
                  <span
                    className={reached ? 'text-green-400' : 'text-gray-700'}
                  >
                    {reached ? '✓' : '○'}
                  </span>{' '}
                  {tier.quantity} drop{tier.quantity === 1 ? '' : 's'},{' '}
                  {pts(tier.points)}
                </Text>
              );
            })}
          </Flex>
          <Flex align="center" gap="2" className="pt-1">
            <TeamToken name={team.name} color={color} size="sm" />
            <Text size="2" className="text-gray-100">
              {team.name}
            </Text>
            <Text size="2" className="text-osrs-gold">
              {Math.min(standing.progress, tile.quantity)}/{tile.quantity}
            </Text>
            <Text size="1" className="text-gray-500">
              {pts(standing.points)}
              {standing.pendingSubmissions > 0 &&
                ` · ${standing.pendingSubmissions} pending`}
            </Text>
          </Flex>
          {drops.length > 0 && (
            <Flex direction="column" gap="1" className="pl-1">
              {drops.map((drop, i) => (
                <Text key={`${drop.approvedAt}-${i}`} size="1">
                  <span className="text-green-400">✓</span>
                  {drop.item && (
                    <span className="text-gray-100"> {drop.item}</span>
                  )}
                  {drop.submittedBy && (
                    <span className="text-sanguine-bright">
                      {' '}
                      {drop.submittedBy}
                    </span>
                  )}
                  <span className="text-gray-600">
                    {' '}
                    {dropDate(drop.approvedAt)}
                  </span>
                  {drop.note && (
                    <span className="text-gray-400"> “{drop.note}”</span>
                  )}
                </Text>
              ))}
            </Flex>
          )}
          {others.length > 0 && (
            <Flex
              direction="column"
              gap="1"
              className="mt-1 border-t border-gray-800 pt-2"
            >
              <Text size="1" className="text-gray-600">
                Other teams
              </Text>
              {others.map(({ other, theirs }) => (
                <Flex key={other.teamId} align="center" gap="2">
                  <TeamToken
                    name={other.name}
                    color={colorByTeamId[other.teamId]}
                    size="sm"
                  />
                  <Text size="2" className="text-gray-300">
                    {other.name}
                  </Text>
                  <Text size="1" className="text-osrs-gold">
                    {Math.min(theirs.progress, tile.quantity)}/{tile.quantity}
                  </Text>
                  {theirs.complete && (
                    <Text size="1" className="text-green-400">
                      ✓
                    </Text>
                  )}
                </Flex>
              ))}
            </Flex>
          )}
        </Flex>
      </Popover.Content>
    </Popover.Root>
  );
}
