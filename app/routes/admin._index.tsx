import { json, LoaderFunctionArgs } from '@remix-run/node';
import { Link, useLoaderData } from '@remix-run/react';
import { Box, Flex, Text } from '@radix-ui/themes';
import { SectionHeading } from '~/components/SectionHeading';
import { requireStaff } from '~/services/auth.server';
import {
  getAdminBingo,
  getAdminRace,
} from '~/services/events-admin-service.server';

// Landing for /admin: one row per event surface with its live state. The race and
// the bingo are field-picked so team rosters (Discord ids) never reach the browser.
export async function loader({ request }: LoaderFunctionArgs) {
  const user = await requireStaff(request);
  const isModerator = user.isModerator;
  const denied = new URL(request.url).searchParams.get('denied');
  try {
    const [race, bingo] = await Promise.all([getAdminRace(), getAdminBingo()]);
    return json({
      isModerator,
      denied,
      apiUp: true,
      race: race
        ? {
            name: race.event.name,
            status: race.event.status,
            teamCount: race.standings.length,
            finishedCount: race.standings.filter(s => s.isFinished).length,
          }
        : null,
      bingo: bingo
        ? {
            name: bingo.event.name,
            status: bingo.event.status,
            teamCount: bingo.standings.length,
            pendingSubmissions: bingo.standings.reduce(
              (sum, standing) => sum + standing.pendingSubmissions,
              0,
            ),
          }
        : null,
    });
  } catch {
    return json({
      isModerator,
      denied,
      apiUp: false,
      race: null,
      bingo: null,
    });
  }
}

export default function AdminIndex() {
  const { race, bingo, apiUp, isModerator, denied } =
    useLoaderData<typeof loader>();

  return (
    <Box>
      {denied === 'moderator' && (
        <Text as="p" size="3" className="mb-4 text-gray-400">
          Clan insights is for moderators and admins.
        </Text>
      )}
      <SectionHeading title="Events" />
      <div className="mt-2">
        <Link
          to="/admin/tile-race"
          className="group block border-b border-gray-800 py-3 hover:bg-sanguine-red/[0.04]"
        >
          <Flex align="baseline" justify="between" gap="3" wrap="wrap">
            <Text
              size="5"
              className="text-sanguine-bright group-hover:text-white"
            >
              Tile race
            </Text>
            <Text size="4" className="text-gray-400">
              {!apiUp ? (
                <span className="text-red-400">events API unreachable</span>
              ) : race === null ? (
                'no open race, create one'
              ) : race.status === 'DRAFT' ? (
                <>
                  {race.name}: draft,{' '}
                  <span className="text-gray-100">{race.teamCount}</span> team
                  {race.teamCount === 1 ? '' : 's'}
                </>
              ) : (
                <>
                  {race.name}: active,{' '}
                  <span className="text-gray-100">{race.finishedCount}</span> of{' '}
                  <span className="text-gray-100">{race.teamCount}</span>{' '}
                  finished
                </>
              )}
            </Text>
          </Flex>
          <Text as="p" size="4" className="mt-1 text-gray-500">
            Board race, classic dice or tiered. Build the board, manage teams,
            start the race, and fix moves when something goes sideways.
          </Text>
        </Link>
        <Link
          to="/admin/bingo"
          className="group block border-b border-gray-800 py-3 hover:bg-sanguine-red/[0.04]"
        >
          <Flex align="baseline" justify="between" gap="3" wrap="wrap">
            <Text
              size="5"
              className="text-sanguine-bright group-hover:text-white"
            >
              Bingo
            </Text>
            <Text size="4" className="text-gray-400">
              {!apiUp ? (
                <span className="text-red-400">events API unreachable</span>
              ) : bingo === null ? (
                'no open bingo, create one'
              ) : (
                <>
                  {bingo.name}: {bingo.status === 'DRAFT' ? 'draft' : 'active'},{' '}
                  <span className="text-gray-100">{bingo.teamCount}</span> team
                  {bingo.teamCount === 1 ? '' : 's'}
                  {bingo.pendingSubmissions > 0 && (
                    <>
                      ,{' '}
                      <span className="text-gray-100">
                        {bingo.pendingSubmissions}
                      </span>{' '}
                      awaiting approval
                    </>
                  )}
                </>
              )}
            </Text>
          </Flex>
          <Text as="p" size="4" className="mt-1 text-gray-500">
            Team task grid with tiered tiles and bingo bonuses. Build the board,
            manage teams, start the bingo, and correct a team’s drops.
          </Text>
        </Link>
        {isModerator ? (
          <Link
            to="/admin/insights"
            className="group block border-b border-gray-800 py-3 hover:bg-sanguine-red/[0.04]"
          >
            <Flex align="baseline" justify="between" gap="3" wrap="wrap">
              <Text
                size="5"
                className="text-sanguine-bright group-hover:text-white"
              >
                Clan insights
              </Text>
              <Text size="4" className="text-gray-400">
                derived live, nothing stored
              </Text>
            </Flex>
            <Text as="p" size="4" className="mt-1 text-gray-500">
              Did each bounty get people killing the boss, who is engaging with
              which clan systems, and who is doing PvM, per Wise Old Man.
            </Text>
          </Link>
        ) : (
          <div className="border-b border-gray-800 py-3">
            <Flex align="baseline" justify="between" gap="3" wrap="wrap">
              <Text size="5" className="text-gray-500">
                Clan insights
              </Text>
              <Text size="4" className="text-gray-600">
                moderators and admins only
              </Text>
            </Flex>
            <Text as="p" size="4" className="mt-1 text-gray-600">
              Engagement and inactivity by member. Ask a moderator.
            </Text>
          </div>
        )}
      </div>
    </Box>
  );
}
