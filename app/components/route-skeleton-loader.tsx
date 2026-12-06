import { useNavigation } from '@remix-run/react';
import { useSpinDelay } from 'spin-delay';
import { Container, Flex, Box } from '@radix-ui/themes';
import { useEffect } from 'react';

function RouteSkeletonLoader() {
  const transition = useNavigation();
  // GET navigations only: after a form POST the same 'loading' state fires for
  // the revalidation, and blanking the page there would stomp on the in-place
  // pending UI (button spinners) the submitting screen is already showing.
  const busy = transition.state === 'loading' && !transition.formData;
  const delayedPending = useSpinDelay(busy, {
    delay: 200,
    minDuration: 400,
  });

  // Prevent body scroll when skeleton is visible
  useEffect(() => {
    if (delayedPending) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [delayedPending]);

  if (!delayedPending) return null;

  // Detect which route we're navigating to
  const targetPath = transition.location?.pathname || '';

  // Determine which skeleton to show
  const getSkeleton = () => {
    // Events detail page (e.g., /events/123)
    if (targetPath.match(/^\/events\/\d+$/)) {
      return <EventDetailSkeleton />;
    }

    // Events list page
    if (targetPath === '/events') {
      return <EventsListSkeleton />;
    }

    // Users detail page (e.g., /users/abc123)
    if (targetPath.match(/^\/users\/[\w-]+$/)) {
      return <UserDetailSkeleton />;
    }

    // Users list page
    if (targetPath === '/users') {
      return <UsersListSkeleton />;
    }

    // Drops page
    if (targetPath === '/drops') {
      return <DropsPageSkeleton />;
    }

    // Monthly winners page
    if (targetPath === '/monthly-winners') {
      return <MonthlyWinnersSkeleton />;
    }

    // Personal bests page
    if (targetPath === '/personal-bests') {
      return <PersonalBestsSkeleton />;
    }

    // Drop stats page
    if (targetPath === '/drop-stats') {
      return <DropStatsSkeleton />;
    }

    // Slayer page
    if (targetPath === '/slayer') {
      return <SlayerSkeleton />;
    }

    // Bounties page
    if (targetPath === '/bounties') {
      return <BountiesSkeleton />;
    }

    // Collection log page
    if (targetPath === '/collection-log') {
      return <CollectionLogSkeleton />;
    }

    // Collection log category page (e.g., /collection-log/chambers_of_xeric)
    if (targetPath.match(/^\/collection-log\/[\w-]+$/)) {
      return <CollectionLogCategorySkeleton />;
    }

    // About page
    if (targetPath === '/about') {
      return <AboutSkeleton />;
    }

    // Public tile race page
    // The bingo stats page has the same shape: a leader band over tables
    if (targetPath === '/tile-race/stats' || targetPath === '/bingo/stats') {
      return <TileRaceStatsSkeleton />;
    }

    if (targetPath === '/tile-race') {
      return <TileRaceSkeleton />;
    }

    // Events admin pages (/admin, /admin/tile-race)
    if (targetPath.startsWith('/admin')) {
      return <AdminSkeleton />;
    }

    // Home page
    if (targetPath === '/') {
      return <HomeSkeleton />;
    }

    // Generic fallback for other pages
    return <GenericSkeleton />;
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#111113]">
      <div className="h-full overflow-y-auto pt-[73px]">{getSkeleton()}</div>
    </div>
  );
}

// Events Detail Page Skeleton — mirrors the event wiki article: title over a
// hairline, right-hand infobox with its red band, prose lede, then the chart.
function EventDetailSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      {/* Article title + tagline over a hairline */}
      <Box className="border-b border-gray-700 pb-2">
        <div className="h-10 w-80 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
        <div className="mt-2 h-4 w-52 animate-pulse rounded-sm bg-gray-800/40"></div>
      </Box>

      <div className="flex flex-col gap-6 lg:flex-row-reverse lg:gap-8">
        {/* Infobox */}
        <aside className="mt-6 w-full shrink-0 self-start border border-gray-700 lg:w-80">
          <div className="h-9 animate-pulse bg-sanguine-red/40"></div>
          <Flex align="center" justify="center" className="py-5">
            <div className="h-14 w-14 animate-pulse rounded-sm bg-gray-800/50"></div>
          </Flex>
          {[...Array(5)].map((_, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[6.5rem_1fr] gap-x-3 border-t border-gray-800 px-3 py-2.5"
            >
              <div className="h-4 w-16 animate-pulse rounded-sm bg-gray-800/40"></div>
              <div className="h-4 w-24 animate-pulse rounded-sm bg-gray-800/50"></div>
            </div>
          ))}
        </aside>

        {/* Lede + contents + chart */}
        <Box className="min-w-0 flex-1">
          <Box className="mt-6 space-y-2.5">
            <div className="h-4 w-full animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-11/12 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-3/4 animate-pulse rounded-sm bg-gray-800/50"></div>
          </Box>
          <div className="mt-6 h-32 w-56 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
          <Box className="mt-10">
            <div className="border-b border-gray-700 pb-1">
              <div className="h-5 w-40 animate-pulse rounded-sm bg-gray-800/50"></div>
            </div>
            <div className="mt-3 h-96 animate-pulse rounded-sm bg-gray-800/30"></div>
          </Box>
        </Box>
      </div>
    </Container>
  );
}

