import * as process from 'process';
import { trackOutbound } from '~/utils/outbound.server';
import type {
  ITileRace,
  ITileRaceStanding,
} from '~/services/tile-race-service.server';
import type { IBoardTileInput } from '~/utils/tile-race-board';
import type { IBingoBoardInput } from '~/utils/bingo-board';
import type {
  IBingo,
  IBingoDrop,
  IBingoStanding,
} from '~/services/bingo-service.server';

/**
 * Client for the sanguine-events admin API (bearer service token). Every call
 * carries the acting staff member's Discord id in x-acting-user so the events
 * service attributes announcements and audits to a human, not to the website.
 */
const EVENTS_API_URL = process.env.EVENTS_API_URL ?? 'http://localhost:8080';
const EVENTS_API_TOKEN = process.env.EVENTS_API_TOKEN ?? '';
const EVENTS_API_TIMEOUT_MS = 10_000;

/** One approved submission — a drop — with who sent it and what they said it was. */
export interface IApprovedDrop {
  tileIndex: number;
  /** Tiered races: 1-based tier of the tile; null on classic */
  tier: number | null;
  submittedByDiscordId: string;
  note: string | null;
  submittedAt: string;
  approvedAt: string;
}

/** Admin standings carry member rosters; the public payload deliberately doesn't. */
export interface IAdminStanding extends ITileRaceStanding {
  memberDiscordIds: string[];
  /** Discord role announcements tag instead of pinging every member */
  roleId: string | null;
  /**
   * Every approved submission across the team's moves, oldest approval first —
   * counted tiles hold several where history keeps one. Absent on older API deploys.
   */
  approvedDrops?: IApprovedDrop[];
}

export interface IAdminTileRace extends Omit<ITileRace, 'standings'> {
  standings: IAdminStanding[];
  channels: {
    approvalsChannelId: string;
    announcementsChannelId: string;
  };
}

/**
 * A board definition as the events API accepts it: classic boards submit
 * diceSides + a flat tile list; tiered boards submit nested tiers of TASK
 * tiles (the die is derived from each tier's size, so no diceSides).
 */
export type IBoardDefinitionInput =
  | { diceSides: number; tiles: IBoardTileInput[] }
  | { tiers: IBoardTileInput[][] };

export interface ICreateRaceInput {
  name: string;
  board: IBoardDefinitionInput;
  approvalsChannelId: string;
  announcementsChannelId: string;
  /** When the event ends, as an exact instant (ISO) */
  endDate: string;
}

/** An expected rejection from the events API (validation, rule violations). */
export class EventsApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'EventsApiError';
  }
}

const adminRequest = async <T>(
  path: string,
  init?: { method?: string; body?: unknown; actingUserId?: string },
): Promise<T> => {
  const method = init?.method ?? 'POST';
  const response = await trackOutbound(
    'events-api',
    `${method} /admin${path.replace(/\/[^/]*\d[^/]*/g, '/:id')}`,
    () =>
      fetch(`${EVENTS_API_URL}/admin${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${EVENTS_API_TOKEN}`,
          ...(init?.actingUserId ? { 'x-acting-user': init.actingUserId } : {}),
          ...(init?.body !== undefined
            ? { 'Content-Type': 'application/json' }
            : {}),
        },
        body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(EVENTS_API_TIMEOUT_MS),
      }),
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new EventsApiError(
      payload?.error ?? `Events API returned ${response.status}`,
      response.status,
    );
  }
  return (await response.json()) as T;
};

/**
 * The open race with rosters and admin-only config, or null when there isn't one.
 * Reads need no acting user — the public /tile-race page also uses this server-side
 * to resolve rosters, since the public API payload deliberately omits Discord ids.
 */
export const getAdminRace = async (): Promise<IAdminTileRace | null> => {
  try {
    return await adminRequest<IAdminTileRace>('/races/current', {
      method: 'GET',
    });
  } catch (e) {
    if (e instanceof EventsApiError && e.status === 404) {
      return null;
    }
    throw e;
  }
};

/**
 * The open race, or else the most recently completed one however long ago it
 * ended — the stats page outlives the event, where /races/current 404s the
 * moment a race completes. Null when no race was ever run (or the API predates
 * the route; both 404).
 */
export const getLatestAdminRace = async (): Promise<IAdminTileRace | null> => {
  try {
    return await adminRequest<IAdminTileRace>('/races/latest', {
      method: 'GET',
    });
  } catch (e) {
    if (e instanceof EventsApiError && e.status === 404) {
      return null;
    }
    throw e;
  }
};

