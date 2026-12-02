import type {
  IAdminBingo,
  IAdminTileRace,
} from '../services/events-admin-service.server';
import { mockAdminBingo, mockDraftAdminBingo } from './bingo-fixture.server';
import {
  getMockAdminRaceBase,
  mockAdminRaceBase,
} from './tile-race-service.server';

// MOCK_MODE stand-in for the sanguine-events admin API: serves the shared fixture with
// admin channel config bolted on; mutations succeed without doing anything (the fixture
// is static).

export class EventsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'EventsApiError';
  }
}

// MOCK_EMPTY_RACE=1 makes the portal show the create-race form instead of the
// dashboard; MOCK_DRAFT_RACE=1 serves the fixture as a DRAFT so the pre-start
// surfaces (board editor, start button) render; MOCK_TIERED_RACE=1 swaps in
// the tiered fixture (combines with MOCK_DRAFT_RACE for the tier editor);
// MOCK_COMPLETED_RACE=1 serves it as COMPLETED (see getMockAdminRaceBase).
const mockAdminRace = (): IAdminTileRace => {
  const base = getMockAdminRaceBase();
  return {
    ...base,
    event: {
      ...base.event,
      status: process.env.MOCK_DRAFT_RACE === '1' ? 'DRAFT' : base.event.status,
    },
    channels: {
      approvalsChannelId: '200000000000000002',
      announcementsChannelId: '200000000000000001',
    },
  };
};

// Like the real /admin/races/current, a completed race is no longer "open".
export const getAdminRace = async (): Promise<IAdminTileRace | null> =>
  process.env.MOCK_EMPTY_RACE === '1' || process.env.MOCK_COMPLETED_RACE === '1'
    ? null
    : mockAdminRace();

// /admin/races/latest keeps serving the completed race for the stats page.
export const getLatestAdminRace = async (): Promise<IAdminTileRace | null> =>
  process.env.MOCK_EMPTY_RACE === '1' ? null : mockAdminRace();

const ok = async <T>(value: T): Promise<T> => value;

export const createRace = () => ok({ eventId: 'mock-race' });
export const updateBoard = () =>
  ok({
    tileCount: 25,
    taskCount: 21,
    diceSides: 6,
    version: 1,
    remappedMoves: 0,
  });
export const updateRaceSettings = () =>
  ok({
    name: 'Sanguine Tile Race',
    startDate: mockAdminRaceBase.event.startDate,
    endDate: mockAdminRaceBase.event.endDate,
    approvalsChannelId: '200000000000000002',
    announcementsChannelId: '200000000000000001',
  });
export const startRace = () => ok({ started: true, teamCount: 4 });
export const endRace = async (): Promise<IAdminTileRace> => {
  const race = await getAdminRace();
  if (!race) throw new EventsApiError('No open tile race', 404);
  return race;
};
export const cancelRace = () => ok({ cancelled: true });
export const addTeam = () => ok({ teamId: 'mock-team', name: 'Mock Team' });
export const updateTeam = (
  name: string,
  patch: { name?: string; memberDiscordIds?: string[]; roleId?: string | null },
) =>
  ok({
    name: patch.name ?? name,
    memberDiscordIds: patch.memberDiscordIds ?? [],
    roleId: patch.roleId ?? null,
  });
export const removeTeam = () => ok({ removed: true });
export const moveTeam = () => ok({ tileIndex: 1 });
export const completeTeamTask = () => ok({ tileIndex: 2 });
export const rerollTeam = () => ok({ tileIndex: 3 });

// ----- bingo -----

// MOCK_EMPTY_BINGO=1 makes the portal show the create-bingo form;
// MOCK_DRAFT_BINGO=1 serves the fixture as a DRAFT with a few unnamed tiles so
// the pre-start surfaces render; MOCK_COMPLETED_BINGO=1 closes it (no open
// bingo, but /latest still serves it).
const mockBingo = (): IAdminBingo =>
  process.env.MOCK_DRAFT_BINGO === '1'
    ? mockDraftAdminBingo
    : process.env.MOCK_COMPLETED_BINGO === '1'
      ? {
          ...mockAdminBingo,
          event: { ...mockAdminBingo.event, status: 'COMPLETED' },
        }
      : mockAdminBingo;

export const getAdminBingo = async (): Promise<IAdminBingo | null> =>
  process.env.MOCK_EMPTY_BINGO === '1' ||
  process.env.MOCK_COMPLETED_BINGO === '1'
    ? null
    : mockBingo();

export const getLatestAdminBingo = async (): Promise<IAdminBingo | null> =>
  process.env.MOCK_EMPTY_BINGO === '1' ? null : mockBingo();

export const createBingo = () => ok({ eventId: 'mock-bingo' });
export const updateBingoBoard = () =>
  ok({ size: 5, tileCount: 25, version: 4 });
export const updateBingoSettings = () =>
  ok({
    name: mockAdminBingo.event.name,
    startDate: mockAdminBingo.event.startDate,
    endDate: mockAdminBingo.event.endDate,
    approvalsChannelId: '200000000000000002',
    announcementsChannelId: '200000000000000001',
  });
export const startBingo = () => ok({ started: true, teamCount: 3 });
export const endBingo = async (): Promise<IAdminBingo> => {
  const bingo = await getAdminBingo();
  if (!bingo) throw new EventsApiError('No open bingo', 404);
  return bingo;
};
export const cancelBingo = () => ok({ cancelled: true });
export const addBingoTeam = () =>
  ok({ teamId: 'mock-team', name: 'Mock Team' });
export const updateBingoTeam = updateTeam;
export const removeBingoTeam = () => ok({ removed: true });
export const setBingoTileProgress = (
  name: string,
  tileId: string,
  progress: number,
) => ok({ name, tileId, progress, tier: 1, points: 0 });