// Events List Page Skeleton — mirrors the competitions table: left-aligned
// header, column chrome over the red rule, then dense zebra rows.
function EventsListSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-40" summaryWidth="w-72" />

        {/* Column header + rows */}
        <div className="border-b border-t-2 border-gray-700 border-t-sanguine-red py-2.5">
          <div className="h-4 w-48 animate-pulse rounded-sm bg-gray-800/50"></div>
        </div>
        {[...Array(10)].map((_, idx) => (
          <Flex
            key={idx}
            align="center"
            gap="3"
            className={`border-b border-gray-800 px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
          >
            <div className="h-7 w-7 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-56 max-w-full flex-1 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-16 animate-pulse rounded-sm bg-gray-800/40"></div>
            <div className="hidden h-4 w-36 animate-pulse rounded-sm bg-gray-800/40 sm:block"></div>
          </Flex>
        ))}
      </Flex>
    </Container>
  );
}

// Users List Page Skeleton — mirrors the roster: left-aligned header with the clan
// scythe, the two-column leader band, the search toolbar, then dense flat rows.
function UsersListSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-48" summaryWidth="w-80" />

        {/* Leader band */}
        <Box
          mb="6"
          className="border-b border-t-2 border-gray-800 border-t-sanguine-red"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {[0, 1].map(col => (
              <div
                key={col}
                className={
                  col > 0
                    ? 'border-t border-gray-800 pb-2 sm:border-l sm:border-t-0 sm:pl-5'
                    : 'pb-2 sm:pr-5'
                }
              >
                <div className="mb-2 mt-2 h-3 w-24 animate-pulse rounded-sm bg-gray-800/50"></div>
                {[...Array(5)].map((_, idx) => (
                  <Flex key={idx} align="center" gap="3" className="py-1.5">
                    <div className="h-4 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div
                      className={`h-4 flex-1 animate-pulse rounded-sm bg-gray-800/50 ${idx === 0 ? 'h-5' : ''}`}
                    ></div>
                    <div className="h-4 w-10 animate-pulse rounded-sm bg-gray-800/50"></div>
                  </Flex>
                ))}
              </div>
            ))}
          </div>
        </Box>

        {/* Toolbar */}
        <Flex gap="2" align="center" className="mb-4">
          <div className="h-9 w-60 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
          <div className="h-9 w-28 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
        </Flex>

        {/* Roster rows */}
        <Box>
          {[...Array(12)].map((_, idx) => (
            <Flex
              key={idx}
              align="center"
              gap="3"
              className={`border-b border-gray-800 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
            >
              <div className="h-4 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="h-4 w-36 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="h-3 w-20 animate-pulse rounded-sm bg-gray-800/40"></div>
              </div>
              <div className="hidden h-4 w-16 animate-pulse rounded-sm bg-gray-800/50 md:block"></div>
              <div className="h-4 w-10 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-4 w-8 animate-pulse rounded-sm bg-gray-800/50"></div>
            </Flex>
          ))}
        </Box>
      </Flex>
    </Container>
  );
}

