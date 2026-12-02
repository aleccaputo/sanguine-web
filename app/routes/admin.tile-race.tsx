import {
  ActionFunctionArgs,
  json,
  LoaderFunctionArgs,
  MetaFunction,
} from '@remix-run/node';
import {
  Form,
  Link,
  useActionData,
  useFetcher,
  useLoaderData,
} from '@remix-run/react';
import { useEffect, useMemo, useState } from 'react';
import dayjs from '~/utils/dayjs';
import { Box, Flex, Select, Table, Text } from '@radix-ui/themes';
import { Button } from '~/components/button';
import { requireStaff } from '~/services/auth.server';
import { audit } from '~/services/audit.server';
import {
  addTeam,
  cancelRace,
  completeTeamTask,
  createRace,
  EventsApiError,
  getAdminRace,
  IAdminTileRace,
  IBoardDefinitionInput,
  moveTeam,
  removeTeam,
  rerollTeam,
  startRace,
  endRace,
  updateBoard,
  updateRaceSettings,
  updateTeam,
} from '~/services/events-admin-service.server';
import {
  getGuildRoles,
  getGuildTextChannels,
  IGuildRole,
  IGuildTextChannel,
} from '~/services/discord-admin-service.server';
import { eventsApiFailure, getRoster } from '~/services/event-admin.server';
import {
  parseMemberIds,
  parseEndDate,
  parseRoleId,
} from '~/utils/event-admin-forms';
import {
  ActionErrors,
  AddTeamForm,
  ChannelFields,
  DangerZone,
  EndDateTimeField,
  EventSettingsForm,
  fieldClass,
  TeamEditFields,
  usePendingIntent,
} from '~/components/EventAdminForms';
import {
  IBoardTileInput,
  isTierBoardValid,
  landedTileIndexes,
  toBoardTileInputs,
  toTierInputs,
} from '~/utils/tile-race-board';
import type { RaceMode } from '~/services/tile-race-service.server';
import { getTileImageUrl } from '~/utils/tile-race-images';
import { Input } from '~/components/input';
import { Label } from '~/components/label';
import type { IPickerMember } from '~/components/MemberPicker';
import {
  TileRaceBoardBuilder,
  TileRaceTierBoardBuilder,
} from '~/components/TileRaceBoardBuilder';
import { SectionHeading } from '~/components/SectionHeading';
import { EmptyState } from '~/components/EmptyState';
import { zebraStripeClass } from '~/utils/styles';
import { LocalDate } from '~/components/LocalDate';

export const meta: MetaFunction = () => [{ title: 'Tile Race | Events Admin' }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireStaff(request);
  try {
    // Channels feed the create form's pickers and name the dashboard's channel refs;
    // a Discord API hiccup degrades to raw ids rather than failing the page. Same
    // spirit for the roster: no roster just means the typeahead only takes raw ids.
    const [race, channels, roles, members] = await Promise.all([
      getAdminRace(),
      getGuildTextChannels().catch(() => [] as IGuildTextChannel[]),
      getGuildRoles().catch(() => [] as IGuildRole[]),
      getRoster().catch(() => [] as IPickerMember[]),
    ]);
    return json({
      race,
      channels,
      roles,
      members,
      apiError: null as string | null,
    });
  } catch (e) {
    const message =
      e instanceof EventsApiError ? e.message : 'Events API is unreachable';
    return json({
      race: null as IAdminTileRace | null,
      channels: [] as IGuildTextChannel[],
      roles: [] as IGuildRole[],
      members: [] as IPickerMember[],
      apiError: message,
    });
  }
}

// A TASK tile the admin left imageless gets the keyword-guessed artwork
// persisted at save time — the Discord bot only renders explicit images, and
// readers of the saved board shouldn't have to re-run the matcher.
const withGuessedImage = (tile: IBoardTileInput): IBoardTileInput =>
  tile.type === 'TASK' && !tile.imageUrl
    ? {
        ...tile,
        imageUrl: getTileImageUrl(tile.name, tile.description) ?? undefined,
      }
    : tile;