export const createRace = (input: ICreateRaceInput, actingUserId: string) =>
  adminRequest<{ eventId: string }>('/races', {
    actingUserId,
    body: {
      name: input.name,
      board: input.board,
      approvalsChannelId: input.approvalsChannelId,
      announcementsChannelId: input.announcementsChannelId,
      endDate: input.endDate,
    },
  });

/**
 * Replace the board of the open race, draft or running. On a running race each
 * tile's sourceIndex tells the API which current tile it is, and every team's
 * moves are re-pointed in the same transaction; the API refuses to remove a
 * tile a team has landed on or to change the race mode. 409s if the board's
 * version moved since it was loaded (someone else saved first) rather than
 * silently overwriting their edits.
 */
export const updateBoard = (
  input: { board: IBoardDefinitionInput; version: number },
  actingUserId: string,
) =>
  adminRequest<{
    tileCount: number;
    taskCount: number;
    diceSides: number;
    version: number;
    /** Moves whose tile indexes were rewritten (0 on a draft) */
    remappedMoves: number;
  }>('/races/current/board', {
    method: 'PUT',
    actingUserId,
    body: {
      board: input.board,
      version: input.version,
    },
  });

export interface IUpdateRaceSettingsInput {
  /** When the event ends, as an exact instant (ISO); draft or running */
  endDate?: string;
  /** When a draft is expected to start (ISO), null to clear it; drafts only */
  plannedStart?: string | null;
  approvalsChannelId?: string;
  announcementsChannelId?: string;
}

/** Update race settings: the end date and/or the Discord channels. */
export const updateRaceSettings = (
  input: IUpdateRaceSettingsInput,
  actingUserId: string,
) =>
  adminRequest<{
    name: string;
    startDate: string;
    endDate: string;
    approvalsChannelId: string;
    announcementsChannelId: string;
  }>('/races/current', { method: 'PATCH', actingUserId, body: input });

export const startRace = (actingUserId: string) =>
  adminRequest<{ started: boolean; teamCount: number }>(
    '/races/current/start',
    { actingUserId },
  );

export const endRace = (actingUserId: string) =>
  adminRequest<IAdminTileRace>('/races/current/end', { actingUserId });

export const cancelRace = (actingUserId: string) =>
  adminRequest<{ cancelled: boolean }>('/races/current/cancel', {
    actingUserId,
  });

export const addTeam = (
  name: string,
  memberDiscordIds: string[],
  actingUserId: string,
  roleId?: string,
) =>
  adminRequest<{ teamId: string; name: string }>('/races/current/teams', {
    actingUserId,
    body: { name, memberDiscordIds, ...(roleId ? { roleId } : {}) },
  });

export const updateTeam = (
  name: string,
  // roleId: null clears the team's announcement role
  patch: { name?: string; memberDiscordIds?: string[]; roleId?: string | null },
  actingUserId: string,
) =>
  adminRequest<{
    name: string;
    memberDiscordIds: string[];
    roleId: string | null;
  }>(`/races/current/teams/${encodeURIComponent(name)}`, {
    method: 'PATCH',
    actingUserId,
    body: patch,
  });

export const removeTeam = (name: string, actingUserId: string) =>
  adminRequest<{ removed: boolean }>(
    `/races/current/teams/${encodeURIComponent(name)}`,
    { method: 'DELETE', actingUserId },
  );

export const moveTeam = (name: string, tile: number, actingUserId: string) =>
  adminRequest<{ tileIndex: number }>(
    `/races/current/teams/${encodeURIComponent(name)}/move`,
    { actingUserId, body: { tile } },
  );

export const completeTeamTask = (name: string, actingUserId: string) =>
  adminRequest<{ tileIndex: number }>(
    `/races/current/teams/${encodeURIComponent(name)}/complete`,
    { actingUserId },
  );

export const rerollTeam = (name: string, actingUserId: string) =>
  adminRequest<{ tileIndex: number }>(
    `/races/current/teams/${encodeURIComponent(name)}/reroll`,
    { actingUserId },
  );

// ----- bingo -----

/** One approved drop on a bingo tile, with who submitted it (admin payload only). */
export interface IBingoApprovedDrop extends IBingoDrop {
  submittedByDiscordId: string;
}

/** Admin standings carry member rosters and drop submitters; the public payload doesn't. */
export interface IAdminBingoStanding
  extends Omit<IBingoStanding, 'approvedDrops'> {
  memberDiscordIds: string[];
  /** Discord role announcements tag instead of pinging every member */
  roleId: string | null;
  approvedDrops: IBingoApprovedDrop[];
}

export interface IAdminBingo extends Omit<IBingo, 'standings' | 'board'> {
  board: IBingo['board'] & {
    /** Optimistic-concurrency token for board edits */
    version: number;
  };
  standings: IAdminBingoStanding[];
  channels: {
    approvalsChannelId: string;
    announcementsChannelId: string;
  };
}