// User Detail Page Skeleton — mirrors the wiki article: title over a hairline,
// right-hand infobox with its red bands, prose lede, contents box, then a section.
function UserDetailSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      {/* Article title + tagline over a hairline */}
      <Box className="border-b border-gray-700 pb-2">
        <div className="h-10 w-64 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
        <div className="mt-2 h-4 w-52 animate-pulse rounded-sm bg-gray-800/40"></div>
      </Box>

      <div className="flex flex-col gap-6 lg:flex-row-reverse lg:gap-8">
        {/* Infobox */}
        <aside className="mt-6 w-full shrink-0 self-start border border-gray-700 lg:w-80">
          <div className="h-9 animate-pulse bg-sanguine-red/40"></div>
          <Flex align="center" justify="center" className="py-5">
            <div className="h-14 w-14 animate-pulse rounded-sm bg-gray-800/50"></div>
          </Flex>
          {[...Array(7)].map((_, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[6.5rem_1fr] gap-x-3 border-t border-gray-800 px-3 py-2.5"
            >
              <div className="h-4 w-20 animate-pulse rounded-sm bg-gray-800/40"></div>
              <div className="h-4 w-24 animate-pulse rounded-sm bg-gray-800/50"></div>
            </div>
          ))}
        </aside>

        <Box className="min-w-0 flex-1">
          {/* Lede paragraph */}
          <div className="mt-6 space-y-2.5">
            <div className="h-4 w-full animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-full animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-11/12 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-2/3 animate-pulse rounded-sm bg-gray-800/50"></div>
          </div>

          {/* Contents box */}
          <div className="mt-6 w-56 border border-gray-800 bg-gray-900">
            <div className="border-b border-gray-800 px-5 py-2">
              <div className="h-4 w-20 animate-pulse rounded-sm bg-gray-800/50"></div>
            </div>
            <div className="space-y-2 px-5 py-3">
              {[...Array(4)].map((_, idx) => (
                <div
                  key={idx}
                  className="h-4 w-32 animate-pulse rounded-sm bg-gray-800/50"
                ></div>
              ))}
            </div>
          </div>

          {/* First section: underlined heading, then flat rows */}
          <div className="mt-10 flex items-baseline justify-between border-b border-gray-700 pb-1">
            <div className="h-6 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-40 animate-pulse rounded-sm bg-gray-800/40"></div>
          </div>
          <Box mt="2">
            {[...Array(5)].map((_, idx) => (
              <Flex
                key={idx}
                align="center"
                gap="3"
                className={`px-2 py-3 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
              >
                <div className="h-6 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="h-4 w-44 max-w-full flex-1 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="space-y-1.5">
                  <div className="ml-auto h-4 w-20 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="ml-auto h-3 w-12 animate-pulse rounded-sm bg-gray-800/40"></div>
                </div>
              </Flex>
            ))}
          </Box>
        </Box>
      </div>
    </Container>
  );
}

// Drops Page Skeleton — mirrors the drop log: left-aligned header with the coins
// icon, a prose summary line, then flat zebra rows under the red rule.
function DropsPageSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-44" summaryWidth="w-80" />

        {/* Drop log rows */}
        <Box className="border-t-2 border-t-sanguine-red">
          {[...Array(7)].map((_, idx) => (
            <Flex
              key={idx}
              align="center"
              gap="4"
              className={`border-b border-gray-800 px-2 py-3 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
            >
              <div className="h-10 w-10 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="h-4 w-44 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="h-3 w-28 animate-pulse rounded-sm bg-gray-800/40"></div>
              </div>
              <div className="space-y-1.5">
                <div className="ml-auto h-3 w-20 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="ml-auto h-3 w-14 animate-pulse rounded-sm bg-gray-800/40"></div>
                <div className="ml-auto h-3 w-12 animate-pulse rounded-sm bg-gray-800/40"></div>
              </div>
            </Flex>
          ))}
        </Box>
      </Flex>
    </Container>
  );
}

// Monthly Winners Skeleton — mirrors the champions page: left-aligned header,
// the three-column reigning band under the red rule, then three past-winner
// columns of zebra rows.
function MonthlyWinnersSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-64" />

        {/* Reigning champions band */}
        <Box
          mb="6"
          className="border-b border-t-2 border-gray-800 border-t-sanguine-red"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3">
            {[0, 1, 2].map(col => (
              <div
                key={col}
                className={
                  col > 0
                    ? 'border-t border-gray-800 pb-2 sm:border-l sm:border-t-0 sm:pl-5'
                    : 'pb-2 sm:pr-5'
                }
              >
                <div className="mb-3 mt-2 h-3 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
                <Flex align="center" gap="3">
                  <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-5 w-32 animate-pulse rounded-sm bg-gray-800/50"></div>
                </Flex>
                <div className="ml-9 mt-2 h-4 w-24 animate-pulse rounded-sm bg-gray-800/40"></div>
                <div className="ml-9 mt-2 h-3 w-36 max-w-full animate-pulse rounded-sm bg-gray-800/40"></div>
              </div>
            ))}
          </div>
        </Box>

        {/* Past winners columns */}
        <div className="mb-2 border-b border-gray-700 pb-1">
          <div className="h-5 w-32 animate-pulse rounded-sm bg-gray-800/50"></div>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-5">
          {[0, 1, 2].map(col => (
            <Box key={col}>
              <div className="border-b border-gray-700 pb-1">
                <div className="h-4 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
              </div>
              {[...Array(4)].map((_, idx) => (
                <Flex
                  key={idx}
                  align="center"
                  gap="3"
                  className={`px-2 py-2 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                >
                  <div className="h-6 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-3.5 w-24 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-3 w-20 animate-pulse rounded-sm bg-gray-800/40"></div>
                  </div>
                  <div className="h-3 w-14 animate-pulse rounded-sm bg-gray-800/40"></div>
                </Flex>
              ))}
            </Box>
          ))}
        </div>
      </Flex>
    </Container>
  );
}

// Personal Bests Skeleton — mirrors the boards: left-aligned header, search
// toolbar, then boss sections of h2 rules over zebra table rows.
function PersonalBestsSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-56" />

        {/* Toolbar */}
        <Flex gap="2" align="center" className="mb-2">
          <div className="h-9 w-72 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
        </Flex>

        {/* Boss sections */}
        {[0, 1].map(section => (
          <Box key={section} className="mt-8">
            <Flex
              align="center"
              gap="2"
              className="border-b border-gray-700 pb-1"
            >
              <div className="h-8 w-8 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-5 w-44 animate-pulse rounded-sm bg-gray-800/50"></div>
            </Flex>
            <Box mt="3">
              {[...Array(4)].map((_, idx) => (
                <Flex
                  key={idx}
                  align="center"
                  gap="3"
                  className={`px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                >
                  <div className="h-4 w-8 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-4 w-16 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-4 w-52 max-w-full flex-1 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="hidden h-4 w-10 animate-pulse rounded-sm bg-gray-800/40 sm:block"></div>
                </Flex>
              ))}
            </Box>
          </Box>
        ))}
      </Flex>
    </Container>
  );
}