// The board builder submits its tiles (classic: flat list; tiered: nested tier
// lists) as JSON in a hidden input, with the mode alongside. Structural checks
// live here; board legality is the events API's call.
const parseBoardInput = (
  formData: FormData,
): { board: IBoardDefinitionInput } | { errors: string[] } => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(formData.get('board') ?? ''));
  } catch {
    return { errors: ['The board payload was malformed.'] };
  }
  if (String(formData.get('boardMode')) === 'TIERED') {
    if (
      !Array.isArray(parsed) ||
      !parsed.length ||
      !parsed.every(tier => Array.isArray(tier) && tier.length)
    ) {
      return { errors: ['Every tier needs at least one tile.'] };
    }
    return {
      board: {
        tiers: (parsed as IBoardTileInput[][]).map(tier =>
          tier.map(withGuessedImage),
        ),
      },
    };
  }
  if (!Array.isArray(parsed) || !parsed.length) {
    return { errors: ['Add at least one tile to the board.'] };
  }
  return {
    board: {
      diceSides: Number(formData.get('diceSides') ?? 6),
      tiles: (parsed as IBoardTileInput[]).map(withGuessedImage),
    },
  };
};

export async function action({ request }: ActionFunctionArgs) {
  const user = await requireStaff(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent'));
  const teamName = String(formData.get('team') ?? '').trim();

  // Attempts are audited, not just successes — a rejected override is still an
  // action someone took. The events API logs its own side under the same actor.
  audit('admin.action', {
    area: 'tile-race',
    intent,
    ...(teamName ? { team: teamName } : {}),
    discordId: user.discordId,
    username: user.username,
  });

  try {
    switch (intent) {
      case 'create': {
        const parsed = parseBoardInput(formData);
        if ('errors' in parsed) {
          return json({ intent, errors: parsed.errors }, { status: 400 });
        }
        const endDate = parseEndDate(formData.get('endDate'));
        if (endDate === null) {
          return json(
            {
              intent,
              errors: ['Pick an end date and time that is still ahead.'],
            },
            { status: 400 },
          );
        }
        await createRace(
          {
            name: String(formData.get('name') ?? '').trim(),
            board: parsed.board,
            approvalsChannelId: String(
              formData.get('approvalsChannelId') ?? '',
            ),
            announcementsChannelId: String(
              formData.get('announcementsChannelId') ?? '',
            ),
            endDate,
          },
          user.discordId,
        );
        return json({ intent, errors: null });
      }
      case 'updateboard': {
        const parsed = parseBoardInput(formData);
        if ('errors' in parsed) {
          return json({ intent, errors: parsed.errors }, { status: 400 });
        }
        await updateBoard(
          {
            board: parsed.board,
            version: Number(formData.get('version') ?? 0),
          },
          user.discordId,
        );
        return json({ intent, errors: null });
      }
      case 'addteam': {
        const ids = parseMemberIds(String(formData.get('members') ?? ''));
        if (!ids?.length) {
          return json(
            { intent, errors: ['Pick at least one member.'] },
            { status: 400 },
          );
        }
        await addTeam(
          String(formData.get('name') ?? '').trim(),
          ids,
          user.discordId,
          parseRoleId(formData.get('teamRole')) ?? undefined,
        );
        return json({ intent, errors: null });
      }
      case 'editteam': {
        const ids = parseMemberIds(String(formData.get('members') ?? ''));
        const newName = String(formData.get('name') ?? '').trim();
        if (!ids?.length) {
          return json(
            { intent, errors: ['Pick at least one member.'] },
            { status: 400 },
          );
        }
        if (!newName) {
          return json(
            { intent, errors: ['Team name is required.'] },
            { status: 400 },
          );
        }
        await updateTeam(
          teamName,
          {
            name: newName,
            memberDiscordIds: ids,
            // A snowflake sets the role; "none" clears it back to member pings
            roleId: parseRoleId(formData.get('teamRole')),
          },
          user.discordId,
        );
        return json({ intent, errors: null });
      }
      case 'removeteam':
        await removeTeam(teamName, user.discordId);
        return json({ intent, errors: null });
      case 'updatesettings': {
        // The end is posted only when its field was changed
        const rawEndDate = formData.get('endDate');
        const endDate = rawEndDate ? parseEndDate(rawEndDate) : undefined;
        if (endDate === null) {
          return json(
            {
              intent,
              errors: ['Pick an end date and time that is still ahead.'],
            },
            { status: 400 },
          );
        }
        // Channels are absent when the Discord channel list failed to load —
        // omit them rather than blanking them.
        const approvalsChannelId = String(
          formData.get('approvalsChannelId') ?? '',
        );
        const announcementsChannelId = String(
          formData.get('announcementsChannelId') ?? '',
        );
        const settings = {
          ...(endDate ? { endDate } : {}),
          ...(approvalsChannelId ? { approvalsChannelId } : {}),
          ...(announcementsChannelId ? { announcementsChannelId } : {}),
        };
        if (Object.keys(settings).length > 0) {
          await updateRaceSettings(settings, user.discordId);
        }
        return json({ intent, errors: null });
      }
      case 'start':
        await startRace(user.discordId);
        return json({ intent, errors: null });
      case 'move':
        await moveTeam(teamName, Number(formData.get('tile')), user.discordId);
        return json({ intent, errors: null });
      case 'complete':
        await completeTeamTask(teamName, user.discordId);
        return json({ intent, errors: null });
      case 'reroll':
        await rerollTeam(teamName, user.discordId);
        return json({ intent, errors: null });
      case 'end':
        await endRace(user.discordId);
        return json({ intent, errors: null });
      case 'cancel':
        await cancelRace(user.discordId);
        return json({ intent, errors: null });
      default:
        return json({ intent, errors: ['Unknown action'] }, { status: 400 });
    }
  } catch (e) {
    return eventsApiFailure(e, intent);
  }
}

export default function AdminTileRace() {
  const { race, channels, roles, members, apiError } =
    useLoaderData<typeof loader>();

  if (apiError) {
    return (
      <Box>
        <SectionHeading title="Tile race" />
        <Text as="p" size="4" className="mt-4 text-red-400">
          {apiError}. Is the events API running?
        </Text>
      </Box>
    );
  }

  return race ? (
    <RaceDashboard
      race={race}
      channels={channels}
      roles={roles}
      members={members}
    />
  ) : (
    <CreateRaceForm channels={channels} />
  );
}

const classicBoardValid = (tiles: IBoardTileInput[]): boolean =>
  tiles.length > 0 &&
  tiles.every(tile => tile.type !== 'TASK' || (tile.name ?? '').trim());

function RaceModeSelect({
  mode,
  onChange,
}: {
  mode: RaceMode;
  onChange: (mode: RaceMode) => void;
}) {
  return (
    <div className={fieldClass}>
      <Label className="text-lg" htmlFor="boardMode">
        Race style
      </Label>
      <Select.Root value={mode} onValueChange={v => onChange(v as RaceMode)}>
        <Select.Trigger id="boardMode" className="min-w-56" />
        <Select.Content>
          <Select.Item value="CLASSIC">Classic (linear dice race)</Select.Item>
          <Select.Item value="TIERED">Tiered (one task per tier)</Select.Item>
        </Select.Content>
      </Select.Root>
    </div>
  );
}

function CreateRaceForm({ channels }: { channels: IGuildTextChannel[] }) {
  const actionData = useActionData<typeof action>();
  const submitting = usePendingIntent() === 'create';
  const [mode, setMode] = useState<RaceMode>('CLASSIC');
  const [tiles, setTiles] = useState<IBoardTileInput[]>([]);
  const [tiers, setTiers] = useState<IBoardTileInput[][]>([]);
  const tiered = mode === 'TIERED';
  const boardValid = tiered
    ? isTierBoardValid(tiers)
    : classicBoardValid(tiles);
  const boardStarted = tiered ? tiers.length > 0 : tiles.length > 0;

  return (
    <Box>
      <SectionHeading
        title="New tile race"
        summary="no race is currently open"
      />
      <Form method="post" className="mt-4 flex flex-col gap-4">
        <input type="hidden" name="intent" value="create" />
        <input type="hidden" name="boardMode" value={mode} />
        <input
          type="hidden"
          name="board"
          value={JSON.stringify(tiered ? tiers : tiles)}
        />
        <div className={fieldClass}>
          <Label className="text-lg" htmlFor="name">
            Event name
          </Label>
          <Input
            id="name"
            name="name"
            required
            maxLength={100}
            className="text-lg"
            placeholder="Sanguine Tile Race III"
          />
        </div>
        <Flex gap="4" wrap="wrap">
          <RaceModeSelect mode={mode} onChange={setMode} />
          {!tiered && (
            <div className={fieldClass}>
              <Label className="text-lg" htmlFor="diceSides">
                Dice sides
              </Label>
              <Input
                id="diceSides"
                name="diceSides"
                type="number"
                min={2}
                max={20}
                defaultValue={6}
                className="w-24 text-lg"
              />
            </div>
          )}
          <EndDateTimeField id="endDate" required />
        </Flex>
        <Flex gap="4" wrap="wrap">
          <ChannelFields channels={channels} />
        </Flex>
        <div className={fieldClass}>
          {tiered ? (
            <>
              <Label>
                Board: {tiers.length} tier{tiers.length === 1 ? '' : 's'},{' '}
                {tiers.reduce((sum, tier) => sum + tier.length, 0)} tasks
              </Label>
              <Text size="2" className="text-gray-500">
                Each team rolls a die sized to its current tier and completes
                the task it lands on, one task per tier. Click ＋ to add a task,
                click a task to edit it.
              </Text>
              <TileRaceTierBoardBuilder tiers={tiers} onChange={setTiers} />
            </>
          ) : (
            <>
              <Label>
                Board: {tiles.length} tile{tiles.length === 1 ? '' : 's'}
              </Label>
              <Text size="2" className="text-gray-500">
                Click ＋ to add a tile, click a tile to edit it. START and
                FINISH are added automatically.
              </Text>
              <TileRaceBoardBuilder tiles={tiles} onChange={setTiles} />
            </>
          )}
        </div>
        {actionData?.intent === 'create' && actionData.errors && (
          <ActionErrors errors={actionData.errors} />
        )}
        <Flex align="center" gap="3">
          <Button
            variant="primary"
            size="md"
            type="submit"
            loading={submitting}
            disabled={!boardValid}
            className="w-fit"
          >
            {submitting ? 'Creating…' : 'Create race (draft)'}
          </Button>
          {!boardValid && boardStarted && (
            <Text size="3" className="text-gray-500">
              {tiered
                ? 'Every tier needs 1-20 named tasks.'
                : 'Every task tile needs a name.'}
            </Text>
          )}
        </Flex>
      </Form>
    </Box>
  );
}

function RaceDashboard({
  race,
  channels,
  roles,
  members,
}: {
  race: IAdminTileRace;
  channels: IGuildTextChannel[];
  roles: IGuildRole[];
  members: IPickerMember[];
}) {
  const actionData = useActionData<typeof action>();
  const pendingIntent = usePendingIntent();
  const submitting = pendingIntent !== null;
  const { event, board, standings } = race;
  const finished = standings.filter(s => s.isFinished).length;
  const channelName = (id: string) =>
    `#${channels.find(channel => channel.id === id)?.name ?? id}`;
  const plannedDays = Math.max(
    1,
    Math.round(dayjs(event.endDate).diff(dayjs(event.startDate), 'day', true)),
  );
  // A running event's end is real; a draft's is only real once staff pinned it
  const hasRealEnd = event.status !== 'DRAFT' || event.fixedEnd === true;

  return (
    <Flex direction="column" gap="6">
      <Box>
        <SectionHeading
          title={event.name}
          summary={`${event.status} · ${finished} of ${standings.length} finished`}
        />
        <Text as="p" size="4" className="mt-2 text-gray-400">
          {board.mode === 'TIERED' ? (
            <>
              <span className="text-gray-100">{board.tileCount}</span> tasks
              across{' '}
              <span className="text-gray-100">
                {board.tierSizes?.length ?? 0}
              </span>{' '}
              tiers
            </>
          ) : (
            <>
              <span className="text-gray-100">{board.tileCount}</span> tiles, d
              <span className="text-gray-100">{board.diceSides}</span>
            </>
          )}
          . Approvals in{' '}
          <span className="text-gray-100">
            {channelName(race.channels.approvalsChannelId)}
          </span>
          , announcements in{' '}
          <span className="text-gray-100">
            {channelName(race.channels.announcementsChannelId)}
          </span>
          . The public page is{' '}
          <Link
            to="/tile-race"
            className="text-sanguine-bright hover:text-white"
          >
            /tile-race
          </Link>
          .{' '}
          {hasRealEnd ? (
            <>
              Ends{' '}
              <span className="text-gray-100">
                <LocalDate
                  date={event.endDate}
                  format="ddd MMM D, YYYY [at] h:mm A"
                />
              </span>
              .
            </>
          ) : (
            // A draft planned as a length: its stored dates are stale (pinned
            // at creation) until it starts, so show the plan, not the dates.
            <>
              Runs for <span className="text-gray-100">{plannedDays}</span> days
              once started.
            </>
          )}
        </Text>
        <EventSettingsForm
          endDate={hasRealEnd ? event.endDate : undefined}
          channels={channels}
          approvalsChannelId={race.channels.approvalsChannelId}
          announcementsChannelId={race.channels.announcementsChannelId}
          errors={
            actionData?.intent === 'updatesettings' ? actionData.errors : null
          }
        />
        {event.status === 'DRAFT' && (
          <Form method="post" className="mt-3">
            <input type="hidden" name="intent" value="start" />
            <Button
              variant="primary"
              type="submit"
              disabled={submitting}
              loading={pendingIntent === 'start'}
            >
              {pendingIntent === 'start'
                ? 'Starting race…'
                : 'Start race and roll first tasks'}
            </Button>
          </Form>
        )}
        {actionData?.intent === 'start' && actionData.errors && (
          <ActionErrors errors={actionData.errors} />
        )}
      </Box>

      {(event.status === 'DRAFT' || event.status === 'ACTIVE') && (
        <EditBoardSection
          board={board}
          live={event.status === 'ACTIVE'}
          lockedTiles={landedTileIndexes(standings)}
        />
      )}

      <Box>
        <SectionHeading title="Teams" summary={`${standings.length} teams`} />
        {standings.length === 0 ? (
          <EmptyState>No teams yet. Add the first one below.</EmptyState>
        ) : (
          <Table.Root size="3" mt="2">
            <Table.Header>
              <Table.Row>
                <Table.ColumnHeaderCell className="text-osrs-orange">
                  Team
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell
                  justify="end"
                  className="text-osrs-orange"
                >
                  {board.mode === 'TIERED' ? 'Tier' : 'Tile'}
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="hidden text-osrs-orange md:table-cell">
                  Current task
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="text-osrs-orange">
                  Overrides
                </Table.ColumnHeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {standings.map(standing => (
                <TeamRow
                  key={standing.teamId}
                  standing={standing}
                  raceStatus={event.status}
                  roles={roles}
                  members={members}
                />
              ))}
            </Table.Body>
          </Table.Root>
        )}
        <AddTeamForm
          roles={roles}
          members={members}
          errors={actionData?.intent === 'addteam' ? actionData.errors : null}
        />
      </Box>

      <DangerZone
        noun="race"
        errors={
          actionData?.intent === 'end' || actionData?.intent === 'cancel'
            ? actionData.errors
            : null
        }
      />
    </Flex>
  );
}

function TeamRow({
  standing,
  raceStatus,
  roles,
  members,
}: {
  standing: IAdminTileRace['standings'][number];
  raceStatus: IAdminTileRace['event']['status'];
  roles: IGuildRole[];
  members: IPickerMember[];
}) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== 'idle';
  // Which of this row's actions is in flight — the clicked button gets the
  // spinner while its siblings just disable.
  const rowIntent = busy
    ? String(fetcher.formData?.get('intent') ?? '') || null
    : null;
  const raceRunning = raceStatus === 'ACTIVE';
  const [editing, setEditing] = useState(false);

  const nicknameById = useMemo(
    () => new Map(members.map(m => [m.discordId, m.nickname])),
    [members],
  );
  const rosterNames = standing.memberDiscordIds
    .map(id => nicknameById.get(id) ?? id)
    .join(', ');

  // Close the editor once its save lands cleanly
  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data && !fetcher.data.errors) {
      setEditing(false);
    }
  }, [fetcher.state, fetcher.data]);

  return (
    <>
      <Table.Row className={zebraStripeClass}>
        <Table.Cell>
          <Text size="4" className="text-gray-100">
            {standing.name}
          </Text>
          {standing.roleId && (
            <Text size="3" className="ml-2 text-osrs-orange">
              @
              {roles.find(role => role.id === standing.roleId)?.name ??
                standing.roleId}
            </Text>
          )}
          {rosterNames && (
            <Text as="p" size="3" className="text-sanguine-bright">
              {rosterNames}
            </Text>
          )}
        </Table.Cell>
        <Table.Cell justify="end">
          <span className="whitespace-nowrap">
            <Text size="4" className="text-gray-100">
              {standing.tierCount != null
                ? // A finished team derives as tierCount + 1 (FINISH) — show the last tier
                  Math.min(standing.tier ?? 0, standing.tierCount)
                : standing.tileIndex}
            </Text>
            <Text size="3" className="text-gray-600">
              {' '}
              / {standing.tierCount ?? standing.finishIndex}
            </Text>
          </span>
        </Table.Cell>
        <Table.Cell className="hidden md:table-cell">
          <Text size="4" className="text-gray-400">
            {standing.isFinished ? '🏁 Finished' : standing.currentTask ?? '—'}
          </Text>
        </Table.Cell>
        <Table.Cell>
          <Flex gap="2" align="center" wrap="wrap">
            {raceRunning && !standing.isFinished && (
              <>
                <fetcher.Form method="post">
                  <input type="hidden" name="intent" value="complete" />
                  <input type="hidden" name="team" value={standing.name} />
                  <Button
                    type="submit"
                    disabled={busy}
                    loading={rowIntent === 'complete'}
                  >
                    Complete task
                  </Button>
                </fetcher.Form>
                <fetcher.Form method="post">
                  <input type="hidden" name="intent" value="reroll" />
                  <input type="hidden" name="team" value={standing.name} />
                  <Button
                    type="submit"
                    disabled={busy}
                    loading={rowIntent === 'reroll'}
                  >
                    Reroll
                  </Button>
                </fetcher.Form>
                <fetcher.Form method="post" className="flex items-center gap-1">
                  <input type="hidden" name="intent" value="move" />
                  <input type="hidden" name="team" value={standing.name} />
                  <Input
                    name="tile"
                    type="number"
                    min={1}
                    max={standing.finishIndex}
                    required
                    placeholder="tile"
                    title={
                      standing.tierCount != null
                        ? "Absolute tile number — tiles run through the tiers in order; the team joins that tile's tier"
                        : undefined
                    }
                    className="h-9 w-24 px-2 py-0 text-base"
                  />
                  <Button
                    type="submit"
                    disabled={busy}
                    loading={rowIntent === 'move'}
                  >
                    Move
                  </Button>
                </fetcher.Form>
              </>
            )}
            <Button
              variant={editing ? 'primary' : 'default'}
              type="button"
              disabled={busy}
              onClick={() => setEditing(current => !current)}
            >
              {editing ? 'Close' : 'Edit'}
            </Button>
            <fetcher.Form
              method="post"
              onSubmit={e => {
                if (
                  !confirm(`Remove ${standing.name} and all of its progress?`)
                )
                  e.preventDefault();
              }}
            >
              <input type="hidden" name="intent" value="removeteam" />
              <input type="hidden" name="team" value={standing.name} />
              <Button
                variant="danger"
                type="submit"
                disabled={busy}
                loading={rowIntent === 'removeteam'}
              >
                Remove
              </Button>
            </fetcher.Form>
          </Flex>
          {fetcher.data?.errors && (
            <ActionErrors errors={fetcher.data.errors} />
          )}
        </Table.Cell>
      </Table.Row>
      {editing && (
        <Table.Row>
          <Table.Cell colSpan={4} className="bg-sanguine-red/[0.04]">
            <fetcher.Form
              method="post"
              className="flex max-w-xl flex-col gap-3 py-2"
            >
              <input type="hidden" name="intent" value="editteam" />
              <input type="hidden" name="team" value={standing.name} />
              <TeamEditFields
                teamId={standing.teamId}
                name={standing.name}
                memberDiscordIds={standing.memberDiscordIds}
                roleId={standing.roleId}
                roles={roles}
                members={members}
              />
              <Button
                variant="primary"
                type="submit"
                disabled={busy}
                loading={rowIntent === 'editteam'}
                className="w-fit"
              >
                {rowIntent === 'editteam' ? 'Saving…' : 'Save team'}
              </Button>
            </fetcher.Form>
          </Table.Cell>
        </Table.Row>
      )}
    </>
  );
}

