import {
  ActionFunctionArgs,
  json,
  LoaderFunctionArgs,
  MetaFunction,
} from '@remix-run/node';
import {
  Form,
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
  addBingoTeam,
  cancelBingo,
  createBingo,
  endBingo,
  EventsApiError,
  getAdminBingo,
  IAdminBingo,
  removeBingoTeam,
  setBingoTileProgress,
  startBingo,
  updateBingoBoard,
  updateBingoSettings,
  updateBingoTeam,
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
  parsePlannedStart,
  parseRoleId,
} from '~/utils/event-admin-forms';
import {
  BINGO_DEFAULT_SIZE,
  BINGO_SIZES,
  bingoBoardProblems,
  bingoMaxPoints,
  bingoTierCount,
  bingoTilesInPlay,
  emptyBingoTiles,
  fitLineBonuses,
  IBingoBoardInput,
  IBingoTileInput,
  parseBingoBoardPayload,
  resizeBingoTiles,
  tilesLostToResize,
  toBingoTileInputs,
  unnamedBingoTiles,
} from '~/utils/bingo-board';
import { getTileImageUrl } from '~/utils/tile-race-images';
import { Input } from '~/components/input';
import { Label } from '~/components/label';
import type { IPickerMember } from '~/components/MemberPicker';
import {
  BingoBoardBuilder,
  BingoLineBonusFields,
} from '~/components/BingoBoardBuilder';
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
import { SectionHeading } from '~/components/SectionHeading';
import { EmptyState } from '~/components/EmptyState';
import { zebraStripeClass } from '~/utils/styles';
import { LocalDate } from '~/components/LocalDate';

export const meta: MetaFunction = () => [{ title: 'Bingo | Events Admin' }];

export async function loader({ request }: LoaderFunctionArgs) {
  await requireStaff(request);
  try {
    // Same degradation as the tile race screen: a Discord API hiccup leaves raw
    // ids instead of failing the page, and no roster just means the member
    // typeahead only takes raw ids.
    const [bingo, channels, roles, members] = await Promise.all([
      getAdminBingo(),
      getGuildTextChannels().catch(() => [] as IGuildTextChannel[]),
      getGuildRoles().catch(() => [] as IGuildRole[]),
      getRoster().catch(() => [] as IPickerMember[]),
    ]);
    return json({
      bingo,
      channels,
      roles,
      members,
      apiError: null as string | null,
    });
  } catch (e) {
    const message =
      e instanceof EventsApiError ? e.message : 'Events API is unreachable';
    return json({
      bingo: null as IAdminBingo | null,
      channels: [] as IGuildTextChannel[],
      roles: [] as IGuildRole[],
      members: [] as IPickerMember[],
      apiError: message,
    });
  }
}

// A named tile the admin left imageless gets the keyword-guessed artwork
// persisted at save time, as on the tile race board — the Discord bot only
// renders explicit images.
const withGuessedImage = (tile: IBingoTileInput): IBingoTileInput =>
  tile.name && !tile.imageUrl
    ? {
        ...tile,
        imageUrl: getTileImageUrl(tile.name, tile.description) ?? undefined,
      }
    : tile;

// The board builder submits the whole board as JSON in a hidden input. Only its
// shape is checked here; whether it is a legal board is the events API's call.
const parseBoardInput = (formData: FormData): IBingoBoardInput | null => {
  const board = parseBingoBoardPayload(String(formData.get('board') ?? ''));
  return board ? { ...board, tiles: board.tiles.map(withGuessedImage) } : null;
};

const MALFORMED_BOARD = ['The board payload was malformed.'];

