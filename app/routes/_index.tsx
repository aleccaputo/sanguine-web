import { defer, MetaFunction } from '@remix-run/node';
import { Container, Heading, Text, Box, Flex } from '@radix-ui/themes';
import { Await, Link, useLoaderData } from '@remix-run/react';
import { Suspense, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { OSRSItem } from '~/utils/osrs-item';
import { CoinsIcon } from '~/components/CoinsIcon';
import { DiscordWidget } from '~/components/DiscordWidget';
import { DropItem } from '~/components/DropItem';
import { EmptyState } from '~/components/EmptyState';
import { SectionHeading } from '~/components/SectionHeading';
import { getUsersWithNicknames } from '~/services/sanguine-service.server';
import {
  getCompetitionByIdOrNull,
  getCompetitions,
  WOM_GROUP_URL,
} from '~/services/wom-api-service.server';
import { TEMPLE_GROUP_URL } from '~/services/temple-api-service.server';
import { SPECIAL_COMPETITION_IDS } from '~/utils/events-config';
import { withTimeout } from '~/utils/with-timeout';
import { fetchOSRSItem } from '~/services/osrs-wiki-prices-service.server';
import { getClanDropsPaginated } from '~/data/points-audit';
import { getClanTotals } from '~/services/clan-totals.server';
import { getAllUserAlts } from '~/data/user';
import { getMonthlyWinners } from '~/data/monthly-winners';
import {
  buildAltsByDiscordId,
  resolveDisplayName,
  resolveDisplayParts,
} from '~/utils/account-matching';
import {
  getCompetitionImageUrl,
  humanizeMetric,
} from '~/utils/competition-images';
import {
  EVENT_LABELS,
  EVENT_TYPES,
  RANK_ICON,
} from '~/utils/monthly-winners-display';
import { proseLinkClass, zebraRowClass } from '~/utils/styles';
import { LocalDate } from '~/components/LocalDate';
import { clanStructuredData, pageMeta } from '~/utils/seo';

const DESCRIPTION =
  'Sanguine, an OSRS PvM and social clan. ToB, CoX, ToA, and TFA in the cc Sanguine PvM on world 479.';

export const meta: MetaFunction<typeof loader> = ({ data, location }) => [
  ...pageMeta({ description: DESCRIPTION, pathname: location.pathname }),
  ...clanStructuredData({
    description: DESCRIPTION,
    trackerUrls: data ? [data.womGroupUrl, data.templeGroupUrl] : [],
  }),
];

// Prose speaks like a player: "95.5b gp", not eleven digits. Tables keep
// full numbers.
const formatGp = (gp: number) => {
  if (gp >= 1_000_000_000) return `${(gp / 1_000_000_000).toFixed(1)}b`;
  if (gp >= 1_000_000) return `${(gp / 1_000_000).toFixed(1)}m`;
  if (gp >= 1_000) return `${(gp / 1_000).toFixed(0)}k`;
  return gp.toLocaleString('en-US');
};

export async function loader() {
  const usersPromise = getUsersWithNicknames();
  const altsPromise = getAllUserAlts();

  // The lede narrates real numbers instead of hard-coded ones, in terms any
  // OSRS player understands (members, drops, gp) rather than the clan's
  // internal point currencies; deferred so the hero paints immediately.
  const statsPromise = Promise.all([
    usersPromise,
    altsPromise,
    getClanTotals(),
  ]).then(([users, allAlts, totals]) => {
    const members = users.filter(user => user.nickname);
    // Members play across multiple accounts — the clan counts alts too
    const memberDiscordIds = new Set(members.map(user => user.discordId));
    const altCount = allAlts.filter(alt =>
      memberDiscordIds.has(alt.discordId),
    ).length;

    return {
      memberCount: members.length + altCount,
      totalDrops: totals.totalDrops,
      totalGP: totals.totalGP,
    };
  });

  // The noticeboard: what's actually happening around the clan right now.
  // A deeper drop slice feeds the simulated-live ticker: the feed opens a few
  // entries back and the real newer drops "arrive" until it catches up.
  const activityPromise = Promise.all([
    getClanDropsPaginated(1, 12),
    usersPromise,
    altsPromise,
    getMonthlyWinners(),
  ]).then(async ([{ drops }, users, allAlts, winners]) => {
    const altsByDiscordId = buildAltsByDiscordId(allAlts);
    const nicknameMap = Object.fromEntries(
      users.map(u => [u.discordId, u.nickname ?? u.discordId]),
    );

    const latestDrops = await Promise.all(
      drops.map(async item => {
        const user = users.find(u => u.discordId === item.destinationDiscordId);
        const osrsData =
          item.itemId !== null ? await fetchOSRSItem(item.itemId) : null;
        const mainName = user?.nickname ?? user?.discordId ?? '';
        const nickname = resolveDisplayName(
          item.osrsName,
          mainName,
          altsByDiscordId.get(item.destinationDiscordId) ?? new Set(),
        );
        return { ...item, osrsData, nickname };
      }),
    );

    const champions = EVENT_TYPES.flatMap(type => {
      const winner = winners.find(w => w.type === type);
      if (!winner) return [];
      const { name } = resolveDisplayParts(
        winner.winnerOsrsName,
        nicknameMap[winner.winnerDiscordId] ?? winner.winnerDiscordId,
        altsByDiscordId.get(winner.winnerDiscordId) ?? new Set(),
      );
      return [
        {
          type,
          discordId: winner.winnerDiscordId,
          displayName: name,
          metric: winner.metric,
        },
      ];
    });

    return { latestDrops, champions };
  });

  // WOM can be slow on a cold cache — its section streams in on its own, and
  // times out to an empty list rather than outliving the stream abort.
  // Special comps (bingos, inter-clan events) live outside the group list. One
  // of them failing to load drops that one entry, not the whole section.
  const competitionsPromise = withTimeout(
    Promise.all([
      getCompetitions(),
      ...SPECIAL_COMPETITION_IDS.map(id => getCompetitionByIdOrNull(id)),
    ]).then(([womComps, ...specials]) => {
      const now = Date.now();
      const seen = new Set<number>();
      return [...specials, ...(womComps ?? [])]
        .filter((comp): comp is NonNullable<typeof comp> => {
          if (!comp || seen.has(comp.id)) return false;
          seen.add(comp.id);
          return (
            new Date(comp.startsAt).getTime() <= now &&
            now <= new Date(comp.endsAt).getTime()
          );
        })
        .sort(
          (a, b) => new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime(),
        )
        .slice(0, 4)
        .map(comp => ({
          id: comp.id,
          title: comp.title,
          metric: comp.metric,
          endsAt: comp.endsAt,
          participantCount: comp.participantCount,
        }));
    }),
    8_000,
    [],
  );

  return defer(
    {
      stats: statsPromise,
      activity: activityPromise,
      competitions: competitionsPromise,
      womGroupUrl: WOM_GROUP_URL,
      templeGroupUrl: TEMPLE_GROUP_URL,
    },
    { headers: { 'Cache-Control': 'max-age=300' } },
  );
}

const PILLARS = [
  {
    title: 'Endgame PvM',
    body: 'ToB/ToB HM, CoX/CoX CM, ToA, Nex and more',
  },
  {
    title: 'Social',
    body: 'A busy Discord and cc between raids',
  },
  {
    title: 'Competitions',
    body: 'Weeklies, bingo events, and skill comps',
  },
] as const;

interface IFeedDrop {
  id: string;
  createdAt: string;
  pointsGiven: number;
  destinationDiscordId?: string;
  itemId?: number | null;
  osrsData?: OSRSItem | null;
  nickname?: string;
}

/**
 * One feed row: mounts collapsed and slides open when it "arrives". Rows that
 * were already on the board render settled, so only the newcomer moves.
 */
interface IFeedRowProps {
  animate: boolean;
  children: ReactNode;
}

const FeedRow = ({ animate, children }: IFeedRowProps) => {
  const [entered, setEntered] = useState(!animate);
  // The height clamp exists only while the row slides open — left on, it
  // clips tall rows (the stacked date/gp/points column) under the row below.
  const [settled, setSettled] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    const raf = requestAnimationFrame(() => setEntered(true));
    const timeout = setTimeout(() => setSettled(true), 700);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timeout);
    };
  }, [animate]);
  return (
    <div
      className={`px-2 ${zebraRowClass} ${
        settled
          ? ''
          : `overflow-hidden transition-all duration-500 ease-out motion-reduce:transition-none ${
              entered ? 'max-h-28 opacity-100' : 'max-h-0 opacity-0'
            }`
      }`}
    >
      {children}
    </div>
  );
};