// Drop Stats Skeleton — mirrors the stats page: left-aligned header, the
// chip toolbar, then a section rule over the chart block.
function DropStatsSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-60" />

        {/* Chip toolbar */}
        <Flex gap="2" align="center" wrap="wrap" className="mb-6">
          {[...Array(7)].map((_, idx) => (
            <div
              key={idx}
              className="h-8 w-16 animate-pulse rounded-sm border border-gray-800 bg-gray-900"
            ></div>
          ))}
        </Flex>

        {/* Section + chart */}
        <div className="border-b border-gray-700 pb-1">
          <div className="h-5 w-44 animate-pulse rounded-sm bg-gray-800/50"></div>
        </div>
        <div className="mt-3 h-96 animate-pulse rounded-sm bg-gray-800/30"></div>
      </Flex>
    </Container>
  );
}

// Shared ghost blocks: the icon-and-title page header and h2 section rule
// every list page opens with.
function SkeletonPageHeader({
  titleWidth,
  summaryWidth = 'w-96',
}: {
  titleWidth: string;
  summaryWidth?: string;
}) {
  return (
    <Box mb="6">
      <Flex align="center" gap="3">
        <div className="h-11 w-11 animate-pulse rounded-sm bg-gray-800/50"></div>
        <div
          className={`h-9 ${titleWidth} max-w-full animate-pulse rounded-sm bg-gray-800/50`}
        ></div>
      </Flex>
      <div
        className={`mt-3 h-4 ${summaryWidth} max-w-full animate-pulse rounded-sm bg-gray-800/50`}
      ></div>
    </Box>
  );
}

function SkeletonSectionHeading({ titleWidth }: { titleWidth: string }) {
  return (
    <div className="flex items-baseline justify-between border-b border-gray-700 pb-1">
      <div
        className={`h-6 ${titleWidth} animate-pulse rounded-sm bg-gray-800/50`}
      ></div>
      <div className="h-4 w-24 animate-pulse rounded-sm bg-gray-800/40"></div>
    </div>
  );
}

// Collection Log Skeleton — mirrors the clan log: left-aligned header, the
// two-column leader band under the red rule, then the collectors table's
// zebra rows.
function CollectionLogSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-64" />

        {/* Recent unlocks strip: a row of ghost item tiles clipped at the edge */}
        <Box mb="6">
          <div className="h-3 w-40 animate-pulse rounded-sm bg-gray-800/50"></div>
          <Flex
            gap="1"
            className="mt-2 overflow-hidden border-b border-gray-800 pb-2"
          >
            {[...Array(10)].map((_, idx) => (
              <div key={idx} className="w-28 shrink-0 px-2 py-2">
                <div className="mx-auto h-10 w-10 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="mx-auto mt-2 h-3 w-20 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="mx-auto mt-1.5 h-3 w-16 animate-pulse rounded-sm bg-gray-800/40"></div>
              </div>
            ))}
          </Flex>
        </Box>

        {/* Leader band */}
        <Box
          mb="6"
          className="border-b border-t-2 border-gray-800 border-t-sanguine-red"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {[0, 1].map(col => (
              <div
                key={col}
                className={
                  col > 0
                    ? 'border-t border-gray-800 pb-2 sm:border-l sm:border-t-0 sm:pl-5'
                    : 'pb-2 sm:pr-5'
                }
              >
                <div className="mb-2 mt-2 h-3 w-32 animate-pulse rounded-sm bg-gray-800/50"></div>
                {[...Array(3)].map((_, idx) => (
                  <Flex key={idx} align="center" gap="3" className="py-1.5">
                    <div className="h-4 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div
                      className={`h-4 flex-1 animate-pulse rounded-sm bg-gray-800/50 ${idx === 0 ? 'h-5' : ''}`}
                    ></div>
                    <div className="h-4 w-12 animate-pulse rounded-sm bg-gray-800/50"></div>
                  </Flex>
                ))}
              </div>
            ))}
          </div>
        </Box>

        {/* Collectors and clan log columns: heading rules over table rows,
            split by the red column divider */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-0 lg:divide-x-2 lg:divide-sanguine-red">
          <Box className="lg:pr-8">
            <SkeletonSectionHeading titleWidth="w-32" />
            <Box mt="2">
              {[...Array(10)].map((_, idx) => (
                <Flex
                  key={idx}
                  align="center"
                  gap="3"
                  className={`px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                >
                  <div className="h-4 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-4 w-36 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-3 w-20 animate-pulse rounded-sm bg-gray-800/40"></div>
                  </div>
                  <div className="h-4 w-12 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-4 w-8 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="hidden h-4 w-20 animate-pulse rounded-sm bg-gray-800/40 md:block"></div>
                </Flex>
              ))}
            </Box>
          </Box>
          <Box className="hidden lg:block lg:pl-8">
            <div className="flex items-baseline justify-between border-b border-gray-700 pb-1">
              <div className="h-6 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-7 w-28 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
            </div>
            <Box mt="2">
              {[...Array(10)].map((_, idx) => (
                <Flex
                  key={idx}
                  align="center"
                  gap="3"
                  className={`px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                >
                  <div className="h-4 w-40 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="min-w-0 flex-1"></div>
                  <div className="h-4 w-10 animate-pulse rounded-sm bg-gray-800/50"></div>
                </Flex>
              ))}
            </Box>
          </Box>
        </div>
      </Flex>
    </Container>
  );
}