export interface ICreateBingoInput {
  name: string;
  board: IBingoBoardInput;
  approvalsChannelId: string;
  announcementsChannelId: string;
  /** When the event ends, as an exact instant (ISO) */
  endDate: string;
}

const orNullOn404 = async <T>(request: Promise<T>): Promise<T | null> => {
  try {
    return await request;
  } catch (e) {
    if (e instanceof EventsApiError && e.status === 404) {
      return null;
    }
    throw e;
  }
};

/** The open bingo with rosters and admin-only config, or null when there isn't one. */
export const getAdminBingo = (): Promise<IAdminBingo | null> =>
  orNullOn404(adminRequest<IAdminBingo>('/bingos/current', { method: 'GET' }));

/**
 * The open bingo, or else the most recently completed one however long ago it
 * ended. Null when no bingo was ever run (or the API predates the route).
 */
export const getLatestAdminBingo = (): Promise<IAdminBingo | null> =>
  orNullOn404(adminRequest<IAdminBingo>('/bingos/latest', { method: 'GET' }));

/** Create a draft. Tiles may still be unnamed; the API refuses to start until they aren't. */
export const createBingo = (input: ICreateBingoInput, actingUserId: string) =>
  adminRequest<{ eventId: string }>('/bingos', {
    actingUserId,
    body: {
      name: input.name,
      board: input.board,
      approvalsChannelId: input.approvalsChannelId,
      announcementsChannelId: input.announcementsChannelId,
      endDate: input.endDate,
    },
  });

/**
 * Replace the board of the open bingo, draft or running. Tiles sent back with
 * their id keep every team's progress. On a running bingo the API refuses to
 * change the grid size, to save an unnamed tile, or to remove a tile a team has
 * drops on. 409s if the board's version moved since it was loaded.
 */
export const updateBingoBoard = (
  input: { board: IBingoBoardInput; version: number },
  actingUserId: string,
) =>
  adminRequest<{ size: number; tileCount: number; version: number }>(
    '/bingos/current/board',
    { method: 'PUT', actingUserId, body: input },
  );

/** Update bingo settings: the end, a draft's planned start, and/or the Discord channels. */
export const updateBingoSettings = (
  input: IUpdateRaceSettingsInput,
  actingUserId: string,
) =>
  adminRequest<{
    name: string;
    startDate: string;
    endDate: string;
    approvalsChannelId: string;
    announcementsChannelId: string;
  }>('/bingos/current', { method: 'PATCH', actingUserId, body: input });

export const startBingo = (actingUserId: string) =>
  adminRequest<{ started: boolean; teamCount: number }>(
    '/bingos/current/start',
    { actingUserId },
  );

export const endBingo = (actingUserId: string) =>
  adminRequest<IAdminBingo>('/bingos/current/end', { actingUserId });

export const cancelBingo = (actingUserId: string) =>
  adminRequest<{ cancelled: boolean }>('/bingos/current/cancel', {
    actingUserId,
  });

/** Unlike a race team, a bingo team must have a role: announcements tag it. */
export const addBingoTeam = (
  name: string,
  memberDiscordIds: string[],
  actingUserId: string,
  roleId: string,
) =>
  adminRequest<{ teamId: string; name: string }>('/bingos/current/teams', {
    actingUserId,
    body: { name, memberDiscordIds, roleId },
  });

export const updateBingoTeam = (
  name: string,
  // The role can be swapped, not cleared
  patch: { name?: string; memberDiscordIds?: string[]; roleId?: string },
  actingUserId: string,
) =>
  adminRequest<{
    name: string;
    memberDiscordIds: string[];
    roleId: string | null;
  }>(`/bingos/current/teams/${encodeURIComponent(name)}`, {
    method: 'PATCH',
    actingUserId,
    body: patch,
  });

export const removeBingoTeam = (name: string, actingUserId: string) =>
  adminRequest<{ removed: boolean }>(
    `/bingos/current/teams/${encodeURIComponent(name)}`,
    { method: 'DELETE', actingUserId },
  );

/**
 * Override: set a team's approved count on one tile (0 clears it). Running
 * bingos only; the API announces the change and the team's new total.
 */
export const setBingoTileProgress = (
  name: string,
  tileId: string,
  progress: number,
  actingUserId: string,
) =>
  adminRequest<{
    name: string;
    tileId: string;
    progress: number;
    tier: number;
    points: number;
  }>(
    `/bingos/current/teams/${encodeURIComponent(name)}/tiles/${tileId}/progress`,
    { method: 'PUT', actingUserId, body: { progress } },
  );