interface ILiveDropFeedProps {
  drops: IFeedDrop[];
}

/**
 * Simulated-live drop ticker. The window opens a few entries behind the real
 * latest drop and the newer ones land one by one on organic timing until the
 * feed has caught up — every item, date, and value is a real record; only the
 * arrival timing is theater.
 */
const LiveDropFeed = ({ drops }: ILiveDropFeedProps) => {
  const WINDOW = 5;
  const initialPending = Math.max(0, drops.length - WINDOW);
  const [pending, setPending] = useState(initialPending);

  useEffect(() => {
    if (pending <= 0) return;
    const timeout = setTimeout(
      () => setPending(p => p - 1),
      4500 + Math.random() * 4000,
    );
    return () => clearTimeout(timeout);
  }, [pending]);

  return (
    <Box mt="2">
      {drops.slice(pending, pending + WINDOW).map((item, index) => (
        <FeedRow
          key={item.id}
          animate={index === 0 && pending < initialPending}
        >
          <DropItem
            item={item}
            nickname={item.nickname}
            showRecipient={true}
            size="small"
          />
        </FeedRow>
      ))}
    </Box>
  );
};

interface IRowsSkeletonProps {
  rows: number;
}

/** Pulse rows shaped like the noticeboard lists while a section streams in. */
const RowsSkeleton = ({ rows }: IRowsSkeletonProps) => (
  <Box mt="2">
    {Array.from({ length: rows }, (_, idx) => (
      <Flex
        key={idx}
        align="center"
        gap="3"
        className={`px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
      >
        <div className="h-6 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
        <div className="h-4 max-w-56 flex-1 animate-pulse rounded-sm bg-gray-800/50"></div>
      </Flex>
    ))}
  </Box>
);

const sectionLink =
  'text-sm text-sanguine-bright transition-colors hover:text-white';

export default function Index() {
  const { stats, activity, competitions, womGroupUrl, templeGroupUrl } =
    useLoaderData<typeof loader>();

  return (
    <Container size="3" mt="3" pb="6">
      {/* Hero — the clan introduced the way its wiki article would open */}
      <Box mt="4">
        <Flex align="center" gap="3">
          <img src="/sanguine_icon_small.png" alt="" width={44} height={44} />
          <Heading size="8" className="font-normal text-sanguine-bright">
            Sanguine
          </Heading>
        </Flex>
        <Text
          as="p"
          size="3"
          className="mt-3 max-w-3xl leading-7 text-gray-300"
        >
          <strong className="font-medium text-white">Sanguine</strong> is an
          OSRS PvM and social clan
          <Suspense fallback={<>.</>}>
            <Await resolve={stats} errorElement={<>.</>}>
              {({ memberCount, totalDrops, totalGP }) => (
                <>
                  ,{' '}
                  <Link to="/users" className={proseLinkClass}>
                    <span className="font-semibold">{memberCount} members</span>
                  </Link>{' '}
                  strong. Any given night it&apos;s CoX, ToB, ToA, or whatever
                  everyone&apos;s grinding that week. So far that&apos;s{' '}
                  <span className="font-semibold text-white">
                    {totalDrops.toLocaleString('en-US')}
                  </span>{' '}
                  <Link to="/drops" className={proseLinkClass}>
                    drops
                  </Link>{' '}
                  worth <CoinsIcon />{' '}
                  <span className="font-semibold text-osrs-gold">
                    {formatGp(totalGP)}
                  </span>{' '}
                  gp between us.
                </>
              )}
            </Await>
          </Suspense>{' '}
          Catch us in-game in the cc{' '}
          <span className="text-white">Sanguine PvM</span> on world{' '}
          <span className="text-white">479</span>, mostly EST/PST hours. More on
          the{' '}
          <Link to="/about" className={proseLinkClass}>
            about page
          </Link>
          .
        </Text>

        <img
          src="/SanguinePersonalBanner.png"
          alt="Sanguine Banner"
          className="mt-6 h-auto w-full rounded-sm"
        />
      </Box>

      {/* The noticeboard: live clan activity in two dense columns */}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-8">
        <section>
          <SectionHeading
            title={
              <Flex align="center" gap="2">
                Latest drops
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-sanguine-bright opacity-75 motion-safe:animate-ping"></span>
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-sanguine-red"></span>
                </span>
              </Flex>
            }
            summary={
              <Link to="/drops" className={sectionLink}>
                Full drop log
              </Link>
            }
          />
          <Suspense fallback={<RowsSkeleton rows={5} />}>
            <Await resolve={activity} errorElement={<EmptyState />}>
              {({ latestDrops }) =>
                latestDrops.length > 0 ? (
                  <LiveDropFeed drops={latestDrops} />
                ) : (
                  <EmptyState />
                )
              }
            </Await>
          </Suspense>
        </section>

        <div className="min-w-0">
          <section>
            <SectionHeading
              title="Happening now"
              summary={
                <Link to="/events" className={sectionLink}>
                  All events
                </Link>
              }
            />
            <Suspense fallback={<RowsSkeleton rows={3} />}>
              <Await resolve={competitions} errorElement={<EmptyState />}>
                {comps =>
                  comps.length > 0 ? (
                    <Box mt="2">
                      {comps.map(comp => (
                        <Link
                          key={comp.id}
                          to={`/events/${comp.id}`}
                          className={`group flex items-center gap-3 px-2 py-2 ${zebraRowClass}`}
                        >
                          <img
                            src={getCompetitionImageUrl(comp.metric)}
                            alt=""
                            className="h-6 w-6 shrink-0 object-contain"
                          />
                          <Box className="min-w-0 flex-1">
                            <Text
                              as="div"
                              className="truncate leading-tight text-sanguine-bright group-hover:text-white"
                            >
                              {comp.title}
                            </Text>
                            <Text as="div" size="1" className="text-gray-500">
                              ends{' '}
                              <LocalDate date={comp.endsAt} format="MMM D" />
                            </Text>
                          </Box>
                          {comp.participantCount > 0 && (
                            <Text size="2" className="shrink-0 text-gray-400">
                              {comp.participantCount} players
                            </Text>
                          )}
                        </Link>
                      ))}
                    </Box>
                  ) : (
                    <EmptyState />
                  )
                }
              </Await>
            </Suspense>
          </section>

          <section className="mt-10">
            <SectionHeading
              title="Reigning champions"
              summary={
                <Link to="/monthly-winners" className={sectionLink}>
                  Monthly winners
                </Link>
              }
            />
            <Suspense fallback={<RowsSkeleton rows={3} />}>
              <Await resolve={activity} errorElement={<EmptyState />}>
                {({ champions }) =>
                  champions.length > 0 ? (
                    <Box mt="2">
                      {champions.map(champion => (
                        <Link
                          key={champion.type}
                          to={`/users/${champion.discordId}`}
                          className={`group flex items-center gap-3 px-2 py-2 ${zebraRowClass}`}
                        >
                          <img
                            src={RANK_ICON[champion.type]}
                            alt={EVENT_LABELS[champion.type]}
                            width={22}
                            height={22}
                            className="shrink-0 [image-rendering:pixelated]"
                          />
                          <Box className="min-w-0 flex-1">
                            <Text
                              as="div"
                              className="truncate leading-tight text-sanguine-bright group-hover:text-white"
                            >
                              {champion.displayName}
                            </Text>
                            <Text as="div" size="1" className="text-gray-500">
                              {EVENT_LABELS[champion.type]}
                            </Text>
                          </Box>
                          <Text
                            size="2"
                            className="min-w-0 shrink-0 truncate text-gray-400"
                          >
                            {humanizeMetric(champion.metric)}
                          </Text>
                        </Link>
                      ))}
                    </Box>
                  ) : (
                    <EmptyState />
                  )
                }
              </Await>
            </Suspense>
          </section>
        </div>
      </div>

      {/* What we do — typographic columns, no cards */}
      <section className="mt-10">
        <SectionHeading title="What we do" />
        <div className="mt-3 grid grid-cols-1 gap-6 sm:grid-cols-3 sm:gap-5">
          {PILLARS.map(pillar => (
            <Box key={pillar.title}>
              <Text as="p" size="3" className="text-osrs-orange">
                {pillar.title}
              </Text>
              <Text as="p" size="3" className="mt-1 text-gray-400">
                {pillar.body}
              </Text>
            </Box>
          ))}
        </div>
      </section>

      {/* Join us */}
      <section className="mt-10">
        <SectionHeading
          title="Join us"
          summary={
            <Text size="2" className="text-gray-500">
              110+ combat · 50 raid kc
            </Text>
          }
        />
        {/* Prose and card share the row so the section fills the container
            like the noticeboard above it */}
        <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
          <Text as="p" size="3" className="max-w-xl leading-7 text-gray-300">
            Applications run through Discord: join the server, read the rules,
            and click the green checkmark in{' '}
            <span className="text-white">#welcome</span> to open your
            application channel. We ask for{' '}
            <span className="text-white">110+ combat</span> and{' '}
            <span className="text-white">50 raid kc</span> in total; everything
            else is on the{' '}
            <Link to="/about" className={proseLinkClass}>
              about page
            </Link>
            . Our stats are tracked on{' '}
            <a
              href={womGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={proseLinkClass}
            >
              Wise Old Man
            </a>{' '}
            and{' '}
            <a
              href={templeGroupUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={proseLinkClass}
            >
              TempleOSRS
            </a>
            .
          </Text>
          <Box className="shrink-0">
            <DiscordWidget />
          </Box>
        </div>
      </section>
    </Container>
  );
}