// Bounties Skeleton — mirrors the board: header, the open-bounty rows, the
// two-column leader band, then the past-bounties table.
function BountiesSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-44" />

        {/* Open now */}
        <Box mb="10">
          <SkeletonSectionHeading titleWidth="w-24" />
          <Box mt="2">
            {[...Array(2)].map((_, idx) => (
              <Flex
                key={idx}
                align="center"
                gap="3"
                className={`border-b border-gray-800 px-2 py-3 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
              >
                <div className="h-9 w-9 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-4 w-36 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-3 w-72 max-w-full animate-pulse rounded-sm bg-gray-800/40"></div>
                </div>
                <div className="h-3 w-16 animate-pulse rounded-sm bg-gray-800/40"></div>
              </Flex>
            ))}
          </Box>
        </Box>

        {/* Leader band */}
        <Box
          mb="6"
          className="border-b border-t-2 border-gray-800 border-t-sanguine-red"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {[0, 1].map(col => (
              <div
                key={col}
                className={
                  col > 0
                    ? 'border-t border-gray-800 pb-2 sm:border-l sm:border-t-0 sm:pl-5'
                    : 'pb-2 sm:pr-5'
                }
              >
                <div className="mb-2 mt-2 h-3 w-40 animate-pulse rounded-sm bg-gray-800/50"></div>
                {[...Array(3)].map((_, idx) => (
                  <Flex key={idx} align="center" gap="3" className="py-1.5">
                    <div className="h-4 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div
                      className={`h-4 flex-1 animate-pulse rounded-sm bg-gray-800/50 ${idx === 0 ? 'h-5' : ''}`}
                    ></div>
                    <div className="h-4 w-12 animate-pulse rounded-sm bg-gray-800/50"></div>
                  </Flex>
                ))}
              </div>
            ))}
          </div>
        </Box>

        {/* Past bounties table */}
        <Box>
          <SkeletonSectionHeading titleWidth="w-32" />
          <Box mt="2">
            {[...Array(8)].map((_, idx) => (
              <Flex
                key={idx}
                align="center"
                gap="3"
                className={`px-2 py-2 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
              >
                <div className="h-7 w-7 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-4 w-32 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-3 w-24 animate-pulse rounded-sm bg-gray-800/40"></div>
                </div>
                <div className="h-4 w-40 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="hidden h-4 w-24 animate-pulse rounded-sm bg-gray-800/40 md:block"></div>
                <div className="h-4 w-10 animate-pulse rounded-sm bg-gray-800/50"></div>
              </Flex>
            ))}
          </Box>
        </Box>
      </Flex>
    </Container>
  );
}

