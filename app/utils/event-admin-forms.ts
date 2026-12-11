import type { ShouldRevalidateFunction } from 'react-router';
import dayjs from '~/utils/dayjs';

// Form-field parsing shared by the event admin screens (tile race, bingo).

/** The team-role Select submits a role id, or this for "tag members individually". */
export const ROLE_NONE = 'none';

const DISCORD_ID = /^\d{5,25}$/;

/** A submitted role id, or null for "no role" (and for anything that isn't an id). */
export const parseRoleId = (raw: FormDataEntryValue | null): string | null => {
  const value = String(raw ?? '').trim();
  return DISCORD_ID.test(value) ? value : null;
};

/** The MemberPicker submits its selection as a JSON array of Discord ids. */
export const parseMemberIds = (raw: string): string[] | null => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) &&
      parsed.every(
        (id): id is string => typeof id === 'string' && DISCORD_ID.test(id),
      )
      ? parsed
      : null;
  } catch {
    return null;
  }
};

// Event dates are stored as UTC instants. Staff type them as wall-clock time in
// their own timezone; the browser converts, so the server never has to guess a
// zone. What a `datetime-local` input holds, with and without seconds:
const LOCAL_DATE_TIME_FORMATS = ['YYYY-MM-DDTHH:mm', 'YYYY-MM-DDTHH:mm:ss'];

/**
 * A stored instant as a `datetime-local` input value ("2026-12-12T23:59") in the
 * viewer's timezone. Only meaningful in the browser: on the server it would be
 * the server's timezone.
 */
export const toLocalDateTimeInput = (iso: string): string => {
  const instant = dayjs(iso);
  return instant.isValid() ? instant.format(LOCAL_DATE_TIME_FORMATS[0]) : '';
};

/**
 * The UTC instant a `datetime-local` value means in the viewer's timezone, as
 * ISO. Empty when the field holds no complete date.
 */
export const localDateTimeInputToIso = (value: string): string => {
  // Strict, so a half-typed value is not guessed at
  const local = dayjs(value, LOCAL_DATE_TIME_FORMATS, true);
  return local.isValid() ? local.toISOString() : '';
};

/** What a clearable date field posts once its date has been deleted. */
export const CLEARED_DATE = 'clear';

export type PlannedStartField =
  | { kind: 'unchanged' }
  | { kind: 'clear' }
  | { kind: 'set'; iso: string }
  | { kind: 'invalid' };

/**
 * What the optional "Starts" field posted. It posts nothing while untouched,
 * `CLEARED_DATE` once emptied, and otherwise an instant that has to be ahead.
 */
export const parsePlannedStart = (
  raw: FormDataEntryValue | null,
  now: number = Date.now(),
): PlannedStartField => {
  if (typeof raw !== 'string' || !raw) {
    return { kind: 'unchanged' };
  }
  if (raw === CLEARED_DATE) {
    return { kind: 'clear' };
  }
  const iso = parseEndDate(raw, now);
  return iso ? { kind: 'set', iso } : { kind: 'invalid' };
};

/**
 * The end date a form posted: a UTC ISO instant that is still ahead. Null when
 * it is missing, unreadable, or already past.
 */
export const parseEndDate = (
  raw: FormDataEntryValue | null,
  now: number = Date.now(),
): string | null => {
  if (typeof raw !== 'string' || !raw) {
    return null;
  }
  const end = dayjs(raw);
  return end.isValid() && end.isAfter(now) ? end.toISOString() : null;
};

// The events API names members as Discord mentions (`<@id>`), which Discord renders
// as a name but a web page shows raw.
const MEMBER_MENTION = /<@(\d+)>/g;

/** The Discord ids an API message mentions. */
export const mentionedMemberIds = (message: string): string[] => [
  ...new Set([...message.matchAll(MEMBER_MENTION)].map(match => match[1])),
];

/** The message with each mention swapped for the member's name, where known. */
export const nameMemberMentions = (
  message: string,
  nameByDiscordId: Record<string, string>,
): string =>
  message.replace(
    MEMBER_MENTION,
    (_, id: string) => nameByDiscordId[id] ?? `member ${id}`,
  );

/**
 * React Router 7 skips revalidation after an action that returns 4xx/5xx; Remix v2
 * reloaded anyway. The admin screens depend on that reload: a rejected save (409
 * when another staff member moved the board version, or the API refusing an
 * override) must still pick up fresh loader data, or every retry repeats the
 * stale request.
 */
export const revalidateAfterFailedActions: ShouldRevalidateFunction = ({
  actionStatus,
  defaultShouldRevalidate,
}) =>
  (actionStatus !== undefined && actionStatus >= 400) ||
  defaultShouldRevalidate;
