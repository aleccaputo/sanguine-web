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

/**
 * The settings form's planned length. Null when it isn't a whole number of
 * days in the range the events API accepts.
 */
export const parsePlannedDays = (
  raw: FormDataEntryValue | null,
): number | null => {
  const days = Number(raw);
  return Number.isInteger(days) && days >= 1 && days <= 90 ? days : null;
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