// Draft and running races alike. Every tile loaded from the served board
// carries its board index (sourceIndex); on a running race the events API
// follows those to re-point every team's moves, so tiers and tiles can be
// added or reordered under live teams. Tiles a team has landed on are locked
// against deletion (the API would refuse), and the mode is fixed once started.
function EditBoardSection({
  board,
  live,
  lockedTiles,
}: {
  board: IAdminTileRace['board'];
  /** The race is ACTIVE: no mode switch, landed-on tiles can't be removed */
  live: boolean;
  lockedTiles: Set<number>;
}) {
  const actionData = useActionData<typeof action>();
  const submitting = usePendingIntent() === 'updateboard';
  const [mode, setMode] = useState<RaceMode>(
    board.mode === 'TIERED' ? 'TIERED' : 'CLASSIC',
  );
  // Seeded flat for both modes — switching a tiered draft to classic keeps its
  // tasks as a flat board instead of starting over.
  const [tiles, setTiles] = useState<IBoardTileInput[]>(() =>
    toBoardTileInputs(board.tiles),
  );
  const [tiers, setTiers] = useState<IBoardTileInput[][]>(() =>
    board.mode === 'TIERED' && board.tierSizes?.length
      ? toTierInputs(board.tiles, board.tierSizes)
      : [],
  );
  const tiered = mode === 'TIERED';
  const boardValid = tiered
    ? isTierBoardValid(tiers)
    : classicBoardValid(tiles);
  const boardStarted = tiered ? tiers.length > 0 : tiles.length > 0;

  return (
    <Box>
      <SectionHeading
        title="Board"
        summary={
          live
            ? 'live — teams keep the tile they are on'
            : 'editable until the race starts'
        }
      />
      {live && (
        <Text size="3" className="mt-1 block text-gray-500">
          Add tiers or tiles, rename, reorder, change artwork or drop counts at
          any time. Tiles marked 📍 have a team on them or in their history —
          edit those in place, they can’t be deleted.{' '}
          {tiered
            ? 'A new tier before a team’s current tier is skipped by that team; one after it is rolled into next.'
            : 'Teams roll from wherever they are on the new layout.'}
        </Text>
      )}
      <Form method="post" className="mt-2 flex flex-col gap-3">
        <input type="hidden" name="intent" value="updateboard" />
        <input type="hidden" name="boardMode" value={mode} />
        <input
          type="hidden"
          name="board"
          value={JSON.stringify(tiered ? tiers : tiles)}
        />
        {/* Version the tiles were loaded at — a concurrent save 409s instead of clobbering */}
        <input type="hidden" name="version" value={board.version ?? 0} />
        <Flex gap="4" wrap="wrap">
          {!live && <RaceModeSelect mode={mode} onChange={setMode} />}
          {!tiered && (
            <div className={fieldClass}>
              <Label className="text-lg" htmlFor="editDiceSides">
                Dice sides
              </Label>
              <Input
                id="editDiceSides"
                name="diceSides"
                type="number"
                min={2}
                max={20}
                defaultValue={board.diceSides}
                className="w-24 text-lg"
              />
            </div>
          )}
        </Flex>
        {tiered ? (
          <TileRaceTierBoardBuilder
            tiers={tiers}
            onChange={setTiers}
            lockedTiles={live ? lockedTiles : undefined}
          />
        ) : (
          <TileRaceBoardBuilder
            tiles={tiles}
            onChange={setTiles}
            lockedTiles={live ? lockedTiles : undefined}
          />
        )}
        {actionData?.intent === 'updateboard' && actionData.errors && (
          <ActionErrors errors={actionData.errors} />
        )}
        <Flex align="center" gap="3">
          <Button
            variant="primary"
            type="submit"
            loading={submitting}
            disabled={!boardValid}
            className="w-fit"
          >
            {submitting ? 'Saving…' : 'Save board'}
          </Button>
          {!boardValid && boardStarted && (
            <Text size="3" className="text-gray-500">
              {tiered
                ? 'Every tier needs 1-20 named tasks.'
                : 'Every task tile needs a name.'}
            </Text>
          )}
        </Flex>
      </Form>
    </Box>
  );
}