export async function action({ request }: ActionFunctionArgs) {
  const user = await requireStaff(request);
  const formData = await request.formData();
  const intent = String(formData.get('intent'));
  const teamName = String(formData.get('team') ?? '').trim();

  // Attempts are audited, not just successes — a rejected override is still an
  // action someone took. The events API logs its own side under the same actor.
  audit('admin.action', {
    area: 'bingo',
    intent,
    ...(teamName ? { team: teamName } : {}),
    discordId: user.discordId,
    username: user.username,
  });

  try {
    switch (intent) {
      case 'create': {
        const board = parseBoardInput(formData);
        if (!board) {
          return json({ intent, errors: MALFORMED_BOARD }, { status: 400 });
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
        await createBingo(
          {
            name: String(formData.get('name') ?? '').trim(),
            board,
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
        const board = parseBoardInput(formData);
        if (!board) {
          return json({ intent, errors: MALFORMED_BOARD }, { status: 400 });
        }
        await updateBingoBoard(
          { board, version: Number(formData.get('version') ?? 0) },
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
        // Bingo teams always have a role: announcements tag it
        const roleId = parseRoleId(formData.get('teamRole'));
        if (!roleId) {
          return json(
            { intent, errors: ['Pick a team role.'] },
            { status: 400 },
          );
        }
        await addBingoTeam(
          String(formData.get('name') ?? '').trim(),
          ids,
          user.discordId,
          roleId,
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
        const roleId = parseRoleId(formData.get('teamRole'));
        if (!roleId) {
          return json(
            { intent, errors: ['Pick a team role.'] },
            { status: 400 },
          );
        }
        await updateBingoTeam(
          teamName,
          { name: newName, memberDiscordIds: ids, roleId },
          user.discordId,
        );
        return json({ intent, errors: null });
      }
      case 'removeteam':
        await removeBingoTeam(teamName, user.discordId);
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
        // Likewise the start, which can also be cleared
        const start = parsePlannedStart(formData.get('plannedStart'));
        if (start.kind === 'invalid') {
          return json(
            {
              intent,
              errors: ['Pick a start date and time that is still ahead.'],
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
          ...(start.kind === 'set' ? { plannedStart: start.iso } : {}),
          ...(start.kind === 'clear' ? { plannedStart: null } : {}),
          ...(approvalsChannelId ? { approvalsChannelId } : {}),
          ...(announcementsChannelId ? { announcementsChannelId } : {}),
        };
        if (Object.keys(settings).length > 0) {
          await updateBingoSettings(settings, user.discordId);
        }
        return json({ intent, errors: null });
      }
      case 'start':
        await startBingo(user.discordId);
        return json({ intent, errors: null });
      case 'setprogress': {
        const tileId = String(formData.get('tileId') ?? '');
        const progress = Number(formData.get('progress'));
        if (!/^[0-9a-f]{24}$/i.test(tileId)) {
          return json({ intent, errors: ['Pick a tile.'] }, { status: 400 });
        }
        if (!Number.isInteger(progress) || progress < 0) {
          return json(
            { intent, errors: ['Drops must be a whole number, 0 or more.'] },
            { status: 400 },
          );
        }
        await setBingoTileProgress(teamName, tileId, progress, user.discordId);
        return json({ intent, errors: null });
      }
      case 'end':
        await endBingo(user.discordId);
        return json({ intent, errors: null });
      case 'cancel':
        await cancelBingo(user.discordId);
        return json({ intent, errors: null });
      default:
        return json({ intent, errors: ['Unknown action'] }, { status: 400 });
    }
  } catch (e) {
    return eventsApiFailure(e, intent);
  }
}

export default function AdminBingo() {
  const { bingo, channels, roles, members, apiError } =
    useLoaderData<typeof loader>();

  if (apiError) {
    return (
      <Box>
        <SectionHeading title="Bingo" />
        <Text as="p" size="4" className="mt-4 text-red-400">
          {apiError}. Is the events API running?
        </Text>
      </Box>
    );
  }

  return bingo ? (
    <BingoDashboard
      bingo={bingo}
      channels={channels}
      roles={roles}
      members={members}
    />
  ) : (
    <CreateBingoForm channels={channels} />
  );
}

const pts = (points: number) => `${points} pt${points === 1 ? '' : 's'}`;

/**
 * The board under construction: grid size, tiles, and bingo bonuses, plus the
 * payload and the problems derived from them. `live` is a running bingo, where
 * the grid size is fixed and every tile needs a name.
 */
const useBoardDraft = (
  initial: IBingoBoardInput,
  { live }: { live: boolean },
) => {
  const [size, setSize] = useState(initial.size);
  const [tiles, setTiles] = useState(initial.tiles);
  const [lineBonuses, setLineBonuses] = useState(initial.lineBonuses);

  const tierCount = bingoTierCount(tiles);
  const board: IBingoBoardInput = {
    size,
    // Always one bonus per reachable tier, so deepening or flattening the
    // board never leaves a bonus the API would refuse
    lineBonuses: fitLineBonuses(lineBonuses, tierCount),
    tiles,
  };

  const resize = (nextSize: number) => {
    const lost = tilesLostToResize(tiles, size, nextSize);
    if (
      lost.length &&
      !confirm(
        `Shrinking to ${nextSize}x${nextSize} drops ${lost.length} named tile${lost.length === 1 ? '' : 's'}: ${lost.map(tile => tile.name).join(', ')}. Continue?`,
      )
    ) {
      return;
    }
    setTiles(resizeBingoTiles(tiles, size, nextSize));
    setSize(nextSize);
  };

  return {
    board,
    tierCount,
    unnamed: unnamedBingoTiles(tiles),
    problems: bingoBoardProblems(board, { requireNames: live }),
    setTiles,
    setLineBonuses,
    resize,
  };
};

function BoardSizeSelect({
  size,
  onChange,
}: {
  size: number;
  onChange: (size: number) => void;
}) {
  return (
    <div className={fieldClass}>
      <Label className="text-lg" htmlFor="boardSize">
        Grid
      </Label>
      <Select.Root
        value={String(size)}
        onValueChange={value => onChange(Number(value))}
      >
        <Select.Trigger id="boardSize" className="min-w-28" />
        <Select.Content>
          {BINGO_SIZES.map(option => (
            <Select.Item key={option} value={String(option)}>
              {option} x {option}
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
    </div>
  );
}

function BoardSummary({
  board,
  unnamed,
}: {
  board: IBingoBoardInput;
  unnamed: number[];
}) {
  return (
    <Text size="3" className="text-gray-500">
      {board.tiles.length} tiles, up to{' '}
      <span className="text-gray-300">{pts(bingoMaxPoints(board))}</span> per
      team.{' '}
      {unnamed.length > 0 && (
        <>
          <span className="text-osrs-gold">{unnamed.length}</span> still
          unnamed.{' '}
        </>
      )}
      Click a tile to edit it.
    </Text>
  );
}

function CreateBingoForm({ channels }: { channels: IGuildTextChannel[] }) {
  const actionData = useActionData<typeof action>();
  const submitting = usePendingIntent() === 'create';
  const draft = useBoardDraft(
    {
      size: BINGO_DEFAULT_SIZE,
      lineBonuses: [],
      tiles: emptyBingoTiles(BINGO_DEFAULT_SIZE),
    },
    { live: false },
  );

  return (
    <Box>
      <SectionHeading title="New bingo" summary="no bingo is currently open" />
      <Form method="post" className="mt-4 flex flex-col gap-4">
        <input type="hidden" name="intent" value="create" />
        <input type="hidden" name="board" value={JSON.stringify(draft.board)} />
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
            placeholder="Sanguine Winter Bingo"
          />
        </div>
        <Flex gap="4" wrap="wrap">
          <BoardSizeSelect size={draft.board.size} onChange={draft.resize} />
          <EndDateTimeField id="endDate" required />
        </Flex>
        <Flex gap="4" wrap="wrap">
          <ChannelFields channels={channels} />
        </Flex>
        <BingoLineBonusFields
          tierCount={draft.tierCount}
          lineBonuses={draft.board.lineBonuses}
          onChange={draft.setLineBonuses}
        />
        <div className={fieldClass}>
          <Label>Board</Label>
          <BoardSummary board={draft.board} unnamed={draft.unnamed} />
          <Text size="3" className="text-gray-500">
            The draft can be saved with tiles still unnamed and finished later.
            The public bingo page shows the draft board and teams as soon as
            they are saved; nothing can be submitted until you start it.
          </Text>
          <BingoBoardBuilder
            size={draft.board.size}
            tiles={draft.board.tiles}
            onChange={draft.setTiles}
          />
        </div>
        {draft.problems.length > 0 && <ActionErrors errors={draft.problems} />}
        {actionData?.intent === 'create' && actionData.errors && (
          <ActionErrors errors={actionData.errors} />
        )}
        <Button
          variant="primary"
          size="md"
          type="submit"
          loading={submitting}
          disabled={draft.problems.length > 0}
          className="w-fit"
        >
          {submitting ? 'Creating…' : 'Create bingo (draft)'}
        </Button>
      </Form>
    </Box>
  );
}

function BingoDashboard({
  bingo,
  channels,
  roles,
  members,
}: {
  bingo: IAdminBingo;
  channels: IGuildTextChannel[];
  roles: IGuildRole[];
  members: IPickerMember[];
}) {
  const actionData = useActionData<typeof action>();
  const pendingIntent = usePendingIntent();
  const submitting = pendingIntent !== null;
  const { event, board, standings } = bingo;
  const channelName = (id: string) =>
    `#${channels.find(channel => channel.id === id)?.name ?? id}`;
  const plannedDays = Math.max(
    1,
    Math.round(dayjs(event.endDate).diff(dayjs(event.startDate), 'day', true)),
  );
  // A running event's end is real; a draft's is only real once staff pinned it
  const hasRealEnd = event.status !== 'DRAFT' || event.fixedEnd === true;
  const unnamed = unnamedBingoTiles(board.tiles);
  const pending = standings.reduce(
    (sum, standing) => sum + standing.pendingSubmissions,
    0,
  );

  return (
    <Flex direction="column" gap="6">
      <Box>
        <SectionHeading
          title={event.name}
          summary={`${event.status} · ${standings.length} team${standings.length === 1 ? '' : 's'}${pending ? ` · ${pending} awaiting approval` : ''}`}
        />
        <Text as="p" size="4" className="mt-2 text-gray-400">
          <span className="text-gray-100">
            {board.size}x{board.size}
          </span>{' '}
          board, up to{' '}
          <span className="text-gray-100">{pts(board.maxPoints)}</span> per
          team. Bingo bonus:{' '}
          <span className="text-gray-100">
            {board.lineBonuses.length
              ? board.lineBonuses
                  .map((bonus, t) =>
                    board.lineBonuses.length > 1
                      ? `tier ${t + 1} ${pts(bonus)}`
                      : pts(bonus),
                  )
                  .join(', ')
              : 'none'}
          </span>
          . Approvals in{' '}
          <span className="text-gray-100">
            {channelName(bingo.channels.approvalsChannelId)}
          </span>
          , announcements in{' '}
          <span className="text-gray-100">
            {channelName(bingo.channels.announcementsChannelId)}
          </span>
          .{' '}
          {event.status === 'DRAFT' &&
            (event.plannedStart ? (
              <>
                Starts{' '}
                <span className="text-gray-100">
                  <LocalDate
                    date={event.plannedStart}
                    format="ddd MMM D, YYYY [at] h:mm A"
                  />
                </span>{' '}
                on the public page.{' '}
              </>
            ) : (
              <>No start time on the public page yet. </>
            ))}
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
          plannedStart={
            event.status === 'DRAFT' ? event.plannedStart ?? null : undefined
          }
          channels={channels}
          approvalsChannelId={bingo.channels.approvalsChannelId}
          announcementsChannelId={bingo.channels.announcementsChannelId}
          errors={
            actionData?.intent === 'updatesettings' ? actionData.errors : null
          }
        />
        {event.status === 'DRAFT' && (
          <Form
            method="post"
            className="mt-3"
            onSubmit={e => {
              if (
                !confirm(
                  'Start the bingo now? The kickoff is announced in Discord and submissions open. This uses the board as last saved: unsaved board edits are not included.',
                )
              )
                e.preventDefault();
            }}
          >
            <input type="hidden" name="intent" value="start" />
            <Flex align="center" gap="3" wrap="wrap">
              <Button
                variant="primary"
                type="submit"
                disabled={submitting || unnamed.length > 0}
                loading={pendingIntent === 'start'}
              >
                {pendingIntent === 'start'
                  ? 'Starting bingo…'
                  : 'Start bingo and open submissions'}
              </Button>
              {unnamed.length > 0 && (
                <Text size="3" className="text-gray-500">
                  Name every tile first. Still unnamed on the saved board:{' '}
                  {unnamed.map(n => `#${n}`).join(', ')}.
                </Text>
              )}
            </Flex>
          </Form>
        )}
        {actionData?.intent === 'start' && actionData.errors && (
          <ActionErrors errors={actionData.errors} />
        )}
      </Box>

      {(event.status === 'DRAFT' || event.status === 'ACTIVE') && (
        // Keyed by version: a clean save bumps it and re-seeds the builder from
        // the saved board, so tiles that were new pick up their ids before the
        // next edit (on a running bingo an id-less tile reads as a replacement).
        <EditBoardSection
          key={board.version}
          board={board}
          live={event.status === 'ACTIVE'}
          lockedTileIds={bingoTilesInPlay(standings)}
        />
      )}

      <Box>
        <SectionHeading
          title="Teams"
          summary={`${standings.length} team${standings.length === 1 ? '' : 's'}`}
        />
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
                  Points
                </Table.ColumnHeaderCell>
                <Table.ColumnHeaderCell className="hidden text-osrs-orange md:table-cell">
                  Progress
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
                  board={board}
                  running={event.status === 'ACTIVE'}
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
          roleRequired
          errors={actionData?.intent === 'addteam' ? actionData.errors : null}
        />
      </Box>

      <DangerZone
        noun="bingo"
        pendingSubmissions={pending}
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
  board,
  running,
  roles,
  members,
}: {
  standing: IAdminBingo['standings'][number];
  board: IAdminBingo['board'];
  running: boolean;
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
          <Text size="3" className="mr-2 text-gray-600">
            {standing.rank}.
          </Text>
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
          <Text size="4" className="whitespace-nowrap text-gray-100">
            {standing.points}
          </Text>
          {standing.linePoints > 0 && (
            <Text as="p" size="2" className="whitespace-nowrap text-gray-500">
              {standing.tilePoints} tiles + {standing.linePoints} bingo
            </Text>
          )}
        </Table.Cell>
        <Table.Cell className="hidden md:table-cell">
          <Text size="4" className="text-gray-400">
            <span className="text-gray-100">{standing.completedTiles}</span> /{' '}
            {board.tileCount} tiles complete
            {standing.lines.length > 0 && (
              <>
                ,{' '}
                <span className="text-osrs-gold">{standing.lines.length}</span>{' '}
                bingo{standing.lines.length === 1 ? '' : 's'}
              </>
            )}
          </Text>
          {standing.pendingSubmissions > 0 && (
            <Text as="p" size="3" className="text-gray-500">
              {standing.pendingSubmissions} awaiting approval
            </Text>
          )}
        </Table.Cell>
        <Table.Cell>
          <Flex gap="2" align="center" wrap="wrap">
            {running && (
              <SetProgressForm
                fetcher={fetcher}
                standing={standing}
                board={board}
                busy={busy}
                loading={rowIntent === 'setprogress'}
              />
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
                roleRequired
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

/**
 * The staff override: pick a tile, set how many approved drops the team has on
 * it. Credits a drop the bot never saw, undoes a wrong approval, or clears the
 * tile (0). The events API announces the change in the bingo's channel.
 */
function SetProgressForm({
  fetcher,
  standing,
  board,
  busy,
  loading,
}: {
  fetcher: ReturnType<typeof useFetcher<typeof action>>;
  standing: IAdminBingo['standings'][number];
  board: IAdminBingo['board'];
  busy: boolean;
  loading: boolean;
}) {
  const [tileId, setTileId] = useState('');
  const tile = board.tiles.find(candidate => candidate.id === tileId);
  const current =
    standing.tiles.find(candidate => candidate.tileId === tileId)?.progress ??
    0;

  return (
    <fetcher.Form method="post" className="flex flex-wrap items-center gap-1">
      <input type="hidden" name="intent" value="setprogress" />
      <input type="hidden" name="team" value={standing.name} />
      <Select.Root name="tileId" value={tileId} onValueChange={setTileId}>
        <Select.Trigger
          placeholder="Tile…"
          aria-label={`Tile to adjust for ${standing.name}`}
          className="max-w-48"
        />
        <Select.Content>
          {board.tiles.map(option => {
            const progress =
              standing.tiles.find(t => t.tileId === option.id)?.progress ?? 0;
            return (
              <Select.Item key={option.id} value={option.id}>
                #{option.index + 1} {option.name} ({progress}/{option.quantity})
              </Select.Item>
            );
          })}
        </Select.Content>
      </Select.Root>
      <Input
        // Re-mounts on a tile change so the default tracks the picked tile
        key={tileId}
        name="progress"
        type="number"
        min={0}
        max={tile?.quantity}
        required
        defaultValue={tile ? current : undefined}
        placeholder="drops"
        aria-label="Approved drops"
        title={
          tile
            ? `Approved drops on this tile, 0 to ${tile.quantity}. Currently ${current}.`
            : 'Pick a tile first'
        }
        disabled={!tile}
        className="h-9 w-20 px-2 py-0 text-base"
      />
      <Button type="submit" disabled={busy || !tile} loading={loading}>
        Set drops
      </Button>
    </fetcher.Form>
  );
}

// Draft and running bingos alike. Tiles loaded from the saved board carry their
// id, and team progress follows the id — so on a running bingo tiles can be
// renamed, re-tiered, re-priced, and moved around under live teams. A tile a
// team has drops on can't be cleared, and the grid size is fixed once started.
function EditBoardSection({
  board,
  live,
  lockedTileIds,
}: {
  board: IAdminBingo['board'];
  /** The bingo is ACTIVE: no resize, no unnamed tiles, in-play tiles can't be cleared */
  live: boolean;
  lockedTileIds: Set<string>;
}) {
  const actionData = useActionData<typeof action>();
  const submitting = usePendingIntent() === 'updateboard';
  const draft = useBoardDraft(
    {
      size: board.size,
      lineBonuses: board.lineBonuses,
      tiles: toBingoTileInputs(board.tiles),
    },
    { live },
  );

  return (
    <Box>
      <SectionHeading
        title="Board"
        summary={
          live
            ? 'live — every team is re-scored on save'
            : 'editable until the bingo starts'
        }
      />
      {live && (
        <Text size="3" className="mt-1 block text-gray-500">
          Rename tiles, change artwork, re-shape or re-price tiers, change the
          bingo bonus, or move tiles around at any time. Teams keep their drops
          and are re-scored on the spot. Tiles marked 📍 have drops approved or
          waiting — edit those in place, they can’t be cleared.
        </Text>
      )}
      <Form method="post" className="mt-2 flex flex-col gap-3">
        <input type="hidden" name="intent" value="updateboard" />
        <input type="hidden" name="board" value={JSON.stringify(draft.board)} />
        {/* Version the board was loaded at — a concurrent save 409s instead of clobbering */}
        <input type="hidden" name="version" value={board.version} />
        <Flex gap="4" wrap="wrap" align="end">
          {!live && (
            <BoardSizeSelect size={draft.board.size} onChange={draft.resize} />
          )}
          <BingoLineBonusFields
            tierCount={draft.tierCount}
            lineBonuses={draft.board.lineBonuses}
            onChange={draft.setLineBonuses}
          />
        </Flex>
        <BoardSummary board={draft.board} unnamed={draft.unnamed} />
        <BingoBoardBuilder
          size={draft.board.size}
          tiles={draft.board.tiles}
          onChange={draft.setTiles}
          lockedTileIds={live ? lockedTileIds : undefined}
        />
        {draft.problems.length > 0 && <ActionErrors errors={draft.problems} />}
        {actionData?.intent === 'updateboard' && actionData.errors && (
          <ActionErrors errors={actionData.errors} />
        )}
        <Button
          variant="primary"
          type="submit"
          loading={submitting}
          disabled={draft.problems.length > 0}
          className="w-fit"
        >
          {submitting ? 'Saving…' : 'Save board'}
        </Button>
      </Form>
    </Box>
  );
}