// Slayer Skeleton — mirrors the task log: header, the two-column leader band,
// then the task table and the completions feed either side of the red rule.
function SlayerSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-40" />

        {/* Leader band */}
        <Box
          mb="6"
          className="border-b border-t-2 border-gray-800 border-t-sanguine-red"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2">
            {[0, 1].map(col => (
              <div
                key={col}
                className={
                  col > 0
                    ? 'border-t border-gray-800 pb-2 sm:border-l sm:border-t-0 sm:pl-5'
                    : 'pb-2 sm:pr-5'
                }
              >
                <div className="mb-2 mt-2 h-3 w-36 animate-pulse rounded-sm bg-gray-800/50"></div>
                {[...Array(3)].map((_, idx) => (
                  <Flex key={idx} align="center" gap="3" className="py-1.5">
                    <div className="h-4 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div
                      className={`h-4 flex-1 animate-pulse rounded-sm bg-gray-800/50 ${idx === 0 ? 'h-5' : ''}`}
                    ></div>
                    <div className="h-4 w-12 animate-pulse rounded-sm bg-gray-800/50"></div>
                  </Flex>
                ))}
              </div>
            ))}
          </div>
        </Box>

        {/* Task log and completions, split by the red column divider */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-0 lg:divide-x-2 lg:divide-sanguine-red">
          <Box className="lg:pr-8">
            <SkeletonSectionHeading titleWidth="w-28" />
            <Box mt="2">
              {[...Array(10)].map((_, idx) => (
                <Flex
                  key={idx}
                  align="center"
                  gap="3"
                  className={`px-2 py-2 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                >
                  <div className="h-4 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-[22px] w-[22px] shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-4 w-32 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-3 w-24 animate-pulse rounded-sm bg-gray-800/40"></div>
                  </div>
                  <div className="h-4 w-8 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-4 w-10 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="hidden h-4 w-16 animate-pulse rounded-sm bg-gray-800/40 md:block"></div>
                </Flex>
              ))}
            </Box>
          </Box>
          <Box className="hidden lg:block lg:pl-8">
            <SkeletonSectionHeading titleWidth="w-36" />
            <Box mt="2">
              {[...Array(10)].map((_, idx) => (
                <Flex
                  key={idx}
                  align="center"
                  gap="3"
                  className={`border-b border-gray-800 px-2 py-2 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                >
                  <div className="h-7 w-7 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="h-4 w-40 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                    <div className="h-3 w-28 animate-pulse rounded-sm bg-gray-800/40"></div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="ml-auto h-3 w-12 animate-pulse rounded-sm bg-gray-800/40"></div>
                    <div className="ml-auto h-4 w-16 animate-pulse rounded-sm bg-gray-800/50"></div>
                  </div>
                </Flex>
              ))}
            </Box>
          </Box>
        </div>

        {/* How it works: heading rule, prose lines, then the command rows */}
        <Box mt="9">
          <SkeletonSectionHeading titleWidth="w-40" />
          <div className="mt-3 space-y-2.5">
            <div className="h-4 w-full animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-11/12 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-3/4 animate-pulse rounded-sm bg-gray-800/50"></div>
          </div>
          <Box mt="4" className="border-t-2 border-t-sanguine-red">
            {[...Array(3)].map((_, idx) => (
              <Flex
                key={idx}
                align="center"
                gap="3"
                className={`border-b border-gray-800 px-2 py-2 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
              >
                <div className="h-4 w-32 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="h-4 w-52 max-w-full animate-pulse rounded-sm bg-gray-800/40"></div>
              </Flex>
            ))}
          </Box>
        </Box>
      </Flex>
    </Container>
  );
}

// Collection Log Category Skeleton — mirrors the log book: header, a tile
// grid of ghost items, then collector rows with wrapped loot-shelf ghosts.
function CollectionLogCategorySkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-72" />

        {/* The log: item tile grid */}
        <SkeletonSectionHeading titleWidth="w-24" />
        <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-2 gap-y-5">
          {[...Array(16)].map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <div className="h-11 w-11 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-3 w-10 animate-pulse rounded-sm bg-gray-800/40"></div>
            </div>
          ))}
        </div>

        {/* Collectors: rows with loot shelves */}
        <Box className="mt-10">
          <SkeletonSectionHeading titleWidth="w-32" />
        </Box>
        <Box mt="2">
          {[...Array(6)].map((_, idx) => (
            <div
              key={idx}
              className={`px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
            >
              <Flex align="center" gap="2">
                <div className="h-4 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/40"></div>
                <div className="h-5 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="h-4 w-36 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
                <div className="ml-auto h-4 w-12 animate-pulse rounded-sm bg-gray-800/50"></div>
              </Flex>
              <Flex gap="1" className="mt-2 overflow-hidden pl-14">
                {[...Array(10)].map((_, cell) => (
                  <div
                    key={cell}
                    className="h-6 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/40"
                  ></div>
                ))}
              </Flex>
            </div>
          ))}
        </Box>
      </Flex>
    </Container>
  );
}

// Home Skeleton — mirrors the front page: hero (icon + title over prose and
// the banner), then the two-column noticeboard of heading rules and rows.
function HomeSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      {/* Hero */}
      <Box mt="4">
        <Flex align="center" gap="3">
          <div className="h-11 w-11 animate-pulse rounded-sm bg-gray-800/50"></div>
          <div className="h-9 w-44 animate-pulse rounded-sm bg-gray-800/50"></div>
        </Flex>
        <div className="mt-4 max-w-3xl space-y-2.5">
          <div className="h-4 w-full animate-pulse rounded-sm bg-gray-800/50"></div>
          <div className="h-4 w-11/12 animate-pulse rounded-sm bg-gray-800/50"></div>
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-gray-800/50"></div>
        </div>
        <div className="mt-6 h-40 w-full animate-pulse rounded-sm bg-gray-800/30 sm:h-56"></div>
      </Box>

      {/* Noticeboard columns */}
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-8">
        <Box>
          <SkeletonSectionHeading titleWidth="w-32" />
          <Box mt="2">
            {[...Array(5)].map((_, idx) => (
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
        </Box>
        <Box>
          {[0, 1].map(section => (
            <Box key={section} className={section > 0 ? 'mt-10' : undefined}>
              <SkeletonSectionHeading titleWidth="w-40" />
              <Box mt="2">
                {[...Array(3)].map((_, idx) => (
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
            </Box>
          ))}
        </Box>
      </div>
    </Container>
  );
}

// About Skeleton — mirrors the about page: title over a plain subtitle,
// right-hand infobox with its red band, prose lede, then ruled sections
// of list rows.
function AboutSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      <Box mt="2">
        <div className="h-10 w-72 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded-sm bg-gray-800/40"></div>
      </Box>

      <div className="flex flex-col gap-6 lg:flex-row-reverse lg:gap-8">
        {/* Infobox */}
        <aside className="mt-6 w-full shrink-0 self-start border border-gray-700 lg:w-80">
          <div className="h-9 animate-pulse bg-sanguine-red/40"></div>
          <Flex align="center" justify="center" className="py-5">
            <div className="h-14 w-14 animate-pulse rounded-sm bg-gray-800/50"></div>
          </Flex>
          {[...Array(6)].map((_, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[6.5rem_1fr] gap-x-3 border-t border-gray-800 px-3 py-2.5"
            >
              <div className="h-4 w-20 animate-pulse rounded-sm bg-gray-800/40"></div>
              <div className="h-4 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
            </div>
          ))}
        </aside>

        <Box className="min-w-0 flex-1">
          {/* Lede */}
          <div className="mt-6 space-y-2.5">
            <div className="h-4 w-full animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-11/12 animate-pulse rounded-sm bg-gray-800/50"></div>
            <div className="h-4 w-3/4 animate-pulse rounded-sm bg-gray-800/50"></div>
          </div>

          {/* Ruled sections of list rows */}
          {[0, 1].map(section => (
            <Box key={section} className="mt-10">
              <SkeletonSectionHeading titleWidth="w-40" />
              <Box mt="3" className="max-w-2xl">
                {[...Array(4)].map((_, idx) => (
                  <div
                    key={idx}
                    className={`px-2 py-1.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
                  >
                    <div
                      className={`h-4 animate-pulse rounded-sm bg-gray-800/50 ${idx % 2 === 0 ? 'w-64' : 'w-52'} max-w-full`}
                    ></div>
                  </div>
                ))}
              </Box>
            </Box>
          ))}
        </Box>
      </div>
    </Container>
  );
}

// Admin Skeleton — mirrors the events admin layout: the brand/user chrome row
// over the committed red rule, then a section heading with a prose line and
// zebra rows carrying button-sized ghosts.
function AdminSkeleton() {
  return (
    <Container size="4" className="min-h-full px-4 pt-3">
      {/* Layout chrome: "Events admin" left; avatar, name, logout right */}
      <Flex
        align="center"
        justify="between"
        gap="3"
        className="mb-6 border-b-2 border-b-sanguine-red pb-2"
      >
        <div className="h-5 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
        <Flex align="center" gap="3">
          <div className="h-6 w-6 animate-pulse rounded-sm bg-gray-800/50"></div>
          <div className="h-4 w-24 animate-pulse rounded-sm bg-gray-800/50"></div>
          <div className="h-8 w-20 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
        </Flex>
      </Flex>

      {/* Section heading + right-aligned summary */}
      <div className="flex items-baseline justify-between border-b border-gray-700 pb-1">
        <div className="h-6 w-44 animate-pulse rounded-sm bg-gray-800/50"></div>
        <div className="h-4 w-40 animate-pulse rounded-sm bg-gray-800/40"></div>
      </div>

      {/* Prose lede */}
      <div className="mt-3 space-y-2.5">
        <div className="h-4 w-full max-w-2xl animate-pulse rounded-sm bg-gray-800/50"></div>
        <div className="h-4 w-3/4 max-w-xl animate-pulse rounded-sm bg-gray-800/50"></div>
      </div>

      {/* Rows with trailing button-sized ghosts */}
      <Box className="mt-6">
        {[...Array(5)].map((_, idx) => (
          <Flex
            key={idx}
            align="center"
            gap="3"
            className={`border-b border-gray-800 px-2 py-3 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-4 w-40 max-w-full animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-3 w-56 max-w-full animate-pulse rounded-sm bg-gray-800/40"></div>
            </div>
            <div className="hidden h-8 w-24 animate-pulse rounded-sm border border-gray-800 bg-gray-900 sm:block"></div>
            <div className="h-8 w-20 animate-pulse rounded-sm border border-gray-800 bg-gray-900"></div>
          </Flex>
        ))}
      </Box>
    </Container>
  );
}

// Generic Skeleton for unknown routes — flat and square like everything else:
// a ghost page header over one committed red rule and zebra rows.
// Tile Race Page Skeleton — mirrors the public race page: standings rows with
// team tokens and progress rails, then the sticky team legend and the 8-column
// snake board of square tiles.
// Tile race stats: page header over the three-column leader band, then the
// members hiscores table as zebra ghost rows.
function TileRaceStatsSkeleton() {
  return (
    <Container size="4" className="min-h-full py-6">
      <SkeletonPageHeader titleWidth="w-64" summaryWidth="w-[28rem]" />
      <Box
        mb="6"
        className="border-b border-t-2 border-gray-800 border-t-sanguine-red"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3">
          {[...Array(3)].map((_, col) => (
            <div
              key={col}
              className={
                col > 0
                  ? 'border-t border-gray-800 pb-2 sm:border-l sm:border-t-0 sm:pl-5'
                  : 'pb-2 sm:pr-5'
              }
            >
              <div className="mt-2 h-4 w-24 animate-pulse rounded-sm bg-gray-800/40"></div>
              {[...Array(3)].map((_, row) => (
                <Flex key={row} align="center" gap="3" className="py-1.5">
                  <div className="h-5 w-5 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-5 w-5 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-4 flex-1 animate-pulse rounded-sm bg-gray-800/50"></div>
                  <div className="h-4 w-8 animate-pulse rounded-sm bg-gray-800/40"></div>
                </Flex>
              ))}
            </div>
          ))}
        </div>
      </Box>
      <Box className="border-b border-gray-700 pb-1">
        <div className="h-6 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
      </Box>
      {[...Array(8)].map((_, idx) => (
        <Flex
          key={idx}
          align="center"
          gap="3"
          className={`border-b border-gray-800 px-2 py-2.5 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
        >
          <div className="h-4 w-6 animate-pulse rounded-sm bg-gray-800/40"></div>
          <div className="h-4 w-32 animate-pulse rounded-sm bg-gray-800/50"></div>
          <div className="hidden h-4 w-28 animate-pulse rounded-sm bg-gray-800/40 sm:block"></div>
          <div className="ml-auto h-4 w-8 animate-pulse rounded-sm bg-gray-800/50"></div>
        </Flex>
      ))}
    </Container>
  );
}

function TileRaceSkeleton() {
  return (
    <Box className="mx-auto min-h-full w-full max-w-[1500px] px-4 py-6 sm:px-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-72" summaryWidth="w-96" />

        {/* Standings table */}
        <Box mb="6" className="border-b border-gray-700 pb-1">
          <div className="h-6 w-32 animate-pulse rounded-sm bg-gray-800/50"></div>
        </Box>
        <Box mb="8">
          {[...Array(4)].map((_, idx) => (
            <Flex
              key={idx}
              align="center"
              gap="3"
              className={`border-b border-gray-800 px-2 py-3 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
            >
              <div className="h-5 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-4 w-32 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="hidden h-4 flex-1 animate-pulse rounded-sm bg-gray-800/40 sm:block"></div>
              <div className="h-4 w-24 animate-pulse rounded-sm bg-gray-800/50"></div>
            </Flex>
          ))}
        </Box>

        {/* Board heading + team legend */}
        <Box mb="2" className="border-b border-gray-700 pb-1">
          <div className="h-6 w-28 animate-pulse rounded-sm bg-gray-800/50"></div>
        </Box>
        <Flex gap="3" mb="3" className="border-b border-gray-800 py-2">
          {[...Array(4)].map((_, idx) => (
            <Flex key={idx} align="center" gap="2">
              <div className="h-5 w-5 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-4 w-20 animate-pulse rounded-sm bg-gray-800/40"></div>
            </Flex>
          ))}
        </Flex>

        {/* Snake board tiles */}
        <div className="grid grid-cols-8 gap-1">
          {[...Array(16)].map((_, idx) => (
            <div
              key={idx}
              className="aspect-square animate-pulse rounded-sm border border-gray-800 bg-gray-800/30"
            ></div>
          ))}
        </div>
      </Flex>
    </Box>
  );
}

function GenericSkeleton() {
  return (
    <Container size="3" className="min-h-full py-6">
      <Flex direction="column">
        <SkeletonPageHeader titleWidth="w-52" summaryWidth="w-80" />
        <Box className="border-t-2 border-t-sanguine-red">
          {[...Array(8)].map((_, idx) => (
            <Flex
              key={idx}
              align="center"
              gap="3"
              className={`border-b border-gray-800 px-2 py-3 ${idx % 2 === 1 ? 'bg-sanguine-red/[0.05]' : ''}`}
            >
              <div className="h-6 w-6 shrink-0 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-4 w-64 max-w-full flex-1 animate-pulse rounded-sm bg-gray-800/50"></div>
              <div className="h-4 w-16 animate-pulse rounded-sm bg-gray-800/40"></div>
            </Flex>
          ))}
        </Box>
      </Flex>
    </Container>
  );
}

export { RouteSkeletonLoader };
